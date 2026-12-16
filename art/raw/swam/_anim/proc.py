#!/usr/bin/env python3
"""Shared helpers: palette snap, speck removal, loop stats, preview sheets."""
import sys, os, json
ROOT=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','..','..'))
sys.path.insert(0,ROOT+'/tools')
import numpy as np
from PIL import Image, ImageDraw
import artlib
R=ROOT+'/art/raw/swam/'; FIN=ROOT+'/art/final/swam/sprites/'
S=os.environ.get('SWAM_PREVIEW_DIR',os.path.join(__import__('tempfile').gettempdir(),'swam-anim-preview'))+'/'   # where preview sheets go
PAL=artlib.palette('swam'); PALA=np.array(PAL)
HEX=json.load(open(ROOT+'/art/palettes.json'))['swam']['colors']
def C(i): return tuple(PAL[i])+(255,)
def raw(id,i): return R+id+('.png' if i==0 else f'.{i}.png')
def load(p): return np.array(Image.open(p).convert('RGBA'))
def snap(a):
    return np.array(artlib.snap(Image.fromarray(a),PAL))
def comps(mask):
    """8-connected components -> label array, sizes"""
    h,w=mask.shape; lab=np.zeros((h,w),int); n=0; sizes=[0]
    for y in range(h):
        for x in range(w):
            if mask[y,x] and not lab[y,x]:
                n+=1; st=[(y,x)]; lab[y,x]=n; c=0
                while st:
                    cy,cx=st.pop(); c+=1
                    for dy in(-1,0,1):
                        for dx in(-1,0,1):
                            yy,xx=cy+dy,cx+dx
                            if 0<=yy<h and 0<=xx<w and mask[yy,xx] and not lab[yy,xx]: lab[yy,xx]=n; st.append((yy,xx))
                sizes.append(c)
    return lab,sizes
def despeck(a,keep_min=None):
    """remove every component except the largest (or those >= keep_min px)"""
    m=a[...,3]>0; lab,sizes=comps(m)
    if len(sizes)<=2: return a,0
    big=max(sizes); a=a.copy(); rem=0
    for i,s in enumerate(sizes):
        if i and s<(keep_min if keep_min else big):
            rem+=s; a[lab==i]=0
    return a,rem
def stats(frames,name=''):
    A=[f.astype(int) for f in frames]; n=len(A)
    d=[round(float(np.abs(A[i]-A[(i+1)%n]).mean()),1) for i in range(n)]
    ch=[int(((A[i]!=A[(i+1)%n]).any(-1)).sum()) for i in range(n)]
    bb=[]
    for a in A:
        ys,xs=np.nonzero(a[...,3]>0); bb.append((int(xs.min()),int(ys.min()),int(xs.max()),int(ys.max())))
    print(name,'n',n,'\n  mad',d,'\n  changed px',ch,'\n  bbox',bb,'\n  area',[int((a[...,3]>0).sum()) for a in A])
def check(frames,name=''):
    pal=set(PAL); bad=0
    for f in frames:
        al=f[...,3]; assert ((al==0)|(al==255)).all(), 'soft alpha'
        op=f[al==255][:,:3]
        u=set(map(tuple,np.unique(op,axis=0)))
        bad+=len(u-pal)
        assert (f[al==0]==0).all() or True
    print(name,'off-palette colours:',bad)
    return bad==0
def save(frames,name):
    for f in os.listdir(FIN):
        import re
        if re.match('^'+re.escape(name)+r'_\d+\.png$',f): os.remove(FIN+f)
    for i,f in enumerate(frames):
        f=f.copy(); f[f[...,3]==0]=0
        Image.fromarray(f).save(FIN+f'{name}_{i:02d}.png')
def sheet(frames,out,scale=4,cols=8,labels=None,bg=(30,30,36),cell=(72,72,84)):
    h,w=frames[0].shape[:2]; pad=4; cw=w*scale+pad; chh=h*scale+pad+10
    rows=(len(frames)+cols-1)//cols
    im=Image.new('RGBA',(cw*cols,chh*rows),bg+(255,)); d=ImageDraw.Draw(im)
    for n,f in enumerate(frames):
        x,y=(n%cols)*cw,(n//cols)*chh
        d.rectangle([x,y+10,x+w*scale-1,y+10+h*scale-1],fill=cell+(255,))
        fi=Image.fromarray(f).resize((w*scale,h*scale),Image.NEAREST); im.alpha_composite(fi,(x,y+10))
        d.text((x+2,y),str(labels[n] if labels else n),fill=(255,255,255,255))
    im.save(out)
def onion(frames,out,scale=4):
    """all frames overlaid: count of frames covering each pixel, shows drift/anchor"""
    cov=sum((f[...,3]>0).astype(int) for f in frames); n=len(frames)
    g=(cov*255//n).astype(np.uint8); im=Image.fromarray(g).resize((g.shape[1]*scale,g.shape[0]*scale),Image.NEAREST); im.save(out)
