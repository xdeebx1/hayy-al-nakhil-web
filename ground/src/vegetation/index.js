// Public API for the vegetation kit.
//
//   createTree(kind, height, seed)      -> THREE.Group with 4 LOD levels inside
//   new VegetationField({...})          -> instanced placement for thousands
//   SPECIES                             -> the species table
//
// Nothing here touches the ground or house kits; the module only produces
// vegetation geometry and materials.

import * as THREE from 'three';
import { SPECIES, speciesOf, SPECIES_IDS, crownRadiusOf } from './species.js';
import { buildBroadleaf, LOD_LEVELS } from './tree.js';
import { buildPalm } from './palm.js';
import { buildHedge, buildGroundCover, buildFlowerClump } from './small.js';
import { barkMaps, leafTexture } from './textures.js';
import { hashSeed } from './rng.js';

export { SPECIES, SPECIES_IDS, LOD_LEVELS, speciesOf, crownRadiusOf };

// Distance bands in metres: near / mid / far / impostor.
export const LOD_DISTANCES = [45, 130, 340];

const materialCache = new Map();

function leafMaterial(tex, opts = {}) {
  const key = 'leaf:' + tex + ':' + (opts.tint || '');
  if (materialCache.has(key)) return materialCache.get(key);
  const map = leafTexture(tex);
  const mat = new THREE.MeshStandardMaterial({
    map,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 0.78,
    metalness: 0,
    vertexColors: true,
    // A little scattered light inside the crown, so it does not read as a
    // black hole where the sun does not reach.
    emissive: new THREE.Color(0x2a3a1e),
    emissiveIntensity: 0.75,
    name: 'veg-leaf:' + tex,
  });
  const depth = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
  });
  const out = { material: mat, depth };
  materialCache.set(key, out);
  return out;
}

export function materialsFor(spec) {
  if (materialCache.has('spec:' + spec.id)) return materialCache.get('spec:' + spec.id);
  const bark = barkMaps(spec.bark);
  const barkMat = new THREE.MeshStandardMaterial({
    map: bark.map,
    normalMap: bark.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughness: 0.92,
    metalness: 0,
    vertexColors: true,
    name: 'veg-bark:' + spec.bark,
  });
  const leaf = spec.leaf ? leafMaterial(spec.leaf.tex) : null;
  const flower = spec.leaf && spec.leaf.flower ? leafMaterial(spec.leaf.flower.tex) : null;
  const palmLeaf = spec.palm ? leafMaterial(spec.palm.tex) : null;
  const palmDead = spec.palm && spec.palm.deadTex ? leafMaterial(spec.palm.deadTex) : null;
  const hedgeLeaf = spec.hedge ? leafMaterial(spec.hedge.tex) : null;
  const groundLeaf = spec.ground ? leafMaterial(spec.ground.tex) : null;
  const flowerLeaf = spec.flowers ? leafMaterial(spec.flowers.tex) : null;
  const out = {
    bark: barkMat,
    leaf,
    flower,
    palmLeaf,
    palmDead,
    hedgeLeaf,
    groundLeaf,
    flowerLeaf,
  };
  materialCache.set('spec:' + spec.id, out);
  return out;
}

// Height normalisation: the growth model does not land exactly on the nominal
// height (a palm's fronds arch above its trunk, a broadleaf crown stops short of
// its envelope), so every tree is scaled once, uniformly, to the height the
// caller asked for. The scale is shared across all four LODs of the same tree so
// LOD switches never change size.
const heightScaleCache = new Map();

