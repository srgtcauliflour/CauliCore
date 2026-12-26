// Measure only the incremental DX5 work against a shared DX4 baseline.
const assert=require('node:assert/strict')
const os=require('node:os')
const {manifest,evaluation}=require('./evaluate.cjs')
const {train,test}=require('./corpus.cjs')
const {fresh:mixed}=require('./blocks.cjs')
const {fresh:unaligned}=require('./search.cjs')
const {fresh:repeats,noise}=require('./reuse.cjs')
const {fresh:edits}=require('./differential.cjs')
const dx5=require('./dx5.cjs')

function versionPair(n,seed) {
  const x=noise(n,seed)
  const revision=x.map((b,i)=>i%37 ? b : b+31)
  return Buffer.concat([x,noise(37141,seed+1),revision])
}
const periodic=Buffer.from(Array.from({length:86017},(_,i)=>(i%4079)>>3))
const cutoff={
  'cutoff-pairs':[3072,4095,4096,4213,8192].map((n,i)=>versionPair(n,835+i*7)),
  'periodic-control':[periodic],
  'noise-control':[noise(83000,291)]
}
// A second set after tuning on the cutoff cases. Vary how many similar
// spans compete within one file, including closely spaced small matches.
const fresh={
  'clustered-revisions':[2,5,9].map(count=>{
    const originals=Array.from({length:count},(_,i)=>noise(2397+i*473,437+i))
    const updates=originals.map((src,i)=>src.map((v,j)=>j%(43+i) ? v : v+3))
    return Buffer.concat([...originals,noise(40013,71),...updates])
  }),
  'small-shift':[versionPair(2833,419)],
  'rare-revision':[versionPair(12817,1237)],
  'blank-control':[Buffer.alloc(35000)]
}
async function measure({family,revision,sha256,data},reverse) {
  const {full,bounded,baselineMs}=await dx5.compareBudgets(data,reverse)
  const row={family,revision,sha256,original:data.length,baseline:full.baseline.length,baselineMs}
  for (const [key,result] of Object.entries({full,bounded})) {
    assert(result.selected.length<=row.baseline)
    for (const packet of [result.selected,result.selective,result.differential]) {
      if (packet) assert.deepEqual(await dx5.decode(packet),data)
    }
    row[key]=result.selected.length
    row[key+'Ms']=result.searchMs
    row[key+'TrialBytes']=result.stats.trialBytes
    row[key+'Trials']=result.stats.trials
  }
  assert(bounded.stats.trialBytes<=bounded.stats.budget)
  row.budget=bounded.stats.budget
  row.rawFallbacks=bounded.stats.rawFallbacks
  row.missed=Math.max(0,row.bounded-row.full)
  row.gained=Math.max(0,row.full-row.bounded)
  return row
}
async function run() {
  const report={node:process.version,zlib:process.versions.zlib,cpu:os.cpus()[0].model,
    platform:process.platform,arch:process.arch}
  const used=manifest({...train,...test})
  let i=0
  for (const [name,set] of Object.entries({evaluation,mixed,unaligned,repeats,edits,cutoff,fresh})) {
    const files=manifest(set),rows=[]
    for (const f of files) {
      assert(!used.some(t=>t.family===f.family || t.sha256===f.sha256))
      try { rows.push(await measure(f,i++%2===1)) }
      catch (e) {
        rows.push({family:f.family,revision:f.revision,failure:String(e)})
        process.exitCode=1
      }
    }
    used.push(...files)
    const ok=rows.filter(r=>!r.failure)
    const totals={verified:ok.length,failures:rows.length-ok.length}
    for (const k of ['original','baseline','full','bounded','missed','gained','baselineMs',
      'fullMs','boundedMs','fullTrials','boundedTrials','fullTrialBytes','boundedTrialBytes','rawFallbacks']) {
      totals[k]=ok.reduce((s,r)=>s+r[k],0)
    }
    report[name]={rows,totals}
  }
  report.peakKiB=process.resourceUsage().maxRSS
  if (process.argv.includes('--check') && !process.exitCode) console.log('PASS full and bounded DX5 comparisons')
  else console.log(JSON.stringify(report,null,2))
}
module.exports={cutoff,fresh}
if (require.main===module) run().catch(e=>{console.error(e);process.exitCode=1})
