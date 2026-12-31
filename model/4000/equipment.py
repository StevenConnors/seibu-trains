"""Re-space the Laview running gear for the 4000 and fit the central AC."""

from collections import defaultdict

import gear
import numpy as np
from build_laview import Mesh, cylinder, grid_idx
from panels import LENGTH, crown, solid
from surfaces import cushion, instance, sweep, unit, xyz

GAP = 20 - LENGTH


def templates():
    bogie = defaultdict(Mesh)
    gear.bogie(bogie, 0)
    # Stretch the axle centres to a 2.2 m wheelbase.
    for mesh in bogie.values():
        for p in mesh.p:
            p[:, 0] += np.clip(p[:, 0] / 0.55, -1, 1) * 0.015
    for s in (-1, 1):
        # FS072/372-style pedestal side frame around the journal boxes.
        y = s * 1.006
        sweep(
            bogie["cast"],
            [
                (-1.47, y, 0.51),
                (-1.32, y, 0.735),
                (-0.92, y, 0.735),
                (-0.57, y, 0.479),
                (0.57, y, 0.479),
                (0.92, y, 0.735),
                (1.32, y, 0.735),
                (1.47, y, 0.51),
            ],
            0.099,
        )
        for x in (-1.1, 1.1):
            for d in (-0.183, 0.183):
                solid(bogie, "cast", x + d, y, 0.554, 0.066, 0.103, 0.369)
            cylinder(bogie["cast"], (x, y, 0.434), (x, 1.096 * s, 0.434), 0.126, 14)
            cylinder(bogie["steel"], (x, 1.096 * s, 0.434), (x, 1.121 * s, 0.434), 0.085, 14)
            for a in np.linspace(0, 2 * np.pi, 5, endpoint=False):
                bx = x + 0.055 * np.cos(a)
                bz = 0.434 + 0.055 * np.sin(a)
                cylinder(bogie["equipment"], (bx, 1.121 * s, bz), (bx, 1.136 * s, bz), 0.012, 6)
            for t in (-1, 1):
                solid(bogie, "equipment", x + t * 0.355, s * 0.813, 0.39, 0.063, 0.19, 0.271)
                sweep(
                    bogie["cast"],
                    [
                        (x + t * 0.355, s * 0.879, 0.39),
                        (x + t * 0.338, s * 1.009, 0.397),
                        (x + t * 0.241, s * 1.009, 0.664),
                    ],
                    0.02,
                    5,
                )
        for x in (-0.512, 0.512):
            for z in np.arange(0.493, 0.752, 0.049):
                cylinder(bogie["under"], (x, y - 0.089 * s, z), (x, y - 0.089 * s, z + 0.036), 0.151, 14)
        solid(bogie, "cast", 0, 1.078 * s, 0.53, 0.89, 0.037, 0.133)
        solid(bogie, "equipment", 0, 1.099 * s, 0.536, 0.573, 0.018, 0.065)
    panto = defaultdict(Mesh)
    gear.pantograph(panto)
    bellows = defaultdict(Mesh)
    gear.gangway(bellows, GAP)
    for mesh in bellows.values():
        for p in mesh.p:
            p[:, 1] *= 0.52
    return bogie, panto, bellows


def cooler_profile():
    # Rounded transverse section and paired fan and grille assemblies.
    t = np.linspace(-np.pi / 2, np.pi / 2, 25)
    y = 0.902 * np.sin(t)
    z = 4.065 - 0.113 * np.sin(t) ** 2 - 0.092 * (1 - np.cos(t))
    y = np.r_[y[0], y, y[-1]]
    z = np.r_[3.619, z, 3.619]
    return y, z


