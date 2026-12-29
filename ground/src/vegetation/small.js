// The small stuff: clipped hedges, ground cover, flower clumps. Shrubs run
// through the broadleaf engine with their own species entry.

import * as THREE from 'three';
import { Rng, hashSeed } from './rng.js';
import { GeoBuilder, card, perpendicular, tube } from './geometry.js';
import { lerp, clamp, smoothstep } from './noise.js';

const LOD_CARDS = [1.0, 0.42, 0.16, 0.06];

function randUnit(rng, out = new THREE.Vector3()) {
  const z = rng.range(-1, 1);
  const a = rng.range(0, Math.PI * 2);
  const r = Math.sqrt(Math.max(0, 1 - z * z));
  return out.set(r * Math.cos(a), z, r * Math.sin(a));
}

// Clipped hedge: a rounded box of leaf cards, dense on the surface, thinner
// inside so the top does not look hollow from above.
export function buildHedge(spec, height, seed, lodIndex) {
  const lod = lodIndex | 0;
  const H = spec.hedge;
  const rng = new Rng(hashSeed(spec.id + ':' + seed));
  const leaves = new GeoBuilder();
  const bark = new GeoBuilder();
  const L = H.length;
  const depth = lerp(H.depth[0], H.depth[1], rng.next());
  const h = height;
  const round = Math.min(0.16, depth * 0.3, h * 0.25);
  const density = H.density * LOD_CARDS[clamp(lod, 0, 3)];
  const area = 2 * (L * h) + 2 * (L * depth) + 2 * (h * depth);
  const nSurface = Math.round(area * density * 0.5);
  const nInner = Math.round(nSurface * 0.35);

  const halfL = L / 2 - round, halfD = depth / 2 - round, top = h - round;
  const cardBase = H.card * (lod === 0 ? 1 : lod === 1 ? 1.15 : 1.5);

  function pushCard(p, nrm, scale) {
    const dir = randUnit(rng).multiplyScalar(0.45).addScaledVector(nrm, 0.85).normalize();
    const right = perpendicular(dir);
    right.applyAxisAngle(dir, rng.range(0, Math.PI * 2));
    const up = new THREE.Vector3().crossVectors(dir, right).normalize();
    const size = cardBase * rng.range(0.75, 1.2) * scale;
    const shade = rng.range(0.72, 1.05);
    card(leaves, p, right, up, size, size * rng.range(0.8, 1.2), [shade * 0.98, shade, shade * 0.92], {
      normal: dir, bend: rng.range(-0.2, 0.2), segs: lod === 0 ? 2 : 1,
    });
  }

  // Surface shell.
  for (let i = 0; i < nSurface; i++) {
    const face = rng.int(5); // top, +z, -z, +x, -x
    let p, nrm;
    if (face === 0) {
      p = new THREE.Vector3(rng.range(-halfL, halfL), top, rng.range(-halfD, halfD));
      nrm = new THREE.Vector3(0, 1, 0);
    } else if (face === 1 || face === 2) {
      const s = face === 1 ? 1 : -1;
      p = new THREE.Vector3(rng.range(-halfL, halfL), rng.range(0.1, top), s * halfD);
      nrm = new THREE.Vector3(0, 0, s);
    } else {
      const s = face === 3 ? 1 : -1;
      p = new THREE.Vector3(s * halfL, rng.range(0.1, top), rng.range(-halfD, halfD));
      nrm = new THREE.Vector3(s, 0, 0);
    }
    // Soften the box: pull the point toward the rounded envelope.
    p.x = clamp(p.x, -L / 2 + 0.02, L / 2 - 0.02);
    pushCard(p, nrm, 1);
  }
  // Interior, for depth when the camera looks down the top.
  for (let i = 0; i < nInner; i++) {
    const p = new THREE.Vector3(rng.range(-halfL, halfL), rng.range(0.05, top - 0.05), rng.range(-halfD, halfD));
    pushCard(p, new THREE.Vector3(0, 1, 0), 0.9);
  }

  // A few woody stems at the base so it is not floating greenery.
  const nStems = Math.max(3, Math.round(L * 1.4));
  for (let i = 0; i < nStems; i++) {
    const x = -L / 2 + (i + 0.5) * (L / nStems) + rng.range(-0.1, 0.1);
    const z = rng.range(-halfD * 0.5, halfD * 0.5);
    const sp = [new THREE.Vector3(x, 0, z), new THREE.Vector3(x + rng.range(-0.06, 0.06), h * 0.45, z + rng.range(-0.06, 0.06))];
    tube(bark, sp, [0.035, 0.018], { radial: 4, uvScale: 1, color: [0.7, 0.66, 0.6], capTip: true });
  }

  return {
    bark: bark.build(),
    leaf: leaves.build(),
    flower: null,
    stats: { cards: nSurface + nInner, tris: leaves.triCount },
    crown: { center: new THREE.Vector3(0, h * 0.5, 0), rx: L / 2, ry: h / 2, rz: depth / 2 },
    height,
  };
}

