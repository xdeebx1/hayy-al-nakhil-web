import * as THREE from 'three';
import { createGroundKit, TIME_PRESETS } from '../src/kit.js';
import { createShopfrontStrip } from '../src/shopfront.js';
import { createMastArmSignal } from '../src/signals.js';
import { createLaneMarkings } from '../src/markings.js';
import { createFurnitureRun } from '../src/furniture.js';
import { createBaseClutter } from '../src/clutter.js';
import { createWindowRun } from '../src/windows.js';
import { loadSignTextures } from '../src/textures.js';
import { createPropKit } from '../src/props.js';
import { createPalmRow, loadPalmTextures } from '../src/palm.js';

const params = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.1, 3000);

const q = new URLSearchParams(location.search);
// LA by default: a six-lane boulevard with parking and a centre turn lane, on a 4.2 m sidewalk
const ROAD = Number(q.get('road') || 25), WALK = Number(q.get('walk') || 4.2);
const TEX_HALF = q.get('tex') === 'half';
const TEX_BASE = TEX_HALF ? new URL('../textures_half/', import.meta.url).href : undefined;
// ---------------------------------------------------------- strips
// A city is many strips side by side. The first strip creates the light rig; every later strip is
// handed it, so there is one sun, one sky, one environment map and one exposure across all of them.
const STRIPS = Math.max(1, Number(q.get('strips') || 1));
const STRIP_LEN = Number(q.get('striplen') || 240);
const kits = [];
for (let i = 0; i < STRIPS; i++) {
  const k = createGroundKit({ basePath: TEX_BASE, scene, renderer, length: STRIP_LEN, roadWidth: ROAD, walkWidth: WALK,
    walkIncludesKerb: q.get('kerbinwalk') === '1', lighting: kits[0] ? kits[0].lighting : undefined, textures: kits[0] ? kits[0].textures : undefined, shadowMap: Number(q.get('shadow') || 4096) });
  // everything a strip owns goes into its own group, so moving the group moves the whole block
  k.group.position.z = (i - (STRIPS - 1) / 2) * STRIP_LEN;
  kits.push(k);
}
const kit = kits[0];
const signTex = loadSignTextures();
const palmTex = loadPalmTextures('../textures/');

// placeholder massing material, shared: not part of the kit, plain volumes for shade and scale
const massMat = new THREE.MeshStandardMaterial({ color: 0x9c9488, roughness: 0.92, metalness: 0 });
const massMat2 = new THREE.MeshStandardMaterial({ color: 0x8b8377, roughness: 0.95, metalness: 0 });
const bandMat = new THREE.MeshStandardMaterial({ color: 0xa9a196, roughness: 0.93, metalness: 0 });

const shops = [];        // every strip's shopfront run, for the reflection bake and the lamp levels

