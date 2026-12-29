// The three pyramids, built course by course at their real dimensions.
// The silhouette is a staircase of real courses: each course face is vertical for its own height
// and the next course is set back by the slope, which is exactly how the stripped core reads today
// (Khufu's ledges are about 0.6 m deep).
import { mulberry, hash3 } from './build.js';

const UP = [0, 1, 0];

export function addPyramid(B, m, opts = {}) {
  const tile = opts.uvTile || 4.8;
  const rnd = mulberry(opts.seed || 3);
  const cx = m.x, cz = m.z, baseY = m.baseY;
  const hx0 = m.baseLen / 2, hz0 = m.baseWid / 2;
  const H = m.height, OH = m.origHeight;
  const hx = (hy) => hx0 * (1 - hy / OH);
  const hz = (hy) => hz0 * (1 - hy / OH);
  const n0 = Math.max(2, Math.round(H / m.courseH));
  const hs = [];
  let hsSum = 0;
  for (let i = 0; i < n0; i++) { const v = m.courseH * (0.80 + rnd() * 0.40); hs.push(v); hsSum += v; }
  for (let i = 0; i < n0; i++) hs[i] *= H / hsSum;      // keep the total height exact
  const yAt = (i) => { let y = 0; for (let k = 0; k < i; k++) y += hs[k]; return y; };
  const n = n0;
  const g = m.gash ? { w: 23, top: 18, depth: 14 } : null;

  for (let i = 0; i < n; i++) {
    const hy0 = yAt(i), hy1 = yAt(i + 1);
    const y0 = baseY + hy0, y1 = baseY + hy1;
    const ax0 = hx(hy0), az0 = hz(hy0);
    const ax1 = hx(hy1), az1 = hz(hy1);
    const uo = rnd() * tile;                         // per-course offset: joints never line up
    const tint = 1 + (rnd() - 0.5) * 0.10;
    const col = [tint, tint * (1 + (rnd() - 0.5) * 0.02), tint * (1 - (rnd() - 0.5) * 0.03)];
    // desert weathering: vertical streaks (a function of plan position only), dust rising from the base
    const grime = 1 - 0.16 * Math.max(0, 1 - hy0 / 46) - 0.05 * Math.max(0, 1 - hy0 / 12)
      - 0.30 * Math.max(0, 1 - hy0 / 5.5) ** 1.6;   // contact shadow at the base
    const shade = (x, z) => {
      const s = 1 + 0.085 * Math.sin(x * 0.031 + z * 0.017) + 0.05 * Math.sin(x * 0.0083 - z * 0.011 + 1.3)
        + 0.03 * Math.sin(x * 0.11 + z * 0.07);
      return [col[0] * s * grime, col[1] * s * grime * 0.995, col[2] * s * grime * 0.985];
    };
    const uvX = (x) => [(x - cx) / tile + uo, hy0 / tile];
    const uvZ = (z) => [(z - cz) / tile + uo, hy0 / tile];
    const uvX1 = (x) => [(x - cx) / tile + uo, hy1 / tile];
    const uvZ1 = (z) => [(z - cz) / tile + uo, hy1 / tile];
    // small erosion wobble so no arris is perfectly straight
    const w = (k) => (hash3(i * 3.7, k, opts.seed || 0) - 0.5) * 0.07;

    // ---- north face (-z)  [optionally split by the gash]
    const zN = cz - az0, zS = cz + az0, xE = cx + ax0, xW = cx - ax0;
    const north = (x0, x1) => {
      const j = w(x0 * 0.1);
      B.quad(
        [x0, y0, zN + j], [x1, y0, zN + j], [x1, y1, zN + j], [x0, y1, zN + j],
        [uvX(x0), uvX(x1), uvX1(x1), uvX1(x0)], [shade(x0, zN), shade(x1, zN), shade(x1, zN), shade(x0, zN)], [0, 0, -1]);
    };
    if (g && hy0 < g.top) {
      north(cx - ax0, cx - g.w / 2);
      north(cx + g.w / 2, cx + ax0);
      // notch: back wall and two side walls, plus its ceiling on the last cut course
      const zb = zN + g.depth;
      B.quad(
        [cx - g.w / 2, y0, zb], [cx + g.w / 2, y0, zb], [cx + g.w / 2, y1, zb], [cx - g.w / 2, y1, zb],
        [uvX(cx - g.w / 2), uvX(cx + g.w / 2), uvX1(cx + g.w / 2), uvX1(cx - g.w / 2)], [tint * 0.86, tint * 0.85, tint * 0.8], [0, 0, 1]);
      B.quad(
        [cx - g.w / 2, y0, zN], [cx - g.w / 2, y0, zb], [cx - g.w / 2, y1, zb], [cx - g.w / 2, y1, zN],
        [uvZ(zN), uvZ(zb), uvZ1(zb), uvZ1(zN)], [tint * 0.9, tint * 0.88, tint * 0.84], [1, 0, 0]);
      B.quad(
        [cx + g.w / 2, y0, zb], [cx + g.w / 2, y0, zN], [cx + g.w / 2, y1, zN], [cx + g.w / 2, y1, zb],
        [uvZ(zb), uvZ(zN), uvZ1(zN), uvZ1(zb)], [tint * 0.9, tint * 0.88, tint * 0.84], [-1, 0, 0]);
      if (hy1 >= g.top) {
        B.quad(
          [cx - g.w / 2, y1, zN], [cx + g.w / 2, y1, zN], [cx + g.w / 2, y1, zb], [cx - g.w / 2, y1, zb],
          null, [tint * 0.8, tint * 0.78, tint * 0.74], [0, -1, 0]);
      }
    } else {
      north(cx - ax0, cx + ax0);
    }
    // ---- south face (+z)
    B.quad(
      [cx + ax0, y0, zS], [cx - ax0, y0, zS], [cx - ax0, y1, zS], [cx + ax0, y1, zS],
      [uvX(cx + ax0), uvX(cx - ax0), uvX1(cx - ax0), uvX1(cx + ax0)],
      [shade(cx + ax0, zS), shade(cx - ax0, zS), shade(cx - ax0, zS), shade(cx + ax0, zS)], [0, 0, 1]);
    // ---- east face (+x)
    B.quad(
      [xE, y0, zS], [xE, y0, zN], [xE, y1, zN], [xE, y1, zS],
      [uvZ(zS), uvZ(zN), uvZ1(zN), uvZ1(zS)],
      [shade(xE, zS), shade(xE, zN), shade(xE, zN), shade(xE, zS)], [1, 0, 0]);
    // ---- west face (-x)
    B.quad(
      [xW, y0, zN], [xW, y0, zS], [xW, y1, zS], [xW, y1, zN],
      [uvZ(zN), uvZ(zS), uvZ1(zS), uvZ1(zN)],
      [shade(xW, zN), shade(xW, zS), shade(xW, zS), shade(xW, zN)], [-1, 0, 0]);

    // ---- ledge ring at the top of the course (the visible step)
    const oN = cz - az0, oS = cz + az0, oE = cx + ax0, oW = cx - ax0;
    const iN = cz - az1, iS = cz + az1, iE = cx + ax1, iW = cx - ax1;
    const ledgeUV = (p) => [(p[0] - cx) / tile + uo, (p[2] - cz) / tile + uo];
    const L = (a, b, c, d) => B.quad(a, b, c, d, [ledgeUV(a), ledgeUV(b), ledgeUV(c), ledgeUV(d)], [tint * 0.94, tint * 0.92, tint * 0.88], UP);
    const o1 = [cx - ax0, y1, oN], o2 = [cx + ax0, y1, oN], o3 = [cx + ax0, y1, oS], o4 = [cx - ax0, y1, oS];
    const n1 = [cx - ax1, y1, iN], n2 = [cx + ax1, y1, iN], n3 = [cx + ax1, y1, iS], n4 = [cx - ax1, y1, iS];
    if (ax1 > 0.4 && az1 > 0.4) {
      L(o1, o2, n2, n1); L(o2, o3, n3, n2); L(o3, o4, n4, n3); L(o4, o1, n1, n4);
    } else {
      // last courses: close the top
      B.quad(o1, o2, o3, o4, null, [tint * 0.92, tint * 0.9, tint * 0.86], UP);
    }
  }
  return B;
}

