(function(root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CauliCore = factory();
})(globalThis, function() {
'use strict';
const D1=["<!DOCTYPE html>","<!doctype html>","<html lang=\"en\">","<head>","</head>","<body>","</body>","</html>","<meta charset=\"utf-8\">","<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">","<title>","</title>","<script","</script>","<style>","</style>","<div class=\"","</div>","<span class=\"","</span>","<link rel=\"stylesheet\" href=\"","<a href=\"","<button","</button>","<?xml version=\"1.0\" encoding=\"UTF-8\"?>","xmlns=\"http://www.w3.org/2000/svg\""," viewBox=\"0 0 ","width=\"","height=\"","</svg>","<path d=\""," fill=\"","{\"type\":\"","\"name\":","\"version\":","\"description\":","\"dependencies\":","\"scripts\":","\"author\":","\"license\":","\"timestamp\":","\"message\":","\"status\":","\"enabled\":","\"data\":","\"value\":","\"items\":","\"id\":","\"type\":","\"path\":","\"url\":","\"size\":","\"created_at\":","\"updated_at\":","\"metadata\":","true","false","null","\": \"","\",\n  \"","\n    ","        ","function ","const ","return ","async ","await ","import ","export "," from ","class ","public ","private ","static ","string ","struct ","unsigned ","#include ","int main(","uint8_t ","uint32_t ","printf(","console.log(","document.getElementById(","addEventListener(","Content-Type: ","Content-Length: ","application/json","application/octet-stream","text/html","charset=utf-8","https://","http://","github.com/","localhost","/usr/bin/env ","python3","background","display: flex","font-family","font-size","padding","margin","border-radius","color: ","position: "," the "," and "," with "," into "," this "," that "," for "," have "," you "," are "," to "," of "," in ","tion","ment","ing ","able","ould","ight","ation","ent "];
'use strict';
const MAX=16*1024*1024, A=0x9e3779b1, B=0x85ebca77;
const u32=(p,i)=>(p[i]|p[i+1]<<8|p[i+2]<<16|p[i+3]<<24)>>>0;
function put(p,i,v){for(let j=0;j<4;j++)p[i+j]=v>>>(j*8)}
function check(ok,msg='Malformed or incomplete code.'){if(!ok)throw Error(msg)}
async function sha(p){
  check(globalThis.crypto?.subtle,'Open this file locally in a browser with Web Crypto enabled.');
  return new Uint8Array(await crypto.subtle.digest('SHA-256',p));
}
const equal=(x,y)=>x.length===y.length && x.every((v,i)=>v===y[i]);
function poly(p,r){let h=0;for(let i=p.length-1;i>=0;i--)h=(Math.imul(h,r)+p[i])>>>0;return h}
async function head(x,mode,n){
  check(x.length<=MAX,'This lab supports files up to 16 MiB.');
  const p=new Uint8Array(n);
  p.set([70,67,49,mode]);put(p,4,x.length);p.set(await sha(x),8);
  return p;
}
async function repair(x,w){
  check(Number.isInteger(w)&&w>=0&&w<=x.length,'Width must be a whole number from zero to the target size.');
  const p=await head(x,3,48+w);
  put(p,40,poly(x,A));put(p,44,poly(x,B));
  if(w)for(let i=0;i<x.length;i++)p[48+i%w]^=x[i];
  return p;
}
async function recover(p,ref,n){
  const w=p.length-48;
  check(w>=0&&w<=n);
  check(ref && ref.length>=n-w,'Choose a compatible old copy, or increase the width on the sender.');
  const x=new Uint8Array(n);
  x.set(p.subarray(48));
  x.set(ref.subarray(ref.length-(n-w)),w);
  if(w)for(let i=w;i<n;i++)x[i%w]^=x[i];
  let a=poly(x,A),b=poly(x,B),l=1,r=1,L=1,R=1,change=true,count=0;
  for(let i=0;i<w;i++){L=Math.imul(L,A);R=Math.imul(R,B)}
  const ta=u32(p,40),tb=u32(p,44);
  for(let s=0;;s++){
    if(change && a===ta && b===tb){
      check(++count<=16,'Too many candidate matches. Use standalone mode.');
      if(equal(await sha(x),p.subarray(8,40)))return x;
    }
    if(s===n-w)break;
    const old=x[s],v=ref[s];
    change=old!==v;
    if(change){
      x[s]=v;
      a=(a+Math.imul(l,v-old))>>>0;b=(b+Math.imul(r,v-old))>>>0;
      if(w){
        const last=x[s+w];x[s+w]^=old^v;
        const d=x[s+w]-last;
        a=(a+Math.imul(L,d))>>>0;b=(b+Math.imul(R,d))>>>0;
      }
    }
    l=Math.imul(l,A);r=Math.imul(r,B);L=Math.imul(L,A);R=Math.imul(R,B);
  }
  throw Error('No verified match. Check the old copy, use a wider region or send a standalone code.');
}
function recipe(x,base,max){
  let at=base?72:40;
  if(max<=at+3)return null;
  const z=new Uint8Array(max), t=new Uint32Array(base?524288:262144);
  function num(v){while(v>=128){z[at++]=(v&127)|128;v>>>=7}z[at++]=v}
  function literal(a,b){if(a<b){z[at++]=0;num(b-a);if(at+b-a<=max)z.set(x.subarray(a,b),at);at+=b-a}}
  const key=(a,i)=>Math.imul(u32(a,i),2654435761)>>>14;
  if(base)for(let i=0;i+4<=base.length;i++)t[262144+key(base,i)]=i+1;
  let i=0,start=0;
  while(i+4<=x.length && at<max){
    const k=key(x,i);
    let len=0,op=1,arg=0;
    for(let j=0;j<=(base?2:0);j++){
      const a=j?base:x,pos=j===1?i:t[k+(j?262144:0)]-1;
      if(pos<0)continue;
      let c=0;while(i+c<x.length && pos+c<a.length && x[i+c]===a[pos+c])c++;
      if(c>len){len=c;op=j?2:1;arg=j?pos:i-pos}
    }
    if(i+16<=x.length && len<16){
      const a=u32(x,i),step=u32(x,i+4)-a;
      let c=8;
      while(i+c+4<=x.length && u32(x,i+c)===((a+Math.imul(step,c/4))>>>0))c+=4;
      if(c>=16){op=3;len=c}
    }
    if(len<7){t[k]=++i;continue}
    literal(start,i);z[at++]=op;num(len);
    if(op===3){for(let j=0;j<8;j++)z[at++]=x[i+j]}else num(arg);
    start=i+len;for(;i<start;i++)if(i+4<=x.length)t[key(x,i)]=i+1;
  }
  literal(start,x.length);
  return at>=max?null:z.slice(0,at);
}
async function pack(x,base=null){
  const h=await head(x,0,40);
  const self=recipe(x,null,40+x.length);
  const delta=base?recipe(x,base,self?.length??40+x.length):null;
  const z=delta||self||new Uint8Array(40+x.length);
  z.set(h);
  if(delta){z[3]=2;z.set(await sha(base),40)}
  else if(self)z[3]=1;
  else z.set(x,40);
  return z;
}
async function restore(p,base=null){
  check(p.length>=40&&p[0]===70&&p[1]===67&&p[2]===49&&p[3]<=7);
  check(!base || base.length<=MAX,'Reference exceeds 16 MiB.');
  const n=u32(p,4),mode=p[3];
  check(n<=MAX && p.length<=MAX+48,'Over the lab limit of 16 MiB.');
  if(mode===3)return recover(p,base,n);
  if(mode===2)check(base && equal(await sha(base),p.subarray(40,72)),'This code needs the exact shared file.');
  const x=new Uint8Array(n);
  if(mode>=4)await unfilter(p,x);
  else if(mode===0){check(p.length===40+n);x.set(p.subarray(40))}
  else{
    let i=mode===2?72:40,j=0;
    function num(){
      let v=0;
      for(let a=0;a<5;a++){
        check(i<p.length);
        const c=p[i++];check(a<4||c<=1);
        v|=(c&127)<<(a*7);
        if(c<128){check(!a||c!==0);return v}
      }
      throw Error('Invalid integer.');
    }
    while(i<p.length){
      const op=p[i++],len=num();check(len&&len<=n-j);
      if(op===0){check(i+len<=p.length);x.set(p.subarray(i,i+len),j);i+=len}
      else if(op===1){const d=num();check(d&&d<=j);for(let k=0;k<len;k++)x[j+k]=x[j+k-d]}
      else if(op===2){const a=num();check(mode===2&&a+len<=base.length);x.set(base.subarray(a,a+len),j)}
      else if(op===3){
        check(len>=8 && !(len%4) && i+8<=p.length);
        let v=u32(p,i),step=u32(p,i+4)-v;i+=8;
        for(let k=0;k<len;k+=4){put(x,j+k,v);v=(v+step)>>>0}
      }else check(false);
      j+=len;
    }
    check(j===n);
  }
  check(equal(await sha(x),p.subarray(8,40)),'Integrity check failed.');
  return x;
}
function textCode(p){
  const parts=[];
  for(let i=0;i<p.length;i+=24576)parts.push(btoa(String.fromCharCode(...p.subarray(i,i+24576))));
  return 'FC1.'+parts.join('').replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
}
function parseCode(s){
  check(s.length<32*1024*1024);
  s=s.trim().replace(/[ \t\r\n]/g,'');
  check(/^FC1\.[a-zA-Z0-9_-]+$/.test(s));
  const str=atob(s.slice(4).replace(/-/g,'+').replace(/_/g,'/'));
  const p=new Uint8Array(str.length);
  for(let i=0;i<p.length;i++)p[i]=str.charCodeAt(i);
  check(textCode(p)===s);return p;
}

const wordBytes=D1.map(s=>new TextEncoder().encode(s));
const wordIndex=Array.from({length:128},()=>[]);
wordBytes.forEach((v,i)=>wordIndex[v[0]].push(i));
function tokens(x){
  const y=new Uint8Array(x.length*2);let j=0;
  for(let i=0;i<x.length;){
    if(x[i]>127){y[j++]=255;y[j++]=x[i++];continue}
    let best=0,word=0;
    for(const k of wordIndex[x[i]]){
      const w=wordBytes[k];
      if(w.length<=best||w.length>x.length-i)continue;
      let t=1;while(t<w.length&&w[t]===x[i+t])t++;
      if(t===w.length){best=t;word=k}
    }
    if(best){y[j++]=128+word;i+=best}else y[j++]=x[i++];
  }
  return y.subarray(0,j);
}
async function transform(bytes,compress,limit){
  const Type=compress?globalThis.CompressionStream:globalThis.DecompressionStream;
  check(Type,'This environment needs DEFLATE stream support.');
  const reader=new Blob([bytes]).stream().pipeThrough(new Type('deflate')).getReader();
  const parts=[];let length=0;
  for(;;){
    const {done,value}=await reader.read();if(done)break;
    length+=value.length;
    if(length>limit){await reader.cancel();if(compress)return null;check(false)}
    parts.push(value);
  }
  const out=new Uint8Array(length);let j=0;
  for(const v of parts){out.set(v,j);j+=v.length}return out;
}
async function adaptive(x,dict=true,base=null,stats={}){
  check(x instanceof Uint8Array && (!base || base instanceof Uint8Array));
  check(!base || base.length<=MAX,'Reference exceeds 16 MiB.');
  let best=await pack(x,base);stats.legacy=best.length;
  async function candidate(mode,data,step=0){
    const offset=step?41:40;
    if(best.length<=offset)return;
    const bytes=mode===5?data:await transform(data,true,best.length-offset-1);
    if(!bytes||offset+bytes.length>=best.length)return;
    const p=new Uint8Array(offset+bytes.length);
    p.set(best.subarray(0,40));p[3]=mode;if(step)p[40]=step;p.set(bytes,offset);best=p;
  }
  if(globalThis.CompressionStream){
    await candidate(4,x);
    for(const stride of [1,2,4]){
      if(x.length<=stride)break;
      const d=Uint8Array.from(x);
      for(let j=stride;j<x.length;j++)d[j]=x[j]-x[j-stride];
      await candidate(7,d,stride);
    }
  }
  stats.plain=best.length;
  if(dict){
    const t=tokens(x);await candidate(5,t);
    if(globalThis.CompressionStream)await candidate(6,t);
  }
  return best;
}
async function unfilter(p,x){
  const mode=p[3],step=mode===7?p[40]:0;
  if(mode===7)check([1,2,4].includes(step));
  let t=p.subarray(step?41:40);
  if(mode!==5)t=await transform(t,false,mode===6?2*x.length:x.length);
  if(mode===5||mode===6){
    let j=0;
    for(let i=0;i<t.length;i++){
      check(j<x.length);const c=t[i];
      if(c<128)x[j++]=c;
      else if(c===255){check(t[++i]>=128);x[j++]=t[i]}
      else{const w=wordBytes[c-128];check(j+w.length<=x.length);x.set(w,j);j+=w.length}
    }
    check(j===x.length);
  }else{
    check(t.length===x.length);x.set(t);
    if(step)for(let i=step;i<x.length;i++)x[i]+=x[i-step];
  }
}

async function encode(bytes,{dictionary=true,base=null,stats={}}={}){
  return adaptive(bytes,dictionary,base,stats);
}

return Object.freeze({encode,decode:restore,pack,adaptive,restore,repair,textCode,parseCode,equal,MAX});
});
