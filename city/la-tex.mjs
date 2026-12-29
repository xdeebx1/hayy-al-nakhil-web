// مواد حقيقية من ambientCG (CC0): ألبيدو + نتوء + خشونة لكل سطح، بدل لون واحد.
// كل مجموعة تُحمَّل مرة وتُشارك، ومقياس التكرار بالأمتار حتى تبقى الحبيبة بمقياسها.

import * as THREE from 'three';

const L = new THREE.TextureLoader();
const cache = new Map();

function one(base, map, srgb) {
  const key = base + '/' + map;
  if (cache.has(key)) return cache.get(key);
  const t = L.load('./la/tex/' + base + '_' + map + '.jpg');
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  cache.set(key, t);
  return t;
}

// group(base, tileM): tileM = طول الضلع الذي تغطيه الخامة بالمتر
export function pbr(base, tileM = 3) {
  const set = {
    map: one(base, 'albedo', true),
    normalMap: one(base, 'normal', false),
    roughnessMap: one(base, 'rough', false),
  };
  return set;
}

export function setTile(set, uvPerMetre, tileM) {
  // uvPerMetre: كم وحدة UV لكل متر في الهندسة (٠٫٢٥ يعني دورة كل ٤ م)
  const r = 1 / (uvPerMetre * tileM);
  for (const t of [set.map, set.normalMap, set.roughnessMap]) t.repeat.set(r, r);
  return set;
}

export function albedo(base) { return one(base, 'albedo', true); }

// بيئة انعكاس من سماء مرسومة: تعطي الزجاج انعكاساً حقيقياً يأخذ لون السماء والأرض
export function skyEnv(renderer) {
  const w = 256, h = 128;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.00, '#5f86b8');
  grad.addColorStop(0.34, '#9dbad6');
  grad.addColorStop(0.49, '#e6e2d6');
  grad.addColorStop(0.52, '#a89a86');
  grad.addColorStop(1.00, '#4a463f');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  // قرص الشمس
  const sx = w * 0.68, sy = h * 0.30;
  const sg = g.createRadialGradient(sx, sy, 0, sx, sy, 26);
  sg.addColorStop(0, 'rgba(255,252,240,1)');
  sg.addColorStop(0.35, 'rgba(255,246,224,0.55)');
  sg.addColorStop(1, 'rgba(255,246,224,0)');
  g.fillStyle = sg;
  g.beginPath(); g.arc(sx, sy, 26, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.SRGBColorSpace;
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromEquirectangular(t);
  pm.dispose();
  return rt.texture;
}
