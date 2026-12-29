import puppeteer from 'puppeteer-core';
const URL_ = process.argv[2] || 'https://hayy-al-nakhil-web-city.vercel.app/';
const OUT = process.argv[3] || '/downloads/live-street.png';
const W = Number(process.argv[4] || 1280), H = Number(process.argv[5] || 720);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader',
         '--use-gl=angle', '--use-angle=swiftshader', `--window-size=${W},${H}`, '--hide-scrollbars'],
  defaultViewport: { width: W, height: H },
});
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + String(e.message).slice(0, 200)));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 90000 });
try { await page.waitForFunction('window.__app && window.__app.ready === true', { timeout: 90000 }); }
catch (e) { console.log('NOT READY'); }
await sleep(6000);
const info = await page.evaluate(() => {
  const a = window.__app;
  const st = document.getElementById('stats');
  return {
    frames: a && a.frames, calls: a && a.renderer && a.renderer.info.render.calls,
    tris: a && a.renderer && a.renderer.info.render.triangles,
    stamp: st ? st.textContent : '', errs: (window.__errs || []).length,
    vehicles: a && a.vehicles ? a.vehicles.length : 0,
  };
});
await page.screenshot({ path: OUT });
console.log(JSON.stringify({ url: URL_, out: OUT, ...info, pageErrors: errs.slice(0, 5) }));
await browser.close();
