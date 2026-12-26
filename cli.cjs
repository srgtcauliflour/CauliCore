const fs=require('node:fs'),core=require('./caulicore.js');
const [cmd,input,output,...args]=process.argv.slice(2);
function load(file,max=core.MAX){
  if(fs.statSync(file).size>max)throw Error('Input exceeds the JavaScript limit.');
  return Uint8Array.from(fs.readFileSync(file));
}
async function main(){
  const width=cmd==='repair'?Number(args.shift()):null;
  if(!input||!output||!['pack','restore','repair'].includes(cmd))
    throw Error('node cli.cjs pack INPUT OUTPUT [--no-dict] [--base FILE] [--text]\nnode cli.cjs repair INPUT OUTPUT WIDTH [--text]\nnode cli.cjs restore CODE OUTPUT [--base FILE]');
  let base=null,text=false,dictionary=true;
  while(args.length){
    const a=args.shift();
    if(a==='--base'&&args.length&&cmd!=='repair')base=load(args.shift());
    else if(a==='--text'&&cmd!=='restore')text=true;
    else if(a==='--no-dict'&&cmd==='pack')dictionary=false;
    else throw Error('Unknown or incomplete option '+a);
  }
  const data=load(input,cmd==='restore'?2*core.MAX:core.MAX);
  let result;
  if(cmd==='restore'){
    const packet=Buffer.from(data.subarray(0,4)).toString()==='FC1.'?core.parseCode(new TextDecoder().decode(data)):data;
    result=await core.decode(packet,base);
  }else{
    const packet=cmd==='repair'?await core.repair(data,width):await core.encode(data,{base,dictionary});
    result=text?core.textCode(packet):packet;
  }
  fs.writeFileSync(output,result,{flag:'wx'});
  console.log(cmd==='restore'?'Verified':'Wrote',result.length,'bytes');
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
