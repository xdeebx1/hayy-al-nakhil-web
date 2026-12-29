# Segment, junction and lane contract — spec, not a build

Written 2026-12-29 before either side writes code, so the interface is agreed once.

The addressing module (`segments.js`) is proven: a single straight segment reproduces the
current street to a worst-case delta of 0.000 m. Everything below is expressed in its terms.

## 1. What a segment exposes

A segment is a road centreline from `from` to `to`. `s` is distance along it, increasing
`from -> to`. `side` is `+1` for the right-hand side walking `from -> to`, `-1` for the left.
This is the whole replacement for `(side, z)`.

Fields:

| field | meaning |
| --- | --- |
| `id` | stable string, used for attachment records and LOD groups |
| `from`, `to` | centreline endpoints, metres, world space |
| `dir`, `normal` | unit vectors; `normal` = right of travel |
| `length` | centreline length, metres |
| `heading` | `atan2(dir.x, dir.z)`, radians |
| `roadHalf` | half the carriageway width, kerb nose to kerb nose |
| `walkWidth` | pavement width, kerb nose to building line |
| `kerbWidth` | kerb face thickness, normally 0.18 |
| `kerbHeight` | 0.18 on asphalt; 0.10 dropped; 0 on an unpaved edge |
| `walkTop` | pavement surface height, 0.18 today |
| `roadY` | carriageway surface height, 0.02 today |
| `surface` | `asphalt` / `unpaved` / `paved` |

Methods (all take `s` in metres from `from`):

- `frameAt(s)` -> `{x, y, z, dir, normal, heading, segment, s}` clamped to `[0, length]`
- `point(side, across, s, up = 0)` -> world point `across` metres right of the centreline
- `kerbNose(side, s)` -> `across = side * roadHalf`, at `roadY`
- `walkInner(side, s)` -> `across = side * (roadHalf + kerbWidth)`, at `walkTop`
- `walkOuter(side, s)` -> `across = side * (roadHalf + kerbWidth + walkWidth)`, at `walkTop`
- `wallLine(side)` -> `{origin, dir, up, normal}`: the building line as a planar frame, ready to
  hand to a shopfront or to palette v2's face contract (`origin` on the plane, `dir` = u,
  `up` = v, `normal` outward). This is the only thing a shopfront needs from the kit.
- `outward(side)` -> the unit vector pointing away from the road on that side
- `along(s0, s1, step)` -> the `s` values in a range, for spacing props

A shopfront attaches as `{segmentId, side, s0, width, headY}` and the kit returns the wall
line plus the pavement height at that point. Nothing else.

## 2. Junction primitive

A junction is a node where `N >= 3` segments meet, with radius `R`. Default `R = roadHalf + walkWidth`
(about 7.0 m for the current street). A `T` is a junction with three arms; a crossroads has four.

What it must provide:

1. **Trimmed arms.** Each arm's road surface stops at the junction polygon, at `R` from the node
   centre, so two surfaces never overlap. No z-fighting, no double geometry under the asphalt.
2. **A paved surface polygon.** The union of the arm ends, with each corner filleted at radius
   `r` (4.0 m for a street junction, 8.0 m where an arterial meets anything). One mesh.
3. **Kerb returns.** Between every pair of adjacent arms, an arc of kerb from one arm's kerb nose
   to the other's, at the same `kerbHeight` and `kerbWidth` as the arms. Instanced from the same
   kerb stone geometry as the straight run, so the profile matches exactly.
4. **Pavement corners.** The walk surface between two kerb returns, at `walkTop`, so a pedestrian
   can walk round the corner without stepping into the road.
5. **Dropped kerb at each crossing.** `kerbHeight` 0.02 over a 1.6 m length centred on the
   crossing point, with the tactile strip as a texture on the walk surface, not geometry.
6. **Stop lines.** `stopLine(side)` per arm, at `R + 0.6`, painted, instanced with the rest of the
   road markings.
7. **Attachment points.** For each arm and side, the `s` at which the arm's pavement and kerb
   resume, so props and lamps can be placed without overlapping the return.

What it must not do: no lane widening, no channelisation islands, no turn lanes. The street
network we are dressing is a town, not a motorway interchange. A junction is a paved polygon,
kerb returns, markings and stop lines.

## 3. Unpaved lane

His own gate opens onto dirt. The lane is a segment with `surface: 'unpaved'`, and it differs
from asphalt in five specific ways:

1. **Surface material.** Compacted sand/gravel, world-scaled like the asphalt, no lane markings.
2. **No raised kerb on the open side.** `kerbHeight: 0`, and instead a graded shoulder 0.6 m wide
   that feathers into the terrain over another 1.5 m. The feather is done in the terrain material
   by blending the two albedos on world distance from the lane edge, not by an alpha-tested card
   laid on top, which always shows its edge at grazing angles.
3. **A transition band where it meets asphalt.** 2-3 m of gravel and oil staining at the mouth,
   and the asphalt edge itself broken rather than straight: an alpha-tested ragged edge texture
   on the last metre of asphalt, so the boundary is not a ruled line.
4. **A dropped kerb on the asphalt side.** `kerbHeight` steps 0.18 -> 0.10 over the last 8 m
   before the lane, so a car can actually leave the road onto it.
5. **No pavement, or a narrow shoulder.** `walkWidth` 0 to 0.8, `walkTop` equal to the lane
   surface, and pedestrians walk on the shoulder. Lamps and bins sit on the shoulder, not on a kerb.

## 4. Order of work

1. Segment surface per segment, with `straightStreet()` as the default so nothing moves.
2. Unpaved variant on the same path (it is a material plus a flag plus the shoulder).
3. Junction surface, then kerb returns, then pavement corners, then markings.
4. Shopfront attachment switched from `|x| = 7.00` to `wallLine(side)`.

Each step ends with the street looking identical, or with the specific difference named.
