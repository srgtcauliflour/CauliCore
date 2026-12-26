// Optional slow boundary check. Pass the path to the C test peer.
const dx3 = require('../experiments/dx3.cjs')
const dx2 = require('../experiments/dx2.cjs')
const {MAX} = require('..')
const {spawnSync} = require('node:child_process')
const assert = require('node:assert/strict')

async function run() {
  assert(process.argv[2],'Pass the dx2_planes executable path')
  const search=process.argv[3] ?? 'aligned'
  assert(['fast','aligned'].includes(search))
  const x=Buffer.alloc(MAX)
  let seed=340
  for (let i=0;i<x.length;i++) {
    seed^=seed<<13
    seed^=seed>>>17
    seed^=seed<<5
    x[i]=i%131072<65536 ? seed>>>24 : (i>>2)*(i%4+1)+(i>>7)
  }
  const start=performance.now()
  const whole=await dx2.encode(x)
  const mid=performance.now()
  const blocks=dx3.blocks(x,search)
  const end=performance.now()
  assert.deepEqual(await dx3.decode(blocks),x)
  const native=spawnSync(process.argv[2],[],{input:blocks,maxBuffer:MAX+1024})
  if (native.error) throw native.error
  assert.equal(native.status,0)
  assert.deepEqual(native.stdout,x)
  await assert.rejects(dx3.encode(Buffer.alloc(MAX+1)))
  console.log({search,source:x.length,whole:whole.length,blocks:blocks.length,
    records:[...dx3.records(blocks)].length,wholeMs:mid-start,blocksMs:end-mid,
    peakKiB:process.resourceUsage().maxRSS})
}
run().catch(e=>{console.error(e);process.exitCode=1})
