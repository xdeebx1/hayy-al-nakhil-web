// Palms. Rewritten around a real rachis: every frond is a tapered tube that
// leaves the crown, arches and droops, with the blade built from cards hanging
// off it. Washingtonia carries a fan of separate blade cards at the rachis tip;
// Phoenix carries pinna cards down both sides of the rachis. Fronds start at
// staggered heights and radii up the crown axis, which is what stops the crown
// reading as a flat rosette.

import * as THREE from 'three';
import { Rng, hashSeed } from './rng.js';
import { GeoBuilder, tube, card } from './geometry.js';
import { lerp, clamp, smoothstep } from './noise.js';

const dirAt = (az, pitch, out = new THREE.Vector3()) =>
  out.set(Math.cos(az) * Math.cos(pitch), Math.sin(pitch), Math.sin(az) * Math.cos(pitch));

// Rachis polyline: leaves the crown at pitch0, arches, and the tip droops to
// pitch1. Returns the points so the blade can hang off the end.
function rachisPoints(origin, az, pitch0, pitch1, length, segs, curveBias = 0) {
  const pts = [origin.clone()];
  let p = origin.clone();
  const step = length / segs;
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    // Ease the pitch change: stiff near the base, drooping hard at the tip.
    const pitch = lerp(pitch0, pitch1, Math.pow(t, 1.7));
    const d = dirAt(az, pitch);
    // A little sideways wander so no two rachises are the same line.
    p = p.clone().addScaledVector(d, step);
    p.x += Math.sin(t * 3.1 + az * 2.3) * length * 0.012 * curveBias;
    p.z += Math.cos(t * 2.7 + az * 1.9) * length * 0.012 * curveBias;
    pts.push(p.clone());
  }
  return pts;
}

