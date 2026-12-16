"""steam: 8-frame seamless loop, 32x64, jet venting upward from the bottom centre (x = 15.5, y = 63).
Procedural: a field of rising, growing, fading puffs (each puff lives 24 frames and has clones every 8 frames, so the
field is exactly periodic) plus a hard narrow core at the nozzle; quantised with a 4x4 Bayer matrix onto
transparent -> toxic green fringe -> cold greys -> fluorescent white."""
from lib import *
import math, random
W, H, N, LIFE = 32, 64, 8, 24
rnd = random.Random(20)
K = 14
PUFFS = [dict(phi=(k * N / K + rnd.uniform(-0.2, 0.2)) % N, a=rnd.uniform(-1, 1), r0=rnd.uniform(1.0, 1.6), gr=rnd.uniform(0.18, 0.32),
              amp=rnd.uniform(0.75, 1.15), wob=rnd.uniform(0, 6.28), sp=rnd.uniform(0.9, 1.1)) for k in range(K)]
yy, xx = np.mgrid[0:H, 0:W]; X = xx + 0.5; Y = yy + 0.5
def height(tau, sp): return min(61.0, 60.0 * (tau * sp / LIFE) ** 0.78)        # fast at the nozzle, stalling near the top
def field(t):
    rho = np.zeros((H, W))
    for p in PUFFS:
        for m in range(LIFE // N):
            tau = (t - p["phi"]) % N + N * m
            h = height(tau, p["sp"]); r = p["r0"] + p["gr"] * tau
            x = 16.0 + p["a"] * (0.2 + 0.0045 * h * h + 0.03 * h) + 1.6 * math.sin(p["wob"] + 2 * math.pi * tau / 12.0) * (h / 60)
            y = 63.5 - h
            a = 1.15 * p["amp"] * (p["r0"] / r) ** 1.55 * min(1.0, 0.45 + tau / 2.0) * max(0.0, 1 - tau / LIFE) ** 0.9
            rho += a * np.exp(-((X - x) ** 2 + (Y - y) ** 2) / (2 * r * r))
    hh = 64 - Y                                                             # nozzle core: tight, bright, flickering a little
    core = np.exp(-((X - 16) / (1.0 + 0.10 * hh)) ** 2) * np.clip(1 - hh / 16.0, 0, 1) * (1.45 + 0.2 * math.sin(2 * math.pi * t / N * 2) * np.clip((hh - 3) / 5.0, 0, 1))
    return rho * np.clip((hh - 2) / 4.0, 0, 1) + core          # the two rows at the nozzle are core only: identical on every frame
#        fringe            body
RAMP = [None, S2, S2, S3, S4, S5]
THR = [0.30, 0.42, 0.56, 0.80, 1.12]            # density where each ramp step is fully on
B = np.tile(BAYER4, (H // 4, W // 4))
def quant(rho, t):
    idx = np.zeros((H, W), int)
    lo = 0.085
    for i, th in enumerate(THR):
        frac = np.clip((rho - lo) / (th - lo), 0, 1)                         # dither band between the previous threshold and this one
        idx[frac > B] = i + 1; lo = th
    a = np.zeros((H, W, 4), np.uint8)
    for i, c in enumerate(RAMP):
        if c: a[idx == i] = c
    # toxic tint: on the left flank the mid greys go green (ordered, not random)
    gx = np.zeros_like(rho); gx[:, 1:-1] = rho[:, 2:] - rho[:, :-2]          # density rising to the right = a left-facing flank
    left = gx > 0.012
    chk = ((xx + yy) % 2) == 0
    a[(idx == 1) & left & chk] = N1                                         # toxic side: green woven into the two thinnest bands
    a[(idx == 2) & left & chk] = N1
    a[(idx == 3) & left & (B < 0.2)] = N2
    return a
def clean(a):
    """drop isolated single pixels far from the body so the dither edge stays tidy"""
    op = a[..., 3] > 0; n = np.zeros((H, W), int)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dy or dx:
                s = np.zeros_like(op); s[max(0, dy):H + min(0, dy), max(0, dx):W + min(0, dx)] = op[max(0, -dy):H + min(0, -dy), max(0, -dx):W + min(0, -dx)]; n += s
    a = a.copy(); a[op & (n == 0)] = 0; return a
frames = [img(clean(quant(field(t), t))) for t in range(N)]
for i, f in enumerate(frames): f.save(SCR + "out/steam_%02d.png" % i)
print([f.getbbox() for f in frames])
print("changed px per step (incl wrap):", mad(frames))
sheet(frames, SCR + "sheet_steam.png", 5, 8); gif(frames, SCR + "steam.gif", 6, 80)
# preview on a dark wall colour too
bg = [Image.new("RGBA", (W, H), B1) for _ in frames]
for b, f in zip(bg, frames): b.alpha_composite(f)
sheet(bg, SCR + "sheet_steam_dark.png", 5, 8)

f0 = field(0)
for h in (2, 8, 14, 20, 28, 36, 44, 52, 58): print(h, "centre %.2f  max %.2f  width(>0.1) %d" % (f0[63 - h, 14:18].mean(), f0[63 - h].max(), (f0[63 - h] > 0.1).sum()))
