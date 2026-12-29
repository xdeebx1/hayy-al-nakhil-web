import * as THREE from 'three';

// Street network: the district is 41 real centrelines at whatever angle the survey gives, not one
// straight strip. A segment is a centreline with a cross-section swept along it, and every segment
// hands back a wall line per side as {origin, dir, up, normal} so a building attaches to the street
// rather than to an axis. Surfaces are swept with arc-length UVs, so a texture never stretches along
// the length of a segment however long it is; that is also why a dirt lane needs no furrow direction.

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Convex hull of [x,z] points (monotone chain). A junction apron is a hull, never a disc: a disc
 *  sized to the widest street swallows a 4 m lane whole. */
export function convexHull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  lo.pop(); up.pop();
  return lo.concat(up);
}

export function createStreetNetwork(kit, opts = {}) {
  const T = kit.textures;
  const group = new THREE.Group();
  group.name = 'street-network';

  // The kit's materials carry a texture repeat tuned for its one straight strip. On a network the UVs
  // are already in world metres, so the repeat must be 1 or the texture is tiled twice over and the
  // along-road frequency goes through the roof. At grazing incidence that frequency is what makes the
  // sampler step mips along the road and band the surface. Anisotropy is the other half of the fix.
  const aniso = Math.min(16, opts.renderer?.capabilities?.getMaxAnisotropy?.() ?? 8);
  const netTex = (t, rot = 0) => {
    const c = t.clone();
    c.repeat.set(1, 1); c.offset.set(0, 0); c.rotation = rot;
    c.anisotropy = aniso; c.needsUpdate = true;
    return c;
  };
  const roadMat = new THREE.MeshStandardMaterial({
    map: netTex(T.asphalt.map), color: 0xffffff, roughness: 0.96, metalness: 0, envMapIntensity: 0.45,
  });
  const kerbMat = new THREE.MeshStandardMaterial({
    map: netTex(T.concrete.map), color: 0xd8d3c9, roughness: 0.86, metalness: 0,
    envMapIntensity: 0.5, side: THREE.DoubleSide,
  });
  // Pavement: 20 x 10 cm interlocking cement pavers, not big stone slabs. Two variants so one
  // neighbourhood does not read as the next one: cool grey running bond and warm ochre herringbone.
  const paverMat = new THREE.MeshStandardMaterial({
    map: netTex(T.paverInterlock), color: 0xffffff, roughness: 0.95, metalness: 0, envMapIntensity: 0.35,
  });
  const paverMatB = new THREE.MeshStandardMaterial({
    map: netTex(T.paverHerring), color: 0xffffff, roughness: 0.95, metalness: 0, envMapIntensity: 0.35,
  });
  // An unpaved lane: isotropic earth, a touch darker than the open ground but the same family, so it
  // reads as dirt worn into the sand rather than a carpet laid on it.
  // A dirt lane is the sand compacted, not a different material: a shade darker than the open ground,
  // the same earth through it, and a soft edge. Lighter than this and it vanishes into the ground.
  const dirtMat = new THREE.MeshStandardMaterial({
    map: netTex(T.earth), color: 0xded8ce, roughness: 0.99, metalness: 0,
  });
  const dirtEdgeMat = new THREE.MeshStandardMaterial({
    map: netTex(T.earth), color: 0xb9b0a2, roughness: 1.0, metalness: 0,
  });

  const segs = [];
  const nodes = [];

  function nodeAt(p, tol = 0.6) {
    for (const n of nodes) if (Math.hypot(n.p[0] - p[0], n.p[1] - p[1]) < tol) return n;
    const n = { p: [p[0], p[1]], segs: [], radius: 0 };
    nodes.push(n);
    return n;
  }

  /** Register a segment. Nothing is built until build() runs, so junction radii can be worked out. */
  function addSegment(spec) {
    const pts = spec.points || [spec.a, spec.b];
    const a = nodeAt(pts[0]), b = nodeAt(pts[pts.length - 1]);
    const s = {
      roadWidth: 7.2, walk: 3.4, kerbW: 0.15, kerbH: 0.16, surface: 'asphalt',
      ...spec, a, b, pts,
    };
    a.segs.push(s); b.segs.push(s);
    segs.push(s);
    return s;
  }

  function sweep(p0, p1, side, profile, mat, uvScale, name, yBias = 0) {
    const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return null;
    const dir = V(dx / len, 0, dz / len);
    // side = +1 one side of the centreline, -1 the other. The offset is measured outward from the
    // centreline, so it must NOT be multiplied by side again: doing that put both pavements on the
    // same side of the road (which is why a building at `origin` could sit over a kerb).
    const n = V(dir.z * side, 0, -dir.x * side);
    const pos = [], uv = [], idx = [];
    const prof = side > 0 ? profile : profile.slice().reverse();
    for (let i = 0; i < prof.length; i++) {
      const [off, y] = prof[i];
      const o = off;
      pos.push(p0[0] + n.x * o, y + yBias, p0[1] + n.z * o);
      pos.push(p1[0] + n.x * o, y + yBias, p1[1] + n.z * o);
      uv.push(off / uvScale, 0);
      uv.push(off / uvScale, len / uvScale);
    }
    for (let i = 0; i < prof.length - 1; i++) {
      const i0 = i * 2;
      idx.push(i0, i0 + 2, i0 + 1, i0 + 1, i0 + 2, i0 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    // a flat swept strip can come out facing down depending on the direction of travel: flip it so a
    // road is never invisible from above
    const nrm = g.attributes.normal;
    let ny = 0;
    for (let i = 0; i < nrm.count; i++) ny += nrm.getY(i);
    if (ny < 0) {
      for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
      g.setIndex(idx);
      g.computeVertexNormals();
    }
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.name = name;
    group.add(m);
    return m;
  }

  const hash = (i, salt) => { const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };

  function lineX(p1, d1, p2, d2) {          // intersection of two lines in x-z, null when near parallel
    const den = d1[0] * d2[1] - d1[1] * d2[0];
    if (Math.abs(den) < 0.12) return null;
    const t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / den;
    return [p1[0] + d1[0] * t, p1[1] + d1[1] * t];
  }

  function flatPoly(pts, y, mat, uvScale, name) {   // fill a convex polygon in the ground plane
    if (pts.length < 3) return null;
    let cx = 0, cz = 0;
    for (const p of pts) { cx += p[0] / pts.length; cz += p[1] / pts.length; }
    const ang = pts.slice().sort((a, b) => Math.atan2(a[1] - cz, a[0] - cx) - Math.atan2(b[1] - cz, b[0] - cx));
    const pos = [cx, y, cz], uv = [cx / uvScale, cz / uvScale], idx = [];
    for (const q of ang) { pos.push(q[0], y, q[1]); uv.push(q[0] / uvScale, q[1] / uvScale); }
    for (let i = 0; i < ang.length; i++) idx.push(0, 1 + i, 1 + ((i + 1) % ang.length));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) {
      for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
      g.setIndex(idx); g.computeVertexNormals();
    }
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = name; group.add(m); return m;
  }

  /** Keep the part of a polygon where dot(p - p0, nrm) >= 0. Clipping a corner quad by the two road
   *  edges is how a pavement corner is cut: no line intersections to go degenerate on a shallow fork. */
  function clipHalf(poly, p0, nrm) {
    const out = [];
    const d = (p) => (p[0] - p0[0]) * nrm[0] + (p[1] - p0[1]) * nrm[1];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const da = d(a), db = d(b);
      if (da >= 0) out.push(a);
      if ((da >= 0) !== (db >= 0)) {
        const t = da / (da - db);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    return out;
  }

  const area2 = (poly) => { let a = 0; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };
  const centroid = (poly) => poly.reduce((a, p) => [a[0] + p[0] / poly.length, a[1] + p[1] / poly.length], [0, 0]);
  function insideHull(hull, p) {
    if (hull.length < 3) return false;
    let sign = 0;
    for (let i = 0; i < hull.length; i++) {
      const a = hull[i], b = hull[(i + 1) % hull.length];
      const cr = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      if (Math.abs(cr) < 1e-9) continue;
      const sg = cr > 0 ? 1 : -1;
      if (sign === 0) sign = sg; else if (sg !== sign) return false;
    }
    return true;
  }

  function wallStrip(pts, y0, y1, mat, uvScale, name) {   // vertical face along a ground polyline (a kerb)
    const pos = [], uv = [], idx = [];
    let run = 0;
    for (let i = 0; i < pts.length; i++) {
      if (i) run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      pos.push(pts[i][0], y1, pts[i][1], pts[i][0], y0, pts[i][1]);
      uv.push(run / uvScale, 1, run / uvScale, 0);
    }
    for (let i = 0; i < pts.length - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.name = name; group.add(m); return m;
  }

  /** A lane edge that is not a ruled line: the outer offset wanders over about a metre, sampled
   *  every 0.8 m, and a second band with its own phase breaks up what is left. */
  function laneEdge(p0, p1, side, halfW, salt) {
    const dx = p1[0] - p0[0], dz = p1[1] - p0[1], len = Math.hypot(dx, dz);
    if (len < 1) return;
    const dir = [dx / len, dz / len];
    const nx = dir[1] * side, nz = -dir[0] * side;
    const steps = Math.max(2, Math.round(len / 0.8));
    for (const band of [{ from: -0.45, to: 0.45, amp: 1.15, y: 0.012 }, { from: 0.25, to: 1.05, amp: 0.85, y: 0.009 }]) {
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * len;
        const j = band.amp * (hash(i, salt + band.to * 7) - 0.5) + band.amp * 0.35 * (hash(Math.floor(i / 3), salt + 3.1) - 0.5);
        const a = halfW + band.from + j, b = halfW + band.to + j * 0.6;
        pos.push(p0[0] + dir[0] * t + nx * a, band.y, p0[1] + dir[1] * t + nz * a);
        pos.push(p0[0] + dir[0] * t + nx * b, band.y, p0[1] + dir[1] * t + nz * b);
        uv.push(0, t / 2.0, 1, t / 2.0);
      }
      for (let i = 0; i < steps; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, band === 0 ? dirtEdgeMat : dirtMat); m.receiveShadow = true; m.name = 'lane-edge'; group.add(m);
    }
  }

  const P = (d) => [d[1], -d[0]];                       // perpendicular in x-z, the right-hand side
  /** The outward normal of street a on the side that faces street b. Getting this sign wrong puts a
   *  pavement corner on the far side of the road, which is how a junction ends up with wedges of
   *  paving laid across the asphalt. */
  const outToward = (da, db) => {
    const p = P(da), s = p[0] * db[0] + p[1] * db[1] >= 0 ? 1 : -1;
    return [p[0] * s, p[1] * s];
  };

  /** Sweep a cross-section along a polyline. A street is a centreline that bends, and a bend is not a
   *  junction: mitring the cross-section at each interior point keeps one continuous surface, one run
   *  of kerb and one run of pavement through the bend. */
  function sweepPath(pts, side, profile, mat, uvScale, name) {
    const n = pts.length;
    if (n < 2) return null;
    const dirs = [], mit = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
      dirs.push([dx / L, dz / L]);
    }
    for (let i = 0; i < n; i++) {
      if (i === 0 || i === n - 1) { mit.push(1); continue; }
      const d0 = dirs[i - 1], d1 = dirs[i];
      const cos = Math.max(0.35, d0[0] * d1[0] + d0[1] * d1[1]);
      mit.push(1 / cos);
      dirs[i] = [(d0[0] + d1[0]) / 2, (d0[1] + d1[1]) / 2];
      const L = Math.hypot(dirs[i][0], dirs[i][1]) || 1;
      dirs[i] = [dirs[i][0] / L, dirs[i][1] / L];
    }
    const pos = [], uv = [], idx = [];
    const arc = [0];
    for (let i = 1; i < n; i++) arc.push(arc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const prof = side > 0 ? profile : profile.slice().reverse();
    for (let k = 0; k < prof.length; k++) {
      const [off, y] = prof[k];
      for (let i = 0; i < n; i++) {
        const nx = dirs[i][1] * side, nz = -dirs[i][0] * side;
        pos.push(pts[i][0] + nx * off * mit[i], y, pts[i][1] + nz * off * mit[i]);
        uv.push(off / uvScale, arc[i] / uvScale);
      }
    }
    for (let k = 0; k < prof.length - 1; k++) {
      for (let i = 0; i < n - 1; i++) {
        const a = k * n + i, b = k * n + i + 1, c = (k + 1) * n + i, d = (k + 1) * n + i + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) {
      for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
      g.setIndex(idx); g.computeVertexNormals();
    }
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true; m.name = name; group.add(m); return m;
  }

  function build() {
    // ---- junctions, from the real angle and width of every street meeting at the node
    const at = (n, s) => (s.a === n ? s.b : s.a);
    for (const n of nodes) {
      n.info = n.segs.map((s) => {
        const o = at(n, s);
        const dx = o.p[0] - n.p[0], dz = o.p[1] - n.p[1], L = Math.hypot(dx, dz) || 1;
        return { s, d: [dx / L, dz / L], w: s.roadWidth / 2, walk: s.walk || 0, kerbW: s.kerbW || 0.15, len: L, corners: {} };
      });
      n.trim = new Map();
      for (const i of n.info) {
        let t = 0;
        for (const j of n.info) {
          if (i === j) continue;
          const sin = Math.abs(i.d[0] * j.d[1] - i.d[1] * j.d[0]);
          // two runs of the same road passing straight through a node are not two streets crossing:
          // there is nothing to clear, and treating them as crossing gives an infinite trim that eats
          // most of the street and leaves a ribbon of pavement lying on its own asphalt
          if (sin < 0.26) continue;
          t = Math.max(t, j.w / Math.max(sin, 0.18));   // clear the other street's edge at that angle
        }
        n.trim.set(i.s, Math.min(t, i.len * 0.45));
      }
      n.info.sort((a, b) => Math.atan2(a.d[1], a.d[0]) - Math.atan2(b.d[1], b.d[0]));

      // the apron first: the convex hull of every street's road edge at its own trim distance. A disc
      // sized to the widest street swallows a 4 m lane whole; a hull cannot.
      const apts = [];
      for (const q of n.info) {
        // the hull follows the road into the node, at the same reduced trim the road sweeps to, so no
        // wedge can open between the apron and a street's asphalt
        for (const k of [0.3, 1]) {
          const t = (n.trim.get(q.s) || 0) * k;
          for (const sgn of [1, -1]) apts.push([n.p[0] + q.d[0] * t + q.d[1] * sgn * q.w, n.p[1] + q.d[1] * t - q.d[0] * sgn * q.w]);
        }
      }
      n.apron = convexHull(apts);
      n.gore = [];

      // pavement corner between each adjacent pair, with its kerb, so a junction has a corner rather
      // than two pavements stopping and a bare asphalt gore between them
      const m = n.info.length;
      for (let i = 0; i < m; i++) {
        const a = n.info[i], b = n.info[(i + 1) % m];
        if (!a.walk || !b.walk) continue;
        // two streets running almost the same way (a centreline traced twice, or a fork so shallow it
        // has no corner) must not get a corner wedge: it lays paving across the road
        const ang = Math.abs(a.d[0] * b.d[1] - a.d[1] * b.d[0]);
        if (ang < 0.26) continue;
        const ta = n.trim.get(a.s) || 0, tb = n.trim.get(b.s) || 0;
        const na = outToward(a.d, b.d), nb = outToward(b.d, a.d);
        const at2 = (q, d, nrm, off) => [n.p[0] + d[0] * q + nrm[0] * off, n.p[1] + d[1] * q + nrm[1] * off];
        const ka = at2(ta, a.d, na, a.w), wa = at2(ta, a.d, na, a.w + a.kerbW + a.walk);
        const kb = at2(tb, b.d, nb, b.w), wb = at2(tb, b.d, nb, b.w + b.kerbW + b.walk);
        // hull first: a quad [ka,wa,wb,kb] can be a bowtie when two streets meet at a shallow angle,
        // and clipping a bowtie by two half-planes produces a ribbon laid across the road
        const poly = clipHalf(clipHalf(convexHull([ka, wa, kb, wb]), ka, na), kb, nb);
        // a corner that is mostly road, or a sliver that landed inside the apron, is not a corner
        const c0 = centroid(poly);
        // a corner piece whose centre falls inside any third street's carriageway is not a corner: it
        // is a patch of paving lying on a road, which is what a four-way node produces without this
        const onRoad = n.info.some((q) => q !== a && q !== b &&
          Math.abs((c0[0] - n.p[0]) * q.d[1] - (c0[1] - n.p[1]) * q.d[0]) < q.w + 0.3);
        const okPoly = poly.length >= 3 && area2(poly) > 2.0 && !onRoad && !insideHull(n.apron, c0);
        // where the two road edges cross: the apron must reach this point or a wedge of bare ground
        // shows between the roads (a gore), which is what node D looked like before
        const ck = lineX(ka, a.d, kb, b.d);
        if (ck && Math.hypot(ck[0] - n.p[0], ck[1] - n.p[1]) < 40) n.gore.push(ck);
        if (okPoly) {
          flatPoly(poly, a.s.kerbH, paverMat, 1.2, 'corner-walk');
          wallStrip(ck ? [ka, ck, kb] : [ka, kb], 0.02, a.s.kerbH, kerbMat, 0.9, 'corner-kerb');
          const outer = poly.reduce((best, q) => (Math.hypot(q[0] - n.p[0], q[1] - n.p[1]) > Math.hypot(best[0] - n.p[0], best[1] - n.p[1]) ? q : best), poly[0]);
          a.corners[(na[0] * P(a.d)[0] + na[1] * P(a.d)[1]) > 0 ? 1 : -1] = outer;
          b.corners[(nb[0] * P(b.d)[0] + nb[1] * P(b.d)[1]) > 0 ? 1 : -1] = outer;
        }
      }
      // the apron: the convex hull of every street's road edge at its own trim distance. A disc sized
      // to the widest street swallows a 4 m lane whole; a hull cannot.
      // the apron covers the gore too: the hull of the road edges plus where those edges cross
      flatPoly(n.gore.length ? convexHull(apts.concat(n.gore)) : n.apron, 0.021, roadMat, 4.5, 'junction');
    }

    const wallLines = [];
    const trimEnds = (pts, ra, rb) => {
      const out = pts.map((q) => [q[0], q[1]]);
      const cut = (arr, d) => {
        while (arr.length >= 2 && d > 0) {
          const a = arr[0], b = arr[1];
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (d < L) { arr[0] = [a[0] + ((b[0] - a[0]) * d) / L, a[1] + ((b[1] - a[1]) * d) / L]; d = 0; }
          else { arr.shift(); d -= L; }
        }
      };
      cut(out, ra);
      out.reverse(); cut(out, rb); out.reverse();
      return out;
    };
    for (const s of segs) {
      const pts = s.pts;
      const total = pts.reduce((a, q, i2) => (i2 ? a + Math.hypot(q[0] - pts[i2 - 1][0], q[1] - pts[i2 - 1][1]) : a), 0);
      if (total < 0.2) continue;
      const ra = s.a.segs.length > 1 ? (s.a.trim.get(s) || 0) : 0;
      const rb = s.b.segs.length > 1 ? (s.b.trim.get(s) || 0) : 0;
      const path = trimEnds(pts, ra, rb);
      if (path.length < 2) continue;
      const halfW = s.roadWidth / 2, walk = s.walk || 0;
      // a stub left between two junction trims is survey noise: keep its asphalt so the road has no
      // gap, but no kerb, pavement or wall line, or its pavement sits on the road as an island
      const stub = total - ra - rb < 8.0;
      if (s.surface === 'dirt') {
        sweepPath(trimEnds(pts, ra * 0.3, rb * 0.3), 1, [[-halfW, 0.015], [halfW, 0.015]], dirtMat, 2.0, 'lane-' + (s.id || ''));
        for (let i2 = 0; i2 < path.length - 1; i2++) {
          laneEdge(path[i2], path[i2 + 1], 1, halfW, 1.7 + i2);
          laneEdge(path[i2], path[i2 + 1], -1, halfW, 4.3 + i2);
        }
        continue;
      }
      // the road reaches further into the node than the pavement does: a junction is asphalt, and a
      // road trimmed back to the same line as its kerb leaves a wedge of bare ground in the gore
      const roadPath = trimEnds(pts, ra * 0.3, rb * 0.3);
      sweepPath(roadPath, 1, [[-halfW, 0.02], [halfW, 0.02]], roadMat, 4.5, 'road-' + (s.id || ''));
      if (stub) continue;
      // a bend pinches the inside of a swept surface, so the wall line has to use the same miter the
      // pavement does or it lands on the pavement at every corner
      const mit = path.map((q, i2) => {
        if (i2 === 0 || i2 === path.length - 1) return 1;
        const d0 = [q[0] - path[i2 - 1][0], q[1] - path[i2 - 1][1]], d1 = [path[i2 + 1][0] - q[0], path[i2 + 1][1] - q[1]];
        const L0 = Math.hypot(d0[0], d0[1]) || 1, L1 = Math.hypot(d1[0], d1[1]) || 1;
        const cos = Math.max(0.35, (d0[0] * d1[0] + d0[1] * d1[1]) / (L0 * L1));
        return 1 / cos;
      });
      for (const side of [1, -1]) {
        sweepPath(path, side, [[halfW, 0.02], [halfW, s.kerbH], [halfW + s.kerbW, s.kerbH]], kerbMat, 0.9, 'kerb');
        const pm = (s.id && (s.id.charCodeAt(s.id.length - 1) % 2)) ? paverMatB : paverMat;
        sweepPath(path, side, [[halfW + s.kerbW, s.kerbH], [halfW + s.kerbW + walk, s.kerbH]], pm, 2.4, 'walk');
        const off = halfW + s.kerbW + walk;
        // a pavement that stops at a junction stops with a kerb return, not in mid-air over the road
        for (const [endIdx, isStart] of [[0, true], [path.length - 1, false]]) {
          const e = path[endIdx];
          const d = isStart
            ? [path[1][0] - e[0], path[1][1] - e[1]]
            : [e[0] - path[path.length - 2][0], e[1] - path[path.length - 2][1]];
          const L = Math.hypot(d[0], d[1]) || 1;
          const dd = [d[0] / L, d[1] / L], nn2 = [dd[1] * side, -dd[0] * side];
          if (!(isStart ? ra > 0 : rb > 0)) continue;
          wallStrip([
            [e[0] + nn2[0] * (halfW + s.kerbW) * mit[endIdx], e[1] + nn2[1] * (halfW + s.kerbW) * mit[endIdx]],
            [e[0] + nn2[0] * off * mit[endIdx], e[1] + nn2[1] * off * mit[endIdx]],
          ], 0.02, s.kerbH, kerbMat, 0.9, 'pavement-return');
        }
        // one wall line per straight run, so a bend in the street hands back two lines, not a chord
        for (let i2 = 0; i2 < path.length - 1; i2++) {
          const a = path[i2], b = path[i2 + 1];
          const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
          if (L < 0.05) continue;
          const d = [dx / L, dz / L], nn = [d[1] * side, -d[0] * side];
          let o = [a[0] + nn[0] * off * mit[i2], s.kerbH, a[1] + nn[1] * off * mit[i2]];
          let e = [b[0] + nn[0] * off * mit[i2 + 1], s.kerbH, b[1] + nn[1] * off * mit[i2 + 1]];
          if (i2 === 0) { const c = cornerAt(s, s.a, side); if (c) o = [c[0], s.kerbH, c[1]]; }
          if (i2 === path.length - 2) { const c = cornerAt(s, s.b, side); if (c) e = [c[0], s.kerbH, c[1]]; }
          wallLines.push({
            segment: s.id || null, side: side > 0 ? 'left' : 'right',
            origin: o, end: e, dir: [d[0], 0, d[1]], up: [0, 1, 0],
            normal: [nn[0], 0, nn[1]], length: Math.hypot(e[0] - o[0], e[2] - o[2]), walkWidth: walk,
          });
        }
      }
    }
    function cornerAt(s, node, side) {
      if (node.segs.length < 2 || !node.info) return null;
      const q = node.info.find((x) => x.s === s);
      const c = q && q.corners[side];
      if (!c) return null;
      // never pull a wall line onto the road: the corner must sit at or beyond the pavement edge
      const need = q.w + q.kerbW + q.walk - 0.02;
      let best = Infinity;
      for (let i = 1; i < s.pts.length; i++) {
        const a = s.pts[i - 1], b = s.pts[i];
        const dxs = b[0] - a[0], dzs = b[1] - a[1], L2 = dxs * dxs + dzs * dzs || 1;
        const tt = Math.max(0, Math.min(1, ((c[0] - a[0]) * dxs + (c[1] - a[1]) * dzs) / L2));
        best = Math.min(best, Math.hypot(c[0] - (a[0] + dxs * tt), c[1] - (a[1] + dzs * tt)));
      }
      return best >= need ? c : null;
    }
    return { group, wallLines, nodes, segments: segs };
  }

  return { group, addSegment, build, nodes, segments: segs, materials: { roadMat, kerbMat, paverMat, dirtMat } };
}
