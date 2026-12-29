#!/usr/bin/env python3
"""Generate the date-palm textures: one frond atlas (green row + dry brown row) and one trunk map.
Both are 1K and alpha-tested (fronds) / opaque (trunk). Run from the kit root:
    python3 tools/make_palm.py
"""
import math, random
from PIL import Image, ImageDraw, ImageFilter

OUT = "textures"

def frond_row(draw, y0, h, palette, droop=1.0, seed=1):
    """One row of the atlas: a central rachis with leaflets sweeping out both ways.
    The card geometry maps u along the frond and v across it, so the rachis sits at v=0.5."""
    rng = random.Random(seed)
    W = 1024
    cy = y0 + h / 2
    # rachis: tapered line from the base to the tip
    for i in range(0, W - 8, 2):
        t = i / W
        r = 3.6 * (1 - 0.8 * t)
        draw.ellipse([i - r, cy - r, i + r, cy + r], fill=palette["rachis"])
    # leaflets
    n = 190
    for i in range(n):
        t = (i + 0.5) / n
        x = 8 + t * (W - 22)
        span = (h / 2 - 8) * (0.42 + 0.58 * math.sin(math.pi * min(1.0, t * 1.03)) ** 0.55)
        if span < 8:
            continue
        sweep = 30 + 62 * t
        for sgn in (-1, 1):
            ln = span * (0.86 + 0.24 * rng.random())
            x1 = x + sweep * (0.6 + 0.5 * rng.random())
            y1 = cy + sgn * ln * (0.72 + 0.28 * droop)
            j = rng.randint(-16, 16)
            c = palette["leaf"]
            col = (max(0, min(255, c[0] + j)), max(0, min(255, c[1] + j)), max(0, min(255, c[2] + j)), 255)
            # a leaflet is a tapered stroke: two runs, thick at the base, thin at the tip
            mx, my = x + (x1 - x) * 0.45, cy + (y1 - cy) * 0.45
            draw.line([(x, cy + sgn * 2), (mx, my)], fill=col, width=max(3, int(8 * (1 - 0.4 * t))))
            draw.line([(mx, my), (x1, y1)], fill=col, width=max(1, int(5 * (1 - 0.5 * t))))

def make_frond_atlas():
    img = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    green = {"rachis": (118, 128, 64, 255), "leaf": (96, 124, 56, 255)}
    brown = {"rachis": (120, 96, 60, 255), "leaf": (128, 98, 58, 255)}
    frond_row(d, 512, 512, green, droop=1.0, seed=3)   # v 0.0-0.5 (bottom of the image)
    frond_row(d, 0, 512, brown, droop=1.35, seed=9)     # v 0.5-1.0
    img = img.filter(ImageFilter.SMOOTH)
    # harden alpha so alphaTest gives clean edges
    a = img.split()[3].point(lambda v: 255 if v > 96 else 0)
    img.putalpha(a)
    img.save(f"{OUT}/palm_frond_1024.png")

def make_trunk():
    W, H = 512, 1024
    img = Image.new("RGB", (W, H), (108, 90, 68))
    d = ImageDraw.Draw(img)
    rng = random.Random(5)
    for y in range(H):
        for x in range(0, W, 3):
            j = rng.randint(-10, 10)
            d.line([x, y, x + 3, y], fill=(108 + j, 90 + j, 68 + j))
    # diamond / leaf-base pattern: staggered rows of slanted plates
    row_h = 86
    for r in range(H // row_h + 2):
        y = r * row_h
        off = (row_h // 2) if r % 2 else 0
        for c in range(-1, 7):
            x = c * 96 + off
            # plate: a shallow diamond with a dark groove around it
            pts = [(x, y + row_h * 0.5), (x + 48, y + 6), (x + 96, y + row_h * 0.5), (x + 48, y + row_h - 6)]
            d.polygon(pts, fill=(126, 104, 76))
            d.line(pts + [pts[0]], fill=(66, 54, 40), width=5)
            d.line([(x + 30, y + row_h * 0.42), (x + 62, y + row_h * 0.42)], fill=(96, 78, 58), width=2)
    # grime at the base of the trunk (bottom of the texture)
    for i in range(140):
        y = H - rng.randint(0, 190)
        x = rng.randint(0, W)
        r = rng.randint(3, 16)
        d.ellipse([x - r, y - r * 0.6, x + r, y + r * 0.6], fill=(84, 72, 56))
    img = img.filter(ImageFilter.SMOOTH)
    img.save(f"{OUT}/palm_trunk_1024.png")

if __name__ == "__main__":
    make_frond_atlas()
    make_trunk()
    print("wrote textures/palm_frond_1024.png and textures/palm_trunk_1024.png")
