import * as THREE from 'three';

// Geometry for the residential kit: primitives with metre-scale UVs, and the repeated fittings a
// house is made of (windows, doors, garage, roof edges, planting, the car in the driveway).
// Everything here returns geometry in a local frame: +X along the street, +Y up, +Z out toward the
// road, origin on the ground at the front of the lot.

const D2R = Math.PI / 180;

// ---------------------------------------------------------------- primitives
/** Box with UVs in metres on every face, so one texture scale serves a 0.1 m sill and a 12 m wall. */
export function boxM(w, h, d, uOff = 0, vOff = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z, four vertices each
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = dims[f];
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, uv.getX(k) * su + uOff, uv.getY(k) * sv + vOff);
    }
  }
  uv.needsUpdate = true;
  return g;
}

/** A quad from four corners (counter-clockwise seen from the front) with UVs in metres. */
export function panel(a, b, c, d, uvScale = 1) {
  const g = new THREE.BufferGeometry();
  const ux = b.clone().sub(a).length(), uy = d.clone().sub(a).length();
  const pos = [a, b, c, d];
  const arr = new Float32Array(12);
  pos.forEach((p, i) => { arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z; });
  g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, ux * uvScale, 0, ux * uvScale, uy * uvScale, 0, uy * uvScale], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeVertexNormals();
  return g;
}

export function cyl(rt, rb, h, seg = 12, open = false) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
  return g;
}

/** Rounded box via an extruded rounded rectangle: a car body, a planter, a door panel. */
export function roundedBoxM(w, h, d, r = 0.06, seg = 3) {
  r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3);
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: seg });
  g.translate(0, 0, -d / 2);
  g.computeVertexNormals();
  return g;
}

/** A wall panel with rectangular holes, extruded to give a real reveal on every opening. */
export function wallPanel(w, h, holes, thickness) {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(w, 0); s.lineTo(w, h); s.lineTo(0, h); s.lineTo(0, 0);
  for (const o of holes) {
    const p = new THREE.Path();
    p.moveTo(o.x0, o.y0);
    p.lineTo(o.x0, o.y1);
    p.lineTo(o.x1, o.y1);
    p.lineTo(o.x1, o.y0);
    p.lineTo(o.x0, o.y0);
    s.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false, curveSegments: 1 });
  g.computeVertexNormals();
  return g;
}

/** A gable triangle (or any 2D face) with metre UVs, extruded to a thickness. */
export function facePanel(points, thickness) {
  const s = new THREE.Shape();
  s.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) s.lineTo(points[i][0], points[i][1]);
  const g = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false });
  g.computeVertexNormals();
  return g;
}

/** A swept profile along +Z: used for kerb-like runs (the front wall cap, the eave moulding). */
export function sweep(profile, length) {
  const s = new THREE.Shape();
  s.moveTo(profile[0][0], profile[0][1]);
  for (let i = 1; i < profile.length; i++) s.lineTo(profile[i][0], profile[i][1]);
  const g = new THREE.ExtrudeGeometry(s, { depth: length, bevelEnabled: false });
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- shared fittings
/** A barrel cap: the shape of a clay ridge or eave tile. One geometry, instanced everywhere. */
export function barrelCap(r = 0.1, len = 0.32, seg = 7) {
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1, false, -Math.PI / 2, Math.PI);
  g.rotateZ(Math.PI / 2);
  g.rotateY(Math.PI / 2);
  return g;
}

/** A clump of hedge: a box with a domed, jittered surface so the silhouette is not a ruled line. */
export function hedgeSegment(h = 1.2, len = 1.0, thick = 0.75, seed = 1, rounded = true) {
  const g = new THREE.BoxGeometry(len, h, thick, 3, 4, 3);
  const p = g.attributes.position;
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const nx = x / (len / 2), nz = z / (thick / 2);
    const edge = Math.max(Math.abs(nx), Math.abs(nz));
    // push the surface in and out a little, more at the edges than the face centres
    const j = (rnd() - 0.5) * 0.06 + (rnd() - 0.5) * 0.04;
    x += nx * j; z += nz * j;
    if (rounded) {
      // round the top: the crown of a clipped hedge
      const ty = (y + h / 2) / h;                       // 0 bottom, 1 top
      const dome = Math.sqrt(Math.max(0, 1 - nx * nx * 0.55)) * Math.sqrt(Math.max(0, 1 - nz * nz * 0.55));
      y = -h / 2 + h * (ty * (0.55 + 0.45 * dome) + (dome - 1) * 0.12 * ty);
    }
    p.setXYZ(i, x, y, z);
  }
  // UVs in metres on all faces
  const uv = g.attributes.uv;
  for (let f = 0; f < 6; f++) {
    const dims = [[thick, h], [thick, h], [len, thick], [len, thick], [len, h], [len, h]][f];
    for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[0], uv.getY(k) * dims[1]); }
  }
  g.computeVertexNormals();
  return g;
}

/** A shrub: a squashed, jittered sphere with metre UVs (a sphere's UVs are already in 0..1). */
export function shrubBlob(r = 0.5, seed = 3, squash = 0.85) {
  const g = new THREE.IcosahedronGeometry(r, 3);
  const p = g.attributes.position;
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (rnd() - 0.5) * 0.10;
    p.setXYZ(i, x * k, y * k * squash, z * k);
  }
  g.computeVertexNormals();
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * r, uv.getY(i) * Math.PI * r);
  return g;
}

/** One leaf card. The card is a plane; foliage is a cloud of them. */
export function leafCard(size = 1) {
  return new THREE.PlaneGeometry(size, size, 1, 1);
}

/** A flower clump card (two crossed cards, so it reads from any angle). */
export function flowerClump(w = 0.55, h = 0.4) {
  const a = new THREE.PlaneGeometry(w, h);
  a.translate(0, h / 2, 0);
  const b = a.clone(); b.rotateY(Math.PI / 2);
  return mergeGeos([a, b]);
}

