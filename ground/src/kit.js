import * as THREE from 'three';
import { loadTextures } from './textures.js';
import { createGroundLighting, TIME_PRESETS } from './lighting.js';
import { treeWell } from './palm.js';
export { TIME_PRESETS } from './lighting.js';

const D2R = Math.PI / 180;
const lerp = (a, b, t) => a + (b - a) * t;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}


export function createGroundKit(opts = {}) {
  const {
    scene, renderer,
    basePath, textures: sharedTextures,
    length = 220,
    roadWidth = 12,
    walkWidth = 5.4,
    sidewalk = 'concrete',        // 'concrete' = LA slabs, 'pavers' = the Cairo interlocking module
    seed = 20261229,
  } = opts;
  if (!scene || !renderer) throw new Error('createGroundKit needs { scene, renderer }');

  // a second strip can share the first strip's textures instead of decoding them again
  const T = opts.textures || loadTextures(basePath);
  const rnd = mulberry32(seed);
  const group = new THREE.Group();
  group.name = 'nakhil-ground';
  scene.add(group);

  const halfW = roadWidth / 2;
  const kerbW = 0.16;
  // walkIncludesKerb: the kerb sits inside the stated pavement width, so
  // walkOuterX = halfW + walkWidth (the lead's layout: road 7.2, walk 3.4, outer 7.0).
  const walkIncludesKerb = opts.walkIncludesKerb ?? false;
  const effWalk = walkIncludesKerb ? Math.max(0.6, walkWidth - kerbW) : walkWidth;
  const walkOuter = halfW + kerbW + effWalk;

  // ---------------------------------------------------------------- materials
  const roadMat = new THREE.MeshStandardMaterial({
    map: T.asphalt.map, normalMap: T.asphalt.normalMap, roughnessMap: T.asphalt.roughnessMap,
    roughness: 1.0, metalness: 0.0, color: 0xffffff, envMapIntensity: 0.16,
  });
  roadMat.normalScale.set(0.32, 0.32);
  T.asphalt.map.repeat.set(roadWidth / 4.5, length / 4.5);
  T.asphalt.normalMap.repeat.copy(T.asphalt.map.repeat);
  T.asphalt.roughnessMap.repeat.copy(T.asphalt.map.repeat);

  const kerbMat = new THREE.MeshStandardMaterial({
    map: T.concrete.map, normalMap: T.concrete.normalMap, roughness: 0.86, metalness: 0.0,
    color: 0xb3aca0, envMapIntensity: 0.5, side: THREE.DoubleSide,
  });
  T.concrete.map.repeat.set(1.5, 1);
  T.concrete.normalMap.repeat.copy(T.concrete.map.repeat);

  const gutterMat = kerbMat.clone();
  gutterMat.color = new THREE.Color(0x98958d);
  gutterMat.roughness = 0.78;      // matte concrete: the channel used to read as chrome at night
  gutterMat.metalness = 0.0;

  const paverMat = new THREE.MeshStandardMaterial({
    map: T.paverGrain, roughness: 0.95, metalness: 0.0, color: 0xb2ada2, envMapIntensity: 0.35,
  });
  T.paverGrain.repeat.set(1, 1);

  const slabMat = new THREE.MeshStandardMaterial({ map: T.paverGrain, color: 0x565149, roughness: 0.96, metalness: 0 });
  const soilMat = new THREE.MeshStandardMaterial({ map: T.soil, roughness: 1.0, metalness: 0, color: 0x6b5b48 });
  const earthMat = new THREE.MeshStandardMaterial({ map: T.earth, roughness: 0.97, metalness: 0 });
  T.earth.repeat.set(40, 40);

  const paintMat = new THREE.MeshStandardMaterial({
    map: T.paint, transparent: true, roughness: 0.62, metalness: 0, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const patchMat = new THREE.MeshStandardMaterial({
    map: T.patch, transparent: false, alphaTest: 0.5, roughness: 0.96, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const trenchMat = patchMat.clone();
  trenchMat.map = T.trench;
  const wetMat = new THREE.MeshStandardMaterial({
    map: T.wet, transparent: true, roughness: 0.42, metalness: 0.0, depthWrite: false,
    color: 0x232a2f, opacity: 0.32, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  const manholeMat = new THREE.MeshStandardMaterial({
    map: T.manhole, transparent: true, roughness: 0.78, metalness: 0.32, color: 0x5a5854,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });

  // ---------------------------------------------------------------- ground + road
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), earthMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.name = 'ground';
  group.add(ground);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth, length, 8, Math.round(length / 3)), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0.02;
  road.receiveShadow = true;
  road.name = 'road';
  group.add(road);

  const decals = new THREE.Group();
  decals.name = 'road-decals';
  group.add(decals);

  function decal(mat, w, l, x, z, y, rotY = 0, uvRepeat) {
    const g = new THREE.PlaneGeometry(w, l);
    if (uvRepeat) {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * uvRepeat[0], uv.getY(i) * uvRepeat[1]);
    }
    const m = new THREE.Mesh(g, mat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rotY;
    m.position.set(x, y, z);
    decals.add(m);
    return m;
  }

  // worn lane paint: dashed centre line + faded edge lines.
  // The paint is worn by giving each dash its own opacity, and by dropping a dash where the tyres
  // have taken it. A clean stripe of identical dashes is the giveaway.
  const paintWorn = [paintMat, paintMat.clone(), paintMat.clone()];
  paintWorn[1].opacity = 0.74; paintWorn[2].opacity = 0.5;
  for (let z = -length / 2 + 2; z < length / 2 - 2; z += 9) {
    const roll = rnd();
    if (roll < 0.10) continue;                       // worn away
    const mat = paintWorn[roll < 0.55 ? 0 : roll < 0.85 ? 1 : 2];
    const len = roll < 0.25 ? 1.6 + rnd() * 1.2 : 3.2;   // some dashes are half gone
    decal(mat, 0.14, len, (rnd() - 0.5) * 0.06, z, 0.032);
  }
  for (const s of [-1, 1]) {
    const m = decal(paintMat.clone(), 0.11, length, s * (halfW - 1.25), 0, 0.032, 0, [1, length / 6]);
    m.material.opacity = 0.34;
  }

  // patch repairs: same asphalt a tone or two away from the road, never a black decal.
  // One instanced mesh, a colour per repair, so a run of them reads as a road with a history.
  const patchGeo = new THREE.PlaneGeometry(1, 1);
  patchGeo.rotateX(-Math.PI / 2);
  // multipliers on the patch texture, not colours: the texture is already the right asphalt value,
  // and a repair is the same asphalt a tone away, never a black rectangle.
  const PATCH_TONES = [1.16, 0.86, 1.24, 0.80, 1.05, 0.93];
  const NPATCH = 34;
  const patchInst = new THREE.InstancedMesh(patchGeo, patchMat, NPATCH);
  patchInst.receiveShadow = true;
  patchInst.name = 'patch-repairs';
  const pd = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < NPATCH; i++) {
    const w = 1.1 + rnd() * 2.3, l = 1.0 + rnd() * 2.4;
    pd.position.set((rnd() - 0.5) * (roadWidth - w - 0.9), 0.006, (rnd() - 0.5) * (length - 16));
    pd.rotation.set(0, 0, 0);
    pd.rotateOnWorldAxis(up, rnd() < 0.5 ? 0 : Math.PI / 2);   // saw-cut repairs follow the road or cross it
    pd.scale.set(w, 1, l);
    pd.updateMatrix();
    patchInst.setMatrixAt(i, pd.matrix);
    const k = PATCH_TONES[(rnd() * PATCH_TONES.length) | 0];
    patchInst.setColorAt(i, new THREE.Color(k * (0.98 + rnd() * 0.05), k, k * (0.97 + rnd() * 0.05)));
  }
  patchInst.instanceMatrix.needsUpdate = true;
  if (patchInst.instanceColor) patchInst.instanceColor.needsUpdate = true;
  decals.add(patchInst);

  // tar seams: the joint along each gutter and a few cracks crossing the road
  const seamMat = new THREE.MeshStandardMaterial({ color: 0x24272a, roughness: 0.86, metalness: 0 });
  for (const s2 of [-1, 1]) decal(seamMat, 0.055, length, s2 * (halfW - 0.045), 0, 0.0075);
  for (const z of [-71, -18, 33, 78]) decal(seamMat, roadWidth - 0.6, 0.05, 0, z, 0.0075);
  for (const [x, l, z] of [[-1.35, 26, 44], [1.75, 19, -37], [-2.6, 14, 6]]) {
    decal(seamMat, 0.05, l, x, z, 0.0075);
  }
  // ---- wear on the running surface: the wheel paths, the gutter stain and the oil that drips in the
  // parking lane. A road with a history is never one value, and these three are the cheapest way to
  // say so: each is one soft gradient strip, and they cost three draw calls for the whole length.
  const bandTex = (() => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 4;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 64, 0);
    grd.addColorStop(0, 'rgba(38,38,36,0)');
    grd.addColorStop(0.28, 'rgba(38,38,36,0.30)');
    grd.addColorStop(0.5, 'rgba(34,34,32,0.46)');
    grd.addColorStop(0.72, 'rgba(38,38,36,0.30)');
    grd.addColorStop(1, 'rgba(38,38,36,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 4);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const bandMat = new THREE.MeshStandardMaterial({ map: bandTex, transparent: true, depthWrite: false, roughness: 0.9, metalness: 0 });
  // two wheel paths per lane: a lane is 3.4 m and its tracks sit about 0.85 m either side of centre
  for (const lane of [-8.0, -4.6, 4.6, 8.0]) {
    for (const off of [-0.85, 0.85]) decal(bandMat, 0.85, length, lane + off, 0, 0.0044);
  }

  const gutterTex = (() => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 4;
    const g = c.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 64, 0);
    grd.addColorStop(0, 'rgba(30,30,28,0.55)');       // hard against the kerb, where the water sits
    grd.addColorStop(0.35, 'rgba(34,34,32,0.30)');
    grd.addColorStop(1, 'rgba(36,36,34,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 4);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const gutterStainMat = new THREE.MeshStandardMaterial({ map: gutterTex, transparent: true, depthWrite: false, roughness: 0.88, metalness: 0 });
  for (const s3 of [-1, 1]) {
    const m = decal(gutterStainMat, 0.9, length, s3 * (halfW - 0.45), 0, 0.0042);
    if (s3 > 0) m.rotation.z = Math.PI;               // the gradient must face the kerb on both sides
  }

  // oil drips in the parking lane: small, soft, never a black spot
  const oilTex = (() => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grd.addColorStop(0, 'rgba(26,26,24,0.55)');
    grd.addColorStop(0.6, 'rgba(30,30,28,0.24)');
    grd.addColorStop(1, 'rgba(30,30,28,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const oilMat = new THREE.MeshStandardMaterial({ map: oilTex, transparent: true, depthWrite: false, roughness: 0.55, metalness: 0.05 });
  const oilGeo = new THREE.PlaneGeometry(1, 1);
  oilGeo.rotateX(-Math.PI / 2);
  const NOIL = 26;
  const oilInst = new THREE.InstancedMesh(oilGeo, oilMat, NOIL);
  const od = new THREE.Object3D();
  for (let i = 0; i < NOIL; i++) {
    const parkX = (rnd() < 0.5 ? -1 : 1) * (halfW - 1.3 - rnd() * 1.2);
    od.position.set(parkX + (rnd() - 0.5) * 0.8, 0.0046, (rnd() - 0.5) * (length - 12));
    od.rotation.set(0, rnd() * Math.PI, 0);
    const sc = 0.35 + rnd() * 0.9;
    od.scale.set(sc, 1, sc * (0.7 + rnd() * 0.8));
    od.updateMatrix();
    oilInst.setMatrixAt(i, od.matrix);
  }
  oilInst.instanceMatrix.needsUpdate = true;
  oilInst.name = 'oil-drips';
  decals.add(oilInst);

  decal(trenchMat, roadWidth - 0.6, 1.5, 0, 12, 0.007, 0);
  decal(trenchMat, 1.3, 34, -2.4, -58, 0.007, Math.PI / 2);

  // wet kerbside response
  for (const s of [-1, 1]) decal(wetMat, 0.95, length, s * (halfW - 0.75), 0, 0.03, 0, [1, length / 30]);

  // tyre-wear tracks: polished, slightly darker ribbons where wheels run
  const wearMat = new THREE.MeshStandardMaterial({
    map: T.wear, transparent: true, roughness: 0.58, metalness: 0.0, color: 0x33373a,
    opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  for (const s of [-1, 1]) {
    for (const off of [2.15, 3.85]) decal(wearMat, 0.62, length, s * off, 0, 0.029, 0, [1, length / 8]);
  }

  // puddles: still water in the gutter and the low spots
  const puddleMat = new THREE.MeshStandardMaterial({
    map: T.puddle, transparent: true, roughness: 0.04, metalness: 0.0, color: 0x141a1e, envMapIntensity: 2.2,
    opacity: 0.86, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
  // A puddle is a mirror of the sky. With no sky light left at night that mirror is a black hole in
  // the asphalt, so the colour and the coverage both lift after dark: damp stone, not a void.
  const puddleDay = new THREE.Color(0x141a1e), puddleNight = new THREE.Color(0x3a4148);
  for (let i = 0; i < 9; i++) {
    const s = i % 2 ? 1 : -1;
    decal(puddleMat, 1.3 + rnd() * 2.2, 1.0 + rnd() * 1.5, s * (halfW - 0.9 - rnd() * 1.6),
      -length / 2 + 18 + i * (length - 30) / 8, 0.031, rnd() * Math.PI);
  }

  // kerb-side gullies: a cast-iron grate set into the gutter, one per run between lamp spacing
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x3c3f40, roughness: 0.76, metalness: 0.38 });
  const gullyZ = [];
  for (let z = -length / 2 + 17; z < length / 2 - 12; z += 27) gullyZ.push(z);
  const pitGeo = new THREE.BoxGeometry(0.44, 0.026, 0.32);
  const barGeo = new THREE.BoxGeometry(0.36, 0.03, 0.028);
  const pitInst = new THREE.InstancedMesh(pitGeo, ironMat, gullyZ.length * 2);
  const barInst = new THREE.InstancedMesh(barGeo, ironMat, gullyZ.length * 2 * 5);
  pitInst.receiveShadow = true; barInst.receiveShadow = true;
  pitInst.name = 'gully-pits'; barInst.name = 'gully-bars';
  {
    const gd = new THREE.Object3D();
    let pi = 0, bi = 0;
    for (const s2 of [-1, 1]) {
      for (const z of gullyZ) {
        gd.position.set(s2 * (halfW - 0.29), 0.027, z); gd.updateMatrix();
        pitInst.setMatrixAt(pi++, gd.matrix);
        for (let b = 0; b < 5; b++) {
          gd.position.set(s2 * (halfW - 0.29), 0.036, z - 0.11 + b * 0.055); gd.updateMatrix();
          barInst.setMatrixAt(bi++, gd.matrix);
        }
      }
    }
    pitInst.instanceMatrix.needsUpdate = true;
    barInst.instanceMatrix.needsUpdate = true;
  }
  decals.add(pitInst); decals.add(barInst);

  // manholes
  for (let i = 0; i < 7; i++) {
    const s = i % 2 ? 1 : -1;
    decal(manholeMat, 0.72, 0.72, s * (1.0 + rnd() * 2.4), -length / 2 + 14 + i * (length - 28) / 6, 0.03, rnd() * 3);
  }

  // ---------------------------------------------------------------- kerb + sidewalk
  const kerbShape = new THREE.Shape();
  kerbShape.moveTo(0, 0);
  kerbShape.lineTo(0, 0.17);
  kerbShape.lineTo(0.105, 0.17);      // top, flat part
  kerbShape.lineTo(0.145, 0.132);     // chamfered nose
  kerbShape.lineTo(kerbW, 0.018);
  kerbShape.lineTo(kerbW, 0);
  // Kerb stones: individual blocks, each a tone of its own, with a joint between them. The line and
  // the profile are exactly the old ones; only the joint and the tone variation are new.
  const STONE = 0.92, JOINT = 0.009, STONE_STEP = STONE + JOINT;
  const stoneGeo = new THREE.ExtrudeGeometry(kerbShape, { depth: STONE, bevelEnabled: false, steps: 1 });
  stoneGeo.computeVertexNormals();
  // Mirrored copy for the west side. ExtrudeGeometry is non-indexed, so the winding is fixed by
  // swapping the last two vertices of every triangle rather than by flipping an index buffer.
  const stoneGeoW = stoneGeo.clone();
  for (const name of ['position', 'normal', 'uv']) {
    const a = stoneGeoW.attributes[name];
    if (!a) continue;
    const sz = a.itemSize, arr = a.array;
    for (let i = 0; i < a.count; i += 3) {
      for (let k = 0; k < sz; k++) {
        const i1 = (i + 1) * sz + k, i2 = (i + 2) * sz + k;
        const t = arr[i1]; arr[i1] = arr[i2]; arr[i2] = t;
      }
    }
    a.needsUpdate = true;
  }
  {
    const pos = stoneGeoW.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setX(i, -pos.getX(i));
    pos.needsUpdate = true;
  }
  stoneGeoW.computeVertexNormals();
  // The joint band: the same profile 4 mm inside, so a gap reads as a dark seam and never as a hole.
  // inset 8 mm from the road-side face, or its face sits coplanar with the stones' and z-fights
  const jointShape = new THREE.Shape();
  jointShape.moveTo(0.008, 0);
  jointShape.lineTo(0.008, 0.163);
  jointShape.lineTo(0.106, 0.163);
  jointShape.lineTo(0.144, 0.127);
  jointShape.lineTo(0.158, 0.017);
  jointShape.lineTo(0.158, 0);
  const jointGeo = new THREE.ExtrudeGeometry(jointShape, { depth: length, bevelEnabled: false, steps: 1 });
  jointGeo.translate(0, 0, -length / 2);
  jointGeo.computeVertexNormals();
  const jointMat = new THREE.MeshStandardMaterial({ color: 0x4b4842, roughness: 0.97, metalness: 0 });

  for (const s of [-1, 1]) {
    const joint = new THREE.Mesh(jointGeo, jointMat);
    joint.position.set(s * halfW, 0, 0);
    if (s < 0) joint.scale.x = -1;
    joint.receiveShadow = true;
    joint.name = 'kerb-joint' + (s > 0 ? 'E' : 'W');
    group.add(joint);

    const nStones = Math.floor(length / STONE_STEP);
    const kerb = new THREE.InstancedMesh(s > 0 ? stoneGeo : stoneGeoW, kerbMat, nStones);
    kerb.castShadow = true; kerb.receiveShadow = true;
    kerb.name = 'kerb' + (s > 0 ? 'E' : 'W');
    const kd = new THREE.Object3D();
    for (let i = 0; i < nStones; i++) {
      kd.position.set(s * halfW, 0, -length / 2 + i * STONE_STEP);
      kd.rotation.set(0, 0, 0); kd.scale.set(1, 1, 1);
      kd.updateMatrix();
      kerb.setMatrixAt(i, kd.matrix);
      let mul = 0.93 + rnd() * 0.13;
      if (rnd() < 0.08) mul *= 0.87;                       // a weathered stone
      if (rnd() < 0.05) mul *= 1.05;                       // a fresher replacement
      kerb.setColorAt(i, new THREE.Color(0xffffff).multiplyScalar(mul));
    }
    kerb.instanceMatrix.needsUpdate = true;
    if (kerb.instanceColor) kerb.instanceColor.needsUpdate = true;
    group.add(kerb);

    // gutter channel between kerb nose and road paint
    const gutter = new THREE.Mesh(new THREE.PlaneGeometry(0.5, length, 1, 40), gutterMat);
    gutter.rotation.x = -Math.PI / 2;
    gutter.position.set(s * (halfW - 0.25), 0.028, 0);
    gutter.receiveShadow = true;
    group.add(gutter);

    // concrete margin strip: kerb back -> first paver row, so no dark slab gap at the kerb
    const margin = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.036, length), kerbMat);
    margin.position.set(s * (halfW + kerbW + 0.17), 0.154, 0);
    margin.receiveShadow = true;
    group.add(margin);

    // sidewalk base slab (top at 0.14, pavers take it to ~0.17)
    const slab = new THREE.Mesh(new THREE.BoxGeometry(effWalk, 0.14, length), slabMat);
    slab.position.set(s * (halfW + kerbW + effWalk / 2), 0.07, 0);
    slab.receiveShadow = true;
    group.add(slab);
  }

  // small irregular pavers, running bond, per-instance colour + jitter
  const pitZ = [];
  for (let z = -length / 2 + 9; z < length / 2 - 6; z += 11) pitZ.push(z);
  const CELL = 0.42, GAP = 0.012, STEP = CELL + GAP;
  const cols = Math.floor(effWalk / STEP);
  const rows = Math.floor(length / STEP);
  // Patch 21: the pavement is the same 20 x 10 cm interlocking cement paver module the network sweeps,
  // one texture at a 2.4 m tile, instead of 42 cm stone slabs. Two variants by side, so the two sides of
  // one street already read as different paving, and the network can go further per district.
  const paverGeo = new THREE.BoxGeometry(CELL, 0.032, CELL);
  const paverModMat = new THREE.MeshStandardMaterial({
    map: T.paverInterlock, color: 0xb4aea3, roughness: 0.95, metalness: 0, envMapIntensity: 0.3,
  });
  const paverModMatB = paverModMat.clone();
  paverModMatB.color.set(0xffffff);      // the herringbone texture carries 0xc9a882 itself
  paverModMatB.map = T.paverHerring.clone();
  paverModMatB.map.needsUpdate = true;
  // Patch 23: the default sidewalk is Los Angeles, not Cairo. 1.35 m poured concrete slabs with a
  // scored joint, one texture tile per 2 x 2 slabs, and a darker 0.45 m band along the kerb. The paver
  // module stays behind `sidewalk: 'pavers'` for districts that want it.
  const walkSlabMat = new THREE.MeshStandardMaterial({
    map: T.sidewalkConcrete, color: 0xd2ccbe, roughness: 0.94, metalness: 0, envMapIntensity: 0.10,
  });
  const slabBandMat = new THREE.MeshStandardMaterial({
    map: T.sidewalkConcrete, color: 0xa6a5a1, roughness: 0.95, metalness: 0, envMapIntensity: 0.18,
  });
  // LA walks are laid in panels of about 1.4 m, not the 2.7 m tile the Cairo module used: a panel
  // that reads two metres wide makes the whole street feel like a model
  const BAND = 0.50, TILE = sidewalk === 'pavers' ? 2.4 : 2.8;
  for (const s of [-1, 1]) {
    const wdt = walkOuter - halfW - kerbW - 0.02;
    const g = new THREE.PlaneGeometry(wdt, length);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (wdt / TILE), uv.getY(i) * (length / TILE));
    const walk = new THREE.Mesh(g, sidewalk === 'pavers' ? (s > 0 ? paverModMat : paverModMatB) : walkSlabMat);
    walk.rotation.x = -Math.PI / 2;
    walk.position.set(s * (halfW + kerbW + wdt / 2), 0.158, 0);
    walk.receiveShadow = true;
    walk.name = 'pavement' + (s > 0 ? 'E' : 'W');
    group.add(walk);
    if (sidewalk !== 'pavers') {
      // the darker band the city pours against the kerb, with its own scoring
      const bg = new THREE.PlaneGeometry(BAND, length);
      const buv = bg.attributes.uv;
      for (let i = 0; i < buv.count; i++) buv.setXY(i, buv.getX(i) * (BAND / 0.45), buv.getY(i) * (length / 1.35));
      const band = new THREE.Mesh(bg, slabBandMat);
      band.rotation.x = -Math.PI / 2;
      band.position.set(s * (halfW + kerbW + BAND / 2), 0.1585, 0);
      band.receiveShadow = true;
      band.name = 'kerb-band' + (s > 0 ? 'E' : 'W');
      group.add(band);
    }
  }
  const paverColors = ['#cfc8ba', '#c3bcae', '#d6cfbf', '#b8b1a4', '#c9c2b2', '#aea79b',
    '#b6a794', '#c8b79c', '#9d968b', '#d2c6b0', '#a9a091'];
  const dummy = new THREE.Object3D();
  for (const s of [-1, 1]) {
    const inst = new THREE.InstancedMesh(paverGeo, paverMat, cols * rows);
    inst.castShadow = false; inst.receiveShadow = true;
    let n = 0;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * STEP * 0.5;
      for (let c = 0; c < cols; c++) {
        const x = s * (halfW + kerbW + 0.18 + c * STEP + offset + CELL / 2);
        const z = -length / 2 + 0.3 + r * STEP + CELL / 2;
        if (Math.abs(x) > walkOuter - 0.1) continue;
        let inPit = false;
        for (const pz of pitZ) if (Math.abs(z - pz) < 0.72 && Math.abs(Math.abs(x) - (halfW + kerbW + effWalk * 0.62)) < 0.72) inPit = true;
        if (inPit) continue;
        dummy.position.set(x + (rnd() - 0.5) * 0.012, 0.156 + (rnd() - 0.5) * 0.003, z + (rnd() - 0.5) * 0.012);
        dummy.rotation.set(0, (rnd() - 0.5) * 0.035, 0);
        dummy.scale.set(0.86 + rnd() * 0.2, 1, 0.86 + rnd() * 0.2);
        dummy.updateMatrix();
        inst.setMatrixAt(n, dummy.matrix);
        const col = new THREE.Color(paverColors[(rnd() * paverColors.length) | 0]);
        let mul = 0.88 + rnd() * 0.20;
        if (rnd() < 0.10) mul *= 0.78;                     // a darker batch
        if (rnd() < 0.07) col.lerp(new THREE.Color('#b0895f'), 0.18); // a warmer batch
        const kerbDist = Math.abs(Math.abs(x) - (halfW + kerbW));
        mul *= 0.90 + 0.10 * Math.min(1, kerbDist / 0.9);   // grime where water sits by the kerb
        inst.setColorAt(n, col.multiplyScalar(mul));
        n++;
      }
    }
    inst.count = n;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.name = 'pavers' + (s > 0 ? 'E' : 'W');
    inst.visible = false;              // superseded by the interlocking paver module above
    group.add(inst);
  }

  // أحواض الشجر من patch 34: فتحة مزيفة في البلاط، ترابها فوق السطح وإطارها مستوٍ مع البلاط
  for (const s of [-1, 1]) {
    for (const z of pitZ) {
      const cx = s * (halfW + kerbW + effWalk * 0.62);
      const well = treeWell(1.4, 0.14);
      well.position.set(cx, 0.156, z);
      group.add(well);
    }
  }

  // ---------------------------------------------------------------- street furniture
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x3a3d3f, roughness: 0.55, metalness: 0.75 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x4a4640, roughness: 0.7, metalness: 0.4 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b5a45, roughness: 0.95, metalness: 0 });
  const binMat = new THREE.MeshStandardMaterial({ color: 0x33463a, roughness: 0.65, metalness: 0.3 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0x2a2c2e, roughness: 0.4, metalness: 0.8, emissive: new THREE.Color('#ffd9a0'), emissiveIntensity: 0 });
  const lampGeoPole = new THREE.CylinderGeometry(0.062, 0.085, 7.2, 10);
  const lampGeoArm = new THREE.BoxGeometry(1.5, 0.08, 0.09);
  const lampGeoHead = new THREE.BoxGeometry(0.62, 0.14, 0.26);
  const lampLights = [];
  const kerbLights = [];
  const poolMat = new THREE.MeshBasicMaterial({ map: T.lightpool, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
  const pools = new THREE.Group();
  group.add(pools);

  const lampZs = [];
  function addLamp(s, z) {
    const x = s * (halfW + kerbW + 0.45);
    const lamp = new THREE.Group();
    lamp.position.set(x, 0, z);
    const pole = new THREE.Mesh(lampGeoPole, poleMat);
    pole.position.y = 3.6; pole.castShadow = true;
    const arm = new THREE.Mesh(lampGeoArm, poleMat);
    arm.position.set(-s * 0.7, 7.05, 0); arm.rotation.z = s * 0.10; arm.castShadow = true;
    const head = new THREE.Mesh(lampGeoHead, headMat);
    head.position.set(-s * 1.42, 6.98, 0); head.castShadow = true;
    lamp.add(pole, arm, head);
    group.add(lamp);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x - s * 1.3, 0.045, z);
    pools.add(pool);
    // bleed onto the sidewalk side so the pavers and kerb top catch the lamp
    const pool2 = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 7.5), poolMat);
    pool2.rotation.x = -Math.PI / 2;
    pool2.position.set(x + s * 1.6, 0.185, z);
    pools.add(pool2);
    if (Math.abs(z) < 70) {
      const pl = new THREE.PointLight(0xffcf94, 0, 34, 2);
      pl.position.set(x - s * 1.35, 6.6, z);
      pl.castShadow = false;
      group.add(pl);
      lampLights.push(pl);
      const kl = new THREE.PointLight(0xffc98c, 0, 10, 2);
      kl.position.set(x + s * 0.3, 1.15, z);
      group.add(kl); kerbLights.push(kl);
    }
    lampZs.push(z);
  }
  // Both pavements get a lamp every 26 m. Alternating sides alone gave each side a lamp only every
  // 52 m, which made one pavement read as a different, darker material at night.
  for (let z = -length / 2 + 12; z < length / 2 - 6; z += 26) {
    addLamp(1, z);
    addLamp(-1, z + 13);
  }

  // utility poles + catenary wires on the west side
  const wirePts = [];
  const poleZ = [];
  for (let z = -length / 2 + 20; z < length / 2 - 10; z += 38) poleZ.push(z);
  for (const z of poleZ) {
    const x = -(halfW + kerbW + effWalk - 0.35);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 9, 8), woodMat);
    p.position.set(x, 4.5, z); p.castShadow = true;
    group.add(p);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 1.5), woodMat);
    cross.position.set(x, 8.2, z); cross.castShadow = true;
    group.add(cross);
    wirePts.push(new THREE.Vector3(x, 8.05, z));
  }
  const wireMat = new THREE.LineBasicMaterial({ color: 0x1a1a1a, transparent: true, opacity: 0.85 });
  for (const [offX, offY] of [[-0.62, 0], [0, 0.05], [0.62, 0]]) {
    for (let i = 0; i < wirePts.length - 1; i++) {
      const a = wirePts[i].clone().add(new THREE.Vector3(0, offY, 0));
      const b = wirePts[i + 1].clone().add(new THREE.Vector3(0, offY, 0));
      const mid = a.clone().lerp(b, 0.5); mid.y -= 0.55;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const g = new THREE.BufferGeometry().setFromPoints(curve.getPoints(16).map(p => p.clone().add(new THREE.Vector3(offX * 0, 0, 0))));
      group.add(new THREE.Line(g, wireMat));
    }
  }

  // bins + bollards
  for (let i = 0; i < 6; i++) {
    const s = i % 2 ? 1 : -1;
    const x = s * (halfW + kerbW + 0.55), z = -length / 2 + 30 + i * 33;
    const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.92, 12), binMat);
    bin.position.set(x, 0.6, z); bin.castShadow = true; bin.receiveShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.03, 6, 14), metalMat);
    rim.rotation.x = Math.PI / 2; rim.position.set(x, 1.06, z);
    group.add(bin, rim);
  }
  const bollardGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.9, 8);
  const bollards = new THREE.InstancedMesh(bollardGeo, metalMat, 40);
  let bn = 0;
  for (let z = -length / 2 + 4; z < length / 2; z += 6.2) {
    for (const s of [-1, 1]) {
      if (bn >= 40) break;
      dummy.position.set(s * (halfW + kerbW + 0.32), 0.6, z);
      dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      bollards.setMatrixAt(bn++, dummy.matrix);
    }
  }
  bollards.count = bn; bollards.castShadow = true;
  group.add(bollards);

  // loose gravel / broken kerb chips along the gutter
  const chipGeo = new THREE.DodecahedronGeometry(0.055, 0);
  const chipMat = new THREE.MeshStandardMaterial({ color: 0x6d675e, roughness: 0.95, metalness: 0 });
  const chips = new THREE.InstancedMesh(chipGeo, chipMat, 220);
  for (let i = 0; i < 220; i++) {
    const s = rnd() > 0.5 ? 1 : -1;
    dummy.position.set(s * (halfW - 0.15 - rnd() * 0.9), 0.045 + rnd() * 0.02, (rnd() - 0.5) * length);
    dummy.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    dummy.scale.setScalar(0.5 + rnd() * 1.1);
    dummy.updateMatrix();
    chips.setMatrixAt(i, dummy.matrix);
  }
  chips.castShadow = false;
  group.add(chips);

  // ---------------------------------------------------------------- light rig
  // The first kit creates the rig; every later kit is handed it and creates nothing. Two suns, two
  // hemispheres and two environment maps in one scene is what made a second strip go dark.
  const ownsLighting = !(opts.lighting || (opts.share && opts.share.lighting));
  const lighting = opts.lighting || (opts.share && opts.share.lighting) || createGroundLighting({ scene, renderer, textures: T });
  const { sky, sun, hemi, state } = lighting;
  if (opts.lighting) lighting.update(opts.camera);

  // this kit's own material work, driven by the shared clock
  lighting.onTimeOfDay((st) => {
    puddleMat.color.copy(puddleDay).lerp(puddleNight, st.lamps);
    puddleMat.opacity = 0.86 * (1 - st.lamps);
    puddleMat.envMapIntensity = 2.2 - 1.5 * st.lamps;
    headMat.emissiveIntensity = st.lamps * 6.5;
    poolMat.opacity = st.lamps * 0.8;
    for (const pl of lampLights) pl.intensity = st.lamps * 95;
    for (const kl of kerbLights) kl.intensity = st.lamps * 7;
  });

  const setTimeOfDay = (h) => lighting.setTimeOfDay(h);

  const clockStart = performance.now();
  function update(dt, camera) {
    lighting.update(camera);
    // faint lamp flicker so the pools are not perfectly flat
    if (state.lamps > 0.05) {
      const t = (performance.now() - clockStart) / 1000;
      poolMat.opacity = state.lamps * (0.78 + 0.02 * Math.sin(t * 7.3) + 0.015 * Math.sin(t * 23.1));
    }
  }


  // ---------------------------------------------------------------- prop API
  // Positions other agents can attach shopfronts, awnings, cables and clutter to,
  // instead of hand-placing props against guessed coordinates.
  const lines = {
    length, roadWidth, walkWidth: effWalk, bandWidth: walkWidth, walkIncludesKerb, halfW, kerbWidth: kerbW, walkOuter,
    roadY: 0.02, kerbTop: 0.17, walkTop: 0.18,
    kerbFaceX: halfW,            // road edge / kerb nose
    walkInnerX: halfW + kerbW,   // sidewalk starts just behind the kerb
    walkOuterX: walkOuter,       // sidewalk outer edge (building line side)
    sides: [-1, 1],
    lampZs: lampZs.slice(), poleZs: poleZ.slice(), treePitZs: pitZ.slice(),
  };
  const onWalk = (side, z, inset = 0.6) =>
    new THREE.Vector3(side * (halfW + kerbW + inset), lines.walkTop, z);
  const onRoad = (side, z, inset = 0.6) =>
    new THREE.Vector3(side * (halfW - inset), lines.roadY, z);
  const outward = (side) => new THREE.Vector3(side, 0, 0);
  const along = (z0, z1, step) => { const a = []; for (let z = z0; z <= z1; z += step) a.push(z); return a; };

  setTimeOfDay(TIME_PRESETS.noon);

  return {
    group, sky, sun, hemi, state, lighting, materials: { roadMat, kerbMat, gutterMat, paverMat },
    lines, onWalk, onRoad, outward, along, textures: T,
    setTimeOfDay, update, presets: TIME_PRESETS,
    dispose() {
      group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
      if (ownsLighting) lighting.dispose();
    },
  };
}
