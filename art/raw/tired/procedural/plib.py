"""Shared helpers for the tired-world procedural animation scripts (indexed-palette pixel work)."""
import json, os, math
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', '..'))
S = os.path.dirname(os.path.abspath(__file__))
SPR = ROOT + '/art/final/tired/sprites'
PAL = [tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in json.load(open(ROOT + '/art/palettes.json'))['tired']['colors']]
T = -1  # transparent index


def load(path):
    """PNG -> int array of palette indices, -1 = transparent."""
    im = np.array(Image.open(path).convert('RGBA'))
    out = np.full(im.shape[:2], T, dtype=np.int16)
    for i, c in enumerate(PAL):
        m = (im[..., 0] == c[0]) & (im[..., 1] == c[1]) & (im[..., 2] == c[2]) & (im[..., 3] == 255)
        out[m] = i
    bad = (im[..., 3] > 0) & (out == T)
    assert not bad.any(), f'{path}: {bad.sum()} off-palette / soft pixels'
    return out


def to_img(a):
    h, w = a.shape
    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    for i, c in enumerate(PAL):
        m = a == i
        rgba[m] = c + (255,)
    return Image.fromarray(rgba, 'RGBA')


def save(a, path):
    to_img(a).save(path, optimize=True)


def warp(src, dx, dy):
    """Inverse nearest-neighbour warp: out[y,x] = src[y-dy, x-dx]; dx/dy float arrays (output space)."""
    h, w = src.shape
    yy, xx = np.mgrid[0:h, 0:w]
    sx = np.rint(xx - dx).astype(int)
    sy = np.rint(yy - dy).astype(int)
    ok = (sx >= 0) & (sx < w) & (sy >= 0) & (sy < h)
    out = np.full_like(src, T)
    out[ok] = src[sy[ok], sx[ok]]
    return out


def over(bottom, top):
    out = bottom.copy()
    m = top != T
    out[m] = top[m]
    return out


def despeck(a, min_size=2):
    """Remove isolated opaque pixels (8-connected components smaller than min_size)."""
    h, w = a.shape
    seen = np.zeros((h, w), bool)
    out = a.copy()
    for y in range(h):
        for x in range(w):
            if a[y, x] == T or seen[y, x]:
                continue
            st = [(y, x)]; seen[y, x] = True; comp = []
            while st:
                cy, cx = st.pop(); comp.append((cy, cx))
                for ddy in (-1, 0, 1):
                    for ddx in (-1, 0, 1):
                        ny, nx = cy + ddy, cx + ddx
                        if 0 <= ny < h and 0 <= nx < w and not seen[ny, nx] and a[ny, nx] != T:
                            seen[ny, nx] = True; st.append((ny, nx))
            if len(comp) < min_size:
                for cy, cx in comp:
                    out[cy, cx] = T
    return out


def checker(w, h, s=8):
    im = Image.new('RGBA', (w, h), (40, 40, 48, 255)); d = ImageDraw.Draw(im)
    for y in range(0, h, s):
        for x in range(0, w, s):
            if (x // s + y // s) % 2:
                d.rectangle([x, y, x + s - 1, y + s - 1], fill=(58, 58, 68, 255))
    return im


def sheet(frames, path, scale=4, cols=4, bg=None, labels=True):
    """Contact sheet. bg: None=checker, or palette index for a flat night-sky colour."""
    h, w = frames[0].shape
    pad = 4; lab = 10 if labels else 0
    cw, chh = w * scale + pad, h * scale + pad + lab
    rows = (len(frames) + cols - 1) // cols
    if bg is None:
        out = checker(cw * cols, chh * rows)
    else:
        out = Image.new('RGBA', (cw * cols, chh * rows), PAL[bg] + (255,))
    d = ImageDraw.Draw(out)
    for n, f in enumerate(frames):
        x, y = (n % cols) * cw, (n // cols) * chh
        im = to_img(f).resize((w * scale, h * scale), Image.NEAREST)
        out.alpha_composite(im, (x, y + lab))
        if labels:
            d.text((x + 2, y), '%02d' % n, fill=(255, 255, 255, 255))
    out.save(path)


def loop_diffs(frames):
    """Fraction of pixels that change between consecutive frames, including last->first."""
    n = len(frames)
    return [float((frames[i] != frames[(i + 1) % n]).mean()) * 100 for i in range(n)]


def report(name, frames):
    d = loop_diffs(frames)
    bbs = []
    for f in frames:
        ys, xs = np.nonzero(f != T)
        bbs.append((xs.min(), xs.max(), ys.min(), ys.max()))
    print(name, 'frames', len(frames), 'size', frames[0].shape[::-1])
    print('  changed-px % per step (last = wrap):', ' '.join('%.2f' % v for v in d))
    print('  bbox x0..x1 y0..y1:', bbs[0], 'min/max over loop:',
          (min(b[0] for b in bbs), max(b[1] for b in bbs), min(b[2] for b in bbs), max(b[3] for b in bbs)))


def write_anim(name, frames):
    for f in os.listdir(SPR):
        if f.startswith(name + '_') and f.endswith('.png') and f[len(name) + 1:-4].isdigit():
            os.remove(os.path.join(SPR, f))
    for i, f in enumerate(frames):
        save(f, os.path.join(SPR, '%s_%02d.png' % (name, i)))


def gif(frames, path, scale=4, ms=80, bg=1):
    h, w = frames[0].shape
    ims = []
    for f in frames:
        base = Image.new('RGBA', (w, h), PAL[bg] + (255,))
        base.alpha_composite(to_img(f))
        ims.append(base.resize((w * scale, h * scale), Image.NEAREST).convert('P', palette=Image.ADAPTIVE, colors=32))
    ims[0].save(path, save_all=True, append_images=ims[1:], duration=ms, loop=0)