export function mergeGeos(geos) {
  let vc = 0, ic = 0;
  for (const g of geos) { vc += g.attributes.position.count; ic += g.index ? g.index.count : 0; }
  const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), uv = new Float32Array(vc * 2);
  const idx = new Uint32Array(ic);
  let vo = 0, io = 0;
  for (const g of geos) {
    const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv;
    pos.set(p.array, vo * 3);
    if (n) nor.set(n.array, vo * 3);
    if (t) uv.set(t.array, vo * 2);
    if (g.index) { const gi = g.index.array; for (let k = 0; k < gi.length; k++) idx[io + k] = gi[k] + vo; io += gi.length; }
    vo += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

// ---------------------------------------------------------------- window unit
/**
 * A deep-set window: casing on the wall face, a projecting sill, a sash set back in the reveal,
 * muntins, a glass plane and a dark room behind it. Emits into the batch's merged buckets.
 *
 * `w`/`h` are the rough opening; the casing sits outside it. The wall's own extrusion supplies the
 * reveal (jambs, head, sill bed), which is what makes the opening read as a hole in a wall rather
 * than a picture on it.
 */
export function windowUnit(ctx, world, o) {
  const { addMerge, color } = ctx;
  const { frame, m } = world;                 // m = local matrix placing the window centre on the wall
  const w = o.w, h = o.h;
  const depth = o.depth ?? 0.26;              // wall thickness
  const trimCol = color(o.trim ?? '#e8e4d8');
  const M4 = new THREE.Matrix4();
  const place = (geo, dx, dy, dz, rot) => {
    const lm = new THREE.Matrix4().makeTranslation(dx, dy, dz);
    if (rot) lm.multiply(new THREE.Matrix4().makeRotationZ(rot));
    M4.multiplyMatrices(m, lm);
    addMerge(o.bucket || 'trim', geo, new THREE.Matrix4().multiplyMatrices(frame, M4), trimCol);
  };
  const cw = 0.09;                             // casing width
  // casing: two verticals, a head and a sill, all proud of the wall face by 0.03
  const faceZ = depth / 2 + 0.015;
  place(boxM(cw, h + cw * 2, 0.045), -w / 2 - cw / 2 + 0.005, 0, faceZ);
  place(boxM(cw, h + cw * 2, 0.045), w / 2 + cw / 2 - 0.005, 0, faceZ);
  place(boxM(w + cw * 2, cw, 0.045), 0, h / 2 + cw / 2, faceZ);
  // sill: dressed stone, projects 0.07 and slopes away
  const sill = boxM(w + cw * 2 + 0.1, 0.06, 0.16);
  const sm = new THREE.Matrix4().makeTranslation(0, -h / 2 - 0.03, faceZ + 0.03);
  sm.multiply(new THREE.Matrix4().makeRotationX(3.5 * D2R));
  M4.multiplyMatrices(m, sm);
  addMerge('caststone', sill, new THREE.Matrix4().multiplyMatrices(frame, M4), color(o.sill ?? '#cfc8b8'));
  // sash: a frame 0.05 thick set back 0.11 from the outer face
  const sashZ = depth / 2 - 0.11;
  const sw = 0.05;
  place(boxM(sw, h, 0.045), -w / 2 + sw / 2, 0, sashZ);
  place(boxM(sw, h, 0.045), w / 2 - sw / 2, 0, sashZ);
  place(boxM(w, sw, 0.045), 0, h / 2 - sw / 2, sashZ);
  place(boxM(w, sw, 0.045), 0, -h / 2 + sw / 2, sashZ);
  // double-hung: a meeting rail, two lights per sash
  place(boxM(w - sw * 2, 0.07, 0.05), 0, 0, sashZ + 0.004);
  place(boxM(0.035, h / 2 - 0.1, 0.035), 0, h / 4, sashZ + 0.012);
  place(boxM(0.035, h / 2 - 0.1, 0.035), 0, -h / 4, sashZ + 0.012);
  // glass
  const gm = new THREE.Matrix4().makeTranslation(0, 0, sashZ - 0.03);
  M4.multiplyMatrices(m, gm);
  addMerge('glass', new THREE.PlaneGeometry(w - sw * 2, h - sw * 2), new THREE.Matrix4().multiplyMatrices(frame, M4), color('#ffffff'));
  // the room behind: dark, so the window has depth rather than a mirror
  const rm = new THREE.Matrix4().makeTranslation(0, 0, -depth / 2 - 0.55);
  M4.multiplyMatrices(m, rm);
  addMerge('interior', new THREE.PlaneGeometry(w + 0.3, h + 0.3), new THREE.Matrix4().multiplyMatrices(frame, M4), color('#ffffff'));
}

/** Plantation shutters either side of a window: louvred boards, the commonest front on an LA house. */
export function windowShutters(ctx, world, o) {
  const { addMerge, color } = ctx;
  const { frame, m } = world;
  const col = color(o.colour || '#4a5a48');
  const w = o.w, h = o.h, depth = o.depth ?? 0.26;
  const sw = o.wide ?? w * 0.42;
  const M4 = new THREE.Matrix4();
  for (const s of [-1, 1]) {
    const lm = new THREE.Matrix4().makeTranslation(s * (w / 2 + 0.09 + sw / 2), 0, depth / 2 + 0.045);
    M4.multiplyMatrices(m, lm);
    const world4 = new THREE.Matrix4().multiplyMatrices(frame, M4);
    addMerge('trim', boxM(sw, h + 0.16, 0.035), world4, col);
    // louvres: five slats, tilted, so the shutter is not a flat board
    for (let i = 0; i < 5; i++) {
      const sm = new THREE.Matrix4().makeTranslation(0, -h / 2 + 0.12 + i * (h / 5), 0.028);
      sm.multiply(new THREE.Matrix4().makeRotationX(-18 * D2R));
      addMerge('trim', boxM(sw - 0.08, 0.05, 0.012), new THREE.Matrix4().multiplyMatrices(world4, sm), col);
    }
  }
}

/** A timber window box with flowers under a sill. */
export function windowBox(ctx, world, o) {
  const { addMerge, color } = ctx;
  const { frame, m } = world;
  const M4 = new THREE.Matrix4();
  const w = o.w, depth = o.depth ?? 0.26;
  const lm = new THREE.Matrix4().makeTranslation(0, -o.h / 2 - 0.12, depth / 2 + 0.16);
  M4.multiplyMatrices(m, lm);
  const w4 = new THREE.Matrix4().multiplyMatrices(frame, M4);
  addMerge('trim', boxM(w * 0.9, 0.22, 0.22), w4, color(o.boxColour || '#5d4b38'));
  addMerge('earth', boxM(w * 0.86, 0.04, 0.19), new THREE.Matrix4().multiplyMatrices(w4, new THREE.Matrix4().makeTranslation(0, 0.12, 0)), color('#3a3128'));
}

// ---------------------------------------------------------------- front door
/**
 * A recessed front door: casing, a panelled leaf set back in the reveal, a stone threshold, a
 * lantern on the casing, the house number, and a step down to the path.
 */
export function doorUnit(ctx, world, o) {
  const { addMerge, color } = ctx;
  const { frame, m } = world;
  const w = o.w ?? 1.06, h = o.h ?? 2.15, depth = o.depth ?? 0.26;
  const trimCol = color(o.trim ?? '#e8e4d8');
  const leafCol = color(o.leaf ?? '#5c3b2b');
  const M4 = new THREE.Matrix4();
  const put = (bucket, geo, dx, dy, dz, col, rotY) => {
    const lm = new THREE.Matrix4().makeTranslation(dx, dy, dz);
    if (rotY) lm.multiply(new THREE.Matrix4().makeRotationY(rotY));
    M4.multiplyMatrices(m, lm);
    addMerge(bucket, geo, new THREE.Matrix4().multiplyMatrices(frame, M4), col);
  };
  const faceZ = depth / 2 + 0.015;
  const cw = 0.10;
  put('trim', boxM(cw, h + cw, 0.05), -w / 2 - cw / 2 + 0.006, cw / 2, faceZ, trimCol);
  put('trim', boxM(cw, h + cw, 0.05), w / 2 + cw / 2 - 0.006, cw / 2, faceZ, trimCol);
  put('trim', boxM(w + cw * 2, cw, 0.05), 0, h + cw / 2, faceZ, trimCol);
  // leaf, set 0.13 back
  const leafZ = depth / 2 - 0.13;
  put('trim', boxM(w, h, 0.05), 0, h / 2, leafZ, leafCol);
  // four raised panels, so the leaf is a door and not a board
  for (const [px, py, pw, ph] of [[0, 0.30, w - 0.28, h * 0.34], [0, -0.28, w - 0.28, h * 0.30]]) {
    put('trim', boxM(pw, ph, 0.014), px, h / 2 + py, leafZ + 0.032, leafCol);
    put('trim', boxM(pw - 0.07, ph - 0.07, 0.012), px, h / 2 + py, leafZ + 0.040, leafCol);
  }
  // knob and lock plate
  put('chrome', new THREE.SphereGeometry(0.035, 10, 8), w / 2 - 0.14, 1.02, leafZ + 0.075, color('#cfcfc8'));
  put('chrome', boxM(0.05, 0.16, 0.02), w / 2 - 0.14, 1.02, leafZ + 0.045, color('#cfcfc8'));
  // threshold
  put('caststone', boxM(w + cw * 2, 0.05, 0.26), 0, 0.025, faceZ + 0.04, color('#cfc8b8'));
  // lantern: bracket, body, cap, and a warm lens
  const lx = w / 2 + cw + 0.20;
  put('metal', boxM(0.05, 0.16, 0.05), lx, 1.85, depth / 2 + 0.03, color('#3c3a36'));
  put('metal', boxM(0.16, 0.05, 0.16), lx, 1.95, depth / 2 + 0.11, color('#3c3a36'));
  put('lamp', boxM(0.13, 0.24, 0.13), lx, 1.80, depth / 2 + 0.11, color('#fff3d8'));
  put('metal', boxM(0.17, 0.03, 0.17), lx, 1.67, depth / 2 + 0.11, color('#3c3a36'));
  // house number: a plate on the casing, and the digits in relief
  if (o.number) {
    const s = String(o.number);
    put('metal', boxM(0.30, 0.13, 0.012), -w / 2 - cw / 2, 1.72, faceZ + 0.035, color('#2b2b2a'));
    for (let i = 0; i < s.length; i++) {
      const dx = -0.10 + i * 0.075;
      put('chrome', boxM(0.045, 0.085, 0.014), -w / 2 - cw / 2 + dx, 1.72, faceZ + 0.044, color('#d8d4c6'));
    }
  }
}

// ---------------------------------------------------------------- garage
/**
 * A garage door: sectional panels or a ribbed roll-up, in its own frame, with the reveal behind it.
 * `o.roll` switches to the roll-up; `o.trim` is the frame colour.
 */
export function garageUnit(ctx, world, o) {
  const { addMerge, color } = ctx;
  const { frame, m } = world;
  const w = o.w ?? 3.0, h = o.h ?? 2.32, depth = o.depth ?? 0.26;
  const M4 = new THREE.Matrix4();
  const put = (bucket, geo, dx, dy, dz, col) => {
    const lm = new THREE.Matrix4().makeTranslation(dx, dy, dz);
    M4.multiplyMatrices(m, lm);
    addMerge(bucket, geo, new THREE.Matrix4().multiplyMatrices(frame, M4), col);
  };
  const faceZ = depth / 2 + 0.012;
  // The leaf is built as five real panels, not one flat board: each panel is a shallow box with a
  // dark shadow gap under it, its own tone, and an embossed field. That is what a sectional door
  // looks like from the pavement, and a flat quad never reads as one.
  const N = 5;
  const ph = h / N;
  for (let i = 0; i < N; i++) {
    const y = (i + 0.5) * ph;
    const tone = 0.94 + ((i * 37) % 11) / 100;
    const col = color(o.leaf ?? '#f2efe6').multiplyScalar(tone);
    put('garage', boxM(w - 0.04, ph - 0.055, 0.05), 0, y, faceZ - 0.01, col);
    put('iron', boxM(w - 0.03, 0.035, 0.02), 0, y - ph / 2 + 0.008, faceZ - 0.042, color('#8d8b84'));
    put('garage', boxM(w - 0.26, ph - 0.2, 0.012), 0, y + 0.005, faceZ + 0.016, col);
  }
  if (o.glazed) {
    put('glass', boxM(w - 0.2, ph * 0.55, 0.02), 0, h - ph / 2, faceZ + 0.02, color('#ffffff'));
  }
  // handle, lock and the bottom seal
  put('metal', boxM(0.30, 0.045, 0.05), 0, 0.92, faceZ + 0.06, color('#9a998f'));
  put('metal', boxM(0.05, 0.16, 0.04), -w / 2 + 0.22, 1.02, faceZ + 0.05, color('#8b8a80'));
  put('chrome', new THREE.CylinderGeometry(0.045, 0.045, 0.03, 10), 0, 0.55, faceZ + 0.06, color('#c9c8c0'));
  put('rubber', boxM(w, 0.06, 0.1), 0, 0.03, faceZ, color('#242526'));
}

// ---------------------------------------------------------------- roof fittings
/** One row of eave tiles: the rounded noses you see looking up at a clay roof. Instanced. */
export function eaveTileRow(ctx, world, o) {
  const { addInst, color } = ctx;
  const { frame, m, geos } = world;
  const spacing = 0.24;
  const n = Math.max(2, Math.round(o.length / spacing));
  const col = color(o.colour ?? '#b06a4a');
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const p = o.from.clone().lerp(o.to, t);
    const lm = new THREE.Matrix4().makeTranslation(p.x, p.y, p.z);
    lm.multiply(new THREE.Matrix4().makeRotationY(o.yaw || 0));
    addInst('barrel', geos.barrel, ctx.M.rooftile, new THREE.Matrix4().multiplyMatrices(frame, lm), col);
  }
}

