from build import *
from view import loadraw
K='drink_a'
def glassfix(f,zone):
    """glass = cluster of bright pixels (>=10) in zone. keep 2 px of pale highlight (12), rest of the glass -> dark red"""
    f=f.copy(); m=(f>=10)&zmask([zone]); ys,xs=np.nonzero(m)
    assert len(ys)>0
    pts=sorted(zip(ys.tolist(),xs.tolist()))          # topmost, then leftmost
    y,x=pts[0]; f[m]=4
    hl=[(x,y)]; f[y,x]=12
    for (xx,yy) in ((x,y+1),(x+1,y)):
        if m[yy,xx]: f[yy,xx]=12; hl.append((xx,yy)); break
    return f,hl
def frames():
    base=key(K); A=loadraw('anim16_patron_drink_a_2')
    seq=[0]*6+[2,4,6]+[8,9,10]+[7,5,3,1]
    zones=[(27,0,63,17),(33,17,63,31)]; ref=(16,30,45,50)
    out=[]; G=[]
    for j,i in enumerate(seq):
        f,b=compose(base,A[i],zones,ref)
        f,hl=glassfix(f,(34,0,63,31)); f=degrey(f); f[(f>=10)&(f!=12)]=9
        f=pinholes(biggest(f)); out.append(f); G.append(hl[0])
        print(j,'src',i,'align',b,'glass',hl)
    return out,G
if __name__=='__main__':
    fr,G=frames(); report(K,fr)
    zoomsheet(fr,S+f'z_{K}.png',8,8,[{'glass':g} for g in G])
