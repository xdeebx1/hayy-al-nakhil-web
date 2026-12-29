# Nakhil — ground, streets and lighting kit

A self-contained Three.js module for **حي النخيل**: road surface, kerbs, sidewalks, street
furniture, sun, sky and the day-night cycle. Buildings and characters are deliberately out of scope.

```js
import { createGroundKit, TIME_PRESETS } from './src/kit.js';

const kit = createGroundKit({ scene, renderer, length: 240, roadWidth: 12, walkWidth: 4 });
kit.setTimeOfDay(18.1);          // any hour 0–24, blended between keyed presets
// each frame:
kit.update(dt, camera);          // keeps the shadow frustum and sky dome on the camera
```

`createGroundKit({ scene, renderer, basePath?, length?, roadWidth?, walkWidth?, seed? })` returns
`{ group, sky, sun, hemi, state, materials, setTimeOfDay, update, presets, dispose }`.
`basePath` defaults to `../textures/` relative to `src/textures.js`; pass your own if you copy the
textures elsewhere. The kit sets the renderer's tone mapping (ACESFilmic), shadow map type and
`scene.fog` — call it before you add anything else if you care about those.

## What is in it

**Road.** One plane per street, asphalt albedo built from QTA 7's photographic asphalt multiplied by
their `road_damaged_clean` detail at a second UV scale (so tiling does not read), with a matching
normal map and a roughness map that carries crack/patch variation. On top: 30 tar patches, a
1.5 m repaired trench across the street and a 34 m longitudinal trench, worn dashed centre line and
faded edge lines, 7 manhole covers, and a wet gutter response — a darker, low-roughness strip along
each kerb that catches the sky. Loose gravel chips along the gutter stand in for kerbside damage.

**Kerb + sidewalk.** Extruded kerb profile with a chamfered nose (0.105 m flat top, chamfer to the
face) rather than a square box; 0.5 m concrete gutter channel with low roughness so it reads wet;
sidewalk base slab with ~7 000 instanced pavers in running bond, 0.42 m, jittered size/rotation and
per-instance colour; recessed tree pits with a soil bed and a concrete frame, with the pavers skipped
around them. Nothing floats: the slab has a 0.14 m body that meets the ground, pavers sit 0.18 m up,
level with the kerb top.

**Street furniture.** Lamp posts with a canted arm and an emissive head, a light pool decal and real
point lights at night; timber utility poles with sagging three-wire catenaries; bins with rims;
instanced bollards; gravel.

**Light and sky.** A sky dome shader with a zenith/horizon gradient, a horizon haze band, a sun disk
with forward glow, faint cloud layer and stars; `FogExp2` matched to the haze colour; a directional
sun with a 2048 shadow map that follows the camera; hemisphere fill; a PMREM environment map
regenerated from the sky itself at each time change, so asphalt and pavers pick up real sky
reflection. Nine keyframes (0, 5.2, 7, 12, 16, 18, 19.3, 21, 24 h) are blended, each carrying sun
elevation/azimuth, sun colour and power, sky colours, haze amount, fog colour and density, hemisphere
colours, tone-mapping exposure and lamp level.

## Demo

```bash
node tools/shot.mjs /workspace/nakhil/ground /demo/ renders/x '[{"wait":6000,"shot":"a"}]'
# or any static server: cd /workspace/nakhil/ground && python3 -m http.server 8080  ->  /demo/
```
`?t=noon|dusk|night&cam=street|kerb|wide|top`. Keys 1/2/3 switch time, WASD walks, drag looks.
`window.__setView(time, cam)` is exposed for scripted captures. The grey boxes are placeholder
massing, not part of the kit.

## Known gaps against QTA 7 (honest list)
- Their street has a much denser prop pass: shopfronts, awnings, hanging cables, kerbside clutter and
  crowds. Ours has poles, lamps, bins, bollards and wires only — the props are the biggest remaining
  difference, and the brief put shopfronts out of scope.
- Their asphalt benefits from baked-in light/AO from a full scene; ours is a flat-lit plane, so a
  large area of road with no props reads flatter than theirs at grazing angles.
- No puddle reflections (only a wet gutter strip). No tyre wear tracks. Manhole and patch edges are
  hard alpha cut-outs rather than blended.
- Night relies on lamp pools plus point lights; there is no light bleed onto the kerb/paver faces.

## Prop attachment API (for shopfronts, awnings, cables, clutter)
`kit.lines` gives the street's measured lines so props are placed against the kit rather than by hand:

```js
kit.lines = {
  length, roadWidth, walkWidth, halfW,
  roadY: 0.02, kerbTop: 0.17, walkTop: 0.18,
  kerbFaceX, walkInnerX, walkOuterX,   // |x| of the kerb nose, the sidewalk start, the sidewalk outer edge
  sides: [-1, 1], lampZs, poleZs, treePitZs,
};
kit.onWalk(side, z, inset = 0.6)   // Vector3 on the sidewalk, walking height
kit.onRoad(side, z, inset = 0.6)   // Vector3 on the road surface
kit.outward(side)                  // Vector3 normal pointing away from the road
kit.along(z0, z1, step)            // array of z values
```
Example: a shopfront facing the street at `kit.onWalk(1, z, 2.6)`, rotated to `kit.outward(1)`; an
awning at `kerbTop + 2.8`; bins and crates along `kerbFaceX`; skip `treePitZs`.

## Later additions
- Tyre-wear ribbons on both lanes (`textures/wear_128x1024.png`), roughness 0.58, opacity 0.5.
- Nine puddle decals in the gutter and low spots (`textures/puddle_512.png`), roughness 0.02,
  `envMapIntensity` 2.2 so they glint under the lamps at night.
- Patch and manhole alpha edges are blurred (2 px) so they no longer cut hard.
- Night light bleed: each lamp now also lays a 7.5 m pool on the sidewalk and carries a low warm
  point light at kerb height, so pavers and kerb faces catch the lamp instead of staying black.

## Shopfront trim (src/shopfront.js)
```js
import { createShopfrontStrip } from './src/shopfront.js';
const strip = createShopfrontStrip(kit, { side: 1, z0: -104, z1: 104, faceInset: 0.9, plinthDepth: 1.7, seed: 21 });
scene.add(strip);
strip.userData.setLampLevel(kit.state.lamps);   // signboards glow with the lamps at night
```
Per unit, repeating along the sidewalk: a plinth `plinthDepth` deep that runs back **under** the
building line (default 1.7 m) so the sidewalk/building seam is buried, a threshold step, a facade
panel, a recessed door with a painted frame (teal / oxblood alternating), a shop window with sill and
head, a canvas awning on two rods tilted 12° toward the street, a signboard band and a downpipe.
Unit widths are `spacing` (default 4.6 m) ± 20 %, so it never looks tiled. `faceInset` is the gap
between the sidewalk outer edge and the shopfront face; raise it for a deeper forecourt.
Materials are local to the module (concrete facade, dark glass with env reflection, two canvas
colours, painted frames); the signboard is a plain plate, so the build can put its own sign texture
on it.

## Shopfront variation (patch 4)
Each unit now picks: facade material (painted plaster / raw concrete / stone / glazed tile, each
tinted per unit), parapet height 3.65–4.55 m with a coping, door width 0.95–1.35 m and height
2.05–2.30 m with or without a threshold step, window width capped at 2.6 m and height 1.15–2.15 m at
a sill of 0.62–0.97 m, frontage type (glass 55 %, rolling shutter, steel grille, closed wall),
awning type (sagging fabric 50 % / straight metal canopy / none), and signboard height and tint.
Paints are muted (dusty terracotta, faded green, cream, mustard, off-white, dark grey); awning canvas
carries a weave + fade texture. Grime sits on the plinth and under the signboard, not on the facade.

**Coordinate for the building line:** with the default `roadWidth 12` and `walkWidth 4`, the sidewalk
outer edge is at **|x| = 10.16 m** from the street centreline (`halfW + kerbWidth + walkWidth`). The
plinth face is exactly there (`faceInset: 0`) and runs 1.7 m back, so lot surfacing should meet
|x| = 10.16 m at y 0–0.18 and the buildings can sit anywhere from 10.16 m outward.

## Street-life props (src/props.js, patch 5)

`createPropKit(kit, { seed, textures })` -> `{ group, cafeSet, crates, produceStand, fridgeCabinet,
sandwichBoard, binBags, acUnit, satelliteDish, utilityBox, hydrant, scatter }`.

Every prop is built through `kit.onWalk(side, z, inset)` and turned with `kit.outward(side)`, so it sits
flush on the pavement and faces the road. Nothing goes above the shopfront sign line.

