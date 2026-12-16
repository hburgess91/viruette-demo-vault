#!/usr/bin/env python3
"""
The VIRUETTE lettering: tall condensed capitals printed on a flag that ripples away to the left.

Letters are built from plain geometry at high resolution, pushed through a perspective + ripple
warp, then thresholded down to 1-bit pixel art. Writes into art/final/ui/:

  logo.png        200x120  one still (frame 0)
  logo_wave.png   8 frames side by side, for the landing screen's ripple
  logo_small.png  76x44    header version, drawn for 1:1 display

Run tools/pack.py ui afterwards.
"""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "art", "final", "ui")
BONE, SHADE = (0xF2, 0xEE, 0xB0), (0xA8, 0x2A, 0x22)

H, W, S, GAP = 1000, 310, 124, 27          # cap height, letter width, stroke, letter gap (source units)


def glyph(ch):
    """One capital as an L-mode image, W (or S for I) wide and H tall."""
    w = S if ch == "I" else W
    im = Image.new("L", (w, H), 0); d = ImageDraw.Draw(im)
    arm = int(S * 0.86)
    if ch == "I":
        d.rectangle([0, 0, w, H], fill=255)
    elif ch == "V":
        d.polygon([(0, 0), (w, 0), (w / 2 + S * 0.5, H), (w / 2 - S * 0.5, H)], fill=255)
        d.polygon([(S * 1.02, 0), (w - S * 1.02, 0), (w / 2, H * 0.66)], fill=0)
    elif ch == "U":
        d.rounded_rectangle([0, -S, w, H], radius=int(w * 0.42), fill=255)
        d.rounded_rectangle([S, -S, w - S, H - arm], radius=int((w - 2 * S) * 0.48), fill=0)
    elif ch == "E":
        d.rectangle([0, 0, S, H], fill=255)
        for y, x1 in ((0, w), ((H - arm) / 2, w * 0.86), (H - arm, w)): d.rectangle([0, y, x1, y + arm], fill=255)
    elif ch == "T":
        d.rectangle([0, 0, w, arm], fill=255); d.rectangle([(w - S) / 2, 0, (w + S) / 2, H], fill=255)
    elif ch == "R":
        mid = H * 0.54
        d.rounded_rectangle([-S, 0, w, mid], radius=int(w * 0.34), fill=255)
        d.rounded_rectangle([S, arm, w - S, mid - arm], radius=int((w - 2 * S) * 0.4), fill=0)
        d.rectangle([0, 0, S, H], fill=255)
        d.polygon([(w - S * 1.12, mid - arm), (w - S * 0.12, mid - arm), (w, H), (w - S, H)], fill=255)   # the leg
    return im


def word(text="VIRUETTE"):
    gs = [glyph(c) for c in text]
    total = sum(g.width for g in gs) + GAP * (len(gs) - 1)
    im = Image.new("L", (total, H), 0); x = 0
    for g in gs: im.paste(g, (x, 0)); x += g.width + GAP
    return np.asarray(im, dtype=np.float32) / 255


def render(src, ow, oh, phase, ripple=1.0, ss=5, small=0.38):
    """Inverse-map every output sample back into the flat word."""
    sh, sw = src.shape
    W2, H2 = ow * ss, oh * ss
    ys, xs = np.mgrid[0:H2, 0:W2].astype(np.float32)
    px, py = (xs + 0.5) / W2, (ys + 0.5) / H2                       # 0..1 across the output
    mx = 0.035                                                       # side margin
    u = (px - mx) / (1 - 2 * mx)                                     # 0 = far (left) end of the flag
    uc = np.clip(u, 0, 1)
    # the cloth: sideways shiver that is strong far away and almost gone up close
    amp = ripple * 0.03 * np.clip(1 - uc / 0.66, 0, 1) ** 1.4        # nothing at all reaches the last three letters
    u = u + amp * np.sin(2 * math.pi * (2.7 * py + 1.9 * uc) + phase) + amp * 0.25 * np.sin(2 * math.pi * (5.1 * py - 1.1 * uc) + 2 * phase + 1.3)
    uc = np.clip(u, 0, 1)
    # perspective: letters grow toward the right; t = position along the flat word
    scale = lambda t: small + (1 - small) * t ** 0.9
    tt = np.linspace(0, 1, 512); adv = np.cumsum(scale(tt)); adv = (adv - adv[0]) / (adv[-1] - adv[0])
    t = np.interp(uc, adv, tt).astype(np.float32)
    hgt = scale(t) * 0.9                                             # letter height as a share of the canvas
    yc = 0.575 - 0.085 * t + ripple * 0.014 * np.clip(1 - t / 0.66, 0, 1) * np.sin(2 * math.pi * 1.6 * t - phase)   # centre line climbs to the right
    v = (py - yc) / hgt + 0.5
    inside = (u >= 0) & (u <= 1) & (v >= 0) & (v <= 1)
    sx = np.clip((t * (sw - 1)).astype(np.int32), 0, sw - 1); sy = np.clip((v * (sh - 1)).astype(np.int32), 0, sh - 1)
    hi = np.where(inside, src[sy, sx], 0)
    cover = hi.reshape(oh, ss, ow, ss).mean(axis=(1, 3))
    return cover > 0.5


def paint(mask, shadow=True):
    h, w = mask.shape
    im = np.zeros((h, w, 4), np.uint8)
    if shadow:                                                       # one pixel of crimson below-right, as on the old logo
        sh = np.zeros_like(mask); sh[1:, 1:] = mask[:-1, :-1]
        im[sh & ~mask] = (*SHADE, 255)
    im[mask] = (*BONE, 255)
    return Image.fromarray(im, "RGBA")


def main():
    src = word()
    ow, oh, n = 200, 120, 8
    frames = [paint(render(src, ow, oh, 2 * math.pi * k / n)) for k in range(n)]
    frames[0].save(os.path.join(OUT, "logo.png"))
    strip = Image.new("RGBA", (ow * n, oh), (0, 0, 0, 0))
    for k, f in enumerate(frames): strip.paste(f, (k * ow, 0))
    strip.save(os.path.join(OUT, "logo_wave.png"))
    paint(render(src, 76, 44, 0.0, ripple=0.7, small=0.46), shadow=False).save(os.path.join(OUT, "logo_small.png"))
    print("logo.png", frames[0].size, "| logo_wave.png", strip.size, "| logo_small.png (76, 44)")


if __name__ == "__main__":
    sys.exit(main())
