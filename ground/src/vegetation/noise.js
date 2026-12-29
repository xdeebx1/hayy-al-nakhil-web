// Seeded value noise, periodic (tileable) so bark and leaf textures repeat
// without a visible seam.

function hash2(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 144665);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const mod = (a, n) => ((a % n) + n) % n;

// Value noise on a lattice that wraps every `period` cells.
export function valueNoise(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const x0 = mod(xi, period), x1 = mod(xi + 1, period);
  const y0 = mod(yi, period), y1 = mod(yi + 1, period);
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

// fbm over tile space: x,y in 0..1 repeat cleanly. Returns 0..1.
export function makeTileFbm(seed, basePeriod = 4) {
  return function fbm(x, y, octaves = 4, gain = 0.5) {
    let s = 0, amp = 1, norm = 0, f = basePeriod;
    for (let i = 0; i < octaves; i++) {
      s += amp * valueNoise(x * f, y * f, f, seed + i * 1013);
      norm += amp;
      amp *= gain;
      f *= 2;
    }
    return s / norm;
  };
}

// Non-tiling fbm for one-off work (skeleton jitter, patch placement).
export function makeFbm(seed) {
  return function fbm(x, y, octaves = 4) {
    let s = 0, amp = 1, norm = 0, f = 1;
    for (let i = 0; i < octaves; i++) {
      s += amp * valueNoise(x * f, y * f, 1024, seed + i * 7717);
      norm += amp;
      amp *= 0.5;
      f *= 2;
    }
    return s / norm;
  };
}

export const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