```js
const props = createPropKit(kit, { seed: 11, textures: T });
kit.group.add(props.group);
props.scatter({ z0: -110, z1: 110, seed: 5 });      // spreads both sides every 7-13 m
props.group.add(props.cafeSet(+1, 14.5, 0.95));      // or place one yourself
```

Cost: whole kit is 3.7 k triangles for 220 m of street (136 meshes, no instancing needed).
Per prop: produce stand 360, bin bags 240, cafe set 232, satellite dish 192, hydrant 144, AC unit 84,
fridge cabinet 60, crates 36, sandwich board 36, utility box 24.

## Arabic sign plates (patch 5)

Ten generated plates at `textures/signs/sign-01..10.png` (1024x150, RGBA-safe RGB):
grocery, butcher, pharmacy, mobile shop, cafe, bakery, tailor, hardware, greengrocer, and a
"مفتوح" open/closed plate. Names, phone numbers and the مفتوح plate are Arabic text drawn with
Cairo / Lalezar / Rakkas / Reem Kufi / Marhey (SIL OFL) into canvas by `tools/signs.html`, captured by
`tools/make_signs.mjs`:

```
node tools/make_signs.mjs      # writes textures/signs/*.png
```

Pass them to the shopfront strip as `signTextures` and each unit picks a plate for its face:

```js
createShopfrontStrip(kit, { side: -1, z0: -110, z1: 110, textures: T, signTextures: S })
```

`userData.setLampLevel(v)` on each strip drives sign emissive, interiors and interior point lights
together, so signs light up at dusk and go dark at dawn with the lamps.

## Patch 5 changes

- Awning projection capped at 1.2 m, width capped at unit width - 0.7 m, leading valance added.
- Awning heights now 2.86-3.38 m, sign plates 3.20-3.95 m, plate widths 1.5-3.2 m, so the run stops
  reading as one level band.
- Shop interiors: emissive plane 1 m behind glass, warm colour, shelf/counter silhouette, plus a dim
  point light, only for units within 45 m of the camera.
- Dusk palette cooled: purple horizon and haze, blue-grey fog and hemisphere so shadowed faces go
  blue, warm sun kept only where it falls.

## Patch 6 changes

- Dusk fog and haze pulled to neutral grey (`#6d6f76` / `#a49c9c`); purple now lives only in the sky
  gradient near the horizon. The hemisphere sky colour was desaturated too (`#5a6270`) but the mauve
  was coming from the fog, not the hemi.
- Awning width capped at 2.85 m and at unit width - 1.3 m, so no awning spans a whole unit.
- Awning heights 2.86-3.36 m, sign plates 3.22-4.13 m, plate widths 1.5-2.85 m: the run no longer
  reads as one level band.
- Shopfront trim desaturated (lerped 45% toward `#6f6a63`). At dusk the trim still goes warm orange on
  the sunlit side; that is the low sun hitting it, not the paint.
- Café seating has three variants: `cafeSet(side, z, inset, variant)` with 0 = two chairs + round
  table, 1 = four chairs + table, 2 = slatted bench + table + one chair. Omit `variant` for a seeded
  pick; `scatter` cycles 0, 1, 2 so neighbours differ. Whole prop kit is 3.96 k triangles for 220 m.
- Demo: `walk` camera moved off the building line (x 7.55, 2.6 m out) so the near awning is not
  overhead; new `props` view at eye height beside a café set; `window.__probeCafe(side, z, inset, v)`
  drops one café variant in front of the camera for inspection.

## Patch 7: building line at 7.00 m and night interiors

- `createGroundKit({ roadWidth: 7.2, walkWidth: 3.4, walkIncludesKerb: true })` puts the building line at
  |x| = 7.00 m. The 0.16 m kerb sits inside the stated pavement width, so paving runs 3.76-7.00 m and
  `kit.lines.walkOuterX` is 7.0. Tree pits, lamps, bins, poles and props all follow `kit.lines`, so they
  shift in automatically. Demo: `?road=7.2&walk=3.4&kerbinwalk=1`, view `seam`.
- Interiors were being built 1 m behind an opaque wall, so they never showed; the panel now sits 2 cm in
  front of the wall face, behind the glass (glass moved to 7.5 cm out). Grille frontages get a panel too.
  Night emissive is 0.22 + 1.7 * lampLevel.
- Café plastic dropped to 0xa7a298 at roughness 0.95.

## Patch 8: date palm, and road patches that stopped reading as holes

### Palm (`src/palm.js`, textures from `tools/make_palm.py`)
- `loadPalmTextures(basePath)`, `createPalm({ textures, seed, height, lean })`,
  `createPalmRow(kit, { side, z0, z1, spacing, inset, seed, textures })`.
- The frond arc is baked into the card geometry: each frond is a strip whose spine follows a cubic
  bezier, rising off the crown and then bending down at the tip. Rotating a flat card cannot do this.
  Dead fronds use the same builder with the `'drop'` curve, so they hang straight down and inward.
- Crown: 18 green fronds rolled slightly on their own axis + 3 upright spears + 4 dead brown fronds.
  Far LOD at 42 m: 7 green, 2 dead, 5-segment cards. `userData.setLOD(dist)` switches.
- Trunk: one tapered cylinder, 10 sides, ring pattern in `textures/palm_trunk_1024.png` (diamond leaf
  bases). No modelled rings. A short darker boot skirt hides the join under the crown.
- Frond atlas is one 1024 texture: v 0-0.5 green pinnae, v 0.5-1 brown. `alphaTest 0.42`,
  `DoubleSide`, no transparency sorting.
- Demo: `demo/palm.html` is the isolated showcase (`front` / `side` / `crown` / `close` views against
  the sky). In the street demo, palms are off by default: `?palms=1` adds a row on the +x pavement at
  12 m spacing, with views `palms` and `palm2`.
- Triangles: about 3.1 k near, 1.1 k far per palm.

### Road patches
The patches were reading as black holes because the texture was flat and far darker than the asphalt.
They are now cut from the same asphalt tone with the same aggregate speckle: body albedo about 0.27 with
+-0.06 grain, a thin tar rim about 0.13, `alphaTest 0.5`, roughness 0.96, laid at y = 0.006 with
polygon offset so they neither z-fight nor cast a shadow onto the road. Measured in the render: patch
mean luminance 79-90 against road 83-92, patch detail std 9-12 against road 7-12. They read as repairs
at a glance, not as decals. 22 patches over 240 m.

## Patch 9: second palm variant, and shop interiors that read at dusk

### Palm variant B
- `createPalm({ variant: 1 })`: same skeleton, different crown. 15 fronds instead of 18, longer
  (4.2 m against 3.2 m) and wider spread, a taller trunk (7.4-9.0 m against 5.6-7.8) and a stronger
  lean (0.10 against 0.035), with 5 dead fronds instead of 4. Far LOD drops to 5 green.
- `createPalmRow` alternates `variants: [0, 1]` by default, so a row is never one tree repeated.
  Pass `variants: [0]` or `[1]` for a single type.
- `demo/palm.html?variant=1` shows variant B alone against the sky (the camera lifts and pulls back
  automatically for the taller crown).

### Shop interiors at dusk and night
Three causes, all fixed in `src/shopfront.js`:
1. The glass was an opaque box (`color 0x4a565a`, no transparency), so every glass frontage showed a
   dark pane instead of its interior. Glass is now `transparent` with `depthWrite: false` and its
   opacity is driven by lamp level: 0.92 in daylight (still a tinted pane with a sheen), 0.37 at night.
2. The interior point light was `distance 5, decay 2`, which stopped at the kerb. It is now
   `distance 13, decay 1.5`, so the pool reaches across the pavement.
3. New: a soft warm light pool on the paving in front of every lit shop, 3.6 m deep, additive, one
   shared material, no extra lights. Opacity `v * 0.45`.
- Interior emissive came down to `0.16 + v * 1.05` because the see-through glass made the panels blow
  out to white. The interiors now read as lit rooms with depth rather than as glowing rectangles.
- Shuttered units stay dark on purpose. If the near unit in a shot happens to be a shutter, that
  ground floor will be dark however the light is tuned.

### Demo views
All camera positions now derive from `kit.lines` (`FACE = walkOuterX`, `INNER = walkInnerX`), so
`walk`, `shop`, `props`, `seam`, `close` and `pit` follow the street width instead of sitting inside a
wall when `?road=&walk=&kerbinwalk=1` moves the building line to 7.00 m.

## Patch 10: one parameter for the whole time of day

`kit.setTimeOfDay(hours)` takes 0-24 and moves everything together: sun elevation and azimuth, sun
colour and power, sky zenith / horizon / haze, cloud amount, night factor, fog colour and density,
hemisphere sky and ground colour, tone-mapping exposure, and the lamp level. There is no separate
night scene and no second build; `?h=18.6` in the demo URL, or `window.__setHour(18.6)` at runtime,
does the whole thing. It returns `{ hour, lamps, sunEl }`.

