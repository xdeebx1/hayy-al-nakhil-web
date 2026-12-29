import * as THREE from 'three';

// Pavement life for the Nakhil street: small props that make a row of shops read as a street.
// Every prop is placed with kit.onWalk / kit.outward and faces the road, so the build can scatter
// them by z without guessing coordinates. Low triangle counts: boxes, cylinders and a few lathes.

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 'la' swaps the timber street-furniture palette for powder-coated steel and aluminium: on an American
// boulevard a timber café bench against a shopfront reads as a Cairo terrace, and worse, as a painted
// plank bolted to the wall.
const M = (style = 'cairo') => ({
  wood: style === 'la'
    ? new THREE.MeshStandardMaterial({ color: 0x9ba1a0, roughness: 0.52, metalness: 0.42 })
    : new THREE.MeshStandardMaterial({ color: 0x7a5f3f, roughness: 0.94, metalness: 0 }),
  woodDark: style === 'la'
    ? new THREE.MeshStandardMaterial({ color: 0x6d7373, roughness: 0.5, metalness: 0.5 })
    : new THREE.MeshStandardMaterial({ color: 0x5d4630, roughness: 0.95, metalness: 0 }),
  plastic: new THREE.MeshStandardMaterial({ color: 0xa7a298, roughness: 0.95, metalness: 0.0 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x777974, roughness: 0.55, metalness: 0.5 }),
  darkSteel: new THREE.MeshStandardMaterial({ color: 0x3c3f40, roughness: 0.55, metalness: 0.65 }),
  // bin bags: black polythene with a sheen. At 0x1a1c1d they read as a hole in the pavement at night.
  bag: new THREE.MeshStandardMaterial({ color: 0x4a4e50, roughness: 0.62, metalness: 0.08 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x2f3a3c, roughness: 0.08, metalness: 0.3, envMapIntensity: 1.6 }),
  white: new THREE.MeshStandardMaterial({ color: 0xa8a49a, roughness: 0.62, metalness: 0.08 }),
  red: new THREE.MeshStandardMaterial({ color: 0x7c352f, roughness: 0.65, metalness: 0.2 }),
  paper: new THREE.MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.9, metalness: 0 }),
  board: new THREE.MeshStandardMaterial({ color: 0x242a26, roughness: 0.92, metalness: 0 }),
  chalk: new THREE.MeshStandardMaterial({ color: 0xcfc9b6, roughness: 0.98, metalness: 0 }),
  stain: new THREE.MeshStandardMaterial({ color: 0x4a453c, roughness: 1, metalness: 0, transparent: true, opacity: 0.5, depthWrite: false }),
  pipe: new THREE.MeshStandardMaterial({ color: 0x6d6f6a, roughness: 0.85, metalness: 0.1 }),
});

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

