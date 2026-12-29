// خامة جدار حقيقية بدل اللون المسطح: بياض أسمنتي فيه تفاوت خشونة، بقع، وتلطّخ عمودي
// تحت الأفاريز، مع خريطة نتوء وخريطة خشونة من نفس الضجيج. تُولَّد مرة واحدة وتُشارك.

import * as THREE from 'three';

function rnd(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function valueNoise(size, cells, r) {
  const g = new Float32Array(cells * cells);
  for (let i = 0; i < g.length; i++) g[i] = r();
  const out = new Float32Array(size * size);
  const sc = cells / size;
  const smooth = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fx = x * sc, fy = y * sc;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = smooth(fx - x0), ty = smooth(fy - y0);
      const x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
      const a = g[y0 * cells + x0], b = g[y0 * cells + x1];
      const c = g[y1 * cells + x0], d = g[y1 * cells + x1];
      out[y * size + x] = (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
    }
  }
  return out;
}

export function makeWallTexture({ size = 256, seed = 7 } = {}) {
  const r = rnd(seed);
  const fine = valueNoise(size, 64, r);
  const mid = valueNoise(size, 16, r);
  const big = valueNoise(size, 5, r);

  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g2 = c.getContext('2d');
  const img = g2.createImageData(size, size);
  const rc = document.createElement('canvas');
  rc.width = rc.height = size;
  const r2 = rc.getContext('2d');
  const rimg = r2.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    // تلطّخ عمودي: أغمق تحت الأعلى (الأفريز) وفي الأسفل (القاعدة)
    const vy = y / size;
    const topStain = Math.pow(Math.max(0, 1 - vy / 0.22), 2.0) * 0.10;
    const baseStain = Math.pow(Math.max(0, (vy - 0.80) / 0.20), 1.6) * 0.16;
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const n = fine[y * size + x] * 0.5 + mid[y * size + x] * 0.34 + big[y * size + x] * 0.16;
      // حبيبات الرمل في البياض
      const grain = (r() - 0.5) * 0.05;
      let v = 0.86 + (n - 0.5) * 0.075 + grain - topStain - baseStain;
      // خطوط مطر رأسية خفيفة
      const streak = Math.sin(x * 0.7 + big[y * size + ((x + 37) % size)] * 9) * 0.012;
      v += streak;
      v = Math.max(0.45, Math.min(1.0, v));
      img.data[i] = Math.round(255 * v * 0.99);
      img.data[i + 1] = Math.round(255 * v * 0.975);
      img.data[i + 2] = Math.round(255 * v * 0.94);
      img.data[i + 3] = 255;

      const rough = 0.72 + (mid[y * size + x] - 0.5) * 0.22 + (fine[y * size + x] - 0.5) * 0.10 + topStain * 0.5;
      const rv = Math.round(255 * Math.max(0.45, Math.min(0.99, rough)));
      rimg.data[i] = rv; rimg.data[i + 1] = rv; rimg.data[i + 2] = rv; rimg.data[i + 3] = 255;
    }
  }
  g2.putImageData(img, 0, 0);
  r2.putImageData(rimg, 0, 0);

  // خريطة النتوء من ارتفاع الضجيج
  const nc = document.createElement('canvas');
  nc.width = nc.height = size;
  const n2 = nc.getContext('2d');
  const nimg = n2.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = fine[y * size + ((x + size - 1) % size)] + mid[y * size + ((x + size - 1) % size)] * 0.4;
      const hR = fine[y * size + ((x + 1) % size)] + mid[y * size + ((x + 1) % size)] * 0.4;
      const hU = fine[((y + size - 1) % size) * size + x] + mid[((y + size - 1) % size) * size + x] * 0.4;
      const hD = fine[((y + 1) % size) * size + x] + mid[((y + 1) % size) * size + x] * 0.4;
      const i = (y * size + x) * 4;
      nimg.data[i] = Math.round(128 + (hL - hR) * 90);
      nimg.data[i + 1] = Math.round(128 + (hU - hD) * 90);
      nimg.data[i + 2] = 255;
      nimg.data[i + 3] = 255;
    }
  }
  n2.putImageData(nimg, 0, 0);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.CanvasTexture(nc);
  const roughnessMap = new THREE.CanvasTexture(rc);
  for (const t of [map, normalMap, roughnessMap]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
  }
  return { map, normalMap, roughnessMap };
}
