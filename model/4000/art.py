"""Hand-built vector-like paint maps in metres, projected through door seams.

The flanks share artwork in car-local coordinates. Car 4 is built cab first
and turned around on export. No photographs are sampled here.
"""

import random
from math import cos, pi, sin

import numpy as np
from finishes import lettering, signs
from PIL import Image, ImageDraw, ImageFont
from scipy.interpolate import PchipInterpolator

BLUE = "#a1d8ff"
GILT = "#957655"
WHITE = "#fffdf3"
INK = "#19171e"
LENGTH = 19.54
WIDTH = 1.4023
BASE = 1.0
TOP = 3.6623
BANDS = [(1.69, 1.761, "#009968"), (1.779, 1.85, "#ed142e"), (1.868, 1.943, "#0070d4")]


class Paint:
    def __init__(self, nose, dining, seed):
        width = 2 * WIDTH if nose else LENGTH
        self.scale = (449 if nose else 208) if dining else 194
        self.bias = WIDTH if nose else 0
        self.im = Image.new(
            "RGB",
            (round(width * self.scale), round((TOP - BASE) * self.scale)),
            BLUE if dining else "#f2f8ff",
        )
        self.d = ImageDraw.Draw(self.im)
        self.r = random.Random(seed)

    def pt(self, x, z):
        return round((x + self.bias) * self.scale), round((TOP - z) * self.scale)

    def polygon(self, points, color):
        self.d.polygon([self.pt(*p) for p in points], fill=color)

    def line(self, points, color, width=0.007):
        self.d.line([self.pt(*p) for p in points], color, max(1, round(width * self.scale)), joint="curve")

    def oval(self, x, z, a, b, col, outline=False):
        self.d.ellipse(
            (*self.pt(x - a, z + b), *self.pt(x + a, z - b)),
            outline=col if outline else None,
            fill=None if outline else col,
            width=max(1, round(0.006 * self.scale)),
        )

    def ribbon(self, knots, count=7):
        x, h, w = np.array(knots).T
        samples = np.linspace(x[0], x[-1], max(48, int(24 * (x[-1] - x[0]))))
        mid = PchipInterpolator(x, h)(samples)
        amp = PchipInterpolator(x, w)(samples)
        self.polygon(list(zip(samples, mid + amp)) + list(zip(samples, mid - amp))[::-1], GILT)
        for j in range(1, count):
            offset = 2 * j / count - 1 + np.sin(5 * samples + j) * 0.022
            self.line(zip(samples, mid + amp * offset), WHITE, 0.0092)

    def scatter(self, x, z, width, height, n, colors, rad, outline=False):
        for _ in range(n):
            a = self.r.uniform(0.35, 1) * rad
            px = x + self.r.uniform(-width, width)
            pz = z + self.r.uniform(-height, height)
            self.oval(px, pz, a, a * self.r.uniform(0.24, 0.86), self.r.choice(colors), outline)

    def cherry(self, x, z, size):
        for _ in range(22):
            a = self.r.uniform(0, pi * 2)
            px = x + cos(a) * size * self.r.random()
            pz = z + sin(a) * size * 0.44 * self.r.random()
            self.oval(
                px, pz, size * 0.28, size * 0.16, self.r.choice(["#ffaebe", "#ffbfd3", "#ff9ab6", "#ffd3e1"])
            )
            self.scatter(px, pz, size * 0.22, size * 0.14, 13, ["#f586a3", "#fdedec"], size * 0.021)

    def phlox(self, x, z, w, h):
        self.scatter(x, z, w, h, 120, ["#81923e", "#c4c970", "#fbfaf0", "#ed7cac"], 0.036)
        for _ in range(27):
            px = x + self.r.uniform(-w, w)
            pz = z + self.r.uniform(-h, h)
            c = self.r.choice(["#e93d85", "#f9699e", "#ff92b7", "#cb9cc6"])
            self.scatter(px, pz, w * 0.085, w * 0.042, 9, [c], min(0.11, w * 0.13))
            self.scatter(px, pz, w * 0.13, w * 0.051, 6, [WHITE], 0.012)

    def bird(self, x, z, s):
        def local(points):
            return [(x + s * u, z + abs(s) * v) for u, v in points]

        blue = "#193485"
        self.polygon(
            local(
                [
                    (-0.49, 0.14),
                    (-0.34, 0.27),
                    (-0.31, 0.36),
                    (-0.13, 0.38),
                    (0.2, 0.19),
                    (0.57, -0.04),
                    (0.81, -0.37),
                    (0.19, -0.1),
                    (-0.19, 0.032),
                ]
            ),
            blue,
        )
        for y in (-0.46, -0.28):
            self.line(local([(0.43, -0.098), (0.98, y)]), blue, 0.011)
        for j in range(7):
            self.line(
                local(
                    [(0, 0.14), (0.34 + 0.065 * j, 0.22 + 0.064 * j), (0.58 + 0.047 * j, 1.05 - 0.075 * j)]
                ),
                blue,
                abs(s) * 0.077,
            )
        for j in range(5):
            self.line(
                local([(-0.121, 0.17), (0.078 + 0.089 * j, 0.37), (0.111 + 0.059 * j, 0.825 - 0.044 * j)]),
                "#374ea2",
                abs(s) * 0.048,
            )
        self.oval(x - s * 0.252, z + abs(s) * 0.259, abs(s) * 0.028, abs(s) * 0.028, WHITE)

    def spring(self):
        self.ribbon(
            [
                (0, 1.54, 0.21),
                (2, 1.07, 0.07),
                (4.5, 1.78, 0.18),
                (6.7, 1.44, 0.04),
                (9.2, 1.24, 0.19),
                (11.8, 1.43, 0.05),
                (14.2, 1.28, 0.04),
                (15.51, 1.35, 0.106),
                (16.65, 1.56, 0.103),
                (18.3, 1.1, 0.06),
                (19.6, 1.29, 0.11),
            ]
        )
        self.ribbon([(17.5, 3.56, 0.01), (18.25, 3.10, 0.28), (19.6, 2.74, 0.37)], 11)
        self.scatter(17.73, 3.23, 0.4, 0.39, 45, [GILT], 0.077)
        for x in (0.6, 3.2, 5.65, 10.3, 12.22):
            for side in (-1, 1):
                self.cherry(x + side * 0.74, 3.295, 0.72)
                self.line(
                    [(x, 3.6), (x + side * 0.36, 3.34), (x + side * 0.83, 3.24), (x + side * 1.1, 3.28)],
                    "#542f41",
                    0.047,
                )
                self.line(
                    [(x + side * 0.6, 3.28), (x + side * 0.78, 3.16), (x + side * 0.93, 3.13)],
                    "#422137",
                    0.022,
                )
        for x in (1.4, 2.15, 12.8, 14.8, 16.6, 18.4):
            self.phlox(x, 1.137 + (0.13 if x in (12.8, 14.8) else 0), 1.04, 0.19)
        for _ in range(170):
            x = self.r.uniform(4.8, 9.1)
            z = self.r.uniform(1.02, 1.31) + 0.067 * sin(x * 8)
            self.line([(x, 1), (x + 0.024, z)], "#8bb543", 0.014)
            self.scatter(x, z, 0.033, 0.051, 4, ["#fdf04d", "#ffdb1b"], 0.029)
        for x in (3.3, 6.5, 10.1, 15.7, 17.5):
            self.scatter(x, 1.52, 0.63, 0.19, 12, [WHITE], 0.055, True)

    def summer(self):
        self.ribbon(
            [
                (0, 2.74, 0.37),
                (2.5, 2.22, 0.12),
                (4.4, 3.12, 0.17),
                (6.4, 2.0, 0.42),
                (8.4, 3.29, 0.29),
                (11, 2.6, 0.23),
                (12.7, 3.08, 0.21),
                (15.55, 1.51, 0.33),
                (18.55, 1.31, 0.09),
                (19.55, 1.66, 0.22),
            ]
        )
        self.ribbon(
            [
                (0, 1, 0.02),
                (2.65, 1.9, 0.22),
                (5.4, 3.32, 0.13),
                (8.5, 1.32, 0.40),
                (11.1, 1.54, 0.14),
                (14.4, 1.25, 0.07),
                (17, 1.7, 0.18),
                (19.6, 1.66, 0.22),
            ]
        )
        for x in (1.8, 3.15, 8.75, 10, 14.7, 17.8):
            self.scatter(x, 3.31, 1.05, 0.24, 29, ["#123327", "#116149", "#264139"], 0.28)
            self.line([(x - 1.25, 3.47), (x - 0.3, 3.25), (x + 0.48, 3.24), (x + 1, 3)], "#573147", 0.052)
        for x in (1.65, 7.9, 10.5, 16.55, 18.3):
            self.scatter(x, 1.07, 0.46, 0.15, 15, ["#5e5076", "#574868"], 0.25)
            self.scatter(x + 0.42, 1.52, 0.7, 0.46, 30, [WHITE], 0.083, True)
            self.scatter(x + 0.36, 1.36, 0.35, 0.14, 24, [GILT], 0.1)
            for j in range(3):
                a = np.linspace(0, np.pi, 39)
                xx = x + 0.57 * np.cos(a) + j * 0.098
                zz = 1.11 + 0.29 * np.sin(a) + self.r.random() * 0.079 + 0.032 * np.sin(9 * a)
                self.polygon(list(zip(xx, zz)) + [(x + 0.61, 1), (x - 0.612, 1)], "#514565")
                self.line(zip(xx, zz), WHITE, 0.014)
        for x in (2.39, 6.39, 8.48, 15.63, 17.16):
            for j in range(4):
                t = np.linspace(0, 1, 49)
                self.line(
                    zip(
                        x + t * 0.57 + 0.046 * np.sin(t * 24 + j),
                        1.45 + 0.05 * j + t * 0.459 + 0.043 * np.sin(t * 30),
                    ),
                    WHITE,
                    0.013,
                )

    def autumn(self):
        self.ribbon(
            [
                (0, 1.66, 0.22),
                (2.92, 1.36, 0.11),
                (6.8, 1.84, 0.18),
                (9.15, 1.43, 0.067),
                (12.6, 1.7, 0.15),
                (16, 1.40, 0.066),
                (19.55, 1.88, 0.26),
            ]
        )
        self.ribbon(
            [
                (0, 3.52, 0.1),
                (3, 3.29, 0.16),
                (6.7, 3.43, 0.11),
                (9, 3.22, 0.16),
                (14.2, 3.46, 0.21),
                (19.55, 3.21, 0.19),
            ]
        )
        for x, c, w in [
            (1.8, "#ff5314", 1.15),
            (3.3, "#ff6014", 1.48),
            (4.32, "#243d63", 1.15),
            (5.4, "#ff6120", 1.04),
            (11.88, "#bf204b", 1.72),
            (12.9, "#ffdc28", 1.22),
            (16.7, "#d53057", 1.49),
            (18.2, "#f5d71a", 1.09),
        ]:
            self.polygon(
                [
                    (x - w, 1),
                    (x - 0.69 * w, 1.17),
                    (x - 0.25, 1.36),
                    (x - 0.17, 1.514),
                    (x, 1.53),
                    (x + 0.117, 1.594),
                    (x + 0.385, 1.48),
                    (x + 0.79 * w, 1.133),
                    (x + w, 1),
                ],
                c,
            )
            for t in (-0.16, 0.13, 0.35):
                self.line([(x + 0.42 * t, 1.53), (x + t, 1.45), (x + t * 1.56, 1.22)], WHITE, 0.016)
        for x in (1.5, 5.8, 7.1, 13.65, 15, 17.4):
            self.scatter(x, 3.27, 1, 0.18, 340, ["#f5461f", "#feb225", "#e20932", "#fbeb33"], 0.045)
            self.scatter(x, 2.19, 1, 0.94, 38, ["#d31845", "#ffcb20"], 0.04)

            for _ in range(16):
                a = x + self.r.uniform(-1, 0.96)
                b = self.r.uniform(1.53, 3.12)
                p = np.linspace(0, 2 * pi, 15)
                r = np.array([0.051, 0.018] * 7 + [0.051]) * self.r.uniform(0.45, 1.4)
                self.polygon(
                    zip(a + r * np.cos(p), b + r * np.sin(p)),
                    self.r.choice(["#fc8024", "#dd1254", "#f2c72f"]),
                )
        for x in (3.63, 15.37):
            for j in range(16):
                u = np.linspace(x - 0.766 + j * 0.029, x + 0.766 - j * 0.029, 18)
                self.line(
                    zip(u, 1.362 + 0.021 * j + 0.037 * np.sin(13 * u) + 0.018 * np.cos(9 * u)),
                    "#334374",
                    0.013,
                )

    def winter(self):
        self.ribbon([(0, 1.53, 0.21), (1.8, 1.06, 0.08), (2.5, 1.29, 0.02)])
        self.ribbon(
            [
                (0, 3.41, 0.2),
                (4, 3.24, 0.22),
                (6.5, 3.45, 0.11),
                (10, 3.18, 0.24),
                (13, 3.46, 0.13),
                (16.2, 3.12, 0.24),
                (19.6, 3.21, 0.19),
            ]
        )
        for _ in range(220):
            x = self.r.uniform(0.4, 6.48)
            z = 2.18 + 0.43 * np.sin(x * 6) + self.r.uniform(-0.44, 0.57)
            self.polygon([(x - 0.09, 3.42), (x, z), (x + 0.13, 3.38)], GILT)
            self.line([(x - 0.04, z + 0.34), (x, z), (x + 0.14, z + 0.81)], WHITE, 0.012)
        for x in (1.4, 5, 9.5, 11, 16.3, 18.9):
            self.scatter(x, 1.08, 0.92, 0.14, 36, ["#929bb2", "#ffffff", "#f4f8ff"], 0.31)
        self.scatter(10, 2, 9.7, 1, 196, [WHITE], 0.031)
        for x in (1, 5, 12.5, 15.9, 18.8):
            for s in (-1, 1):
                self.line([(x, 3.51), (x + s * 0.43, 3.25), (x + s * 0.91, 3.05)], WHITE, 0.038)
                self.line([(x + s * 0.43, 3.25), (x + s * 0.51, 3.08), (x + s * 0.73, 2.95)], WHITE, 0.017)

    def front(self, car):
        self.ribbon(
            [
                (-0.68, 3.25, 0.005),
                (-0.32, 3.19, 0.095),
                (0, 3.16, 0.029),
                (0.32, 3.19, 0.095),
                (0.68, 3.25, 0.005),
            ]
        )
        for s in (-1, 1):

            def flow(points, n, s=s):
                self.ribbon(sorted((s * x, z, w) for x, z, w in points), n)

            flow([(0.26, 1.22, 0.025), (0.85, 1.48, 0.095), (1.44, 1.68, 0.238)], 11)
            flow([(0.25, 1.15, 0.046), (0.75, 1.76, 0.09), (1, 2, 0.17)], 7)
            flow([(0.94, 1.18, 0.051), (1.42, 1.14, 0.09)], 4)
            self.bird(0.655 * s, 1.534, -0.17 * s)
            self.scatter(0.42 * s, 1.71, 0.059, 0.15, 7, [WHITE], 0.028, True)
            if car == 1:
                self.phlox(0.87 * s, 1.153, 0.535, 0.161)
                for xx, zz in ((0.48, 3.61), (1.09, 3.44)):
                    self.cherry(xx * s, zz, 0.28)
                    self.line(
                        [(s * (xx + 0.2), zz + 0.06), (s * xx, zz), (s * (xx - 0.15), zz + 0.032)],
                        "#472539",
                        0.012,
                    )
                    self.line([(s * xx, zz), (s * (xx - 0.05), zz + 0.056)], "#472539", 0.007)
            else:
                self.scatter(0.89 * s, 1.13, 0.48, 0.145, 63, ["#79839d", WHITE, "#b9c8db"], 0.107)
                for xx in (0.65, 1.14):
                    self.line([(s * xx, 3.66), (s * (xx - 0.22), 3.48), (s * (xx - 0.4), 3.46)], WHITE, 0.014)
                    self.line([(s * (xx - 0.22), 3.48), (s * (xx - 0.3), 3.42)], WHITE, 0.01)


