// حيّ النخيل — مشهد هوية الشارع: مباني على أرض الكيت وتحت ضوء الكيت
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createGroundKit, TIME_PRESETS } from '../../ground/src/kit.js';
import { loadPalmTextures, createPalmRow } from '../../ground/src/palm.js';
import { PALETTE, makeMaterials, mashrabiyaTexture, shutterTexture, signTexture } from './materials.js';
import { buildHouse, box, mulberry, mergeByMaterial, mergeList } from './buildings.js';
import { makeDatePalm, makeLampPost, makeCrates, makeBench, makeChair, makeCables, frondTexture, trunkTexture } from './props.js';

const app = {};
window.__app = app;

// رسالة بالكلام على الشاشة لما المتصفح ما يقدرش يشغّل المشهد
function showFatal(ar, en) {
  try { if (window.__bootDone) window.__bootDone(); } catch (e) {}
  let el = document.getElementById('fatal');
  if (!el) {
    el = document.createElement('div');
    el.id = 'fatal';
    el.dir = 'rtl';
    el.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:9999;display:flex;' +
      'flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:28px;' +
      'text-align:center;background:#14110d;color:#f3ece0;' +
      "font:500 18px/1.7 system-ui,'Segoe UI',Tahoma,sans-serif";
    document.body.appendChild(el);
  }
  el.textContent = '';
  const a = document.createElement('div');
  a.textContent = ar;
  const b = document.createElement('div');
  b.textContent = en;
  b.style.cssText = 'font-size:14px;line-height:1.5;opacity:.7;direction:ltr';
  el.appendChild(a);
  el.appendChild(b);
  app.fatal = ar;
}
window.__showFatal = showFatal;

