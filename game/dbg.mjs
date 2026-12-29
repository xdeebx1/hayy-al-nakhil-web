import puppeteer from 'puppeteer-core';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',
  args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--window-size=1100,700'],defaultViewport:{width:1100,height:700}});
const p=await b.newPage();
p.on('console',m=>console.log('C:',m.type(),m.text().slice(0,240)));
p.on('pageerror',e=>console.log('E:',String(e.message).slice(0,300)));
p.on('requestfailed',r=>console.log('R:',r.url().slice(-50),r.failure()?.errorText));
await p.goto('http://127.0.0.1:8093/',{waitUntil:'domcontentloaded',timeout:60000});
await sleep(12000);
console.log('start visible', await p.evaluate(()=>{const s=document.getElementById('start');return s? !s.classList.contains('hidden'):null;}));
await b.close();