function normaliseHeight(kind, height, seed, lod, res) {
  const key = kind + '|' + height.toFixed(3) + '|' + seed;
  let k = heightScaleCache.get(key);
  if (k === undefined) {
    if (lod !== 0) return res;
    let top = 0;
    for (const part of ['bark', 'leaf', 'flower', 'dead']) {
      const g = res[part];
      if (!g) continue;
      const p = g.attributes.position.array;
      for (let i = 1; i < p.length; i += 3) if (p[i] > top) top = p[i];
    }
    k = top > 0.01 ? height / top : 1;
    k = Math.max(0.5, Math.min(2.0, k));
    heightScaleCache.set(key, k);
  }
  if (Math.abs(k - 1) > 1e-4) {
    for (const part of ['bark', 'leaf', 'flower', 'dead']) {
      const g = res[part];
      if (!g) continue;
      g.scale(k, k, k);
      g.computeBoundingSphere();
      g.computeBoundingBox();
    }
    if (res.trunk) {
      for (const q of res.trunk.pts) q.multiplyScalar(k);
      for (let i = 0; i < res.trunk.radii.length; i++) res.trunk.radii[i] *= k;
    }
    res.heightScale = k;
  }
  return res;
}

function buildGeometry(kind, height, seed, lod) {
  const spec = speciesOf(kind);
  const res = buildGeometryRaw(kind, height, seed, lod, spec);
  return normaliseHeight(kind, height, seed, lod, res);
}

function buildGeometryRaw(kind, height, seed, lod, spec) {
  switch (spec.category) {
    case 'palm': return buildPalm(spec, height, seed, lod);
    case 'hedge': return buildHedge(spec, height, seed, lod);
    case 'ground': return buildGroundCover(spec, height, seed, lod);
    case 'flowers': return buildFlowerClump(spec, height, seed, lod);
    default: return buildBroadleaf(spec, height, seed, lod);
  }
}

function partList(kind, res, mats) {
  const parts = [];
  if (res.bark) parts.push({ geo: res.bark, mat: mats.bark, depth: null, name: 'bark' });
  if (res.leaf) {
    const m = mats.palmLeaf || mats.hedgeLeaf || mats.groundLeaf || mats.flowerLeaf || mats.leaf;
    parts.push({ geo: res.leaf, mat: m.material, depth: m.depth, name: 'leaf' });
  }
  if (res.flower) {
    const m = mats.flower || mats.flowerLeaf || mats.leaf;
    parts.push({ geo: res.flower, mat: m.material, depth: m.depth, name: 'flower' });
  }
  if (res.dead) {
    const m = mats.palmDead;
    parts.push({ geo: res.dead, mat: m.material, depth: m.depth, name: 'dead' });
  }
  return parts;
}

function addPartMeshes(target, kind, res, mats, shadow = true) {
  for (const p of partList(kind, res, mats)) {
    const mesh = new THREE.Mesh(p.geo, p.mat);
    mesh.name = 'veg:' + kind + ':' + p.name;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    if (p.depth) mesh.customDepthMaterial = p.depth;
    target.add(mesh);
  }
}

// --------------------------------------------------------------- single tree

export function createTree(kind, height, seed = 1, opts = {}) {
  const spec = speciesOf(kind);
  const h = height ?? spec.defaultHeight;
  const mats = materialsFor(spec);
  const distances = opts.lodDistances || (spec.lod && spec.lod.distances) || LOD_DISTANCES;
  const group = new THREE.Group();
  group.name = 'veg-tree:' + kind;

  const lods = [];
  for (let i = 0; i < 4; i++) {
    const res = buildGeometry(kind, h, seed, i);
    const g = new THREE.Group();
    g.name = 'lod' + i;
    addPartMeshes(g, kind, res, mats, opts.shadow !== false);
    g.visible = i === 0;
    group.add(g);
    lods.push({ group: g, res });
  }

  const state = { current: 0, distances };
  group.userData = {
    kind,
    height: h,
    seed,
    spec,
    lods,
    get lodIndex() { return state.current; },
    setLOD(i) {
      const n = Math.max(0, Math.min(3, i | 0));
      if (n === state.current) return;
      lods[state.current].group.visible = false;
      lods[n].group.visible = true;
      state.current = n;
    },
    update(camera) {
      const p = camera.isCamera ? camera.position : camera;
      const d = p.distanceTo(group.position);
      const idx = d < distances[0] ? 0 : d < distances[1] ? 1 : d < distances[2] ? 2 : 3;
      group.userData.setLOD(idx);
      return idx;
    },
    stats() {
      return lods.map((l) => ({
        lod: l.res.stats,
        parts: l.group.children.length,
      }));
    },
  };
  return group;
}

