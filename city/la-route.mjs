// لوس أنجلوس الحقيقية: بصمات بارتفاعات مقيسة وشبكة شوارع بعرضها الحقيقي.
import * as THREE from 'three';

const root = document.getElementById('la-root');
const hud = document.getElementById('la-hud');
const setHud = (t) => { if (hud) hud.textContent = t; };
const DL = 0.1;

async function buf(path) {
  const r = await fetch(path, { cache: 'no-cache' });
  if (!r.ok) throw new Error(path + ' ' + r.status);
  return r.arrayBuffer();
}

function parseBuildings(b) {
  const dv = new DataView(b);
  const n = dv.getUint32(8, true);
  const out = [];
  let o = 12;
  for (let i = 0; i < n; i++) {
    o += 8;                                   // bld_id
    const h = dv.getUint16(o, true) * DL; o += 2;
    const elev = dv.getInt32(o, true) * DL; o += 4;
    const nv = dv.getUint8(o); o += 1;
    const pts = [];
    for (let k = 0; k < nv; k++) {
      const x = dv.getInt32(o, true) * DL; o += 4;
      const y = dv.getInt32(o, true) * DL; o += 4;
      pts.push([x, y]);
    }
    out.push({ h, elev, pts });
  }
  return out;
}

function parseNodes(b) {
  const dv = new DataView(b);
  const n = dv.getUint32(8, true);
  const out = new Float32Array(n * 2);
  let o = 12;
  for (let i = 0; i < n; i++) { out[i * 2] = dv.getInt32(o, true) * DL; out[i * 2 + 1] = dv.getInt32(o + 4, true) * DL; o += 8; }
  return out;
}

function parseEdges(b) {
  const dv = new DataView(b);
  const n = dv.getUint32(8, true);
  const out = [];
  let o = 12;
  for (let i = 0; i < n; i++) {
    const a = dv.getInt32(o, true); o += 4;
    const z = dv.getInt32(o, true); o += 4;
    const cls = dv.getUint16(o, true); o += 2;
    o += 2;                                   // name_id
    const w = dv.getUint16(o, true) * DL; o += 2;
    const np = dv.getUint32(o, true); o += 4;
    const idx = [];
    for (let k = 0; k < np; k++) { idx.push(dv.getInt32(o, true)); o += 4; }
    out.push({ a, z, cls, w, idx });
  }
  return out;
}

function prismGeo(pts, h, y0) {
  // سقف + جدران، مثلثات مباشرة — أسرع من ExtrudeGeometry لعشرات الآلاف
  const pos = [];
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    area += p[0] * q[1] - q[0] * p[1];
  }
  const sgn = area < 0 ? -1 : 1;
  for (let i = 1; i < n - 1; i++) {
    const a = pts[0], b = pts[i], c = pts[i + 1];
    if (sgn > 0) pos.push(a[0], y0 + h, a[1], b[0], y0 + h, b[1], c[0], y0 + h, c[1]);
    else pos.push(a[0], y0 + h, a[1], c[0], y0 + h, c[1], b[0], y0 + h, b[1]);
  }
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    pos.push(p[0], y0, p[1], q[0], y0, q[1], q[0], y0 + h, q[1]);
    pos.push(p[0], y0, p[1], q[0], y0 + h, q[1], p[0], y0 + h, p[1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function inside(pts, x, z) {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], zi = pts[i][1], xj = pts[j][0], zj = pts[j][1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi || 1e-9) + xi) hit = !hit;
  }
  return hit;
}