def paint(car, dining, nose):
    p = Paint(nose, dining, car)
    if not dining:
        for lo, hi, c in BANDS:
            x = 1.28 if nose and lo > 1.86 else 0
            for a, b in ((-1.6, -x), (x, 20)):
                p.polygon([(a, lo), (b, lo), (b, hi), (a, hi)], c)
        if not nose:
            # Filtering a long full-width map smears stripes at oblique angles.
            return p.im.crop((0, 0, 8, p.im.height))
    elif nose:
        p.front(car)
    else:
        (p.spring, p.summer, p.autumn, p.winter)[car - 1]()
        for x, z in ((3.7, 3.08), (7.48, 1.6), (14.82, 1.53), (18.1, 3.07)):
            p.bird(x, z, 0.132)
        p.polygon([(19.216, 1.134), (19.216, 1.056), (19.296, 1.095)], "#e6164c")
    return p.im


def suits(im, x, y, s):
    d = ImageDraw.Draw(im)

    def path(points, c):
        d.polygon([(x + u * s, y + v * s) for u, v in points], c)

    def dot(u, v, r, c):
        d.ellipse((x + (u - r) * s, y + (v - r) * s, x + (u + r) * s, y + (v + r) * s), c)

    pink, green, orange, blue = "#fb1475", "#069147", "#f4410f", "#1338a1"
    dot(-0.55, -0.34, 0.287, blue)
    path([(-0.821, -0.44), (-0.55, -1.04), (-0.28, -0.44)], blue)
    dot(0.36, -0.68, 0.234, pink)
    dot(0.74, -0.68, 0.234, pink)
    path([(0.16, -0.56), (0.55, -0.03), (0.94, -0.56)], pink)
    path([(-0.55, 0.02), (-0.196, 0.56), (-0.55, 1.07), (-0.90, 0.56)], orange)
    for du, dv in ((0, 0.205), (0, -0.205), (0.205, 0), (-0.205, 0)):
        dot(0.55 + du, 0.56 + dv, 0.229, green)


