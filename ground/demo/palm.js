import * as THREE from 'three';
import { createPalm, loadPalmTextures } from '../src/palm.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 300);

// sky: vertical gradient, no ground clutter
const c = document.createElement('canvas'); c.width = 8; c.height = 256;
const g2 = c.getContext('2d');
const grd = g2.createLinearGradient(0, 0, 0, 256);
grd.addColorStop(0, '#6f93bd'); grd.addColorStop(0.55, '#a9c0d4'); grd.addColorStop(1, '#d9d3c6');
g2.fillStyle = grd; g2.fillRect(0, 0, 8, 256);
const skyTex = new THREE.CanvasTexture(c); skyTex.colorSpace = THREE.SRGBColorSpace;
scene.background = skyTex;

const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x8d8478, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
sun.position.set(9, 14, 7); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -14; sun.shadow.camera.right = 14;
sun.shadow.camera.top = 14; sun.shadow.camera.bottom = -14;
scene.add(sun);
scene.add(new THREE.HemisphereLight(0xbcd0e6, 0x6b6154, 0.9));

const tex = loadPalmTextures('../textures/');
const palms = [];
const qp = new URLSearchParams(location.search);
const spots = [[0, 0, 6.6], [7.5, 0, 5.9], [-7.0, 0, 7.4]];
spots.forEach(([x, z, h], i) => {
  const variant = Number(qp.get('variant') ?? 0);
  const p = createPalm({ textures: tex, seed: 11 + i * 7, height: variant === 1 ? h + 1.1 : h, variant });
  p.position.set(x, 0, z);
  scene.add(p); palms.push(p);
});

const VIEWS = {
  front: { pos: [0, 4.2, 15.5], target: [0, 5.2, 0], fov: 42 },
  side:  { pos: [15.5, 4.2, 0], target: [0, 5.2, 0], fov: 42 },
  crown: { pos: [2.2, 8.4, 5.2], target: [0, 6.9, 0], fov: 45 },
  close: { pos: [3.0, 2.2, 4.4], target: [0, 3.6, 0], fov: 50 },
};
function setView(name) {
  const v = VIEWS[name] || VIEWS.front;
  const lift = Number(qp.get('variant') ?? 0) === 1 ? 1.3 : 0;
  camera.fov = v.fov; camera.updateProjectionMatrix();
  camera.position.set(v.pos[0], v.pos[1] + lift, v.pos[2] * (lift ? 1.14 : 1));
  camera.lookAt(new THREE.Vector3(v.target[0], v.target[1] + lift, v.target[2]));
}
window.__setView = setView;
setView('front');

let frames = 0;
function loop() {
  requestAnimationFrame(loop);
  for (const p of palms) p.userData.setLOD(camera.position.distanceTo(p.position));
  renderer.render(scene, camera);
  if (++frames === 3) window.__ready = true;
}
loop();
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
