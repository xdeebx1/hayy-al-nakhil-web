import * as THREE from 'three';

// Date palm (Phoenix dactylifera). Two LODs, alpha-tested frond cards, one tapered trunk.
// Frond arc is baked into the card geometry: the ribbon rises from the crown, arches over and
// droops at the tip, so no frond leaves the crown already pointing down.
//
//   const palms = createPalmRow(kit, { seed: 4, spacing: 11 });
//   palm.userData.setLOD(camera.position.distanceTo(palm.position));

export function loadPalmTextures(basePath = 'textures/') {
  const loader = new THREE.TextureLoader();
  const load = (f, srgb = true) => {
    const t = loader.load(basePath + f);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const frond = load('palm_frond_1024.png');
  frond.wrapS = frond.wrapT = THREE.ClampToEdgeWrapping;
  const trunk = load('palm_trunk_1024.png');
  trunk.wrapS = trunk.wrapT = THREE.RepeatWrapping;
  trunk.repeat.set(2, 2.4);
  return { frond, trunk };
}

function bezier(P, t) {
  const mt = 1 - t;
  const a = mt * mt * mt, b = 3 * mt * mt * t, c = 3 * mt * t * t, d = t * t * t;
  return [
    a * P[0][0] + b * P[1][0] + c * P[2][0] + d * P[3][0],
    a * P[0][1] + b * P[1][1] + c * P[2][1] + d * P[3][1],
  ];
}

// A frond card: ribbon along a cubic arc, width tapering to the tip, rachis down the middle.
export function frondGeometry(L = 3.4, W = 1.15, segs = 22, uvRow = 0, shape = 'arc') {
  // 'arc' rises then droops (live fronds); 'drop' hangs from the crown with a slow curve (dead fronds)
  const P = shape === 'drop'
    ? [[0, 0], [0.22 * L, 0.10 * L], [0.66 * L, 0.02 * L], [L, -0.62 * L]]
    : [[0, 0], [0.30 * L, 0.52 * L], [0.72 * L, 0.40 * L], [L, -0.26 * L]];
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = bezier(P, t);
    const p2 = bezier(P, Math.min(1, t + 0.01));
    const dx = p2[0] - p[0], dy = p2[1] - p[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const w = W * Math.pow(Math.sin(Math.PI * (0.06 + 0.94 * t)), 0.55) * (1 - 0.12 * t);
    pos.push(p[0] + nx * w / 2, p[1] + ny * w / 2, 0);
    pos.push(p[0] - nx * w / 2, p[1] - ny * w / 2, 0);
    uv.push(t, uvRow + 0.005);
    uv.push(t, uvRow + 0.495);
    if (i < segs) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildCrown(mats, rnd, { fronds = 16, dead = 4, segs = 22, scale = 1, len = 3.2, wid = 1.35, spread = 1.0 } = {}) {
  const crown = new THREE.Group();
  const base = rnd() * Math.PI * 2;
  for (let i = 0; i < fronds; i++) {
    const az = base + (i / fronds) * Math.PI * 2 + (rnd() - 0.5) * 0.28;
    const tier = i % 3;                       // three rings: upper, middle, lower
    const pitch = (tier === 0 ? 0.52 + rnd() * 0.16 : tier === 1 ? 0.24 + rnd() * 0.14 : -0.06 + rnd() * 0.12) * spread;
    const L = (len + rnd() * 0.9) * scale;
    const W = (wid + rnd() * 0.32) * scale;
    const geo = frondGeometry(L, W, segs, 0.0);
    // roll the card around its own long axis so neighbouring fronds are not coplanar
    geo.rotateX((rnd() - 0.5) * 1.1);
    const g = new THREE.Mesh(geo, mats.green);
    g.rotation.set(0, az, pitch);
    g.castShadow = true;
    crown.add(g);
  }
  // crown core: fills the gap where the cards converge
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), mats.boot);
  core.position.y = -0.05;
  crown.add(core);

  // young spear leaves standing up out of the crown
  for (let i = 0; i < 3; i++) {
    const az = base + (i / 3) * Math.PI * 2 + rnd() * 0.6;
    const gs = frondGeometry((1.7 + rnd() * 0.6) * scale, 0.7 * scale, Math.max(10, segs - 6), 0.0);
    gs.rotateX((rnd() - 0.5) * 1.0);
    const g = new THREE.Mesh(gs, mats.green);
    g.rotation.set(0, az, 0.95 + rnd() * 0.25);
    crown.add(g);
  }
  for (let i = 0; i < dead; i++) {
    const az = base + (i / dead) * Math.PI * 2 + rnd() * 0.5;
    const L = (1.9 + rnd() * 0.7) * scale;
    const gd = frondGeometry(L, 0.75 * scale, Math.max(8, segs - 4), 0.5, 'drop');
    gd.rotateX((rnd() - 0.5) * 0.9);
    const g = new THREE.Mesh(gd, mats.dry);
    g.rotation.set(0, az, -0.55 - rnd() * 0.3);
    crown.add(g);
  }
  return crown;
}

export function createPalm(opts = {}) {
  const {
    textures,                 // { frond, trunk } from loadPalmTextures
    seed = 1,
    height = 6.4,
    lean,
    variant = 0,             // 0 = dense, upright crown; 1 = fewer, longer fronds, leaning
  } = opts;
  // variant 2 is the Los Angeles street palm (Washingtonia): a tall bare column with a small crown
  // and a thatch skirt of dead fronds, which is the silhouette that reads as LA at a glance
  const V = variant === 2
    ? { fronds: 15, dead: 8, len: 2.15, wid: 1.05, spread: 0.62, trunkTop: 0.25, trunkBase: 0.30, leanDef: 0.015, far: 5 }
    : variant === 1
    ? { fronds: 15, dead: 5, len: 4.2, wid: 1.18, spread: 1.05, trunkTop: 0.175, trunkBase: 0.30, leanDef: 0.10, far: 5 }
    : { fronds: 18, dead: 4, len: 3.2, wid: 1.35, spread: 1.00, trunkTop: 0.19, trunkBase: 0.33, leanDef: 0.035, far: 7 };
  const leanAmt = lean === undefined ? V.leanDef : lean;
  const rnd = mulberry32(seed);
  const root = new THREE.Group();
  root.name = variant === 2 ? 'fan-palm' : 'date-palm';

  const frondMap = textures ? textures.frond : null;
  const trunkMap = textures ? textures.trunk : null;
  const green = new THREE.MeshStandardMaterial({
    map: frondMap, color: 0xffffff, roughness: 0.86, metalness: 0,
    alphaTest: 0.42, side: THREE.DoubleSide, transparent: false,
  });
  const dry = new THREE.MeshStandardMaterial({
    map: frondMap, color: 0x9a8158, roughness: 0.95, metalness: 0,
    alphaTest: 0.42, side: THREE.DoubleSide, transparent: false,
  });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x322a20, roughness: 1.0, metalness: 0 });
  const trunkMat = new THREE.MeshStandardMaterial({
    map: trunkMap, color: variant === 2 ? 0xb6ad9c : 0x9d8a70, roughness: 0.95, metalness: 0,
  });

  const near = new THREE.Group();
  const far = new THREE.Group();
  root.add(near, far);

  const trunkGeo = new THREE.CylinderGeometry(V.trunkTop, V.trunkBase, height, variant === 2 ? 14 : 10, variant === 2 ? 6 : 1);
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = height / 2;
  trunk.castShadow = true; trunk.receiveShadow = true;
  near.add(trunk);

  // root flare: the trunk widens into the ground, which is most of what makes a palm column read as
  // planted rather than as a pole stuck in the pavement
  const flare = new THREE.Mesh(new THREE.CylinderGeometry(V.trunkBase * 1.02, V.trunkBase * 1.42, height * 0.05, 12, 1), trunkMat);
  flare.position.y = height * 0.025;
  flare.castShadow = true; flare.receiveShadow = true;
  near.add(flare);

  // crown boot: the skirt of old frond bases right under the crown
  const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.185, 0.34, 8, 1), bootMat);
  boot.position.y = height - 0.30;
  boot.castShadow = true;
  near.add(boot);

  const crownNear = buildCrown({ green, dry, boot: bootMat }, rnd, { fronds: V.fronds, dead: V.dead, segs: 22, len: V.len, wid: V.wid, spread: V.spread });
  crownNear.position.y = height + 0.05;
  near.add(crownNear);

  // far LOD: same silhouette, fewer cards
  const trunkFar = new THREE.Mesh(new THREE.CylinderGeometry(V.trunkTop * 0.95, V.trunkBase * 0.88, height, 7, 1), trunkMat);
  trunkFar.position.y = height / 2;
  far.add(trunkFar);
  const crownFar = buildCrown({ green, dry, boot: bootMat }, rnd, { fronds: V.far, dead: 2, segs: 5, len: V.len, wid: V.wid, spread: V.spread });
  crownFar.position.y = height + 0.05;
  far.add(crownFar);
  far.visible = false;

  root.rotation.z = (rnd() - 0.5) * 2 * leanAmt;
  root.rotation.x = (rnd() - 0.5) * leanAmt;

  root.userData.setLOD = (dist) => {
    const nearOn = dist < 42;
    near.visible = nearOn;
    far.visible = !nearOn;
  };
  root.userData.triangles = () => {
    let n = 0;
    root.traverse((o) => {
      if (o.isMesh && o.parent.visible) {
        const g = o.geometry;
        n += (g.index ? g.index.count / 3 : g.attributes.position.count / 3);
      }
    });
    return Math.round(n);
  };
  return root;
}

