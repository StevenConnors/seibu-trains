"""Pressed-steel body sides, inter-car bulkheads, roof and centralized cooler."""

import numpy as np
from build_laview import box, cylinder, grid_idx
from geometry import fill, join, loop, plane_y, port, quad
from front import CORNER, SIDE, UPPER, WRAP, crown, developed, face
from paint import uv
from surfaces import sweep, unit, xyz

CAB_LENGTH, BODY_LENGTH = 19.5585, 19.505
PITCH = 4.78
DOOR = 0.65
SILL, HEADER = 2.048, 2.925


def stations(lead):
    return (2.708 if lead else 2.574) + PITCH * np.arange(4)


def block(mesh, sign, a, b, low, high, lo, hi):
    box(mesh, a, b, *sorted((sign * low, sign * high)), lo, hi)


def wall(m, s, a, b, low, high):
    plane_y(m["yellow"], s * 1.4, a, b, low, high)
    plane_y(m["linen"], s * 1.287, a, b, low, high, inward=True)


def side_door(m, s, x):
    a, b = x - DOOR, x + DOOR
    block(m["seal"], s, x - 0.018, x + 0.018, 1.303, 1.359, 1.177, 3.024)
    for edge in (a, b):
        block(m["seal"], s, edge - 0.012, edge + 0.012, 1.307, 1.404, 1.175, 3.023)
    for j in (-1, 1):
        center = x + j * 0.326
        port(m, s, (center - 0.311, center + 0.311, 1.18, 3.021),
             (center - 0.209, center + 0.209, SILL, 2.898, 0.084),
             "stainless", "stainless", door=True)
        block(m["panel"], s, center - 0.309, center + 0.309, 1.349, 1.363, 1.231, 1.252)
        pull = center - j * 0.254
        block(m["panel"], s, pull - 0.019, pull + 0.019, 1.358, 1.366, 1.811, 1.953)
        plane_y(m["decal"], s * 1.336, center - 0.074, center + 0.074, 2.128, 2.196, uv("caution"))
    block(m["steel"], s, a, b, 1.297, 1.414, 1.159, 1.181)
    block(m["steel"], s, a, b, 1.302, 1.407, 3.012, 3.029)


def bay(m, s, a, b, width, split=True):
    x = (a + b) / 2
    port(m, s, (a, b, 1.18, 3.021), (x - width / 2, x + width / 2, SILL, HEADER, 0.068), "yellow")
    if split:
        block(m["seal"], s, x - 0.019, x + 0.019, 1.294, 1.386, SILL, HEADER)
        block(m["stainless"], s, x - 0.013, x + 0.013, 1.381, 1.395, SILL, HEADER)
        block(m["panel"], s, x - width / 2 + 0.013, x + width / 2 - 0.013, 1.367, 1.385, 2.434, 2.454)


def crew(m, s):
    x = 0.789
    port(m, s, (0.435, 1.143, 2.135, 3.021),
         (x - 0.219, x + 0.219, 2.212, 2.936, 0.046), "yellow")
    for a, b in ((0.435, 0.463), (0.512, 1.062), (1.111, 1.143)):
        wall(m, s, a, b, 1.18, 2.135)
    for end in (0.435, 1.143):
        block(m["seal"], s, end - 0.009, end + 0.009, 1.39, 1.406, 1.181, 3.027)
    for a in (0.463, 1.062):
        b = a + 0.049
        wall(m, s, a, b, 1.18, 1.355)
        wall(m, s, a, b, 2.068, 2.135)
        block(m["cabTrim"], s, a, b, 1.368, 1.379, 1.355, 2.068)
        for edge in (a, b):
            block(m["yellow"], s, edge - 0.004, edge + 0.004, 1.377, 1.4, 1.355, 2.068)
        for h in (1.358, 2.065):
            block(m["steel"], s, a, b, 1.376, 1.398, h - 0.005, h + 0.005)
        cylinder(m["chrome"], ((a + b) / 2, s * 1.389, 1.363),
                 ((a + b) / 2, s * 1.389, 2.06), 0.008, 8)
    block(m["steel"], s, 0.74, 1.034, 1.399, 1.425, 1.947, 1.972)
    block(m["steel"], s, 0.46, 1.126, 1.331, 1.409, 0.914, 0.95)
    plane_y(m["decal"], s * 1.402, 1.445, 1.716, 2.625, 2.931, uv("logo"))


