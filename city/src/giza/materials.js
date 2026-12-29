import * as THREE from 'three';
import { addMacroTint } from './build.js';

const PARAMS_DEBUG = new URLSearchParams(location.search);

// Egypt, not a generic blue gradient: dust in the haze, sand in the horizon, a hard white sun.
export const GIZA_PRESETS = [
  { h: 0, sunEl: 40, sunAz: 210, sun: '#93a9d6', power: 0.22, zenith: '#05080f', horizon: '#0d1420', haze: '#141d2c', hazeAmount: 0.5, cloud: 0, night: 1.0, fog: '#0b1018', fogD: 0.0016, hemiSky: '#18223a', hemiGround: '#0b0e14', hemi: 0.30, exposure: 1.32, lamps: 0 },
  { h: 5.2, sunEl: 3, sunAz: 95, sun: '#ff8a4c', power: 0.65, zenith: '#2a3a58', horizon: '#8a6a58', haze: '#c09070', hazeAmount: 0.88, cloud: 0, night: 0.45, fog: '#a07c62', fogD: 0.0012, hemiSky: '#3d4a63', hemiGround: '#2a2018', hemi: 0.38, exposure: 1.22, lamps: 0 },
  { h: 7.0, sunEl: 14, sunAz: 102, sun: '#ffd2a1', power: 1.75, zenith: '#356aa8', horizon: '#e2cbaa', haze: '#dcc39c', hazeAmount: 0.72, cloud: 0, night: 0.0, fog: '#dcc7a4', fogD: 0.00038, hemiSky: '#8fa6c4', hemiGround: '#8a7250', hemi: 0.58, exposure: 1.02, lamps: 0 },
  { h: 12.0, sunEl: 78, sunAz: 180, sun: '#fff0cf', power: 3.4, zenith: '#2f6cb0', horizon: '#e6d6b6', haze: '#dcc9a2', hazeAmount: 0.72, cloud: 0, night: 0.0, fog: '#e2d3b6', fogD: 0.00034, hemiSky: '#a9c0d8', hemiGround: '#a08a62', hemi: 0.62, exposure: 0.94, lamps: 0 },
  { h: 16.0, sunEl: 32, sunAz: 246, sun: '#ffdbaa', power: 2.8, zenith: '#356aa4', horizon: '#e2c9a2', haze: '#dcc296', hazeAmount: 0.82, cloud: 0, night: 0.0, fog: '#ddcbac', fogD: 0.0004, hemiSky: '#9db4d2', hemiGround: '#8f7752', hemi: 0.58, exposure: 0.97, lamps: 0 },
  { h: 18.0, sunEl: 6, sunAz: 262, sun: '#ffa863', power: 1.85, zenith: '#2b3f5c', horizon: '#d8a878', haze: '#c89a70', hazeAmount: 0.85, cloud: 0, night: 0.10, fog: '#b8946f', fogD: 0.0009, hemiSky: '#5a6270', hemiGround: '#3a322a', hemi: 0.36, exposure: 1.02, lamps: 0 },
  { h: 19.3, sunEl: -2, sunAz: 268, sun: '#a86a4e', power: 0.2, zenith: '#16233a', horizon: '#5a4a4e', haze: '#6a5450', hazeAmount: 0.7, cloud: 0, night: 0.72, fog: '#4a4148', fogD: 0.0013, hemiSky: '#2f3440', hemiGround: '#191a1c', hemi: 0.32, exposure: 1.18, lamps: 0 },
  { h: 21.0, sunEl: 40, sunAz: 290, sun: '#8fa6d2', power: 0.2, zenith: '#05080f', horizon: '#0d1420', haze: '#141d2c', hazeAmount: 0.5, cloud: 0, night: 1.0, fog: '#0b1018', fogD: 0.0016, hemiSky: '#18233a', hemiGround: '#0b0e14', hemi: 0.30, exposure: 1.32, lamps: 0 },
  { h: 24, sunEl: 40, sunAz: 210, sun: '#93a9d6', power: 0.22, zenith: '#05080f', horizon: '#0d1420', haze: '#141d2c', hazeAmount: 0.5, cloud: 0, night: 1.0, fog: '#0b1018', fogD: 0.0016, hemiSky: '#18223a', hemiGround: '#0b0e14', hemi: 0.30, exposure: 1.32, lamps: 0 },
];

const lerp = (a, b, t) => a + (b - a) * t;

function loadTex(loader, base, file, { srgb = false, repeat = 1, aniso = 8 } = {}) {
  const t = loader.load(`${base}/${file}`);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = aniso;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  return t;
}

export function makeGizaMaterials(loader, basePath = './assets/tex/giza') {
  const masonry = new THREE.MeshStandardMaterial({
    map: loadTex(loader, basePath, 'masonry_albedo_1024.jpg', { srgb: true, aniso: 8 }),
    normalMap: loadTex(loader, basePath, 'masonry_normal_1024.jpg', { aniso: 8 }),
    roughnessMap: loadTex(loader, basePath, 'masonry_rough_512.jpg'),
    vertexColors: true, roughness: 1, metalness: 0,
  });
  masonry.normalScale.set(1.15, 1.15);
  masonry.userData.macroMap = loadTex(loader, basePath, 'weather_macro_1024.jpg', { srgb: true, aniso: 4 });
  addMacroTint(masonry, 1.0);

  const strata = new THREE.MeshStandardMaterial({
    map: loadTex(loader, basePath, 'strata_albedo_1024.jpg', { srgb: true }),
    normalMap: loadTex(loader, basePath, 'strata_normal_1024.jpg'),
    vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide,
  });
  strata.normalScale.set(1.1, 1.1);
  strata.userData.macroMap = masonry.userData.macroMap;
  addMacroTint(strata, 0.7);

  const tura = new THREE.MeshStandardMaterial({
    map: loadTex(loader, basePath, 'tura_albedo_512.jpg', { srgb: true }),
    normalMap: loadTex(loader, basePath, 'tura_normal_512.jpg'),
    vertexColors: true, roughness: 0.72, metalness: 0,
  });
  tura.userData.macroMap = masonry.userData.macroMap;
  addMacroTint(tura, 0.5);

  const granite = new THREE.MeshStandardMaterial({
    map: loadTex(loader, basePath, 'granite_albedo_512.jpg', { srgb: true }),
    normalMap: loadTex(loader, basePath, 'granite_normal_512.jpg'),
    vertexColors: true, roughness: 0.62, metalness: 0.02,
  });

  const dbg = PARAMS_DEBUG.get('dbg');
  const sand = new THREE.MeshStandardMaterial({
    map: loadTex(loader, basePath, 'sand_albedo_1024.jpg', { srgb: true, aniso: 16 }),
    normalMap: loadTex(loader, basePath, 'sand_ripple_normal_1024.jpg', { aniso: 16, repeat: 2.2 }),
    roughnessMap: loadTex(loader, basePath, 'sand_rough_512.jpg'),
    vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide,
  });
  sand.normalScale.set(0.9, 0.9);

  if (PARAMS_DEBUG.get('dbg') === 'rock') strata.color.setHex(0xff0000);
  if (PARAMS_DEBUG.get('dbg') === 'sand') sand.color.setHex(0x00ff00);
  if (PARAMS_DEBUG.get('dbg') === 'nonorm') { sand.normalScale.set(0, 0); strata.normalScale.set(0, 0); }
  return { masonry, strata, tura, granite, sand };
}