for (let si = 0; si < kits.length; si++) {
  const k = kits[si];
  const DZ = STRIP_LEN / 2 - 16;          // dressing stops short of the strip ends, so strips butt cleanly

  // placeholder massing (demo only)
  let seed = 3 + si * 977;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const sd of [-1, 1]) {
    let z = -DZ;
    while (z < DZ) {
      const d = 12 + rnd() * 8, w = 8 + rnd() * 10, h = 8 + rnd() * 13;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), rnd() > 0.5 ? massMat : massMat2);
      b.position.set(sd * (k.lines.walkOuterX + 1.2 + w / 2 + rnd() * 3), h / 2, z + d / 2);
      b.castShadow = true; b.receiveShadow = true;
      k.group.add(b);
      z += d + 2.5 + rnd() * 4;
    }
  }

  // pavement props
  const props = createPropKit(k, { seed: 9 + si, style: 'la' });
  props.scatter({ z0: -DZ + 4, z1: DZ - 4, seed: 7 + si });
  k.group.add(props.group);

  // shopfronts on both sides
  const mine = [];
  for (const side of [-1, 1]) {
    const strip = createShopfrontStrip(k, { side, z0: -DZ, z1: DZ, faceInset: 0, plinthDepth: 1.7, seed: (side > 0 ? 21 : 43) + si * 7, signTextures: signTex });
    k.group.add(strip);
    mine.push(strip);
    shops.push(strip);
  }
  props.wallClutter(mine);

  if (q.get('palms') === '1' || q.get('palms') === 'fan') {
    const fanPalms = q.get('palms') === 'fan';
    const row = createPalmRow(k, { side: 1, z0: -DZ, z1: DZ, spacing: fanPalms ? 13 : 12,
      inset: fanPalms ? 1.15 : 1.5, seed: 5 + si, textures: palmTex, variants: fanPalms ? [2] : [0, 1] });
    k.group.add(row);
  }

  if (q.get('clutter') === '1') {
    for (const side of [-1, 1]) k.group.add(createBaseClutter(k, { side, z0: -DZ, z1: DZ, seed: (side > 0 ? 7 : 19) + si }).group);
  }

  if (q.get('furn') === '1') {
    for (const side of [-1, 1]) k.group.add(createFurnitureRun(k, { side, z0: -DZ + 8, z1: DZ - 8, seed: (side > 0 ? 12 : 31) + si }).group);
  }

  if (q.get('win') === '1') {
    for (const side of [-1, 1]) {
      const faceX = k.lines.walkOuterX + 1.0;
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.0, 6.6, DZ * 2), bandMat);
      band.position.set(side * (faceX + 0.5), 5.2 + 3.3, 0);
      band.castShadow = true; band.receiveShadow = true;
      band.name = 'placeholder-upper';
      k.group.add(band);
      const run = createWindowRun(k, { side, faceX: side * faceX, z0: -DZ, z1: DZ,
        floors: [5.9, 9.7], gap: 2.6, seed: (side > 0 ? 4 : 17) + si });
      k.group.add(run.group);
    }
  }

  if (q.get('lanes') === '1') k.group.add(createLaneMarkings(k, { stops: [18, -62] }));
}


// mast-arm signals at the near intersection, when asked for
const signals = [];
if (q.get('signals') === '1') {
  for (const side of [-1, 1]) {
    const sg = createMastArmSignal(kit, { side, z: 18, armLength: 10.5, streetName: side > 0 ? 'PALM AVE' : 'W 6TH ST' });
    kit.group.add(sg);
    signals.push(sg);
  }
}

