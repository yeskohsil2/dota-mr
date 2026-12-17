import json,pathlib
from PIL import Image
web=pathlib.Path('apps/web/public')
ids=[m[2] for g in json.loads((web/'gifts/index.json').read_text()) for m in g['models']]
assert len(ids)==len(set(ids))==8059
for d in ids:
    p=web/'motion'/(d+'.webp')
    with Image.open(p if p.exists() else pathlib.Path('.webp')/p.name) as img:
        assert img.format=='WEBP' and img.is_animated and img.info['loop']==0,d
        first=img.convert('RGBA').tobytes()
        for i in range(1,img.n_frames):
            img.seek(i)
            if img.convert('RGBA').tobytes()!=first:break
        else:raise ValueError(d)
print('Animated WebP',len(ids))
