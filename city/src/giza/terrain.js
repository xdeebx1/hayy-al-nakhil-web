// The plateau, the escarpment, the Sphinx hollow and the desert around it.
// One analytic height field drives the ground mesh, the escarpment material split, the rock
// scatter and the player's foot height, so nothing can drift out of agreement.
import * as THREE from 'three';
import { MON, QUEENS } from './geo.js';
import { mulberry, hash3 } from './build.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

function rectMask(x, z, cx, cz, hw, hd, fade) {
  const dx = Math.abs(x - cx) - hw, dz = Math.abs(z - cz) - hd;
  const d = Math.max(dx, dz);
  return 1 - smooth(0, fade, d);
}

export function duneField(x, z) {
  const a = Math.sin(x * 0.0061 + z * 0.0037) * Math.sin(z * 0.0049 - x * 0.0022);
  const b = Math.sin(x * 0.0131 - z * 0.0091 + 1.7);
  const c = Math.sin(x * 0.0410 + z * 0.0330);
  return a * 9.5 + b * 3.2 + c * 0.55;
}

// Plateau height before dunes and before the monuments are flattened onto it.
export function plateauAt(x, z) {
  const k = MON.khafre, mn = MON.menkaure;
  const dk = (x - k.x) ** 2 + (z - k.z) ** 2;
  const dm = (x - mn.x) ** 2 + (z - mn.z) ** 2;
  return 10 * Math.exp(-dk / (2 * 190 * 190)) + 5 * Math.exp(-dm / (2 * 170 * 170));
}

export function heightAt(x, z) {
  // how much of this point is plateau rather than plain
  let m = 1;
  m *= 1 - smooth(150, 196, x);            // east escarpment
  m *= 1 - smooth(-330, -378, z);          // north escarpment
  m *= 1 - smooth(1150, 1450, z);          // south edge, well outside the walk
  m = Math.max(0, m);

  // the ground off the plateau: the Cairo plain, with the Sphinx quarry hollow cut into the flank
  const hollow = rectMask(x, z, MON.sphinx.x + 6, MON.sphinx.z, 62, 48, 26);
  const knoll = rectMask(x, z, MON.sphinx.x + 4, MON.sphinx.z, 38, 17, 13);
  let outside = lerp(-35, -28, hollow);
  outside = lerp(outside, MON.sphinx.baseY, knoll);

  let y = plateauAt(x, z) * m + outside * (1 - m);

  // dunes: none on the plateau core, full strength out in the desert
  const dCore = Math.hypot(x + 180, z - 260);
  const dmask = smooth(430, 1050, dCore);
  y += duneField(x, z) * dmask * (0.25 + 0.75 * (1 - m));

  // bedrock texture on the plateau top, flattened to nothing under the monuments
  y += (Math.sin(x * 0.087 + z * 0.061) * 0.22 + Math.sin(x * 0.031 - z * 0.045) * 0.34) * m * dmask;

  // each monument stands on a flat footing
  for (const key of ['khufu', 'khafre', 'menkaure']) {
    const mm = MON[key];
    const half = Math.max(mm.baseLen, mm.baseWid) / 2;
    const cheb = Math.max(Math.abs(x - mm.x) / half, Math.abs(z - mm.z) / half);
    const w = 1 - smooth(1.06, 1.55, cheb);
    if (w > 0) y = lerp(y, mm.baseY, w);
  }
  for (const q of QUEENS) {
    const cheb = Math.max(Math.abs(x - q.x) / (q.base / 2), Math.abs(z - q.z) / (q.base / 2));
    const w = 1 - smooth(1.1, 1.7, cheb);
    if (w > 0) y = lerp(y, q.baseY || 0, w);
  }
  return y;
}

export function groundColor(x, z, y) {
  const m = 1 - smooth(150, 196, x);
  const n = Math.sin(x * 0.021 + z * 0.017) * 0.35 + Math.sin(x * 0.007 - z * 0.011) * 0.4
    + Math.sin(x * 0.0031 + z * 0.0024 + 2.1) * 0.55;
  const crest = Math.max(0, Math.min(1, duneField(x, z) / 9));
  // plateau: pale bedrock with a gravel cast. desert: warm sand. hollow: dusty white.
  const bedrock = [0.99 + n * 0.09, 0.965 + n * 0.08, 0.915 + n * 0.06];
  const sand = [1.0 + n * 0.07, 0.985 + n * 0.065, 0.945 + n * 0.05];
  const dusty = [1.06 + n * 0.03, 1.045 + n * 0.03, 1.01 + n * 0.03];
  const hollow = rectMask(x, z, MON.sphinx.x + 6, MON.sphinx.z, 62, 48, 26);
  const base = [
    lerp(sand[0], bedrock[0], m), lerp(sand[1], bedrock[1], m), lerp(sand[2], bedrock[2], m),
  ];
  const k = 1 + crest * 0.05;
  return [
    lerp(base[0] * k, dusty[0], hollow * 0.7),
    lerp(base[1] * k, dusty[1], hollow * 0.7),
    lerp(base[2] * k, dusty[2], hollow * 0.7),
  ];
}

// ---------------------------------------------------------------- meshes
// Inner tile: 1500 m square at ~9.4 m cells, plus a graded ring out to 9 km so the horizon is desert.
const TILE = 1500, SEG = 160;
const CX = -200, CZ = 300;

