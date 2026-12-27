"""The cast of Card Crusaders, drawn in code. Needs numpy + Pillow.

One pixel grid, one light, one palette (docs/animations.md, ADR 0004). Feet stand on the bottom row
of each canvas, centered. Every drawing takes atk=False/True: the idle stance or the attack pose.
"""
import math

import numpy as np

from sprite_kit import Sprite, hexc, ramp

# ring (outline) color first, then dark -> light
IRON = ramp("15110f", "2e2a2c", "5a565a", "8a878a", "b5b2b1", "e0dcd6")
STEEL = ramp("15110f", "5a6270", "8b95a3", "c3ccd6", "f0f4f7")
BRASS = ramp("1d1008", "6b3f16", "b06a22", "e8923a", "ffb44d")
MAROON = ramp("1a0705", "3a110e", "5a1f1a", "78291f", "97402b")
LEATHER = ramp("150c07", "2f1d12", "4a2f1d", "6b4830", "8c6544")

# suit color ramps: the whole cast shares these four
SUITS = {
    "S": ramp("10162b", "2b3c68", "4a679f", "7698cd", "9fc0e8", "dcebfb"),
    "H": ramp("1f0606", "5a1512", "8e231c", "d04a35", "ea7a5c", "ffc2a0"),
    "D": ramp("241203", "6d430f", "a96a17", "e8a02e", "ffb44d", "ffe3a0"),
    "C": ramp("0e1708", "2c4218", "4a6b27", "6f9138", "8fae4f", "cfe08a"),
}
BONE_S = ramp("10162b", "4a5f8c", "7f9cc8", "b3cdeb", "e6f1fb")      # moonlit bone, Spades
CLOTH_S = ramp("0b0f1f", "161e3a", "222f58", "31457c", "4a67a0")      # midnight cloth, Spades
VOID = hexc("0b0f1f")


def cross(sp, x, y, c, shade):
    """The ember cross from the card backs, 7x7."""
    rows = ["..ccc..", "...c...", "c..c..c", "ccccccc", "c..c..c", "...c...", "..ccc.."]
    sp.stamp(x, y, rows, {"c": c, "s": shade})


def blade(s, hx, hy, deg, length, ramp_=STEEL, guard=BRASS, w=1.4, grip=3):
    """A sword held at (hx, hy), pointing deg degrees clockwise from straight up."""
    a = math.radians(deg)
    dx, dy = math.sin(a), -math.cos(a)
    nx, ny = -dy, dx

    def at(along, side):
        return hx + dx * along + nx * side, hy + dy * along + ny * side

    s.poly([at(2, -w), at(length - 2.4, -w), at(length, 0), at(length - 2.4, w), at(2, w)], ramp_, peak=0.1, fall=0.8)
    s.limb(*at(-0.5, 0), *at(-grip, 0), 1.4, 1.4, LEATHER)
    s.ell(*at(-grip - 1, 0), 1.1, 1.1, guard)
    s.poly([at(1, -3.4), at(1, 3.4), at(2.2, 3.4), at(2.2, -3.4)], guard)


def mirror(cx, pts):
    return [(2 * cx - x, y) for x, y in pts]


def both(s, cx, pts, ramp_, **k):
    """A polygon and its mirror image, each with its own light."""
    s.poly(pts, ramp_, **k)
    s.poly(mirror(cx, pts), ramp_, **k)


PIPS = {
    "S": ["..c..", ".ccc.", "ccccc", "ccccc", "..c..", ".ccc."],
    "H": [".c.c.", "ccccc", "ccccc", ".ccc.", "..c.."],
    "D": ["..c..", ".ccc.", "ccccc", ".ccc.", "..c.."],
    "C": [".ccc.", ".ccc.", "ccccc", "ccccc", "..c..", ".ccc."],
}


def pip(s, suit, x, y, c):
    s.stamp(x, y, PIPS[suit], {"c": c})


def spade_head(s, cx, y, w, ramp_):
    """A staff topped with a spade: point up, two lobes, flared stem."""
    s.poly([(cx, y + w * 1.35), (cx + w * 0.45, y + w * 2.15), (cx - w * 0.45, y + w * 2.15)], ramp_)
    s.poly([(cx, y), (cx + w * 0.55, y + w * 0.6), (cx + w, y + w * 1.15), (cx + w * 0.95, y + w * 1.6),
            (cx + w * 0.55, y + w * 1.8), (cx, y + w * 1.4), (cx - w * 0.55, y + w * 1.8),
            (cx - w * 0.95, y + w * 1.6), (cx - w, y + w * 1.15), (cx - w * 0.55, y + w * 0.6)], ramp_, peak=0.3, fall=0.9)
    s.px([(round(cx - w * 0.3), round(y + w * 0.7)), (round(cx - w * 0.3) - 1, round(y + w * 0.7) + 1)], "ffffff")


def skull_face(s, x, y, eye):
    """9-wide face: square sockets with a lit pupil, nose slit."""
    s.stamp(x, y, ["vvv...vvv", "vev...vev", "vvv.v.vvv"], {"v": VOID, "e": eye[4]})


def skeleton(atk=False):
    s = Sprite(32, 40)
    b = BONE_S
    # legs
    for x0, x1 in ((13.4, 11.6), (17.6, 19.4)):
        s.limb(x0, 30, x1, 34, 2.2, 1.8, b)
        s.limb(x1, 34, x1, 37, 1.8, 1.8, b)
    s.ell(10.8, 37.6, 2, 1, b)
    s.ell(20.2, 37.6, 2, 1, b)
    # rusty sword
    if atk:
        s.limb(25.4, 14, 19.6, 3, 2.6, 1.6, STEEL, hi=0.8)
        s.px([(24, 11), (22, 8)], LEATHER[3])
        s.limb(19, 24.6, 24.4, 21.6, 2, 1.8, b)
        s.limb(24.4, 21.6, 26, 17, 1.8, 2.8, b)
        s.limb(23.6, 16.4, 27.8, 14.6, 1.2, 1.2, LEATHER)
    else:
        s.limb(24.6, 26, 28.2, 15.6, 2.6, 1.6, STEEL, hi=0.8)
        s.px([(25, 23), (26, 22), (27, 18)], LEATHER[3])
        s.limb(19, 24.6, 21.6, 28.4, 2, 1.8, b)
        s.limb(21.6, 28.4, 23.6, 28.8, 1.8, 2.8, b)
        s.limb(22.4, 25.8, 26.4, 27.2, 1.2, 1.2, LEATHER)
    s.limb(12, 24.6, 9, 27.6, 2, 1.8, b)
    s.limb(9, 27.6, 8.4, 31, 1.8, 2.4, b)
    # ribs + pelvis
    s.poly([(11.6, 23), (19.4, 23), (18.6, 28.4), (12.4, 28.4)], b, fall=0.7)
    s.px([(x, y) for y in (24, 26, 28) for x in range(12, 19)], CLOTH_S[1])
    s.px([(15, y) for y in range(23, 30)], b[3])
    s.poly([(12.4, 29.4), (18.6, 29.4), (18.2, 31), (15.5, 33.4), (12.8, 31)], CLOTH_S, lo=0.2)
    # skull: wide dome, narrower jaw
    s.poly([(12, 18), (19, 18), (18.6, 22), (12.4, 22)], b, fall=0.6)
    s.ell(15.5, 15.8, 6, 4.9, b, lo=0.12)
    s.px([(x, 20) for x in range(12, 20)], b[2])
    skull_face(s, 11, 15, SUITS["S"])
    s.px([(13, 21), (15, 21), (17, 21), (13, 22), (15, 22), (17, 22)], VOID)
    return s


ARMOR_S = ramp("0b0f1f", "1d2747", "33457a", "5372ae", "8fb0dc")


def skeleton_knight(atk=False):
    s = Sprite(38, 46, oy=2)
    b, m, t = BONE_S, ARMOR_S, SUITS["S"]
    # legs in greaves
    for x in (14.6, 21.4):
        s.limb(x, 32, x, 39, 4.4, 4, m)
        s.ell(x, 41, 3, 1.6, m)
    if atk:  # greatsword swung overhead
        s.poly([(33.6, 14), (31, 16), (13.6, 2.4), (12.6, -0.6), (15.8, -0.4)], STEEL, peak=0.1, fall=0.85)
        s.limb(25, 21, 31, 21, 4.4, 3.4, m)
        s.limb(31, 21, 33.6, 17, 3, 3.4, b)
        s.poly([(29.4, 17.4), (34.6, 11.4), (35.8, 12.4), (30.6, 18.4)], m, lo=0.4)
    else:
        # greatsword, point up
        s.poly([(30.2, 9), (32, 5.6), (33.8, 9), (33.8, 28), (30.2, 28)], STEEL, peak=0.1, fall=0.85)
        s.px([(32, y) for y in range(9, 27)], STEEL[1])
        s.poly([(27.6, 28.4), (36.4, 28.4), (36.4, 29.8), (27.6, 29.8)], m, lo=0.4)
        s.limb(32, 31, 32, 35, 1.4, 1.4, LEATHER)
        s.ell(32, 36.6, 1.3, 1.2, t)
        # sword arm
        s.limb(25, 21, 29, 28, 4.4, 3.4, m)
        s.limb(29, 30, 31.8, 32, 3, 3.4, b)
    # torso + tabard
    s.poly([(11.4, 19), (24.6, 19), (23.4, 32), (12.6, 32)], m, fall=0.9)
    s.poly([(15.4, 21), (20.6, 21), (21.4, 36), (18, 38), (14.6, 36)], CLOTH_S, lo=0.25)
    # pauldrons
    s.ell(25.4, 19.6, 4, 3.4, m)
    s.ell(10.6, 19.6, 4, 3.4, m)
    s.px([(9, 17), (10, 17), (24, 17), (25, 17)], t[5])
    # kite shield in front
    s.poly([(2.6, 21), (13.4, 21), (13.4, 28), (8, 37.4), (2.6, 28)], STEEL, peak=0.1, fall=0.5, hi=0.85)
    s.poly([(4, 22.4), (12, 22.4), (12, 27.6), (8, 34.6), (4, 27.6)], CLOTH_S, edge=False, lo=0.35)
    pip(s, "S", 6, 24, t[4])
    # skull in an open helm
    s.poly([(11.4, 11), (12.2, 6), (15, 3.4), (21, 3.4), (23.8, 6), (24.6, 11), (24.2, 18), (11.8, 18)], m, fall=0.75)
    s.poly([(13.4, 9.4), (22.6, 9.4), (22.6, 14.4), (21, 18.6), (15, 18.6), (13.4, 14.4)], b, fall=0.7, lo=0.1)
    skull_face(s, 14, 10, t)
    s.px([(x, 15) for x in range(14, 23)], b[1])
    s.px([(x, y) for x in (16, 18, 20) for y in (16, 17)], VOID)
    s.px([(18, y) for y in range(4, 9)], m[5 - 1])
    s.px([(17, y) for y in range(4, 9)], m[2])
    # crest
    s.poly([(16.6, 3), (15.8, 0.6), (19, -1), (24, -0.4), (27.4, 4.4), (22.8, 2.4), (19.4, 3)], t, vert=0.2)
    return s


