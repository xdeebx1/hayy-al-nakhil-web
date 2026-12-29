import puppeteer from 'puppeteer-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = '/workspace/nakhil/ground';
const MIME = { '.html': 'text/html; charset=utf-8', '.woff2': 'font/woff2', '.js': 'text/javascript', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  fs.readFile(f, (e, buf) => {
    if (e) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    res.end(buf);
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-device-scale-factor=1'],
});
const page = await browser.newPage();
await page.setViewport({ width: 2100, height: 1400, deviceScaleFactor: 1 });
await page.goto(`http://127.0.0.1:${port}/tools/signs_la.html`, { waitUntil: 'networkidle0' });
await page.evaluate(() => document.fonts.ready);
await new Promise(r => setTimeout(r, 600));
fs.mkdirSync(path.join(root, 'textures/signs-la'), { recursive: true });
const ids = await page.$$eval('.sign', els => els.map(e => e.id));
for (const id of ids) {
  const el = await page.$('#' + id);
  const n = id.replace('s', '').padStart(2, '0');
  await el.screenshot({ path: path.join(root, 'textures/signs-la', `sign-${n}.png`) });
  console.log('sign', n);
}
await browser.close(); server.close(); process.exit(0);
