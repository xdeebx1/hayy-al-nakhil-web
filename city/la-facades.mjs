// واجهات مباني المدينة القريبة: خطوط طوابق من الارتفاع المقيس، ونوافذ على كل جدار موجّهة
// للجدار نفسه لا لمحور الشارع، وطابق أرضي مختلف (باب أو واجهة محل)، وإفريز أعلى الجدار.
// كل شيء يُدمج في أربع هندسات بالمواد، فتكلفة الشارع المؤثث بضع نداءات رسم لا مئات.

import * as THREE from 'three';

const D2R = Math.PI / 180;

function boxInto(out, cx, cy, cz, sx, sy, sz, nx, nz, ox, oz) {
  // صندوق محاذى للجدار: (sx عرض على الجدار، sy ارتفاع، sz عمق)، nx/nz اتجاه عمود الجدار
  const tx = -nz, tz = nx;                       // اتجاه على الجدار
  const hx = sx / 2, hy = sy / 2, hz = sz / 2;
  const ax = cx - tx * hx - nx * hz, az = cz - tz * hx - nz * hz;
  const bx = cx + tx * hx - nx * hz, bz = cz + tz * hx - nz * hz;
  const cx2 = cx + tx * hx + nx * hz, cz2 = cz + tz * hx + nz * hz;
  const dx = cx - tx * hx + nx * hz, dz = cz - tz * hx + nz * hz;
  const y0 = cy - hy, y1 = cy + hy;
  const q = (p1, p2, p3, p4) => { out.push(...p1, ...p2, ...p3, ...p1, ...p3, ...p4); };
  // الوجه الخارجي
  q([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]);
  // الجوانب (تكفي للقراءة من زاوية)
  q([bx, y0, bz], [cx2, y0, cz2], [cx2, y1, cz2], [bx, y1, bz]);
  q([cx2, y0, cz2], [dx, y0, dz], [dx, y1, dz], [cx2, y1, cz2]);
  q([dx, y0, dz], [ax, y0, az], [ax, y1, az], [dx, y1, dz]);
  // السطح
  q([ax, y1, az], [bx, y1, bz], [cx2, y1, cz2], [dx, y1, dz]);
}