/** Ridge and hip caps: the same barrel geometry, laid along a run. */
export function ridgeRun(ctx, world, o) {
  const { addInst, color } = ctx;
  const { frame, geos } = world;
  const dir = o.to.clone().sub(o.from);
  const len = dir.length();
  if (len < 0.2) return;
  dir.normalize();
  const spacing = o.spacing ?? 0.33;
  const n = Math.max(1, Math.round(len / spacing));
  const yaw = Math.atan2(dir.x, dir.z);
  const pitch = Math.asin(THREE.MathUtils.clamp(dir.y, -1, 1));
  const col = color(o.colour ?? '#a86246');
  const scale = o.scale ?? 1;
  for (let i = 0; i < n; i++) {
    const p = o.from.clone().addScaledVector(dir, (i + 0.5) * (len / n));
    const lm = new THREE.Matrix4().makeTranslation(p.x, p.y, p.z);
    lm.multiply(new THREE.Matrix4().makeRotationY(yaw));
    lm.multiply(new THREE.Matrix4().makeRotationX(-pitch + Math.PI / 2));
    lm.scale(new THREE.Vector3(scale, scale, (len / n) / 0.32 * 1.06));
    addInst('barrel', geos.barrel, ctx.M.rooftile, new THREE.Matrix4().multiplyMatrices(frame, lm), col);
  }
}