- The keyframe table is 10 rows (`KEYS` in `src/kit.js`). Each row is one time of day; everything in
  between is lerped, so scrubbing the parameter is smooth with no pops.
- Lamps and shop interiors do **not** use the keyframe lerp. They come from `lampCurve(hour)`:
  `smoothstep` from 17.15 to 19.4 in the evening and from 5.05 to 6.70 in the morning. At 17.9 the
  lamps are at 0.17 while the sky is still lit; at 18.6 they are at 0.71; full by 19.4. That is the
  overlap where the lamps are visibly up before the sky has gone.
- Below moon level (`power < 0.6`) the directional light stops casting shadows, because at night the
  only directional shadow left is a grey smudge on the road with no light source to explain it.
- Dusk sky cooled toward neutral: the 18.0 horizon moved from `#c98d84` to `#b89490` and the 19.3
  horizon from `#574a60` to `#4c525f`, so the violet cast is gone from the sky as well as the fog.

### Byte cost
- Time-of-day system: **5,604 bytes of source, 1,900 bytes gzipped**, no textures, no new assets.
  It is the `KEYS` table plus `blendKeys`, `lampCurve` and `setTimeOfDay`.
- Whole kit JavaScript: 62.5 KB raw, about 20 KB gzipped (kit 28.2, shopfront 15.3, props 10.4,
  palm 8.6).
- Textures: 15.3 MB across 40 files. Heaviest: `asphalt_normal_1024` 2.36 MB, `earth_1024` 1.81 MB,
  `asphalt_albedo_1024` 1.34 MB, `clouds_2048` 0.99 MB, `street_fittings_ref` 0.98 MB.
  Sign plates 419 KB, fonts 105 KB (build-time only, not shipped).
- The kit's textures are a large part of the 49 MB first load. A half-resolution set is the obvious
  cut; ask before shipping one.

## Patch 11: night defects, sign housings, half-resolution texture set

### The two black blobs at night
- The mid-road blob was a puddle: `puddleDay #141a1e` at opacity 0.86 is a hole at night. The puddle
  material is now driven by the lamp level, `puddleDay #141a1e` to `puddleNight #3a4148`, with
  `opacity = 0.86 * (1 - lamps)` and `envMapIntensity = 2.2 - 1.5 * lamps`. At night a puddle reflects
  the sky instead of punching a hole in the asphalt.
- The blob at the lamp base was not a puddle. It was a bin-bag prop: `binBags` was scattered at
  `inset 0.75`, and one cluster landed hard against a lamp post where the pool light picks it out as a
  black mass. Two changes: the bag material went from `0x1a1c1d` to `0x4a4e50` (roughness 0.62,
  metalness 0.08), and `scatter()` now skips any `z` within 1.4 m of a lamp position
  (`kit.lines.lampZs`). Nothing is stacked against a lamp post base any more.

### Matte kerb
`gutterMat` was roughness 0.34 / metalness 0.05, which gave the right kerb a chrome band under the
lamp. It is now roughness 0.78 / metalness 0, and `wetMat` went to 0.42 / 0. A kerb is concrete.

### Both pavements lit the same
The paving material was already the same on both sides; the difference was placement. Lamps used to
be generated on one side only for part of the run, so the right pavement sat under more lamp light.
Lamps are now placed by one loop over both sides, offset by half a spacing:

```js
for (let z = -length / 2 + 12; z < length / 2 - 6; z += 26) {
  addLamp(1, z);
  addLamp(-1, z + 13);
}
```

Both kerbs now get the same lamp spacing and the same amount of pool light.

### Sign housings
Every shop sign was a floating lit panel. `src/shopfront.js` now builds a housing behind it:
- a body box `0.12 x 0.56 x (signW + 0.10)` at `faceX + dir * 0.055`, colour `0x3f3a33`, roughness 0.88
- the lit face inset to `signW * 0.90 x 0.40` at `faceX + dir * 0.128`, so the housing reads as a frame
- a sill `0.18 x 0.035 x (signW + 0.16)` under the face at `signY - 0.30`
- two fixing plates at `+/- (signW / 2 + 0.02)`

The sign now has a frame, a lip and two brackets, and reads as mounted rather than pasted on.

### Dusk zenith
Zenith keyed `#1d3252` at 18.0 and `#0f1b2c` at 19.3, pulled from mauve toward blue-grey. The horizon
keyframes keep their warmth (`#b89490` at 18.0, `#4c525f` at 19.3), so the colour still sits low.

### Half-resolution texture set
`textures_half/` is the same 33 texture files at half size, generated with a Lanczos resize that
handles RGBA as separate colour and alpha passes (a plain resize on the additive `lightpool_256` cost
the pools a third of their brightness, which is what the first attempt got wrong).

| | full | half |
|---|---|---|
| 33 ground textures | 14.19 MB | 4.42 MB |
| saving | | **9.76 MB (68.8%)** |

Heaviest single saving: `asphalt_normal_1024` 2.30 MB to 0.62 MB, `earth_1024` 1.77 to 0.55,
`asphalt_albedo_1024` 1.31 to 0.43, `clouds_2048` 0.97 to 0.33.

The demo loads it with `?tex=half` (the base path is passed to `createGroundKit({ basePath })`), so
both sets stay in the repo and the switch is one query parameter.

**Result at eye height, dusk, same camera:** mean pixel difference between the two renders is 0.46
out of 255, with 12 pixels of 921,600 differing by more than 10 (all of them on a sign edge). At
1.7 m the two are the same picture. It ships, and no albedo/normal split is needed.

## Patch 12: street-level detail

Cheap, instanced, and placed by the shopfront's own geometry rather than scattered. Baseline is the
half-resolution texture set (4.42 MiB); no texture was added in this patch.

### 1. Road surface history
- **Patch repairs.** 34 saw-cut repairs, one `InstancedMesh` of a unit plane, each instance scaled and
  rotated to either follow the road or cross it. The colour is a multiplier on the patch texture
  (0.80-1.24, with a small red/blue skew), so a repair is the same asphalt a tone away. An earlier
  pass tinted them as colours rather than multipliers and produced black rectangles; that is the exact
  failure the day-time renders caught.
- **Tar seams.** One seam runs along each gutter joint, four cross the road, and three short ones run
  with it: thin strips of dark tar, not decals that read as paint.
- **Worn lane paint.** Each dash gets one of three opacities (1.0 / 0.74 / 0.5), one in ten is missing
  and a quarter are short, so the centre line reads as paint that traffic has taken rather than a
  stripe of identical marks. (An alphaMap of the tyre-wear ribbon erased the line completely at first;
  the dashes are worn per dash instead.)

### 2. Drainage
- **Gullies.** 18 cast-iron grates, one per run, alternating sides at the kerb line: an instanced pit
  slab and five instanced bars per grate, in matte iron (`0x3c3f40`, roughness 0.76, metalness 0.38).
- **Manholes.** The seven covers were pale and glossy (`0x9c9a95`, metalness 0.65). They are dark iron
  and matte now (`0x5a5854`, roughness 0.78, metalness 0.32).

### 3. Kerb stones
The kerb is no longer one extruded band. It is about 258 individual stones per side, 0.92 m long with
a 9 mm joint, in an `InstancedMesh` with a colour per stone (0.93-1.06, one in twelve weathered, one
in twenty a fresher replacement). The profile, the kerb line and the kerb height are exactly the old
ones; a dark joint band sits 8 mm inside the stones so a gap reads as a seam and never as a hole. The
joint band's face has to be inset: coplanar with the stones it z-fights and the whole kerb face turns
black.

### 4. Wall clutter, placed rather than scattered
`createShopfrontStrip` now exposes `userData.units` (each unit's z-range, centre, door position and
sign height) and `userData.side`, and `props.wallClutter(strips)` mounts things from that:
- a downpipe at every second joint between two units, from the pavement to just under the sign line,
  with brackets and a shoe at the bottom
- a meter box beside the door on about a third of units, at 1.32 m
- an AC unit above the door on a fifth of units, at 2.5 m or below the sign
- a satellite dish on about one unit in fourteen

Everything is clamped below `signY - 0.5`, so nothing crosses the shopfront sign line. The random
AC/dish/meter placement that used to run in `scatter()` is gone.

### Byte cost
| file | before | after | delta |
|---|---|---|---|
| `src/kit.js` | 28,199 | 35,399 | +7,200 |
| `src/props.js` | 10,365 | 12,629 | +2,264 |
| `src/shopfront.js` | 15,310 | 16,636 | +1,326 |
| `demo/main.js` | 7,312 | 7,492 | +180 |
| **total** | | | **+10,970 bytes raw** |

