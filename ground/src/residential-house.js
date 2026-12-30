import * as THREE from 'three';
import {
  boxM, panel, wallPanel, mergeGeos, triPrism,
  windowUnit, windowShutters, windowBox, doorUnit, garageUnit,
  eaveTileRow, ridgeRun, flowers, hedgeRun,
  condenser, waterTank, mailbox, hoseReel, meterBox, car,
} from './residential-parts.js';
import { mulberry32 } from './res-util.js';

const D2R = Math.PI / 180;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- palettes
// Real stucco and siding colours for an upscale LA house: chalky off-whites, warm sand, sage, pale
// grey-green, and a few saturated doors. Nothing here is a cartoon colour.
const STUCCO_TINTS = ['#efe8da', '#e8dcc6', '#dfd2bb', '#f2eee4', '#d9cdb6', '#e6d9c4', '#cfc6b4', '#efe3cf', '#dcd3c4', '#e9d6b4', '#d8c8a8', '#e4d0b0', '#cdc4b0', '#efe0c4', '#ddd2bc',
  // بيوت طُليت قبل عشرين سنة: بنّي متوسط، طيني، رمادي دافئ — تكسر صف الكريمي
  '#b58f66', '#9c8a72', '#8d8f86', '#a86f4c'];
const CLAP_TINTS = ['#e9e6de', '#f4f2ea', '#dcd8cc', '#c9c9bd', '#d8dcd4', '#c8cfc6', '#e4dccb', '#cfd3d6', '#ded5c2', '#b9bfb4', '#e8e0d0', '#d2cec2', '#efe9dc',
  '#8a7a63', '#6f7a70', '#a08a70'];
const TRIM_TINTS = ['#f4f1e8', '#efeade', '#eae4d6', '#f0ece2', '#cfc9b8', '#e6dfd0', '#3d4448', '#4a5a48'];
const ROOF_TINTS = ['#b8724f', '#a86246', '#c07a54', '#9c5c42', '#b06a4a'];
const DOOR_TINTS = ['#7c3b2e', '#2f4a5c', '#3f5a42', '#8a6a3a', '#5a3a4a', '#a8452e', '#2c3238'];
const SHUTTER_TINTS = ['#3f4a42', '#2f3a44', '#4a3a30', '#5a5f52', '#33403c'];
const CAR_TINTS = ['#2b3a4a', '#6e6f72', '#8a8b8c', '#1e2428', '#5c2a2a', '#2f3d33', '#b9b8b2', '#3a4a5c'];
const FLOWER_TINTS = ['#e8dfe4', '#e2d0c8', '#d8c8e0', '#e8e0c0', '#c8242c', '#e8a0b4'];

const pickFrom = (arr, rnd) => arr[(rnd() * arr.length) | 0];
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- wall placement
// A wall is a shape in its own plane, extruded inward. Its shape runs x = 0..width and y = 0..height
// and it extrudes along local +Z, so local +Z is *into* the building and the outer face is at the
// wall's own position. Every wall is placed with one matrix, and openings are given in the wall's
// own metre coordinates, which is what keeps a window in the right place on a 12 m wall.
function wallMatrix(x, z, yaw) {
  const m = new THREE.Matrix4().makeRotationY(yaw);
  m.setPosition(x, 0, z);
  return m;
}

function addWall(ctx, world, o) {
  const { addMerge, color } = ctx;
  const geo = wallPanel(o.width, o.height, o.holes, o.thickness);
  const m = new THREE.Matrix4().multiplyMatrices(world.frame, wallMatrix(o.x, o.z, o.yaw));
  // AO in the part's own coordinates: a wall is darker where it meets the ground and where the eave
  // shades it, and it drifts a little in tone along its length so 12 m of stucco is not one value.
  const H = o.height;
  const shade = (x, y) => {
    const base = 0.62 + 0.38 * Math.min(1, Math.max(0, y) / 1.15);
    const eave = 1 - 0.16 * Math.min(1, Math.max(0, (y - (H - 0.85)) / 0.85));
    const drift = 0.965 + 0.035 * Math.sin(x * 0.33 + (o.z || 0) * 0.7);
    return base * eave * drift;
  };
  addMerge(o.bucket, geo, m, color(o.tint), null, shade);
}

/** A gable triangle: three corners, extruded 0.2 m along `dir`. */
function addGable(ctx, world, a, b, c, dir, bucket, tint) {
  const g = triPrism(a, b, c, 0.2, dir);
  ctx.addMerge(bucket, g, world.frame.clone(), ctx.color(tint));
}

// ---------------------------------------------------------------- roof
/**
 * A pitched roof over a rectangular footprint: side-gable, front-gable or hip, with a real overhang,
 * a fascia, a soffit, instanced eave tiles and instanced ridge and hip caps.
 */
