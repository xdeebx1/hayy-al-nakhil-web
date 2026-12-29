// مولّد العمارة: بيت حيّ النخيل — جير، طين، خشب، مشربية، رواق
import * as THREE from 'three';

// إزاحة UV لكل بيت — تمنع تكرار نفس نقشة الجير على الجيران
const UVOFF = { x: 0, y: 0, rot: 0 };
export function setUVOffset(x, y, rot = 0) { UVOFF.x = x; UVOFF.y = y; UVOFF.rot = rot; }

function uvShift(u, v) {
  if (UVOFF.rot) return [v + UVOFF.x, u + UVOFF.y];
  return [u + UVOFF.x, v + UVOFF.y];
}

// صندوق بوحدات UV بالمتر (بدل 0..1 لكل وش)
export function plainBox(w, h, d, tile = 2.5) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  // ترتيب أوجه BoxGeometry: +x,-x,+y,-y,+z,-z وكل وش 4 رؤوس
  const dims = [
    [d, h], [d, h],   // +x, -x
    [w, d], [w, d],   // +y, -y
    [w, h], [w, h],   // +z, -z
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = dims[f];
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      const [u, v] = uvShift(uv.getX(k) * su / tile, uv.getY(k) * sv / tile);
      uv.setXY(k, u, v);
    }
  }
  uv.needsUpdate = true;
  return g;
}

// صندوق مشطوف الحروف — الشطف يمسك الضوء على الحرف فيقرأ الشكل كمادة حقيقية
function chamferBox(w, h, d, c, tile) {
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const ix = hw - c, iy = hh - c, iz = hd - c;
  const pos = [], nor = [], uvs = [];
  const put = (p, n, ua, va) => {
    const [u, v] = uvShift(
      (p[0] * ua[0] + p[1] * ua[1] + p[2] * ua[2]) / tile,
      (p[0] * va[0] + p[1] * va[1] + p[2] * va[2]) / tile
    );
    pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); uvs.push(u, v);
  };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const quad = (a, b, cc, dd, n, ua, va) => {
    const nn = nrm(crs(sub(b, a), sub(cc, b)));
    if (nn[0] * n[0] + nn[1] * n[1] + nn[2] * n[2] < 0) { const t = b; b = dd; dd = t; }
    put(a, n, ua, va); put(b, n, ua, va); put(cc, n, ua, va);
    put(a, n, ua, va); put(cc, n, ua, va); put(dd, n, ua, va);
  };
  const tri = (a, b, cc, n, ua, va) => {
    const nn = nrm(crs(sub(b, a), sub(cc, b)));
    if (nn[0] * n[0] + nn[1] * n[1] + nn[2] * n[2] < 0) { const t = b; b = cc; cc = t; }
    put(a, n, ua, va); put(b, n, ua, va); put(cc, n, ua, va);
  };
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  const NX = [-1, 0, 0], NY = [0, -1, 0], NZ = [0, 0, -1];

  // الأوجه الستة
  quad([hw, -iy, -iz], [hw, -iy, iz], [hw, iy, iz], [hw, iy, -iz], X, Z, Y);
  quad([-hw, -iy, iz], [-hw, -iy, -iz], [-hw, iy, -iz], [-hw, iy, iz], NX, NZ, Y);
  quad([-ix, hh, iz], [ix, hh, iz], [ix, hh, -iz], [-ix, hh, -iz], Y, X, NZ);
  quad([-ix, -hh, -iz], [ix, -hh, -iz], [ix, -hh, iz], [-ix, -hh, iz], NY, X, Z);
  quad([-ix, -iy, hd], [ix, -iy, hd], [ix, iy, hd], [-ix, iy, hd], Z, X, Y);
  quad([ix, -iy, -hd], [-ix, -iy, -hd], [-ix, iy, -hd], [ix, iy, -hd], NZ, NX, Y);

  // الأضلاع المشطوفة (12)
  const bevel = (a, b, cc, dd, n) => {
    const ua = nrm(sub(cc, dd));
    quad(a, b, cc, dd, n, ua, nrm(crs(ua, n)));
  };
  bevel([hw, iy, -iz], [hw, iy, iz], [ix, hh, iz], [ix, hh, -iz], nrm([1, 1, 0]));
  bevel([-hw, iy, iz], [-hw, iy, -iz], [-ix, hh, -iz], [-ix, hh, iz], nrm([-1, 1, 0]));
  bevel([hw, -iy, iz], [hw, -iy, -iz], [ix, -hh, -iz], [ix, -hh, iz], nrm([1, -1, 0]));
  bevel([-hw, -iy, -iz], [-hw, -iy, iz], [-ix, -hh, iz], [-ix, -hh, -iz], nrm([-1, -1, 0]));
  bevel([hw, -iy, iz], [hw, iy, iz], [ix, iy, hd], [ix, -iy, hd], nrm([1, 0, 1]));
  bevel([-hw, iy, iz], [-hw, -iy, iz], [-ix, -iy, hd], [-ix, iy, hd], nrm([-1, 0, 1]));
  bevel([hw, iy, -iz], [hw, -iy, -iz], [ix, -iy, -hd], [ix, iy, -hd], nrm([1, 0, -1]));
  bevel([-hw, -iy, -iz], [-hw, iy, -iz], [-ix, iy, -hd], [-ix, -iy, -hd], nrm([-1, 0, -1]));
  bevel([-ix, hh, iz], [ix, hh, iz], [ix, iy, hd], [-ix, iy, hd], nrm([0, 1, 1]));
  bevel([ix, hh, -iz], [-ix, hh, -iz], [-ix, iy, -hd], [ix, iy, -hd], nrm([0, 1, -1]));
  bevel([-ix, -hh, iz], [ix, -hh, iz], [ix, -iy, hd], [-ix, -iy, hd], nrm([0, -1, 1]));
  bevel([ix, -hh, -iz], [-ix, -hh, -iz], [-ix, -iy, -hd], [ix, -iy, -hd], nrm([0, -1, -1]));

  // الأركان الثمانية
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    tri([sx * hw, sy * iy, sz * iz], [sx * ix, sy * hh, sz * iz], [sx * ix, sy * iy, sz * hd],
      nrm([sx, sy, sz]), nrm([sz, 0, -sx]), Y);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return g;
}

