# Pavement, two neighbourhoods. Egyptian street paving is small interlocking cement pavers, not big
# stone slabs: a 20 x 10 cm module with a hard 4 mm joint. Variant A is cool grey in running bond,
# variant B is warm ochre in 90-degree herringbone. Both tile at 2.4 m.
from PIL import Image, ImageDraw, ImageFilter
import numpy as np, random

S = 512
TILE_M = 2.4
def rnd(seed): return random.Random(seed)

def base_noise(arr, amp, sigma, seed):
    r = np.random.default_rng(seed)
    n = r.normal(0, 1, arr.shape)
    img = Image.fromarray(((n - n.min()) / (n.max() - n.min()) * 255).astype(np.uint8))
    img = img.filter(ImageFilter.GaussianBlur(sigma))
    a = np.asarray(img).astype(np.float32) / 255 - 0.5
    return arr + a * amp

def running_bond(name, tone, joint, seed):
    img = Image.new('RGB', (S, S), tone)
    d = ImageDraw.Draw(img)
    bw, bh = int(S * 0.20 / TILE_M), int(S * 0.10 / TILE_M)     # 20 x 10 cm
    r = rnd(seed)
    row = 0
    y = 0
    while y < S:
        off = (bw // 2) if row % 2 else 0
        x = -bw + off
        while x < S:
            j = r.uniform(-9, 9)
            c = tuple(int(max(0, min(255, v + j))) for v in tone)
            d.rectangle([x + 2, y + 2, x + bw - 2, y + bh - 2], fill=c)
            d.line([x + 2, y + 2, x + bw - 2, y + 2], fill=tuple(min(255, v + 12) for v in c), width=1)
            x += bw
        y += bh
        row += 1
    d.rectangle([0, 0, S, S], outline=joint, width=0)
    a = np.asarray(img).astype(np.float32)
    a = base_noise(a, 16, 1.1, seed + 1)
    a = base_noise(a, 10, 5.0, seed + 2)
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(name)
    print(name, np.asarray(Image.open(name)).reshape(-1, 3).mean(0).round(1))

def herringbone(name, tone, joint, seed):
    """90-degree herringbone: a lattice of half-block steps, parity decides whether the block at that
    step lies along x or along z. The base is the JOINT colour and the blocks are drawn on top of it,
    so the joints actually show; the previous version filled with the block tone and the courses
    vanished."""
    img = Image.new('RGB', (S, S), joint)
    d = ImageDraw.Draw(img)
    h = int(S * 0.10 / TILE_M)                    # short side, 10 cm
    r = rnd(seed)
    for j in range(-2 * h, S + 2 * h, h):
        for i in range(-2 * h, S + 2 * h, h):
            box = [i, j, i + 2 * h, j + h] if ((i // h) + (j // h)) % 2 == 0 else [i, j, i + h, j + 2 * h]
            # one jitter per block, shared by all three channels: a per-channel jitter swings the hue
            # and turns a warm paver field into confetti
            jj = r.uniform(-9, 9)
            c = tuple(int(max(0, min(255, v + jj))) for v in tone)
            d.rectangle([box[0] + 2, box[1] + 2, box[2] - 2, box[3] - 2], fill=c)
            d.line([box[0] + 2, box[1] + 2, box[2] - 2, box[1] + 2], fill=tuple(min(255, v + 9) for v in c), width=1)
    a = np.asarray(img).astype(np.float32)
    a = base_noise(a, 10, 1.0, seed + 1)
    a = base_noise(a, 7, 4.5, seed + 2)
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(name)
    print(name, np.asarray(Image.open(name)).reshape(-1, 3).mean(0).round(1))

running_bond('textures/paver_interlock_512.png', (150, 148, 143), (96, 94, 90), 11)
herringbone('textures/paver_herring_512.png', (208, 174, 136), (150, 120, 92), 23)
for f in ['paver_interlock_512.png', 'paver_herring_512.png']:
    Image.open('textures/' + f).resize((256, 256), Image.LANCZOS).save('textures_half/' + f)
