// Street layout as segments, not one axis.
//
// Today the kit builds one straight strip along Z and everything addresses it as (side, z).
// This module is the addressing layer that replaces (side, z): a segment with a heading, a
// distance along it, and a local frame. A single straight segment reproduces today's
// coordinates exactly, so the street can migrate onto it without moving a millimetre.
//
// A segment is the road centreline from `from` to `to` at `y`, with a half width for the road
// and a walk width for the pavement each side. A junction is a segment of zero length with a
// radius: everything that asks for a frame inside it gets the junction centre.

const EPS = 1e-9;

export function segment({ id, from, to, roadHalf, walkWidth, kerb = 0, y = 0, junction = false, radius = 0 }) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  const dir = length > EPS ? { x: dx / length, z: dz / length } : { x: 0, z: 1 };
  // normal points to the segment's right-hand side when walking from -> to
  const normal = { x: dir.z, z: -dir.x };
  return {
    id, from, to, dir, normal, length, roadHalf, walkWidth, kerb, y,
    junction, radius, heading: Math.atan2(dir.x, dir.z),
  };
}

// The street we have today, as one segment: along +Z, centred on x = 0.
export function straightStreet({ length = 150, roadHalf = 3.6, walkWidth = 3.4, kerb = 0.18, id = 'main' } = {}) {
  return segment({
    id,
    from: { x: 0, z: -length / 2 },
    to: { x: 0, z: length / 2 },
    roadHalf, walkWidth, kerb,
  });
}

// Frame at a distance `s` along a segment. Clamped, so callers cannot walk off the end.
export function frameAt(seg, s) {
  const t = Math.max(0, Math.min(seg.length, s));
  return {
    x: seg.from.x + seg.dir.x * t,
    y: seg.y,
    z: seg.from.z + seg.dir.z * t,
    dir: seg.dir,
    normal: seg.normal,
    heading: seg.heading,
    segment: seg,
    s: t,
  };
}

// A point offset from the centreline: `across` is positive to the right of travel.
export function offsetPoint(frame, across, up = 0) {
  return {
    x: frame.x + frame.normal.x * across,
    y: frame.y + up,
    z: frame.z + frame.normal.z * across,
  };
}

// Pavement point: side is -1 (left) or +1 (right) of travel, inset from the kerb nose.
export function onWalk(frame, side, inset = 0.6, walkTop = 0.18) {
  const seg = frame.segment;
  return offsetPoint(frame, side * (seg.roadHalf + seg.kerb + inset), walkTop);
}

// Road point: inset from the kerb nose towards the centreline.
export function onRoad(frame, side, inset = 0.6, roadY = 0.02) {
  const seg = frame.segment;
  return offsetPoint(frame, side * (seg.roadHalf - inset), roadY);
}

// A whole layout: ordered segments, plus the distance at which each starts.
export function layout(segments) {
  let s = 0;
  const starts = segments.map((seg) => {
    const start = s;
    s += seg.length;
    return start;
  });
  return { segments, starts, length: s };
}

export function segmentAt(lay, s) {
  const { segments, starts } = lay;
  for (let i = segments.length - 1; i >= 0; i--) {
    if (s >= starts[i] - EPS) return { seg: segments[i], s: s - starts[i] };
  }
  return { seg: segments[0], s: 0 };
}

export function frameAlong(lay, s) {
  const { seg, s: local } = segmentAt(lay, s);
  return frameAt(seg, local);
}

// Junction helper: a segment of zero length with a radius, so a crossing can be addressed
// by the same frame API. Anything within `radius` of the centre is on the junction.
export function junction({ id, at, radius, roadHalf, walkWidth, kerb = 0.18 }) {
  return segment({
    id,
    from: { x: at.x, z: at.z },
    to: { x: at.x, z: at.z },
    roadHalf, walkWidth, kerb, junction: true, radius,
  });
}
