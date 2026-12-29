
// نخيل وأعمدة نور وأشياء الشارع

import * as THREE from 'three';



function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function rnd(seed) { let a = seed; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; }



// سعفة نخلة: خريطة طولية (u على طول السعفة، v على عرضها)

export function frondTexture() {

  const W = 512, H = 128, c = canvas(W, H), g = c.getContext('2d');

  g.clearRect(0, 0, W, H);

  const cy = H / 2;

  // الجريدة الوسطى

  g.strokeStyle = '#7d8a4a'; g.lineWidth = 4; g.lineCap = 'round';

  g.beginPath(); g.moveTo(6, cy); g.lineTo(W - 4, cy); g.stroke();

  // الوريقات: خطوط مائلة من الجريدة للخارج، أطول في النص

  const n = 64;

  for (let i = 0; i < n; i++) {

    const t = i / (n - 1);

    const x = 8 + t * (W - 20);

    const env = Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.6; // أطول في النص

    const len = (H * 0.46) * (0.35 + 0.75 * env);

    for (const s of [-1, 1]) {

      const grad = g.createLinearGradient(x, cy, x + 26 * env, cy + s * len);

      grad.addColorStop(0, '#6f7f42');

      grad.addColorStop(0.55, '#5c7a3c');

      grad.addColorStop(1, '#48632f');

      g.strokeStyle = grad;

      g.lineWidth = 2.6 - 1.2 * t;

      g.beginPath();

      g.moveTo(x, cy);

      g.quadraticCurveTo(x + 14 * env, cy + s * len * 0.55, x + 30 * env, cy + s * len);

      g.stroke();

    }

  }

  // أطراف حادة

  const tex = new THREE.CanvasTexture(c);

  tex.colorSpace = THREE.SRGBColorSpace;

  tex.anisotropy = 8;

  return tex;

}



// لحاء النخلة: حلقات وألياف

export function trunkTexture() {

  const W = 256, H = 512, c = canvas(W, H), g = c.getContext('2d');

  const r = rnd(7);

  g.fillStyle = '#9a8a6b'; g.fillRect(0, 0, W, H);

  for (let y = 0; y < H; y += 9) {

    const v = 0.75 + r() * 0.35;

    g.fillStyle = `rgba(${(120 * v) | 0},${(105 * v) | 0},${(80 * v) | 0},1)`;

    g.fillRect(0, y, W, 6);

    g.fillStyle = 'rgba(60,48,34,0.35)';

    g.fillRect(0, y + 6, W, 3);

  }

  // ألياف رأسية

  for (let i = 0; i < 90; i++) {

    g.strokeStyle = `rgba(${60 + r() * 40 | 0},${50 + r() * 35 | 0},${35 + r() * 25 | 0},${0.06 + r() * 0.12})`;

    g.lineWidth = 0.6 + r() * 1.4;

    const x = r() * W;

    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - 0.5) * 14, H); g.stroke();

  }

  const t = new THREE.CanvasTexture(c);

  t.wrapS = t.wrapT = THREE.RepeatWrapping;

  t.colorSpace = THREE.SRGBColorSpace;

  t.anisotropy = 8;

  return t;

}



// سعفة واحدة: شريط منحني بحافة مسننة تحاكي الوريقات

function frondMesh(tex, { len = 3.0, width = 0.62, droop = 1.0, lift = 0.0, seg = 14 }) {

  const pos = [], uvs = [], idx = [];

  for (let i = 0; i <= seg; i++) {

    const t = i / seg;

    const x = len * t;

    const y = lift * Math.sin(t * 1.5) - droop * Math.pow(t, 2.05) * len * 0.5;

    // حافة مسننة: العرض يتبدل كل قطعة

    const teeth = 0.78 + 0.22 * ((i % 2) ? 1 : -1);

    const w = width * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)), 0.4) * (1 - 0.5 * t) * teeth;

    pos.push(x, y + w * 0.12, -w / 2);

    pos.push(x, y + w * 0.12, w / 2);

    uvs.push(t, 0, t, 1);

    if (i < seg) {

      const a = i * 2;

      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);

    }

  }

  const geo = new THREE.BufferGeometry();

  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));

  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));

  geo.setIndex(idx);

  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({

    map: tex, color: 0x8fae5e, side: THREE.DoubleSide, roughness: 0.85, metalness: 0,

  });

  return new THREE.Mesh(geo, mat);

}



