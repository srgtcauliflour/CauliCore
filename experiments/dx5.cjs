// Offline, experimental selector. Only references into the decoded prefix.
const {deflateSync} = require('node:zlib')
const {MAX} = require('..')
const dx2 = require('./dx2.cjs')
const dx3 = require('./dx3.cjs')
const dx4 = require('./dx4.cjs')
const MIN=1024, LIMIT=65536
const magic=Buffer.from('DX5')

// Index six-byte patterns relative to their first value. Uniform changes in
// brightness or sample level preserve the key. Collisions only propose trials.
function key(x,i) {
  let v=0
  for (let j=1;j<=5;j++) v=Math.imul(v^((x[i+j]-x[i])&255),16777619)
  return v>>>14
}

// Extend the first and last anchors through light edits. Stop after a run of
// unrelated bytes. Neither a vote nor this heuristic can authorise a copy.
function extend(x,at,step,distance,limit) {
  const delta=(x[at]-x[at-distance])&255
  let best=at
  for (let i=at+step; i!==limit && Math.abs(i-at)<=256; i+=step) {
    if (((x[i]-x[i-distance])&255)===delta) best=i
    else if (Math.abs(i-best)>=12) break
  }
  return best
}

function similar(x) {
  if (x.length<2*MIN) return []
  const slots=new Uint32Array(1<<18)
  const runs=[]
  let anchor=0
  for (let base=MIN;base<x.length;base+=MIN) {
    const votes=new Map()
    const end=Math.min(base+MIN,x.length-5)
    let winner
    for (let i=base;i<end;i++) {
      while (anchor<=i-MIN) {
        const k=key(x,anchor)
        if (!slots[k]) slots[k]=anchor+1
        // Avoid repeatedly sampling the same field in power-of-two records.
        anchor+=61
      }
      const source=slots[key(x,i)]-1
      if (source<0) continue
      const distance=i-source
      let hit=votes.get(distance)
      if (!hit) {
        hit={distance,first:i,count:0}
        votes.set(distance,hit)
      }
      hit.last=i
      hit.count++
      if (!winner || hit.count>winner.count) winner=hit
    }
    if (!winner || winner.count<3) continue
    const prev=runs.at(-1)
    if (prev && prev.distance===winner.distance && winner.first-prev.last<MIN) {
      prev.last=winner.last
    } else runs.push(winner)
  }
  const spans=[]
  for (const {distance,first,last} of runs) {
    const start=extend(x,first,-1,distance,distance-1)
    const end=extend(x,last,1,distance,x.length)+1
    if (end-start>=MIN) spans.push({start,length:end-start,source:start-distance})
  }
  return spans
}

// Split a proposal so a source never overlaps its destination. The last
// piece may borrow bytes from its neighbour to meet the record minimum.
function references(x,bounded) {
  const entries=new Map()
  const proposals=[...dx4.matches(x),...similar(x)]
  // Isolated short hits can still be valuable. Only filter them when the
  // proposal density exceeds one per 16 KiB (with three free per file).
  const dense=proposals.length>Math.max(3,Math.ceil(x.length/16384))
  for (const span of proposals) {
    if (bounded && dense && span.length<4096) continue
    let {start,length,source}=span
    const cap=Math.min(LIMIT,start-source)
    while (length>=MIN) {
      let n=Math.min(cap,length)
      if (length>n && length-n<MIN && length>=2*MIN) n=length-MIN
      if (!entries.has(start)) entries.set(start,[])
      const list=entries.get(start)
      if (!list.some(r=>r.length===n && r.source===source)) list.push({length:n,source})
      start+=n
      source+=n
      length-=n
    }
  }
  return entries
}

function referenceBlock(x,start,{length,source}) {
  const diff=Buffer.alloc(length)
  let changed=false
  for (let i=0;i<length;i++) {
    diff[i]=x[start+i]-x[source+i]
    if (diff[i]) changed=true
  }
  const offset=Buffer.alloc(3)
  offset.writeUIntLE(source,0,3)
  const body=changed ? Buffer.concat([offset,deflateSync(diff)]) : offset
  if (body.length>=length) return null
  return {mode:changed?6:5,width:0,length,body,cost:6+body.length}
}

