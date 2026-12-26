// Isolated preset dictionary experiment. Never assign or emit an FC1 mode.
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const {deflateSync,inflateSync} = require('node:zlib')
const os = require('node:os')
const core = require('..')
const {train,test} = require('./corpus.cjs')
const hash = x => createHash('sha256').update(x).digest()
const chars = n => 4 + Math.ceil(8*n/6)
function manifest(groups) {
  return Object.keys(groups).sort().flatMap(family => groups[family].map((file,i) => {
    const data = Buffer.from(file)
    return {family,revision:i+1,sha256:hash(data).toString('hex'),data}
  }))
}
const training = manifest(train)
const table = Buffer.concat(training.map(f=>f.data))
assert(table.length > 0 && table.length <= 32768)
const digest = hash(table)
assert.equal(digest.toString('hex'),'826a95f1fc51dc301eb94ac31a38deb151ca247879b49e3db5ab0f5b05de4feb',
  'Training data changed. Version the new table before benchmarking.')
const tag = Buffer.concat([Buffer.from('DX1z'),Buffer.alloc(4)])
function pack(x) {
  const header = Buffer.from(tag)
  header.writeUInt32LE(x.length,4)
  return Buffer.concat([header, hash(x), digest.subarray(0,8), deflateSync(x,{dictionary:table})])
}
function restore(packet) {
  assert(packet.length>=48 && packet.subarray(0,4).equals(tag.subarray(0,4)))
  if (!packet.subarray(40,48).equals(digest.subarray(0,8))) throw Error('Unsupported dictionary')
  const length = packet.readUInt32LE(4)
  assert(length<=core.MAX)
  const {buffer,engine} = inflateSync(packet.subarray(48), {
    dictionary:table, maxOutputLength:Math.max(1,length), info:true
  })
  assert.equal(engine.bytesWritten,packet.length-48)
  assert.equal(buffer.length,length)
  assert(hash(buffer).equals(packet.subarray(8,40)))
  return buffer
}
async function measure(row,encode,decode) {
  const start = performance.now()
  const packet = await encode(row.data)
  const mid = performance.now()
  const out = await decode(packet)
  const end = performance.now()
  assert.deepEqual(Buffer.from(out),row.data)
  return {bytes:packet.length,chars:chars(packet.length),mode:packet[3]===122?'DX1z':packet[3],
    encodeMs:+(mid-start).toFixed(3),decodeMs:+(end-mid).toFixed(3)}
}
const describe = ({data,...file}) => ({...file,original:data.length})
async function run() {
  assert.equal(restore(pack(Buffer.alloc(0))).length,0)
  const bad = pack(Buffer.from('test'))
  assert.throws(()=>restore(Buffer.concat([bad,Buffer.of(0)])))
  assert.throws(()=>restore(bad.subarray(0,-1)))
  await assert.rejects(core.decode(bad))
  bad[40]^=1
  assert.throws(()=>restore(bad),/Unsupported dictionary/)
  const held = manifest(test)
  assert(held.length>0)
  for (const f of held) {
    assert(!training.some(t=>t.family===f.family || t.sha256===f.sha256),'Train/test overlap')
  }
  const files = []
  for (const f of held) {
    const row = describe(f)
    try {
      const stats = {}
      row.auto = await measure(f,x=>core.encode(x,{stats}),core.decode)
      row.noD1 = stats.plain
      row.deflate = 40+deflateSync(f.data).length
      row.d2 = await measure(f,pack,restore)
      row.saved = Math.max(0,row.auto.bytes-row.d2.bytes)
    } catch (err) {
      row.failure = String(err)
      process.exitCode = 1
    }
    files.push(row)
  }
  const ok = files.filter(f=>!f.failure)
  const sum = fn => ok.reduce((n,f)=>n+fn(f),0)
  const saved = sum(f=>f.saved)
  const totals = {verified:ok.length,failures:files.length-ok.length,original:sum(f=>f.original),
    deflate:sum(f=>f.deflate),noD1:sum(f=>f.noD1),auto:sum(f=>f.auto.bytes),d2:sum(f=>f.d2.bytes),
    selected:sum(f=>f.auto.bytes-f.saved),wins:ok.filter(f=>f.saved).length,saved,
    breakEvenTransfers:saved?Math.ceil(table.length*ok.length/saved):null}
  if (process.argv.includes('--check') && !totals.failures) {
    console.log('PASS',ok.length,'synthetic D2 and FC1 round trips')
    return
  }
  console.log(JSON.stringify({runtime:{node:process.version,zlib:process.versions.zlib,
    os:os.platform(),arch:os.arch(),cpu:os.cpus()[0].model,processPeakKiB:process.resourceUsage().maxRSS},
    dictionary:{bytes:table.length,sha256:digest.toString('hex')},training:training.map(describe),files,totals},null,2))
}
run().catch(e=>{console.error(e);process.exitCode=1})
