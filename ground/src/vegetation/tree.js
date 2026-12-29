// Broadleaf tree growth: trunk -> primary limbs -> secondary limbs -> twigs,
// with leaf clusters at the twig ends. The crown is the sum of those clusters,
// never a filled sphere.
//
// Determinism: every limb and every cluster gets its own RNG derived from
// (species, seed, path through the branch tree). That keeps the skeleton
// identical across LODs, so switching LOD moves leaves, never branches.

import * as THREE from 'three';
import { Rng, hashSeed } from './rng.js';
import { GeoBuilder, tube, card, perpendicular, samplePolyline } from './geometry.js';
import { smoothstep, lerp, clamp } from './noise.js';

const UP = new THREE.Vector3(0, 1, 0);

export const LOD_LEVELS = [
  { name: 'near', dropLevels: 0, radial: 1.0, segs: 1.0, cardKeep: 1.0, cardsPer: 1.0, cardScale: 1.0, cardSegs: 2, trunkSegs: 1.0 },
  { name: 'mid', dropLevels: 1, radial: 0.62, segs: 0.75, cardKeep: 0.6, cardsPer: 0.42, cardScale: 1.24, cardSegs: 1, trunkSegs: 0.8 },
  { name: 'far', dropLevels: 2, radial: 0.45, segs: 0.6, cardKeep: 0.34, cardsPer: 0.24, cardScale: 1.9, cardSegs: 1, trunkSegs: 0.55 },
  { name: 'impostor', dropLevels: 9, radial: 0.3, segs: 0.5, cardKeep: 0.2, cardsPer: 0.10, cardScale: 3.2, cardSegs: 1, trunkSegs: 0.4 },
];

// ---------------------------------------------------------------- envelope

export function makeEnvelope(spec, height, rng) {
  const c = spec.crown || { cy: 0.6, rx: 0.4, ry: 0.35, rz: 0.4 };
  const center = new THREE.Vector3(0, height * c.cy, 0);
  const rx = Math.max(0.05, height * c.rx);
  const ry = Math.max(0.05, height * c.ry);
  const rz = Math.max(0.05, height * c.rz);
  const lobes = c.lobes || 5;
  const amp = c.lobeAmp ?? 0.08;
  const phase = rng.range(0, Math.PI * 2);
  const asymA = rng.range(0, Math.PI * 2);
  const asym = c.asym ?? 0.1;

  // The crown is not one ellipsoid: it is a handful of offset lobes, the way a
  // real crown is a set of clumps that grew toward the light. The surface is
  // the outer envelope of those lobes, which gives the silhouette its bumps
  // and hollows and stops the tree reading as a dome.
  const parts = [{ c: new THREE.Vector3(0, 0, 0), rx, ry, rz }];
  const nLobes = 4;
  for (let i = 0; i < nLobes; i++) {
    const a = (i / nLobes) * Math.PI * 2 + rng.range(-0.5, 0.5);
    const up = rng.range(-0.45, 0.55);
    const spread = rng.range(0.34, 0.62);
    const sc = rng.range(0.46, 0.72);
    parts.push({
      c: new THREE.Vector3(Math.cos(a) * rx * spread, up * ry * 0.7, Math.sin(a) * rz * spread),
      rx: rx * sc,
      ry: ry * sc * rng.range(0.8, 1.15),
      rz: rz * sc,
    });
  }

  const _d = new THREE.Vector3();
  function rayLobe(d, p) {
    const ox = -p.c.x, oy = -p.c.y, oz = -p.c.z;
    const a = (d.x * d.x) / (p.rx * p.rx) + (d.y * d.y) / (p.ry * p.ry) + (d.z * d.z) / (p.rz * p.rz);
    const b = 2 * ((ox * d.x) / (p.rx * p.rx) + (oy * d.y) / (p.ry * p.ry) + (oz * d.z) / (p.rz * p.rz));
    const cc = (ox * ox) / (p.rx * p.rx) + (oy * oy) / (p.ry * p.ry) + (oz * oz) / (p.rz * p.rz) - 1;
    const disc = b * b - 4 * a * cc;
    if (disc < 0) return 0;
    return Math.max(0, (-b + Math.sqrt(disc)) / (2 * a));
  }

  function radiusAt(dir) {
    _d.copy(dir).normalize();
    let R = 0;
    for (const p of parts) R = Math.max(R, rayLobe(_d, p));
    const horiz = Math.sqrt(_d.x * _d.x + _d.z * _d.z);
    if (amp) R *= 1 + amp * Math.cos(lobes * Math.atan2(_d.z, _d.x) + phase) * horiz;
    if (asym) R *= 1 + asym * (_d.x * Math.cos(asymA) + _d.z * Math.sin(asymA)) * horiz;
    return Math.max(0.2, R);
  }
  return { center, radiusAt, rx, ry, rz };
}

