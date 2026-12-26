// The old pilot is development data. Keep the final source families separate.
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const os = require('node:os')
const {deflateSync} = require('node:zlib')
const core = require('..')
const dx = require('./dx2.cjs')
const {train,test:development} = require('./corpus.cjs')
const digest = x=>createHash('sha256').update(x).digest('hex')
function sequence(n,seed) {
  const out = Buffer.alloc(n)
  for (let i=0;i<n;i++) {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0
    out[i]=seed>>>24
  }
  return out
}
function readings(count) {
  const b = Buffer.alloc(count*12)
  const jitter = sequence(count,901)
  for (let i=0;i<count;i++) {
    b.writeUInt32LE(900000+i*50,12*i)
    b.writeInt16LE((i%200)-100,12*i+4)
    b.writeUInt16LE(481+(jitter[i]&15),12*i+6)
    b.writeUInt32LE(100000-i*3,12*i+8)
  }
  return b
}
function pixels() {
  const b = Buffer.alloc(96*64*3)
  for (let i=0;i<b.length;i+=3) {
    const x = (i/3)%96, y=Math.floor(i/288)
    b[i]=x*2
    b[i+1]=y*3
    b[i+2]=x+y
  }
  return b
}
const evaluation = {
  'buoy-records':[readings(29),readings(1024)],
  'rgb-gradient':[pixels()],
  'motor-speed':[Buffer.from(Array.from({length:4001},(_,i)=>i%2 ? i>>8 : i+(i%23===0?2:0)))],
  'parcel-scan':[1,30].map(n=>Array.from({length:n},(_,i)=>
    JSON.stringify({timestamp:1910101010+i,device:'scanner',parcel:i,status:'received'})).join('\r\n')),
  'museum':['<!DOCTYPE html><html lang="en"><head><title>Opening times</title></head><body>Free entry</body></html>'],
  'route-code':['export function distance(a, b) {\n  return Math.hypot(a.x-b.x, a.y-b.y)\n}\n'],
  'postcard':['G’day from the Limestone Coast! 🌊\r\n'],
  'compressed':[deflateSync(sequence(8192,998))],
  'opaque':[sequence(16000,487)]
}
function manifest(groups) {
  return Object.entries(groups).flatMap(([family,items])=>items.map((item,i)=>{
    const data=Buffer.from(item)
    return {family,revision:i+1,sha256:digest(data),data}
  }))
}
async function measure({data,...meta}) {
  const start=performance.now()
  const baseline=Buffer.from(await core.encode(data))
  const mid=performance.now()
  assert.deepEqual(Buffer.from(await core.decode(baseline)),data)
  const baselineEnd=performance.now()
  const candidates={}
  let best=baseline, method='FC1', planes=baseline.length, presets=baseline.length
  let searchMs=0
  const it=dx.trials(data)
  for (;;) {
    const before=performance.now()
    const result=it.next()
    searchMs+=performance.now()-before
    if (result.done) break
    const {packet,name}=result.value
    assert.deepEqual(await dx.decode(packet),data)
    candidates[name]=packet.length
    if (packet[3]) planes=Math.min(planes,packet.length)
    else presets=Math.min(presets,packet.length)
    if (packet.length<best.length) { best=packet; method=name }
  }
  assert.deepEqual(await dx.encode(data),best)
  const t=performance.now()
  const out=await dx.decode(best)
  const end=performance.now()
  assert.deepEqual(out,data)
  return {...meta,original:data.length,fc1:baseline.length,fc1Mode:baseline[3],presets,planes,
    selected:best.length,method,chars:4+Math.ceil(8*best.length/6),saved:baseline.length-best.length,
    fc1EncodeMs:mid-start,fc1DecodeMs:baselineEnd-mid,searchMs,decodeMs:end-t,candidates}
}
async function run() {
  const seen=new Set(), hashes=new Set(), results={}
  for (const [split,groups] of Object.entries({train,development,evaluation})) {
    const files=manifest(groups)
    for (const f of files) {
      assert(!seen.has(f.family) && !hashes.has(f.sha256),'Overlapping splits')
    }
    for (const f of files) { seen.add(f.family); hashes.add(f.sha256) }
    if (split==='train') continue
    const rows=[]
    for (const f of files) {
      try { rows.push(await measure(f)) }
      catch (e) {
        rows.push({family:f.family,revision:f.revision,failure:String(e)})
        process.exitCode=1
      }
    }
    const ok=rows.filter(f=>!f.failure)
    const totals={}
    for (const key of ['original','fc1','presets','planes','selected','saved','fc1EncodeMs','searchMs','fc1DecodeMs','decodeMs']) {
      totals[key]=ok.reduce((s,f)=>s+f[key],0)
    }
    const benefit=totals.planes-totals.selected
    totals.presetBreakEven=benefit ? Math.ceil(ok.length*dx.presets.reduce((s,t)=>s+t.bytes,0)/benefit) : null
    results[split]={totals,verified:ok.length,failures:rows.length-ok.length,rows}
  }
  if (process.argv.includes('--check') && !process.exitCode) {
    console.log('PASS DX2 development and evaluation splits')
    return
  }
  console.log(JSON.stringify({node:process.version,zlib:process.versions.zlib,platform:os.platform(),
    arch:os.arch(),cpu:os.cpus()[0].model,peakKiB:process.resourceUsage().maxRSS,
    presets:dx.presets,...results},null,2))
}
module.exports={evaluation,manifest}
if (require.main===module) run().catch(e=>{console.error(e);process.exitCode=1})
