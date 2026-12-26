// Compare against the strongest whole-file candidate, including previous losses.
const assert = require('node:assert/strict')
const os = require('node:os')
const {deflateSync} = require('node:zlib')
const {evaluation,manifest} = require('./evaluate.cjs')
const {train,test} = require('./corpus.cjs')
const dx2 = require('./dx2.cjs')
const dx3 = require('./dx3.cjs')
const core = require('..')

function noise(n,seed) {
  const data=Buffer.alloc(n)
  for (let i=0;i<n;i++) {
    seed^=seed<<13
    seed^=seed>>>17
    seed^=seed<<5
    data[i]=seed>>>24
  }
  return data
}
function samples(n,stride) {
  const b=Buffer.alloc(n)
  for (let i=0;i<n;i++) {
    const row=Math.floor(i/stride), field=i%stride
    b[i]=row*(field+1)+(row>>>5)+field*43
  }
  return b
}
function log(n) {
  return Buffer.from(Array.from({length:n},(_,i)=>
    JSON.stringify({seq:i,channel:i%5,label:'samples',value:i%17})).join('\n'))
}
const fresh={
  'aligned':[Buffer.concat([samples(8192,4),noise(8192,881),samples(8192,2)])],
  'offset':[Buffer.concat([noise(137,42),samples(10523,4),log(71),noise(5003,138)])],
  'archive':[Buffer.concat([log(251),deflateSync(noise(32113,819)),samples(14532,8)])],
  'changing-width':[Buffer.concat([samples(16384,2),samples(16384,4),samples(16384,8)])],
  'long-mixed':[Buffer.concat([noise(72003,173),samples(97013,4),log(953)])],
  'uniform-log':[log(410)],
  'uniform-noise':[noise(65539,22)],
  'repeated-noise':[Buffer.concat(Array(8).fill(noise(6047,32)))]
}

async function measure({data,...id}) {
  const t0=performance.now()
  const whole=await dx2.encode(data)
  const t1=performance.now()
  const candidate=dx3.blocks(data)
  const t2=performance.now()
  const selected=data.length>1024 && candidate.length<whole.length ? candidate : whole
  const restored=await dx3.decode(selected)
  const t3=performance.now()
  assert.deepEqual(restored,data)
  assert.deepEqual(await dx3.decode(candidate),data)
  assert.deepEqual(await dx3.encode(data),selected)
  return {...id,original:data.length,fc1:(await core.encode(data)).length,
    whole:whole.length,blocks:candidate.length,selected:selected.length,
    saved:whole.length-selected.length,format:selected.toString('ascii',0,3),
    printableEstimate:4+Math.ceil(selected.length*8/6),
    wholeMs:t1-t0,blockSearchMs:t2-t1,decodeMs:t3-t2,
    layout:[...dx3.records(candidate)]}
}

async function run() {
  const report={node:process.version,zlib:process.versions.zlib,platform:process.platform,
    arch:process.arch,cpu:os.cpus()[0].model}
  const used=manifest({...train,...test})
  for (const [name,set] of Object.entries({previous:evaluation,fresh})) {
    const files=manifest(set)
    const rows=[]
    for (const f of files) {
      assert(!used.some(t=>t.family===f.family || t.sha256===f.sha256))
      try { rows.push(await measure(f)) }
      catch (e) {
        rows.push({family:f.family,revision:f.revision,failure:String(e)})
        process.exitCode=1
      }
    }
    used.push(...files)
    const ok=rows.filter(r=>!r.failure)
    const totals={verified:ok.length,failures:rows.length-ok.length,wins:ok.filter(r=>r.saved>0).length}
    for (const key of ['original','fc1','whole','blocks','selected','saved','wholeMs','blockSearchMs','decodeMs']) {
      totals[key]=ok.reduce((sum,r)=>sum+r[key],0)
    }
    report[name]={totals,rows}
  }
  report.processPeakKiB=process.resourceUsage().maxRSS
  if (process.argv.includes('--check') && !process.exitCode) {
    console.log('PASS DX3 previous and fresh benchmarks')
    return
  }
  console.log(JSON.stringify(report,null,2))
}
module.exports={fresh}
if (require.main===module) run().catch(e=>{console.error(e);process.exitCode=1})