// الواجهة الافتراضية: صندوق مشطوف. c=0 يعطي صندوقًا حادًا.
export function box(w, h, d, tile = 2.5, c) {
  const cc = c === undefined ? Math.min(0.022, Math.min(w, h, d) * 0.22) : c;
  if (cc < 0.003) return plainBox(w, h, d, tile);
  return chamferBox(w, h, d, cc, tile);
}

function add(parent, geo, mat, x, y, z, ry = 0, cast = true, receive = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.y = ry;
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}

// جدار به فتحات مستطيلة: يبني الجدار من قطع حول الفتحات (عتب، جلسة، دعامات)
export function wallWithOpenings(w, h, openings, depth, mat, tile = 2.5, z = 0) {
  const g = new THREE.Group();
  const sorted = [...openings].sort((a, b) => a.x - b.x);
  let cursor = -w / 2;
  const eps = 1e-4;
  for (const o of sorted) {
    const left = o.x - o.w / 2, right = o.x + o.w / 2;
    if (left > cursor + eps) {
      const pw = left - cursor;
      add(g, box(pw, h, depth, tile), mat, cursor + pw / 2, h / 2, z - depth / 2);
    }
    // تحت الفتحة
    if (o.y > eps) {
      add(g, box(o.w, o.y, depth, tile), mat, o.x, o.y / 2, z - depth / 2);
    }
    // فوق الفتحة
    const top = o.y + o.h;
    if (top < h - eps) {
      const ph = h - top;
      add(g, box(o.w, ph, depth, tile), mat, o.x, top + ph / 2, z - depth / 2);
    }
    cursor = Math.max(cursor, right);
  }
  if (cursor < w / 2 - eps) {
    const pw = w / 2 - cursor;
    add(g, box(pw, h, depth, tile), mat, cursor + pw / 2, h / 2, z - depth / 2);
  }
  return g;
}

