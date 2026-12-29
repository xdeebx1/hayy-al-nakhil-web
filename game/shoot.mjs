import puppeteer from 'puppeteer-core';
const OUT='/workspace/nakhil/shots';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',
  args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--window-size=1280,720','--hide-scrollbars','--mute-audio'],
  defaultViewport:{width:1280,height:720}});
const p=await b.newPage();
const logs=[];
p.on('console',m=>logs.push(`[${m.type()}] ${m.text()}`.slice(0,200)));
p.on('pageerror',e=>logs.push(`[pageerror] ${String(e.message).slice(0,240)}`));
await p.goto('http://127.0.0.1:8093/',{waitUntil:'domcontentloaded',timeout:60000});
try{await p.waitForSelector('#start:not(.hidden)',{timeout:120000});}catch(e){logs.push('no start');}
await sleep(800);
await p.screenshot({path:`${OUT}/g-01-start.png`});
try{await p.click('#start-btn');}catch(e){logs.push('click '+e.message);}
await sleep(4000);
await p.screenshot({path:`${OUT}/g-02-game.png`});
await p.keyboard.down('KeyW'); await sleep(2500); await p.keyboard.up('KeyW'); await sleep(600);
await p.screenshot({path:`${OUT}/g-03-walk.png`});
const info=await p.evaluate(()=>{const g=window.__game; if(!g) return null;
  g.camera.position.set(-1110+90, 55, 2715+150); g.camera.lookAt(-1110, 6, 2715);
  return {fps:g.fps(),state:g.state};});
await sleep(1500); await p.screenshot({path:`${OUT}/g-04-overview.png`});
console.log('INFO',JSON.stringify(info));
console.log('LOGS',logs.slice(0,10).join(' | '));
await b.close();
