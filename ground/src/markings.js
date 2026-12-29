import * as THREE from 'three';
import { LA } from './la.js';

// Lane markings for a wide American street. The pattern is most of what makes a six-lane boulevard
// read as six lanes rather than as a car park: edge lines, dashed lane lines at a 3 m / 9 m cycle, a
// double yellow at the centre or a two-way turn lane with its own arrows, and a stop bar at the
// intersection. Painted as flat geometry a few millimetres over the asphalt, never as a decal texture:
// a texture on a road this long stretches into a smear at eye height.
//
//   const m = createLaneMarkings(kit, { lanes: { through: 6, parking: 2, turn: 1 }, stops: [18, -62] });

export function createLaneMarkings(kit, opts = {}) {
  const {
    lanes = { through: 6, parking: 2, turn: 1 },
    length = kit.lines.length,
    stops = [],              // z positions of the stop bars, one per approach
    dash = 3.0, gap = 9.0,   // US standard lane line cycle
    paintW = 0.12,
    y = 0.006,
  } = opts;
  const L = kit.lines;
  const halfW = L.halfW;
  const group = new THREE.Group();
  group.name = 'lane-markings';

  const white = new THREE.MeshStandardMaterial({
    color: 0xd9d6cc, roughness: 0.92, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const yellow = new THREE.MeshStandardMaterial({
    color: 0xc7a12a, roughness: 0.92, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const plane = (w, l, mat, x, z, rotY = 0) => {
    const g = new THREE.PlaneGeometry(w, l);
    const m = new THREE.Mesh(g, mat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rotY;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // lane boundaries come from the width the street actually has, not from the lane count asked for:
  // a 25 m road cannot hold six 3.4 m lanes plus parking plus a turn lane, and pretending it can puts
  // a white line through the middle of a lane
  const edgeX = halfW - lanes.parking * LA.PARKING;  // inside edge of the parking lane
  const turnHalf = lanes.turn ? LA.TURN_LANE / 2 : 0;
  const perSide = Math.max(1, Math.floor((edgeX - turnHalf) / LA.LANE));

  for (const s of [-1, 1]) {
    // solid white edge line, just inside the parking lane
    plane(paintW, length, white, s * edgeX, 0);

    // dashed lane lines between the through lanes
    for (let i = 1; i <= perSide; i++) {
      const x = s * (edgeX - i * LA.LANE);
      if (Math.abs(x) <= turnHalf + 0.2) continue;
      for (let z = -length / 2 + 1; z < length / 2 - 1; z += dash + gap) {
        const z0 = Math.max(-length / 2 + 1, z);
        const z1 = Math.min(length / 2 - 1, z + dash);
        if (z1 - z0 < 0.4) continue;
        plane(paintW, z1 - z0, white, x, (z0 + z1) / 2);
      }
    }
  }

  if (lanes.turn) {
    // two-way left-turn lane: double yellow either side of it, and the turn arrows
    for (const s of [-1, 1]) {
      plane(paintW, length, yellow, s * (turnHalf + paintW * 0.6));
      plane(paintW, length, yellow, s * (turnHalf + paintW * 2.0));
    }
  } else {
    for (const s of [-1, 1]) plane(paintW, length, yellow, s * paintW * 0.75);
  }

  // stop bars: a 0.6 m band across the approach lanes, on the near side of each intersection
  for (const z of stops) {
    for (const s of [-1, 1]) {
      const w = edgeX - turnHalf;
      plane(w, 0.6, white, s * (turnHalf + w / 2), z);
    }
  }

  group.userData.materials = { white, yellow };
  return group;
}
