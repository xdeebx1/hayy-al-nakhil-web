import puppeteer from 'puppeteer-core';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',
 args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--window-size=1400,900'],
 defaultViewport:{width:1400,height:900}});
const p=await b.newPage();
await p.goto('http://127.0.0.1:8092/',{waitUntil:'domcontentloaded',timeout:60000});
try { await p.waitForFunction('window.__app && window.__app.ready === true',{timeout:80000}); } catch(e){ console.log('NOT READY'); }
await sleep(900);
await p.evaluate(()=>window.__app.palmTest());
await sleep(900);
await p.screenshot({path:'/workspace/nakhil/shots/palm-test.png'});
console.log('shot palm');
await b.close();
