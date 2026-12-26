'use strict';
const {MAX,parseCode,textCode,restore,repair,adaptive}=CauliCore;
function check(ok,message='Invalid capsule'){if(!ok)throw Error(message)}
const $=id=>document.getElementById(id);
const methodNames=['Literal','Recipe','Shared reference','Blind repair','DEFLATE','D1','D1 + DEFLATE','Prediction + DEFLATE'];
const fmt=n=>n.toLocaleString('en-AU');
let packet,original,baseData,received,download;

function clear(){
  packet=null;error();$('code').value='';
  for(const id of ['orig','size','chars'])$(id).textContent='—';
  for(const id of ['info','stats'])$(id).textContent='';
}
function error(message=''){$('err').textContent=message;$('err').hidden=!message}
async function busy(fn){
  error();
  const controls=document.querySelectorAll('button,input,textarea,select');
  for(const el of controls)el.disabled=true;
  try{await fn()}catch(e){error(e.message||'Unable to process this input.')}
  finally{for(const el of controls)el.disabled=false}
}
async function file(id){
  const f=$(id).files[0];check(f,'Choose the required file first.');check(f.size<=MAX,'File exceeds 16 MiB.');
  return new Uint8Array(await f.arrayBuffer());
}
async function build(){
  clear();const mode=$('method').value;
  original=$('source').files.length?await file('source'):new TextEncoder().encode($('note').value);
  check(original.length<=MAX,'Source exceeds 16 MiB.');
  const stats={};
  baseData=mode==='base'?await file('base'):null;
  const p=mode==='blind'?await repair(original,$('width').valueAsNumber):await adaptive(original,mode!=='plain',baseData,stats);
  packet=p;
  $('orig').textContent=fmt(original.length)+' B';$('size').textContent=fmt(p.length)+' B';
  $('info').textContent=methodNames[p[3]]+' · '+(p[3]===3?'receiver needs a close copy':p[3]===2?'receiver needs the same reference':'no reference file required');
  $('stats').textContent=mode==='blind'?'The changes must fit in a single region.':mode==='plain'?'Dictionary disabled.':'Without D1 · '+fmt(stats.plain)+' bytes. Dictionary saving · '+fmt(stats.plain-p.length)+' bytes.';
  const s=textCode(p);$('code').value=s;
  $('chars').textContent=fmt(s.length);
}
function demo(){
  $('source').value='';$('note').value='<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>South Coast</title></head><body><div class="weather">Summer</div></body></html>';
  $('method').value='auto';$('widthPane').hidden=$('basePane').hidden=true;
  return busy(build);
}
function saveBlob(blob,name){
  const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
function requireCode(){check(packet,'Encode the source first.')}
function tab(read){
  error();$('send').hidden=read;$('receive').hidden=!read;
  $('read').setAttribute('aria-pressed',String(read));$('make').setAttribute('aria-pressed',String(!read));
}
$('make').onclick=()=>tab(false);$('read').onclick=()=>tab(true);
$('build').onclick=()=>busy(build);$('demo').onclick=demo;
$('method').onchange=()=>{clear();$('widthPane').hidden=$('method').value!=='blind';$('basePane').hidden=$('method').value!=='base'};
$('source').onchange=()=>{if($('source').files.length)$('note').value='';clear()};
$('note').oninput=()=>{$('source').value='';clear()};
$('base').onchange=clear;$('width').oninput=clear;
$('txt').onclick=()=>busy(()=>{requireCode();saveBlob(new Blob([$('code').value],{type:'text/plain'}),'CauliCore.txt')});
$('copy').onclick=async()=>{
  if(!packet)return error('Encode the source first.');
  try{await navigator.clipboard.writeText($('code').value);$('copy').textContent='Copied'}
  catch{$('code').select();$('copy').textContent='Select Copy'}
  setTimeout(()=>$('copy').textContent='Copy text',1600);
};

$('binary').onclick=()=>busy(()=>{requireCode();saveBlob(new Blob([packet]),'payload.ccore')});
function forget(){download=null;$('plainPreview').hidden=true;$('plainPreview').value='';$('save').hidden=true;$('result').textContent=''}
$('packetFile').onchange=()=>{forget();$('paste').value=''};
$('paste').oninput=()=>{forget();$('packetFile').value=''};
$('reference').onchange=forget;
$('decode').onclick=()=>busy(rebuild);
async function rebuild(){
  forget();
  const f=$('packetFile').files[0];
  if(f){
    check(f.size<=MAX*2,'Input too large.');
    const bytes=new Uint8Array(await f.arrayBuffer());
    received=new TextDecoder().decode(bytes.subarray(0,4))==='FC1.'?parseCode(new TextDecoder().decode(bytes)):bytes;
  }else received=parseCode($('paste').value);
  const needRef=received[3]===2||received[3]===3;
  const x=await restore(received,needRef?await file('reference'):null);
  if(x.length&&x.length<=65536&&!x.some(v=>v<32&&v!==9&&v!==10&&v!==13)){
    try{
      $('plainPreview').value=new TextDecoder('utf-8',{fatal:true}).decode(x);
      $('plainPreview').hidden=false;
    }catch{}
  }
  download=x;$('result').textContent='SHA-256 verified · '+fmt(x.length)+' bytes reconstructed.';$('save').hidden=false;
}
$('save').onclick=()=>{if(download)saveBlob(new Blob([download],{type:'application/octet-stream'}),$('plainPreview').hidden?'restored.bin':'restored.txt')};
demo();