export function buildPalm(spec, height, seed, lodIndex) {
  const lod = lodIndex | 0;
  const P = spec.palm;
  const rng = new Rng(hashSeed(spec.id + ':' + seed));
  const bark = new GeoBuilder();
  const frond = new GeoBuilder();
  const dead = new GeoBuilder();
  const fan = P.tex === 'fanBlade' || P.tex === 'fanFrond';

  const trunkH = height * spec.trunk.heightFrac;
  const baseR = height * spec.trunk.radiusFrac;
  const segs = lod === 0 ? spec.trunk.segments : lod === 1 ? 9 : 5;
  const radial = lod === 0 ? 11 : lod === 1 ? 7 : 5;

  // ---- trunk: tapered, leaning, flared at the ground
  const az0 = rng.range(0, Math.PI * 2);
  const lean = spec.trunk.lean;
  let p = new THREE.Vector3(0, 0, 0);
  let d = new THREE.Vector3(Math.cos(az0) * lean, 1, Math.sin(az0) * lean).normalize();
  const pts = [], radii = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    pts.push(p.clone());
    const flare = 1 + (spec.trunk.flare || 0) * Math.pow(Math.max(0, 1 - t / 0.085), 2.0);
    radii.push(baseR * (1 - spec.trunk.taper * t) * flare);
    d.x += rng.gauss() * 0.006 * (spec.trunk.curve || 0.4);
    d.z += rng.gauss() * 0.006 * (spec.trunk.curve || 0.4);
    d.normalize();
    p = p.clone().addScaledVector(d, trunkH / segs);
  }
  tube(bark, pts, radii, { radial, uvScale: 1 / (spec.barkScale || 1), color: [0.84, 0.82, 0.80] });
  const top = pts[pts.length - 1].clone();
  const topR = radii[radii.length - 1];
  const up = new THREE.Vector3(0, 1, 0);

  // ---- crown
  const scaleH = (height / spec.defaultHeight) ** 0.35;
  const frondCount = Math.round(lerp(P.fronds[0], P.fronds[1], rng.next()) * (lod === 0 ? 1 : lod === 1 ? 0.5 : 0.26));
  const rachisSegs = lod === 0 ? 8 : lod === 1 ? 4 : 1;

  for (let i = 0; i < frondCount; i++) {
    const fr = new Rng(hashSeed(spec.id + ':' + seed + ':frond:' + i));
    const faz = i * 2.39996 + fr.range(-0.35, 0.35);
    const age = Math.pow(fr.next(), 0.8);
    const pitch0 = (lerp(P.pitchYoung, P.pitchOld, age) + fr.range(-15, 15)) * Math.PI / 180;
    const pitch1 = pitch0 - (P.droop * (0.35 + 0.75 * age) * Math.PI) / 180;
    const len = lerp(P.frondLen[0], P.frondLen[1], fr.next()) * (0.84 + 0.28 * age) * scaleH;

    // Staggered attachment: different height and radius up the crown axis, so
    // the fronds do not all leave from one point.
    const staggerY = fr.range(-0.55, 0.30) * (0.4 + 0.6 * (1 - age));
    const staggerR = fr.range(0.05, 0.30) * topR;
    const origin = top.clone()
      .addScaledVector(up, staggerY)
      .addScaledVector(dirAt(faz, 0), staggerR);

    const rachLen = len * (fan ? 0.62 : 0.74);
    const rpts = rachisPoints(origin, faz, pitch0, pitch1, rachLen, rachisSegs, 1);
    const r0 = clamp(len * 0.026, 0.02, 0.075);
    const rr = [];
    for (let k = 0; k <= rachisSegs; k++) rr.push(lerp(r0, r0 * 0.22, k / rachisSegs));
    const v = fr.range(0.88, 1.08) * lerp(1.08, 0.92, age);
    const col = [v * 0.98, v, v * 0.9];
    if (lod <= 1) tube(frond, rpts, rr, { radial: lod === 0 ? 4 : 3, uvScale: 1, color: col, capTip: true });

    const tip = rpts[rpts.length - 1];
    const tipDir = rpts[rpts.length - 1].clone().sub(rpts[rpts.length - 2]).normalize();
    const right = new THREE.Vector3().crossVectors(tipDir, up).normalize();
    const up2 = new THREE.Vector3().crossVectors(right, tipDir).normalize();

    if (fan) {
      // A fan of separate blade cards at the rachis tip.
      const nBlades = lod === 0 ? 3 : lod === 1 ? 2 : 1;
      const bladeLen = len * 0.95;
      const spread = 1.45;
      for (let k = 0; k < nBlades; k++) {
        const a = (nBlades === 1 ? 0 : (k / (nBlades - 1) - 0.5) * 2) * spread + fr.range(-0.18, 0.18);
        const bd = new THREE.Vector3()
          .addScaledVector(tipDir, 0.42)
          .addScaledVector(right, Math.sin(a))
          .addScaledVector(up2, Math.cos(a))
          .normalize();
        const cardUp = bd.clone();
        const cardRight = new THREE.Vector3().crossVectors(cardUp, tipDir).normalize();
        const nrm = new THREE.Vector3().crossVectors(cardRight, cardUp).normalize();
        const size = bladeLen * fr.range(0.88, 1.1);
        const tv = fr.range(0.92, 1.06);
        card(frond, tip.clone().addScaledVector(bd, size * 0.46), cardRight, cardUp, size * 0.72, size, [tv * 0.98, tv, tv * 0.9], {
          normal: nrm, bend: 0.10, segs: lod === 0 ? 2 : 1,
        });
      }
    } else {
      // Pinna cards down both sides of the rachis.
      const nPairs = lod === 0 ? 9 : lod === 1 ? 5 : 3;
      const pinnaLen = P.frondWidth[1] * len / 3.2;
      for (let k = 0; k < nPairs; k++) {
        const t = 0.18 + 0.82 * (k / Math.max(1, nPairs - 1));
        const idx = clamp(Math.round(t * rachisSegs), 1, rachisSegs);
        const base = rpts[idx];
        const dir = base.clone().sub(rpts[idx - 1]).normalize();
        const rt = new THREE.Vector3().crossVectors(dir, up).normalize();
        const u2 = new THREE.Vector3().crossVectors(rt, dir).normalize();
        for (const side of [-1, 1]) {
          const bd = new THREE.Vector3()
            .addScaledVector(dir, 0.30)
            .addScaledVector(rt, side * 0.95)
            .addScaledVector(u2, -0.30)
            .normalize();
          const cardUp = bd.clone();
          const cardRight = new THREE.Vector3().crossVectors(cardUp, dir).normalize();
          const nrm = new THREE.Vector3().crossVectors(cardRight, cardUp).normalize();
          const size = pinnaLen * fr.range(0.8, 1.15) * (1 - 0.35 * t);
          const tv = fr.range(0.9, 1.08);
          card(frond, base.clone().addScaledVector(bd, size * 0.5), cardRight, cardUp, size * 0.42, size, [tv * 0.97, tv, tv * 0.88], {
            normal: nrm, bend: 0.08, segs: lod === 0 ? 2 : 1,
          });
        }
      }
    }
  }

  // ---- skirt: thin separate dead fronds hanging close to the trunk
  if (P.skirt && lod <= 1) {
    const rows = Math.round(lerp(P.skirtRows[0], P.skirtRows[1], rng.next()));
    for (let i = 0; i < rows; i++) {
      const sr = new Rng(hashSeed(spec.id + ':' + seed + ':skirt:' + i));
      const saz = i * 2.39996 + sr.range(-0.2, 0.2);
      const drop = 0.18 + (i / rows) * 1.5 + sr.range(0, 0.12);
      const origin = new THREE.Vector3(Math.cos(saz) * topR * 1.02, top.y - drop, Math.sin(saz) * topR * 1.02);
      const len = lerp(P.skirtLen[0], P.skirtLen[1], sr.next()) * scaleH;
      const down = new THREE.Vector3(Math.cos(saz) * 0.30, -1, Math.sin(saz) * 0.30).normalize();
      const right = new THREE.Vector3(-Math.sin(saz), 0, Math.cos(saz));
      const v2 = sr.range(0.72, 0.98);
      // A short stem then one narrow hanging blade, so they read as separate
      // dead fronds rather than a bag under the crown.
      const stem = [origin.clone(), origin.clone().addScaledVector(down, len * 0.35)];
      if (lod === 0) tube(dead, stem, [0.028, 0.016], { radial: 3, uvScale: 1, color: [0.75, 0.7, 0.6] });
      const nB = lod === 0 ? 2 : 1;
      for (let k = 0; k < nB; k++) {
        const a = (k - (nB - 1) / 2) * 0.5;
        const bd = down.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
        const cardUp = bd.clone();
        const cardRight = new THREE.Vector3().crossVectors(cardUp, right).normalize();
        const nrm = new THREE.Vector3().crossVectors(cardRight, cardUp).normalize();
        const size = len * 0.85;
        card(dead, origin.clone().addScaledVector(down, len * 0.45).addScaledVector(bd, size * 0.4), cardRight, cardUp, size * 0.30, size, [v2, v2 * 0.95, v2 * 0.84], {
          normal: nrm, bend: 0.08, segs: 1,
        });
      }
    }
  }

  // ---- old frond-base stubs on the upper trunk (Phoenix)
  if (P.stubs && lod <= 1) {
    const n = lod === 0 ? P.stubs : Math.round(P.stubs * 0.4);
    for (let i = 0; i < n; i++) {
      const sr = new Rng(hashSeed(spec.id + ':' + seed + ':stub:' + i));
      const t = 0.45 + 0.53 * (i / n);
      const idx = clamp(Math.floor(t * segs), 0, segs);
      const base = pts[idx];
      const saz = i * 2.39996 + sr.range(-0.3, 0.3);
      const out = new THREE.Vector3(Math.cos(saz), 0, Math.sin(saz));
      const len = sr.range(0.16, 0.30);
      const sp = [base.clone().addScaledVector(out, radii[idx] * 0.75), base.clone().addScaledVector(out, radii[idx] + len).add(new THREE.Vector3(0, -len * 0.5, 0))];
      tube(bark, sp, [0.085, 0.02], { radial: 4, uvScale: 1 / (spec.barkScale || 1), color: [0.78, 0.74, 0.66], capTip: true });
    }
  }

  return {
    trunk: { pts: pts.map((q) => q.clone()), radii: radii.slice() },
    bark: bark.build(),
    leaf: frond.build(),
    flower: null,
    dead: dead.vertexCount ? dead.build() : null,
    stats: { fronds: frondCount, frondTris: frond.triCount, barkTris: bark.triCount, deadTris: dead.triCount },
    crown: { center: top.clone(), rx: P.frondLen[1], ry: P.frondLen[1] * 0.55, rz: P.frondLen[1] },
    height,
  };
}