// ------------------------------------------------------------ instanced field

const UP = new THREE.Vector3(0, 1, 0);

export class VegetationField {
  constructor(opts = {}) {
    this.group = new THREE.Group();
    this.group.name = 'vegetation';
    this.cellSize = opts.cellSize ?? 250;
    this.lodDistances = opts.lodDistances ?? LOD_DISTANCES;
    this.variants = Math.max(1, opts.variants ?? 2);
    this.seed = opts.seed ?? 1;
    this.refreshDistance = opts.refreshDistance ?? 3;
    this.castShadow = opts.shadow !== false;
    this._items = new Map(); // kind -> instances[]
    this._built = false;
    this._cells = [];
    this._geom = new Map();
    this._lastCam = new THREE.Vector3(1e9, 0, 0);
    this._stats = { drawCalls: 0, triangles: 0, instances: 0, cells: 0 };
    this._m4 = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._v = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._c = new THREE.Color();
  }

  // instances: [{ x, y, z, rotY, scale, scaleY, seed, tint }]
  add(kind, instances) {
    speciesOf(kind);
    if (!this._items.has(kind)) this._items.set(kind, []);
    const arr = this._items.get(kind);
    for (const it of instances) arr.push(it);
    this._built = false;
    return this;
  }

  _geometry(kind, variant, lod) {
    const key = kind + '|' + variant + '|' + lod;
    if (this._geom.has(key)) return this._geom.get(key);
    const spec = speciesOf(kind);
    const seed = hashSeed('veg:' + kind + ':' + variant + ':' + this.seed);
    const res = buildGeometry(kind, spec.defaultHeight, seed, lod);
    const mats = materialsFor(spec);
    const entry = { res, parts: partList(kind, res, mats), variant };
    this._geom.set(key, entry);
    return entry;
  }

  _build() {
    this.group.clear();
    this._cells = [];
    const cs = this.cellSize;
    const byCell = new Map();

    for (const [kind, instances] of this._items) {
      const spec = speciesOf(kind);
      for (let i = 0; i < instances.length; i++) {
        const it = instances[i];
        const cx = Math.floor(it.x / cs);
        const cz = Math.floor(it.z / cs);
        const key = cx + ':' + cz;
        let cell = byCell.get(key);
        if (!cell) {
          cell = { key, cx, cz, center: new THREE.Vector3((cx + 0.5) * cs, 0, (cz + 0.5) * cs), kinds: new Map() };
          byCell.set(key, cell);
        }
        let bucket = cell.kinds.get(kind);
        if (!bucket) {
          bucket = { kind, spec, instances: [] };
          cell.kinds.set(kind, bucket);
        }
        bucket.instances.push(it);
      }
    }

    const cellRadius = Math.SQRT1_2 * cs;
    for (const cell of byCell.values()) {
      for (const bucket of cell.kinds.values()) {
        bucket.byVariant = [];
        for (let v = 0; v < this.variants; v++) bucket.byVariant.push([]);
        bucket.instances.forEach((it, i) => {
          const v = this.variants === 1 ? 0 : (it.seed ?? i) % this.variants;
          bucket.byVariant[v].push(it);
        });
        bucket.meshes = [];
        for (let v = 0; v < this.variants; v++) {
          const list = bucket.byVariant[v];
          if (!list.length) continue;
          for (let lod = 0; lod < 4; lod++) {
            const entry = this._geometry(bucket.kind, v, lod);
            const parts = [];
            for (const p of entry.parts) {
              const im = new THREE.InstancedMesh(p.geo, p.mat, list.length);
              im.name = 'veg:' + bucket.kind + ':v' + v + ':lod' + lod + ':' + p.name;
              im.castShadow = this.castShadow;
              im.receiveShadow = true;
              im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
              if (p.depth) im.customDepthMaterial = p.depth;
              im.boundingSphere = new THREE.Sphere(cell.center.clone(), cellRadius + bucket.spec.defaultHeight * 0.8);
              im.count = 0;
              im.visible = false;
              im.frustumCulled = true;
              this.group.add(im);
              parts.push({ mesh: im, part: p });
            }
            bucket.meshes.push({ lod, variant: v, parts, list });
          }
        }
        // Per-instance tint is fixed; write it once.
        for (const m of bucket.meshes) {
          for (let i = 0; i < m.list.length; i++) {
            const it = m.list[i];
            const t = it.tint ?? 1;
            this._c.setRGB(t * 0.98, t, t * 0.95);
            for (const p of m.parts) p.mesh.setColorAt(i, this._c);
          }
        }
      }
      this._cells.push(cell);
    }
    this._built = true;
  }