// ---------------------------------------------------------------- planting
/**
 * A tree: a tapered trunk with a root flare and two or three limbs, and a crown of leaf cards with
 * a dark core so the silhouette is leaves but the mass is solid.
 */
/**
 * Foliage: a rounded volume carrying alpha-tested leaf cards.
 *
 * The failure mode to avoid is a mesh that shows its own triangles. So the mass is a dark low-poly
 * shell that sits *inside* a cloud of leaf cards: the cards break the silhouette, the shell stops
 * sky showing through the gaps, and no facet edge is ever on the outline. Colour runs from a dark
 * interior at the bottom to a lighter sunlit crown at the top, which is what makes a bush read as a
 * plant rather than as a painted ball. Cards are the whole cost: 2 triangles each.
 */
export function foliageMass(ctx, world, o) {
  const { addInst, color } = ctx;
  const { frame, geos } = world;
  const r = o.r, squash = o.squash ?? 0.9, density = o.density ?? 1;
  const baseY = o.y ?? 0;
  const cy = baseY + r * squash * 0.92;
  let seed = (o.seed ?? 1) >>> 0;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // the mass
  const cm = new THREE.Matrix4().makeTranslation(o.x, cy, o.z);
  cm.scale(new THREE.Vector3(r * 0.92, r * squash * 0.92, r * 0.92));
  addInst('crownCore', geos.core, ctx.M.hedge, new THREE.Matrix4().multiplyMatrices(frame, cm), color(o.coreTint ?? '#8c9c84'));
  // the cards, on a fibonacci sphere so they are evenly spread and never clump at a pole
  const n = Math.max(3, Math.round((o.cards ?? 40) * density));
  const tint = color(o.tint ?? '#ffffff');
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const yy = 1 - ((i + 0.5) / n) * 2;
    const rad = Math.sqrt(Math.max(0, 1 - yy * yy));
    const th = i * 2.39996323;
    const dir = new THREE.Vector3(Math.cos(th) * rad, yy, Math.sin(th) * rad);
    const rr = r * (0.80 + 0.30 * rnd());
    const px = o.x + dir.x * rr;
    const py = Math.max(baseY + 0.06, cy + dir.y * rr * squash * 0.95);
    const pz = o.z + dir.z * rr;
    const lm = new THREE.Matrix4().makeTranslation(px, py, pz);
    lm.multiply(new THREE.Matrix4().makeRotationY(th + rnd() * 1.2));
    lm.multiply(new THREE.Matrix4().makeRotationX((rnd() - 0.5) * 1.5));
    lm.multiply(new THREE.Matrix4().makeRotationZ((rnd() - 0.5) * 1.5));
    const s = r * (o.cardScale ?? 0.62) * (0.75 + 0.5 * rnd());
    lm.scale(new THREE.Vector3(s, s, s));
    // dark low and inside, lighter on the crown: the light a clipped hedge actually gets
    const up = Math.max(0, dir.y * 0.5 + 0.5);
    const shade = (o.shadeLow ?? 0.78) + (o.shadeHigh ?? 0.34) * up * up;
    c.copy(tint).multiplyScalar(shade);
    addInst('leafCard', geos.leaf, ctx.M.leaf, new THREE.Matrix4().multiplyMatrices(frame, lm), c.clone());
  }
}

