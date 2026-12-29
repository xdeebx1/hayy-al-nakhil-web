import puppeteer from 'puppeteer-core';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',
  args:['--no-sandbox','--disable-dev-shm-usage','--hide-scrollbars','--force-device-scale-factor=1'],
  defaultViewport:{width:2100,height:1700,deviceScaleFactor:1}});
const p=await b.newPage();
p.on('pageerror',e=>console.log('E:',e.message.slice(0,200)));
p.on('requestfailed',r=>console.log('R:',r.url().slice(-40),r.failure()?.errorText));
await p.goto('http://127.0.0.1:8094/plan/',{waitUntil:'networkidle0',timeout:60000});
await sleep(1200);
const info=await p.evaluate(()=>{const w=document.getElementById('mapwrap');const cs=getComputedStyle(w);return {bg:cs.backgroundImage.slice(0,80), w:w.clientWidth, h:w.clientHeight};});
console.log(JSON.stringify(info));
const el=await p.$('#sheet'); const box=await el.boundingBox();
await p.screenshot({path:'/workspace/nakhil/shots/plan.png', clip:{x:Math.max(0,Math.floor(box.x)),y:0,width:Math.ceil(box.width),height:Math.ceil(box.height)}, captureBeyondViewport:true});
await b.close();
