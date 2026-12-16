from build import *
from view import loadraw
K='smoke_a'
EM,PA=100,101
CIG={0:((46,40),[(44,40),(45,40)]),1:((47,38),[(45,38),(46,38)]),2:((50,32),[(49,32)]),3:((49,24),[(48,25),(48,26)]),
     4:((44,17),[(44,18),(43,19)]),7:((38,13),[(37,13)]),8:((38,13),[(37,13)]),9:((38,13),[(37,13)])}
def mark(A,i):
    A=A.copy(); e,pa=CIG[i]
    A[e[1],e[0]]=EM
    for x,y in pa: A[y,x]=PA
    return A
def frames(zones=[(29,0,63,16),(36,17,63,42)],ref=(20,20,35,50),seq=[0]*6+[2,3,4]+[7,8,9]+[4,3,2,1]):
    base=key(K); A=loadraw('anim16_patron_smoke_a_2')
    out=[]; E=[]
    for j,i in enumerate(seq):
        f,b=compose(base,mark(A[i],i),zones,ref)
        f=degrey(f); f[(f>=10)&(f<100)]=1
        ys,xs=np.nonzero(f==EM); assert len(ys)==1,(j,i,len(ys))
        f[f==EM]=11; f[f==PA]=15
        f=pinholes(biggest(f)); out.append(f); E.append((int(xs[0]),int(ys[0])))
        print(j,'src',i,'align',b,'ember',E[-1])
    return out,E
if __name__=='__main__':
    fr,E=frames(); report(K,fr)
    zoomsheet(fr,S+f'z_{K}.png',8,8)
