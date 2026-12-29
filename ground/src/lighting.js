import * as THREE from 'three';
import { createSky } from './sky.js';

// The light rig for the street kit, pulled out of createGroundKit so that several strips can stand
// side by side in one city and share one set of lights.
//
// Two kits used to mean two suns, two hemispheres, two ambient lights, two tone mappings and two
// environment maps: the second one won every one of those, and the scene went dark. A city is many
// strips, so the rig is now its own object. The first kit creates it; every later kit is handed it.
//
//   const rig = createGroundLighting({ scene, renderer, textures });
//   const a = createGroundKit({ scene, renderer, lighting: rig, length: 240 });
//   const b = createGroundKit({ scene, renderer, lighting: rig, length: 240, origin: [0, 0, 240] });
//
// One sun, one hemisphere, one ambient bounce, one sky, one environment map, one exposure, one fog.
// Kits register a per-hour listener for their own materials (puddles, lamp pools, kerb lights) so
// nothing is lost by moving the time of day out of the kit.

const D2R = Math.PI / 180;
const lerp = (a, b, t) => a + (b - a) * t;

// one entry per hour; setTimeOfDay() blends the two neighbours
const KEYS = [
  { h: 0,    sunEl: 42, sunAz: 210, sun: '#93a9d6', power: 0.22, zenith: '#04070e', horizon: '#0c1524', haze: '#152238', hazeAmount: 0.45, cloud: 0.10, night: 1.0, fog: '#0a101c', fogD: 0.0072, hemiSky: '#18223a', hemiGround: '#0b0e14', hemi: 0.30, exposure: 1.30, lamps: 1 },
  { h: 5.2,  sunEl: 2,  sunAz: 95,  sun: '#ff8a4c', power: 0.55, zenith: '#1b2a4d', horizon: '#7d5f5a', haze: '#c08a68', hazeAmount: 0.80, cloud: 0.35, night: 0.55, fog: '#6b5a52', fogD: 0.0085, hemiSky: '#3d4a63', hemiGround: '#241d18', hemi: 0.35, exposure: 1.25, lamps: 0.55 },
  { h: 7.0,  sunEl: 16, sunAz: 102, sun: '#ffd2a1', power: 1.55, zenith: '#3d6aa8', horizon: '#e0cdb8', haze: '#e8d8c4', hazeAmount: 0.75, cloud: 0.30, night: 0.0, fog: '#cbbfae', fogD: 0.0060, hemiSky: '#bfbbb0', hemiGround: '#7d7361', hemi: 0.55, exposure: 1.05, lamps: 0.0 },
  { h: 12.0, sunEl: 34, sunAz: 236, sun: '#fff2dc', power: 3.35, zenith: '#2f66bd', horizon: '#cddbe8', haze: '#ddd6c6', hazeAmount: 1.0, cloud: 0.55, night: 0.0, fog: '#cfc7b6', fogD: 0.0058, hemiSky: '#cbc7bd', hemiGround: '#928778', hemi: 0.60, exposure: 0.96, lamps: 0.0 },
  { h: 16.0, sunEl: 19, sunAz: 236, sun: '#ffdfb4', power: 2.25, zenith: '#3a70bb', horizon: '#d9d3c6', haze: '#e9dfcd', hazeAmount: 0.92, cloud: 0.40, night: 0.0, fog: '#d6cebd', fogD: 0.0058, hemiSky: '#c8c5bb', hemiGround: '#8c8270', hemi: 0.55, exposure: 0.98, lamps: 0.0 },
  { h: 18.0, sunEl: 5,  sunAz: 262, sun: '#ffb070', power: 1.45, zenith: '#1d3252', horizon: '#b89490', haze: '#9e9a9c', hazeAmount: 0.72, cloud: 0.5, night: 0.12, fog: '#6d6f76', fogD: 0.0044, hemiSky: '#5a6270', hemiGround: '#332f2e', hemi: 0.34, exposure: 1.02, lamps: 0.3 },
  { h: 19.3, sunEl: -2, sunAz: 268, sun: '#a86a4e', power: 0.18, zenith: '#0f1b2c', horizon: '#4c525f', haze: '#555a63', hazeAmount: 0.62, cloud: 0.3, night: 0.70, fog: '#343740', fogD: 0.0076, hemiSky: '#2f3440', hemiGround: '#191a1c', hemi: 0.32, exposure: 1.20, lamps: 0.85 },
  { h: 21.0, sunEl: 30, sunAz: 290, sun: '#8fa6d2', power: 0.20, zenith: '#050a14', horizon: '#0e1728', haze: '#182740', hazeAmount: 0.45, cloud: 0.10, night: 1.0, fog: '#0b1220', fogD: 0.0072, hemiSky: '#19233a', hemiGround: '#0b0e14', hemi: 0.30, exposure: 1.32, lamps: 1 },
  { h: 24,   sunEl: 42, sunAz: 210, sun: '#93a9d6', power: 0.22, zenith: '#04070e', horizon: '#0c1524', haze: '#152238', hazeAmount: 0.45, cloud: 0.10, night: 1.0, fog: '#0a101c', fogD: 0.0072, hemiSky: '#18223a', hemiGround: '#0b0e14', hemi: 0.30, exposure: 1.30, lamps: 1 },
];

export const TIME_PRESETS = { noon: 12, afternoon: 16, dusk: 18.1, night: 22 };

function sunDirection(el, az, out = new THREE.Vector3()) {
  const e = el * D2R, a = az * D2R;
  return out.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)).normalize();
}

const smoothstep = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

