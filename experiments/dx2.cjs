// Node-only research format. No production codec imports this module.
const {createHash} = require('node:crypto')
const {deflateSync, inflateSync} = require('node:zlib')
const core = require('..')
const {train} = require('./corpus.cjs')
const hash = data => createHash('sha256').update(data).digest()
const sample = name => Buffer.from(train[name][0])
const firstLine = name => Buffer.from(train[name][0].split('\n')[0]+'\n')
const tables = [
  ['events', Buffer.concat([firstLine('thermostat'),firstLine('engine-events')])],
  ['web', Buffer.concat([sample('weather-page'),sample('inventory-js')])],
  ['pcm', sample('synth-click').subarray(0,44)]
].map(([name,data]) => ({name,data,id:hash(data).subarray(0,8)}))
const names = ['preset','planes','delta','second']
function check(ok,message='Invalid DX2 packet') {
  if (!ok) throw Error(message)
}

// Score at most 1024 evenly spaced comparisons per lag. Prefer shorter
// periods on ties. Width is measured in bytes, including any record padding.
function widths(x) {
  const candidates = new Set([2,4,8])
  const n = Math.min(1024,x.length-64)
  if (n>0) {
    let best = -1, width = 1
    for (let w=1; w<=64; w++) {
      let matches = 0
      for (let j=0; j<n; j++) {
        const i = 64 + Math.floor(j*(x.length-64)/n)
        if (x[i]===x[i-w]) matches++
      }
      if (matches>best) { best=matches; width=w }
    }
    candidates.add(width)
  }
  return [...candidates].filter(w=>w<x.length)
}

// Each column is a byte plane. Traverse the final partial record in place.
// Modulo-256 arithmetic makes both finite differences exactly reversible.
function transform(input,width,order,inverse) {
  const out = Buffer.alloc(input.length)
  let cursor = 0
  for (let column=0; column<width; column++) {
    let last=0, previous=0
    for (let i=column; i<input.length; i+=width) {
      const predicted = order===2 ? 2*last-previous : order===1 ? last : 0
      if (inverse) out[i] = input[cursor++]+predicted
      else out[cursor++] = input[i]-predicted
      previous=last
      last=inverse ? out[i] : input[i]
    }
  }
  return out
}

function* trials(x,options={}) {
  check(x instanceof Uint8Array && x.length<=core.MAX,'Invalid input or over 16 MiB')
  const header = Buffer.alloc(40)
  header.write('DX2')
  header.writeUInt32LE(x.length,4)
  hash(x).copy(header,8)
  if (options.presets!==false) {
    for (const {name,data,id} of tables) {
      const stream = deflateSync(x,{dictionary:data})
      yield {name,packet:Buffer.concat([header,id,stream])}
    }
  }
  for (const w of widths(x)) {
    for (let mode=1; mode<=3; mode++) {
      header[3]=mode
      const stream = deflateSync(transform(x,w,mode-1,false))
      yield {name:names[mode]+'-'+w,packet:Buffer.concat([header,Buffer.of(w),stream])}
    }
  }
}

async function encode(x,options) {
  let best = Buffer.from(await core.encode(x))
  for (const {packet} of trials(x,options)) {
    if (packet.length<best.length) best=packet
  }
  return best
}
async function decode(packet) {
  check(packet instanceof Uint8Array && packet.length<=2*core.MAX)
  const p = Buffer.from(packet.buffer,packet.byteOffset,packet.byteLength)
  if (p.subarray(0,3).equals(Buffer.from('FC1'))) return Buffer.from(await core.decode(p))
  check(p.length>=41 && p.subarray(0,3).equals(Buffer.from('DX2')))
  const n=p.readUInt32LE(4), mode=p[3]
  check(n<=core.MAX && mode<=3)
  const options = {info:true,maxOutputLength:Math.max(1,n)}
  let offset = 41
  if (!mode) {
    const table = tables.find(t=>t.id.equals(p.subarray(40,48)))
    check(table,'Unsupported DX2 dictionary')
    options.dictionary=table.data
    offset=48
  } else check(p[40]>=1 && p[40]<=64 && p[40]<n)
  const stream = p.subarray(offset)
  const {buffer,engine} = inflateSync(stream,options)
  check(engine.bytesWritten===stream.length && buffer.length===n)
  const out = mode ? transform(buffer,p[40],mode-1,true) : buffer
  check(hash(out).equals(p.subarray(8,40)),'DX2 integrity check failed')
  return out
}
const presets = tables.map(({name,data})=>({name,bytes:data.length,sha256:hash(data).toString('hex')}))
module.exports = {encode,decode,trials,presets,widths,transform,main}

async function main(codec=module.exports) {
  const fs = require('node:fs')
  const [cmd,src,dest,...flags] = process.argv.slice(2)
  const packing = cmd==='pack'
  const allowed = ['--no-presets']
  if (codec.blocks) allowed.push('--fast','--best')
  if (codec.compareBudgets) allowed.push('--bounded')
  check((packing || cmd==='restore') && src && dest &&
    flags.every(f=>packing && allowed.includes(f)) && new Set(flags).size===flags.length &&
    !(flags.includes('--fast') && flags.includes('--best')),
    'Expected pack INPUT OUTPUT [--no-presets]'+(codec.blocks?' [--fast | --best]':'')+
      (codec.compareBudgets?' [--bounded]':'')+' or restore INPUT OUTPUT')
  const options = {presets:!flags.includes('--no-presets'),bounded:flags.includes('--bounded'),
    search:flags.includes('--fast')?'fast':flags.includes('--best')?'best':'aligned'}
  check(fs.statSync(src).size <= core.MAX*(packing?1:2),'Input too large')
  const input = fs.readFileSync(src)
  const output = packing ? await codec.encode(input,options) : await codec.decode(input)
  if (packing) check((await codec.decode(output)).equals(input),'Round trip failed')
  fs.writeFileSync(dest,output,{flag:'wx'})
  console.log(packing ? output.toString('ascii',0,3) : 'Verified',output.length,'bytes')
}
if (require.main===module) main().catch(e=>{console.error(e.message);process.exitCode=1})
