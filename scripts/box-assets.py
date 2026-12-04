# Prepares the textures for the two folding 3D boxes on the desk (components/scene/FoldPack.jsx),
# straight from their print files (the JPG exports of the PSDs):
#   Puff N Tough  PT_Inside&Outside.jpg  the outside of the sheet (left) and the inside (right),
#                                        each on the "Elastic Tray Roach & Paper" die line
#                 PT_Emboss.jpg          the same, with everything that is NOT embossed washed out
#   Bombay Blaze  BB_Front&Back.jpg      the inside of the cover (left) and the outside (right), on
#                                        the Richer "king size slim with tips + tray + grinder" die
#                                        line (Roach & Paper Set with Grinder.pdf)
#                 BB_Emboss.jpg          the same, with everything that is NOT embossed darkened
# Each sheet is cut to its width and to the rows of its die line (the side flaps are printed in
# one flat colour, so the 3D boxes paint them; they are not cut out here). The inside is the back
# of the sheet, so it is mirrored left to right in the files, and the 3D boxes map it that way.
# The emboss height maps are where the emboss file still matches the artwork.
# Writes public/pack/:  pt-out.webp  pt-in.webp  pt-out-emboss.webp  pt-in-emboss.webp
#                       bb-out.webp  bb-in.webp  bb-out-emboss.webp  bb-in-emboss.webp
# Run: python scripts/box-assets.py <Puff&Tough JPG Exports dir> <BombayBlaze JPG Exports dir>
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

Image.MAX_IMAGE_PIXELS = None
PT_DIR, BB_DIR = sys.argv[1], sys.argv[2]
OUT = "public/pack"
os.makedirs(OUT, exist_ok=True)

# (outside x0, inside x0, width, row0, row1): the sheet in the file, in px
BOXES = {
    # die line rows (px): tab 349-516, strip 516-570, flap 570-936, strip 936-997, inner front
    # 997-1727, bottom spine 1727-1794, back 1794-2581, ridge 2581-2660, front 2660-3317,
    # tuck tab 3317-3400. 13.56 px/mm.
    "pt": ("PT_Inside&Outside.jpg", "PT_Emboss.jpg", PT_DIR, 490, 2970, 1502, 349, 3400, "wash"),
    # die line rows (px): inner flap 272-906, front 906-1552, top spine 1552-1664, back
    # 1664-2309, pocket 2309-2950, inner panel 2950-3591, strip 3591-3638, inner flap
    # 3638-3939 and 3939-4226. 11.82 px/mm.
    "bb": ("BB_Front&Back.jpg", "BB_Emboss.jpg", BB_DIR, 4603, 1093, 1322, 272, 4226, "dark"),
}
WIDTH = 1024  # texture width; the height follows the sheet


def height_map(art, emb, mode):
    a = art.astype(np.float32)
    e = emb.astype(np.float32)
    same = np.clip(1 - (np.abs(a - e).max(-1) - 6) / 14, 0, 1)
    if mode == "wash":
        # washed out = blended toward white, so pure white matches either way: leave it flat
        same *= np.clip((250 - a.min(-1)) / 6, 0, 1)
    else:
        # darkened = scaled toward black, so pure black matches either way
        same *= np.clip((a.max(-1) - 10) / 10, 0, 1)
    m = Image.fromarray((same * 255).astype(np.uint8))
    # close small gaps (the cream letters inside a logo), then soften into a gentle dome
    m = m.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
    return m.filter(ImageFilter.GaussianBlur(3))


for key, (art_name, emb_name, folder, ox, ix, w, r0, r1, mode) in BOXES.items():
    art = Image.open(os.path.join(folder, art_name)).convert("RGB")
    emb = Image.open(os.path.join(folder, emb_name)).convert("RGB")
    h = round(WIDTH * (r1 - r0) / w)
    for side, x0 in (("out", ox), ("in", ix)):
        box = (x0, r0, x0 + w, r1)
        a = art.crop(box)
        a.resize((WIDTH, h), Image.LANCZOS).save(f"{OUT}/{key}-{side}.webp", quality=88, method=6)
        hm = height_map(np.asarray(a), np.asarray(emb.crop(box)), mode)
        hm.resize((WIDTH // 2, h // 2), Image.LANCZOS).save(f"{OUT}/{key}-{side}-emboss.webp", quality=80, method=6)
    print(key, WIDTH, h)
