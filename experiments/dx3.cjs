// Binary research packets only. The existing FC1 and DX2 readers stay separate.
const {createHash} = require('node:crypto')
const {deflateSync,inflateSync} = require('node:zlib')
const {MAX} = require('..')
const dx2 = require('./dx2.cjs')
const {boundaries} = require('./boundaries.cjs')
const magic = Buffer.from('DX3')
const formats = {3:magic,4:Buffer.from('DX4'),5:Buffer.from('DX5')}
const hash = data => createHash('sha256').update(data).digest()
const HEADER = 40, RECORD = 6, MIN = 1024, MAX_BLOCK = 65536
function check(ok) {
  if (!ok) throw Error('Invalid DX3 bounds or data')
}

// Choose a block method with history reset at this block's first byte.
function leaf(x) {
  let body=x, mode=0, width=0
  function consider(data,method,stride) {
    const stream=deflateSync(data)
    if (stream.length<body.length) {
      body=stream
      mode=method
      width=stride
    }
  }
  consider(x,4,0)
  for (const w of dx2.widths(x)) {
    for (let order=0; order<3; order++) {
      consider(dx2.transform(x,w,order,false),order+1,w)
    }
  }
  return {mode,width,body,length:x.length,cost:RECORD+body.length}
}

// Optimise over a binary partition tree, including the cost of every record.
// Ties keep the larger block. Partial tails only occur at the end of the file.
function plan(x,span,minimum,trial) {
  if (span>minimum && x.length<=span/2) return plan(x,span/2,minimum,trial)
  const whole=trial(x)
  if (span<=minimum || whole.cost<=2*(RECORD+1)) return whole
  const left=plan(x.subarray(0,span/2),span/2,minimum,trial)
  if (left.cost+RECORD+1>=whole.cost) return whole
  const right=plan(x.subarray(span/2),span/2,minimum,trial)
  const cost=left.cost+right.cost
  return cost<whole.cost ? {left,right,cost} : whole
}

// Skip uncut single-region candidates in fast mode. The whole-file selector
// already tries these transforms with less framing.
function blocks(x,search='aligned',trial=leaf) {
  check(search==='aligned' || search==='fast')
  check(x instanceof Uint8Array && x.length>0 && x.length<=MAX)
  const minimum=x.length<=65536 ? MIN : x.length<=2097152 ? 4096 : 16384
  const nodes=[]
  for (let i=0;i<x.length;i+=MAX_BLOCK) {
    const region=x.subarray(i,i+MAX_BLOCK)
    if (search==='aligned') {
      nodes.push(plan(region,MAX_BLOCK,minimum,trial))
      continue
    }
    const cuts=boundaries(region)
    if (x.length<=MAX_BLOCK && !cuts.length) return null
    let start=0
    for (const end of [...cuts,region.length]) {
      nodes.push(trial(region.subarray(start,end)))
      start=end
    }
  }
  return assemble(x,nodes)
}

// Shared framing. DX4 adds copies and DX5 adds compressed byte differences.
function assemble(x,nodes,version=3) {
  const header=Buffer.alloc(HEADER)
  formats[version].copy(header)
  header.writeUInt32LE(x.length,4)
  hash(x).copy(header,8)
  const parts=[header]
  function emit(node) {
    if (node.left) {
      emit(node.left)
      emit(node.right)
      return
    }
    const record=Buffer.alloc(RECORD)
    record[0]=node.mode
    record[1]=node.width
    record.writeUInt16LE(node.length-1,2)
    record.writeUInt16LE(node.body.length-1,4)
    parts.push(record,node.body)
  }
  for (const node of nodes) emit(node)
  return Buffer.concat(parts)
}

function* records(p,version=3) {
  check(p.length>=HEADER && p.subarray(0,3).equals(formats[version]) && p[3]===0)
  const n=p.readUInt32LE(4)
  check(n>0 && n<=MAX)
  let offset=HEADER, start=0
  while (offset<p.length) {
    check(offset+RECORD<=p.length)
    const mode=p[offset], width=p[offset+1]
    const length=p.readUInt16LE(offset+2)+1, bytes=p.readUInt16LE(offset+4)+1
    offset+=RECORD
    check(length<=n-start && (length>=MIN || start+length===n))
    check(bytes<=p.length-offset && (mode===0 ? bytes===length : bytes<length))
    const record={mode,width,length,bytes,offset,start}
    if (mode===5 || mode===6) {
      check(width===0 && length>=MIN)
      check(mode===5 ? version>=4 && bytes===3 : version===5 && bytes>3)
      record.source=p.readUIntLE(offset,3)
      check(record.source+length<=start)
    } else {
      check(mode<=4 && (mode===0 || mode===4 ? width===0 : width>0 && width<=64 && width<length))
    }
    yield record
    start+=length
    offset+=bytes
  }
  check(start===n)
}

async function decode(packet) {
  check(packet instanceof Uint8Array && packet.length<=2*MAX)
  const p=Buffer.from(packet.buffer,packet.byteOffset,packet.byteLength)
  if (!p.subarray(0,3).equals(magic)) return dx2.decode(p)
  return restoreBlocks(p,3)
}

function restoreBlocks(p,version) {
  // Validate the full table before allocating the target or inflating any block.
  const index=[...records(p,version)]
  const out=Buffer.alloc(p.readUInt32LE(4))
  for (const {mode,width,length,bytes,offset,start,source} of index) {
    const body=p.subarray(offset,offset+bytes)
    if (mode===5) out.copy(out,start,source,source+length)
    else if (!mode) body.copy(out,start)
    else {
      const stream=mode===6 ? body.subarray(3) : body
      const {buffer,engine}=inflateSync(stream,{maxOutputLength:length,info:true})
      check(engine.bytesWritten===stream.length && buffer.length===length)
      if (mode===6) {
        for (let i=0;i<length;i++) out[start+i]=out[source+i]+buffer[i]
      } else {
        const value=mode===4 ? buffer : dx2.transform(buffer,width,mode-1,true)
        value.copy(out,start)
      }
    }
  }
  check(hash(out).equals(p.subarray(8,40)))
  return out
}

async function encode(x,options,trial) {
  trial ??= require('./cache.cjs').createCache(x,leaf,options?.cacheBytes).trial
  const search=options?.search ?? 'aligned'
  check(['aligned','fast','best'].includes(search))
  let best=await dx2.encode(x,options)
  if (x.length<=MIN) return best
  for (const strategy of search==='best' ? ['aligned','fast'] : [search]) {
    const candidate=blocks(x,strategy,trial)
    if (candidate && candidate.length<best.length) best=candidate
  }
  return best
}
module.exports={encode,decode,blocks,records,leaf,assemble,restoreBlocks}
if (require.main===module) dx2.main(module.exports).catch(e=>{console.error(e.message);process.exitCode=1})
