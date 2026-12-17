import gzip,io,json,sys
from rlottie_python import LottieAnimation
def encode(raw,w=144,rate=16):
    with gzip.GzipFile(fileobj=io.BytesIO(raw)) as f:
        src=f.read(4194305)
    if len(src)>4194304:raise ValueError()
    data=json.loads(src)
    if any('p' in a or 'u' in a for a in data.get('assets',[])):raise ValueError()
    anim=LottieAnimation.from_data(src.decode())
    n=anim.lottie_animation_get_totalframe()
    fps=anim.lottie_animation_get_framerate()
    if not 1<n<=900 or not 1<=fps<=120:raise ValueError()
    length=n/fps
    count=max(2,min(48,round(rate*length)))
    frames=[anim.render_pillow_frame(i*n//count,width=w,height=w) for i in range(count)]
    out=io.BytesIO()
    frames[0].save(out,'WEBP',save_all=True,append_images=frames[1:],duration=round(1000*length/count),loop=0,quality=68 if w==144 else 54,method=4 if w==144 else 0,alpha_quality=70)
    if b'ANIM' not in out.getvalue()[:64]:raise ValueError()
    return out.getvalue()
if __name__=='__main__':
    sys.stdout.buffer.write(encode(sys.stdin.buffer.read(524288)))
