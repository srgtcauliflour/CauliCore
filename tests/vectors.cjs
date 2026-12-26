// Reader contracts independent of encoder choices and zlib versions.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {spawnSync} = require('node:child_process')
const {createHash} = require('node:crypto')
const core = require('..')
const vectors = require('./fc1.json')
const cli = process.argv[2] && path.resolve(process.argv[2])
const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'fc1-'))
const file = name => path.join(dir, name)
const errors = {
  invalid: ['invalid or incomplete code', /Malformed|Invalid character|Invalid integer|compressed|decompress|unexpected end|invalid input|Trailing junk/i],
  base: ['missing or incompatible reference', /exact shared file|compatible old copy/],
  verify: ['could not reconstruct verified bytes', /Integrity check|No verified match/],
  limit: ['size or width limit exceeded', /Over the lab limit/]
}
function native(input, base, limit, target, error) {
  if (!cli) return
  fs.writeFileSync(file('code'), input)
  const args = ['restore','code','out','--max',String(limit)]
  if (base) {
    fs.writeFileSync(file('base'), base)
    args.push('--base','base')
  }
  const r = spawnSync(cli, args, {cwd:dir, encoding:'utf8'})
  if (r.error) throw r.error
  if (error) {
    assert.equal(r.status, 1)
    assert.equal(r.stderr.trim(), 'CauliCore: ' + errors[error][0])
    assert(!fs.existsSync(file('out')))
  } else {
    assert.equal(r.status, 0, r.stderr)
    assert.deepEqual(fs.readFileSync(file('out')), target)
    fs.unlinkSync(file('out'))
  }
}
const decode = (input,base) => core.decode(typeof input==='string'?core.parseCode(input):input,base)
async function main() {
  const p = {}
  for (const v of vectors) {
    const raw = p[v.name] = Buffer.from(v.code.slice(4),'base64url')
    const target = Buffer.from(v.targetHex,'hex')
    const base = v.baseHex === null ? null : Buffer.from(v.baseHex,'hex')
    assert.equal(raw[3], v.mode)
    assert.equal(target.length, v.maxOutput)
    assert.equal(createHash('sha256').update(target).digest('hex'), v.sha256)
    assert.equal(raw.subarray(8,40).toString('hex'), v.sha256)
    assert.equal(core.textCode(raw), v.code)
    for (const input of [raw, v.code, v.code.slice(0,9)+' \t\r\n'+v.code.slice(9)]) {
      assert.deepEqual(Buffer.from(await decode(input,base)),target,v.name)
      native(input,base,v.maxOutput,target)
    }
    if (target.length) native(raw,base,target.length-1,null,'limit')
  }
  assert.deepEqual([...new Set(vectors.map(v=>v.mode))].sort(), [0,1,2,3,4,5,6,7])
  const edit = (packet,offset,...data) => {
    const out = Buffer.from(packet)
    out.set(data,offset)
    return out
  }
  const body = (packet,data) => Buffer.concat([packet.subarray(0,40),Buffer.from(data,'hex')])
  const extra = packet => Buffer.concat([packet,Buffer.of(0)])
  const short = packet => packet.subarray(0,-1)
  const empty = vectors.find(v=>v.name==='empty').code
  const cases = [
    ['magic', edit(p.empty,0,0)],
    ['mode', edit(p.empty,3,8)],
    ['header', short(p.empty)],
    ['literal short', short(p.cauli)],
    ['literal trailing', extra(p.cauli)],
    ['digest', edit(p.cauli,8,0),'verify'],
    ['budget', edit(p.empty,4,1,0,0,1),'limit'],
    ['noncanonical',body(p.overlap,'008200414201860102')],
    ['zero length',body(p.empty,'0000')],
    ['distance',edit(p.overlap,47,3)],
    ['short run',short(p.words)],
    ['trailing command',extra(p.words)],
    ['standalone base copy',body(p.cauli,'020500'),'invalid',Buffer.from('Cauli')],
    ['missing base',p.delta,'base'],
    ['wrong base',p.delta,'base',Buffer.from('wrong')],
    ['missing empty base',p['empty-base'],'base'],
    ['missing repair base',p.gap,'base'],
    ['short repair base',p.gap,'base',Buffer.of(1)],
    ['unrelated base',p.gap,'verify',Buffer.from('xxxxx')],
    ['width',edit(p.gap,4,1),'invalid',Buffer.from('x')],
    ['stream short',short(p.unicode)],
    ['stream trailing',extra(p.unicode)],
    ['inflated length',edit(p.unicode,4,1)],
    ['escape missing',short(p.dictionary)],
    ['escape low',edit(p.dictionary,p.dictionary.length-1,127)],
    ['token budget',edit(p.tokens,4,1)],
    ['stride',edit(p.stride1,40,3)],
    ['padding bits',empty.slice(0,-1)+'R'],
    ['symbol',empty+'='],
    ['sextet',empty.slice(0,-1)]
  ]
  for (const [name,input,error='invalid',base=null] of cases) {
    // atob and DecompressionStream can surface runtime-specific exceptions.
    await assert.rejects(async()=>decode(input,base), e =>
      errors[error][1].test(e.message) ||
      (name==='sextet' && e.name==='InvalidCharacterError') ||
      (name==='stream short' && e.code==='Z_BUF_ERROR'), name)
    native(input,base,core.MAX,null,error)
  }
  console.log('PASS', vectors.length, 'frozen vectors and', cases.length, 'rejections in', cli?'JS and C':'JS')
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>fs.rmSync(dir,{recursive:true,force:true}))