// Khafre's smooth Tura casing, still in place on the top ~15 m.
export function addCasingCap(BT, m, capBottom, tile = 2.2) {
  const cx = m.x, cz = m.z, baseY = m.baseY;
  const hx = (hy) => (m.baseLen / 2) * (1 - hy / m.origHeight);
  const hz = (hy) => (m.baseWid / 2) * (1 - hy / m.origHeight);
  const a0x = hx(capBottom), a0z = hz(capBottom);
  const a1x = hx(m.height), a1z = hz(m.height);
  const y0 = baseY + capBottom, y1 = baseY + m.height;
  const col = [1.04, 1.03, 1.0];
  const uvX = (x, y) => [(x - cx) / tile, (y - y0) / tile];
  const uvZ = (z, y) => [(z - cz) / tile, (y - y0) / tile];
  BT.quad([cx - a0x, y0, cz - a0z], [cx + a0x, y0, cz - a0z], [cx + a1x, y1, cz - a1z], [cx - a1x, y1, cz - a1z],
    [uvX(cx - a0x, y0), uvX(cx + a0x, y0), uvX(cx + a1x, y1), uvX(cx - a1x, y1)], col, [0, 0, -1]);
  BT.quad([cx + a0x, y0, cz + a0z], [cx - a0x, y0, cz + a0z], [cx - a1x, y1, cz + a1z], [cx + a1x, y1, cz + a1z],
    [uvX(cx + a0x, y0), uvX(cx - a0x, y0), uvX(cx - a1x, y1), uvX(cx + a1x, y1)], col, [0, 0, 1]);
  BT.quad([cx + a0x, y0, cz - a0z], [cx + a0x, y0, cz + a0z], [cx + a1x, y1, cz + a1z], [cx + a1x, y1, cz - a1z],
    [uvZ(cz - a0z, y0), uvZ(cz + a0z, y0), uvZ(cz + a1z, y1), uvZ(cz - a1z, y1)], col, [1, 0, 0]);
  BT.quad([cx - a0x, y0, cz + a0z], [cx - a0x, y0, cz - a0z], [cx - a1x, y1, cz - a1z], [cx - a1x, y1, cz + a1z],
    [uvZ(cz + a0z, y0), uvZ(cz - a0z, y0), uvZ(cz - a1z, y1), uvZ(cz + a1z, y1)], col, [-1, 0, 0]);
  BT.quad([cx - a1x, y1, cz - a1z], [cx + a1x, y1, cz - a1z], [cx + a1x, y1, cz + a1z], [cx - a1x, y1, cz + a1z],
    null, [1.02, 1.01, 0.99], UP);
}