Gzipped: `kit.js` 8,443 to 10,582; the three modules together are 19,419 bytes gzipped. The whole
patch is about **+3.2 KB gzipped**, and no new textures.

New load against the half-resolution baseline: 4.42 MiB of ground textures, 0.40 MiB of sign plates,
~87 KB of JavaScript (about 21 KB gzipped). Everything added in this patch is instanced: 34 patches,
~516 kerb stones, 18 gully pits and 90 gully bars are 6 draw calls between them.

## Patch 12.1: the white V, and the cloned AC units

- **The white V was the sandwich board.** Two 0.55 x 0.85 panels in near-white `paper`, tilted into an
  A and seen edge-on down the street, read as a bright white marker and nothing else. It is a
  chalkboard now: a dark timber frame, a `0x242a26` chalk face and three pale chalk lines, at 0.52 x
  0.80, with the same tilt. It reads as a board at 20 m and as a board up close.
- **AC units.** They were 0.78 x 0.52 x 0.30, pure `white`, identical, one on every fifth unit, so a
  row of them sat at the same height. Now: 0.52-0.70 m wide by 0.34-0.42 m tall, a cloned case
  material per unit tinted from 0.82 to 1.08 of a dirty off-white (`0xa8a297`), roughness varied with
  the tone, the mount height varied between 2.30 and 2.80 m (still clamped under the sign), the count
  halved to one unit in ten, and a soft rust stain on the wall under each bracket.

Byte cost: `src/props.js` 12,629 -> 14,123 (+1,494 raw). Against the pre-patch-12 baseline that is
+3,758 raw for props, and the whole patch 12 set is about +3.5 KB gzipped with no new textures.

## Patch 13: openings that are rooms, glass that reflects

- **Doorways were black rectangles.** Every door was a thin dark box in the wall plane, which reads as
  a hole cut into nothing. Each door is now one of two things: a closed leaf (timber or steel, with a
  knob) on about half of them, or a real 1.4 m room behind the opening, with a floor, a ceiling, side
  walls and one dim lamp so the room reads as a room.
- **Shop glass was a flat sheet.** The interior was a picture plane 2 cm behind the pane, so at noon
  the glass was a uniform blue-grey with one environment highlight. Now there is 1.8 m of room behind
  every glazed front (back wall, floor, ceiling, side walls, a shelf line to catch the light), so the
  pane has depth and parallax at an angle, and the pane itself carries a sky-to-street reflection: a
  canvas gradient, bright at the top of the glass and dark at the bottom, additive at 0.42 opacity,
  fading as the lamps come up so it does not fight the interior at night.
- **`facades/palette.json`** is the facade palette as data for the lead: four wall materials with
  per-building tint ranges, the grime band spec, six window and door types with their opening modules,
  and an explicit list of what the palette expects from the building geometry (wall plane at
  `|x| = 7.00`, openings as world-space rectangles, one material slot per face). `facades/README.md`
  says the same thing in prose. Nothing in it is geometry on the lead's buildings.

Byte cost: `src/shopfront.js` 16,636 -> 21,241 raw (6,019 gzipped, +1,011 gzipped). No new textures: the
reflection gradient is a 4x128 canvas drawn at load. `facades/` adds 5.4 KB of data and prose, and
nothing to the runtime bundle.

## Patch 13.1: the noon pane and the repeating row

- **Glass was brighter than the sky at midday.** Two things were stacking: the pane was at its most
  opaque at noon (0.92) with an environment intensity of 3.0, and the additive sky gradient sat at its
  strongest (0.42) on top of it. Now the reflection is weakest at midday and the pane is at its most
  opaque, which is the way round it should be: at noon you are looking into a room, not out of one.
  Reflection opacity runs 0.11 at noon to 0.26 with the lamps up, environment intensity is 1.5, the
  gradient's top stop is a duller sky, and the pane opacity runs 0.88 to 0.42. Measured in the eye-level
  noon render: pane luminance 73-78 against a sky of 171, so the pane now sits less than half the sky.
- **The row repeated.** `pick()` could and did bring the same green tile front and brown timber frame
  back at a regular interval, and the same trim scheme flattened every front toward brown-grey. Each
  strip now draws its wall material, paint, frontage type, trim scheme and stall riser from shuffle
  bags, which draw without replacement, so a value cannot come back until the rest of the list has been
  used. Neighbours cannot share a wall or a paint.
- **Stall riser.** The band between the plinth and the window sill is the surface you actually read at
  eye height, and it was just wall. It is now its own element, in one of four finishes per unit: painted
  boards, glazed tile, plain plaster, or dark timber, sometimes capped with a board. It is built as two
  segments either side of the doorway so it never closes off a door.
- **Trim** is now one of three schemes: painted to match the wall, dark timber, or galvanised metal.

Byte cost: `src/shopfront.js` 21,241 -> 25,088 raw (7,197 gzipped, +1,178 gzipped). No new textures.
The riser adds two or three meshes per shopfront unit, all on shared materials; if the lead reports a
frame cost they can go into one instanced mesh in a single change.

## Patch 13.2: stall risers as instanced meshes

The risers and their capping boards were two or three meshes per shopfront unit, which is draw calls
rather than memory but still a cost the lead would have had to negotiate. They are now collected during
the strip build and flushed into one `InstancedMesh` per finish: five riser finishes (painted boards,
glazed tile, plain plaster, dark timber, galvanised metal) and three capping schemes (timber, painted,
metal). Per-unit variation is kept as the per-instance colour, which is what an InstancedMesh carries
anyway, so nothing is lost.

Cost: eight draw calls per strip instead of roughly two or three per unit. A strip of twenty units went
from about fifty draw calls to eight. Byte cost: `src/shopfront.js` 25,088 -> 27,121 raw (7,729
gzipped, +532 gzipped), no new textures.

## Patch 13.3: Fresnel glass, divided lights, neutral tint

- **The reflection was a constant, which is the wrong model of glass.** Real glass reflects more the
  shallower the angle you look at it, and a pavement is almost always a grazing view. The additive
  gradient plane is gone. The pane is now a dielectric: `MeshStandardMaterial`, metalness 0, roughness
  0.04, environment intensity 2.6, so the sky environment is reflected weakly head-on and strongly at
  grazing, straight out of the PBR Fresnel term, and the reflection changes as you walk past because it
  is the environment and not a picture. The lamps still win at night: pane opacity runs 0.46 by day to
  0.30 with the lamps up, so more of the lit room shows as the street darkens.
- **A front is divided into lights.** Frame round the opening, two mullions (three lights) on a wide
  front and one on a narrow one, and a transom at two-thirds height. Six bars per front, all collected
  into one `InstancedMesh` per strip with per-instance colour, so the division costs no extra draw
  calls.
- **Tint.** The glass is near-neutral (0x2f3436) and the palette green is gone: `#5f6b57` to `#6d7168`,
  and glazed tile risers are pulled 62% toward a warm grey. The band under the shop window is wall, not
  glass, and it was reading as the colour of the shopfront.

Byte cost: `src/shopfront.js` 27,121 -> 28,054 raw (8,058 gzipped, +329 gzipped). Draw calls per strip:
8 for risers and caps, 1 for the light frames.

## Patch 13.4: the pane reflects the street, not a blank sky

The Fresnel material was right and the thing it reflected was empty. `scene.environment` is the sky and
nothing else, so at a grazing angle the pane was correctly showing a blank sky, which reads as a flat
panel. The demo now bakes two cube maps once at load, from eye height on the pavement in front of a
shopfront run, one per side, so the east fronts reflect the west side of the street and the sky above it
and the reverse. Each strip takes the bake for its side. One-time cost of twelve small renders at load,
no per-frame work, and no extra draw calls.

Two consequences worth knowing:
- The bake captures whatever is in the scene at load. With the lead's real facades in place the
  reflection will sharpen on its own; there is nothing to change.
- A baked daylight street must not stay bright at night, so `envMapIntensity` fades with the lamps
  (2.6 to 0.39) as the pane opacity drops and the interior takes over.

The window and door frame members are now galvanised or painted metal, pulled toward a warm grey, rather
than the wall paint: a white mullion reads as plastic.

Byte cost: `src/shopfront.js` 28,054 -> 28,452 raw (8,201 gzipped), `demo/main.js` 7,492 -> 8,672 raw
(3,334 gzipped). About +830 gzipped together.

## Patch 14: shish hadid, steel shutters, tiled plinth, and the green mystery

