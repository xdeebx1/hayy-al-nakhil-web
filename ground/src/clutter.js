import * as THREE from 'three';

// The clutter where a wall meets the pavement. A row of buildings with clean bases reads as a render;
// a row with busy bases reads as a street. Everything here hangs on the building line through the
// kit's frame, and every type is one InstancedMesh, so a 200 m run costs a handful of draw calls.
//
//   const c = createBaseClutter(kit, { side: 1, z0: -100, z1: 100, seed: 7 });
//   scene.add(c.group);

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function bag(items, rnd) {
  let pool = [], last = null;
  return function () {
    if (!pool.length) {
      pool = items.slice();
      for (let i = pool.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
      if (pool.length > 1 && pool[pool.length - 1] === last) { const t = pool[pool.length - 1]; pool[pool.length - 1] = pool[0]; pool[0] = t; }
    }
    last = pool.pop();
    return last;
  };
}

// the grime band: a vertical gradient from dirty at the pavement to nothing at about 1.2 m, tinted per
// building so no two neighbours share one
function grimeTexture() {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 128, 0, 0);
  grd.addColorStop(0, 'rgba(255,255,255,0.95)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 8, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A blank board at eye height reads as an error, not as an object. This is not a readable sign: it is
// a ground, a colour band and a few marks, enough that the plate reads as something someone put up.
function signPlateTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 80;
  const g = c.getContext('2d');
  g.fillStyle = '#d9d5cb'; g.fillRect(0, 0, 128, 80);
  g.fillStyle = '#9c9a94'; g.fillRect(0, 0, 128, 4);
  g.fillStyle = '#3d3f3e'; g.fillRect(10, 16, 46, 10);          // a block of lettering
  g.fillStyle = '#55524c'; g.fillRect(10, 32, 88, 4);
  g.fillStyle = '#55524c'; g.fillRect(10, 40, 62, 4);
  g.fillStyle = '#8a5a3c'; g.fillRect(10, 54, 108, 12);         // a colour band
  g.fillStyle = '#c9c5bb'; g.fillRect(12, 56, 30, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A meter box or an electrical panel is a painted steel cabinet, not a white rectangle: a door seam,
// a latch, a small label, and four screws. At eye height the plain box is the most conspicuous thing
// on the wall, because the eye reads a blank panel as an error rather than as an object.
function cabinetTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#b9b7ae'; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = '#8e8c84'; g.lineWidth = 2;
  g.strokeRect(4, 4, 56, 56);                      // the door, inset from the box edge
  g.fillStyle = '#a3a199'; g.fillRect(6, 6, 52, 6); // a shadow line under the top edge
  g.fillStyle = '#6f6e68'; g.fillRect(46, 30, 6, 12);  // latch
  g.fillStyle = '#d8d4c6'; g.fillRect(10, 40, 24, 12); // label plate
  g.fillStyle = '#5c5b55';
  for (let i = 0; i < 3; i++) g.fillRect(12, 43 + i * 3, 16 - i * 4, 1);
  g.fillStyle = '#7d7c76';
  for (const [x, y] of [[8, 8], [56, 8], [8, 56], [56, 56]]) { g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createBaseClutter(kit, opts = {}) {
  const { side = 1, z0 = -100, z1 = 100, seed = 7, unit = 6.5 } = opts;
  const rnd = mulberry32(seed);
  const L = kit.lines;
  const group = new THREE.Group();
  group.name = 'base-clutter-' + (side > 0 ? 'E' : 'W');

  const faceX = side * L.walkOuterX;
  const dir = -side;
  const wallY = 0.0;                    // ground floor starts at the pavement

  const M = {
    metal: new THREE.MeshStandardMaterial({ color: 0x8d8f8c, roughness: 0.6, metalness: 0.5 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x3d3f3d, roughness: 0.75, metalness: 0.3 }),
    plastic: new THREE.MeshStandardMaterial({ color: 0xcfcabf, roughness: 0.8, metalness: 0.05 }),
    rust: new THREE.MeshStandardMaterial({ color: 0x8a6a4f, roughness: 0.9, metalness: 0.2 }),
    panel: new THREE.MeshStandardMaterial({ color: 0x9a9c98, roughness: 0.55, metalness: 0.55 }),
    sign: new THREE.MeshStandardMaterial({ map: signPlateTexture(), roughness: 0.7, metalness: 0.05 }),
    cabinet: new THREE.MeshStandardMaterial({ map: cabinetTexture(), roughness: 0.6, metalness: 0.35 }),
  };

  const items = { box: [], pipe: [], plate: [] };
  const box = (w, h, d, x, y, z, mat, rotY = 0) => items.box.push({ w, h, d, x, y, z, mat, rotY });
  const pipe = (r, h, x, y, z, mat) => items.pipe.push({ r, h, x, y, z, mat });
  const plate = (w, h, x, y, z, mat, rotY = 0) => items.plate.push({ w, h, x, y, z, mat, rotY });

  const nUnits = Math.max(1, Math.round((z1 - z0) / unit));
  const nextGrime = bag(['#8a8272', '#7d7a70', '#93887a', '#6f7268', '#8c8578', '#79736a'], rnd);
  const grimeSegs = [];

  for (let i = 0; i < nUnits; i++) {
    const za = z0 + i * unit + rnd() * 0.8;
    const zb = Math.min(z1, za + unit - rnd() * 1.2);
    const len = zb - za;
    if (len < 1.5) continue;
    const cz = (za + zb) / 2;

    // the join between two buildings: a recessed shadow line and a downpipe beside it
    if (i > 0) {
      const jz = za;
      box(0.05, 3.6, 0.06, faceX + dir * 0.02, 1.8, jz, M.dark);
      pipe(0.055, 3.5, faceX + dir * 0.09, 1.75, jz + 0.22, M.dark);
    }

    // grime band across the whole frontage, its own tint per building
    grimeSegs.push({ z: cz, len, col: nextGrime() });

    // meter box, always at about waist height by the door end
    if (rnd() < 0.7) {
      const mz = za + 0.6 + rnd() * 1.2;
      box(0.34, 0.46, 0.16, faceX + dir * 0.08, 1.45, mz, M.cabinet);
      pipe(0.022, 1.45, faceX + dir * 0.05, 0.72, mz, M.metal);
    }
    // electrical panel higher up, sometimes
    if (rnd() < 0.45) {
      const pz = zb - 0.8 - rnd() * 1.4;
      box(0.5, 0.66, 0.13, faceX + dir * 0.065, 1.9 + rnd() * 0.5, pz, M.cabinet);
    }
    // conduit running up the wall from a box to the signage band
    if (rnd() < 0.55) {
      const cz2 = za + 0.35 + rnd() * 0.9;
      pipe(0.026, 4.1, faceX + dir * 0.045, 2.05, cz2, M.metal);
    }
    // a split-system condenser on a bracket, and its drip line
    if (rnd() < 0.5) {
      const az = za + 1.2 + rnd() * Math.max(0.5, len - 2.4);
      const ay = 3.1 + rnd() * 1.1;
      box(0.42, 0.62, 0.86, faceX + dir * 0.24, ay, az, M.plastic);
      box(0.06, 0.08, 0.9, faceX + dir * 0.06, ay - 0.36, az, M.metal);   // the bracket
      pipe(0.018, ay - 0.4, faceX + dir * 0.07, (ay - 0.4) / 2, az + 0.4, M.plastic);
    }
    // a bolted-on sign at an odd height, which is what a wall collects over twenty years
    if (rnd() < 0.4) {
      const sz = za + 0.8 + rnd() * Math.max(0.4, len - 1.6);
      plate(0.5 + rnd() * 0.5, 0.3 + rnd() * 0.2, faceX + dir * 0.035, 2.2 + rnd() * 1.6, sz, M.sign);
    }
    // a small junction box and a cable run on some units
    if (rnd() < 0.35) {
      const jz = za + 0.4 + rnd() * Math.max(0.4, len - 0.8);
      box(0.22, 0.26, 0.12, faceX + dir * 0.06, 2.7 + rnd() * 0.4, jz, M.dark);
    }
  }

  // ---- flush into instanced meshes, one per primitive shape
  const dummy = new THREE.Object3D();
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const pipeGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1);
  const plateGeo = new THREE.PlaneGeometry(1, 1);
  const byMat = new Map();
  const push = (geo, mat, set) => {
    const key = mat.uuid + '|' + geo.uuid;
    if (!byMat.has(key)) byMat.set(key, { geo, mat, list: [] });
    byMat.get(key).list.push(set);
  };
  for (const b of items.box) push(boxGeo, b.mat, b);
  for (const p of items.pipe) push(pipeGeo, p.mat, p);
  for (const p of items.plate) push(plateGeo, p.mat, p);
  for (const { geo, mat, list } of byMat.values()) {
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((o, i) => {
      if (geo === pipeGeo) {
        dummy.position.set(o.x, o.y, o.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(o.r, o.h, o.r);
      } else if (geo === plateGeo) {
        dummy.position.set(o.x, o.y, o.z);
        dummy.rotation.set(0, dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
        dummy.scale.set(o.w, o.h, 1);
      } else {
        dummy.position.set(o.x, o.y, o.z);
        dummy.rotation.set(0, o.rotY || 0, 0);
        dummy.scale.set(o.w, o.h, o.d);
      }
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = true; im.receiveShadow = true;
    im.name = 'clutter';
    group.add(im);
  }

  // ---- grime bands: one plane per building, its own tint, alpha faded upward
  const gt = grimeTexture();
  for (const g of grimeSegs) {
    const mat = new THREE.MeshBasicMaterial({
      map: gt, transparent: true, depthWrite: false, opacity: 0.5,
      color: new THREE.Color(g.col), side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(g.len, 1.25), mat);
    m.position.set(faceX + dir * 0.012, 0.62, g.z);
    m.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    m.name = 'grime-band';
    group.add(m);
  }

  group.userData.count = items.box.length + items.pipe.length + items.plate.length;
  return { group, count: group.userData.count };
}
