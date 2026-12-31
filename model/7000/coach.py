"""Passenger doors, side lights, wrap and roof equipment."""

import numpy as np

from build_laview import box, cylinder, grid_idx
from front import FACE_HALF, crown
from geometry import CORNER, EAVE, FLOOR, HALF_WIDTH, fill, plane_y, port, quad
from paint import NUMBERS, uv
from surfaces import cushion, sweep, unit, xyz

DOOR_HALF = 0.669
DOOR_TOP = 3.103
INTERDOOR = 4.811
SILL = 2.009
LINTEL = 3.040
LOWER = 1.072


def stations(cab):
    return (2.565 if cab else 2.646) + np.arange(4) * INTERDOOR


def block(mesh, sign, a, b, low, high, lo, hi):
    box(mesh, a, b, *sorted((low * sign, high * sign)), lo, hi)


def wall(m, s, a, b, lo, hi):
    if b <= a or hi <= lo:
        return
    plane_y(m["panel"], s * HALF_WIDTH, a, b, lo, hi)
    plane_y(m["linen"], s * 1.280, a, b, lo, hi, inward=True)


def band(m, s, a, b):
    if b - a < 0.11:
        return
    for z, h, tex in ((1.635, 0.324, "belt"), (1.602, 0.022, "stripe")):
        mapping = uv(tex)
        if b - a < 3:
            left = 0.5 * (1 - (b - a) / 3.45)
            box_uv = mapping[[0, 0, 3, 3], 0]
            box_uv = box_uv + np.array([left, 1 - left, 1 - left, left]) * (mapping[1, 0] - mapping[0, 0])
            mapping[:, 0] = box_uv
        plane_y(m["wrap"], s * (HALF_WIDTH + 0.0022), a + 0.012, b - 0.012, z, z + h, mapping)


def pocket(m, s, a, b, color, number=None, sign=None):
    if b - a < 0.08:
        return
    plane_y(m[color], s * (HALF_WIDTH + 0.002), a + 0.022, b - 0.02, 2.011, 3.054)
    if number:
        x = (a + b) / 2
        w = 0.142 if number.startswith("car") else 0.222
        plane_y(m["decal"], s * 1.389, x - w, x + w, 2.80, 3.015, uv(number))
    if sign:
        x = (a + b) / 2
        plane_y(m["decal"], s * 1.389, x - 0.17, x + 0.17, 2.40, 2.74, uv(sign))


def door(m, s, x, crew=False):
    w = 0.278 if crew else DOOR_HALF
    a, b = x - w, x + w
    for edge in (a, b):
        block(m["seal"], s, edge - 0.018, edge + 0.018, 1.280, 1.388, FLOOR, DOOR_TOP)
        block(m["rib"], s, edge - 0.016, edge + 0.016, 1.371, 1.393, FLOOR, DOOR_TOP)
    block(m["rib"], s, a - 0.014, b + 0.014, 1.302, 1.396, DOOR_TOP - 0.013, DOOR_TOP + 0.013)
    block(m["steel"], s, a - 0.014, b + 0.014, 1.270, 1.414, FLOOR - 0.013, FLOOR + 0.009)
    if crew:
        port(m, s, (a, b, 1.365, DOOR_TOP), (x - 0.154, x + 0.154, 2.039, 2.953, 0.025),
             outer="doorSteel", inner="doorSteel", door=True)
        for dx in (-0.211, 0.213):
            xx = x + dx
            sweep(m["chrome"], [(xx, s * 1.349, 1.53), (xx, s * 1.368, 1.56),
                               (xx, s * 1.368, 1.984), (xx, s * 1.349, 2.014)], 0.006, 6)
        for u, v in ((a, x - 0.132), (x + 0.132, b)):
            plane_y(m["doorSteel"], s * 1.353, u, v, FLOOR, 1.365)
        block(m["seal"], s, x - 0.132, x + 0.132, 1.306, 1.326, FLOOR, 1.365)
        block(m["rib"], s, x - 0.132, x + 0.132, 1.326, 1.353, 1.201, 1.219)
        plane_y(m["decal"], s * 1.354, x - 0.030, x + 0.030, 1.378, 1.438, uv("step"))
        block(m["chrome"], s, x + 0.111, x + 0.180, 1.354, 1.361, 1.894, 1.911)
        return
    for dx in (-1, 1):
        c = x + dx * 0.324
        port(m, s, (c - 0.316, c + 0.316, FLOOR, DOOR_TOP),
             (c - 0.174, c + 0.174, 2.033, 2.958, 0.075), outer="doorSteel", inner="doorSteel", door=True)
        block(m["gold"], s, x + dx * 0.019 - 0.010, x + dx * 0.019 + 0.010, 1.300, 1.358, 1.18, 3.091)
    block(m["seal"], s, x - 0.01, x + 0.01, 1.300, 1.353, 1.178, 3.09)


