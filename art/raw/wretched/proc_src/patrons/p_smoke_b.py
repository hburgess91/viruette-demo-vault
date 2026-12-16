from build import *
from view import loadraw
K='smoke_b'
EM,PA=100,101
def mark(A):
    """cigarette as generated: dark greys (13/14) ending in one orange (9) pixel at the tip"""
    A=A.copy(); z=zmask([(38,10,63,20)])
    ys,xs=np.nonzero((A==9)&z); assert len(ys)==1; ey,ex=int(ys[0]),int(xs[0])
    gy,gx=np.nonzero(((A==13)|(A==14))&z)
    g=sorted(zip(gy.tolist(),gx.tolist()),key=lambda p:(abs(p[1]-ex)+abs(p[0]-ey)))
    for n,(y,x) in enumerate(g): A[y,x]=PA if n<2 else 0
    A[ey,ex]=EM; return A
def frames(zones=[(24,0,63,16),(36,17,63,31)],ref=(18,20,36,50),seq=[0]*5+[2,3,4]+[6,8,10]+[13,14,15]+[0,0]):
    base=key(K); A=loadraw('anim16_patron_smoke_b_2')
    out=[]; E=[]
    for j,i in enumerate(seq):
        f,b=compose(base,mark(A[i]),zones,ref)
        f=degrey(f); f[(f>=10)&(f<100)]=9
        ys,xs=np.nonzero(f==EM); assert len(ys)==1,(j,i,len(ys))
        f[f==EM]=11; f[f==PA]=15
        f=pinholes(biggest(f)); out.append(f); E.append((int(xs[0]),int(ys[0])))
        print(j,'src',i,'align',b,'ember',E[-1])
    return out,E
if __name__=='__main__':
    fr,E=frames(); report(K,fr)
    zoomsheet(fr,S+f'z_{K}.png',8,8)
