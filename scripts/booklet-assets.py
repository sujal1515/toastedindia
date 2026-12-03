# Prepares the textures for the 3D paper pack (components/scene/Booklet.jsx) straight from the
# print files of the Toasted booklet:
#   HC_Final.pdf           page 1 is the print: the outside of the sheet (left) and the inside
#                          (right), each laid out on the die line
#   HC_InsideOutside.psd   the same artwork in layers; the emboss masks come from its layers
# The die line (Measurements.pdf, Richer Paper Co. "king slim with filter tips" booklet), top to
# bottom: tab 7.5 mm, flap 14.5, top spine 9, front 27, bottom spine 8.5, back 26, wall 5.5,
# pocket 25, wall 5.5, base 23; 112 mm wide. In the files (4960 x 3508 px) the rows are:
#   tab 616-708, flap 704-878, top spine 874-984, front 981-1303, bottom spine 1300-1403,
#   back 1400-1709, wall 1706-1775, pocket 1772-2070, wall 2066-2135, base 2132-2407
# outside x 577-1903, inside x 3056-4382.
# Writes public/pack/:
#   outside.webp, inside.webp   the artwork, rows 616-2407, cut to the sheet's width
#   outside-emboss.webp, inside-emboss.webp
#                               height maps for what the print file marks "to be embossed": on
#                               the outside the logo, the two statues and "ToastedIndia" on the
#                               flap, and the little logo in the pocket; on the inside the bust,
#                               "Toastedindia" and "Get toasted!" on the tab
# Needs: pip install pymupdf psd-tools
# Run:   python scripts/booklet-assets.py <HC_Final.pdf> <HC_InsideOutside.psd>
import os
import sys

import numpy as np
import pymupdf
from PIL import Image, ImageFilter
from psd_tools import PSDImage

PDF, PSD = sys.argv[1], sys.argv[2]
OUT = "public/pack"
os.makedirs(OUT, exist_ok=True)
Y0, Y1 = 616, 2407
OX = (577, 1903)
IX = (3056, 4382)

doc = pymupdf.open(PDF)
page = doc[0]
xref = page.get_images(full=True)[0][0]
raw = doc.extract_image(xref)
import io

art = Image.open(io.BytesIO(raw["image"])).convert("RGB")
assert art.size == (4960, 3508), art.size

for name, (x0, x1) in (("outside", OX), ("inside", IX)):
    art.crop((x0, Y0, x1, Y1)).save(f"{OUT}/{name}.webp", quality=90, method=6)

A = np.asarray(art, np.float32) / 255.0
LUM = A[..., 0] * 0.299 + A[..., 1] * 0.587 + A[..., 2] * 0.114
# the logo's letters are cream: bright and barely coloured (its red oval and purple shadow are not)
CREAM = np.clip((LUM - 0.72) / 0.12, 0, 1) * np.clip((0.22 - (A.max(-1) - A.min(-1))) / 0.1, 0, 1)

psd = PSDImage.open(PSD)
groups = {g.name: g for g in psd if g.kind == "group"}


def layers(group, wanted):
    out = []
    for l in group.descendants():
        if l.name in wanted and l.kind != "group":
            out.append(l)
    return out


def mask(group, spec, x0, x1):
    """Height map: each layer's alpha (optionally its brightness too), clipped to a row."""
    h = np.zeros((3508, 4960), np.float32)
    for l in group.descendants():
        if l.kind == "group" or l.name not in spec:
            continue
        rows, mode = spec[l.name]
        bx0, by0, bx1, by1 = l.bbox
        if bx1 <= bx0 or not (x0 <= bx0 < x1):
            continue
        im = l.topil()
        if im is None:
            continue
        im = im.convert("RGBA")
        a = np.asarray(im, np.float32)[..., 3] / 255.0
        sub = np.zeros_like(h)
        sub[by0:by0 + a.shape[0], bx0:bx0 + a.shape[1]] = a[: 3508 - by0, : 4960 - bx0]
        if mode == "relief":
            # statues and busts: raised, with their own light and shade (from the print) as relief
            sub = sub * (0.4 + 0.6 * LUM)
        elif mode == "letters":
            sub = sub * CREAM
        r0, r1 = rows
        sub[:r0] = 0
        sub[r1:] = 0
        h = np.maximum(h, sub)
    img = Image.fromarray((np.clip(h, 0, 1) * 255).astype(np.uint8)).crop((x0, Y0, x1, Y1))
    # soft shoulders, like a real emboss
    return img.filter(ImageFilter.GaussianBlur(1.6))


FRONT = (981, 1303)
outside = mask(
    groups["Back"],
    {
        "Layer 17": (FRONT, "relief"),
        "Layer 17 copy": (FRONT, "relief"),
        "Layer 21 copy": (FRONT, "relief"),
        "Group 5 copy 2": ((981, 2070), "letters"),
        "ToastedIndia": ((704, 878), "flat"),
        "Layer 12": ((704, 878), "flat"),
        "Layer 13": ((704, 878), "flat"),
    },
    *OX,
)
outside.save(f"{OUT}/outside-emboss.webp", quality=90)
inside = mask(
    groups["Front"],
    {
        "Layer 3": ((704, 984), "relief"),
        "Toastedindia": ((704, 878), "flat"),
        "Layer 12": ((704, 878), "flat"),
        "Layer 13": ((704, 878), "flat"),
        "get toasted!": ((616, 708), "flat"),
    },
    *IX,
)
inside.save(f"{OUT}/inside-emboss.webp", quality=90)
print("pack textures", OX[1] - OX[0], "x", Y1 - Y0)