def lich(atk=False):
    s = Sprite(42, 47, oy=1)
    b, c, t = BONE_S, CLOTH_S, SUITS["S"]
    # staff with a spade head
    s.limb(35, 12, 35, 44, 1.8, 1.8, LEATHER)
    spade_head(s, 35, 0.6, 4.6, t)
    # robe
    s.poly([(14, 17), (26, 17), (28.4, 28), (32, 42), (29, 40.6), (27, 44), (23.6, 41.4), (20, 44.6),
            (16.4, 41.4), (13, 44), (11, 40.6), (8, 42), (11.6, 28)], c, peak=0.34, fall=0.95)
    for x0, x1 in ((15, 12), (18, 17), (22, 23), (25, 28)):
        s.px([(round(x0 + (x1 - x0) * i / 12), 29 + i) for i in range(12)], c[1])
    # sash
    s.poly([(18.4, 24), (21.6, 24), (22.4, 38), (20, 40), (17.6, 38)], t, hi=0.7)
    s.poly([(13.4, 25), (26.6, 25), (26.8, 27), (13.2, 27)], ARMOR_S, lo=0.3)
    s.ell(20, 26, 1.6, 1.6, t)
    # sleeves
    s.poly([(25, 18), (29, 19), (36, 25), (33.6, 30.6), (30, 29), (25.6, 25)], c, lo=0.15)
    s.limb(33.6, 25, 35, 23.6, 3, 3.4, b)
    s.poly([(15, 18), (11, 19), (3.6, 21), (5, 27.6), (9.6, 28), (14.4, 25)], c, lo=0.2)
    s.limb(5, 22, 4.4, 18.6, 2.4, 2.8, b)
    for x, y in ((1.6, 14.4), (4, 13), (6.6, 14)):
        s.limb(4.4 + (x - 4) * 0.4, 17.6, x, y, 1.2, 1, b)
    # collar
    s.poly([(12, 20), (9.4, 9.6), (14, 14), (26, 14), (30.6, 9.6), (28, 20), (20, 23)], ARMOR_S, peak=0.2, fall=0.8)
    # skull
    s.poly([(16, 15), (24, 15), (23.2, 20.4), (16.8, 20.4)], b, fall=0.6)
    s.ell(20, 12, 6, 5, b, lo=0.12)
    skull_face(s, 16, 11, t)
    s.px([(x, 16) for x in range(17, 24)], b[1])
    s.px([(x, y) for x in (18, 20, 22) for y in (18, 19)], VOID)
    # crown
    s.poly([(13.6, 8), (12.6, 1.6), (15.8, 4.6), (17, 0.4), (20, 3.8), (23, 0.4), (24.2, 4.6), (27.4, 1.6),
            (26.4, 8)], IRON, lo=0.15)
    s.px([(20, 6), (19, 6), (20, 5)], t[4])
    s.px([(16, 6), (24, 6)], t[4])
    if atk:  # a bolt gathers in the raised hand, jaw drops
        s.ell(4.4, 11.4, 3.6, 3.6, t, lo=0.3)
        s.px([(4, 10), (3, 11), (4, 11), (5, 11), (4, 12)], "ffffff")
        s.px([(x, 20) for x in range(18, 23)], VOID)
    return s


PLUM = ramp("1a0a1c", "3f1a40", "6a2f63", "974a86", "c47aad")
CLAY = ramp("1c0d08", "5a3220", "8c5538", "b97a52", "dca577")
SACK = ramp("1c1109", "57402a", "836542", "ab8a5e", "cdb083")
PALE = ramp("1b1a22", "57566a", "8f8da3", "c6c4d2", "f4f2f7")
MAW = hexc("2a0710")


def leech(suit, atk=False):
    s = Sprite(32, 40)
    t = SUITS[suit]
    # tail, coil, rising body
    s.limb(24, 35, 29.4, 30, 5, 1.6, PLUM)
    s.ell(16, 34.4, 10, 4.2, PLUM)
    s.limb(12, 32, 15.4, 23, 12, 12, PLUM)
    # suit-colored saddle rings
    s.stamp(8, 30, ["tt........tt", ".tttt..tttt.", "...tttttt..."], {"t": t[3]})
    s.stamp(9, 30, ["l", ".ll"], {"l": t[4]})
    s.stamp(7, 35, ["tt..............tt", ".ttttt......ttttt.", "......tttttt......"], {"t": t[3]})
    # sucker mouth
    if atk:  # rears up and gapes
        s.limb(15.4, 24, 16, 15, 11, 12, PLUM)
        s.ell(16, 13.4, 9.6, 8.8, PLUM, lo=0.15)
        s.ell(16, 13.8, 7.2, 6.6, ramp("3f1a40", "2a0710", "4d101c", "4d101c"))
        for i in range(12):
            a = math.tau * i / 12
            s.px([(round(16 + 6 * math.cos(a)), round(13.8 + 5.4 * math.sin(a)))], "f4e3bd")
            if i % 2:
                s.px([(round(16 + 3.8 * math.cos(a)), round(13.8 + 3.4 * math.sin(a)))], "f4e3bd")
        s.ell(16, 14, 1.8, 2, t, edge=False)
        s.px([(9, 6), (23, 6)], t[5])
        return s
    s.ell(16, 20.4, 8, 7, PLUM, lo=0.15)
    s.ell(16, 20.8, 5.6, 4.8, ramp("3f1a40", "2a0710", "4d101c", "4d101c"), edge=True)
    s.stamp(11, 16, [
        "...w.w.w...",
        "..w.....w..",
        ".w.......w.",
        "...........",
        "w.........w",
        "...........",
        ".w.......w.",
        "..w.....w..",
        "...w.w.w...",
    ], {"w": hexc("f4e3bd")})
    s.ell(16, 21, 1.6, 1.8, t, edge=False)
    # eye stalk dots
    s.px([(10, 14), (22, 14)], t[5])
    s.px([(9, 14), (23, 14), (10, 13), (22, 13)], PLUM[0])
    return s


def goblin(suit, atk=False):
    s = Sprite(38, 40)
    t = SUITS[suit]
    # loot sack over the shoulder
    s.ell(27.6, 22, 6.6, 7, SACK)
    s.poly([(20.6, 26), (22.4, 24), (25, 27.4), (23.4, 28.4)], SACK, hi=0.7)
    s.px([(28, 20), (29, 21), (30, 22), (27, 25), (28, 26)], SACK[1])
    s.px([(24, 26), (25, 25), (25, 27)], t[3])
    # legs
    for x0, x1 in ((14, 12.4), (18.6, 20.2)):
        s.limb(x0, 32, x1, 36, 3, 2.6, CLAY)
        s.ell(x1 - 0.2, 37.6, 2.8, 1.2, LEATHER)
    # tunic
    s.poly([(12, 25), (20.6, 25), (21.8, 33.6), (18.4, 32.6), (16.3, 34.4), (14, 32.6), (10.8, 33.6)], LEATHER, hi=0.3)
    s.poly([(11.2, 29.4), (21.4, 29.4), (21.6, 30.8), (11, 30.8)], t)
    # arms: one grips the sack, one a dagger
    s.limb(20.6, 26.6, 23.6, 27.4, 3, 3, CLAY)
    if atk:
        s.poly([(3, 6.6), (4.8, 3.6), (6.4, 6.6), (6.2, 13), (3.4, 13)], STEEL, peak=0.15)
        s.px([(x, 13) for x in range(2, 8)], BRASS[2])
        s.limb(12, 26.8, 6.4, 23, 3, 2.6, CLAY)
        s.limb(6.4, 23, 5, 17, 2.6, 2.4, CLAY)
        s.ell(5, 15, 1.9, 1.8, CLAY)
    else:
        s.poly([(4.2, 21.6), (5.8, 19.4), (7.2, 21.6), (7, 28), (4.6, 28)], STEEL, peak=0.15)
        s.px([(x, 28) for x in range(3, 9)], BRASS[2])
        s.limb(12, 26.8, 8.4, 30, 3, 2.6, CLAY)
        s.ell(6.6, 30, 1.9, 1.8, CLAY)
    # ears
    s.poly([(11.4, 17), (1.6, 12.6), (4.4, 17.4), (10.6, 22)], CLAY, peak=0.6)
    s.poly([(21.6, 17), (31.4, 12.6), (28.6, 17.4), (22.4, 22)], CLAY, peak=0.2)
    s.px([(5, 15), (6, 16), (7, 17), (8, 17), (9, 18)], CLAY[1])
    s.px([(28, 15), (27, 16), (26, 17), (25, 17), (24, 18)], CLAY[1])
    # head
    s.ell(16.5, 19, 7, 6, CLAY, lo=0.1)
    # bandana in the suit color, knotted at the side
    s.poly([(24, 15.4), (28.4, 12.4), (29, 14.6), (25.4, 16.4)], t, hi=0.7)
    s.poly([(24, 16), (28, 17.4), (26.6, 19.4), (23.6, 17)], t, hi=0.6)
    s.poly([(9.4, 16.8), (10.4, 13.6), (13, 11.6), (20, 11.6), (22.6, 13.6), (23.6, 16.8), (20, 15.4), (13, 15.4)], t, vert=0.1)
    s.px([(12, 14), (13, 13), (17, 13), (20, 14)], t[1])
    # face
    s.stamp(11, 17, [
        ".vv.....vv.",
        "vyyv...vyyv",
        ".vyv...vyv.",
    ], {"v": CLAY[0], "y": hexc("f4e3bd")})
    s.px([(13, 18), (20, 18)], t[3])
    s.ell(16.5, 19.8, 1.5, 1.9, CLAY, edge=False, lo=0.55)
    s.px([(15, 21), (18, 21)], CLAY[1])
    s.stamp(11, 22, ["v.........v", "vwwvwvwvwwv", ".vvvvvvvvv."], {"v": CLAY[0], "w": hexc("f4e3bd")})
    return s