export function createPropKit(kit, opts = {}) {
  const T = opts.textures || kit.textures;
  const rnd = mulberry32(opts.seed || 5);
  const group = new THREE.Group();
  group.name = 'street-props';
  const m = M(opts.style || 'cairo');

  const face = (g, side) => { g.rotation.y = -side * Math.PI / 2; return g; };
  const at = (side, z, inset) => kit.onWalk(side, z, inset);

  // --- café seating: three variants, same placement API.
  // variant 0 = two chairs + round table, 1 = four chairs + table, 2 = bench + table.
  function cafeSet(side, z, inset = 1.9, variant) {
    const g = new THREE.Group();
    g.position.copy(at(side, z, inset));
    const v = variant === undefined ? Math.floor(rnd() * 3) : variant % 3;
    const table = (x = 0, zz = 0) => {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.045, 14), m.plastic);
      top.position.set(x, 0.72, zz); top.castShadow = true; top.receiveShadow = true;
      g.add(top);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.7, 8), m.steel);
      leg.position.set(x, 0.36, zz); g.add(leg);
    };
    const chair = (dx, dz, rot) => {
      const c = new THREE.Group();
      c.position.set(dx, 0, dz);
      c.add(box(0.4, 0.04, 0.4, m.plastic, 0, 0.44, 0));
      c.add(box(0.4, 0.42, 0.04, m.plastic, 0, 0.66, -0.18));
      for (const [lx, lz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) {
        c.add(box(0.035, 0.44, 0.035, m.steel, lx, 0.22, lz));
      }
      c.rotation.y = rot;
      g.add(c);
    };
    const bench = (dx, dz, rot) => {
      const b = new THREE.Group();
      b.position.set(dx, 0, dz);
      for (const dz of [-0.13, 0, 0.13]) b.add(box(1.5, 0.05, 0.11, m.wood, 0, 0.44, dz));
      for (const y of [0.58, 0.69, 0.80]) b.add(box(1.5, 0.085, 0.04, m.wood, 0, y, -0.19));
      for (const lx of [-0.62, 0.62]) {
        b.add(box(0.05, 0.44, 0.05, m.steel, lx, 0.22, -0.15));
        b.add(box(0.05, 0.44, 0.05, m.steel, lx, 0.22, 0.15));
      }
      b.rotation.y = rot;
      g.add(b);
    };

    if (v === 0) {
      table(0, 0);
      chair(-0.62, 0, Math.PI / 2);
      chair(0.62, 0, -Math.PI / 2);
    } else if (v === 1) {
      table(0, 0);
      chair(-0.62, 0, Math.PI / 2);
      chair(0.62, 0, -Math.PI / 2);
      chair(0, -0.62, 0);
      chair(0, 0.62, Math.PI);
    } else {
      // bench against the wall side, table pulled out in front of it
      bench(0, -0.72, 0);
      table(0, 0.28);
      chair(-0.62, 0.35, Math.PI / 2);
    }
    return face(g, side);
  }

  // --- stacked crates by a shop door
  function crates(side, z, inset = 1.4) {
    const g = new THREE.Group();
    g.position.copy(at(side, z, inset));
    let y = 0;
    for (let i = 0; i < 3; i++) {
      const w = 0.52 - i * 0.03, h = 0.28;
      const c = box(w, h, 0.36, i % 2 ? m.wood : m.woodDark, (rnd() - 0.5) * 0.05, y + h / 2, (rnd() - 0.5) * 0.05);
      c.rotation.y = (rnd() - 0.5) * 0.3;
      g.add(c);
      y += h;
    }
    return face(g, side);
  }

  // --- produce stand: table, three crates, a hanging scale
  function produceStand(side, z, inset = 1.6) {
    const g = new THREE.Group();
    g.position.copy(at(side, z, inset));
    g.add(box(1.3, 0.06, 0.7, m.wood, 0, 0.74, 0));
    for (const [dx, dz] of [[-0.55, -0.28], [0.55, -0.28], [-0.55, 0.28], [0.55, 0.28]]) {
      g.add(box(0.06, 0.74, 0.06, m.woodDark, dx, 0.37, dz));
    }
    for (let i = 0; i < 3; i++) {
      g.add(box(0.36, 0.16, 0.34, i === 1 ? m.woodDark : m.wood, -0.42 + i * 0.42, 0.85, 0));
      const produce = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), i === 2 ? m.red : m.plastic);
      produce.position.set(-0.42 + i * 0.42, 0.98, 0);
      produce.scale.set(1.4, 0.8, 1);
      g.add(produce);
    }
    const arm = box(0.04, 0.9, 0.04, m.darkSteel, 0.5, 1.6, -0.25);
    g.add(arm);
    const scale = box(0.18, 0.24, 0.12, m.darkSteel, 0.5, 1.05, -0.25);
    g.add(scale);
    return face(g, side);
  }

  // --- drinks fridge cabinet outside a shop
  function fridgeCabinet(side, z, inset = 1.15) {
    const g = new THREE.Group();
    g.position.copy(at(side, z, inset));
    g.add(box(0.62, 1.85, 0.6, m.white, 0, 0.925, 0));
    g.add(box(0.5, 1.5, 0.02, m.glass, 0, 1.05, 0.31));
    g.add(box(0.62, 0.12, 0.62, m.darkSteel, 0, 1.88, 0));
    g.add(box(0.58, 0.26, 0.02, m.red, 0, 1.68, 0.305));   // brand band
    g.add(box(0.04, 0.5, 0.03, m.darkSteel, 0.24, 1.05, 0.33)); // handle
    return face(g, side);
  }

  // --- sandwich board (A-frame): a chalkboard in a timber frame, not a white panel
  function sandwichBoard(side, z, inset = 1.0) {
    const g = new THREE.Group();
    g.position.copy(at(side, z, inset));
    for (const s of [-1, 1]) {
      const leaf = new THREE.Group();
      leaf.add(box(0.52, 0.80, 0.028, m.woodDark, 0, 0.50, 0));           // timber frame
      leaf.add(box(0.44, 0.66, 0.006, m.board, 0, 0.50, s * 0.017));      // chalk face
      // a couple of chalk lines, so it reads as a board with something written on it
      for (let i = 0; i < 3; i++) {
        const l = box(0.22 + rnd() * 0.14, 0.016, 0.004, m.chalk, 0, 0.62 - i * 0.10, s * 0.022);
        leaf.add(l);
      }
      leaf.rotation.x = s * 0.20;
      g.add(leaf);
    }
    g.add(box(0.46, 0.045, 0.045, m.woodDark, 0, 0.055, 0));
    return face(g, side);
  }

  // --- bin bags at the kerb
  function binBags(side, z, inset = 0.5) {
    const g = new THREE.Group();
    g.position.copy(at(side, z, inset));
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 1), m.bag);
      b.position.set((rnd() - 0.5) * 0.5, 0.17 + rnd() * 0.04, (rnd() - 0.5) * 0.5);
      b.scale.set(1.05, 0.62 + rnd() * 0.15, 1.05);
      b.castShadow = true; b.receiveShadow = true;
      g.add(b);
    }
    return face(g, side);
  }

  // --- wall kit: AC unit on a bracket, satellite dish, utility box
  function acUnit(side, z, y = 2.7, inset = 0.35, tone = 0.5) {
    const g = new THREE.Group();
    const p = kit.onWalk(side, z, inset);
    g.position.set(p.x, y, p.z);
    // 0.55-0.7 m wide, dirty off-white, a different age each time: 0.78 m white boxes read as speakers
    const w = 0.52 + tone * 0.18, h = 0.34 + tone * 0.08, d = 0.24 + tone * 0.05;
    const caseMat = m.white.clone();
    caseMat.color = new THREE.Color(0xa8a297).multiplyScalar(0.82 + tone * 0.26);
    caseMat.roughness = 0.7 + tone * 0.2;
    g.add(box(w, h, d, caseMat, 0, 0, 0));
    const grille = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.34, h * 0.34, 0.015, 12), m.darkSteel);
    grille.rotation.x = Math.PI / 2;
    grille.position.set(0, 0, d / 2 + 0.008);
    g.add(grille);
    // two brackets, and the rust streak they leave on the wall under them
    for (const dz of [-w * 0.3, w * 0.3]) g.add(box(w * 0.42, 0.035, 0.035, m.darkSteel, 0, -h / 2 - 0.05, dz * 0.5));
    const stain = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.9, 0.5), m.stain);
    stain.rotation.y = -Math.PI / 2;
    stain.position.set(-d / 2 - 0.004, -h / 2 - 0.24, 0);
    g.add(stain);
    return face(g, side);
  }

  function satelliteDish(side, z, y = 3.1, inset = 0.3) {
    const g = new THREE.Group();
    const p = kit.onWalk(side, z, inset);
    g.position.set(p.x, y, p.z);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 8, 0, Math.PI * 2, 0, Math.PI / 3), m.white);
    dish.rotation.x = Math.PI * 0.62;
    g.add(dish);
    g.add(box(0.05, 0.4, 0.05, m.darkSteel, 0, -0.25, 0));
    return face(g, side);
  }

  function utilityBox(side, z, y = 1.45, inset = 0.28) {
    const g = new THREE.Group();
    const p = kit.onWalk(side, z, inset);
    g.position.set(p.x, y, p.z);
    g.add(box(0.36, 0.6, 0.18, m.steel, 0, 0, 0));
    g.add(box(0.3, 0.04, 0.02, m.darkSteel, 0, 0.2, 0.1));
    return face(g, side);
  }

  // --- downpipe: an honest one, running from the pavement to just under the sign line
  function downpipe(side, z, top = 3.05) {
    const g = new THREE.Group();
    const p = kit.onWalk(side, z, 0.07);
    const h = top - 0.17;
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, h, 8), m.pipe);
    pipe.position.set(p.x, 0.17 + h / 2, p.z);
    pipe.castShadow = true; pipe.receiveShadow = true;
    g.add(pipe);
    for (const y of [0.75, 1.75, 2.75]) {
      const br = box(0.10, 0.04, 0.10, m.darkSteel, 0, y, 0);
      br.position.set(p.x + (p.x > 0 ? 0.02 : -0.02), y, p.z);
      g.add(br);
    }
    // the shoe at the bottom, kicking the water onto the pavement
    const shoe = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.22, 8), m.pipe);
    shoe.position.set(p.x, 0.28, p.z);
    shoe.rotation.z = (p.x > 0 ? -1 : 1) * 0.5;
    g.add(shoe);
    return g;
  }

  // --- kerbside hydrant
  function hydrant(side, z, inset = 0.45) {
    const g = new THREE.Group();
    g.position.copy(at(side, z, inset));
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.62, 10), m.red);
    body.position.y = 0.31; body.castShadow = true;
    g.add(body);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.12, 10), m.red);
    cap.position.y = 0.66; g.add(cap);
    for (const s of [-1, 1]) {
      const n = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 8), m.red);
      n.rotation.z = Math.PI / 2; n.position.set(s * 0.14, 0.44, 0);
      g.add(n);
    }
    return face(g, side);
  }

  // --- scatter a believable spread along both sidewalks
  function scatter({ z0 = -90, z1 = 90, seed = 7 } = {}) {
    const r = mulberry32(seed);
    const made = [];
    let cafeN = 0;
    const lampZs = (kit.lines && kit.lines.lampZs) || [];
    const nearLamp = (z) => lampZs.some((lz) => Math.abs(lz - z) < 1.4);
    for (const side of [-1, 1]) {
      for (let z = z0; z < z1; z += 7 + r() * 6) {
        if (nearLamp(z)) continue;      // nothing is stacked against a lamp post base
        const roll = r();
        let g = null;
        if (roll < 0.18) { cafeN = (cafeN + 1) % 3; g = cafeSet(side, z, 1.7 + r() * 0.6, cafeN); }
        else if (roll < 0.34) g = crates(side, z, 1.2 + r() * 0.4);
        else if (roll < 0.44) g = produceStand(side, z, 1.5);
        else if (roll < 0.54) g = fridgeCabinet(side, z, 1.1);
        else if (roll < 0.64) g = sandwichBoard(side, z, 0.95);
        else if (roll < 0.76) g = binBags(side, z, 0.75 + r() * 0.35);
        else if (roll < 0.86) g = hydrant(side, z, 0.4);
        if (g) { group.add(g); made.push(g); }

      }
    }
    return made;
  }

  // Wall clutter is placed from the shopfront's own unit boundaries, not scattered at random: a
  // downpipe stands at a joint between two units, a meter box beside a door, a unit above the door.
  function wallClutter(strips) {
    const made = [];
    for (const strip of strips || []) {
      const units = strip.userData && strip.userData.units;
      if (!units) continue;
      const side = strip.userData.side || 1;
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (i % 2 === 1) made.push(downpipe(side, u.z0 + 0.07, Math.min(3.05, u.signY - 0.55)));
        const rr = mulberry32((i * 2654435761 + (side > 0 ? 7 : 19)) >>> 0);
        if (rr() < 0.34) made.push(utilityBox(side, u.doorZ + (rr() > 0.5 ? 0.85 : -0.85), 1.32, 0.11));
        if (rr() < 0.10) made.push(acUnit(side, u.cz + (rr() - 0.5) * 0.8, Math.min(2.3 + rr() * 0.5, u.signY - 0.62), 0.16, rr()));   // above the door, where they go
        if (rr() < 0.07) made.push(satelliteDish(side, u.cz + (rr() - 0.5) * 0.9, Math.min(2.62, u.signY - 0.5), 0.09));
      }
    }
    for (const g of made) group.add(g);
    return made;
  }

  return { group, cafeSet, crates, produceStand, fridgeCabinet, sandwichBoard, binBags, acUnit, satelliteDish, utilityBox, hydrant, downpipe, wallClutter, scatter };
}