- **Shish hadid on every ground-floor window.** Five patterns (straight bars, mesh, horizontal slats,
  diagonal lattice, circle-and-bar), weighted so straight vertical bars are about half of them; a street
  where every window has a different decorative grille reads as a catalogue. Every bar of every grille on
  a strip is in one `InstancedMesh`, so the whole street's grilles cost one draw call. A flat frame
  round each grille, so it reads as a made object rather than floating bars. The lattice is inset by its
  own diagonal reach, or it hangs out of the opening and across the pavement.
- **Steel roller shutters** with the housing box visible above the opening and a guide rail each side,
  some part up and some down. Instanced into one mesh per strip.
- **Plinth and lower wall in ceramic tile at a 20 cm module**, its own material and its own canvas
  texture with grout and per-tile tone variation. Sills, copings and threshold steps went back to plain
  dressed stone: the tile texture stretched over a 0.24 m sill reads as a smooth slab.
- **The green.** The glazed tile texture is itself green (it averages 85,108,99 over the image), which is
  why no amount of tinting the palette pulled the green out of the walls. `tiles_neutral_512.png` is the
  same tile with the saturation pulled to 0.22 and the brightness up 16%, and both the wall tile and the
  riser tile now use it. That is what the black band was: a canvas-texture desaturation that had not
  finished uploading, replaced with a real texture file.
- The room behind shop glass gets a higher daytime glow floor, so an unlit interior reads as a dim room
  and not as a void.

Byte cost: `src/shopfront.js` 28,452 -> 35,425 raw (10,008 gzipped), `src/textures.js` +1 line.
New textures: `tiles_neutral_512.png` 44,518 B full, 25,691 B half. Draw calls per strip: 8 (risers and
caps) + 1 (light frames) + 1 (shish hadid) + 1 (shutter parts) = 11.

## Patch 15: the street network (segments, junctions, unpaved lane)

A district cannot be built from straight strips, so `src/segments.js` replaces the single strip with
centrelines.

```js
const net = createStreetNetwork(kit);
net.addSegment({ id: 'main', a: [-70, -10], b: [58, 16], roadWidth: 8.0, walk: 3.6 });
net.addSegment({ id: 'lane', a: [-22.5, -3.6], b: [-40, -26], roadWidth: 4.2, surface: 'dirt' });
const { group, wallLines } = net.build();
```

- A segment is a centreline plus a cross-section swept along it: road, kerb and pavement on each side,
  at whatever angle the survey gives. Nothing in the module assumes an axis, a corridor or two parallel
  facades.
- **Surfaces are swept with arc-length UVs**, so a texture never stretches along the length of a segment
  however long it is, and the dirt lane has no directional grain to streak at grazing incidence.
- **Junctions**: each node gets an apron disc at the largest half-width meeting there, and every segment
  is shortened by that radius, so roads tile instead of overlapping and z-fighting.
- **The wall-line contract**, which is the interface the district depends on. Every segment side hands
  back:

  `{ segment, side, origin:[x,y,z], end:[x,y,z], dir:[x,y,z], up:[0,1,0], normal:[x,y,z], length, walkWidth }`

  `origin` is the pavement edge at the building line, `dir` runs along the street, `normal` points away
  from the road, `up` is +Y. A building attaches to `origin` and faces `-normal`. That is the whole
  contract: no axis, no assumption that the street runs north.
- **Unpaved lane**: the same sweep with an isotropic earth material, no kerbs, a darker tone, and a
  ragged lower edge band so it does not end on a ruled line where it meets the ground. That is the
  ground at the compound gate, so it is a first-class surface, not a decal.

`demo/network.html` shows three segments, one junction and the lane, with test buildings placed only
from `wallLines` to prove the contract.

Known gaps, so nobody expects more than is there:
- kerb stones are a swept band along a segment, not yet the individual instanced stones the single
  street has; that is the next realism step on the network
- an acute junction can leave a small gap between the apron disc and a segment end
- asphalt shows mipmap streaking at grazing angles; anisotropy needs raising per material on the network

## Patch 16: network against the real survey

`demo/data/real-junctions.json` is Ahmed's survey: 7 streets, 4 test nodes, widths measured on imagery.
The network now builds from it, and three defects the first version shipped with are fixed.

- **A segment is a polyline, not a chord.** `addSegment({points: [[x,z], ...]})`. The cross-section is
  swept along the path with a mitre at each bend, so a bend is a bend, not a fake junction: one surface,
  one run of kerb, one run of pavement. Wall lines are emitted per straight run, so a bend hands back two
  lines rather than a chord. Split a street at real junctions only; consecutive survey points are bends.
- **Asphalt banding is gone.** Two causes: the kit's texture repeat was tuned for its one straight strip
  and was multiplying network UVs that are already in world metres, and anisotropy was 8. Network
  materials clone the textures with repeat 1, anisotropy at the renderer max (16 here), a 4.5 m tile and
  no normal map on the road. The banding was the sampler stepping mips along the grazing direction.
- **Wall lines are outside the kerb.** `sweep()` multiplied the outward offset by the side twice, which
  put both pavements on the same side of the road. Fixed; the demo now measures every wall line's
  distance to its centreline and reports the worst clearance (`window.__check()`): 0 under-kerb lines.
- **Junctions**: the apron is the convex hull of each street's road edge at its own trim distance, not a
  disc, so a 4 m lane meeting a 10 m street is not swallowed. Trims use the real angle between streets and
  skip two runs of the same road passing straight through. Pavement corners are a hull of the four corner
  points clipped by the two road edges (a quad can be a bowtie at a shallow fork, and clipping a bowtie
  lays a ribbon of paving across the road). Corner pieces whose centre falls in a third street's
  carriageway are dropped.
- **Unpaved lane**: earth a shade darker than the open ground, same texture at a finer scale, and two
  edge bands whose outer offset wanders over about a metre sampled every 0.8 m, so the edge is ragged
  rather than ruled. No directional grain, so nothing to streak at grazing incidence.

Remaining gaps, honestly: the apron hull does not cover the gore between two streets whose trims differ
a lot, so a wedge of bare ground can show at a junction (visible at node D); two wall lines still measure
under the kerb where a sharp bend pinches the miter; kerb stones along a network segment are still a
swept band, not the instanced stones the single street has.

Survey notes for the lead: `s14` and `s15` are the same street traced twice in opposite directions
(14.4 m and 12.1 m) - build one or every surface doubles. `s02` doubles back within half a metre at node
C; the demo simplifies points closer than 6 m.

## Patch 17: asphalt colour and the junction gore

- **The asphalt was blue.** The albedo averaged (63,67,73), and no material tint can undo a source
  colour that far off neutral. `tools/make_asphalt_v2.py` rebuilds it: the low-frequency blotch is
  removed (high-pass only), the hue is fixed to a warm neutral, and the result averages (65,62,60).
  Asphalt is a dark neutral grey that goes brown as it ages.
- **The blotch was the old texture's own cloud structure** at a half-metre scale, which a 4.5 m tile
  made read as denim. The high-pass leaves fine aggregate grain; what is left at aerial distance is
  soft, and that is the next thing to chase if it still reads wrong at 40 m.
- **The junction gore**: the road now sweeps into the node at 0.3 of its trim while the kerb and
  pavement stop at the full trim, and the apron hull includes the point where each pair of road edges
  crosses. A junction is asphalt; the pavement stops at the corner with a kerb return.
- **Pavement ends are capped** with a kerb return, so a run of pavement stops at a junction instead of
  ending in mid-air over the road.

Still open: a sliver of ground can remain between the apron and a street at a sharp bend (visible at
node D), and one pavement strip still overhangs there.

## Patch 18: awnings

A shop awning is a steel frame with cloth thrown over it, and it is instanced.

- **Cloth** (`awningFabric`): local +X out from the wall, Z along the street, pitch baked in, so an
  instance needs only position, yaw and width. It sags between its arms, more at the free edge than at
  the wall, and it hangs a valance off the leading edge with a scalloped bottom. Three variants: nine
  scallops, five scallops with a tear and a hanging strip, and thirteen scallops with a deeper sag.
- **Frame** (`awningFrame`): two arms on the pitch, a diagonal stay each, a front bar and two wall
  plates, merged into one geometry.
- **Faded state**: each cloth takes its dye, then is pulled toward a bleached grey by 18-73% depending
  on how long it has been up, and about one in five is dirtier. Colour is per instance, so the row
  never repeats.
- **Cost**: four cloth InstancedMeshes plus one frame InstancedMesh. Five draw calls for the whole
  run, where the old version made a mesh, a valance and two rods per unit.
- **Colour is the rule, fading is the exception** (patch 19): saturated dyes (red, green, blue, ochre,
  maroon, teal, yellow, plum), striped as the most common pattern (45%), then plain (25%), torn (15%)
  and deep sag (15%). Only about one in four has bleached much, and one in five is dirtier. The stripes
  are a vertex colour running out from the wall that the per-instance dye multiplies, so a striped
  awning costs nothing extra.
