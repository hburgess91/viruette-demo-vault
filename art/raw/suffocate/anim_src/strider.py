"""strider: 16-frame front-view walk cycle (two steps), 48x96, procedural.
A 3D stick skeleton (px units, Y up, Z towards the viewer) is posed per frame, projected with a close perspective
camera (so the leading foot drops to the bottom rows and the trailing foot slides up/away), rasterised as tapered
capsules at 4x and thresholded to a hard 1-bit silhouette; rim light is derived from the silhouette edges.
The pelvis / spine / head never move sideways: the centre line is fixed at x = 23.5."""
from lib import *
import math
W, H, SS, N = 48, 96, 4, 16
CXS, G0, HC, D = 24.0, 88.5, 46.0, 100.0          # screen centre x, ground row at z=0, camera height, camera distance
def proj(p):
    x, y, z = p; s = D / (D - z); sx = 1 + 0.45 * (s - 1)      # full perspective on height, softened on width so the arms do not sway sideways
    return (CXS + x, G0 - HC + (HC - y) * s, sx)     # x is orthographic: nothing drifts sideways with depth
ys, xs = np.mgrid[0:H * SS, 0:W * SS]
PX = (xs + 0.5) / SS; PY = (ys + 0.5) / SS
def capsule(a, b, r1, r2):
    (ax, ay, sa), (bx, by, sb) = proj(a), proj(b); r1 *= sa; r2 *= sb
    dx, dy = bx - ax, by - ay; L2 = dx * dx + dy * dy
    t = np.clip(((PX - ax) * dx + (PY - ay) * dy) / L2, 0, 1) if L2 > 1e-9 else np.zeros_like(PX)
    qx, qy = ax + t * dx, ay + t * dy
    return (PX - qx) ** 2 + (PY - qy) ** 2 <= (r1 + (r2 - r1) * t) ** 2
def ellipse(c, rx, ry, rot):
    cx, cy, s = proj(c); ca, sa = math.cos(rot), math.sin(rot)
    u = (PX - cx) * ca + (PY - cy) * sa; v = -(PX - cx) * sa + (PY - cy) * ca
    return (u / (rx * s)) ** 2 + (v / (ry * s)) ** 2 <= 1
TH = SH = 20.5; ANK = 3.0; STEP = 10.0; DUTY = 0.6; LIFT = 12.0
def smooth(u): return (1 - math.cos(math.pi * u)) / 2
def bob(t): return -1.5 * math.cos(4 * math.pi * (t - 0.06))
def leg(side, p, hip):
    """side +1 = screen right. returns joints hip, knee, ankle, heel, toe"""
    p %= 1.0
    if p < DUTY:
        u = p / DUTY; az = STEP * (1 - 2 * u); ay = ANK; pitch = 0.0
        if u < 0.18: pitch = 0.30 * (1 - u / 0.18)                    # heel strike: toes up
        if u > 0.72: k = (u - 0.72) / 0.28; pitch = -0.75 * k; ay = ANK + 3.2 * k   # heel peels off, toe stays down
        ax = side * 4.0
    else:
        u = (p - DUTY) / (1 - DUTY); az = -STEP + 2 * STEP * smooth(u); ay = ANK + 3.2 * (1 - u) ** 2 + LIFT * math.sin(math.pi * u) ** 1.2 * 0.8
        pitch = -0.75 * (1 - u) ** 1.5 + 0.30 * u ** 3; ax = side * (4.0 + 0.8 * math.sin(math.pi * u))
    A = (ax, ay, az)
    # two-bone IK, knee bends forward (+z)
    hx, hy, hz = hip; dx, dy, dz = ax - hx, ay - hy, az - hz; d = min(math.sqrt(dx * dx + dy * dy + dz * dz), TH + SH - 0.05)
    a = (d * d + TH * TH - SH * SH) / (2 * d); h = math.sqrt(max(TH * TH - a * a, 0))
    ux, uy, uz = dx / d, dy / d, dz / d
    # forward vector orthogonalised against the hip->ankle axis
    fx, fy, fz = 0 - uz * ux, 0 - uz * uy, 1 - uz * uz; fl = math.sqrt(fx * fx + fy * fy + fz * fz); fx, fy, fz = fx / fl, fy / fl, fz / fl
    K = (hx + ux * a + fx * h + side * (0.4 + 0.07 * h), hy + uy * a + fy * h, hz + uz * a + fz * h)
    c, s = math.cos(pitch), math.sin(pitch)
    heel = (ax, ay - 1.4 * c + 1.8 * s * 0, az - 1.8)
    toe = (ax + side * 2.0, ay - 1.3 + 7.5 * s, az + 7.5 * c)
    heel = (ax + side * 0.2, ay - 1.6 - 1.8 * s, az - 1.8 * c)
    return hip, K, A, heel, toe
def arm(side, th, sh):
    """th: swing angle (+ forward). returns shoulder, elbow, wrist, fingertip"""
    ab = 0.085                                             # slight abduction: hands hang clear of the hips
    fl = 0.16 + 0.30 * max(0.0, math.sin(th) / 0.24)        # elbow flexes on the forward swing
    U, F, HN = 17.5, 17.5, 8.0
    def d(a): return (side * math.sin(ab), -math.cos(a), math.sin(a))
    e = tuple(sh[i] + U * d(th)[i] for i in range(3)); w = tuple(e[i] + F * d(th + fl)[i] for i in range(3))
    f = tuple(w[i] + HN * d(th + fl + 0.12)[i] for i in range(3))
    return sh, e, w, f
