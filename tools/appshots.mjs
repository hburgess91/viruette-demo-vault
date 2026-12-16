#!/usr/bin/env node
// Walk the real app at phone size and save stills: gate, list, stage, settings.
//   node tools/appshots.mjs [outDir] [baseUrl]
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [,, out = '/tmp/app', base = 'http://localhost:5173/'] = process.argv;
fs.mkdirSync(out, { recursive: true });
const pass = fs.readFileSync(new URL('../vault/.passphrase', import.meta.url), 'utf8').trim();
// behind an HTTPS proxy (CI sandboxes): pass it to the browser too
const proxyFromEnv = () => { const p = process.env.HTTPS_PROXY || process.env.https_proxy; if (!p || /localhost|127\.0\.0\.1/.test(base)) return undefined; const u = new URL(p); return { server: `${u.protocol}//${u.host}`, username: decodeURIComponent(u.username) || undefined, password: decodeURIComponent(u.password) || undefined }; };
const browser = await chromium.launch({ proxy: proxyFromEnv(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const VW = +(process.env.SHOT_W || 390), VH = +(process.env.SHOT_H || 844), DPR = +(process.env.SHOT_DPR || 2);
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: DPR, hasTouch: true, isMobile: true, acceptDownloads: true });
const page = await ctx.newPage();
const errs = []; page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', (e) => errs.push('PAGE ' + e));
page.on('requestfailed', (r) => errs.push('REQ ' + r.url()));
page.on('response', (r) => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
await page.goto(base); await page.waitForTimeout(600); await shot('1-open');
if (await page.locator('#pass').isVisible()) { await page.fill('#pass', pass); await page.keyboard.press('Enter'); }
await page.waitForSelector('#tracks li', { timeout: 20000 }); await page.waitForTimeout(1400); await shot('2-list');
await page.locator('#tracks li').first().locator('.card-main').tap(); await page.waitForTimeout(3000); await shot('3-stage');
const st = await page.evaluate(() => ({ t: window.__player?.audio?.currentTime, paused: window.__player?.audio?.paused, screen: document.querySelector('#app').dataset.screen }));
console.log('state', JSON.stringify(st));
await page.waitForTimeout(4500); await shot('4-stage-quiet');
await page.locator('#viz').tap(); await page.waitForTimeout(500);
await page.locator('#stage-settings').tap(); await page.waitForTimeout(700); await shot('5-settings');
await page.locator('#sheet-close').tap(); await page.waitForTimeout(400);
await page.locator('#collapse').tap(); await page.waitForTimeout(1200); await shot('6-list-mini');
console.log(errs.length ? 'ERRORS:\n' + [...new Set(errs)].slice(0, 15).join('\n') : 'no errors');
await browser.close();