// نافذة: تجويف + حلق خشب + ضلفتين + جلسة حجر + عتب
export function windowUnit(mats, w = 1.0, h = 1.35, opt = {}) {
  const g = new THREE.Group();
  const { shutters = true, open = true, mashrabiya = false, frame = 'timber', behind = 'curtain' } = opt;
  const d = 0.46;          // عمق التجويف — الظل جوّه الفتحة هو اللي بيديها حقيقتها
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.03, h - 0.03), mats.glass);
  glass.position.set(0, h / 2, -0.12);
  g.add(glass);
  if (behind === 'curtain') {
    add(g, plainBox(w - 0.05, h - 0.05, 0.02, 1), mats.curtain, 0, h / 2, -d + 0.07, 0, false, false);
  } else {
    add(g, plainBox(w - 0.05, h - 0.05, 0.02, 1), mats.interior, 0, h / 2, -d + 0.07, 0, false, false);
  }
  const fw = 0.10;
  const fm = frame === 'teal' ? mats.teal : frame === 'blue' ? mats.blue : frame === 'white' ? mats.stone : mats.timberWarm;
  const fd = 0.16;
  // الحلق بارز ٣ سم عن سطح الحيط عشان يعمل ظله بنفسه
  add(g, box(w + fw * 2, fw, fd, 1), fm, 0, h + fw / 2, 0.03);
  add(g, box(fw, h + fw, fd, 1), fm, -w / 2 - fw / 2, (h + fw) / 2, 0.03);
  add(g, box(fw, h + fw, fd, 1), fm, w / 2 + fw / 2, (h + fw) / 2, 0.03);
  add(g, box(w, 0.05, 0.07, 1), fm, 0, h * 0.55, -0.11);
  add(g, box(0.04, h, 0.07, 1), fm, 0, h / 2, -0.11);
  if (mashrabiya) {
    const mm = new THREE.MeshStandardMaterial({
      color: 0x7a5535, map: mats.mashrabiya, alphaMap: mats.mashrabiya,
      transparent: true, alphaTest: 0.3, roughness: 0.7, side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mm);
    m.position.set(0, h / 2, -0.20);
    m.castShadow = true;
    g.add(m);
  } else if (shutters) {
    const sw = w / 2;
    const sm = new THREE.MeshStandardMaterial({ map: mats.shutterMap, color: frame === 'teal' ? 0x9fd0c9 : 0xffffff, roughness: 0.7 });
    if (open) {
      add(g, box(sw * 0.95, h * 0.98, 0.05, 1), sm, -w / 2 - sw * 0.46, h / 2, 0.10);
      add(g, box(sw * 0.95, h * 0.98, 0.05, 1), sm, w / 2 + sw * 0.46, h / 2, 0.10);
    } else {
      add(g, box(sw * 0.96, h * 0.98, 0.05, 1), sm, -sw * 0.48, h / 2, 0.07);
      add(g, box(sw * 0.96, h * 0.98, 0.05, 1), sm, sw * 0.48, h / 2, 0.07);
    }
  }
  add(g, box(w + 0.40, 0.10, 0.40, 1), mats.stone, 0, -0.05, 0.09);
  add(g, box(w + 0.46, 0.14, 0.30, 1), mats.stone, 0, h + 0.16, 0.06);
  add(g, box(w + 0.50, 0.04, 0.36, 1), mats.stone, 0, h + 0.24, 0.09);
  return g;
}

