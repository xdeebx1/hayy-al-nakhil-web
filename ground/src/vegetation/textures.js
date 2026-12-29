// Procedural textures. Everything is drawn from a seed at load time: no binary
// assets, no licence questions, and bark/leaf scale is exact in metres.
//
// Bark maps tile at a fixed physical size (1 m unless the species says
// otherwise) and leaf cards are single sprites with alpha.

import * as THREE from 'three';
import { Rng, hashSeed } from './rng.js';
import { makeTileFbm, smoothstep, clamp, lerp } from './noise.js';

const cache = new Map();

const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const mul = (c, f) => [c[0] * f, c[1] * f, c[2] * f];

function canvas2d(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, ctx: c.getContext('2d') };
}

function toTexture(c, { srgb = true, repeat = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

// --------------------------------------------------------------------- bark

function barkPixel(kind, u, v, fbm, fine) {
  // returns [height 0..1, r, g, b]
  switch (kind) {
    case 'lenticel': {
      const n = fbm(u, v, 4);
      const streak = fine(u * 0.55, v * 7, 3);
      const lent = smoothstep(0.66, 0.82, fine(u * 0.45, v * 9, 2)) * 0.22;
      let h = 0.45 + 0.30 * (n - 0.5) + 0.10 * streak + 0.035 * lent;
      let base = mul(hex(0x6f6455), 0.86 + 0.28 * n);
      base = mix(base, hex(0x8f8672), lent * 0.30);
      base = mul(base, 0.92 + 0.14 * streak);
      return [h, base[0], base[1], base[2]];
    }
    case 'mottled': {
      const p = fbm(u, v, 3);
      const p2 = fine(u * 1.6, v * 1.6, 4);
      let base;
      if (p > 0.57) base = mix(hex(0xd2c9ad), hex(0xe2dcc4), p2);
      else if (p > 0.44) base = mix(hex(0x8b8c68), hex(0x9ea078), p2);
      else base = mix(hex(0x9d9b8a), hex(0xaeac9c), p2);
      const edge = smoothstep(0.03, 0.0, Math.abs(p - 0.5)) * 0.5;
      base = mul(base, 1 - edge * 0.35);
      return [0.5 + 0.12 * (p2 - 0.5), base[0], base[1], base[2]];
    }
    case 'fissured': {
      const ridge = fbm(u * 2.2, v * 0.35, 4);
      const fineCrack = fine(u * 3.0, v * 0.5, 4);
      const crack = smoothstep(0.46, 0.5, ridge) * smoothstep(0.54, 0.5, ridge);
      const crack2 = smoothstep(0.47, 0.5, fineCrack) * smoothstep(0.53, 0.5, fineCrack) * 0.5;
      const dark = clamp(crack + crack2, 0, 1);
      let base = mul(hex(0x6d6355), 0.9 + 0.24 * fbm(u, v, 3));
      base = mul(base, 1 - 0.55 * dark);
      return [0.55 - 0.35 * dark + 0.1 * (ridge - 0.5), base[0], base[1], base[2]];
    }
    case 'gnarled': {
      const twist = fbm(u * 1.2, v * 0.8, 4);
      const ridge = 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 4 + twist * 9 + v * 2.5);
      const h = 0.25 + 0.6 * Math.pow(ridge, 1.6) + 0.08 * (fine(u * 2, v * 2, 3) - 0.5);
      let base = mix(hex(0x4d4736), hex(0x7d7663), Math.pow(ridge, 1.4));
      base = mul(base, 0.9 + 0.2 * twist);
      return [h, base[0], base[1], base[2]];
    }
    case 'smooth': {
      const n = fbm(u, v, 3);
      const s = fine(u * 0.4, v * 5, 3);
      const base = mul(hex(0x8a8577), 0.9 + 0.18 * n + 0.06 * s);
      return [0.5 + 0.07 * (n - 0.5) + 0.03 * s, base[0], base[1], base[2]];
    }
    case 'peeling': {
      const p = fbm(u * 1.8, v * 2.6, 3);
      const q = fine(u * 2.5, v * 4, 3);
      const patch = smoothstep(0.46, 0.56, p);
      let base = mix(hex(0x9c8168), hex(0xcbb79b), patch);
      base = mix(base, hex(0xd8c8b0), q * 0.35);
      const edge = smoothstep(0.03, 0.0, Math.abs(p - 0.5)) * 0.8;
      base = mul(base, 1 - edge * 0.3);
      return [0.5 + 0.1 * patch + 0.06 * (q - 0.5), base[0], base[1], base[2]];
    }
    case 'fibrous': {
      const fib = fbm(u * 26, v * 1.6, 3);
      const criss = 0.5 + 0.5 * Math.sin((u * 26 + v * 9) * Math.PI * 2);
      const band = smoothstep(0.35, 0.65, fbm(u * 0.8, v * 5, 3));
      let h = 0.35 + 0.4 * fib + 0.15 * criss * band;
      let base = mix(hex(0x5f5040), hex(0x8d7c63), fib);
      base = mul(base, 0.85 + 0.3 * band);
      base = mix(base, hex(0x9a8a6e), 0.25 * criss);
      return [h, base[0], base[1], base[2]];
    }
    case 'diamond': {
      const N = 8, M = 10;
      const a = u * N + v * M, b = u * N - v * M;
      const fa = a - Math.floor(a), fb = b - Math.floor(b);
      const edge = Math.min(Math.min(fa, 1 - fa), Math.min(fb, 1 - fb));
      const groove = smoothstep(0.12, 0.0, edge);
      const n = fine(u * 4, v * 4, 3);
      const h = 0.7 - 0.6 * groove + 0.08 * (n - 0.5);
      let base = mix(hex(0x8a7f6b), hex(0x6a6152), groove);
      base = mul(base, 0.9 + 0.2 * n);
      return [h, base[0], base[1], base[2]];
    }
    default: {
      const n = fbm(u, v, 4);
      const base = mul(hex(0x77705f), 0.9 + 0.2 * n);
      return [0.5 + 0.2 * (n - 0.5), base[0], base[1], base[2]];
    }
  }
}

export function barkMaps(kind, size = 512) {
  const key = 'bark:' + kind + ':' + size;
  if (cache.has(key)) return cache.get(key);
  const S = size;
  const seed = hashSeed('bark:' + kind);
  const fbm = makeTileFbm(seed, 3);
  const fine = makeTileFbm(seed + 771, 12);

  const height = new Float32Array(S * S);
  const { c, ctx } = canvas2d(S);
  const img = ctx.createImageData(S, S);

  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const [h, r, g, b] = barkPixel(kind, u, v, fbm, fine);
      // Large-scale drift: breaks the one-metre texture repeat so a trunk does
      // not read as a stack of identical rings at close range.
      const drift = (fbm(u * 0.7 + 0.13, v * 0.22 + 0.41, 2) - 0.5) * 2;
      const i = y * S + x;
      height[i] = h * (1 + drift * 0.25);
      const o = i * 4;
      const dg = 1 + drift * 0.16;
      img.data[o] = r * dg;
      img.data[o + 1] = g * dg;
      img.data[o + 2] = b * dg;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Normal map from the height field (wrapping, so the tile stays seamless).
  const { c: nc, ctx: nctx } = canvas2d(S);
  const nimg = nctx.createImageData(S, S);
  const strength = kind === 'lenticel' || kind === 'smooth' ? 1.1 : 3.0;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const xm = (x - 1 + S) % S, xp = (x + 1) % S;
      const ym = (y - 1 + S) % S, yp = (y + 1) % S;
      const dx = (height[y * S + xp] - height[y * S + xm]) * strength;
      const dy = (height[yp * S + x] - height[ym * S + x]) * strength;
      let nx = -dx, ny = -dy, nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len; ny /= len; nz /= len;
      const o = (y * S + x) * 4;
      nimg.data[o] = (nx * 0.5 + 0.5) * 255;
      nimg.data[o + 1] = (ny * 0.5 + 0.5) * 255;
      nimg.data[o + 2] = (nz * 0.5 + 0.5) * 255;
      nimg.data[o + 3] = 255;
    }
  }
  nctx.putImageData(nimg, 0, 0);

  const out = { map: toTexture(c), normalMap: toTexture(nc, { srgb: false }), size: S };
  cache.set(key, out);
  return out;
}

