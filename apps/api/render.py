import concurrent.futures,json,pathlib
from webp import encode
root=pathlib.Path('.tgs')
dst=pathlib.Path('.webp')
web=pathlib.Path(__file__).resolve().parents[1]/'web'/'public'
def render(p):
    out=dst/(p.stem+'.webp')
    if out.exists():
        with out.open('rb') as f:
            if b'ANIM' in f.read(64):return out.stat().st_size
    raw=p.read_bytes()
    b=encode(raw,84,9)
    if len(b)>62000:b=encode(raw,72,7)
    tmp=out.with_suffix('.part')
    tmp.write_bytes(b)
    tmp.replace(out)
    return len(b)
if __name__=='__main__':
    dst.mkdir(exist_ok=True)
    ids={m[2] for g in json.loads((web/'gifts/index.json').read_text()) for m in g['models']}
    files=[root/(d+'.tgs') for d in sorted(ids) if not (web/'motion'/(d+'.webp')).exists()]
    with concurrent.futures.ProcessPoolExecutor(2) as pool:
        n=0
        for i,size in enumerate(pool.map(render,files,chunksize=4),1):
            n+=size
            if i%100==0:print(i,len(files),flush=True)
        print('WebP',len(ids),n)
