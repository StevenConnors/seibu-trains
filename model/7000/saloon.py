"""Tokyu red benches, facing end bays and Seibu priority areas."""

import numpy as np

from build_laview import box, cylinder, grid_idx
from coach import DOOR_HALF, INTERDOOR, stations
from geometry import FLOOR, plane_y
from paint import uv
from surfaces import cushion, sweep, unit, xyz


def upholstery(mesh, x, side, width, count):
    t = np.linspace(0, 1, 9)
    dip = 0.014 * np.cos(np.pi * t) ** 8 - 0.012 * np.sin(np.pi * t) ** 2
    sections = [
        (0.794, 1.47), (0.730, 1.49), (0.707, 1.55), (0.729, 1.603),
        (0.813, 1.637 - dip), (1.00, 1.618 - dip), (1.095, 1.602),
        (1.078 + dip, 1.645), (1.059 + dip, 1.775), (1.102 + dip, 1.937),
        (1.150, 1.990), (1.206, 1.981), (1.245, 1.939), (1.249, 1.47),
    ]
    pitch = width / count
    for i in range(count):
        u = x - width/2 + pitch*i + 0.003 + (pitch-0.006)*t
        p = np.stack([xyz(u, side * y, z) for y, z in sections])
        n = unit(-side * np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1)))
        mesh.add(p, n, None, grid_idx(*p.shape[:2]))


def divider(m, x, s):
    cushion(m["steel"], (x, s * 0.991, 1.602), (0.050, 0.573, 0.801), 0.023, steps=1)
    cushion(m["wood"], (x, s * 0.990, 1.699), (0.055, 0.518, 0.587), 0.026, steps=1)
    sweep(m["chrome"], [(x, s * 1.25, 1.987), (x, s * 0.790, 1.987), (x, s * 0.738, 2.016),
                       (x, s * 0.707, 2.066), (x, s * 0.707, 3.296)], 0.017, 9)
    cylinder(m["chrome"], (x, s * 0.707, 2.865), (x, s * 1.272, 2.865), 0.014, 8)


def bench(m, x, s, width, count):
    a, b = x - width / 2, x + width / 2
    box(m["doorSteel"], a, b, *sorted((s * 0.837, s * 1.245)), 1.198, 1.515)
    for z in np.linspace(1.256, 1.371, 6):
        box(m["cabTrim"], a+0.11, b-0.11, *sorted((s*0.829, s*0.838)), z, z+0.006)
    box(m["cabTrim"], a, b, *sorted((s * 1.23, s * 1.25)), 1.49, 1.93)
    upholstery(m["seat"], x, s, width, count)
    for edge in (a, b):
        divider(m, edge, s)


def box_seats(m, a, b, s):
    for x, direction in ((a + 0.20, 1), (b - 0.20, -1)):
        y = s * 0.927
        box(m["steel"], x - 0.147, x + 0.147, y - 0.401, y + 0.35, FLOOR, 1.498)
        cushion(m["linen"], (x - direction * 0.172, y, 1.660), (0.138, 0.813, 0.817), 0.043, steps=1)
        cushion(m["seat"], (x + direction * 0.013, y, 1.562), (0.487, 0.816, 0.146), 0.049, steps=1)
        cushion(m["seat"], (x - direction * 0.113, y, 1.789), (0.130, 0.814, 0.430), 0.057,
                rake=-direction * 0.11, steps=1)
        box(m["seal"], x - 0.155, x + 0.095, y - s * 0.418 - 0.021, y - s * 0.418 + 0.021, 1.658, 1.683)


def strap(m, x, y, z, priority, transverse=False):
    color = "orange" if priority else "white"
    box(m["hanger"], x - 0.011, x + 0.011, y - 0.009, y + 0.009, z - 0.154, z)
    t = [(0, 0, -0.151), (-0.062, 0, -0.240), (-0.049, 0, -0.264), (0.049, 0, -0.264),
         (0.062, 0, -0.240), (0, 0, -0.151)]
    if transverse:
        t = [(b, a, h) for a, b, h in t]
    sweep(m[color], np.asarray(t) + (x, y, z), 0.009, 5)


