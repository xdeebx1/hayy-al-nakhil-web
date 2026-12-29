import * as THREE from 'three';
import { buildHouse } from './residential-house.js';
import { createParts } from './residential-parts.js';
import { createVegetation } from './residential-vegetation.js';
import { mulberry32, bag } from './res-util.js';

// Residential kit for the LA street kit: houses, gardens and everything that belongs to a lot.
//
// The contract with the street kit is unchanged and is the whole point of this module: everything
// places through kit.onWalk(side, z, inset) / kit.outward(side), the front yard depth is an inset
// from the building line (not a second coordinate system), and materials are derived from the kit so
// a house and the road in front of it are lit as one street. Nothing here touches the shopfront's
// plinth, glass or sign materials: those are ground-floor retail.
//
// Cost: repeated parts (hedge segments, tree crowns, tiles, wheels, flowers) are InstancedMesh, so a
// batch of houses costs a fixed number of draw calls however many houses it holds. Unique surfaces
// (a house shell, its roof planes, its window frames) are merged per material into one buffer, which
// is the same draw call with correct metre-scale UVs instead of a stretched cube.

const D2R = Math.PI / 180;

export { mulberry32, bag } from './res-util.js';

// ---------------------------------------------------------------- residential textures
// Loaded once per kit, with `cover` = the world size each tile represents, so every surface in the
// kit has the same grain scale and a 3 m wall never has bigger stucco than a 12 m one.
const RES_COVER = {
  stucco: 2.4, clapboard: 1.44, stone: 1.2, rooftile: 0.96, shingle: 1.2,
  lawn: 2.4, hedge: 0.9, bark: 1.0, garage: 1.2, concrete: 2.0,
};

export function loadResidentialTextures(base = new URL('../textures/res/', import.meta.url).href.replace(/\/$/, '')) {
  const loader = new THREE.TextureLoader();
  const cache = new Map();
  const tex = (file, { srgb = false, cover = 1, aniso = 8 } = {}) => {
    const url = `${base}/${file}`;
    if (cache.has(url)) return cache.get(url);
    const t = loader.load(url);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / cover, 1 / cover);
    t.anisotropy = aniso;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    cache.set(url, t);
    return t;
  };
  const albedo = (file, cover, aniso) => tex(file, { srgb: true, cover, aniso });
  const data = (file, cover, aniso) => tex(file, { srgb: false, cover, aniso });
  return {
    stucco: { map: albedo('stucco_albedo_512.jpg', RES_COVER.stucco, 16), normalMap: data('stucco_normal_512.jpg', RES_COVER.stucco, 16) },
    clapboard: { map: albedo('clapboard_albedo_512.jpg', RES_COVER.clapboard, 16), normalMap: data('clapboard_normal_512.jpg', RES_COVER.clapboard, 16) },
    stone: { map: albedo('stone_albedo_512.jpg', RES_COVER.stone, 16), normalMap: data('stone_normal_512.jpg', RES_COVER.stone, 16) },
    rooftile: {
      map: albedo('rooftile_albedo_512.jpg', RES_COVER.rooftile, 16),
      normalMap: data('rooftile_normal_512.jpg', RES_COVER.rooftile, 16),
      roughnessMap: data('rooftile_rough_512.jpg', RES_COVER.rooftile, 16),
    },
    shingle: { map: albedo('shingle_albedo_512.jpg', RES_COVER.shingle, 16), normalMap: data('shingle_normal_512.jpg', RES_COVER.shingle, 16) },
    lawn: { map: albedo('lawn_albedo_512.jpg', RES_COVER.lawn, 16), normalMap: data('lawn_normal_512.jpg', RES_COVER.lawn, 16) },
    hedge: { map: albedo('hedge_albedo_512.jpg', RES_COVER.hedge, 16), normalMap: data('hedge_normal_512.jpg', RES_COVER.hedge, 16) },
    bark: { map: albedo('bark_albedo_512.jpg', RES_COVER.bark, 8), normalMap: data('bark_normal_512.jpg', RES_COVER.bark, 8) },
    leaf: tex('leaf_card_512.png', { srgb: true, cover: 1 }),
    flower: tex('flower_card_256.png', { srgb: true, cover: 1 }),
    garage: { map: albedo('garage_panel_512.jpg', RES_COVER.garage, 8), normalMap: data('garage_panel_normal_512.jpg', RES_COVER.garage, 8) },
  };
}