async function main() {
  try {
    const [bb, nb, eb, cls] = await Promise.all([
      buf('./la/buildings.bin'), buf('./la/street_nodes.bin'),
      buf('./la/street_edges.bin'), fetch('./la/street_classes.json').then((r) => r.json()),
    ]);
    const buildings = parseBuildings(bb);
    const nodes = parseNodes(nb);
    const edges = parseEdges(eb);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(1);
    renderer.setSize(innerWidth, innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    root.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xbcd0dd);
    scene.fog = new THREE.Fog(0xc6d4dc, 900, 6000);
    const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.2, 12000);
    camera.rotation.order = 'YXZ';

    scene.add(new THREE.HemisphereLight(0xd8e6ee, 0xb9a888, 1.5));
    const sun = new THREE.DirectionalLight(0xfff3e2, 2.5);
    sun.position.set(-600, 900, 500);
    scene.add(sun);

    // مستوى الأرض الوسيط من الارتفاعات نفسها — الأرض مش مسطحة، والمستوى ده أول تمرير
    const elevs = buildings.map((b) => b.elev).filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
    const GROUND = elevs.length ? Math.round(elevs[Math.floor(elevs.length / 2)]) : 85;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000),
      new THREE.MeshStandardMaterial({ color: 0xbfae94, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    // المستوى تحت الكاميرا مش الوسيط: لو الكاميرا تحت المستوى، السما بتبان من تحت الأرض
    ground.position.y = 0;
    scene.add(ground);

    // مباني: نمرّر مرة واحدة، ونجمّع في ثلاث فئات ارتفاع
    const buckets = [[], [], []];
    let maxH = 0;
    for (const b of buildings) {
      if (b.pts.length < 3) continue;
      const h = Math.max(2.5, Math.min(b.h, 320));
      maxH = Math.max(maxH, h);
      const k = h > 60 ? 2 : h > 18 ? 1 : 0;
      buckets[k].push(prismGeo(b.pts, h, b.elev || GROUND));
    }
    const colors = [0xd6c8b0, 0xc8b79c, 0x8f9aa6];
    buckets.forEach((geos, i) => {
      if (!geos.length) return;
      let n = 0;
      for (const g of geos) n += g.attributes.position.count;
      const pos = new Float32Array(n * 3);
      let o = 0;
      for (const g of geos) { pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      merged.computeVertexNormals();
      scene.add(new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.95, flatShading: true })));
    });

    // شوارع: شرائط بعرضها الحقيقي
    const roadPos = [];
    for (const e of edges) {
      const w = Math.max(2, e.w);
      for (let i = 0; i < e.idx.length - 1; i++) {
        const a = e.idx[i] * 2, b = e.idx[i + 1] * 2;
        const ax = nodes[a], az = nodes[a + 1], bx = nodes[b], bz = nodes[b + 1];
        const dx = bx - ax, dz = bz - az;
        const len = Math.hypot(dx, dz) || 1;
        const nx = (-dz / len) * w / 2, nz = (dx / len) * w / 2;
        roadPos.push(ax + nx, GROUND + 0.05, az + nz, ax - nx, GROUND + 0.05, az - nz, bx + nx, GROUND + 0.05, bz + nz);
        roadPos.push(ax - nx, GROUND + 0.05, az - nz, bx - nx, GROUND + 0.05, bz - nz, bx + nx, GROUND + 0.05, bz + nz);
      }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
    rg.computeVertexNormals();
    scene.add(new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: 0x8a8781, roughness: 1 })));

    // التوقف عند 7th و Figueroa: شارع حقيقي والأبراج قدامه
    const q = new URLSearchParams(location.search);
    const SPAWN = [-1245, -1493];      // 7th & Figueroa في إحداثيات القطع
    const TOWER = [-876, -1240];
    let localElev = GROUND, be = 1e9;
    for (const b of buildings) {
      const cx = b.pts[0][0], cz = b.pts[0][1];
      const d = (cx - SPAWN[0]) * (cx - SPAWN[0]) + (cz - SPAWN[1]) * (cz - SPAWN[1]);
      if (d < be) { be = d; localElev = b.elev; }
    }
    // نختار نقطة شارع مُثبت إنها بره كل بصمة — مش تخمين
    let clear = null;
    const near = buildings.filter((b) => Math.abs(b.pts[0][0] - SPAWN[0]) < 400 && Math.abs(b.pts[0][1] - SPAWN[1]) < 400);
    for (const e of edges) {
      for (const ni of e.idx) {
        const x = nodes[ni * 2], z = nodes[ni * 2 + 1];
        if (Math.abs(x - SPAWN[0]) > 400 || Math.abs(z - SPAWN[1]) > 400) continue;
        let blocked = false;
        for (const b of near) { if (inside(b.pts, x, z)) { blocked = true; break; } }
        if (!blocked) { clear = [x, z]; break; }
      }
      if (clear) break;
    }
    if (clear) { SPAWN[0] = clear[0]; SPAWN[1] = clear[1]; }
    // لو مفيش نقطة مضمونة، نرفع الكاميرا ٣٠ متر فوق الأرض المحلية بدل ما نقف جوّه حيط
    camera.position.set(SPAWN[0], localElev + (clear ? 1.6 : 30), SPAWN[1]);
    ground.position.y = localElev - 0.5;
    camera.rotation.set(0.02, Math.atan2(TOWER[0] - SPAWN[0], TOWER[1] - SPAWN[1]), 0);

    if (q.get('top') === '1') {
      // نظرة عمودية على القطع كله: مقارنة مع المعاينة اللي عملها وكيل الداتا
      let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
      for (const b of buildings) for (const p2 of b.pts) {
        if (p2[0] < mnx) mnx = p2[0]; if (p2[0] > mxx) mxx = p2[0];
        if (p2[1] < mnz) mnz = p2[1]; if (p2[1] > mxz) mxz = p2[1];
      }
      const cx0 = (mnx + mxx) / 2, cz0 = (mnz + mxz) / 2;
      const halfW = Math.max(mxx - mnx, mxz - mnz) * 0.55;
      const oc = new THREE.OrthographicCamera(-halfW, halfW, halfW, -halfW, 1, 20000);
      oc.position.set(cx0, 3000, cz0);
      oc.lookAt(cx0, 0, cz0);
      oc.updateProjectionMatrix();
      renderer.render(scene, oc);
      const stop = Number(q.get('frames')) || 2;
      let k = 0;
      const again = () => { if (k++ < stop) { requestAnimationFrame(again); renderer.render(scene, oc); } };
      requestAnimationFrame(again);
      setHud('منظر عمودي · ' + buildings.length + ' مبنى · ' + edges.length + ' شارع' +
        (typeof __COMMIT__ !== 'undefined' ? ' · ' + __COMMIT__ : ''));
      return;
    }

    const cv = renderer.domElement;
    const keys = {};
    let drag = null, yaw = camera.rotation.y, pitch = camera.rotation.x;
    addEventListener('keydown', (e) => { keys[e.code] = true; });
    addEventListener('keyup', (e) => { keys[e.code] = false; });
    cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; });
    cv.addEventListener('pointermove', (e) => {
      if (!drag) return;
      yaw -= (e.clientX - drag.x) * 0.003;
      pitch = Math.max(-1.2, Math.min(0.9, pitch - (e.clientY - drag.y) * 0.0026));
      drag = { x: e.clientX, y: e.clientY };
    });
    addEventListener('pointerup', () => { drag = null; });
    addEventListener('resize', () => {
      renderer.setSize(innerWidth, innerHeight);
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
    });

    const stopAfter = Number(new URLSearchParams(location.search).get('frames')) || 0;
    let frames = 0, last = performance.now();
    const loop = (t) => {
      if (stopAfter && frames >= stopAfter) return;
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, (t - last) / 1000 || 0);
      last = t;
      const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
      const r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
      const sp = keys.ShiftLeft ? 40 : 12;
      const s = Math.sin(yaw), c = Math.cos(yaw);
      camera.position.x += (-s * f + c * r) * sp * dt;
      camera.position.z += (-c * f - s * r) * sp * dt;
      camera.rotation.set(pitch, yaw, 0);
      renderer.render(scene, camera);
      frames++;
      if (frames === 1) setHud(buildings.length + ' مبنى · ' + edges.length + ' شارع · أعلى ' + Math.round(maxH) + 'م' +
        (typeof __COMMIT__ !== 'undefined' ? ' · ' + __COMMIT__ : ''));
    };
    requestAnimationFrame(loop);
  } catch (e) {
    setHud('تعذّر تحميل لوس أنجلوس: ' + (e && e.message ? e.message : String(e)));
  }
}
main();
