import puppeteer from 'puppeteer-core';
const URL_ = process.argv[2];
const W = Number(process.argv[3]||640), H = Number(process.argv[4]||400), WAIT = Number(process.argv[5]||20000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new',
  args: ['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader',`--window-size=${W},${H}`,'--hide-scrollbars'],
  defaultViewport: { width: W, height: H } });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('PAGEERROR ' + String(e.message).slice(0,300)));
page.on('console', (m) => { if (m.type()==='error') console.log('CONSOLE ' + m.text().slice(0,200)); });
await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 45000 });
console.log('loaded');
await sleep(WAIT);
const info = await Promise.race([
  page.evaluate(() => ({ hud: (document.getElementById('la-hud')||{}).textContent, gpu: window.__gpu, tris: window.__roadTris })),
  sleep(8000).then(() => ({ timeout: true })),
]);
console.log('INFO ' + JSON.stringify(info));
await browser.close();
