import { straightStreet, frameAt, onWalk, onRoad, layout, frameAlong, junction } from '/workspace/nakhil/ground/src/segments.js';
const seg = straightStreet({ length: 150, roadHalf: 3.6, walkWidth: 3.4 });
const lay = layout([seg]);
// today's addressing: onWalk(side, z) = side*(halfW + kerb + inset), y = walkTop, z = z
const HALF = 3.6, KERB = 0.18, INSET = 1.5, WALKTOP = 0.18;
let worst = 0;
for (const z of [-46, -22, 0, 12.5, 34]) {
  const s = z + 75;
  const f = frameAlong(lay, s);
  const p = onWalk(f, 1, INSET, WALKTOP);
  const legacy = { x: (HALF + KERB + INSET), y: WALKTOP, z };
  worst = Math.max(worst, Math.abs(p.x - legacy.x), Math.abs(p.z - legacy.z), Math.abs(p.y - legacy.y));
}
const r = onRoad(frameAlong(lay, 10), -1, 0.6);
const j = junction({ id: 'j1', at: { x: 0, z: 40 }, radius: 9, roadHalf: HALF, walkWidth: 3.4 });
console.log(JSON.stringify({
  worstDeltaVsLegacy: worst,
  heading: frameAt(seg, 0).heading,
  roadSample: r,
  junctionLength: j.length,
  layoutLength: lay.length,
}));
