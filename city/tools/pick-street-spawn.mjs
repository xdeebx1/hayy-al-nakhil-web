// يختار نقطة وقوف على محور شارع حقيقي: منتصف ضلع سكني، خلو ≥ ٦ م، وأكتر كثافة مباني حواليه
import fs from 'fs';
const DL = 0.1;
const read = (f) => fs.readFileSync(new URL('../public/la/' + f, import.meta.url));

const bb = read('buildings.bin'), nb = read('street_nodes.bin'), eb = read('street_edges.bin');
const bv = new DataView(bb.buffer, bb.byteOffset, bb.byteLength);
const n = bv.getUint32(8, true);
let o = 12;
const boxes = [];
for (let i = 0; i < n; i++) {
  o += 8; o += 2; o += 4;
  const nv = bv.getUint8(o); o += 1;
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
  for (let k = 0; k < nv; k++) {
    const x = bv.getInt32(o, true) * DL; o += 4;
    const z = bv.getInt32(o, true) * DL; o += 4;
    if (x < mnx) mnx = x; if (x > mxx) mxx = x;
    if (z < mnz) mnz = z; if (z > mxz) mxz = z;
  }
  if (nv >= 3) boxes.push([mnx, mnz, mxx, mxz]);
}
const nv2 = new DataView(nb.buffer, nb.byteOffset, nb.byteLength);
const nn = nv2.getUint32(8, true);
const nodes = new Float64Array(nn * 2);
for (let i = 0; i < nn; i++) { nodes[i*2] = nv2.getInt32(12 + i*8, true) * DL; nodes[i*2+1] = nv2.getInt32(16 + i*8, true) * DL; }
const ev = new DataView(eb.buffer, eb.byteOffset, eb.byteLength);
const en = ev.getUint32(8, true);
const edges = [];
o = 12;
for (let i = 0; i < en; i++) {
  o += 4; o += 4; const cls = ev.getUint16(o, true); o += 2; o += 2; const w = ev.getUint16(o, true) * DL; o += 2;
  const np = ev.getUint32(o, true); o += 4;
  const idx = []; for (let k = 0; k < np; k++) { idx.push(ev.getInt32(o, true)); o += 4; }
  edges.push({ cls, w, idx });
}
// شبكة مكانية للبصمات
const G = 60, grid = new Map();
const key = (ix, iz) => ix + ',' + iz;
for (const b of boxes) {
  for (let ix = Math.floor(b[0]/G); ix <= Math.floor(b[2]/G); ix++)
    for (let iz = Math.floor(b[1]/G); iz <= Math.floor(b[3]/G); iz++) {
      const k = key(ix, iz); (grid.get(k) || grid.set(k, []).get(k)).push(b);
    }
}
function dist(x, z, b) {
  const dx = Math.max(b[0] - x, 0, x - b[2]), dz = Math.max(b[1] - z, 0, z - b[3]);
  return Math.hypot(dx, dz);
}
function near(x, z, r) {
  let c = 0, mind = 1e9;
  for (let ix = Math.floor((x-r)/G); ix <= Math.floor((x+r)/G); ix++)
    for (let iz = Math.floor((z-r)/G); iz <= Math.floor((z+r)/G); iz++) {
      const arr = grid.get(key(ix, iz)); if (!arr) continue;
      for (const b of arr) { const d = dist(x, z, b); if (d < mind) mind = d; if (d <= r) c++; }
    }
  return [c, mind];
}
let best = null;
for (const e of edges) {
  if (e.cls !== 4 && e.cls !== 3) continue;            // سكني أو ثانوي صغير
  if (e.idx.length < 2) continue;
  for (let i = 0; i < e.idx.length - 1; i++) {
    const ax = nodes[e.idx[i]*2], az = nodes[e.idx[i]*2+1];
    const bx = nodes[e.idx[i+1]*2], bz = nodes[e.idx[i+1]*2+1];
    const L = Math.hypot(bx-ax, bz-az);
    if (L < 40 || L > 400) continue;
    const x = (ax+bx)/2, z = (az+bz)/2;
    const [c, mind] = near(x, z, 70);
    if (mind < 7) continue;
    const score = c - Math.abs(mind - 14) * 0.5;
    if (!best || score > best.score) best = { x, z, c, mind, L, w: e.w, cls: e.cls, dir: Math.atan2(bx-ax, bz-az), score };
  }
}
console.log(JSON.stringify(best));