function randInt(rng, pair) {
  return Math.round(lerp(pair[0], pair[1], rng.next()));
}
function randRange(rng, pair) {
  return lerp(pair[0], pair[1], rng.next());
}
function randomUnit(rng, out = new THREE.Vector3()) {
  const z = rng.range(-1, 1);
  const a = rng.range(0, Math.PI * 2);
  const r = Math.sqrt(Math.max(0, 1 - z * z));
  return out.set(r * Math.cos(a), z, r * Math.sin(a));
}
function rotateDir(dir, pitchDeg, azRad, out = new THREE.Vector3()) {
  const ref = Math.abs(dir.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : UP;
  const side = new THREE.Vector3().crossVectors(dir, ref).normalize();
  const axis = side.applyAxisAngle(dir, azRad).normalize();
  return out.copy(dir).applyAxisAngle(axis, (pitchDeg * Math.PI) / 180).normalize();
}

// ------------------------------------------------------------------ growth

function growLimb(ctx, start, dir0, length, radius, level, path) {
  const P = ctx.spec.levels[level];
  const rng = new Rng(hashSeed(ctx.spec.id + ':' + ctx.seed + ':limb:' + path));
  const segs = Math.max(2, Math.round(P.segs * ctx.lod.segs));
  const step = length / segs;
  const d = dir0.clone().normalize();
  const p = start.clone();
  const env = ctx.env;
  const pts = [start.clone()];
  const radii = [radius];
  const jitter = 0.30 + level * 0.10;

  for (let i = 1; i <= segs; i++) {
    const toC = p.clone().sub(env.center);
    const dist = toC.length() || 1e-6;
    const radial = toC.divideScalar(dist);
    d.addScaledVector(UP, P.trop * step * 0.5);
    d.addScaledVector(radial, P.spread * step * 0.45);
    d.x += rng.gauss() * jitter * 0.12;
    d.y += rng.gauss() * jitter * 0.09;
    d.z += rng.gauss() * jitter * 0.12;
    d.normalize();

    const envR = env.radiusAt(radial);
    const next = p.clone().addScaledVector(d, step);
    const nextDist = next.distanceTo(env.center);
    if (nextDist > envR * 0.93) {
      // Run along the crown surface instead of bursting out of it.
      const inward = env.center.clone().sub(next).normalize();
      // Blend toward the surface tangent, not straight at the crown centre, so
      // the limb runs along the crown instead of folding back into it.
      const tang = d.clone().addScaledVector(inward, -d.dot(inward)).normalize();
      d.lerp(tang.addScaledVector(inward, 0.35).normalize(), 0.55).normalize();
      if (nextDist > envR * 1.10 && i > 2) break;
    }
    p.addScaledVector(d, step);
    pts.push(p.clone());
    radii.push(radius * (1 - 0.42 * (i / segs)));
  }

  // A terminal twig ends inside its own foliage, not past it.
  if (level >= ctx.maxLevel && pts.length > 1) {
    const last = pts[pts.length - 1];
    const prev = pts[pts.length - 2];
    last.lerp(prev, 0.10);
  }

  ctx.branches.push({ pts, radii, level });
  ctx.stats.branches++;

  const maxLevel = ctx.maxLevel;
  if (level < maxLevel) {
    const CP = ctx.spec.levels[level + 1];
    const n = randInt(rng, P.count);
    for (let k = 0; k < n; k++) {
      const f = P.from
        ? lerp(P.from[0], P.from[1], (k + 0.5) / n + rng.range(-0.06, 0.06))
        : lerp(0.58, 1.0, (k + 0.5) / n + rng.range(-0.05, 0.05));
      const s = samplePolyline(pts, clamp(f, 0.05, 1));
      const az = k * 2.39996 + rng.range(-0.6, 0.6);
      const pitch = randRange(rng, CP.pitch);
      const cd = rotateDir(s.d.clone(), pitch, az);
      const clen = length * randRange(rng, CP.len) * rng.range(0.9, 1.1);
      const fIdx = Math.min(radii.length - 1, Math.round(clamp(f, 0, 1) * (radii.length - 1)));
      const crad = radii[fIdx] * randRange(rng, CP.rad);
      growLimb(ctx, s.p.clone(), cd, Math.max(0.35, clen), Math.max(0.012, crad), level + 1, path + '.' + k);
    }
  } else {
    // Foliage-bearing tips along the last third of the twig.
    const tipRng = new Rng(hashSeed(ctx.spec.id + ':' + ctx.seed + ':tips:' + path));
    const fracs = ctx.maxLevel <= 0 ? [1.0] : [0.68, 1.0];
    for (const f of fracs) {
      const s = samplePolyline(pts, f);
      ctx.tips.push({
        p: s.p.clone(),
        d: s.d.clone(),
        level,
        scale: ctx.maxLevel <= 0 ? 1.5 : 1.0,
        path: path + '@' + f,
        rng: tipRng,
      });
    }
  }
}

// ------------------------------------------------------------------- leaves

function addLeafClusters(ctx, leafBuilder, flowerBuilder) {
  const spec = ctx.spec;
  const L = spec.leaf;
  const env = ctx.env;
  const lod = ctx.lod;
  const hScale = Math.pow(ctx.height / spec.defaultHeight, 0.35);
  const clusterR = L.clusterR * Math.pow(ctx.height / spec.defaultHeight, 0.55);
  const baseCard = L.card * hScale * lod.cardScale;

  for (const tip of ctx.tips) {
    const trng = new Rng(hashSeed('cluster:' + ctx.seed + ':' + tip.path));
    if (trng.next() > lod.cardKeep) continue;
    const nClusters = Math.max(1, Math.round(randInt(trng, L.clustersPerTip) * (lod.cardKeep < 1 ? 1 : 1)));
    let placed = 0;
    for (let c = 0; c < nClusters; c++) {
      const cRng = new Rng(hashSeed('cl:' + ctx.seed + ':' + tip.path + ':' + c));
      const center = tip.p.clone()
        .addScaledVector(tip.d, cRng.range(-0.15, 0.45) * clusterR * tip.scale)
        .add(randomUnit(cRng).multiplyScalar(clusterR * 0.3 * tip.scale));
      const nCards = Math.max(2, Math.round(randRange(cRng, L.perCluster) * lod.cardsPer * tip.scale));

      for (let i = 0; i < nCards; i++) {
        const dir = randomUnit(cRng);
        const r = clusterR * tip.scale * Math.pow(cRng.next(), 0.55);
        const p = center.clone().addScaledVector(dir, r);
        const toC = p.clone().sub(env.center);
        const dn = clamp(toC.length() / env.radiusAt(toC.clone().normalize()), 0, 1.3);
        // A card whose centre is outside the crown surface is a leaf floating in
        // the sky. Drop it; the edge shrinks cards, it does not push them out.
        if (dn > 1.0) continue;

        // Cards shrink toward the silhouette so the outline breaks up.
        let size = baseCard * cRng.range(0.62, 1.12);
        size *= lerp(1.0, 0.58, smoothstep(0.70, 1.02, dn));

        const out = p.clone().sub(env.center).normalize();
        const nrm = randomUnit(cRng).multiplyScalar(0.55).addScaledVector(out, 0.8).normalize();
        const right = perpendicular(nrm);
        right.applyAxisAngle(nrm, cRng.range(0, Math.PI * 2));
        const up = new THREE.Vector3().crossVectors(nrm, right).normalize();

        const inside = smoothstep(0.05, 0.95, dn);
        const shade = lerp(L.shade + 0.10, 1.0, inside) * cRng.range(0.9, 1.06);
        const v = randRange(cRng, L.tint);
        const col = [shade * v * 0.99, shade * v, shade * v * 0.93];
        card(leafBuilder, p, right, up, size, size * cRng.range(0.82, 1.18), col, {
          normal: nrm,
          bend: cRng.range(-0.22, 0.22),
          segs: lod.cardSegs,
        });
        ctx.stats.cards++;
        placed++;
      }

      if (placed === 0) {
        const toC2 = tip.p.clone().sub(env.center);
        const dirC = toC2.clone().normalize();
        const anchor = env.center.clone().addScaledVector(dirC, env.radiusAt(dirC) * 0.93);
        for (let k = 0; k < 2; k++) {
          const r2 = new Rng(hashSeed('fallback:' + ctx.seed + ':' + tip.path + ':' + k));
          const nrm = randomUnit(r2).multiplyScalar(0.5).addScaledVector(dirC, 0.85).normalize();
          const right = perpendicular(nrm);
          right.applyAxisAngle(nrm, r2.range(0, Math.PI * 2));
          const up = new THREE.Vector3().crossVectors(nrm, right).normalize();
          const size = baseCard * r2.range(0.7, 1.0);
          card(leafBuilder, anchor.clone().addScaledVector(randomUnit(r2), size * 0.3), right, up, size, size, [0.82, 0.84, 0.78], {
            normal: nrm, bend: r2.range(-0.2, 0.2), segs: lod.cardSegs,
          });
          ctx.stats.cards++;
        }
      }

      // Flower clusters sit on the outside of the crown only.
      if (L.flower && flowerBuilder) {
        const fRng = new Rng(hashSeed('fl:' + ctx.seed + ':' + tip.path + ':' + c));
        if (fRng.next() < L.flower.fraction) {
          const nF = Math.round(randInt(fRng, L.flower.perCluster) * Math.max(0.35, lod.cardsPer));
          const massR = (L.flower.massR ?? 0.5) * tip.scale;
          for (let i = 0; i < nF; i++) {
            const dir = randomUnit(fRng);
            const p = center.clone().addScaledVector(dir, massR * fRng.range(0.25, 1.0));
            const toC = p.clone().sub(env.center);
            const dn = clamp(toC.length() / env.radiusAt(toC.clone().normalize()), 0, 1.3);
            if (dn < L.flower.edge || dn > 0.99) continue;
            const out = p.clone().sub(env.center).normalize();
            const nrm = randomUnit(fRng).multiplyScalar(0.6).addScaledVector(out, 0.7).normalize();
            const right = perpendicular(nrm);
            right.applyAxisAngle(nrm, fRng.range(0, Math.PI * 2));
            const up = new THREE.Vector3().crossVectors(nrm, right).normalize();
            const size = L.flower.card * hScale * lod.cardScale * fRng.range(0.7, 1.2);
            const v = fRng.range(0.9, 1.1);
            card(flowerBuilder, p, right, up, size, size, [v, v * 0.96, v * 1.04], {
              normal: nrm, bend: fRng.range(-0.2, 0.2), segs: lod.cardSegs,
            });
            ctx.stats.flowers++;
          }
        }
      }
    }
  }
}

// ------------------------------------------------------------------- trunk

function addTrunk(ctx, barkBuilder) {
  const spec = ctx.spec;
  const height = ctx.height;
  const lod = ctx.lod;
  const trunkH = height * spec.trunk.heightFrac;
  const baseR = height * spec.trunk.radiusFrac;
  const stems = spec.trunk.stems || 1;
  const env = ctx.env;

  for (let s = 0; s < stems; s++) {
    const rng = new Rng(hashSeed(spec.id + ':' + ctx.seed + ':stem:' + s));
    const az = stems > 1 ? (s / stems) * Math.PI * 2 + rng.range(-0.35, 0.35) : rng.range(0, Math.PI * 2);
    const splay = stems > 1 ? rng.range(0.10, 0.26) : spec.trunk.lean;
    const segs = Math.max(3, Math.round(10 * lod.trunkSegs));
    const pts = [];
    const radii = [];
    let p = new THREE.Vector3(Math.cos(az) * (stems > 1 ? rng.range(0.02, 0.18) : 0), 0, Math.sin(az) * (stems > 1 ? rng.range(0.02, 0.18) : 0));
    let d = new THREE.Vector3(Math.cos(az) * splay, 1, Math.sin(az) * splay).normalize();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      pts.push(p.clone());
      const flare = 1 + (spec.trunk.flare || 0) * Math.pow(Math.max(0, 1 - t / 0.20), 2.0);
      radii.push(baseR * (1 - spec.trunk.taper * t) * flare);
      // Curve back toward vertical as it rises, with a little wander.
      d.y += 0.06 * (spec.trunk.curve || 0.3);
      d.x += rng.gauss() * 0.02 * (spec.trunk.curve || 0.3);
      d.z += rng.gauss() * 0.02 * (spec.trunk.curve || 0.3);
      d.normalize();
      p = p.clone().addScaledVector(d, trunkH / segs);
    }
    ctx.branches.push({ pts, radii, level: -1 });
    if (!ctx.trunkProfile) ctx.trunkProfile = { pts: pts.map((q) => q.clone()), radii: radii.slice() };

    if (ctx.maxLevel >= 0) {
      const P0 = spec.levels[0];
      const n = randInt(rng, P0.count);
      for (let k = 0; k < n; k++) {
        const f = P0.from
          ? lerp(P0.from[0], P0.from[1], (k + 0.5) / n + rng.range(-0.07, 0.07))
          : 0.85;
        const s2 = samplePolyline(pts, clamp(f, 0.05, 1));
        const caz = k * 2.39996 + rng.range(-0.5, 0.5);
        const pitch = randRange(rng, P0.pitch);
        const cd = rotateDir(s2.d.clone(), pitch, caz);
        const len = ctx.crownR * randRange(rng, P0.len0) * rng.range(0.9, 1.1);
        const fIdx = Math.min(radii.length - 1, Math.round(clamp(f, 0, 1) * (radii.length - 1)));
        const crad = radii[fIdx] * randRange(rng, P0.rad);
        growLimb(ctx, s2.p.clone(), cd, len, crad, 0, s + ':' + k);
      }
    } else {
      // Impostor LOD: no limbs, just a few big cards in the crown volume.
      const tipRng = new Rng(hashSeed('imp:' + ctx.seed + ':' + s));
      ctx.tips.push({ p: env.center.clone(), d: UP.clone(), level: 9, scale: 2.2, path: 'imp' + s, rng: tipRng });
    }
  }

  // Aerial roots: thin props from the lower limbs to the ground (ficus).
  if (spec.trunk.aerialRoots && lod.name === 'near') {
    const rng = new Rng(hashSeed(spec.id + ':' + ctx.seed + ':aerial'));
    const low = ctx.branches.filter((b) => b.level === 0 && b.pts[0].y < height * 0.7);
    for (let i = 0; i < spec.trunk.aerialRoots && low.length; i++) {
      const b = low[rng.int(low.length)];
      const src = b.pts[Math.min(b.pts.length - 1, 1 + rng.int(Math.max(1, b.pts.length - 2)))];
      const len = src.y;
      if (len < 1.2) continue;
      const rp = [];
      const rr = [];
      const drift = new THREE.Vector3(rng.range(-0.35, 0.35), 0, rng.range(-0.35, 0.35));
      const sway = rng.range(0, Math.PI * 2);
      for (let j = 0; j <= 6; j++) {
        const t = j / 6;
        const bend = Math.sin(t * Math.PI) * 0.12;
        rp.push(new THREE.Vector3(
          src.x + drift.x * t + Math.cos(sway) * bend,
          src.y * (1 - t),
          src.z + drift.z * t + Math.sin(sway) * bend,
        ));
        rr.push(lerp(0.032, 0.012, t));
      }
      ctx.branches.push({ pts: rp, radii: rr, level: 5 });
    }
  }
}