// ---------------------------------------------------------------- geometry merging
// One buffer per material for the whole batch. Vertices carry a colour, so a hundred houses share
// one stucco draw call and still have a hundred different paint colours.
class Merger {
  constructor() {
    this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = [];
    this.count = 0;
  }
  push(geo, matrix, color, uvScale, shadeFn) {
    const p = geo.attributes.position;
    const n = geo.attributes.normal;
    const t = geo.attributes.uv;
    const nm = new THREE.Matrix3().getNormalMatrix(matrix);
    const v = new THREE.Vector3();
    const base = this.count;
    for (let i = 0; i < p.count; i++) {
      const lx = p.getX(i), ly = p.getY(i), lz = p.getZ(i);
      v.set(lx, ly, lz).applyMatrix4(matrix);
      this.pos.push(v.x, v.y, v.z);
      if (n) { v.set(n.getX(i), n.getY(i), n.getZ(i)).applyMatrix3(nm).normalize(); this.nor.push(v.x, v.y, v.z); }
      else this.nor.push(0, 1, 0);
      if (t) this.uv.push(t.getX(i) * (uvScale ? uvScale[0] : 1), t.getY(i) * (uvScale ? uvScale[1] : 1));
      else this.uv.push(0, 0);
      // shading is evaluated in the part's own coordinates (so a wall's AO follows its own height)
      const k = shadeFn ? shadeFn(lx, ly, lz) : 1;
      if (color) this.col.push(color.r * k, color.g * k, color.b * k);
      else this.col.push(k, k, k);
    }
    const gi = geo.index;
    if (gi) for (let i = 0; i < gi.count; i++) this.idx.push(base + gi.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    this.count += p.count;
  }
  build() {
    if (!this.count) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

// ---------------------------------------------------------------- the kit
export function createResidentialKit(kit, opts = {}) {
  const T = opts.textures || loadResidentialTextures(opts.basePath);
  const K = kit.textures;                        // the street's own textures, reused where they belong
  const M = {};

  const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true }, o));

  // Walls. Each is tinted per house through vertex colour, so one material serves every paint.
  M.stucco = std({ map: T.stucco.map, normalMap: T.stucco.normalMap, roughness: 0.93, metalness: 0.0, envMapIntensity: 0.55 });
  M.stucco.normalScale.set(0.55, 0.55);
  M.clapboard = std({ map: T.clapboard.map, normalMap: T.clapboard.normalMap, roughness: 0.82, metalness: 0.0, envMapIntensity: 0.6 });
  M.clapboard.normalScale.set(0.9, 0.9);
  M.stone = std({ map: T.stone.map, normalMap: T.stone.normalMap, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.5 });
  M.stone.normalScale.set(0.8, 0.8);

  // Roofs. A roof is what you see from a car on the boulevard, so it carries a normal map and, for
  // clay, a roughness map that keeps the pans duller than the covers.
  M.rooftile = std({
    map: T.rooftile.map, normalMap: T.rooftile.normalMap, roughnessMap: T.rooftile.roughnessMap,
    roughness: 1.0, metalness: 0.0, envMapIntensity: 0.45,
  });
  M.rooftile.normalScale.set(1.15, 1.15);
  M.shingle = std({ map: T.shingle.map, normalMap: T.shingle.normalMap, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.35 });
  M.shingle.normalScale.set(1.0, 1.0);

  // Painted timber: window frames, fascia, porch posts, doors, picket fences. Semi-gloss, and the
  // only material in the kit that gets a real specular response at grazing angles.
  M.trim = std({ color: 0xffffff, roughness: 0.55, metalness: 0.0, envMapIntensity: 0.75 });
  M.trimGloss = std({ color: 0xffffff, roughness: 0.34, metalness: 0.0, envMapIntensity: 0.9 });

  // Window glass: a dielectric, the same model the shopfront uses, but its own material so the
  // houses do not inherit the retail tint. Deep-set windows read through the reveal shadow first.
  M.glass = new THREE.MeshStandardMaterial({
    color: 0x2b3234, roughness: 0.06, metalness: 0.0, envMapIntensity: 2.1,
    transparent: true, opacity: 0.62, depthWrite: false, vertexColors: true,
  });
  M.interior = std({ color: 0x0e1113, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.05 });