def cooler(m, x):
    y, z = cooler_profile()
    ends = (x - 1.84, x + 1.84)
    p = np.stack([xyz(q, y, z) for q in ends])
    normals = unit(xyz(0, -np.gradient(z), np.gradient(y)))
    m["roof"].add(p, np.tile(normals, (2, 1, 1)), None, grid_idx(2, len(y)))
    for end, d in zip(ends, (1, -1)):
        p = np.vstack(([end, 0, 3.61], xyz(end, y, z)))
        i = np.arange(1, len(y))
        m["roof"].add(p, np.tile([-d, 0, 0], (len(p), 1)), None, np.c_[i * 0, i, i + 1])
        for s in (-1, 1):
            for dx in (0.219, 0.711):
                solid(m, "cabTrim", end + d * dx, s * 0.904, 3.761, 0.383, 0.009, 0.15)
                for h in np.arange(3.7, 3.84, 0.031):
                    solid(m, "roof", end + d * dx, s * 0.914, h, 0.393, 0.018, 0.012)
                for t in (-0.127, 0, 0.127):
                    solid(m, "roof", end + d * dx + t, s * 0.917, 3.761, 0.011, 0.012, 0.151)
            for a in (1.106, 1.56):
                solid(m, "steel", end + d * a, s * 0.907, 3.76, 0.012, 0.014, 0.197)
            for a in np.linspace(0.086, 0.804, 15):
                sweep(
                    m["equipment"],
                    [
                        (end + d * a, s * 0.876, 3.893),
                        (end + d * a, s * 0.74, 3.963),
                        (end + d * a, s * 0.579, 4.003),
                    ],
                    0.013,
                    5,
                )
        fan = end + d * 0.605
        cylinder(m["cabTrim"], (fan, 0, 4.017), (fan, 0, 4.064), 0.41, 32)
        for offset in np.linspace(-0.38, 0.38, 14):
            r = np.sqrt(0.41**2 - offset**2)
            cylinder(m["brushed"], (fan - r, offset, 4.07), (fan + r, offset, 4.07), 0.01, 6)
    solid(m, "equipment", x, 0, 3.647, 3.806, 1.905, 0.087)
    for s in (-1, 1):
        solid(m, "steel", x, s * 1.003, 3.604, 4.78, 0.197, 0.037)
        for q in np.linspace(x - 2.3, x + 2.3, 18):
            solid(m, "roof", q, s * 1.016, 3.633, 0.025, 0.167, 0.021)


def underside(m, car, dining):
    for s in (-1, 1):
        cylinder(m["cast"], (0.44, s * 1.201, 0.915), (19.24, s * 1.201, 0.915), 0.032, 8)
        cylinder(m["under"], (0.67, s * 1.122, 0.894), (19.14, s * 1.122, 0.894), 0.047, 8)
        for a in (5.65, 9.77, 12.97):
            sweep(
                m["cabTrim"],
                [
                    (a, s * 0.96, 0.94),
                    (a + 0.16, s * 1.04, 0.42),
                    (a + 0.336, s * 1.025, 0.388),
                    (a + 0.438, s * 0.976, 0.914),
                ],
                0.027,
                6,
            )
        if car == 2 and s == 1:
            for x in np.linspace(5.5, 13.86, 17):
                solid(m, "cast", x, 0.848, 0.562, 0.442, 0.615, 0.58)
                solid(m, "cabTrim", x, 1.16, 0.558, 0.362, 0.011, 0.483)
                for h in np.linspace(0.414, 0.738, 6):
                    solid(m, "steel", x, 1.179, h, 0.365, 0.027, 0.021)
            continue
        if car in (1, 4):
            boxes = [
                (6.48, 0.48, 0.55),
                (7.32, 0.411, 0.65),
                (8.67, 1.36, 0.537),
                (10.24, 0.953, 0.708),
                (11.98, 0.806, 0.478),
            ]
        else:
            boxes = [
                (5.53, 0.582, 0.56),
                (6.836, 1.8, 0.731),
                (9.22, 2.648, 0.647),
                (11.4, 1.37, 0.705),
                (12.636, 0.754, 0.642),
                (13.58, 0.741, 0.544),
            ]
        for j, (x, w, h) in enumerate(boxes):
            if s > 0:
                x = LENGTH - x
            mat = "cast" if j % 2 == 0 else "equipment"
            solid(m, mat, x, s * 0.728, 0.95 - h / 2, w, 0.834, h)
            solid(m, "steel", x, s * 1.156, 0.938 - h / 2, w - 0.044, 0.022, h - 0.073)
            solid(m, mat, x, s * 1.173, 0.943 - h / 2, w - 0.056, 0.017, h - 0.083)
            if j == 3:
                solid(m, "warning", x, s * 1.19, 0.621, 0.175, 0.018, 0.106)
            elif j == 1:
                for dx in np.arange(0.11, w - 0.04, 0.095):
                    solid(m, "cabTrim", x - w / 2 + dx, s * 1.192, 0.623, 0.037, 0.041, 0.389)
        if car == 3 or (car == 4 and dining):
            cylinder(m["cast"], (10.4, s * 0.344, 0.537), (13.6, s * 0.344, 0.537), 0.268, 18)
            for x in (10.597, 13.385):
                cylinder(m["equipment"], (x, s * 0.344, 0.537), (x + 0.059, s * 0.344, 0.537), 0.288, 18)