  _lodFor(dist) {
    const d = this.lodDistances;
    return dist < d[0] ? 0 : dist < d[1] ? 1 : dist < d[2] ? 2 : 3;
  }

  update(camera) {
    const p = camera && camera.isCamera ? camera.position : camera;
    if (!p) return;
    if (!this._built) this._build();
    if (this._lastCam.distanceTo(p) < this.refreshDistance) return;
    this._lastCam.copy(p);

    let drawCalls = 0;
    let triangles = 0;
    let visible = 0;

    for (const cell of this._cells) {
      const cellDist = cell.center.distanceTo(p);
      if (cellDist > this.lodDistances[2] + this.cellSize) {
        // Whole cell is beyond the last band: drop it to impostors only.
      }
      for (const bucket of cell.kinds.values()) {
        for (const m of bucket.meshes) {
          m.count = 0;
        }
        // Bucket instances by LOD for this camera position.
        const counts = new Map();
        for (const m of bucket.meshes) counts.set(m, 0);
        for (let i = 0; i < bucket.instances.length; i++) {
          const it = bucket.instances[i];
          const dx = it.x - p.x, dy = (it.y || 0) - p.y, dz = it.z - p.z;
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
          const lod = this._lodFor(dist);
          const v = this.variants === 1 ? 0 : (it.seed ?? i) % this.variants;
          const m = bucket.meshes.find((mm) => mm.lod === lod && mm.variant === v);
          if (!m) continue;
          const idx = m.count++;
          const scale = it.scale ?? 1;
          const scaleY = it.scaleY ?? scale;
          const scaleXZ = it.scaleXZ ?? scale;
          this._q.setFromAxisAngle(UP, it.rotY ?? 0);
          this._v.set(it.x, it.y || 0, it.z);
          this._s.set(scaleXZ, scaleY, scaleXZ);
          this._m4.compose(this._v, this._q, this._s);
          for (const part of m.parts) part.mesh.setMatrixAt(idx, this._m4);
        }
        for (const m of bucket.meshes) {
          const n = m.count;
          for (const part of m.parts) {
            const mesh = part.mesh;
            mesh.count = n;
            mesh.visible = n > 0;
            if (n > 0) {
              mesh.instanceMatrix.needsUpdate = true;
              if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
              drawCalls++;
              const tri = part.part.geo.index ? part.part.geo.index.count / 3 : part.part.geo.attributes.position.count / 3;
              triangles += tri * n;
            }
          }
        }
        visible += bucket.instances.length;
      }
    }
    this._stats = { drawCalls, triangles: Math.round(triangles), instances: visible, cells: this._cells.length };
  }

  stats() { return { ...this._stats }; }

  dispose() {
    this.group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
    });
    this.group.clear();
    this._geom.clear();
    this._built = false;
  }
}

// --------------------------------------------------------------- convenience

export function createVegetationField(opts = {}) {
  return new VegetationField(opts);
}

