// After generating the media fixtures, compare DX5 with the native CLI.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {execFileSync}=require('node:child_process')
const dx5=require('./dx5.cjs')
const fc=require('..')
async function run() {
  const folder=fs.mkdtempSync('build/media-test-')
  try {
    for (const file of ['bundle.zip','chart.jpg','chart.png','clip.mp4','duplicate.zip','note.html','ramp.bin']) {
      const path='build/media/'+file
      const input=fs.readFileSync(path)
      const packets=[]
      for (const flags of [[],['--quick']]) {
        const out=folder+'/'+file+packets.length
        execFileSync(process.argv[2] || 'build/caulicore',['pack',path,out,...flags])
        const p=fs.readFileSync(out)
        assert.deepEqual(Buffer.from(await fc.restore(p)),input)
        packets.push(p)
      }
      const selected=await dx5.encode(input)
      assert.deepEqual(await dx5.decode(selected),input)
      console.log(file,input.length,packets[0].length,packets[1].length,
        packets[0].equals(packets[1])?'identical':'different',selected.length,selected.subarray(0,3).toString())
    }
  } finally { fs.rmSync(folder,{recursive:true,force:true}) }
}
run().catch(e=>{console.error(e);process.exitCode=1})
