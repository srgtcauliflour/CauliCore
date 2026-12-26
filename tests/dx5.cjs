const assert=require('node:assert/strict')
const {spawnSync}=require('node:child_process')
const {createHash}=require('node:crypto')
const {deflateSync}=require('node:zlib')
const fs=require('node:fs')
const path=require('node:path')
const dx3=require('../experiments/dx3.cjs')
const dx4=require('../experiments/dx4.cjs')
const dx5=require('../experiments/dx5.cjs')
const {fresh}=require('../experiments/differential.cjs')
const {noise}=require('../experiments/reuse.cjs')
const peer=process.argv[2]

function native(packet,expected) {
  if (!peer) return
  const r=spawnSync(peer,[],{input:packet,maxBuffer:16778240})
  if (r.error) throw r.error
  assert.equal(r.status,expected ? 0 : 1,r.stderr.toString())
  assert.deepEqual(r.stdout,expected || Buffer.alloc(0))
}

// Independent writer. Include modular wrap, one exact copy from a residual
// record and a residual referencing the copy.
function record(mode,n,body) {
  const h=Buffer.alloc(6)
  h[0]=mode
  h.writeUInt16LE(n-1,2)
  h.writeUInt16LE(body.length-1,4)
  return Buffer.concat([h,body])
}
function packet(target,parts) {
  const header=Buffer.alloc(40)
  header.write('DX5')
  header.writeUInt32LE(target.length,4)
  createHash('sha256').update(target).digest().copy(header,8)
  return Buffer.concat([header,...parts])
}
function difference(source,residual) {
  const offset=Buffer.alloc(3)
  offset.writeUIntLE(source,0,3)
  return Buffer.concat([offset,deflateSync(residual)])
}

async function boundary() {
  const target=Buffer.alloc(1<<24)
  const zero=record(4,65536,deflateSync(Buffer.alloc(65536)))
  const parts=Array(255).fill(zero)
  parts.push(record(4,64512,deflateSync(Buffer.alloc(64512))))
  const source=target.length-2048
  target.fill(255,source+1024)
  parts.push(record(6,1024,difference(source,Buffer.alloc(1024,255))))
  const p=packet(target,parts)
  native(p,target)
  assert.deepEqual(await dx5.decode(p),target)
  p.writeUIntLE(source+1,p.length-parts.at(-1).length+6,3)
  await assert.rejects(dx5.decode(p))
  native(p)
  await assert.rejects(dx5.encode(Buffer.alloc(target.length+1)))
}

async function checkBudgets() {
  const {cutoff,fresh:additional}=require('../experiments/budget.cjs')
  const cases=[Buffer.alloc(0),Buffer.alloc(65536),cutoff['cutoff-pairs'][0],
    cutoff['cutoff-pairs'][2],fresh['large-revision'][0],additional['clustered-revisions'][2]]
  let rawFallbacks=0
  for (const [index,data] of cases.entries()) {
    const {full,bounded}=await dx5.compareBudgets(data,index%2===1)
    const expected=2*data.length+65536
    assert.equal(bounded.stats.budget,expected)
    assert(bounded.stats.trialBytes<=expected)
    assert.equal(full.stats.budget,null)
    assert(bounded.selected.length<=bounded.baseline.length)
    assert.deepEqual(await dx5.decode(bounded.selected),data)
    if (bounded.selected.toString('ascii',0,3)==='DX5') native(bounded.selected,data)
    if (index===1) assert.equal(bounded.stats.trials,0)
    if (index===2) assert(bounded.stats.trials>0)
    rawFallbacks+=bounded.stats.rawFallbacks
  }
  assert(rawFallbacks>0)
}

