"""Run with Python 3.9+ and the path to a compiled caulicore executable."""
from pathlib import Path
from random import Random
from subprocess import run
from tempfile import TemporaryDirectory
import base64,sys

exe=Path(sys.argv[1]).resolve()
rng=Random(7802)
target=rng.randbytes(1024*1024)
with TemporaryDirectory() as d:
    root=Path(d)
    def call(*args,ok=True):
        result=run([exe,*args],cwd=root,capture_output=True)
        if (result.returncode==0)!=ok: raise RuntimeError(result.stderr)
    (root/'target').write_bytes(target)
    # The only inputs on the sending side are the new bytes and the budget.
    call('repair','target','code','32','--text')
    text=(root/'code').read_text()
    print(len(text),'characters',text)
    assert len(text)==111
    (root/'target').unlink()
    # These receiver files are created AFTER the code. Differences occur at different offsets.
    refs=[
        target[:512]+b'?'*32+target[544:],
        target[:371000]+target[371032:],
        target[:907000]+rng.randbytes(8192)+target[907000:],
        b'!'+target[1:-1]+b'?'
    ]
    for i,ref in enumerate(refs):
        (root/'reference').write_bytes(ref)
        call('restore','code','out','--base','reference',ok=i!=3)
        if i!=3:
            assert (root/'out').read_bytes()==target
            print('Verified recipient',i+1)
            (root/'out').unlink()
        else:
            assert not (root/'out').exists()
            print('Two distant edits rejected as expected.')

    # Extension experiment. A width-32 fold and only 32 MORE bytes make width 64.
    (root/'target').write_bytes(target)
    call('repair','target','wide','64')
    wide=(root/'wide').read_bytes()
    old=base64.urlsafe_b64decode(text[4:]+'=')
    extra=wide[80:]
    first=bytes(a^b for a,b in zip(old[48:],extra))
    combined=old[:48]+first+extra
    assert combined==wide and len(extra)==32
    (root/'combined').write_bytes(combined)
    (root/'reference').write_bytes(target[:50000]+target[50064:])
    call('restore','code','out','--base','reference',ok=False)
    call('restore','combined','out','--base','reference')
    assert (root/'out').read_bytes()==target
    print('Verified a 64-byte gap with a 32-byte extension.')
