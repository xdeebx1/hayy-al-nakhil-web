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
    """A Washingtonia's trunk is a crisscross of old leaf bases: irregular, shallow, low contrast, and
    shaggier and darker toward the base. The old map was a regular high-contrast diamond lattice, which
    reads as a pattern printed on a cylinder rather than as bark."""
    W, H = 512, 1024
    base = (163, 154, 138)
    img = Image.new("RGB", (W, H), base)
    d = ImageDraw.Draw(img)
    rng = random.Random(5)
    for y in range(H):
        for x in range(0, W, 3):
            j = rng.randint(-7, 7)
            d.line([x, y, x + 3, y], fill=(base[0] + j, base[1] + j, base[2] + j))
    # leaf-base plates: rows of shallow chevrons, every one of them a different size, angle and tone,
    # and the rows drift so the lattice never lines up
    y = -40
    while y < H:
        row_h = rng.randint(62, 104)
        off = rng.randint(0, 120)
        x = -120 + off
        while x < W + 120:
            w = rng.randint(74, 132)
            t = (y + row_h * 0.5) / H
            # shaggier and darker toward the base: more plates, more contrast, more overlap
            depth = 0.35 + 0.65 * min(1.0, t)
            # bleached by the sun: the plates differ in tone, not in shadow, so the range is small
            # and centred on the base rather than sitting below it
            tone = int(-4 + 9 * (1 - depth) + rng.randint(-5, 5))
            fill = (base[0] + tone, base[1] + tone, base[2] + int(tone * 0.9))
            cx = x + w * 0.5
            top = y + rng.randint(4, 14)
            bot = y + row_h - rng.randint(2, 10)
            pts = [(x, y + row_h * 0.52 + rng.randint(-6, 6)), (cx, top), (x + w, y + row_h * 0.52 + rng.randint(-6, 6)), (cx, bot)]
            d.polygon(pts, fill=fill)
            # a shallow shadow under the lower edge only: a groove round the whole plate is what made
            # the old one read as an incision
            shade = tuple(max(0, v - 12) for v in fill)
            d.line([pts[0], pts[3], pts[2]], fill=shade, width=2)
            # the odd scar where a frond tore away
            if rng.random() < 0.10:
                sr = rng.randint(4, 9)
                d.ellipse([cx - sr, (top + bot) / 2 - sr, cx + sr, (top + bot) / 2 + sr],
                          fill=(base[0] - 12, base[1] - 11, base[2] - 10))
            x += w - rng.randint(6, 22)
        y += row_h - rng.randint(4, 16)
    img = img.filter(ImageFilter.SMOOTH)
    img.save(f"{OUT}/palm_trunk_1024.png")
    img.resize((256, 512), Image.LANCZOS).save("textures_half/palm_trunk_1024.png")


if __name__ == "__main__":
    make_frond_atlas()
    make_trunk()
    make_trunk()
    print("wrote textures/palm_frond_1024.png and textures/palm_trunk_1024.png")