def phantom(suit, atk=False):
    s = Sprite(38, 44)
    t, p = SUITS[suit], PALE
    # trailing shroud, thinning into wisps; never touches the floor
    s.poly([(12, 14), (26, 14), (28, 26), (27.4, 33), (30.4, 39.4), (25, 36.4), (22.4, 41.4), (19.4, 36.6),
            (15, 42), (13.6, 36), (8.4, 38.6), (10.6, 32), (10, 26)], p, peak=0.34, fall=0.85, vert=0.25)
    for x0, x1, y0 in ((15, 13, 27), (19, 19, 25), (23, 25, 27)):
        s.px([(round(x0 + (x1 - x0) * i / 8), y0 + i) for i in range(9)], p[2])
    # suit color bleeding up the hem
    for y in range(33, 42):
        for x in range(s.w):
            if s.a[y, x, 3] and tuple(s.a[y, x, :3]) != p[0] and (y >= 36 or (x + y) % 2 == 0):
                s.px([(x, y)], t[4] if y < 37 else t[3])
    # sleeves + claws reaching out, or thrown up over the hood
    if atk:
        for cx, d in ((4.6, -1), (33.4, 1)):
            for i in (-1, 0, 1):
                s.limb(cx + i * 1.6, 7, cx + i * 2.4 + d * 0.4, 2 + abs(i), 1.2, 1, p, hi=0.8)
        s.poly([(13, 16), (9, 17), (1.8, 7), (6, 5.4), (8.4, 7.4), (13.6, 24)], p, peak=0.5, fall=0.6)
        s.poly([(25, 16), (29, 17), (36.2, 7), (32, 5.4), (29.6, 7.4), (24.4, 24)], p, peak=0.2, fall=0.9)
    else:
        for cx, d in ((4.6, -1), (33.4, 1)):
            for i in (-1, 0, 1):
                s.limb(cx + i * 1.6, 25.4, cx + i * 2.2 + d * 0.6, 30.6 - abs(i), 1.2, 1, p, hi=0.6)
        s.poly([(13, 16), (8, 18), (1.6, 26), (5, 25.6), (8, 28.4), (13, 24)], p, peak=0.5, fall=0.6)
        s.poly([(25, 16), (30, 18), (36.4, 26), (33, 25.6), (30, 28.4), (25, 24)], p, peak=0.2, fall=0.9)
    # hood
    s.poly([(19, 1.4), (25, 4.6), (27.4, 11), (26, 18.6), (19, 21.4), (12, 18.6), (10.6, 11), (13, 4.6)], p, fall=0.8, lo=0.1)
    s.poly([(19, 5.4), (23, 7.6), (24, 12), (22.8, 17), (19, 19), (15.2, 17), (14, 12), (15, 7.6)], ramp("57566a", "0d0c14", "0d0c14"), fall=0.1)
    # eyes and a stretched mouth
    s.stamp(15, 10, ["tt....tt", "ltt..ttl", ".tt..tt."], {"t": t[3], "l": t[5]})
    s.stamp(18, 15, ["tt", "tt", "tt"], {"t": t[2]})
    if atk:
        s.stamp(17, 14, ["tttt", "tttt", "tttt", ".tt."], {"t": t[2]})
    return s


def giant_lich(trim, atk=False):
    """Boss: the elite of Spades redrawn huge. trim = the lower monster card's suit."""
    s = Sprite(62, 59, oy=-3)
    b, c, a = BONE_S, CLOTH_S, ARMOR_S
    t, g = SUITS[trim], SUITS["S"]
    # staff
    s.limb(52, 19, 52, 60, 2.4, 2.4, LEATHER)
    spade_head(s, 52, 4, 6.6, g)
    # robe
    s.poly([(19, 27), (39, 27), (43, 40), (49, 58), (45, 56), (42, 60.4), (37.4, 57), (33.6, 60.4), (29, 57.4),
            (24.4, 60.4), (20.6, 57), (16, 60.4), (13, 56), (9, 58), (15, 40)], c, peak=0.34, fall=0.95)
    for x0, x1 in ((20, 15), (23, 20), (35, 38), (38, 43)):
        s.px([(round(x0 + (x1 - x0) * i / 15), 42 + i) for i in range(16)], c[1])
        s.px([(round(x0 + (x1 - x0) * i / 15) - 1, 42 + i) for i in range(15)], c[4])
    # open ribcage
    s.poly([(21.6, 27), (36.4, 27), (34.6, 41), (23.4, 41)], ramp("0b0f1f", "0b0f1f", "10162b"), fall=0.2)
    for y, w in ((30, 6), (33, 6), (36, 5), (39, 4)):
        s.limb(29 - w, y - 1, 28, y, 1.5, 1.5, b, edge=False)
        s.limb(30, y, 29 + w, y - 1, 1.5, 1.5, b, edge=False, hi=0.8)
    s.limb(29, 28, 29, 41, 1.6, 1.6, b, edge=False)
    s.ell(29, 34.4, 2.4, 2.6, t)
    # belt + loincloth in the trim color
    s.poly([(17.4, 42), (40.6, 42), (41.4, 45), (16.6, 45)], a, lo=0.25)
    s.poly([(23.6, 45.6), (34.4, 45.6), (35, 57.6), (32, 55.6), (29, 59.4), (26, 55.6), (23, 57.6)], t, peak=0.3, fall=0.7, hi=0.8)
    pip(s, trim, 27, 48, t[5])
    s.ell(29, 43.6, 2.6, 2.4, b)
    s.px([(28, 43), (30, 43)], VOID)
    # sleeves + hands
    s.poly([(38, 28), (44, 29), (52.6, 36), (49.4, 45), (44, 42.6), (39, 37)], c, lo=0.15)
    s.limb(49, 36, 51, 34, 4, 4.6, b)
    s.px([(50, 33), (52, 33), (50, 35), (52, 35)], b[1])
    s.poly([(20, 28), (14, 29), (4, 29), (4.6, 39), (11, 41.4), (18.6, 37)], c, lo=0.2)
    s.limb(6.6, 31, 6, 26, 3.6, 4.4, b)
    for x, y in ((2.6, 19.4), (5.6, 17.4), (8.6, 18.6)):
        s.limb(5.8 + (x - 5.6) * 0.5, 24, x, y, 1.6, 1.2, b)
    s.limb(9.4, 26, 11.6, 23, 1.6, 1.2, b)
    # collar
    s.poly([(17, 31), (12.6, 14), (20, 21), (38, 21), (45.4, 14), (41, 31), (34, 29), (29, 31), (24, 29)], a, peak=0.2, fall=0.8)
    # spiked pauldrons in the trim color
    for cx, d in ((15.4, -1), (42.6, 1)):
        s.poly([(cx + d * 1, 27), (cx + d * 9, 18.4), (cx + d * 6.4, 29)], b, peak=0.4)
        s.ell(cx, 28.4, 6, 4.8, t)
        s.px([(round(cx) + i, 30) for i in range(-5, 6)], t[1])
        s.px([(round(cx) + i, 32) for i in (-3, 0, 3)], IRON[5])
    # skull
    s.poly([(23.4, 21), (34.6, 21), (33.4, 28.6), (24.6, 28.6)], b, fall=0.6)
    s.ell(29, 16.4, 8.6, 7.2, b, lo=0.12)
    s.stamp(22, 14, [
        ".vvvv.....vvvv.",
        "vvvvvv...vvvvvv",
        "vvtlvv...vvtlvv",
        "vvttvv.v.vvttvv",
        ".vvvv..v..vvvv.",
        "......vvv......",
    ], {"v": VOID, "t": t[3], "l": t[5]})
    s.px([(x, 22) for x in range(24, 35)], b[1])
    s.px([(x, y) for x in (25, 27, 29, 31, 33) for y in (23, 24, 26, 27)], VOID)
    s.px([(x, 25) for x in range(25, 34)], VOID)
    # crown
    s.poly([(19.6, 11.4), (17.8, 5), (22.6, 8), (24.6, 4), (29, 7), (33.4, 4), (35.4, 8), (40.2, 5), (38.4, 11.4)],
           IRON, lo=0.15)
    s.px([(x, 11) for x in range(21, 38)], IRON[2])
    s.ell(29, 9, 1.7, 1.7, t)
    s.px([(23, 10), (24, 10), (34, 10), (35, 10)], t[4])
    if atk:
        s.ell(5.6, 14.6, 5, 5, g, lo=0.3)
        s.ell(5.6, 14.6, 2, 2, ramp("dcebfb", "ffffff"), edge=False)
        s.px([(x, y) for x in range(26, 33) for y in (25, 26)], VOID)
    return s


# ---- the player's side, seen from behind ----

GLOW = ramp("ffb44d", "ffd28a", "ffe9bd", "fff6e0", "ffffff")
HERO_POSES = ("idle", "breath", "run1", "run2", "windup", "strike", "hurt", "kneel", "down", "victory")


