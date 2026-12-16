#!/usr/bin/env node
// End-to-end checks against a running copy of the app.
//   node tools/e2e.mjs [baseUrl]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import crypto from 'node:crypto';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] || 'http://localhost:5173/';
const pass = fs.readFileSync(new URL('../vault/.passphrase', import.meta.url), 'utf8').trim();
// behind an HTTPS proxy (CI sandboxes): pass it to the browser too
const proxyFromEnv = () => { const p = process.env.HTTPS_PROXY || process.env.https_proxy; if (!p || /localhost|127\.0\.0\.1/.test(base)) return undefined; const u = new URL(p); return { server: `${u.protocol}//${u.host}`, username: decodeURIComponent(u.username) || undefined, password: decodeURIComponent(u.password) || undefined }; };
const browser = await chromium.launch({ proxy: proxyFromEnv(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, acceptDownloads: true });
const page = await ctx.newPage();
const errs = []; page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', (e) => errs.push('PAGE ' + e));
let fails = 0; const ok = (name, cond, extra = '') => { console.log(`${cond ? '  ok  ' : ' FAIL '} ${name} ${extra}`); if (!cond) fails++; };
const P = (fn, arg) => page.evaluate(fn, arg);
const state = () => P(() => ({ i: __player.index, t: __player.audio.currentTime, paused: __player.audio.paused, dur: __player.audio.duration }));
const until = async (fn, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await page.waitForTimeout(150); } return false; };

await page.goto(base);
const idx = await (await fetch(base + 'media/vault.json')).json();
ok('track list not readable as plain text', !/Wretched|Hibernator|Suffocate|Tired|Swam/i.test(JSON.stringify(idx)));
if (idx.open) {
  // open vault: no landing step, the songs are simply there
  ok('songs listed straight away', await until(async () => (await page.locator('#tracks li').count()) === 5 && (await page.locator('#vault').isVisible())));
  ok('no passphrase field shown', !(await page.locator('#pass').isVisible()));
} else {
  ok('locked: no tracks rendered', (await page.locator('#tracks li').count()) === 0);
  await page.fill('#pass', 'not the passphrase'); await page.keyboard.press('Enter');
  await page.waitForTimeout(2500);
  ok('wrong passphrase refused', (await page.locator('#tracks li').count()) === 0);
  await page.fill('#pass', pass.toUpperCase().replace(/-/g, ' ')); await page.keyboard.press('Enter');   // forgiving entry: case and spaces
  ok('unlock (typed in capitals with spaces)', await until(async () => (await page.locator('#tracks li').count()) === 5));
}
await page.waitForTimeout(900);
// every song visible without scrolling, on tall and short phones, with and without the mini-player
const allVisible = () => P(() => { const H = window.innerHeight, m = document.querySelector('#mini'), bottom = m && !m.hidden ? m.getBoundingClientRect().top : H; return [...document.querySelectorAll('#tracks li')].every((li) => { const r = li.getBoundingClientRect(); return r.top >= 0 && r.bottom <= bottom + 0.5 && r.height >= 56; }); });
for (const [w, h] of [[390, 844], [390, 664], [375, 553], [320, 568]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(250); ok(`all five songs on screen at ${w}x${h}`, await allVisible()); }
await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(250);
const titles = (await page.locator('.card-main').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))).map((t) => t.replace(/^Play /, ''));
ok('track order', JSON.stringify(titles) === JSON.stringify(['Wretched F', "I'm Not Tired Yet", 'Hibernator', 'I Swam Backwards', 'I Suffocate']), titles.join(' | '));

