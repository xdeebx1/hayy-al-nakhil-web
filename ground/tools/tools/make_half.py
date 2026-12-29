#!/usr/bin/env python3
"""Build textures_half/ from textures/: same filenames, half the pixels.

RGBA files are resized as separate colour and alpha passes. Resizing RGBA in one
pass bleeds the transparent pixels' colour into the edges and, on additive maps
like lightpool_256, drops the whole map's brightness.
"""
import glob, os
from PIL import Image

SRC, DST = 'textures', 'textures_half'
os.makedirs(DST, exist_ok=True)
tin = tout = 0
for f in sorted(glob.glob(SRC + '/*.png')):
    im = Image.open(f)
    w, h = im.size
    nw, nh = max(1, w // 2), max(1, h // 2)
    if im.mode == 'RGBA':
        out = im.convert('RGB').resize((nw, nh), Image.LANCZOS).convert('RGBA')
        out.putalpha(im.getchannel('A').resize((nw, nh), Image.LANCZOS))
    else:
        out = im.convert('RGB').resize((nw, nh), Image.LANCZOS)
    dst = os.path.join(DST, os.path.basename(f))
    out.save(dst, optimize=True)
    tin += os.path.getsize(f)
    tout += os.path.getsize(dst)
print(f'{len(glob.glob(SRC + "/*.png"))} files: {tin/1048576:.2f} MB -> {tout/1048576:.2f} MB '
      f'({(tin-tout)/1048576:.2f} MB saved, {100*(1-tout/tin):.1f}%)')