export function buildGroundCover(spec, height, seed, lodIndex) {
  const lod = lodIndex | 0;
  const G = spec.ground;
  const rng = new Rng(hashSeed(spec.id + ':' + seed));
  const leaves = new GeoBuilder();
  const density = G.density * LOD_CARDS[clamp(lod, 0, 3)];
  const n = Math.round(Math.PI * G.radius * G.radius * density * 0.5);
  const cardBase = G.card * (lod === 0 ? 1 : lod === 1 ? 1.2 : 1.7);

  for (let i = 0; i < n; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = G.radius * Math.sqrt(rng.next());
    const p = new THREE.Vector3(Math.cos(a) * r, height * rng.range(0.35, 1.0), Math.sin(a) * r);
    const nrm = randUnit(rng).multiplyScalar(0.5).add(new THREE.Vector3(0, 1, 0)).normalize();
    const right = perpendicular(nrm);
    right.applyAxisAngle(nrm, rng.range(0, Math.PI * 2));
    const up = new THREE.Vector3().crossVectors(nrm, right).normalize();
    const size = cardBase * rng.range(0.7, 1.25);
    const shade = rng.range(0.8, 1.05);
    card(leaves, p, right, up, size, size * rng.range(0.85, 1.15), [shade * 0.96, shade, shade * 0.88], {
      normal: nrm, bend: rng.range(-0.3, 0.3), segs: lod === 0 ? 2 : 1,
    });
  }
  return {
    bark: null,
    leaf: leaves.build(),
    flower: null,
    stats: { cards: n, tris: leaves.triCount },
    crown: { center: new THREE.Vector3(0, height * 0.5, 0), rx: G.radius, ry: height, rz: G.radius },
    height,
  };
}

export function buildFlowerClump(spec, height, seed, lodIndex) {
  const lod = lodIndex | 0;
  const F = spec.flowers;
  const rng = new Rng(hashSeed(spec.id + ':' + seed));
  const leaves = new GeoBuilder();
  const flowers = new GeoBuilder();
  const density = F.density * LOD_CARDS[clamp(lod, 0, 3)];
  const n = Math.round(Math.PI * F.radius * F.radius * density);
  const cardBase = F.card * (lod === 0 ? 1 : lod === 1 ? 1.2 : 1.7);

  for (let i = 0; i < n; i++) {
    const a = rng.range(0, Math.PI * 2);
    const r = F.radius * Math.sqrt(rng.next());
    const p = new THREE.Vector3(Math.cos(a) * r, height * rng.range(0.15, 0.85), Math.sin(a) * r);
    const nrm = randUnit(rng).multiplyScalar(0.55).add(new THREE.Vector3(0, 1, 0)).normalize();
    const right = perpendicular(nrm);
    right.applyAxisAngle(nrm, rng.range(0, Math.PI * 2));
    const up = new THREE.Vector3().crossVectors(nrm, right).normalize();
    const size = cardBase * rng.range(0.7, 1.25);
    const isFlower = rng.next() < 0.62;
    const target = isFlower ? flowers : leaves;
    const v = rng.range(0.85, 1.1);
    card(target, p, right, up, size, size, [v, v * 0.97, v * 1.03], {
      normal: nrm, bend: rng.range(-0.3, 0.3), segs: lod === 0 ? 2 : 1,
    });
  }
  return {
    bark: null,
    leaf: leaves.build(),
    flower: flowers.build(),
    stats: { cards: n, tris: leaves.triCount + flowers.triCount },
    crown: { center: new THREE.Vector3(0, height * 0.5, 0), rx: F.radius, ry: height, rz: F.radius },
    height,
  };
}