def crusader(pose="idle", glow=False):
    """glow draws only the sword, white hot, to lay over the same pose while it charges."""
    s = Sprite(66, 62, oy=22, ox=15)
    steel, brass = (GLOW, GLOW) if glow else (STEEL, BRASS)
    if pose == "down":
        blade(s, 31, 37, 84, 21, steel, brass)
        if glow:
            return s
        s.ell(10, 36.6, 3, 2.2, IRON)
        s.ell(13, 37, 3, 2.2, IRON)
        s.poly([(11, 33), (17, 29.6), (25, 30), (29, 33), (30, 38.4), (9, 38.4)], MAROON, peak=0.3, vert=0.3)
        for x in (15, 20, 25):
            s.px([(x, y) for y in range(33, 38)], MAROON[1])
        s.ell(28, 34, 3.4, 3, IRON)
        s.poly([(27, 38.4), (26.6, 31), (31, 28), (36.6, 30), (37.4, 38.4)], IRON, peak=0.3)
        s.px([(x, 36) for x in range(28, 37)], BRASS[2])
        return s
    dy = {"breath": 1, "run1": -1, "run2": 0, "windup": 1, "strike": -2, "hurt": 1, "kneel": 7}.get(pose, 0)
    lean = {"run1": 0.6, "run2": -0.6, "strike": -1.4, "hurt": 1.6, "windup": 1}.get(pose, 0)
    # sword grip: x, y, angle
    grip = {"windup": (31, 8, 38), "strike": (22, 3.6, -14), "hurt": (32, 27, 118), "kneel": (30, 24, 180),
            "victory": (26, 1.6, 0), "run1": (30, 23, 16), "run2": (30, 25, 10)}.get(pose, (30, 24 + dy, 0))
    gx, gy, ang = grip
    if glow:
        blade(s, gx, gy, ang, 21, steel, brass)
        return s
    # boots
    feet = {"run1": ((14, 34), (21, 38)), "run2": ((14, 38), (21, 34)), "strike": ((13, 37), (22.4, 35.6)),
            "hurt": ((11.6, 37), (20, 37)), "kneel": ((12, 37.4), (23, 37.4))}.get(pose, ((14, 37), (21, 37)))
    for x, y in feet:
        s.limb(x, 32, x, y - 1, 4, 3.6, IRON)
        s.ell(x, y, 2.6, 2, IRON)
    s.oy += dy
    s.yy -= dy
    gy -= dy
    # shield, slung on the left arm, seen edge-on from behind
    s.poly([(4 + lean, 19), (9 + lean, 18), (10, 28), (7, 33), (4, 28)], LEATHER)
    s.px([(5, y) for y in range(20, 28)], BRASS[3])
    behind = pose in ("windup", "strike", "victory")
    if behind:
        blade(s, gx, gy, ang, 21)
        s.limb(24.6 + lean, 18, gx, gy + 2, 5, 3.6, IRON)
        s.ell(gx, gy + 0.4, 2, 1.8, IRON)
    else:
        blade(s, gx, gy, ang, 21)
        s.limb(25 + lean, 19, gx - 1.4, gy, 5, 4, IRON)
        s.ell(gx, gy + 0.6, 2, 1.8, IRON)
    s.limb(11 + lean, 19, 8.6, 25, 5, 4, IRON)
    # cape
    hem = {"run1": -2, "run2": 2, "strike": -3, "hurt": 3}.get(pose, 0)
    low = 32 if pose == "kneel" else 35
    s.poly([(11.5 + lean, 15), (23.5 + lean, 15), (25.4, 24), (27.2 + hem, low), (24 + hem, low - 1), (21.4 + hem, low + 1),
            (17.5 + hem, low - 0.4), (13.6 + hem, low + 1), (11 + hem, low - 1), (7.8 + hem, low), (9.6, 24)],
           MAROON, peak=0.34, fall=1.0, vert=0.12)
    for x0, x1, y0 in ((12, 10, 21), (23, 25, 21), (15, 14, 28), (20, 21, 28)):
        n = low - y0
        s.px([(round(x0 + (x1 + hem - x0) * i / n), y0 + i) for i in range(n - 1)], MAROON[1])
    cross(s, 14 + round(lean / 2), 21, BRASS[3], BRASS[2])
    # shoulders
    s.ell(10.6 + lean, 17, 3.6, 3, IRON)
    s.ell(24.4 + lean, 17, 3.6, 3, IRON)
    s.px([(round(x + lean), 15) for x in (9, 10, 23, 24)], IRON[5])
    # great helm, seen from behind
    h = round(lean * 1.2)
    s.poly([(12.4 + h, 4), (22.6 + h, 4), (23.4 + h, 9), (22.6 + h, 15.4), (12.4 + h, 15.4), (11.6 + h, 9)], IRON, peak=0.3, fall=0.9)
    s.poly([(13 + h, 3), (22 + h, 3), (22.4 + h, 4.4), (12.6 + h, 4.4)], IRON, lo=0.6, edge=False)
    s.px([(17 + h, y) for y in range(5, 13)], IRON[2])
    s.px([(18 + h, y) for y in range(5, 13)], IRON[4])
    s.px([(x + h, 13) for x in range(12, 24)], BRASS[2])
    s.px([(x + h, 13) for x in range(13, 18)], BRASS[3])
    s.px([(x + h, 14) for x in range(13, 23)], IRON[1])
    s.px([(x + h, y) for x, y in ((14, 11), (21, 11), (14, 6), (21, 6))], IRON[1])
    return s


HOLY = ramp("1b2740", "7f93b8", "b7c6de", "e6eef8", "ffffff")
HOLY_CLOTH = ramp("141d2e", "2f4468", "46659a", "6f93c8", "9fc0e8")


def angel(pose="hover1"):
    """The Guardian: winged knight, back to us, sword of light."""
    s = Sprite(58, 54, oy=8)
    up = {"hover1": 0, "hover2": 5, "strike": -4}[pose]
    c = 29
    # three rows of feathers per wing, longest at the top
    for row, (reach, drop) in enumerate(((26, 12), (22, 20), (16, 26))):
        tip = up * (1 - row * 0.25)
        both(s, c, [(c - 4, 15 + row * 3), (c - 12, 7 + row * 5 + tip * 0.6), (c - reach, 6 + row * 7 + tip),
                    (c - reach + 1, 13 + row * 6 + tip), (c - reach + 5, 14 + row * 6 + tip),
                    (c - reach + 6, 18 + row * 5 + tip * 0.8), (c - reach + 11, 18 + row * 5 + tip * 0.7),
                    (c - 5, drop + 6)], HOLY, peak=0.4, fall=0.7, vert=0.2)
    for sgn in (-1, 1):
        for i in range(4):
            x = c + sgn * (9 + i * 4)
            s.px([(x, round(14 + i * 0.4 + up * i * 0.22) + j) for j in range(4)], HOLY[2])
    # legs + skirt
    for x in (c - 3, c + 3):
        s.limb(x, 34, x, 40, 3.4, 2.6, IRON)
        s.ell(x, 42, 2, 2, IRON)
    s.poly([(c - 5, 16), (c + 5, 16), (c + 6.4, 28), (c + 8, 37), (c + 3, 35.6), (c, 38.4), (c - 3, 35.6), (c - 8, 37),
            (c - 6.4, 28)], HOLY_CLOTH, peak=0.32, vert=0.1)
    s.px([(c - 3, y) for y in range(28, 35)], HOLY_CLOTH[1])
    s.px([(c + 3, y) for y in range(28, 35)], HOLY_CLOTH[1])
    s.poly([(c - 6, 27), (c + 6, 27), (c + 6, 28.4), (c - 6, 28.4)], BRASS)
    s.stamp(c - 2, 19, ["..c..", "..c..", "ccccc", "..c..", "..c..", "..c.."], {"c": BRASS[4]})
    # sword of light
    light = ramp("46659a", "9fc0e8", "dcebfb", "ffffff", "ffffff")
    if pose == "strike":
        blade(s, c + 7, 6, 8, 14, light)
        s.limb(c + 6, 18, c + 7, 8, 4, 3.2, IRON)
    else:
        blade(s, c + 10, 26 + up * 0.2, 24, 20, light)
        s.limb(c + 6, 18, c + 9.4, 26 + up * 0.2, 4, 3.2, IRON)
    s.limb(c - 6, 18, c - 9, 26, 4, 3.2, IRON)
    s.ell(c - 6, 17.6, 3, 2.6, IRON)
    s.ell(c + 6, 17.6, 3, 2.6, IRON)
    # helm + halo
    s.poly([(c - 4, 6), (c + 4, 6), (c + 5, 10), (c + 4, 15.4), (c - 4, 15.4), (c - 5, 10)], IRON, lo=0.35)
    s.px([(c, y) for y in range(6, 15)], BRASS[3])
    ring = [(c + round(8 * math.cos(math.tau * i / 40)), 1 + round(2 * math.sin(math.tau * i / 40))) for i in range(40)]
    s.px(ring, BRASS[4])
    return s


# ---- Hearts: bat, werewolf, vampire ----

FUR_H = ramp("1f0606", "3f120e", "7d2a20", "ab4230", "cf6a4a")
MUZZLE_H = ramp("1f0606", "ab4230", "d07a58", "eba482")
CLOTH_H = ramp("16040a", "2a0a12", "4e131d", "741f27", "a23a34")
NIGHT = ramp("0d0508", "170b12", "281620", "3c2430", "5a3a48")
SKIN_H = ramp("2a0a0c", "a87a78", "dcb6aa", "f6e0d4")


def bat(atk=False, flap=False):
    s = Sprite(42, 36)
    t, c = SUITS["H"], 20.5
    if flap:
        wing = [(16, 18), (9, 15), (1.6, 20), (1, 29), (5, 25.4), (8, 29), (11.6, 24.4), (15.6, 25)]
        bones = [((9, 15), (5, 25)), ((10, 16), (11, 24))]
    elif atk:
        wing = [(16, 17), (11, 5), (4, 1.4), (1, 7), (0.6, 14), (4.6, 12), (6, 18), (10.6, 16), (13, 22)]
        bones = [((11, 5), (4, 12)), ((11, 6), (10, 16))]
    else:
        wing = [(16, 17), (10.4, 7), (3, 6), (0.8, 16), (4.6, 14), (7, 20), (11, 17.6), (14.4, 23)]
        bones = [((10, 7), (4, 14)), ((11, 8), (11, 17))]
    both(s, c, wing, CLOTH_H, peak=0.6, fall=0.6)
    for (x0, y0), (x1, y1) in bones:
        pts = [(round(x0 + (x1 - x0) * i / 9), round(y0 + (y1 - y0) * i / 9)) for i in range(10)]
        s.px(pts, FUR_H[3])
        s.px([(41 - x, y) for x, y in pts], FUR_H[3])
    # feet, ears, body
    for x in (17, 24):
        s.px([(x - 1, 28), (x - 1, 29), (x + 1, 28), (x + 1, 29)], t[1])
    both(s, c, [(15, 15), (13.4, 5.6), (19, 11.4)], FUR_H, peak=0.6)
    s.px([(15, 9), (15, 10), (16, 11), (26, 9), (26, 10), (25, 11)], t[4])
    s.ell(c, 19, 7, 8, FUR_H, lo=0.1)
    s.ell(c, 23.6, 4, 3.4, FUR_H, edge=False, lo=0.5)
    s.stamp(15, 14, ["vvv.....vvv.", "vyyv...vyyv.", ".vyv...vyv..", "..v.....v..."], {"v": t[0], "y": hexc("ffe3a0")})
    s.px([(20, 18), (21, 18)], t[0])
    if atk:
        s.poly([(16.6, 20), (24.4, 20), (23, 26), (18, 26)], ramp("1f0606", "4d101c", "5a1512"), fall=0.2)
        s.px([(17, 20), (17, 21), (17, 22), (24, 20), (24, 21), (24, 22), (19, 25), (22, 25)], "fff6e0")
    else:
        s.px([(x, 20) for x in range(17, 25)], t[0])
        s.px([(18, 21), (18, 22), (23, 21), (23, 22)], "fff6e0")
    return s


def wolf_head(s, x, y, f, eye, atk):
    """Front-on wolf: ears, brow, long muzzle. (x, y) is the center of the skull."""
    both(s, x, [(x - 7, y - 2), (x - 7.6, y - 11), (x - 2, y - 5)], f, peak=0.6)
    s.px([(round(x - 6), round(y) - 6), (round(x - 6), round(y) - 5), (round(x + 6), round(y) - 6), (round(x + 6), round(y) - 5)], f[1])
    s.ell(x, y, 7.6, 6.2, f, lo=0.1)
    both(s, x, [(x - 7, y + 1), (x - 9, y + 5), (x - 4, y + 5)], f)  # cheek ruff
    ix, iy = round(x), round(y)
    if atk:
        s.poly([(x - 3.6, y + 3), (x + 3.6, y + 3), (x + 3, y + 11), (x - 3, y + 11)], ramp("1f0606", "4d101c", "5a1512"), fall=0.2)
        s.px([(ix - 3, iy + 5), (ix - 3, iy + 6), (ix + 3, iy + 5), (ix + 3, iy + 6), (ix - 2, iy + 10), (ix + 2, iy + 10)], "fff6e0")
        s.poly([(x - 3.6, y + 0.6), (x + 3.6, y + 0.6), (x + 3.2, y + 4), (x - 3.2, y + 4)], MUZZLE_H)
    else:
        s.poly([(x - 3.6, y + 0.6), (x + 3.6, y + 0.6), (x + 3, y + 7), (x - 3, y + 7)], MUZZLE_H)
        s.px([(ix + i, iy + 5) for i in range(-2, 3)], f[0])
        s.px([(ix - 2, iy + 6), (ix + 2, iy + 6)], "fff6e0")
    s.px([(ix - 1, iy + 2), (ix, iy + 2), (ix + 1, iy + 2), (ix, iy + 3)], f[0])
    for d in (-1, 1):
        s.px([(ix + d * 5, iy - 2), (ix + d * 4, iy - 1), (ix + d * 3, iy - 1), (ix + d * 2, iy)], f[0])
        s.px([(ix + d * 4, iy), (ix + d * 3, iy)], eye)