- **Mounting height is constant per run** (3.02 m, just under the sign line). A row that steps up and
  down reads as a mistake rather than as variation.

## Patch 20: awning coverage and the pavement module

- **Coverage inverted**: 80% of ground-floor units get a fabric awning, 14% a metal canopy, 6% nothing.
  A bare stretch of wall is what reads as an unfinished street, not the awnings.
- **The metal canopy was the pale card**: a floating box with no frame and no lip. It is now variant 4 on
  the same instanced path, with a front lip and the same arms and wall plates as the cloth, so nothing
  hangs without something holding it up.
- **Pavement module** (network only so far): 20 x 10 cm interlocking cement pavers with a 4 mm joint,
  not big stone slabs. Two variants, picked per street so one neighbourhood does not read as the next:
  cool grey running bond (`textures/paver_interlock_512.png`) and warm ochre herringbone
  (`textures/paver_herring_512.png`), both generated by `tools/make_pavers.py`, both tiling at 2.4 m.
  The swept pavement uses a 2.4 m UV scale so one tile is one texture.

Not done: the kit's original single street still builds individual instanced slabs with the old grain
texture; the new paver module is wired into the network sweep only. Swapping the single street over is a
separate edit and I have not made it, so the two demos do not yet show the same pavement.

## Patch 21: one pavement for the whole kit

The single street now uses the same interlocking cement paver module as the network sweep: one plane per
side, 20 x 10 cm pavers with a 4 mm joint at a 2.4 m UV tile, cool grey on one side and ochre herringbone
on the other, so the two demos no longer disagree about the ground. The old 42 cm instanced stone slabs
are kept in the file but hidden (`inst.visible = false`), so the change is one line to revert.

## Patch 22: the herringbone, the kerb and the torn awning

**Integration note (read this first).** Four fixes, no API change. `paverModMatB` (the herringbone
pavement on the west side of the single street) now renders at `color: 0xffffff` because the texture
itself carries 0xc9a882; if you tint that material anywhere, the ochre goes back to mud. `segments.js`
uses the same texture with the same white tint, so the network and the single street agree. The kerb
material on both paths moved from `0xd8d3c9` to `0xb3aca0`: it was reading as a painted white band
rather than a stone edge. Nothing else changed shape, and no geometry moved.

**The herringbone.** `tools/make_pavers.py` drew the warm variant with a function that produced running
bond, not herringbone, so both sides of the street had the same paving. It now walks a lattice of
10 cm half-steps and alternates a 20 x 10 block along x with a 10 x 20 block along z by lattice parity,
which gives true 45-degree courses. Two colour bugs went with it: the field was filled with the block
tone so the joints were invisible, and the per-block jitter was drawn per channel, which swung the hue
and turned the field into confetti. The field is now the joint colour, blocks are the sand tone with one
shared ±9 jitter, and the texture averages (200, 166, 130) against the 0xc9a882 you asked for.

**The kerb.** The profile was already 0.17 m with a chamfered nose and individual stones on a dark
joint band; the colour was what made it read flat. At 0xb3aca0 with the joints and the road-side shadow
it reads as a raised stone edge. `renders/p22-kerb-1.png` is the check.

**The torn awning.** Was skipping three of twenty-two scallop segments; now skips two adjacent ones, so
it reads as one tear with a strip hanging off an otherwise whole awning.

**The canopy frame, confirmed.** `window.__canopyCam()` in the demo drops the camera to 1.32 m and
pitches up at a metal canopy found from the recorded instance list, never from a guessed position.
`renders/p22-canopy2-1.png` shows the near canopy fully in shot with both arms and the wall plates.
`window.__awningCam(variant)` does the same for the cloth variants.

## Patch 23: Los Angeles — the concrete sidewalk, the fan palm and the mast-arm signal

**Integration note.** The game is LA now, so the kit's defaults moved. `createGroundKit` takes
`sidewalk: 'concrete' | 'pavers'` (default `'concrete'`) and `walkWidth` now defaults to 4.2 m, the
commercial-boulevard number, not the 4 m Cairo one. `src/la.js` holds the real proportions the LA work
is built from: storey 3.7 m, retail to the signage band 4.5 m, door 2.1 m, parking lane 2.4 m, through
lane 3.4 m, boulevard 25 m kerb to kerb, sidewalk slab 1.35 m. Build from those numbers, not by eye
against the Cairo kit. The Cairo paver module is intact behind `sidewalk: 'pavers'`.

**Sidewalk.** 1.35 m poured concrete slabs, scored joint, one texture tile per 2 x 2 slabs
(`tools/make_sidewalk.py`, `textures/sidewalk_concrete_512.png`, average (202, 197, 187)), with the
darker 0.45 m band the city pours against the kerb, and a hairline crack in one slab of four.

**Fan palm.** `createPalm({ variant: 2 })` is the Washingtonia: a bare column 13.5 to 19.5 m tall, a
small crown with a tight spread, and a thatch skirt of eight dead fronds. `createPalmRow(..., {
variants: [2], spacing: 13, inset: 1.15 })` lines a boulevard. The date palm stays for districts that
want it.

**Mast-arm signal.** `src/signals.js`, `createMastArmSignal(kit, { side, z, armLength, streetName })`.
The pole stands on the sidewalk from `kit.onWalk`, the arm reaches over the carriageway, two heads with
hoods hang from it and the street-name plate rides the arm. `setPhase('red' | 'yellow' | 'green')`
lights one lens per head.

Demo: `?palms=fan&signals=1`, and the road width now comes from `?road=` (default 25 m) with `?walk=`
(default 4.2 m).

## Patch 24: storefronts, a darker sidewalk, tree wells

**Integration note.** `createShopfrontStrip` takes `style: 'la' | 'cairo'`, default `'la'`: plate glass
fronts, security grilles the exception (one in nine, was one in four), awnings on about a third of the
units (was 80%), and the signage band up at 4.15 to 4.45 m, the top of the 4.5 m retail height. Pass
`style: 'cairo'` to get the shutters, grilles and full awning coverage back. `createPalmRow` now plants
every palm in a tree well (`wells: true`): a soil cut-out with a concrete ring, which is what stops the
palms reading as pasted onto the slab.

**Sidewalk.** Albedo dropped from (202, 197, 187) to (188, 182, 171) and the material tint from
0xd8d2c6 to 0xc2bbad, with four different pour tones in the tile, a darker line just inside each
scored edge, and the kerb band darkened to 0x9d9689 and widened to 0.50 m so it reads at eye height.

## Patch 25: lane markings and bleached asphalt

**Integration note.** New `src/markings.js`, `createLaneMarkings(kit, { lanes, stops })`, adds nothing
to the scene unless you add the returned group. Lane boundaries are computed from the width the street
actually has, not from the lane count asked for: a 25 m road cannot hold six 3.4 m lanes plus parking
plus a turn lane, and a marking module that pretends otherwise draws a white line through a lane. Pass
the real stop-bar positions per approach. Demo: `?lanes=1`.

Asphalt albedo lifted from (63,60,58) to (83,81,77) by `tools/bleach_asphalt.py`, a straight gain on
the take-two texture so the aggregate grain survives: LA asphalt is pale and sun-bleached, and the old
value fought the sidewalk.

## Patch 26: photo-matched sidewalk, palm trunk rebuilt

**Integration note.** Two texture changes, no API change. `textures/sidewalk_concrete_512.png` is now
neutral concrete at albedo (173,173,171) with the slab material at 0xc8c6c1 and the kerb band at
0xa6a5a1; `textures/palm_trunk_1024.png` is regenerated with an irregular, low-contrast leaf-base map
and `createPalm` gains a root flare. Run `tools/make_sidewalk.py` and `tools/make_palm.py` to rebuild.

**Sidewalk, matched against a photograph.** The reference is a sunlit Los Angeles sidewalk (Wikimedia,
Arcade Theater Sidewalk, CC BY-SA 3.0): pavement mean (147,146,154), blue-biased, not warm. The render
was (156,148,143): six percent hot and warm by thirteen. Two passes brought it to (150,149,155), within
three units of the reference on every channel. The first attempt overshot into blue, which is the
warning: a cool cast is right, a blue sidewalk is not.

**Palm trunk.** The old map was a regular staggered diamond with a 5 px near-black groove, which reads
as a pattern printed on a cylinder. Rebuilt as drifting rows of shallow leaf-base plates, every one a
different width, angle and tone, low contrast, a shadow under the lower edge only, an occasional scar,
and denser and darker toward the base. The trunk also gets a root flare at the ground.

## Patch 27: street furniture, sun-bleached trunk, LA trims