// بلكونة بمشربية أو درابزين حديد
export function balcony(mats, w = 3.0, opt = {}) {
  const g = new THREE.Group();
  const { mashrabiya = true, depth = 1.15 } = opt;
  add(g, box(w, 0.14, depth, 2), mats.stone, 0, 0, depth / 2);
  if (mashrabiya) {
    const mm = new THREE.MeshStandardMaterial({
      color: 0x7a5535, map: mats.mashrabiya, alphaMap: mats.mashrabiya,
      transparent: true, alphaTest: 0.4, roughness: 0.75, side: THREE.DoubleSide,
    });
    const H = 1.05;
    const front = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, H), mm);
    front.position.set(0, H / 2 + 0.08, depth - 0.02);
    g.add(front);
    for (const s of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.PlaneGeometry(depth - 0.1, H), mm);
      side.rotation.y = Math.PI / 2;
      side.position.set(s * (w / 2 - 0.02), H / 2 + 0.08, depth / 2);
      g.add(side);
    }
    // إطار خشب
    add(g, box(w, 0.08, 0.1, 1), mats.timberWarm, 0, 1.13, depth - 0.02);
    add(g, box(w, 0.08, 0.1, 1), mats.timberWarm, 0, 0.08, depth - 0.02);
  } else {
    const H = 1.0;
    add(g, box(w, 0.06, 0.06, 1), mats.iron, 0, H, depth - 0.03);
    for (let i = 0; i <= 10; i++) {
      const x = -w / 2 + (w / 10) * i;
      add(g, new THREE.BoxGeometry(0.035, H, 0.035), mats.iron, x, H / 2, depth - 0.03);
    }
  }
  return g;
}

// قوس: جدار ممتد به فتحات قوسية (رواق)
export function arcadeWall(width, height, bays, depth, mat, tile = 2.5) {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(width / 2, 0);
  shape.lineTo(width / 2, height);
  shape.lineTo(-width / 2, height);
  shape.closePath();
  const bayW = width / bays;
  const openW = bayW * 0.62;
  const springH = height * 0.55;
  for (let i = 0; i < bays; i++) {
    const cx = -width / 2 + bayW * (i + 0.5);
    const p = new THREE.Path();
    p.moveTo(cx - openW / 2, 0);
    p.lineTo(cx - openW / 2, springH);
    p.absarc(cx, springH, openW / 2, Math.PI, 0, true);
    p.lineTo(cx + openW / 2, 0);
    p.closePath();
    shape.holes.push(p);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tile, uv.getY(i) / tile);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}


// إضافات حسب النوع
function addDome(g, M, x, y, z, r = 3.2) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: M.stone.map, color: 0xf2ece0, roughness: 0.85 }));
  dome.position.set(x, y, z); dome.castShadow = true; dome.receiveShadow = true; g.add(dome);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.9, 20), mats.stone);
  drum.position.set(x, y - 0.45, z); drum.castShadow = true; g.add(drum);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.1, 8), mats.iron);
  fin.position.set(x, y + r + 0.4, z); g.add(fin);
}

function addMinaret(g, M, x, y, z, h = 20) {
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.75, h, 8), mats.stone);
  shaft.position.set(x, y + h / 2, z); shaft.castShadow = true; g.add(shaft);
  for (const t of [0.62, 0.8]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.22, 8), mats.stone);
    ring.position.set(x, y + h * t, z); ring.castShadow = true; g.add(ring);
  }
  const balcony = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.1, 0.5, 10), mats.stone);
  balcony.position.set(x, y + h * 0.86, z); balcony.castShadow = true; g.add(balcony);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.6, 8), mats.stone);
  cap.position.set(x, y + h + 1.3, z); cap.castShadow = true; g.add(cap);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mats.iron);
  moon.position.set(x, y + h + 2.8, z); g.add(moon);
}