def panes(m, s, a, b, lo, hi, split=False):
    center = (a + b) / 2
    for u, v in ((a, center - 0.013), (center + 0.013, b)) if split else ((a, b),):
        port(m, s, (u, v, lo, hi), (u + 0.052, v - 0.052, SILL + 0.067, LINTEL - 0.083, 0.020))
    if split:
        wall(m, s, center - 0.013, center + 0.013, lo, hi)
        block(m["rib"], s, center - 0.020, center + 0.020, 1.380, 1.391, SILL + 0.039, LINTEL - 0.056)


def pushbutton(m, s, x):
    cushion(m["silver"], (x, s * 1.393, 2.24), (0.086, 0.014, 0.216), 0.006, steps=1)
    for z, radius, key in ((2.207, 0.027, "seal"), (2.207, 0.020, "gold"), (2.282, 0.012, "cyan")):
        cylinder(m[key], (x, s * 1.399, z), (x, s * (1.407 if key == "seal" else 1.412), z), radius, 12)


def sides(m, s, length, cab, number):
    start = CORNER + 0.040 if cab else 0
    keys = ("blue", "cyan", "green", "teal", "blue")
    ds = stations(cab)
    for lo, hi in ((LOWER, FLOOR), (DOOR_TOP, EAVE)):
        wall(m, s, start, length, lo, hi)
    for x in ds:
        door(m, s, x)
    if cab:
        a, b, c = start, 0.683, 1.239
        wall(m, s, a, b, FLOOR, DOOR_TOP)
        door(m, s, (b + c) / 2, True)
        wall(m, s, c, ds[0] - DOOR_HALF, FLOOR, DOOR_TOP)
        band(m, s, c, ds[0] - DOOR_HALF)
        pocket(m, s, c, ds[0] - DOOR_HALF, "blue", "car" + str(number))
        plane_y(m["decal"], s * 1.389, 0.246, 0.608, 2.555, 2.917, uv("logo"))
        if number == 1:
            x = ds[0] + DOOR_HALF + 0.33
            plane_y(m["decal"], s * 1.389, x - 0.17, x + 0.17, 1.080, 1.185, uv("sill7102"))
    else:
        end_bay(m, s, 0, ds[0] - DOOR_HALF, True, number)
    for i in range(3):
        a, b = ds[i] + DOOR_HALF, ds[i + 1] - DOOR_HALF
        u, v = a + 0.675, b - 0.675
        wall(m, s, a, b, FLOOR, 1.982)
        wall(m, s, a, b, 3.071, DOOR_TOP)
        wall(m, s, a, u, 1.982, 3.071)
        wall(m, s, v, b, 1.982, 3.071)
        panes(m, s, u, v, 1.982, 3.071, True)
        band(m, s, a, b)
        pocket(m, s, a, u, keys[i + 1], NUMBERS[number - 1] if s > 0 and i == 0 else None)
        pocket(m, s, v, b, keys[i + 1], NUMBERS[number - 1] if s < 0 and i == 2 else None)
    end_bay(m, s, ds[-1] + DOOR_HALF, length, False, number)
    for x in ds:
        side = s if x == ds[0] and s < 0 or x == ds[-1] and s > 0 else -s
        pushbutton(m, s, x + side * 0.87)
    for z in (1.105, 3.222, 3.303, 3.401):
        rail_rib(m, s, start, length, z)
    for a, b in zip([start, *(ds + DOOR_HALF)], [*(ds - DOOR_HALF), length]):
        if cab and a == start:
            a = 1.241
        for z in (1.230, 1.306, 1.384, 1.464, 1.549):
            rail_rib(m, s, a + 0.014, b - 0.014, z)
    status_x = length / 2 - s * 0.57
    block(m["cabTrim"], s, status_x - 0.329, status_x + 0.329, 1.383, 1.408, 3.188, 3.308)
    plane_y(m["destination"], s * 1.409, status_x - 0.307, status_x + 0.307, 3.204, 3.287, uv("side"))
    for x in (5.72, 14.38):
        block(m["silver"], s, x - 0.158, x + 0.158, 1.380, 1.402, 3.212, 3.322)
        for k in range(5):
            block(m["steel"], s, x - 0.122, x + 0.122, 1.401, 1.404, 3.228 + k * 0.013, 3.232 + k * 0.013)
    for x, dx in ((0.887 if cab else start + 0.29, -1), (length - 0.265, 1)):
        cushion(m["silver"], (x, s * 1.3945, 3.349), (0.214, 0.080, 0.121), 0.030, steps=1)
        p = (x + dx * 0.071, s * 1.410, 3.331)
        cylinder(m["cabTrim"], p, (p[0] + dx * 0.037, p[1], p[2]), 0.021, 12)


def rail_rib(m, s, a, b, z):
    lip = [(1.383, -0.013), (1.403, -0.004), (1.403, 0.004), (1.383, 0.013)]
    for (y0, z0), (y1, z1) in zip(lip, lip[1:]):
        n = unit(np.array([0, s * (z1 - z0), y0 - y1]))
        quad(m["rib"], [(a, s*y0, z+z0), (b, s*y0, z+z0), (b, s*y1, z+z1), (a, s*y1, z+z1)], n)


