// العالم: جزيرة حيّ النخيل من خريطة Godot + مدينة من مولّد المباني
import * as THREE from 'three';
import { makeMaterials, mashrabiyaTexture, shutterTexture, signTexture } from './materials.js';
import { buildHouse, box, mulberry } from './buildings.js';
import { makePalm, makeBillboardPalm, makeLampPost, makeCrates, makeBench, makeChair, makeCables, frondTexture, trunkTexture } from './props.js';

export const CITY = { P: 60, ROAD_HALF: 6, BLOCK_HALF: 24, WALK_H: 0.185, BLOCKS: 4 };

// موقع المدينة على الجزيرة (سهل ساحلي مسطح، شمال الجزيرة)
export const SITE = { x: -1110, z: 2715, padY: 6.6 };

const CELL = 30, W = 324, D = 351;
const X0 = -4860, Z0 = 5265;

export async function loadIsland() {
  const buf = await (await fetch('./assets/island.raw')).arrayBuffer();
  const H = new Float32Array(buf);
  const heightAt = (x, z) => {
    const fx = (x - X0) / CELL, fz = (Z0 - z) / CELL;
    const c0 = Math.max(0, Math.min(W - 2, Math.floor(fx)));
    const r0 = Math.max(0, Math.min(D - 2, Math.floor(fz)));
    const tx = Math.max(0, Math.min(1, fx - c0)), tz = Math.max(0, Math.min(1, fz - r0));
    const h00 = H[r0 * W + c0], h10 = H[r0 * W + c0 + 1];
    const h01 = H[(r0 + 1) * W + c0], h11 = H[(r0 + 1) * W + c0 + 1];
    return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  };
  return { H, heightAt };
}

