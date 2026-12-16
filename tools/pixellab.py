#!/usr/bin/env python3
"""PixelLab asset generator for Viruette Demo Vault.

Reads an asset manifest (JSON) and generates every asset that does not exist yet.
Credentials: set PIXELLAB_API_TOKEN in the environment (never commit it).

  python3 tools/pixellab.py art/manifests/wretched.json [--only id1,id2] [--force]

Each manifest entry:
  { "id": "wretched/backdrop", "endpoint": "generate-image-v2",
    "prompt": "...", "w": 384, "h": 688, "palette": "wretched",
    "no_background": false, "seed": 1, "style": "art/raw/x.png", "extra": {...} }
Output: art/raw/<id>.png (first image) and art/raw/<id>.<n>.png for the rest,
plus art/raw/<id>.json with the exact request for reproducibility.
"""
import base64, io, json, os, sys, time, urllib.request, urllib.error, concurrent.futures as cf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = "https://api.pixellab.ai/v2"
TOKEN = os.environ.get("PIXELLAB_API_TOKEN", "")

def call(method, path, body=None, timeout=180):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(API + path, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if TOKEN:
        req.add_header("Authorization", "Bearer " + TOKEN)
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            msg = e.read().decode(errors="replace")[:600]
            if e.code in (429, 502, 503, 504, 529) and attempt < 4:
                time.sleep(8 * (attempt + 1)); continue
            raise RuntimeError(f"{method} {path} -> {e.code}: {msg}")
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            if attempt < 4:
                time.sleep(5 * (attempt + 1)); continue
            raise

def b64img(path):
    with open(path, "rb") as f:
        return {"type": "base64", "base64": base64.b64encode(f.read()).decode(), "format": "png"}

def png_size(path):
    with open(path, "rb") as f:
        h = f.read(24)
    return int.from_bytes(h[16:20], "big"), int.from_bytes(h[20:24], "big")

def load_palettes():
    with open(os.path.join(ROOT, "art", "palettes.json")) as f:
        return json.load(f)

def collect_images(obj, out):
    """Find every base64 image in a response, whatever its nesting."""
    if isinstance(obj, dict):
        if isinstance(obj.get("base64"), str) and len(obj["base64"]) > 100:
            out.append(obj["base64"]); return
        for v in obj.values(): collect_images(v, out)
    elif isinstance(obj, list):
        for v in obj: collect_images(v, out)

def build(entry, palettes):
    ep = entry.get("endpoint", "generate-image-v2")
    body = dict(entry.get("extra", {}))
    if "prompt" in entry:
        body["action" if ep == "animate-with-text-v3" else "description"] = entry["prompt"]
    if "w" in entry and ep not in ("animate-with-text-v3", "generate-with-style-v2"):
        body["image_size"] = {"width": entry["w"], "height": entry["h"]}
    if "seed" in entry: body["seed"] = entry["seed"]
    if "no_background" in entry: body["no_background"] = entry["no_background"]
    if entry.get("palette"):
        p = palettes[entry["palette"]]
        body["target_palette"] = {"colors": p["colors"], "name": p.get("name", entry["palette"])}
    if entry.get("style"):
        sp = os.path.join(ROOT, entry["style"]); w, h = png_size(sp)
        body["style_image"] = {"image": b64img(sp), "size": {"width": w, "height": h}}
        body.setdefault("style_options", {"color_palette": not entry.get("palette"), "outline": True, "detail": True, "shading": True})
    if entry.get("refs"):
        body["reference_images"] = []
        for r in entry["refs"]:
            rp = os.path.join(ROOT, r["path"]); w, h = png_size(rp)
            body["reference_images"].append({"image": b64img(rp), "size": {"width": w, "height": h}, "usage_description": r.get("use")})
    if entry.get("first_frame"):
        fp = os.path.join(ROOT, entry["first_frame"]); w, h = png_size(fp)
        body["first_frame"] = b64img(fp)
    return ep, body

def run(entry, palettes, force=False):
    out = os.path.join(ROOT, "art", "raw", entry["id"] + ".png")
    if os.path.exists(out) and not force:
        return entry["id"], "exists"
    os.makedirs(os.path.dirname(out), exist_ok=True)
    ep, body = build(entry, palettes)
    t0 = time.time()
    res = call("POST", "/" + ep, body)
    job = res.get("background_job_id")
    if job:
        while True:
            time.sleep(6)
            st = call("GET", f"/background-jobs/{job}")
            if st.get("status") == "completed": res = st.get("last_response") or {}; break
            if st.get("status") == "failed": raise RuntimeError(f"{entry['id']} failed: {json.dumps(st.get('last_response'))[:500]}")
            if time.time() - t0 > 1500: raise RuntimeError(f"{entry['id']} timed out")
    imgs = []; collect_images(res, imgs)
    if not imgs:
        raise RuntimeError(f"{entry['id']}: no images in response: {json.dumps(res)[:600]}")
    for i, b in enumerate(imgs):
        if b.startswith("data:"): b = b.split(",", 1)[1]
        p = out if i == 0 else out[:-4] + f".{i}.png"
        with open(p, "wb") as f: f.write(base64.b64decode(b))
    for k in ("ttf_base64",):
        if isinstance(res, dict) and res.get(k):
            with open(out[:-4] + ".ttf", "wb") as f: f.write(base64.b64decode(res[k]))
    meta = {k: v for k, v in entry.items()}
    meta["images"] = len(imgs); meta["seconds"] = round(time.time() - t0)
    with open(out[:-4] + ".json", "w") as f: json.dump(meta, f, indent=1)
    return entry["id"], f"ok ({len(imgs)} img, {meta['seconds']}s)"

def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    only = next((a.split("=", 1)[1].split(",") for a in sys.argv if a.startswith("--only=")), None)
    force = "--force" in sys.argv
    workers = int(next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--workers=")), 6))
    palettes = load_palettes()
    entries = []
    for m in args:
        with open(m) as f: entries += json.load(f)["assets"]
    if only: entries = [e for e in entries if any(e["id"] == o or e["id"].startswith(o) for o in only)]
    with cf.ThreadPoolExecutor(workers) as ex:
        futs = {ex.submit(run, e, palettes, force): e for e in entries}
        for fu in cf.as_completed(futs):
            try: print(*fu.result(), flush=True)
            except Exception as e: print(futs[fu]["id"], "ERROR", str(e)[:700], flush=True)

if __name__ == "__main__":
    main()