// Shortest paths over the same candidate cuts, with and without method 6.
// Try neighbouring cuts and the next two 32 KiB grid points. The grid keeps
// a literal path available even if every proposed reference is rejected.
function plan(x,baseline,bounded,stats,trial) {
  if (!(x instanceof Uint8Array) || !x.length || x.length>MAX) throw Error('Invalid input size')
  // Only cap the incremental work after the complete DX4 baseline.
  if (bounded && baseline.length*8<=x.length) return {}
  const refs=references(x,bounded)
  if (!refs.size) return {}
  // Preserve useful portions of a winning DX3/DX4 plan. Only take framing
  // from the locally generated candidate for this same input.
  const existing=new Map()
  if (baseline && ['DX3','DX4'].includes(baseline.toString('ascii',0,3))) {
    for (const r of dx3.records(baseline,baseline[2]-48)) {
      const body=baseline.subarray(r.offset,r.offset+r.bytes)
      existing.set(r.start,{...r,body,cost:6+r.bytes})
    }
  }
  const grid=LIMIT/2
  const points=new Set([0,x.length,...existing.keys()])
  for (let i=grid;i<x.length;i+=grid) points.add(i)
  for (const [start,list] of refs) {
    points.add(start)
    for (const r of list) points.add(start+r.length)
  }
  const cuts=[...points].sort((a,b)=>a-b)
  const exact=new Map([[0,{cost:0}]])
  const delta=new Map([[0,{cost:0}]])
  for (let i=0;i<cuts.length-1;i++) {
    const start=cuts[i]
    if (!delta.has(start)) continue
    function offer(block) {
      const end=start+block.length
      for (const paths of [exact,delta]) {
        if (paths===exact && block.mode===6) continue
        const prefix=paths.get(start)
        if (!prefix) continue
        const cost=prefix.cost+block.cost
        if (cost<(paths.get(end)?.cost ?? Infinity)) paths.set(end,{cost,start,block})
      }
    }
    if (existing.has(start)) offer(existing.get(start))
    for (const ref of refs.get(start) || []) {
      const block=referenceBlock(x,start,ref)
      if (block) offer(block)
    }
    const next=(Math.floor(start/grid)+1)*grid
    const ends=new Set()
    // Keep long jumps on the fixed grid. Avoid re-compressing large,
    // heavily overlapping ranges at every closely spaced anchor.
    if (start%grid===0) {
      ends.add(Math.min(next,x.length))
      ends.add(Math.min(next+grid,x.length))
    }
    for (let j=i+1;j<cuts.length && j<=i+3;j++) ends.add(cuts[j])
    for (const end of ends) {
      if (end-start>LIMIT || (end-start<MIN && end!==x.length)) continue
      const length=end-start
      if (bounded) {
        // Identical independent blocks are already available. A record
        // costs at least seven bytes, including the smallest possible body.
        const old=existing.get(start)
        if (old && old.mode<5 && old.length===length) continue
        if ([exact,delta].every(paths=>!paths.has(start) ||
            paths.get(start).cost+7 >= (paths.get(end)?.cost ?? Infinity))) continue
        if (stats.trialBytes+length>stats.budget) {
          // Keep a path to the end even after reaching the trial limit.
          offer({mode:0,width:0,length,body:x.subarray(start,end),cost:6+length})
          stats.rawFallbacks++
          continue
        }
      }
      stats.trialBytes+=length
      stats.trials++
      offer(trial(x.subarray(start,end)))
    }
  }
  function finish(paths) {
    const nodes=[]
    let version=3
    for (let pos=x.length;pos;) {
      const {start,block}=paths.get(pos)
      if (block.mode===6) version=5
      else if (block.mode===5 && version<4) version=4
      nodes.push(block)
      pos=start
    }
    return dx3.assemble(x,nodes.reverse(),version)
  }
  return {selective:finish(exact),differential:finish(delta)}
}

function search(x,baseline,bounded,trial=dx3.leaf) {
  const start=performance.now()
  const stats={budget:bounded ? 2*x.length+LIMIT : null,trials:0,trialBytes:0,rawFallbacks:0}
  const {selective,differential}=x.length<2*MIN ? {} : plan(x,baseline,bounded,stats,trial)
  const exact=selective && selective.length<baseline.length ? selective : baseline
  const selected=differential && differential.length<exact.length ? differential : exact
  return {baseline,selective,differential,exact,selected,stats,searchMs:performance.now()-start}
}
async function compare(x,options={}) {
  const start=performance.now()
  const cache=require('./cache.cjs').createCache(x,dx3.leaf,options.cacheBytes)
  const baseline=await dx4.encode(x,options,cache.trial)
  const baselineMs=performance.now()-start
  return {...search(x,baseline,options.bounded===true,cache.trial),baselineMs,cache:cache.stats}
}
// Share one baseline when measuring both strategies. Reverse ordering on
// alternate samples to reduce timing bias.
async function compareBudgets(x,reverse=false) {
  const start=performance.now()
  const baseline=await dx4.encode(x)
  const result={baselineMs:performance.now()-start}
  for (const key of reverse ? ['bounded','full'] : ['full','bounded']) {
    result[key]=search(x,baseline,key==='bounded')
  }
  return result
}
async function encode(x,options) {
  return (await compare(x,options)).selected
}
async function decode(packet) {
  if (!(packet instanceof Uint8Array) || packet.length>2*MAX) throw Error('Invalid packet size')
  const p=Buffer.from(packet.buffer,packet.byteOffset,packet.byteLength)
  return p.subarray(0,3).equals(magic) ? dx3.restoreBlocks(p,5) : dx4.decode(p)
}
// Keep the path optimiser private so callers cannot inject unrelated packets.
module.exports={encode,decode,similar,compare,compareBudgets}
if (require.main===module) dx2.main(module.exports).catch(e=>{console.error(e.message);process.exitCode=1})
