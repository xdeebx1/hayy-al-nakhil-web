// Giza as a self-contained module: its own scene, camera, sun, sky, fog, tone mapping and input.
// One import, one call. It never touches the host's scene, camera or lights, and it saves and
// restores the renderer state it has to change, so it cannot fight whatever route it lives in.
import * as THREE from 'three';
import { createSky } from './sky.js';
import { MON, QUEENS, PIN } from './geo.js';
import { Bucket, mulberry } from './build.js';
import { heightAt, buildTerrain, buildBoulders } from './terrain.js';
import { addPyramid, addCasingCap, addGraniteBand, addKhufuCasingBlocks, addSmallPyramid, addMastabas } from './pyramids.js';
import { addSphinx } from './sphinx.js';
import { GIZA_PRESETS, makeGizaMaterials } from './materials.js';
import { addCauseway } from './causeway.js';

const lerp = (a, b, t) => a + (b - a) * t;

export function createGiza(opts = {}) {
  const {
    canvas: givenCanvas = null, renderer: hostRenderer = null,
    width = 1280, height = 720, hour = 12, view = null, basePath = './assets/tex/giza',
    ownLoop = true, pixelRatio = 1, antialias = true, onFrame = null,
  } = opts;

  // ---- renderer: use the host's, or make one
  // The route hands us a div and nothing else: the canvas and the WebGL context are ours, so the
  // host's street scene can never resize or clear them by accident.
  let renderer = hostRenderer;
  const madeRenderer = !renderer;
  let canvas = givenCanvas;
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ canvas: canvas || undefined, antialias, powerPreference: 'high-performance' });
    canvas = renderer.domElement;
    renderer.setPixelRatio(pixelRatio);
  } else {
    canvas = canvas || renderer.domElement;
  }
  // remember what we are about to change, so dispose() can put it back
  const saved = {
    toneMapping: renderer.toneMapping, exposure: renderer.toneMappingExposure,
    shadowEnabled: renderer.shadowMap.enabled, shadowType: renderer.shadowMap.type,
    shadowAuto: renderer.shadowMap.autoUpdate, outputColorSpace: renderer.outputColorSpace,
  };
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.setSize(width, height, false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, width / height, 0.5, 12000);

  // ---- sky, sun, fill
  const loader = new THREE.TextureLoader();
  const sky = createSky(renderer, { clouds: makeCloudTexture() }, 9000);
  scene.add(sky.mesh);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -320; sc.right = 320; sc.top = 320; sc.bottom = -320; sc.near = 1; sc.far = 1000;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.09; sun.shadow.radius = 2;
  scene.add(sun); scene.add(sun.target);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.6);
  scene.add(hemi);
  scene.fog = new THREE.FogExp2(0xe2d3b6, 0.0005);

  // ---- content
  const group = new THREE.Group();
  group.name = 'giza';
  scene.add(group);
  const mats = makeGizaMaterials(loader, basePath);
  const Bmason = new Bucket({ uvScale: 4.8, macroScale: 130 });
  const Bstrata = new Bucket({ uvScale: 6.5, macroScale: 150 });
  const Btura = new Bucket({ uvScale: 2.2, macroScale: 90 });
  const Bgran = new Bucket({ uvScale: 3.2, macroScale: 90 });
  const Bsand = new Bucket({ uvScale: 6, macroScale: 400 });
  buildTerrain(Bsand, Bstrata);
  addPyramid(Bmason, MON.khufu, { seed: 3 });
  addPyramid(Bmason, MON.khafre, { seed: 7 });
  addPyramid(Bmason, MON.menkaure, { seed: 11 });
  addCasingCap(Btura, MON.khafre, MON.khafre.height - 15);
  addGraniteBand(Bgran, MON.menkaure, 16);
  addKhufuCasingBlocks(Btura, MON.khufu);
  for (const q of QUEENS) addSmallPyramid(Bmason, q, heightAt(q.x, q.z));
  addMastabas(Bmason, { x0: -160, z0: -170, rows: 8, cols: 10, dx: 27, dz: 29, groundAt: heightAt });
  addSphinx(Bstrata, Bmason, Bgran);
  addCauseway(Bmason, heightAt, [MON.khafre.x + 118, MON.khafre.z + 6], [MON.sphinx.x + 58, MON.sphinx.z + 62]);
  addCauseway(Bmason, heightAt, [MON.khufu.x + 125, MON.khufu.z + 48], [MON.sphinx.x + 150, MON.sphinx.z - 30]);
  group.add(Bsand.mesh(mats.sand, 'giza-ground'));
  group.add(Bstrata.mesh(mats.strata, 'giza-rock'));
  group.add(Bmason.mesh(mats.masonry, 'giza-masonry'));
  group.add(Btura.mesh(mats.tura, 'giza-casing'));
  group.add(Bgran.mesh(mats.granite, 'giza-granite'));
  group.add(buildBoulders(mats.strata, 170));

  // ---- views
  const H = heightAt;
  const k = MON.khufu, kh = MON.khafre, mn = MON.menkaure, sp = MON.sphinx;
  const views = {
    'khufu-base': { pos: [k.x + 4, H(k.x + 4, k.z - (k.baseWid / 2 + 108)) + 1.75, k.z - (k.baseWid / 2 + 108)], look: [k.x, k.baseY + 62, k.z + 40], fov: 74 },
    'khufu-west': { pos: [k.x - (k.baseWid / 2 + 96), H(k.x - (k.baseWid / 2 + 96), k.z + 26) + 1.75, k.z + 26], look: [k.x + 30, k.baseY + 64, k.z], fov: 72 },
    sphinx: { pos: [sp.x + 62, H(sp.x + 62, sp.z - 12) + 1.75, sp.z - 12], look: [sp.x - 2, sp.baseY + 10, sp.z], fov: 52 },
    'sphinx-34': { pos: [sp.x + 48, H(sp.x + 48, sp.z - 34) + 9, sp.z - 34], look: [sp.x - 6, sp.baseY + 9, sp.z + 2], fov: 50 },
    'sphinx-side': { pos: [sp.x - 2, H(sp.x - 2, sp.z + 78) + 9, sp.z + 78], look: [sp.x - 2, sp.baseY + 8, sp.z], fov: 50 },
    panorama: { pos: [-760, H(-760, 620) + 1.75, 620], look: [k.x - 120, 90, k.z + 120], fov: 48 },
    wide: { pos: [760, 300, 1180], look: [k.x - 150, 30, k.z + 220], fov: 46 },
    plateau: { pos: [150, H(150, 300) + 1.75, 300], look: [700, -10, 700], fov: 60 },
    spawn: { pos: [PIN.x, H(PIN.x, PIN.z) + 1.75, PIN.z], look: [k.x, k.baseY + 70, k.z], fov: 62 },
  };

  // ---- player state
  const cam = { pos: new THREE.Vector3(), yaw: 0, pitch: 0, keys: {}, move: null };
  const state = { hour, view: view && views[view] ? view : 'spawn', running: false, frames: 0 };

  function applyView(name) {
    const v = views[name] || views.spawn;
    cam.pos.set(v.pos[0], v.pos[1], v.pos[2]);
    const dx = v.look[0] - v.pos[0], dy = v.look[1] - v.pos[1], dz = v.look[2] - v.pos[2];
    cam.yaw = Math.atan2(-dx, -dz);
    cam.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    camera.fov = v.fov; camera.updateProjectionMatrix();
    state.view = name;
    updateCamera();
  }
  function updateCamera() {
    camera.position.copy(cam.pos);
    camera.rotation.set(0, 0, 0);
    camera.rotateY(cam.yaw);
    camera.rotateX(cam.pitch);
  }

  // ---- time of day
  function setHour(h) {
    state.hour = ((h % 24) + 24) % 24;
    const K = GIZA_PRESETS;
    let a = K[0], b = K[K.length - 1];
    for (let i = 0; i < K.length - 1; i++) if (state.hour >= K[i].h && state.hour <= K[i + 1].h) { a = K[i]; b = K[i + 1]; break; }
    const t = a === b ? 0 : (state.hour - a.h) / (b.h - a.h);
    const n = (key) => lerp(a[key], b[key], t);
    const C = (x) => new THREE.Color(x);
    const sunColor = C(a.sun).lerp(C(b.sun), t);
    const el = n('sunEl') * Math.PI / 180, az = n('sunAz') * Math.PI / 180;
    const dir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();
    sun.color.copy(sunColor);
    sun.intensity = n('power');
    sun.castShadow = n('power') > 0.6;
    sun.position.copy(cam.pos).addScaledVector(dir, 400);
    sun.target.position.set(cam.pos.x, 0, cam.pos.z);
    sun.target.updateMatrixWorld();
    hemi.color.copy(C(a.hemiSky).lerp(C(b.hemiSky), t));
    hemi.groundColor.copy(C(a.hemiGround).lerp(C(b.hemiGround), t));
    hemi.intensity = n('hemi');
    scene.fog.color.copy(C(a.fog).lerp(C(b.fog), t));
    scene.fog.density = n('fogD');
    renderer.toneMappingExposure = n('exposure');
    const u = sky.uniforms;
    u.uZenith.value.copy(C(a.zenith).lerp(C(b.zenith), t));
    u.uHorizon.value.copy(C(a.horizon).lerp(C(b.horizon), t));
    u.uHaze.value.copy(C(a.haze).lerp(C(b.haze), t));
    u.uHazeAmount.value = n('hazeAmount');
    u.uSunColor.value.copy(sunColor);
    u.uSunDir.value.copy(dir);
    u.uSunPower.value = Math.max(n('power') / 3, 0.02);
    u.uNight.value = n('night');
    u.uCloud.value = n('cloud');
    u.uSunSize.value = 2.6;
    scene.environment = sky.updateEnvironment();
    renderer.shadowMap.needsUpdate = true;
  }

  function resize(w, h) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function update(dt) {
    const f = (cam.keys.KeyW ? 1 : 0) - (cam.keys.KeyS ? 1 : 0) - (cam.move ? cam.move.y : 0);
    const r = (cam.keys.KeyD ? 1 : 0) - (cam.keys.KeyA ? 1 : 0) + (cam.move ? cam.move.x : 0);
    const sp = cam.keys.ShiftLeft ? 13 : 4.6;
    const sinY = Math.sin(cam.yaw), cosY = Math.cos(cam.yaw);
    let vx = (-sinY * f + cosY * r), vz = (-cosY * f - sinY * r);
    const len = Math.hypot(vx, vz);
    if (len > 1) { vx /= len; vz /= len; }
    let nx = Math.max(-1050, Math.min(820, cam.pos.x + vx * sp * dt));
    let nz = Math.max(-520, Math.min(1250, cam.pos.z + vz * sp * dt));
    for (const b of blockers) {
      if (nx > b.x - b.hx && nx < b.x + b.hx && nz > b.z - b.hz && nz < b.z + b.hz) { nx = cam.pos.x; nz = cam.pos.z; break; }
    }
    cam.pos.set(nx, heightAt(nx, nz) + 1.75, nz);
    updateCamera();
    sky.mesh.position.set(cam.pos.x, 0, cam.pos.z);
    if (Math.abs(cam.pos.x - sun.position.x) > 2.5 || Math.abs(cam.pos.z - sun.position.z) > 2.5) {
      const d = sun.position.clone().sub(cam.pos).normalize();
      sun.position.copy(cam.pos).addScaledVector(d, 400);
      sun.target.position.set(cam.pos.x, 0, cam.pos.z);
      sun.target.updateMatrixWorld();
      renderer.shadowMap.needsUpdate = true;
    }
  }

  function render() {
    renderer.render(scene, camera);
    state.frames++;
    if (onFrame) onFrame(state);
  }

  // ---- input
  const blockers = [
    { x: k.x, z: k.z, hx: k.baseLen / 2 + 2, hz: k.baseWid / 2 + 2 },
    { x: kh.x, z: kh.z, hx: kh.baseLen / 2 + 2, hz: kh.baseWid / 2 + 2 },
    { x: mn.x, z: mn.z, hx: mn.baseLen / 2 + 2, hz: mn.baseWid / 2 + 2 },
    { x: sp.x + 4, z: sp.z, hx: 42, hz: 11 },
  ];
  const listeners = [];
  function on(el, ev, fn, opt) { el.addEventListener(ev, fn, opt); listeners.push([el, ev, fn, opt]); }
  function mount(container) {
    const el = container || canvas;
    if (!el) { showError('لم يتم إعطاء حاوية لعرض المشهد.'); return api; }
    if (container && canvas && canvas.parentNode !== container) {
      container.innerHTML = '';
      container.appendChild(canvas);
    }
    canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
    el.style.touchAction = 'none';
    resize(el.clientWidth || width, el.clientHeight || height);
    let drag = null;
    on(el, 'pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
    on(el, 'pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      cam.yaw -= (e.clientX - drag.x) * 0.004;
      cam.pitch = Math.max(-1.3, Math.min(1.2, cam.pitch - (e.clientY - drag.y) * 0.003));
      drag.x = e.clientX; drag.y = e.clientY;
    });
    const end = () => { drag = null; };
    on(el, 'pointerup', end); on(el, 'pointercancel', end);
    on(window, 'keydown', (e) => { cam.keys[e.code] = true; });
    on(window, 'keyup', (e) => { cam.keys[e.code] = false; });
    state.running = true;
    if (ownLoop) startLoop();
    return api;
  }
  function unmount() {
    for (const [el, ev, fn, opt] of listeners) el.removeEventListener(ev, fn, opt);
    listeners.length = 0;
    state.running = false;
    return api;
  }

  let raf = 0, last = 0;
  function startLoop() {
    if (raf) return api;
    last = performance.now();
    const tick = (t) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      update(dt);
      render();
    };
    raf = requestAnimationFrame(tick);
    return api;
  }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; return api; }

  function showError(msg) {
    const host = canvas && canvas.parentNode ? canvas.parentNode : document.body;
    let el = document.getElementById('giza-error');
    if (!el) { el = document.createElement('div'); el.id = 'giza-error'; host.appendChild(el); }
    el.dir = 'rtl';
    el.style.cssText = 'position:fixed;inset:0;z-index:99;display:flex;align-items:center;justify-content:center;' +
      'padding:24px;text-align:center;background:#14110d;color:#f3ece0;font:600 16px/1.7 system-ui,sans-serif';
    el.textContent = msg;
  }

  const api = {
    scene, camera, renderer, views, state,
    mount, unmount, resize, update, render, setHour, setView: applyView, startLoop, stopLoop,
    get hour() { return state.hour; },
    get view() { return state.view; },
    get frames() { return state.frames; },
    groundAt: heightAt,
    dispose() {
      stopLoop(); unmount();
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      for (const m of Object.values(mats)) m.dispose();
      sky.dispose();
      renderer.toneMapping = saved.toneMapping;
      renderer.toneMappingExposure = saved.exposure;
      renderer.shadowMap.enabled = saved.shadowEnabled;
      renderer.shadowMap.type = saved.shadowType;
      renderer.shadowMap.autoUpdate = saved.shadowAuto;
      renderer.outputColorSpace = saved.outputColorSpace;
      if (madeRenderer) renderer.dispose();
    },
  };

  try { setHour(hour); applyView(state.view); }
  catch (e) { showError('حصل خطأ أثناء تجهيز هضبة الجيزة: ' + (e && e.message ? e.message : e)); throw e; }
  return api;
}

// a flat, cloudless equirect for the sky shader (Giza has no cumulus)
function makeCloudTexture() {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 8;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, 16, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