async function run() {
  await checkBudgets()
  const x=noise(2048,931)
  const y=x.map((v,i)=>v+(i%2 ? 127 : -97))
  const d=y.map((v,i)=>v-x[i])
  const target=Buffer.concat([x,y,y,x])
  const raw=record(0,x.length,x)
  const body=difference(0,d)
  const parts=[raw,record(6,y.length,body),record(5,y.length,Buffer.of(0,8,0)),
    record(6,x.length,difference(4096,d.map(v=>-v)))]
  const p=packet(target,parts)
  assert.deepEqual(await dx5.decode(p),target)
  native(p,target)
  await assert.rejects(dx4.decode(p))
  const pos=40+raw.length
  function edit(i,...values) {
    const b=Buffer.from(p)
    b.set(values,i)
    return b
  }
  function replace(payload) {
    return packet(target,[raw,record(6,y.length,payload),...parts.slice(2)])
  }
  const bad=[edit(2,51),edit(2,52),edit(3,1),edit(7,2),edit(8,p[8]^1),
    edit(pos,7),edit(pos+1,1),edit(pos+2,255,3),
    edit(pos+6,1),edit(pos+6,0,8),edit(pos+6,255,255,255),
    replace(Buffer.alloc(2)),replace(Buffer.alloc(3)),replace(body.subarray(0,-1)),
    replace(Buffer.concat([body,Buffer.of(0)])),replace(Buffer.concat([body,body])),
    replace(difference(0,Buffer.alloc(2047))),replace(difference(0,Buffer.alloc(2049))),
    replace(difference(0,Buffer.alloc(2048))),p.subarray(0,-1)]
  for (const invalid of bad) {
    await assert.rejects(dx5.decode(invalid))
    native(invalid)
  }
  for (const data of [Buffer.alloc(0),Buffer.alloc(1023),fresh['counter-and-table'][0],
                     fresh['regular-edits'][0],fresh['large-revision'][0],fresh.unrelated[0]]) {
    const original=Buffer.from(data)
    const view=new Uint8Array(data.buffer,data.byteOffset,data.length)
    const r=await dx5.compare(view)
    assert.deepEqual(original,data)
    assert(r.selected.length<=r.exact.length && r.exact.length<=r.baseline.length)
    assert.deepEqual(await dx5.decode(r.selected),original)
    if (r.selected[2]===53) native(r.selected,original)
    if (data===fresh['regular-edits'][0]) {
      assert.equal(r.selected.toString('ascii',0,3),'DX5')
      assert([...dx3.records(r.selected,5)].some(b=>b.mode===6))
    }
    if (data===fresh['counter-and-table'][0]) {
      assert([...dx3.records(r.selective,r.selective[2]-48)].filter(b=>b.mode===5).length<dx4.matches(data).length)
    }
  }
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'dx5-'))
  const file=name=>path.join(dir,name)
  const cli=(...args)=>spawnSync(process.execPath,[require.resolve('../experiments/dx5.cjs'),...args],{cwd:dir})
  try {
    const input=fresh['regular-edits'][0]
    fs.writeFileSync(file('input'),input)
    assert.equal(cli('pack','input','code','--no-presets').status,0)
    assert.equal(cli('pack','input','limited','--bounded','--no-presets').status,0)
    assert.deepEqual(fs.readFileSync(file('limited')),await dx5.encode(input,{bounded:true,presets:false}))
    assert.equal(cli('pack','input','invalid','--bounded','--bounded').status,1)
    assert.equal(cli('restore','code','invalid','--bounded').status,1)
    assert(!fs.existsSync(file('invalid')))
    assert.equal(cli('restore','code','out').status,0)
    assert.deepEqual(fs.readFileSync(file('out')),input)
    assert.equal(cli('restore','code','input').status,1)
    fs.writeFileSync(file('bad'),bad[8])
    assert.equal(cli('restore','bad','partial').status,1)
    assert(!fs.existsSync(file('partial')))
  } finally { fs.rmSync(dir,{recursive:true,force:true}) }
  if (process.argv[3]==='--limit') await boundary()
  console.log('PASS DX5 selective paths, differences, CLI and',bad.length,'rejections in',peer?'JS and C':'JS')
}
run().catch(e=>{console.error(e);process.exitCode=1})