export function buildFacades({ buildings, spawn, radius = 150, ground = 0 }) {
  const frame = [], glass = [], trim = [], door = [];
  let near = 0, windows = 0, storeys = 0;

  const rndAt = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  for (let bi = 0; bi < buildings.length; bi++) {
    const b = buildings[bi];
    const pts = b.pts;
    if (!pts || pts.length < 3) continue;
    let cx = 0, cz = 0;
    for (const p of pts) { cx += p[0]; cz += p[1]; }
    cx /= pts.length; cz /= pts.length;
    // القرب من أقرب نقطة في البصمة لا من المركز: مبنى كبير مركزه بعيد وجداره على الشارع
    let d = Infinity;
    for (const p2 of pts) d = Math.min(d, Math.hypot(p2[0] - spawn[0], p2[1] - spawn[1]));
    if (d > radius) continue;
    const h = Math.max(2.5, Math.min(b.h, 320));
    if (h < 3) continue;
    near++;

    const base = (Number.isFinite(b.elev) ? b.elev : ground) - 0.2;
    const area = Math.abs(pts.reduce((a, p, i) => {
      const q = pts[(i + 1) % pts.length];
      return a + p[0] * q[1] - q[0] * p[1];
    }, 0)) / 2;
    const commercial = h > 11 || area > 900;
    const storeyH = commercial ? 3.9 : 3.3;
    const groundH = commercial ? 4.3 : 3.0;
    const floors = Math.max(0, Math.floor((h - groundH) / storeyH));
    storeys += floors;

    // الجدار الأمامي: الأقرب إلى نقطة الوقوف
    let frontI = 0, frontD = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q2 = pts[(i + 1) % pts.length];
      const mx = (p[0] + q2[0]) / 2, mz = (p[1] + q2[1]) / 2;
      const dd = Math.hypot(mx - spawn[0], mz - spawn[1]);
      if (dd < frontD) { frontD = dd; frontI = i; }
    }

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q2 = pts[(i + 1) % pts.length];
      const wx = q2[0] - p[0], wz = q2[1] - p[1];
      const len = Math.hypot(wx, wz);
      if (len < 2.5) continue;
      // عمود الجدار للخارج: بعيداً عن مركز المبنى
      let nx = wz / len, nz = -wx / len;
      const mx = (p[0] + q2[0]) / 2, mz = (p[1] + q2[1]) / 2;
      if ((mx - cx) * nx + (mz - cz) * nz < 0) { nx = -nx; nz = -nz; }
      const isFront = i === frontI;

      // إفريز أعلى الجدار: يكسر الحدّ الحاد مع السماء
      boxInto(trim, mx + nx * 0.06, base + h - 0.18, mz + nz * 0.06, len + 0.1, 0.36, 0.30, nx, nz);
      // إفطار سفلي رفيع
      boxInto(trim, mx + nx * 0.04, base + 0.22, mz + nz * 0.04, len, 0.3, 0.16, nx, nz);

      // شبابيك الطوابق العليا
      const cols = Math.max(0, Math.floor((len - 1.0) / 2.55));
      for (let f = 0; f < floors; f++) {
        const y = base + groundH + f * storeyH + 1.05;
        for (let c = 0; c < cols; c++) {
          const t = (c + 0.5) / cols;
          const wx2 = p[0] + wx * t, wz2 = p[1] + wz * t;
          const ww = 1.05 + rndAt(bi * 31 + f * 7 + c) * 0.25;
          const wh = 1.45 + rndAt(bi * 17 + c) * 0.2;
          // زجاج غائر ٨ سم داخل الجدار
          boxInto(glass, wx2 - nx * 0.09, y, wz2 - nz * 0.09, ww, wh, 0.04, nx, nz);
          // إطار حول الفتحة
          boxInto(frame, wx2 + nx * 0.01, y + wh / 2 + 0.04, wz2 + nz * 0.01, ww + 0.14, 0.08, 0.06, nx, nz);
          boxInto(frame, wx2 + nx * 0.01, y - wh / 2 - 0.04, wz2 + nz * 0.01, ww + 0.14, 0.08, 0.06, nx, nz);
          boxInto(frame, wx2 + nx * 0.01 - (wx / len) * (ww / 2 + 0.04), y, wz2 + nz * 0.01 - (wz / len) * (ww / 2 + 0.04), 0.08, wh, 0.06, nx, nz);
          boxInto(frame, wx2 + nx * 0.01 + (wx / len) * (ww / 2 + 0.04), y, wz2 + nz * 0.01 + (wz / len) * (ww / 2 + 0.04), 0.08, wh, 0.06, nx, nz);
          // عتبة نافذة
          boxInto(trim, wx2 + nx * 0.05, y - wh / 2 - 0.10, wz2 + nz * 0.05, ww + 0.2, 0.07, 0.18, nx, nz);
          windows++;
        }
      }

      // جدران غير أمامية: نافذة أو نافذتان في الطابق الأرضي حتى لا يبقى جدار أملس
      if (!isFront) {
        const y0 = base + (commercial ? 2.1 : 1.55);
        const cols2 = Math.max(1, Math.floor((len - 1.2) / 3.2));
        for (let c = 0; c < cols2; c++) {
          const t = (c + 0.5) / cols2;
          const wx2 = p[0] + wx * t, wz2 = p[1] + wz * t;
          const ww = 1.0 + rndAt(bi * 13 + c) * 0.3, wh = 1.35;
          boxInto(glass, wx2 - nx * 0.09, y0, wz2 - nz * 0.09, ww, wh, 0.04, nx, nz);
          boxInto(frame, wx2 + nx * 0.01, y0 + wh / 2 + 0.04, wz2 + nz * 0.01, ww + 0.14, 0.08, 0.06, nx, nz);
          boxInto(frame, wx2 + nx * 0.01, y0 - wh / 2 - 0.04, wz2 + nz * 0.01, ww + 0.14, 0.08, 0.06, nx, nz);
          boxInto(trim, wx2 + nx * 0.05, y0 - wh / 2 - 0.10, wz2 + nz * 0.05, ww + 0.2, 0.07, 0.18, nx, nz);
          windows++;
        }
      }

      // الطابق الأرضي
      if (isFront) {
        if (commercial) {
          // واجهة محل: زجاج عريض غائر مع رأسية بين الألواح
          const gw = Math.min(len - 1.0, 9.5);
          const gx = mx + nx * -0.06, gz = mz + nz * -0.06;
          boxInto(glass, gx, base + 2.05, gz, gw, 2.5, 0.05, nx, nz);
          for (let k = 1; k < Math.max(2, Math.round(gw / 2.4)); k++) {
            const t = k / Math.max(2, Math.round(gw / 2.4));
            boxInto(frame, mx + wx * (t - 0.5) + nx * 0.02, base + 2.05, mz + wz * (t - 0.5) + nz * 0.02, 0.1, 2.5, 0.09, nx, nz);
          }
          boxInto(trim, mx + nx * 0.03, base + 0.45, mz + nz * 0.03, gw + 0.3, 0.9, 0.14, nx, nz);
          boxInto(trim, mx + nx * 0.03, base + 3.45, mz + nz * 0.03, gw + 0.3, 0.3, 0.16, nx, nz);
        } else {
          // سكني: باب واحد + نافذة أو نافذتان
          const dt = 0.28 + rndAt(bi * 5) * 0.4;
          const dx2 = p[0] + wx * dt, dz2 = p[1] + wz * dt;
          boxInto(door, dx2 - nx * 0.05, base + 1.05, dz2 - nz * 0.05, 1.0, 2.1, 0.06, nx, nz);
          boxInto(frame, dx2 + nx * 0.02, base + 2.18, dz2 + nz * 0.02, 1.2, 0.1, 0.09, nx, nz);
          // نوافذ موزّعة على عرض الجدار الأمامي، مع فراغ عند الباب
          const gw2 = 1.25, gh2 = 1.35;
          const colsF = Math.max(1, Math.floor((len - 1.2) / 3.2));
          for (let c = 0; c < colsF; c++) {
            const t = (c + 0.5) / colsF;
            if (Math.abs(t - dt) < 0.14) continue;
            const wx2 = p[0] + wx * t, wz2 = p[1] + wz * t;
            boxInto(glass, wx2 - nx * 0.09, base + 1.5, wz2 - nz * 0.09, gw2, gh2, 0.04, nx, nz);
            boxInto(frame, wx2 + nx * 0.01, base + 1.5 + gh2 / 2 + 0.04, wz2 + nz * 0.01, gw2 + 0.14, 0.08, 0.06, nx, nz);
            boxInto(frame, wx2 + nx * 0.01, base + 1.5 - gh2 / 2 - 0.04, wz2 + nz * 0.01, gw2 + 0.14, 0.08, 0.06, nx, nz);
            boxInto(trim, wx2 + nx * 0.05, base + 0.78, wz2 + nz * 0.05, gw2 + 0.2, 0.07, 0.18, nx, nz);
            windows++;
          }
        }
      }
    }
  }

  const mk = (arr, mat, name) => {
    if (!arr.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  const group = new THREE.Group();
  group.name = 'city-facades';
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x2b3540, roughness: 0.18, metalness: 0.35, envMapIntensity: 1.1 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 0.72, metalness: 0 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xbdb3a2, roughness: 0.85, metalness: 0 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x4a3f34, roughness: 0.7, metalness: 0 });

  for (const [arr, mat, name] of [[glass, glassMat, 'facade-glass'], [frame, frameMat, 'facade-frame'], [trim, trimMat, 'facade-trim'], [door, doorMat, 'facade-door']]) {
    const m = mk(arr, mat, name);
    if (m) group.add(m);
  }
  group.userData.stats = { near, windows, storeys, drawCalls: group.children.length };
  return group;
}
