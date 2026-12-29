import puppeteer from 'puppeteer-core';
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--window-size=800,500','--hide-scrollbars'],defaultViewport:{width:800,height:500}});
const p=await b.newPage();
p.on('pageerror',e=>console.log('ERR '+String(e.message).slice(0,200)));
p.on('console',m=>{if(m.type()==='error')console.log('CON '+m.text().slice(0,120));});
await p.goto(process.argv[2],{waitUntil:'domcontentloaded',timeout:45000});
await sleep(Number(process.argv[3]||20000));
const i=await Promise.race([p.evaluate(()=>{
  const S=window.__scene, C=window.__camera, hit=[];
  if (S && C && window.THREE_RAY) {
    for (const [nx,ny] of [[0.92,0.2],[0.75,0.35],[0.6,0.1],[0.3,0.3]]) {
      const rc = new window.THREE_RAY.Raycaster();
      rc.setFromCamera(new window.THREE_RAY.Vector2(nx,ny), C);
      const h = rc.intersectObjects(S.children, true).filter(o=>o.object.visible)[0];
      hit.push(h ? { n: h.object.name||'(unnamed)', m: (h.object.material&&h.object.material.name)||'', d: Math.round(h.distance), p: h.point.toArray().map(v=>Math.round(v)) } : null);
    }
  }
  return ({hud:(document.getElementById('la-hud')||{}).textContent,blocks:window.__blocks,res:window.__res,veg:window.__veg,trunk:window.__trunk,strips:window.__strips,info:window.__info,fac:window.__facades,hit}); }),sleep(20000).then(()=>({timeout:true}))]);
console.log(JSON.stringify(i));
await b.close();
