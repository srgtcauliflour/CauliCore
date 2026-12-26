// Reproduce timings locally. No wall-clock expectations in the test suite.
const assert = require('node:assert/strict')
const os = require('node:os')
const {deflateSync} = require('node:zlib')
const {train,test} = require('./corpus.cjs')
const {manifest,evaluation} = require('./evaluate.cjs')
const {fresh:previous} = require('./blocks.cjs')
const dx2 = require('./dx2.cjs')
const dx3 = require('./dx3.cjs')

function randomBytes(n,seed) {
  const b=Buffer.alloc(n)
  for (let i=0;i<n;i++) {
    seed=(Math.imul(1103515245,seed)+12345)>>>0
    b[i]=seed>>>24
  }
  return b
}
function fields(count) {
  const data=Buffer.alloc(count*6)
  for (let i=0;i<count;i++) {
    data.writeUInt32LE(i*75+4100,i*6)
    data.writeInt16LE((i%503)-251,i*6+4)
  }
  return data
}
function raster(n) {
  const data=Buffer.alloc(n*3)
  for (let i=0;i<n;i++) {
    data[i*3]=i
    data[i*3+1]=i>>7
    data[i*3+2]=i+(i>>7)
  }
  return data
}
const log=Buffer.from(Array.from({length:430},(_,i)=>
  'frame='+i+' duration='+((i%29)+1)+'ms quality='+(i%3===1?'bad':'good')+'\r\n').join(''))
const fresh={
  'mixed-telemetry':[Buffer.concat([randomBytes(3531,84),fields(2107),randomBytes(7909,377)])],
  'image-and-index':[Buffer.concat([raster(5331),fields(623),randomBytes(4287,185)])],
  'log-and-stream':[Buffer.concat([log,deflateSync(randomBytes(22331,772)),raster(7101)])],
  'cross-region':[Buffer.concat([fields(9531),randomBytes(20311,504),raster(17503),log])],
  'short-bursts':[Buffer.concat(Array.from({length:18},(_,i)=>
    Buffer.concat([fields(103),randomBytes(410+i,201+i)])))],
  'solid-control':[Buffer.alloc(27115,0xf0)],
  'opaque-control':[randomBytes(50177,88)]
}

function median(times) {
  return times.slice().sort((a,b)=>a-b)[Math.floor(times.length/2)]
}
async function compare({data,...id},rounds) {
  const row={...id,original:data.length}
  const trials={whole:()=>dx2.encode(data),aligned:()=>data.length>1024 ? dx3.blocks(data) : null,
    fast:()=>data.length>1024 ? dx3.blocks(data,'fast') : null}
  const packets={}, times={}, cpu={}
  for (const key of Object.keys(trials)) {
    times[key]=[]
    cpu[key]=[]
  }
  for (let pass=0;pass<rounds;pass++) {
    const order=['whole','aligned','fast']
    order.push(...order.splice(0,pass))
    for (const key of order) {
      const usage=process.cpuUsage()
      const start=performance.now()
      const packet=await trials[key]()
      const elapsed=performance.now()-start
      const used=process.cpuUsage(usage)
      times[key].push(elapsed)
      cpu[key].push((used.user+used.system)/1000)
      if (pass) assert.deepEqual(packet,packets[key])
      else {
        packets[key]=packet
        if (packet) assert.deepEqual(await dx3.decode(packet),data)
      }
    }
  }
  row.whole=packets.whole.length
  for (const key of Object.keys(trials)) {
    row[key+'Ms']=median(times[key])
    row[key+'CpuMs']=median(cpu[key])
    if (key==='whole') continue
    row[key]=Math.min(row.whole,packets[key]?.length ?? Infinity)
    row[key+'Layout']=packets[key] ? [...dx3.records(packets[key])] : []
  }
  row.best=Math.min(row.aligned,row.fast)
  row.gained=Math.max(0,row.aligned-row.fast)
  row.missed=Math.max(0,row.fast-row.aligned)
  return row
}
async function run() {
  const rounds=process.argv.includes('--check') ? 1 : 3
  const report={rounds,node:process.version,zlib:process.versions.zlib,platform:process.platform,
    arch:process.arch,cpu:os.cpus()[0].model}
  const used=manifest({...train,...test})
  for (const [name,set] of Object.entries({evaluation,previous,fresh})) {
    const rows=[], files=manifest(set)
    for (const f of files) {
      assert(!used.some(t=>t.family===f.family || t.sha256===f.sha256))
      try { rows.push(await compare(f,rounds)) }
      catch(e) {
        rows.push({family:f.family,revision:f.revision,failure:String(e)})
        process.exitCode=1
      }
    }
    used.push(...files)
    const ok=rows.filter(r=>!r.failure)
    const totals={verified:ok.length,failures:rows.length-ok.length}
    for (const k of ['original','whole','aligned','fast','best','gained','missed',
      'wholeMs','alignedMs','fastMs','wholeCpuMs','alignedCpuMs','fastCpuMs']) {
      totals[k]=ok.reduce((sum,r)=>sum+r[k],0)
    }
    report[name]={totals,rows}
  }
  report.processPeakKiB=process.resourceUsage().maxRSS
  if (rounds===1 && !process.exitCode) console.log('PASS DX3 boundary search comparison')
  else console.log(JSON.stringify(report,null,2))
}
module.exports={fresh}
if (require.main===module) run().catch(e=>{console.error(e);process.exitCode=1})
