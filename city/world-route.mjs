// حي حقيقي من بصمات القاهرة، بالمولّد ونفس عمارة الشارع.
import * as THREE from 'three';
import { makeMaterials } from './src/materials.js';
import { PROFILES, recipeFor, buildFromRecipe, massingFor } from './src/world/generator.js';
import { createGroundKit } from '../ground/src/kit.js';
import { createStreetNetwork } from '../ground/src/segments.js';

const root = document.getElementById('world-root');
const hud = document.getElementById('world-hud');
const setHud = (t) => { if (hud) hud.textContent = t; };
const NEAR = 40;          // عدد المباني بالتفصيل الكامل — السقف اللي بيحكم الميزانية
const MID = 900;          // نصف قطر المستوى المتوسط

async function main() {
  try {
    const [bs, st] = await Promise.all([
      fetch('./geo/buildings.json', { cache: 'no-cache' }).then((r) => r.json()),
      fetch('./geo/streets.json', { cache: 'no-cache' }).then((r) => r.json()),
    ]);
    const buildings = bs.buildings || bs;
    const streets = st.streets || st;
    // مركز الحي: أكثف مربع كيلومتر في المستطيل (نزل السمّان عند سفح الهضبة)
    const CENTRE = [1417.8, -520.3];   // أكثف شريحة كيلومتر في المستطيل (4_2)
    const near = buildings
      .map((b) => ({ b, d: Math.hypot(b.centroid[0] - CENTRE[0], b.centroid[1] - CENTRE[1]) }))
      .sort((a, b) => a.d - b.d);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(1);
    renderer.setSize(innerWidth, innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    root.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xc9d6dd);
    scene.fog = new THREE.Fog(0xcfd8dc, 260, 1500);
    const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 4000);
    camera.rotation.order = 'YXZ';
    // نختار أطول شارع قريب ونقف في نصه ناظرين على طوله — أول فريم لازم يبان شارع
    let bestLen = 0, spawn = { x: CENTRE[0], z: CENTRE[1], dir: 0 };
    for (const s2 of streets) {
      const line = s2.pts || s2.centreline || [];
      if (line.length < 2) continue;
      let len = 0, hit = false;
      for (let i = 0; i < line.length - 1; i++) {
        const a = line[i], b = line[i + 1];
        len += Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (Math.hypot(a[0] - CENTRE[0], a[1] - CENTRE[1]) < 260) hit = true;
      }
      if (!hit || len < 120 || len <= bestLen) continue;
      bestLen = len;
      // نص الشارع
      let acc = 0, mid = len / 2;
      for (let i = 0; i < line.length - 1; i++) {
        const a = line[i], b = line[i + 1];
        const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (acc + seg >= mid) {
          const t = seg ? (mid - acc) / seg : 0;
          spawn = { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t,
                    dir: Math.atan2(b[0] - a[0], b[1] - a[1]) };
          break;
        }
        acc += seg;
      }
    }
    camera.position.set(spawn.x, 1.7, spawn.z);
    let yaw = spawn.dir, pitch = -0.02;
    camera.rotation.set(pitch, yaw, 0);    // نوقف في وسط المباني المولّدة نفسها، ونبصّ على طول أقرب شارع
    let sx = 0, sz = 0, n = 0;
    for (let i = 0; i < Math.min(NEAR, near.length); i++) { sx += near[i].b.centroid[0]; sz += near[i].b.centroid[1]; n++; }
    if (n) {
      camera.position.set(sx / n, 1.7, sz / n);
      let bd = 1e9, bdir = yaw;
      for (const s2 of streets) {
        const line = s2.pts || s2.centreline || [];
        for (let i = 0; i < line.length - 1; i++) {
          const a = line[i], b = line[i + 1];
          const d = Math.hypot(a[0] - sx / n, a[1] - sz / n);
          if (d < bd) { bd = d; bdir = Math.atan2(b[0] - a[0], b[1] - a[1]); }
        }
      }
      yaw = bdir;
      camera.rotation.set(pitch, yaw, 0);
    }



    scene.add(new THREE.HemisphereLight(0xd6e4ec, 0xb59b74, 1.4));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
    sun.position.set(-160, 240, 140);
    scene.add(sun);

    const loader = new THREE.TextureLoader();
    const mats = makeMaterials(loader);

    // أرضية الكيت: أسفلت وأرصفة وبردورات حقيقية، من شبكة الشوارع مش من شريط واحد
    const kit = createGroundKit({ scene, renderer, length: 1, roadWidth: 7.2, walkWidth: 3.4,
      basePath: './ground/textures_half' });
    kit.group.visible = false;              // بنستخدم شبكة الشوارع بدل الشريط الواحد
    const net = createStreetNetwork(kit, { renderer });
    let segCount = 0;
    for (const st2 of streets) {
      const line = st2.pts || st2.centreline;
      if (!line || line.length < 2) continue;
      if (!line.some((p) => Math.hypot(p[0] - CENTRE[0], p[1] - CENTRE[1]) < MID)) continue;
      net.addSegment({
        id: st2.id, points: line,
        roadWidth: Math.max(4, st2.width_m || 8), walk: 3.0,
        surface: /track|path|footway|service/i.test(st2.highway || '') ? 'unpaved' : 'asphalt',
      });
      segCount++;
    }
    const built = net.build();
    scene.add(built.group);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000),
      new THREE.MeshStandardMaterial({ color: 0xc9b795, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    scene.add(ground);

    // المباني: أقرب ٤٠ بالتفصيل الكامل، والباقي كتل
    let full = 0, massed = 0;
    for (let i = 0; i < near.length; i++) {
      const { b, d } = near[i];
      if (d > MID) break;
      const rec = recipeFor(b, PROFILES.cairo);
      if (i < NEAR) { scene.add(buildFromRecipe(mats, rec)); full++; }
      else { scene.add(massingFor(rec, mats)); massed++; }
    }

    const cv = renderer.domElement;
    cv.style.touchAction = 'none';

    const keys = {};
    let drag = null;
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
      const sp = keys.ShiftLeft ? 12 : 3.4;
      const s = Math.sin(yaw), c = Math.cos(yaw);
      camera.position.x += (-s * f + c * r) * sp * dt;
      camera.position.z += (-c * f - s * r) * sp * dt;
      camera.rotation.set(pitch, yaw, 0);
      renderer.render(scene, camera);
      frames++;
      if (frames === 1) setHud(full + ' مبنى كامل · ' + massed + ' كتلة · ' + segCount + ' شارع · ' + buildings.length + ' بصمة' +
        (typeof __COMMIT__ !== 'undefined' ? ' · ' + __COMMIT__ : ''));
    };
    requestAnimationFrame(loop);
    window.__world = { scene, camera, mats };
  } catch (e) {
    setHud('تعذّر بناء الحي: ' + (e && e.message ? e.message : String(e)));
  }
}
main();
