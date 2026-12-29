import puppeteer from 'puppeteer-core';
const URL_ = process.argv[2] || 'https://hayy-al-nakhil-web-city.vercel.app/';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--window-size=900,560'],
  defaultViewport: { width: 900, height: 560 },
});
const page = await browser.newPage();
await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
try { await page.waitForFunction('window.__app && window.__app.ready === true', { timeout: 90000 }); } catch (e) {}
const out = await page.evaluate(async () => {
  const a = window.__app, r = a.renderer;
  const frames = [];
  let forced = false;
  const orig = r.render.bind(r);
  r.render = (s, c) => {
    const before = r.shadowMap.needsUpdate;
    orig(s, c);
    frames.push({ calls: r.info.render.calls, tris: r.info.render.triangles, shadow: !!before });
  };
  await new Promise((res) => setTimeout(res, 7000));
  r.shadowMap.needsUpdate = true;
  await new Promise((res) => setTimeout(res, 6000));
  r.render = orig;
  const colour = frames.filter((f) => !f.shadow);
  const shadow = frames.filter((f) => f.shadow);
  const pick = (arr, k) => (arr.length ? Math.round(arr.reduce((s, f) => s + f[k], 0) / arr.length) : null);
  return { frames: frames.length, colourCalls: pick(colour, 'calls'), shadowCalls: pick(shadow, 'calls'), colourTris: pick(colour, 'tris'), shadowTris: pick(shadow, 'tris') };
});
console.log(JSON.stringify({ url: URL_, ...out }));
await browser.close();
