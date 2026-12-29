import puppeteer from 'puppeteer-core';
const URL_ = process.argv[2];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--window-size=900,560','--hide-scrollbars'],
  defaultViewport: { width: 900, height: 560 } });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + String(e.message).slice(0,300)));
page.on('console', (m) => { if (m.type()==='error') errs.push('console: ' + m.text().slice(0,200)); });
await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 60000 });
await sleep(Number(process.argv[3]||25000));
const info = await page.evaluate(() => ({ hud: (document.getElementById('la-hud')||{}).textContent, gpu: window.__gpu, tris: window.__roadTris, kerb: window.__kerbTris, walk: window.__walkTris, det: window.__detailedEdges }));
console.log(JSON.stringify({ info, errs: errs.slice(0,8) }));
await browser.close();
