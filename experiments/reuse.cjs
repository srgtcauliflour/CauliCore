// Compare complete packets and retain the cost of losing candidates.
const assert = require('node:assert/strict')
const os = require('node:os')
const {train,test} = require('./corpus.cjs')
const {manifest,evaluation} = require('./evaluate.cjs')
const {fresh:mixed} = require('./blocks.cjs')
const {fresh:unaligned} = require('./search.cjs')
const dx3 = require('./dx3.cjs')
const dx4 = require('./dx4.cjs')

function noise(n,seed) {
  const x=Buffer.alloc(n)
  for (let i=0;i<n;i++) {
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    x[i]=seed>>>24
  }
  return x
}
function records(n) {
  const b=Buffer.alloc(12*n)
  for (let i=0;i<n;i++) {
    b.writeUInt32LE(82642+i*117,12*i)
    b.writeUInt32LE(i%237,12*i+4)
    b.writeUInt32LE(3257+i*19,12*i+8)
  }
  return b
}
const tile=noise(19831,882)
const edited=Buffer.from(tile)
edited.fill(0,5077,5209)
const blob=noise(68231,405)
const fresh={
  'shifted-tile':[Buffer.concat([noise(173,243),tile,records(5041),tile,noise(907,14)])],
  'partial-edit':[Buffer.concat([tile,records(4531),edited])],
  'multi-block':[Buffer.concat([blob,records(6290),blob])],
  'repeated-literal':[Buffer.concat([tile,noise(73457,64),tile])],
  'short-motif':[Buffer.concat(Array(97).fill(noise(331,456)))],
  'no-repeat':[noise(47017,244)],
  'constant':[Buffer.alloc(45237,227)]
}

async function measure({data,...id}) {
  const t0=performance.now()
  const baseline=await dx3.encode(data,{search:'best'})
  const t1=performance.now()
  const merged=data.length>1024 ? dx4.merged(data) : null
  const t2=performance.now()
  const reused=data.length>1024 ? dx4.reused(data) : null
  const t3=performance.now()
  let winner=baseline, choice='baseline'
  for (const [name,p] of Object.entries({baseline,merged,reused})) {
    if (!p) continue
    assert.deepEqual(await dx4.decode(p),data)
    if (p.length<winner.length) { winner=p; choice=name }
  }
  const afterMerge=Math.min(baseline.length,merged?.length ?? Infinity)
  const copies=reused ? [...dx3.records(reused,4)].filter(b=>b.mode===5) : []
  return {...id,original:data.length,baseline:baseline.length,forcedMerge:merged?.length ?? null,
    forcedReuse:reused?.length ?? null,selected:winner.length,choice,format:winner.toString('ascii',0,3),
    printableEstimate:4+Math.ceil(winner.length*8/6),mergeSaved:baseline.length-afterMerge,
    reuseSaved:afterMerge-winner.length,baselineMs:t1-t0,mergeMs:t2-t1,reuseMs:t3-t2,copies}
}
async function run() {
  const report={node:process.version,zlib:process.versions.zlib,platform:process.platform,
    arch:process.arch,cpu:os.cpus()[0].model}
  const used=manifest({...train,...test})
  for (const [name,set] of Object.entries({evaluation,mixed,unaligned,fresh})) {
    const rows=[],files=manifest(set)
    for (const f of files) {
      assert(!used.some(t=>t.family===f.family || t.sha256===f.sha256))
      try { rows.push(await measure(f)) }
      catch(e) {
        rows.push({family:f.family,revision:f.revision,failure:String(e)})
        process.exitCode=1
      }
    }
    used.push(...files)
    const ok=rows.filter(r=>!r.failure)
    const totals={verified:ok.length,failures:rows.length-ok.length}
    for (const key of ['original','baseline','selected','mergeSaved','reuseSaved','baselineMs','mergeMs','reuseMs']) {
      totals[key]=ok.reduce((s,r)=>s+r[key],0)
    }
    report[name]={totals,rows}
  }
  report.peakKiB=process.resourceUsage().maxRSS
  if (process.argv.includes('--check') && !process.exitCode) console.log('PASS merge and reuse comparison')
  else console.log(JSON.stringify(report,null,2))
}
module.exports={fresh,noise}
if (require.main===module) run().catch(e=>{console.error(e);process.exitCode=1})
