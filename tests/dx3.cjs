const assert = require('node:assert/strict')
const {spawnSync} = require('node:child_process')
const {createHash} = require('node:crypto')
const {deflateSync} = require('node:zlib')
const dx = require('../experiments/dx3.cjs')
const dx2 = require('../experiments/dx2.cjs')
const {test} = require('../experiments/corpus.cjs')
const {boundaries} = require('../experiments/boundaries.cjs')
const {fresh} = require('../experiments/blocks.cjs')
const fs = require('node:fs')
const path = require('node:path')
const peer = process.argv[2]

function native(packet,expected) {
  if (!peer) return
  const r=spawnSync(peer,[],{input:packet})
  if (r.error) throw r.error
  assert.equal(r.status,expected ? 0 : 1,r.stderr.toString())
  assert.deepEqual(r.stdout,expected || Buffer.alloc(0))
}
// Independent fixed-layout writer exercises every method even when a different
// method would win. One literal tail checks the one-byte length representation.
function fixture(mode) {
  const first=Buffer.from(Array.from({length:2048},(_,i)=>(i*7) & 255))
  const x=Buffer.concat([first,Buffer.of(255)])
  const lanes=[]
  if (mode>=1 && mode<=3) {
    for (let col=0;col<64;col++) {
      for (let i=col;i<first.length;i+=64) {
        const a=first[i-64] || 0, b=first[i-128] || 0
        lanes.push(first[i]-(mode===1 ? 0 : mode===2 ? a : 2*a-b))
      }
    }
  }
  const body=mode===0 ? first : deflateSync(mode===4 ? first : Buffer.from(lanes))
  const h=Buffer.alloc(46)
  h.write('DX3')
  h.writeUInt32LE(x.length,4)
  createHash('sha256').update(x).digest().copy(h,8)
  h[40]=mode
  h[41]=mode>0 && mode<4 ? 64 : 0
  h.writeUInt16LE(first.length-1,42)
  h.writeUInt16LE(body.length-1,44)
  return {packet:Buffer.concat([h,body,Buffer.alloc(6),Buffer.of(255)]),x}
}

async function checkSearch() {
  assert.deepEqual(boundaries(Buffer.alloc(65536)),[])
  assert.deepEqual(boundaries(fresh.aligned[0]),[8192,16384])
  assert.equal(dx.blocks(Buffer.alloc(8192),'fast'),null)
  await assert.rejects(dx.encode(Buffer.alloc(0),{search:'invalid'}))
  const alternating=Buffer.concat(Array.from({length:32},(_,i)=>Buffer.alloc(2048,i%2 ? 255 : 0)))
  const cuts=boundaries(alternating)
  assert.equal(cuts.length,8)
  assert(cuts.every((cut,i)=>cut-(cuts[i-1] || 0)>=1024 && alternating.length-cut>=1024))
  for (const input of [fresh.offset[0],fresh['changing-width'][0],fresh['long-mixed'][0],
    Buffer.alloc(0),Buffer.alloc(2048),Buffer.alloc(65537)]) {
    const copy=Buffer.from(input)
    const x=new Uint8Array(input.buffer,input.byteOffset,input.byteLength)
    const whole=await dx2.encode(x)
    const aligned=await dx.encode(x)
    const fast=await dx.encode(x,{search:'fast'})
    const best=await dx.encode(x,{search:'best'})
    assert.deepEqual(input,copy)
    assert(fast.length<=whole.length)
    assert.deepEqual(best,fast.length<aligned.length ? fast : aligned)
    assert.deepEqual(await dx.decode(best),input)
    if (!x.length) continue
    const packet=dx.blocks(x,'fast')
    assert.deepEqual(fast,packet && packet.length<whole.length ? packet : whole)
    if (!packet) continue
    assert.deepEqual(await dx.decode(packet),input)
    native(packet,input)
    if (input===fresh.offset[0]) {
      assert([...dx.records(packet)].some(b=>b.start%1024!==0))
      assert([...dx.records(packet)].length>1)
    }
  }
}

