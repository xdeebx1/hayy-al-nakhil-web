// The Sphinx: a recumbent lion with a human head, carved from the bedrock knoll, in its quarry
// hollow. 73 m from paw to tail, 19 m wide, 20 m from base to the top of the head, facing east,
// and no nose, because it was broken off in the 14th century and every visitor knows what is missing.
//
// It is built as ONE surface: a side silhouette swept with a width function, so the head, the nemes
// headdress, the lappets, the chest and the body are the same continuous skin. Nothing is stacked.
import { MON } from './geo.js';
import { hash3, mulberry } from './build.js';

const TAU = Math.PI * 2;

// The side outline, tail (west, -x) to paw tips (east, +x). These are the proportions that make the
// animal readable at a glance: a long low body, a high shoulder, a small head held forward, paws out.
const PROFILE = [
  [-36.0, 0.0], [-36.0, 7.6], [-33.0, 9.4], [-28.0, 11.3], [-22.0, 12.5], [-16.0, 12.1],
  [-10.0, 11.4], [-4.0, 10.7], [1.5, 10.4], [5.5, 10.6], [7.5, 11.8], [8.6, 14.6],
  [9.6, 17.3], [11.4, 19.4], [14.2, 20.0], [17.2, 19.2], [19.2, 17.0], [20.4, 13.9],
  [21.2, 10.4], [22.2, 6.6], [23.4, 4.0], [26.0, 3.5], [31.0, 3.35], [36.5, 3.2],
  [36.5, 0.0],
];

function topAt(x) {
  for (let i = 0; i < PROFILE.length - 1; i++) {
    const a = PROFILE[i], b = PROFILE[i + 1];
    if (x >= a[0] && x <= b[0]) {
      const t = (x - a[0]) / (b[0] - a[0] || 1);
      return a[1] + (b[1] - a[1]) * t;
    }
  }
  return 0;
}

// Half width of the mass at (x, y): the body is broad, the headdress flares over the shoulders and
// narrows to the crown, the paws are narrower than the body.
function halfWidth(x, y) {
  const body = 9.5 - 1.1 * Math.min(1, Math.max(0, (x + 36) / 60));
  const headT = Math.min(1, Math.max(0, (y - 9.0) / 10.5));
  const head = 6.6 - 3.9 * headT * headT;                 // 6.6 at the lappets, 2.7 at the crown
  const k = Math.min(1, Math.max(0, (x - 2.5) / 6.5));    // body -> head blend
  let w = body * (1 - k) + head * k;
  if (x > 20.5) w = Math.min(w, 5.2);                     // forelegs, both paws together
  if (x > 33) w = Math.min(w, 4.4);
  return Math.max(0.6, w);
}