  // Concrete: the kit's own kerb concrete, re-tiled at a slab scale, so a driveway is the same
  // material family as the sidewalk it meets.
  const concreteMap = K.concrete.map.clone();
  concreteMap.needsUpdate = true;
  concreteMap.repeat.set(1 / RES_COVER.concrete, 1 / RES_COVER.concrete);
  const concreteNrm = K.concrete.normalMap.clone();
  concreteNrm.needsUpdate = true;
  concreteNrm.repeat.copy(concreteMap.repeat);
  M.concrete = std({ map: concreteMap, normalMap: concreteNrm, roughness: 0.88, metalness: 0.0, color: 0xffffff, envMapIntensity: 0.5 });
  M.concrete.normalScale.set(0.6, 0.6);

  // Dressed cast stone: sills, copings, step nosings, the low front wall's cap.
  M.caststone = std({ map: T.stone.map, normalMap: T.stone.normalMap, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.5 });
  M.caststone.normalScale.set(0.5, 0.5);

  // Garden ground.
  const earthMap = K.earth.clone();
  earthMap.needsUpdate = true;
  earthMap.repeat.set(1 / 2.6, 1 / 2.6);
  M.earth = std({ map: earthMap, roughness: 0.97, metalness: 0.0, color: 0xffffff, envMapIntensity: 0.3 });
  M.lawn = std({ map: T.lawn.map, normalMap: T.lawn.normalMap, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.4 });
  M.lawn.normalScale.set(0.7, 0.7);

  // Planting.
  M.hedge = std({ map: T.hedge.map, normalMap: T.hedge.normalMap, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.45 });
  M.hedge.normalScale.set(0.65, 0.65);
  M.leaf = std({
    map: T.leaf, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85, metalness: 0.0,
    envMapIntensity: 0.5, transparent: false,
  });
  M.flower = std({
    map: T.flower, alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.9, metalness: 0.0,
    envMapIntensity: 0.5, transparent: false,
  });
  M.bark = std({ map: T.bark.map, normalMap: T.bark.normalMap, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.3 });

  // Wall-base grime: a translucent band so a wall meets the ground instead of being cut off by it.
  const grimeMap = K.grime.clone();
  grimeMap.needsUpdate = true;
  grimeMap.wrapS = grimeMap.wrapT = THREE.RepeatWrapping;
  grimeMap.repeat.set(1 / 1.6, 1);
  M.grime = new THREE.MeshBasicMaterial({ map: grimeMap, transparent: true, opacity: 0.42, color: 0x6d6459, depthWrite: false, vertexColors: true });

  // Metalwork: gutters, downpipes, gate frames, mailbox, hose reel, AC grilles, tank straps.
  M.metal = std({ color: 0xffffff, roughness: 0.48, metalness: 0.72, envMapIntensity: 0.9 });
  M.iron = std({ color: 0xffffff, roughness: 0.62, metalness: 0.55, envMapIntensity: 0.7 });

  // Garage door: a sectional door with its own panel relief.
  M.garage = std({ map: T.garage.map, normalMap: T.garage.normalMap, roughness: 0.52, metalness: 0.12, envMapIntensity: 0.8 });
  M.garage.normalScale.set(0.8, 0.8);

  // Car.
  M.carPaint = std({ color: 0xffffff, roughness: 0.28, metalness: 0.55, envMapIntensity: 1.3 });
  M.carGlass = std({ color: 0x14181c, roughness: 0.12, metalness: 0.2, envMapIntensity: 1.6, transparent: true, opacity: 0.8 });
  M.rubber = std({ color: 0x1a1b1c, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.25 });
  M.chrome = std({ color: 0xd8d8d4, roughness: 0.2, metalness: 0.95, envMapIntensity: 1.4 });
  M.lamp = std({ color: 0xfff4dd, emissive: 0xffe9c0, emissiveIntensity: 0.0, roughness: 0.25, metalness: 0.1 });
  M.lampRed = std({ color: 0x8e1d18, roughness: 0.3, metalness: 0.1 });

  const parts = createParts(kit, { materials: M, textures: T });
  // trees and shrubs belong to the vegetation module; this kit only asks for them
  const vegetation = opts.vegetation || null;

  const R = {
    kit, textures: T, materials: M, parts, vegetation,
    createBatch: (o = {}) => createBatch(R, o),
    /** Convenience: a row of houses along one side of the kit's street. */
    buildRow(o = {}) { const b = createBatch(R, o); b.fillRow(o); return b.build(); },
  };
  return R;
}