// Place palms along a pavement with the kit's own API.
// A palm in a continuous slab reads as pasted on. Real ones sit in a cut-out: a square of soil with a
// concrete ring round it, which is the detail that plants the tree in the ground.
// A tree well is an opening in the paving, not a frame lying on top of it. The pavement is a single
// plane, so the opening is faked the way games do it: soil just above the surface, a flush frame whose
// inner edge drops into the pit, and a shadow ring inside the frame. At eye height it reads as a hole;
// at a grazing angle the frame's own lip and the shadow do the work.
export function treeWell(size = 1.4, ring = 0.14) {
  const g = new THREE.Group();
  g.name = 'tree-well';
  const soil = new THREE.MeshStandardMaterial({ color: 0x3f3428, roughness: 1.0, metalness: 0 });
  const kerb = new THREE.MeshStandardMaterial({ color: 0xa9a29a, roughness: 0.95, metalness: 0 });

  const inner = size / 2 - ring;

  // the soil, with a gradient that darkens toward the pit walls so the surface does not read as a disc
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g2 = c.getContext('2d');
  const grd = g2.createRadialGradient(32, 32, 4, 32, 32, 32);
  grd.addColorStop(0, '#4b3f31');
  grd.addColorStop(0.7, '#3a3025');
  grd.addColorStop(1, '#241d16');
  g2.fillStyle = grd; g2.fillRect(0, 0, 64, 64);
  const soilTex = new THREE.CanvasTexture(c);
  soilTex.colorSpace = THREE.SRGBColorSpace;
  const dirt = new THREE.Mesh(new THREE.CircleGeometry(inner + 0.004, 28), new THREE.MeshStandardMaterial({ map: soilTex, roughness: 1, metalness: 0 }));
  dirt.rotation.x = -Math.PI / 2;
  dirt.position.y = 0.002;
  dirt.receiveShadow = true;
  g.add(dirt);

  // the shadow the frame casts into the pit, which is what sells the depth
  const shadow = new THREE.Mesh(new THREE.RingGeometry(inner - 0.09, inner + 0.006, 28),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;
  g.add(shadow);

  // the frame: flush with the slabs, dropping away into the pit on its inner face
  const half = size / 2 - ring / 2;
  for (let i = 0; i < 4; i++) {
    const horiz = i < 2;
    const b = new THREE.Mesh(new THREE.BoxGeometry(horiz ? size : ring, 0.075, horiz ? ring : size), kerb);
    b.position.set(horiz ? 0 : (i === 2 ? -half : half), -0.033, horiz ? (i === 0 ? -half : half) : 0);
    b.castShadow = false; b.receiveShadow = true;
    g.add(b);
  }
  return g;
}

export function createPalmRow(kit, opts = {}) {
  const { side = 1, z0 = -100, z1 = 100, spacing = 11, inset = 1.45, seed = 4, textures, variants = [0, 1], wells = true } = opts;
  const rnd = mulberry32(seed);
  const group = new THREE.Group();
  group.name = 'palm-row';
  let n = 0;
  for (let z = z0 + spacing * 0.5; z < z1; z += spacing) {
    const p = kit.onWalk(side, z, inset);
    const variant = variants[n++ % variants.length];
    const h = variant === 2 ? 13.5 + rnd() * 6.0
      : variant === 1 ? 7.4 + rnd() * 1.6 : 5.6 + rnd() * 2.2;
    const palm = createPalm({ textures, seed: (rnd() * 1e6) | 0, height: h, variant });
    palm.position.copy(p);
    group.add(palm);
    if (wells) {
      const w = treeWell();
      w.position.set(p.x, p.y, p.z);
      group.add(w);
    }
  }
  return group;
}
