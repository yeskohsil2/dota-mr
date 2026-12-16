import concurrent.futures,gzip,io,json,pathlib,subprocess,sys
root=pathlib.Path(sys.argv[1] if len(sys.argv)>1 else '.tgs')
root.mkdir(exist_ok=True,parents=True)
web=pathlib.Path(__file__).resolve().parents[1]/'web'/'public'
docs=[m[2] for g in json.loads((web/'gifts/index.json').read_text()) for m in g['models']]
def valid(raw):
    try:
        with gzip.GzipFile(fileobj=io.BytesIO(raw)) as f:
            src=f.read(4194305)
        return len(src)<=4194304 and bool(json.loads(src).get('layers'))
    except (OSError,EOFError,ValueError):
        return False
def fetch(d):
    p=root/(d+'.tgs')
    if (web/'motion'/(d+'.webp')).exists() or p.exists() and valid(p.read_bytes()):return True
    res=subprocess.run(['curl','-fsS','--max-time','15','--max-filesize','524288','https://api.changes.tg/document/'+d+'.tgs'],capture_output=True)
    if res.returncode or not valid(res.stdout):return False
    tmp=p.with_suffix('.part')
    tmp.write_bytes(res.stdout)
    tmp.replace(p)
    return True
with concurrent.futures.ThreadPoolExecutor(6) as pool:
    n=0
    for i,ok in enumerate(pool.map(fetch,docs),1):
        n+=ok
        if i%250==0 or i==len(docs):print(n,i,flush=True)
    sys.exit(int(n!=len(docs)))
