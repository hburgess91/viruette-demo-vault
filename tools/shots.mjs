#!/usr/bin/env node
// Render stills of a world at given song times (needs `npm run dev` running on :5173).
//   node tools/shots.mjs wretched 3,20,60,110 [out.png] [seed] [extra query]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
const [,, track = 'wretched', times = '10', out = '/tmp/shots.png', seed = '7', extra = ''] = process.argv;
const pass = fs.readFileSync(new URL('../vault/.passphrase', import.meta.url), 'utf8').trim();
const W = +(process.env.SHOT_W || 300), H = +(process.env.SHOT_H || 650), ts = times.split(',').map(Number);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W * ts.length, height: H }, deviceScaleFactor: 1 });
const errs = []; page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', (e) => errs.push(String(e)));
await page.goto(`http://localhost:5173/dev.html?pass=${pass}&track=${track}&w=${W}&h=${H}&seed=${seed}&${extra}`);
try { await page.waitForFunction('window.ready === true', null, { timeout: 30000 }); } catch { console.log('NOT READY', errs.join('\n')); await browser.close(); process.exit(1); }
const shots = [];
for (const t of ts) { const dc = await page.evaluate((t) => window.renderAt(t), t); shots.push(await page.locator('#c').screenshot()); process.stdout.write(`t=${t} drawCalls=${dc}  `); }
// stitch side by side in the page itself
const html = `<body style="margin:0;display:flex;background:#000">${shots.map((b) => `<img src="data:image/png;base64,${b.toString('base64')}">`).join('')}</body>`;
await page.setContent(html); await page.waitForTimeout(200);
await page.screenshot({ path: out });
console.log('\n' + (errs.length ? 'ERRORS:\n' + errs.slice(0, 8).join('\n') : 'no console errors'), '->', out);
await browser.close();
