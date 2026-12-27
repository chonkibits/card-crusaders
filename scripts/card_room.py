"""The recessed room inside a revealed monster's card: 28x39, the exact size of a card.

One-point perspective: back wall, two side walls, a ceiling and a flagstone floor, framed in
parchment. Light comes from the top left like everything else, so the right wall is the lit one.
"""
import numpy as np
from PIL import Image

from sprite_kit import hexc

W, H = 28, 39
# opening (inside the parchment frame) and back wall, inclusive pixel bounds
OX0, OX1, OY0, OY1 = 3, 24, 3, 35
BX0, BX1, BY0, BY1 = 7, 20, 7, 25

INK, PARCH, PARCH_LO, PARCH_HI = map(hexc, ("2e2415", "ecd8a8", "cdb27f", "f8ebc8"))
MORTAR, CEIL = hexc("33241a"), hexc("2c1f16")
WALL_L, WALL_R, BACK, BACK_HI = map(hexc, ("3b2a1d", "7a5a3e", "553d2a", "654a33"))
SEAM, FLOOR, FLOOR_HI = map(hexc, ("7d5c3f", "a87d51", "c89a66"))


def room():
    a = np.zeros((H, W, 4), np.uint8)
    a[..., 3] = 255
    a[..., :3] = INK
    a[1:H - 1, 1:W - 1, :3] = PARCH
    a[1, 1:W - 1, :3] = PARCH_HI
    a[1:H - 1, 1, :3] = PARCH_HI
    a[H - 2, 1:W - 1, :3] = PARCH_LO
    a[1:H - 1, W - 2, :3] = PARCH_LO
    a[OY0 - 1:OY1 + 1, OX0 - 1:OX1 + 1, :3] = INK  # the frame's inner lip, top and left

    for y in range(OY0, OY1 + 1):
        for x in range(OX0, OX1 + 1):
            # how deep each surface is at this pixel: 0 at the opening, 1 at the back wall
            dl, dr = (x - OX0) / (BX0 - OX0), (OX1 - x) / (OX1 - BX1)
            dt, db = (y - OY0) / (BY0 - OY0), (OY1 - y) / (OY1 - BY1)
            d = min(dl, dr, dt, db)
            if d >= 1:
                row = (y - BY0) // 6
                brick = (y - BY0) % 6 == 5 or (x - BX0 + (4 if row % 2 else 0)) % 8 == 7
                c = MORTAR if brick else BACK_HI if (y - BY0) % 6 == 0 else BACK
            elif d == dt:
                c = CEIL
            elif d == db:
                # flagstones: seams run to the vanishing point, rows get taller toward us
                u = (x - 13.5) / (11 - 4 * d)
                seam = min(abs(u - k) for k in (-0.36, 0.36)) < 0.05
                c = SEAM if seam or y in (BY1 + 1, BY1 + 5) else FLOOR_HI if y in (BY1 + 2, BY1 + 6) else FLOOR
            else:
                c = WALL_L if d == dl else WALL_R
                v = (y - 17) / (15.5 - 6.5 * d)  # brick courses converge too
                if min(abs(v - s) for s in (-0.45, 0.2)) < 0.045:
                    c = MORTAR
            a[y, x, :3] = c
    return Image.fromarray(a, "RGBA")
