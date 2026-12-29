// مواد وخامات حيّ النخيل — PBR كامل: ألبيدو + نرمال + رِفنِس + AO
// كل خامة تُبنى من صور فوتوغرافية حقيقية، والخرائط مولّدة في tools/mkpbr.py
import * as THREE from 'three';

export const PALETTE = {
  lime:      0xf2ece0,  // جير أبيض
  chalk:     0xf7f3ea,  // أبيض طباشيري
  sand:      0xe6d3b4,  // طينة رملية
  ochre:     0xd2b184,  // كرشيف/طوب طيني
  ochreDeep: 0xb98c62,
  timber:    0x4b3627,  // خشب غامق
  timberWarm:0x6e4a32,
  teal:      0x2e6e68,  // أخضر مزرق (أبواب وشبابيك)
  blue:      0x33587f,  // أزرق بحري
  tealPale:  0x4c8b82,
  terracotta:0xa75b3d,
  iron:      0x2a2c2e,
  glass:     0x16242b,
  palmGreen: 0x5f7a3c,
  ground:    0xd9c6a3,
  asphalt:   0x6f6a61,
  kerb:      0xe6ddc9,
  sea:       0x2c4a52,
};

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function texFrom(c, repeat = 1, aniso = 8) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = aniso;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------- PBR loading
function loadSet(loader, base, { albedo, repeat = 1 }) {
  const mk = (file, srgb) => {
    const t = loader.load(file);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    t.repeat.set(repeat, repeat);
    t.channel = 0;              // AO/normal/rough all use uv0
    return t;
  };
  const s = {
    map: mk(albedo || `./assets/tex/pbr/${base}_albedo.jpg`, true),
    normalMap: mk(`./assets/tex/pbr/${base}_normal.jpg`, false),
    roughnessMap: mk(`./assets/tex/pbr/${base}_rough.jpg`, false),
  };
  // AO متشال: الهندسة مبتعملش uv1، فـaoMap كان بيقرا تكسلة صفر وتضرب الخامة في أسود
  return s;
}

// ---------------------------------------------------------------- dirt shader
// Rising damp at the base, dust on up-facing surfaces, cool tint in the damp band.
// Injected once per material; the per-house values ride in on uniforms.
const DIRT_VERT_HEAD = 'varying vec3 vDirtPos;\nvarying vec3 vDirtNrm;\nuniform float uBaseY;\n';
const DIRT_FRAG_HEAD = 'varying vec3 vDirtPos;\nvarying vec3 vDirtNrm;\nuniform float uBaseY;\nuniform vec3 uTint;\nuniform float uDirt;\n';