export function makePalm(mats, { h = 8.0, lean = 0.10, seed = 1 } = {}) {

  const g = new THREE.Group();

  const r = rnd(seed * 977 + 13);

  const H = h;

  const baseR = 0.26, topR = 0.155;



  // الجذع

  const trunkGeo = new THREE.CylinderGeometry(topR, baseR, H, 14, 8, false);

  const pos = trunkGeo.attributes.position;

  const topShift = lean * H * 0.6;

  for (let i = 0; i < pos.count; i++) {

    const y = pos.getY(i);

    const t = (y + H / 2) / H;

    pos.setX(i, pos.getX(i) + topShift * t * t);

  }

  trunkGeo.computeVertexNormals();

  const trunkTex = mats.trunkTex;

  trunkTex.repeat.set(2, 4);

  const trunk = new THREE.Mesh(trunkGeo, new THREE.MeshStandardMaterial({ map: trunkTex, roughness: 0.95 }));

  trunk.position.y = H / 2;

  trunk.castShadow = true; trunk.receiveShadow = true;

  g.add(trunk);



  const cx = topShift, cy = H;



  // تنورة السعف الميت

  const deadMat = new THREE.MeshStandardMaterial({

    color: 0x6d5b36, roughness: 0.95, side: THREE.DoubleSide,

  });

  for (let i = 0; i < 10; i++) {

    const a = (i / 10) * Math.PI * 2 + r() * 0.3;

    const len = 0.6 + r() * 0.35;

    const geo = new THREE.PlaneGeometry(0.22, len);

    geo.translate(0, -len / 2, 0);

    const m = new THREE.Mesh(geo, deadMat);

    m.position.set(cx, cy - 0.15, 0);

    m.rotation.set(0.35 + r() * 0.25, a, 0);

    m.rotation.order = 'YXZ';

    m.castShadow = true;

    g.add(m);

  }



  // تاج السعف: 3 حلقات

  const rings = [

    { n: 8, len: 2.2, width: 0.55, droop: 0.30, lift: 0.75, tilt: 1.15 },

    { n: 10, len: 3.4, width: 0.72, droop: 0.75, lift: 0.45, tilt: 0.55 },

    { n: 10, len: 4.2, width: 0.80, droop: 1.15, lift: 0.15, tilt: 0.12 },

  ];

  let ri = 0;

  for (const ring of rings) {

    for (let i = 0; i < ring.n; i++) {

      const a = (i / ring.n) * Math.PI * 2 + ri * 0.31 + r() * 0.18;

      const f = frondMesh(mats.frondTex, {

        len: ring.len * (0.85 + r() * 0.3),

        width: ring.width * (0.9 + r() * 0.2),

        droop: ring.droop * (0.85 + r() * 0.3),

        lift: ring.lift,

      });

      f.position.set(cx, cy - 0.05, 0);

      f.rotation.order = 'YXZ';

      f.rotation.y = a;

      f.rotation.z = ring.tilt + (r() - 0.5) * 0.15;

      f.castShadow = true;

      g.add(f);

    }

    ri++;

  }



  // قلب النخلة

  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.20, 10, 8),

    new THREE.MeshStandardMaterial({ color: 0x6b7a3a, roughness: 0.9 }));

  crown.position.set(cx, cy - 0.05, 0);

  crown.castShadow = true;

  g.add(crown);



  return g;

}



export function makeLampPost(mats, h = 5.2) {

  const g = new THREE.Group();

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, h, 10), mats.iron);

  pole.position.y = h / 2; pole.castShadow = true; g.add(pole);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.35, 10), mats.iron);

  base.position.y = 0.18; base.castShadow = true; g.add(base);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.55), mats.iron);

  arm.position.set(0, h - 0.05, 0.26); g.add(arm);

  const head = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.34, 8), mats.iron);

  head.position.set(0, h - 0.22, 0.5); head.castShadow = true; g.add(head);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8),

    new THREE.MeshStandardMaterial({ color: 0xfff0cf, emissive: 0xffd9a0, emissiveIntensity: 0.4, roughness: 0.4 }));

  bulb.position.set(0, h - 0.36, 0.5); g.add(bulb);

  return g;

}



export function makeCrates(mats) {

  const g = new THREE.Group();

  const specs = [[0, 0, 0, 0.6, 0.42, 0.5, 0.1], [0.65, 0, 0.1, 0.55, 0.38, 0.45, -0.2], [0.2, 0.42, 0.02, 0.5, 0.35, 0.42, 0.35]];

  for (const [x, y, z, w, h, d, r] of specs) {

    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.crate);

    m.position.set(x, y + h / 2, z); m.rotation.y = r;

    m.castShadow = true; m.receiveShadow = true;

    g.add(m);

  }

  return g;

}



export function makeBench(mats) {

  const g = new THREE.Group();

  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.09, 0.45), mats.timberWarm);

  seat.position.y = 0.45; seat.castShadow = true; g.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.4, 0.07), mats.timberWarm);

  back.position.set(0, 0.68, -0.19); back.castShadow = true; g.add(back);

  for (const s of [-1, 1]) {

    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.45, 0.42), mats.iron);

    leg.position.set(s * 0.72, 0.22, 0); leg.castShadow = true; g.add(leg);

  }

  return g;

}



export function makeChair(mats) {

  const g = new THREE.Group();

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.42), mats.timberWarm);

  seat.position.y = 0.44; seat.castShadow = true; g.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.04), mats.timberWarm);

  back.position.set(0, 0.66, -0.19); back.castShadow = true; g.add(back);

  for (const [x, z] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) {

    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.44, 0.035), mats.timberWarm);

    leg.position.set(x, 0.22, z); g.add(leg);

  }

  return g;

}



// كابلات هوائية بين عمودين