// Menkaure's lower 16 courses of red granite on the north face.
export function addGraniteBand(BG, m, courses = 16, tile = 3.2) {
  const cx = m.x, cz = m.z, baseY = m.baseY;
  const hx = (hy) => (m.baseLen / 2) * (1 - hy / m.origHeight);
  const hz = (hy) => (m.baseWid / 2) * (1 - hy / m.origHeight);
  const bands = 8;
  const top = courses * m.courseH;
  for (let i = 0; i < bands; i++) {
    const ya = (i / bands) * top, yb = ((i + 1) / bands) * top;
    const a0 = hx(ya) + 0.05, b0 = hz(ya) + 0.05;
    const a1 = hx(yb) + 0.05, b1 = hz(yb) + 0.05;
    BG.quad(
      [cx - a0, baseY + ya, cz - b0], [cx + a0, baseY + ya, cz - b0],
      [cx + a1, baseY + yb, cz - b1], [cx - a1, baseY + yb, cz - b1],
      [[(cx - a0) / tile, ya / tile], [(cx + a0) / tile, ya / tile], [(cx + a1) / tile, yb / tile], [(cx - a1) / tile, yb / tile]],
      [1, 1, 1], [0, 0, -1]);
  }
}

// The handful of Tura casing blocks still sitting on Khufu's north face at the base.
export function addKhufuCasingBlocks(BT, m) {
  const cx = m.x, cz = m.z, y = m.baseY;
  const face = cz - m.baseWid / 2;
  const rnd = mulberry(91);
  for (let i = 0; i < 5; i++) {
    const w = 2.2 + rnd() * 1.4, h = 1.35 + rnd() * 0.25, d = 1.5;
    const x = cx - 6 + i * 3.1 + (rnd() - 0.5) * 0.5;
    const z = face + 0.02;
    const col = [1.05, 1.03, 0.99];
    const a = [x, y, z], b = [x + w, y, z], c = [x + w, y + h, z], dd = [x, y + h, z];
    BT.quad(a, b, c, dd, [[x / 2.2, y / 2.2], [(x + w) / 2.2, y / 2.2], [(x + w) / 2.2, (y + h) / 2.2], [x / 2.2, (y + h) / 2.2]], col, [0, 0, -1]);
    BT.quad([x, y, z + d], [x + w, y, z + d], [x + w, y + h, z + d], [x, y + h, z + d], null, [0.8, 0.78, 0.72], [0, 0, 1]);
    BT.quad([x, y, z], [x, y, z + d], [x, y + h, z + d], [x, y + h, z], null, [0.9, 0.88, 0.83], [-1, 0, 0]);
    BT.quad([x + w, y, z + d], [x + w, y, z], [x + w, y + h, z], [x + w, y + h, z + d], null, [0.9, 0.88, 0.83], [1, 0, 0]);
    BT.quad([x, y + h, z], [x + w, y + h, z], [x + w, y + h, z + d], [x, y + h, z + d], null, [1.06, 1.04, 1.0], UP);
  }
}

