import * as THREE from 'three';

// Street furniture for an American commercial boulevard: parking meters, fire hydrants, utility poles
// with the wires strung between them, bus benches and dumpsters. Everything places through the kit's
// frame (onWalk / outward / lines), so it follows the street when the lead changes its width.
//
//   const f = createFurnitureRun(kit, { side: 1, z0: -90, z1: 90, seed: 12 });
//   scene.add(f.group);
//
// The run places by the block's own rhythm rather than at random: meters at the parking bays, hydrants
// far apart, poles at a fixed utility spacing with the wires drawn between consecutive poles.

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MAT = {};
function mats() {
  if (MAT.steel) return MAT;
  MAT.steel = new THREE.MeshStandardMaterial({ color: 0x6f7376, roughness: 0.55, metalness: 0.65 });
  MAT.dark = new THREE.MeshStandardMaterial({ color: 0x3a3d3c, roughness: 0.7, metalness: 0.4 });
  MAT.hydrant = new THREE.MeshStandardMaterial({ color: 0xc9b22e, roughness: 0.62, metalness: 0.25 });
  MAT.hydrantCap = new THREE.MeshStandardMaterial({ color: 0x8d7d1f, roughness: 0.6, metalness: 0.35 });
  MAT.wood = new THREE.MeshStandardMaterial({ color: 0x6b5236, roughness: 0.9, metalness: 0 });
  MAT.pole = new THREE.MeshStandardMaterial({ color: 0x6a5b47, roughness: 0.95, metalness: 0 });
  MAT.dump = new THREE.MeshStandardMaterial({ color: 0x2f4a3a, roughness: 0.75, metalness: 0.25 });
  MAT.wire = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.9, metalness: 0.1 });
  MAT.concrete = new THREE.MeshStandardMaterial({ color: 0x9c9a92, roughness: 0.95, metalness: 0 });
  MAT.meterBody = new THREE.MeshStandardMaterial({ color: 0x565c5e, roughness: 0.48, metalness: 0.45 });
  MAT.bezel = new THREE.MeshStandardMaterial({ color: 0x2f3334, roughness: 0.6, metalness: 0.3 });
  MAT.screen = new THREE.MeshStandardMaterial({ color: 0x1d2a22, roughness: 0.25, metalness: 0.1, emissive: 0x2f4a35, emissiveIntensity: 0.55 });
  MAT.slot = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.8, metalness: 0.2 });
  MAT.sticker = new THREE.MeshStandardMaterial({ color: 0xd8d3c2, roughness: 0.85, metalness: 0 });
  return MAT;
}

// ---------------------------------------------------------------- individual pieces
export function parkingMeter(kit, { side = 1, z = 0, inset = 0.55 } = {}) {
  const M = mats();
  const g = new THREE.Group();
  g.name = 'parking-meter';
  const p = kit.onWalk(side, z, inset);
  const out = -side;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 1.15, 10), M.steel);
  post.position.set(p.x, p.y + 0.575, p.z);
  post.castShadow = true;
  g.add(post);

  // The head is a small cabinet, and at 1.5 m it is one of the closest objects anyone sees. A plain
  // dark box there reads as an error, so it carries the parts a meter actually has: a housing, a
  // display behind glass, a coin slot, a card reader, a keyed lock and a number sticker.
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.17), M.meterBody);
  head.position.set(p.x, p.y + 1.32, p.z);
  head.castShadow = true;
  g.add(head);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.03, 0.185), M.steel);
  cap.position.set(p.x, p.y + 1.515, p.z);
  g.add(cap);
  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.25, 12, 1, false, 0, Math.PI), M.meterBody);
  dome.rotation.z = Math.PI / 2;
  dome.rotation.y = Math.PI / 2;
  dome.position.set(p.x, p.y + 1.50, p.z);
  g.add(dome);

  const face = (w, h, mat, dx, dy, dz = 0.0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(p.x + out * (0.13 + dz), p.y + dy, p.z + dx);
    m.rotation.y = out > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(m);
    return m;
  };
  // the display, lit, with a bezel round it
  face(0.15, 0.075, M.bezel, 0, 1.44, 0.0);
  face(0.128, 0.052, M.screen, 0, 1.44, 0.001);
  // card reader plate and slot
  face(0.12, 0.06, M.bezel, 0, 1.362, 0.0);
  face(0.07, 0.010, M.slot, 0, 1.372, 0.001);
  // coin slot above it
  face(0.045, 0.014, M.slot, 0, 1.408, 0.001);
  // the keyed lock at the bottom, and a number sticker
  const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.008, 10), M.slot);
  lock.rotation.x = Math.PI / 2;
  lock.position.set(p.x + out * 0.135, p.y + 1.255, p.z);
  g.add(lock);
  face(0.055, 0.032, M.sticker, 0.075, 1.30, 0.001);
  // the back and sides get a panel seam and two screws, so the meter is not a plain slab from behind
  const back = (w, h, mat, dy, dz = 0.0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(p.x - out * (0.13 + dz), p.y + dy, p.z);
    m.rotation.y = out > 0 ? -Math.PI / 2 : Math.PI / 2;
    g.add(m);
    return m;
  };
  back(0.20, 0.24, M.bezel, 1.33, 0.0);
  // a service tag on the back and a seam down the side: from behind, a meter is a cabinet with a
  // sticker on it, not a blank plate
  back(0.075, 0.045, M.sticker, 1.30, 0.001);
  for (const sz of [-1, 1]) {
    const seam = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.012), M.slot);
    seam.position.set(p.x, p.y + 1.33, p.z + sz * 0.086);
    seam.rotation.y = sz > 0 ? 0 : Math.PI;
    g.add(seam);
  }
  for (const dy of [1.24, 1.42]) {
    const sc = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.006, 8), M.slot);
    sc.rotation.x = Math.PI / 2;
    sc.position.set(p.x - out * 0.135, p.y + dy, p.z + 0.045);
    g.add(sc);
  }
  // the post has a base flange and a collar, so the head is visibly carried
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.02, 12), M.steel);
  flange.position.set(p.x, p.y + 0.01, p.z);
  g.add(flange);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 12), M.steel);
  collar.position.set(p.x, p.y + 1.13, p.z);
  g.add(collar);

  // a sticker on the post, which is what every meter in the city has
  const st = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.07), M.sticker);
  st.position.set(p.x + out * 0.045, p.y + 0.95, p.z);
  st.rotation.y = out > 0 ? Math.PI / 2 : -Math.PI / 2;
  g.add(st);
  return g;
}

