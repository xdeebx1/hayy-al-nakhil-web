// لوس أنجلوس الحقيقية: بصمات بارتفاعات مقيسة وشبكة شوارع بعرضها الحقيقي.
import * as THREE from 'three';
import { createGroundKit } from '../ground/src/kit.js';
import { TIME_PRESETS } from '../ground/src/lighting.js';
import { planStrips } from './la-strips.mjs';
import { buildFacades } from './la-facades.mjs';
import { pbr, setTile, albedo } from './la-tex.mjs';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { createResidentialKit } from '../ground/src/residential.js';
import { createVegetationProvider, createTree } from '../ground/src/vegetation/index.js';
import { createShopfrontStrip } from '../ground/src/shopfront.js';
import { loadSignTextures } from '../ground/src/textures.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { speciesOf, crownRadiusOf } from '../ground/src/vegetation/species.js';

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
  // سقف + جدران، مثلثات مباشرة — أسرع من ExtrudeGeometry لعشرات الآلاف.
  // مع إحداثيات نسيج بالأمتار حتى تتكرر خامة الجدار بمقياس حقيقي على كل مبنى.
  const pos = [], uv = [];
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    area += p[0] * q[1] - q[0] * p[1];
  }
  const sgn = area < 0 ? -1 : 1;
  const T = 0.25;                                  // تكرار الخامة كل ٤ م
  for (let i = 1; i < n - 1; i++) {
    const a = pts[0], b = pts[i], c = pts[i + 1];
    if (sgn > 0) pos.push(a[0], y0 + h, a[1], b[0], y0 + h, b[1], c[0], y0 + h, c[1]);
    else pos.push(a[0], y0 + h, a[1], c[0], y0 + h, c[1], b[0], y0 + h, b[1]);
    uv.push(a[0] * T, a[1] * T, b[0] * T, b[1] * T, c[0] * T, c[1] * T);
  }
  let run = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    const seg = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const u0 = run * T, u1 = (run + seg) * T;
    const v0 = y0 * T, v1 = (y0 + h) * T;
    pos.push(p[0], y0, p[1], q[0], y0, q[1], q[0], y0 + h, q[1]);
    uv.push(u0, v0, u1, v0, u1, v1);
    pos.push(p[0], y0, p[1], q[0], y0 + h, q[1], p[0], y0 + h, p[1]);
    uv.push(u0, v0, u1, v1, u0, v1);
    run += seg;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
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
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    root.appendChild(renderer.domElement);
    // نكتشف الكرت البرمجي قبل إنشاء عدة الأرض: العدة تولّد PMREM في مُنشئها
    const __gl = renderer.getContext();
    const __dbg = __gl.getExtension('WEBGL_debug_renderer_info');
    const gpuName = __dbg ? String(__gl.getParameter(__dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const SOFTWARE_GL = /swiftshader|software|llvmpipe/i.test(gpuName);
    window.__softGL = SOFTWARE_GL;
    window.__gpu = gpuName.slice(0, 40) + (SOFTWARE_GL ? ' (soft)' : '');

    const LIGHT_FALLBACK = 0xcddbe8;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcddbe8);
    // بيئة الانعكاس تأتي من سماء HDRI حقيقية بعد بناء العدة (أسفل)، لا من تدرّج مرسوم
    const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.2, 12000);
    camera.rotation.order = 'YXZ';
    if (typeof __spawn !== 'undefined') {
      camera.position.set(__spawn.x, __spawn.y + 1.7, __spawn.z);
      camera.rotation.set(0.0, __spawn.dir, 0);
      // كاميرا التصوير: إزاحة محلية عن نقطة الوقوف (?px يمين، ?pz أمام، ?yaw درجة، ?pitch درجة)
      const __q = new URLSearchParams(location.search);
      const px = Number(__q.get('px') || 0), pz = Number(__q.get('pz') || 0);
      const yawD = Number(__q.get('yaw') || 0), pitchD = Number(__q.get('pitch') || 0);
      const cd = Math.cos(__spawn.dir), sd = Math.sin(__spawn.dir);
      camera.position.x += px * cd + pz * sd;
      camera.position.z += -px * sd + pz * cd;
      camera.position.y += Number(__q.get('py') || 0);
      if (yawD || pitchD) camera.rotation.set(pitchD * Math.PI / 180, __spawn.dir + yawD * Math.PI / 180, 0);
      // كاميرا بإحداثيات العالم (?cx ?cz ?wyaw درجة): للتحقق من موضع معيّن كالواجهة،
      // فالإزاحة عن نقطة الوقوف لا تصل إلى ارتفاع الأرض في مكان آخر.
      if (__q.get('cx') !== null && __q.get('cz') !== null) {
        const wx = Number(__q.get('cx')), wz = Number(__q.get('cz'));
        if (Number.isFinite(wx) && Number.isFinite(wz)) {
          camera.position.set(wx, HF.at(wx, wz) + 1.7 + Number(__q.get('py') || 0), wz);
          if (__q.get('wyaw') !== null) camera.rotation.set(Number(__q.get('pitch') || 0) * Math.PI / 180, Number(__q.get('wyaw')) * Math.PI / 180, 0);
        }
      }
    }

    // الضوء والسماء والضباب من عدة الأرض (patch 30): شمس كانون أول في لوس أنجلوس
    const SPAWN_W = 14.7;          // عرض الشارع المقيس عند نقطة الوقوف
    const kit = createGroundKit({
      scene, renderer, basePath: '../ground/textures',
      length: 240, roadWidth: SPAWN_W, walkWidth: 4.2, sidewalk: 'concrete',
    });
    if (SOFTWARE_GL && kit.sun && kit.sun.shadow) kit.sun.shadow.mapSize.set(1024, 1024);
    // الضباب في العدة كثيف لمدينة واحدة قصيرة: ١٧٢ م مدى الظهور فيصير كل بعيد كتلة كريمية.
    // نخففه إلى نحو ٥٧٠ م فيبقى القريب نظيفاً ويتلاشى البعيد تدريجياً.
    for (const p of Object.values(TIME_PRESETS)) p.fogD *= 0.17;   // مدى ظهور ~١٠٠٠ م بدل ٥٧٠
    kit.setTimeOfDay(12.4);
    const kitGround = kit.group.getObjectByName('ground');
    if (kitGround) kitGround.visible = false;   // الأرض عندنا heightfield، مش مستوى ٧٠٠ م
    // خطوط الطريق في العدة مرسومة على ارتفاع ثابت (٠٫٠٣٢ فوق سطح عدتها)، وطريقنا الآن يأخذ
    // أعلى عيّنة من الحقل + ٥ سم، فارتفع فوقها فاختفت الخطوط. نرفع طبقة الخطوط معه.
    const __decals = kit.group.getObjectByName('road-decals');
    if (__decals) { __decals.position.y += 0.075; window.__decalsLift = 0.075; }
    // مناهل العدة تُرسم فوق طريقنا نحن (الطريق هنا مبني في هذا الملف لا في العدة)،
    // فتظهر كبقعة سوداء طائرة على الأسفلت. نطفيها؛ طريقنا هو الظاهر.
    if (kit.textures && kit.textures.manhole) {
      let __mh = 0;
      kit.group.traverse((o) => {
        if (o.isMesh && o.material && o.material.map === kit.textures.manhole) { o.visible = false; __mh++; }
      });
      window.__manholesHidden = __mh;
    }
    kit.group.position.set(SPAWN[0], HF.at(SPAWN[0], SPAWN[1]), SPAWN[1]);
    kit.group.rotation.y = dir;

    // ---------------------------------------------------------------- سماء HDRI
    // الصورة الموجودة على القرص تُستعمل للخلفية وللانعكاس معاً، فالزجاج والمعدن يأخذان
    // ضوء السماء نفسه الذي يُرى في الصورة، بدل تدرّج مرسوم يقرأ كخلفية مصبوغة.
    try {
      const hdr = await new RGBELoader().loadAsync('../assets/sky.hdr');
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const envRT = pmrem.fromEquirectangular(hdr);
      pmrem.dispose();
      scene.background = hdr;
      scene.backgroundIntensity = 1.0;
      scene.environment = envRT.texture;
      // سماء العدة المرسومة تُخفى (تظل تُحسب لها الإضاءة والأضواء)
      if (kit.sky && kit.sky.mesh) kit.sky.mesh.visible = false;
      const lc = kit.lighting || kit;
      if (typeof lc.onTimeOfDay === 'function') lc.onTimeOfDay(() => {
        scene.environment = envRT.texture;
        if (kit.sky && kit.sky.mesh) kit.sky.mesh.visible = false;
      });
      window.__skyStats = { hdr: true, w: hdr.image ? hdr.image.width : 0 };
    } catch (e) {
      window.__skyStats = { hdr: false, err: String((e && e.message) || e) };
    }

    // ---------------------------------------------------------------- شرائط الشارع (?strips=1)
    // العدة صارت تُشارك الإضاءة (patch 33)، فصار ممكناً شريط لكل مقطع مستقيم على شارع الوقوف
    const extraKits = [];
    if (q.get('strips') === '1') {
      const plan = planStrips({ nodes, edges, widths, spawn: SPAWN });
      // مسافة نقطة الوقوف عن محور الشريط نفسه، لا عن مركزه: الشريط الأساسي يغطي ±١٢٠ م
      const distToStrip = (st) => {
        const hx = Math.sin(st.angle), hz = Math.cos(st.angle);
        const rx = SPAWN[0] - st.x, rz = SPAWN[1] - st.z;
        const t = Math.max(-st.length / 2, Math.min(st.length / 2, rx * hx + rz * hz));
        return Math.hypot(rx - hx * t, rz - hz * t);
      };
      for (const st of plan) {
        if (distToStrip(st) < 118) continue;   // يغطيه الشريط الأساسي (٢٤٠ م حول الوقوف)
        const k2 = createGroundKit({
          scene, renderer, basePath: '../ground/textures',
          length: Math.max(24, Math.round(st.length)), roadWidth: Math.max(6, st.width),
          walkWidth: 4.2, sidewalk: 'concrete', share: kit, textures: kit.textures,
        });
        const g2 = k2.group.getObjectByName('ground');
        if (g2) g2.visible = false;
        k2.group.position.set(st.x, HF.at(st.x, st.z), st.z);
        k2.group.rotation.y = st.angle;
        extraKits.push(k2);
      }
      window.__strips = {
        planned: plan.length, built: extraKits.length,
        plan: plan.map((s2) => ({ len: Math.round(s2.length), w: +s2.width.toFixed(1), fileW: s2.fileWidth, d: Math.round(s2.fromSpawn) })),
      };
    }

    // العدة تبني مقطعاً مستقيماً واحداً بطول ٢٤٠ م على محور الشارع؛ ما بعد ذلك يبقى شرائطنا
    const KIT_R = 120;

    // ---------------------------------------------------------------- البيوت على الشارع
    // سطح الأرض وراء الرصيف (الحديقة/الفراغ)، ثم خط البناء، ثم صف بيوت لكل جانب
    const lotMat = new THREE.MeshStandardMaterial({
      map: kit.textures.earth, color: 0xb6a68c, roughness: 0.98, metalness: 0, envMapIntensity: 0.25,
    });
    kit.textures.earth.repeat.set(6, 6);
    const LOTS_BACK = 26;
    const walkOuter = kit.lines.walkOuterX;
    for (const side of [-1, 1]) {
      const g = new THREE.PlaneGeometry(LOTS_BACK, 240, 1, 1);
      const m = new THREE.Mesh(g, lotMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(side * (walkOuter + LOTS_BACK / 2), kit.lines.walkTop - 0.01, 0);
      m.receiveShadow = true;
      kit.group.add(m);
    }

    const HIDE_RES = new URLSearchParams(location.search).get('nores') === '1';
    // سلّم تفاصيل الشجر يختلف بالجهاز: الهاتف لا يحتمل تفاصيل كاملة ٤٥ م على صف كامل،
    // والتدرّج يبقى متدرّجاً بدل أن ينطّ من شجرة كاملة إلى كتلة عند حدّ واحد.
    const DESK_LOD = [45, 130, 340];
    const PHONE_LOD = [20, 65, 190];
    const __q0 = new URLSearchParams(location.search);
    const __mobile = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) ||
      innerWidth < 820 || (navigator.deviceMemory || 8) <= 4;
    const __lodMode = __q0.get('lod') || (__mobile ? 'phone' : 'desk');
    const LOD_LADDER = __lodMode === 'phone' ? PHONE_LOD : DESK_LOD;
    window.__lod = { mode: __lodMode, ladder: LOD_LADDER, mobile: __mobile };
    const veg = createVegetationProvider({ seed: 707, shadow: true, lodDistances: LOD_LADDER });
    const RES = createResidentialKit(kit, { seed: 31, basePath: '../ground/textures/res' });
    const resStats = { houses: 0, tris: 0, draws: 0 };
    const houseBoxes = [];
    for (const side of [-1, 1]) {
      const batch = RES.createBatch();
      batch.fillRow({ side, z0: -108, z1: 108, lots: 13, setback: 6.0, seed: 31 + side * 17, lotWidth: 15 });
      const built = batch.build();
      // مسطحات العشب/التراب في الوحدة تمتد على الطريق؛ نطفيها ونتّكئ على سطح الأرض عندنا
      // مسطحات العشب والتراب في الوحدة تمتد على الطريق، نطفيها
      built.position.x = side * 5.0;   // البيت يتراجع عن حدّ الرصيف: صحنه كان يمتد على الطريق
      built.updateMatrixWorld(true);
      for (const hg of built.children) {
        if (!hg.isObject3D || !hg.children || !hg.children.length) continue;
        const bb2 = new THREE.Box3().setFromObject(hg);
        if (bb2.isEmpty()) continue;
        const c1 = kit.group.worldToLocal(bb2.min.clone());
        const c2 = kit.group.worldToLocal(bb2.max.clone());
        houseBoxes.push({ x0: Math.min(c1.x, c2.x), x1: Math.max(c1.x, c2.x), z0: Math.min(c1.z, c2.z), z1: Math.max(c1.z, c2.z), y0: Math.min(c1.y, c2.y), y1: Math.max(c1.y, c2.y) });
      }
      // تفاوت لكل بيت: الكتلة السكنية كانت تخرج بلون كريمي واحد فتُقرأ صناديق مسطحة
      let __hseed = 7717 + side * 101;
      const __hrnd = () => { __hseed = (__hseed * 1664525 + 1013904223) >>> 0; return __hseed / 4294967296; };
      // لوحة ألوان حقيقية لصف البيوت: بياض دافئ، رملي، رمادي باهت، بنّي متوسط،
      // رمادي جوّي، وخشب قديم — لا تفتيح وتغميق لنفس الكريمي. بعض البيوت داكنة بوضوح.
      const WALL_PALETTE = [
        [0.98, 0.95, 0.89], [0.90, 0.84, 0.72], [0.80, 0.77, 0.71],
        [0.66, 0.55, 0.44], [0.58, 0.57, 0.55], [0.74, 0.62, 0.50], [0.86, 0.80, 0.68],
      ];
      built.traverse((o) => {
        const nm = o.name || '';
        if (o.isInstancedMesh && o.instanceColor && /stucco|clapboard|wall|brick|siding|stone/i.test(nm)) {
          const c = o.instanceColor;
          for (let i = 0; i < c.count; i++) {
            const p2 = WALL_PALETTE[Math.floor(__hrnd() * WALL_PALETTE.length) % WALL_PALETTE.length];
            c.setXYZ(i, c.getX(i) * p2[0] * 0.92, c.getY(i) * p2[1] * 0.92, c.getZ(i) * p2[2] * 0.92);
          }
          c.needsUpdate = true;
        }
        const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        // أبواب المرائب: ألواح بيضاء مسطحة، أفتح شيء في الإطار بعد الرصيف
        if (/garage/i.test(nm)) for (const m of mats) {
          if (!m || !m.color) continue;
          m.color.setRGB(0.66, 0.65, 0.62);
          if (m.normalScale) m.normalScale.set(1.8, 1.8);
          m.needsUpdate = true;
        }
        // سياجات الشجيرات: كتل خضراء فاقعة جالسة على الرصيف
        if (/hedge|shrub|leafCard/i.test(nm)) for (const m of mats) {
          if (!m || !m.color) continue;
          m.color.setRGB(0.60, 0.63, 0.48);
          m.needsUpdate = true;
        }
      });
      built.visible = !HIDE_RES;
      kit.group.add(built);
      resStats.houses += batch.stats.houses;
      resStats.tris += batch.stats.triangles;
      resStats.draws += batch.stats.drawCalls;
    }
    window.__res = resStats;

    // ---------------------------------------------------------------- الشجر على الرصيف
    // الشجر من وحدة النباتات (veg-kit): صف واحد لكل جانب، في أحواض العدة الموجودة أصلاً،
    // ببذرة ثابتة حتى يقع كل شجر في مكانه نفسه في كل بناء. الأنواع والإيقاع يختلفان
    // بين الجانبين ومعهما بعض الأحواض الفارغة، فلا يقرأ الشارع كنمط متكرر.
    const TREE_SEED = 707;
    let tSeed = TREE_SEED >>> 0;
    const trnd = () => { tSeed = (tSeed * 1664525 + 1013904223) >>> 0; return tSeed / 4294967296; };
    const between = (a, b) => a + trnd() * (b - a);
    const pick = (arr) => arr[Math.floor(trnd() * arr.length) % arr.length];
    const pitInset = kit.lines.walkWidth * 0.62;          // مركز الحوض في العدة
    const lampZs = kit.lines.lampZs;
    const poleZs = kit.lines.poleZs;
    const binZs = [];
    for (let i = 0; i < 6; i++) if (i % 2 === 0) binZs.push(-120 + 30 + i * 33);   // صناديق الغرب فقط
    const clearOf = (list, z, d) => !list.some((v) => Math.abs(v - z) < d);

    const PALM_H = { mexicanFanPalm: [13, 19], canaryPalm: [9, 13] };
    const TREE_H = { ficus: [8, 11], londonPlane: [12, 17], olive: [5, 7.5], magnolia: [7, 9.5] };
    // شارع سكني في لوس أنجلوس: العريضات هي الأساس (فيكس، بلان، زيتون) والنخيل لمسة،
    // لأن جذع النخلة قرب العين يقرأ أنبوبة، والفيكس هو اللي يقرأ شارعاً حقيقياً.
    const RUNS = {
      '-1': [['ficus', 'mexicanFanPalm'], ['londonPlane', 'ficus'], ['canaryPalm', 'ficus'], ['ficus', 'olive']],
      '1': [['londonPlane', 'mexicanFanPalm'], ['ficus', 'canaryPalm'], ['olive', 'ficus'], ['mexicanFanPalm', 'londonPlane']],
    };
    const treeItems = [];
    let pitsSkipped = 0;
    for (const side of [-1, 1]) {
      const pits = kit.lines.treePitZs;
      let run = null;
      for (let i = 0; i < pits.length; i++) {
        const z0 = pits[i];
        if (i % 4 === 0 || !run) run = pick(RUNS[String(side)]);       // كل أربعة أحواض إيقاع جديد
        if (trnd() < 0.14) { pitsSkipped++; continue; }                  // حوض فارغ كما في الشارع
        if (!clearOf(lampZs, z0, 1.9)) { pitsSkipped++; continue; }
        if (side < 0 && (!clearOf(poleZs, z0, 2.0) || !clearOf(binZs, z0, 1.7))) { pitsSkipped++; continue; }
        const kind = trnd() < 0.72 ? run[0] : run[1];
        const spec = speciesOf(kind);
        const [h0, h1] = PALM_H[kind] || TREE_H[kind] || [spec.defaultHeight, spec.defaultHeight];
        const h = between(h0, h1);
        const p = kit.onWalk(side, z0, pitInset + between(-0.1, 0.1));
        treeItems.push({
          kind,
          // القاعدة تُغرز في تراب الحوض (٠٫١٤٦) لا على سطح الرصيف (٠٫١٨)، وإلا بدت الشجرة طائرة
          x: p.x, y: 0.150, z: p.z + between(-0.55, 0.55),
          height: h,          // الوحدة تضبط الحجم على الارتفاع المطلوب؛ لا مقياس فوقها
          yaw: trnd() * Math.PI * 2,
          tint: between(0.9, 1.08),
          seed: Math.floor(trnd() * 1e6),
        });
      }
    }
    const walkTrees = veg(treeItems, { kit });
    walkTrees.name = 'walk-trees';
    kit.group.add(walkTrees);
    // قياس الجذع من الهندسة نفسها (?measure=1): القطر عند ١٫٣ م والارتفاع المبني
    if (q.get('measure') === '1') {
      const ref = {};
      for (const [kind, h] of [['londonPlane', 14.5], ['ficus', 9.5], ['olive', 6.2], ['mexicanFanPalm', 16], ['canaryPalm', 11]]) {
        const g = createTree(kind, h, 1234);
        g.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(g);
        const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
        let r13 = 0, rBase = 0;
        const v = new THREE.Vector3();
        g.traverse((o) => {
          if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
          const mn = (o.material && o.material.name) || '';
          if (!mn.startsWith('veg-bark')) return;      // الجذع والفروع فقط، لا أوراق
          const pos = o.geometry.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
            const d = Math.hypot(v.x - cx, v.z - cz);
            if (Math.abs(v.y - 1.3) < 0.05) r13 = Math.max(r13, d);
            if (v.y < 0.35) rBase = Math.max(rBase, d);
          }
        });
                // في المشهد تُقاس الشجرة بمقياس الوحدة: scaleXZ = radius/nominal، scaleY = h/defaultHeight
        const spec = speciesOf(kind), nominal = crownRadiusOf(spec);
        const scaleXZ = (nominal * (h / spec.defaultHeight) * 1.0) / nominal;
        const scaleY = h / spec.defaultHeight;
        ref[kind] = { h, builtHeight: +(bb.max.y * scaleY).toFixed(2), dia13: +(r13 * 2 * scaleXZ).toFixed(2), diaBase: +(rBase * 2 * scaleXZ).toFixed(2) };
      }
      window.__trunk = ref;
    }
    window.__veg = {
      trees: treeItems.length, pitsSkipped,
      unknown: walkTrees.userData.unknownKinds,
      stats: walkTrees.userData.stats(),
      kinds: treeItems.reduce((m, t) => (m[t.kind] = (m[t.kind] || 0) + 1, m), {}),
    };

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
    // الأرض العارية كانت 0xbfae94 فتُحرق إلى كريمي فاتح في المدى، وهي نفسها الفراغ الكريمي
    // في نهاية الشارع. نُنزل ألبيدوها قليلاً فتصير تراباً لا جداراً من الضوء.
    const ground = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ color: 0xa08f76, roughness: 1, flatShading: false }));
    ground.receiveShadow = true;
    scene.add(ground);

    // مباني: نمرّر مرة واحدة، ونجمّع في ثلاث فئات ارتفاع
    const buckets = [[], [], [], []];
    let maxH = 0, lowIdx = 0;
    for (const b of buildings) {
      if (b.pts.length < 3) continue;
      const h = Math.max(2.5, Math.min(b.h, 320));
      maxH = Math.max(maxH, h);
      // عائلات الخامة: بياض/دهان وطوب للواطئ، خرسانة للمتوسط، خرسانة داكنة للعالي
      // عائلة الخامة بضجيج مكاني: الجيران ما يتشاركون عائلة، والشارع يخلط بياض وطوب وخرسانة
      const gx2 = Math.floor(b.pts[0][0] / 15), gz2 = Math.floor(b.pts[0][1] / 15);
      let hh = (gx2 * 73856093) ^ (gz2 * 19349663) ^ ((lowIdx++) * 83492791);
      hh = Math.abs(hh) % 8;
      const k = h > 60 ? 3 : (hh < 3 ? 0 : hh < 5 ? 2 : hh < 7 ? 1 : 3);
      let cx = 0, cz = 0;
      for (const p of b.pts) { cx += p[0]; cz += p[1]; }
      cx /= b.pts.length; cz /= b.pts.length;
      const top = (b.elev || GROUND) + h;
      const base = Math.min(b.elev || GROUND, HF.at(cx, cz)) - 2.5;
      buckets[k].push(prismGeo(b.pts, top - base, base));
    }
    // ثلاث عائلات لونية، وكل مبنى يأخذ ظلاً مختلفاً داخلها، مع خامة جدار حقيقية
    // (خريطة لون + نتوء + خشونة) بدل اللون المسطح.
    // ألوان دافئة: الوجه في الظل يستنشق سما زرقاء، فالألبيدو المحايد يقرأ أزرق
    const colors = [0xe6cfa6, 0xefd8ca, 0xdcc096, 0xd6c6a8];
    const wallSets = [
      setTile(pbr('WallPlaster'), 0.25, 2.0),
      setTile(pbr('Bricks023'), 0.25, 1.8),
      setTile(pbr('WallConcA'), 0.25, 2.6),
      setTile(pbr('WallConcB'), 0.25, 3.2),
    ];
    const wallMats = wallSets.map((s2) => new THREE.MeshStandardMaterial({
      map: s2.map, normalMap: s2.normalMap, roughnessMap: s2.roughnessMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      vertexColors: true, roughness: 1.0, metalness: 0, flatShading: false, envMapIntensity: 0.08,
    }));
    const __wq = new URLSearchParams(location.search).get('wall');
    if (__wq === 'flat') { for (const m of wallMats) { m.map = null; m.normalMap = null; m.roughnessMap = null; m.envMapIntensity = 0; m.color.set(0xff00ff); m.vertexColors = false; m.needsUpdate = true; } }
    buckets.forEach((geos, i) => {
      if (!geos.length) return;
      let n = 0;
      for (const g of geos) n += g.attributes.position.count;
      const pos = new Float32Array(n * 3);
      const uv = new Float32Array(n * 2);
      const col = new Float32Array(n * 3);
      let o = 0, ou = 0;
      const base = new THREE.Color(colors[i]);
      for (const g of geos) {
        pos.set(g.attributes.position.array, o);
        uv.set(g.attributes.uv.array, ou);
        // ظل لكل مبنى: تفاوت في القيمة وصبغة خفيفة
        const tint = 0.80 + Math.random() * 0.34;
        const warm = (Math.random() - 0.5) * 0.10;
        const r = Math.min(1, base.r * tint * (1 + warm));
        const gg = Math.min(1, base.g * tint);
        const b = Math.min(1, base.b * tint * (1 - warm));
        const cnt = g.attributes.position.count;
        const pa = g.attributes.position.array;
        let ymin = 1e9, ymax = -1e9;
        for (let k = 1; k < pa.length; k += 3) { const y = pa[k]; if (y < ymin) ymin = y; if (y > ymax) ymax = y; }
        const span = Math.max(1, ymax - ymin);
        for (let k = 0; k < cnt; k++) {
          // وسخ الأرضية عند القاعدة، وتلطّخ خفيف تحت الإفريز — التدرّج يقرأ الحجم
          const t = (pa[k * 3 + 1] - ymin) / span;
          const grime = 0.80 + 0.20 * Math.min(1, t / 0.12);
          const top = 1 - 0.07 * Math.max(0, (t - 0.84) / 0.16);
          const f = grime * top;
          col[(o / 3 + k) * 3] = r * f; col[(o / 3 + k) * 3 + 1] = gg * f; col[(o / 3 + k) * 3 + 2] = b * f;
        }
        o += g.attributes.position.array.length;
        ou += g.attributes.uv.array.length;
      }
      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
      merged.computeVertexNormals();
      const bm = new THREE.Mesh(merged, wallMats[i]);
      bm.castShadow = true;
      bm.receiveShadow = true;
      bm.name = 'city-mass-' + i;
      scene.add(bm);
    });

    // واجهات المباني القريبة: خطوط طوابق، نوافذ، طابق أرضي، إفريز — أربع هندسات مدموجة
    if (q.get('facades') !== '0') {
      const sp = kit.sun ? kit.sun.position : null;
      const sunXZ = sp ? [sp.x - kit.group.position.x, sp.z - kit.group.position.z] : null;
      const fac = buildFacades({ buildings, spawn: SPAWN, radius: Number(q.get('facr') || 150), ground: GROUND, sun: sunXZ });
      scene.add(fac);
      // جدران البيوت الجانبية: نفس الواجهة على الوجهين المتعامدين مع الشارع
      const facH = buildFacades({ buildings: [], houses: houseBoxes, spawn: [0, 0], radius: 1e9, ground: 0, kitSpace: true });
      kit.group.add(facH);
      window.__facadesHouses = facH.userData.stats;
      window.__facades = fac.userData.stats;
    }

    // دمج أجزاء الشريط بالمادة: الوحدة تبني كل جزء شبكته (زجاج، إطار، إفريز، مصراع...)
    // فتصير الواجهة الواحدة عشرات نداءات الرسم. ندمج كل ما يشترك في مادة واحدة.
    function mergeByMaterial(root) {
      root.updateMatrixWorld(true);
      const byKey = new Map();
      root.traverse((o) => {
        if (!o.isMesh || !o.geometry) return;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (!m) return;
        // المفتاح هو التظليل لا كائن المادة: الوحدة تنسخ المادة لكل وحدة، فالنسخ لا تندمج
        // المفتاح خشن عمداً: الزجاج منفصل (شفاف)، والمعدن منفصل (لمعانه)، وما عدا ذلك
        // يندمج في شبكة واحدة باللون في رؤوسها. لو ميّزنا الخشونة لكل جزء لبقيت ٣٠ مادة.
        // الخريطة نفسها جزء من المفتاح: كان «فيه خريطة أم لا» فقط، فاندمجت كل اللوحات والزخارف
        // والشبكات في شبكة واحدة بخريطة أول مادة — اختفت اللافتات والأبواب والشبكات في الإطار المدمج.
        const key = [m.transparent ? 1 : 0, m.side, m.map ? m.map.uuid : '0',
          m.emissiveMap ? m.emissiveMap.uuid : '0',
          (m.metalness || 0) > 0.25 ? 1 : 0, (m.alphaTest || 0) > 0 ? 1 : 0].join('|');
        let e = byKey.get(key);
        if (!e) {
          e = { mat: m.clone(), geos: [], uv: !!m.map, rough: m.roughness, metal: m.metalness };
          e.mat.roughness = m.roughness;
          e.mat.metalness = m.metalness;
          e.mat.color.set(0xffffff);
          e.mat.vertexColors = true;
          e.mat.needsUpdate = true;
          byKey.set(key, e);
        }
        const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        src.applyMatrix4(o.matrixWorld);
        const out = new THREE.BufferGeometry();
        if (src.attributes.position) out.setAttribute('position', src.attributes.position);
        else return;
        if (src.attributes.normal) out.setAttribute('normal', src.attributes.normal);
        else out.computeVertexNormals();
        if (e.uv && src.attributes.uv) out.setAttribute('uv', src.attributes.uv);
        const c = m.color || new THREE.Color(1, 1, 1);
        const cnt = out.attributes.position.count;
        const col = new Float32Array(cnt * 3);
        for (let i = 0; i < cnt; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
        out.setAttribute('color', new THREE.BufferAttribute(col, 3));
        e.geos.push(out);
      });
      const group = new THREE.Group();
      for (const e of byKey.values()) {
        // كل الهندسات في المجموعة لها نفس مجموعة السمات (اللبس نفسه) فتندمج
        const same = e.geos.filter((g) => (e.uv ? !!g.attributes.uv : true));
        const merged = same.length ? mergeGeometries(same, false) : null;
        if (!merged) continue;
        const mesh = new THREE.Mesh(merged, e.mat);
        mesh.castShadow = true; mesh.receiveShadow = true;
        group.add(mesh);
      }
      return { group, calls: group.children.length };
    }

    // ------------------------------------------------------------ واجهات المحلات (shopfront.js)
    // الوحدة تُبنى في إحداثيات العدة: وجهها عند x=٠ والجسم يمتد داخل المبنى على +x.
    // نلفّها في مجموعة فنضعها على وجه المبنى التجاري: محلي +x يدخل المبنى، محلي -x نحو الشارع.
    // خلف ?shops=1: الموضع الحالي (أقرب وجه لنقطة الوقوف) لا يضع الشرائط على الواجهة
    // التي يراها الشارع، وتكلفتها ~٣٢ نداء رسم للشريط. مطفأة افتراضياً حتى يُصلَح اختيار الوجه.
    // فهرس شبكي لمقاطع الطرق: لأي نقطة، أقرب محور طريق واتجاهه
    const ROAD_GRID = (() => {
      const CELLG = 60, segs = [];
      for (const e of edges) {
        for (let i = 0; i < e.idx.length - 1; i++) {
          const a = e.idx[i] * 2, b = e.idx[i + 1] * 2;
          segs.push([nodes[a], nodes[a + 1], nodes[b], nodes[b + 1]]);
        }
      }
      const grid = new Map();
      const key = (ix, iz) => ix + ':' + iz;
      for (const sg of segs) {
        const ix0 = Math.floor(Math.min(sg[0], sg[2]) / CELLG), ix1 = Math.floor(Math.max(sg[0], sg[2]) / CELLG);
        const iz0 = Math.floor(Math.min(sg[1], sg[3]) / CELLG), iz1 = Math.floor(Math.max(sg[1], sg[3]) / CELLG);
        for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
          const k = key(ix, iz);
          let arr = grid.get(k); if (!arr) { arr = []; grid.set(k, arr); }
          arr.push(sg);
        }
      }
      return { CELLG, grid, key };
    })();
    function nearestRoad(x, z) {
      const { CELLG, grid, key } = ROAD_GRID;
      const cx = Math.floor(x / CELLG), cz = Math.floor(z / CELLG);
      let bd = 1e9, bx = 0, bz = 0;
      for (let r = 0; r <= 2; r++) {
        for (let ix = cx - r; ix <= cx + r; ix++) for (let iz = cz - r; iz <= cz + r; iz++) {
          const arr = grid.get(key(ix, iz)); if (!arr) continue;
          for (const sg of arr) {
            const dx = sg[2] - sg[0], dz = sg[3] - sg[1];
            const L2 = dx * dx + dz * dz || 1;
            let t = ((x - sg[0]) * dx + (z - sg[1]) * dz) / L2;
            t = Math.max(0, Math.min(1, t));
            const px = sg[0] + dx * t, pz = sg[1] + dz * t;
            const d = Math.hypot(x - px, z - pz);
            if (d < bd) { bd = d; bx = px; bz = pz; }
          }
        }
        if (bd < 1e9) break;
      }
      // اتجاه من النقطة إلى الطريق (نحو الشارع)
      const vx = bx - x, vz = bz - z, vl = Math.hypot(vx, vz) || 1;
      return { d: bd, nx: vx / vl, nz: vz / vl, x: bx, z: bz };
    }

    const shopfrontStats = { strips: 0, units: 0, on: q.get('shops') === '1' };
    try {
      if (q.get('shops') !== '1') throw new Error('off');
      // خمس لوحات موجودة فعلاً: loadSignTextures يطلب عشراً، والخمس الناقصة تُرسم فراغاً بلا حروف
      const signTex = [];
      {
        const tl = new THREE.TextureLoader();
        for (let si = 1; si <= 5; si++) {
          const t = tl.load('../ground/textures/signs-la/sign-0' + si + '.png');
          t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
          signTex.push(t);
        }
      }
      const shim = { textures: kit.textures, lines: { walkOuterX: 0, walkTop: 0 } };
      const cands = [];
      for (let bi = 0; bi < buildings.length; bi++) {
        const b = buildings[bi];
        if (!b.pts || b.pts.length < 3) continue;
        const h = Math.max(2.5, Math.min(b.h, 320));
        const area = Math.abs(b.pts.reduce((a2, p, i) => { const q2 = b.pts[(i + 1) % b.pts.length]; return a2 + p[0] * q2[1] - q2[0] * p[1]; }, 0)) / 2;
        if (!(h > 11 || area > 900)) continue;
        let cx = 0, cz = 0;
        for (const p of b.pts) { cx += p[0]; cz += p[1]; }
        cx /= b.pts.length; cz /= b.pts.length;
        // الوجه الذي يُختار هو المواجه للشارع: أقرب وجه إلى محور طريق، لا أقرب وجه لنقطة الوقوف.
        let best = null;
        for (let i = 0; i < b.pts.length; i++) {
          const p = b.pts[i], q2 = b.pts[(i + 1) % b.pts.length];
          const len = Math.hypot(q2[0] - p[0], q2[1] - p[1]);
          if (len < 6) continue;
          const mx = (p[0] + q2[0]) / 2, mz = (p[1] + q2[1]) / 2;
          const near = nearestRoad(mx, mz);              // مسافة الوجه عن محور أقرب طريق
          if (near.d > 26) continue;                     // ليس واجهة شارع
          const ds = Math.hypot(mx - SPAWN[0], mz - SPAWN[1]);
          const score = near.d * 4 + ds * 0.15;          // الأقرب للطريق أولاً، ثم للوقوف
          if (!best || score < best.score) best = { score, d: ds, roadD: near.d, len, mx, mz, cx, cz, elev: b.elev, rnx: near.nx, rnz: near.nz };
        }
        if (best && best.d < 220) cands.push(best);
      }
      cands.sort((a2, b2) => a2.d - b2.d);
      const NSTRIP = Math.min(cands.length, 5);
      for (let i = 0; i < NSTRIP; i++) {
        const c = cands[i];
        // الاتجاه من الوجه إلى الطريق (نحو الشارع) — الوحدة تُبنى ووجهها عند x=٠ والجسم على +x
        let nx = c.rnx, nz = c.rnz;
        const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
        // موضع الواجهة يُقرأ من الهندسة المرسومة نفسها: شعاع من الشارع نحو منتصف الوجه،
        // ثم نأخذ نقطة الاصطدام وناظم الوجه بدل إحداثيات مضلّع المخطط.
        const ey = (Number.isFinite(c.elev) ? c.elev : HF.at(c.mx, c.mz));
        const ox = c.mx + nx * 14, oz = c.mz + nz * 14;
        const rc = new THREE.Raycaster(new THREE.Vector3(ox, ey + 2.6, oz), new THREE.Vector3(c.mx - ox, 0, c.mz - oz).normalize());
        const hs = rc.intersectObjects(scene.children, true).filter(h => h.point.y > ey + 1.2 && h.distance < 13.9);   // اصطدام عند نقطة الوجه نفسها ليس جداراً
        let fx = c.mx, fz = c.mz, wnx = nx, wnz = nz, hitD = -1;
        if (!hs.length) { shopfrontStats.skipped = (shopfrontStats.skipped || 0) + 1; continue; }   // واجهة بلا جدار مرئي: لا نخمّن موضعاً
        if (hs.length) {
          const h0 = hs[0];
          fx = h0.point.x; fz = h0.point.z; hitD = +h0.distance.toFixed(1);
          if (h0.face) {
            const nm = h0.face.normal.clone().transformDirection(h0.object.matrixWorld);
            if (Math.abs(nm.x) + Math.abs(nm.z) > 0.2) {
              const l2 = Math.hypot(nm.x, nm.z) || 1; wnx = nm.x / l2; wnz = nm.z / l2;
              if (wnx * nx + wnz * nz < 0) { wnx = -wnx; wnz = -wnz; }
            }
          }
        }
        const strip = createShopfrontStrip(shim, {
          side: 1, z0: -c.len / 2, z1: c.len / 2, spacing: 4.6, seed: 11 + i * 7,
          style: 'la', signTextures: signTex,
        });
        const w = new THREE.Group();
        // الشريط كان مطابقاً لمستوى جدار المبنى فيدفن داخله؛ نُخرجه ٠٫٣ م نحو الشارع
        w.position.set(fx + wnx * 0.3, ey - 0.05, fz + wnz * 0.3);
        // محلي -x هو اتجاه الشارع: يجب أن يقع على المتجه الخارجي (nx,nz)
        // دوران حول Y: (x,z)->(x cosθ + z sinθ, -x sinθ + z cosθ)؛ لذا -x يتجه إلى (-cosθ, sinθ)
        w.rotation.y = Math.atan2(wnz, -wnx);
        const merged = (q.get('nomerge') === '1') ? { group: strip, calls: 0 } : mergeByMaterial(strip);   // ?nomerge=1 لفصل أثر الدمج عن أثر الخامة
        w.add(merged.group);
        scene.add(w);
        window.__shopDupFn = (o) => createShopfrontStrip(shim, o);
        (window.__shopGroups = window.__shopGroups || []).push({ x: fx, y: ey - 0.05, z: fz, nx: wnx, nz: wnz, rotY: w.rotation.y, opts: { side: 1, z0: -c.len / 2, z1: c.len / 2, spacing: 4.6, seed: 11 + i * 7, style: 'la', signTextures: signTex } });
        shopfrontStats.strips++;
        const bbW = new THREE.Box3().setFromObject(w);
        (shopfrontStats.list = shopfrontStats.list || []).push({ x: +fx.toFixed(2), y: +ey.toFixed(2), z: +fz.toFixed(2), plan: [+c.mx.toFixed(1), +c.mz.toFixed(1)], hitD, len: +c.len.toFixed(1), rotY: +w.rotation.y.toFixed(3), n: [+wnx.toFixed(2), +wnz.toFixed(2)], box: [bbW.min.x, bbW.min.y, bbW.min.z, bbW.max.x, bbW.max.y, bbW.max.z].map(v => +v.toFixed(1)) });
        shopfrontStats.calls = (shopfrontStats.calls || 0) + merged.calls;
        shopfrontStats.lastCalls = merged.calls;
      }
    } catch (e) { shopfrontStats.err = String((e && e.message) || e); }
    window.__shopfronts = shopfrontStats;

    // ------------------------------------------------------------------ طرق وأرصفة
    const texLoader = new THREE.TextureLoader();
    const loadTex = (f, srgb) => {
      const t = texLoader.load('../ground/textures/' + f);   // نسخ عدة الأرض نفسها، مش بديل عنها
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
      return t;
    };
    // خامات الشارع من ambientCG: أسفلت مصوَّر، خرسانة البردرة، بلاط الرصيف — بنتوء وخشونة
    const asph = pbr('Asphalt012'), kerbT = pbr('Concrete048'), walkT = pbr('PavingStones070');
    const TEX = {
      asphalt: asph.map, asphaltN: asph.normalMap, asphaltR: asph.roughnessMap,
      concrete: kerbT.map, concreteN: kerbT.normalMap, concreteR: kerbT.roughnessMap,
      paver: walkT.map, paverN: walkT.normalMap, paverR: walkT.roughnessMap,
    };
    const KERB_H = 0.16, KERB_W = 0.15, WALK_W = 2.4;   // من عدة الأرض: 0.16 / 0.15، والرصيف 2.4 م
    const ASPHALT_M = 7.0;        // metres per asphalt texture tile
    const KERB_M = 1.2, WALK_M = 1.40;   // 1.40 m = بلاطة الرصيف

    const roadPos = [], roadUv = [];
    const kerbPos = [], kerbUv = [];
    const walkPos = [], walkUv = [];
    const DETAIL_R = 520;         // أرصفة وبردورات في نصف قطر حول نقطة الوقوف
    let measuredW = 0, detailedEdges = 0;

    for (let ei = 0; ei < edges.length; ei++) {
      const e = edges[ei];
      const mw = widths && widths[ei] > 0 ? widths[ei] : 0;
      if (mw) measuredW++;
      const half = Math.max(2, mw || e.w) / 2;
      for (let i = 0; i < e.idx.length - 1; i++) {
        const a = e.idx[i] * 2, b = e.idx[i + 1] * 2;
        const ax = nodes[a], az = nodes[a + 1], bx = nodes[b], bz = nodes[b + 1];
        const dx = bx - ax, dz = bz - az;
        const len = Math.hypot(dx, dz) || 1;
        const ux = dx / len, uz = dz / len;
        const nx2 = -uz, nz2 = ux;
        // الطريق مستوٍ بين طرفيه والحقل شبكة ٥٠ م، فالسطح الأرضي بينهما قد يعلو فوقه
        // (رقعة تراب فوق الأسفلت عند الكاميرا). نأخذ أعلى عيّنة في المربع — الأطراف والمنتصف
        // والقطرين — فيبقى الطريق فوق الأرض بلا حفر ولا نتوءات، دون زيادة أي مثلث.
        const qmx = (ax + bx) / 2, qmz = (az + bz) / 2;
        const qmax = Math.max(HF.at(ax, az), HF.at(bx, bz), HF.at(qmx, qmz), HF.at(ax, bz), HF.at(bx, az)) + 0.05;
        const ay = qmax, by = qmax;
        const vy0 = ay, vy1 = by;

        // سطح الطريق
        const lx = nx2 * half, lz = nz2 * half;
        const u0 = -half / ASPHALT_M, u1 = half / ASPHALT_M, v1 = len / ASPHALT_M;
        roadPos.push(ax + lx, vy0, az + lz, ax - lx, vy0, az - lz, bx + lx, vy1, bz + lz);
        roadUv.push(u0, 0, u1, 0, u0, v1);
        roadPos.push(ax - lx, vy0, az - lz, bx - lx, vy1, bz - lz, bx + lx, vy1, bz + lz);
        roadUv.push(u1, 0, u1, v1, u0, v1);

        const mx = (ax + bx) / 2, mz = (az + bz) / 2;
        const dSpawn = Math.hypot(mx - SPAWN[0], mz - SPAWN[1]);
        // أرض العدة مخفية في هذا المشهد (الأرض عندنا heightfield)، ومعه رصيفها — فلا رصيف
        // داخل نصف قطر العدة. نبني البردرة والرصيف هنا لكل الطريق، لا نتركه لأرض مخفية.
        if (false && dSpawn < KIT_R) continue;
        if (dSpawn > DETAIL_R) continue;
        detailedEdges++;

        // بردرة + رصيف على كل جانب
        for (const sg of [1, -1]) {
          const ox = nx2 * half * sg, oz = nz2 * half * sg;
          const kx = nx2 * KERB_W * sg, kz = nz2 * KERB_W * sg;
          const wx = nx2 * (KERB_W + WALK_W) * sg, wz = nz2 * (KERB_W + WALK_W) * sg;
          const p0x = ax + ox, p0z = az + oz, p1x = bx + ox, p1z = bz + oz;
          const q0x = p0x + kx, q0z = p0z + kz, q1x = p1x + kx, q1z = p1z + kz;
          const r0x = p0x + wx, r0z = p0z + wz, r1x = p1x + wx, r1z = p1z + wz;
          const yTop0 = vy0 + KERB_H, yTop1 = vy1 + KERB_H;
          const kv = len / KERB_M, kh = KERB_H / KERB_M;

          // وجه البردرة
          kerbPos.push(p0x, vy0, p0z, q0x, yTop0, q0z, p1x, vy1, p1z);
          kerbUv.push(0, 0, 0, kh, kv, 0);
          kerbPos.push(p1x, vy1, p1z, q0x, yTop0, q0z, q1x, yTop1, q1z);
          kerbUv.push(kv, 0, 0, kh, kv, kh);
          // وجه البردرة العلوي
          kerbPos.push(q0x, yTop0, q0z, p0x, yTop0, p0z, q1x, yTop1, q1z);
          kerbUv.push(0, 0, KERB_W / KERB_M, 0, 0, kv);
          kerbPos.push(q1x, yTop1, q1z, p0x, yTop0, p0z, p1x, vy1, p1z);
          kerbUv.push(0, kv, KERB_W / KERB_M, 0, KERB_W / KERB_M, kv);

          // بلاط الرصيف 1.40 م
          const wu = WALK_W / WALK_M, wv = len / WALK_M;
          walkPos.push(q0x, yTop0, q0z, r0x, yTop0, r0z, q1x, yTop1, q1z);
          walkUv.push(0, 0, wu, 0, 0, wv);
          walkPos.push(q1x, yTop1, q1z, r0x, yTop0, r0z, r1x, yTop1, r1z);
          walkUv.push(0, wv, wu, 0, wu, wv);
        }
      }
    }

    const mkMesh = (pos, uv, mat) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.frustumCulled = false;
      m.receiveShadow = true;
      return m;
    };

    const roadMat = new THREE.MeshStandardMaterial({
      map: TEX.asphalt, normalMap: TEX.asphaltN, roughnessMap: TEX.asphaltR,
      color: 0xb3aea6, roughness: 1.0, metalness: 0, envMapIntensity: 0.30,
      side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    });
    // UV بالأمتار: الأسفلت كل ٧ م، البردرة ١٫٢ م، البلاطة ١٫٤ م — التكرار يبقى ١
    if (roadMat.normalMap) roadMat.normalScale.set(0.6, 0.6);
    const roadMesh = mkMesh(roadPos, roadUv, roadMat);
    scene.add(roadMesh);

    const kerbMat = new THREE.MeshStandardMaterial({
      map: TEX.concrete, normalMap: TEX.concreteN, roughnessMap: TEX.concreteR,
      color: 0xc0bbb1, roughness: 0.9, metalness: 0, envMapIntensity: 0.26, side: THREE.DoubleSide,
    });
    scene.add(mkMesh(kerbPos, kerbUv, kerbMat));

    // رصيف: خرسانة دافئة، مش باردة — الرمادي المزرق يقرأ بنفسجياً تحت سما بارد
    const walkMat = new THREE.MeshStandardMaterial({
      map: TEX.paver, normalMap: TEX.paverN, roughnessMap: TEX.paverR,
      // كان يُحرق إلى أبيض (٢١٣ مقابل ١٤٣ للسماء عند الأفق): ألبيدو الخرسانة عالي جداً
      // للشمس المباشرة. نُنزل اللون لا التعريض، فلا تُظلم السماء معه.
      color: 0xb3ab9d, roughness: 0.96, metalness: 0, envMapIntensity: 0.22, side: THREE.DoubleSide,
    });
    scene.add(mkMesh(walkPos, walkUv, walkMat));

    window.__roadTris = roadPos.length / 9;
    window.__kerbTris = kerbPos.length / 9;
    window.__walkTris = walkPos.length / 9;
    window.__detailedEdges = detailedEdges;
    window.__measuredW = measuredW;
    roadMesh.geometry.computeBoundingBox();
    const RB = roadMesh.geometry.boundingBox;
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

    kit.update(0, camera);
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

    // ---------------------------------------------------------------- تلوين الأوراق
    // حقل النباتات يبني شبكاته في تمريرة تحديثه، لا وقت الاستدعاء، فأي تلوين على المجموعة
    // قبل ذلك يصيب مجموعة فارغة. هنا يُطبَّق داخل حلقة الرسم بعد أن توجد الشبكات فعلاً،
    // وعلى خامات الأوراق نفسها (خامة واحدة لكل نسيج، مشتركة بين كل الأشجار).
    // الهدف المقيس من الإطارات: تدرّج ٦٠–٧٠، تشبّع نحو ١٠٪، وإضاءة أعلى لا أقل.
    // المرشّح يعمل على بكسلات النسيج، فيبقى شكل الورقة والتظليل ولا يُضاف لون مسطّح.
    let __leafTinted = false;
    function tintLeaves() {
      if (__leafTinted) return;
      const mats = new Map();
      walkTrees.traverse((o) => {
        if (!o.material) return;
        for (const mm of (Array.isArray(o.material) ? o.material : [o.material])) {
          if (mm && typeof mm.name === 'string' && mm.name.indexOf('veg-leaf') === 0) mats.set(mm.name, mm);
        }
      });
      if (!mats.size) return;                 // الحقل لم يبنِ شبكاته بعد؛ نحاول في الإطار التالي
      __leafTinted = true;
      let n = 0;
      for (const mm of mats.values()) {
        const src = mm.map && mm.map.image;
        if (!src || !src.width) continue;
        const cv2 = document.createElement('canvas');
        cv2.width = src.width; cv2.height = src.height;
        const g2 = cv2.getContext('2d');
        g2.filter = 'saturate(0.80) hue-rotate(-8deg) brightness(1.05)';
        g2.drawImage(src, 0, 0);
        const t = new THREE.CanvasTexture(cv2);
        t.wrapS = mm.map.wrapS; t.wrapT = mm.map.wrapT;
        t.colorSpace = mm.map.colorSpace; t.anisotropy = mm.map.anisotropy;
        t.flipY = mm.map.flipY;
        t.needsUpdate = true;
        mm.map = t;
        // لا ضوء ثابت يُضاف للورقة: سطوعها من الشمس على الورقة، والإضاءة المضافة
        // ترفع التاج كله بلا تظليل فيقرأ طباشيرياً. صفر.
        mm.emissive.setHex(0x000000);
        mm.emissiveIntensity = 0.0;
        mm.needsUpdate = true;
        n++;
      }
      window.__tintStats = { mats: n, names: [...mats.keys()] };
    }

    // ?hold=1: لا يتوقف الرسم بعد عدد الإطارات، فتُلتقط الصورة بعد وصول الخامات
    // (الخامات تصل غير متزامنة؛ إيقاف الرسم عند الإطار الثالث كان يلتقط جدراناً بلا خامة)
    const HOLD = new URLSearchParams(location.search).get('hold') === '1';
    let frames = 0, last = performance.now();
    const loop = (t) => {
      if (stopAfter && frames >= stopAfter && !HOLD) return;
      window.__scene = scene; window.__camera = camera; window.THREE_RAY = { Raycaster: THREE.Raycaster, Vector2: THREE.Vector2, Box3: THREE.Box3, Vector3: THREE.Vector3 };
    // ---- تشخيص الواجهات: كاميرا على واجهة مضمونة الوضوح (?shopcam=1)، ونسخة غير مدمجة فوقها (?dupe=1)
    {
      const q2 = new URLSearchParams(location.search);
      if (q2.get('shopcam') && window.__shopGroups && window.__shopGroups.length) {
        const wantIdx = Number(q2.get('shopcam'));
        const ray = new THREE.Raycaster();
        let pick = -1, cp = null;
        for (let i = 0; i < window.__shopGroups.length; i++) {
          const g = window.__shopGroups[i];
          const tx = g.x + g.nx * 9, tz = g.z + g.nz * 9, ty = g.y + 1.7;
          ray.set(new THREE.Vector3(tx, ty, tz), new THREE.Vector3(g.x - tx, (g.y + 2.2) - ty, g.z - tz).normalize());
          const hit = ray.intersectObjects(scene.children, true).filter(h => h.distance > 0.4)[0];
          const clear = (!hit || hit.distance > 7.5);
          const ok = (Number.isFinite(wantIdx) && wantIdx >= 0) ? (i === wantIdx) : clear;
          if (ok) { pick = i; cp = { tx, ty, tz, g, d: hit ? +hit.distance.toFixed(1) : -1 }; break; }
        }
        shopfrontStats.cam = pick < 0 ? 'blocked' : { i: pick, x: +cp.tx.toFixed(2), y: +cp.ty.toFixed(2), z: +cp.tz.toFixed(2), hitD: cp.d };
        if (pick >= 0) {
          const g = cp.g;
          camera.position.set(cp.tx, cp.ty, cp.tz);
          camera.rotation.set(8 * Math.PI / 180, Math.atan2(g.x - cp.tx, g.z - cp.tz), 0);
          if (q2.get('marker') === '1') {
            // علامة اختبار: صندوق أحمر في موضع الشريط نفسه. إن ظهر فالموضع والكاميرا سليمان والمشكلة في هندسة الشريط
            const mk = new THREE.Mesh(new THREE.BoxGeometry(8, 4, 0.3), new THREE.MeshStandardMaterial({ color: 0xff0000 }));
            mk.position.set(g.x + g.nx * 0.6, g.y + 2, g.z + g.nz * 0.6);
            mk.rotation.y = g.rotY;
            scene.add(mk);
          }
          if (q2.get('dupe') === '1' && window.__shopDupFn) {
            const un = window.__shopDupFn(g.opts);
            const w2 = new THREE.Group();
            w2.add(un);
            w2.position.set(g.x + g.nx * 0.35, g.y + 6.0, g.z + g.nz * 0.35);
            w2.rotation.y = g.rotY;
            scene.add(w2);
            const bb = new THREE.Box3().setFromObject(w2);
            shopfrontStats.dupeBox = [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z].map(v => +v.toFixed(1));
          }
        }
      }
    }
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
      kit.update(dt, camera);
      tintLeaves();
      for (const k2 of extraKits) k2.update(dt, camera);
      renderer.render(scene, camera);
      if (frames === 2) window.__info = { tri: renderer.info.render.triangles, calls: renderer.info.render.calls, strips: extraKits.length };
      frames++;
      // للالتقاط: عدد الإطارات والعارض، حتى ينتظر سكربت الصورة جاهزية الخامات
      window.__frames = frames; window.__renderer = renderer; window.__tintHooks && window.__tintHooks(frames);
      if (frames === 1) setHud((q.get('debug') === 'roads' ? 'ROADS box ' + window.__roadBox + ' nan ' + window.__roadNan + ' cam ' + camera.position.toArray().map((v) => Math.round(v)).join(',') + ' · ' : '') + buildings.length + ' مبنى · ' + edges.length + ' شارع · ' + (window.__res ? window.__res.houses + ' بيت · ' : '') + (window.__veg ? window.__veg.trees + ' شجرة · ' : '') + Math.round(window.__roadTris || 0) + ' طريق · ' + (window.__kerbTris || 0) + ' بردرة · ' + (window.__walkTris || 0) + ' رصيف · ' + (window.__detailedEdges || 0) + ' ضلع مفصّل · ارتفاع ' + Math.round(localElev) + 'م' +
        (typeof __COMMIT__ !== 'undefined' ? ' · ' + __COMMIT__ : ''));
    };
    requestAnimationFrame(loop);
  } catch (e) {
    setHud('تعذّر تحميل لوس أنجلوس: ' + (e && e.message ? e.message : String(e)));
  }
}
main();
