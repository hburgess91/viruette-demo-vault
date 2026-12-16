#!/usr/bin/env python3
"""Hand-drawn sprites: fish (4-frame tail wiggle, 16x8) and bubble_a..d (4x4,6x6,8x8,12x12). Palette indices as base-18 chars."""
import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from proc import *
CH='0123456789abcdefgh'
def draw(rows):
    h=len(rows); w=len(rows[0]); a=np.zeros((h,w,4),np.uint8)
    for y,r in enumerate(rows):
        assert len(r)==w,(r,w)
        for x,c in enumerate(r):
            if c!='.': a[y,x]=C(CH.index(c))
    return a
# fish faces right; body is identical in all frames, the tail fin sweeps: spread -> turning -> edge-on -> turning back
FISH=[
["................",
 ".4.......555....",
 ".44....5666665..",
 "..45.5566666065.",
 "..455677777777..",
 ".44...5777775...",
 ".4......55......",
 "................"],
["................",
 "..4......555....",
 "..4....5666665..",
 "..4455566666065.",
 "..445677777777..",
 "..4...5777775...",
 "........55......",
 "................"],
["................",
 ".........555....",
 "...4...5666665..",
 "...455566666065.",
 "...45677777777..",
 "...4..5777775...",
 "........55......",
 "................"],
["................",
 ".........555....",
 "..3....5666665..",
 "..3455566666065.",
 "..345677777777..",
 "..3...5777775...",
 "..3.....55......",
 "................"],
]
fish=[draw(f) for f in FISH]
# bubbles: c=#b0c8dc lit rim, b=#7a9cbc rim, a=#4a7098 shaded rim, h=#c8fff0 highlight, 8=#d8f4e0
import math
def ring(n,hi,refl=()):
    c=(n-1)/2.0; R=n/2.0; rows=[]
    ins=lambda x,y: (x-c)**2+(y-c)**2<=(R-0.08)**2 and 0<=x<n and 0<=y<n
    for y in range(n):
        r=''
        for x in range(n):
            ch='.'
            if ins(x,y) and not all(ins(x+dx,y+dy) for dx,dy in((1,0),(-1,0),(0,1),(0,-1))):
                d=math.hypot(x-c,y-c) or 1; lit=(-(x-c)-(y-c))/d/1.414
                ch='c' if lit>0.3 else ('a' if lit<-0.45 else 'b')
            if (x,y) in hi: ch=hi[(x,y)]
            if (x,y) in refl: ch='b'
            r+=ch
        rows.append(r)
    return rows
BUB={
'bubble_a':ring(4,{(1,1):'h'}),
'bubble_b':ring(6,{(1,1):'h',(2,1):'h',(1,2):'h'}),
'bubble_c':ring(8,{(2,2):'h',(3,2):'h',(2,3):'h'},[(5,5)]),
'bubble_d':ring(12,{(3,2):'h',(4,2):'h',(2,3):'h',(2,4):'h',(3,3):'8'},[(8,9),(9,8)]),
}
for k,v in BUB.items(): print(k); print('\n'.join(v))
bub={k:draw(v) for k,v in BUB.items()}
if __name__=='__main__':
    stats(fish,'fish'); check(fish,'fish'); check(list(bub.values()),'bubbles')
    sheet(fish,S+'p_fish.png',16,4)
    big=[]
    for k,v in bub.items():
        c=np.zeros((12,12,4),np.uint8); c[:v.shape[0],:v.shape[1]]=v; big.append(c)
    sheet(big,S+'p_bubbles.png',16,4)
    if 'save' in sys.argv:
        save(fish,'fish')
        for k,v in bub.items(): Image.fromarray(v).save(FIN+k+'.png')
        print('saved')
