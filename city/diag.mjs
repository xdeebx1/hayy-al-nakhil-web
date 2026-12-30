import puppeteer from 'puppeteer-core';
const URL_ = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader',
         '--use-gl=angle', '--use-angle=swiftshader', '--window-size=480,270', '--hide-scrollbars'],
  defaultViewport: { width: 480, height: 270 },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + String(e.message).slice(0, 400)));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });
await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) { await sleep(1500); const f = await page.evaluate(() => window.__frames || 0); if (f >= 2) break; }
const res = await page.evaluate(() => {
  const S = window.__shopfronts || {};
  const g = (window.__shopGroups || [])[0];
  if (!g) return { err: 'no shop groups', S };
  const b = S.list[0].box;
  const box = new window.THREE_RAY.Box3(new window.THREE_RAY.Vector3(b[0], b[1], b[2]), new window.THREE_RAY.Vector3(b[3], b[4], b[5]));
  const hits = [];
  let meshesInScene = 0;
  window.__scene.traverse((o) => {
    if (!o.isMesh) return;
    meshesInScene++;
    const bb = new window.THREE_RAY.Box3().setFromObject(o);
    if (!bb.intersectsBox(box)) return;
    const geo = o.geometry || {};
    const pos = geo.attributes && geo.attributes.position;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    hits.push({
      name: o.name || '', visible: o.visible, inScene: !!o.parent,
      verts: pos ? pos.count : -1, idx: geo.index ? geo.index.count : -1,
      mat: m ? m.type : 'none', matVisible: m ? m.visible : null, color: m && m.color ? m.color.getHexString() : null,
      map: !!(m && m.map), transparent: m ? !!m.transparent : null, opacity: m ? m.opacity : null,
      side: m ? m.side : null, depthWrite: m ? m.depthWrite : null, layers: o.layers.mask,
      drawRange: geo.drawRange ? [geo.drawRange.start, geo.drawRange.count] : null,
      bbox: [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map((v) => +v.toFixed(1)),
    });
  });
  return { strips: S.strips, calls: S.calls, meshesInScene, hitCount: hits.length, hits: hits.slice(0, 12), camLayers: window.__camera.layers.mask };
});
const small = (res.hits || []).filter((h) => h.verts > 20 && (h.bbox[3] - h.bbox[0]) < 40);
console.log(JSON.stringify({ strips: res.strips, calls: res.calls, meshesInScene: res.meshesInScene, hitCount: res.hitCount, camLayers: res.camLayers, err: res.err }, null, 0));
console.log('DENSE_HITS', small.length);
for (const h of small.slice(0, 10)) console.log(JSON.stringify(h));
const byMat = {};
for (const h of res.hits || []) { const k = h.mat + '|v' + (h.visible ? 1 : 0) + '|' + h.color + '|map' + (h.map ? 1 : 0); byMat[k] = (byMat[k] || 0) + 1; }
console.log('BYMAT', JSON.stringify(byMat));
console.log('ERRS', JSON.stringify(errs.slice(0, 6)));
await browser.close();