export async function createWorld(scene, tex) {
  const group = new THREE.Group();
  group.name = 'world';
  scene.add(group);

  const rng = mulberry(20261229);
  const colliders = [];
  const colliderMeshes = [];
  const groundMeshes = [];
  const lamps = [];
  const npcPaths = [];

  // ---------- مواد ----------
  const mats = makeMaterials({
    load: (f) => { const t = tex.sand.clone(); return t; },
  });
  // نستخدم خرائط المشروع الأصلية
  mats.mashrabiya = mashrabiyaTexture();
  mats.shutterMap = shutterTexture('#4b3627');
  mats.frondTex = frondTexture();
  mats.trunkTex = trunkTexture();
  mats.crate = new THREE.MeshStandardMaterial({ color: 0x9a7749, roughness: 0.85 });
  mats.canvas = new THREE.MeshStandardMaterial({ color: 0xb84a35, roughness: 0.9, side: THREE.DoubleSide });
  for (const k of ['wallLime', 'wallChalk', 'wallCream', 'wallSand', 'wallBlue', 'wallOchre', 'stone', 'kerb', 'paving', 'timberWarm', 'iron', 'teal', 'blue', 'curtain', 'interior', 'grime', 'patch', 'paint', 'glass']) {
    if (mats[k] && mats[k].map === undefined) continue;
  }
  // خرائط الجدران من أصول المشروع
  const tl = new THREE.TextureLoader();
  const wallTex = tl.load('./assets/tex/wall.jpg'); wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
  const wall2Tex = tl.load('./assets/tex/wall2.jpg'); wall2Tex.wrapS = wall2Tex.wrapT = THREE.RepeatWrapping;
  const pavTex = tl.load('./assets/tex/paving.jpg'); pavTex.wrapS = pavTex.wrapT = THREE.RepeatWrapping;
  const asphTex = tl.load('./assets/tex/asphalt.jpg'); asphTex.wrapS = asphTex.wrapT = THREE.RepeatWrapping;
  for (const m of [mats.wallLime, mats.wallChalk, mats.wallCream, mats.wallSand, mats.wallBlue, mats.wallOchre, mats.grime]) m.map = wallTex;
  for (const m of [mats.stone, mats.kerb, mats.paving]) m.map = pavTex;
  mats.asphalt = new THREE.MeshStandardMaterial({ map: asphTex, color: 0xbdb6aa, roughness: 0.96 });
  mats.patch = new THREE.MeshStandardMaterial({ map: asphTex, color: 0x8a857c, roughness: 1.0 });
  mats.sand = new THREE.MeshStandardMaterial({ map: tl.load('./assets/tex/sand.jpg'), color: 0xd8c3a0, roughness: 1.0 });

  // ---------- الجزيرة ----------
  const { H, heightAt } = await loadIsland();
  const pos = new Float32Array(W * D * 3);
  const uvs = new Float32Array(W * D * 2);
  const cols = new Float32Array(W * D * 3);
  const cSand = new THREE.Color(0xdcc7a2);
  const cSandWet = new THREE.Color(0xb9a684);
  const cOchre = new THREE.Color(0xc2a276);
  const cRock = new THREE.Color(0x9c9488);
  const cGrass = new THREE.Color(0x9aa06a);
  for (let r = 0; r < D; r++) {
    for (let c = 0; c < W; c++) {
      const i = r * W + c;
      const x = X0 + c * CELL, z = Z0 - r * CELL;
      const y = H[i];
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      uvs[i * 2] = x / 40; uvs[i * 2 + 1] = z / 40;
      const col = new THREE.Color();
      if (y < 0.8) col.copy(cSandWet).lerp(cSand, Math.max(0, y / 0.8));
      else if (y < 8) col.copy(cSand).lerp(cOchre, (y - 0.8) / 7.2);
      else if (y < 22) col.copy(cOchre).lerp(cGrass, (y - 8) / 14);
      else col.copy(cGrass).lerp(cRock, Math.min(1, (y - 22) / 18));
      // تشويش خفيف
      const n = ((Math.sin(x * 0.013) + Math.cos(z * 0.017)) * 0.5 + 0.5) * 0.06;
      col.offsetHSL(0, 0, n - 0.03);
      cols[i * 3] = col.r; cols[i * 3 + 1] = col.g; cols[i * 3 + 2] = col.b;
    }
  }
  const idx = [];
  for (let r = 0; r < D - 1; r++) {
    for (let c = 0; c < W - 1; c++) {
      const a = r * W + c, b = a + 1, cc = a + W, d = cc + 1;
      idx.push(a, cc, b, b, cc, d);
    }
  }
  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  terrainGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  terrainGeo.setIndex(idx);
  terrainGeo.computeVertexNormals();
  const terrain = new THREE.Mesh(terrainGeo, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1.0, metalness: 0.0,
    map: tl.load('./assets/tex/sand.jpg'),
  }));
  terrain.material.map.wrapS = terrain.material.map.wrapT = THREE.RepeatWrapping;
  terrain.material.map.repeat.set(1, 1);
  terrain.receiveShadow = true;
  terrain.name = 'island';
  group.add(terrain);
  groundMeshes.push(terrain);

  // البحر
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(30000, 30000),
    new THREE.MeshStandardMaterial({ color: 0x2f5a63, roughness: 0.18, metalness: 0.25, transparent: true, opacity: 0.92 })
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = 0.05;
  group.add(sea);

  // ---------- المدينة ----------
  const city = new THREE.Group();
  city.name = 'city';
  group.add(city);
  const CX = SITE.x, CZ = SITE.z, PY = SITE.padY;

  // بلاطة المدينة
  const padSize = CITY.P * CITY.BLOCKS + 30;
  const pad = new THREE.Mesh(box(padSize, 0.6, padSize, 6), mats.asphalt);
  pad.position.set(CX, PY - 0.3, CZ);
  pad.receiveShadow = true;
  city.add(pad);
  groundMeshes.push(pad);

  const blockCenters = [];
  for (let i = 0; i < CITY.BLOCKS; i++) {
    for (let j = 0; j < CITY.BLOCKS; j++) {
      blockCenters.push({ x: CX - 90 + i * CITY.P, z: CZ - 90 + j * CITY.P });
    }
  }

  // أرصفة
  const walkMat = new THREE.MeshStandardMaterial({ map: pavTex, color: 0xe4dbc9, roughness: 0.92 });
  const kerbMat = new THREE.MeshStandardMaterial({ map: pavTex, color: 0xece3d0, roughness: 0.85 });
  for (const b of blockCenters) {
    const slab = new THREE.Mesh(box(48, CITY.WALK_H, 48, 0.9), walkMat);
    slab.position.set(b.x, PY + CITY.WALK_H / 2, b.z);
    slab.receiveShadow = true; slab.castShadow = true;
    city.add(slab);
    groundMeshes.push(slab);
    for (const [dx, dz, w, d] of [[0, 24.14, 48, 0.28], [0, -24.14, 48, 0.28], [24.14, 0, 0.28, 48], [-24.14, 0, 0.28, 48]]) {
      const k = new THREE.Mesh(box(w, CITY.WALK_H + 0.02, d, 0.7), kerbMat);
      k.position.set(b.x + dx, PY + (CITY.WALK_H + 0.02) / 2, b.z + dz);
      k.receiveShadow = true; city.add(k);
    }
  }
  // خطوط الطريق
  const paint = new THREE.MeshStandardMaterial({ color: 0xd9d2c0, roughness: 0.95, transparent: true, opacity: 0.6 });
  for (let i = 0; i < CITY.BLOCKS; i++) {
    const z = CZ - 120 + i * CITY.P;
    for (let t = -100; t <= 100; t += 7) {
      const seg = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.12), paint);
      seg.rotation.x = -Math.PI / 2;
      seg.position.set(CX + t, PY + 0.012, z);
      city.add(seg);
    }
    const x = CX - 120 + i * CITY.P;
    for (let t = -100; t <= 100; t += 7) {
      const seg = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 2.4), paint);
      seg.rotation.x = -Math.PI / 2;
      seg.position.set(x, PY + 0.012, CZ + t);
      city.add(seg);
    }
  }

  // المباني حول البلوكات
  const walls = [mats.wallLime, mats.wallChalk, mats.wallCream, mats.wallSand, mats.wallBlue, mats.wallOchre];
  const signs = [
    signTexture('مخبز النخيل', 'خبز بلدي', '#8a3b2c', '#f7ecd6'),
    signTexture('قهوة البلد', 'شاي · قهوة', '#2e6e68', '#f4ecdb'),
    signTexture('عطارة سيدي', 'أعشاب · توابل', '#3b4a2c', '#f1e8d2'),
    signTexture('بقالة الحاج', 'كل حاجة', '#33587f', '#f4ecdb'),
  ];
  let si = 0;
  for (const b of blockCenters) {
    const per = 4;
    for (let side = 0; side < 4; side++) {
      const w = 8 + rng() * 4;
      const d = 9 + rng() * 4;
      const floors = 2 + Math.floor(rng() * 3);
      const shop = rng() > 0.55;
      const g = buildHouse(mats, {
        w, d, floors, seed: 100 + si,
        wallMat: walls[Math.floor(rng() * walls.length)],
        ground: shop ? 'shop' : (rng() > 0.5 ? 'arcade' : 'house'),
        sign: shop ? signs[si % signs.length] : null,
      });
      const off = 24 - d / 2;
      let px = b.x, pz = b.z, ry = 0;
      if (side === 0) { pz = b.z + off; ry = Math.PI; }
      else if (side === 1) { pz = b.z - off; ry = 0; }
      else if (side === 2) { px = b.x + off; ry = -Math.PI / 2; }
      else { px = b.x - off; ry = Math.PI / 2; }
      g.position.set(px, PY + CITY.WALK_H, pz);
      g.rotation.y = ry;
      city.add(g);
      // كوليجن تقريبي
      const hw = (Math.abs(Math.cos(ry)) > 0.5 ? w : d) / 2;
      const hd = (Math.abs(Math.cos(ry)) > 0.5 ? d : w) / 2;
      colliders.push({ minX: px - hw, maxX: px + hw, minZ: pz - hd, maxZ: pz + hd, maxY: PY + floors * 3.35 });
      si++;
    }
  }

  // نخيل بلِبورد من صور المشروع (مش مولّدة)
  const palmTexes = ['palm_a', 'palm_b', 'palm_c'].map((n) => {
    const t = tl.load(`./assets/tex/${n}.png`);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
  let pi = 0;
  for (const b of blockCenters) {
    for (const [dx, dz] of [[-21, -21], [21, 21], [-21, 21], [21, -21]]) {
      const p = makeBillboardPalm(palmTexes[pi % 3], { h: 8 + rng() * 3, seed: ++pi });
      p.position.set(b.x + dx, PY + CITY.WALK_H, b.z + dz);
      p.rotation.y = rng() * Math.PI;
      city.add(p);
    }
  }
  for (let i = 0; i < CITY.BLOCKS; i++) {
    const l = makeLampPost(mats, 5.0);
    const lx = CX - 120 + i * CITY.P + 26, lz = CZ + 6;
    l.position.set(lx, PY + CITY.WALK_H, lz);
    city.add(l);
    lamps.push(l);
  }

  const heightAtCity = (x, z) => {
    for (const b of blockCenters) {
      if (Math.abs(x - b.x) <= 24 && Math.abs(z - b.z) <= 24) return PY + CITY.WALK_H;
    }
    return PY;
  };
  const worldHeight = (x, z) => {
    if (Math.abs(x - CX) < padSize / 2 && Math.abs(z - CZ) < padSize / 2) return heightAtCity(x, z);
    return heightAt(x, z);
  };

  // مسارات مشاة
  for (let i = 0; i < 4; i++) {
    const b = blockCenters[i * 5 % blockCenters.length];
    const r = 21;
    npcPaths.push([
      { x: b.x - r, z: b.z - r }, { x: b.x + r, z: b.z - r },
      { x: b.x + r, z: b.z + r }, { x: b.x - r, z: b.z + r },
    ]);
  }

  return {
    group, colliders, colliderMeshes, groundMeshes, lamps, npcPaths,
    heightAt: worldHeight, setNight: () => {}, blockCenters,
    playerSpawn: { x: CX + 8.6, z: CZ + 8.6, yaw: 0 },
    carSpawn: { x: CX + 2.4, z: CZ + 13.5, yaw: 0 },
    bounds: 145,
    islandHeightAt: heightAt,
    SITE,
  };
}
