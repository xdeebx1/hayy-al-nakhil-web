import * as THREE from 'three';

const loader = new THREE.TextureLoader();
const cache = new Map();

function tex(base, file, { srgb = false, repeat = [1, 1], mirrored = false, aniso = 8 } = {}) {
  const url = `${base}/${file}`;
  if (cache.has(url)) return cache.get(url);
  const t = loader.load(url);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = mirrored ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  cache.set(url, t);
  return t;
}

/** Loads every texture the ground kit needs. `base` is a URL/path to the textures folder. */
export function loadTextures(base = new URL('../textures/', import.meta.url).href.replace(/\/$/, '')) {
  return {
    asphalt: {
      map: tex(base, 'asphalt_albedo_1024.png', { srgb: true, mirrored: true }),
      normalMap: tex(base, 'asphalt_normal_1024.png', { mirrored: true }),
      roughnessMap: tex(base, 'asphalt_rough_1024.png', { mirrored: true }),
    },
    concrete: {
      map: tex(base, 'concrete_512.png', { srgb: true }),
      normalMap: tex(base, 'concrete_normal_512.png'),
    },
    paverGrain: tex(base, 'paver_grain_256.png', { srgb: true }),
    earth: tex(base, 'earth_1024.png', { srgb: true }),
    soil: tex(base, 'soil_pit_512.png', { srgb: true }),
    pitFrame: tex(base, 'pit_frame_512.png', { srgb: true }),
    shutter: tex(base, 'shutter_512.png', { srgb: true }),
    tiles: tex(base, 'tiles_glazed_512.png', { srgb: true }),
    plaster: tex(base, '_plaster_ref_512.png', { srgb: true }),
    stone: tex(base, '_sandstone_ref_512.png', { srgb: true }),
    grime: tex(base, 'grime_256.png', { srgb: true }),
    canvas: tex(base, 'canvas_512.png', { srgb: true }),
    paint: tex(base, 'paint_dash_512.png', { srgb: true }),
    patch: tex(base, 'patch_tar_512.png', { srgb: true }),
    trench: tex(base, 'trench_1024.png', { srgb: true }),
    manhole: tex(base, 'manhole_512.png', { srgb: true }),
    puddle: tex(base, 'puddle_512.png', { srgb: true }),
    wear: tex(base, 'wear_128x1024.png', { srgb: true }),
    wet: tex(base, 'wet_strip_64x256.png', { srgb: true }),
    clouds: tex(base, 'clouds_2048.png', { srgb: true, aniso: 4 }),
    lightpool: tex(base, 'lightpool_256.png', { srgb: true }),
  };
}
