const assert = require('node:assert/strict')
const {spawnSync} = require('node:child_process')
const dx = require('../experiments/dx2.cjs')
const {test} = require('../experiments/corpus.cjs')
const peer = process.argv[2]
function native(input,args=[],status=0) {
  const result = spawnSync(peer,args,{input})
  if (result.error) throw result.error
  assert.equal(result.status,status,result.stderr.toString())
  if (status) assert.equal(result.stdout.length,0)
  return result.stdout
}
async function run() {
  let count=0
  const x = Buffer.from(Array.from({length:1543},(_,i)=>i%12))
  for (const data of [x,test.adc[0],Buffer.from(test['door-events'][2])]) {
    for (const {packet} of dx.trials(data,{presets:false})) {
      assert.deepEqual(native(packet),data)
      const other = native(data,[String(packet[3]),String(packet[40])])
      assert.deepEqual(await dx.decode(other),data)
      count++
    }
  }
  const p = [...dx.trials(x)].find(t=>t.name==='second-12').packet
  for (const index of [0,3,7,8,40]) {
    const bad=Buffer.from(p)
    bad[index]^=255
    native(bad,[],1)
  }
  native(Buffer.concat([p,Buffer.of(0)]),[],1)
  native(p.subarray(0,-1),[],1)
  native(dx.trials(x).next().value.packet,[],1)
  console.log('PASS',count,'bidirectional DX2 plane trials and 8 native rejections')
}
run().catch(e=>{console.error(e);process.exitCode=1})
