"""Python 3.9+. Run at project root with path to native executable."""
import sys, tempfile, pathlib, subprocess, random, hashlib, json, zlib
exe=pathlib.Path(sys.argv[1]).resolve()
rng=random.Random(1384)
def trial(label,target):
    with tempfile.TemporaryDirectory() as temp:
        root=pathlib.Path(temp)
        (root/'input').write_bytes(target)
        def call(*args):
            return subprocess.run([exe,*args],cwd=temp,capture_output=True,text=True,check=True).stdout
        sizes=[]
        for i,opts in enumerate([['--legacy'],['--no-dict'],[]]):
            code='code'+str(i)
            mode=call('pack','input',code,*opts).split(':')[0]
            raw=(root/code).read_bytes()
            assert raw[8:40]==hashlib.sha256(target).digest()
            call('restore',code,'out'+str(i))
            assert (root/('out'+str(i))).read_bytes()==target
            sizes.append(len(raw))
        assert sizes==sorted(sizes,reverse=True)
        print('|',label,'|',len(target),'|',' | '.join(map(str,sizes)),'|',mode,'|')
print('| Fixture | Original | Legacy | No D1 | Auto | Selected |')
print('|---|---:|---:|---:|---:|---|')
trial('HTML',b'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>South Coast</title></head><body><div class="weather">Summer</div></body></html>')
trial('JSON',json.dumps(dict(name='Nightfall',version='1.2.3',description='Local diagnostics',enabled=True,metadata={'author':'Rory','size':456,'path':'/opt/nightfall'})).encode())
for file in ['src/main.c','caulicore.js','src/caulicore.c','FC1.md']:
    trial(file,pathlib.Path(file).read_bytes())
trial('CSV', ''.join(f'{i},unit-{i%10},{i%365},OK\n' for i in range(50000)).encode())
trial('16-bit ramp',b''.join((i%65536).to_bytes(2,'little') for i in range(512*1024)))
trial('Pseudorandom',rng.randbytes(1024*1024))
trial('Compressed noise',zlib.compress(rng.randbytes(32000)))
