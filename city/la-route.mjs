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

function parseWidths(b) {
  const dv = new DataView(b);
  const n = dv.getUint32(8, true);
  const out = new Float32Array(n);
  let o = 12;
  for (let i = 0; i < n; i++) {
    const sug = dv.getUint16(o + 12, true) * DL;
    const conf = dv.getUint8(o + 16);
    out[i] = (conf > 0 && sug > 0) ? sug : 0;
    o += 18;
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
    const [bb, nb, eb, cls, wb] = await Promise.all([
      buf('./la/buildings.bin'), buf('./la/street_nodes.bin'),
      buf('./la/street_edges.bin'), fetch('./la/street_classes.json').then((r) => r.json()),
      buf('./la/street_widths.bin').catch(() => null),
    ]);
    const buildings = parseBuildings(bb);
    const nodes = parseNodes(nb);
    const edges = parseEdges(eb);
    const widths = wb ? parseWidths(wb) : null;
    // ارتفاع الأرض: وسيط ارتفاعات المباني في خلية ٥٠ م، تعبئة الفراغات ثم تنعيم
    const HF = (() => {
      let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9;
      for (const b of buildings) for (const p of b.pts) {
        if (p[0] < mnx) mnx = p[0]; if (p[0] > mxx) mxx = p[0];
        if (p[1] < mnz) mnz = p[1]; if (p[1] > mxz) mxz = p[1];
      }
      const CELL = 50;
      mnx -= CELL * 2; mnz -= CELL * 2; mxx += CELL * 2; mxz += CELL * 2;
      const nx = Math.ceil((mxx - mnx) / CELL) + 1, nz = Math.ceil((mxz - mnz) / CELL) + 1;
      const bins = new Array(nx * nz);
      for (const b of buildings) {
        if (!Number.isFinite(b.elev) || b.pts.length < 3) continue;
        if (b.elev < -5 || b.elev > 700) continue;   // قيم شاذة في المصدر: أرض لوس أنجلوس بين ٠ و٦٠٠ م
        let cx = 0, cz = 0;
        for (const p of b.pts) { cx += p[0]; cz += p[1]; }
        cx /= b.pts.length; cz /= b.pts.length;
        const ix = Math.min(nx - 1, Math.max(0, Math.floor((cx - mnx) / CELL)));
        const iz = Math.min(nz - 1, Math.max(0, Math.floor((cz - mnz) / CELL)));
        const k = iz * nx + ix;
        (bins[k] || (bins[k] = [])).push(b.elev);
      }
      const H = new Float32Array(nx * nz);
      const known = new Uint8Array(nx * nz);
      for (let i = 0; i < H.length; i++) {
        const a = bins[i]; if (!a) continue;
        a.sort((x, y) => x - y); H[i] = a[a.length >> 1]; known[i] = 1;
      }
      for (let i = 0; i < H.length; i++) if (known[i]) H[i] = Math.min(700, Math.max(-5, H[i]));
      for (let pass = 0; pass < 500; pass++) {
        let added = 0;
        const snap = H.slice(), ks = known.slice();
        for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
          const i = iz * nx + ix;
          if (ks[i]) continue;
          let sm = 0, c = 0;
          for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
            const jx = ix + dx, jz = iz + dz;
            if (jx < 0 || jz < 0 || jx >= nx || jz >= nz) continue;
            const j = jz * nx + jx; if (!ks[j]) continue; sm += snap[j]; c++;
          }
          if (c) { H[i] = sm / c; known[i] = 1; added++; }
        }
        if (!added) break;
      }
      for (let pass = 0; pass < 3; pass++) {
        const snap = H.slice();
        for (let iz = 1; iz < nz - 1; iz++) for (let ix = 1; ix < nx - 1; ix++) {
          const i = iz * nx + ix;
          H[i] = (snap[i] * 4 + snap[i - 1] + snap[i + 1] + snap[i - nx] + snap[i + nx]) / 8;
        }
      }
      const at = (x, z) => {
        const fx = Math.min(nx - 1.001, Math.max(0, (x - mnx) / CELL));
        const fz = Math.min(nz - 1.001, Math.max(0, (z - mnz) / CELL));
        const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
        const a = H[iz * nx + ix], b2 = H[iz * nx + ix + 1];
        const c2 = H[(iz + 1) * nx + ix], d2 = H[(iz + 1) * nx + ix + 1];
        const v = (a * (1 - tx) + b2 * tx) * (1 - tz) + (c2 * (1 - tx) + d2 * tx) * tz;
        return Math.min(700, Math.max(-5, v));
      };
      return { nx, nz, CELL, mnx, mnz, H, at };
    })();

    let ROADY = 0;
    // نقطة وقوف مُثبتة بالأرقام (tools/find-spawn.mjs): شارع سكني، خلو ١٤٫٤ م من أي بصمة
    const q = new URLSearchParams(location.search);
    const SPAWN = [624.85, 380.6];   // tools/pick-street-spawn.mjs: منتصف ضلع على محور شارع، ١٠٧ مبنى داخل ٧٠ م، خلو ٧٫٥ م
    let localElev = HF.at(SPAWN[0], SPAWN[1]);
    // نتجه على طول أقرب شارع
    let bd = 1e9, dir = 0;
    for (const e of edges) {
      for (let i = 0; i < e.idx.length - 1; i++) {
        const ax = nodes[e.idx[i] * 2], az = nodes[e.idx[i] * 2 + 1];
        const bx = nodes[e.idx[i + 1] * 2], bz = nodes[e.idx[i + 1] * 2 + 1];
        const d = Math.hypot(ax - SPAWN[0], az - SPAWN[1]);
        if (d < bd) { bd = d; dir = Math.atan2(bx - ax, bz - az); }
      }
    }
    ROADY = localElev + 0.06;
    var __spawn = { x: SPAWN[0], z: SPAWN[1], y: localElev, dir };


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
    if (typeof __spawn !== 'undefined') {
      camera.position.set(__spawn.x, __spawn.y + 1.7, __spawn.z);
      camera.rotation.set(0.0, __spawn.dir, 0);
    }

    scene.add(new THREE.HemisphereLight(0xd8e6ee, 0xb9a888, 1.5));
    const sun = new THREE.DirectionalLight(0xfff3e2, 2.5);
    sun.position.set(-600, 900, 500);
    scene.add(sun);

    // مستوى الأرض الوسيط من الارتفاعات نفسها — الأرض مش مسطحة، والمستوى ده أول تمرير
    const elevs = buildings.map((b) => b.elev).filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
    const GROUND = elevs.length ? Math.round(elevs[Math.floor(elevs.length / 2)]) : 85;
    const tpos = new Float32Array(HF.nx * HF.nz * 3);
    for (let iz = 0; iz < HF.nz; iz++) for (let ix = 0; ix < HF.nx; ix++) {
      const i = iz * HF.nx + ix;
      tpos[i * 3] = HF.mnx + ix * HF.CELL;
      tpos[i * 3 + 1] = HF.H[i];
      tpos[i * 3 + 2] = HF.mnz + iz * HF.CELL;
    }
    const tidx = [];
    for (let iz = 0; iz < HF.nz - 1; iz++) for (let ix = 0; ix < HF.nx - 1; ix++) {
      const a = iz * HF.nx + ix, b2 = a + 1, c2 = a + HF.nx, d2 = c2 + 1;
      tidx.push(a, c2, b2, b2, c2, d2);
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(tpos, 3));
    tg.setIndex(tidx);
    tg.computeVertexNormals();
    const ground = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ color: 0xbfae94, roughness: 1, flatShading: false }));
    scene.add(ground);

    // مباني: نمرّر مرة واحدة، ونجمّع في ثلاث فئات ارتفاع
    const buckets = [[], [], []];
    let maxH = 0;
    for (const b of buildings) {
      if (b.pts.length < 3) continue;
      const h = Math.max(2.5, Math.min(b.h, 320));
      maxH = Math.max(maxH, h);
      const k = h > 60 ? 2 : h > 18 ? 1 : 0;
      let cx = 0, cz = 0;
      for (const p of b.pts) { cx += p[0]; cz += p[1]; }
      cx /= b.pts.length; cz /= b.pts.length;
      const top = (b.elev || GROUND) + h;
      const base = Math.min(b.elev || GROUND, HF.at(cx, cz)) - 2.5;
      buckets[k].push(prismGeo(b.pts, top - base, base));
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
    let measuredW = 0;
    for (let ei = 0; ei < edges.length; ei++) {
      const e = edges[ei];
      const mw = widths && widths[ei] > 0 ? widths[ei] : 0;
      if (mw) measuredW++;
      const w = Math.max(2, mw || e.w);
      for (let i = 0; i < e.idx.length - 1; i++) {
        const a = e.idx[i] * 2, b = e.idx[i + 1] * 2;
        const ax = nodes[a], az = nodes[a + 1], bx = nodes[b], bz = nodes[b + 1];
        const dx = bx - ax, dz = bz - az;
        const len = Math.hypot(dx, dz) || 1;
        const nx = (-dz / len) * w / 2, nz = (dx / len) * w / 2;
        const ay = HF.at(ax, az) + 0.35, by = HF.at(bx, bz) + 0.35;
        roadPos.push(ax + nx, ay, az + nz, ax - nx, ay, az - nz, bx + nx, by, bz + nz);
        roadPos.push(ax - nx, ay, az - nz, bx - nx, by, bz - nz, bx + nx, by, bz + nz);
      }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
    rg.computeVertexNormals();
    const roadMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: 0x4a4a4c, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const roadMesh = new THREE.Mesh(rg, roadMat);
    roadMesh.frustumCulled = false;
    scene.add(roadMesh);
    window.__roadTris = roadPos.length / 9;
    window.__measuredW = measuredW;
    rg.computeBoundingBox();
    const RB = rg.boundingBox;
    window.__roadBox = RB ? [RB.min.x, RB.min.y, RB.min.z, RB.max.x, RB.max.y, RB.max.z].map((v) => Math.round(v)).join(',') : 'none';
    let __nan = 0;
    for (let i = 0; i < roadPos.length; i++) if (!Number.isFinite(roadPos[i])) __nan++;
    window.__roadNan = __nan;
    if (q.get('debug') === 'roads') { roadMat.color.set(0xff0000); roadMat.depthTest = false; roadMat.depthWrite = false; roadMesh.renderOrder = 999; }

    if (q.get('top') === '1') {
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
      let k = 0;
      const stop = Number(q.get('frames')) || 3;
      const again = () => { if (k++ < stop) { requestAnimationFrame(again); renderer.render(scene, oc); } };
      again();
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
      if (frames === 1) setHud((q.get('debug') === 'roads' ? 'ROADS box ' + window.__roadBox + ' nan ' + window.__roadNan + ' cam ' + camera.position.toArray().map((v) => Math.round(v)).join(',') + ' · ' : '') + buildings.length + ' مبنى · ' + edges.length + ' شارع · ' + Math.round(window.__roadTris || 0) + ' مثلث طريق · ' + (window.__measuredW || 0) + ' عرض مقيس · ارتفاع ' + Math.round(localElev) + 'م' +
        (typeof __COMMIT__ !== 'undefined' ? ' · ' + __COMMIT__ : ''));
    };
    requestAnimationFrame(loop);
  } catch (e) {
    setHud('تعذّر تحميل لوس أنجلوس: ' + (e && e.message ? e.message : String(e)));
  }
}
main();
