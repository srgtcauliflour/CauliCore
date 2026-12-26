// One synchronous block evaluator per immutable input. No file data survives
// in a global cache. Limit both payload storage and the number of Map entries.
const DEFAULT=1024*1024, MAX_ENTRIES=1024
function createCache(input,compute,limit=DEFAULT) {
  if (!Number.isSafeInteger(limit) || limit<0 || limit>16*DEFAULT)
    throw RangeError('cacheBytes must be between 0 and 16777216')
  const entries=new Map()
  const stats={limit,hits:0,misses:0,evictions:0,peakBytes:0,peakEntries:0}
  let used=0
  function trial(x) {
    const start=x.byteOffset-input.byteOffset
    if (x.buffer!==input.buffer || start<0 || start+x.length>input.length ||
        !x.length || x.length>65536) throw RangeError('Invalid block range')
    const key=start*65536+x.length-1
    const hit=entries.get(key)
    if (hit) {
      stats.hits++
      entries.delete(key)
      entries.set(key,hit)
      return hit.block
    }
    stats.misses++
    const result=compute(x)
    // Raw blocks already point into input. Reserve a nominal entry charge
    // even for raw blocks. JS object overhead varies by engine.
    const cost=96+(result.mode ? result.body.length : 0)
    if (cost>limit) return result
    while (entries.size>=MAX_ENTRIES || used+cost>limit) {
      const oldest=entries.keys().next().value
      used-=entries.get(oldest).cost
      entries.delete(oldest)
      stats.evictions++
    }
    // Avoid retaining a large zlib slab for a small compressed body.
    const block={...result}
    if (block.mode) {
      block.body=Buffer.alloc(result.body.length)
      block.body.set(result.body)
    }
    entries.set(key,{block,cost})
    used+=cost
    stats.peakBytes=Math.max(stats.peakBytes,used)
    stats.peakEntries=Math.max(stats.peakEntries,entries.size)
    return block
  }
  return {trial,stats}
}
module.exports={createCache}