**Integration note.** New `src/furniture.js`: `parkingMeter`, `fireHydrant`, `busBench`, `dumpster`,
`utilityPole`, `wireBetween`, and `createFurnitureRun(kit, { side, z0, z1, seed })`, which places a
whole run and strings the wires between consecutive poles. Everything places through `kit.onWalk`, so
it follows the street width. Demo: `?furn=1`.

**Palm trunk, second pass.** The first rebuild fixed the pattern and went too dark: a sunlit Washingtonia
is a pale grey-brown, not a dark column. Base tone is now (163,154,138), the plates differ by tone
rather than by shadow, and the material tint is 0xb6ad9c.

**LA shopfront trims.** Timber trims and dark plank risers were reading as a fence bolted to the wall,
so under `style: 'la'` the trim bag is painted steel, aluminium and stone, and the riser bag is stucco,
tile and metal. The grille bars moved back from 0.125 to 0.095 from the face so they sit in the reveal
rather than standing proud of it.

## Patch 28: base clutter, the window unit, and the end of the timber base

**Integration note.** Two new modules and three fixes. `src/clutter.js`:
`createBaseClutter(kit, { side, z0, z1, seed, unit })` hangs the wall-meets-pavement detail on the
building line — per-building join shadow and downpipe, meter box, electrical panel, conduit run, AC
condenser on a bracket with a drip line, bolted-on sign, junction box, and a tinted grime band — all
flushed into one InstancedMesh per part type. `src/windows.js`: `createWindowRun(kit, { side, faceX,
z0, z1, floors, gap, styles, seed })` places instanced window geometry along a wall line;
`createWindowUnit({ style, w, h })` returns the merged parts if the lead wants to merge into his own
system. Wire order: base clutter and windows both read `kit.lines.walkOuterX` for their default face,
so set the street width first; pass an explicit `faceX` when a wall is not on the building line. Demo:
`?clutter=1`, `?win=1`.

**Windows are geometry, not a texture.** Each unit is a frame (55 mm face, 130 mm deep, proud of the
wall by 18 mm), a reveal lining the opening, a sill that projects and tilts out, glass set 120 mm back
from the face, a dark plane another 220 mm behind that so the glass is a depth rather than a painted
card, and muntins where the style has them: `sash` (double hung, one meeting rail), `loft` (steel
factory sash, 2 x 3 grid of thin bars), `awning` (top-hinged, one rail high up), `picture` (fixed
light). Built once per style in local space (x along the wall, y up, +z out of the wall), merged into
one geometry per material, then instanced: one InstancedMesh per style and part. Per-instance frame
colour from a bag of seven, per-instance glass tint from five, per-instance scale +/-10 %, a 7 % chance
of a blank bay, and a per-floor z offset so floors do not line up. A 200 m block of two floors is 10
draw calls.

**The timber base, third attempt, and what it actually was.** Not the riser cap. The riser colour and
the capping board were already neutral; the warm band was the *painted trim* material, which for LA was
still a darkened wash of the wall paint (`paint * 0.74` mixed toward cream), so a unit whose wall was
`#8a6a52` got a brown band under its glass. Under `style: 'la'` the painted trim is now cream or grey
aluminium (`#e4dfd2`, `#d2ccbe`, `#bcb7aa`, `#918e86`) at metalness 0.08. Note: this adds a draw from
the shopfront RNG, so the strip re-rolls — patch 28 frames are not bay-for-bay comparable with patch 27.

**Props stop being timber.** `createPropKit(kit, { style: 'la' })` swaps the timber street-furniture
palette (café benches, tables, crates) for powder-coated steel and aluminium. Same geometry, different
material.

**Bench and awning, from the patch 27 notes.** The bus bench is rebuilt to 1.8 x 0.45 m with steel end
panels instead of four thin legs, set back against the building line with its back to the shop and its
face to the street. Awning sags deepened to 0.21-0.31 m with the droop falling off along the valance,
so the fabric hangs instead of reading as a flat card.

## Patch 29: the running surface, the haze, Latin signage, and a pavement with a history

**Integration note.** Everything here is inside the existing modules and needs no new wiring:
`src/kit.js` gained the road wear (wheel paths, gutter stain, oil drips) and a denser noon haze;
`src/textures.js` now loads the Latin sign plates from `textures/signs-la/` (the Cairo plates are kept
in `textures/signs-cairo/` for `style: 'cairo'`); `src/clutter.js` gives meter boxes and panels a real
face; `src/windows.js` takes the 75 mm frame; `tools/make_sidewalk.py` sets the walk out in 1.4 m
panels. Regenerate the sidewalk texture with `python3 tools/make_sidewalk.py` — the half-resolution
copy is written in the same run.

**The asphalt has a surface.** Two wheel paths per through lane, a gutter stain hard against each kerb
and fading inward, and 26 soft oil drips in the parking lanes, all as transparent gradient strips over
the existing patches and tar seams. Four draw calls for the whole length.

**Haze.** Noon fog went from 0.0034 to 0.0062 with a warmer fog colour, and the horizon haze band
(`hazeAmount`) to 1.0. The far end of the street now washes out instead of ending in a hard line.
Clouds are still the sky's weak point and are the next item.

**Signage.** Ten Latin plates: MERCER & CO., SUNSET LIQUOR, WASH & FOLD, HARDWARE, CAFE, FRESH MARKET,
PANADERIA, TAILOR, PHARMACY, AUTO PARTS. Generic trade names, a rule, a colour band, wear and grime —
no readable brand. Generated by `tools/make_signs_la.mjs` from `tools/signs_la.html`.

**The white rectangle, named.** It was the meter box: a 0.34 x 0.46 m steel cabinet in a plain light
material at 1.45 m, which is exactly eye height. It now carries a door seam, a latch, a label plate and
four screws, and the electrical panels use the same face.

**Pavement.** Panels are 1.40 m (the tile is 2 x 2 panels = 2.80 m, so the UV still lands on the
joints). The texture now carries four pours with a wider value spread and a little hue drift, 70 gum
spots, three soft oil blobs, one patched panel with saw-cut edges, two hairline cracks, a damp band on
the kerb side and dirt gathering at the joints. Mean albedo is held at 176 so the photo match from
patch 26 still holds.

**Window, 75 mm frame.** The face widened from 55 to 75 mm and the set-back stayed at 120 mm, so the
reveal reads as depth. The reveal material darkened to `#8d887e` and the glass takes a sky gradient
instead of one flat tone.

## Patch 30: a December sun, shade that is not blue, and walls that are not leaking

**Integration note.** All inside `src/kit.js` and two texture plates; nothing new to wire. The daylight
presets now describe a Los Angeles December sun (34 degrees at noon, 19 at four), the shadow map is
4096 over a 144 x 240 m box, and the hemisphere and a small warm bounce light are what light a surface
the sun has left. `textures/sandstone_wall_512.png` and `textures/plaster_wall_512.png` are retoned
copies of the reference plates, generated by `tools/tone_stone.py` and `tools/tone_plaster.py`; the
originals are untouched. If the lead's renderer has its own tone mapping or exposure, re-check the two
measured values below rather than trusting them.

**The sun.** Noon was 76 degrees up, which is a summer noon and throws nothing: a 12 m building's
shadow barely cleared its own pavement. It is now 34 degrees at noon and 19 at four, azimuth 236, so
the light comes across the boulevard: one pavement and half the carriageway are in shade, the other
side is in sun, and the palm and pole shadows reach out over the asphalt.

**The shadow map.** 2048 over a 110 m box was sized for a demo. It is now 4096 over a box 144 m across
and 240 m along, bias -0.0006, normalBias 0.06, and it still follows the camera, so the texel density
stays usable along an 800 m block. If the block gets longer than about 240 m, widen `sc.top/bottom`
rather than the map, or the shadow will thin at the ends.

**Shade is not blue.** Two causes, both fixed at the source rather than by fighting the material. The
environment reflection of the sky was being mirrored by the two largest horizontal surfaces in the
scene: road `envMapIntensity` 0.45 to 0.16, sidewalk 0.22 to 0.10. And the sky's ambient was still
cool: the daylight hemisphere sky is now `#cbc7bd`, with a warm bounce light (`#cfc2a9`, 0.20) so a
surface in shade keeps its own colour. Measured in the walk frame: sunlit pavement (146, 143, 145)
against the photo reference (147, 146, 154); shaded pavement (92, 90, 89). The albedo from patch 26 is
unchanged, so the surface got its colour back without getting darker or lighter overall.

**Walls stop leaking.** The sandstone and plaster wall plates are photographs, and a photograph of a
real wall carries every stain that wall ever collected as vertical runs the full height of the wall.
Both are now retoned: chroma mostly gone, contrast compressed and lifted, so the mottling stays and the
rust runs do not. Weathering is left to the grime band at the base, the plinth and the sign.

