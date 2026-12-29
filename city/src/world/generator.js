// المولّد: بصمة حقيقية + بروفايل حي -> عمارة. نفس buildHouse بتاع الشارع، فالجودة واحدة.
import * as THREE from 'three';
import { buildHouse, mergeByMaterial, box } from '../../../game/src/buildings.js';

export const PROFILES = {
  cairo: {
    id: 'cairo',
    floorH: 3.0,
    storeysClamp: [2, 8],
    walls: [0, 1, 1, 2, 2, 3],
    shopRate: 0.55,
    balconyRate: 0.5,
  },
};

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}

export function recipeFor(b, profile) {
  const r = hash(b.id), r2 = hash(b.id + 'b'), r3 = hash(b.id + 'c');
  const xs = b.poly.map((p) => p[0]), zs = b.poly.map((p) => p[1]);
  const w = Math.max(4, Math.max(...xs) - Math.min(...xs));
  const d = Math.max(4, Math.max(...zs) - Math.min(...zs));
  let best = 0, ang = 0;
  for (let i = 0; i < b.poly.length - 1; i++) {
    const dx = b.poly[i + 1][0] - b.poly[i][0], dz = b.poly[i + 1][1] - b.poly[i][1];
    const len = Math.hypot(dx, dz);
    if (len > best) { best = len; ang = Math.atan2(dx, dz); }
  }
  const floors = Math.max(profile.storeysClamp[0], Math.min(profile.storeysClamp[1], b.storeys || 4));
  return {
    id: b.id, w, d, floors, floorH: profile.floorH,
    ground: r2 < profile.shopRate ? 'shop' : (r2 > 0.85 ? 'arcade' : 'house'),
    balcony: r3 < profile.balconyRate,
    seed: Math.floor(r * 1e6),
    wall: Math.floor(r * profile.walls.length),
    pos: b.centroid, rot: ang,
  };
}

const WALL_KEYS = ['wallLime', 'wallChalk', 'wallCream', 'wallSand', 'wallBlue', 'wallOchre', 'wallWhite'];

export function buildFromRecipe(mats, rec) {
  const g = buildHouse(mats, {
    w: rec.w, d: rec.d, floors: rec.floors, floorH: rec.floorH,
    wallMat: mats[WALL_KEYS[rec.wall % WALL_KEYS.length]],
    ground: rec.ground, balcony: rec.balcony, seed: rec.seed,
  });
  mergeByMaterial(g);
  g.position.set(rec.pos[0], 0.18, rec.pos[1]);
  g.rotation.y = rec.rot;
  return g;
}

export function massingFor(rec, mats) {
  const h = rec.floors * rec.floorH;
  // UV بالمتر مش ٠..١، وإلا الملمس بيتمدّد على المباني العالية
  const m = new THREE.Mesh(box(rec.w, h, rec.d, 1.6), mats.wallSand);
  m.position.set(rec.pos[0], h / 2, rec.pos[1]);
  m.rotation.y = rec.rot;
  return m;
}
