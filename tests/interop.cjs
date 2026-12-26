const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process'),assert=require('node:assert/strict');
const c=require('..'),cli=path.resolve(process.argv[2]);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'caulicast-'));
const run=(...args)=>execFileSync(cli,args,{cwd:dir});
const f=name=>path.join(dir,name);
let seed=314;
function byte(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed&255}
async function test(){
  execFileSync(process.execPath,[require.resolve("./vectors.cjs"),cli],{stdio:"inherit"});
  const modes=new Set(),text=s=>new TextEncoder().encode(s);
  for(let i=0;i<100;i++){
    let x=Uint8Array.from({length:i*127},byte),base=null;
    if(i%10===1)x=text('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Cauli</title></head><body>hello</body></html>');
    if(i%10===2)x=Uint8Array.from(fs.readFileSync('src/main.c'));
    if(i%10===3)for(let j=1;j<x.length;j++)x[j]=x[j-1]+(x[j]%3);
    if(i%10===4)x=x.map(v=>v%6);
    if(i%10===5)x.fill(99);
    if(i%10===6||i%10===7){base=x.slice();base[30]^=10}
    if(i%10===8)x=text('🎮 ♻️ ' + 'a'.repeat(80)+i+' hello world — '+byte());
    const blind=i%10===7;
    const js=blind?await c.repair(x,32):await c.adaptive(x,true,base);
    modes.add(js[3]);
    fs.writeFileSync(f('input'),x);
    if(base)fs.writeFileSync(f('ref'),base);
    const opts=base?['--base','ref']:[];
    run('pack','input','quick','--quick',...opts,'--text');
    const quick=c.parseCode(fs.readFileSync(f('quick'),'ascii'));
    assert([0,1,2,4].includes(quick[3]) && quick.length<=x.length+40, [i,quick[3],quick.length,x.length].join(","));
    assert(c.equal(await c.restore(quick,base),x));
    fs.unlinkSync(f('quick'));
    run(blind?'repair':'pack','input','native',...(blind?['32']:opts),'--text');
    const native=c.parseCode(fs.readFileSync(f('native'),'ascii'));
    modes.add(native[3]);
    assert(c.equal(await c.restore(native,base),x));
    fs.writeFileSync(f('js'),c.textCode(js));
    run('restore','js','out',...opts);
    assert(c.equal(fs.readFileSync(f('out')),x));
    const bad=js.slice();bad[8]^=2;
    await assert.rejects(c.restore(bad,base));
    for(const name of ['native','js','out'])fs.unlinkSync(f(name));
  }
  console.log('100 bidirectional round trips, modes', [...modes].sort().join(','));
  assert.equal(modes.size,8);
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