// -------------------------------------------------------------------- leaves

// A leaf outline as a closed path: width profile with an optional lobed or
// serrated edge, base at (0,0), tip at (0,-len).
function leafPath(ctx, len, wid, opts = {}) {
  const power = opts.power ?? 0.8;
  const lobes = opts.lobes ?? 0;
  const lobeAmp = opts.lobeAmp ?? 0;
  const serrate = opts.serrate ?? 0;
  const n = 26;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const w = wid * Math.pow(Math.sin(Math.PI * clamp(s * 0.98 + 0.01, 0, 1)), power);
    const lob = lobes ? 1 + lobeAmp * Math.cos(lobes * Math.PI * s) : 1;
    const ser = serrate ? 1 + serrate * Math.sin(s * Math.PI * 30) : 1;
    const x = w * 0.5 * lob * ser;
    const y = -s * len;
    if (i === 0) ctx.moveTo(0, y);
    ctx.lineTo(x, y);
  }
  for (let i = n; i >= 0; i--) {
    const s = i / n;
    const w = wid * Math.pow(Math.sin(Math.PI * clamp(s * 0.98 + 0.01, 0, 1)), power);
    const lob = lobes ? 1 + lobeAmp * Math.cos(lobes * Math.PI * s) : 1;
    const ser = serrate ? 1 + serrate * Math.sin(s * Math.PI * 30) : 1;
    ctx.lineTo(-w * 0.5 * lob * ser, -s * len);
  }
  ctx.closePath();
}

