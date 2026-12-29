import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeVehicle } from './src/vehicle.js';

const W = 900, H = 560;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(W, H);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8a8f94);
const camera = new THREE.PerspectiveCamera(38, W / H, 0.1, 200);
const hemi = new THREE.HemisphereLight(0xdfe6ea, 0x6b6157, 1.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2e0, 2.6);
sun.position.set(4, 7, 5);
scene.add(sun);
scene.add(new THREE.GridHelper(12, 12, 0x444444, 0x333333));

new GLTFLoader().load('./assets/models/vehicles/saloon.glb', (gltf) => {
  const v = gltf.scene;
  const bb = new THREE.Box3().setFromObject(v);
  v.position.y -= bb.min.y;
  const paint = new Map();
  v.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material && /\.paint$/i.test(o.material.name || '') && o.material.color) {
      const key = o.material.uuid;
      let m = paint.get(key);
      if (!m) { m = o.material.clone(); m.color.setHex(0x8d1f1f); paint.set(key, m); }
      o.material = m;
    }
  });
  mergeVehicle(v);
  scene.add(v);
  const c = new THREE.Box3().setFromObject(v).getCenter(new THREE.Vector3());
  const s = new THREE.Box3().setFromObject(v).getSize(new THREE.Vector3());
  const r = Math.max(s.x, s.y, s.z);
  camera.position.set(c.x + r * 1.5, c.y + r * 0.55, c.z + r * 1.7);
  camera.lookAt(c);
  let n = 0;
  (function loop() { renderer.render(scene, camera); if (++n < 6) requestAnimationFrame(loop); })();
  window.__carReady = true;
}, undefined, (e) => { document.body.innerHTML = '<pre style="color:#fff">LOAD FAIL ' + e.message + '</pre>'; });
