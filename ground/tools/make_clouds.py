# A cloud plate with structure: a fBm field pushed through a billow transform (which is what makes the
# edges cauliflower instead of fog), stretched across the sky and flattened toward the horizon, with a
# light gradient from the top so the tops read brighter than the bases.
from PIL import Image, ImageFilter
import numpy as np

r = np.random.default_rng(7)
W, H = 2048, 1024


def value_noise(w, h, rng):
    g = rng.random((h, w)).astype(np.float32)
    im = Image.fromarray((g * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
    return np.asarray(im).astype(np.float32) / 255


field = np.zeros((H, W), np.float32)
amp, total = 1.0, 0.0
for octave, size in enumerate([4, 8, 16, 32, 64, 128, 256]):
    n = value_noise(size * 4, size * 2, r)
    field += n * amp
    total += amp
    amp *= 0.55
field /= total

# billow: fold the field so the mid tones open up and the edges get their scalloped look
b = 1.0 - np.abs(field * 2.0 - 1.0)
b = b ** 1.35

# stretch along x (weather fronts are wide) and compress vertically toward the horizon band
b = np.asarray(Image.fromarray((b * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)).astype(np.float32) / 255
b = np.asarray(Image.fromarray((b * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2))).astype(np.float32) / 255

yy = np.linspace(0, 1, H, dtype=np.float32)[:, None]

# Los Angeles at noon is mostly blue with scattered cloud, and the gaps are what make it read as sky
# rather than as a lid. Three things do that here: only the cores of the billow field become cloud, a
# slow mask opens whole regions to clear sky, and the deck thins toward the horizon.
core = np.clip((b - 0.50) / 0.34, 0, 1) ** 1.25

# clear-sky regions: a slow field, so the gaps are tens of degrees wide rather than speckle
gap = np.asarray(Image.fromarray((value_noise(6, 3, r) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(30))).astype(np.float32) / 255
open_sky = np.clip((gap - 0.30) / 0.35, 0, 1)

# the deck: centred above the horizon and thin near it
deck = np.exp(-((yy - 0.60) ** 2) / 0.055) * 0.85 + 0.15

v = np.clip(core * open_sky * deck * 1.7, 0, 1)

# shading: brighter at the top of each mass, a touch of grey underneath
shade = np.asarray(Image.fromarray((v * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(7))).astype(np.float32) / 255
val = np.clip(v * 0.80 + shade * 0.40, 0, 1)
val = np.clip(val + (0.55 - yy) * 0.05, 0, 1)

rgb = np.stack([val * 255, val * 253, val * 248], axis=2).astype(np.uint8)   # a hair warm, like the haze
Image.fromarray(rgb, 'RGB').save('textures/clouds_2048.png')
Image.fromarray(rgb, 'RGB').resize((1024, 512), Image.LANCZOS).save('textures_half/clouds_2048.png')
a = np.asarray(Image.open('textures/clouds_2048.png').convert('L'))
print('clouds_2048.png mean', a.mean().round(1), 'sd', a.std().round(1), 'coverage>140', float((a > 140).mean().round(3)))
