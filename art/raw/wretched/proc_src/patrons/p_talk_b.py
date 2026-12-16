from build import *
from view import loadraw
K='talk_b'
def glassfix(f):
    """tumbler drawn in greys with a pale pixel: keep the pale pixel + the one below as the 2px highlight, glass body dark red"""
    f=f.copy(); z=zmask([(38,14,52,32)])
    ys,xs=np.nonzero((f==12)&z); assert len(ys)>=1,len(ys)
    y,x=sorted(zip(ys.tolist(),xs.tolist()))[0]
    f[((f>=10))&z]=4; f[y,x]=12; f[y+1,x]=12
    return f,[(x,y),(x,y+1)]
def nod(f,level,y0=10,y1=18,ymid=14):
    """head block rows y0..y1 dips 1px; level 2: the top of the head also tips 1px forward"""
    g=f.copy(); head=f[y0:y1+1].copy()
    g[y0]=-1; 
    for n,y in enumerate(range(y0,y1+1)):
        row=head[n]
        if level==2 and y<=ymid: row=np.roll(row,1)
        dst=g[y+1].copy(); m=row>=0; dst[m]=row[m]
        # pixels of the old head that the moved head no longer covers: keep only below the chin line
        if y+1<=y1: dst[~m]=-1
        g[y+1]=dst
    return g
def frames():
    base=key(K); A=loadraw('anim16_patron_talk_b_3')
    seq=[0,'n1','n2','n2','n1',0,3,4,5,5,4,3,0,'n1','n1',0]
    out=[]; G=[]
    for j,i in enumerate(seq):
        if isinstance(i,str): f=nod(base,int(i[1]))
        else:
            f=base.copy(); f[:55]=A[i][:55]
        f,hl=glassfix(f); f=degrey(f); f[(f>=10)&(f!=12)]=9
        f=pinholes(biggest(f)); out.append(f); G.append(hl[0])
        print(j,'src',i,'glass',hl)
    return out,G
if __name__=='__main__':
    fr,G=frames(); report(K,fr)
    zoomsheet(fr,S+f'z_{K}.png',8,8)
