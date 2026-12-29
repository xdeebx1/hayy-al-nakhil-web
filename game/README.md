# حيّ النخيل — Hayy al-Nakhil

A playable web reconstruction of the Nakhil district: an island of lime-plaster houses,
a market street, a harbour, farmland and hills, built with Three.js and WebGL. The player
walks, runs and drives; the district layout lives in one data file (`src/districts.js`) so
the plan image and the game never disagree.

## Run it

```
npm install
npm run build      # writes dist/
npm run serve      # http://localhost:8093
```

`dist/` is a plain static bundle: `index.html`, `styles.css`, `bundle.js` and `assets/`.
Serve the folder from any static file server; nothing needs a backend or a proxy.

## Layout

- `src/districts.js` — the eight districts, their polygons, colours, building mixes and the street network
- `src/buildings.js` — the building generator (chamfered geometry, window units, arcades, balconies)
- `src/materials.js` — PBR materials, per-house tint and weathering
- `src/world.js` — the island terrain, the city grid and placement
- `ground/` — the street kit: road, kerbs, pavers, shopfronts, sky and the day cycle
- `tools/mkpbr.py` — generates the normal, roughness and AO maps from the photographic tiles

## Licences and credits

Third-party assets and their licences are recorded in `CREDITS.md`. In short: the ground
textures and street kit come from the Nakhil ground module; the plaster, paving, asphalt and
sand photographs are CC0; the palm cut-outs are from the original Godot project; the Arabic
fonts are SIL Open Font License. Nothing paid or licence-restricted is included.
