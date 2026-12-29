# LA street-tree and vegetation kit

Procedural trees for the Hayy al-Nakhil Los Angeles scene: real branching
structure, leaf cards with alpha-tested shadows, four LOD levels, instanced
placement for a whole block. No binary assets: bark and leaf textures are drawn
from a seed at load time, so there is nothing to licence and nothing to ship
besides the source.

## Drop-in for the residential kit

`src/residential-vegetation.js` in the house kit calls one function:

```js
import { createVegetationProvider } from './vegetation/index.js';
import { createResidentialKit } from './residential/residential.js';

const vegetation = createVegetationProvider();
const kit = createResidentialKit(env, { vegetation });
```

The provider has the signature the adapter expects:

```js
provider(items, env) -> THREE.Object3D
// items: [{ kind, x, y, z, height, seed, yaw, tint, radius }]   world coordinates, y = ground
```

It returns **one object** holding every tree and shrub in the batch. It instances
per species per LOD across the whole batch, and it keeps its own LODs current
from the first mesh's `onBeforeRender`, so the kit does not have to tick it.

`kind` is a stable string set:

`washingtonia` (Mexican fan palm) · `phoenix` (Canary date palm) · `jacaranda` ·
`ficus` · `plane` · `magnolia` · `olive` · `crapemyrtle` · `shrub`

Unknown kinds are skipped and reported back in `group.userData.unknownKinds`
rather than throwing inside a house build. `height` and `radius` are honoured
per instance (vertical and crown scale); `yaw` rotates; `tint` is a number
multiplier around 1.0. Hedges, beds and flowers stay with the house kit: this
module only owns trees and shrubs.

## API

```js
createTree(kind, height, seed)        // THREE.Group with 4 LOD levels, .userData.update(camera)
createVegetationProvider(opts)        // (items, env) -> Object3D   (the adapter contract)
new VegetationField(opts)             // .add(kind, instances), .update(camera), .stats()
measureKind(kind, height)             // triangles + draw calls per LOD
SPECIES                               // the species table (see below)
```

LOD bands (metres, from the camera): near 0-45, mid 45-130, far 130-340,
impostor 340+. Change with `createVegetationProvider({ lodDistances: [...] })`.

## How a tree is built

A trunk, then primary limbs leaving it at real angles, then secondary limbs,
then twigs; the leaf clusters sit at the ends of the twigs. The crown is the sum
of those clusters, not a volume filled with leaves, so it has holes, a heavy
side and a silhouette that changes with the species.

Three things do most of the work:

- **Crown envelope as offset lobes.** The crown surface is the outer envelope of
  five offset ellipsoids, not one. Limbs grow until they reach it and then run
  along it, so the silhouette has bumps and hollows instead of reading as a dome.
- **Cards shrink toward the edge.** A card's size is scaled down by up to 42%
  as it approaches the silhouette, which breaks the outline up instead of
  leaving a clean circle of card edges.
- **Normals are crown-radial.** Leaf cards shade from the crown's outward
  direction, blended with the card's own normal, plus a per-card darkening
  toward the inside. That is what stops a mass of cards looking like flat decals.

Bark UVs are in metres, so the grain is the same physical size on a 4 m olive and
a 20 m plane. Leaf cards carry alpha and every leaf mesh has a matching
`MeshDepthMaterial` with the same `alphaTest`, so leaf shadows are cut out, not
solid quads.

## Cost, measured

Per tree, geometry as built (triangles include the trunk, limbs and every leaf
card; draw calls are the number of meshes in that LOD):