export function buildTerrain(Bs, Br) {
  const step = TILE / SEG;
  const h = new Float32Array((SEG + 1) * (SEG + 1));
  for (let j = 0; j <= SEG; j++) {
    for (let i = 0; i <= SEG; i++) {
      h[j * (SEG + 1) + i] = heightAt(CX - TILE / 2 + i * step, CZ - TILE / 2 + j * step);
    }
  }
  const H = (i, j) => h[Math.max(0, Math.min(SEG, j)) * (SEG + 1) + Math.max(0, Math.min(SEG, i))];

  for (let j = 0; j < SEG; j++) {
    for (let i = 0; i < SEG; i++) {
      const x0 = CX - TILE / 2 + i * step, z0 = CZ - TILE / 2 + j * step;
      const x1 = x0 + step, z1 = z0 + step;
      const p00 = [x0, H(i, j), z0], p10 = [x1, H(i + 1, j), z0];
      const p11 = [x1, H(i + 1, j + 1), z1], p01 = [x0, H(i, j + 1), z1];
      const hi = Math.max(p00[1], p10[1], p11[1], p01[1]);
      const lo = Math.min(p00[1], p10[1], p11[1], p01[1]);
      const near = Math.hypot(x0 - CX, z0 - CZ) < 1500;
      const rock = near && (hi - lo) > 6.5;   // steep cells near the plateau become the escarpment
      const B = rock ? Br : Bs;
      B.quad(p00, p10, p11, p01, null,
        [groundColor(x0, z0), groundColor(x1, z0), groundColor(x1, z1), groundColor(x0, z1)],
        [0, 1, 0]);
    }
  }

  // graded ring: same 160 segments per side at every radial step, so the seam is vertex-exact
  const radii = [TILE / 2];
  let r = TILE / 2;
  while (r < 9000) { r *= 1.42; radii.push(r); }
  const squareAt = (half, i) => {
    // i in 0..4*SEG-1 walks the perimeter of a square of half-size `half`
    const t = (i / SEG) % 4;
    const f = (i % SEG) / SEG;
    const a = -half + f * 2 * half;
    if (t < 1) return [CX + a, CZ - half];
    if (t < 2) return [CX + half, CZ + a];
    if (t < 3) return [CX + half - f * 2 * half, CZ + half];
    return [CX - half, CZ + half - f * 2 * half];
  };
  for (let k = 0; k < radii.length - 1; k++) {
    const a = radii[k], b = radii[k + 1];
    for (let i = 0; i < 4 * SEG; i++) {
      const i2 = (i + 1) % (4 * SEG);
      const pa = squareAt(a, i), pb = squareAt(a, i2);
      const pc = squareAt(b, i2), pd = squareAt(b, i);
      const ya = k === 0 ? heightAt(pa[0], pa[1]) : heightAt(pa[0], pa[1]);
      const pa3 = [pa[0], ya, pa[1]], pb3 = [pb[0], heightAt(pb[0], pb[1]), pb[1]];
      const pc3 = [pc[0], heightAt(pc[0], pc[1]), pc[1]], pd3 = [pd[0], heightAt(pd[0], pd[1]), pd[1]];
      const hi = Math.max(pa3[1], pb3[1], pc3[1], pd3[1]);
      const lo = Math.min(pa3[1], pb3[1], pc3[1], pd3[1]);
      const near = Math.hypot(pa[0] - CX, pa[1] - CZ) < 1500;
      const B = (near && hi - lo > 6.5) ? Br : Bs;
      B.quad(pa3, pb3, pc3, pd3, null,
        [groundColor(pa[0], pa[1]), groundColor(pb[0], pb[1]), groundColor(pc[0], pc[1]), groundColor(pd[0], pd[1])],
        [0, 1, 0]);
    }
  }
}

// Rock scatter: instanced, one draw call, sitting half-buried in the sand.
export function buildBoulders(material, count = 170) {
  const rnd = mulberry(77);
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const s = 0.62 + hash3(pos.getX(i) * 3.1, pos.getY(i) * 2.7, pos.getZ(i) * 4.3) * 0.7;
    pos.setXYZ(i, pos.getX(i) * s, pos.getY(i) * s * 0.62, pos.getZ(i) * s);
  }
  geo.computeVertexNormals();
  const inst = new THREE.InstancedMesh(geo, material, count);
  inst.name = 'giza-boulders';
  const d = new THREE.Object3D();
  let placed = 0, guard = 0;
  while (placed < count && guard++ < count * 12) {
    const x = CX - 900 + rnd() * 1800;
    const z = CZ - 900 + rnd() * 1800;
    const y = heightAt(x, z);
    // keep them off the pyramid floors and out of the Sphinx forecourt
    let clear = true;
    for (const key of ['khufu', 'khafre', 'menkaure']) {
      const m = MON[key];
      if (Math.abs(x - m.x) < m.baseLen * 0.75 && Math.abs(z - m.z) < m.baseWid * 0.75) clear = false;
    }
    if (Math.hypot(x - MON.sphinx.x, z - MON.sphinx.z) < 90) clear = false;
    if (!clear) continue;
    const s = 0.7 + rnd() * rnd() * 4.2;
    d.position.set(x, y - s * 0.34, z);
    d.rotation.set(rnd() * 0.4, rnd() * Math.PI * 2, rnd() * 0.4);
    d.scale.set(s, s * (0.5 + rnd() * 0.5), s * (0.7 + rnd() * 0.6));
    d.updateMatrix();
    inst.setMatrixAt(placed++, d.matrix);
  }
  inst.count = placed;
  inst.castShadow = true; inst.receiveShadow = true;
  inst.frustumCulled = false;
  return inst;
}
