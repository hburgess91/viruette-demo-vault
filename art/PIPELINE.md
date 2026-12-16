# Art pipeline

All artwork is generated with PixelLab, then cleaned and packed with the scripts in
`tools/`. Nothing here needs the app to be running.

```
art/palettes.json          world palettes (source of truth)
art/manifests/<world>.json every PixelLab request (prompt, size, palette, seed)
art/raw/<world>/...        untouched PixelLab output + the request that made it
art/final/<world>/         curated, cleaned assets (what the app uses)
  bg_*.png                 backdrops / strips
  sprites/*.png            sprite frames -> packed into the atlas
  zones.json               named rectangles inside backdrops (backdrop pixel coords)
  cover.png                160x160 track cover
public/art/<world>/        packed output: atlas.png, atlas.json + copies of the above
```

## Generate

```bash
export PIXELLAB_API_TOKEN=...          # never commit this
python3 tools/pixellab.py art/manifests/wretched.json --workers=3
python3 tools/pixellab.py art/manifests/wretched.json --only=wretched/dancer --force
```

Manifest entry fields: `id` (output path under `art/raw/`), `endpoint` (default
`generate-image-v2`), `prompt`, `w`, `h`, `palette` (name in palettes.json — locks every
pixel to it), `no_background` (true = transparent cut-out), `seed`, `style` (path of a
style reference PNG), `refs` (`[{path, use}]` subject references), `first_frame` (for
animation endpoints), `extra` (raw extra request fields, e.g. `{"frame_count": 8}`).
Existing outputs are skipped unless `--force`. Multi-image responses are saved as
`<id>.png`, `<id>.1.png`, … Look up exact parameters with
`python3 tools/pl_schema.py /animate-with-text-v3`.

Useful endpoints: `generate-image-v2` (best quality; 1 image above 170 px, 4 images at
86–170 px, 16 at 51–64 px), `animate-with-text-v3` (`first_frame` + `prompt`,
`extra.frame_count` 4–16, max 256 px, w×h×frames ≤ 524288), `generate-with-style-v2`,
`edit-images-v2`, `create-image-pixen`, `generate-ui-v2`, `generate-font-pro`.

## Clean and pack

```bash
python3 tools/artlib.py check art/raw/wretched/street.png wretched   # size, off-palette, alpha
python3 tools/artlib.py snap in.png out.png wretched                 # force onto the palette
python3 tools/artlib.py grid in.png /tmp/preview.png 2 32            # coordinate grid for zones
python3 tools/artlib.py sheet /tmp/sheet.png 2 4 a.png b.png ...     # contact sheet
python3 tools/pack.py wretched                                       # -> public/art/wretched/
```

Sprite frames are named `name.png` or `anim_00.png … anim_07.png`; the packer turns
numbered runs into animations in `atlas.json`.
