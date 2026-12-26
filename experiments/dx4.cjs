// Opt-in sender experiment. Merges still use DX3. Only exact within-file
// back-references need DX4. There is no external reference or shared cache.
const {MAX} = require('..')
const dx2 = require('./dx2.cjs')
const dx3 = require('./dx3.cjs')
const {boundaries} = require('./boundaries.cjs')
const MIN=1024, LIMIT=65536
const magic=Buffer.from('DX4')

// A region has at most nine fragments. Find the cheapest sequence of
// contiguous groups including every record header. Earlier starts win ties.
function mergeRegion(x,trial=dx3.leaf) {
  const ends=[0,...boundaries(x),x.length]
  const best=[{cost:0}]
  for (let end=1;end<ends.length;end++) {
    for (let start=0;start<end;start++) {
      if (best[end] && best[start].cost+7>=best[end].cost) continue
      const block=trial(x.subarray(ends[start],ends[end]))
      const cost=best[start].cost+block.cost
      if (!best[end] || cost<best[end].cost) best[end]={cost,start,block}
    }
  }
  const blocks=[]
  for (let i=ends.length-1;i>0;i=best[i].start) blocks.push(best[i].block)
  return blocks.reverse()
}

// Index one anchor per 256 bytes. Probe every destination position, so a
// change in alignment between copies does not prevent matching. A slot is
// only a hint. Compare every byte, with a linear cap on comparison work.
function matches(x) {
  if (x.length<2*MIN) return []
  const slots=new Uint32Array(1<<17)
  function slot(i) {
    const word=x[i] | x[i+1]<<8 | x[i+2]<<16 | x[i+3]<<24
    return Math.imul(word ^ Math.imul(x[i+7],16777619),0x9e3779b1)>>>15
  }
  const spans=[]
  let anchor=0, cursor=0, budget=4*x.length
  for (let i=MIN;i+MIN-255<=x.length && budget>0;i++) {
    while (anchor<=i-MIN) {
      const key=slot(anchor)
      if (!slots[key]) slots[key]=anchor+1
      anchor+=256
    }
    const source=slots[slot(i)]-1
    if (source<0 || x[source]!==x[i]) continue
    let back=0
    while (back<255 && back<source && i-back>cursor &&
           x[source-back-1]===x[i-back-1]) back++
    budget-=back
    const max=Math.min(x.length-i,i-source-back)
    let forward=0
    while (forward<max && forward<budget && x[source+forward]===x[i+forward]) forward++
    budget-=forward
    let start=i-back
    if (start!==cursor && start<cursor+MIN) start=cursor+MIN
    const length=i+forward-start
    if (length<MIN) continue
    spans.push({start,length,source:source+start-i})
    cursor=start+length
    i=cursor-1
  }
  return spans
}

// Avoid a short record before the next copy. Only a file's final literal
// may be shorter than 1 KiB. Copy records are always at least 1 KiB.
function chunkLength(remaining) {
  if (remaining<=LIMIT) return remaining
  return Math.min(LIMIT,remaining-MIN)
}
function candidate(x,spans,trial) {
  const nodes=[]
  let cursor=0
  function literals(end) {
    while (cursor<end) {
      const size=chunkLength(end-cursor)
      nodes.push(...mergeRegion(x.subarray(cursor,cursor+size),trial))
      cursor+=size
    }
  }
  for (const {start,length,source} of spans) {
    literals(start)
    while (cursor<start+length) {
      const size=chunkLength(start+length-cursor)
      const body=Buffer.alloc(3)
      body.writeUIntLE(source+cursor-start,0,3)
      nodes.push({mode:5,width:0,length:size,body})
      cursor+=size
    }
  }
  literals(x.length)
  return dx3.assemble(x,nodes,spans.length?4:3)
}
function merged(x,trial) {
  if (!(x instanceof Uint8Array) || !x.length || x.length>MAX) throw Error('Invalid input size')
  return candidate(x,[],trial)
}
function reused(x,trial) {
  if (!(x instanceof Uint8Array) || !x.length || x.length>MAX) throw Error('Invalid input size')
  const spans=matches(x)
  return spans.length ? candidate(x,spans,trial) : null
}
async function encode(x,options={},evaluate) {
  evaluate ??= require('./cache.cjs').createCache(x,dx3.leaf,options.cacheBytes).trial
  let best=await dx3.encode(x,{presets:options.presets,search:'best'},evaluate)
  if (x.length<=MIN) return best
  for (const trial of [merged,reused]) {
    const packet=trial(x,evaluate)
    if (packet && packet.length<best.length) best=packet
  }
  return best
}
async function decode(packet) {
  if (!(packet instanceof Uint8Array) || packet.length>2*MAX) throw Error('Invalid packet size')
  const p=Buffer.from(packet.buffer,packet.byteOffset,packet.byteLength)
  return p.subarray(0,3).equals(magic) ? dx3.restoreBlocks(p,4) : dx3.decode(p)
}
module.exports={encode,decode,merged,reused,matches,mergeRegion}
if (require.main===module) dx2.main(module.exports).catch(e=>{console.error(e.message);process.exitCode=1})