def sides(m, s, length, lead, number):
    doors = stations(lead)
    start = CORNER + WRAP - SIDE if lead else 0
    for low, high in [(1.035, 1.18), (3.021, UPPER)]:
        wall(m, s, start, length, low, high)
    if lead:
        wall(m, s, start, 0.435, 1.18, 3.021)
        crew(m, s)
        wall(m, s, 1.143, doors[0] - DOOR, 1.18, 3.021)
    else:
        bay(m, s, 0, doors[0] - DOOR, 1.28, split=False)
    for i, x in enumerate(doors):
        side_door(m, s, x)
        if i < len(doors) - 1:
            bay(m, s, x + DOOR, doors[i + 1] - DOOR, 2.24)
    bay(m, s, doors[-1] + DOOR, length, 1.29, split=False)
    x = doors[1] + (-0.5 if s < 0 else 0.5) * PITCH
    plane_y(m["decal"], s * 1.402, x - 0.19, x + 0.19, 1.606, 1.718, uv("side" + str(number)))
    for x in doors[1:3]:
        block(m["steel"], s, x + 1.01, x + 1.108, 1.4, 1.412, 3.116, 3.195)
        block(m["tailLens"], s, x + 1.026, x + 1.09, 1.411, 1.418, 3.129, 3.181)


def roof(m, length, lead):
    y = np.unique(np.r_[np.linspace(-1.4, 1.4, 53), -1.2, 1.2])
    z = crown(y)
    n = unit(xyz(0, -np.gradient(z, y), 1))
    edge = face(developed(-y), z) if lead else xyz(0, y, z)
    next_edge = xyz(0.38, y, z)
    for key, a, b in [("yellow", edge, next_edge), ("roof", next_edge, xyz(length, y, z))]:
        p = np.stack([a, b])
        m[key].add(p, np.broadcast_to(n, p.shape), None, grid_idx(2, len(y)))
    for s in (-1, 1):
        x = CORNER if lead else 0
        cylinder(m["yellow"], (x, s * 1.398, UPPER + 0.007),
                 (length, s * 1.398, UPPER + 0.007), 0.013, 8, False)
        cylinder(m["roof"], (x, s * 1.396, UPPER + 0.021),
                 (length, s * 1.396, UPPER + 0.021), 0.005, 7, False)
        for a, b in [(6.94, 12.8), (1.86, 4.19)]:
            block(m["roof"], s, a, b, 0.843, 1.006, 3.566, 3.618)
            for i in np.arange(a + 0.125, b, 0.33):
                block(m["aluminium"], s, i, i + 0.026, 0.842, 1.012, 3.613, 3.627)
    if lead:
        x = 0.708
        cylinder(m["aerial"], (x, 0, 3.655), (x, 0, 3.738), 0.083, 18)
        cylinder(m["aerial"], (x, 0, 3.725), (x - 0.057, 0, 3.875), 0.038, 12)
        box(m["aerial"], 0.565, 0.714, -0.038, 0.038, 3.833, 3.89)
    cooler(m, length / 2)
    box(m["under"], CORNER if lead else 0, length, -1.384, 1.384, 0.952, 1.167)
    box(m["floor"], CORNER if lead else 0, length, -1.287, 1.287, 1.167, 1.18)


def cooler_top(y):
    return 3.991 - 0.145 * y ** 2


