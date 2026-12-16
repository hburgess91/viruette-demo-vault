import sys; sys.path.insert(0,'/tmp/claude-0/s/809958698887/scratchpad/wretched-anim')
from common import *
from PIL import ImageDraw
W,H=96,40
def poly(pts,val,im):
    d=ImageDraw.Draw(im); d.polygon(pts,fill=val)
im=Image.new('L',(W,H),255)   # 255 = transparent, else palette index
# --- body shell (index 1) : boxy three-box saloon, nose to the right
body=[(3,17),(5,16),(19,16),(21,15),(27,5),(29,3),(55,3),(57,4),(65,15),(67,16),(89,18),(92,19),(93,21),(93,30),(92,32),(88,34),(8,34),(4,32),(3,30)]
poly(body,1,im)
a=np.array(im).astype(int); a[a==255]=-1
# sill / underbody shadow
for y in (33,34):
    for x in range(W):
        if a[y,x]==1: a[y,x]=0
# wheel arches + wheels
def disc(cx,cy,r,val,cond=None):
    for y in range(H):
        for x in range(W):
            if (x-cx)**2+(y-cy)**2<=r*r and (cond is None or cond(x,y)): a[y,x]=val
WCY=33.0
for cx in (24,76):
    disc(cx,WCY,8.6,0,lambda x,y:y<=34)             # dark arch
    disc(cx,WCY,6.6,0)                              # tyre
    disc(cx,WCY,3.2,13); disc(cx,WCY,2.0,14); disc(cx,WCY,0.8,15)   # hubcap
    # wing lip catches a little light (upper-left of each arch)
    for y in range(H):
        for x in range(W):
            d=((x-cx)**2+(y-WCY)**2)**0.5
            if 8.6<d<=9.7 and y<=31 and a[y,x]==1: a[y,x]=3
# --- windows (index 0 glass with faint reflection)
win1=[(30,6),(40,6),(40,15),(24,15)]            # rear quarter window
win2=[(43,6),(55,6),(61,15),(43,15)]            # front door window
g=Image.new('L',(W,H),0); d=ImageDraw.Draw(g); d.polygon(win1,fill=1); d.polygon(win2,fill=1)
g=np.array(g)==1
a[g]=0
for (x0,y0,n) in [(33,14,8),(36,14,6),(48,14,8),(51,14,7)]:      # diagonal reflections
    for i in range(n):
        x,y=x0+i,y0-i
        if g[y,x]: a[y,x]=3
# door seams
for y in range(16,32): a[y,42]=0
for y in range(16,31): a[y,62]=0
for x in range(47,51): a[19,x]=0     # door handle
# beltline crease
for x in range(6,91):
    if a[22,x]==1: a[22,x]=0
for y in range(23,33):          # lower flanks fall into shadow (ordered dither)
    for x in range(W):
        if a[y,x]==1 and BAYER4[y%4,x%4]<(y-22)/11: a[y,x]=0
# --- bumpers (dull chrome)
for x in range(89,95): a[30,x]=14; a[31,x]=13
for x in range(1,7): a[30,x]=14; a[31,x]=13
a[30,94]=15; a[30,1]=15
# --- lights
for y in range(20,24):
    for x in range(90,94): a[y,x]=11
a[20,90]=10; a[23,90]=10; a[21,92]=12; a[22,92]=12; a[21,93]=12; a[20,93]=10; a[23,93]=10
for y in range(19,24): a[y,3]=6; a[y,4]=5
a[19,3]=5; a[20,3]=7; a[21,3]=7
# --- rim light: burnt orange along upward/back-facing top edges
m=a>=0
def top(x):
    ys=np.nonzero(m[:,x])[0]; return ys.min() if len(ys) else None
for x in range(W):
    y=top(x)
    if y is None: continue
    if x<=2 or x>=94: c=-2
    elif x<=4: c=7
    elif x<=20: c=7 if x%5 else 8          # boot lid
    elif x<=28: c=8                         # rear screen slope
    elif x<=56: c=8 if (x%7) else 9         # roof
    elif x<=66: c=6 if x%2 else -2          # windscreen slope: broken, dim
    elif x<=91: c=7 if x%3 else 6           # bonnet
    else: c=-2
    if c>=0: a[y,x]=c
# rear slope gets a second pixel so the diagonal reads
for (x,y) in [(21,15),(22,13),(23,11),(24,9),(25,8),(26,6),(27,5),(28,4)]:
    if m[y,x]: a[y,x]=8
    if m[y+1,x] and (y%2==0): a[y+1,x]=6
# tail edge
for y in range(17,29):
    if m[y,3] and a[y,3]==1: a[y,3]=5 if y%2 else 4
# pillars catch a little light
for y in range(6,15):
    if a[y,41]==1 and y%3==0: a[y,41]=3
car=a
if __name__=='__main__':
    sheet([car],S+'prev_car.png',8,1)
    ys,xs=np.nonzero(car>=0); print(xs.min(),xs.max(),ys.min(),ys.max()); print(''.join('#' if v>=0 else '.' for v in car[39]))
    import pickle; pickle.dump(car,open(S+'car.pkl','wb'))
