"""Original pixel-art dungeon backdrop (320x180, saved at 4x). Needs numpy + Pillow.

Usage: python scripts/make-backdrop.py public/bg-dungeon.png
"""
import sys
import numpy as np
from PIL import Image

W, H, FLOOR = 320, 180, 122
rng = np.random.default_rng(11)
hexc = lambda s: tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))
# dark -> light stone ramp built around the game's own CSS palette
RAMP = [hexc(c) for c in ("190f09", "221710", "2c1f16", "3a291d", "45301f", "573e2b",
                          "6b4f38", "846142", "9e764b", "b98a58", "d3a56c")]
FLAME = [hexc(c) for c in ("7a2014", "d04a35", "e8923a", "ffb44d", "f4e3bd")]
IRON = [hexc(c) for c in ("120b07", "2a2422", "4a403a")]
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 - 0.47

tone = np.zeros((H, W))      # ramp position before lighting
mortar = np.ones((H, W), bool)
TORCHES = [(36, 56), (284, 56)]


def block(x0, y0, x1, y1, base):
    """One chiselled stone: clipped corners, lit top edge, shaded bottom edge."""
    for y in range(max(y0, 0), min(y1, H)):
        for x in range(max(x0, 0), min(x1, W)):
            dx, dy = min(x - x0, x1 - 1 - x), min(y - y0, y1 - 1 - y)
            if dx + dy < 1:
                continue
            t = base
            if y == y0 or (y == y0 + 1 and dx < 2):
                t += 1.6
            elif y >= y1 - 2:
                t -= 1.3
            elif x == x0:
                t += 0.7
            elif x == x1 - 1:
                t -= 0.8
            tone[y, x], mortar[y, x] = t, False
    for _ in range(rng.integers(1, 5)):   # chips
        cx, cy = rng.integers(x0 + 2, max(x0 + 3, x1 - 3)), rng.integers(y0 + 2, max(y0 + 3, y1 - 2))
        n = rng.integers(1, 4)
        if 0 <= cy < H:
            tone[cy, max(cx, 0):max(min(cx + n, W), 0)] -= 1.4


# wall: uneven running-bond courses
y = -5
while y < FLOOR - 4:
    h = int(rng.integers(12, 18))
    if FLOOR - 4 - (y + h) < 9:
        h = FLOOR - 4 - y
    x = -int(rng.integers(4, 26))
    while x < W:
        w = int(rng.integers(18, 38))
        block(x, y, x + w - 1, y + h - 1, 3.6 + rng.uniform(-0.8, 0.8))
        x += w
    y += h

# floor: flagstone rows that get taller toward the viewer, joints fanning out
rows = [FLOOR, 128, 136, 147, 161, 178, 200]
for y0, y1 in zip(rows, rows[1:]):
    k = (y0 - FLOOR) / (H - FLOOR)
    x = -float(rng.integers(5, 30))
    while x < W + 30:
        w = (22 + 30 * k) * rng.uniform(0.75, 1.3)
        block(int(x), y0, int(x + w) - 1, y1 - 1, 5.7 + rng.uniform(-0.6, 0.6))
        x += w

yy, xx = np.mgrid[0:H, 0:W]
light = np.full((H, W), -1.0)
for tx, ty in TORCHES:
    d = np.hypot(xx - tx, (yy - ty) * 1.15)
    light += 4.4 * np.exp(-(d / 84) ** 2)
    light += np.where(yy >= FLOOR, 2.6 * np.exp(-(((xx - tx) / 70) ** 2) - ((yy - 132) / 26) ** 2), 0)
light -= np.where(yy > 158, (yy - 158) / 9, 0)

idx = np.where(mortar, 0.6 + 0.25 * light.clip(0), tone + light)
idx = np.clip(np.round(idx + np.tile(BAYER, (H // 4 + 1, W // 4 + 1))[:H, :W] * 0.9), 0, len(RAMP) - 1).astype(int)
idx[FLOOR - 4:FLOOR] = np.minimum(idx[FLOOR - 4:FLOOR], 1)   # shadow where wall meets floor
img = np.array(RAMP, np.uint8)[idx]


def art(rows_, x0, y0, colors):
    for j, r in enumerate(rows_):
        for i, c in enumerate(r):
            if c != ".":
                img[y0 + j, x0 + i] = colors[int(c)]


for n, (tx, ty) in enumerate(TORCHES):
    flame = ["....1....", "....2....", "...12.1..", "...122...", "..12321..", "..123321.", ".1234321.",
             ".1234432.", ".1234432.", "..23443..", "..23432..", "...233..."]
    art([r[::-1] for r in flame] if n else flame, tx - 4, ty - 12, FLAME)
    art(["122222221", ".1111111.", "..11211..", "..01110..", "...121...", "...121...", "...121...",
         "...121...", "...010...", "..01110..", "....0...."], tx - 4, ty, IRON)

Image.fromarray(img).resize((W * 4, H * 4), Image.NEAREST).quantize(32).save(sys.argv[1], optimize=True)
