// التقاط إطار من مسار LA: ينتظر حتى تُبنى المشاهد والخامات (عدد إطارات حقيقي)،
// ثم يرسم إطاراً واحداً ويقرأ الـcanvas مباشرة. لقطة CDP كانت تتعلّق على SwiftShader.
import puppeteer from 'puppeteer-core';
import { writeFileSync } from 'node:fs';

const URL_ = process.argv[2] || 'http://localhost:8092/la/?hold=1';
const OUT = process.argv[3] || '/downloads/frame.png';
const W = Number(process.argv[4] || 1280), H = Number(process.argv[5] || 720);
const MIN_FRAMES = Number(process.argv[6] || 4);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader',
         '--use-gl=angle', '--use-angle=swiftshader', `--window-size=${W},${H}`, '--hide-scrollbars'],
  defaultViewport: { width: W, height: H },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + String(e.message).slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });

await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
let frames = 0;
for (let i = 0; i < 45; i++) {
  await sleep(2000);
  frames = await page.evaluate(() => window.__frames || 0);
  if (frames >= MIN_FRAMES) break;
}
// وقت إضافي لتصل خامات PBR (تحميل غير متزامن) ولتنتهي تحديثات الحقل
await sleep(Number(process.argv[7] || 8000));
const shot = await page.evaluate(() => {
  const r = window.__renderer, s = window.__scene, c = window.__camera;
  if (!r) return { err: 'no renderer' };
  r.render(s, c);
  return { data: r.domElement.toDataURL('image/png'), frames: window.__frames, info: window.__info || null };
});
if (shot.err) { console.log(JSON.stringify({ ok: false, ...shot })); process.exit(1); }
writeFileSync(OUT, Buffer.from(shot.data.split(',')[1], 'base64'));
const stats = await page.evaluate(() => ({
  glassGeo: (() => {
    const fac = window.__scene && window.__scene.getObjectByName('city-facades');
    if (!fac) return 'no-facades';
    const out = {};
    for (const nm of ['facade-glass', 'facade-shopglass']) {
      const m = fac.getObjectByName(nm);
      if (!m) { out[nm] = 'missing'; continue; }
      const ca = m.geometry.attributes.color;
      if (!ca) { out[nm] = 'no-colour-attribute'; continue; }
      const vals = [];
      for (let i = 0; i < ca.count; i += Math.max(1, Math.floor(ca.count / 40))) vals.push(+ca.getX(i).toFixed(3));
      vals.sort((a, b) => a - b);
      out[nm] = { count: ca.count, min: vals[0], median: vals[Math.floor(vals.length / 2)], max: vals[vals.length - 1] };
    }
    return out;
  })(),
  hud: (document.getElementById('la-hud') || {}).textContent,
  veg: window.__veg || null, tint: window.__tintStats || null, win: window.__winStats || null,
  glass: window.__glassStats || null, sky: window.__skyStats || null, info: window.__info || null,
  gpu: window.__gpu,
}));
console.log(JSON.stringify({ ok: true, out: OUT, frames: shot.frames, secs: Math.round((Date.now() - t0) / 1000), errors: errs.slice(0, 6), ...stats }));
await browser.close();
