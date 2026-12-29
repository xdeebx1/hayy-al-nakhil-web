import * as THREE from 'three';

// Repeatable shopfront trim for the Nakhil street.
// Variation over repetition: facade material, parapet height, window proportions, door width,
// frontage type (glass / rolling shutter / steel grille / closed), awning type (fabric / metal /
// none) and paint colour all change per unit. The plinth runs back under the building line so the
// sidewalk/building seam is buried.

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A shuffle bag draws from a list without replacement, so a value cannot come back until the rest
// of the list has been used. With a plain pick() the same green tile front came back at a regular
// interval down the pavement, which the eye reads as a pattern before it reads any of the detail.
function bag(items, rnd) {
  let pool = [];
  let last = null;
  return function () {
    if (!pool.length) {
      pool = items.slice();
      for (let i = pool.length - 1; i > 0; i--) {
        const j = (rnd() * (i + 1)) | 0;
        const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
      }
      if (pool.length > 1 && pool[pool.length - 1] === last) {
        const t = pool[pool.length - 1]; pool[pool.length - 1] = pool[0]; pool[0] = t;
      }
    }
    last = pool.pop();
    return last;
  };
}

// muted, chalky shopfront paints: dusty terracotta, faded green, cream, mustard, off-white, dark grey
const PAINTS = ['#8a6a52', '#6d7168', '#c3b79c', '#9a8a5e', '#d3cdbf', '#4c4e50', '#7c5b4e', '#6f7a72', '#b3a58c'];
const CANVAS = ['#9c8b74', '#7c8b7a', '#a8877a', '#bdb4a0', '#6d7570'];
// shop awning dyes: the most saturated thing on the street, and striped more often than not
const AWNING_DYES = ['#b03a2e', '#1f6f4a', '#1d4f8c', '#c46a1e', '#7d2f3f', '#2a6f7a', '#b8891c', '#a63d5b'];

function sagGeometry(w, proj, sag, segments = 14) {
  const g = new THREE.PlaneGeometry(w, proj, segments, 2);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const u = (x + w / 2) / w;
    const across = 1 - Math.abs(z) / (proj / 2) * 0.35;
    pos.setY(i, -sag * Math.sin(Math.PI * u) * across);
  }
  g.computeVertexNormals();
  return g;
}


