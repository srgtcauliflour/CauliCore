const assert = require('node:assert/strict')
const dx = require('../experiments/dx2.cjs')
const core = require('..')
const {spawnSync} = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

async function test() {
  assert.deepEqual(dx.presets.map(t=>t.sha256),[
    'be3af5240d7d3367513afe8fd4a8e7394d5b7443bef8ac149e0aaa6b28de65f7',
    '0c67d2c97615628b3524870eaaec084475aa02c491c3fc20c20641370a267e37',
    '5edf75b575560d37592d272ebdd2e7224b5b07e1babf25ef3c321dd855c53930'
  ])
  let count=0
  for (const n of [0,1,2,3,4,7,8,9,31,64,65,71,127,256,1025,8093]) {
    const x = Buffer.from(Array.from({length:n},(_,i)=>(i*199+i*i)>>>1))
    const copy = Buffer.from(x)
    let best = Buffer.from(await core.encode(x))
    for (const {packet} of dx.trials(x)) {
      assert.deepEqual(await dx.decode(packet),copy)
      await assert.rejects(core.decode(packet))
      if (packet.length<best.length) best=packet
      count++
    }
    const winner = await dx.encode(x)
    assert.deepEqual(winner,best)
    assert.deepEqual(await dx.decode(winner),copy)
    assert.deepEqual(x,copy)
  }
  const x = Buffer.from(Array.from({length:1207},(_,i)=>i%12))
  const cases = [...dx.trials(x)]
  assert(cases.some(t=>t.name==='second-12'))
  assert([...dx.trials(x,{presets:false})].every(t=>t.packet[3]!==0))
  for (const {packet:p} of cases) {
    for (const index of [0,3,7,8,40]) {
      const bad = Buffer.from(p)
      bad[index]^=255
      await assert.rejects(dx.decode(bad))
    }
    await assert.rejects(dx.decode(p.subarray(0,-1)))
    await assert.rejects(dx.decode(Buffer.concat([p,Buffer.of(0)])))
    const short = Buffer.from(p)
    short.writeUInt32LE(16,4)
    await assert.rejects(dx.decode(short))
    if (p[3]) {
      const bad = Buffer.from(p)
      bad[40]=0
      await assert.rejects(dx.decode(bad))
    }
  }
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'dx2-'))
  try {
    function run(...args) {
      return spawnSync(process.execPath,[require.resolve('../experiments/dx2.cjs'),...args],{cwd:dir}).status
    }
    const file = name=>path.join(dir,name)
    fs.writeFileSync(file('in'),x)
    assert.equal(run('pack','in','packet','--no-presets'),0)
    assert.equal(run('restore','packet','out'),0)
    assert.deepEqual(fs.readFileSync(file('out')),x)
    assert.equal(run('restore','packet','in'),1)
    assert.deepEqual(fs.readFileSync(file('in')),x)
    fs.writeFileSync(file('bad'),cases[0].packet.subarray(0,-1))
    assert.equal(run('restore','bad','failed'),1)
    assert(!fs.existsSync(file('failed')))
  } finally { fs.rmSync(dir,{recursive:true,force:true}) }
  console.log('PASS',count,'DX2 candidates, malformed packets, selector and CLI')
}
test().catch(e=>{console.error(e);process.exitCode=1})
