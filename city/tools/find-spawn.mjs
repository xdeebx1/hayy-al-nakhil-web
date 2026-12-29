// يختار نقطة توقف مضمونة: على شارع سكني، ٦ متر على الأقل من أي بصمة.
import { readFileSync } from 'node:fs';

const DL = 0.1;
const bbuf = readFileSync('public/la/buildings.bin');
const dv = new DataView(bbuf.buffer, bbuf.byteOffset, bbuf.byteLength);
const nB = dv.getUint32(8, true);
const boxes = [];
let o = 12;
for (let i = 0; i < nB; i++) {
  o += 8;
  const h = dv.getUint16(o, true) * DL; o += 2;
  const elev = dv.getInt32(o, true) * DL; o += 4;
  const nv = dv.getUint8(o); o += 1;
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
  for (let k = 0; k < nv; k++) {
    const x = dv.getInt32(o, true) * DL; o += 4;
    const z = dv.getInt32(o, true) * DL; o += 4;
    if (x < mnx) mnx = x; if (x > mxx) mxx = x;
    if (z < mnz) mnz = z; if (z > mxz) mxz = z;
  }
  boxes.push({ mnx, mxx, mnz, mxz, h, elev });
}

const nbuf = readFileSync('public/la/street_nodes.bin');
const ndv = new DataView(nbuf.buffer, nbuf.byteOffset, nbuf.byteLength);
const nN = ndv.getUint32(8, true);
const nodes = new Float32Array(nN * 2);
o = 12;
for (let i = 0; i < nN; i++) { nodes[i * 2] = ndv.getInt32(o, true) * DL; o += 4; nodes[i * 2 + 1] = ndv.getInt32(o, true) * DL; o += 4; }

const ebuf = readFileSync('public/la/street_edges.bin');
const edv = new DataView(ebuf.buffer, ebuf.byteOffset, ebuf.byteLength);
const nE = edv.getUint32(8, true);
const edges = [];
o = 12;
for (let i = 0; i < nE; i++) {
  o += 4; o += 4;
  const cls = edv.getUint16(o, true); o += 2;
  o += 2;
  const w = edv.getUint16(o, true) * DL; o += 2;
  const np = edv.getUint32(o, true); o += 4;
  const idx = [];
  for (let k = 0; k < np; k++) { idx.push(edv.getInt32(o, true)); o += 4; }
  edges.push({ cls, w, idx });
}

// شبكة مكانية بسيطة للبصمات
const CELL = 100;
const grid = new Map();
const key = (ix, iz) => ix + ',' + iz;
for (const b of boxes) {
  for (let ix = Math.floor(b.mnx / CELL); ix <= Math.floor(b.mxx / CELL); ix++) {
    for (let iz = Math.floor(b.mnz / CELL); iz <= Math.floor(b.mxz / CELL); iz++) {
      const k = key(ix, iz);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(b);
    }
  }
}
function clearance(x, z) {
  let best = 1e9;
  const ix = Math.floor(x / CELL), iz = Math.floor(z / CELL);
  for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) {
    const list = grid.get(key(ix + a, iz + c));
    if (!list) continue;
    for (const b of list) {
      const dx = Math.max(b.mnx - x, 0, x - b.mxx);
      const dz = Math.max(b.mnz - z, 0, z - b.mxz);
      const d = Math.hypot(dx, dz);
      if (d < best) best = d;
    }
  }
  return best;
}

// شوارع سكنية بعرض ٧–١٢ م، ونبني عليها معايير: خلو ≥ ٧ م، ومتوسط ارتفاعات الجوار ≤ ١٢ م
const cands = [];
for (const e of edges) {
  if (e.w < 7 || e.w > 13) continue;
  if (e.idx.length < 2) continue;
  for (const ni of e.idx) {
    const x = nodes[ni * 2], z = nodes[ni * 2 + 1];
    if (Math.abs(x) > 4000 || Math.abs(z) > 3500) continue;
    const c = clearance(x, z);
    if (c < 7 || c > 22) continue;
    let hs = 0, n = 0;
    const ix = Math.floor(x / CELL), iz = Math.floor(z / CELL);
    for (let a = -2; a <= 2; a++) for (let cc = -2; cc <= 2; cc++) {
      const list = grid.get(key(ix + a, iz + cc));
      if (!list) continue;
      for (const b of list) { hs += b.h; n++; }
    }
    const avgH = n ? hs / n : 99;
    if (avgH > 12 || avgH < 3) continue;
    if (n < 25) continue;                       // لازم يكون في حي مبني حواليه
    cands.push({ x, z, c, avgH, n });
  }
}
cands.sort((a, b) => (b.n - a.n) + (a.avgH - b.avgH) * 20);
const top = cands.slice(0, 8);
console.log(JSON.stringify({ candidates: top.length, best: top.map((t) => ({ x: +t.x.toFixed(1), z: +t.z.toFixed(1), clear: +t.c.toFixed(1), avgH: +t.avgH.toFixed(1), near: t.n })) }, null, 1));