function addRoof(ctx, world, o) {
  const { addMerge, color } = ctx;
  const { frame } = world;
  const W = o.w, D = o.d, H = o.wallH, over = o.overhang ?? 0.45;
  const t = Math.tan(o.pitch * D2R);
  const roofMat = o.material;
  const tile = o.tile !== false;
  const col = color(o.tint || '#ffffff');
  const put = (bucket, geo, matrix, c) => addMerge(bucket, geo, new THREE.Matrix4().multiplyMatrices(frame, matrix), c);
  const M = () => new THREE.Matrix4();
  const cx = o.cx, cz = o.cz;
  const x0 = cx - W / 2, x1 = cx + W / 2, z0 = cz - D / 2, z1 = cz + D / 2;
  const eaveY = H + 0.02;
  const trimCol = color(o.trimTint || '#e8e4d8');

  const fascia = (a, b, yTop) => {
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) return;
    const yaw = Math.atan2(dx, dz) - Math.PI / 2;
    const m = M().makeTranslation((a.x + b.x) / 2, yTop - 0.11, (a.z + b.z) / 2);
    m.multiply(M().makeRotationY(yaw));
    put('trim', boxM(len, 0.22, 0.05), m, trimCol);
  };
  const gutter = (a, b, yTop) => {
    const dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.1) return;
    const yaw = Math.atan2(dx, dz) - Math.PI / 2;
    const g = new THREE.CylinderGeometry(0.055, 0.055, len, 7, 1, false, 0, Math.PI * 1.15);
    g.rotateZ(Math.PI / 2);
    const m = M().makeTranslation((a.x + b.x) / 2, yTop, (a.z + b.z) / 2);
    m.multiply(M().makeRotationY(yaw));
    put('metal', g, m, color('#8d8e89'));
  };

  if (o.type === 'hip') {
    const short = Math.min(W, D);
    const ridgeY = eaveY + (short / 2) * t;
    const inset = Math.max(0.5, short * 0.26);
    const alongX = W >= D;
    const rA = alongX ? V(x0 + inset, ridgeY, cz) : V(cx, ridgeY, z0 + inset);
    const rB = alongX ? V(x1 - inset, ridgeY, cz) : V(cx, ridgeY, z1 - inset);
    const cA = V(x0 - over, eaveY, z0 - over), cB = V(x1 + over, eaveY, z0 - over);
    const cC = V(x1 + over, eaveY, z1 + over), cD = V(x0 - over, eaveY, z1 + over);
    if (alongX) {
      put(roofMat, panel(cA, cB, rB, rA), M(), col);       // street-side slope
      put(roofMat, panel(cC, cD, rA, rB), M(), col);       // rear slope
      put(roofMat, panel(cB, cC, rB, rB), M(), col);       // end hips
      put(roofMat, panel(cD, cA, rA, rA), M(), col);
    } else {
      put(roofMat, panel(cB, cC, rB, rA), M(), col);
      put(roofMat, panel(cD, cA, rA, rB), M(), col);
      put(roofMat, panel(cA, cB, rA, rA), M(), col);
      put(roofMat, panel(cC, cD, rB, rB), M(), col);
    }
    // soffits under the four overhangs
    put('trim', panel(V(x0, H, z0), V(x1, H, z0), cB, cA), M(), color('#d9d3c5'));
    put('trim', panel(V(x1, H, z1), V(x0, H, z1), cD, cC), M(), color('#d9d3c5'));
    put('trim', panel(V(x0, H, z1), V(x0, H, z0), cA, cD), M(), color('#d9d3c5'));
    put('trim', panel(V(x1, H, z0), V(x1, H, z1), cC, cB), M(), color('#d9d3c5'));
    ridgeRun(ctx, world, { from: rA.clone(), to: rB.clone(), colour: o.tileTint });
    for (const [a, b] of [[rA, cA], [rB, cB], [rB, cC], [rA, cD]]) {
      ridgeRun(ctx, world, { from: a.clone(), to: b.clone(), colour: o.tileTint, scale: 0.94 });
    }
    for (const [a, b] of [[cA, cB], [cB, cC], [cC, cD], [cD, cA]]) {
      fascia(a, b, eaveY);
      gutter(a, b, eaveY - 0.08);
      if (tile) eaveTileRow(ctx, world, { from: a.clone(), to: b.clone(), colour: o.tileTint, yaw: Math.atan2(b.x - a.x, b.z - a.z) - Math.PI / 2 });
    }
  } else if (o.type === 'gable-x') {
    // ridge along X, so the street sees an eave: the commonest LA roof
    const ridgeY = eaveY + (D / 2) * t;
    const rA = V(x0 - over, ridgeY, cz), rB = V(x1 + over, ridgeY, cz);
    const eF0 = V(x0 - over, eaveY, z0 - over), eF1 = V(x1 + over, eaveY, z0 - over);
    const eB0 = V(x0 - over, eaveY, z1 + over), eB1 = V(x1 + over, eaveY, z1 + over);
    put(roofMat, panel(eF0, eF1, rB, rA), M(), col);
    put(roofMat, panel(eB1, eB0, rA, rB), M(), col);
    put('trim', panel(V(x0, H, z0), V(x1, H, z0), eF1, eF0), M(), color('#d9d3c5'));
    put('trim', panel(V(x1, H, z1), V(x0, H, z1), eB0, eB1), M(), color('#d9d3c5'));
    // gable ends, filled in wall material so the house is closed at the top
    addGable(ctx, world, V(x0, eaveY, z0), V(x0, eaveY, z1), V(x0, ridgeY, cz), V(-1, 0, 0), o.bucket, o.tint);
    addGable(ctx, world, V(x1, eaveY, z1), V(x1, eaveY, z0), V(x1, ridgeY, cz), V(1, 0, 0), o.bucket, o.tint);
    ridgeRun(ctx, world, { from: rA, to: rB, colour: o.tileTint });
    fascia(eF0, eF1, eaveY); fascia(eB1, eB0, eaveY);
    gutter(eF0, eF1, eaveY - 0.08); gutter(eB1, eB0, eaveY - 0.08);
    if (tile) {
      eaveTileRow(ctx, world, { from: eF0.clone(), to: eF1.clone(), colour: o.tileTint, yaw: Math.PI / 2 });
      eaveTileRow(ctx, world, { from: eB1.clone(), to: eB0.clone(), colour: o.tileTint, yaw: Math.PI / 2 });
    }
  } else {
    // front-gabled: the gable faces the street
    const ridgeY = eaveY + (W / 2) * t;
    const rA = V(cx, ridgeY, z0 - over), rB = V(cx, ridgeY, z1 + over);
    const eL0 = V(x0 - over, eaveY, z0 - over), eL1 = V(x0 - over, eaveY, z1 + over);
    const eR0 = V(x1 + over, eaveY, z0 - over), eR1 = V(x1 + over, eaveY, z1 + over);
    put(roofMat, panel(eL0, rA, rB, eL1), M(), col);
    put(roofMat, panel(rA, eR0, eR1, rB), M(), col);
    put('trim', panel(V(x0, H, z1), V(x0, H, z0), eL0, eL1), M(), color('#d9d3c5'));
    put('trim', panel(V(x1, H, z0), V(x1, H, z1), eR1, eR0), M(), color('#d9d3c5'));
    addGable(ctx, world, V(x0, eaveY, z0), V(x1, eaveY, z0), V(cx, ridgeY, z0), V(0, 0, -1), o.bucket, o.tint);
    addGable(ctx, world, V(x1, eaveY, z1), V(x0, eaveY, z1), V(cx, ridgeY, z1), V(0, 0, 1), o.bucket, o.tint);
    ridgeRun(ctx, world, { from: rA, to: rB, colour: o.tileTint });
    fascia(eL0, eL1, eaveY); fascia(eR1, eR0, eaveY);
    gutter(eL0, eL1, eaveY - 0.08); gutter(eR1, eR0, eaveY - 0.08);
    if (tile) {
      eaveTileRow(ctx, world, { from: eL0.clone(), to: eL1.clone(), colour: o.tileTint, yaw: 0 });
      eaveTileRow(ctx, world, { from: eR1.clone(), to: eR0.clone(), colour: o.tileTint, yaw: 0 });
    }
  }
}

