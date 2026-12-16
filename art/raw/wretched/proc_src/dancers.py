import sys; sys.path.insert(0,'/tmp/claude-0/s/809958698887/scratchpad/wretched-anim')
from common import *
from collections import deque
RAW=R+'art/raw/wretched/'
def rawframe(clip,i):
    p=RAW+clip+('' if i==0 else f'.{i}')+'.png'
    return snap(load(p))
def components(mask):
    lab=-np.ones(mask.shape,int); n=0; sizes=[]
    for y,x in zip(*np.nonzero(mask)):
        if lab[y,x]>=0: continue
        q=deque([(y,x)]); lab[y,x]=n; c=0
        while q:
            cy,cx=q.popleft(); c+=1
            for dy in (-1,0,1):
                for dx in (-1,0,1):
                    ny,nx=cy+dy,cx+dx
                    if 0<=ny<mask.shape[0] and 0<=nx<mask.shape[1] and mask[ny,nx] and lab[ny,nx]<0: lab[ny,nx]=n; q.append((ny,nx))
        sizes.append(c); n+=1
    return lab,sizes
GREYMAP={13:1,14:2,15:3,16:3,12:11}
def clean(f,keep_bright=False):
    f=f.copy()
    if not keep_bright:
        for g,t in GREYMAP.items(): f[f==g]=t
    lab,sizes=components(f>=0)
    if sizes:
        big=int(np.argmax(sizes))
        f[(lab>=0)&(lab!=big)]=-1          # drop everything not attached to the figure
    # fill 1px transparent pinholes fully enclosed by the figure
    m=f>=0
    for y in range(1,63):
        for x in range(1,63):
            if not m[y,x] and m[y-1,x] and m[y+1,x] and m[y,x-1] and m[y,x+1]: f[y,x]=f[y,x-1] if f[y,x-1] in (0,1,2) else 0
    return f
def build(seq,shift=1):
    """seq: list of (clip, frame index). returns final frames (shifted up `shift` px so the feet end on row 60)"""
    out=[]
    for clip,i in seq:
        f=clean(rawframe(clip,i))
        out.append(np.roll(f,-shift,0))
    return out
def report(name,frames):
    print(name,'frames',len(frames),'diffs',diffs(frames))
    bot=[int(np.nonzero((f>=0).any(1))[0].max()) for f in frames]; top=[int(np.nonzero((f>=0).any(1))[0].min()) for f in frames]
    print('  bottom rows',set(bot),'top',top)
    # planted feet: lowest rows identical in every frame?
    for y in range(60,48,-1):
        same=all((f[y]==frames[0][y]).all() for f in frames)
        nd=max(int((f[y]!=frames[0][y]).sum()) for f in frames)
        print(f'  row {y}: identical={same} maxdiff={nd}',end=';')
    print()
    cols=sorted(set(np.concatenate([f[f>=0] for f in frames]).tolist())); print('  colours',cols)
if __name__=='__main__':
    seq=[('anim16_dancer_b_2',i) for i in range(16)]
    fr=build(seq); report('b',fr); sheet(fr,S+'prev_dancer_b.png',6,8)
