# Asphalt, take two. The old albedo averaged (63,67,73): blue. Asphalt is a dark neutral grey that
# goes brown as it ages, so the hue is fixed here and the low-frequency blotch is removed, leaving
# fine aggregate grain only. Sampled at a 4.5 m tile, fine noise reads as asphalt; clouds read as denim.
from PIL import Image, ImageFilter
import numpy as np

for path, size in [('textures/asphalt_albedo_1024.png', 1024), ('textures_half/asphalt_albedo_1024.png', 512)]:
    im = Image.open(path).convert('RGB').resize((size, size), Image.LANCZOS)
    L = np.asarray(im.convert('L')).astype(np.float32)
    blur = np.asarray(im.convert('L').filter(ImageFilter.GaussianBlur(size / 42))).astype(np.float32)
    detail = L - blur                                  # high frequency only
    detail = detail / (np.abs(detail).max() + 1e-6)
    # a touch of mid-scale variation so the surface is not dead flat, well below the blotch scale
    mid = np.asarray(im.convert('L').filter(ImageFilter.GaussianBlur(size / 90))).astype(np.float32)
    mid = (mid - mid.mean()) / (mid.std() + 1e-6)
    v = 63.0 + detail * 9.0 + np.clip(mid, -2, 2) * 2.2
    v = np.clip(v, 30, 110)
    rgb = np.stack([v * 1.035, v * 1.0, v * 0.955], axis=2)   # warm neutral, never blue
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), 'RGB').save(path)
    a = np.asarray(Image.open(path).convert('RGB')).reshape(-1, 3).mean(0)
    print(path, size, a.round(1))