// ---------------------------------------------------------- baked street reflection
// A Fresnel reflection is only as good as what it reflects, and the sky-only environment turned every
// pane into a flat blue-grey sheet. Bake a cube map once, from eye height on the pavement in front of a
// shopfront run, one per side, so the east fronts reflect the west side of the street and the sky above
// it and the reverse. One-time cost at load, no per-frame work; the reflection fades with the lamps.
{
  const bakes = new Map();
  for (const side of [-1, 1]) {
    const rt = new THREE.WebGLCubeRenderTarget(128, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cc = new THREE.CubeCamera(0.6, 400, rt);
    cc.position.set(side * 2.2, 1.6, 0);
    scene.add(cc);
    cc.update(renderer, scene);
    scene.remove(cc);
    bakes.set(side, rt);
  }
  for (const strip of shops) {
    const gm = strip.userData.glassMat;
    const rt = bakes.get(strip.userData.side);
    if (gm && rt) { gm.envMap = rt.texture; gm.envMapIntensity = 2.6; gm.needsUpdate = true; }
  }
}

// ---------------------------------------------------------- views
// All camera positions are derived from kit.lines, so they follow the street width and the building
// line instead of sitting inside a wall when the lead's numbers change.
const L = kit.lines;
const FACE = L.walkOuterX;                    // building face, 7.00 m with the lead's kit
const INNER = L.walkInnerX;                   // pavement starts here, behind the kerb
const VIEWS = {
  street: { pos: [2.2, 1.62, 62], target: [-0.4, 1.1, -20], fov: 52 },
  kerb:   { pos: [2.6, 1.05, 26], target: [6.2, 0.25, 12], fov: 46 },
  wide:   { pos: [34, 15, 78], target: [0, 0, 0], fov: 46 },
  top:    { pos: [0.5, 44, 46], target: [0, 0, -6], fov: 42 },
  close:  { pos: [FACE - 2.6, 1.58, 15.5], target: [FACE - 0.2, 0.02, 11.0], fov: 55 },
  close2: { pos: [FACE - 1.1, 1.60, 9.0], target: [FACE - 2.4, 0.06, 14.2], fov: 55 },
  pit:    { pos: [FACE - 1.3, 1.55, 4.0], target: [FACE - 0.9, 0.15, -9.0], fov: 50 },
  shop:   { pos: [FACE - 2.9, 1.62, 22.0], target: [FACE - 0.4, 1.55, 6.0], fov: 55 },
  shop2:  { pos: [FACE - 1.0, 1.62, 26.0], target: [FACE - 0.3, 2.2, 10.0], fov: 50 },
  walk:   { pos: [FACE - 1.45, 1.62, 34.0], target: [FACE - 0.55, 1.42, -12.0], fov: 55 },
  props:  { pos: [FACE - 1.35, 1.45, -6.6], target: [FACE - 0.55, 0.5, -9.9], fov: 62 },
  seam:   { pos: [INNER + 0.7, 1.35, 12.6], target: [FACE, 0.55, 9.2], fov: 55 },
  palms:  { pos: [2.8, 1.62, 30.0], target: [FACE - 0.5, 4.4, -14.0], fov: 58 },
  eye:    { pos: [1.6, 1.70, 34.0], target: [0.2, 1.52, -24.0], fov: 58 },
  shopw:  { pos: [-(FACE - 2.9), 1.62, 22.0], target: [-(FACE - 0.4), 1.45, 6.0], fov: 55 },
  'eye-walk': { pos: [5.15, 1.70, 30.0], target: [4.55, 1.50, -22.0], fov: 58 },
  palm2:  { pos: [4.6, 1.55, 6.0], target: [FACE - 0.4, 6.2, -16.0], fov: 62 },
  win:    { pos: [FACE - 3.2, 1.62, 21.0], target: [FACE + 1.0, 6.4, 12.0], fov: 52 },
  win2:   { pos: [FACE - 1.9, 4.55, 15.6], target: [FACE + 1.0, 6.1, 12.6], fov: 48 },
  awn:    { pos: [FACE - 3.8, 1.62, 18.0], target: [FACE - 0.1, 2.35, 11.0], fov: 46 },
  pave:   { pos: [INNER + 1.5, 1.55, 14.0], target: [INNER + 2.6, 0.05, 6.0], fov: 60 },
  long:   { pos: [2.4, 1.70, STRIP_LEN * 1.30], target: [2.4, 1.55, -STRIP_LEN * 1.30], fov: 55 },
  gully:  { pos: [4.55, 1.62, 9.4], target: [INNER - 0.05, 0.0, 5.0], fov: 55 },
};
function setView(timeName, viewName) {
  const h = TIME_PRESETS[timeName] ?? Number(timeName) ?? 12;
  kit.setTimeOfDay(h);
  const v = VIEWS[viewName] || VIEWS.street;
  camera.fov = v.fov; camera.updateProjectionMatrix();
  camera.position.set(...v.pos);
  camera.lookAt(new THREE.Vector3(...v.target));
  document.getElementById('t').textContent = String(timeName);
  return h;
}
// Confirmation view for the canopy frame: drop to 1.35 m and pitch up so the near canopy is fully in
// shot with its arms and wall plates. Positions come from the recorded awning instances, never guessed.
window.__canopyCam = (which = 0, side = -1) => {
  const st = shops.find((s2) => s2.userData.side === side) || shops[0];
  const list = (st.userData.metalAwnings || []).filter((a) => Math.abs(a.z) < 60);
  if (!list.length) return { error: 'no metal awning' };
  const a = list[which % list.length];
  const out = a.dir;                        // dir points out of the wall, toward the street
  camera.fov = 62; camera.updateProjectionMatrix();
  camera.position.set(a.faceX + out * 2.30, 1.32, a.z + 2.70);
  camera.lookAt(new THREE.Vector3(a.faceX + out * 0.50, 2.92, a.z - 0.10));
  return { z: +a.z.toFixed(2), x: +a.faceX.toFixed(2), dir: a.dir, count: list.length, cam: camera.position.toArray().map((v) => +v.toFixed(2)) };
};
// Same framing for any awning variant, so the torn and striped ones can be checked on the same terms.
window.__awningCam = (variant = 2, which = 0, side = -1) => {
  const st = shops.find((s2) => s2.userData.side === side) || shops[0];
  const list = (st.userData.allAwnings || []).filter((a) => a.variant === variant && a.z > -14 && a.z < 24);
  if (!list.length) return { error: 'no awning variant ' + variant };
  const a = list[which % list.length];
  camera.fov = 58; camera.updateProjectionMatrix();
  camera.position.set(a.faceX + a.dir * 2.05, 1.30, a.z + 2.05);
  camera.lookAt(new THREE.Vector3(a.faceX + a.dir * 0.55, 2.95, a.z - 0.05));
  return { variant, z: +a.z.toFixed(2), count: list.length };
};
window.__strips = shops;
window.__setView = setView;
window.__setHour = (h) => { const s2 = kit.setTimeOfDay(h); for (const st of shops) st.userData.setLampLevel(kit.state.lamps); return { hour: s2.hour, lamps: +kit.state.lamps.toFixed(3), sunEl: +s2.sunEl.toFixed(1) }; };
if (q.get('h')) window.__setHour(Number(q.get('h')));
window.__probeCafe = (side, z, inset, v) => { const g = props.cafeSet(side, z, inset, v); props.group.add(g); return g.position.toArray(); };

// free look / walk
let drag = false, yaw = 0, pitch = 0;
renderer.domElement.addEventListener('pointerdown', e => { drag = true; yaw = 0; pitch = 0; renderer.domElement.setPointerCapture(e.pointerId); });
renderer.domElement.addEventListener('pointerup', e => { drag = false; });
renderer.domElement.addEventListener('pointermove', e => {
  if (!drag) return;
  yaw -= e.movementX * 0.0025; pitch = Math.max(-1.2, Math.min(1.2, pitch - e.movementY * 0.0025));
  camera.quaternion.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
});
const keys = new Set();
addEventListener('keydown', e => {
  keys.add(e.code);
  if (e.key === '1') setView('noon', 'street');
  if (e.key === '2') setView('dusk', 'street');
  if (e.key === '3') setView('night', 'street');
});
addEventListener('keyup', e => keys.delete(e.code));

const clock = new THREE.Clock();
let frames = 0;
function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const speed = keys.has('ShiftLeft') ? 9 : 3.2;
  const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); fwd.y = 0; fwd.normalize();
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion); right.y = 0; right.normalize();
  if (keys.has('KeyW')) camera.position.addScaledVector(fwd, speed * dt);
  if (keys.has('KeyS')) camera.position.addScaledVector(fwd, -speed * dt);
  if (keys.has('KeyA')) camera.position.addScaledVector(right, -speed * dt);
  if (keys.has('KeyD')) camera.position.addScaledVector(right, speed * dt);
  for (const s of shops) s.userData.setLampLevel(kit.state.lamps);
  kit.update(dt, camera);
  renderer.render(scene, camera);
  frames++;
  if (frames === 2) window.__ready = true;
  requestAnimationFrame(loop);
}

addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
});

setView(params.get('t') || 'noon', params.get('cam') || 'street');
loop();

// debug: what is under a screen point, with the ancestor chain, so a stray object can be named
window.__pick = (nx, ny) => {
  const rc = new THREE.Raycaster();
  rc.setFromCamera(new THREE.Vector2(nx, ny), camera);
  return rc.intersectObjects(scene.children, true).slice(0, 3).map((h) => {
    const chain = [];
    let p = h.object;
    for (let i = 0; i < 5 && p; i++) { chain.push(p.name || p.type); p = p.parent; }
    return { chain, d: +h.distance.toFixed(2), pt: h.point.toArray().map((v) => +v.toFixed(2)) };
  });
};
