import * as THREE from 'three';

// ---------------------------------------------------------------- vegetation adapter
//
// The residential kit does not grow trees or shrubs itself. A separate vegetation module owns that:
// real branching structure, species, leaf cards, whatever it settles on. This file is the only thing
// in the residential kit that knows about vegetation, so swapping the module in is one function.
//
// Contract with the vegetation module (see setProvider):
//
//   provider(items, env) -> Object3D
//
//   items: [{ kind, x, y, z, height, seed, yaw, tint, radius }]  (world coordinates, y = ground)
//   env:   { materials, geos, kit }                              (the residential kit's own)
//
// The provider returns one object holding every tree and shrub in the batch, so it can instance
// across the whole block rather than per house. Its cost is its own; the residential batch adds the
// returned object to its group and reports it as one line in the stats.
//
// Until that module lands, `placeholderProvider` keeps the demo honest: it is the residential kit's
// own card-cloud foliage, kept only so a house is not standing in an empty garden, and it is not the
// shape the game will ship with.

const D2R = Math.PI / 180;

export function createVegetation(opts = {}) {
  let provider = opts.provider || null;
  const items = [];
  return {
    /** Queue a plant. Called by the house builder, in world coordinates. */
    request(kind, spec) {
      items.push(Object.assign({ kind }, spec));
    },
    /** Swap in the vegetation module. */
    setProvider(fn) { provider = fn; },
    get provider() { return provider; },
    count: () => items.length,
    items,
    /** Build everything queued so far. Returns null when there is nothing to plant. */
    build(env) {
      if (!items.length) return null;
      const build = provider || placeholderProvider;
      const obj = build(items, env || {});
      if (obj) obj.name = obj.name || 'vegetation';
      return obj;
    },
  };
}