// ------------------------------------------------------------------- build

export function buildBroadleaf(spec, height, seed, lodIndex, opts = {}) {
  const base = LOD_LEVELS[clamp(lodIndex | 0, 0, LOD_LEVELS.length - 1)];
  const ov = spec.lod;
  const i = clamp(lodIndex | 0, 0, LOD_LEVELS.length - 1);
  const lod = ov
    ? {
        ...base,
        cardsPer: ov.cardsPer ? ov.cardsPer[i] ?? base.cardsPer : base.cardsPer,
        cardKeep: ov.cardKeep ? ov.cardKeep[i] ?? base.cardKeep : base.cardKeep,
        cardScale: ov.cardScale ? ov.cardScale[i] ?? base.cardScale : base.cardScale,
      }
    : base;
  const ctx = {
    spec,
    height,
    seed,
    lod,
    branches: [],
    tips: [],
    maxLevel: Math.min(spec.levels.length - 1, spec.levels.length - 1 - lod.dropLevels),
    crownR: height * Math.max(spec.crown.rx, spec.crown.rz),
    stats: { branches: 0, cards: 0, flowers: 0, tips: 0 },
    env: null,
  };
  ctx.env = makeEnvelope(spec, height, new Rng(hashSeed(spec.id + ':env:' + seed)));

  const bark = new GeoBuilder();
  const leaf = new GeoBuilder();
  const flower = spec.leaf.flower ? new GeoBuilder() : null;

  addTrunk(ctx, bark);
  addLeafClusters(ctx, leaf, flower);
  ctx.stats.tips = ctx.tips.length;

  // Branch tubes.
  const uvScale = 1 / (spec.barkScale || 1);
  for (const b of ctx.branches) {
    const r = b.radii[0];
    const radial = clamp(Math.round((r > 0.22 ? 12 : r > 0.10 ? 8 : 5) * lod.radial), 3, 14);
    const tint = b.level === -1 ? 1.0 : 0.94 + 0.10 * ((b.pts[0].x * 7.3 + b.pts[0].z * 3.1) % 1 + 1) % 1;
    tube(bark, b.pts, b.radii, {
      radial,
      uvScale,
      color: [tint, tint * 0.99, tint * 0.97],
      capTip: b.level >= 0,
    });
  }

  const out = {
    bark: bark.build(),
    leaf: leaf.build(),
    flower: flower ? flower.build() : null,
    stats: { ...ctx.stats, branchTris: bark.triCount, leafTris: leaf.triCount, flowerTris: flower ? flower.triCount : 0 },
    crown: { center: ctx.env.center.clone(), rx: ctx.env.rx, ry: ctx.env.ry, rz: ctx.env.rz },
    trunk: ctx.trunkProfile || null,
    height,
  };
  return out;
}