def interior(m, cab, length, number):
    start = 1.855 if cab else 0.018
    box(m["floor"], start, length - 0.018, -1.281, 1.281, 1.092, FLOOR)
    box(m["linen"], start, length, -1.276, 1.276, 3.305, 3.345)
    box(m["steel"], start, length, -0.162, 0.162, 3.281, 3.305)
    for y in np.linspace(-0.14, 0.14, 13):
        box(m["doorSteel"], start, length, y - 0.008, y + 0.008, 3.274, 3.287)
    ds = stations(cab)
    cylinder(m["chrome"], (start, 0, 3.13), (length - 0.11, 0, 3.13), 0.014, 9)
    for x in np.arange(start + 0.64, length - 0.32, 0.58):
        strap(m, x, 0, 3.126, False, transverse=True)
    for s in (-1, 1):
        y = s * 0.603
        for a in np.arange(start + 0.045, length - 0.10, 2.15):
            box(m["cove"], a, min(a + 1.98, length - 0.05), y - 0.028, y + 0.028, 3.246, 3.283)
        cylinder(m["chrome"], (start, s * 0.739, 2.985), (length - 0.11, s * 0.739, 2.985), 0.016, 9)
        for i, x in enumerate(ds):
            if i < 3:
                middle = x + INTERDOOR / 2
                bench(m, middle, s, INTERDOOR - 2 * DOOR_HALF - 0.113, 7)
                for xx in np.linspace(middle - 1.43, middle + 1.43, 9):
                    strap(m, xx, s * 0.739, 2.976, False)
                for xx in np.linspace(middle - 1.53, middle + 1.53, 59):
                    cylinder(m["chrome"], (xx, s * 0.820, 2.827), (xx, s * 1.258, 2.827), 0.003, 5)
                for yy in np.linspace(0.82, 1.255, 11):
                    radius = 0.013 if yy == 0.82 or yy == 1.255 else 0.003
                    cylinder(m["chrome"], (middle - 1.56, s * yy, 2.827),
                             (middle + 1.56, s * yy, 2.827), radius, 6)
            y0 = s * 1.216
            box(m["linen"], x - 0.59, x + 0.59, y0 - 0.075, y0 + 0.075, 3.078, 3.237)
            box(m["steel"], x - 0.36, x + 0.36, y0 - 0.082, y0 + 0.082, 3.105, 3.179)
            box(m["offSign"], x - 0.32, x + 0.32, y0 - 0.085, y0 + 0.085, 3.117, 3.167)
            b = x + (0.87 if i < 3 else -0.87)
            cushion(m["doorSteel"], (b, s*1.273, 2.23), (0.076, 0.029, 0.254), 0.008, steps=1)
            for z, color in ((2.171, "green"), (2.275, "gold")):
                cylinder(m["seal"], (b, s*1.261, z), (b, s*1.251, z), 0.027, 12)
                cylinder(m[color], (b, s*1.254, z), (b, s*1.246, z), 0.020, 12)
    for first in (True, False) if not cab else (False,):
        a, b = (0.213, ds[0] - DOOR_HALF - 0.064) if first else (ds[-1] + DOOR_HALF + 0.064, length - 0.213)
        access = number == 2 and not first or number == 3 and first
        priority = not access
        box_side = -1 if first else 1
        box_seats(m, a, b, box_side)
        y = -box_side
        if access:
            cylinder(m["chrome"], (a + 0.18, y * 1.214, 2.00), (b - 0.18, y * 1.214, 2.00), 0.020, 8)
        else:
            bench(m, (a + b) / 2, y, b - a, 3)
        for s in (-1, 1):
            for xx in np.linspace(a + 0.23, b - 0.23, 3):
                strap(m, xx, s * 0.739, 2.976, priority)
            if priority:
                x = (a + b) / 2
                plane_y(m["decal"], s * 1.291, x - 0.257, x + 0.257, 2.57, 2.75,
                        uv("woodsign"), inward=True)
    for x in (length - 0.055,) if cab else (0.055, length - 0.055):
        for s in (-1, 1):
            a, b = sorted((s * 0.584, s * 1.27))
            box(m["wood"], x - 0.026, x + 0.026, a, b, FLOOR, 3.296)
            cylinder(m["chrome"], (x, s * 0.612, 1.41), (x, s * 0.612, 2.52), 0.014, 8)
