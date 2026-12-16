# VIRUETTE — Proofs of Concept

A private listening room for unreleased Viruette demos: five songs, each with its own
audio-reactive pixel-art world. Built for a phone held upright.

- **Band link:** `https://hburgess91.github.io/viruette-demo-vault/` (once Pages is switched on, see *First-time setup*)
- **Access:** open — anyone with the link gets in. No passphrase, no accounts, nothing to install. "Add to Home Screen" turns it into an app.

This repository is completely separate from Krelworld and shares nothing with it.

## How it works

| Part | Where | Notes |
|---|---|---|
| App (code + art) | `main` branch → GitHub Pages | Static site, built by `.github/workflows/deploy.yml` on every push |
| Recordings | `media` branch → served at `/media/` | **Encrypted** files only. One commit, no history. |
| Raw recordings, passphrase | `vault/` on your computer | Git-ignored. Never uploaded. |

### Using it

Tap a song: it starts playing and its animated world opens. On that screen **X** (or a swipe
down) goes back to the list while the song keeps playing, **next** (or a swipe left) moves on,
and a tap on the picture shows or hides the full controls — they also settle on their own after
a few seconds, leaving only X and next. The list keeps a small player bar at the bottom.

### Access

The vault is currently **open**: the link goes straight to the song list (all five on one
screen), and anyone who has the link can listen and download. Treat the link like the demos themselves.

The recordings are still stored in the vault's encrypted format (AES-256-GCM); in open mode the
key is simply published alongside the track list, so this is packaging, not protection. It does
mean the files in the repository are not directly playable or searchable as MP3s.

To put a shared passphrase back — the files are then unreadable without it, not just hidden:

```sh
npm run vault -- private      # asks for a new passphrase and re-encrypts everything
npm run vault -- publish
```

and `npm run vault -- public` removes it again. With a passphrase set, the protection is as
strong as the passphrase, because the encrypted files themselves are publicly downloadable.

### Playback and visuals

- The `<audio>` element plays the decrypted file directly, so iPhone lock-screen controls and
  background playback keep working. It is never routed through Web Audio on iOS.
- Each recording is analysed once, offline (`src/analysis/analyze.js`): tempo, beat grid,
  downbeats, sections, onsets per band, loudness curve, impacts, quiet passages. The analysis
  travels with the track (encrypted) and drives the visuals in lock with `audio.currentTime`,
  which is why scrubbing lands on the right picture immediately.
- The renderer (`src/viz/`) is a small WebGL2 engine: a 216-pixel-wide scene, a grading pass
  (warp, transitions, palette quantise + dither, palette cycling) and a CRT pass. Each world is
  one module in `src/viz/worlds/`.
- The song's arc is worked out from the analysis (`Features.arc()` in `src/viz/features.js`):
  which sections are choruses, the two-bar run-up into each one, the moment it lands, and the
  last chorus. Every world changes gear on those: Wretched F moves from the street and the
  machine hall into the bar, the night drive doubles its speed under fireworks, the desert sky
  catches fire, the deep water lights up around the swimmer, the corridor fills with figures
  and goes toxic green.
- Every play uses a new seed: extras, camera choices and a few rare events change between
  listens while the structure stays tied to the song.

## Managing the demos

You need Node 20+, `ffmpeg`, and a clone of this repository.

```sh
npm install
echo "the-passphrase" > vault/.passphrase     # the management passphrase (yours, not the band's)
npm run vault -- pull                         # fetch the current vault into media/ (new machine only)
```

**Replace a recording with a new mix** (artwork, world and position stay the same; analysis is redone):

```sh
npm run vault -- add "~/Mixes/Hibernator v2.wav" --id hibernator --version v2 --notes "new vocal"
npm run vault -- publish
```

`add` accepts MP3 or WAV. The original file is what bandmates download; a 192 kbps AAC copy is
made for streaming. A minute or two after `publish` the site has the new mix — no rebuild of
the app, no code changes.

**Other commands**

```sh
npm run vault -- list
npm run vault -- set hibernator title="Hibernator" order=3 notes="…" version=v3 theme=hibernator
npm run vault -- add "New Song.mp3" --id newsong --title "New Song" --theme swam --order 6
npm run vault -- remove newsong
npm run vault -- events wretched events.json      # hand-timed visual moments, see below
npm run vault -- reanalyze                        # after an app update that changes the analysis
npm run vault -- passwd                           # new management passphrase, re-encrypts everything
```

Track ids: `wretched`, `tired`, `hibernator`, `swam`, `suffocate`. A new song can borrow any of
the five themes; a brand-new theme is one file in `src/viz/worlds/` plus its art folder.

If the analysis mis-hears the tempo of a mix: `npm run vault -- set <id> bpm=118 downbeat=2`
then `reanalyze <id>`.

### Hand-timed visual events

`events.json` is a list of moments in seconds:

```json
[
  { "t": 28.3, "type": "flash", "amount": 0.5, "color": "#e8dc7a" },
  { "t": 72.8, "type": "shot", "name": "club" },
  { "t": 97.1, "type": "blackout", "dur": 1.2 },
  { "t": 105.0, "type": "glitch", "dur": 0.6, "amount": 1 }
]
```

Types: `flash`, `cut` (`style` 1–6), `blackout`, `invert`, `glitch`, `zoom`, `shake`, `tint`,
`mirror`, and `shot` (`name`: street / club / machine, drive / vista, corridor / monitors /
fanroom) to force a location. Flashes stay rate-limited however many you write.

## First-time setup (once)

1. Make the repository public (Settings → General → Danger zone), or keep it private on a paid plan.
2. Settings → Pages → Source: **GitHub Actions**.
3. Run the *Deploy* workflow once (Actions → Deploy → Run workflow), or push anything to `main`.

After that every push to `main` and every `vault publish` redeploys on its own.

## Development

```sh
npm run dev                                   # http://localhost:5173 (serves ./media too)
node tools/shots.mjs hibernator 10,40,70      # stills of a world at song times → /tmp/shots.png
node tools/appshots.mjs                       # walk the whole app at phone size
npm run build
```

- `art/ART_BIBLE.md` — resolution, palettes, lighting and animation rules for all artwork.
- `art/worlds/*.md` — the asset list each world expects; `art/manifests/*.json` — the PixelLab
  requests that produced them (`tools/pixellab.py` replays them; it needs a PixelLab token in
  `PIXELLAB_API_TOKEN`, which is never used by the site itself).
- `tools/pack.py <world>` — packs `art/final/<world>/` into `public/art/<world>/`.

## Accessibility and performance

Settings has *Reduce motion*, *Reduce flashing* and *Battery saver*; the first two also follow
the phone's own accessibility setting. Full-screen flashes are capped in brightness and never
come faster than about two a second. Rendering resolution steps down by itself on slow phones.
