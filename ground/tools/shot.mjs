// Static-server + puppeteer screenshot harness.
// usage: node shot.mjs <rootDir> <urlPath> <outPrefix> '<stepsJson>'
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const root = process.argv[2];
const urlPath = process.argv[3];
const out = process.argv[4];
const steps = JSON.parse(process.argv[5] || '[]');
const W = parseInt(process.env.W || '1280', 10), H = parseInt(process.env.H || '720', 10);
const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.mjs':'text/javascript', '.json':'application/json',
  '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp', '.ktx2':'application/octet-stream',
  '.bin':'application/octet-stream', '.css':'text/css', '.glb':'model/gltf-binary', '.hdr':'application/octet-stream',
  '.woff2':'font/woff2', '.wasm':'application/wasm', '.gz':'application/gzip' };

const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  let f = path.join(root, p);
  if (!f.startsWith(root)) { res.writeHead(403); return res.end('no'); }
  try { if (fs.statSync(f).isDirectory()) f = path.join(f, 'index.html'); } catch { res.writeHead(404); return res.end('404'); }
  fs.readFile(f, (e, buf) => {
    if (e) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Access-Control-Allow-Origin': '*' });
    res.end(buf);
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const url = `http://127.0.0.1:${port}${urlPath}`;
console.log('serving', root, '->', url);

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  userDataDir: process.env.PROFILE || undefined,
  args: ['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader',
         '--disable-gpu-sandbox','--hide-scrollbars','--mute-audio','--force-device-scale-factor=1',
         `--window-size=${W},${H}`],
  protocolTimeout: 240000,
});
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
page.on('console', m => { const t = m.text(); if (!/WebGL|deprecat|Download the React/i.test(t)) console.log('  [console]', t.slice(0, 400)); });
page.on('requestfailed', r => console.log('  [reqfail]', r.url().slice(-60), r.failure() && r.failure().errorText));
page.on('response', r => { if (r.status() >= 400) console.log('  [http'+r.status()+']', r.url().slice(-60)); });
page.on('pageerror', e => console.log('  [pageerror]', String(e).slice(0, 400)));
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 240000 });
for (const s of steps) {
  if (s.wait) await new Promise(r => setTimeout(r, s.wait));
  if (s.click) await page.mouse.click(s.click[0], s.click[1]);
  if (s.key) { await page.keyboard.down(s.key); await new Promise(r => setTimeout(r, s.hold || 1000)); await page.keyboard.up(s.key); }
  if (s.eval) { try { const r = await page.evaluate(s.eval); if (r !== undefined) console.log('  [eval]', JSON.stringify(r).slice(0, 800)); } catch (e) { console.log('  [evalerr]', String(e).slice(0,300)); } }
  if (s.shot) { await page.screenshot({ path: `${out}-${s.shot}.png` }); console.log('shot', `${out}-${s.shot}.png`); }
}
await browser.close();
server.close();
process.exit(0);
