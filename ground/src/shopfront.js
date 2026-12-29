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

// muted, chalky shopfront paints: dusty terracotta, faded green, cream, mustard, off-white, dark grey
const PAINTS = ['#8a6a52', '#5f6b57', '#c3b79c', '#9a8a5e', '#d3cdbf', '#4c4e50', '#7c5b4e', '#6f7a72', '#b3a58c'];
const CANVAS = ['#9c8b74', '#7c8b7a', '#a8877a', '#bdb4a0', '#6d7570'];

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

export function createShopfrontStrip(kit, opts = {}) {
  const {
    side = 1,
    z0 = -100, z1 = 100,
    spacing = 4.6,
    faceInset = 0,        // 0 = plinth face flush with the sidewalk outer edge
    plinthDepth = 1.7,    // runs back under the building line
    seed = 11,
    textures,
    signTextures = null,
  } = opts;

  const T = textures || kit.textures;
  const L = kit.lines;
  const rnd = mulberry32(seed);
  const pick = (arr) => arr[(rnd() * arr.length) | 0];
  const group = new THREE.Group();
  group.name = 'shopfront-strip-' + (side > 0 ? 'E' : 'W');

  const faceX = side * (L.walkOuterX + faceInset);
  const backX = side * (L.walkOuterX + faceInset + plinthDepth);
  const dir = -side;                       // toward the street

  const plinthMat = new THREE.MeshStandardMaterial({ map: T.stone.map || T.stone, color: 0x7d776c, roughness: 0.97, metalness: 0 });
  const shutterMat = new THREE.MeshStandardMaterial({ map: T.shutter, color: 0xb9b6ae, roughness: 0.72, metalness: 0.35 });
  // Shop glass is see-through: opaque glass turned every lit interior into a black rectangle at night.
  // Opacity is driven from setLampLevel, so daytime still reads as a tinted pane with a sheen.
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x5c6a6e, roughness: 0.05, metalness: 0.25, envMapIntensity: 3.0,
    transparent: true, opacity: 0.92, depthWrite: false,
  });
  const grilleMat = new THREE.MeshStandardMaterial({ color: 0x3b3e3f, roughness: 0.55, metalness: 0.75 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x4a4c4c, roughness: 0.5, metalness: 0.7 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.95, metalness: 0 });
  const grimeMat = new THREE.MeshBasicMaterial({ map: T.grime, transparent: true, depthWrite: false, opacity: 0.85 });

  const facadeMats = {
    plaster: (c) => new THREE.MeshStandardMaterial({ map: T.plaster, color: c, roughness: 0.94, metalness: 0 }),
    concrete: () => new THREE.MeshStandardMaterial({ map: T.concrete.map, normalMap: T.concrete.normalMap, color: 0xa39d92, roughness: 0.95, metalness: 0 }),
    stone: () => new THREE.MeshStandardMaterial({ map: T.stone, color: 0xb3a695, roughness: 0.96, metalness: 0 }),
    tiles: (c) => new THREE.MeshStandardMaterial({ map: T.tiles, color: c, roughness: 0.55, metalness: 0.05 }),
  };
  const signs = [];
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

  let z = z0;
  while (z < z1) {
    const w = spacing * (0.82 + rnd() * 0.42);
    const cz = z + w / 2;
    if (cz > z1) break;
    const unit = new THREE.Group();

    const kind = pick(['plaster', 'plaster', 'concrete', 'stone', 'tiles']);
    const paint = new THREE.Color(pick(PAINTS));
    const facadeMat = facadeMats[kind](paint);
    const trimCol = new THREE.Color(pick(PAINTS)).multiplyScalar(0.88).lerp(new THREE.Color('#6f6a63'), 0.45);
    const trimMat = new THREE.MeshStandardMaterial({
      color: trimCol, roughness: 0.9, metalness: 0,
    });

    // plinth: face flush with the sidewalk edge, running back under the building line
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(plinthDepth, 0.4, w), plinthMat);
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
    const coping = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, w), plinthMat);
    coping.position.set(faceX + side * 0.08, 0.4 + wallH + 0.06, cz);
    coping.castShadow = true;
    unit.add(coping);

    // ---- door
    const doorW = 0.95 + rnd() * 0.4;
    const doorH = 2.05 + rnd() * 0.25;
    const doorZ = cz + (rnd() - 0.5) * w * 0.4;
    const recessDepth = 0.06 + rnd() * 0.1;
    const recess = new THREE.Mesh(new THREE.BoxGeometry(recessDepth, doorH, doorW), darkMat);
    recess.position.set(faceX + dir * (recessDepth / 2 - 0.01), 0.4 + doorH / 2, doorZ);
    unit.add(recess);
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
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.11, doorW + 0.3), plinthMat);
      step.position.set(faceX + dir * 0.2, 0.455, doorZ);
      step.castShadow = true; step.receiveShadow = true;
      unit.add(step);
    }

    // ---- frontage: glass / rolling shutter / steel grille / closed
    const front = rnd() < 0.55 ? 'glass' : rnd() < 0.62 ? 'shutter' : rnd() < 0.6 ? 'grille' : 'closed';
    const winW = Math.min(2.6, Math.max(1.1, (w - doorW) * (0.55 + rnd() * 0.6)));
    const winH = 1.15 + rnd() * 1.0;
    const sillY = 0.4 + 0.62 + rnd() * 0.35;
    const winZ = doorZ > cz ? cz - w * 0.22 : cz + w * 0.22;

    if (front === 'glass') {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.05, winH, winW), glassMat);
      glass.position.set(faceX + dir * 0.075, sillY + winH / 2, winZ);
      unit.add(glass);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, winW + 0.16), plinthMat);
      sill.position.set(faceX + dir * 0.05, sillY, winZ);
      sill.castShadow = true;
      unit.add(sill);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, winW + 0.16), trimMat);
      head.position.set(faceX + dir * 0.05, sillY + winH + 0.06, winZ);
      unit.add(head);
      addInterior(winZ, sillY, winH, winW);
    } else if (front === 'shutter') {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.07, winH + 0.3, winW), shutterMat);
      sh.position.set(faceX + dir * 0.03, sillY + (winH + 0.3) / 2 - 0.1, winZ);
      sh.castShadow = true;
      unit.add(sh);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, winW + 0.2), metalMat);
      box.position.set(faceX + dir * 0.02, sillY + winH + 0.28, winZ);
      unit.add(box);
    } else if (front === 'grille') {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(0.05, winH, winW), glassMat);
      glass.position.set(faceX + dir * 0.075, sillY + winH / 2, winZ);
      unit.add(glass);
      for (let b = 0; b < 7; b++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, winH, 0.035), grilleMat);
        bar.position.set(faceX + dir * 0.1, sillY + winH / 2, winZ - winW / 2 + (b + 0.5) * (winW / 7));
        unit.add(bar);
      }
      const sill = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, winW + 0.16), plinthMat);
      sill.position.set(faceX + dir * 0.05, sillY, winZ);
      unit.add(sill);
      addInterior(winZ, sillY, winH, winW);
    } else {
      // closed front: plain wall with a vent block, no glazing at all
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.7), grilleMat);
      vent.position.set(faceX + dir * 0.03, 2.6 + rnd() * 0.4, winZ);
      unit.add(vent);
    }

    function addInterior(zc, y0, h, wdt) {
      if (!T.interior) return;
      const mat = new THREE.MeshStandardMaterial({
        map: T.interior, emissive: new THREE.Color('#ffffff'), emissiveMap: T.interior,
        emissiveIntensity: 0.45, color: 0x6b6154, roughness: 0.95, metalness: 0,
      });
      const back = new THREE.Mesh(new THREE.PlaneGeometry(wdt, h), mat);
      back.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      back.position.set(faceX + dir * 0.022, y0 + h / 2, zc);
      unit.add(back);
      interiors.push(mat);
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
    const awKind = rnd() < 0.5 ? 'fabric' : rnd() < 0.45 ? 'metal' : 'none';
    const aw = Math.min(w - 1.3, 2.85, w * (0.52 + rnd() * 0.22));
    const proj = Math.min(1.2, 1.0 + rnd() * 0.3);
    if (awKind === 'fabric') {
      const canvasMat = new THREE.MeshStandardMaterial({ map: T.canvas, color: new THREE.Color(pick(CANVAS)), roughness: 0.97, metalness: 0, side: THREE.DoubleSide });
      const fabric = new THREE.Mesh(sagGeometry(aw, proj, 0.09 + rnd() * 0.06), canvasMat);
      fabric.position.set(faceX + dir * (proj / 2 + 0.08), 2.86 + rnd() * 0.5, cz);
      fabric.rotation.z = side * (0.16 + rnd() * 0.1);
      fabric.castShadow = true;
      unit.add(fabric);
      // leading valance so the front edge reads as cloth
      const val = new THREE.Mesh(new THREE.PlaneGeometry(aw, 0.15 + rnd() * 0.06), canvasMat);
      val.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      val.position.set(faceX + dir * (proj + 0.07), fabric.position.y - 0.06, cz);
      unit.add(val);
      for (const dz of [-aw / 2 + 0.15, aw / 2 - 0.15]) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, proj, 6), metalMat);
        rod.rotation.z = Math.PI / 2;
        rod.position.set(faceX + dir * (proj / 2 + 0.08), fabric.position.y - 0.13, cz + dz);
        unit.add(rod);
      }
    } else if (awKind === 'metal') {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(proj, 0.045, aw), metalMat);
      canopy.position.set(faceX + dir * (proj / 2 + 0.06), 2.92 + rnd() * 0.42, cz);
      canopy.rotation.z = side * 0.06;
      canopy.castShadow = true;
      unit.add(canopy);
    }

    // ---- signboard: recessed frame, slight forward tilt, grime under it
    const signW = Math.min(aw, 1.5 + rnd() * 1.6);
    const signY = (awKind === 'none' ? 3.22 : 3.55) + rnd() * 0.58;
    const signMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(pick(['#cfc7b4', '#b9ae97', '#8f8a7c', '#d8d2c2'])),
      roughness: 0.82, metalness: 0, emissive: new THREE.Color('#ffd9a0'), emissiveIntensity: 0,
    });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.46, signW), signMat);
    sign.position.set(faceX + dir * 0.07, signY, cz);
    sign.rotation.z = side * 0.05;
    unit.add(sign);
    if (signTextures && signTextures.length) {
      const tex = signTextures[unitIndex % signTextures.length];
      const faceMat = new THREE.MeshStandardMaterial({
        map: tex, roughness: 0.82, metalness: 0.0,
        emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0.0,
      });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(signW * 0.97, 0.42), faceMat);
      face.rotation.y = -side * Math.PI / 2;
      face.position.set(faceX + dir * 0.108, signY, cz);
      unit.add(face);
      signs.push(faceMat);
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

  group.userData.setLampLevel = (v) => {
    for (const m of signs) m.emissiveIntensity = 0.12 + v * 1.5;
    for (const m of interiors) m.emissiveIntensity = 0.16 + v * 1.05;   // glass is see-through now, so less glow
    for (const l of interiorLights) l.intensity = 0.9 + v * 5.0;
    glassMat.opacity = 0.92 - v * 0.55;
    spillMat.opacity = v * 0.45;
  };
  return group;
}
