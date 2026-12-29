#!/usr/bin/env python3
"""Generate PBR map sets (normal, roughness, AO) for the Nakhil building materials.

Sources are the photographic tiles in game/assets/tex. Height is derived from
luminance + synthesised low-frequency undulation + fine grit, which is what makes
plaster read as plaster under a raking sun instead of as a flat fill.
"""
import os, sys, math
import numpy as np
from PIL import Image, ImageFilter

SRC = '/workspace/nakhil/game/assets/tex'
OUT = '/workspace/nakhil/game/assets/tex/pbr'
os.makedirs(OUT, exist_ok=True)


def load_rgb(name, size):
    im = Image.open(os.path.join(SRC, name)).convert('RGB')
    if im.size != (size, size):
        im = im.resize((size, size), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255.0


def blur(a, r):
    """Tileable-ish blur using PIL on a wrapped pad."""
    pad = int(r * 3)
    p = np.pad(a, ((pad, pad), (pad, pad)), mode='wrap')
    im = Image.fromarray(np.clip(p * 255, 0, 255).astype(np.uint8), 'L')
    im = im.filter(ImageFilter.GaussianBlur(r))
    p = np.asarray(im).astype(np.float32) / 255.0
    return p[pad:pad + a.shape[0], pad:pad + a.shape[1]]


def fbm(size, octaves, seed, base=4):
    """Tileable fractal value noise, returns 0..1."""
    rng = np.random.default_rng(seed)
    out = np.zeros((size, size), np.float32)
    amp = 1.0
    tot = 0.0
    for o in range(octaves):
        n = base * (2 ** o)
        g = rng.random((n, n)).astype(np.float32)
        img = Image.fromarray((g * 255).astype(np.uint8), 'L').resize((size, size), Image.BICUBIC)
        out += np.asarray(img).astype(np.float32) / 255.0 * amp
        tot += amp
        amp *= 0.55
    out /= tot
    out -= out.min()
    out /= max(out.max(), 1e-6)
    return out


def normal_from_height(h, strength):
    """Sobel height -> tangent-space normal, wrapping at edges."""
    hx = np.roll(h, -1, 1) - np.roll(h, 1, 1)
    hy = np.roll(h, -1, 0) - np.roll(h, 1, 0)
    nx = -hx * strength
    ny = -hy * strength
    nz = np.ones_like(h)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    nx /= ln; ny /= ln; nz /= ln
    rgb = np.stack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, nz * 0.5 + 0.5], -1)
    return rgb


def cavity(h, r):
    """AO from height vs blurred height: crevices darken."""
    b = blur(h, r)
    c = np.clip(0.5 + (h - b) * 2.2, 0.0, 1.0)
    return np.clip(0.55 + c * 0.45, 0, 1)


def save(name, arr):
    if arr.ndim == 2:
        a = np.stack([arr] * 3, -1)
    else:
        a = arr
    Image.fromarray(np.clip(a * 255, 0, 255).astype(np.uint8), 'RGB').save(os.path.join(OUT, name), optimize=True)
    print('  ->', name, a.shape[1], 'px')


def grey_lum(rgb):
    return rgb[..., 0] * 0.299 + rgb[..., 1] * 0.587 + rgb[..., 2] * 0.114


