// Run each policy in a fresh process for independent peak RSS measurements.
const {manifest,evaluation}=require('./evaluate.cjs')
const {cutoff,fresh}=require('./budget.cjs')
const dx5=require('./dx5.cjs')
const assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const {execFileSync}=require('node:child_process')

async function measure(bounded,cacheBytes) {
  const sets=[evaluation,...['blocks','search','reuse','differential'].map(
    name=>require('./'+name+'.cjs').fresh),cutoff,fresh]
  const totals={bounded,cacheBytes,files:0,bytes:0,hits:0,misses:0,evictions:0,
    peakBytes:0,peakEntries:0,baselineMs:0,totalMs:0}
  const hashes=[]
  for (const set of sets) for (const {data} of manifest(set)) {
    const {selected,cache,baselineMs,searchMs}=await dx5.compare(data,{bounded,cacheBytes})
    assert.deepEqual(await dx5.decode(selected),data)
    hashes.push(createHash('sha256').update(selected).digest('hex'))
    totals.files++
    totals.bytes+=selected.length
    totals.baselineMs+=baselineMs
    totals.totalMs+=baselineMs+searchMs
    for (const k of ['hits','misses','evictions']) totals[k]+=cache[k]
    for (const k of ['peakBytes','peakEntries']) totals[k]=Math.max(totals[k],cache[k])
  }
  console.log(JSON.stringify({hashes,...totals,rssKiB:process.resourceUsage().maxRSS}))
}
if (process.argv.length===4) measure(process.argv[2]==='true',Number(process.argv[3]))
else for (const bounded of [false,true]) {
  let expected
  for (const limit of bounded ? [1048576,0] : [0,1048576]) {
    const {hashes,...result}=JSON.parse(execFileSync(process.execPath,
      [__filename,String(bounded),String(limit)],{encoding:'utf8'}))
    if (expected) assert.deepEqual(hashes,expected)
    expected=hashes
    console.log(JSON.stringify(result))
  }
}
