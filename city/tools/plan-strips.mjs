import { readFileSync } from 'node:fs';
import { planStrips } from '../la-strips.mjs';
const DL = 0.1;
const rd = (p) => readFileSync(new URL(p, import.meta.url));
const parseNodes = (b) => { const dv = new DataView(b.buffer, b.byteOffset); const n = dv.getUint32(8, true); const o2 = new Float32Array(n * 2); let o = 12;
  for (let i = 0; i < n; i++) { o2[i * 2] = dv.getInt32(o, true) * DL; o2[i * 2 + 1] = dv.getInt32(o + 4, true) * DL; o += 8; } return o2; };
const parseEdges = (b) => { const dv = new DataView(b.buffer, b.byteOffset); const n = dv.getUint32(8, true); const out = []; let o = 12;
  for (let i = 0; i < n; i++) { const a = dv.getInt32(o, true); o += 4; const z = dv.getInt32(o, true); o += 4; const cls = dv.getUint16(o, true); o += 2; o += 2;
    const w = dv.getUint16(o, true) * DL; o += 2; const np = dv.getUint32(o, true); o += 4; const idx = [];
    for (let k = 0; k < np; k++) { idx.push(dv.getInt32(o, true)); o += 4; } out.push({ a, z, cls, w, idx }); } return out; };
const parseWidths = (b) => { const dv = new DataView(b.buffer, b.byteOffset); const n = dv.getUint32(8, true); const out = new Float32Array(n); let o = 12;
  for (let i = 0; i < n; i++) { const sug = dv.getUint16(o + 12, true) * DL; const conf = dv.getUint8(o + 16); out[i] = (conf > 0 && sug > 0) ? sug : 0; o += 18; } return out; };
const nodes = parseNodes(rd('../public/la/street_nodes.bin'));
const edges = parseEdges(rd('../public/la/street_edges.bin'));
const widths = parseWidths(rd('../public/la/street_widths.bin'));
const SPAWN = [624.85, 380.6];
const plan = planStrips({ nodes, edges, widths, spawn: SPAWN });
console.log(JSON.stringify({ count: plan.length, total: Math.round(plan.reduce((a, b) => a + b.length, 0)),
  plan: plan.map((s) => ({ len: Math.round(s.length), w: +s.width.toFixed(1), d: Math.round(s.fromSpawn), x: Math.round(s.x), z: Math.round(s.z) })) }, null, 0));
console.log('spawnSeg', JSON.stringify(plan.spawnSeg));
for (const [i, r] of plan.entries()) {
  console.log(i, 'd=' + Math.round(r.fromSpawn), 'len=' + Math.round(r.length), 'w=' + r.width.toFixed(1),
    'wMin=' + r.wMin.toFixed(1), 'wMax=' + r.wMax.toFixed(1),
    'segs=' + r.segs.map((s) => s.ei + ':' + s.w.toFixed(1)).join(' '));
}
