const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const {spawnSync} = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
const dx3 = require('../experiments/dx3.cjs')
const dx4 = require('../experiments/dx4.cjs')
const {fresh,noise} = require('../experiments/reuse.cjs')
const peer=process.argv[2]

function native(packet,expected) {
  if (!peer) return
  const r=spawnSync(peer,[],{input:packet})
  if (r.error) throw r.error
  assert.equal(r.status,expected ? 0 : 1,r.stderr.toString())
  assert.deepEqual(r.stdout,expected || Buffer.alloc(0))
}

// Independent writer. The second copy reads bytes emitted by the first.
function fixture() {
  const first=noise(2048,314)
  const tail=first.subarray(1024)
  const x=Buffer.concat([first,tail,tail])
  const h=Buffer.alloc(40)
  h.write('DX4')
  h.writeUInt32LE(x.length,4)
  createHash('sha256').update(x).digest().copy(h,8)
  const p=Buffer.concat([h,Buffer.of(0,0,255,7,255,7),first,
    Buffer.of(5,0,255,3,2,0,0,4,0),Buffer.of(5,0,255,3,2,0,0,8,0)])
  return {p,x}
}

async function test() {
  const {p,x}=fixture()
  assert.deepEqual(await dx4.decode(p),x)
  native(p,x)
  await assert.rejects(dx3.decode(p))
  const at=p.length-18
  function edit(i,...values) {
    const bad=Buffer.from(p)
    bad.set(values,i)
    return bad
  }
  const corrupt=[
    edit(2,51),edit(3,1),edit(7,2),edit(8,p[8]^1),edit(40,5),edit(at,6),
    edit(at+1,1),edit(at+2,254,3),edit(at+4,1),edit(at+4,3),
    edit(at+6,0,0,0),edit(at+6,1,4,0),edit(at+6,0,8,0),
    edit(at+6,255,255,255),edit(p.length-1,1),p.subarray(0,-1),Buffer.concat([p,Buffer.of(0)])
  ]
  for (const bad of corrupt) {
    await assert.rejects(dx4.decode(bad))
    native(bad)
  }
  for (const n of [1024,1025,65535,65536,65537,66559,131073]) {
    const a=noise(n,200+n)
    const data=Buffer.concat([noise(70109,948),a,noise(3107,783),a])
    const copy=dx4.reused(data)
    assert(copy)
    const refs=[...dx3.records(copy,4)].filter(b=>b.mode===5)
    assert(refs.some(r=>r.source>65535))
    assert(refs.every(r=>r.source+r.length<=r.start))
    assert.deepEqual(await dx4.decode(copy),data)
    native(copy,data)
  }
  // Check small gaps, changed alignments, partial tails and collisions in
  // the sparse index. A missed match can affect size but never correctness.
  for (let i=0;i<30;i++) {
    const a=noise(3351+i*17,i)
    const data=Buffer.concat([a,noise(i*63,200+i),a,a,noise(i,431)])
    const copy=dx4.reused(data)
    if (copy) assert.deepEqual(await dx4.decode(copy),data)
  }
  assert.equal(dx4.reused(noise(2047,4)),null)
  for (const data of [Buffer.alloc(0),Buffer.alloc(512),fresh['shifted-tile'][0],
    fresh['partial-edit'][0],fresh.constant[0],require('../experiments/search.cjs').fresh['image-and-index'][0]]) {
    const original=Buffer.from(data)
    const baseline=await dx3.encode(data,{search:'best'})
    const options=[baseline]
    if (data.length>1024) options.push(dx4.merged(data),dx4.reused(data))
    const expected=options.reduce((best,v)=>v && v.length<best.length ? v : best)
    const packet=await dx4.encode(new Uint8Array(data.buffer,data.byteOffset,data.length))
    assert.deepEqual(packet,expected)
    assert.deepEqual(data,original)
    assert.deepEqual(await dx4.decode(packet),data)
    if (packet.toString('ascii',0,2)==='DX') native(packet,data)
  }
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'dx4-'))
  const file=name=>path.join(dir,name)
  const cli=(...args)=>spawnSync(process.execPath,[require.resolve('../experiments/dx4.cjs'),...args],{cwd:dir})
  try {
    const data=fresh['shifted-tile'][0]
    fs.writeFileSync(file('input'),data)
    assert.equal(cli('pack','input','packed','--no-presets').status,0)
    assert.equal(fs.readFileSync(file('packed')).toString('ascii',0,3),'DX4')
    assert.equal(cli('restore','packed','out').status,0)
    assert.deepEqual(fs.readFileSync(file('out')),data)
    assert.equal(cli('restore','packed','input').status,1)
    fs.writeFileSync(file('bad'),corrupt[11])
    assert.equal(cli('restore','bad','partial').status,1)
    assert(!fs.existsSync(file('partial')))
  } finally { fs.rmSync(dir,{recursive:true,force:true}) }
  console.log('PASS DX4 reuse, merge, CLI and',corrupt.length,'rejections in',peer?'JS and C':'JS')
}
test().catch(e=>{console.error(e);process.exitCode=1})
