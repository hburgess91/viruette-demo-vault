import sys, json, struct
import numpy as np
from PIL import Image, ImageDraw
src, out = sys.argv[1], sys.argv[2]
buf = open(src,'rb').read()
n = struct.unpack('<I', buf[:4])[0]
meta = json.loads(buf[4:4+n]); fr = np.frombuffer(buf[4+n:], dtype=np.uint8).reshape(-1, 26)
nF = fr.shape[0]; W = 1500; step = nF / W
def col(a):  # reduce to W columns by max
    return np.array([a[int(i*step):max(int(i*step)+1,int((i+1)*step))].max(axis=0) for i in range(W)])
def colmean(a):
    return np.array([a[int(i*step):max(int(i*step)+1,int((i+1)*step))].mean(axis=0) for i in range(W)])
mel = colmean(fr[:, :16].astype(float))/255
H = 16*8 + 6*50 + 30
img = Image.new('RGB', (W, H), (10,10,14)); d = ImageDraw.Draw(img)
px = img.load()
for x in range(W):
    for k in range(16):
        v = mel[x, k]; c = (int(255*min(1,v*1.6)), int(255*v*v), int(120*(1-v)*v*2+40*v))
        for yy in range(8): px[x, (15-k)*8+yy] = c
names = ['bass','lowmid','mid','treble','rms','loud']
cols = [(230,80,60),(230,160,60),(120,220,90),(90,180,240),(200,200,200),(255,255,120)]
for j, nm in enumerate(names):
    y0 = 128 + j*50
    a = colmean(fr[:, 16+j].astype(float))/255; m = col(fr[:, 16+j].astype(float))/255
    for x in range(W):
        d.line([(x, y0+49), (x, y0+49-int(m[x]*46))], fill=tuple(c//3 for c in cols[j]))
        d.point((x, y0+49-int(a[x]*46)), fill=cols[j])
    d.text((3, y0+2), nm, fill=(255,255,255))
dur = meta['duration']
for s in meta['sections']:
    x = int(s['t0']/dur*W); d.line([(x,0),(x,H-30)], fill=(255,255,255))
    d.text((x+2, H-28), f"{s['letter']} {s['kind']} {s['t0']:.0f}s L{s['level']}", fill=(255,255,255))
for t in range(0, int(dur), 10):
    x = int(t/dur*W); d.line([(x,H-12),(x,H-1)], fill=(150,150,150)); d.text((x+2,H-12), str(t), fill=(150,150,150))
for i in meta['impacts']:
    x = int(i['t']/dur*W); d.line([(x,128),(x,H-30)], fill=(255,0,255))
img.save(out)