function drawLeaf(ctx, x, y, ang, len, wid, cBase, cTip, opts = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  leafPath(ctx, len, wid, opts);
  const g = ctx.createLinearGradient(0, 0, 0, -len);
  g.addColorStop(0, rgb(mul(cBase, 0.72)));
  g.addColorStop(0.45, rgb(cBase));
  g.addColorStop(1, rgb(cTip));
  ctx.fillStyle = g;
  ctx.fill();
  // Midrib and a couple of side veins.
  ctx.strokeStyle = rgb(mul(cBase, 1.5), 0.5);
  ctx.lineWidth = Math.max(0.8, wid * 0.035);
  ctx.beginPath();
  ctx.moveTo(0, -len * 0.04);
  ctx.lineTo(0, -len * 0.94);
  ctx.stroke();
  ctx.strokeStyle = rgb(mul(cBase, 1.28), 0.32);
  ctx.lineWidth = Math.max(0.6, wid * 0.018);
  for (let i = 1; i <= 3; i++) {
    const t = i / 4;
    ctx.beginPath();
    ctx.moveTo(0, -len * t);
    ctx.quadraticCurveTo(wid * 0.22, -len * (t + 0.08), wid * 0.36, -len * (t + 0.17));
    ctx.moveTo(0, -len * t);
    ctx.quadraticCurveTo(-wid * 0.22, -len * (t + 0.08), -wid * 0.36, -len * (t + 0.17));
    ctx.stroke();
  }
  // Edge darkening keeps the card from looking painted on.
  ctx.strokeStyle = rgb(mul(cBase, 0.55), 0.5);
  ctx.lineWidth = Math.max(0.8, wid * 0.02);
  leafPath(ctx, len, wid, opts);
  ctx.stroke();
  ctx.restore();
}

function drawStem(ctx, x0, y0, x1, y1, w, color) {
  ctx.strokeStyle = rgb(color, 0.95);
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.bezierCurveTo(x0 - w * 0.6, (y0 + y1) * 0.5, x1 + w * 0.6, (y0 + y1) * 0.55, x1, y1);
  ctx.stroke();
}

// A spray of leaves on a stem: the unit a broadleaf card shows.
function drawSpray(ctx, S, cfg, rng) {
  const stemCol = hex(0x5a5138);
  const top = S * 0.05, bot = S * 0.97;
  drawStem(ctx, S * 0.5, bot, S * 0.5 + S * 0.02, top, Math.max(2, S * 0.008), stemCol);
  const n = cfg.count;
  for (let i = 0; i < n; i++) {
    const t = 0.08 + 0.9 * (i / Math.max(1, n - 1));
    const y = lerp(bot, top, t);
    const side = i % 2 === 0 ? -1 : 1;
    const ang = side * rng.range(cfg.angle[0], cfg.angle[1]);
    const len = S * cfg.len * (1.12 - 0.5 * t) * rng.range(0.85, 1.12);
    const wid = len * cfg.aspect * rng.range(0.9, 1.1);
    const x = S * 0.5 + rng.range(-S * 0.02, S * 0.02);
    const tone = rng.range(0.85, 1.12);
    drawLeaf(ctx, x, y, ang, len, wid, mul(cfg.base, tone), mul(cfg.tip, tone), {
      power: cfg.power, lobes: cfg.lobes, lobeAmp: cfg.lobeAmp, serrate: cfg.serrate,
    });
  }
  // Terminal leaf along the stem axis.
  const len = S * cfg.len * 0.72;
  drawLeaf(ctx, S * 0.5, top + S * 0.01, rng.range(-0.1, 0.1), len, len * cfg.aspect, cfg.base, cfg.tip, {
    power: cfg.power, lobes: cfg.lobes, lobeAmp: cfg.lobeAmp,
  });
}

