"""Tiny pixel-sprite toolkit: shaded shapes on a 1:1 pixel grid. Needs numpy + Pillow.

Every part is drawn back to front. Each part paints a 1px dark ring around
itself first, which gives the sprite its outline and keeps overlapping limbs
readable. Shading is one flat color with a shadow side and a lit edge, top left.
"""
import numpy as np
from PIL import Image, ImageDraw


def hexc(s):
    s = s.lstrip("#")
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


def ramp(*cols):
    return [hexc(c) for c in cols]


class Sprite:
    def __init__(self, w, h, oy=0, ox=0):
        """ox and oy shift every drawing call right and down, for headroom around a finished figure."""
        self.w, self.h, self.oy, self.ox = w, h, oy, ox
        self.a = np.zeros((h, w, 4), np.uint8)
        self.yy, self.xx = np.mgrid[0:h, 0:w].astype(float)
        self.yy -= oy
        self.xx -= ox

    # ---- painting ----
    def _ring(self, m):
        r = np.zeros_like(m)
        r[1:] |= m[:-1]
        r[:-1] |= m[1:]
        r[:, 1:] |= m[:, :-1]
        r[:, :-1] |= m[:, 1:]
        return r & ~m

    def paint(self, mask, t, ramp_, edge=True, lo=0.0, hi=1.0):
        """Flat fill, one shadow side, thin lit edge: the same bevel as the game's cards and panels.

        ramp_[0] is the ring; the fill takes three neighboring tones from the middle of the rest.
        t in 0..1 is brightness; lo/hi squeeze it to keep a part lighter or darker.
        """
        if edge:
            self.a[self._ring(mask)] = (*ramp_[0], 255)
        body = ramp_[1:]
        k = 1 if len(body) >= 4 else 0
        shade, base, light = body[k], body[min(k + 1, len(body) - 1)], body[min(k + 2, len(body) - 1)]
        t = lo + np.clip(t, 0, 1) * (hi - lo)
        top = mask.copy()
        top[1:] &= ~mask[:-1]
        left = mask.copy()
        left[:, 1:] &= ~mask[:, :-1]
        self.a[mask] = (*base, 255)
        self.a[mask & (t < 0.36)] = (*shade, 255)
        self.a[mask & (top | left) & (t > 0.72)] = (*light, 255)

    # ---- shapes ----
    def ell(self, cx, cy, rx, ry, ramp_, **k):
        nx, ny = (self.xx - cx) / rx, (self.yy - cy) / ry
        self.paint(nx * nx + ny * ny <= 1.0, 0.56 - 0.38 * nx - 0.44 * ny, ramp_, **k)

    def poly(self, pts, ramp_, peak=0.28, fall=0.95, vert=0.0, **k):
        s = 8
        im = Image.new("L", (self.w * s, self.h * s), 0)
        ImageDraw.Draw(im).polygon([((x + self.ox + 0.5) * s, (y + self.oy + 0.5) * s) for x, y in pts], fill=255)
        cov = np.asarray(im, float).reshape(self.h, s, self.w, s).mean((1, 3)) / 255
        m = cov >= 0.45
        t = np.zeros((self.h, self.w))
        ys = np.where(m.any(1))[0]
        for y in ys:
            xs = np.where(m[y])[0]
            u = (np.arange(self.w) - xs[0]) / max(1, xs[-1] - xs[0])
            v = (y - ys[0]) / max(1, ys[-1] - ys[0])
            t[y] = 0.95 - np.abs(u - peak) * fall - v * vert
        self.paint(m, t, ramp_, **k)

    def limb(self, x0, y0, x1, y1, w0, w1, ramp_, **k):
        dx, dy = x1 - x0, y1 - y0
        L = max(1e-6, dx * dx + dy * dy)
        u = np.clip(((self.xx - x0) * dx + (self.yy - y0) * dy) / L, 0, 1)
        ex, ey = self.xx - (x0 + u * dx), self.yy - (y0 + u * dy)
        r = (w0 + (w1 - w0) * u) / 2
        self.paint(ex * ex + ey * ey <= r * r + 0.01, 0.55 - 0.45 * (ex + ey) / np.maximum(r, 0.6), ramp_, **k)

    # ---- pixel work ----
    def px(self, pts, c):
        c = hexc(c) if isinstance(c, str) else c
        for x, y in pts:
            y += self.oy
            x += self.ox
            if 0 <= x < self.w and 0 <= y < self.h:
                self.a[y, x] = (*c, 255)

    def clear(self, pts):
        for x, y in pts:
            self.a[y + self.oy, x + self.ox] = 0

    def stamp(self, x0, y0, rows, key):
        """ASCII pixels: '.' leaves what's there, '_' erases, anything else looks up key."""
        for j, row in enumerate(rows):
            for i, ch in enumerate(row):
                if ch == "." or ch == " ":
                    continue
                if ch == "_":
                    self.clear([(x0 + i, y0 + j)])
                else:
                    self.px([(x0 + i, y0 + j)], key[ch])

    def image(self, k=1):
        im = Image.fromarray(self.a, "RGBA")
        return im.resize((self.w * k, self.h * k), Image.NEAREST) if k > 1 else im