**Clouds.** Coverage at noon went from 0.46 to 0.95 and the shader's cloud mask opened up, so there is
structure in the sky above the haze band now. It is still the weakest part of the sky and the next
thing to work on.

**Trees are not this kit's job any more.** The palm and tree geometry stays in the repository but is no
longer maintained: a vegetation module replaces it. What the street keeps for it is the ground it needs
— the tree wells (`createPalmRow(..., { wells: true })` places a 1.25 m soil pit with a concrete ring),
the planting strips and the soil material, all placed through `kit.onWalk`, so the new module can drop
into the same pits.

## Patch 31: the meter's face, warm haze at the vanishing point, a real cloud plate

**Integration note.** Inside existing modules: `src/furniture.js` (parking meter rebuilt), `src/kit.js`
(noon fog warmed and thinned slightly), `textures/clouds_2048.png` regenerated by
`tools/make_clouds.py`. No new wiring.

**The grey panel was the parking meter.** Raycast at the pixel: `parking-meter` in `furniture-run-E`,
1.5 m from the camera, showing its blank flank. A meter head is one of the closest objects anyone sees
on a pavement, so it now carries what a meter has: a body, a cap band, a rounded top, a lit display in
a bezel, a card reader and slot, a coin slot, a keyed lock, a service tag on the back, a seam on each
flank, a post with a base flange and a collar. The head is 0.26 m across the street face, which is the
dimension that matters when it is read from the road.

**The vanishing point.** The pavement was washing to white because the fog was nearly white
(`#d8d7d2`); it is now `#cfc7b6`, warm, at 0.0058. The far end of the street now goes to warm haze
rather than to over-exposure. Measured in the boulevard frame after the change: pavement at the far
mark (108, 105, 110), road at the same mark (136, 130, 126).

**Clouds.** The plate was soft noise, which reads as fog even at full coverage. It is now a seven
octave fBm pushed through a billow fold, stretched along x, with the deck sitting above the horizon
and a light gradient from the top so the tops read brighter than the bases. Regenerate with
`python3 tools/make_clouds.py`.

## Placing this kit at scale: the contract

One call builds the street and everything else attaches to what it returns.

```js
import { createGroundKit } from './src/kit.js';
const kit = createGroundKit({ basePath, scene, renderer, length: 800, roadWidth: 25, walkWidth: 4.2 });
scene.add(kit.group);
// every frame, after the camera moves:
kit.update(dt, camera);
```

- `length` is how much street to build, in metres, centred on the origin along z. `roadWidth` and
  `walkWidth` are the only numbers that set the street's shape; everything else derives from them.
- `kit.lines` is the frame, and it is the only thing anything should place against:
  `kerbFaceX` (road edge), `walkInnerX` (back of the kerb), `walkOuterX` (building line),
  `walkTop` 0.18, `roadY` 0.02, `kerbTop` 0.17, `halfW`, plus `lampZs`, `poleZs`, `treePitZs`.
- `kit.onWalk(side, z, inset)` gives a point on the pavement, `inset` measured from the building line
  back toward the kerb; `kit.onRoad(side, z, inset)` the same on the carriageway; `kit.outward(side)`
  the direction the pavement faces; `kit.along(z0, z1, step)` a list of z stations.
- `side` is -1 or +1. Build one run per side and pass `side` through; nothing may assume +1.
- `kit.setTimeOfDay(hour)` drives sun, sky, fog, lamps and exposure from the presets; the December sun
  is the daylight preset (34 degrees at noon). `kit.update(dt, camera)` must run every frame: the
  shadow camera and the sky dome follow the camera, and the lamps animate.
- The shadow map is 4096 over a 144 x 240 m box. Past about 240 m of visible street, widen
  `sun.shadow.camera.top/bottom` in `src/kit.js` rather than the map size, or the shadow thins at the
  ends.
- Anything that is not the street itself — buildings, vegetation, vehicles, people — takes its ground
  contact from `kit.lines` and `kit.onWalk`, never from a world coordinate. That is what lets the
  street width change without breaking the scene.

## Patch 32: scattered cloud, not a lid

**Integration note.** One texture and one parameter: `textures/clouds_2048.png` regenerated by
`tools/make_clouds.py`, and the noon `cloud` value in `src/kit.js` down from 0.95 to 0.55. Nothing to
wire.

The plate was a high-coverage field, which is why it read as one continuous grey mass over the middle
of the sky. It is now built so that only the cores of the billow field become cloud, a slow
low-frequency mask opens whole regions to clear blue, and the deck is a Gaussian centred above the
horizon that thins toward it. Coverage is about 15 % of the plate with gaps tens of degrees wide, which
is what makes it read as sky rather than as a lid. Regenerate with `python3 tools/make_clouds.py`.

## Patch 33: many strips, one set of lights

**Integration note.** New `src/lighting.js` with `createGroundLighting({ scene, renderer, textures, shadowSpan, shadowMap })`.
`createGroundKit` no longer creates lights of its own: it takes `lighting: rig` (or `share: otherKit`) and
uses that rig. The first strip creates the rig, every later strip is handed it. Nothing else changed in
the kit's own API, and `kit.setTimeOfDay`, `kit.update`, `kit.state`, `kit.sun`, `kit.hemi` and
`kit.sky` all still work and now point at the shared rig.

```js
const rig = createGroundLighting({ scene, renderer, textures });   // once
const a = createGroundKit({ scene, renderer, lighting: rig, length: 240 });
const b = createGroundKit({ scene, renderer, lighting: rig, share: a, length: 240 });
a.group.position.z = -240; b.group.position.z = 240;               // strips butt end to end
```

**What was wrong.** Every kit built its own sun, hemisphere light, ambient bounce, sky dome, fog,
environment map, tone mapping and shadow map. Two kits in one scene meant two of each: the second
instance's `renderer.toneMapping`, `scene.environment` and `scene.fog` won, the extra directional and
hemisphere lights doubled the ambient, and the scene went dark. That is why a second strip could not be
stood beside the first.

**What the rig owns now.** The sun (with the shadow map and its box), the hemisphere light, the ambient
bounce, the sky dome and its environment map, the fog, `renderer.toneMapping` and the exposure, and the
time-of-day state. Kits register a per-hour listener for their own materials (puddle fade, lamp pools,
kerb lights, shop interiors), so a shared clock costs nothing.

**Placement.** Everything a strip owns — its geometry, and every shopfront, clutter, furniture and
window run placed against it — goes into `kit.group`. Move `kit.group` to place the block; the strip's
own coordinates stay local, so `kit.lines` and `kit.onWalk` keep meaning the same thing in every strip.
Strips butt cleanly when their groups are one `length` apart.

**Two strips do not stack shadows.** There is one shadow map and one sun, so overlapping strips cannot
double up. The shadow camera follows the viewer, so its box is a view window rather than a length limit:
a 240 m box covers whatever is visible from the camera at any street length. `shadowSpan` widens it if
someone wants shadows cast across more than 240 m in one frame.

**Demo.** `?strips=3&striplen=120&cam=long` builds three strips end to end and looks down the length of
them. `?shadow=512` is there for slow software renderers; leave it off in the real build.

## Patch 34: the tree pit, and the panel grid

**Integration note.** `src/palm.js` (`treeWell`), `tools/make_sidewalk.py`. Regenerate the pavement with
`python3 tools/make_sidewalk.py`; the half-resolution copy is written in the same run. Nothing to wire.

**The tree pit was a frame lying on the pavement.** The well group was offset 60 mm above the walk
surface, so its frame sat proud with a shadow gap underneath, and its soil was *below* the paving plane
and therefore invisible. It is now flush: the frame's top is 4 mm above the slab, its inner face drops
into the pit, the soil disc sits 2 mm above the surface with a gradient that darkens toward the pit
walls, and a shadow ring inside the frame does the depth. At eye height it reads as an opening. The pit
is 1.4 m square with a 0.14 m edge.

The pavement is one plane, so the opening is faked rather than cut. If a real hole is ever needed, the
walk plane has to be built with a hole at each pit; at eye height the fake holds.

**Panels.** The walk is laid out in 1.40 m panels: the texture tile is 2 x 2 panels = 2.80 m, and a
4.2 m pavement is three panels across. The mid-tile joint is now drawn as dark as the tile-edge joint,
because at a grazing angle the edge joint was winning and the grid could read as 2.80 m panels. If a
1.5 m panel is wanted instead, change `SLAB`/`TILE_M` in `tools/make_sidewalk.py` to 1.5/3.0 and `TILE`
in `src/kit.js` to 3.0, then regenerate.