// بيت كامل
export function buildHouse(mats, opt = {}) {
  const {
    w = 9, d = 11, floors = 3, floorH = 3.35, wallMat: wallMatIn = null,
    ground = 'arcade', balcony: hasBalcony = true, seed = 1,
    sign = null, shuttersOpen = true,
  } = opt;
  const rnd = mulberry((seed || 1) * 7919);
  const g = new THREE.Group();
  const baseY = 0.0; // سطح الرصيف — القاعدة تبدأ من الأرض بلا فراغ
  const H = floors * floorH;

  // نسخة مواد خاصة بالبيت: صبغة وحشوة رطوبة وملمس مختلف عن الجيران
  const M = mats.forHouse ? mats.forHouse(seed, 0) : mats;
  setUVOffset(rnd() * 13.7, rnd() * 11.3, rnd() > 0.55 ? 1 : 0);
  let wallMat = wallMatIn;
  if (wallMat) {
    let key = null;
    for (const k in mats) if (mats[k] === wallMat) { key = k; break; }
    if (key && M[key]) wallMat = M[key];
  } else {
    wallMat = M.walls ? M.walls[Math.floor(rnd() * M.walls.length)] : M.wallLime;
  }

  // قاعدة حجرية
  add(g, box(w + 0.24, 0.45, d + 0.24, 1.2), M.stone, 0, baseY + 0.225, 0);
  // شريط رطوبة/اتساخ عند الأرض
  add(g, box(w + 0.06, 0.55, d + 0.06, 1.5), M.grime, 0, baseY + 0.72, 0, 0, false);
  const bodyY = baseY + 0.45;
  const bodyH = H - 0.45;

  // الدور الأرضي: رواق / محل / بيت
  const gh = floorH;
  if (ground === 'arcade') {
    const a = arcadeWall(w - 0.1, gh - 0.35, Math.max(2, Math.round(w / 3.2)), 0.55, wallMat, 1.6);
    a.position.set(0, bodyY + 0.35, d / 2 - 0.55);
    g.add(a);
    // سقف الرواق
    add(g, box(w, 0.35, 1.6, 2), wallMat, 0, bodyY + gh - 0.18, d / 2 - 0.8);
    // بلاط الرواق
    add(g, box(w - 0.2, 0.08, 1.5, 1.5), M.paving, 0, bodyY + 0.04, d / 2 - 0.75, 0, false);
    // كتلة خلف الرواق
    add(g, box(w, gh - 0.35, d - 1.6, 1.6), wallMat, 0, bodyY + (gh - 0.35) / 2, -0.8 + (d - 1.6) / 2 - d / 2 + d / 2 - (d - 1.6) / 2 + 0);
  } else if (ground === 'shop') {
    add(g, box(w, gh, d, 1.6), wallMat, 0, bodyY + gh / 2, 0);
    // فتحة المحل
    const ow = Math.min(3.4, w * 0.55), oh = 2.35;
    add(g, box(ow, oh, 0.5, 1), M.glass, 0, bodyY + oh / 2 + 0.05, d / 2 - 0.25, 0, false);
    add(g, box(ow + 0.3, 0.16, 0.7, 1), M.timberWarm, 0, bodyY + oh + 0.12, d / 2 - 0.25);
    add(g, box(0.16, oh, 0.7, 1), M.timberWarm, -ow / 2 - 0.08, bodyY + oh / 2, d / 2 - 0.25);
    add(g, box(0.16, oh, 0.7, 1), M.timberWarm, ow / 2 + 0.08, bodyY + oh / 2, d / 2 - 0.25);
    // مظلة قماش
    const aw = ow + 1.2;
    const canopy = new THREE.Mesh(new THREE.PlaneGeometry(aw, 1.5, 1, 1), M.canvas);
    canopy.rotation.x = -Math.PI / 2 + 0.28;
    canopy.position.set(0, bodyY + oh + 0.55, d / 2 + 0.35);
    canopy.castShadow = true;
    g.add(canopy);
    if (sign) {
      const sm = new THREE.MeshStandardMaterial({ map: sign, roughness: 0.7 });
      const s = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(w * 0.8, 3.6), Math.min(w * 0.8, 3.6) / 4), sm);
      s.position.set(0, bodyY + oh + 1.35, d / 2 + 0.06);
      g.add(s);
    }
  } else {
    add(g, box(w, gh, d, 1.6), wallMat, 0, bodyY + gh / 2, 0);
    // باب
    add(g, box(1.15, 2.25, 0.16, 1), M.teal, 0, bodyY + 1.12, d / 2 + 0.02);
    add(g, box(1.45, 0.14, 0.3, 1), M.stone, 0, bodyY + 2.3, d / 2 + 0.1);
    add(g, box(1.9, 0.16, 0.5, 1), M.stone, 0, bodyY + 0.08, d / 2 + 0.2);
  }

  // الأدوار العلوية: جدار بفتحات نوافذ
  const upperH = bodyH - gh;
  const nWin = Math.max(2, Math.floor(w / 3.0));
  const winW = 1.0, winH = 1.45;
  const openings = [];
  for (let f = 0; f < floors - 1; f++) {
    for (let i = 0; i < nWin; i++) {
      const x = -w / 2 + (w / nWin) * (i + 0.5);
      const y = f * floorH + floorH * 0.42;
      openings.push({ x, y, w: winW + 0.02, h: winH + 0.02 });
    }
  }
  const panel = wallWithOpenings(w, upperH, openings, 0.5, wallMat, 1.6, 0);
  panel.position.set(0, bodyY + gh, d / 2);
  g.add(panel);
  // جسم البيت خلف الجدار
  add(g, box(w - 0.1, upperH, d - 0.5, 1.6), wallMat, 0, bodyY + gh + upperH / 2, -0.25);

  // النوافذ
  for (let f = 0; f < floors - 1; f++) {
    for (let i = 0; i < nWin; i++) {
      const x = -w / 2 + (w / nWin) * (i + 0.5);
      const y = bodyY + gh + f * floorH + floorH * 0.42;
      const pick = rnd();
      const wu = windowUnit(M, winW, winH, {
        shutters: true, open: pick > 0.5,
        mashrabiya: f === 0 && pick > 0.72,
        frame: pick > 0.66 ? 'teal' : pick > 0.42 ? 'white' : pick > 0.22 ? 'blue' : 'timber',
        behind: pick > 0.35 ? 'curtain' : 'interior',
      });
      wu.position.set(x, y, d / 2 + 0.005);
      g.add(wu);
    }
  }

  // نوافذ الواجهات الجانبية
  for (const sSide of [-1, 1]) {
    const nSide = Math.max(1, Math.floor(d / 3.6));
    const sideOpenings = [];
    for (let f = 0; f < floors - 1; f++) {
      for (let i = 0; i < nSide; i++) {
        const zz = -d / 2 + (d / nSide) * (i + 0.5);
        sideOpenings.push({ x: zz, y: f * floorH + floorH * 0.42, w: winW + 0.02, h: winH + 0.02 });
      }
    }
    const sp = wallWithOpenings(d, upperH, sideOpenings, 0.45, wallMat, 1.6, 0);
    sp.position.set(sSide * (w / 2 + 0.02), bodyY + gh, 0);
    sp.rotation.y = sSide * Math.PI / 2;
    g.add(sp);
    for (let f = 0; f < floors - 1; f++) {
      for (let i = 0; i < nSide; i++) {
        const zz = -d / 2 + (d / nSide) * (i + 0.5);
        const pick = rnd();
        const wu = windowUnit(M, winW * 0.9, winH * 0.92, {
          shutters: true, open: pick > 0.55, mashrabiya: false,
          frame: pick > 0.6 ? 'teal' : pick > 0.3 ? 'white' : 'timber',
          behind: pick > 0.4 ? 'curtain' : 'interior',
        });
        wu.position.set(sSide * (w / 2 + 0.03), bodyY + gh + f * floorH + floorH * 0.42, zz);
        wu.rotation.y = sSide * Math.PI / 2;
        g.add(wu);
      }
    }
  }

  // بلكونة الدور الأول
  if (hasBalcony && floors >= 2) {
    const b = balcony(M, Math.min(w * 0.45, 3.4), { mashrabiya: rnd() > 0.35 });
    b.position.set(0, bodyY + gh + 0.1, d / 2 + 0.02);
    g.add(b);
  }

  // إفريز علوي
  add(g, box(w + 0.52, 0.16, d + 0.52, 1.2), M.stone, 0, bodyY + bodyH + 0.30, 0);
  add(g, box(w + 0.36, 0.12, d + 0.36, 1.2), M.stone, 0, bodyY + bodyH + 0.16, 0);
  // سور السطح
  const ph = 0.95;
  const parY = bodyY + bodyH + 0.28;
  add(g, box(w + 0.3, ph, 0.16, 2), wallMat, 0, parY + ph / 2, d / 2 + 0.07);
  add(g, box(w + 0.3, ph, 0.16, 2), wallMat, 0, parY + ph / 2, -d / 2 - 0.07);
  add(g, box(0.16, ph, d + 0.3, 2), wallMat, w / 2 + 0.07, parY + ph / 2, 0);
  add(g, box(0.16, ph, d + 0.3, 2), wallMat, -w / 2 - 0.07, parY + ph / 2, 0);
  // سطح
  add(g, box(w, 0.1, d, 2), M.stone, 0, bodyY + bodyH + 0.05, 0, 0, false);

  // حياة السطح
  const roofY = bodyY + bodyH + 0.1;
  if (rnd() > 0.25) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 14), M.tealPale);
    t.position.set(w * 0.22, roofY + 0.55, -d * 0.2);
    t.castShadow = true; g.add(t);
  }
  if (rnd() > 0.4) {
    const dsh = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2.6), M.stone);
    dsh.rotation.x = -0.7;
    dsh.position.set(-w * 0.25, roofY + 0.35, -d * 0.15);
    dsh.castShadow = true; g.add(dsh);
  }
  // سلم السطح
  add(g, box(1.5, 1.1, 1.4, 2), wallMat, -w * 0.1, roofY + 0.55, -d * 0.28);

  // تفاصيل حسب النوع
  if (opt.kind === 'mosque') {
    addDome(g, M, 0, roofY + 0.1, -d * 0.1, Math.min(w, d) * 0.26);
    addMinaret(g, M, w * 0.38, roofY - 1.2, d * 0.3, 18 + (seed % 5) * 1.6);
  } else if (opt.kind === 'tower') {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 3.2, 16), M.stone);
    tank.position.set(0, roofY + 1.6, 0); tank.castShadow = true; g.add(tank);
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 6, 6), M.iron);
    for (const [lx, lz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]]) {
      const leg = legs.clone(); leg.position.set(lx, roofY + 0.2, lz); g.add(leg);
    }
  } else if (opt.kind === 'workshop') {
    // سقف جمالوني
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, d * 0.55, w, 3, 1), M.stone);
    roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2;
    roof.position.set(0, roofY + 0.6, 0); roof.castShadow = true; g.add(roof);
  } else if (opt.kind === 'civic') {
    // سارية علم ودرابزين
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 6, 6), M.iron);
    mast.position.set(w * 0.32, roofY + 3, d * 0.3); g.add(mast);
  }

  return g;
}

