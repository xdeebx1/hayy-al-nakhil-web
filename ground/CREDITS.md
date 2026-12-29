# Credits and licences — ground / street / lighting kit

## Photographic textures
Taken from the build of **«مقص ٧» / QTA 7** (`games.yaseenzain.com/qta-7`), supplied by Ahmed as
`qta7-mirror-*.zip` on 2026-12-29 and used here at his request ("take the ground from there"):

| file in this kit | source in the QTA 7 package | use |
|---|---|---|
| `textures/asphalt_atlas_512.png` | `assets/materials.*.webp`, top-left quadrant (asphalt with cracks and patches) | base of the road albedo |
| `textures/asphalt_detail_512.png` | `assets/road_damaged_clean.*.webp` | second-scale detail multiplied into the road albedo |
| `textures/earth_512.png`, `textures/earth_1024.png` | `assets/earth.*.webp` | bare ground around the street |
| `textures/clouds_2048.png` | `assets/clouds.*.webp` | faint cloud layer in the sky shader |
| `textures/street_fittings_ref.png` | `assets/street-fittings.*.webp` | reference only (not loaded by the kit) |

The QTA 7 package did not ship a licence file. These are reused on the basis that the package is
Ahmed's own material; **if the photographic sources behind them are third-party stock, their licence
must be confirmed before this ships publicly.** Everything else in `textures/` is generated
(see below) and carries no third-party claim.

## Generated textures (no third-party rights)
`asphalt_albedo_1024.png`, `asphalt_normal_1024.png`, `asphalt_rough_1024.png`,
`paint_dash_512.png`, `manhole_512.png`, `patch_tar_512.png`, `trench_1024.png`,
`wet_strip_64x256.png`, `concrete_512.png`, `concrete_normal_512.png`, `paver_grain_256.png`,
`soil_256.png`, `lightpool_256.png` — produced by `tools/make_textures.py` (NumPy + Pillow) from
the source images above plus procedural periodic noise. Regenerate with
`python3 tools/make_textures.py`.

## Code
- **three.js** r188 — MIT. `node_modules/three` (dev dependency; the kit only imports `three`).
- Sky shader, road/sidewalk/kerb geometry, furniture and the day-night driver: written for this kit.

## Fonts
The QTA 7 fonts (cairo / lalezar / marhey / rakkas / reem-kufi) are **not** copied into this kit; the
demo uses system UI fonts so no font licence travels with the module.

## Date palm (patch 8)
- `textures/palm_frond_1024.png`, `textures/palm_trunk_1024.png`: generated procedurally by
  `tools/make_palm.py` in this repo (numpy + PIL). No third-party source, no photographic input.
  Same licence as the rest of this kit's generated textures.
