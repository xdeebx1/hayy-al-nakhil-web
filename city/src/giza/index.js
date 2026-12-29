// Giza: the whole plateau as one area. Everything that shares a material ends up in a single
// merged mesh, so the area costs a handful of draw calls no matter how much detail it carries.
import * as THREE from 'three';
const PARAMS_DEBUG = new URLSearchParams(location.search);
import { MON, QUEENS, PIN, toLocal } from './geo.js';
import { Bucket } from './build.js';
import { GIZA_PRESETS, makeGizaMaterials } from './materials.js';
import { addCauseway } from './causeway.js';
import { heightAt, buildTerrain, buildBoulders } from './terrain.js';
import { addPyramid, addCasingCap, addGraniteBand, addKhufuCasingBlocks, addSmallPyramid, addMastabas } from './pyramids.js';
import { addSphinx } from './sphinx.js';

export function buildGizaArea({ kit, loader, basePath, renderer }) {
  const mats = makeGizaMaterials(loader, basePath);
  const group = new THREE.Group();
  group.name = 'giza-area';

  const Bmason = new Bucket({ uvScale: 4.8, macroScale: 130 });
  const Bstrata = new Bucket({ uvScale: 6.5, macroScale: 150 });
  const Btura = new Bucket({ uvScale: 2.2, macroScale: 90 });
  const Bgran = new Bucket({ uvScale: 3.2, macroScale: 90 });
  const Bsand = new Bucket({ uvScale: 6, macroScale: 400 });

  buildTerrain(Bsand, Bstrata);

  addPyramid(Bmason, MON.khufu, { seed: 3 });
  addPyramid(Bmason, MON.khafre, { seed: 7 });
  addPyramid(Bmason, MON.menkaure, { seed: 11 });
  addCasingCap(Btura, MON.khafre, MON.khafre.height - 15);
  addGraniteBand(Bgran, MON.menkaure, 16);
  addKhufuCasingBlocks(Btura, MON.khufu);
  for (const q of QUEENS) addSmallPyramid(Bmason, q, heightAt(q.x, q.z));
  addMastabas(Bmason, { x0: -160, z0: -170, rows: 8, cols: 10, dx: 27, dz: 29, groundAt: heightAt });
  addSphinx(Bstrata, Bmason, Bgran);
  addCauseway(Bmason, heightAt, [MON.khafre.x + 118, MON.khafre.z + 6], [MON.sphinx.x + 58, MON.sphinx.z + 62]);
  addCauseway(Bmason, heightAt, [MON.khufu.x + 125, MON.khufu.z + 48], [MON.sphinx.x + 150, MON.sphinx.z - 30]);

  group.add(Bsand.mesh(mats.sand, 'giza-sand'));
  group.add(Bstrata.mesh(mats.strata, 'giza-rock'));
  group.add(Bmason.mesh(mats.masonry, 'giza-masonry'));
  group.add(Btura.mesh(mats.tura, 'giza-casing'));
  group.add(Bgran.mesh(mats.granite, 'giza-granite'));
  group.add(buildBoulders(mats.strata, 170));

  const H = (x, z) => heightAt(x, z);
  const k = MON.khufu, kh = MON.khafre, mn = MON.menkaure, sp = MON.sphinx;

  const views = {
    'khufu-base': { pos: [k.x + 4, H(k.x + 4, k.z - (k.baseWid / 2 + 108)) + 1.75, k.z - (k.baseWid / 2 + 108)], look: [k.x, k.baseY + 62, k.z + 40], fov: 74 },
    sphinx: { pos: [sp.x + 62, H(sp.x + 62, sp.z - 12) + 1.75, sp.z - 12], look: [sp.x - 2, sp.baseY + 10, sp.z], fov: 52 },
    panorama: { pos: [-760, H(-760, 620) + 1.7, 620], look: [k.x - 120, 90, k.z + 120], fov: 48 },
    wide: { pos: [760, 300, 1180], look: [k.x - 150, 30, k.z + 220], fov: 46 },
    plateau: { pos: [150, H(150, 300) + 1.7, 300], look: [700, -10, 700], fov: 60 },
    khafre: { pos: [kh.x + 150, H(kh.x + 150, kh.z - 150) + 1.75, kh.z - 150], look: [kh.x, kh.baseY + 100, kh.z], fov: 66 },
    'sphinx-34': { pos: [sp.x + 48, H(sp.x + 48, sp.z - 34) + 9, sp.z - 34], look: [sp.x - 6, sp.baseY + 9, sp.z + 2], fov: 50 },
    'sphinx-side': { pos: [sp.x - 2, H(sp.x - 2, sp.z + 78) + 9, sp.z + 78], look: [sp.x - 2, sp.baseY + 8, sp.z], fov: 50 },
    'khufu-west': { pos: [k.x - (k.baseWid / 2 + 96), H(k.x - (k.baseWid / 2 + 96), k.z + 26) + 1.75, k.z + 26], look: [k.x + 30, k.baseY + 64, k.z], fov: 72 },
  };

  return {
    id: 'giza',
    sunSize: 2.6,
    group,
    presets: GIZA_PRESETS,
    shadow: { half: 320, far: 1000, bias: -0.0004, normalBias: 0.09 },
    groundY: H,
    eye: 1.7,
    walk: 4.6,
    run: 13.0,
    bounds: { x0: -1050, x1: 820, z0: -520, z1: 1250 },
    spawn: { pos: [PIN.x, H(PIN.x, PIN.z) + 1.7, PIN.z], yaw: -0.55, pitch: 0.06 },
    views,
    // solid things the player cannot walk through
    blockers: [
      { x: k.x, z: k.z, hx: k.baseLen / 2 + 2, hz: k.baseWid / 2 + 2 },
      { x: kh.x, z: kh.z, hx: kh.baseLen / 2 + 2, hz: kh.baseWid / 2 + 2 },
      { x: mn.x, z: mn.z, hx: mn.baseLen / 2 + 2, hz: mn.baseWid / 2 + 2 },
      { x: sp.x + 4, z: sp.z, hx: 42, hz: 11 },
    ],
    dispose() {
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      for (const m of Object.values(mats)) m.dispose();
    },
  };
}