| species | height | LOD0 near | LOD1 mid | LOD2 far | LOD3 impostor |
|---|---|---|---|---|---|
| `washingtonia` | 16 m | 910 tri / 3 dc | 353 tri / 3 dc | 97 tri / 2 dc | 97 tri / 2 dc |
| `phoenix` | 11 m | 1,846 tri / 2 dc | 565 tri / 2 dc | 121 tri / 2 dc | 121 tri / 2 dc |
| `jacaranda` | 10 m | 28,165 tri / 3 dc | 1,641 tri / 3 dc | 237 tri / 3 dc | 24 tri / 3 dc |
| `ficus` | 9.5 m | 30,847 tri / 2 dc | 2,351 tri / 2 dc | 272 tri / 2 dc | 24 tri / 2 dc |
| `plane` | 15 m | 21,225 tri / 2 dc | 1,574 tri / 2 dc | 286 tri / 2 dc | 24 tri / 2 dc |
| `magnolia` | 8.5 m | 30,692 tri / 2 dc | 1,252 tri / 2 dc | 272 tri / 2 dc | 24 tri / 2 dc |
| `olive` | 6.5 m | 67,252 tri / 2 dc | 4,142 tri / 2 dc | 570 tri / 2 dc | 96 tri / 2 dc |
| `crapemyrtle` | 5.5 m | 95,204 tri / 3 dc | 5,206 tri / 3 dc | 591 tri / 3 dc | 116 tri / 3 dc |
| `shrub` | 1.4 m | 212,029 tri / 2 dc | 10,951 tri / 2 dc | 888 tri / 2 dc | 144 tri / 2 dc |

A block of 32 trees as the residential kit asks for them (12 washingtonia, 4
phoenix, 8 ficus, 4 jacaranda, 4 plane), measured through the provider:

| camera | draw calls | triangles | trees |
|---|---|---|---|
| 12 m | 34 | 214,241 | 32 |
| 90 m | 31 | 26,953 | 32 |
| 260 m | 22 | 5,602 | 32 |

A tree at 150 m costs 1/40th of a tree at 5 m. Draw calls stay in the low
thirties for the whole block because instances are batched per species, variant
and LOD, and split into spatial cells (400 m default) so frustum culling still
works.

Build cost: 40-90 ms per tree for all four LODs at once, once, at load. The
provider builds 32 trees in about 1.2 s cold (textures included), then nothing
per frame except matrix refills when the camera moves more than 3 m.

## Species notes

- **washingtonia** - slim trunk, palmate fan fronds with hanging filaments, a
  skirt of dead fronds below the crown. The boulevard palm.
- **phoenix** - thick trunk with a diamond-pattern bark (texture tiles at 2.6 m
  so the diamonds are ~0.33 m), long arching pinnate fronds, old frond-base
  stubs up the trunk.
- **jacaranda** - feathery bipinnate cards, and 42% of outer clusters carry
  purple flower panicles.
- **ficus** - wide spreading crown, low limbs, buttressed trunk.
- **plane** - mottled cream/olive bark, lobed leaves.
- **magnolia** - dark leathery leaves, conical crown, low branching.
- **olive** - multi-stem, gnarled bark, narrow silver leaves.
- **crapemyrtle** - multi-stem vase, peeling cinnamon bark, pink flower
  clusters on 55% of tips.
- **shrub** - the same branching engine with a small crown.

## Files

```
src/index.js        public API + residential provider + block measurement
src/species.js      the species table (the look of every tree lives here)
src/tree.js         broadleaf growth, crown envelope, leaf clusters, LOD levels
src/palm.js         palms: trunk, fronds, skirt, stubs
src/small.js        shrub/hedge/ground/flower builders (hedges stay with the house kit)
src/textures.js     procedural bark (albedo + normal) and leaf card atlases
src/geometry.js     buffer builder, tapered tubes, bent cards
demo/               proof-frame harness (window.renderFrame)
tools/shot.mjs      headless capture + measurement
```

## Not done

- No billboard impostor texture: LOD3 is a handful of large cards, not a baked
  sprite. If the scene needs trees past ~400 m, that is the next thing.
- Ficus aerial roots are off (they read as cables at street distance).
- Wind, sway and season are not in the shader yet.