def end_bay(m, s, a, b, first, number):
    if first:
        u, v = a + 0.143, b - 0.655
        pa, pb = v, b
    else:
        u, v = a + 0.655, b - 0.143
        pa, pb = a, u
    wall(m, s, a, b, FLOOR, 1.982)
    wall(m, s, a, b, 3.071, DOOR_TOP)
    wall(m, s, a, u, 1.982, 3.071)
    wall(m, s, v, b, 1.982, 3.071)
    panes(m, s, u, v, 1.982, 3.071)
    band(m, s, a, b)
    access = (number == 2 and not first) or (number == 3 and first)
    show_car = (number == 2 and first) or (number in (3, 4) and not first and number != 4)
    pocket(m, s, pa, pb, "blue", "car" + str(number) if show_car else None, "access" if access else None)


def cooler(m, x, reverse):
    a, b = x - 1.125, x + 1.125
    bottom, top = 3.631, 4.048
    box(m["steel"], a + 0.075, b - 0.075, -0.711, 0.711, bottom - 0.017, bottom + 0.037)
    p = np.array([[-0.780, bottom], [-0.713, 3.806], [-0.483, top - 0.015], [-0.432, top],
                  [0.432, top], [0.483, top - 0.015], [0.713, 3.806], [0.780, bottom]])
    for k, (j, q) in enumerate(zip(p[:-1], p[1:])):
        verts = xyz([a, b, b, a], [j[0], j[0], q[0], q[0]], [j[1], j[1], q[1], q[1]])
        delta = q - j
        quad(m["cooler"], verts, unit(np.array([0, -delta[1], delta[0]])))
    for xx, sign in ((a, -1), (b, 1)):
        fill(m["cooler"], xyz(xx, *p.T), (sign, 0, 0))
    for fan in (x - 0.49, x + 0.49):
        cylinder(m["seal"], (fan, 0, top), (fan, 0, top + 0.001), 0.319, 28)
        for dy in np.linspace(-0.29, 0.29, 15):
            dx = np.sqrt(0.308**2 - dy**2)
            box(m["cooler"], fan - dx, fan + dx, dy - 0.004, dy + 0.004, top + 0.001, top + 0.002)
    left, right = (x - 1.06, x - 0.12) if reverse else (x + 0.12, x + 1.06)
    for s in (-1, 1):
        lo, hi = ((s * 0.706, 3.824), (s * 0.526, 3.987))
        quad(m["seal"], [(left, *lo), (right, *lo), (right, *hi), (left, *hi)], (0, s*0.75, 0.66))
        for t in np.linspace(0.05, 0.95, 10):
            y, z = np.array(lo)*(1-t) + np.array(hi)*t + (s * 0.005, 0.004)
            cylinder(m["steel"], (left, y, z), (right, y, z), 0.004, 5, False)
        for xx in np.linspace(left, right, 21):
            cylinder(m["steel"], (xx, lo[0] + s*0.006, lo[1] + 0.005),
                     (xx, hi[0] + s*0.006, hi[1] + 0.005), 0.002, 5, False)


def roof(m, length, cab, reverse_coolers):
    arc = crown()
    n = unit(xyz(0, -np.gradient(arc[:, 1]), np.gradient(arc[:, 0])))
    contour = xyz(0, *arc.T)
    start = (0.017 * (arc[:, 1] - 1.16)
             + CORNER * np.clip((np.abs(arc[:, 0]) - FACE_HALF) / (HALF_WIDTH - FACE_HALF), 0, 1)) if cab else 0
    p = np.stack([xyz(start, *arc.T), contour + [length, 0, 0]])
    m["roof"].add(p, np.broadcast_to(n, p.shape), None, grid_idx(2, len(arc)))
    for s in (-1, 1):
        for y in np.linspace(0.17, 1.12, 7):
            h = np.interp(s * y, arc[:, 0], arc[:, 1])
            cylinder(m["roof"], (0.05 if cab else 0, s * y, h), (length, s * y, h), 0.009, 6, False)
    for i, x in enumerate((3.080, 7.891, 12.702, 17.513) if cab else (2.075, 6.886, 11.697, 14.229)):
        cooler(m, x, reverse_coolers)
    if cab:
        cylinder(m["steel"], (0.55, 0, 3.652), (0.55, 0, 3.787), 0.058, 12)
        cylinder(m["blue"], (0.55, 0, 3.787), (0.55, 0, 3.932), 0.022, 12)
    for x in (length,) if cab else (0, length):
        end_wall(m, x, x == 0, arc)


def end_wall(m, x, inward_end, arc=None, closed=False):
    s = -1 if inward_end else 1
    arc = crown() if arc is None else arc
    fill(m["panel"], xyz(x, *arc.T), (s, 0, 0))
    y = 0 if closed else 0.585
    for a, b in ((-HALF_WIDTH, -y), (y, HALF_WIDTH)):
        box(m["panel"], x - 0.022, x + 0.022, a, b, LOWER, EAVE)
    if not closed:
        box(m["seal"], x - 0.03, x + 0.03, -0.588, 0.588, 3.22, EAVE)
        box(m["floor"], x - 0.035, x + 0.035, -0.588, 0.588, LOWER, FLOOR)