// ---------------------------------------------------------------- one house
export function buildHouse(ctx, world) {
  const { addMerge, color } = ctx;
  const spec = world.spec;
  const rnd = mulberry32(spec.seed >>> 0);
  const toWorld = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyMatrix4(world.frame);
  const worldYaw = (yaw) => (spec.yaw || 0) + yaw;
  const lotW = spec.lotWidth ?? 16;
  const setback = spec.setback ?? 6.0;
  const storeys = rnd() < 0.22 ? 1 : 2;
  const gH = lerp(3.05, 3.35, rnd());
  const uH = lerp(2.85, 3.05, rnd());
  const wallH = storeys === 2 ? gH + uH : gH + 0.4;

  const sideYard = lerp(1.7, 2.9, rnd());
  const houseW = Math.min(lotW - sideYard * 2, lerp(9.6, 13.0, rnd()));
  const houseD = lerp(8.6, 11.4, rnd());
  const xc = (rnd() - 0.5) * Math.max(0, lotW - houseW - sideYard * 2) * 0.8;
  const z0 = setback;
  const cz = z0 + houseD / 2;

  const wallType = rnd() < 0.68 ? 'stucco' : (rnd() < 0.62 ? 'clapboard' : 'stone');
  const tint = wallType === 'clapboard' ? pickFrom(CLAP_TINTS, rnd) : pickFrom(STUCCO_TINTS, rnd);
  const trimTint = pickFrom(TRIM_TINTS, rnd);
  const roofMat = rnd() < 0.55 ? 'rooftile' : 'shingle';
  const tile = roofMat === 'rooftile';
  const tileTint = pickFrom(ROOF_TINTS, rnd);
  const roofType = storeys === 1
    ? pickFrom(['hip', 'gable-x', 'gable-z'], rnd)
    : pickFrom(['gable-x', 'gable-x', 'hip', 'gable-z'], rnd);
  const pitch = tile ? lerp(20, 27, rnd()) : lerp(28, 38, rnd());

  const garageKind = houseW > 10.4 && rnd() < 0.5 ? 'front' : (rnd() < 0.65 ? 'side' : 'detached');
  const garageW = lerp(3.2, 3.9, rnd());
  const garageH = lerp(2.75, 3.0, rnd());
  const garageSide = rnd() < 0.5 ? -1 : 1;
  const number = 100 + ((rnd() * 8900) | 0);

  // ---------------------------------------------------------------- openings
  const wt = 0.26;
  const doorW = 1.06, doorH = 2.12;
  const EPS = 0.006;                                  // a hole must sit strictly inside the wall outline
  const doorX = garageKind === 'front'
    ? houseW / 2 - garageSide * (garageW / 2 + 1.6)
    : lerp(houseW * 0.30, houseW * 0.62, rnd());
  const frontHoles = [{ x0: doorX - doorW / 2, x1: doorX + doorW / 2, y0: EPS, y1: doorH }];
  const backHoles = [], leftHoles = [], rightHoles = [];
  const frontWindows = [], backWindows = [];
  let gDoorX = 0;
  if (garageKind === 'front') {
    gDoorX = garageSide > 0 ? houseW - garageW / 2 - 0.5 : garageW / 2 + 0.5;
    frontHoles.push({ x0: gDoorX - garageW / 2, x1: gDoorX + garageW / 2, y0: EPS, y1: garageH });
  }

  const winTypes = [
    { w: 0.95, h: 1.62 }, { w: 1.25, h: 1.62 }, { w: 1.85, h: 1.55 }, { w: 1.25, h: 1.15 },
  ];
  // windows are laid out in wall coordinates (0..width) and kept clear of the openings already there
  // Windows go into the gaps a wall actually has, not at fixed fractions of its length: with a door
  // at the centre, fixed fractions collide with it and the elevation ends up blank.
  const addRow = (holes, list, y, width, avoid) => {
    let spans = [[0.55, width - 0.55]];
    const blocks = holes
      .filter((h) => y + 0.25 < h.y1 && y + 2.0 > h.y0)
      .map((h) => [h.x0 - 0.5, h.x1 + 0.5]);
    for (const [bx0, bx1] of blocks) {
      const next = [];
      for (const [a, b] of spans) {
        if (bx1 <= a || bx0 >= b) { next.push([a, b]); continue; }
        if (bx0 > a) next.push([a, bx0]);
        if (bx1 < b) next.push([bx1, b]);
      }
      spans = next;
    }
    for (const [a, b] of spans) {
      const room = b - a;
      if (room < 1.25) continue;
      const ty = winTypes[(rnd() * winTypes.length) | 0];
      const w = Math.min(ty.w, room - 0.4);
      const hh = w < ty.w - 0.04 ? ty.h * Math.max(0.75, w / ty.w) : ty.h;
      const cxw = a + room / 2;
      holes.push({ x0: cxw - w / 2, x1: cxw + w / 2, y0: y, y1: y + hh });
      list.push({ x: cxw, y, w, h: hh });
    }
  };
  addRow(frontHoles, frontWindows, 0.95, houseW);
  if (storeys === 2) {
    addRow(frontHoles, frontWindows, gH + 0.85, houseW);
  }
  addRow(backHoles, backWindows, 0.95, houseW);
  if (storeys === 2) addRow(backHoles, backWindows, gH + 0.85, houseW);
  const leftWin = [], rightWin = [];
  addRow(leftHoles, leftWin, 1.0, houseD);
  addRow(rightHoles, rightWin, 1.0, houseD);
  if (storeys === 2) { addRow(leftHoles, leftWin, gH + 0.85, houseD); addRow(rightHoles, rightWin, gH + 0.85, houseD); }

  const wx0 = xc - houseW / 2, wx1 = xc + houseW / 2, wz1 = z0 + houseD;
  addWall(ctx, world, { bucket: wallType, width: houseW, height: wallH, holes: frontHoles, thickness: wt, x: wx0, z: z0, yaw: 0, tint });
  addWall(ctx, world, { bucket: wallType, width: houseW, height: wallH, holes: backHoles, thickness: wt, x: wx1, z: wz1, yaw: Math.PI, tint });
  addWall(ctx, world, { bucket: wallType, width: houseD, height: wallH, holes: leftHoles, thickness: wt, x: wx0, z: wz1, yaw: Math.PI / 2, tint });
  addWall(ctx, world, { bucket: wallType, width: houseD, height: wallH, holes: rightHoles, thickness: wt, x: wx1, z: z0, yaw: -Math.PI / 2, tint });

  // plinth: a stucco base that meets the ground, slightly proud of the wall
  const plinthCol = color('#c9c1b0');
  for (const [px, pz, pw, pd] of [
    [xc, z0 - 0.04, houseW + 0.16, 0.08], [xc, wz1 + 0.04, houseW + 0.16, 0.08],
    [wx0 - 0.04, cz, 0.08, houseD], [wx1 + 0.04, cz, 0.08, houseD],
  ]) {
    const m = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(px, 0.175, pz));
    addMerge('caststone', boxM(pw, 0.35, pd), m, plinthCol);
  }

  // wall-base grime: the band that makes a wall sit in its garden instead of on it
  {
    const g = (x0, x1, z, yaw) => {
      const m = new THREE.Matrix4().makeRotationY(yaw);
      m.setPosition((x0 + x1) / 2, 0, z);
      const geo = panel(V(x0 - (x0 + x1) / 2, 0.0, 0), V(x1 - (x0 + x1) / 2, 0.0, 0), V(x1 - (x0 + x1) / 2, 0.95, 0), V(x0 - (x0 + x1) / 2, 0.95, 0));
      addMerge('grime', geo, new THREE.Matrix4().multiplyMatrices(world.frame, m), color('#ffffff'), [1, 1]);
    };
    g(wx0, wx1, z0 - 0.012, Math.PI);
    g(wz1, z0, wx0 - 0.012, -Math.PI / 2);
    g(z0, wz1, wx1 + 0.012, Math.PI / 2);
  }

  // downpipes at the two front corners, carried on brackets to the plinth
  for (const sgn of [-1, 1]) {
    const dx = wx0 + (sgn < 0 ? 0.12 : houseW - 0.12);
    const dz = z0 - 0.08;
    const H = wallH - 0.2;
    const pm = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(dx, H / 2, dz));
    addMerge('metal', new THREE.CylinderGeometry(0.05, 0.05, H, 8), pm, color('#8a8b86'));
    for (let i = 0; i < 3; i++) {
      const bm = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(dx, 0.5 + i * (H / 3), dz + 0.03));
      addMerge('metal', boxM(0.05, 0.05, 0.09), bm, color('#7c7d78'));
    }
    // the shoe at the bottom, kicking the water onto the paving
    const sm = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(dx, 0.18, dz - 0.07));
    sm.multiply(new THREE.Matrix4().makeRotationX(0.5));
    addMerge('metal', new THREE.CylinderGeometry(0.05, 0.06, 0.26, 8), sm, color('#8a8b86'));
  }
  // two louvred wall vents, the sort every stucco house has
  for (let i = 0; i < 2; i++) {
    const vx = wx0 + 1.4 + i * (houseW - 2.8);
    const vy = storeys === 2 ? gH - 0.35 : wallH - 0.5;
    const vm = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(vx, vy, z0 - 0.02));
    addMerge('iron', boxM(0.34, 0.22, 0.06), vm, color('#6f7069'));
    for (let k = 0; k < 4; k++) {
      const lm = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(vx, vy - 0.07 + k * 0.045, z0 - 0.055));
      addMerge('iron', boxM(0.30, 0.012, 0.02), lm, color('#8b8c85'));
    }
  }

  // ---------------------------------------------------------------- roof
  addRoof(ctx, world, {
    type: roofType, w: houseW, d: houseD, wallH, cx: xc, cz, pitch, material: roofMat,
    tint, bucket: wallType, trimTint, tile, tileTint,
  });

  // ---------------------------------------------------------------- opening transforms
  // windowUnit / doorUnit / garageUnit are built with local +Z out of the wall, centred on the wall
  // thickness, so each wall hands back a matrix that puts that frame on the opening.
  const frontM = (x, y) => {
    const m = new THREE.Matrix4().makeRotationY(Math.PI);
    m.setPosition(x, y, z0 + wt / 2);
    return m;
  };
  const backM = (x, y) => new THREE.Matrix4().makeTranslation(x, y, wz1 - wt / 2);
  const sideM = (side, z, y) => {
    const m = new THREE.Matrix4().makeRotationY(side > 0 ? Math.PI / 2 : -Math.PI / 2);
    m.setPosition(side > 0 ? wx1 - wt / 2 : wx0 + wt / 2, y, z);
    return m;
  };

  const shut = rnd() < 0.42;
  const shutCol = pickFrom(SHUTTER_TINTS, rnd);
  for (const win of frontWindows) {
    const w = { frame: world.frame, m: frontM(wx0 + win.x, win.y + win.h / 2) };
    windowUnit(ctx, w, { w: win.w, h: win.h, depth: wt, trim: trimTint });
    if (shut && win.y < gH) windowShutters(ctx, w, { w: win.w, h: win.h, depth: wt, colour: shutCol });
    if (rnd() < 0.15 && win.y < gH) windowBox(ctx, w, { w: win.w, h: win.h, depth: wt });
  }
  for (const win of backWindows) {
    windowUnit(ctx, { frame: world.frame, m: backM(wx0 + win.x, win.y + win.h / 2) }, { w: win.w, h: win.h, depth: wt, trim: trimTint });
  }
  // the left wall runs from z1 down to z0; the right wall from z0 up to z1
  for (const win of leftWin) {
    windowUnit(ctx, { frame: world.frame, m: sideM(-1, wz1 - win.x, win.y + win.h / 2) }, { w: win.w, h: win.h, depth: wt, trim: trimTint });
  }
  for (const win of rightWin) {
    windowUnit(ctx, { frame: world.frame, m: sideM(1, z0 + win.x, win.y + win.h / 2) }, { w: win.w, h: win.h, depth: wt, trim: trimTint });
  }

  // front door, then the porch over it
  const doorLeaf = pickFrom(DOOR_TINTS, rnd);
  doorUnit(ctx, { frame: world.frame, m: frontM(wx0 + doorX, 0) }, { w: doorW, h: doorH, depth: wt, trim: trimTint, leaf: doorLeaf, number });
  {
    const pw = doorW + 2.0, pd = 1.55, py = doorH + 0.46;
    const px = wx0 + doorX;
    const F = world.frame;
    const put = (bucket, geo, m, c) => addMerge(bucket, geo, new THREE.Matrix4().multiplyMatrices(F, m), c);
    const tilt = new THREE.Matrix4().makeRotationX(-5 * D2R);
    const base = new THREE.Matrix4().makeTranslation(px, py, z0 - pd / 2 + 0.05);
    put(roofMat, boxM(pw + 0.16, 0.2, pd + 0.34), new THREE.Matrix4().multiplyMatrices(base, tilt), color(tileTint));
    const soff = new THREE.Matrix4().multiplyMatrices(base, new THREE.Matrix4().makeTranslation(0, -0.045, 0));
    put('trim', boxM(pw + 0.1, 0.02, pd + 0.3), soff, color('#efeade'));
    put('trim', boxM(pw + 0.18, 0.17, 0.045), new THREE.Matrix4().multiplyMatrices(base, new THREE.Matrix4().makeTranslation(0, -0.06, -(pd + 0.34) / 2)), color(trimTint));
    for (const sgn of [-1, 1]) {
      const fm = new THREE.Matrix4().multiplyMatrices(base, new THREE.Matrix4().makeTranslation(sgn * (pw + 0.16) / 2, -0.06, 0));
      put('trim', boxM(0.045, 0.17, pd + 0.34), fm, color(trimTint));
      const postM = new THREE.Matrix4().makeTranslation(px + sgn * (pw / 2 - 0.14), py / 2 - 0.06, z0 - pd + 0.2);
      put('trim', boxM(0.15, py - 0.06, 0.15), postM, color(trimTint));
      put('caststone', boxM(0.24, 0.16, 0.24), new THREE.Matrix4().makeTranslation(px + sgn * (pw / 2 - 0.14), 0.08, z0 - pd + 0.2), color('#c6bfaf'));
    }
    put('trim', boxM(pw - 0.1, 0.19, 0.13), new THREE.Matrix4().makeTranslation(px, py - 0.13, z0 - pd + 0.2), color(trimTint));
    put('caststone', boxM(doorW + 1.1, 0.12, 0.6), new THREE.Matrix4().makeTranslation(px, 0.06, z0 - 0.26), color('#c6bfaf'));
  }

  // ---------------------------------------------------------------- garage volume
  let garage = null;
  if (garageKind === 'side') {
    const gx = xc + garageSide * (houseW / 2 + garageW / 2);
    const gz0 = z0 - lerp(0.5, 1.7, rnd());
    const gz1 = gz0 + 6.2;
    const gh = garageH + 0.18;
    const innerSide = -garageSide;                    // the wall that faces the house
    addWall(ctx, world, { bucket: wallType, width: garageW, height: gh, holes: [{ x0: 0.28, x1: garageW - 0.28, y0: EPS, y1: garageH }], thickness: wt, x: gx - garageW / 2, z: gz0, yaw: 0, tint });
    addWall(ctx, world, { bucket: wallType, width: garageW, height: gh, holes: [], thickness: wt, x: gx + garageW / 2, z: gz1, yaw: Math.PI, tint });
    addWall(ctx, world, { bucket: wallType, width: 6.2, height: gh, holes: [], thickness: wt, x: gx + innerSide * garageW / 2, z: gz1, yaw: innerSide > 0 ? -Math.PI / 2 : Math.PI / 2, tint });
    addWall(ctx, world, { bucket: wallType, width: 6.2, height: gh, holes: [], thickness: wt, x: gx - innerSide * garageW / 2, z: gz0, yaw: innerSide > 0 ? Math.PI / 2 : -Math.PI / 2, tint });
    addRoof(ctx, world, {
      type: 'hip', w: garageW + 0.1, d: 6.3, wallH: gh, cx: gx, cz: gz0 + 3.1, pitch: Math.min(pitch, 22),
      material: roofMat, tint, bucket: wallType, trimTint, tile, tileTint,
    });
    garageUnit(ctx, { frame: world.frame, m: frontM(gx, 0) }, { w: garageW - 0.56, h: garageH, depth: wt, trim: trimTint, leaf: '#f2efe6', glazed: rnd() < 0.3 });
    garage = { x: gx, z0: gz0, w: garageW, kind: 'side' };
  } else if (garageKind === 'front') {
    garageUnit(ctx, { frame: world.frame, m: frontM(wx0 + gDoorX, 0) }, { w: garageW, h: garageH, depth: wt, trim: trimTint, leaf: '#f2efe6', glazed: rnd() < 0.3 });
    garage = { x: wx0 + gDoorX, z0, w: garageW, kind: 'front' };
  } else {
    const gx = xc + garageSide * (houseW / 2 + 2.9);
    const gz = z0 + houseD * 0.5;
    addWall(ctx, world, { bucket: wallType, width: 3.7, height: garageH + 0.2, holes: [{ x0: 0.35, x1: 3.35, y0: EPS, y1: garageH }], thickness: wt, x: gx - 1.85, z: gz, yaw: 0, tint });
    addWall(ctx, world, { bucket: wallType, width: 3.7, height: garageH + 0.2, holes: [], thickness: wt, x: gx + 1.85, z: gz + 5.4, yaw: Math.PI, tint });
    addWall(ctx, world, { bucket: wallType, width: 5.4, height: garageH + 0.2, holes: [], thickness: wt, x: gx - 1.85, z: gz + 5.4, yaw: Math.PI / 2, tint });
    addWall(ctx, world, { bucket: wallType, width: 5.4, height: garageH + 0.2, holes: [], thickness: wt, x: gx + 1.85, z: gz, yaw: -Math.PI / 2, tint });
    addRoof(ctx, world, {
      type: 'gable-x', w: 3.8, d: 5.5, wallH: garageH + 0.2, cx: gx, cz: gz + 2.7, pitch: 24,
      material: roofMat, tint, bucket: wallType, trimTint, tile, tileTint,
    });
    garageUnit(ctx, { frame: world.frame, m: frontM(gx, 0) }, { w: 3.0, h: garageH, depth: wt, trim: trimTint, leaf: '#f2efe6', glazed: rnd() < 0.3 });
    garage = { x: gx, z0: gz, w: 3.7, kind: 'detached' };
  }
  world.garage = garage;

  // ---------------------------------------------------------------- hard surfaces
  const driveW = garage.w + 0.3;
  const driveX = garage.x;
  const driveEnd = garage.kind === 'detached' ? garage.z0 + 0.2 : z0 + 0.1;
  {
    const m = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(driveX, 0.05, driveEnd / 2));
    addMerge('concrete', boxM(driveW, 0.1, driveEnd), m, color('#c4beb0'));
    for (let z = 2.4; z < driveEnd - 0.5; z += 2.4) {
      const jm = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(driveX, 0.101, z));
      addMerge('concrete', boxM(driveW, 0.005, 0.022), jm, color('#9b958a'));
    }
  }
  const pathW = 1.15;
  const pathX = wx0 + doorX;
  {
    const len = z0 - 0.35;
    const m = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(pathX, 0.045, len / 2 + 0.2));
    addMerge('concrete', boxM(pathW, 0.09, len), m, color('#c8c2b4'));
    for (let z = 1.25; z < len - 0.3; z += 1.25) {
      const jm = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(pathX, 0.091, z + 0.2));
      addMerge('concrete', boxM(pathW, 0.005, 0.018), jm, color('#a09a8e'));
    }
  }

  // ---------------------------------------------------------------- lawn
  const lotL = -lotW / 2 + 0.25, lotR = lotW / 2 - 0.25;
  const lawn = (a, b, za, zb) => {
    if (b - a < 0.25 || zb - za < 0.25) return;
    const m = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation((a + b) / 2, 0.02, (za + zb) / 2));
    m.multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
    // the plane's UVs are 0..1, so scale them into metres or the grass grain stretches over the yard
    addMerge('lawn', new THREE.PlaneGeometry(b - a, zb - za), m, color('#ffffff'), [b - a, zb - za]);
  };
  // the front yard, minus the drive and the path
  const cuts = [[driveX - driveW / 2 - 0.12, driveX + driveW / 2 + 0.12], [pathX - pathW / 2 - 0.12, pathX + pathW / 2 + 0.12]]
    .sort((p, q) => p[0] - q[0]);
  let cursor = lotL;
  const frontZ0 = 0.08, frontZ1 = z0 - 0.12;
  for (const [a, b] of cuts) {
    if (a > cursor) lawn(cursor, Math.min(a, lotR), frontZ0, frontZ1);
    cursor = Math.max(cursor, b);
  }
  if (cursor < lotR) lawn(cursor, lotR, frontZ0, frontZ1);
  // side yards, so a gap between houses is grass and not bare ground
  if (wx0 - lotL > 0.5) lawn(lotL, wx0 - 0.35, z0, Math.min(wz1, z0 + 14));
  if (lotR - wx1 > 0.5) lawn(wx1 + 0.35, lotR, z0, Math.min(wz1, z0 + 14));

  // planting bed along the house front
  {
    const bedD = 0.9;
    const m = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(xc, 0.03, z0 - bedD / 2 - 0.02));
    m.multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2));
    addMerge('earth', new THREE.PlaneGeometry(houseW + 0.5, bedD), m, color('#4a3f33'), [houseW + 0.5, bedD]);
  }

  // ---------------------------------------------------------------- front boundary
  const plantRnd = mulberry32((spec.seed ^ 0x9e3779b9) >>> 0);
  const gateW = 1.25;
  const frontKind = rnd();
  if (frontKind < 0.45) {
    const wallH2 = lerp(0.52, 0.78, rnd());
    for (const [a, b] of [[lotL, pathX - gateW / 2 - 0.35], [pathX + gateW / 2 + 0.35, lotR]]) {
      if (b - a < 0.6) continue;
      const m = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation((a + b) / 2, wallH2 / 2, 0.24));
      addMerge(wallType, boxM(b - a, wallH2, 0.22), m, color(tint));
      const cm = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation((a + b) / 2, wallH2 + 0.04, 0.24));
      addMerge('caststone', boxM(b - a + 0.06, 0.08, 0.3), cm, color('#cfc8b8'));
      // piers break the run and carry the gate
      const piers = Math.max(2, Math.round((b - a) / 4.2) + 1);
      for (let k = 0; k < piers; k++) {
        const px2 = a + (k / (piers - 1)) * (b - a);
        const pm = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(px2, (wallH2 + 0.28) / 2, 0.24));
        addMerge('caststone', boxM(0.34, wallH2 + 0.28, 0.34), pm, color('#cdc6b6'));
        const capm = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(px2, wallH2 + 0.32, 0.24));
        addMerge('caststone', boxM(0.42, 0.07, 0.42), capm, color('#c4bdad'));
      }
    }
    // the wall's own grime, and planting that comes over the top so the garden reads from the street
    for (const [a, b] of [[lotL, pathX - gateW / 2 - 0.35], [pathX + gateW / 2 + 0.35, lotR]]) {
      if (b - a < 0.6) continue;
      const g2 = panel(V(a - (a + b) / 2, 0, 0), V(b - (a + b) / 2, 0, 0), V(b - (a + b) / 2, 0.55, 0), V(a - (a + b) / 2, 0.55, 0));
      const g2m = new THREE.Matrix4().makeRotationY(Math.PI);
      g2m.setPosition((a + b) / 2, 0, 0.128);
      addMerge('grime', g2, new THREE.Matrix4().multiplyMatrices(world.frame, g2m), color('#ffffff'));
      const nsh = Math.max(2, Math.round((b - a) / 1.5));
      for (let k = 0; k < nsh; k++) {
        const sx = a + (k + 0.5) * (b - a) / nsh;
        const bw = toWorld(sx, 0, 0.85);
        ctx.veg.request('shrub', { x: bw.x, y: bw.y, z: bw.z, radius: lerp(0.35, 0.6, rnd()), seed: (k * 613 + 3) | 0, kind: 'shrub' });
      }
      for (let k = 0; k < Math.round((b - a) / 1.1); k++) {
        flowers(ctx, world, { x: a + (k + 0.5) * (b - a) / Math.round((b - a) / 1.1), z: 0.62, scale: lerp(0.55, 0.9, rnd()), tint: pickFrom(FLOWER_TINTS, rnd), yaw: rnd() * 3.14 });
      }
    }
    const gm = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(pathX, 0, 0.24));
    for (const yy of [1.02, 0.18]) addMerge('metal', boxM(gateW, 0.055, 0.045), new THREE.Matrix4().multiplyMatrices(gm, new THREE.Matrix4().makeTranslation(0, yy, 0)), color('#3c3a36'));
    for (let i = 0; i < 8; i++) {
      const x = -gateW / 2 + 0.08 + i * (gateW - 0.16) / 7;
      addMerge('metal', boxM(0.022, 0.95, 0.022), new THREE.Matrix4().multiplyMatrices(gm, new THREE.Matrix4().makeTranslation(x, 0.6, 0)), color('#3c3a36'));
    }
  } else if (frontKind < 0.85) {
    const hh = lerp(0.8, 1.35, rnd());
    for (const [a, b] of [[lotL + 0.2, pathX - gateW / 2 - 0.2], [pathX + gateW / 2 + 0.2, lotR - 0.2]]) {
      if (b - a < 0.8) continue;
      hedgeRun(ctx, world, { from: V(a, 0, 0.55), to: V(b, 0, 0.55), height: hh });
    }
    for (const s of [-1, 1]) {
      const pm = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(pathX + s * (gateW / 2 + 0.22), 0.6, 0.42));
      addMerge('caststone', boxM(0.36, 1.2, 0.36), pm, color('#c9c2b2'));
    }
  } else {
    const fh = 1.0;
    for (const [a, b] of [[lotL, pathX - gateW / 2], [pathX + gateW / 2, lotR]]) {
      const n = Math.max(2, Math.round((b - a) / 0.19));
      for (let i = 0; i < n; i++) {
        const x = a + (i + 0.5) * (b - a) / n;
        const m = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(x, fh / 2, 0.36));
        addMerge('trim', boxM(0.09, fh, 0.03), m, color('#eae5d8'));
      }
      const rm = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation((a + b) / 2, fh * 0.28, 0.33));
      addMerge('trim', boxM(b - a, 0.07, 0.04), rm, color('#eae5d8'));
    }
  }

  // ---------------------------------------------------------------- planting
  const shrubTints = ['#c8d8c0', '#d8e8d0', '#bcd0b4', '#e2eedc', '#cbdcc4'];
  for (let i = 0; i < 7; i++) {
    const x = wx0 + 0.7 + (i + plantRnd() * 0.6) * (houseW - 1.4) / 7;
    if (Math.abs(x - pathX) < 1.2) continue;
    const sw = toWorld(x, 0, z0 - 0.52 - plantRnd() * 0.25);
    ctx.veg.request('shrub', { x: sw.x, y: sw.y, z: sw.z, radius: lerp(0.45, 0.85, plantRnd()), seed: (i * 977 + 5) | 0, kind: 'shrub' });
  }
  for (let i = 0; i < 10; i++) {
    const x = wx0 + 0.5 + plantRnd() * (houseW - 1.0);
    if (Math.abs(x - pathX) < 0.95) continue;
    flowers(ctx, world, { x, z: z0 - 0.44 - plantRnd() * 0.22, scale: lerp(0.7, 1.15, plantRnd()), tint: pickFrom(FLOWER_TINTS, plantRnd), yaw: plantRnd() * 3.14 });
  }
  // vegetation is not this module's to build: it asks, in world coordinates, and the vegetation
  // module answers. Local -> world through the house frame, so a plant lands in its own garden.
  const nTrees = rnd() < 0.72 ? 1 : 2;
  for (let i = 0; i < nTrees; i++) {
    const side = i === 0 ? (rnd() < 0.5 ? -1 : 1) : (i % 2 ? -1 : 1);
    const tx = xc + side * lerp(lotW * 0.24, lotW * 0.42, rnd());
    if (Math.abs(tx - driveX) < driveW / 2 + 1.3) continue;
    if (Math.abs(tx - pathX) < pathW / 2 + 1.3) continue;
    if (tx < lotL + 1 || tx > lotR - 1) continue;
    const tw = toWorld(tx, 0, lerp(1.9, Math.max(2.1, z0 - 1.7), rnd()));
    ctx.veg.request('tree', {
      x: tw.x, y: tw.y, z: tw.z,
      height: lerp(6.0, 9.2, rnd()),
      kind: rnd() < 0.55 ? 'broadleaf' : 'columnar',
      seed: (rnd() * 1e6) | 0,
      yaw: worldYaw(rnd() * 6.28),
      radius: lerp(1.9, 2.7, rnd()),
      tint: rnd() < 0.15 ? '#cdbce4' : '#ffffff',
    });
  }

  // the height of the finished roof at a point on the footprint: a rooftop unit has to sit on this,
  // not on the wall head, or it ends up half inside the roof
  const ridgeY = wallH + 0.02 + ((roofType === 'gable-z' ? houseW : houseD) / 2) * Math.tan(pitch * D2R);
  const roofYAt = (px, pz) => {
    if (roofType === 'gable-x') return ridgeY - Math.abs(pz - cz) * Math.tan(pitch * D2R);
    if (roofType === 'gable-z') return ridgeY - Math.abs(px - xc) * Math.tan(pitch * D2R);
    const d = Math.min(Math.abs(px - xc) / (houseW / 2), Math.abs(pz - cz) / (houseD / 2));
    return ridgeY - (1 - d) * Math.min(houseW, houseD) / 2 * Math.tan(pitch * D2R);
  };

  // ---------------------------------------------------------------- fittings
  mailbox(ctx, { frame: world.frame, m: new THREE.Matrix4().makeTranslation(driveX - driveW / 2 - 0.5, 0, 0.6) }, { h: 1.0 });
  hoseReel(ctx, { frame: world.frame, m: new THREE.Matrix4().makeTranslation(wx1 + 0.05, 0.75, z0 + 2.2) }, {});
  meterBox(ctx, { frame: world.frame, m: new THREE.Matrix4().makeTranslation(wx0 - 0.05, 1.35, z0 + 1.4) }, {});
  // Rooftop services sit on the roof they are on: a curb, a steel stand, then the unit. Placed at
  // the wall head they end up buried in the slope, which is what the grey slab on the ridge was.
  const unit = (ux, uz, w, hh) => {
    const ry = roofYAt(ux, uz);
    const curb = new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(ux, ry + 0.09, uz));
    addMerge('caststone', boxM(w + 0.16, 0.18, 0.5), curb, color('#c3bcac'));
    condenser(ctx, { frame: world.frame, m: new THREE.Matrix4().makeTranslation(ux, ry + 0.18 + hh / 2, uz) }, { w, h: hh });
  };
  if (storeys === 2) {
    unit(xc + houseW * 0.24, cz + houseD * 0.14, 0.86, 0.72);
    if (rnd() < 0.5) unit(xc - houseW * 0.26, cz + houseD * 0.2, 0.7, 0.6);
  } else {
    condenser(ctx, { frame: world.frame, m: new THREE.Matrix4().makeTranslation(wx1 + 0.85, 0.12, z0 + houseD * 0.6) }, { w: 0.8, h: 0.7 });
  }
  if (rnd() < 0.24) {
    const tx = xc - houseW * 0.22, tz = cz - houseD * 0.30;   // off the ridge, on the rear slope
    const ty = roofYAt(tx, tz);
    addMerge('caststone', boxM(1.3, 0.18, 1.3), new THREE.Matrix4().multiplyMatrices(world.frame, new THREE.Matrix4().makeTranslation(tx, ty + 0.09, tz)), color('#c3bcac'));
    waterTank(ctx, { frame: world.frame, m: new THREE.Matrix4().makeTranslation(tx, ty + 0.2, tz) }, { r: 0.5, h: 1.35 });
  }

  if (rnd() < 0.6) {
    const zCar = Math.max(2.4, Math.min(garage.kind === 'detached' ? garage.z0 - 2.4 : z0 - 2.6, 4.8));
    car(ctx, { frame: world.frame, m: new THREE.Matrix4().makeTranslation(garage.x, 0, zCar) }, {
      colour: pickFrom(CAR_TINTS, rnd), variant: rnd() < 0.35 ? 1 : 0,
    });
  }
  return { wallType, tint, storeys, roofType, roofMat, garageKind };
}
