// نقطة البداية: تحميل، بناء العالم، حلقة اللعب
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { loadAssets, buildEnvironment } from './loader.js';
import { createWorld, CITY } from './world.js';
import { DayCycle, LampLights } from './lighting.js';
import { Player } from './player.js';
import { Car } from './car.js';
import { CameraRig } from './camera.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { buildCharacter } from './character.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    vignette: { value: 1.0 },
    grain: { value: 0.012 },
    saturation: { value: 1.14 },
    contrast: { value: 1.06 },
    time: { value: 0 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float vignette, grain, saturation, contrast, time;
    varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, saturation);
      c.rgb = (c.rgb - 0.5) * contrast + 0.5;
      float d = distance(vUv, vec2(0.5));
      float v = smoothstep(0.92, 0.28, d * vignette);
      c.rgb *= mix(1.0, v, 0.6);
      float n = fract(sin(dot(vUv * 900.0 + time, vec2(12.9898, 78.233))) * 43758.5453);
      c.rgb += (n - 0.5) * grain;
      gl_FragColor = c;
    }`,
};

class NPC {
  constructor(scene, path, look) {
    this.char = buildCharacter(look);
    this.char.root.name = 'npc';
    scene.add(this.char.root);
    this.path = path;
    this.i = 1 % path.length;
    this.pos = new THREE.Vector3(path[0].x, CITY.WALK_H, path[0].z);
    this.speed = 1.05 + Math.random() * 0.55;
    this.yaw = 0;
    const a = this.char.actions;
    a.idle.setEffectiveWeight(0);
    a.walk.setEffectiveWeight(1);
    a.run.setEffectiveWeight(0);
    a.jump.setEffectiveWeight(0);
    a.walk.timeScale = 0.95;
    this.char.root.position.copy(this.pos);
  }

  update(dt) {
    const t = this.path[this.i];
    const dx = t.x - this.pos.x, dz = t.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.7) { this.i = (this.i + 1) % this.path.length; return; }
    this.pos.x += (dx / d) * this.speed * dt;
    this.pos.z += (dz / d) * this.speed * dt;
    this.yaw = Math.atan2(dx, dz);
    this.char.root.position.copy(this.pos);
    this.char.root.rotation.y = this.yaw;
    this.char.mixer.update(dt);
  }
}

async function boot() {
  const ui = new UI();
  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const DPR_CAP = 1.6;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.82;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 1400);
  camera.position.set(0, 3, 0);

  ui.progress(0.02, 'جارٍ تحميل الأصول…');
  const assets = await loadAssets((p, label) => ui.progress(0.02 + p * 0.9, label));
  buildEnvironment(renderer, scene, assets.hdr);
  ui.progress(0.95, 'جارٍ بناء الحي…');

  const world = await createWorld(scene, assets.textures);
  const day = new DayCycle(scene, renderer, { startHour: 15.2, dayLength: 620 });
  const lampLights = new LampLights(scene, world.lamps, 5);

  const input = new Input(canvas);
  const player = new Player(scene, { shirt: 0x2f6f8f, pants: 0x27313f, skin: 0xb9825a });
  player.reset(world.playerSpawn.x, world.playerSpawn.z);
  player.pos.y = world.heightAt(world.playerSpawn.x, world.playerSpawn.z);
  player.yaw = world.playerSpawn.yaw;

  const car = new Car(scene, { color: 0xb6302c, groundHeightAt: world.heightAt });
  car.setPose(world.carSpawn.x, world.carSpawn.z, world.carSpawn.yaw);

  const rig = new CameraRig(camera, world.colliders);
  rig.colliderMeshes = world.colliderMeshes || [];
  rig.yaw = world.playerSpawn.yaw;
  // كاميرا تبدأ ورا اللاعب مباشرة، مش من مركز العالم
  camera.position.set(player.pos.x, player.pos.y + 2.2, player.pos.z + 5.0);
  rig._target.copy(player.pos).add(new THREE.Vector3(0, 1.45, 0));

  // مشاة في الخلفية
  const npcs = [];
  const looks = [
    { shirt: 0x8a4b3a, pants: 0x2b2f36, skin: 0xc99a6b, hair: 0x241a12 },
    { shirt: 0x3f6b4f, pants: 0x1f2630, skin: 0xa9714a, hair: 0x1a1410 },
    { shirt: 0xd0c8b6, pants: 0x3a3f48, skin: 0xd8ab84, hair: 0x2a1e14 },
    { shirt: 0x5a4a8a, pants: 0x22262e, skin: 0x8f5f3d, hair: 0x120d09 },
    { shirt: 0xc7a13c, pants: 0x2d3138, skin: 0xbf8c60, hair: 0x1e1710 },
    { shirt: 0x2d5f7a, pants: 0x191d24, skin: 0xd2a37a, hair: 0x2b2118 },
  ];
  world.npcPaths.forEach((path, i) => npcs.push(new NPC(scene, path, looks[i % looks.length])));

  // post-processing
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
  composer.setSize(window.innerWidth, window.innerHeight);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.05, 0.35, 2.4);
  composer.addPass(bloom);
  const grade = new ShaderPass(GradeShader);
  composer.addPass(grade);
  composer.addPass(new OutputPass());

  let state = 'ready';         // ready | playing | paused
  let driving = false;
  let timeScaleIdx = 0;
  const timeScales = [1, 24, 120];
  let fpsAvg = 60, qualityReduced = false;

  const enterCar = () => {
    if (driving) return;
    const d = player.pos.distanceTo(car.pos);
    if (d > 4.2) return false;
    driving = true;
    player.setVisible(false);
    ui.setPrompt(false);
    rig.setMode('car');
    ui.setHints('W S تسارع/فرملة · A D توجيه · Space فرامل يد · E نزول · T وقت');
    return true;
  };
  const exitCar = () => {
    if (!driving) return false;
    driving = false;
    const p = car.exitPoint();
    player.reset(p.x, p.z);
    player.pos.y = world.heightAt(p.x, p.z);
    player.setVisible(true);
    rig.setMode('foot');
    ui.setHints('W A S D حركة · Shift جري · Space نط · E ركوب · T وقت');
    return true;
  };

  input.onKeyDown = (code) => {
    if (state !== 'playing') {
      if (code === 'Enter' || code === 'Space') { if (state === 'ready') startGame(); }
      return;
    }
    if (code === 'KeyE') { if (driving) exitCar(); else enterCar(); }
    if (code === 'KeyT') {
      timeScaleIdx = (timeScaleIdx + 1) % timeScales.length;
      day.timeScale = timeScales[timeScaleIdx];
    }
    if (code === 'Escape') { state = 'paused'; ui.setPaused(true); input.exitPointerLock(); }
  };

  const startGame = () => {
    state = 'playing';
    ui.beginPlay();
    try { const pr = canvas.requestPointerLock(); if (pr && pr.catch) pr.catch(() => {}); } catch (_) {}
  };

  document.getElementById('start-btn').addEventListener('click', startGame);
  document.getElementById('resume-btn').addEventListener('click', () => {
    state = 'playing';
    ui.setPaused(false);
    try { const pr = canvas.requestPointerLock(); if (pr && pr.catch) pr.catch(() => {}); } catch (_) {}
  });
  canvas.addEventListener('click', () => {
    if (state === 'playing') { try { const pr = canvas.requestPointerLock(); if (pr && pr.catch) pr.catch(() => {}); } catch (_) {} }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
  });

  ui.progress(1, 'جاهز');
  ui.showStart();

  let last = performance.now();
  let elapsed = 0;
  const tmpV = new THREE.Vector3();

  function stepSimulation(dt) {
    elapsed += dt;
    if (driving) {
      car.update(dt, input, world.colliders, day.nightFactor);
      player.pos.copy(car.pos);
    } else {
      player.update(dt, { input, camYaw: rig.yaw, colliders: world.colliders, groundMeshes: world.groundMeshes });
      const d = player.pos.distanceTo(car.pos);
      ui.setPrompt(d < 4.2, 'اضغط <kbd>E</kbd> لركوب العربية');
    }
    rig.update(dt, { input, player, car });
    day.update(dt);
    day.followTarget(driving ? car.pos : player.pos);
    world.setNight(day.nightFactor);
    lampLights.update(dt, camera.position, day.nightFactor);
    for (const n of npcs) n.update(dt);
    ui.setClock(day.clockString());
    ui.setSpeed(car.kmh(), driving);
    grade.uniforms.time.value = elapsed;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000;
    last = now;
    const dt = Math.min(0.05, Math.max(0.0001, raw));
    elapsed += dt;

    fpsAvg = fpsAvg * 0.94 + (1 / Math.max(raw, 0.0001)) * 0.06;
    if (!qualityReduced && fpsAvg < 42 && elapsed > 4) {
      qualityReduced = true;
      renderer.setPixelRatio(1);
      composer.setPixelRatio(1);
      bloom.strength = 0.16;
    }

    if (state === 'playing') stepSimulation(dt);

    composer.render();
  }
  requestAnimationFrame(frame);

  // للتجربة الآلية
  window.__game = {
    get state() { return state; },
    get driving() { return driving; },
    player, car, world, day, rig, camera, scene, renderer, composer, bloom, grade,
    enterCar, exitCar, setTime: (h) => day.setTime(h),
    start: startGame,
    fps: () => fpsAvg,
    teleport: (x, z) => { player.reset(x, z); player.pos.y = world.heightAt(x, z); },
    simulate: (seconds, keys = []) => {
      const dt = 1 / 60;
      for (const k of keys) input.keys[k] = true;
      for (let i = 0; i < Math.round(seconds * 60); i++) stepSimulation(dt);
      for (const k of keys) input.keys[k] = false;
      return {
        driving, speed: +car.speed.toFixed(2), kmh: +car.kmh().toFixed(1),
        player: player.pos.toArray().map((v) => +v.toFixed(2)),
        car: car.pos.toArray().map((v) => +v.toFixed(2)),
        grounded: player.grounded,
      };
    },
  };
}

boot().catch((err) => {
  console.error(err);
  const s = document.getElementById('load-status');
  if (s) s.textContent = 'حصلت مشكلة في التحميل: ' + err.message;
});
