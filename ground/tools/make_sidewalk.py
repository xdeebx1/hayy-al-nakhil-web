# Los Angeles sidewalk: poured concrete cut into panels of about 1.4 m, which is what a real walk is
# laid out at. The tile is 2 x 2 panels = 2.80 m so the UV repeat lands on the geometry joints.
#
# A pavement that is one flat value reads as a white ribbon, not as a surface. Every panel is its own
# pour with its own tone, the joints are not all the same colour, and the wear that a real walk collects
# is here: gum, oil, a patched panel, hairline cracks, a damp band along the kerb side.
from PIL import Image, ImageDraw, ImageFilter
import numpy as np, random

S = 512
TILE_M = 2.80
SLAB = S // 2
JOINT_PX = 7            # ~38 mm at 1.4 m per panel


def base_noise(arr, amp, sigma, seed):
    r = np.random.default_rng(seed)
    n = r.normal(0, 1, arr.shape)
    img = Image.fromarray(((n - n.min()) / (n.max() - n.min()) * 255).astype(np.uint8))
    img = img.filter(ImageFilter.GaussianBlur(sigma))
    a = np.asarray(img).astype(np.float32) / 255 - 0.5
    return arr + a * amp


def sidewalk(name, tone, joint, seed):
    r = random.Random(seed)
    # four pours, each with its own value; the spread is wide enough that neighbours read as separate
    # pours under one light
    tones = [(-16, -7), (3, 11), (-9, 1), (11, 19)]
    img = Image.new('RGB', (S, S), joint)
    d = ImageDraw.Draw(img)
    k = 0
    for j in range(2):
        for i in range(2):
            lo, hi = tones[k % len(tones)]
            jj = r.uniform(lo, hi)
            # a touch of hue drift between pours: no two loads of concrete are the same mix
            hue = (r.uniform(-3, 3), r.uniform(-2, 2), r.uniform(-3, 3))
            c = tuple(int(max(0, min(255, v + jj + hue[c2]))) for c2, v in enumerate(tone))
            x0, y0 = i * SLAB, j * SLAB
            d.rectangle([x0 + JOINT_PX, y0 + JOINT_PX, x0 + SLAB - JOINT_PX, y0 + SLAB - JOINT_PX], fill=c)
            edge = tuple(int(v * 0.80) for v in c)
            d.rectangle([x0 + JOINT_PX + 1, y0 + JOINT_PX + 1, x0 + SLAB - JOINT_PX - 1, y0 + SLAB - JOINT_PX - 1],
                        outline=edge, width=2)
            k += 1

    # the joint down the middle of the tile is as real as the one at its edge, but at a grazing angle
    # the edge joint wins and the panel reads as 2.8 m. Draw both, a shade darker than the background.
    jc = tuple(int(v * 0.88) for v in joint)
    d.rectangle([SLAB - JOINT_PX // 2, 0, SLAB + JOINT_PX // 2, S], fill=jc)
    d.rectangle([0, SLAB - JOINT_PX // 2, S, SLAB + JOINT_PX // 2], fill=jc)

    a = np.asarray(img).astype(np.float32)
    a = base_noise(a, 9, 1.4, seed + 1)
    a = base_noise(a, 4, 0.6, seed + 2)      # broom finish
    a = base_noise(a, 7, 6.0, seed + 3)      # broad mottling across pours
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))

    # a patched panel: cut out and re-poured, so it is a different value with saw-cut edges
    patch = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    pd = ImageDraw.Draw(patch)
    px0, py0 = SLAB + 26, 26
    px1, py1 = S - 26, SLAB - 26
    pd.rectangle([px0, py0, px1, py1], fill=(tone[0] + 13, tone[1] + 12, tone[2] + 10, 255))
    pd.rectangle([px0, py0, px1, py1], outline=(tone[0] - 34, tone[1] - 34, tone[2] - 33, 210), width=3)
    img = Image.alpha_composite(img.convert('RGBA'), patch).convert('RGB')

    # oil: soft dark blobs, never a hard shape
    oil = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    od = ImageDraw.Draw(oil)
    for (cx, cy, rx, ry) in [(150, 330, 34, 22), (352, 150, 22, 30), (300, 420, 15, 12)]:
        od.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=(46, 44, 40, 92))
    oil = oil.filter(ImageFilter.GaussianBlur(9))
    img = Image.alpha_composite(img.convert('RGBA'), oil).convert('RGB')

    d = ImageDraw.Draw(img)
    # gum: the single most convincing thing on a real pavement
    for _ in range(70):
        gx, gy = r.uniform(6, S - 6), r.uniform(6, S - 6)
        rad = r.uniform(1.2, 3.0)
        g = r.randint(78, 116)
        d.ellipse([gx - rad, gy - rad, gx + rad, gy + rad], fill=(g, g - 2, g - 5))
    # hairline cracks, wandering rather than straight
    for (sx, sy, ex, ey, n) in [(40, 10, 96, 250, 9), (SLAB + 30, 300, SLAB + 96, S - 8, 8)]:
        pts = []
        for t in range(n + 1):
            u = t / n
            pts.append((sx + (ex - sx) * u + r.uniform(-4, 4), sy + (ey - sy) * u + r.uniform(-3, 3)))
        d.line(pts, fill=tuple(int(v * 0.80) for v in tone), width=1)

    # the damp band where water sits along the kerb side, and the dirt that gathers at a joint
    damp = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    dd = ImageDraw.Draw(damp)
    dd.rectangle([0, 0, 26, S], fill=(52, 52, 48, 40))
    dd.rectangle([0, S - 18, S, S], fill=(52, 52, 48, 26))
    damp = damp.filter(ImageFilter.GaussianBlur(7))
    img = Image.alpha_composite(img.convert('RGBA'), damp).convert('RGB')

    img.save(name)
    print(name, np.asarray(Image.open(name)).reshape(-1, 3).mean(0).round(1))


# Tone sampled against a sunlit LA sidewalk (Wikimedia, Arcade Theater Sidewalk, CC BY-SA 3.0):
# the reference concrete is neutral to slightly COOL, mean (147,146,154), not the warm beige a concrete
# texture is usually painted. The mean below is the albedo that renders to that under the noon sun.
sidewalk('textures/sidewalk_concrete_512.png', (188, 188, 185), (120, 121, 123), 31)
Image.open('textures/sidewalk_concrete_512.png').resize((256, 256), Image.LANCZOS).save('textures_half/sidewalk_concrete_512.png')