def werewolf(atk=False):
    s = Sprite(42, 46)
    f, c = FUR_H, 20.5
    for d in (-1, 1):
        s.limb(c + d * 5, 32, c + d * 7.4, 37, 6, 4.2, f)
        s.limb(c + d * 7.4, 37, c + d * 6, 42, 3.6, 3, f)
        s.ell(c + d * 6.6, 43.4, 3.6, 1.7, f)
        s.px([(round(c + d * 6.6) + i, 44) for i in (-2, 0, 2)], "fff6e0")
    s.poly([(12.6, 29), (28.4, 29), (30, 36), (26.6, 38), (24.4, 35.6), (20.5, 34), (16.6, 35.6), (14, 38), (11, 36)], CLOTH_H, lo=0.1)
    # arms
    def arm(d, up):
        if up:
            pts = ((c + d * 10, 20), (c + d * 15.4, 16), (c + d * 15.6, 8.6))
        else:
            pts = ((c + d * 10, 20), (c + d * 14.6, 27), (c + d * 13.6, 33))
        s.limb(*pts[0], *pts[1], 6, 4.8, f)
        s.limb(*pts[1], *pts[2], 4.6, 4.8, f)
        x, y = round(pts[2][0]), round(pts[2][1])
        s.px([(x + i, y + (-4 if up else 3) + j * (-1 if up else 1)) for i in (-2, 0, 2) for j in (0, 1)], "fff6e0")
    arm(-1, False)
    arm(1, atk)
    s.poly([(9.6, 18), (31.4, 18), (28.6, 31), (12.4, 31)], f, fall=0.8)
    s.poly([(16, 21), (25, 21), (23.4, 26), (20.5, 30), (17.6, 26)], MUZZLE_H, edge=False)
    s.px([(18, 24), (20, 26), (22, 24)], f[3])
    s.ell(9.8, 19.4, 4.4, 4, f)
    s.ell(31.2, 19.4, 4.4, 4, f)
    wolf_head(s, c, 12, f, hexc("ffe3a0"), atk)
    return s


def vampire(atk=False):
    s = Sprite(44, 47)
    t, c = SUITS["H"], 21.5
    if atk:  # cape thrown wide like wings
        s.poly([(14, 18), (29, 18), (35, 12), (42.6, 9), (41, 22), (37, 27), (37.6, 36), (31, 40), (27, 45), (21.5, 42),
                (16, 45), (12, 40), (5.4, 36), (6, 27), (2, 22), (0.4, 9), (8, 12)], NIGHT, peak=0.3)
        both(s, c, [(14, 20), (8, 15), (3, 12.6), (4, 21), (8.6, 26), (8.4, 34), (13, 37), (16, 30)], t, edge=False, lo=0.0, hi=0.6)
    else:
        s.poly([(13, 18), (30, 18), (33.4, 28), (37.6, 42), (34, 41), (31, 45), (26, 42.6), (21.5, 45.6), (17, 42.6),
                (12, 45), (9, 41), (5.4, 42), (9.6, 28)], NIGHT, peak=0.34)
        both(s, c, [(15, 21), (12, 28), (9.4, 39), (12.6, 41.6), (16.6, 40)], t, edge=False, hi=0.6)
    # suit, vest, cravat
    for x in (18.6, 24.4):
        s.limb(x, 33, x, 42, 4.4, 3.6, NIGHT)
        s.ell(x, 44, 3, 1.5, NIGHT)
    s.poly([(15.4, 19), (27.6, 19), (26.6, 34), (16.4, 34)], NIGHT, lo=0.2)
    s.poly([(18.4, 20), (24.6, 20), (24, 31), (21.5, 33.6), (19, 31)], t, fall=0.7)
    s.px([(21, y) for y in (27, 29, 31)], t[5])
    s.stamp(19, 20, ["wwwwww", ".wwww.", "..ww..", ".wwww.", "..ww.."], {"w": hexc("f4e3bd")})
    s.px([(21, 23), (22, 23)], t[3])
    # arms
    if atk:
        for d in (-1, 1):
            s.limb(c + d * 7, 21, c + d * 13, 17, 4.6, 3.8, NIGHT)
            s.limb(c + d * 14, 16, c + d * 15, 13, 3, 3, SKIN_H)
            s.px([(round(c + d * 15) + i, 10 - abs(i)) for i in (-2, 0, 2)] + [(round(c + d * 15) + i, 11) for i in (-2, 0, 2)], SKIN_H[2])
    else:
        s.limb(14.4, 22, 11.4, 29, 4.6, 4, NIGHT)
        s.limb(11.4, 30, 14, 32, 3, 3, SKIN_H)
        s.limb(28.6, 22, 32.6, 26, 4.6, 4, NIGHT)
        s.limb(33, 25, 34, 21, 3, 3, SKIN_H)
        # goblet
        s.poly([(31.6, 14), (37.4, 14), (36.4, 18.4), (32.6, 18.4)], IRON, lo=0.3)
        s.px([(x, 14) for x in range(32, 38)], t[3])
        s.px([(34, 19), (35, 19)], IRON[4])
    # high collar lined in red
    s.poly([(13, 21), (8.6, 7.6), (15, 14), (28, 14), (34.4, 7.6), (30, 21), (21.5, 24)], NIGHT, peak=0.2)
    both(s, c, [(14, 19), (10.6, 11), (15.6, 16), (17, 20.6)], t, edge=False, hi=0.75)
    # face
    both(s, c, [(15.6, 13), (12, 9), (16, 8.6)], SKIN_H)
    s.poly([(15.6, 6), (27.4, 6), (27.6, 13), (25, 18), (21.5, 20), (18, 18), (15.4, 13)], SKIN_H, fall=0.7, lo=0.15)
    s.poly([(14.8, 10.4), (14.8, 5), (18, 2.4), (25, 2.4), (28.2, 5), (28.2, 10.4), (25.6, 6.8), (21.5, 9.6), (17.4, 6.8)], NIGHT, vert=0.1)
    for d in (-1, 1):
        x = 21 if d < 0 else 22
        s.px([(x + d * 4, 10), (x + d * 3, 10), (x + d * 2, 11)], NIGHT[1])
        s.px([(x + d * 3, 12), (x + d * 2, 12)], t[3])
        s.px([(x + d * 4, 12)], NIGHT[1])
    s.px([(21, 14), (22, 14)], SKIN_H[1])
    s.px([(x, 16) for x in range(19, 25)], t[1])
    s.px([(19, 17), (24, 17)], "ffffff")
    if atk:
        s.px([(x, 17) for x in range(20, 24)] + [(x, 18) for x in range(20, 24)], t[1])
        s.px([(19, 18), (24, 18)], "ffffff")
    return s


# ---- Diamonds: imp, gargoyle, golem ----

SKIN_D = ramp("241203", "6d3a08", "b8701a", "e8a02e", "ffcf6a")
ROCK_D = ramp("241203", "5a3a12", "94682a", "c79440", "ecc670")
CLOTH_D = ramp("241203", "4a2a08", "74440f", "9c6418", "c98a30")
HORN = ramp("241203", "8a7a5c", "cdb892", "f4e3bd")


def imp(atk=False):
    s = Sprite(38, 40)
    k, t, c = SKIN_D, SUITS["D"], 17.5
    # tail with a diamond tip
    s.limb(22, 33, 28.6, 34.6, 2, 1.6, k)
    s.limb(28.6, 34.6, 31, 30, 1.6, 1.4, k)
    s.poly([(31.4, 24.4), (34, 27.6), (31.4, 30.8), (28.8, 27.6)], t)
    # stub wings
    both(s, c, [(12, 24), (4, 17), (3.4, 24), (6, 23.6), (7, 27.6), (12, 28)], CLOTH_D, peak=0.6)
    for d in (-1, 1):
        s.limb(c + d * 3, 32, c + d * 4.4, 36, 3.2, 2.4, k)
        s.ell(c + d * 5, 37.8, 2.6, 1.2, k)
    s.ell(c, 28.6, 5.6, 5.4, k)
    s.ell(c, 29.6, 3.2, 3.6, k, edge=False, lo=0.5)
    # trident
    tx, ty, ang = (5.4, 13, 0) if atk else (28, 20, 0)
    if atk:
        s.limb(tx, 30, tx, 6, 1.4, 1.4, LEATHER)
        s.limb(12.6, 26, 7, 22, 2.8, 2.4, k)
        s.ell(tx, 20, 1.8, 1.8, k)
        fx, fy = tx, 6
        s.limb(22.4, 26, 26.4, 29, 2.8, 2.4, k)
    else:
        s.limb(tx, 37, tx, 15, 1.4, 1.4, LEATHER)
        s.limb(22.4, 26, 27, 27, 2.8, 2.4, k)
        s.ell(tx, 27, 1.8, 1.8, k)
        fx, fy = tx, 15
        s.limb(12.6, 26, 9.4, 30, 2.8, 2.4, k)
    s.poly([(fx - 4, fy), (fx - 4, fy - 5), (fx - 2, fy - 2), (fx - 1, fy - 2), (fx, fy - 7), (fx + 1, fy - 2), (fx + 2, fy - 2),
            (fx + 4, fy - 5), (fx + 4, fy), (fx, fy + 1.4)], STEEL)
    # horns, ears, head
    both(s, c, [(13, 13), (8.6, 9.6), (9.4, 3.6), (12.4, 8.4), (16, 10.6)], HORN, peak=0.4)
    both(s, c, [(12, 17), (5, 14.6), (7, 19), (11.6, 21)], k, peak=0.6)
    s.ell(c, 17.4, 7.4, 6.4, k, lo=0.1)
    s.stamp(12, 14, ["vv.......vv", "vyyv...vyyv", ".vyv...vyv.", "..v.....v.."], {"v": k[0], "y": hexc("fff6e0")})
    s.px([(14, 16), (21, 16)], "a8231c")
    s.px([(17, 18), (18, 18)], k[1])
    if atk:
        s.poly([(13.6, 20), (21.4, 20), (19.6, 23.4), (15.4, 23.4)], ramp("241203", "4d101c", "5a1512"), fall=0.2)
        s.px([(14, 20), (16, 20), (19, 20), (21, 20)], "fff6e0")
    else:
        s.stamp(13, 20, ["v........v", ".vwvvvvwv."], {"v": k[0], "w": hexc("fff6e0")})
    return s