export function fireHydrant(kit, { side = 1, z = 0, inset = 0.55 } = {}) {
  const M = mats();
  const g = new THREE.Group();
  g.name = 'fire-hydrant';
  const p = kit.onWalk(side, z, inset);
  const out = -side;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.62, 10), M.hydrant);
  body.position.set(p.x, p.y + 0.31, p.z);
  body.castShadow = true;
  g.add(body);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.hydrant);
  dome.position.set(p.x, p.y + 0.62, p.z);
  g.add(dome);
  const bonnet = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.10, 8), M.hydrantCap);
  bonnet.position.set(p.x, p.y + 0.70, p.z);
  g.add(bonnet);
  for (const s2 of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.09, 8), M.hydrantCap);
    cap.rotation.z = Math.PI / 2;
    cap.position.set(p.x + out * 0.12, p.y + 0.40, p.z + s2 * 0.10);
    g.add(cap);
  }
  const port = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.10, 10), M.hydrantCap);
  port.rotation.x = Math.PI / 2;
  port.position.set(p.x, p.y + 0.38, p.z + out * 0.14);
  g.add(port);
  return g;
}

export function busBench(kit, { side = 1, z = 0, inset, length = 1.8 } = {}) {
  // A bus bench is 1.8 m long and 0.45 m deep, on two steel end frames, with its back to the shop and
  // its seat facing the street. It stands against the building line, not across the walking path.
  const M = mats();
  const g = new THREE.Group();
  g.name = 'bus-bench';
  const L = kit.lines;
  const at = inset === undefined ? L.walkWidth - 0.34 : inset;
  const p = kit.onWalk(side, z, at);
  const out = -side;                       // toward the street
  const depth = 0.45, seatY = 0.45;

  // end frames: a flat steel panel at each end, which is what stops it reading as a plank on stilts
  for (const s2 of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(depth, seatY + 0.02, 0.06), M.dark);
    panel.position.set(p.x + out * depth / 2, p.y + (seatY + 0.02) / 2, p.z + s2 * (length / 2 - 0.03));
    panel.castShadow = true;
    g.add(panel);
  }
  // seat slats along the length
  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(depth / 3.3, 0.045, length - 0.12), M.wood);
    slat.position.set(p.x + out * (depth / 2 - (i - 1) * (depth / 3)), p.y + seatY, p.z);
    slat.castShadow = true;
    g.add(slat);
  }
  // back: three rails on the wall side, leaning back a little
  for (let i = 0; i < 3; i++) {
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.13, length - 0.12), M.wood);
    back.position.set(p.x - out * (0.16 + i * 0.03), p.y + seatY + 0.16 + i * 0.16, p.z);
    back.rotation.z = out > 0 ? -0.10 : 0.10;
    back.castShadow = true;
    g.add(back);
  }
  return g;
}

