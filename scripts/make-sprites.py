"""Draws the whole cast and packs it for the game. Needs numpy + Pillow.

Usage: python scripts/make-sprites.py [preview.png]

Writes src/ui/cast.png (the sheet, 1:1 pixels), src/ui/cast.ts (where everything is on it)
and src/ui/room.png (the inside of a monster's card).
Frames of one character sit side by side in equal cells. Monsters have three: two idle, one attack.
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

import cast
from card_room import room
from sprite_kit import Sprite, hexc, ramp

ROOT = Path(__file__).resolve().parent.parent
SHEET_W = 640


def breathe(im, cut=0.7):
    """Second idle frame: everything above the waist sinks one pixel."""
    a = np.array(im)
    row = round(len(a) * cut)
    b = a.copy()
    b[1:row + 1] = a[:row]
    b[0] = 0
    return Image.fromarray(b)


def monster(fn, *args):
    idle = fn(*args).image()
    return [idle, breathe(idle), fn(*args, True).image()]


def shade(w):
    """Contact shadow: a flat ellipse, alpha baked in."""
    a = np.zeros((5, w, 4), np.uint8)
    y, x = np.mgrid[0:5, 0:w]
    a[((x - (w - 1) / 2) / (w / 2)) ** 2 + ((y - 2) / 2.5) ** 2 <= 1] = (18, 10, 5, 130)
    return Image.fromarray(a)


def slash(lo, hi):
    """Three frames of a sword arc sweeping lower left to upper right, on 48x48."""
    out = []
    y, x = np.mgrid[0:48, 0:48].astype(float)
    for start, end, thick in ((-2.4, -1.2, 5), (-2.2, 0.2, 8), (-0.9, 0.5, 4)):
        dx, dy = x - 20, y - 30
        r, th = np.hypot(dx, dy), np.arctan2(dy, dx)
        u = np.clip((th - start) / (end - start), 0, 1)
        half = thick * np.sin(np.pi * u) ** 0.7 / 2
        inside = (th > start) & (th < end)
        a = np.zeros((48, 48, 4), np.uint8)
        a[inside & (abs(r - 21) <= half + 1)] = (*hexc(lo), 255)
        a[inside & (abs(r - 21) <= half - 0.6)] = (*hexc(hi), 255)
        out.append(Image.fromarray(a))
    return out


def impact(lo, hi):
    """Three frames of a hit: spark, star, scatter."""
    out = []
    for size in (6, 14):
        s = Sprite(33, 33)
        for grow, col in ((1, lo), (0.62, hi)):
            pts = []
            for i in range(16):
                r = size * grow * (1 if i % 4 == 0 else 0.62 if i % 2 == 0 else 0.3)
                pts.append((16 + r * math.cos(math.tau * i / 16), 16 + r * math.sin(math.tau * i / 16)))
            s.poly(pts, ramp(lo, col), edge=False)
        out.append(s.image())
    s = Sprite(33, 33)
    for i in range(8):
        a = math.tau * i / 8 + 0.2
        x, y = round(16 + 13 * math.cos(a)), round(16 + 13 * math.sin(a))
        s.px([(x, y), (x + 1, y), (x, y + 1), (x + 1, y + 1)], hi if i % 2 else lo)
    out.append(s.image())
    return out


def everything():
    c = {}
    families = {
        "S": (cast.skeleton, cast.skeleton_knight, cast.lich, cast.giant_lich),
        "H": (cast.bat, cast.werewolf, cast.vampire, cast.giant_vampire),
        "D": (cast.imp, cast.gargoyle, cast.golem, cast.giant_golem),
        "C": (cast.rat, cast.orc, cast.troll, cast.giant_troll),
    }
    for suit, (lesser, greater, elite, giant) in families.items():
        c[f"lesser-{suit}"] = monster(lesser)
        c[f"greater-{suit}"] = monster(greater)
        c[f"elite-{suit}"] = monster(elite)
        for trim in "SHDC":
            c[f"giant-{suit}{trim}"] = monster(giant, trim)
        for name, fn in (("leech", cast.leech), ("goblin", cast.goblin), ("phantom", cast.phantom)):
            c[f"{name}-{suit}"] = monster(fn, suit)
    c["lesser-H"][1] = cast.bat(flap=True).image()  # wings beat instead of breathing
    c["hero"] = [cast.crusader(p).image() for p in cast.HERO_POSES]
    c["glow"] = [cast.crusader(p, glow=True).image() for p in cast.HERO_POSES]
    c["angel"] = [cast.angel(p).image() for p in ("hover1", "hover2", "strike")]
    c["slash"] = slash("ffb44d", "fff6e0")
    c["holy"] = slash("9fc0e8", "ffffff")
    c["impact"] = impact("ffb44d", "fff6e0")
    for name, w in (("s", 15), ("m", 19), ("l", 23)):
        c[f"shade-{name}"] = [shade(w)]
    return c


def pack(chars):
    """Shelves, tallest first."""
    where, x, y, shelf = {}, 0, 0, 0
    for name, frames in sorted(chars.items(), key=lambda kv: (-kv[1][0].height, kv[0])):
        w, h = frames[0].size
        if x + w * len(frames) > SHEET_W:
            x, y, shelf = 0, y + shelf, 0
        where[name] = (x, y, w, h, len(frames))
        x += w * len(frames)
        shelf = max(shelf, h)
    sheet = Image.new("RGBA", (SHEET_W, y + shelf))
    for name, (x0, y0, w, _, _) in where.items():
        for i, im in enumerate(chars[name]):
            sheet.paste(im, (x0 + i * w, y0))
    return sheet, where


if __name__ == "__main__":
    chars = everything()
    sheet, where = pack(chars)
    sheet.save(ROOT / "src/ui/cast.png", optimize=True)
    room().save(ROOT / "src/ui/room.png", optimize=True)
    lines = [f'  "{n}": [{", ".join(map(str, v))}],' for n, v in sorted(where.items())]
    (ROOT / "src/ui/cast.ts").write_text(
        "// Generated by scripts/make-sprites.py. Do not edit by hand.\n"
        f"export const SHEET = [{sheet.width}, {sheet.height}] as const;\n\n"
        "/** name: [x, y, cell width, cell height, frames] */\n"
        "export const CAST: Record<string, readonly [number, number, number, number, number]> = {\n"
        + "\n".join(lines) + "\n};\n",
        encoding="utf-8", newline="\n",
    )
    print(f"{len(where)} characters, {sheet.width}x{sheet.height}, {(ROOT / 'src/ui/cast.png').stat().st_size // 1024} KB")
    if len(sys.argv) > 1:
        bg = Image.new("RGBA", sheet.size, (85, 61, 42, 255))
        bg.alpha_composite(sheet)
        bg.convert("RGB").resize((sheet.width * 2, sheet.height * 2), Image.NEAREST).save(sys.argv[1])
