import * as THREE from 'three';
import { createGroundKit } from '../src/kit.js';
import { createStreetNetwork } from '../src/segments.js';

const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 3000);

const TEX_BASE = q.get('tex') === 'half' ? new URL('../textures_half/', import.meta.url).href : undefined;
const kit = createGroundKit({ basePath: TEX_BASE, scene, renderer, length: 8, roadWidth: 7.2, walkWidth: 3.4 });
for (const c of [...kit.group.children]) {
  if (c.name === 'ground') continue;
  if (c.isMesh && c.material && c.material.type === 'ShaderMaterial') continue;
  c.visible = false;
}

// ---------------------------------------------------------------- the real survey
const data = await fetch(new URL('./data/real-junctions.json', import.meta.url)).then((r) => r.json());

const net = createStreetNetwork(kit, { renderer });
const log = [];

function simplify(pts, minStep = 6.0) {          // the survey doubles back within half a metre at node C
  const out = [];
  for (const p of pts) if (!out.length || Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) > minStep) out.push(p);
  return out;
}
function sameReverse(a, b, tol = 6) {              // s14 and s15 are one street traced twice, reversed
  const a0 = a.centreline[0], a1 = a.centreline[a.centreline.length - 1];
  const b0 = b.centreline[0], b1 = b.centreline[b.centreline.length - 1];
  const d = (p, r) => Math.hypot(p[0] - r[0], p[1] - r[1]);
  return d(a0, b1) < tol && d(a1, b0) < tol && Math.abs(a.width_m - b.width_m) < 6;
}

function segDist(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2));
  return Math.hypot(p[0] - (a[0] + dx * t), p[1] - (a[1] + dz * t));
}
const distToLine = (p, poly) => Math.min(...poly.slice(1).map((q, i) => segDist(p, poly[i], q)));

const seen = [];
const streets = data.streets || {};
const live = [];
for (const [id, st] of Object.entries(streets)) {
  if (seen.some((o) => sameReverse(o, st))) { log.push('duplicate reversed centreline skipped: ' + id); continue; }
  seen.push(st);
  live.push({ id, w: st.width_m, pts: simplify(st.centreline) });
}
// a street ending on another street's middle is a T: the through street gets a vertex there too, or
// the side street's pavement runs across the carriageway untrimmed
function insertOnPolyline(poly, p) {
  let best = { d: Infinity, i: -1, q: null };
  for (let i = 1; i < poly.length; i++) {
    const a = poly[i - 1], b = poly[i];
    const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2));
    const q = [a[0] + dx * t, a[1] + dz * t];
    const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (d < best.d) best = { d, i, q };
  }
  if (best.i < 0 || best.d > 1.4) return;
  if (Math.hypot(best.q[0] - poly[best.i - 1][0], best.q[1] - poly[best.i - 1][1]) < 1.0) return;
  if (Math.hypot(best.q[0] - poly[best.i][0], best.q[1] - poly[best.i][1]) < 1.0) return;
  poly.splice(best.i, 0, best.q);
}
for (const st of live) {
  for (const end of [st.pts[0], st.pts[st.pts.length - 1]]) {
    for (const o of live) if (o !== st) insertOnPolyline(o.pts, end);
  }
}

// a junction is where two streets meet, so a street is split there and nowhere else: the survey's
// intermediate points are bends, and a bend is not a junction
for (const st of live) {
  const marks = st.pts.map((p, i) => {
    const end = i === 0 || i === st.pts.length - 1;
    return end || live.some((o) => o !== st && distToLine(p, o.pts) < 1.4);
  });
  let run = [];
  for (let i = 0; i < st.pts.length; i++) {
    run.push(st.pts[i]);
    if (marks[i] && run.length >= 2) { st.runs = st.runs || []; st.runs.push(run); run = [st.pts[i]]; }
  }
  if (run.length >= 2) { st.runs = st.runs || []; st.runs.push(run); }
}
let nseg = 0;
for (const st of live) {
  const w = st.w, walk = w >= 10 ? 3.2 : w >= 6 ? 2.2 : 0, surface = w <= 4.5 ? 'dirt' : 'asphalt';
  for (const run of st.runs || []) {
    net.addSegment({ id: st.id + '-' + nseg++, points: run, roadWidth: w, walk, kerbW: 0.16, kerbH: 0.16, surface });
  }
}
const built = net.build();
scene.add(built.group);
// the kit's ground is 700 m: the survey spans about 1200 m, so a district needs a bigger surface
const gnd = kit.group.getObjectByName('ground');
if (gnd) { gnd.scale.set(3, 3, 1); kit.textures.earth.repeat.set(120, 120); }