// ---------------------------------------------------------------- placeholder
// A trunk and a cloud of leaf cards on a rounded mass. Deliberately plain: scaffolding so a house is
// not standing in an empty garden until the vegetation module lands, and the first thing that module
// replaces. It is not the shape the game ships with.
function placeholderProvider(items, env) {
  const M = env.materials || {};
  const geos = env.geos || {};
  const group = new THREE.Group();
  group.name = 'vegetation-placeholder';

  const trunkGeo = geos.trunk ? geos.trunk[0] : new THREE.CylinderGeometry(0.09, 0.14, 1, 10, 1);
  const cardGeo = geos.leaf || new THREE.PlaneGeometry(1, 1);
  const coreGeo = geos.core || new THREE.IcosahedronGeometry(1, 1);
  const leafMat = M.leaf || new THREE.MeshStandardMaterial({ color: 0x3f5a30, side: THREE.DoubleSide });
  const coreMat = M.hedge || new THREE.MeshStandardMaterial({ color: 0x35502c });
  const barkMat = M.bark || new THREE.MeshStandardMaterial({ color: 0x6b5a48 });

  // Trees are not faked here. A straight trunk with a ball of cards on top is the lollipop that got
  // rejected, and drawing a bad tree is worse than drawing none: the requests are queued and counted,
  // and the vegetation module fills them. Shrubs are small enough that a card cluster reads as a bush.
  const trees = [];
  const shrubs = items.filter((i) => i.kind === 'shrub');
  group.userData.treesRequested = items.length - shrubs.length;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const col = new THREE.Color();
  const rand = (seed) => { let x = (seed >>> 0) || 1; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; };

  const treeCards = (cr) => Math.max(24, Math.min(280, Math.round((4 * Math.PI * cr * cr) / 0.34)));
  const totalTreeCards = trees.reduce((n, t) => n + treeCards(t.radius || (t.height || 7) * 0.3), 0);
  if (trees.length) {
    const tm = new THREE.InstancedMesh(trunkGeo, barkMat, trees.length);
    const cm = new THREE.InstancedMesh(cardGeo, leafMat, totalTreeCards);
    const km = new THREE.InstancedMesh(coreGeo, coreMat, trees.length);
    let ci = 0;
    trees.forEach((t, i) => {
      const r = rand(t.seed || (i + 1));
      const h = t.height || 7;
      const trunkH = h * 0.62;
      const cr = t.radius || h * 0.3;
      m4.compose(v.set(t.x, t.y || 0, t.z), q.identity(), s.set(1, trunkH, 1));
      tm.setMatrixAt(i, m4);
      m4.compose(v.set(t.x, (t.y || 0) + trunkH + cr * 0.15, t.z), q.identity(), s.set(cr * 0.88, cr * 0.85, cr * 0.88));
      km.setMatrixAt(i, m4);
      km.setColorAt(i, col.set(0x546a4a));
      const Z = new THREE.Vector3(0, 0, 1);
      const dir = new THREE.Vector3();
      const roll = new THREE.Quaternion();
      const nCards = treeCards(cr);
      const cardSize = Math.max(0.45, Math.min(0.8, cr * 0.42));
      for (let k = 0; k < nCards; k++) {
        const yy = 1 - ((k + 0.5) / nCards) * 2;
        const rad = Math.sqrt(Math.max(0, 1 - yy * yy));
        const th = k * 2.39996323 + (t.yaw || 0);
        const rr = cr * (0.78 + 0.3 * r());
        dir.set(Math.cos(th) * rad, yy, Math.sin(th) * rad).normalize();
        q.setFromUnitVectors(Z, dir);
        q.multiply(roll.setFromAxisAngle(dir, r() * 6.283));
        m4.compose(
          v.set(t.x + dir.x * rr, (t.y || 0) + trunkH + cr * 0.15 + dir.y * rr, t.z + dir.z * rr),
          q,
          s.setScalar(cardSize * (0.8 + 0.4 * r())),
        );
        cm.setMatrixAt(ci, m4);
        cm.setColorAt(ci, col.setScalar(0.62 + 0.4 * Math.max(0, yy * 0.5 + 0.5)));
        ci++;
      }
    });
    for (const m of [tm, cm, km]) { m.castShadow = true; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; group.add(m); }
  }

  const shrubCards = (rad) => Math.max(10, Math.min(60, Math.round((4 * Math.PI * rad * rad) / 0.16)));
  const totalShrubCards = shrubs.reduce((n, sh) => n + shrubCards(sh.radius || 0.6), 0);
  if (shrubs.length) {
    const km = new THREE.InstancedMesh(coreGeo, coreMat, shrubs.length);
    const cm = new THREE.InstancedMesh(cardGeo, leafMat, totalShrubCards);
    let ci = 0;
    shrubs.forEach((sh, i) => {
      const r = rand(sh.seed || (i + 7));
      const rad = sh.radius || 0.6;
      const cy = (sh.y || 0) + rad * 0.8;
      m4.compose(v.set(sh.x, cy, sh.z), q.identity(), s.set(rad * 0.9, rad * 0.82, rad * 0.9));
      km.setMatrixAt(i, m4);
      km.setColorAt(i, col.set(0x5c7350));
      const Z2 = new THREE.Vector3(0, 0, 1);
      const dir2 = new THREE.Vector3();
      const roll2 = new THREE.Quaternion();
      const nCards = shrubCards(rad);
      const cardSize = Math.max(0.22, Math.min(0.4, rad * 0.55));
      for (let k = 0; k < nCards; k++) {
        const yy = 1 - ((k + 0.5) / nCards) * 2;
        const rr2 = Math.sqrt(Math.max(0, 1 - yy * yy));
        const th = k * 2.39996323;
        const rr = rad * (0.8 + 0.3 * r());
        dir2.set(Math.cos(th) * rr2, yy, Math.sin(th) * rr2).normalize();
        q.setFromUnitVectors(Z2, dir2);
        q.multiply(roll2.setFromAxisAngle(dir2, r() * 6.283));
        m4.compose(
          v.set(sh.x + dir2.x * rr, Math.max((sh.y || 0) + 0.06, cy + dir2.y * rr), sh.z + dir2.z * rr),
          q,
          s.setScalar(cardSize * (0.8 + 0.4 * r())),
        );
        cm.setMatrixAt(ci, m4);
        cm.setColorAt(ci, col.setScalar(0.6 + 0.4 * Math.max(0, yy * 0.5 + 0.5)));
        ci++;
      }
    });
    for (const m of [km, cm]) { m.castShadow = true; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; group.add(m); }
  }
  return group;
}