// Lamps come up on their own curve, driven by the hour, not by a keyframe lerp: the lamps are already
// glowing while the sky is still blue, and only reach full after the last of the light has gone.
function lampCurve(h) {
  if (h >= 17.15 && h < 19.4) return smoothstep((h - 17.15) / 2.25);
  if (h >= 19.4 || h < 5.05) return 1;
  if (h < 6.70) return 1 - smoothstep((h - 5.05) / 1.65);
  return 0;
}

export function createGroundLighting({ scene, renderer, textures, shadowSpan = 240, shadowMap = 4096 } = {}) {
  if (!scene || !renderer) throw new Error('createGroundLighting needs { scene, renderer }');
  const C = (hex) => new THREE.Color(hex);

  const sky = createSky(renderer, textures);
  sky.mesh.name = 'sky';
  scene.add(sky.mesh);

  // a small warm bounce, so a surface the sun has left keeps its own colour instead of going to
  // whatever colour the sky is
  const bounce = new THREE.AmbientLight(0xcfc2a9, 0.20);
  bounce.name = 'bounce';
  scene.add(bounce);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.6);
  hemi.name = 'hemi';
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.name = 'sun';
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowMap, shadowMap);
  const sc = sun.shadow.camera;
  // wide across the street (both pavements and the buildings behind them), long along it, so a
  // 34 degree sun can throw a shadow the full width of the carriageway
  sc.left = -72; sc.right = 72; sc.top = shadowSpan / 2; sc.bottom = -shadowSpan / 2; sc.near = 1; sc.far = 520;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.06;
  sun.shadow.radius = 2;
  scene.add(sun);
  scene.add(sun.target);

  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene.fog = new THREE.FogExp2(0xcfd8e0, 0.0034);

  const state = {
    sunDir: new THREE.Vector3(), sunColor: C('#fff6e6'), power: 3,
    zenith: C('#2f66bd'), horizon: C('#cddbe8'), haze: C('#e3e8ea'), hazeAmount: 0.85,
    cloud: 0.28, night: 0, fog: C('#cfd8e0'), fogD: 0.0034,
    hemiSky: C('#cbc7bd'), hemiGround: C('#928778'), hemiInt: 0.6,
    exposure: 0.92, lamps: 0, hour: 12, sunEl: 34,
  };

  const listeners = [];

  function blendKeys(h) {
    let a = KEYS[0], b = KEYS[KEYS.length - 1];
    for (let i = 0; i < KEYS.length - 1; i++) {
      if (h >= KEYS[i].h && h <= KEYS[i + 1].h) { a = KEYS[i]; b = KEYS[i + 1]; break; }
    }
    const t = a === b ? 0 : (h - a.h) / (b.h - a.h);
    const n = (k) => lerp(a[k], b[k], t);
    state.hour = h;
    state.sunDir.copy(sunDirection(n('sunEl'), n('sunAz')));
    state.sunColor.copy(C(a.sun)).lerp(C(b.sun), t);
    state.power = n('power');
    state.zenith.copy(C(a.zenith)).lerp(C(b.zenith), t);
    state.horizon.copy(C(a.horizon)).lerp(C(b.horizon), t);
    state.haze.copy(C(a.haze)).lerp(C(b.haze), t);
    state.hazeAmount = n('hazeAmount');
    state.cloud = n('cloud');
    state.night = n('night');
    state.fog.copy(C(a.fog)).lerp(C(b.fog), t);
    state.fogD = n('fogD');
    state.hemiSky.copy(C(a.hemiSky)).lerp(C(b.hemiSky), t);
    state.hemiGround.copy(C(a.hemiGround)).lerp(C(b.hemiGround), t);
    state.hemiInt = n('hemi');
    state.exposure = n('exposure');
    state.lamps = n('lamps');
    state.sunEl = n('sunEl');
  }

  function setTimeOfDay(h) {
    blendKeys(((h % 24) + 24) % 24);
    state.lamps = lampCurve(state.hour);
    const u = sky.uniforms;
    u.uZenith.value.copy(state.zenith);
    u.uHorizon.value.copy(state.horizon);
    u.uHaze.value.copy(state.haze);
    u.uHazeAmount.value = state.hazeAmount;
    u.uSunColor.value.copy(state.sunColor);
    u.uSunDir.value.copy(state.sunDir);
    u.uSunPower.value = Math.max(state.power / 3, 0.02);
    u.uNight.value = state.night;
    u.uCloud.value = state.cloud;

    sun.color.copy(state.sunColor);
    sun.intensity = state.power;
    // below moon level the directional shadow is just a grey smudge on the road; the lamps light it anyway
    sun.castShadow = state.power > 0.6;
    sun.position.copy(state.sunDir).multiplyScalar(160);
    sun.target.position.set(0, 0, 0);

    hemi.color.copy(state.hemiSky);
    hemi.groundColor.copy(state.hemiGround);
    hemi.intensity = state.hemiInt;

    scene.fog.color.copy(state.fog);
    scene.fog.density = state.fogD;
    renderer.toneMappingExposure = state.exposure;

    scene.environment = sky.updateEnvironment();
    for (const fn of listeners) fn(state);
    return state;
  }

  // the sun and the sky follow the viewer, so the shadow box is a view window, not a length limit:
  // a 800 m street gets the same texel density as a 240 m one
  function update(camera) {
    if (!camera) return;
    sun.position.copy(camera.position).addScaledVector(state.sunDir, 150);
    sun.target.position.set(camera.position.x, camera.position.y, camera.position.z);
    sun.target.updateMatrixWorld();
    sky.mesh.position.set(camera.position.x, 0, camera.position.z);
  }

  return {
    sky, sun, hemi, bounce, state, update, setTimeOfDay, presets: TIME_PRESETS,
    // kits register their own per-hour material work here, so moving the clock to the rig costs nothing
    onTimeOfDay(fn) { listeners.push(fn); fn(state); return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); }; },
    dispose() { sky.dispose(); },
  };
}
