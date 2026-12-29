// Geometry building blocks: an accumulating buffer builder, tapered tubes for
// branches and trunks, and leaf cards.

import * as THREE from 'three';

export class GeoBuilder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.col = [];
    this.idx = [];
  }
  get vertexCount() { return this.pos.length / 3; }
  get triCount() { return this.idx.length / 3; }

  vert(px, py, pz, nx, ny, nz, u, v, r, g, b) {
    this.pos.push(px, py, pz);
    this.nor.push(nx, ny, nz);
    this.uv.push(u, v);
    this.col.push(r, g, b);
    return this.pos.length / 3 - 1;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

const _t = new THREE.Vector3();
const _n = new THREE.Vector3();
const _b = new THREE.Vector3();
const _p = new THREE.Vector3();

// Any unit vector perpendicular to `d`.
export function perpendicular(d, out = new THREE.Vector3()) {
  const ref = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  return out.crossVectors(d, ref).normalize();
}

// Tapered tube along a polyline. `radii` has one entry per point.
// UVs are in metres (u = arc around, v = distance along) so a bark texture
// tiles at a fixed physical size regardless of branch thickness.
export function tube(builder, pts, radii, opts = {}) {
  const radial = Math.max(3, opts.radial ?? 6);
  const uvScale = opts.uvScale ?? 1;
  const color = opts.color ?? [1, 1, 1];
  const n = pts.length;
  if (n < 2) return;

  const tangents = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    tangents.push(new THREE.Vector3().subVectors(b, a).normalize());
  }

  let nrm = perpendicular(tangents[0]);
  const rings = [];
  let vAcc = 0;

  for (let i = 0; i < n; i++) {
    if (i > 0) vAcc += pts[i].distanceTo(pts[i - 1]);
    // Parallel transport: keep the frame from spinning along the branch.
    _t.copy(tangents[i]);
    nrm.addScaledVector(_t, -nrm.dot(_t)).normalize();
    _b.crossVectors(_t, nrm).normalize();
    const ring = [];
    const r = radii[i];
    for (let j = 0; j <= radial; j++) {
      const ang = (j / radial) * Math.PI * 2;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const nx = nrm.x * ca + _b.x * sa;
      const ny = nrm.y * ca + _b.y * sa;
      const nz = nrm.z * ca + _b.z * sa;
      ring.push(builder.vert(
        pts[i].x + nx * r, pts[i].y + ny * r, pts[i].z + nz * r,
        nx, ny, nz,
        ang * r * uvScale, vAcc * uvScale,
        color[0], color[1], color[2],
      ));
    }
    rings.push(ring);
  }

  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = rings[i][j], b = rings[i][j + 1];
      const c = rings[i + 1][j + 1], d = rings[i + 1][j];
      builder.tri(a, b, c);
      builder.tri(a, c, d);
    }
  }
  // Cap the tip so a branch end never shows a hole through the silhouette.
  if (opts.capTip) {
    const last = rings[n - 1];
    const tip = pts[n - 1].clone().addScaledVector(tangents[n - 1], radii[n - 1] * 0.6);
    const ci = builder.vert(tip.x, tip.y, tip.z, tangents[n - 1].x, tangents[n - 1].y, tangents[n - 1].z, 0.5, 0.5, color[0], color[1], color[2]);
    for (let j = 0; j < radial; j++) builder.tri(last[j], last[j + 1], ci);
  }
}

// A single leaf card: a small grid, bent along its width so it catches light
// like a leaf rather than a flat decal. `normal` is the shading normal (often a
// blend of the card's true normal and the crown's outward direction).
export function card(builder, center, right, up, w, h, color, opts = {}) {
  const segs = Math.max(1, opts.segs ?? 2);
  const bend = opts.bend ?? 0.12;
  const uv = opts.uv ?? [0, 0, 1, 1];
  const nx = opts.normal ? opts.normal.x : 0, ny = opts.normal ? opts.normal.y : 1, nz = opts.normal ? opts.normal.z : 0;
  const rn = new THREE.Vector3().crossVectors(right, up).normalize();

  const cols = segs + 1, rows = 2;
  const base = builder.vertexCount;
  for (let j = 0; j < rows; j++) {
    const fy = j / (rows - 1) - 0.5;
    for (let i = 0; i < cols; i++) {
      const fx = i / (cols - 1) - 0.5;
      const curve = Math.cos(fx * Math.PI) * bend;
      _p.copy(center)
        .addScaledVector(right, fx * w)
        .addScaledVector(up, fy * h)
        .addScaledVector(rn, curve * Math.min(w, h));
      builder.vert(
        _p.x, _p.y, _p.z, nx, ny, nz,
        uv[0] + (uv[2] - uv[0]) * (i / (cols - 1)),
        uv[1] + (uv[3] - uv[1]) * (j / (rows - 1)),
        color[0], color[1], color[2],
      );
    }
  }
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const a = base + j * cols + i;
      const b = a + 1;
      const c = a + cols + 1;
      const d = a + cols;
      builder.tri(a, b, c);
      builder.tri(a, c, d);
    }
  }
}

// Interpolate a point and direction along a polyline at fraction f.
export function samplePolyline(pts, f, outP = new THREE.Vector3(), outD = new THREE.Vector3()) {
  if (pts.length < 2) {
    outP.copy(pts[0]);
    outD.set(0, 1, 0);
    return { p: outP, d: outD };
  }
  const n = pts.length - 1;
  const t = Math.min(0.9999, Math.max(0, f)) * n;
  const i = Math.floor(t);
  const k = t - i;
  outP.lerpVectors(pts[i], pts[i + 1], k);
  outD.subVectors(pts[Math.min(n, i + 1)], pts[i]).normalize();
  return { p: outP, d: outD };
}