/** A shrub: a card cloud on a rounded mass. */
export function shrub(ctx, world, o) {
  foliageMass(ctx, world, {
    x: o.x, z: o.z, r: o.r ?? 0.6, squash: o.squash ?? 0.9, cards: o.cards ?? 44,
    density: o.density, tint: o.tint ?? '#ffffff', coreTint: o.coreTint ?? '#8a9c80', seed: o.seed ?? (o.x * 977 + o.z * 131) | 0,
  });
}

/** A bedding clump: crossed cards with a flower colour per instance. */
export function flowers(ctx, world, o) {
  const { addInst, color } = ctx;
  const { frame, geos } = world;
  const s = o.scale ?? 1;
  const lm = new THREE.Matrix4().makeTranslation(o.x, 0, o.z);
  lm.multiply(new THREE.Matrix4().makeRotationY(o.yaw ?? 0));
  lm.scale(new THREE.Vector3(s, s, s));
  addInst('flowers', geos.flowers, ctx.M.flower, new THREE.Matrix4().multiplyMatrices(frame, lm), color(o.tint ?? '#d9c9d0'));
}

/**
 * A clipped hedge: a row of overlapping card cushions, so the top is never a ruled line and the face
 * is leaves rather than a box. `height` is the finished height; the cushions set the irregularity.
 */
export function hedgeRun(ctx, world, o) {
  const from = o.from, to = o.to;
  const dir = to.clone().sub(from);
  const len = Math.hypot(dir.x, dir.z);
  if (len < 0.3) return;
  const h = o.height ?? 1.2;
  const spacing = Math.max(0.45, h * 0.62);
  const n = Math.max(1, Math.round(len / spacing));
  const r = h * 0.60;
  const yaw = Math.atan2(dir.x, dir.z);
  let seed = (o.seed ?? 7) >>> 0;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const p = from.clone().lerp(to, t);
    const wobble = (rnd() - 0.5) * 0.07 * h;
    foliageMass(ctx, world, {
      x: p.x, z: p.z, y: 0, r, squash: 1.0, cards: o.cards ?? 20, density: o.density ?? 1,
      tint: o.tint ?? '#ffffff', coreTint: '#7f9077',
      seed: (i * 7919 + 13) | 0,
      shadeLow: 0.74, shadeHigh: 0.34, cardScale: 0.34, cards: o.cards ?? 26,
    });
    // keep the crown at a roughly constant height: the cushions are what gives the top its wobble
    void wobble;
  }
}

/** A tree: trunk, limbs, and a crown built the same way as a shrub, only bigger. */
export function tree(ctx, world, o) {
  const { addInst, color } = ctx;
  const { frame, geos } = world;
  const x = o.x, z = o.z, h = o.height ?? 6.5;
  const yaw = o.yaw ?? 0;
  const M4 = new THREE.Matrix4();
  const trunkH = h * 0.70;
  const base = new THREE.Matrix4().makeTranslation(x, 0, z);
  base.scale(new THREE.Vector3(1.0, trunkH, 1.0));
  M4.multiplyMatrices(frame, base);
  addInst('trunk' + (o.species % 2), geos.trunk[o.species % 2], ctx.M.bark, M4, color('#ffffff'));
  const crownY = trunkH;
  for (let i = 0; i < 3; i++) {
    const a = yaw + i * 2.1;
    const lm = new THREE.Matrix4().makeTranslation(x + Math.cos(a) * 0.35, crownY, z + Math.sin(a) * 0.35);
    lm.multiply(new THREE.Matrix4().makeRotationZ(0.5 * Math.cos(a)));
    lm.multiply(new THREE.Matrix4().makeRotationX(0.5 * Math.sin(a)));
    lm.scale(new THREE.Vector3(0.7, 0.8, 0.7));
    addInst('limb', geos.limb, ctx.M.bark, new THREE.Matrix4().multiplyMatrices(frame, lm), color('#ffffff'));
  }
  const cr = o.crownR ?? h * 0.34;
  // the crown: two overlapping masses so the silhouette is a canopy and not a ball
  foliageMass(ctx, world, {
    x, z, y: crownY - cr * 0.72, r: cr, squash: 0.82, cards: o.cards ?? 150, density: o.density,
    tint: o.leafTint ?? '#ffffff', coreTint: '#6f8168', seed: (x * 131 + z * 17) | 0, cardScale: 0.40,
    shadeLow: 0.5, shadeHigh: 0.55,
  });
  foliageMass(ctx, world, {
    x: x + Math.cos(yaw) * cr * 0.45, z: z + Math.sin(yaw) * cr * 0.45, y: crownY - cr * 0.05,
    r: cr * 0.72, squash: 0.8, cards: Math.round((o.cards ?? 150) * 0.55), density: o.density,
    tint: o.leafTint ?? '#ffffff', coreTint: '#7a8c72', seed: (x * 71 + z * 191) | 0, cardScale: 0.40,
    shadeLow: 0.72, shadeHigh: 0.4,
  });
}

