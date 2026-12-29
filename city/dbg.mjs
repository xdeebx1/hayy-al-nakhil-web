import puppeteer from 'puppeteer-core';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',
 args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--window-size=1600,900'],
 defaultViewport:{width:1600,height:900}});
const p=await b.newPage();
const logs=[];
p.on('console',m=>logs.push(`[${m.type()}] ${m.text()}`.slice(0,400)));
p.on('pageerror',e=>logs.push(`[pageerror] ${String(e.message).slice(0,600)}`));
p.on('requestfailed',r=>logs.push('[reqfail] '+r.url().slice(0,120)));
p.on('response',r=>{ if(r.status()>=400) logs.push('[http'+r.status()+'] '+r.url().slice(0,120)); });
await p.goto('http://127.0.0.1:8092/',{waitUntil:'domcontentloaded',timeout:60000});
await sleep(25000);
const st=await p.evaluate(()=>({ready:window.__app&&window.__app.ready, hasRender:!!(window.__app&&window.__app.render)}));
console.log('STATE', JSON.stringify(st));
console.log('LOGS\n'+logs.join('\n'));
await b.close();
