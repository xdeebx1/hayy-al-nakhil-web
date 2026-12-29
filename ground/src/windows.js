import * as THREE from 'three';

// Windows as geometry, not as a texture: a frame, a reveal, a sill, glass set back from the face and
// muntins where the style has them. That is far too expensive per window to build as a mesh each, so
// every style is built once in local space, merged into one geometry per material, and instanced along
// the wall line. A 200 m block of upper floors costs a handful of draw calls.
//
// Local space for a window: x runs along the wall, y is up, +z points out of the wall. The wall face is
// the z = 0 plane, so a window sits in the opening with its frame just proud of the face and its glass
// 120 mm back from it. Instances are rotated by side * PI/2 so +z always faces the street.
//
//   const run = createWindowRun(kit, { side: 1, faceX: kit.lines.walkOuterX, z0: -104, z1: 104,
//                                      floors: [5.9, 9.6], seed: 4 });
//   scene.add(run.group);
//
// The lead places these on his own massing: give it the wall face x, the sill heights from his floor
// lines, and the z range of the wall. Nothing here reads the street frame except to default faceX.

// glass is not one tone: it is a bright band at the top where the sky sits in it, a darker floor at the
// bottom where the shop's interior shows through, and a soft diagonal between
function skyGradient() {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 10, 64);
  grd.addColorStop(0, '#e8eef2');
  grd.addColorStop(0.34, '#aeb9be');
  grd.addColorStop(0.62, '#6d787d');
  grd.addColorStop(1, '#3a4145');
  g.fillStyle = grd;
  g.fillRect(0, 0, 32, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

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

// merge a handful of small box geometries into one buffer set, without pulling in three's example
// modules (the demo only maps bare "three", and the lead's app should not need a second import entry)
function mergeGeos(geos) {
  let pos = 0, idx = 0;
  const parts = geos.map(g => g.index ? g.toNonIndexed() : g);
  for (const g of parts) { pos += g.attributes.position.count; idx += g.attributes.position.count; }
  const position = new Float32Array(pos * 3);
  const normal = new Float32Array(pos * 3);
  const uv = new Float32Array(pos * 2);
  let o3 = 0, o2 = 0;
  for (const g of parts) {
    position.set(g.attributes.position.array, o3);
    normal.set(g.attributes.normal.array, o3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o2);
    o3 += g.attributes.position.count * 3;
    o2 += g.attributes.position.count * 2;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return out;
}

const box = (w, h, d, x, y, z, rx = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  g.translate(x, y, z);
  return g;
};

// ---------------------------------------------------------------- one window, in local space
// Returns { parts: { frame:[geo], muntin:[geo], glass:[geo], reveal:[geo], sill:[geo] }, w, h }.
// Bar sizes are real millimetres: a 55 mm frame, a 120 mm reveal, glass 120 mm back, a sill that
// projects 85 mm past the face. Do not scale these per instance past about +/-15% or the bars go soft.
export const WINDOW_STYLES = ['sash', 'loft', 'awning', 'picture'];

export function createWindowUnit({ style = 'sash', w = 1.2, h = 1.5 } = {}) {
  const fw = 0.075;            // frame face width
  const fd = 0.13;             // frame depth (wall to face)
  const faceZ = -0.025;        // frame set back in the opening, so the reveal reads as depth
  const frameZ = faceZ - fd / 2;
  const glassZ = faceZ - fd + 0.012;   // glass sits at the back of the frame, set back from the face
  const backZ = glassZ - 0.22;         // shadowed room behind the glass
  const parts = { frame: [], muntin: [], glass: [], reveal: [], sill: [] };

  // frame: stiles and rails
  const iw = w - 2 * fw, ih = h - 2 * fw;
  parts.frame.push(box(fw, h, fd, -(w / 2 - fw / 2), 0, frameZ));
  parts.frame.push(box(fw, h, fd, +(w / 2 - fw / 2), 0, frameZ));
  parts.frame.push(box(iw, fw, fd, 0, +(h / 2 - fw / 2), frameZ));
  parts.frame.push(box(iw, fw * 1.5, fd, 0, -(h / 2 - fw * 0.75), frameZ));

  // reveal: the wall return inside the opening, a shade darker than the wall, top and sides
  const rv = 0.02, rd = fd + 0.03;
  parts.reveal.push(box(rv, h + rv * 2, rd, -(w / 2 + rv / 2), 0, frameZ));
  parts.reveal.push(box(rv, h + rv * 2, rd, +(w / 2 + rv / 2), 0, frameZ));
  parts.reveal.push(box(w + rv * 2, rv, rd, 0, +(h / 2 + rv / 2), frameZ));

  // sill: projects past the face and drops a lip; a real sill sheds water, so it tilts out
  parts.sill.push(box(w + 0.12, 0.035, 0.19, 0, -(h / 2 + 0.017), faceZ + 0.05, -0.07));
  parts.sill.push(box(w + 0.12, 0.05, 0.05, 0, -(h / 2 + 0.05), faceZ + 0.11));

  // glass and the dark room behind it, so the window is a depth and not a painted card
  const gw = iw - 0.004, gh = h - 2.5 * fw, gy = fw * 0.25;   // between the rails, not over them
  parts.glass.push(box(gw, gh, 0.012, 0, gy, glassZ));
  parts.glass.push(box(gw, gh, 0.01, 0, gy, backZ));

  // muntins by style
  const mz = glassZ + 0.035, mt = 0.026;
  if (style === 'sash') {
    // double hung: one meeting rail at mid height, thicker than the muntins, and a shallow lower sash
    parts.muntin.push(box(gw, 0.07, 0.055, 0, 0.0, glassZ + 0.03));
  } else if (style === 'loft') {
    // steel factory sash: a 2 x 3 grid of thin bars
    for (const fx of [-1 / 6, 1 / 6]) parts.muntin.push(box(mt, gh, 0.03, gw * fx, 0, mz));
    for (const fy of [-1 / 6, 1 / 6]) parts.muntin.push(box(gw, mt, 0.03, 0, gh * fy, mz));
  } else if (style === 'awning') {
    // top-hinged: one horizontal rail high up, one vertical light
    parts.muntin.push(box(gw, mt * 1.3, 0.035, 0, gh * 0.22, mz));
  }
  // 'picture': a fixed light, no muntins at all

  return { parts, w, h };
}

// ---------------------------------------------------------------- instancing along a wall
export function createWindowRun(kit, opts = {}) {
  const {
    side = 1, faceX = null, z0 = -100, z1 = 100,
    floors = [5.9, 9.6], w = 1.2, h = 1.55, gap = 2.55, seed = 4,
    styles = WINDOW_STYLES, skip = 0.07, scaleJitter = 0.1, colours = null,
  } = opts;
  const rnd = mulberry32(seed);
  const group = new THREE.Group();
  group.name = 'windows-' + (side > 0 ? 'E' : 'W');

  const fx = faceX == null ? side * kit.lines.walkOuterX : faceX;
  const rotY = side * Math.PI / 2;

  const frameMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.08 });
  const muntinMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.06 });
  const glassMat = new THREE.MeshStandardMaterial({ map: skyGradient(), color: 0xffffff, roughness: 0.12, metalness: 0.1, envMapIntensity: 1.1 });
  // the reveal is the inside of the hole: it takes almost no sun, so it must be a good deal darker
  // than the wall or the window reads as a picture pasted on the face
  const revealMat = new THREE.MeshStandardMaterial({ color: 0x8d887e, roughness: 0.97, metalness: 0 });
  const sillMat = new THREE.MeshStandardMaterial({ color: 0xbdb7aa, roughness: 0.9, metalness: 0 });

  const frameCols = colours || ['#e8e4da', '#dcd8cc', '#c9c4b6', '#5c5f58', '#2e2f2c', '#8e8a7e', '#a8a294'];
  const glassCols = ['#c9d2d6', '#b9c4c9', '#d4dbdd', '#c2ccd0', '#b3bfc4'];
  const nextFrame = bag(frameCols, rnd);
  const nextGlass = bag(glassCols, rnd);

  // geometry cache per style: merged parts once per style
  const geoCache = new Map();
  const geoFor = (style) => {
    if (!geoCache.has(style)) {
      const u = createWindowUnit({ style, w, h });
      const m = {};
      for (const k of Object.keys(u.parts)) if (u.parts[k].length) m[k] = mergeGeos(u.parts[k]);
      geoCache.set(style, m);
    }
    return geoCache.get(style);
  };

  // build the instance list first, then one InstancedMesh per (style, material)
  const list = [];  // { style, m4, frameCol, glassCol }
  const dummy = new THREE.Object3D();
  const nextStyle = bag(styles, rnd);
  const rows = Math.max(1, Math.round((z1 - z0) / gap));
  const count = rows * floors.length;
  const span = z1 - z0;
  for (let f = 0; f < floors.length; f++) {
    const y = floors[f];
    // a per-floor offset so windows on the floor above do not line up with the ones below
    const off = (rnd() - 0.5) * gap * 0.35;
    for (let i = 0; i < rows; i++) {
      const z = z0 + (i + 0.5) * (span / rows) + off;
      if (z < z0 + w / 2 || z > z1 - w / 2) continue;
      if (rnd() < skip) continue;                       // a blank bay: not every opening is glazed
      const st = nextStyle();
      const s = 1 + (rnd() - 0.5) * 2 * scaleJitter;
      dummy.position.set(fx, y + h / 2, z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(s, s, 1);
      dummy.updateMatrix();
      list.push({ style: st, m4: dummy.matrix.clone(), frameCol: nextFrame(), glassCol: nextGlass() });
    }
  }

  const byKey = new Map();
  for (const it of list) {
    const geos = geoFor(it.style);
    for (const k of Object.keys(geos)) {
      const key = it.style + '|' + k;
      if (!byKey.has(key)) byKey.set(key, { style: it.style, part: k, geo: geos[k], items: [] });
      byKey.get(key).items.push(it);
    }
  }
  const mats = { frame: frameMat, muntin: muntinMat, glass: glassMat, reveal: revealMat, sill: sillMat };
  for (const { style, part, geo, items } of byKey.values()) {
    const im = new THREE.InstancedMesh(geo, mats[part], items.length);
    const col = new THREE.Color();
    items.forEach((it, i) => {
      im.setMatrixAt(i, it.m4);
      if (part === 'frame' || part === 'muntin') col.set(it.frameCol);
      else if (part === 'glass') col.set(it.glassCol);
      else col.set(part === 'sill' ? '#bdb7aa' : '#b4aea2');
      im.setColorAt(i, col);
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = part !== 'glass';
    im.receiveShadow = true;
    im.name = 'window-' + style + '-' + part;
    group.add(im);
  }

  group.userData.count = list.length;
  group.userData.faceX = fx;
  group.userData.floors = floors.slice();
  return { group, count: list.length, faceX: fx, instances: list };
}