export function makeCables(mats, from, to, sag = 0.9, n = 3) {

  const g = new THREE.Group();

  for (let k = 0; k < n; k++) {

    const pts = [];

    for (let i = 0; i <= 16; i++) {

      const t = i / 16;

      const x = from.x + (to.x - from.x) * t;

      const z = from.z + (to.z - from.z) * t;

      const y = from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * sag;

      pts.push(new THREE.Vector3(x, y + k * 0.18, z));

    }

    const geo = new THREE.BufferGeometry().setFromPoints(pts);

    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x2a2622, transparent: true, opacity: 0.85 }));

    g.add(line);

  }

  return g;

}





// نخلة بلِبورد من صور المشروع نفسه (B081–B083) — ثلاث لوحات متقاطعة

export function makeBillboardPalm(tex, { h = 9.0, seed = 1 } = {}) {

  const g = new THREE.Group();

  const r = rnd(seed * 131 + 7);

  // الصورة 2:1 والنخلة داخلها بعرض ~0.59 من الطول، فاللوح لازم يكون 2h عشان تطلع بنسبها
  const w = h * 2.0;

  const mat = new THREE.MeshStandardMaterial({

    map: tex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide,

    roughness: 0.92, metalness: 0.0, envMapIntensity: 0.75,

  });

  const planes = 2;

  for (let i = 0; i < planes; i++) {

    const geo = new THREE.PlaneGeometry(w, h);

    const m = new THREE.Mesh(geo, mat);

    m.position.y = h / 2;

    m.rotation.y = (i / planes) * Math.PI + r() * 0.15;

    m.castShadow = true;

    g.add(m);

  }

  return g;

}



// نخلة بلح حقيقية: جذع بحلقات + تاج من ١٦ سعفة مقوّسة تنزل أطرافها
export function makeDatePalm({ h = 8.5, seed = 1, fronds = 17 } = {}) {
  const r = rnd(seed * 7919 + 13);
  const g = new THREE.Group();

  // ---- الجذع: حلقات متراكبة مع ميل خفيف ----
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a6a52, roughness: 0.95, metalness: 0.0 });
  const rings = 16;
  const lean = (r() - 0.5) * 0.14;
  for (let i = 0; i < rings; i++) {
    const t0 = i / rings, t1 = (i + 1) / rings;
    const y0 = h * 0.82 * t0, y1 = h * 0.82 * t1;
    const rad0 = 0.30 - 0.13 * t0, rad1 = 0.30 - 0.13 * t1;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(rad1 * 1.10, rad0, (y1 - y0) * 0.94, 9, 1, true),
      trunkMat
    );
    seg.position.set(lean * y0 * y0 * 0.5, (y0 + y1) / 2, 0);
    seg.castShadow = true; seg.receiveShadow = true;
    g.add(seg);
  }

  // ---- التاج ----
  const crownY = h * 0.82;
  const greenDark = new THREE.Color(0x2f4a22);
  const greenLit = new THREE.Color(0x6d8c3c);
  const frondMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.85, metalness: 0.0, side: THREE.DoubleSide,
  });

  for (let f = 0; f < fronds; f++) {
    const az = (f / fronds) * Math.PI * 2 + r() * 0.16;
    const up = 0.62 + r() * 0.55;                 // ارتفاع بداية السعفة
    const len = 2.5 + r() * 1.1;
    const droop = 1.15 + r() * 0.6;
    const segs = 22;
    const pos = [], col = [], idx = [];
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      // منحنى: يصعد ثم ينزل، مثل قوس النخلة
      const ang = up - droop * t * t;
      const rad = len * t;
      const cx = Math.cos(az) * rad;
      const cz = Math.sin(az) * rad;
      const cy = crownY + Math.sin(ang) * len * 0.55 * t + 0.35 * Math.sin(Math.PI * t);
      // عرض الورقة: أعرض في النص، وتسنين على الحرف
      const wBase = (0.30 + 0.18 * Math.sin(Math.PI * Math.min(1, t * 1.15))) * (1 - t * 0.85);
      const tooth = (s % 2 === 0) ? 1.0 : 0.42;
      const w = Math.max(0.015, wBase * tooth);
      const px = -Math.sin(az) * w, pz = Math.cos(az) * w;
      const c = greenDark.clone().lerp(greenLit, 0.25 + 0.6 * t);
      pos.push(cx - px, cy, cz - pz, cx + px, cy, cz + pz);
      col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      if (s < segs) {
        const a = s * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, frondMat);
    m.castShadow = true;
    g.add(m);
  }

  // ---- عناقيد التمر ----
  for (let k = 0; k < 3; k++) {
    const az = r() * Math.PI * 2;
    const cl = new THREE.Mesh(new THREE.SphereGeometry(0.20, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xa8641f, roughness: 0.8 }));
    cl.position.set(Math.cos(az) * 0.42, crownY - 0.35 - r() * 0.3, Math.sin(az) * 0.42);
    cl.castShadow = true;
    g.add(cl);
  }

  g.userData.datePalm = true;
  return g;
}
