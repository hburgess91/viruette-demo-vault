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
  // open vault: a title card with one button, no passphrase field
  ok('no passphrase field shown', !(await page.locator('#pass').isVisible()));
  ok('nothing listed before entering', !(await page.locator('#vault').isVisible()));
  await page.locator('#gate-form button').tap();
  ok('ENTER opens the list', await until(async () => (await page.locator('#tracks li').count()) === 5 && (await page.locator('#vault').isVisible())));
} else {
  ok('locked: no tracks rendered', (await page.locator('#tracks li').count()) === 0);
  await page.fill('#pass', 'not the passphrase'); await page.keyboard.press('Enter');
  await page.waitForTimeout(2500);
  ok('wrong passphrase refused', (await page.locator('#tracks li').count()) === 0);
  await page.fill('#pass', pass.toUpperCase().replace(/-/g, ' ')); await page.keyboard.press('Enter');   // forgiving entry: case and spaces
  ok('unlock (typed in capitals with spaces)', await until(async () => (await page.locator('#tracks li').count()) === 5));
}
const titles = await page.locator('.card-title').allTextContents();
ok('track order', JSON.stringify(titles) === JSON.stringify(['Wretched F', "I'm Not Tired Yet", 'Hibernator', 'I Swam Backwards', 'I Suffocate']), titles.join(' | '));

await page.locator('#tracks li').nth(0).locator('.play').tap();
ok('track 1 plays', await until(async () => { const s = await state(); return s.i === 0 && !s.paused && s.t > 0.5; }));
ok('mini-player visible', await page.locator('#mini').isVisible());
ok('media session metadata', (await P(() => navigator.mediaSession.metadata && navigator.mediaSession.metadata.title)) === 'Wretched F');
await page.locator('#mini-play').tap(); await page.waitForTimeout(300);
ok('pause from mini-player', (await state()).paused);
await page.locator('#mini-play').tap();
// auto-advance
await P(() => __player.seek(__player.audio.duration - 2));
ok('auto-advance to track 2', await until(async () => { const s = await state(); return s.i === 1 && !s.paused && s.t > 0.3; }));
// open the stage, use its controls
await page.locator('#mini-open').tap(); await page.waitForTimeout(900);
ok('stage open', (await P(() => document.querySelector('#app').dataset.screen)) === 'stage');
ok('visualizer running', await until(() => P(() => !!(__viz && __viz.world && __viz.worldId === 'tired'))));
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
// tap hides the controls
await page.locator('#btn-play').tap(); await page.waitForTimeout(300);
await page.locator('#viz').tap({ position: { x: 195, y: 320 } }); await page.waitForTimeout(600);
ok('tap hides controls', await P(() => document.querySelector('#stage').classList.contains('hud-off')));
await page.locator('#viz').tap({ position: { x: 195, y: 320 } }); await page.waitForTimeout(400);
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
  ok('reload shows the title card again', await until(() => page.locator('#gate-form button').isVisible()));
  await page.locator('#gate-form button').tap();
  ok('and one tap is back in', await until(async () => (await page.locator('#tracks li').count()) === 5));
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
