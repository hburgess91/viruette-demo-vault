#!/usr/bin/env python3
"""Pack art/final/<world>/sprites/*.png into public/art/<world>/atlas.png + atlas.json.

Naming: `name.png` is a single frame; `anim_00.png, anim_01.png, ...` become the animation
`anim` (frames listed in order). Sprites keep their full canvas so animation frames stay
registered; 1px transparent padding between sprites. Also copies every other PNG / JSON in
art/final/<world>/ (backdrops, strips, zones.json, cover.png) to public/art/<world>/.

  python3 tools/pack.py wretched
"""
import json, os, re, shutil, sys
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def pack(world, max_w=1024):
    src = os.path.join(ROOT, "art", "final", world); dst = os.path.join(ROOT, "public", "art", world)
    os.makedirs(dst, exist_ok=True)
    for f in sorted(os.listdir(src)):
        p = os.path.join(src, f)
        if os.path.isfile(p) and f.lower().endswith((".png", ".json", ".ttf")):
            shutil.copy2(p, os.path.join(dst, f))
            if f == 'cover.png':   # lock-screen artwork wants something bigger; nearest-neighbour keeps it crisp
                im = Image.open(p).convert('RGB'); im.resize((im.width * 3, im.height * 3), Image.NEAREST).save(os.path.join(dst, 'cover_480.png'), optimize=True)
                # list thumbnail, shown 1:1: averaged down, then snapped back onto the cover's own colours
                pal = im.quantize(colors=24, dither=Image.NONE)
                im.resize((80, 80), Image.BOX).quantize(palette=pal, dither=Image.NONE).convert('RGB').save(os.path.join(dst, 'cover_80.png'), optimize=True)
    sdir = os.path.join(src, "sprites")
    if not os.path.isdir(sdir): return
    names = sorted(f[:-4] for f in os.listdir(sdir) if f.endswith(".png"))
    ims = {n: Image.open(os.path.join(sdir, n + ".png")).convert("RGBA") for n in names}
    order = sorted(names, key=lambda n: (-ims[n].height, n))
    def layout(mw):
        x = y = row = 0; pos = {}; W = 0
        for n in order:
            im = ims[n]
            if x + im.width + 1 > mw: x = 0; y += row + 1; row = 0
            pos[n] = (x, y); x += im.width + 1; row = max(row, im.height); W = max(W, x)
        return pos, W, y + row
    pos, W, H = layout(max_w)
    if H > 2048: pos, W, H = layout(2048)   # big worlds: stay inside 2048x2048 where possible
    pot = lambda v: 1 << (max(1, v) - 1).bit_length()
    atlas = Image.new("RGBA", (pot(W), pot(H)), (0, 0, 0, 0))
    frames = {}; anims = {}
    for n in names:
        im = ims[n]; px, py = pos[n]; atlas.paste(im, (px, py))
        frames[n] = {"x": px, "y": py, "w": im.width, "h": im.height}
        m = re.match(r"^(.*)_(\d+)$", n)
        if m: anims.setdefault(m.group(1), []).append(n)
    atlas.save(os.path.join(dst, "atlas.png"), optimize=True)
    json.dump({"w": atlas.width, "h": atlas.height, "frames": frames, "anims": anims}, open(os.path.join(dst, "atlas.json"), "w"))
    print(f"{world}: {len(names)} sprites -> atlas {atlas.width}x{atlas.height}, {len(anims)} anims")

if __name__ == "__main__":
    for w in sys.argv[1:]: pack(w)
