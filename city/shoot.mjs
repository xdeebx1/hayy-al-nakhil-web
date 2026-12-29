import puppeteer from 'puppeteer-core';
const OUT='/workspace/nakhil/shots';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const browser=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',
  args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--window-size=1600,900','--hide-scrollbars'],
  defaultViewport:{width:1600,height:900}});
const page=await browser.newPage();
const logs=[];
page.on('pageerror',e=>logs.push(`[pageerror] ${String(e.message).slice(0,300)}`));
await page.goto('http://127.0.0.1:8092/',{waitUntil:'domcontentloaded',timeout:60000});
try { await page.waitForFunction('window.__app && window.__app.ready === true',{timeout:80000}); } catch(e){ console.log('NOT READY'); }
await sleep(900);
for (const [v,t] of [['street',12]]) {
  await page.evaluate(([v,t])=>window.__app.render(v,t), [v,t]);
  await sleep(700);
  const tag = t>16 ? 'dusk' : 'noon';
  await page.screenshot({path:`${OUT}/k-${v}-${tag}.png`});
  console.log('shot',v,tag);
}
console.log('LOGS', logs.join(' | '));
await browser.close();