# ---------------------------------------------------------------- plaster
def plaster(src, tag, size, tint_paint=0.55, strength=2.6):
    """Rendered lime plaster: trowel undulation + grit + patchy paint + damp."""
    rgb = load_rgb(src, 1024)
    lum = grey_lum(rgb)
    und = fbm(size, 5, 11, base=3)            # big trowel swells
    grit = fbm(size, 3, 23, base=64)          # fine sand tooth
    lum_big = np.asarray(Image.fromarray((lum * 255).astype(np.uint8), 'L').resize((size, size), Image.BICUBIC)).astype(np.float32) / 255.0
    height = 0.58 * und + 0.30 * grit + 0.12 * lum_big
    save(tag + '_normal.png', normal_from_height(height, strength))
    save(tag + '_ao.png', cavity(height, size // 90))

    # roughness: paint is semi-matte, bare patches rougher, damp smoother
    patch = fbm(size, 4, 41, base=5)
    rough = 0.72 + 0.20 * patch + 0.10 * (1.0 - lum_big)
    rough = np.clip(rough, 0.45, 0.98)
    save(tag + '_rough.png', rough)

    # albedo: synthetic lime render. No photo structure, so no visible tile grid.
    fine = fbm(size, 4, 91, base=48)
    mid = fbm(size, 4, 77, base=7)
    big = fbm(size, 3, 55, base=3)
    alb = 0.90 + (mid - 0.5) * 0.045 + (big - 0.5) * 0.035 + (fine - 0.5) * 0.03
    # occasional patches where the render has been repaired with a different mix
    patch = fbm(size, 3, 137, base=4)
    alb = alb + np.clip((patch - 0.66) * 1.2, 0, 0.035)
    alb = np.clip(alb, 0.70, 1.0)
    save(tag + '_albedo.png', np.repeat(alb[..., None], 3, -1))


# ---------------------------------------------------------------- stone
def stone(size=1024):
    """Ashlar blocks: irregular courses, chamfered joints, per-block tone."""
    rng = np.random.default_rng(7)
    height = np.zeros((size, size), np.float32)
    tone = np.ones((size, size), np.float32)
    rows = 7
    rh = size // rows
    for r in range(rows):
        y0 = r * rh
        xs = 0
        while xs < size:
            bw = int(rng.integers(int(size * 0.14), int(size * 0.30)))
            t = 0.88 + rng.random() * 0.24
            y1 = min(size, y0 + rh)
            height[y0:y1, xs:xs + bw] = 0.75 + rng.random() * 0.12
            tone[y0:y1, xs:xs + bw] = t
            xs += bw
    # joints
    jm = np.zeros_like(height)
    for r in range(rows):
        y0 = r * rh
        jm[max(0, y0 - 2):y0 + 3, :] = 1
        xs = 0
        while xs < size:
            bw = int(rng.integers(int(size * 0.14), int(size * 0.30)))
            jm[y0:y0 + rh, xs:xs + 3] = 1
            xs += bw
    height = np.where(jm > 0, 0.0, height)
    grit = fbm(size, 4, 5, base=32)
    height = height * 0.8 + grit * 0.2
    height = blur(height, 1.2)
    save('stone_normal.png', normal_from_height(height, 3.4))
    save('stone_ao.png', cavity(height, size // 70))
    save('stone_rough.png', np.clip(0.74 + 0.18 * fbm(size, 3, 9, base=8) + 0.08 * (1 - height), 0.5, 0.98))
    alb = 0.78 + (tone - 1.0) * 0.35
    alb = alb * (0.93 + 0.14 * grit)
    alb = np.clip(alb, 0.5, 1.0)
    save('stone_albedo.png', np.repeat(alb[..., None], 3, -1))


# ---------------------------------------------------------------- timber
def timber(size=512):
    h = fbm(size, 4, 31, base=3)
    xx = np.linspace(0, 1, size)[None, :]
    grain = 0.5 + 0.5 * np.sin((xx * 90 + h * 6) * math.pi)
    height = grain * 0.6 + fbm(size, 3, 33, base=48) * 0.4
    save('timber_normal.png', normal_from_height(height, 2.2))
    save('timber_rough.png', np.clip(0.55 + 0.25 * (1 - grain), 0.4, 0.95))


# ---------------------------------------------------------------- flat surfaces
def flat(src, tag, size, strength, rough_base):
    rgb = load_rgb(src, size)
    lum = grey_lum(rgb)
    height = 0.75 * lum + 0.25 * fbm(size, 4, 17, base=16)
    save(tag + '_normal.png', normal_from_height(height, strength))
    save(tag + '_ao.png', cavity(height, size // 80))
    save(tag + '_rough.png', np.clip(rough_base + 0.22 * (1 - lum) + 0.08 * fbm(size, 3, 19, base=12), 0.35, 1.0))


if __name__ == '__main__':
    print('plaster A (wall.jpg)')
    plaster('wall.jpg', 'plasterA', 2048)
    print('plaster B (wall2.jpg)')
    plaster('wall2.jpg', 'plasterB', 2048)
    print('stone')
    stone()
    print('timber')
    timber()
    print('paving')
    flat('paving.jpg', 'paving', 1024, 2.0, 0.80)
    print('asphalt')
    flat('asphalt.jpg', 'asphalt', 1024, 1.6, 0.86)
    print('sand')
    flat('sand.jpg', 'sand', 1024, 1.2, 0.95)
    print('done')