// Feathery bipinnate spray (jacaranda).
function drawPinnateSpray(ctx, S, cfg, rng) {
  const top = S * 0.04, bot = S * 0.98;
  drawStem(ctx, S * 0.5, bot, S * 0.52, top, Math.max(2, S * 0.006), hex(0x5c5a34));
  const pairs = cfg.pairs;
  for (let i = 0; i < pairs; i++) {
    const t = 0.05 + 0.93 * (i / (pairs - 1));
    const y = lerp(bot, top, t);
    const spread = cfg.spread * (1 - 0.55 * t);
    for (const side of [-1, 1]) {
      const ang = side * rng.range(0.85, 1.15) + (side < 0 ? -0.15 : 0.15);
      const len = S * cfg.leaflet * (1 - 0.45 * t) * rng.range(0.8, 1.15);
      const tone = rng.range(0.82, 1.1);
      drawLeaf(ctx, S * 0.5 + side * spread * 0.12, y, ang * 0.9, len, len * 0.42,
        mul(cfg.base, tone), mul(cfg.tip, tone), { power: 0.9 });
    }
  }
}

// Purple trumpet panicle (jacaranda flower card).
function drawJacarandaFlowers(ctx, S, rng) {
  const stem = hex(0x4d5a34);
  for (let b = 0; b < 5; b++) {
    const bx = S * rng.range(0.25, 0.75);
    const by = S * rng.range(0.55, 0.95);
    drawStem(ctx, S * 0.5, S, bx, by, Math.max(1.5, S * 0.006), stem);
    const n = 6 + rng.int(5);
    for (let i = 0; i < n; i++) {
      const x = bx + rng.range(-S * 0.14, S * 0.14);
      const y = by + rng.range(-S * 0.18, S * 0.10);
      const s = S * rng.range(0.035, 0.065);
      const c1 = mix(hex(0x7a5cb8), hex(0xa98ede), rng.next());
      const c2 = mix(hex(0x6a4aa8), hex(0x8f74c8), rng.next());
      // Trumpet: a bell with a flared mouth.
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + s * 0.7, y - s * 0.6, x + s * 0.5, y - s * 1.5);
      ctx.quadraticCurveTo(x, y - s * 1.9, x - s * 0.5, y - s * 1.5);
      ctx.quadraticCurveTo(x - s * 0.7, y - s * 0.6, x, y);
      ctx.fillStyle = rgb(c1);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x, y - s * 1.5, s * 0.55, s * 0.3, rng.range(-0.3, 0.3), 0, Math.PI * 2);
      ctx.fillStyle = rgb(c2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y - s * 1.55, s * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = rgb(hex(0xe8dcff), 0.85);
      ctx.fill();
    }
  }
}

function drawCrapeFlowers(ctx, S, rng) {
  const stem = hex(0x5a5a34);
  for (let b = 0; b < 6; b++) {
    const bx = S * rng.range(0.2, 0.8), by = S * rng.range(0.5, 0.92);
    drawStem(ctx, S * 0.5, S, bx, by, Math.max(1.5, S * 0.006), stem);
    for (let i = 0; i < 9; i++) {
      const x = bx + rng.range(-S * 0.13, S * 0.13);
      const y = by + rng.range(-S * 0.16, S * 0.06);
      const s = S * rng.range(0.03, 0.055);
      const c = mix(hex(0xd05a86), hex(0xe58aae), rng.next());
      // Crinkled petals.
      ctx.beginPath();
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * Math.PI * 2 + rng.range(-0.1, 0.1);
        const rr = s * rng.range(0.8, 1.25);
        ctx.ellipse(x + Math.cos(a) * s * 0.55, y + Math.sin(a) * s * 0.55, rr * 0.5, rr * 0.32, a, 0, Math.PI * 2);
      }
      ctx.fillStyle = rgb(c);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, s * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = rgb(hex(0xf0d060));
      ctx.fill();
    }
  }
}

