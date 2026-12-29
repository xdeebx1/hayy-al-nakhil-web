import * as THREE from 'three';
import { createGroundKit, TIME_PRESETS } from '../src/kit.js';
import { createShopfrontStrip } from '../src/shopfront.js';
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
const ROAD = Number(q.get('road') || 12), WALK = Number(q.get('walk') || 4);
const kit = createGroundKit({ scene, renderer, length: 240, roadWidth: ROAD, walkWidth: WALK, walkIncludesKerb: q.get('kerbinwalk') === '1' });

// ---------------------------------------------------------- placeholder massing
// Not part of the kit: plain grey volumes so the street has shade and scale.
const massMat = new THREE.MeshStandardMaterial({ color: 0x9c9488, roughness: 0.92, metalness: 0 });
const massMat2 = new THREE.MeshStandardMaterial({ color: 0x8b8377, roughness: 0.95, metalness: 0 });
const mass = new THREE.Group(); mass.name = 'placeholder-mass';
let seed = 3;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
for (const s of [-1, 1]) {
  let z = -110;
  while (z < 110) {
    const d = 12 + rnd() * 8, w = 8 + rnd() * 10, h = 8 + rnd() * 13;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), rnd() > 0.5 ? massMat : massMat2);
    b.position.set(s * (11 + w / 2 + rnd() * 3), h / 2, z + d / 2);
    b.castShadow = true; b.receiveShadow = true;
    mass.add(b);
    z += d + 2.5 + rnd() * 4;
  }
}
scene.add(mass);

// pavement props (street life)
const props = createPropKit(kit, { seed: 9 });
props.scatter({ z0: -95, z1: 95, seed: 7 });
scene.add(props.group);

// shopfront trim on both sides, sitting on the sidewalk outer edge
const shops = [];
const signTex = loadSignTextures();
for (const side of [-1, 1]) {
  const strip = createShopfrontStrip(kit, { side, z0: -104, z1: 104, faceInset: 0, plinthDepth: 1.7, seed: side > 0 ? 21 : 43, signTextures: signTex });
  scene.add(strip);
  shops.push(strip);
}

// date palms: off unless asked for, because the lead owns what stands on the pavement
if (q.get('palms') === '1') {
  const palmTex = loadPalmTextures('../textures/');
  const row = createPalmRow(kit, { side: 1, z0: -104, z1: 104, spacing: 12, inset: 1.5, seed: 5, textures: palmTex });
  scene.add(row);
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
  'eye-walk': { pos: [5.15, 1.70, 30.0], target: [4.55, 1.50, -22.0], fov: 58 },
  palm2:  { pos: [4.6, 1.55, 6.0], target: [FACE - 0.4, 6.2, -16.0], fov: 62 },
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