def fit(m, car, dining, parts):
    bogie, panto, bellows = parts
    for x in (LENGTH / 2 - 6.8, LENGTH / 2 + 6.8):
        instance(m, bogie, [x, 0, 0])
    if car != 4:
        instance(m, bellows, [LENGTH, 0, 0])
    underside(m, car, dining)
    # Thin transverse seams in the roof membrane, leaving the AC and fan platform clear.
    y = np.linspace(-1.396, 1.396, 29)
    for seam in (1.94, 4.17, 6.36, 12.59, 14.88, 17.02, 18.97):
        sweep(m["equipment"], xyz(seam, y, crown(y) + 0.001), 0.006, 4)
    if dining and car == 3:
        solid(m, "steel", 4.84, 0, 3.752, 6.241, 1.51, 0.281)
        for s in (-1, 1):
            for x in np.arange(1.788, 7.881, 0.078):
                solid(m, "equipment", x, 0.758 * s, 3.779, 0.027, 0.021, 0.211)
    cooler(m, 9.55 if car in (1, 3, 4) else 10)
    if car in (1, 4):
        for z, r in [(3.667, 0.132), (3.695, 0.105), (3.718, 0.095)]:
            cylinder(m["brass" if dining else "cast"], (1.124, 0, z), (1.124, 0, z + 0.027), r, 18)
        cylinder(m["steel"], (1.124, 0, 3.658), (1.124, 0, 3.736), 0.088, 14)
        cylinder(m["aerial"], (1.124, 0, 3.727), (1.145, 0, 3.98), 0.049, 10)
        cushion(m["aerial"], [1.257, 0, 3.982], [0.312, 0.094, 0.054], 0.021, steps=1)
    elif car == 2:
        for x, reverse in ((0.184, False), (LENGTH - 0.184, True)):
            instance(m, panto, [x, 0, -0.039], reverse=reverse)
            d = -1 if reverse else 1
            for y in (-0.6, 0.6):
                cylinder(m["steel"], (x + 0.051 * d, y, 3.759), (x + 5.269 * d, y, 3.759), 0.021, 9)
                for a in (0.29, 1.34, 2.36, 3.57, 4.542, 5.201):
                    solid(m, "cabTrim", x + a * d, y, 3.684, 0.092, 0.12, 0.16)
            solid(m, "steel", x + 5.98 * d, 0, 3.76, 1.361, 0.961, 0.229)
        for y in (0.249, 0.352):
            cylinder(m["cabTrim"], (0.191, y, 3.693), (LENGTH - 0.127, y, 3.693), 0.019, 6)
        for x in (4.441, 14.999):
            for s in (-1, 1):
                for h in np.arange(3.682, 3.883, 0.047):
                    cylinder(m["insul"], (x, s * 0.463, h), (x, s * 0.463, h + 0.028), 0.077, 12)
                sweep(
                    m["equipment"],
                    [
                        (x - 0.995, s * 0.547, 3.782),
                        (x, s * 0.461, 3.914),
                        (x + 0.543, s * 0.379, 3.916),
                        (x + 0.715, s * 0.291, 3.721),
                    ],
                    0.021,
                    8,
                )
    if car == 1:
        solid(m, "equipment", 18.905, 0.743, 0.7, 1.029, 0.873, 0.48)
        for a in (18.481, 19.303):
            solid(m, "cast", a, 0.743, 0.684, 0.063, 0.909, 0.497)
    elif car == 3:
        for s in (-1, 1):
            for a in (7.084, 7.562, 8.033):
                cylinder(m["cabTrim"], (a, s * 0.981, 0.546), (a, s * 1.241, 0.546), 0.193, 14)
                cylinder(m["cast"], (a, s * 1.232, 0.546), (a, s * 1.268, 0.546), 0.145, 14)
                solid(m, "equipment", a, 1.271 * s, 0.545, 0.187, 0.021, 0.028)