export function addSphinx(Brock, Bmason, Bgran) {
  const sx = MON.sphinx.x, sz = MON.sphinx.z, by = MON.sphinx.baseY;
  const stone = [1.0, 0.97, 0.9];

  const XS = 56, RING = 30;
  const x0 = -36, x1 = 36.5;
  const rings = [];
  for (let i = 0; i <= XS; i++) {
    const x = x0 + (x1 - x0) * (i / XS);
    const top = topAt(x);
    const ring = [];
    for (let j = 0; j < RING; j++) {
      const t = (j / RING) * TAU;
      const sy = Math.sin(t), cz = Math.cos(t);
      // vertical placement: the ring wraps the mass from the ground on one side to the ground on the other
      const y = (top / 2) * (1 + sy);
      const w = halfWidth(x, y);
      // squared-off rather than a circle: a carved block, not a balloon
      const z = Math.sign(cz) * Math.pow(Math.abs(cz), 0.62) * w;
      const wob = (hash3(i * 1.7, j * 2.3, 7) - 0.5) * 0.30;
      ring.push([sx + x, by + Math.max(0, y + wob), sz + z + wob * 0.5]);
    }
    rings.push(ring);
  }
  const uv = (p) => [(p[0] + p[2]) / 7.5, p[1] / 7.5];
  for (let i = 0; i < XS; i++) {
    for (let j = 0; j < RING; j++) {
      const j2 = (j + 1) % RING;
      const a = rings[i][j], b = rings[i][j2], c = rings[i + 1][j2], d = rings[i + 1][j];
      Brock.quad(a, b, c, d, [uv(a), uv(b), uv(c), uv(d)], stone, [0, 0, 0]);
    }
  }
  // caps: the tail end and the front of the paws
  for (const [ring, dir] of [[rings[0], [-1, 0, 0]], [rings[XS], [1, 0, 0]]]) {
    for (let j = 1; j < RING - 1; j++) {
      Brock.tri(ring[0], ring[j], ring[j + 1], uv(ring[0]), uv(ring[j]), uv(ring[j + 1]), stone, dir);
    }
  }

  const box = (B, cx, cy, cz, ax, ay, az, col, uvS = 5) => {
    const X0 = cx - ax / 2, X1 = cx + ax / 2, Y0 = cy, Y1 = cy + ay, Z0 = cz - az / 2, Z1 = cz + az / 2;
    const u = (p) => [(p[0] + p[2]) / uvS, p[1] / uvS];
    const q = (a, b, c, d, o) => B.quad(a, b, c, d, [u(a), u(b), u(c), u(d)], col, o);
    q([X0, Y0, Z0], [X1, Y0, Z0], [X1, Y1, Z0], [X0, Y1, Z0], [0, 0, -1]);
    q([X1, Y0, Z1], [X0, Y0, Z1], [X0, Y1, Z1], [X1, Y1, Z1], [0, 0, 1]);
    q([X1, Y0, Z0], [X1, Y0, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [1, 0, 0]);
    q([X0, Y0, Z1], [X0, Y0, Z0], [X0, Y1, Z0], [X0, Y1, Z1], [-1, 0, 0]);
    q([X0, Y1, Z0], [X1, Y1, Z0], [X1, Y1, Z1], [X0, Y1, Z1], [0, 1, 0]);
  };

  // ---- the face: brow ridge, cheeks, the broken nose as a shallow cavity, the mouth line, the eyes
  const faceX = sx + 19.4;
  box(Brock, faceX, by + 14.6, sz, 0.9, 1.0, 4.0, [1.05, 1.02, 0.95], 3.6);          // brow
  box(Brock, faceX + 0.2, by + 11.8, sz, 0.6, 3.0, 3.3, [1.0, 0.97, 0.9], 3.6);      // face plane
  box(Brock, faceX + 0.5, by + 12.6, sz + 0.1, 0.3, 1.5, 1.15, [0.52, 0.47, 0.42], 2.0); // nose cavity
  box(Brock, faceX + 0.35, by + 11.0, sz, 0.3, 0.3, 1.7, [0.8, 0.76, 0.7], 2.0);     // mouth
  for (const side of [-1, 1]) {
    box(Brock, faceX + 0.25, by + 13.2, sz + side * 1.05, 0.22, 0.5, 0.9, [0.6, 0.56, 0.5], 1.8); // eyes
  }
  // the groove between the forelegs, where the Dream Stele stands
  box(Brock, sx + 29, by, sz, 15, 2.6, 0.5, [0.62, 0.58, 0.52], 3.0);

  // ---- Dream Stele between the paws (granite)
  box(Bgran, sx + 23.5, by + 3.3, sz, 0.9, 3.6, 2.3, [1, 1, 1], 2.4);

  // ---- the bedrock knoll the Sphinx is still attached to
  const knoll = [
    { x: sx - 44, w: 11, h: 4.4 }, { x: sx - 22, w: 16, h: 5.4 }, { x: sx + 2, w: 17, h: 5.2 },
    { x: sx + 26, w: 15, h: 4.4 }, { x: sx + 46, w: 11, h: 3.6 },
  ];
  const kRings = knoll.map((s, si) => {
    const ring = [];
    for (let j = 0; j < 20; j++) {
      const t = (j / 20) * TAU;
      const wob = (hash3(si * 3.1, j * 1.9, 41) - 0.5) * 0.9;
      ring.push([s.x, by - 1.5 + (s.h / 2) * (1 + Math.sin(t)) + wob, sz + Math.cos(t) * s.w + wob]);
    }
    return ring;
  });
  for (let i = 0; i < kRings.length - 1; i++) {
    for (let j = 0; j < 20; j++) {
      const j2 = (j + 1) % 20;
      const a = kRings[i][j], b = kRings[i][j2], c = kRings[i + 1][j2], d = kRings[i + 1][j];
      Brock.quad(a, b, c, d, [uv(a), uv(b), uv(c), uv(d)], [0.97, 0.94, 0.87], [0, 0, 0]);
    }
  }

  // ---- the 1920s restoration wall along the north side of the enclosure
  const rnd = mulberry(63);
  for (let i = 0; i < 26; i++) {
    const w = 3.4 + rnd() * 1.6, h = 1.1 + rnd() * 0.35;
    box(Bmason, sx - 55 + i * 4.2, by - 13 + Math.floor(rnd() * 3) * 1.1, sz - 44, w, h, 1.5, [0.95, 0.93, 0.88], 4);
  }

  // ---- Sphinx temple (east) and Khafre's valley temple (south-east): thick-walled courtyards
  temple(Bmason, sx + 86, sz - 10, 46, 42);
  temple(Bmason, sx + 62, sz + 78, 44, 40);
  return null;
}

function temple(B, cx, cz, w, d, y = -22) {
  const h = 6.5, t = 3.4;
  const box = (cx2, cy, cz2, ax, ay, az, col) => {
    const X0 = cx2 - ax / 2, X1 = cx2 + ax / 2, Y0 = cy, Y1 = cy + ay, Z0 = cz2 - az / 2, Z1 = cz2 + az / 2;
    const u = (p) => [(p[0] + p[2]) / 5, p[1] / 5];
    const q = (a, b, c, d, o) => B.quad(a, b, c, d, [u(a), u(b), u(c), u(d)], col, o);
    q([X0, Y0, Z0], [X1, Y0, Z0], [X1, Y1, Z0], [X0, Y1, Z0], [0, 0, -1]);
    q([X1, Y0, Z1], [X0, Y0, Z1], [X0, Y1, Z1], [X1, Y1, Z1], [0, 0, 1]);
    q([X1, Y0, Z0], [X1, Y0, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [1, 0, 0]);
    q([X0, Y0, Z1], [X0, Y0, Z0], [X0, Y1, Z0], [X0, Y1, Z1], [-1, 0, 0]);
    q([X0, Y1, Z0], [X1, Y1, Z0], [X1, Y1, Z1], [X0, Y1, Z1], [0, 1, 0]);
  };
  box(cx, y, cz - d / 2, w, h, t, [0.97, 0.95, 0.9]);
  box(cx, y, cz + d / 2, w, h, t, [0.97, 0.95, 0.9]);
  box(cx - w / 2, y, cz, t, h, d, [0.97, 0.95, 0.9]);
  box(cx + w / 2, y, cz, t, h, d, [0.97, 0.95, 0.9]);
  for (let i = 0; i < 5; i++) box(cx - w / 2 + 8 + i * ((w - 16) / 4), y, cz - d / 2 + 8, 2.2, h - 1.2, 2.2, [1.0, 0.98, 0.93]);
}
