// حيّ النخيل — مشهد هوية الشارع: مباني على أرض الكيت وتحت ضوء الكيت
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createGroundKit, TIME_PRESETS } from '../../ground/src/kit.js';
import { loadPalmTextures, createPalmRow } from '../../ground/src/palm.js';
import { PALETTE, makeMaterials, mashrabiyaTexture, shutterTexture, signTexture } from './materials.js';
import { buildHouse, box, mulberry } from './buildings.js';
import { makeDatePalm, makeLampPost, makeCrates, makeBench, makeChair, makeCables, frondTexture, trunkTexture } from './props.js';

const app = {};
window.__app = app;

async function init() {
  if (window.__bootSet) window.__bootSet(0.02, 'بيتحمّل الشارع…');
  THREE.DefaultLoadingManager.onProgress = (url, done, total) => {
    if (window.__bootSet) window.__bootSet(Math.min(0.98, 0.05 + 0.93 * (done / Math.max(1, total))));
  };
  await document.fonts.ready;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 3000);

  // ---- الكيت: هو اللي يضبط tone mapping وظلال الضباب، فلازم يتعمل قبل أي حاجة ----
  const kit = createGroundKit({ scene, renderer, length: 150, roadWidth: 7.2, walkWidth: 3.4, basePath: './ground/textures' });
  const ROAD_HALF = kit.lines.halfW;      // 3.6
  const WALK_W = kit.lines.walkWidth;     // 3.4
  const WALK_H = kit.lines.walkTop;       // 0.18

  const loader = new THREE.TextureLoader();
  const mats = makeMaterials(loader);
  mats.mashrabiya = mashrabiyaTexture();
  mats.shutterMap = shutterTexture('#4b3627');
  mats.frondTex = frondTexture();
  mats.trunkTex = trunkTexture();
  mats.crate = new THREE.MeshStandardMaterial({ color: 0x9a7749, roughness: 0.88 });
  mats.canvas = new THREE.MeshStandardMaterial({ color: 0xb84a35, roughness: 0.9, side: THREE.DoubleSide });

  // كل مباني المشهد في مجموعة واحدة، مدوّرة ٩٠ درجة عشان الشارع يمشي على محور الكيت
  let needsRedraw = true;   // لازم قبل أي كلوزر بيستخدمه
  const world = new THREE.Group();
  world.rotation.y = Math.PI / 2;
  scene.add(world);

  const walls = [mats.wallLime, mats.wallChalk, mats.wallCream, mats.wallSand, mats.wallBlue, mats.wallOchre];

  // ---- الصف الشمالي ----
  const north = [
    { w: 10.5, d: 12, floors: 3, wallMat: mats.wallLime, ground: 'arcade', seed: 3 },
    { w: 8.5, d: 11, floors: 4, wallMat: mats.wallCream, ground: 'shop', seed: 7, sign: signTexture('مخبز النخيل', 'خبز بلدي · كل يوم', '#8a3b2c', '#f7ecd6') },
    { w: 9.5, d: 12, floors: 3, wallMat: mats.wallSand, ground: 'house', seed: 11 },
    { w: 7.5, d: 10, floors: 4, wallMat: mats.wallChalk, ground: 'shop', seed: 13, sign: signTexture('قهوة البلد', 'شاي · قهوة تركي', '#2e6e68', '#f4ecdb') },
    { w: 11, d: 13, floors: 3, wallMat: mats.wallBlue, ground: 'arcade', seed: 17 },
    { w: 9, d: 11, floors: 3, wallMat: mats.wallLime, ground: 'house', seed: 19 },
  ];
  let x = -30;
  for (const b of north) {
    const g = buildHouse(mats, b);
    g.position.set(x + b.w / 2, WALK_H, -(ROAD_HALF + WALK_W) - b.d / 2);
    world.add(g);
    x += b.w + 0.6;
  }
  const south = [
    { w: 9, d: 11, floors: 3, wallMat: mats.wallChalk, ground: 'house', seed: 23 },
    { w: 8, d: 10, floors: 2, wallMat: mats.wallSand, ground: 'shop', seed: 29, sign: signTexture('عطارة سيدي', 'أعشاب · توابل', '#3b4a2c', '#f1e8d2') },
    { w: 10, d: 12, floors: 3, wallMat: mats.wallOchre, ground: 'arcade', seed: 31 },
    { w: 9.5, d: 11, floors: 4, wallMat: mats.wallLime, ground: 'house', seed: 37 },
  ];
  x = -22;
  for (const b of south) {
    const g = buildHouse(mats, b);
    g.position.set(x + b.w / 2, WALK_H, (ROAD_HALF + WALK_W) + b.d / 2);
    g.rotation.y = Math.PI;
    world.add(g);
    x += b.w + 0.6;
  }
  // كتل خلفية
  const rnd = mulberry(99);
  for (let i = 0; i < 16; i++) {
    const w = 7 + rnd() * 7, d = 8 + rnd() * 8, f = 2 + Math.floor(rnd() * 3);
    const side = rnd() > 0.5 ? 1 : -1;
    const g = buildHouse(mats, {
      w, d, floors: f, seed: 40 + i,
      wallMat: walls[Math.floor(rnd() * walls.length)],
      ground: i % 3 === 0 ? 'arcade' : 'house',
    });
    g.position.set(-44 + i * 6.5 + rnd() * 3, WALK_H, side * (ROAD_HALF + WALK_W + 14 + rnd() * 26));
    if (side > 0) g.rotation.y = Math.PI;
    world.add(g);
  }

  // ---- كتلة مدينة في البعد ----
  const far = mulberry(777);
  const farMats = [mats.wallSand, mats.wallOchre, mats.wallCream, mats.wallChalk, mats.wallBlue];
  for (let i = 0; i < 80; i++) {
    const ang = (i / 80) * Math.PI * 2 + far() * 0.05;
    const rad = 55 + far() * 100;
    const w = 7 + far() * 12, d = 7 + far() * 12, hh = 7 + far() * 16;
    const px = Math.cos(ang) * rad, pz = Math.sin(ang) * rad * 0.6;
    if (Math.abs(pz) < 20) continue;   // سيب نظر الشارع مفتوح — مفيش كتلة على محور النظر
    const b = new THREE.Mesh(box(w, hh, d, 3), farMats[Math.floor(far() * farMats.length)]);
    b.position.set(px, hh / 2 - 0.4, pz);
    b.rotation.y = far() * Math.PI;
    b.castShadow = true; b.receiveShadow = true;
    world.add(b);
  }

  // ---- سدّ آخر الشارع: كتلة مبانٍ بعيدة بدل ما الطريق يخلص في الفراغ ----
  for (let i = 0; i < 9; i++) {
    const bx = -34 + i * 8.5 + (far() - 0.5) * 3;
    const bh = 9 + far() * 13, bw = 8 + far() * 5, bd = 10 + far() * 6;
    const b = new THREE.Mesh(box(bw, bh, bd, 3), farMats[Math.floor(far() * farMats.length)]);
    b.position.set(bx, bh / 2 - 0.4, -78 - far() * 14);
    b.rotation.y = far() * 0.4 - 0.2;
    b.castShadow = true; b.receiveShadow = true;
    world.add(b);
  }
  const haze = new THREE.Mesh(new THREE.PlaneGeometry(420, 90),
    new THREE.MeshBasicMaterial({ color: 0xcfd8dc, transparent: true, opacity: 0.28, depthWrite: false }));
  haze.position.set(0, 26, -170);
  scene.add(haze);

  // ---- نخيل على الرصيف، بعيد عن حُفر الشجر اللي عملها الكيت ----
  const palms = [];
  // نخيل البلد الجاهز من كيت الأرض: صف على كل رصيف، ١٢ م، بعيد عن واجهات المحلات
  const palmTex = loadPalmTextures('./ground/textures/');
  let pseed = 11;
  for (const side of [-1, 1]) {
    const row = createPalmRow(kit, {
      side, z0: -46, z1: 34, spacing: 12, inset: 1.5, seed: pseed++, textures: palmTex,
    });
    scene.add(row);
    palms.push(row);
  }

  // ---- تفاصيل الشارع (شغلي، مش الكيت) ----
  const cr = makeCrates(mats); cr.position.set(3.4, WALK_H, ROAD_HALF + 1.5); world.add(cr);
  const bn = makeBench(mats); bn.position.set(-3.2, WALK_H, -(ROAD_HALF + 1.6)); world.add(bn);
  const ch = makeChair(mats); ch.position.set(6.4, WALK_H, ROAD_HALF + 1.5); ch.rotation.y = -0.5; world.add(ch);

  // ---- عربيات الحزمة الأصلية: كل الـ١٤، مركونة على الرصيف وفي الحارة ----
  const VEHICLES = [
    ['saloon',   -2.55,  -30,  0,          0x8d1f1f],
    ['habba',     2.55,  -22,  Math.PI,    0x2b3a4a],
    ['highland', -2.55,  -14,  0,          0x3a3d40],
    ['dabbab',    2.55,   -6,  Math.PI,    0xc9bda4],
    ['shas',     -2.55,    2,  0,          0x6b6f73],
    ['trail',     2.55,   10,  Math.PI,    0x1d1f22],
    ['desert',   -2.55,   18,  0,          0xb9ae95],
    ['hilux',     2.55,   -2,  Math.PI,    0x4a5a63],
    ['hiace',    -1.75,  -26,  0,          0x5d6167],
    ['cyber',     1.75,  -10,  Math.PI,    0x24272b],
    ['truck',    -1.75,   14,  0,          0xd8d3c8],
    ['tanker',    1.75,  -38,  Math.PI,    0x3f4a52],
    ['moto',     -3.05,   -6,  0,          0x7a2a24],
    ['cycle',     3.05,  -34,  Math.PI,    0x2f4a35],
  ];
  app.vehicles = [];
  // العربيات ٩ ميجا — بتحمّل بعد ما الشارع يظهر، مش قبله
  const loadVehicles = () => { for (const [name, vx, vz, ry, tint] of VEHICLES) {
    new GLTFLoader().load(`./assets/models/vehicles/${name}.glb`, (gltf) => {
      const v = gltf.scene;
      const bb = new THREE.Box3().setFromObject(v);
      v.position.y -= bb.min.y;              // العجل على الأرض بالظبط
      v.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        // صبغة الهيكل بس — الزجاج والعجل والأنوار تفضل زي ما هي
        if (o.material && /\.paint$/i.test(o.material.name || '') && o.material.color) {
          o.material = o.material.clone();
          o.material.color.setHex(tint);
        }
      });
      const holder = new THREE.Group();
      holder.add(v);
      holder.position.set(vx, kit.lines.roadY, vz);
      holder.rotation.y = ry;
      scene.add(holder);
      app.vehicles.push(holder);
      if (app.cam) app.cam.dirty = true;
      needsRedraw = true;
    }, undefined, (e) => console.error('VEHICLE FAIL', name, e.message));
  } };
  setTimeout(loadVehicles, 2000);
  // ---- ناس ----
  try {
    const gltf = await new GLTFLoader().loadAsync('./assets/people.glb');
    const src = gltf.scene;
    const cloth = [0x2e3b52, 0x6b6152, 0x8d8477, 0x3f5148];
    let pci = 0;
    src.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const m = o.material;
      if (m && m.map) { m.roughness = 0.85; m.metalness = 0; }
      else o.material = new THREE.MeshStandardMaterial({ color: cloth[pci++ % cloth.length], roughness: 0.85 });
    });
    const bb = new THREE.Box3().setFromObject(src);
    const size = bb.getSize(new THREE.Vector3());
    const k = 1.72 / Math.max(0.001, size.y);
    const spots = [
      [-2.0, ROAD_HALF + 1.9, 0.6], [3.0, ROAD_HALF + 1.4, -1.9], [-6.5, -(ROAD_HALF + 1.6), 2.4],
      [8.0, -(ROAD_HALF + 1.5), 0.4], [12.5, ROAD_HALF + 1.7, 2.9],
    ];
    spots.forEach(([px, pz, ry], i) => {
      const inst = i === 0 ? src : src.clone(true);
      const holder = new THREE.Group();
      holder.add(inst);
      inst.scale.setScalar(k);
      const b2 = new THREE.Box3().setFromObject(inst);
      inst.position.y = -b2.min.y;
      holder.position.set(px, WALK_H, pz);
      holder.rotation.y = ry;
      world.add(holder);
    });
    app.people = true;
  } catch (e) { console.error('PEOPLE FAIL', e.message); app.people = false; }

  // ---- مشاهد ----
  const views = {
    street: { pos: [1.9, 1.70, 32.5], look: [-1.2, 3.4, -14], fov: 45 },
    close:  { pos: [2.4, 1.70, 2], look: [-6.4, 3.4, -6.5], fov: 44 },
    detail: { pos: [1.2, 1.62, -1.5], look: [-6.0, 4.6, -8.0], fov: 36 },
    wide:   { pos: [22, 11, 34], look: [0, 2.0, -6], fov: 46 },
  };
  app.render = (name, time) => {
    const v = views[name] || views.street;
    if (time !== undefined) kit.setTimeOfDay(time);
    camera.fov = v.fov; camera.updateProjectionMatrix();
    camera.position.set(...v.pos);
    camera.lookAt(new THREE.Vector3(...v.look));
    // النخيل بقى هندسة حقيقية — مفيش billboard يتلف حول الكاميرا
    kit.update(1 / 60, camera);
    renderer.render(scene, camera);
  };
  app.palmTest = () => {
    world.visible = false;
    const p = makeDatePalm({ h: 9, seed: 4 });
    scene.add(p);
    camera.fov = 40; camera.updateProjectionMatrix();
    camera.position.set(6.5, 4.2, 7.5);
    camera.lookAt(new THREE.Vector3(0, 6.2, 0));
    kit.update(1 / 60, camera);
    renderer.render(scene, camera);
  };

  // ---- تحكم: WASD + ماوس على الديسكتوب، وعصا + منطقة نظر على الموبايل ----
  const cam = {
    pos: new THREE.Vector3(1.9, 1.70, 32.5),
    yaw: 0, pitch: -0.02,
    keys: {}, look: null, move: null,
  };
  const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;

  addEventListener('keydown', (e) => { cam.keys[e.code] = true; });
  addEventListener('keyup', (e) => { cam.keys[e.code] = false; });

  const cv = renderer.domElement;
  cv.style.touchAction = 'none';
  let dragging = false, lastX = 0, lastY = 0;
  cv.addEventListener('pointerdown', (e) => {
    if (isTouch) return;
    dragging = true; lastX = e.clientX; lastY = e.clientY;
  });
  cv.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    cam.yaw -= (e.clientX - lastX) * 0.0028;
    cam.pitch = Math.max(-1.1, Math.min(0.9, cam.pitch - (e.clientY - lastY) * 0.0024));
    lastX = e.clientX; lastY = e.clientY;
  });
  addEventListener('pointerup', () => { dragging = false; });

  if (isTouch) {
    const stick = document.createElement('div');
    stick.style.cssText = 'position:fixed;left:22px;bottom:22px;width:118px;height:118px;border-radius:59px;' +
      'background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.28);z-index:40;touch-action:none';
    const knob = document.createElement('div');
    knob.style.cssText = 'position:absolute;left:34px;top:34px;width:50px;height:50px;border-radius:25px;' +
      'background:rgba(255,255,255,.34);touch-action:none';
    stick.appendChild(knob); document.body.appendChild(stick);
    let sid = null, sx = 0, sy = 0;
    stick.addEventListener('pointerdown', (e) => { sid = e.pointerId; sx = e.clientX; sy = e.clientY; });
    stick.addEventListener('pointermove', (e) => {
      if (e.pointerId !== sid) return;
      const dx = Math.max(-38, Math.min(38, e.clientX - sx));
      const dy = Math.max(-38, Math.min(38, e.clientY - sy));
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      cam.move = { x: dx / 38, y: dy / 38 };
    });
    const endStick = (e) => { if (e.pointerId === sid) { sid = null; cam.move = null; knob.style.transform = ''; } };
    stick.addEventListener('pointerup', endStick);
    stick.addEventListener('pointercancel', endStick);
    cv.addEventListener('pointerdown', (e) => { cam.look = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
    cv.addEventListener('pointermove', (e) => {
      if (!cam.look || e.pointerId !== cam.look.id) return;
      cam.yaw -= (e.clientX - cam.look.x) * 0.004;
      cam.pitch = Math.max(-1.1, Math.min(0.9, cam.pitch - (e.clientY - cam.look.y) * 0.003));
      cam.look.x = e.clientX; cam.look.y = e.clientY;
    });
    addEventListener('pointerup', () => { cam.look = null; });
  }

  app.controls = true;
  app.cam = cam;
  function tick(dt) {
    const f = (cam.keys.KeyW ? 1 : 0) - (cam.keys.KeyS ? 1 : 0) - (cam.move ? cam.move.y : 0);
    const r = (cam.keys.KeyD ? 1 : 0) - (cam.keys.KeyA ? 1 : 0) + (cam.move ? cam.move.x : 0);
    const sp = (cam.keys.ShiftLeft ? 6.0 : 3.2);
    const sinY = Math.sin(cam.yaw), cosY = Math.cos(cam.yaw);
    let vx = (-sinY * f + cosY * r), vz = (-cosY * f - sinY * r);
    const len = Math.hypot(vx, vz);
    if (len > 1) { vx /= len; vz /= len; }
    cam.pos.x += vx * sp * dt;
    cam.pos.z += vz * sp * dt;
    cam.pos.x = Math.max(-6.4, Math.min(6.4, cam.pos.x));
    cam.pos.z = Math.max(-58, Math.min(52, cam.pos.z));
    cam.pos.y = 1.70;
    const moving = !!(len > 0.001 || cam.look || dragging);
    if (moving) cam.dirty = true;
    camera.position.copy(cam.pos);
    camera.rotation.set(0, 0, 0);
    camera.rotateY(cam.yaw);
    camera.rotateX(cam.pitch);
    // مش بنرسم غير لما الكاميرا تتحرك — صفحة ساكنة مش بتاكل المعالج
    if (cam.dirty || t < warmUntil) {
      cam.dirty = false;
      kit.update(dt, camera);
      renderer.render(scene, camera);
    }
  }
  cam.dirty = true;
  // أول ٦ ثواني بنرسم كل فريم: الخرائط الكبيرة بتوصل متأخرة ولو وقفنا بدري تفضل سودة
  let warmUntil = performance.now() + 6000;
  THREE.DefaultLoadingManager.onLoad = () => { cam.dirty = true; };
  // إعادة رسم مستقلة عن rAF: التاب في الخلفية مش بيشغّل rAF، فاللقطة كانت بتفضل قديمة
  const renderNow = () => { if (!app.ready) return; kit.update(1 / 60, camera); renderer.render(scene, camera); needsRedraw = false; };
  // المؤقّت بيرسم بس لما يكون فيه سبب — مش كل ثانية، وإلا الصفحة بتفضل مشغولة على أي جهاز ضعيف
  setInterval(() => { if (app.ready && needsRedraw) renderNow(); }, 500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { needsRedraw = true; renderNow(); } });
  THREE.DefaultLoadingManager.onLoad = () => { needsRedraw = true; };
  let last = performance.now();
  (function loop(t) {
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    if (app.ready) tick(dt);
    requestAnimationFrame(loop);
  })(last);

  app.views = Object.keys(views);
  app.kit = kit;
  app.ready = true;
  if (window.__bootSet) window.__bootSet(1, 'جاهز');
  setTimeout(() => { if (window.__bootDone) window.__bootDone(); }, 250);
  const HOUR = (() => {
    const q = new URLSearchParams(location.search).get('h');
    const v = q === null ? NaN : parseFloat(q);
    return Number.isFinite(v) ? Math.max(0, Math.min(24, v)) : 18.6;
  })();
  kit.setTimeOfDay(HOUR);
  app.hour = HOUR;
  app.render('street');
  window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });
}

init().catch((e) => { console.error('INIT FAIL', e.message, e.stack); });