export function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// دمج قوائم الهندسة (position/normal/uv) في بافر واحد
export function mergeList(list) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let total = 0;
  for (const g of parts) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const uvs = new Float32Array(total * 2);
  let o = 0;
  for (const g of parts) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
    pos.set(p.array, o * 3);
    if (n) nor.set(n.array, o * 3);
    if (u) uvs.set(u.array, o * 2);
    o += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return out;
}

// دمج ميش البيت حسب المادة: ٦٠ نداء رسم للبيت بقوا ١٠–١٢. البيت ساكن، فالدمج آمن.
export function mergeByMaterial(root, keyFn) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const rel = new THREE.Matrix4();
  const buckets = new Map();
  // مفتاح افتراضي: المادة نفسها. للعربيات بنجمّع بالمواصفات، لأن كل جزء بييجي بمادة نسخة لوحده.
  const keyOf = keyFn || ((m) => m.uuid);
  const victims = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    if (Array.isArray(o.material) || !o.material) return;
    if (o.userData && o.userData.noMerge) return;
    const key = keyOf(o.material);
    let b = buckets.get(key);
    if (!b) { b = { mat: o.material, geos: [], cast: false, receive: false }; buckets.set(key, b); }
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(rel.multiplyMatrices(inv, o.matrixWorld));
    b.geos.push(g);
    if (o.castShadow) b.cast = true;
    if (o.receiveShadow) b.receive = true;
    victims.push(o);
  });
  for (const o of victims) { if (o.parent) o.parent.remove(o); }
  const out = new THREE.Group();
  out.name = 'merged';
  for (const b of buckets.values()) {
    if (!b.geos.length) continue;
    const m = new THREE.Mesh(mergeList(b.geos), b.mat);
    m.castShadow = b.cast;
    m.receiveShadow = b.receive;
    out.add(m);
  }
  root.add(out);
  return out;
}