export function dumpster(kit, { side = 1, z = 0, inset = 1.1, yaw = 0 } = {}) {
  const M = mats();
  const g = new THREE.Group();
  g.name = 'dumpster';
  const p = kit.onWalk(side, z, inset);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.15, 1.85), M.dump);
  body.position.set(p.x, p.y + 0.62, p.z);
  body.castShadow = true; body.receiveShadow = true;
  g.add(body);
  for (const s2 of [-1, 1]) {
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.05, 1.85), M.dark);
    lid.position.set(p.x + s2 * 0.27, p.y + 1.22, p.z);
    lid.rotation.z = s2 * 0.06;
    g.add(lid);
  }
  for (const s2 of [-1, 1]) {
    for (const s3 of [-1, 1]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10), M.dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(p.x + s3 * 0.45, p.y + 0.09, p.z + s2 * 0.75);
      g.add(wheel);
    }
  }
  g.rotation.y = yaw;
  return g;
}

// utility pole, with the crossarm and a transformer on every third one
export function utilityPole(kit, { side = 1, z = 0, inset = 0.5, height = 10.5, transformer = false, seed = 1 } = {}) {
  const M = mats();
  const rnd = mulberry32(seed);
  const g = new THREE.Group();
  g.name = 'utility-pole';
  const p = kit.onWalk(side, z, inset);
  const out = -side;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, height, 8, 1), M.pole);
  pole.position.set(p.x, p.y + height / 2, p.z);
  pole.castShadow = true;
  g.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.09, 0.09), M.pole);
  arm.position.set(p.x, p.y + height - 0.55, p.z);
  g.add(arm);
  for (const s2 of [-1, 0, 1]) {
    const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.14, 6), M.steel);
    ins.position.set(p.x + s2 * 1.05, p.y + height - 0.44, p.z);
    g.add(ins);
  }
  if (transformer) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.85, 12), M.steel);
    t.position.set(p.x + out * 0.32, p.y + height - 1.6, p.z);
    g.add(t);
  }
  g.userData.attach = [
    new THREE.Vector3(p.x - 1.05, p.y + height - 0.36, p.z),
    new THREE.Vector3(p.x, p.y + height - 0.36, p.z),
    new THREE.Vector3(p.x + 1.05, p.y + height - 0.36, p.z),
  ];
  return g;
}

// a catenary wire between two attach points, sagging under its own weight
export function wireBetween(a, b, sag = 0.9, radius = 0.018) {
  const mid = a.clone().add(b).multiplyScalar(0.5);
  mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  const geo = new THREE.TubeGeometry(curve, 14, radius, 4, false);
  const m = new THREE.Mesh(geo, mats().wire);
  m.name = 'wire';
  return m;
}

// ---------------------------------------------------------------- the run
export function createFurnitureRun(kit, opts = {}) {
  const { side = 1, z0 = -90, z1 = 90, seed = 12, meters = true, hydrants = true, poles = true, benches = true, dumps = true } = opts;
  const rnd = mulberry32(seed);
  const group = new THREE.Group();
  group.name = 'furniture-run-' + (side > 0 ? 'E' : 'W');
  const L = kit.lines;
  const add = (o) => { group.add(o); return o; };

  // parking meters: one every 6.2 m along the bays, skipping the ones a driveway would remove
  if (meters) {
    for (let z = z0 + 3; z < z1; z += 6.2) {
      if (rnd() < 0.18) continue;
      add(parkingMeter(kit, { side, z, inset: 0.5 }));
    }
  }
  // hydrants: far apart, and never on a corner
  if (hydrants) {
    for (let z = z0 + 18; z < z1; z += 62) add(fireHydrant(kit, { side, z: z + rnd() * 6, inset: 0.6 }));
  }
  // utility poles at a real utility spacing, with the wires strung between consecutive ones
  if (poles) {
    const tops = [];
    let n = 0;
    for (let z = z0 + 6; z < z1; z += 34) {
      const p = add(utilityPole(kit, { side, z, inset: 0.45, height: 10.5 + rnd() * 0.8, transformer: n % 3 === 1, seed: n + seed }));
      tops.push(p.userData.attach);
      n++;
    }
    for (let i = 0; i + 1 < tops.length; i++) {
      for (let k = 0; k < 3; k++) {
        group.add(wireBetween(tops[i][k], tops[i + 1][k], 0.85 + k * 0.06, 0.016));
      }
    }
  }
  if (benches) {
    for (let z = z0 + 26; z < z1; z += 48) add(busBench(kit, { side, z: z + rnd() * 5 }));
  }
  if (dumps) {
    for (let z = z0 + 40; z < z1; z += 55) add(dumpster(kit, { side, z: z + rnd() * 8, inset: 1.2, yaw: (rnd() - 0.5) * 0.15 }));
  }
  group.userData.count = group.children.length;
  return { group, count: group.children.length, lines: L };
}
