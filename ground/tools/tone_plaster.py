# The plaster wall plate is also a photograph, and the same rule applies: a real wall's stains are
# vertical runs the height of the wall. On a shopfront that reads as a leak. Desaturate and compress,
# and let the grime band at the base do the weathering.
from PIL import Image
import numpy as np

im = Image.open('textures/_plaster_ref_512.png').convert('RGB').resize((512, 512), Image.LANCZOS)
a = np.asarray(im).astype(np.float32)
mean = a.reshape(-1, 3).mean(0)
grey = a.mean(2, keepdims=True)
a = a * 0.30 + grey * 0.44 + mean * 0.26
a = (a - 128) * 0.55 + 128 + 16
a = np.clip(a, 0, 255).astype(np.uint8)
Image.fromarray(a, 'RGB').save('textures/plaster_wall_512.png')
Image.open('textures/plaster_wall_512.png').resize((256, 256), Image.LANCZOS).save('textures_half/plaster_wall_512.png')
print('plaster_wall_512.png', np.asarray(Image.open('textures/plaster_wall_512.png')).reshape(-1, 3).mean(0).round(1),
      'sd', float(np.asarray(Image.open('textures/plaster_wall_512.png').convert('L')).std().round(1)))
