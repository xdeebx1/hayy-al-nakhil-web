// Georeference for the Giza area.
// Local frame: metres, +x east, +z SOUTH, +y up. Khufu's centre is the origin, its base is y = 0.
// Everything here comes from the monument's real latitude/longitude and its published dimensions,
// so the same numbers can be dropped anywhere on a bigger map later.

export const GIZA_GEO = {
  lat0: 29.97917, lon0: 31.13417,      // Khufu's centre (Wikipedia coordinate)
  mLat: 110852.1,                      // metres per degree latitude at 29.98 N
  mLon: 96508.6,                       // metres per degree longitude at 29.98 N
};

export function toLocal(lat, lon) {
  return { x: (lon - GIZA_GEO.lon0) * GIZA_GEO.mLon, z: (GIZA_GEO.lat0 - lat) * GIZA_GEO.mLat };
}

// Published dimensions. base = side length at the base, height = what stands today,
// origHeight = the finished pyramid, which fixes the face slope (height / half-base).
export const MON = {
  khufu: {
    name: 'Khufu', lat: 29.97917, lon: 31.13417,
    baseLen: 230.33, baseWid: 230.33, height: 138.5, origHeight: 146.6, courseH: 0.8, baseY: 0,
    casing: 'none', gash: false,
  },
  khafre: {
    name: 'Khafre', lat: 29.97611, lon: 31.13083,
    baseLen: 215.25, baseWid: 215.25, height: 136.4, origHeight: 143.5, courseH: 0.85, baseY: 10,
    casing: 'cap', gash: false,
  },
  menkaure: {
    name: 'Menkaure', lat: 29.97250, lon: 31.12833,
    baseLen: 102.2, baseWid: 104.6, height: 61, origHeight: 65.5, courseH: 0.75, baseY: 5,
    casing: 'granite', gash: true,
  },
  sphinx: { name: 'Sphinx', lat: 29.97526, lon: 31.13758, length: 73, width: 19, height: 20, baseY: -14 },
};

for (const k of Object.keys(MON)) {
  const m = MON[k];
  const p = toLocal(m.lat, m.lon);
  m.x = p.x; m.z = p.z;
  if (m.baseLen) {
    m.slope = Math.atan(m.origHeight / (m.baseLen / 2));   // radians
    m.slopeDeg = m.slope * 180 / Math.PI;
  }
}

// The three queen pyramids east of Khufu (G1-a/b/c), Khafre's subsidiary G2-a, and Menkaure's
// three queens on his south side. Centres from the same geosearch coordinates.
export const QUEENS = [
  { lat: 29.97884, lon: 31.13626, base: 49.5, height: 30.2 },   // G1-a
  { lat: 29.97833, lon: 31.13611, base: 47.0, height: 30.0 },   // G1-b
  { lat: 29.97785, lon: 31.13626, base: 46.7, height: 29.6 },   // G1-c
  { lat: 29.97474, lon: 31.13099, base: 20.0, height: 15.0 },   // G2-a
  { lat: 29.97145, lon: 31.12705, base: 31.0, height: 21.0 },   // Menkaure G3-a
  { lat: 29.97145, lon: 31.12765, base: 31.0, height: 21.0 },   // G3-b
  { lat: 29.97145, lon: 31.12825, base: 31.0, height: 21.0 },   // G3-c
].map((q) => { const p = toLocal(q.lat, q.lon); return { ...q, x: p.x, z: p.z, baseY: 0 }; });

// Ground level under each queen, filled in at build time from the terrain function.
export const PIN = toLocal(29.977010, 31.132643);   // the pin he sent