def pose(t):
    """returns list of (name, zdepth, mask)"""
    hy = 42.7 + bob(t); roll = 0.5 * math.sin(2 * math.pi * (t - 0.30))      # pelvis drops on the swing side
    hipR = (3.6, hy - 1.0 + roll, 0.0); hipL = (-3.6, hy - 1.0 - roll, 0.0)
    R = leg(+1, t, hipR); L = leg(-1, t + 0.5, hipL)
    by = 42.7 + bob(t - 0.03)                                # torso follows the pelvis a touch late
    sr = -1.3 * math.sin(2 * math.pi * (t - 0.30))            # shoulders counter-roll
    shR = (8.3, by + 23.0 + sr, 0.0); shL = (-8.3, by + 24.4 - sr, 0.0)
    AMP = 0.24
    aR = arm(+1, -AMP * math.cos(2 * math.pi * (t - 0.04)), shR); aL = arm(-1, AMP * math.cos(2 * math.pi * (t - 0.04)), shL)
    hb = 42.7 + bob(t - 0.07)                                # head later still
    parts = []
    def legparts(nm, J):
        hip, K, A, heel, toe = J
        m = capsule(hip, K, 2.7, 2.05) | capsule(K, A, 2.0, 1.45) | capsule(heel, toe, 1.5, 2.3) | capsule(A, heel, 1.3, 1.5)
        parts.append((nm, (K[2] + A[2]) / 2, m))
    legparts("legR", R); legparts("legL", L)
    def armparts(nm, J):
        s, e, w, f = J
        mid = tuple(w[i] + 0.42 * (f[i] - w[i]) for i in range(3))
        m = capsule(s, e, 1.9, 1.5) | capsule(e, w, 1.45, 1.15) | capsule(w, mid, 1.3, 1.75) | capsule(mid, f, 1.3, 0.8)   # long tapering hand
        parts.append((nm, (e[2] + w[2] + f[2]) / 3, m))
    armparts("armR", aR); armparts("armL", aL)
    torso = (capsule((-3.0, by + 20.5, 0), (3.0, by + 20.5, 0), 4.6, 4.6) | capsule((0, by + 19.0, 0), (0, by + 9.0, 0), 6.4, 3.5) | capsule((0, by + 9.0, 0), (0, hy + 1.5, 0), 3.5, 4.6)
             | capsule((0, by + 26.6, 0), shR, 1.5, 2.0) | capsule((0, by + 26.6, 0), shL, 1.5, 2.0) | capsule(hipL, hipR, 2.8, 2.8) | capsule((0, by + 24, 0), (-0.7, hb + 31.0, 0), 2.7, 2.3))
    parts.append(("torso", 0.0, torso))
    parts.append(("head", 0.5, ellipse((-1.5, hb + 34.6, 0), 4.3, 5.4, -0.22)))
    return parts
ORDER = ["armL", "armR", "legL", "legR", "torso", "head"]
def render(t):
    parts = sorted(pose(t), key=lambda p: p[1]); ident = np.zeros((H, W), int)
    for nm, z, m in parts:
        cov = m.reshape(H, SS, W, SS).mean((1, 3)); ident[cov >= 0.5] = ORDER.index(nm) + 1
    for _ in range(2):                      # tidy the 1-bit edge: drop pimples, fill pinholes
        op = ident > 0; n = np.zeros((H, W), int)
        n[1:] += op[:-1]; n[:-1] += op[1:]; n[:, 1:] += op[:, :-1]; n[:, :-1] += op[:, 1:]
        ident[op & (n <= 1)] = 0
        for y, x in zip(*np.where(~op & (n >= 3))):
            for dy, dx in ((0, -1), (0, 1), (-1, 0), (1, 0)):
                yy, xx = y + dy, x + dx
                if 0 <= yy < H and 0 <= xx < W and ident[yy, xx]: ident[y, x] = ident[yy, xx]; break
    return ident
def paint(ident):
    a = np.zeros((H, W, 4), np.uint8); op = ident > 0; a[op] = K0
    right = np.zeros_like(op); right[:, :-1] = op[:, 1:]; left = np.zeros_like(op); left[:, 1:] = op[:, :-1]
    up = np.zeros_like(op); up[1:] = op[:-1]
    nm = lambda *n: np.isin(ident, [ORDER.index(k) + 1 for k in n])
    rr = op & ~right                    # cold fluorescent rim on the right-hand contour
    outer = op & ~(np.cumsum((nm("armR") | nm("legR"))[:, ::-1], 1)[:, ::-1] - (nm("armR") | nm("legR")) > 0)   # nothing of the right limbs further right
    a[rr & nm("head", "armR")] = S3
    a[rr & nm("torso") & outer] = S3
    ll = op & ~left                     # toxic green kick on the left-hand contour
    a[ll & nm("legL", "armL")] = N1
    return a
if __name__ == "__main__":
    ids = [render(i / N) for i in range(N)]; frames = [img(paint(i)) for i in ids]
    for i, f in enumerate(frames): f.save(SCR + "out/strider_%02d.png" % i)
    print([f.getbbox() for f in frames]); print("changed px per step:", mad(frames))
    sheet(frames, SCR + "sheet_strider.png", 4, 8); sheet(frames, SCR + "z.png", 5, 8); sheet([load(FIN + "figure_a.png"), load(FIN + "figure_b.png")] + [frames[i] for i in (0, 2, 4, 6)], SCR + "z2.png", 7, 6); gif(frames, SCR + "strider.gif", 4, 70)

    for i, idn in enumerate(ids):
        core = np.isin(idn, [5, 6]); allm = idn > 0
        print(i, "core cx %.2f  all cx %.2f  bottom row %d" % (np.where(core)[1].mean(), np.where(allm)[1].mean(), np.where(allm)[0].max()))
