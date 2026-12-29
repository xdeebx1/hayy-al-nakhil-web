// Species table. Numbers are the contract for the look of each tree; the
// growth engine in tree.js turns them into branches and leaf clusters.
//
// Lengths are metres, angles degrees. Crown values are fractions of tree height:
//   cy  = crown centre height / height
//   rx,ry,rz = crown radii / height
//   lobes / lobeAmp = radial modulation that keeps the silhouette irregular
//   asym = one-sided bulge so a tree has a heavy side

export const SPECIES = {
  // ---------------------------------------------------------------- broadleaf
  ficus: {
    id: 'ficus',
    label: 'Ficus microcarpa (Indian laurel fig)',
    category: 'broadleaf',
    height: [7.5, 11.5],
    defaultHeight: 9.5,
    trunk: { radiusFrac: 0.038, heightFrac: 0.30, flare: 1.0, taper: 0.55, lean: 0.05, curve: 0.6, stems: 1, aerialRoots: 0, buttress: 1 },
    crown: { cy: 0.60, rx: 0.60, ry: 0.33, rz: 0.60, lobes: 5, lobeAmp: 0.14, asym: 0.20 },
    levels: [
      { count: [5, 7], from: [0.45, 1.0], len0: [0.62, 0.82], rad: [0.50, 0.66], pitch: [36, 66], segs: 6, trop: 0.10, spread: 0.55, curve: 0.45 },
      { count: [3, 4], len: [0.42, 0.58], rad: [0.50, 0.64], pitch: [26, 54], segs: 4, trop: 0.16, spread: 0.45, curve: 0.5 },
      { count: [3, 4], len: [0.34, 0.52], rad: [0.44, 0.58], pitch: [24, 54], segs: 3, trop: 0.22, spread: 0.30, curve: 0.45 },
    ],
    leaf: { tex: 'ficus', card: 0.74, perCluster: [13, 18], clustersPerTip: [2, 3], clusterR: 0.85, tint: [0.90, 1.06], shade: 0.60 },
    lod: { distances: [34, 95, 280], cardsPer: [1.0, 0.22, 0.08, 0.04], cardKeep: [1.0, 0.40, 0.18, 0.08] },
    bark: 'lenticel',
  },

  londonPlane: {
    id: 'londonPlane',
    label: 'Platanus x acerifolia (London plane)',
    category: 'broadleaf',
    height: [11, 16],
    defaultHeight: 13,
    trunk: { radiusFrac: 0.0155, heightFrac: 0.38, flare: 0.8, taper: 0.58, lean: 0.03, curve: 0.4, stems: 1, buttress: 0.5 },
    crown: { cy: 0.58, rx: 0.37, ry: 0.38, rz: 0.37, lobes: 6, lobeAmp: 0.08, asym: 0.08 },
    levels: [
      { count: [4, 6], from: [0.50, 1.0], len0: [0.58, 0.78], rad: [0.50, 0.64], pitch: [34, 60], segs: 6, trop: 0.12, spread: 0.45, curve: 0.35 },
      { count: [3, 4], len: [0.40, 0.56], rad: [0.48, 0.62], pitch: [26, 52], segs: 4, trop: 0.18, spread: 0.35, curve: 0.4 },
      { count: [3, 4], len: [0.32, 0.48], rad: [0.42, 0.56], pitch: [22, 50], segs: 3, trop: 0.24, spread: 0.25, curve: 0.4 },
    ],
    leaf: { tex: 'plane', card: 0.72, perCluster: [20, 26], clustersPerTip: [3, 4], clusterR: 1.05, tint: [0.92, 1.08], shade: 0.62 },
    bark: 'mottled',
  },

  jacaranda: {
    id: 'jacaranda',
    label: 'Jacaranda mimosifolia',
    category: 'broadleaf',
    height: [8, 12],
    defaultHeight: 10,
    trunk: { radiusFrac: 0.025, heightFrac: 0.30, flare: 0.7, taper: 0.55, lean: 0.04, curve: 0.5, stems: 1 },
    crown: { cy: 0.62, rx: 0.46, ry: 0.33, rz: 0.46, lobes: 7, lobeAmp: 0.10, asym: 0.12 },
    levels: [
      { count: [4, 6], from: [0.48, 1.0], len0: [0.60, 0.80], rad: [0.50, 0.64], pitch: [30, 58], segs: 6, trop: 0.14, spread: 0.45, curve: 0.4 },
      { count: [3, 4], len: [0.40, 0.56], rad: [0.48, 0.62], pitch: [24, 50], segs: 4, trop: 0.20, spread: 0.35, curve: 0.45 },
      { count: [3, 4], len: [0.32, 0.48], rad: [0.42, 0.56], pitch: [22, 50], segs: 3, trop: 0.24, spread: 0.25, curve: 0.4 },
    ],
    leaf: {
      tex: 'jacaranda', card: 0.66, perCluster: [22, 30], clustersPerTip: [3, 4], clusterR: 0.95,
      tint: [0.90, 1.06], shade: 0.55,
      flower: { tex: 'jacarandaFlower', fraction: 0.5, card: 0.62, perCluster: [5, 9], edge: 0.5, massR: 0.55 },
    },
    bark: 'fissured',
    lod: { distances: [30, 85, 260], cardsPer: [1.0, 0.18, 0.07, 0.03], cardKeep: [1.0, 0.34, 0.15, 0.07] },
  },

  magnolia: {
    id: 'magnolia',
    label: 'Magnolia grandiflora (southern magnolia)',
    category: 'broadleaf',
    height: [7, 10],
    defaultHeight: 8.5,
    trunk: { radiusFrac: 0.019, heightFrac: 0.26, flare: 0.8, taper: 0.5, lean: 0.02, curve: 0.3, stems: 1 },
    crown: { cy: 0.54, rx: 0.34, ry: 0.38, rz: 0.34, lobes: 5, lobeAmp: 0.06, asym: 0.08 },
    levels: [
      { count: [4, 6], from: [0.35, 1.0], len0: [0.55, 0.75], rad: [0.50, 0.64], pitch: [26, 52], segs: 6, trop: 0.20, spread: 0.35, curve: 0.3 },
      { count: [3, 4], len: [0.38, 0.54], rad: [0.46, 0.60], pitch: [22, 46], segs: 4, trop: 0.26, spread: 0.28, curve: 0.3 },
      { count: [3, 4], len: [0.30, 0.46], rad: [0.42, 0.56], pitch: [20, 44], segs: 3, trop: 0.28, spread: 0.20, curve: 0.3 },
    ],
    leaf: { tex: 'magnolia', card: 0.76, perCluster: [13, 18], clustersPerTip: [2, 3], clusterR: 0.85, tint: [0.88, 1.04], shade: 0.58 },
    bark: 'smooth',
  },

  olive: {
    id: 'olive',
    label: 'Olea europaea (olive)',
    category: 'broadleaf',
    height: [5, 8],
    defaultHeight: 6.5,
    trunk: { radiusFrac: 0.022, heightFrac: 0.34, flare: 1.1, taper: 0.42, lean: 0.12, curve: 1.0, stems: 3 },
    crown: { cy: 0.66, rx: 0.56, ry: 0.20, rz: 0.56, lobes: 6, lobeAmp: 0.18, asym: 0.24 },
    levels: [
      { count: [4, 6], from: [0.72, 1.0], len0: [0.55, 0.78], rad: [0.48, 0.62], pitch: [34, 64], segs: 5, trop: 0.10, spread: 0.5, curve: 0.6 },
      { count: [3, 4], len: [0.38, 0.54], rad: [0.46, 0.60], pitch: [26, 52], segs: 4, trop: 0.18, spread: 0.35, curve: 0.5 },
      { count: [3, 4], len: [0.30, 0.46], rad: [0.42, 0.56], pitch: [24, 52], segs: 3, trop: 0.22, spread: 0.25, curve: 0.45 },
    ],
    leaf: { tex: 'olive', card: 0.50, perCluster: [9, 14], clustersPerTip: [1, 2], clusterR: 0.55, tint: [0.94, 1.10], shade: 0.72 },
    bark: 'gnarled',
  },

  crapeMyrtle: {
    id: 'crapeMyrtle',
    label: 'Lagerstroemia indica (crape myrtle)',
    category: 'broadleaf',
    height: [4, 7],
    defaultHeight: 5.5,
    trunk: { radiusFrac: 0.026, heightFrac: 0.46, flare: 0.7, taper: 0.5, lean: 0.10, curve: 0.8, stems: 4 },
    crown: { cy: 0.74, rx: 0.46, ry: 0.25, rz: 0.46, lobes: 5, lobeAmp: 0.10, asym: 0.14 },
    levels: [
      { count: [4, 6], from: [0.35, 1.0], len0: [0.58, 0.80], rad: [0.48, 0.62], pitch: [28, 56], segs: 5, trop: 0.16, spread: 0.42, curve: 0.5 },
      { count: [3, 4], len: [0.40, 0.56], rad: [0.46, 0.60], pitch: [24, 50], segs: 4, trop: 0.20, spread: 0.32, curve: 0.45 },
      { count: [3, 4], len: [0.30, 0.46], rad: [0.42, 0.56], pitch: [22, 50], segs: 3, trop: 0.24, spread: 0.24, curve: 0.4 },
    ],
    leaf: {
      tex: 'crape', card: 0.78, perCluster: [16, 22], clustersPerTip: [3, 4], clusterR: 0.62,
      tint: [0.92, 1.08], shade: 0.55,
      flower: { tex: 'crapeFlower', fraction: 0.5, card: 0.54, perCluster: [5, 8], edge: 0.62, massR: 0.42 },
    },
    bark: 'peeling',
  },

  // -------------------------------------------------------------------- palms
  mexicanFanPalm: {
    id: 'mexicanFanPalm',
    label: 'Washingtonia robusta (Mexican fan palm)',
    category: 'palm',
    height: [10, 22],
    defaultHeight: 16,
    trunk: { radiusFrac: 0.019, heightFrac: 1.0, taper: 0.34, lean: 0.075, curve: 0.7, flare: 1.15, segments: 16 },
    palm: {
      fronds: [18, 22], frondLen: [4.20, 5.20], frondWidth: [1.60, 2.00],
      whorls: 3, pitchYoung: 62, pitchOld: -52, droop: 70,
      skirt: true, skirtRows: [18, 26], skirtLen: [1.4, 2.2],
      crownMass: 0.55, stubs: 0,
      tex: 'fanBlade', deadTex: 'fanBladeDead',
    },
    bark: 'fibrous',
    barkScale: 1.0,
  },

  canaryPalm: {
    id: 'canaryPalm',
    label: 'Phoenix canariensis (Canary Island date palm)',
    category: 'palm',
    height: [8, 14],
    defaultHeight: 11,
    trunk: { radiusFrac: 0.0447, heightFrac: 1.0, taper: 0.10, lean: 0.02, curve: 0.3, flare: 0.9, segments: 14 },
    palm: {
      fronds: [30, 42], frondLen: [2.9, 3.7], frondWidth: [0.72, 0.92],
      whorls: 4, pitchYoung: 62, pitchOld: -34, droop: 58,
      skirt: false, skirtRows: [0, 0], skirtLen: [0, 0],
      crownMass: 0.7, stubs: 26,
      tex: 'pinnaBlade', deadTex: 'fanBladeDead',
    },
    bark: 'diamond',
    barkScale: 2.6, // metres covered by one texture tile: diamonds ~0.33 m
  },

  // --------------------------------------------------------------- small stuff
  shrub: {
    id: 'shrub',
    label: 'Shrub (mixed evergreen)',
    category: 'broadleaf',
    height: [0.9, 2.2],
    defaultHeight: 1.4,
    trunk: { radiusFrac: 0.018, heightFrac: 0.12, flare: 0.4, taper: 0.5, lean: 0.14, curve: 0.9, stems: 5 },
    crown: { cy: 0.52, rx: 0.46, ry: 0.44, rz: 0.46, lobes: 6, lobeAmp: 0.14, asym: 0.18 },
    levels: [
      { count: [5, 7], from: [0.25, 1.0], len0: [0.55, 0.85], rad: [0.5, 0.66], pitch: [40, 74], segs: 4, trop: 0.12, spread: 0.5, curve: 0.5 },
      { count: [3, 4], len: [0.45, 0.62], rad: [0.46, 0.6], pitch: [30, 62], segs: 3, trop: 0.18, spread: 0.35, curve: 0.45 },
      { count: [3, 4], len: [0.34, 0.5], rad: [0.42, 0.56], pitch: [26, 56], segs: 2, trop: 0.2, spread: 0.25, curve: 0.4 },
    ],
    leaf: { tex: 'shrub', card: 0.44, perCluster: [12, 18], clustersPerTip: [2, 3], clusterR: 0.36, tint: [0.88, 1.08], shade: 0.55 },
    bark: 'fissured',
  },

  hedge: {
    id: 'hedge',
    label: 'Clipped hedge',
    category: 'hedge',
    height: [0.9, 2.4],
    defaultHeight: 1.5,
    hedge: { length: 4.0, depth: [0.7, 1.1], tex: 'shrub', card: 0.42, density: 46, tint: [0.88, 1.06] },
  },

  groundCover: {
    id: 'groundCover',
    label: 'Ground cover',
    category: 'ground',
    height: [0.12, 0.35],
    defaultHeight: 0.22,
    ground: { radius: 1.6, tex: 'groundCover', card: 0.42, density: 34, tint: [0.9, 1.08] },
  },

  flowerClump: {
    id: 'flowerClump',
    label: 'Flower clump',
    category: 'flowers',
    height: [0.35, 0.8],
    defaultHeight: 0.55,
    flowers: { radius: 0.55, tex: 'flowerClump', card: 0.34, density: 22, tint: [0.92, 1.1] },
  },
};