function applyDirt(mat, u) {
  mat.userData.u = u;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + DIRT_VERT_HEAD)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vDirtPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vDirtNrm = normalize(mat3(modelMatrix) * objectNormal);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + DIRT_FRAG_HEAD)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float dh = clamp((vDirtPos.y - uBaseY) / 3.4, 0.0, 1.0);
         float damp = mix(0.58, 1.0, smoothstep(0.0, 1.0, dh));
         float dust = smoothstep(0.30, 1.0, vDirtNrm.y) * 0.16;
         float soot = smoothstep(0.55, 1.0, -vDirtNrm.y) * 0.10;
         vec3 dirt = mix(vec3(0.86, 0.90, 0.92), vec3(1.0), smoothstep(0.0, 0.55, dh));
         vec3 tinted = diffuseColor.rgb * uTint * dirt * damp * (1.0 + dust) * (1.0 - soot);
         diffuseColor.rgb = mix(diffuseColor.rgb, tinted, uDirt);`
      );
  };
  mat.customProgramCacheKey = () => 'nakhil-dirt-1';
  return mat;
}

function dirtUniforms(seed, baseY, amount = 1.0) {
  // deterministic per-house tint: warm/cool drift, brightness drift
  let a = (seed | 0) * 2654435761 % 4294967296;
  const r = () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; };
  const b = 0.90 + r() * 0.16;                 // brightness
  const w = (r() - 0.5) * 0.06;                // warm/cool
  return {
    uTint: { value: new THREE.Color(b * (1 + w), b, b * (1 - w)) },
    uBaseY: { value: baseY },
    uDirt: { value: amount },
  };
}

// ---------------------------------------------------------------- panels / signs
export function mashrabiyaTexture() {
  const S = 512, c = canvas(S, S), g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  g.strokeStyle = '#fff';
  const n = 12, step = S / n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = i * step + step / 2, y = j * step + step / 2;
      g.lineWidth = step * 0.16;
      g.beginPath();
      const r = step * 0.42;
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2 + Math.PI / 8;
        const px = x + Math.cos(ang) * r, py = y + Math.sin(ang) * r;
        if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath();
      g.stroke();
      g.lineWidth = step * 0.07;
      g.strokeRect(i * step + step * 0.06, j * step + step * 0.06, step * 0.88, step * 0.88);
    }
  }
  return texFrom(c, 1);
}

export function shutterTexture(base = '#4b3627') {
  const W = 256, H = 512, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 16) {
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y, W, 3);
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, y + 3, W, 2);
  }
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 10; g.strokeRect(5, 5, W - 10, H - 10);
  return texFrom(c, 1);
}

export function signTexture(text, sub = '', bg = '#2c6a63', fg = '#f2e8d5') {
  const W = 1024, H = 256, c = canvas(W, H), g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // weathered paint: streaks and chips
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(0,0,0,${0.02 + Math.random() * 0.05})`;
    g.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 40, 1 + Math.random() * 3);
  }
  g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 12; g.strokeRect(6, 6, W - 12, H - 12);
  g.fillStyle = fg;
  g.direction = 'rtl';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${sub ? 108 : 132}px Cairo, system-ui, sans-serif`;
  g.fillText(text, W / 2, sub ? H * 0.42 : H * 0.52);
  if (sub) {
    g.font = '400 54px Cairo, system-ui, sans-serif';
    g.globalAlpha = 0.8;
    g.fillText(sub, W / 2, H * 0.78);
  }
  return texFrom(c, 1);
}

// glass: dark, mirror-ish, picks up the sky from the environment map
export function glassMaterial() {
  return new THREE.MeshStandardMaterial({
    color: 0x223037, roughness: 0.06, metalness: 0.72,
    envMapIntensity: 1.35,
  });
}

// ---------------------------------------------------------------- main factory
export function makeMaterials(loader) {
  const L = loader && loader.load ? loader : new THREE.TextureLoader();

  const pA = loadSet(L, 'plasterA', { repeat: 1 });
  const pB = loadSet(L, 'plasterB', { repeat: 1 });
  const st = loadSet(L, 'stone', { repeat: 1 });
  const pv = loadSet(L, 'paving', { albedo: './assets/tex/paving.jpg', repeat: 1 });
  const as = loadSet(L, 'asphalt', { albedo: './assets/tex/asphalt.jpg', repeat: 1 });
  const sd = loadSet(L, 'sand', { albedo: './assets/tex/sand.jpg', repeat: 1 });
  const tb = {
    map: null,
    normalMap: (() => { const t = L.load('./assets/tex/pbr/timber_normal.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.channel = 0; return t; })(),
    roughnessMap: (() => { const t = L.load('./assets/tex/pbr/timber_rough.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.channel = 0; return t; })(),
  };

  const wall = (set, colour, rough = 1.0) => new THREE.MeshStandardMaterial({
    ...set, color: colour, roughness: rough, metalness: 0.0,
    envMapIntensity: 0.85,
    normalScale: new THREE.Vector2(0.85, 0.85),
  });

  const plain = (colour, rough, metal = 0.0, extra = {}) => new THREE.MeshStandardMaterial({
    color: colour, roughness: rough, metalness: metal, envMapIntensity: 0.9, ...extra,
  });

  const mats = {
    tex: { plasterA: pA.map, plasterB: pB.map, paving: pv.map, sand: sd.map, asphalt: as.map },
    sets: { pA, pB, st, pv, as, sd, tb },

    // ---- walls: four surfaces, each with its own plaster and tint base
    wallLime:  wall(pA, PALETTE.lime),
    wallChalk: wall(pA, PALETTE.chalk, 0.96),
    wallCream: wall(pB, 0xefe2c8),
    wallSand:  wall(pB, PALETTE.sand),
    wallBlue:  wall(pA, 0xd6e0dd),
    wallOchre: wall(pB, PALETTE.ochre),
    wallWhite: wall(pA, 0xf7f4ee),

    // ---- stone / masonry
    stone: new THREE.MeshStandardMaterial({
      ...st, color: PALETTE.kerb, roughness: 1.0, metalness: 0.0,
      envMapIntensity: 0.8, normalScale: new THREE.Vector2(1.0, 1.0),
    }),
    kerb: new THREE.MeshStandardMaterial({ ...st, color: 0xe9e2d2, roughness: 0.95, envMapIntensity: 0.8 }),

    // ---- timber
    timber: new THREE.MeshStandardMaterial({
      ...tb, color: PALETTE.timber, roughness: 0.72, metalness: 0.0, envMapIntensity: 0.7,
      normalScale: new THREE.Vector2(0.7, 0.7),
    }),
    timberWarm: new THREE.MeshStandardMaterial({
      ...tb, color: PALETTE.timberWarm, roughness: 0.68, metalness: 0.0, envMapIntensity: 0.7,
      normalScale: new THREE.Vector2(0.7, 0.7),
    }),

    // ---- painted joinery and metal
    teal: plain(PALETTE.teal, 0.42),
    tealPale: plain(PALETTE.tealPale, 0.5),
    blue: plain(PALETTE.blue, 0.42),
    terracotta: plain(PALETTE.terracotta, 0.72),
    iron: plain(PALETTE.iron, 0.38, 0.75),
    zinc: plain(0x9aa0a2, 0.42, 0.85),
    glass: glassMaterial(),

    // ---- interior
    curtain: plain(0xe8e2d4, 0.95, 0.0, { emissive: 0x1a1712, emissiveIntensity: 0.35 }),
    interior: plain(0x241c14, 1.0, 0.0, { emissive: 0x1d1409, emissiveIntensity: 0.5 }),

    // ---- ground surfaces
    paving: new THREE.MeshStandardMaterial({ ...pv, color: 0xe0d7c4, roughness: 1.0, envMapIntensity: 0.85 }),
    asphalt: new THREE.MeshStandardMaterial({ ...as, color: 0xa8a29a, roughness: 1.0, envMapIntensity: 0.7 }),
    patch: new THREE.MeshStandardMaterial({ ...as, color: 0x6b665f, roughness: 1.0 }),
    sand: new THREE.MeshStandardMaterial({ ...sd, color: 0xd8c3a0, roughness: 1.0 }),
    grime: plain(0xbfae95, 1.0, 0.0, { transparent: true, opacity: 0.32 }),
    paint: plain(0xd9d2c0, 0.95, 0.0, { transparent: true, opacity: 0.6 }),
    crate: plain(0x9a7749, 0.88),
    canvas: plain(0xb84a35, 0.9, 0.0, { side: THREE.DoubleSide }),
  };

  // ---- per-house clone set: same textures, own tint + damp baseline
  const CLONE_KEYS = [
    'wallLime', 'wallChalk', 'wallCream', 'wallSand', 'wallBlue', 'wallOchre', 'wallWhite',
    'stone', 'kerb', 'timber', 'timberWarm', 'teal', 'tealPale', 'blue', 'terracotta',
    'iron', 'zinc', 'glass', 'curtain', 'interior', 'paving', 'crate', 'canvas',
  ];
  const WALL_KEYS = ['wallLime', 'wallChalk', 'wallCream', 'wallSand', 'wallBlue', 'wallOchre', 'wallWhite'];

  mats.forHouse = (seed, baseY = 0) => {
    const out = {};
    const u = dirtUniforms(seed, baseY, 1.0);
    for (const k of CLONE_KEYS) {
      const src = mats[k];
      if (!src) continue;
      const m = src.clone();
      // clone() copies texture references, so the maps stay shared
      applyDirt(m, {
        uTint: u.uTint, uBaseY: u.uBaseY,
        uDirt: { value: k.startsWith('wall') ? 1.0 : 0.55 },
      });
      out[k] = m;
    }
    for (const k of ['mashrabiya', 'shutterMap', 'frondTex', 'trunkTex', 'crate', 'canvas', 'grime', 'paint', 'patch', 'sand', 'asphalt']) {
      if (mats[k]) out[k] = mats[k];
    }
    out.walls = WALL_KEYS.map((k) => out[k]).filter(Boolean);
    return out;
  };

  return mats;
}