// ---------------------------------------------------------------- service fittings
/** A split-system condenser on a wall bracket, with its grille, fan boss and a drip line. */
export function condenser(ctx, world, o) {
  const { addMerge, color } = ctx;
  const { frame, m } = world;
  const M4 = new THREE.Matrix4();
  const put = (bucket, geo, dx, dy, dz, col) => {
    const lm = new THREE.Matrix4().makeTranslation(dx, dy, dz);
    M4.multiplyMatrices(m, lm);
    addMerge(bucket, geo, new THREE.Matrix4().multiplyMatrices(frame, M4), col);
  };
  const w = o.w ?? 0.86, h = o.h ?? 0.72, d = 0.34;
  const body = color(o.colour ?? '#b9b6ad');
  put('metal', roundedBoxM(w, h, d, 0.03), 0, 0, 0, body);
  put('iron', new THREE.CylinderGeometry(h * 0.33, h * 0.33, 0.03, 16), -w * 0.1, 0, d / 2 + 0.01, color('#3f4142'));
  for (let i = 0; i < 4; i++) put('iron', boxM(w * 0.86, 0.012, 0.012), 0, -h / 2 + 0.09 + i * 0.12, d / 2 + 0.008, color('#4a4c4d'));
  put('iron', boxM(0.05, 0.05, d), w / 2 - 0.05, h / 2 - 0.05, 0, color('#8a8a84'));
}

/** A rooftop water tank on a steel stand, the thing that makes an LA roofline read as a roof. */
export function waterTank(ctx, world, o) {
  const { addMerge, color } = ctx;
  const { frame, m } = world;
  const M4 = new THREE.Matrix4();
  const put = (bucket, geo, dx, dy, dz, col) => {
    const lm = new THREE.Matrix4().makeTranslation(dx, dy, dz);
    M4.multiplyMatrices(m, lm);
    addMerge(bucket, geo, new THREE.Matrix4().multiplyMatrices(frame, M4), col);
  };
  const r = o.r ?? 0.55, h = o.h ?? 1.5;
  put('metal', new THREE.CylinderGeometry(r, r, h, 20), 0, h / 2, 0, color(o.colour ?? '#8a8d88'));
  put('metal', new THREE.CylinderGeometry(r * 0.9, r, 0.18, 16), 0, h + 0.09, 0, color('#6f6d67'));
  for (let i = 0; i < 2; i++) put('iron', new THREE.TorusGeometry(r + 0.01, 0.02, 6, 18), 0, h * (0.3 + i * 0.4), 0, color('#5c5b56'));
  // stand
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    put('iron', boxM(0.05, 0.45, 0.05), sx * r * 0.7, -0.22, sz * r * 0.7, color('#5c5b56'));
  }
  put('iron', boxM(r * 1.7, 0.05, 0.05), 0, -0.42, 0, color('#5c5b56'));
  put('iron', boxM(0.05, 0.05, r * 1.7), 0, -0.42, 0, color('#5c5b56'));
  // a vent pipe up the side and a fill cap, so it is not a plain drum
  put('metal', new THREE.CylinderGeometry(0.05, 0.05, h * 0.9, 8), r * 0.9, h * 0.45, 0, color('#6f726d'));
  put('metal', new THREE.CylinderGeometry(0.11, 0.11, 0.07, 12), 0, h + 0.2, 0, color('#7d8079'));
}

/** A postbox on a timber post at the kerb. */
export function mailbox(ctx, world, o) {
  const { addMerge, color } = ctx;
  const { frame, m } = world;
  const M4 = new THREE.Matrix4();
  const put = (bucket, geo, dx, dy, dz, col) => {
    const lm = new THREE.Matrix4().makeTranslation(dx, dy, dz);
    M4.multiplyMatrices(m, lm);
    addMerge(bucket, geo, new THREE.Matrix4().multiplyMatrices(frame, M4), col);
  };
  const h = o.h ?? 1.05;
  put('trim', boxM(0.09, h, 0.09), 0, h / 2, 0, color(o.post ?? '#6b543c'));
  put('metal', roundedBoxM(0.44, 0.22, 0.24, 0.03), 0, h + 0.09, 0, color(o.body ?? '#2f3437'));
  put('metal', new THREE.CylinderGeometry(0.12, 0.12, 0.24, 10, 1, false, 0, Math.PI), 0, h + 0.20, 0, color(o.body ?? '#2f3437'));
  put('iron', boxM(0.02, 0.13, 0.02), 0.20, h + 0.26, 0.09, color('#b23a2c'));
}

/** A hose reel on the wall beside the garage, with a coil and a nozzle. */
export function hoseReel(ctx, world, o) {
  const { addMerge, color } = ctx;
  const { frame, m } = world;
  const M4 = new THREE.Matrix4();
  const put = (bucket, geo, dx, dy, dz, col) => {
    const lm = new THREE.Matrix4().makeTranslation(dx, dy, dz);
    M4.multiplyMatrices(m, lm);
    addMerge(bucket, geo, new THREE.Matrix4().multiplyMatrices(frame, M4), col);
  };
  put('metal', new THREE.CylinderGeometry(0.19, 0.19, 0.16, 14), 0, 0, 0.1, color('#3f4a3d'));
  put('rubber', new THREE.TorusGeometry(0.19, 0.045, 6, 16), 0, 0, 0.1, color('#2f4032'));
  put('metal', boxM(0.06, 0.14, 0.12), 0, 0.02, 0.0, color('#6d6f68'));
}

/** A wall-mounted gas meter and its pipework: the small stuff that stops a wall reading as new. */
export function meterBox(ctx, world, o) {
  const { addMerge, color } = ctx;
  const { frame, m } = world;
  const M4 = new THREE.Matrix4();
  const put = (bucket, geo, dx, dy, dz, col) => {
    const lm = new THREE.Matrix4().makeTranslation(dx, dy, dz);
    M4.multiplyMatrices(m, lm);
    addMerge(bucket, geo, new THREE.Matrix4().multiplyMatrices(frame, M4), col);
  };
  put('metal', boxM(0.34, 0.42, 0.16), 0, 0, 0.08, color('#8e8c84'));
  put('iron', boxM(0.03, 1.1, 0.03), -0.16, -0.6, 0.10, color('#7d7b74'));
  put('iron', boxM(0.03, 0.9, 0.03), 0.16, -0.5, 0.10, color('#7d7b74'));
}

