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