async function init() {
  if (window.__bootSet) window.__bootSet(0.02, 'بيتحمّل الشارع…');
  THREE.DefaultLoadingManager.onProgress = (url, done, total) => {
    if (window.__bootSet) window.__bootSet(Math.min(0.98, 0.05 + 0.93 * (done / Math.max(1, total))));
  };
  await document.fonts.ready;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    showFatal('المتصفح ده مش قادر يشغّل WebGL، فالمشهد ثلاثي الأبعاد مش هيظهر هنا. افتح اللينك في سفاري أو كروم.',
      'This browser could not start WebGL, so the 3D scene cannot run here.');
    return;
  }
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    showFatal('الرسّام فقد سياق WebGL. اقفل الصفحة وافتحها تاني.',
      'The browser lost the WebGL context. Close the page and open it again.');
  });
  renderer.setPixelRatio(1);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 3000);

  // ---- الكيت: هو اللي يضبط tone mapping وظلال الضباب، فلازم يتعمل قبل أي حاجة ----
  // نص الدقة هي الافتراضي: أول تحميل أخف بكتير. ?tex=full بيرجّع الطقم الكامل.
  const TEXPATH = new URLSearchParams(location.search).get('tex') === 'full'
    ? './ground/textures' : './ground/textures_half';
  const kit = createGroundKit({ scene, renderer, length: 150, roadWidth: 7.2, walkWidth: 3.4, basePath: TEXPATH });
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
    mergeByMaterial(g);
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
    mergeByMaterial(g);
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
    mergeByMaterial(g);
    g.position.set(-44 + i * 6.5 + rnd() * 3, WALK_H, side * (ROAD_HALF + WALK_W + 14 + rnd() * 26));
    if (side > 0) g.rotation.y = Math.PI;
    world.add(g);
  }

  // ---- كتلة مدينة في البعد ----
  const farGroup = new THREE.Group();
  farGroup.name = 'far-city';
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
    b.castShadow = false; b.receiveShadow = true;
    farGroup.add(b);
  }

  // ---- سدّ آخر الشارع: كتلة مبانٍ بعيدة بدل ما الطريق يخلص في الفراغ ----
  for (let i = 0; i < 9; i++) {
    const bx = -34 + i * 8.5 + (far() - 0.5) * 3;
    const bh = 9 + far() * 13, bw = 8 + far() * 5, bd = 10 + far() * 6;
    const b = new THREE.Mesh(box(bw, bh, bd, 3), farMats[Math.floor(far() * farMats.length)]);
    b.position.set(bx, bh / 2 - 0.4, -78 - far() * 14);
    b.rotation.y = far() * 0.4 - 0.2;
    b.castShadow = false; b.receiveShadow = true;
    farGroup.add(b);
  }
  // ٨٩ كتلة بعيدة = ٨٩ نداء رسم. بتندمج في ميش لكل مادة، وبرة خريطة الظل (مش شايفينها أصلًا).
  mergeByMaterial(farGroup);
  farGroup.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  world.add(farGroup);

  const haze = new THREE.Mesh(new THREE.PlaneGeometry(420, 90),
    new THREE.MeshBasicMaterial({ color: 0xcfd8dc, transparent: true, opacity: 0.28, depthWrite: false }));
  haze.position.set(0, 26, -170);
  scene.add(haze);

  // دمج عربية: لون كل جزء في vertex color، و٣ مواد فقط
  const VEH_MATS = {
    body: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.05 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.85 }),
    glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.35 }),
  };
  function mergeColored(list) {
    let total = 0;
    for (const g of list) total += g.attributes.position.count;
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
    let o = 0;
    for (const g of list) {
      const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color;
      pos.set(p.array, o * 3);
      if (n) nor.set(n.array, o * 3);
      if (c) col.set(c.array, o * 3);
      o += p.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return out;
  }
  function mergeVehicle(v) {
    v.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(v.matrixWorld).invert();
    const rel = new THREE.Matrix4();
    const buckets = { body: [], metal: [], glass: [] };
    const white = new THREE.Color(1, 1, 1);
    v.traverse((o) => {
      if (!o.isMesh || Array.isArray(o.material) || !o.material) return;
      const m = o.material;
      const cls = (m.metalness || 0) > 0.55 ? 'metal' : ((m.roughness || 1) < 0.24 ? 'glass' : 'body');
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(rel.multiplyMatrices(inv, o.matrixWorld));
      const n = g.attributes.position.count;
      const arr = new Float32Array(n * 3);
      const c = m.color || white;
      for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      buckets[cls].push(g);
    });
    const kids = v.children.slice();
    for (const k of kids) v.remove(k);
    for (const cls of ['body', 'metal', 'glass']) {
      if (!buckets[cls].length) continue;
      const m = new THREE.Mesh(mergeColored(buckets[cls]), VEH_MATS[cls]);
      m.castShadow = true;
      m.receiveShadow = true;
      v.add(m);
    }
    return v;
  }

  // النخيل: ٧ نخلات × ~٢٥ كارت = مئات نداءات الرسم. بناخد LOD القريب بس وندمجه حسب المادة،
  // والمواد بقت مشتركة بين النخل كله، فالصف بيطلع في ٤ نداءات.
  function mergePalmRow(row) {
    row.updateMatrixWorld(true);
    const buckets = new Map();
    row.children.forEach((palm) => {
      const near = palm.children[0];
      if (!near) return;
      near.updateMatrixWorld(true);
      near.traverse((o) => {
        if (!o.isMesh) return;
        let b = buckets.get(o.material.uuid);
        if (!b) { b = { mat: o.material, geos: [] }; buckets.set(o.material.uuid, b); }
        const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        g.applyMatrix4(o.matrixWorld);
        b.geos.push(g);
      });
    });
    row.clear();
    for (const b of buckets.values()) {
      if (!b.geos.length) continue;
      const m = new THREE.Mesh(mergeList(b.geos), b.mat);
      m.castShadow = true;
      m.receiveShadow = true;
      row.add(m);
    }
    return row;
  }

  // ---- نخيل على الرصيف، بعيد عن حُفر الشجر اللي عملها الكيت ----
  const palms = [];
  // نخيل البلد الجاهز من كيت الأرض: صف على كل رصيف، ١٢ م، بعيد عن واجهات المحلات
  const palmTex = loadPalmTextures(TEXPATH + '/');
  let pseed = 11;
  for (const side of [-1, 1]) {
    const row = createPalmRow(kit, {
      side, z0: -46, z1: 34, spacing: 12, inset: 1.5, seed: pseed++, textures: palmTex,
    });
    mergePalmRow(row);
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
      const paint = new Map();   // صبغة واحدة لكل مادة دهان، عشان الدمج يلقطها في ميش واحد
      v.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true; o.receiveShadow = true;
        // صبغة الهيكل بس — الزجاج والعجل والأنوار تفضل زي ما هي
        if (o.material && /\.paint$/i.test(o.material.name || '') && o.material.color) {
          const key = o.material.uuid;
          let m = paint.get(key);
          if (!m) { m = o.material.clone(); m.color.setHex(tint); paint.set(key, m); }
          o.material = m;
        }
      });
      // العربية بتتحوّل لـ٣ ميش بس: لون كل جزء بيتخبز في vertex color، والتصنيف
      // (بودي / معدن / زجاج) هو اللي بيفضل مادة. الألوان زي ما هي بالظبط، مفيش صبغة جديدة.
      mergeVehicle(v);
      const holder = new THREE.Group();
      holder.add(v);
      holder.position.set(vx, kit.lines.roadY, vz);
      holder.rotation.y = ry;
      scene.add(holder);
      app.vehicles.push(holder);
      app.vehiclesReady = true;
      renderer.shadowMap.needsUpdate = true;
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
  // لمس حقيقي، أو فرض وضع اللمس للتجربة عبر ?touch=1
  const forceTouch = new URLSearchParams(location.search).get('touch') === '1';
  const isTouch = forceTouch || ('ontouchstart' in window) || navigator.maxTouchPoints > 0 ||
    !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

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

  // ---- HUD اللمس: بيتعمل ويظهر من أول فريم، من غير أي تفاعل يفتحه ----
  if (isTouch && !('PointerEvent' in window)) {
    showFatal('المتصفح ده مش بيدعم أحداث اللمس اللي التحكم محتاجها.',
      'This browser does not support the touch events the controls need.');
  }
  if (isTouch) {
    const hud = document.createElement('div');
    hud.id = 'touchhud';
    hud.style.cssText = 'position:fixed;left:0;top:0;right:0;bottom:0;z-index:40;pointer-events:none';
    document.body.appendChild(hud);

    const caption = (txt, top) => {
      const d = document.createElement('div');
      d.textContent = txt;
      d.style.cssText = 'position:absolute;left:0;right:0;' + (top ? 'top:-22px' : 'bottom:-24px') +
        ";text-align:center;font:600 12px/1 system-ui,'Segoe UI',Tahoma,sans-serif;" +
        'color:rgba(255,255,255,.9);text-shadow:0 1px 4px rgba(0,0,0,.85)';
      return d;
    };

    const stick = document.createElement('div');
    stick.style.cssText = 'position:absolute;left:24px;bottom:36px;width:132px;height:132px;border-radius:66px;' +
      'background:rgba(255,255,255,.16);border:2px solid rgba(255,255,255,.52);' +
      'box-shadow:0 4px 20px rgba(0,0,0,.5);touch-action:none;pointer-events:auto';
    const knob = document.createElement('div');
    knob.style.cssText = 'position:absolute;left:33px;top:33px;width:62px;height:62px;border-radius:31px;' +
      'background:rgba(255,255,255,.6);box-shadow:0 2px 10px rgba(0,0,0,.55);touch-action:none';
    stick.appendChild(knob);
    stick.appendChild(caption('حرّك', false));
    hud.appendChild(stick);

    let sid = null, sx = 0, sy = 0;
    stick.addEventListener('pointerdown', (e) => {
      sid = e.pointerId; sx = e.clientX; sy = e.clientY; e.preventDefault();
    });
    stick.addEventListener('pointermove', (e) => {
      if (e.pointerId !== sid) return;
      const dx = Math.max(-42, Math.min(42, e.clientX - sx));
      const dy = Math.max(-42, Math.min(42, e.clientY - sy));
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      cam.move = { x: dx / 42, y: dy / 42 };
    });
    const endStick = (e) => {
      if (e.pointerId !== sid) return;
      sid = null; cam.move = null; knob.style.transform = '';
    };
    stick.addEventListener('pointerup', endStick);
    stick.addEventListener('pointercancel', endStick);

    const look = document.createElement('div');
    look.style.cssText = 'position:absolute;right:24px;bottom:36px;width:132px;height:132px;border-radius:66px;' +
      'background:rgba(255,255,255,.10);border:2px dashed rgba(255,255,255,.5);touch-action:none;' +
      'pointer-events:auto;display:flex;align-items:center;justify-content:center';
    const eye = document.createElement('div');
    eye.textContent = 'بصّ';
    eye.style.cssText = "font:600 13px/1 system-ui,'Segoe UI',Tahoma,sans-serif;color:rgba(255,255,255,.9)";
    look.appendChild(eye);
    look.appendChild(caption('اسحب للنظر', false));
    hud.appendChild(look);

    let lid = null, lx = 0, ly = 0;
    look.addEventListener('pointerdown', (e) => {
      lid = e.pointerId; lx = e.clientX; ly = e.clientY; e.preventDefault();
    });
    look.addEventListener('pointermove', (e) => {
      if (e.pointerId !== lid) return;
      cam.yaw -= (e.clientX - lx) * 0.004;
      cam.pitch = Math.max(-1.1, Math.min(0.9, cam.pitch - (e.clientY - ly) * 0.003));
      lx = e.clientX; ly = e.clientY;
    });
    const endLook = (e) => { if (e.pointerId === lid) lid = null; };
    look.addEventListener('pointerup', endLook);
    look.addEventListener('pointercancel', endLook);

    // السحب على الشاشة نفسها بيبصّ كمان
    cv.addEventListener('pointerdown', (e) => { cam.look = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
    cv.addEventListener('pointermove', (e) => {
      if (!cam.look || e.pointerId !== cam.look.id) return;
      cam.yaw -= (e.clientX - cam.look.x) * 0.004;
      cam.pitch = Math.max(-1.1, Math.min(0.9, cam.pitch - (e.clientY - cam.look.y) * 0.003));
      cam.look.x = e.clientX; cam.look.y = e.clientY;
    });
    addEventListener('pointerup', () => { cam.look = null; });
    app.touchHud = true;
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
    camera.position.copy(cam.pos);
    camera.rotation.set(0, 0, 0);
    camera.rotateY(cam.yaw);
    camera.rotateX(cam.pitch);
  }

  // ---- حلقة رسم مستمرة بميزانية فريم: ٣٠ على الديسكتوب، ٢٠ على الموبايل ----
  // مش بنرسم كل ما rAF ينادي، بنرسم بس لما يعدّي وقت الفريم — الصفحة مش بتتجمّد أبدًا
  const TARGET_FPS = isTouch ? 20 : 30;
  const FRAME_MS = 1000 / TARGET_FPS;
  let last = performance.now();
  let acc = 0;
  app.frames = 0;
  app.paused = false;
  app.pauseAfter = new URLSearchParams(location.search).has('pause') ? 40 : 0;
  app.t0 = performance.now();
  app.fpsTarget = TARGET_FPS;
  (function loop(t) {
    requestAnimationFrame(loop);
    const now = typeof t === 'number' ? t : performance.now();
    // ?pause=1 بيوقف الحلقة بعد ٤٠ فريم — عشان نصور الشاشة على جهاز مشغول
    if (!app.ready || app.paused || (app.pauseAfter && app.frames >= app.pauseAfter)) { last = now; return; }
    acc += now - last;
    last = now;
    if (acc < FRAME_MS) return;
    const step = Math.min(0.05, acc / 1000);
    acc = 0;
    try {
      tick(step);
      kit.update(step, camera);
      renderer.render(scene, camera);
      app.frames++;
    } catch (err) {
      app.frameErrors = (app.frameErrors || 0) + 1;
      if (app.frameErrors === 1) {
        const msg = 'frame error: ' + (err && err.message ? err.message : String(err));
        console.error(msg, err);
        if (window.__rtFail) window.__rtFail(msg);
      }
    }
  })(last);
  // أرقام صغيرة تحت على الشمال: فريم/ثانية، مدة الفريم، نداءات الرسم، المثلثات
  const stats = document.createElement('div');
  stats.id = 'stats';
  stats.style.cssText = 'position:fixed;left:8px;bottom:6px;z-index:45;pointer-events:none;' +
    'font:500 10px/1.35 ui-monospace,monospace;color:rgba(255,255,255,.62);' +
    'text-shadow:0 1px 3px rgba(0,0,0,.9);direction:ltr;white-space:pre';
  document.body.appendChild(stats);
  let sFrames = 0, sT = performance.now();
  setInterval(() => {
    if (!app.ready) return;
    const now = performance.now();
    const fps = ((app.frames - sFrames) / ((now - sT) / 1000));
    sFrames = app.frames;
    sT = now;
    const info = renderer.info.render;
    stats.textContent = fps.toFixed(1) + ' fps  ' + (fps > 0 ? Math.round(1000 / fps) : 0) + ' ms\n' +
      info.calls + ' calls  ' + (info.triangles / 1000).toFixed(0) + 'k tris';
  }, 1000);

  // حارس: لو الفريمات وقفت والتاب مفتوح، الرسالة تظهر على الشاشة مش تسكت
  let lastSeenFrames = -1, stalls = 0;
  setInterval(() => {
    if (!app.ready || document.hidden) { lastSeenFrames = app.frames; stalls = 0; return; }
    if (app.frames === lastSeenFrames) {
      stalls++;
      if (stalls >= 3 && window.__rtFail) {
        window.__rtFail('الرسم اتوقف — ' + app.frames + ' فريم من ' + Math.round((performance.now() - app.t0) / 1000) + ' ثانية' +
          (app.frameErrors ? '، و' + app.frameErrors + ' فريم فشل' : ''));
      }
    } else { stalls = 0; }
    lastSeenFrames = app.frames;
  }, 1000);

  // رجوع من الخلفية: بنرسم فريم فورًا بدل ما نستنى
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { last = performance.now(); acc = FRAME_MS; }
  });

  app.views = Object.keys(views);
  app.kit = kit;
  app.renderer = renderer;
  app.ready = true;
  if (window.__bootSet) window.__bootSet(1, 'جاهز');
  setTimeout(() => { if (window.__bootDone) window.__bootDone(); }, 250);
  const HOUR = (() => {
    const q = new URLSearchParams(location.search).get('h');
    const v = q === null ? NaN : parseFloat(q);
    return Number.isFinite(v) ? Math.max(0, Math.min(24, v)) : 18.6;
  })();
  kit.setTimeOfDay(HOUR);
  if (isTouch) {
    const sh = kit.sun.shadow;
    if (sh.map) { sh.map.dispose(); sh.map = null; }
    sh.mapSize.set(1024, 1024);
  }
  renderer.shadowMap.needsUpdate = true;
  app.hour = HOUR;
  app.render('street');
  window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });
}

init().catch((e) => {
  console.error('INIT FAIL', e.message, e.stack);
  showFatal('حصل خطأ والمشهد ماقدرش يقوم. جرّب تحديث الصفحة.', 'The scene failed to start: ' + e.message);
});
