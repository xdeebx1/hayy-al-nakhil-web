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
// أي مسار يردّ ٤٠٤ يُسمّى هنا، لا مجرد "فشل تحميل مورد"
const bad = [];
page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });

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
  pick: (() => {
    // ما هو السطح الذي نراه فعلاً تحت نقطة على الشاشة: اسم الجسم والخامة
    const TR = window.THREE_RAY;
    if (!TR || !window.__camera) return 'no-raycaster';
    const rc = new TR.Raycaster();
    const out = [];
    for (const [u, v] of [[-0.85, -0.85], [-0.6, -0.75], [-0.35, -0.9]]) {
      rc.setFromCamera(new TR.Vector2(u, v), window.__camera);
      const hits = rc.intersectObjects(window.__scene.children, true).filter((h) => h.object.visible);
      const h = hits[0];
      out.push(h ? { u, v, obj: h.object.name || '(unnamed)', mat: (h.object.material && h.object.material.name) || '', col: (h.object.material && h.object.material.color) ? h.object.material.color.getHexString() : '', d: +h.distance.toFixed(1) } : { u, v, obj: 'none' });
    }
    return out;
  })(),
  sweep: !window.__sweepOn ? 'off' : (() => {
    // مسح على طول الشارع: أي سطح تحت كل نقطة، طريق أم رصيف أم تراب
    const TR = window.THREE_RAY, cam = window.__camera;
    if (!TR || !cam) return 'no-raycaster';
    const rc = new TR.Raycaster();
    const fx = -Math.sin(cam.rotation.y), fz = -Math.cos(cam.rotation.y);
    const rx = Math.cos(cam.rotation.y), rz = -Math.sin(cam.rotation.y);
    const out = [];
    for (const d of [8, 20, 40, 80, 160, 320]) {
      for (const o of [-9, -7.5, 0, 7.5, 9]) {
        const ox = cam.position.x + fx * d + rx * o;
        const oz = cam.position.z + fz * d + rz * o;
        rc.set(new TR.Vector3(ox, cam.position.y + 2, oz), new TR.Vector3(0, -1, 0));
        const hits = rc.intersectObjects(window.__surfaces || window.__scene.children, false).filter((h) => h.object.visible);
        const h = hits[0];
        out.push({ d, o, obj: h ? (h.object.name || '?') : 'none', col: h && h.object.material && h.object.material.color ? h.object.material.color.getHexString() : '', hitY: h ? +h.point.y.toFixed(2) : null, from: h ? +(cam.position.y + 2 - h.point.y).toFixed(2) : null });
      }
    }
    return out;
  })(),
  glassGeo: (() => {
    // مسح الشجرة كلها بالاسم: getObjectByName كان يرجع "مفقود" والعنصر يُرسم أمام العين
    const acc = {};
    (window.__scene || { traverse() {} }).traverse((o) => {
      if (o.name !== 'facade-glass' && o.name !== 'facade-shopglass') return;
      const a = acc[o.name] || (acc[o.name] = { meshes: 0, verts: 0, colour: null, min: 1e9, max: -1e9 });
      a.meshes++; a.verts += o.geometry.attributes.position.count;
      const ca = o.geometry.attributes.color;
      a.colour = !!ca;
      if (ca) for (let i = 0; i < ca.count; i++) { const v = ca.getX(i); if (v < a.min) a.min = v; if (v > a.max) a.max = v; }
    });
    for (const k in acc) { acc[k].min = +acc[k].min.toFixed(3); acc[k].max = +acc[k].max.toFixed(3); }
    return Object.keys(acc).length ? acc : 'none-in-scene';
  })(),
  hud: (document.getElementById('la-hud') || {}).textContent,
  veg: window.__veg || null, tint: window.__tintStats || null, win: window.__winStats || null,
  glass: window.__glassStats || null, shopfronts: window.__shopfronts || null, decals: window.__decalsLift || null, sky: window.__skyStats || null, info: window.__info || null,
  gpu: window.__gpu,
}));
console.log(JSON.stringify({ ok: true, out: OUT, frames: shot.frames, secs: Math.round((Date.now() - t0) / 1000), errors: errs.slice(0, 6), bad: bad.slice(0, 12), ...stats }));
await browser.close();
