import puppeteer from 'puppeteer-core';
const URL_ = process.argv[2];
const OUT = process.argv[3] || '/downloads/still.png';
const W = Number(process.argv[4] || 1280), H = Number(process.argv[5] || 720);
const WAIT = Number(process.argv[6] || 9000);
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
page.on('requestfailed', (r) => errs.push('requestfailed: ' + r.url().slice(-60)));
await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 60000 });
await sleep(WAIT);
await page.screenshot({ path: OUT, timeout: 100000 });
const hud = await page.evaluate(() => {
  const el = document.getElementById('district-hud') || document.getElementById('stats');
  return el ? el.textContent : '';
});
console.log(JSON.stringify({ url: URL_, out: OUT, hud, errors: errs.slice(0, 6) }));
await browser.close();