// Dense bush cutting for shrubs and hedges.
function drawDenseLeaves(ctx, S, cfg, rng) {
  const n = cfg.count;
  for (let i = 0; i < n; i++) {
    const x = rng.range(S * 0.04, S * 0.96);
    const y = rng.range(S * 0.04, S * 0.96);
    const ang = rng.range(0, Math.PI * 2);
    const len = S * cfg.len * rng.range(0.7, 1.25);
    const tone = rng.range(0.7, 1.15);
    drawLeaf(ctx, x, y, ang, len, len * cfg.aspect, mul(cfg.base, tone), mul(cfg.tip, tone), { power: 0.85 });
  }
}

// Palmate fan frond (Washingtonia).
function drawFanFrond(ctx, S, cfg, rng) {
  const base = hex(cfg.base);
  const tipC = hex(cfg.tip);
  const hx = S * 0.5, hy = S * 0.80;
  // Petiole.
  ctx.strokeStyle = rgb(mix(hex(0x6d6a44), base, 0.5));
  ctx.lineWidth = S * 0.022;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(S * 0.5, S * 0.995);
  ctx.quadraticCurveTo(S * 0.49, S * 0.9, hx, hy);
  ctx.stroke();

  ctx.strokeStyle = rgb(mix(hex(0x4a4a2c), base, 0.35));
  ctx.lineWidth = S * 0.012;
  ctx.beginPath();
  ctx.moveTo(S * 0.5, S * 0.99);
  ctx.quadraticCurveTo(S * 0.5, S * 0.88, hx, hy + S * 0.02);
  ctx.stroke();

  const segs = cfg.segments;
  const r0 = S * 0.06;
  const r1 = S * 0.62;
  for (let i = 0; i < segs; i++) {
    const a0 = Math.PI + (i / segs) * Math.PI;
    const a1 = Math.PI + ((i + 1.0) / segs) * Math.PI;
    const gap = 0.26 / segs;
    const aa0 = a0 + gap, aa1 = a1 - gap;
    const tone = rng.range(0.82, 1.12);
    const c = mix(mul(base, tone), mul(tipC, tone), rng.range(0.2, 0.8));
    ctx.beginPath();
    ctx.moveTo(hx + Math.cos((a0 + a1) / 2) * r0, hy + Math.sin((a0 + a1) / 2) * r0);
    ctx.lineTo(hx + Math.cos(aa0) * r1, hy + Math.sin(aa0) * r1);
    ctx.quadraticCurveTo(
      hx + Math.cos((aa0 + aa1) / 2) * (r1 + S * 0.035),
      hy + Math.sin((aa0 + aa1) / 2) * (r1 + S * 0.035),
      hx + Math.cos(aa1) * r1, hy + Math.sin(aa1) * r1,
    );
    ctx.closePath();
    ctx.fillStyle = rgb(c);
    ctx.fill();
    // Fold line down the segment.
    ctx.strokeStyle = rgb(mul(c, 0.72), 0.55);
    ctx.lineWidth = Math.max(0.7, S * 0.0022);
    ctx.beginPath();
    ctx.moveTo(hx + Math.cos((a0 + a1) / 2) * r0, hy + Math.sin((a0 + a1) / 2) * r0);
    ctx.lineTo(hx + Math.cos((a0 + a1) / 2) * r1, hy + Math.sin((a0 + a1) / 2) * r1);
    ctx.stroke();
    // Filaments hanging off the tips.
    if (cfg.filaments) {
      const nf = 2 + rng.int(3);
      for (let f = 0; f < nf; f++) {
        const a = lerp(aa0, aa1, rng.next());
        const x0 = hx + Math.cos(a) * r1, y0 = hy + Math.sin(a) * r1;
        ctx.strokeStyle = rgb(mul(c, 0.9), 0.8);
        ctx.lineWidth = Math.max(0.6, S * 0.0018);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(x0 + rng.range(-S * 0.02, S * 0.02), y0 + S * 0.05, x0 + rng.range(-S * 0.03, S * 0.03), y0 + S * rng.range(0.05, 0.14));
        ctx.stroke();
      }
    }
  }
  // Tattered holes for the dead frond.
  if (cfg.tatters) {
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < cfg.tatters; i++) {
      const a = Math.PI + rng.next() * Math.PI;
      const r = r1 * rng.range(0.5, 1.0);
      ctx.beginPath();
      ctx.ellipse(hx + Math.cos(a) * r, hy + Math.sin(a) * r, S * rng.range(0.01, 0.035), S * rng.range(0.01, 0.05), rng.range(0, 3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}

// Pinnate arching frond (Phoenix).
function drawPinnateFrond(ctx, W, H, cfg, rng) {
  const base = hex(cfg.base), tipC = hex(cfg.tip);
  const cx = W * 0.5;
  // Rachis from bottom to top with a gentle arch.
  const rach = (t) => ({ x: cx + Math.sin(t * 1.6) * W * 0.03, y: H * (1 - t) });
  ctx.strokeStyle = rgb(mix(hex(0x6b6a44), base, 0.4));
  ctx.lineWidth = W * 0.018;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const p = rach(t);
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();

  const pairs = cfg.pairs;
  for (let i = 0; i < pairs; i++) {
    const t = 0.06 + 0.94 * (i / (pairs - 1));
    const p = rach(t);
    const lenT = Math.sin(Math.PI * clamp(0.15 + t * 0.9, 0, 1)) * 0.9 + 0.25;
    for (const side of [-1, 1]) {
      const len = W * cfg.leaflet * lenT * rng.range(0.85, 1.12);
      const ang = side * rng.range(0.9, 1.15) - side * t * 0.35;
      const tone = rng.range(0.82, 1.1);
      ctx.save();
      ctx.translate(p.x + side * W * 0.006, p.y);
      ctx.rotate(ang + (side < 0 ? Math.PI : 0));
      leafPath(ctx, len, len * 0.11, { power: 0.55 });
      const g = ctx.createLinearGradient(0, 0, 0, -len);
      g.addColorStop(0, rgb(mul(base, 0.8 * tone)));
      g.addColorStop(1, rgb(mul(tipC, tone)));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }
  }
}


// A sector of a fan palm's blade: the unit a Washingtonia frond is built from.
// Drawn filling the card, apex at bottom centre, so several of them fanning out
// from one rachis tip read as separate segments instead of one green plate.
function drawFanBlade(ctx, S, cfg, rng) {
  const base = hex(cfg.base), tipC = hex(cfg.tip);
  const hx = S * 0.5, hy = S * 0.97;
  const segs = cfg.segments;
  const spread = cfg.spread;
  // Each segment is a separate blade: solid only near the base where they join,
  // with sky down both sides of its whole length.
  for (let i = 0; i < segs; i++) {
    const a = -Math.PI / 2 + ((i + 0.5) / segs - 0.5) * spread * 2;
    const da = (spread * 2) / segs;
    const r0 = S * 0.06;
    const r1 = S * (0.86 + rng.range(-0.06, 0.06));
    const halfW = da * 0.56;
    const tone = rng.range(0.80, 1.12);
    const c = mix(mul(base, tone), mul(tipC, tone), rng.range(0.15, 0.85));
    const g = ctx.createLinearGradient(hx, hy, hx + Math.cos(a) * r1, hy + Math.sin(a) * r1);
    g.addColorStop(0, rgb(mul(c, 0.72)));
    g.addColorStop(0.55, rgb(c));
    g.addColorStop(1, rgb(mul(c, 1.06)));
    // A segment tapers from the base to a fine point: wide where it joins the
    // petiole, a needle at the tip. Even-width strips read as cut card.
    const wBase = halfW;
    const wTip = halfW * 0.55;
    const shoulder = 0.90;
    ctx.beginPath();
    ctx.moveTo(hx + Math.cos(a - wBase) * r0, hy + Math.sin(a - wBase) * r0);
    ctx.quadraticCurveTo(
      hx + Math.cos(a - wBase * 0.75) * r1 * 0.55,
      hy + Math.sin(a - wBase * 0.75) * r1 * 0.55,
      hx + Math.cos(a - wTip) * r1 * shoulder, hy + Math.sin(a - wTip) * r1 * shoulder,
    );
    // taper to the point, then back down the other side
    ctx.lineTo(hx + Math.cos(a) * r1, hy + Math.sin(a) * r1);
    ctx.lineTo(hx + Math.cos(a + wTip) * r1 * shoulder, hy + Math.sin(a + wTip) * r1 * shoulder);
    ctx.quadraticCurveTo(
      hx + Math.cos(a + wBase * 0.75) * r1 * 0.55,
      hy + Math.sin(a + wBase * 0.75) * r1 * 0.55,
      hx + Math.cos(a + wBase) * r0, hy + Math.sin(a + wBase) * r0,
    );
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();
    // Midrib.
    ctx.strokeStyle = rgb(mul(c, 0.6), 0.7);
    ctx.lineWidth = Math.max(0.7, S * 0.002);
    ctx.beginPath();
    ctx.moveTo(hx + Math.cos(a) * r0, hy + Math.sin(a) * r0);
    ctx.lineTo(hx + Math.cos(a) * r1 * 0.94, hy + Math.sin(a) * r1 * 0.94);
    ctx.stroke();
    // The tip splits into filaments.
    if (cfg.filaments) {
      const nFil = 2 + rng.int(2);
      for (let f = 0; f < nFil; f++) {
        const fa = a + (f - (nFil - 1) / 2) * 0.035;
        const x0 = hx + Math.cos(a) * r1 * 0.9, y0 = hy + Math.sin(a) * r1 * 0.9;
        ctx.strokeStyle = rgb(mul(c, 0.88), 0.85);
        ctx.lineWidth = Math.max(0.5, S * 0.0016);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(
          hx + Math.cos(fa) * (r1 + S * 0.03), hy + Math.sin(fa) * (r1 + S * 0.03),
          hx + Math.cos(fa + rng.range(-0.05, 0.05)) * (r1 + S * rng.range(0.05, 0.13)),
          hy + Math.sin(fa) * (r1 + S * rng.range(0.05, 0.13)),
        );
        ctx.stroke();
      }
    }
  }
}

// A group of leaflets on one side of a Phoenix rachis.
function drawPinnaBlade(ctx, S, cfg, rng) {
  const base = hex(cfg.base), tipC = hex(cfg.tip);
  const n = cfg.pairs;
  for (let i = 0; i < n; i++) {
    const t = 0.04 + 0.92 * (i / (n - 1));
    const y = S * (1 - t);
    const len = S * cfg.leaflet * (0.55 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.05))) * rng.range(0.9, 1.1);
    const ang = rng.range(0.55, 0.95) - t * 0.25;
    const tone = rng.range(0.82, 1.1);
    ctx.save();
    ctx.translate(S * 0.5, y);
    ctx.rotate(-ang);
    leafPath(ctx, len, len * 0.10, { power: 0.55 });
    const g = ctx.createLinearGradient(0, 0, 0, -len);
    g.addColorStop(0, rgb(mul(base, 0.82 * tone)));
    g.addColorStop(1, rgb(mul(tipC, tone)));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }
}

const LEAF_CFG = {
  ficus: { count: 11, len: 0.40, aspect: 0.42, angle: [0.7, 1.25], power: 0.85, base: hex(0x5a7f3e), tip: hex(0x86a85a) },
  magnolia: { count: 8, len: 0.46, aspect: 0.40, angle: [0.65, 1.15], power: 0.72, base: hex(0x466a34), tip: hex(0x6f9150) },
  plane: { count: 9, len: 0.40, aspect: 0.92, angle: [0.6, 1.2], power: 0.75, lobes: 5, lobeAmp: 0.32, base: hex(0x6c8c46), tip: hex(0x95af66) },
  olive: { count: 20, len: 0.30, aspect: 0.20, angle: [0.55, 1.15], power: 0.6, base: hex(0x8a9668), tip: hex(0xbcc7a0) },
  crape: { count: 22, len: 0.26, aspect: 0.78, angle: [0.6, 1.2], power: 0.95, base: hex(0x76954f), tip: hex(0x9fb46c) },
  shrub: { count: 46, len: 0.17, aspect: 0.5, base: hex(0x527440), tip: hex(0x7a9e58) },
  groundCover: { count: 60, len: 0.16, aspect: 0.72, base: hex(0x5e8440), tip: hex(0x90b062) },
};

export function leafTexture(kind) {
  const key = 'leaf:' + kind;
  if (cache.has(key)) return cache.get(key);
  const rng = new Rng(hashSeed('leaf:' + kind));
  let tex;

  if (kind === 'fanBlade' || kind === 'fanBladeDead') {
    const S = 512;
    const { c, ctx } = canvas2d(S);
    const dead = kind === 'fanBladeDead';
    drawFanBlade(ctx, S, {
      segments: 7,
      spread: 0.78,
      base: dead ? 0x8a6b3e : 0x6d7a48,
      tip: dead ? 0x6d5230 : 0x8b9a5e,
      filaments: true,
    }, rng);
    tex = toTexture(c, { repeat: false });
  } else if (kind === 'pinnaBlade') {
    const S = 512;
    const { c, ctx } = canvas2d(S);
    drawPinnaBlade(ctx, S, { pairs: 11, leaflet: 0.62, base: hex(0x36501f), tip: hex(0x4d6b2c) }, rng);
    tex = toTexture(c, { repeat: false });
  } else if (kind === 'fanFrond' || kind === 'fanFrondDead') {
    const S = 512;
    const { c, ctx } = canvas2d(S);
    const dead = kind === 'fanFrondDead';
    drawFanFrond(ctx, S, {
      segments: 40,
      base: dead ? 0x8a6b3e : 0x6d7a48,
      tip: dead ? 0x6d5230 : 0x8b9a5e,
      filaments: true,
      tatters: dead ? 40 : 0,
    }, rng);
    tex = toTexture(c, { repeat: false });
  } else if (kind === 'pinnateFrond' || kind === 'pinnateFrondDead') {
    const W = 512, H = 1280;
    const { c, ctx } = canvas2d(W, H);
    const dead = kind === 'pinnateFrondDead';
    drawPinnateFrond(ctx, W, H, {
      pairs: 46,
      leaflet: 0.30,
      base: dead ? 0x7d6238 : 0x36501f,
      tip: dead ? 0x8f7546 : 0x4d6b2c,
    }, rng);
    tex = toTexture(c, { repeat: false });
  } else if (kind === 'jacaranda') {
    const S = 1024;
    const { c, ctx } = canvas2d(S);
    drawPinnateSpray(ctx, S, { pairs: 15, spread: 0.34, leaflet: 0.062, base: hex(0x6d8c46), tip: hex(0x93ad64) }, rng);
    tex = toTexture(c, { repeat: false });
  } else if (kind === 'jacarandaFlower') {
    const S = 512;
    const { c, ctx } = canvas2d(S);
    drawJacarandaFlowers(ctx, S, rng);
    tex = toTexture(c, { repeat: false });
  } else if (kind === 'crapeFlower') {
    const S = 512;
    const { c, ctx } = canvas2d(S);
    drawCrapeFlowers(ctx, S, rng);
    tex = toTexture(c, { repeat: false });
  } else if (kind === 'flowerClump') {
    const S = 512;
    const { c, ctx } = canvas2d(S);
    // Green base then mixed flowers.
    drawDenseLeaves(ctx, S, { count: 30, len: 0.14, aspect: 0.8, base: hex(0x4d6c30), tip: hex(0x71934a) }, rng);
    for (let i = 0; i < 34; i++) {
      const x = rng.range(S * 0.08, S * 0.92), y = rng.range(S * 0.08, S * 0.92);
      const s = S * rng.range(0.02, 0.04);
      const c1 = rng.pick([hex(0xe8e2d0), hex(0xe0b23c), hex(0xd2607e), hex(0xb46ad0)]);
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2 + rng.range(-0.15, 0.15);
        ctx.beginPath();
        ctx.ellipse(x + Math.cos(a) * s * 0.6, y + Math.sin(a) * s * 0.6, s * 0.5, s * 0.34, a, 0, Math.PI * 2);
        ctx.fillStyle = rgb(c1);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(x, y, s * 0.2, 0, Math.PI * 2);
      ctx.fillStyle = rgb(hex(0xf5e06a));
      ctx.fill();
    }
    tex = toTexture(c, { repeat: false });
  } else {
    const cfg = LEAF_CFG[kind] || LEAF_CFG.ficus;
    const S = kind === 'shrub' || kind === 'groundCover' ? 1024 : 1024;
    const { c, ctx } = canvas2d(S);
    if (cfg.count > 30) drawDenseLeaves(ctx, S, { count: cfg.count, len: cfg.len, aspect: cfg.aspect, base: cfg.base, tip: cfg.tip }, rng);
    else drawSpray(ctx, S, cfg, rng);
    tex = toTexture(c, { repeat: false });
  }
  cache.set(key, tex);
  return tex;
}

export function clearTextureCache() {
  for (const v of cache.values()) {
    if (v && v.dispose) v.dispose();
    else if (v && v.map) { v.map.dispose(); v.normalMap.dispose(); }
  }
  cache.clear();
}
