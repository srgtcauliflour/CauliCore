// Synthetic comparison. No external base files, network or installed new tables.
const assert = require('node:assert/strict')
const os = require('node:os')
const {train,test} = require('./corpus.cjs')
const {manifest,evaluation} = require('./evaluate.cjs')
const {fresh:mixed} = require('./blocks.cjs')
const {fresh:unaligned} = require('./search.cjs')
const {fresh:repeats,noise} = require('./reuse.cjs')
const dx4 = require('./dx4.cjs')
const dx5 = require('./dx5.cjs')

function pair(n,seed,change,gap) {
  const a=noise(n,seed)
  return Buffer.concat([noise(173,seed+1),a,noise(gap,seed+2),a.map(change)])
}
const table=noise(14587,313)
const counters=Buffer.from(Array.from({length:43523},(_,i)=>i%4 ? 0 : i>>2))
const fresh={
  'counter-and-table':[Buffer.concat([table,counters,table])],
  'regular-edits':[pair(19731,531,(v,i)=>v+(i%64===0?3:0),47123)],
  'offset-channel':[pair(23401,941,v=>v+123,35017)],
  'large-revision':[pair(73571,638,(v,i)=>i%23 ? v : v+(i%197),27441)],
  'sparse-runs':[pair(29173,44,(v,i)=>i%763<12 ? i : v,6063)],
  'unrelated':[noise(69071,714)],
  'uniform':[Buffer.alloc(44007,23)]
}

async function measure({data,...id}) {
  const {baseline,selective,differential,exact,selected,baselineMs,searchMs}=await dx5.compare(data)
  for (const p of [baseline,selective,differential]) {
    if (p) assert.deepEqual(await dx5.decode(p),data)
  }
  assert(selected.length<=exact.length && exact.length<=baseline.length)
  const format=selected.toString('ascii',0,3)
  if (format!=='DX5') assert.deepEqual(await dx4.decode(selected),data)
  return {...id,original:data.length,baseline:baseline.length,exact:exact.length,
    selected:selected.length,format,printableEstimate:4+Math.ceil(8*selected.length/6),
    forcedExact:selective?.length ?? null,forcedDelta:differential?.length ?? null,
    exactSaved:baseline.length-exact.length,deltaSaved:exact.length-selected.length,baselineMs,searchMs}
}

async function run() {
  const report={node:process.version,zlib:process.versions.zlib,platform:os.platform(),
    arch:os.arch(),cpu:os.cpus()[0].model}
  const used=manifest({...train,...test})
  for (const [name,set] of Object.entries({evaluation,mixed,unaligned,repeats,fresh})) {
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
    for (const key of ['original','baseline','exact','selected','exactSaved','deltaSaved','baselineMs','searchMs']) {
      totals[key]=ok.reduce((s,r)=>s+r[key],0)
    }
    report[name]={totals,rows}
  }
  report.peakKiB=process.resourceUsage().maxRSS
  if (process.argv.includes('--check') && !process.exitCode) console.log('PASS selective and differential comparison')
  else console.log(JSON.stringify(report,null,2))
}
module.exports={fresh}
if (require.main===module) run().catch(e=>{console.error(e);process.exitCode=1})
