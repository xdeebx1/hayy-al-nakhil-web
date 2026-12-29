# The sandstone wall came from a reference photograph, and a photograph of a real wall carries every
# stain that wall ever collected: full-height rust runs that read as a leak on an otherwise new
# building. Weathering belongs at the base and under fittings, not top to bottom, so the plate is
# desaturated toward its own mean and its contrast compressed before it is used as a wall.
from PIL import Image
import numpy as np

for src, dst, size in [('textures/_sandstone_ref_512.png', 'textures/sandstone_wall_512.png', 512)]:
    im = Image.open(src).convert('RGB').resize((size, size), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32)
    mean = a.reshape(-1, 3).mean(0)
    grey = a.mean(2, keepdims=True)
    a = a * 0.42 + grey * 0.34 + mean * 0.24          # most of the chroma gone, the value kept
    a = (a - 128) * 0.62 + 128 + 12                   # contrast compressed and lifted: no dark runs
    a = np.clip(a, 0, 255).astype(np.uint8)
    Image.fromarray(a, 'RGB').save(dst)
    Image.open(dst).resize((256, 256), Image.LANCZOS).save('textures_half/sandstone_wall_512.png')
    print(dst, np.asarray(Image.open(dst)).reshape(-1, 3).mean(0).round(1),
          'contrast sd', float(np.asarray(Image.open(dst).convert('L')).std().round(1)))