// ---- awnings -----------------------------------------------------------------------------------
// A shop awning is a steel frame with a cloth thrown over it. The cloth sags between its arms, it
// hangs a valance off the leading edge, and the valance is scalloped or torn depending on how long it
// has been there. Everything here is built once and instanced: three cloth variants and one frame, so
// a street of forty awnings is four draw calls, not two hundred.
function mergeGeos(geos) {
  let vc = 0, ic = 0;
  for (const g of geos) { vc += g.attributes.position.count; ic += g.index ? g.index.count : 0; }
  const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), uv = new Float32Array(vc * 2), idx = new Uint32Array(ic);
  let vo = 0, io = 0;
  for (const g of geos) {
    const p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv;
    pos.set(p.array, vo * 3);
    if (n) nor.set(n.array, vo * 3);
    if (t) uv.set(t.array, vo * 2);
    if (g.index) { const gi = g.index.array; for (let k = 0; k < gi.length; k++) idx[io + k] = gi[k] + vo; io += gi.length; }
    vo += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

/** Cloth: local +X is out from the wall, Z runs along the street, and the pitch is baked in so an
 *  instance only needs a position, a yaw and a width. */
function awningFabric(proj, w, sag, scallops, torn, bands = 0) {
  const nx = 8, nz = 22, pitch = 0.19;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= nx; i++) {
    const u = i / nx, x = proj * u;
    for (let j = 0; j <= nz; j++) {
      const v = j / nz, z = -w / 2 + w * v;
      const droop = -sag * Math.sin(Math.PI * v) * (1 - 0.38 * u);
      pos.push(x, -pitch * x + droop, z);
      uv.push((x / 0.8), (v * w) / 0.8);
    }
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const a = i * (nz + 1) + j, b = a + 1, c = a + nz + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const hgt = 0.24, base = pos.length / 3;
  for (let j = 0; j <= nz; j++) {
    const v = j / nz, z = -w / 2 + w * v;
    const top = -pitch * proj - sag * Math.sin(Math.PI * v) * 0.75;
    const bot = top - hgt + (0.5 + 0.5 * Math.cos(v * Math.PI * 2 * scallops)) * hgt * 0.8;
    pos.push(proj, top, z); uv.push((v * w) / 0.8, 1);
    pos.push(proj, bot, z); uv.push((v * w) / 0.8, 0.55);
  }
  for (let j = 0; j < nz; j++) {
    if (torn && (j === 9 || j === 10)) continue;                 // one tear, one strip hanging off
    const a = base + j * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (bands > 0) {
    // stripes running out from the wall, as a vertex colour the per-instance dye multiplies: the
    // common case on an Egyptian street is a striped awning, not a plain one
    const col = new Float32Array((pos.length / 3) * 3);
    for (let i = 0; i < pos.length / 3; i++) {
      const v = (pos[i * 3 + 2] + w / 2) / w;
      const k = (Math.floor(v * bands) % 2) ? 0.34 : 1.0;
      col[i * 3] = k; col[i * 3 + 1] = k; col[i * 3 + 2] = k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Frame: two arms on the pitch, a diagonal stay each, a front bar and two wall plates. */
function awningFrame(proj, w) {
  const pitch = 0.19, t = 0.035, parts = [];
  const arm = (z) => {
    const g = new THREE.BoxGeometry(Math.hypot(proj, pitch * proj), t, t);
    g.rotateZ(-Math.atan2(pitch * proj, proj));
    g.translate(proj / 2, (-pitch * proj) / 2, z);
    parts.push(g);
    const st = new THREE.BoxGeometry(Math.hypot(proj * 0.62, 0.42), t * 0.8, t * 0.8);
    st.rotateZ(-Math.atan2(-0.42 - -pitch * proj * 0.62, proj * 0.62));
    st.translate(proj * 0.31, -0.21 - (pitch * proj) / 4, z);
    parts.push(st);
    const pl = new THREE.BoxGeometry(0.03, 0.46, 0.07);
    pl.translate(0.015, -0.23, z);
    parts.push(pl);
  };
  arm(-w / 2 + 0.1); arm(w / 2 - 0.1);
  const bar = new THREE.BoxGeometry(t, t, w);
  bar.translate(proj, -pitch * proj, 0);
  parts.push(bar);
  return mergeGeos(parts);
}

export function createShopfrontStrip(kit, opts = {}) {
  const {
    side = 1,
    z0 = -100, z1 = 100,
    spacing = 4.6,
    faceInset = 0,        // 0 = plinth face flush with the sidewalk outer edge
    plinthDepth = 1.7,    // runs back under the building line
    seed = 11,
    style = 'la',          // 'la' = plate glass + signage band; 'cairo' = shutters, grilles, awnings
    textures,
    signTextures = null,
  } = opts;

  const T = textures || kit.textures;
  const L = kit.lines;
  const rnd = mulberry32(seed);
  const pick = (arr) => arr[(rnd() * arr.length) | 0];
  // one bag per strip, so no two neighbours share a wall, a paint, a frontage or a trim scheme
  const nextKind = bag(['plaster', 'plaster', 'concrete', 'stone', 'tiles', 'plaster', 'stone', 'concrete', 'tiles'], rnd);
  const nextPaint = bag(PAINTS, rnd);
  // LA storefronts are mostly plate glass; a security grille is the exception, not the rule
  const nextFront = style === 'la'
    ? bag(['glass', 'glass', 'glass', 'glass', 'glass', 'glass', 'glass', 'glass', 'glass', 'glass', 'glass', 'glass', 'grille', 'shutter'], rnd)
    : bag(['glass', 'glass', 'glass', 'grille', 'shutter', 'closed', 'glass', 'grille'], rnd);
  // an American storefront's trims and capping boards are painted steel, aluminium or stone; a timber
  // capping board under the glass is a fence bolted to the wall
  const nextTrim = style === 'la'
    ? bag(['painted', 'metal', 'painted', 'metal', 'painted'], rnd)
    : bag(['timber', 'painted', 'metal', 'timber', 'painted'], rnd);
  const nextRiser = bag(['boards', 'tile', 'plaster', 'boards', 'timber', 'metal'], rnd);
  // an American storefront base is stucco, tile or stone; a dark timber plank band under the glass
  // reads as a fence bolted to the wall
  const nextRiserLA = bag(['plaster', 'tile', 'plaster', 'metal', 'plaster', 'tile'], rnd);
  const group = new THREE.Group();
  group.name = 'shopfront-strip-' + (side > 0 ? 'E' : 'W');

  const faceX = side * (L.walkOuterX + faceInset);
  const backX = side * (L.walkOuterX + faceInset + plinthDepth);
  const dir = -side;                       // toward the street

  // Plinth and lower wall: ceramic tile at a 20 cm module, drawn once on a canvas. It is its own
  // material, not a tint of the plaster above it, which is how an Egyptian ground floor is actually
  // built: tile up to about a metre, plaster over the top of it.
  const plinthTex = (() => {
    const N = 4, px = 128, c = document.createElement('canvas');
    c.width = c.height = N * px;
    const g = c.getContext('2d');
    g.fillStyle = '#6e6a61'; g.fillRect(0, 0, c.width, c.height);   // grout
    let s2 = 7;
    const r2 = () => { s2 = (s2 * 16807) % 2147483647; return s2 / 2147483647; };
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const v = 0.86 + r2() * 0.22;
      const r = Math.round(176 * v), gg = Math.round(170 * v), b = Math.round(158 * v);
      g.fillStyle = `rgb(${r},${gg},${b})`;
      g.fillRect(i * px + 3, j * px + 3, px - 6, px - 6);
      // a faint glaze sheen across the top of each tile
      const grd = g.createLinearGradient(0, j * px, 0, j * px + px);
      grd.addColorStop(0, 'rgba(255,255,255,0.10)');
      grd.addColorStop(0.5, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.fillRect(i * px + 3, j * px + 3, px - 6, px - 6);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  })();
  const plinthMat = new THREE.MeshStandardMaterial({ map: plinthTex, color: 0xb6b0a4, roughness: 0.72, metalness: 0.03 });
  // sills, copings and threshold steps are plain dressed stone, not tile: the tile texture stretched
  // over a 0.24 m sill reads as a smooth slab, which is worse than no texture at all
  const stoneMat = new THREE.MeshStandardMaterial({ map: T.stone.map || T.stone, color: 0x8f8a80, roughness: 0.95, metalness: 0 });
  const copingMat = new THREE.MeshStandardMaterial({ map: T.stone.map || T.stone, color: 0x7d776c, roughness: 0.97, metalness: 0 });
  const shutterMat = new THREE.MeshStandardMaterial({ map: T.shutter, color: 0xb9b6ae, roughness: 0.72, metalness: 0.35 });
  // Shop glass is a dielectric, not a tinted sheet. MeshStandardMaterial with metalness 0 and a low
  // roughness carries the Fresnel term for free: the environment is reflected weakly head-on and
  // strongly at the grazing angle you actually walk past a front at, and the interior shows through
  // where the angle is steep. The tint is near-neutral and dark; the reflection and the interior are
  // what the eye should read, not the colour of the glass.
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x2f3436, roughness: 0.04, metalness: 0.0, envMapIntensity: 2.6,
    transparent: true, opacity: 0.42, depthWrite: false,
  });

  const grilleMat = new THREE.MeshStandardMaterial({ color: 0x3b3e3f, roughness: 0.55, metalness: 0.75 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x4a4c4c, roughness: 0.5, metalness: 0.7 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.95, metalness: 0 });
  const grimeMat = new THREE.MeshBasicMaterial({ map: T.grime, transparent: true, depthWrite: false, opacity: 0.85 });

  const facadeMats = {
    plaster: (c) => new THREE.MeshStandardMaterial({ map: T.plaster, color: c, roughness: 0.94, metalness: 0 }),
    concrete: () => new THREE.MeshStandardMaterial({ map: T.concrete.map, normalMap: T.concrete.normalMap, color: 0xa39d92, roughness: 0.95, metalness: 0 }),
    stone: () => new THREE.MeshStandardMaterial({ map: T.stone, color: 0xb3a695, roughness: 0.96, metalness: 0 }),
    tiles: (c) => new THREE.MeshStandardMaterial({ map: T.tilesNeutral, color: c, roughness: 0.62, metalness: 0.03 }),
  };
  const signs = [];
  const signHousingMat = new THREE.MeshStandardMaterial({ color: 0x3f3a33, roughness: 0.88, metalness: 0.05 });
  const interiors = [];
  const interiorLights = [];

  // Light spill: a soft warm pool on the paving in front of every lit shop. Cheap (one shared
  // material, additive, no extra lights) and it is what makes the ground floor read as open.
  const spillTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g2 = c.getContext('2d');
    const grd = g2.createRadialGradient(64, 64, 4, 64, 64, 62);
    grd.addColorStop(0, 'rgba(255,214,164,1)');
    grd.addColorStop(0.45, 'rgba(255,198,140,0.45)');
    grd.addColorStop(1, 'rgba(255,190,130,0)');
    g2.fillStyle = grd; g2.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const spillMat = new THREE.MeshBasicMaterial({
    map: spillTex, transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending, color: 0xffffff,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  });
  let unitIndex = 0;

  // stall risers and their capping boards, collected per finish and flushed into instanced meshes
  const riserParts = { boards: [], tile: [], plaster: [], timber: [], metal: [] };
  const capParts = { timber: [], painted: [], metal: [] };
  const frameParts = [];
  const shishParts = [];
  const shutterParts = [];
  // straight vertical bars are by far the commonest; the decorative patterns are the exception, or the
  // street reads as a catalogue of grilles rather than as a street
  const nextShish = bag(['bars', 'bars', 'mesh', 'bars', 'slats', 'bars', 'bars', 'mesh', 'bars', 'bars', 'lattice', 'bars', 'circle', 'bars'], rnd);
  const grilleCol = new THREE.Color('#2c2e2d');
  const shutterCol = new THREE.Color('#8d8a82');
  const metalCol = new THREE.Color('#5c5f60');
  // every awning on a run mounts at the same height, just under the sign line: a row that steps up
  // and down reads as a mistake, not as variation
  const AWNING_Y = 3.02;
  const awningList = [];       // collected here, instanced after the run
  const unitInfo = [];          // boundaries, door and sign height, so props can mount things where they belong
  let z = z0;
  while (z < z1) {
    const w = spacing * (0.82 + rnd() * 0.42);
    const cz = z + w / 2;
    if (cz > z1) break;
    const unit = new THREE.Group();
    const info = { z0: z, z1: z + w, cz, doorZ: cz, signY: 3.4 };
    unitInfo.push(info);

    const kind = nextKind();
    const paint = new THREE.Color(nextPaint());
    const facadeMat = facadeMats[kind](paint);
    // trim is not always timber: painted to match the wall, dark timber, or galvanised metal
    const trimScheme = nextTrim();
    const trimMat = trimScheme === 'timber'
      ? new THREE.MeshStandardMaterial({ color: new THREE.Color(pick(['#4a3a2c', '#5a4632', '#3f3328', '#6b5a44'])), roughness: 0.9, metalness: 0 })
      : trimScheme === 'metal'
        ? new THREE.MeshStandardMaterial({ color: 0x4a4c4c, roughness: 0.55, metalness: 0.5 })
        : style === 'la'
          // painted trim on an LA shopfront is cream or grey aluminium, never a darker wash of the wall:
          // a warm brown band under the glass reads as a timber plank bolted to the wall
          ? new THREE.MeshStandardMaterial({ color: new THREE.Color(pick(['#e4dfd2', '#d2ccbe', '#bcb7aa', '#918e86'])), roughness: 0.62, metalness: 0.08 })
          : new THREE.MeshStandardMaterial({ color: paint.clone().multiplyScalar(0.74).lerp(new THREE.Color('#d8d2c4'), 0.22), roughness: 0.9, metalness: 0 });

    // plinth: face flush with the sidewalk edge, running back under the building line
    const plinthGeo = new THREE.BoxGeometry(plinthDepth, 0.4, w);
    {
      // 0.8 m of texture across four tiles, so one tile is 20 cm on the face that matters
      const uv = plinthGeo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 0.8), uv.getY(i) * 0.5);
      uv.needsUpdate = true;
    }
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.set((faceX + backX) / 2, 0.2, cz);
    plinth.castShadow = true; plinth.receiveShadow = true;
    unit.add(plinth);

    // grime on the plinth, not the facade
    const grime = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.98, 0.4), grimeMat);
    grime.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    grime.position.set(faceX + dir * 0.005, 0.2, cz);
    unit.add(grime);

    // parapet height varies 0.3-1.2 m per unit
    const wallH = 3.35 + 0.3 + rnd() * 0.9;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.2, wallH, w), facadeMat);
    wall.position.set(faceX + side * 0.1, 0.4 + wallH / 2, cz);
    wall.castShadow = true; wall.receiveShadow = true;
    unit.add(wall);

    // coping / cornice on top, proud of the wall
    const coping = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, w), copingMat);
    coping.position.set(faceX + side * 0.08, 0.4 + wallH + 0.06, cz);
    coping.castShadow = true;
    unit.add(coping);

    // ---- door
    const doorW = 0.95 + rnd() * 0.4;
    const doorH = 2.05 + rnd() * 0.25;
    const doorZ = cz + (rnd() - 0.5) * w * 0.4;
    info.doorZ = doorZ;
    // A doorway is an opening, not a black rectangle: either a closed door or a room behind it.
    const roomMat = new THREE.MeshStandardMaterial({ color: 0x2b2825, roughness: 0.96, metalness: 0 });
    const doorClosed = rnd() < 0.55;
    if (doorClosed) {
      const leafMat = rnd() < 0.5
        ? new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 0.86, metalness: 0.05 })
        : new THREE.MeshStandardMaterial({ color: 0x3f4548, roughness: 0.6, metalness: 0.35 });
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.06, doorH - 0.04, doorW - 0.06), leafMat);
      leaf.position.set(faceX + dir * 0.02, 0.4 + doorH / 2, doorZ);
      leaf.castShadow = true;
      unit.add(leaf);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), metalMat);
      knob.position.set(faceX + dir * 0.06, 0.4 + doorH * 0.48, doorZ + doorW * 0.32);
      unit.add(knob);
    } else {
      // an open shop: 1.4 m of room behind the opening, floor and ceiling included
      const roomD = 1.4;
      const backW = new THREE.Mesh(new THREE.PlaneGeometry(doorW, doorH), roomMat);
      backW.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      backW.position.set(faceX - dir * roomD, 0.4 + doorH / 2, doorZ);
      unit.add(backW);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(roomD, doorW), roomMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.set(faceX - dir * roomD / 2, 0.4 + 0.005, doorZ);
      unit.add(floor);
      const ceil = floor.clone(); ceil.rotation.x = Math.PI / 2; ceil.position.y = 0.4 + doorH - 0.01; unit.add(ceil);
      for (const dz of [-doorW / 2, doorW / 2]) {
        const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(roomD, doorH), roomMat);
        sideWall.rotation.y = 0;
        sideWall.position.set(faceX - dir * roomD / 2, 0.4 + doorH / 2, doorZ + dz);
        unit.add(sideWall);
      }
      // one dim lamp inside, so the room reads as a room and not as a void
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(doorW * 0.5, 0.18),
        new THREE.MeshStandardMaterial({ color: 0x6b5b46, emissive: new THREE.Color('#ffd9a0'), emissiveIntensity: 0.35, roughness: 1 }));
      glow.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      glow.position.set(faceX - dir * (roomD - 0.02), 0.4 + doorH * 0.72, doorZ);
      unit.add(glow);
    }
    for (const [dz, h, y, isLintel] of [
      [doorW / 2 + 0.045, doorH + 0.1, 0.4 + doorH / 2, false],
      [-doorW / 2 - 0.045, doorH + 0.1, 0.4 + doorH / 2, false],
      [0, 0.12, 0.4 + doorH + 0.06, true]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.09, isLintel ? 0.12 : h, isLintel ? doorW + 0.2 : 0.09), trimMat);
      bar.position.set(faceX + dir * 0.06, y, doorZ + dz);
      bar.castShadow = true;
      unit.add(bar);
    }
    if (rnd() > 0.45) {   // some have a threshold step, some are flush
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.11, doorW + 0.3), stoneMat);
      step.position.set(faceX + dir * 0.2, 0.455, doorZ);
      step.castShadow = true; step.receiveShadow = true;
      unit.add(step);
    }

    // stall riser: the band between the plinth and the window sill, which is the surface you read
    // at eye height and the one that used to repeat as the same green panel in a timber frame.
    // Collected here and flushed into instanced meshes after the loop, so the whole strip is one
    // draw call per finish instead of two or three meshes per unit. The variation is kept as a
    // per-instance colour, which is what an InstancedMesh carries anyway.
    const riserKind = style === 'la' ? nextRiserLA() : nextRiser();
    const riserTop = 1.02;
    // an LA storefront base is stucco or stone in its own neutral tone, not the shop's wall paint: a
    // warm paint on the riser reads as a timber plank bolted under the glass
    const riserCol = style === 'la'
      ? (riserKind === 'tile' ? new THREE.Color(pick(['#b9b3a5', '#a8a294', '#c2bcae']))
        : riserKind === 'metal' ? new THREE.Color(pick(['#8f8b83', '#7d7f7c', '#96928a']))
          : new THREE.Color(pick(['#c9c4b8', '#bab5a9', '#a9a49a', '#c3bdb0'])))
      : riserKind === 'tile' ? new THREE.Color(nextPaint())
      : riserKind === 'timber' ? new THREE.Color(pick(['#8d8578', '#7d766a', '#968d7e']))
        : riserKind === 'metal' ? new THREE.Color(pick(['#8f8b83', '#6e7a74', '#7c6a58']))
          : riserKind === 'plaster' ? paint.clone().multiplyScalar(0.86)
            : paint.clone().multiplyScalar(0.8).lerp(new THREE.Color('#2e2a24'), 0.25);
    // two segments, either side of the doorway, so the riser never closes off a door
    const gapA = doorZ - doorW / 2 - 0.12, gapB = doorZ + doorW / 2 + 0.12;
    for (const [za, zb] of [[z + 0.02, gapA], [gapB, z + w - 0.02]]) {
      const len = zb - za;
      if (len < 0.25) continue;
      riserParts[riserKind].push({ x: faceX + dir * 0.015, y: 0.4 + (riserTop - 0.4) / 2, z: za + len / 2, h: riserTop - 0.4, len, col: riserCol });
      if (riserKind === 'boards' || riserKind === 'tile') {
        // a capping board on top of the riser, so it reads as a shopfront base and not a painted wall
        capParts[trimScheme].push({ x: faceX + dir * 0.03, y: riserTop + 0.02, z: za + len / 2, len, col: style === 'la' ? new THREE.Color('#8d8b86') : trimMat.color });
      }
    }

    // ---- frontage: glass / rolling shutter / steel grille / closed
    const front = nextFront();
    const winW = Math.min(2.6, Math.max(1.1, (w - doorW) * (0.55 + rnd() * 0.6)));
    const winH = 1.15 + rnd() * 1.0;
    const sillY = 0.4 + 0.62 + rnd() * 0.35;
    const winZ = doorZ > cz ? cz - w * 0.22 : cz + w * 0.22;

    if (front === 'glass') {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.05, winH, winW), glassMat);
      glass.position.set(faceX + dir * 0.075, sillY + winH / 2, winZ);
      unit.add(glass);
      addLights(winZ, sillY, winH, winW);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, winW + 0.16), stoneMat);
      sill.position.set(faceX + dir * 0.05, sillY, winZ);
      sill.castShadow = true;
      unit.add(sill);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, winW + 0.16), trimMat);
      head.position.set(faceX + dir * 0.05, sillY + winH + 0.06, winZ);
      unit.add(head);
      addInterior(winZ, sillY, winH, winW);
      // shish hadid on every glazed ground-floor window: the one thing that makes a street Egyptian
      if (rnd() > 0.22) addShish(winZ, sillY, winH, winW);
    } else if (front === 'shutter') {
      // some are down, some are part up: the panel height is the front's, the box and rails are fixed
      const drop = 0.55 + rnd() * 0.45;
      const shH = (winH + 0.3) * drop;
      shutterParts.push({ x: faceX + dir * 0.03, y: sillY + winH + 0.15 - shH / 2, z: winZ, sx: 0.07, sy: shH, sz: winW, col: shutterCol });
      shutterParts.push({ x: faceX + dir * 0.02, y: sillY + winH + 0.30, z: winZ, sx: 0.22, sy: 0.24, sz: winW + 0.2, col: metalCol });
      for (const dz of [-winW / 2 - 0.045, winW / 2 + 0.045]) {
        shutterParts.push({ x: faceX + dir * 0.035, y: sillY + (winH + 0.3) / 2 - 0.1, z: winZ + dz, sx: 0.06, sy: winH + 0.3, sz: 0.05, col: metalCol });
      }
    } else if (front === 'grille') {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.05, winH, winW), glassMat);
      glass.position.set(faceX + dir * 0.075, sillY + winH / 2, winZ);
      unit.add(glass);
      addLights(winZ, sillY, winH, winW);
      addShish(winZ, sillY, winH, winW);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, winW + 0.16), stoneMat);
      sill.position.set(faceX + dir * 0.05, sillY, winZ);
      unit.add(sill);
      addInterior(winZ, sillY, winH, winW);
    } else {
      // closed front: plain wall with a vent block, no glazing at all
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.7), grilleMat);
      vent.position.set(faceX + dir * 0.03, 2.6 + rnd() * 0.4, winZ);
      unit.add(vent);
    }

    // Shish hadid: the steel grille over every ground-floor window. Five patterns, every bar of every
    // grille on the strip in one instanced mesh, so the whole street's grilles cost one draw call.
    function addShish(zc, y0, h, wdt) {
      const pat = nextShish();
      // a grille sits inside the opening, behind the frame, and its bars are spaced wide enough to see
      // through: a picket of bars at 130 mm reads as a fence across the shopfront, not a shutter
      const inset = 0.07;
      const x = faceX + dir * 0.115;
      const col = grilleCol;
      const y0i = y0 + inset, hi = h - inset * 2, wdti = wdt - inset * 2;
      y0 = y0i; h = hi; wdt = wdti;
      const bar = (y, z, sy, sz, rot) => shishParts.push({ x, y, z, sx: 0.026, sy, sz, rot: rot || 0, col });
      const step = 0.20;
      if (pat === 'bars' || pat === 'mesh' || pat === 'circle') {
        const n = Math.max(2, Math.round(wdt / step));
        for (let i = 0; i <= n; i++) bar(y0 + h / 2, zc - wdt / 2 + (wdt / n) * i, h, 0.022, 0);
      }
      if (pat === 'slats') {
        const n = Math.max(2, Math.round(h / step));
        for (let i = 0; i <= n; i++) bar(y0 + (h / n) * i, zc, 0.022, wdt, 0);
      }
      if (pat === 'mesh') {
        const n = Math.max(2, Math.round(h / 0.30));
        for (let i = 0; i <= n; i++) bar(y0 + (h / n) * i, zc, 0.018, wdt, 0);
      }
      if (pat === 'lattice') {
        // a bar of length L at 45 degrees reaches L/2*0.707 sideways and upward, so the centres have
        // to be pulled in or the grille hangs out of the opening and across the pavement
        const L = Math.hypot(wdt, h) * 0.92;
        const reach = L * 0.5 * Math.SQRT1_2;
        const half = Math.min(wdt / 2 - reach * 0.9, h / 2 - reach * 0.9);
        if (half > 0.1) {
          const n = Math.max(3, Math.round((half * 2) / 0.34));
          for (let i = 0; i < n; i++) {
            const t = -half + (2 * half) * (i / (n - 1));
            bar(y0 + h / 2, zc + t, 0.018, L, Math.PI / 4);
            bar(y0 + h / 2, zc + t, 0.018, L, -Math.PI / 4);
          }
        } else {
          const n = Math.max(2, Math.round(wdt / 0.13));
          for (let i = 0; i <= n; i++) bar(y0 + h / 2, zc - wdt / 2 + (wdt / n) * i, h, 0.022, 0);
        }
      }
      if (pat === 'circle') {
        // a ring in the middle of the window, plus the vertical bars
        const r = Math.min(wdt, h) * 0.22;
        const seg = 16;
        for (let i = 0; i < seg; i++) {
          const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
          const z0 = Math.cos(a0) * r, y1 = Math.sin(a0) * r, z1 = Math.cos(a1) * r, y2 = Math.sin(a1) * r;
          shishParts.push({
            x, y: y0 + h / 2 + (y1 + y2) / 2, z: zc + (z0 + z1) / 2,
            sx: 0.022, sy: 0.022, sz: Math.hypot(z1 - z0, y2 - y1), rot: Math.atan2(y2 - y1, z1 - z0), col,
          });
        }
      }
      // a flat frame round the grille, so it reads as a made object and not floating bars
      for (const yy of [y0 + 0.02, y0 + h - 0.02]) bar(yy, zc, 0.04, wdt, 0);
    }

    // A front is divided into lights: a frame round the opening, vertical mullions, and a transom
    // over the door end. One 3 m sheet reads as a painted wall however good the glass is.
    // Collected into one instanced mesh per strip: a divided front is six bars, and six meshes per
    // shopfront is a draw-call bill nobody wants at 417 and climbing.
    function addLights(zc, y0, h, wdt) {
      const n = wdt > 1.9 ? 3 : 2;
      const fr = 0.05;
      // galvanised or painted metal, never the wall paint: a white mullion reads as plastic
      const col = trimMat.color.clone().lerp(new THREE.Color('#7b7d7a'), 0.55).multiplyScalar(0.92);
      const fx = faceX + dir * 0.09;
      for (const yy of [y0 - fr / 2, y0 + h + fr / 2]) {
        frameParts.push({ x: fx, y: yy, z: zc, sx: 0.1, sy: fr, sz: wdt + 2 * fr, col });
      }
      for (const dz of [-wdt / 2 - fr / 2, wdt / 2 + fr / 2]) {
        frameParts.push({ x: fx, y: y0 + h / 2, z: zc + dz, sx: 0.1, sy: h + 2 * fr, sz: fr, col });
      }
      for (let i = 1; i < n; i++) {
        frameParts.push({ x: faceX + dir * 0.088, y: y0 + h / 2, z: zc - wdt / 2 + (wdt / n) * i, sx: 0.09, sy: h, sz: 0.055, col });
      }
      // transom, at two-thirds height: the line the eye expects over a shop window
      frameParts.push({ x: faceX + dir * 0.088, y: y0 + h * 0.66, z: zc, sx: 0.09, sy: 0.06, sz: wdt, col });
    }

    function addInterior(zc, y0, h, wdt) {
      if (!T.interior) return;
      const mat = new THREE.MeshStandardMaterial({
        map: T.interior, emissive: new THREE.Color('#ffffff'), emissiveMap: T.interior,
        emissiveIntensity: 0.45, color: 0x6b6154, roughness: 0.95, metalness: 0,
      });
      // 1.8 m of room behind the glass, not a picture stuck to it: at an angle you see the depth.
      const roomD = 1.8;
      const back = new THREE.Mesh(new THREE.PlaneGeometry(wdt, h), mat);
      back.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      back.position.set(faceX - dir * roomD, y0 + h / 2, zc);
      unit.add(back);
      interiors.push(mat);
      const roomDark = new THREE.MeshStandardMaterial({ color: 0x3a352d, roughness: 0.97, metalness: 0 });
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(roomD, wdt), roomDark);
      fl.rotation.x = -Math.PI / 2;
      fl.position.set(faceX - dir * roomD / 2, y0 + 0.01, zc);
      unit.add(fl);
      const ce = fl.clone(); ce.rotation.x = Math.PI / 2; ce.position.y = y0 + h - 0.01; unit.add(ce);
      for (const dz of [-wdt / 2, wdt / 2]) {
        const sw = new THREE.Mesh(new THREE.PlaneGeometry(roomD, h), roomDark);
        sw.position.set(faceX - dir * roomD / 2, y0 + h / 2, zc + dz);
        unit.add(sw);
      }
      // a shelf line inside, so the room has something in it to catch the light
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(roomD * 0.8, 0.05, wdt * 0.8),
        new THREE.MeshStandardMaterial({ color: 0x4a4238, roughness: 0.9, metalness: 0.05 }));
      shelf.position.set(faceX - dir * roomD * 0.55, y0 + h * 0.45, zc);
      unit.add(shelf);
      // pool on the paving, 3.2 m out from the wall
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(wdt * 1.15, 3.6), spillMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(faceX + dir * 1.7, L.walkTop + 0.006, zc);   // dir points at the street
      group.add(pool);
      if (Math.abs(cz) < 45 && interiorLights.length < 8) {
        const pl = new THREE.PointLight(0xffcf9a, 2.4, 13.0, 1.5);
        pl.position.set(faceX + dir * 0.42, y0 + h * 0.55, zc);
        group.add(pl);
        interiorLights.push(pl);
      }
    }

    // ---- awning: fabric (sagging) / straight metal canopy / none
    // almost every ground-floor unit has something over its opening: bare wall is the exception, not
    // the default, and a bare stretch is what reads as an unfinished street
    const awRoll = rnd();
    // LA: awnings on about a third of the units, and the signage band does the work awnings did in Cairo
    const awKind = style === 'la'
      ? (awRoll < 0.33 ? 'fabric' : awRoll < 0.45 ? 'metal' : 'none')
      : (awRoll < 0.8 ? 'fabric' : awRoll < 0.94 ? 'metal' : 'none');
    const aw = Math.min(w - 1.3, 2.85, w * (0.52 + rnd() * 0.22));
    const proj = Math.min(1.2, 1.0 + rnd() * 0.3);
    if (awKind === 'fabric') {
      // striped is the common case, then plain, then the ones that have been up long enough to tear
      const roll = rnd();
      const variant = roll < 0.45 ? 0 : roll < 0.7 ? 1 : roll < 0.85 ? 2 : 3;
      // colour is the rule and fading is the exception: only about one in four has bleached much
      const fade = rnd() < 0.25 ? 0.3 + rnd() * 0.35 : rnd() * 0.14;
      const col = new THREE.Color(pick(AWNING_DYES)).lerp(new THREE.Color('#cfc7b6'), fade);
      if (rnd() < 0.18) col.multiplyScalar(0.86);          // one that has not been cleaned
      awningList.push({
        variant, col, x: faceX + dir * 0.075, y: AWNING_Y, z: cz,
        rotY: dir > 0 ? 0 : Math.PI, sw: aw / 2.4, dir, faceX,
      });
    } else if (awKind === 'metal') {
      // a metal canopy is a sheet on the same frame, not a floating card: same instance path, same
      // arms and wall plates, with a front lip so it reads as folded steel
      awningList.push({
        variant: 4, col: new THREE.Color(pick(['#8d9296', '#7d8a86', '#9a938a'])),
        x: faceX + dir * 0.075, y: AWNING_Y, z: cz, rotY: dir > 0 ? 0 : Math.PI, sw: aw / 2.4,
        metal: true, dir, faceX,
      });
    }

    // ---- signboard: recessed frame, slight forward tilt, grime under it
    const signW = Math.min(aw, 1.5 + rnd() * 1.6);
    // the signage band sits at the top of the ground-floor retail height, not just above the opening
    const signY = style === 'la'
      ? 4.15 + rnd() * 0.30
      : (awKind === 'none' ? 3.22 : 3.55) + rnd() * 0.58;
    info.signY = signY;
    const signMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(pick(['#cfc7b4', '#b9ae97', '#8f8a7c', '#d8d2c2'])),
      roughness: 0.82, metalness: 0, emissive: new THREE.Color('#ffd9a0'), emissiveIntensity: 0,
    });
    // Sign box: a dark housing the lit face sits inside, a sill under it and two fixing plates, so at
    // night it reads as a mounted sign rather than a glowing rectangle stuck on the wall.
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, signW + 0.10), signHousingMat);
    housing.position.set(faceX + dir * 0.055, signY, cz);
    housing.rotation.z = side * 0.05;
    unit.add(housing);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.46, signW), signMat);
    sign.position.set(faceX + dir * 0.075, signY, cz);
    sign.rotation.z = side * 0.05;
    unit.add(sign);
    if (signTextures && signTextures.length) {
      const tex = signTextures[unitIndex % signTextures.length];
      const faceMat = new THREE.MeshStandardMaterial({
        map: tex, roughness: 0.82, metalness: 0.0,
        emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0.0,
      });
      // inset inside the housing: a 4 cm dark frame all round
      const face = new THREE.Mesh(new THREE.PlaneGeometry(signW * 0.90, 0.40), faceMat);
      face.rotation.y = -side * Math.PI / 2;
      face.position.set(faceX + dir * 0.128, signY, cz);
      unit.add(face);
      signs.push(faceMat);
    }
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.035, signW + 0.16), signHousingMat);
    sill.position.set(faceX + dir * 0.075, signY - 0.30, cz);
    unit.add(sill);
    for (const ex of [-1, 1]) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.06), signHousingMat);
      plate.position.set(faceX + dir * 0.005, signY, cz + ex * (signW / 2 + 0.02));
      unit.add(plate);
    }
    for (const [dy, h, isVert] of [[0.28, 0.06, false], [-0.28, 0.06, false]]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.11, h, signW + 0.12), trimMat);
      rail.position.set(faceX + dir * 0.055, signY + dy, cz);
      unit.add(rail);
    }
    const signGrime = new THREE.Mesh(new THREE.PlaneGeometry(signW, 0.3), grimeMat);
    signGrime.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    signGrime.position.set(faceX + dir * 0.004, signY - 0.5, cz);
    unit.add(signGrime);
    unitIndex++;

    // downpipe
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, wallH - 0.3, 6), metalMat);
    pipe.position.set(faceX + dir * 0.05, 0.4 + (wallH - 0.3) / 2, cz + w / 2 - 0.12);
    unit.add(pipe);

    group.add(unit);
    z += w + 0.1 + rnd() * 0.22;
  }

  // ---- flush the awnings: three cloth variants and one frame, all instanced
  const awnDummy = new THREE.Object3D();
  const clothMat = new THREE.MeshStandardMaterial({
    map: T.canvas, color: 0xffffff, roughness: 0.97, metalness: 0, side: THREE.DoubleSide,
  });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x393c3d, roughness: 0.52, metalness: 0.62 });
  const clothStripe = new THREE.MeshStandardMaterial({
    map: T.canvas, color: 0xffffff, roughness: 0.97, metalness: 0, side: THREE.DoubleSide, vertexColors: true,
  });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0.32, side: THREE.DoubleSide });
  // a metal canopy is a sheet bent over the frame: it cambers across its width, drops toward the
  // street, and rolls down at the front edge into a fascia. A flat plate with a lip reads as a card.
  const canopyGeo = (() => {
    const proj = 1.05, w = 2.4, N = 6, M = 12;
    const pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      for (let j = 0; j <= M; j++) {
        const v = j / M;
        const x = u * proj;
        const z = (v - 0.5) * w;
        const camber = 0.055 * Math.sin(Math.PI * v) * (0.35 + 0.65 * u);
        const y = -0.09 - 0.17 * u + camber;
        pos.push(x, y, z);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const a = i * (M + 1) + j, b = a + 1, c = a + M + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const sheet = new THREE.BufferGeometry();
    sheet.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    sheet.setIndex(idx);
    sheet.computeVertexNormals();
    const parts = [sheet];
    // rolled fascia following the camber, so the front edge has a thickness and catches a highlight
    for (let j = 0; j < M; j++) {
      const v0 = j / M, v1 = (j + 1) / M;
      const y0 = -0.09 - 0.17 + 0.055 * Math.sin(Math.PI * v0), y1 = -0.09 - 0.17 + 0.055 * Math.sin(Math.PI * v1);
      const g = new THREE.BufferGeometry();
      const h = 0.15;
      g.setAttribute('position', new THREE.Float32BufferAttribute([
        proj, y0, (v0 - 0.5) * w, proj, y0 - h, (v0 - 0.5) * w, proj, y1, (v1 - 0.5) * w,
        proj, y1, (v1 - 0.5) * w, proj, y0 - h, (v0 - 0.5) * w, proj, y1 - h, (v1 - 0.5) * w,
      ], 3));
      g.computeVertexNormals();
      parts.push(g);
    }
    return mergeGeos(parts);
  })();
  const clothVariants = [
    { geo: awningFabric(1.05, 2.4, 0.24, 9, false, 3), mat: clothStripe },   // striped, three bands
    { geo: awningFabric(1.05, 2.4, 0.25, 9, false), mat: clothMat },         // plain
    { geo: awningFabric(1.05, 2.4, 0.21, 5, true), mat: clothMat },          // torn
    { geo: awningFabric(1.05, 2.4, 0.31, 13, false), mat: clothMat },        // deep sag
    { geo: canopyGeo, mat: canopyMat },                                      // metal canopy on the same frame
  ];
  for (let v = 0; v < clothVariants.length; v++) {
    const list = awningList.filter((a) => a.variant === v);
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(clothVariants[v].geo, clothVariants[v].mat, list.length);
    list.forEach((a, i) => {
      awnDummy.position.set(a.x, a.y, a.z);
      awnDummy.rotation.set(0, a.rotY, 0);
      awnDummy.scale.set(1, 1, a.sw);
      awnDummy.updateMatrix();
      im.setMatrixAt(i, awnDummy.matrix);
      im.setColorAt(i, a.col);
    });
    im.castShadow = true; im.receiveShadow = true;
    im.name = 'awning-cloth';
    group.add(im);
  }
  if (awningList.length) {
    const fg = awningFrame(1.05, 2.4);
    const fm = new THREE.InstancedMesh(fg, frameMat, awningList.length);
    awningList.forEach((a, i) => {
      awnDummy.position.set(a.x, a.y, a.z);
      awnDummy.rotation.set(0, a.rotY, 0);
      awnDummy.scale.set(1, 1, a.sw);
      awnDummy.updateMatrix();
      fm.setMatrixAt(i, awnDummy.matrix);
    });
    fm.castShadow = true;
    fm.name = 'awning-frame';
    group.add(fm);
  }

  // ---- flush the stall risers and capping boards into instanced meshes
  const dummy = new THREE.Object3D();
  const riserGeo = new THREE.BoxGeometry(1, 1, 1);
  const riserFinishMat = {
    boards: new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 }),
    tile: new THREE.MeshStandardMaterial({ map: T.tilesNeutral, roughness: 0.74, metalness: 0.03 }),
    plaster: new THREE.MeshStandardMaterial({ map: T.plaster, roughness: 0.95, metalness: 0 }),
    timber: new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 }),
    metal: new THREE.MeshStandardMaterial({ map: T.shutter, roughness: 0.7, metalness: 0.35 }),
  };
  for (const k of Object.keys(riserParts)) {
    const list = riserParts[k];
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(riserGeo, riserFinishMat[k], list.length);
    list.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.03, p.h, p.len);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
      im.setColorAt(i, p.col);
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.receiveShadow = true;
    im.name = 'stall-riser-' + k;
    group.add(im);
  }
  const capFinishMat = {
    timber: new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 }),
    painted: new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 }),
    metal: new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.5 }),
  };
  for (const k of Object.keys(capParts)) {
    const list = capParts[k];
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(riserGeo, capFinishMat[k], list.length);
    list.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.09, 0.05, p.len);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
      im.setColorAt(i, p.col);
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = true;
    im.name = 'riser-cap-' + k;
    group.add(im);
  }

  // ---- window and door light frames: one instanced mesh for the whole strip
  if (frameParts.length) {
    const fm = new THREE.InstancedMesh(riserGeo, new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.45 }), frameParts.length);
    frameParts.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      fm.setMatrixAt(i, dummy.matrix);
      fm.setColorAt(i, p.col);
    });
    fm.instanceMatrix.needsUpdate = true;
    if (fm.instanceColor) fm.instanceColor.needsUpdate = true;
    fm.castShadow = true;
    fm.name = 'light-frames';
    group.add(fm);
  }

  // ---- shish hadid and shutter parts, one instanced mesh each for the whole strip
  if (shishParts.length) {
    const gm2 = new THREE.InstancedMesh(riserGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.7 }), shishParts.length);
    shishParts.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rot, 0, 0);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      gm2.setMatrixAt(i, dummy.matrix);
      gm2.setColorAt(i, p.col);
    });
    gm2.instanceMatrix.needsUpdate = true;
    if (gm2.instanceColor) gm2.instanceColor.needsUpdate = true;
    gm2.castShadow = true;
    gm2.name = 'shish-hadid';
    group.add(gm2);
  }
  if (shutterParts.length) {
    const sm = new THREE.InstancedMesh(riserGeo, new THREE.MeshStandardMaterial({ map: T.shutter, roughness: 0.72, metalness: 0.35 }), shutterParts.length);
    shutterParts.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      sm.setMatrixAt(i, dummy.matrix);
      sm.setColorAt(i, p.col);
    });
    sm.instanceMatrix.needsUpdate = true;
    if (sm.instanceColor) sm.instanceColor.needsUpdate = true;
    sm.castShadow = true;
    sm.name = 'shutter-parts';
    group.add(sm);
  }

  group.userData.metalAwnings = awningList.filter((a) => a.metal);
  group.userData.allAwnings = awningList;
  group.userData.glassMat = glassMat;
  group.userData.zc = (z0 + z1) / 2;
  group.userData.side = side;
  group.userData.units = unitInfo;
  group.userData.setLampLevel = (v) => {
    for (const m of signs) m.emissiveIntensity = 0.12 + v * 1.5;
    for (const m of interiors) m.emissiveIntensity = 0.34 + v * 0.92;   // a dim room by day, never a void
    for (const l of interiorLights) l.intensity = 0.9 + v * 5.0;
    // The Fresnel reflection comes from the sky environment and needs no per-frame number. What the
    // lamps change is how much of the interior shows through: less glass, more room, as night falls.
    glassMat.opacity = 0.46 - v * 0.16;
    // a baked daylight street should not stay bright at night: the reflection fades as the lamps come up
    glassMat.envMapIntensity = 2.6 * (1 - 0.85 * v);
    spillMat.opacity = v * 0.45;
  };
  return group;
}