async function run() {
  await checkSearch()
  for (let mode=0;mode<=4;mode++) {
    const {packet,x}=fixture(mode)
    assert.deepEqual(await dx.decode(packet),x)
    native(packet,x)
  }
  const mixed=Buffer.concat([test.adc[0],test.noise[1].subarray(0,4096)])
  const input=Buffer.from(mixed)
  const split=await dx.encode(mixed)
  const index=[...dx.records(split)]
  assert(index.length>=2 && index.some(b=>b.mode===0) && index.some(b=>b.mode>0))
  assert.deepEqual(mixed,input)
  assert.deepEqual(await dx.decode(split),input)
  assert(split.length<(await dx2.encode(input)).length)
  native(split,input)
  await assert.rejects(dx2.decode(split))
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'dx3-'))
  const file=name=>path.join(dir,name)
  const cli=(...args)=>spawnSync(process.execPath,[require.resolve('../experiments/dx3.cjs'),...args],{cwd:dir})
  try {
    fs.writeFileSync(file('input'),mixed)
    assert.equal(cli('pack','input','packed','--no-presets').status,0)
    assert.equal(cli('restore','packed','output').status,0)
    assert.deepEqual(fs.readFileSync(file('output')),mixed)
    for (const flag of ['--fast','--best']) {
      const dest=flag.slice(2)
      assert.equal(cli('pack','input',dest,flag,'--no-presets').status,0)
      assert.deepEqual(fs.readFileSync(file(dest)),await dx.encode(mixed,{presets:false,search:dest}))
    }
    for (const args of [['--fast','--best'],['--best','--best'],['--typo']]) {
      assert.equal(cli('pack','input','invalid',...args).status,1)
      assert(!fs.existsSync(file('invalid')))
    }
    assert.equal(cli('restore','packed','invalid','--fast').status,1)
    assert.equal(cli('pack','input','output').status,1)
    assert.deepEqual(fs.readFileSync(file('output')),mixed)
    fs.writeFileSync(file('broken'),split.subarray(0,-1))
    assert.equal(cli('restore','broken','partial').status,1)
    assert(!fs.existsSync(file('partial')))
  } finally { fs.rmSync(dir,{recursive:true,force:true}) }
  const raw=Buffer.concat([test.noise[1],test.noise[1],test.noise[1],test.noise[1]])
  for (const n of [0,1,1023,1024,1025,2047,4097,65535,65536,65537]) {
    const x=Buffer.concat([raw,Buffer.of(19)]).subarray(0,n)
    const baseline=await dx2.encode(x)
    const packet=await dx.encode(x)
    assert.deepEqual(await dx.decode(packet),x)
    if (!n) { assert.deepEqual(packet,baseline); continue }
    const blocks=dx.blocks(x)
    assert.deepEqual(await dx.decode(blocks),x)
    native(blocks,x)
    assert.deepEqual(packet,n<=1024 || baseline.length<=blocks.length ? baseline : blocks)
  }
  // Explicit 65536-byte raw record, with both length fields at 0xffff.
  const maximum=Buffer.concat([dx.blocks(raw).subarray(0,40),Buffer.of(0,0,255,255,255,255),raw])
  assert.deepEqual(await dx.decode(maximum),raw)
  native(maximum,raw)
  const {packet:p}=fixture(2)
  function edit(at,...values) {
    const copy=Buffer.from(p)
    copy.set(values,at)
    return copy
  }
  const end=p.length-7
  const trailing=Buffer.concat([p.subarray(0,end),Buffer.of(0),p.subarray(end)])
  trailing.writeUInt16LE(p.readUInt16LE(44)+1,44)
  const bad=[p.subarray(0,39),p.subarray(0,45),p.subarray(0,-1),p.subarray(0,end),
    edit(3,1),edit(7,2),edit(4,0,0,0,0),edit(8,p[8]^1),edit(40,5),edit(41,0),
    edit(41,65),edit(42,0,0),edit(42,0xff,3),edit(42,255,255),edit(44,255,255),
    edit(44,0,0),edit(end+1,1),edit(end+4,1),edit(end+6,0),trailing,
    Buffer.concat([p,Buffer.alloc(7)])]
  for (const packet of bad) {
    await assert.rejects(dx.decode(packet))
    native(packet)
  }
  console.log('PASS DX3 selector, block boundaries, all methods and',bad.length,'rejections in',peer?'JS and C':'JS')
}
run().catch(e=>{console.error(e);process.exitCode=1})
