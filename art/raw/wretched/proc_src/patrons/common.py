import json, os, numpy as np
from PIL import Image
R='/home/user/viruette-demo-vault/'
SP=R+'art/final/wretched/sprites/'
S='/tmp/claude-0/s/809958698887/scratchpad/wretched-patrons/'
PAL=[tuple(int(c[i:i+2],16) for i in (1,3,5)) for c in json.load(open(R+'art/palettes.json'))['wretched']['colors']]
PALA=np.array(PAL)
BAYER4=np.array([[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]])/16.0+1/32
def load(p): return np.array(Image.open(p).convert('RGBA'))
def idx_to_rgba(idx):
    """idx: int array, -1 = transparent"""
    out=np.zeros(idx.shape+(4,),np.uint8)
    m=idx>=0
    out[m,:3]=PALA[idx[m]]; out[m,3]=255
    return out
def rgba_to_idx(a):
    out=-np.ones(a.shape[:2],int)
    for i,c in enumerate(PAL):
        out[(a[...,3]==255)&(a[...,0]==c[0])&(a[...,1]==c[1])&(a[...,2]==c[2])]=i
    return out
def save_idx(idx,path): Image.fromarray(idx_to_rgba(idx)).save(path)
def snap(a,cut=128):
    a=a.astype(int); out=-np.ones(a.shape[:2],int)
    m=a[...,3]>=cut
    d=((a[...,None,:3]-PALA[None,None])**2*np.array([.3,.59,.11])).sum(-1)
    out[m]=d.argmin(-1)[m]
    return out
def sheet(frames,path,scale=4,cols=8,bg=(40,40,48)):
    """frames: list of idx arrays"""
    h,w=frames[0].shape; rows=(len(frames)+cols-1)//cols
    out=Image.new('RGBA',(cols*(w*scale+4),rows*(h*scale+4)),bg+(255,))
    px=np.array(out)
    yy,xx=np.mgrid[0:px.shape[0],0:px.shape[1]]
    px[((yy//8+xx//8)%2)==1,:3]=(58,58,68)
    out=Image.fromarray(px)
    for n,f in enumerate(frames):
        im=Image.fromarray(idx_to_rgba(f)).resize((w*scale,h*scale),Image.NEAREST)
        out.alpha_composite(im,((n%cols)*(w*scale+4)+2,(n//cols)*(h*scale+4)+2))
    out.save(path)
def diffs(frames):
    n=len(frames); return [int((frames[i]!=frames[(i+1)%n]).sum()) for i in range(n)]