// one tap on a song: it plays and its world opens
await page.locator('#tracks li').nth(0).locator('.card-main').tap();
ok('tapping a song opens the animated screen', await until(() => P(() => document.querySelector('#app').dataset.screen === 'stage')));
ok('track 1 plays', await until(async () => { const s = await state(); return s.i === 0 && !s.paused && s.t > 0.5; }));
ok('visualizer running', await until(() => P(() => !!(__viz && __viz.world && __viz.worldId === 'wretched'))));
ok('media session metadata', (await P(() => navigator.mediaSession.metadata && navigator.mediaSession.metadata.title)) === 'Wretched F');
// controls settle on their own, leaving X and next
ok('controls settle after a few seconds', await until(() => P(() => document.querySelector('#stage').classList.contains('hud-off')), 9000));
await page.waitForTimeout(600);
ok('X and next stay on screen', await P(() => ['#collapse', '#btn-next'].every((q) => { const e = document.querySelector(q), cs = getComputedStyle(e); return +cs.opacity > 0.3 && cs.pointerEvents !== 'none'; }) && +getComputedStyle(document.querySelector('#btn-play')).opacity === 0));
await page.locator('#btn-next').tap();
ok('next (from the quiet screen) → track 2', await until(async () => { const s = await state(); return s.i === 1 && !s.paused && s.t > 0.3; }));
ok('world follows the song', await until(() => P(() => !!(__viz && __viz.world && __viz.worldId === 'tired'))));
// X: back to the list, the song carries on
await page.locator('#collapse').tap(); await page.waitForTimeout(900);
ok('X returns to the list and the song keeps playing', !(await state()).paused && (await P(() => document.querySelector('#app').dataset.screen)) === 'vault');
ok('mini-player visible', await page.locator('#mini').isVisible());
ok('all five songs still on screen above the mini-player', await allVisible());
await page.locator('#mini-play').tap(); await page.waitForTimeout(300);
ok('pause from mini-player', (await state()).paused);
await page.locator('#mini-play').tap();
await page.locator('#mini-next').tap();
ok('next from mini-player → track 3', await until(async () => { const s = await state(); return s.i === 2 && !s.paused && s.t > 0.3; }));
await page.locator('#tracks li').nth(0).locator('.card-main').tap();
ok('track 1 again', await until(async () => { const s = await state(); return s.i === 0 && !s.paused && s.t > 0.3; }));
// swipes on the picture
const vb = await page.locator('#viz').boundingBox();
const swipe = async (x0, y0, x1, y1) => { await page.locator('#viz').dispatchEvent('pointerdown', { clientX: x0, clientY: y0, pointerId: 7, pointerType: 'touch', isPrimary: true }); await page.waitForTimeout(60); await page.locator('#viz').dispatchEvent('pointerup', { clientX: x1, clientY: y1, pointerId: 7, pointerType: 'touch', isPrimary: true }); };
await swipe(vb.x + 300, vb.y + 400, vb.x + 80, vb.y + 410);
ok('swipe left → next song', await until(async () => { const s = await state(); return s.i === 1 && !s.paused; }));
await swipe(vb.x + 200, vb.y + 300, vb.x + 205, vb.y + 480); await page.waitForTimeout(800);
ok('swipe down → list, still playing', !(await state()).paused && (await P(() => document.querySelector('#app').dataset.screen)) === 'vault');
// auto-advance
await P(() => __player.seek(__player.audio.duration - 2));
ok('auto-advance to track 3', await until(async () => { const s = await state(); return s.i === 2 && !s.paused && s.t > 0.3; }));
await page.locator('#tracks li').nth(1).locator('.card-main').tap();
await until(async () => { const s = await state(); return s.i === 1 && !s.paused; });
await page.locator('#mini-open').isVisible();
ok('stage open', (await P(() => document.querySelector('#app').dataset.screen)) === 'stage');
await page.locator('#btn-next').tap();
ok('next → track 3', await until(async () => (await state()).i === 2 && !(await state()).paused));
await page.waitForTimeout(3500);
await page.locator('#btn-prev').tap(); await page.waitForTimeout(600);
ok('prev after 3 s restarts the song', (await state()).i === 2 && (await state()).t < 1.5);
await page.locator('#btn-prev').tap();
ok('prev again → track 2', await until(async () => (await state()).i === 1));
// scrubbing with a finger
const box = await page.locator('#scrub').boundingBox();
await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height / 2); await page.waitForTimeout(500);
{ const s = await state(); ok('scrub to the middle', Math.abs(s.t / s.dur - 0.5) < 0.06, `(${(s.t / s.dur).toFixed(2)})`); }
// loop
await page.locator('#btn-loop').tap();
await P(() => __player.seek(__player.audio.duration - 1.5));
ok('loop repeats the song', await until(async () => { const s = await state(); return s.i === 1 && s.t < 3 && !s.paused; }, 8000));
await page.locator('#btn-loop').tap();
// autoplay off
await page.locator('#stage-settings').tap(); await page.waitForTimeout(300);
await page.locator('#sheet .row').first().tap(); await page.locator('#sheet-close').tap();
await P(() => __player.seek(__player.audio.duration - 1.5));
await page.waitForTimeout(3500);
{ const s = await state(); ok('autoplay off: stops at the end', s.i === 1 && s.paused); }
// tap the picture: controls off / on
await page.locator('#btn-play').tap(); await page.waitForTimeout(300);
await page.locator('#viz').tap(); await page.waitForTimeout(600);
ok('tap hides controls', await P(() => document.querySelector('#stage').classList.contains('hud-off')));
await page.locator('#viz').tap(); await page.waitForTimeout(400);
ok('tap brings them back', await P(() => !document.querySelector('#stage').classList.contains('hud-off')));
await page.locator('#collapse').tap(); await page.waitForTimeout(900);
ok('collapse keeps playing', !(await state()).paused && (await P(() => document.querySelector('#app').dataset.screen)) !== 'stage');
// download = the original file, byte for byte
const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.locator('#tracks li').nth(2).locator('.dl').tap()]);
const file = await dl.path(); const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
ok('download name', /^VIRUETTE - Hibernator \(v\d+\)\.mp3$/.test(dl.suggestedFilename()), dl.suggestedFilename());
ok('download is the original recording', sha(file) === sha(new URL('../vault/source/Hibernator.mp3', import.meta.url)));
ok('playback survived the download', !(await state()).paused);
await page.reload();
if (idx.open) {
  ok('reload: songs are there again', await until(async () => (await page.locator('#tracks li').count()) === 5));
  await page.locator('#open-settings').tap(); await page.waitForTimeout(300);
  ok('no lock control in settings', !(await page.locator('#lock-vault').isVisible()));
} else {
  ok('reload stays unlocked', await until(async () => (await page.locator('#tracks li').count()) === 5));
  await page.locator('#open-settings').tap(); await page.waitForTimeout(300); await page.locator('#lock-vault').tap(); await page.waitForTimeout(800);
  ok('lock returns to the gate', (await page.locator('#gate').isVisible()) && (await P(() => !localStorage.getItem('viruette.key.v1'))));
}
console.log(errs.length ? 'console errors:\n' + [...new Set(errs)].slice(0, 10).join('\n') : 'no console errors');
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
await browser.close(); process.exit(fails ? 1 : 0);
