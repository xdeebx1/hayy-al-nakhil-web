# Los Angeles asphalt is pale and sun-bleached, not the dark grey of a wet northern city. A plain
# scale keeps the aggregate detail the take-two rebuild put there (it is a multiply, so the grain
# survives), and lifts the base from 63 to about 79 with a small offset for the oxidised skin.
from PIL import Image
import numpy as np

GAIN, OFFSET = 1.20, 6.0
for path in ['textures/asphalt_albedo_1024.png', 'textures_half/asphalt_albedo_1024.png']:
    a = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    a = np.clip(a * GAIN + OFFSET, 0, 255)
    Image.fromarray(a.astype(np.uint8), 'RGB').save(path)
    print(path, np.asarray(Image.open(path)).reshape(-1, 3).mean(0).round(1))
