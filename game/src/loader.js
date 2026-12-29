// تحميل الأصول محليًا (بدون أي CDN) مع نسبة تقدّم
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

const TEX = [
  ['asphalt', './assets/tex/asphalt.jpg'],
  ['paving', './assets/tex/paving.jpg'],
  ['sand', './assets/tex/sand.jpg'],
  ['wall', './assets/tex/wall.jpg'],
  ['wall2', './assets/tex/wall2.jpg'],
];

export async function loadAssets(onProgress = () => {}) {
  const total = TEX.length + 1;
  let done = 0;
  const step = (label) => { done++; onProgress(done / total, label); };

  const texLoader = new THREE.TextureLoader();
  const out = {};
  await Promise.all(TEX.map(([key, url]) => new Promise((resolve, reject) => {
    texLoader.load(url, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      out[key] = t;
      step('نسيج: ' + key);
      resolve();
    }, undefined, (e) => reject(new Error('فشل تحميل ' + url)));
  })));

  const hdr = await new Promise((resolve, reject) => {
    new RGBELoader().load('./assets/hdri/sky.hdr', (t) => {
      t.mapping = THREE.EquirectangularReflectionMapping;
      step('بيئة الإضاءة');
      resolve(t);
    }, undefined, () => reject(new Error('فشل تحميل HDRI')));
  });

  return { textures: out, hdr };
}

export function buildEnvironment(renderer, scene, hdr) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const env = pmrem.fromEquirectangular(hdr).texture;
  scene.environment = env;
  if ('environmentIntensity' in scene) scene.environmentIntensity = 0.7;
  hdr.dispose();
  pmrem.dispose();
  return env;
}