// Geometry-only measurement, used by the cost report and tests.
export function measureKind(kind, height, seed = 1) {
  const spec = speciesOf(kind);
  const h = height ?? spec.defaultHeight;
  const rows = [];
  for (let lod = 0; lod < 4; lod++) {
    const res = buildGeometry(kind, h, seed, lod);
    const tris =
      (res.bark ? res.bark.index.count / 3 : 0) +
      (res.leaf ? res.leaf.index.count / 3 : 0) +
      (res.flower ? res.flower.index.count / 3 : 0) +
      (res.dead ? res.dead.index.count / 3 : 0);
    const parts =
      (res.bark ? 1 : 0) + (res.leaf ? 1 : 0) + (res.flower ? 1 : 0) + (res.dead ? 1 : 0);
    rows.push({ lod, triangles: Math.round(tris), drawCalls: parts, stats: res.stats });
  }
  return { kind, height: h, rows };
}

export { buildGeometry };


// ------------------------------------------------------- residential provider
//
// The residential kit's adapter calls one function with the whole block:
//
//   provider(items, env) -> Object3D
//   items: [{ kind, x, y, z, height, seed, yaw, tint, radius }]
//
// This returns a single object holding every tree and shrub in the batch,
// instanced per species per LOD, so a block of 32 trees costs a handful of
// draw calls instead of 64+. The returned group keeps its own LODs up to date
// from the first mesh's onBeforeRender, so the kit does not have to tick it.

export const PROVIDER_KINDS = ['washingtonia', 'phoenix', 'jacaranda', 'ficus', 'plane', 'magnolia', 'olive', 'crapemyrtle', 'shrub'];

export function createVegetationProvider(opts = {}) {
  return function vegetationProvider(items, env = {}) {
    const group = new THREE.Group();
    group.name = 'vegetation';
    const field = new VegetationField({
      cellSize: opts.cellSize ?? 400,
      variants: opts.variants ?? 2,
      seed: opts.seed ?? 1,
      shadow: opts.shadow !== false,
      lodDistances: opts.lodDistances,   // LOCAL PATCH: ladder comes from the caller (device known there)
    });
    const byKind = new Map();
    const unknown = new Set();
    for (const it of items) {
      let kind = it.kind;
      if (kind !== 'shrub') {
        try { speciesOf(kind); } catch (e) { unknown.add(kind); continue; }
      }
      const spec = speciesOf(kind === 'shrub' ? 'shrub' : kind);
      const nominalCrown = crownRadiusOf(spec);
      const h = it.height ?? spec.defaultHeight;
      const radius = it.radius ?? nominalCrown;
      const scaleXZ = nominalCrown > 0 ? radius / nominalCrown : 1;
      const scaleY = spec.category === 'palm' ? h / spec.defaultHeight : h / spec.defaultHeight;
      const rec = {
        x: it.x, y: it.y ?? 0, z: it.z,
        rotY: it.yaw ?? 0,
        scaleXZ: Math.max(0.25, scaleXZ),
        scaleY: Math.max(0.25, scaleY),
        seed: it.seed ?? 1,
        tint: typeof it.tint === 'number' ? it.tint : 1,
      };
      if (!byKind.has(kind)) byKind.set(kind, []);
      byKind.get(kind).push(rec);
    }
    for (const [kind, list] of byKind) field.add(kind === 'shrub' ? 'shrub' : kind, list);
    group.add(field.group);
    field.update(new THREE.Vector3(0, 1.7, 0));
    const first = field.group.children.find((c) => c.isInstancedMesh);
    if (first) {
      first.onBeforeRender = (renderer, scene, camera) => field.update(camera);
    }
    group.userData.field = field;
    group.userData.update = (camera) => field.update(camera);
    group.userData.stats = () => field.stats();
    group.userData.unknownKinds = [...unknown];
    group.userData.requested = items.length;
    return group;
  };
}

// Cost of a block, measured from real geometry: how many draw calls and
// triangles the provider hands the renderer for a set of requests.
export function measureBlock(items, cameraPos = new THREE.Vector3(0, 1.7, 0)) {
  const provider = createVegetationProvider();
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const group = provider(items, {});
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  group.userData.update(cameraPos);
  const t2 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const stats = group.userData.stats();
  return { ...stats, buildMs: Math.round(t1 - t0), updateMs: Math.round(t2 - t1) };
}