// ---------------------------------------------------------------- test buildings, from wall lines only
const bMat = new THREE.MeshStandardMaterial({ color: 0x9c9488, roughness: 0.93, metalness: 0 });
const bMat2 = new THREE.MeshStandardMaterial({ color: 0x8b8377, roughness: 0.95, metalness: 0 });
let s = 5;
const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const faceCheck = [];
for (const line of (q.get('boxes') === '0' ? [] : built.wallLines)) {
  if (line.length < 16 || line.walkWidth < 1) continue;
  const [ox, oy, oz] = line.origin, [dx, , dz] = line.dir, [nx, , nz] = line.normal;
  let t = 6;
  while (t < line.length - 9) {
    const w = 7 + r() * 8, h = 6 + r() * 10, d = 8 + r() * 7;
    // the face sits ON the wall line and the mass goes outward along +normal: a building at origin
    // must sit behind the kerb, not over it
    const cx = ox + dx * (t + w / 2) + nx * (d / 2);
    const cz = oz + dz * (t + w / 2) + nz * (d / 2);
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), r() > 0.5 ? bMat : bMat2);
    b.position.set(cx, h / 2, cz);
    b.rotation.y = Math.atan2(nx, nz);
    b.castShadow = true; b.receiveShadow = true;
    scene.add(b);
    faceCheck.push({ seg: line.segment, faceOff: 0, back: d });
    t += w + 2 + r() * 3;
  }
}

// ---------------------------------------------------------------- camera: one junction or the whole district
const nodeName = (q.get('node') || 'all').toUpperCase();
const R = parseFloat(q.get('r') || '0'), Y = parseFloat(q.get('y') || '0'), A = parseFloat(q.get('a') || '40');
const eye = q.get('eye') === '1';
const tn = (data.test_nodes || []).find((n) => n.node === nodeName);
if (tn) {
  const n = built.nodes.reduce((best, c) => (Math.hypot(c.p[0] - tn.at[0], c.p[1] - tn.at[1]) < Math.hypot(best.p[0] - tn.at[0], best.p[1] - tn.at[1]) ? c : best), built.nodes[0]);
  const rad = (A * Math.PI) / 180;
  const dist = R || (eye ? 13 : 46), hgt = eye ? 1.65 : Y || 24;
  if (q.get('top') === '1') {
    camera.position.set(n.p[0], Y || 46, n.p[1] + 0.02);
    camera.lookAt(n.p[0], 0, n.p[1]);
  } else {
    camera.position.set(n.p[0] + Math.cos(rad) * dist, hgt, n.p[1] + Math.sin(rad) * dist);
    camera.lookAt(n.p[0], eye ? 1.5 : 0.4, n.p[1]);
  }
  window.__target = [n.p[0], n.p[1]];
} else {
  camera.position.set(parseFloat(q.get('cx') || '20'), parseFloat(q.get('cy') || '330'), parseFloat(q.get('cz') || '120'));
  camera.lookAt(0, 0, -160);
}
const clock = new THREE.Clock();
function frame() {
  const t = clock.getElapsedTime();
  kit.update(t);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
frame();

window.__net = built;
window.__log = log;
window.__check = () => {
  // does every wall line sit outside its own kerb? distance from the wall line to its centreline
  let worst = Infinity, under = 0;
  for (const l of built.wallLines) {
    if (l.walkWidth < 0.5) continue;              // a dirt lane has no pavement to sit behind
    const seg = built.segments.find((x) => (x.id || null) === l.segment || l.segment === null);
    if (!seg) continue;
    const poly = seg.pts || [seg.a.p, seg.b.p];
    const dist = distToLine([l.origin[0], l.origin[2]], poly);
    const need = seg.roadWidth / 2 + seg.kerbW + (seg.walk || 0);
    const clear = dist - need;
    if (clear < -0.01) under++;
    worst = Math.min(worst, clear);
  }
  return { wallLines: built.wallLines.length, segments: built.segments.length, nodes: built.nodes.length,
    worstWallLineClearance: +worst.toFixed(3), wallLinesUnderKerb: under, maxAniso: renderer.capabilities.getMaxAnisotropy(), log };
};