def gargoyle(atk=False):
    s = Sprite(48, 46)
    r, t, c = ROCK_D, SUITS["D"], 23.5
    # stone wings
    if atk:
        wing = [(17, 21), (9, 4), (2, 0.6), (0.6, 10), (1, 19), (5, 16), (7, 23), (11, 20), (13, 28)]
    else:
        wing = [(17, 21), (11, 6), (5, 3.6), (1, 13), (1.4, 24), (5, 20.6), (7, 28), (11, 24), (14, 30)]
    both(s, c, wing, CLOTH_D, peak=0.6, fall=0.6)
    (ax, ay), ends = wing[1], (wing[5], wing[7])
    for ex, ey in ends:
        pts = [(round(ax + 1 + (ex - ax) * i / 14), round(ay + 1 + (ey - ay) * i / 14)) for i in range(15)]
        s.px(pts, r[3])
        s.px([(47 - x, y) for x, y in pts], r[3])
    # tail, haunches, clawed feet
    s.limb(30, 38, 39, 40, 3, 1.6, r)
    s.limb(39, 40, 42, 35, 1.6, 1.2, r)
    for d in (-1, 1):
        s.ell(c + d * 6.4, 36.6, 5, 5, r)
        s.ell(c + d * 7, 43.2, 4, 1.8, r)
        s.px([(round(c + d * 7) + i, 44) for i in (-3, 0, 3)], HORN[3])
    # torso
    s.poly([(14.6, 20), (32.4, 20), (30.6, 34), (27, 38), (20, 38), (16.4, 34)], r, fall=0.85)
    s.px([(x, 27) for x in range(19, 29)] + [(x, 31) for x in range(20, 28)] + [(23, y) for y in range(22, 34)], r[2])
    s.px([(17, 23), (18, 24), (18, 25), (29, 32), (28, 33)], r[1])
    # arms: knuckles down, or claws up
    for d in (-1, 1):
        if atk:
            s.limb(c + d * 9, 22, c + d * 13.4, 18, 5, 4.4, r)
            s.limb(c + d * 13.4, 18, c + d * 11.6, 11, 4.2, 4.6, r)
            s.px([(round(c + d * 11.6) + i, 7 - j) for i in (-2, 0, 2) for j in (0, 1)], HORN[3])
        else:
            s.limb(c + d * 9, 22, c + d * 11.6, 29, 5, 4.4, r)
            s.limb(c + d * 11.6, 29, c + d * 9.6, 36, 4.2, 4.4, r)
            s.px([(round(c + d * 9.6) + i, 39) for i in (-2, 0, 2)], HORN[3])
        s.ell(c + d * 8.6, 21, 4, 3.4, r)
    # head: horns, brow, tusks, diamond set in the forehead
    both(s, c, [(19, 10), (13, 8), (11.4, 1), (15.6, 5), (21, 7)], HORN, peak=0.4)
    both(s, c, [(17.4, 14), (12, 12), (15, 17)], r)
    s.poly([(17.4, 8), (29.6, 8), (30.6, 14), (28, 20), (19, 20), (16.4, 14)], r, fall=0.8, lo=0.1)
    s.px([(x, 12) for x in range(18, 30)], r[1])
    s.px([(19, 13), (20, 13), (21, 13), (26, 13), (27, 13), (28, 13)], r[0])
    s.px([(20, 13), (27, 13)], hexc("fff6e0"))
    s.stamp(22, 8, [".tt.", "tltt", ".tt."], {"t": t[4], "l": t[5]})
    s.px([(22, 15), (25, 15)], r[0])
    s.px([(x, 17) for x in range(19, 29)], r[0])
    if atk:
        s.px([(x, 18) for x in range(20, 28)], "5a1512")
    s.px([(20, 16), (20, 15), (27, 16), (27, 15)], HORN[3])
    return s


def golem(atk=False):
    s = Sprite(48, 47)
    r, t, c = ROCK_D, SUITS["D"], 23.5
    # legs: stacked blocks
    for d in (-1, 1):
        x = c + d * 6.4
        s.poly([(x - 4, 32), (x + 4, 32), (x + 4, 39), (x - 4, 39)], r)
        s.poly([(x - 5, 40), (x + 5, 40), (x + 5.4, 45.4), (x - 5.4, 45.4)], r, lo=0.1)
        s.px([(round(x) - 2, 42), (round(x) - 1, 43), (round(x) + 2, 35)], r[1])
    # arms: boulders ending in fists
    for d in (-1, 1):
        if atk:
            s.ell(c + d * 16, 14.6, 4.4, 5.4, r)
            s.poly([(c + d * 16 - 5.4, 0.8), (c + d * 16 + 5.4, 0.8), (c + d * 16 + 5.4, 9), (c + d * 16 - 5.4, 9)], r, lo=0.1)
            s.px([(round(c + d * 16) + i, 7) for i in (-3, 0, 3)] + [(round(c + d * 16) + i, 8) for i in (-3, 0, 3)], r[1])
        else:
            s.ell(c + d * 16.4, 25.6, 4.4, 5, r)
            s.poly([(c + d * 17 - 5, 31), (c + d * 17 + 5, 31), (c + d * 17 + 5, 39.4), (c + d * 17 - 5, 39.4)], r, lo=0.1)
            s.px([(round(c + d * 17) + i, 38) for i in (-3, 0, 3)] + [(round(c + d * 17) + i, 37) for i in (-3, 0, 3)], r[1])
    # torso slab
    s.poly([(10, 14), (37, 14), (38.4, 24), (33, 33.6), (14, 33.6), (8.6, 24)], r, fall=0.8, lo=0.05)
    s.ell(10.6, 16.6, 5.4, 4.6, r)
    s.ell(36.4, 16.6, 5.4, 4.6, r)
    for pts in ([(13, 20), (14, 21), (14, 22), (15, 23), (13, 24)], [(33, 26), (32, 27), (32, 28), (31, 29)], [(29, 16), (30, 17), (30, 18)]):
        s.px(pts, t[4])
        s.px([(x + 1, y) for x, y in pts], r[1])
    # moss-free, diamond-hearted
    s.poly([(23.5, 16.4), (29.6, 23), (23.5, 30.4), (17.4, 23)], ramp("241203", "5a3408", "5a3408"), fall=0.1)
    s.poly([(23.5, 18), (28, 23), (23.5, 28.6), (19, 23)], t, peak=0.2)
    s.px([(22, 21), (21, 22), (23, 20)], "ffffff")
    # head sunk between the shoulders
    s.poly([(17.4, 5), (29.6, 5), (30.4, 9), (29.6, 14.4), (17.4, 14.4), (16.6, 9)], r, fall=0.75, lo=0.1)
    s.px([(x, 8) for x in range(18, 30)], r[1])
    s.px([(x, 9) for x in (18, 19, 20, 21, 22, 25, 26, 27, 28, 29)], r[0])
    s.px([(20, 9), (21, 9), (26, 9), (27, 9)], t[5])
    s.px([(x, 12) for x in range(20, 28)], r[0])
    if atk:
        s.px([(x, 13) for x in range(20, 28)], t[3])
    return s


# ---- Clubs: rat, orc, troll ----

SKIN_C = ramp("0e1708", "2c4218", "557830", "7da047", "a8c86a")
FUR_C = ramp("0f150a", "2f3a1e", "55663a", "788b52", "a0b276")
CLOTH_C = ramp("0e1708", "1a2a10", "2c4418", "416426", "648a3c")
PINK = ramp("241010", "7a4a48", "b07a72", "d8a69a")
WOOD = ramp("150c07", "3a2414", "5e3d24", "805736", "a87a50")


def club(s, x0, y0, x1, y1, w, studs=()):
    """A knotty cudgel from grip to head, topped with iron studs."""
    s.limb(x0, y0, x1, y1, w * 0.45, w, WOOD)
    for x, y in studs:
        s.px([(x, y)], IRON[5])
        s.px([(x + 1, y), (x, y + 1)], IRON[2])


def rat(atk=False):
    s = Sprite(38, 38)
    f, t, c = FUR_C, SUITS["C"], 17.5
    # tail
    s.limb(22, 34, 30, 35.4, 2.4, 2, PINK)
    s.limb(30, 35.4, 34.4, 30, 1.8, 1.2, PINK)
    for d in (-1, 1):
        s.ell(c + d * 5, 32, 3.6, 3.4, f)
        s.ell(c + d * 5.6, 35.8, 3, 1.3, PINK)
    s.ell(c, 28, 7.4, 7.4, f)
    s.ell(c, 29.4, 4.4, 5, f, edge=False, lo=0.5)
    # rag vest in the suit color
    s.poly([(11, 22.6), (24, 22.6), (25.4, 30), (21, 27.4), (17.5, 25.6), (14, 27.4), (9.6, 30)], t, vert=0.1, hi=0.85)
    # arms + club
    if atk:
        club(s, 27.4, 15, 30.6, 4, 6, ((29, 5), (31, 8), (28, 9)))
        s.limb(23.4, 24, 27.4, 17.4, 3, 2.6, f)
        s.ell(27.4, 15.8, 1.8, 1.8, PINK)
    else:
        club(s, 28, 27, 31.4, 16, 6, ((30, 17), (32, 20), (29, 21)))
        s.limb(23.4, 24.6, 27.4, 27.4, 3, 2.6, f)
        s.ell(28, 26.6, 1.8, 1.8, PINK)
    s.limb(11.6, 24.6, 8.6, 28.6, 3, 2.6, f)
    s.ell(8.2, 29.4, 1.8, 1.8, PINK)
    # ears, head, snout
    for d in (-1, 1):
        s.ell(c + d * 7, 9.4, 4.4, 4.6, f)
        s.ell(c + d * 7, 9.8, 2.6, 2.8, PINK, edge=False)
    s.ell(c, 15, 7, 6.4, f, lo=0.1)
    s.poly([(13.6, 16), (21.4, 16), (19.4, 22), (15.6, 22)], f, lo=0.45)
    s.ell(c, 20.8, 1.7, 1.3, PINK, edge=False, lo=0.4)
    s.stamp(12, 13, ["vvv.....vvv", "vyv.....vyv", ".v.......v."], {"v": f[0], "y": hexc("ff8a5c")})
    s.px([(10, 19), (9, 18), (8, 20), (9, 20), (25, 19), (26, 18), (27, 20), (26, 20)], f[4])
    s.px([(17, 23), (18, 23), (17, 24), (18, 24)], "f4e3bd")
    if atk:
        s.px([(16, 23), (19, 23), (16, 24), (19, 24), (17, 25), (18, 25)], "5a1512")
    return s


