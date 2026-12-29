// الجيزة والهرم: بصمات حقيقية من الداتا، ثلاث مستويات تفصيل، مشهد واحد.
import * as THREE from 'three';

const root = document.getElementById('cairo-root');
const hud = document.getElementById('cairo-hud');
const setHud = (t) => { if (hud) hud.textContent = t; };

async function geo(path) {
  const r = await fetch(path, { cache: 'no-cache' });
  if (!r.ok) throw new Error(path + ' ' + r.status);
  return r.json();
}
async function fetchChunk(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(url + ' ' + r.status);
  return r.arrayBuffer();
}
function parseChunk(buf) {
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'GEO1') throw new Error('bad chunk magic ' + magic);
  const nV = dv.getUint32(4, true), nI = dv.getUint32(8, true);
  let o = 12;
  const pos = new Float32Array(buf, o, nV * 3); o += nV * 12;
  const nor = new Float32Array(buf, o, nV * 3); o += nV * 12;
  const idx = new Uint32Array(buf, o, nI);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

async function main() {
try {
  const [man, frame] = await Promise.all([geo('./geo/manifest.json'), geo('./geo/frame.json')]);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xcfd8dd);
  scene.fog = new THREE.Fog(0xd2d9dc, 400, 2400);
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.2, 6000);
  camera.rotation.order = 'YXZ';
  // نقطة التوقّف: ركن الهضبة الشمالي الشرقي، ناظر غربًا على خوفو
  camera.position.set(-330, 12, 434);
  let yaw = -Math.PI / 2, pitch = -0.06;
  camera.rotation.set(pitch, yaw, 0);
  const hemi = new THREE.HemisphereLight(0xd8e6ee, 0xc2a878, 1.35);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.5);
  sun.position.set(400, 700, 500);
  scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000),
    new THREE.MeshStandardMaterial({ color: 0xcbb894, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const mats = [0, 1, 2, 3].map((i) => new THREE.MeshStandardMaterial({
    color: [0xd9c8a8, 0xcdbb9a, 0xc2ad8b, 0xb8a17f][i], roughness: 0.95, flatShading: true,
  }));
  const chunkGroups = [];
  const available = man.chunks.filter((c) => c.files && c.files.near);
  for (const c of available) {
   try {
    const g = new THREE.Group();
    const near = parseChunk(await fetchChunk('./geo/' + c.files.near.path));
    const mid = parseChunk(await fetchChunk('./geo/' + c.files.middle.path));
    const far = parseChunk(await fetchChunk('./geo/' + c.files.far.path));
    const mNear = new THREE.Mesh(near, mats[0]);
    const mMid = new THREE.Mesh(mid, mats[1]);
    const mFar = new THREE.Mesh(far, mats[2]);
    g.add(mNear, mMid, mFar);
    g.userData = { near: mNear, mid: mMid, far: mFar, c };
    scene.add(g);
    chunkGroups.push(g);
   } catch (err) { /* شريحة مش موجودة في التسليم — بنكمل */ }
  }

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(1);
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  root.appendChild(renderer.domElement);
  const cv = renderer.domElement;
  cv.style.touchAction = 'none';

  const keys = {};
  let drag = null;
  addEventListener('keydown', (e) => { keys[e.code] = true; });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    yaw -= (e.clientX - drag.x) * 0.003;
    pitch = Math.max(-1.2, Math.min(0.9, pitch - (e.clientY - drag.y) * 0.0026));
    drag = { x: e.clientX, y: e.clientY };
  });
  addEventListener('pointerup', () => { drag = null; });
  addEventListener('resize', () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  });

  let last = performance.now();
  const step = (dt) => {
    const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    const r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    const sp = keys.ShiftLeft ? 60 : 14;
    const s = Math.sin(yaw), co = Math.cos(yaw);
    camera.position.x += (-s * f + co * r) * sp * dt;
    camera.position.z += (-co * f - s * r) * sp * dt;
    camera.rotation.set(pitch, yaw, 0);
  };
  let frames = 0;
  const stopAfter = Number(new URLSearchParams(location.search).get('frames')) || 0;
  const loop = (t) => {
    if (stopAfter && frames >= stopAfter) return;
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (t - last) / 1000 || 0);
    last = t;
    step(dt);
    // LOD بالمسافة لكل شريحة: قريب كامل، متوسط، بعيد سقف فقط
    for (const g of chunkGroups) {
      const c = g.userData;
      const d = Math.hypot(camera.position.x - (c.c.bbox_m[0] + c.c.bbox_m[2]) / 2,
                           camera.position.z - (c.c.bbox_m[1] + c.c.bbox_m[3]) / 2);
      c.near.visible = d < 700;
      c.mid.visible = d >= 700 && d < 1400;
      c.far.visible = d >= 1400;
    }
    renderer.render(scene, camera);
    frames++;
    if (frames === 1) {
      setHud(man.chunks.filter((c) => c.buildings).reduce((a, c) => a + c.buildings, 0) + ' بصمة · ' +
        chunkGroups.length + ' شرائح محمّلة · WASD' + (typeof __COMMIT__ !== 'undefined' ? ' · ' + __COMMIT__ : ''));
    }
  };
  requestAnimationFrame(loop);
  window.__cairo = { scene, camera };
} catch (e) {
  setHud('تعذّر تحميل الجيزة: ' + (e && e.message ? e.message : String(e)));
}
}
main();