// ---------------------------------------------------------------- batch
function createBatch(R, opts = {}) {
  const { materials: M } = R;
  const kit = R.kit;
  const veg = createVegetation(R.vegetation ? { provider: R.vegetation } : {});
  const inst = new Map();        // key -> { geo, mat, items: [{matrix, color}] }
  const merge = new Map();       // material key -> Merger
  const houses = [];
  const stats = { houses: 0, triangles: 0, instanced: 0, merged: 0, drawCalls: 0, parts: {} };

  function addInst(key, geo, mat, matrix, color, castShadow = true) {
    let e = inst.get(key);
    if (!e) { e = { geo, mat, items: [], castShadow, name: key }; inst.set(key, e); }
    e.items.push({ matrix: matrix.clone(), color: color || null });
    stats.parts[key] = (stats.parts[key] || 0) + 1;
    return e;
  }
  function addMerge(matKey, geo, matrix, color, uvScale, shadeFn) {
    let m = merge.get(matKey);
    if (!m) { m = new Merger(); merge.set(matKey, m); }
    m.push(geo, matrix, color, uvScale, shadeFn);
  }

  // the transform of one house: local (x along the street, z out from the building line) -> world
  function houseFrame(spec) {
    const g = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spec.yaw || 0);
    g.compose(new THREE.Vector3(spec.x, spec.groundY || 0, spec.z), q, new THREE.Vector3(1, 1, 1));
    return g;
  }

  const ctx = {
    R, M, kit, addInst, addMerge, stats, veg,
    color: (hex) => new THREE.Color(hex),
    tmpM: new THREE.Matrix4(),
    tmpV: new THREE.Vector3(),
    tmpQ: new THREE.Quaternion(),
    tmpE: new THREE.Euler(),
  };

  function addHouse(spec) {
    const frame = houseFrame(spec);
    const world = { frame, spec, geos: R.parts };
    ctx.addHouseGeometry = null;
    buildHouse(ctx, world);
    houses.push(spec);
    stats.houses++;
  }

  function fillRow(o = {}) {
    const side = o.side ?? 1;
    const z0 = o.z0 ?? -60, z1 = o.z1 ?? 60;
    const setback = o.setback ?? 6.0;
    const lots = o.lots ?? 8;
    const seed = o.seed ?? 1;
    const rnd = mulberry32(seed);
    const L = kit.lines;
    const step = (z1 - z0) / lots;
    // the outward normal of the street side; houses face the road, i.e. -outward
    const yaw = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    for (let i = 0; i < lots; i++) {
      const zc = z0 + step * (i + 0.5);
      const p = kit.onWalk(side, zc, 0);
      addHouse({
        x: p.x, z: p.z, yaw, groundY: L.walkTop,
        seed: seed * 7919 + i * 104729 + ((rnd() * 1e6) | 0),
        lotWidth: o.lotWidth || (15 + rnd() * 4),
        setback: setback + (rnd() - 0.5) * 1.2,
        streetSide: side,
        index: i,
      });
    }
  }

  function build() {
    const group = new THREE.Group();
    group.name = 'residential-batch';
    let tris = 0;
    for (const [key, e] of inst) {
      if (!e.items.length) continue;
      const im = new THREE.InstancedMesh(e.geo, e.mat, e.items.length);
      im.name = key;
      const c = new THREE.Color();
      e.items.forEach((it, i) => {
        im.setMatrixAt(i, it.matrix);
        im.setColorAt(i, it.color ? c.copy(it.color) : c.setRGB(1, 1, 1));
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = e.castShadow;
      // foliage that receives shadows picks up acne from the street kit's wide shadow frustum:
      // a 0.6 m shrub is six shadow texels wide. It still casts, it just does not receive.
      im.receiveShadow = !/shrub|leafCard|crownCore|flowers|hedge/.test(key);
      group.add(im);
      const per = (e.geo.index ? e.geo.index.count : e.geo.attributes.position.count) / 3;
      tris += per * e.items.length;
      stats.drawCalls++;
      stats.instanced += e.items.length;
    }
    for (const [matKey, m] of merge) {
      const g = m.build();
      if (!g) continue;
      const mesh = new THREE.Mesh(g, M[matKey]);
      mesh.name = 'merged-' + matKey;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      tris += (g.index ? g.index.count : 0) / 3;
      stats.drawCalls++;
      stats.merged++;
    }
    const vegObj = veg.build({ materials: M, geos: R.parts, kit });
    if (vegObj) {
      group.add(vegObj);
      stats.vegetation = { requested: veg.count(), trees: vegObj.userData.treesRequested || 0, objects: vegObj.children.length };
      stats.drawCalls += vegObj.children.length;
    }
    stats.triangles = Math.round(tris);
    group.userData.stats = stats;
    group.userData.houses = houses;
    return group;
  }

  return { addHouse, fillRow, build, stats, ctx, R };
}

export { createBatch };
