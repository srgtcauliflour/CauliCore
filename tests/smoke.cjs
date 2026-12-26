const c=require('..'),assert=require('node:assert/strict');
async function test(){
  for(const n of [0,1,3,39,40,1024,4096,10001]){
    const x=Buffer.from(Array.from({length:n},(_,i)=>i*41+(i%217))),expected=Buffer.from(x);
    const packet=await c.encode(x);
    assert.deepEqual(x,expected);
    assert.deepEqual(Buffer.from(await c.decode(c.parseCode(c.textCode(packet)))),expected);
    packet[8]^=2;await assert.rejects(c.decode(packet));
  }
  const original=Buffer.from('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Offline</title></head></html>');
  const p=await c.encode(original);
  assert([5,6].includes(p[3]));assert(p.length<(await c.encode(original,{dictionary:false})).length);
  const target=crypto.getRandomValues(new Uint8Array(16384)),base=target.slice();
  base.fill(42,100,132);
  const patch=await c.encode(target,{base});assert.equal(patch[3],2);
  await assert.rejects(c.decode(patch,target));
  assert.deepEqual(await c.decode(patch,base),target);
  const fix=await c.repair(target,32);assert.equal(c.textCode(fix).length,111);
  assert.deepEqual(await c.decode(fix,base),target);
  console.log('PASS arbitrary bytes, D1, text, integrity, shared references and blind repair');
}
test().catch(e=>{console.error(e);process.exitCode=1});