def orc(atk=False):
    s = Sprite(46, 46)
    k, t, c = SKIN_C, SUITS["C"], 21.5
    for d in (-1, 1):
        x = c + d * 5.6
        s.limb(x, 33, x, 40, 6.4, 5.4, LEATHER)
        s.ell(x + d * 0.6, 43, 4, 1.9, IRON)
    # axe
    if atk:
        s.limb(33, 22, 37.4, 4, 2, 2, WOOD)
        s.poly([(37, 3.4), (41, 2.6), (43, -0.6), (45, 5), (43.6, 11.4), (40.4, 8.6), (36, 8)], STEEL, peak=0.8, fall=0.6)
        s.limb(30, 21, 34, 17, 5.6, 4.6, k)
        s.ell(34.4, 15.6, 2.6, 2.6, k)
    else:
        s.limb(36.4, 43, 36.4, 13, 2, 2, WOOD)
        s.poly([(36, 13), (39.6, 12.4), (42.4, 8.4), (44.6, 15), (42.4, 21.6), (39.6, 17.6), (36, 17)], STEEL, peak=0.8, fall=0.6)
        s.limb(30, 21, 34.4, 27, 5.6, 4.6, k)
        s.ell(36, 28, 2.7, 2.7, k)
    # belly + harness
    s.poly([(11, 18), (32, 18), (31.4, 30), (28, 35.6), (15, 35.6), (11.6, 30)], k, fall=0.8)
    s.px([(21, y) for y in range(21, 27)] + [(x, 25) for x in range(16, 21)] + [(x, 25) for x in range(22, 27)], k[2])
    s.poly([(12, 19), (15.4, 18.6), (31, 30), (30, 33)], LEATHER)
    s.poly([(12, 31), (31, 31), (30.4, 34), (12.6, 34)], LEATHER, lo=0.2)
    s.ell(c, 32.4, 2.2, 2, BRASS)
    s.poly([(16, 34.6), (27, 34.6), (26, 41), (21.5, 43), (17, 41)], t, hi=0.85)
    # left arm + spiked pauldron
    s.limb(12, 21, 7.6, 27, 5.6, 4.6, k)
    s.limb(7.6, 27, 9, 32, 4.4, 4.4, k)
    s.ell(9.2, 33.6, 2.6, 2.4, k)
    for x, y in ((5, 13), (9, 11), (13, 12)):
        s.poly([(x - 1.6, y + 5), (x, y), (x + 1.8, y + 5)], HORN)
    s.ell(10.4, 19, 5.2, 4, IRON)
    s.ell(31.6, 19.4, 4.2, 3.6, k)
    # head: heavy jaw, tusks, topknot
    s.poly([(20, 4), (19, -0.4), (24, -0.6), (26.6, 4.6), (23, 4)], NIGHT, lo=0.2)
    both(s, c, [(15, 11), (10, 8.6), (12.4, 14)], k)
    s.poly([(16.4, 4), (26.6, 4), (28.4, 9), (29, 16), (26, 20), (17, 20), (14, 16), (14.6, 9)], k, fall=0.75, lo=0.1)
    s.px([(x, 9) for x in range(16, 28)], k[2])
    s.px([(16, 10), (17, 10), (18, 10), (19, 10), (24, 10), (25, 10), (26, 10), (27, 10)], k[0])
    s.px([(18, 11), (19, 11), (24, 11), (25, 11)], hexc("ffcf6a"))
    s.px([(20, 13), (23, 13), (21, 13), (22, 13)], k[1])
    s.px([(x, 16) for x in range(16, 28)], k[0])
    if atk:
        s.px([(x, y) for x in range(17, 27) for y in (17, 18)], "5a1512")
    s.px([(16, 15), (17, 15), (16, 14), (16, 13), (27, 15), (26, 15), (27, 14), (27, 13)], HORN[3])
    # war paint
    s.px([(17, 12), (18, 13), (26, 12), (25, 13)], t[5])
    return s


def troll(atk=False):
    s = Sprite(50, 47)
    k, t, c = SKIN_C, SUITS["C"], 22.5
    for d in (-1, 1):
        x = c + d * 7
        s.limb(x, 34, x, 40, 7.6, 6.4, k)
        s.ell(x + d * 0.6, 44, 5, 2.1, k)
        s.px([(round(x) + i, 45) for i in (-3, 0, 3)], HORN[3])
    # tree-trunk club
    if atk:
        club(s, 37, 15, 42, 1, 10, ((40, 2), (44, 5), (39, 7), (43, 9)))
        s.limb(33, 20, 38, 17, 7, 5.6, k)
        s.ell(37.6, 14.6, 3.2, 3, k)
    else:
        club(s, 41, 41, 43, 20, 10, ((41, 20), (45, 24), (41, 28), (44, 31)))
        s.limb(33, 20, 38.4, 29, 7, 5.6, k)
        s.ell(40, 34, 3.4, 3.2, k)
    # hunched back and belly
    s.ell(c, 24.6, 14, 12, k, lo=0.05)
    s.ell(c, 28, 8.6, 7.6, k, edge=False, lo=0.45)
    s.px([(22, 30), (23, 30)], k[1])
    # loincloth
    s.poly([(11, 33), (34, 33), (33, 36.6), (28, 36.6), (26, 42), (22.5, 43.6), (19, 42), (17, 36.6), (12, 36.6)], t, hi=0.85)
    pip(s, "C", 20, 36, t[5])
    # left arm drags its knuckles
    s.limb(11, 20, 6, 29, 7, 5.6, k)
    s.limb(6, 29, 6.6, 37, 5.4, 5.6, k)
    s.ell(6.8, 39.6, 3.8, 3, k)
    s.px([(5, 41), (7, 41), (9, 41)], k[1])
    # mossy shoulders
    for cx in (12, 33):
        s.ell(cx, 16.6, 5.4, 3.6, CLOTH_C, lo=0.25)
        s.px([(cx - 3, 20), (cx - 3, 21), (cx, 20), (cx + 3, 20), (cx + 3, 21), (cx + 3, 22)], CLOTH_C[3])
    # head low between the shoulders: ears, brow, long nose, underbite
    both(s, c, [(16, 11), (7.6, 6.4), (10.6, 13), (15, 16)], k, peak=0.6)
    s.ell(c, 12.4, 8, 8, k, lo=0.1)
    s.poly([(14.6, 7.6), (15, 2.6), (18, 4.4), (20, 0.4), (23, 3.4), (26, 0.4), (27.4, 4.4), (30.4, 3), (30.4, 7.6), (22.5, 5.6)], CLOTH_C, lo=0.35)
    s.px([(x, 9) for x in range(16, 30)], k[2])
    s.px([(16, 10), (17, 10), (18, 10), (19, 10), (20, 10), (25, 10), (26, 10), (27, 10), (28, 10), (29, 10)], k[0])
    s.px([(18, 11), (19, 11), (26, 11), (27, 11)], hexc("ffcf6a"))
    s.poly([(21, 9.6), (24, 9.6), (25.4, 16), (22.5, 18), (19.8, 16)], k, lo=0.4)
    s.px([(x, 18) for x in range(17, 29)], k[0])
    if atk:
        s.px([(x, 19) for x in range(18, 28)], "5a1512")
    s.px([(17, 17), (17, 16), (28, 17), (28, 16), (20, 18), (25, 18)], HORN[3])
    return s


# ---- the other three giants: body from the upper card's suit, trim from the lower one's ----

def giant_vampire(trim, atk=False):
    s = Sprite(66, 61, oy=2)
    t, r, c = SUITS[trim], SUITS["H"], 32.5
    # cape
    if atk:
        s.poly([(20, 24), (45, 24), (54, 16), (64.4, 12), (62, 28), (56, 34), (57, 46), (48, 51), (41, 57.4), (32.5, 53),
                (24, 57.4), (17, 51), (8, 46), (9, 34), (3, 28), (0.6, 12), (11, 16)], NIGHT, peak=0.3)
        both(s, c, [(20, 27), (11, 20), (4, 16), (6, 27), (12, 33), (11.6, 44), (19, 48), (24, 40)], t, edge=False, hi=0.75)
    else:
        s.poly([(19, 24), (46, 24), (52, 38), (58.4, 56), (53, 54.6), (48, 58), (40, 55), (32.5, 58), (25, 55), (17, 58),
                (12, 54.6), (6.6, 56), (13, 38)], NIGHT, peak=0.34)
        both(s, c, [(22, 28), (17, 38), (12.4, 52), (17, 55), (25, 52)], t, edge=False, hi=0.75)
    for x in (28, 37):
        s.limb(x, 44, x, 54, 6.4, 5, NIGHT)
        s.ell(x, 57, 4.4, 1.8, NIGHT)
    # coat, vest, medallion with the trim suit
    s.poly([(22.6, 25), (42.4, 25), (41, 46), (24, 46)], NIGHT, lo=0.2)
    s.poly([(26.4, 26), (38.6, 26), (37.6, 42), (32.5, 46.4), (27.4, 42)], r, fall=0.7)
    s.px([(32, y) for y in (40, 42, 44)], BRASS[4])
    s.stamp(28, 26, ["wwwwwwwwww", ".wwwwwwww.", "..wwwwww..", "...wwww..."], {"w": hexc("f4e3bd")})
    s.ell(c, 34.4, 5, 4.8, BRASS)
    s.ell(c, 34.4, 3.8, 3.7, ramp("1d1008", "2a0a12", "2a0a12"), edge=False)
    pip(s, trim, 30, 32, t[4])
    # arms
    if atk:
        for d in (-1, 1):
            s.limb(c + d * 10, 28, c + d * 19, 23, 7, 5.6, NIGHT)
            s.limb(c + d * 20.6, 21.6, c + d * 22, 17, 4.6, 5, SKIN_H)
            for i in (-1, 0, 1):
                s.limb(c + d * 22 + i * 2.4, 15, c + d * 22 + i * 3.4, 9.6 + abs(i), 1.7, 1.1, SKIN_H)
    else:
        s.limb(21.6, 29, 16.6, 39, 7, 5.6, NIGHT)
        s.limb(16.6, 40.4, 20.6, 43, 4.6, 4.4, SKIN_H)
        s.limb(43.4, 29, 50, 34, 7, 5.6, NIGHT)
        s.limb(50.6, 32, 52, 27, 4.4, 4.6, SKIN_H)
        s.poly([(47.6, 14), (57, 14), (55.4, 21), (49.2, 21)], BRASS, lo=0.2)
        s.px([(x, 14) for x in range(48, 57)] + [(x, 15) for x in range(49, 56)], r[3])
        s.limb(52.3, 22, 52.3, 24, 1.6, 1.6, BRASS)
    # trim pauldron chains
    for d in (-1, 1):
        s.ell(c + d * 11.4, 26, 4, 3, t)
    # collar
    s.poly([(18.6, 30), (11.6, 9), (22, 19), (43, 19), (53.4, 9), (46.4, 30), (38, 28), (32.5, 31), (27, 28)], NIGHT, peak=0.2)
    both(s, c, [(20.6, 27), (14.8, 14), (22.4, 21.4), (25, 27.4)], t, edge=False, hi=0.85)
    # face
    both(s, c, [(23.6, 17), (17.6, 11), (24, 10.6)], SKIN_H)
    s.poly([(23.6, 7), (41.4, 7), (41.8, 17), (38, 24.4), (32.5, 27.4), (27, 24.4), (23.2, 17)], SKIN_H, fall=0.7, lo=0.15)
    s.poly([(22.4, 14), (22.4, 6), (27, 1.6), (38, 1.6), (42.6, 6), (42.6, 14), (38.6, 8.4), (32.5, 13), (26.4, 8.4)], NIGHT, vert=0.1)
    for d in (-1, 1):
        x = 32 if d < 0 else 33
        s.px([(x + d * 7, 13), (x + d * 6, 13), (x + d * 5, 14), (x + d * 4, 14), (x + d * 3, 15), (x + d * 2, 15)], NIGHT[1])
        s.px([(x + d * 6, 16), (x + d * 5, 16), (x + d * 4, 16), (x + d * 5, 17), (x + d * 4, 17), (x + d * 3, 17)], NIGHT[1])
        s.px([(x + d * 5, 16), (x + d * 4, 16), (x + d * 4, 17)], t[3])
        s.px([(x + d * 7, 19), (x + d * 6, 20)], SKIN_H[1])
    s.px([(32, 18), (33, 18), (32, 19), (33, 19)], SKIN_H[1])
    s.px([(x, 21) for x in range(28, 38)], r[1])
    s.px([(29, 22), (29, 23), (36, 22), (36, 23)], "ffffff")
    if atk:
        s.px([(x, y) for x in range(30, 36) for y in (22, 23)] + [(x, 24) for x in range(30, 36)], r[1])
    # small crown
    s.poly([(25, 4.4), (24, -0.4), (28, 2), (32.5, -0.4), (37, 2), (41, -0.4), (40, 4.4)], BRASS, lo=0.2)
    s.px([(32, 3), (33, 3)], t[4])
    return s