def digits(im, bounds):
    """Outline the asymmetric numerals from the headmark in local coordinates."""
    mask = Image.new("L", (720, 600))
    draw = ImageDraw.Draw(mask)

    def trace(start, *segments):
        points = [start]
        t = np.linspace(0, 1, 40)[:, None]
        weights = np.hstack(((1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t**3))
        for segment in segments:
            if len(segment) == 2:
                points.append(segment)
            else:
                ctrl = np.vstack((points[-1], np.reshape(segment, (3, 2))))
                points.extend(map(tuple, weights @ ctrl))
        draw.polygon(points, 255)

    trace(
        (76, 34),
        (300, 34),
        (270, 97),
        (97, 97),
        (69, 174),
        (369, 197, 448, 501, 45, 589),
        (32, 566),
        (334, 476, 266, 239, 20, 220),
    )
    trace(
        (360, 129),
        (431, -30, 685, -24, 676, 162),
        (672, 266, 566, 380, 465, 481),
        (603, 481),
        (634, 481, 651, 475, 674, 430),
        (700, 430),
        (673, 544),
        (354, 544),
        (354, 522),
        (493, 377, 601, 239, 599, 171),
        (595, 57, 466, 44, 380, 144),
    )
    x, y, w, h = bounds
    mask = mask.crop(mask.getbbox()).resize((w, h), Image.Resampling.LANCZOS)
    im.paste(INK, (x, y, x + w, y + h), mask)


def headboard():
    """Lay the letterforms around the rims, then outline the four emblems."""
    size = 1024
    badge = Image.new("RGB", (size, size), INK)
    d = ImageDraw.Draw(badge)
    gold = "#cc9f65"
    for r, fill in [(510, gold), (495, "#100d15"), (379, gold), (373, INK), (259, gold), (251, "#f5eae0")]:
        d.ellipse((512 - r, 512 - r, 512 + r, 512 + r), fill)
    font = ImageFont.truetype("DejaVuSerif.ttf", 72)
    for sign, phrase in [(1, "fifty two seats"), (-1, "of happiness")]:
        widths = np.array([font.getlength(c) for c in phrase])
        angles = (np.cumsum(widths) - widths / 2 - widths.sum() / 2) / 434
        for c, a in zip(phrase, angles):
            letter = Image.new("RGBA", (104, 104))
            ImageDraw.Draw(letter).text((52, 52), c, "#f6ce91", font, anchor="mm")
            letter = letter.rotate(-sign * np.degrees(a), Image.Resampling.BICUBIC)
            badge.paste(letter, (round(460 + 434 * sin(a)), round(460 - sign * 434 * cos(a))), letter)
    for a in np.linspace(0, 2 * pi, 8, endpoint=False):
        x = 512 + 314 * cos(a)
        y = 512 + 314 * sin(a)
        d.ellipse((x - 7, y - 7, x + 7, y + 7), "#65554b")
    digits(badge, (354, 372, 333, 290))
    for s in (1.094, 1):

        def glyph(x, y, points, color, s=s):
            d.polygon([(x + s * xx, y + s * yy) for xx, yy in points], gold if s > 1 else color)

        t = np.linspace(0, 2 * pi, 139)
        glyph(267, 324, [(0, -186), *zip(92 * np.cos(t[:70]), 91 * np.sin(t[:70]) + 23)], "#143db0")
        glyph(
            750,
            320,
            zip(
                117 * np.sin(t) ** 3,
                -8 * (13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)) - 12,
            ),
            "#f50065",
        )
        glyph(
            270,
            710,
            zip(
                93 * np.cos(t) * (0.59 + 0.41 * abs(np.cos(t))),
                151 * np.sin(t) * (0.59 + 0.41 * abs(np.sin(t))),
            ),
            "#f6400a",
        )
        for u, v in ((0, 76), (0, -76), (76, 0), (-76, 0), (0, 0)):
            glyph(758, 711, zip(67 * np.cos(t) + u, 67 * np.sin(t) + v), "#00894c")
    return badge.resize((512, 512), Image.Resampling.LANCZOS)


