import sys; sys.path.insert(0,'/tmp/claude-0/s/809958698887/scratchpad/wretched-patrons')
from prep import *
from PIL import ImageDraw
GREY={13:1,14:2,15:3,16:4}
def key(k,which='rest'): return rgba_to_idx(load(RAW+f'key_patron_{k}_{which}.png'))
def shift(f,dx,dy):
    g=-np.ones_like(f); h,w=f.shape
    ys0,ys1=max(0,dy),min(h,h+dy); xs0,xs1=max(0,dx),min(w,w+dx)
    g[ys0:ys1,xs0:xs1]=f[ys0-dy:ys1-dy,xs0-dx:xs1-dx]; return g
def align(A,base,ref,rng=2):
    x0,y0,x1,y1=ref; best=None
    for dy in range(-rng,rng+1):
        for dx in range(-rng,rng+1):
            s=shift(A,dx,dy); c=int((s[y0:y1+1,x0:x1+1]!=base[y0:y1+1,x0:x1+1]).sum())+abs(dx)+abs(dy)
            if best is None or c<best[0]: best=(c,dx,dy)
    return shift(A,best[1],best[2]),best
def zmask(zones):
    m=np.zeros((64,64),bool)
    for x0,y0,x1,y1 in zones: m[y0:y1+1,x0:x1+1]=True
    return m
def compose(base,A,zones,ref):
    A2,b=align(A,base,ref); out=base.copy(); m=zmask(zones); out[m]=A2[m]; return out,b
def degrey(f,keep=None):
    f=f.copy()
    for g,t in GREY.items():
        m=(f==g)
        if keep is not None: m&=~keep
        f[m]=t
    return f
def pinholes(f):
    f=f.copy(); m=f>=0
    for y in range(1,63):
        for x in range(1,63):
            if not m[y,x] and m[y-1,x] and m[y+1,x] and m[y,x-1] and m[y,x+1]: f[y,x]=0
    return f
def report(name,frames,lo=51):
    d=diffs(frames); print(name,'diffs',d)
    bot=set(int(np.nonzero((f>=0).any(1))[0].max()) for f in frames); top=[int(np.nonzero((f>=0).any(1))[0].min()) for f in frames]
    xs=[(int(np.nonzero((f>=0).any(0))[0].min()),int(np.nonzero((f>=0).any(0))[0].max())) for f in frames]
    feet=all((f[55:61]==frames[0][55:61]).all() for f in frames)
    first=min((y for y in range(64) if not all((f[y]==frames[0][y]).all() for f in frames)),default=None)
    last=max((y for y in range(64) if not all((f[y]==frames[0][y]).all() for f in frames)),default=None)
    print('  bottom',bot,'top',top,'h',[61-t for t in top][:1],'x',min(a for a,b in xs),max(b for a,b in xs),'feet rows 55-60 identical:',feet,'rows that change:',first,'..',last)
    print('  colours',sorted(set(np.concatenate([f[f>=0] for f in frames]).tolist())),'components',[len(components(f>=0)[1]) for f in frames])
def zoomsheet(frames,path,scale=8,cols=8,marks=None):
    """marks: list (per frame) of dict name->(x,y) drawn as coloured brackets"""
    sheet(frames,path,scale,cols)
    if marks:
        im=Image.open(path).convert('RGBA'); d=ImageDraw.Draw(im); h,w=frames[0].shape
        col={'mouth':(80,220,255,255),'ember':(80,255,80,255),'glass':(255,80,255,255)}
        for n,mk in enumerate(marks):
            ox=(n%cols)*(w*scale+4)+2; oy=(n//cols)*(h*scale+4)+2
            for k,p in mk.items():
                if p is None: continue
                x,y=p; d.rectangle([ox+x*scale-1,oy+y*scale-1,ox+(x+1)*scale,oy+(y+1)*scale],outline=col[k])
        im.save(path)