// Names the residential kit asks for. Anything else is an error, loudly.
export const ALIASES = {
  washingtonia: 'mexicanFanPalm',
  phoenix: 'canaryPalm',
  plane: 'londonPlane',
  crapemyrtle: 'crapeMyrtle',
  crapeMyrtle: 'crapeMyrtle',
};

export const SPECIES_IDS = Object.keys(SPECIES);
export const TREE_IDS = SPECIES_IDS.filter((k) => SPECIES[k].category !== 'hedge' && SPECIES[k].category !== 'ground' && SPECIES[k].category !== 'flowers');

export function speciesOf(kind) {
  const id = ALIASES[kind] || kind;
  const s = SPECIES[id];
  if (!s) throw new Error('vegetation: unknown species "' + kind + '" (have: ' + SPECIES_IDS.join(', ') + ')');
  return s;
}


// Nominal crown radius of a species at its default height, in metres. Used to
// turn a requested crown radius into a per-instance XZ scale.
export function crownRadiusOf(spec) {
  if (spec.category === 'palm') return spec.palm.frondLen[1] * 0.92;
  if (spec.category === 'hedge') return spec.hedge.length * 0.5;
  if (spec.category === 'ground') return spec.ground.radius;
  if (spec.category === 'flowers') return spec.flowers.radius;
  return spec.defaultHeight * Math.max(spec.crown.rx, spec.crown.rz);
}
