# حيّ النخيل — Hayy al-Nakhil (web)

A playable web reconstruction of the Nakhil district, built with Three.js and WebGL.

Two apps live here:

- `game/` — the game: island terrain, the district grid, the player, the car and the Arabic UI.
- `city/` — the street test: one street of buildings on the ground kit, used to judge materials,
  shopfronts, pavement and lighting before they go into the game. This is the one deployed as a preview.

`ground/` is the shared street kit both use: road, kerbs, pavers, shopfronts, sky and the day cycle.

## Run it

```
cd city      # or: cd game
npm install
npm run build
npm run serve
```

Each app builds to its own `dist/`, which is a plain static bundle. Serve it with any static file
server; nothing needs a backend.

## Layout

- `game/src/districts.js` — the eight districts, their polygons, colours, building mixes and streets
- `game/src/buildings.js` — the building generator
- `game/src/materials.js` — PBR materials, per-house tint and weathering
- `ground/src/` — the street kit (road, kerbs, pavers, shopfronts, sky, day cycle)

Third-party assets and licences are recorded in `game/CREDITS.md` and `ground/CREDITS.md`.