def cooler(m, x):
    start, end = x - 2.42, x + 2.42

    def surface(key, a, b, left, right, dz=0):
        y = np.linspace(left, right, 19 if right - left > 0.15 else 2)
        z = cooler_top(y) + dz
        p = np.stack([xyz(a, y, z), xyz(b, y, z)])
        n = unit(xyz(0, 0.29 * y, 1))
        m[key].add(p, np.broadcast_to(n, p.shape), None, grid_idx(2, len(y)))

    y = np.linspace(-0.887, 0.887, 25)
    surface("aluminium", start + 0.187, end - 0.187, y[0], y[-1])
    for a, s in ((start, -1), (end, 1)):
        t = np.linspace(0, np.pi / 2, 12)
        rings = []
        for q in t:
            xcap = a - s * (0.187 - 0.187 * np.sin(q))
            z = cooler_top(y) - 0.092 + 0.092 * np.cos(q)
            rings.append(xyz(xcap, y * (0.91 + 0.09 * np.cos(q)), z))
        n = np.stack([unit(xyz(s * np.sin(q), 0.29 * y, np.cos(q))) for q in t])
        m["aluminium"].add(rings, n, None, grid_idx(len(t), len(y)))
        for i in range(len(t) - 1):
            for j in (0, -1):
                b, c = rings[i][j], rings[i + 1][j]
                quad(m["aluminium"], [b, c, (c[0], c[1], 3.583), (b[0], b[1], 3.583)],
                     unit((s * (i + 1) / len(t), np.sign(b[1]), 0)))
        p = np.r_[rings[-1], xyz(a, [rings[-1][-1, 1], rings[-1][0, 1]], 3.583)]
        fill(m["aluminium"], p, (s, 0, 0))
    for s in (-1, 1):
        block(m["aluminium"], s, start + 0.187, end - 0.187, 0.858, 0.887, 3.583, cooler_top(0.887))
        for u in (x - 1.27, x + 1.27):
            block(m["equipment"], s, u - 0.64, u + 0.64, 0.885, 0.891, 3.699, 3.843)
            for z in np.linspace(3.708, 3.833, 7):
                points = [(u - 0.632, s * 0.891, z + 0.008), (u + 0.632, s * 0.891, z + 0.008),
                          (u + 0.632, s * 0.907, z), (u - 0.632, s * 0.907, z)]
                quad(m["stainless"], points, (0, s, 0.4))
    for u in (x - 1.2, x + 1.2):
        surface("equipment", u - 0.375, u + 0.375, -0.345, 0.345, 0.002)
        for t in np.linspace(-0.36, 0.36, 13):
            surface("aluminium", u + t - 0.007, u + t + 0.007, -0.345, 0.345, 0.011)


def bulkhead(m, x, s):
    for a, b, low, high in [(-1.4, -0.439, 1.035, UPPER), (0.439, 1.4, 1.035, UPPER),
                            (-0.439, 0.439, 3.047, UPPER)]:
        p = [(x, a, low), (x, b, low), (x, b, high), (x, a, high)]
        quad(m["yellow"], p, (s, 0, 0))
        quad(m["linen"], np.array(p) - (s * 0.041, 0, 0), (-s, 0, 0))
    y = np.linspace(-1.4, 1.4, 53)
    fill(m["roof"], np.r_[xyz(x, y, crown(y)), xyz(x, [1.4, -1.4], UPPER)], (s, 0, 0))
    for j in (-1, 1):
        y = j * 0.436
        box(m["seal"], x - 0.043, x + 0.043, y - 0.022, y + 0.022, 1.18, 3.048)
    box(m["seal"], x - 0.043, x + 0.043, -0.456, 0.456, 3.018, 3.055)


def gangway_door(m, x, s):
    x -= s * 0.052
    outer = loop(-0.414, 0.414, 1.182, 3.014, 0.027, 6)
    inner = loop(-0.253, 0.253, 2.08, 2.859, 0.071, 6)
    a, b = xyz(x, *outer.T), xyz(x, *inner.T)
    join(m["stainless"], a, b, (s, 0, 0))
    r = xyz(x - s * 0.018, *inner.T)
    join(m["seal"], b, r)
    fill(m["cabGlass"], r, (s, 0, 0))
    for y in (-0.325, 0.325):
        sweep(m["chrome"], [(x, y, 1.905), (x - s * 0.036, y, 1.931),
                           (x - s * 0.036, y, 2.092), (x, y, 2.111)], 0.012, 8)