// The queen pyramids: same construction, coarser courses.
export function addSmallPyramid(B, q, baseY) {
  return addPyramid(B, {
    x: q.x, z: q.z, baseLen: q.base, baseWid: q.base, height: q.height,
    origHeight: q.height * 1.06, courseH: 1.1, baseY, gash: false,
  }, { seed: Math.round(q.x * 7 + q.z), uvTile: 4.8 });
}

// Western cemetery: rows of flat-topped mastabas, which is what makes the plateau read from a distance.
export function addMastabas(B, opts = {}) {
  const rnd = mulberry(41);
  const rows = opts.rows || 7, cols = opts.cols || 9;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (rnd() > 0.82) continue;
      const w = 7 + rnd() * 11, d = 5 + rnd() * 9, h = 2.6 + rnd() * 4.2;
      const x = opts.x0 - c * (opts.dx || 24) - rnd() * 5;
      const z = opts.z0 + r * (opts.dz || 26) + rnd() * 5;
      const y = opts.groundAt ? opts.groundAt(x, z) - 0.5 : (opts.y0 || 0);
      const batter = 0.055 * h;
      const c0 = [1 - rnd() * 0.08, 1 - rnd() * 0.08, 1 - rnd() * 0.1];
      const cBase = [c0[0] * 0.72, c0[1] * 0.72, c0[2] * 0.7];   // contact shadow along the base
      // battered sides: base w/d, top inset
      B.quad([x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2 - batter, y + h, z - d / 2 + batter], [x - w / 2 + batter, y + h, z - d / 2 + batter], null, [cBase, cBase, c0, c0], [0, 0, -1]);
      B.quad([x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2], [x - w / 2 + batter, y + h, z + d / 2 - batter], [x + w / 2 - batter, y + h, z + d / 2 - batter], null, [cBase, cBase, c0, c0], [0, 0, 1]);
      B.quad([x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x + w / 2 - batter, y + h, z + d / 2 - batter], [x + w / 2 - batter, y + h, z - d / 2 + batter], null, [cBase, cBase, c0, c0], [1, 0, 0]);
      B.quad([x - w / 2, y, z + d / 2], [x - w / 2, y, z - d / 2], [x - w / 2 + batter, y + h, z - d / 2 + batter], [x - w / 2 + batter, y + h, z + d / 2 - batter], null, [cBase, cBase, c0, c0], [-1, 0, 0]);
      B.quad([x - w / 2 + batter, y + h, z - d / 2 + batter], [x + w / 2 - batter, y + h, z - d / 2 + batter], [x + w / 2 - batter, y + h, z + d / 2 - batter], [x - w / 2 + batter, y + h, z + d / 2 - batter], null, [c0[0] * 1.02, c0[1] * 1.02, c0[2] * 1.0], UP);
    }
  }
}