def labels(dining):
    dest = Image.new("RGB", (512, 180), "#f7f2e4" if dining else "#17202c")
    if dining:
        digits(dest, (27, 31, 134, 121))
        suits(dest, 231, 90, 68)
        for i, t in enumerate(("fifty two", "seats of", "happiness")):
            lettering(dest, t, (301, 27 + 44 * i, 171, 34), INK)
        yield "medallion", headboard()
        for i in range(1, 5):
            plate = Image.new("RGB", (96, 96), "#503c2e")
            lettering(plate, str(i), (27, 13, 42, 70), WHITE)
            yield f"plate{i}", plate
        mark = Image.new("RGBA", (336, 720))
        suits(mark, 168, 166, 157)
        digits(mark, (34, 366, 268, 245))
        lettering(mark, "fifty two seats of happiness", (10, 667, 316, 25), INK)
        yield "wordmark", mark
    else:
        yield next(signs())
        crest = Image.new("RGBA", (128, 128))
        ink = "#969c9b"
        d = ImageDraw.Draw(crest)
        d.ellipse((6, 6, 122, 122), outline=ink, width=8)
        d.ellipse((24, 24, 104, 104), outline=ink, width=4)
        lettering(crest, "西", (35, 37, 57, 54), ink, True)
        yield "crest", crest
        for name, jp, en in [("destination", "飯　能", "HANNO"), ("display", "各　停", "LOCAL")]:
            dest = Image.new("RGB", (512, 180), "#101b28")
            lettering(dest, jp, (70, 14, 372, 110), WHITE, True)
            lettering(dest, en, (170, 135, 172, 34), WHITE)
            yield name, dest
        side = Image.new("RGB", (512, 134), "#0c1a28")
        lettering(side, "各停  飯 能", (34, 8, 434, 83), WHITE, True)
        lettering(side, "LOCAL      HANNO", (60, 98, 394, 24), WHITE)
        yield "sideSign", side
        return
    yield "destination", dest


def paper():
    rng = np.random.default_rng(4009)
    y, x = np.mgrid[0:192, 0:512]
    # Bands across the roll, with short fibres and darker edges.
    grain = rng.normal(0, 6, (192, 512)) + rng.normal(0, 7, (1, 512))
    light = 0.55 + 0.45 * np.sin(np.pi * y / 192) ** 0.73
    light += 0.042 * np.sin(x * 0.185 + np.sin(y * 0.035)) + 0.032 * np.sin(x * 0.295 - y * 0.018)
    rgb = light[:, :, None] * np.array([255, 181, 117]) + grain[:, :, None]
    return Image.fromarray(np.uint8(np.clip(rgb, 0, 255)))


def carpet():
    rng = np.random.default_rng(4010)
    y, x = np.mgrid[0:256, 0:256]
    tone = rng.uniform(0.5, 1, (8, 8))[y // 32, x // 32]
    shade = tone + rng.normal(0, 0.034, (256, 256))
    return Image.fromarray(np.uint8(shade[:, :, None] * np.array([135, 105, 85])))


def number_plate(number, dining):
    plate = Image.new("RGBA", (200, 62))
    lettering(plate, str(number), (5, 5, 190, 52), INK if dining else "#343839")
    return plate