// ---------------------------------------------------------------- the car in the driveway
/**
 * A car, lofted from cross-sections rather than stacked boxes: a superellipse section swept along
 * the length gives the shoulders, the tumblehome and the roof taper that make a car read as a car
 * at 15 m. Two variants (sedan, SUV), merged into four material buckets.
 */
function loft(stations, seg = 16) {
  // stations: [{ x, w, yb, yt, n }] -> a tube of superellipse rings, capped at both ends
  const rings = [];
  for (const s of stations) {
    const ring = [];
    const n = s.n ?? 3.2;
    const cy = (s.yt + s.yb) / 2, ry = (s.yt - s.yb) / 2;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / n);
      const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / n);
      ring.push(new THREE.Vector3(s.x, cy + sy * ry, sx * s.w));
    }
    rings.push(ring);
  }
  const pos = [], uv = [], idx = [];
  for (let r = 0; r < rings.length; r++) {
    for (let i = 0; i < seg; i++) {
      const p = rings[r][i];
      pos.push(p.x, p.y, p.z);
      uv.push((i / seg) * 2, p.x * 0.5);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < seg; i++) {
      const a = r * seg + i, b = r * seg + (i + 1) % seg, c = (r + 1) * seg + i, d = (r + 1) * seg + (i + 1) % seg;
      idx.push(a, c, b, b, c, d);
    }
  }
  // caps
  for (const [r, flip] of [[0, true], [rings.length - 1, false]]) {
    const base = pos.length / 3;
    const cx = rings[r][0].x;
    let cy = 0, cz = 0;
    for (const p of rings[r]) { cy += p.y; cz += p.z; }
    cy /= seg; cz /= seg;
    pos.push(cx, cy, cz); uv.push(0.5, 0.5);
    for (let i = 0; i < seg; i++) { const p = rings[r][i]; pos.push(p.x, p.y, p.z); uv.push(0.5, 0.5); }
    for (let i = 0; i < seg; i++) {
      const a = base, b = base + 1 + i, c = base + 1 + (i + 1) % seg;
      if (flip) idx.push(a, c, b); else idx.push(a, b, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function car(ctx, world, o) {
  const { addMerge, color } = ctx;
  const { frame, m } = world;
  const M4 = new THREE.Matrix4();
  const put = (bucket, geo, dx, dy, dz, col, rotY) => {
    const lm = new THREE.Matrix4().makeTranslation(dx, dy, dz);
    if (rotY) lm.multiply(new THREE.Matrix4().makeRotationY(rotY));
    M4.multiplyMatrices(m, lm);
    addMerge(bucket, geo, new THREE.Matrix4().multiplyMatrices(frame, M4), col);
  };
  const paint = color(o.colour ?? '#2b3a4a');
  const suv = o.variant === 1;
  const L = suv ? 2.45 : 2.30;
  const wBody = suv ? 0.94 : 0.91;
  const belt = suv ? 1.14 : 1.02;
  const roof = suv ? 1.78 : 1.44;
  // lower body
  const stations = [
    { x: -L, w: wBody * 0.84, yb: 0.40, yt: belt - 0.10 },
    { x: -L * 0.94, w: wBody * 0.96, yb: 0.34, yt: belt - 0.02 },
    { x: -L * 0.72, w: wBody, yb: 0.30, yt: belt + 0.02 },
    { x: -L * 0.30, w: wBody, yb: 0.29, yt: belt + 0.03 },
    { x: L * 0.10, w: wBody, yb: 0.29, yt: belt },
    { x: L * 0.55, w: wBody * 0.99, yb: 0.30, yt: belt - 0.03 },
    { x: L * 0.85, w: wBody * 0.95, yb: 0.32, yt: belt - 0.08 },
    { x: L * 0.97, w: wBody * 0.86, yb: 0.36, yt: belt - 0.14 },
    { x: L, w: wBody * 0.74, yb: 0.42, yt: belt - 0.20 },
  ];
  put('carPaint', loft(stations, 16), 0, 0, 0, paint);
  // cabin: glass, tapering in at the roof
  const cStations = suv ? [
    { x: -L * 0.80, w: wBody * 0.80, yb: belt - 0.02, yt: roof - 0.20 },
    { x: -L * 0.62, w: wBody * 0.86, yb: belt - 0.02, yt: roof },
    { x: -L * 0.10, w: wBody * 0.87, yb: belt - 0.02, yt: roof + 0.02 },
    { x: L * 0.30, w: wBody * 0.85, yb: belt - 0.02, yt: roof },
    { x: L * 0.52, w: wBody * 0.78, yb: belt - 0.02, yt: roof - 0.16 },
    { x: L * 0.62, w: wBody * 0.68, yb: belt - 0.02, yt: belt + 0.10 },
  ] : [
    { x: -L * 0.62, w: wBody * 0.76, yb: belt - 0.02, yt: belt + 0.08 },
    { x: -L * 0.50, w: wBody * 0.82, yb: belt - 0.02, yt: roof - 0.16 },
    { x: -L * 0.20, w: wBody * 0.84, yb: belt - 0.02, yt: roof },
    { x: L * 0.10, w: wBody * 0.83, yb: belt - 0.02, yt: roof },
    { x: L * 0.34, w: wBody * 0.78, yb: belt - 0.02, yt: roof - 0.18 },
    { x: L * 0.52, w: wBody * 0.66, yb: belt - 0.02, yt: belt + 0.02 },
  ];
  put('carGlass', loft(cStations, 16), 0, 0, 0, color('#1b2226'));
  // roof panel in body colour, sitting on the glass
  const rStations = cStations.slice(1, cStations.length - 1).map((s) => ({ x: s.x, w: s.w * 0.97, yb: s.yt - 0.05, yt: s.yt + 0.015 }));
  put('carPaint', loft(rStations, 14), 0, 0, 0, paint);
  // wheels
  const wx = suv ? L * 0.62 : L * 0.60, wz = wBody - 0.10, wy = suv ? 0.40 : 0.34, wr = suv ? 0.40 : 0.34;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const g = new THREE.CylinderGeometry(wr, wr, 0.24, 16);
    g.rotateX(Math.PI / 2);
    put('rubber', g, sx * wx, wy, sz * wz, color('#1c1d1e'));
    const rim = new THREE.CylinderGeometry(wr * 0.62, wr * 0.62, 0.26, 12);
    rim.rotateX(Math.PI / 2);
    put('chrome', rim, sx * wx, wy, sz * wz, color('#b9bab6'));
    // arch shadow: a dark ring behind the tyre so the wheel sits in a wheel well
    const arch = new THREE.CylinderGeometry(wr * 1.06, wr * 1.06, 0.10, 16, 1, true);
    arch.rotateX(Math.PI / 2);
    put('rubber', arch, sx * wx, wy + 0.03, sz * (wz - 0.09), color('#141516'));
  }
  // lights, grille, bumpers, mirrors
  const front = L * 0.98, rear = -L * 0.98;
  for (const sz of [-1, 1]) {
    put('chrome', roundedBoxM(0.16, 0.13, 0.30, 0.03), front, belt - 0.22, sz * wBody * 0.62, color('#e8e6dc'));
    put('chrome', roundedBoxM(0.10, 0.16, 0.34, 0.03), rear, belt - 0.18, sz * wBody * 0.60, color('#8e2a24'));
    put('carPaint', roundedBoxM(0.10, 0.09, 0.16, 0.02), L * 0.30, belt + 0.12, sz * (wBody + 0.06), paint);
  }
  put('iron', boxM(0.10, 0.20, wBody * 1.05), front + 0.02, belt - 0.42, 0, color('#2a2c2d'));
  put('iron', boxM(0.12, 0.22, wBody * 1.10), rear - 0.02, 0.52, 0, color('#2a2c2d'));
  put('iron', boxM(0.06, 0.05, 0.10), rear + 0.02, 0.40, 0.30, color('#3a3c3d'));
}

// ---------------------------------------------------------------- geometry cache
/**
 * Everything a house needs, built once per kit: primitives that are instanced (hedges, barrels,
 * trunks, crowns) live here so a hundred houses share one buffer.
 */
function whiteColors(geo) {
  // An InstancedMesh multiplies its instance colour into the vertex colour, and a material with
  // vertexColors on a geometry that carries no colour attribute reads as black. Every instanced part
  // gets a white colour attribute so the instance colour is the only tint.
  const n = geo.attributes.position.count;
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  return geo;
}

export function createParts(kit, { materials, textures }) {
  const hedge = [
    hedgeSegment(0.85, 1.0, 0.72, 7, true),
    hedgeSegment(1.28, 1.0, 0.78, 13, true),
    hedgeSegment(1.72, 1.0, 0.85, 21, true),
  ];
  hedge.forEach((g, i) => { g.userData.len = 1.0; g.userData.h = [0.85, 1.28, 1.72][i]; });
  // A trunk, built as a unit-height tube so one geometry serves every tree: a root flare, a taper
  // that runs most of the way up, a gentle lean, and bark relief cut into the surface. UVs are in
  // metres (u round the circumference, v up the trunk), so the bark grain is the same size on a
  // 4 m tree as on a 9 m one.
  const trunk = [0, 1].map((sp) => {
    const seg = 14, rows = 12;
    const rBase = sp ? 0.085 : 0.105;
    const pos = [], uv = [], idx = [];
    for (let r = 0; r <= rows; r++) {
      const t = r / rows;
      const y = t;
      const flare = Math.pow(1 - t, 7) * (sp ? 0.06 : 0.085);      // the root spread
      const rad = rBase * (1 - 0.55 * Math.pow(t, 0.8)) + flare;
      const lean = (sp ? 0.06 : 0.035) * t * t;                    // a gentle curve, not a cone
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const relief = 1 + 0.06 * Math.sin(a * 3.0 + t * 11.0) + 0.03 * Math.sin(a * 7.0 - t * 5.0);
        const rr = rad * relief;
        pos.push(Math.cos(a) * rr + lean, y, Math.sin(a) * rr);
        uv.push((i / seg) * Math.PI * 2 * rBase, y);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < seg; i++) {
        const a = r * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
  const limb = new THREE.CylinderGeometry(0.05, 0.09, 2.2, 7, 1);
  limb.translate(0, 1.1, 0);
  const shrub = shrubBlob(1.0, 5, 0.82);
  const core = new THREE.IcosahedronGeometry(1.0, 1);   // the mass inside a card cloud
  const leaf = leafCard(1.0);
  const flowers = flowerClump(0.6, 0.42);
  const barrel = barrelCap(0.105, 0.32, 8);
  const out = { hedge, trunk, limb, shrub, core, leaf, flowers, barrel };
  hedge.forEach(whiteColors);
  trunk.forEach(whiteColors);
  [limb, shrub, core, leaf, flowers, barrel].forEach(whiteColors);
  return out;
}

/** A triangular prism: a gable end, built from three corners and an extrusion direction. */
export function triPrism(a, b, c, thick, dir) {
  const n = dir.clone().normalize().multiplyScalar(thick);
  const P = [a, b, c, a.clone().add(n), b.clone().add(n), c.clone().add(n)];
  const pos = [], uv = [];
  const ux = b.clone().sub(a).length(), uy = c.clone().sub(a).length();
  for (let i = 0; i < 3; i++) { pos.push(P[i].x, P[i].y, P[i].z); uv.push(0, 0); }
  for (let i = 0; i < 3; i++) { pos.push(P[i + 3].x, P[i + 3].y, P[i + 3].z); uv.push(0, 0); }
  // front face: map UVs from the triangle's own edge lengths so the wall texture keeps its scale
  uv[0] = 0; uv[1] = 0; uv[2] = ux; uv[3] = 0; uv[4] = ux * 0.5; uv[5] = uy;
  uv[6] = 0; uv[7] = 0; uv[8] = ux; uv[9] = 0; uv[10] = ux * 0.5; uv[11] = uy;
  const idx = [0, 2, 1, 3, 4, 5, 0, 1, 4, 0, 4, 3, 1, 2, 5, 1, 5, 4, 2, 0, 3, 2, 3, 5];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