def giant_golem(trim, atk=False):
    s = Sprite(68, 59)
    r, t, c = ROCK_D, SUITS[trim], 33.5
    for d in (-1, 1):
        x = c + d * 9
        s.poly([(x - 6, 41), (x + 6, 41), (x + 6, 50), (x - 6, 50)], r)
        s.poly([(x - 7.4, 50.6), (x + 7.4, 50.6), (x + 8, 57.4), (x - 8, 57.4)], r, lo=0.1)
        s.px([(round(x) - 3, 53), (round(x) - 2, 54), (round(x) - 2, 55), (round(x) + 3, 44), (round(x) + 3, 45)], r[1])
    for d in (-1, 1):
        x = c + d * 24.4
        if atk:
            s.ell(c + d * 22.4, 20, 6, 7, r)
            s.poly([(x - 8, 1), (x + 8, 1), (x + 8, 13.4), (x - 8, 13.4)], r, lo=0.1)
            y = 10
        else:
            s.ell(c + d * 23, 33, 6, 7, r)
            s.poly([(x - 7.6, 40), (x + 7.6, 40), (x + 7.6, 52), (x - 7.6, 52)], r, lo=0.1)
            y = 49
        s.px([(round(x) + i, y + j) for i in (-4, 0, 4) for j in (0, 1, 2)], r[1])
        s.px([(round(x) - 6, y - 5), (round(x) - 5, y - 4), (round(x) - 5, y - 3)], t[4])
    # torso
    s.poly([(14, 18), (53, 18), (55, 31), (47.4, 43.4), (19.6, 43.4), (12, 31)], r, fall=0.8, lo=0.05)
    # crystals bursting from the shoulders, in the trim color
    for d in (-1, 1):
        for dx, top, w in ((13, 8, 2.6), (18, 4.4, 3), (22.6, 10, 2.4)):
            x = c + d * dx
            s.poly([(x - w, 20), (x - w, top + 4), (x, top), (x + w, top + 4), (x + w, 20)], t, peak=0.2)
        s.ell(c + d * 17.6, 23, 8, 6.4, r)
    for pts in ([(19, 31), (20, 32), (20, 33), (21, 34), (20, 35), (21, 36)], [(47, 33), (46, 34), (46, 35), (45, 36), (45, 37)],
                [(42, 21), (43, 22), (43, 23), (44, 24)]):
        s.px(pts, t[4])
        s.px([(x + 1, y) for x, y in pts], r[1])
    # the heart: a cut stone carrying the trim suit
    s.poly([(33.5, 20), (43, 30.6), (33.5, 42), (24, 30.6)], ramp("241203", "5a3408", "5a3408"), fall=0.1)
    s.poly([(33.5, 22), (41, 30.6), (33.5, 40), (26, 30.6)], t, peak=0.2)
    s.px([(31, 26), (30, 27), (29, 28), (30, 28), (31, 27)], "ffffff")
    pip(s, trim, 31, 29, t[0])
    # head
    s.poly([(23.4, 4), (43.6, 4), (45, 10), (43.6, 18.4), (23.4, 18.4), (22, 10)], r, fall=0.75, lo=0.1)
    s.poly([(24, 2), (28, 2.6), (27, 5), (24, 5)], r)
    s.px([(x, 9) for x in range(24, 44)], r[1])
    s.px([(x, y) for x in list(range(25, 32)) + list(range(36, 43)) for y in (10, 11)], r[0])
    s.px([(x, y) for x in (28, 29, 38, 39) for y in (10, 11)], t[5])
    s.px([(x, 15) for x in range(27, 41)], r[0])
    s.px([(x, 14) for x in (28, 31, 34, 37, 40)], r[0])
    if atk:
        s.px([(x, 16) for x in range(27, 41)] + [(x, 17) for x in range(28, 40)], t[3])
    return s


def giant_troll(trim, atk=False):
    s = Sprite(68, 59)
    k, t, c = SKIN_C, SUITS[trim], 30.5
    for d in (-1, 1):
        x = c + d * 9.4
        s.limb(x, 44, x, 51, 10.4, 8.8, k)
        s.ell(x + d, 56, 7, 2.6, k)
        s.px([(round(x + d) + i, 57) for i in (-5, -1, 3)] + [(round(x + d) + i, 56) for i in (-5, -1, 3)], HORN[3])
    # uprooted trunk of a club
    if atk:
        club(s, 50, 17, 59, 5, 14, ((55, 3), (61, 4), (57, 9), (63, 9), (53, 8)))
        s.limb(45, 25, 52, 21, 9.4, 7.6, k)
        s.ell(51, 17, 4.4, 4, k)
    else:
        club(s, 55, 53, 59, 24, 14, ((56, 23), (62, 26), (57, 30), (62, 34), (57, 38)))
        s.limb(45, 25, 52, 38, 9.4, 7.6, k)
        s.ell(55, 44, 4.6, 4.4, k)
    s.ell(c, 31, 19, 16, k, lo=0.05)
    s.ell(c, 36, 12, 10, k, edge=False, lo=0.45)
    s.px([(30, 40), (31, 40), (30, 41)], k[1])
    # belt of skulls and a loincloth in the trim color
    s.poly([(14.6, 42.6), (46.4, 42.6), (45, 47), (16, 47)], LEATHER, lo=0.2)
    s.poly([(21, 46), (40, 46), (38, 55), (34, 53.6), (30.5, 57.6), (27, 53.6), (23, 55)], t, fall=0.7, hi=0.85)
    pip(s, trim, 28, 48, t[5])
    for x in (18, 42):
        s.ell(x, 45, 2.6, 2.4, HORN)
        s.px([(x - 1, 45), (x + 1, 45)], VOID)
    # left arm drags its knuckles
    s.limb(15.4, 26, 8.4, 38, 9.4, 7.6, k)
    s.limb(8.4, 38, 9, 48, 7.4, 7.6, k)
    s.ell(9.4, 52, 5.4, 4.2, k)
    s.px([(x, y) for x in (6, 9, 12) for y in (54, 55)], k[1])
    # spiked pauldrons over moss
    for d in (-1, 1):
        cx = c + d * 15.4
        s.ell(cx, 22.6, 8, 5, CLOTH_C, lo=0.25)
        s.px([(round(cx) + i, 27 + abs(i) % 3) for i in (-5, -2, 1, 4)], CLOTH_C[3])
        for i in (-4, 0, 4):
            s.poly([(cx + i - 1.8, 19), (cx + i + d, 11.6 + abs(i) * 0.6), (cx + i + 1.8, 19)], HORN)
        s.ell(cx, 20.4, 6.6, 3.8, t)
    # head
    both(s, c, [(21, 14), (8.4, 7), (13, 17), (19.6, 21)], k, peak=0.6)
    s.px([(14, 11), (15, 12), (16, 13), (17, 14), (47, 11), (46, 12), (45, 13), (44, 14)], k[1])
    s.ell(c, 15.6, 11.4, 11, k, lo=0.1)
    s.poly([(18.6, 9), (19.6, 2.4), (23.6, 5), (26.4, -0.4), (30.5, 3.4), (34.6, -0.4), (37.4, 5), (41.4, 2.4), (42.4, 9), (30.5, 6.4)], CLOTH_C, lo=0.35)
    s.px([(x, 11) for x in range(21, 41)], k[2])
    s.px([(x, 12) for x in list(range(21, 29)) + list(range(33, 41))] + [(x, 13) for x in list(range(22, 28)) + list(range(34, 40))], k[0])
    s.px([(24, 13), (25, 13), (26, 13), (35, 13), (36, 13), (37, 13), (25, 14), (36, 14)], hexc("ffcf6a"))
    s.poly([(28.4, 12), (32.6, 12), (34.6, 21), (30.5, 24), (26.4, 21)], k, lo=0.4)
    s.px([(28, 21), (33, 21)], k[1])
    # trim war paint, then the underbite
    s.px([(22, 16), (23, 17), (24, 18), (22, 18), (39, 16), (38, 17), (37, 18), (39, 18)], t[3])
    s.px([(x, 24) for x in range(22, 40)], k[0])
    if atk:
        s.px([(x, 25) for x in range(24, 38)], "5a1512")
    s.px([(23, y) for y in (21, 22, 23)] + [(24, 23), (37, 23)] + [(38, y) for y in (21, 22, 23)] + [(27, 24), (34, 24)], HORN[3])
    return s
