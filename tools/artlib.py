#!/usr/bin/env python3
"""Small pixel-art post-processing helpers for the Viruette art pipeline.

CLI:
  artlib.py snap <in.png> <out.png> <palette>            snap every pixel to a world palette (alpha -> 0/255)
  artlib.py grid <in.png> <out.png> [scale=3] [step=32]  preview with a labelled coordinate grid
  artlib.py sheet <out.png> <scale> <cols> <in1.png> ... contact sheet on a checkerboard
  artlib.py strip <out.png> <frame1.png> <frame2.png>... horizontal strip from equally sized frames
  artlib.py trim <in.png> <out.png>                      crop to opaque bounds
  artlib.py check <in.png> <palette>                     report size / off-palette pixels / alpha
"""
import json, os, sys
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def palette(name):
    cols = json.load(open(os.path.join(ROOT, "art", "palettes.json")))[name]["colors"]
    return [tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in cols]

def snap(img, pal, alpha_cut=128):
    img = img.convert("RGBA"); px = img.load(); cache = {}
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = px[x, y]
            if a < alpha_cut: px[x, y] = (0, 0, 0, 0); continue
            k = (r, g, b)
            if k not in cache:
                cache[k] = min(pal, key=lambda p: (p[0] - r) ** 2 * 0.3 + (p[1] - g) ** 2 * 0.59 + (p[2] - b) ** 2 * 0.11)
            px[x, y] = cache[k] + (255,)
    return img

def checker(w, h, s=8):
    im = Image.new("RGBA", (w, h), (40, 40, 48, 255)); d = ImageDraw.Draw(im)
    for y in range(0, h, s):
        for x in range(0, w, s):
            if (x // s + y // s) % 2: d.rectangle([x, y, x + s - 1, y + s - 1], fill=(58, 58, 68, 255))
    return im

def grid(img, scale=3, step=32):
    img = img.convert("RGBA"); W, H = img.width * scale, img.height * scale
    out = checker(W, H); out.alpha_composite(img.resize((W, H), Image.NEAREST)); d = ImageDraw.Draw(out)
    for x in range(0, img.width, step):
        d.line([(x * scale, 0), (x * scale, H)], fill=(0, 255, 255, 110)); d.text((x * scale + 2, 2), str(x), fill=(0, 255, 255, 255))
    for y in range(0, img.height, step):
        d.line([(0, y * scale), (W, y * scale)], fill=(0, 255, 255, 110)); d.text((2, y * scale + 2), str(y), fill=(0, 255, 255, 255))
    return out

def sheet(paths, scale=2, cols=4, pad=6):
    ims = [Image.open(p).convert("RGBA") for p in paths]
    cw = max(i.width for i in ims) * scale + pad; ch = max(i.height for i in ims) * scale + pad + 12
    rows = (len(ims) + cols - 1) // cols
    out = checker(cw * cols, ch * rows); d = ImageDraw.Draw(out)
    for n, (im, p) in enumerate(zip(ims, paths)):
        x, y = (n % cols) * cw, (n // cols) * ch
        out.alpha_composite(im.resize((im.width * scale, im.height * scale), Image.NEAREST), (x, y + 12))
        d.text((x + 2, y), os.path.basename(p)[:-4][-28:], fill=(255, 255, 255, 255))
    return out

def strip(paths):
    ims = [Image.open(p).convert("RGBA") for p in paths]
    out = Image.new("RGBA", (sum(i.width for i in ims), max(i.height for i in ims)), (0, 0, 0, 0)); x = 0
    for i in ims: out.paste(i, (x, 0)); x += i.width
    return out

if __name__ == "__main__":
    a = sys.argv[1:]
    if not a: print(__doc__); sys.exit(0)
    if a[0] == "snap": snap(Image.open(a[1]), palette(a[3])).save(a[2])
    elif a[0] == "grid": grid(Image.open(a[1]), int(a[3]) if len(a) > 3 else 3, int(a[4]) if len(a) > 4 else 32).save(a[2])
    elif a[0] == "sheet": sheet(a[4:], int(a[2]), int(a[3])).save(a[1])
    elif a[0] == "strip": strip(a[2:]).save(a[1])
    elif a[0] == "trim": im = Image.open(a[1]).convert("RGBA"); im.crop(im.getbbox()).save(a[2])
    elif a[0] == "check":
        im = Image.open(a[1]).convert("RGBA"); pal = set(palette(a[2])); off = 0; semi = 0; clear = 0
        for r, g, b, al in im.getdata():
            if al == 0: clear += 1
            elif al < 255: semi += 1
            elif (r, g, b) not in pal: off += 1
        print(f"{a[1]}: {im.width}x{im.height} off-palette={off} semi-transparent={semi} transparent={clear}")
