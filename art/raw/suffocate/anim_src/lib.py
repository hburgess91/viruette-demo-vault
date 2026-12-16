"""Shared helpers for the procedural I Suffocate animation builders (see build_all.py)."""
import json, os, sys
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)) + "/"
ROOT = os.path.abspath(HERE + "../../../..")
# previews (contact sheets, gifs) and the built frames go to $SUFF_ANIM_OUT (default: ./_out next to these scripts)
SCR = os.environ.get("SUFF_ANIM_OUT", HERE + "_out").rstrip("/") + "/"
os.makedirs(SCR + "out", exist_ok=True)
SRC = HERE + "src/"            # the approved 4-frame sprites the 8-frame loops were extended from
RAW = ROOT + "/art/raw/suffocate/"
FIN = ROOT + "/art/final/suffocate/sprites/"
sys.path.insert(0, ROOT + "/tools")
import artlib
HEX = json.load(open(ROOT + "/art/palettes.json"))["suffocate"]["colors"]
PAL = [tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) for c in HEX]
K0, K1, B0, B1, B2, B3, B4, S0, S1, S2, S3, S4, S5, N0, N1, N2, N3 = [p + (255,) for p in PAL]
#  K0 050506 K1 0e0a0c | B0 1c0c12 B1 300e18 B2 4a121e B3 6a1826 B4 8a2434 | S0 1e2224 S1 343c3e S2 566062 S3 8a9698 S4 c4d0d0 S5 eef6f4 | N0 12300e N1 2a6a12 N2 5ab818 N3 a8f040
T = (0, 0, 0, 0)
BAYER4 = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16.0 + 1 / 32.0
BAYER8 = np.array([[0,32,8,40,2,34,10,42],[48,16,56,24,50,18,58,26],[12,44,4,36,14,46,6,38],[60,28,52,20,62,30,54,22],
                   [3,35,11,43,1,33,9,41],[51,19,59,27,49,17,57,25],[15,47,7,39,13,45,5,37],[63,31,55,23,61,29,53,21]]) / 64.0 + 1 / 128.0

def load(p): return Image.open(p).convert("RGBA")
def snap(im): return artlib.snap(im, PAL)
def arr(im): return np.array(im.convert("RGBA"))
def img(a): return Image.fromarray(a.astype(np.uint8), "RGBA")
def check(im):
    a = arr(im); al = a[..., 3]; op = al == 255
    semi = int(((al > 0) & (al < 255)).sum())
    ps = set(PAL); off = sum(1 for c in set(map(tuple, a[op][:, :3])) if c not in ps)
    return f"{im.width}x{im.height} offpal_cols={off} semi={semi} bbox={im.getbbox()}"
def sheet(paths_or_imgs, out, scale=4, cols=8, labels=None):
    paths = []
    for i, p in enumerate(paths_or_imgs):
        if not isinstance(p, str):
            q = SCR + "tmp/%s_%02d.png" % (os.path.basename(out)[:-4], i); os.makedirs(SCR + "tmp", exist_ok=True); p.save(q); p = q
        paths.append(p)
    artlib.sheet(paths, scale, cols).save(out)
def mad(frames):
    """mean abs diff between consecutive frames (incl. wrap), counting alpha; per changed-pixel count too"""
    A = [arr(f).astype(int) for f in frames]; out = []
    for i in range(len(A)):
        a, b = A[i], A[(i + 1) % len(A)]
        ch = (np.abs(a - b).sum(-1) > 0)
        out.append(int(ch.sum()))
    return out
def gif(frames, out, scale=4, ms=80, bg=(40, 40, 48, 255)):
    fs = []
    for f in frames:
        b = Image.new("RGBA", f.size, bg); b.alpha_composite(f); fs.append(b.resize((f.width * scale, f.height * scale), Image.NEAREST).convert("P", palette=Image.ADAPTIVE))
    fs[0].save(out, save_all=True, append_images=fs[1:], duration=ms, loop=0)
def despeckle(im, minsize=4):
    """remove opaque connected components (8-conn) smaller than minsize"""
    a = arr(im); op = a[..., 3] > 0; H, W = op.shape; seen = np.zeros_like(op); 
    for y in range(H):
        for x in range(W):
            if op[y, x] and not seen[y, x]:
                st = [(y, x)]; seen[y, x] = True; comp = []
                while st:
                    cy, cx = st.pop(); comp.append((cy, cx))
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            ny, nx = cy + dy, cx + dx
                            if 0 <= ny < H and 0 <= nx < W and op[ny, nx] and not seen[ny, nx]: seen[ny, nx] = True; st.append((ny, nx))
                if len(comp) < minsize:
                    for cy, cx in comp: a[cy, cx] = 0
    return img(a)
def keep_largest(im):
    a = arr(im); op = a[..., 3] > 0; H, W = op.shape; lab = -np.ones(op.shape, int); sizes = []
    for y in range(H):
        for x in range(W):
            if op[y, x] and lab[y, x] < 0:
                n = len(sizes); st = [(y, x)]; lab[y, x] = n; c = 0
                while st:
                    cy, cx = st.pop(); c += 1
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            ny, nx = cy + dy, cx + dx
                            if 0 <= ny < H and 0 <= nx < W and op[ny, nx] and lab[ny, nx] < 0: lab[ny, nx] = n; st.append((ny, nx))
                sizes.append(c)
    if sizes:
        k = int(np.argmax(sizes)); a[lab != k] = 0
    return img(a)
def dump(im, cmap=None):
    """ascii dump: palette index as hex-ish char, '.' transparent"""
    a = arr(im); ch = "0123456789abcdefg"
    for y in range(a.shape[0]):
        print("%2d " % y + "".join(ch[PAL.index(tuple(a[y, x, :3]))] if a[y, x, 3] else "." for x in range(a.shape[1])))
