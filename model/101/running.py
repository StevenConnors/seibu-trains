"""FS072/372 silhouettes on Laview wheelsets and separate equipment by car."""

from collections import defaultdict
import numpy as np
from parts import Mesh, MOTOR, block, cylinder, sweep
from surfaces import instance
import gear


def bogie(m, center):
    truck = defaultdict(Mesh)
    gear.bogie(truck, 0)
    for key, mesh in truck.items():
        p, n, uv, i = mesh.arrays()
        p[:, 0] *= 1.1 / 1.085
        m[key].add(p + [center, 0, 0], n, uv, i)
    for s in (-1, 1):
        y = s * 1.061
        profile = [
            (-1.423, 0.707),
            (-0.916, 0.711),
            (-0.685, 0.518),
            (-0.525, 0.397),
            (0.525, 0.397),
            (0.685, 0.518),
            (0.916, 0.711),
            (1.423, 0.707),
        ]
        sweep(m["truck"], [(center + dx, y, z) for dx, z in profile], 0.075, 6)
        for direction in (-1, 1):
            x = center + direction * 1.1
            cylinder(m["truck"], (x, y, 0.43), (x, 1.12 * s, 0.43), 0.163, 12)
            cylinder(m["equipment"], (x, s * 1.12, 0.43), (x, s * 1.146, 0.43), 0.107, 10)
            for step in (-1, 1):
                rod = x + step * 0.166
                cylinder(m["truck"], (rod, y, 0.708), (rod, y, 0.328), 0.044, 7)
                cylinder(
                    m["steel"],
                    (x + step * 0.068, s * 1.143, 0.43),
                    (x + step * 0.068, s * 1.158, 0.43),
                    0.019,
                    6,
                )
            pivot = center + direction * 0.59
            cylinder(m["equipment"], (pivot, y, 0.417), (x, y, 0.625), 0.058, 6)
            cylinder(m["steel"], (pivot, y, 0.454), (pivot, s * 1.16, 0.454), 0.058, 8)
            cylinder(m["truck"], (x, y, 0.291), (pivot, y, 0.337), 0.021, 6)
        for z in (0.752, 0.81, 0.868):
            cylinder(m["grime"], (center, s * 0.921, z), (center, s * 0.921, z + 0.045), 0.261, 16)


def cabinet(m, s, x, length, base, key="truck", vents=False):
    z = (base + 0.851) / 2
    block(m[key], (x, s * 0.819, z), (length, 0.617, 0.851 - base))
    for dx in (length / 2 - 0.066, 0.066 - length / 2):
        block(m["equipment"], (x + dx, s * 0.863, 0.88), (0.047, 0.591, 0.145))
        for h in (0.766, base + 0.076):
            block(m["steel"], (x + dx, s * 1.142, h), (0.041, 0.027, 0.061))
    if vents:
        for h in np.linspace(base + 0.062, 0.733, 9):
            block(m["cabTrim"], (x, s * 1.129, h), (length - 0.236, 0.012, 0.019))
    else:
        block(m["alloy"], (x, s * 1.131, z), (0.121, 0.011, 0.045))
        block(m["cabTrim"], (x, s * 1.14, z), (0.087, 0.01, 0.018))


def reservoir(m, s, x):
    cylinder(m["equipment"], (x - 0.592, s * 0.873, 0.608), (x + 0.592, s * 0.873, 0.608), 0.191, 18)
    for d in (-1, 1):
        a = x + d * 0.39
        cylinder(m["truck"], (a, s * 0.873, 0.608), (a + 0.044, s * 0.873, 0.608), 0.209, 14)
        block(m["truck"], (a, s * 0.874, 0.8), (0.039, 0.32, 0.251))
        cylinder(
            m["grime"], (x + d * 0.592, s * 0.873, 0.608), (x + d * 0.741, s * 0.873, 0.739), 0.029, 8
        )


def underfloor(m, num, end):
    block(m["under"], (end / 2, 0, 0.918), (end - 0.136, 2.011, 0.073))
    for s in (-1, 1):
        for y in (0.733, 0.887, 1.021):
            cylinder(m["equipment"], (0.472, s * y, 0.867), (end - 0.352, s * y, 0.867), 0.026, 7)
        if num in (1, 4):
            for x, w, z in [
                (5.31, 0.721, 0.469),
                (6.021, 0.594, 0.552),
                (9.25, 1.04, 0.388),
                (12.293, 0.951, 0.417),
                (13.07, 0.486, 0.483),
                (14.04, 0.544, 0.571),
            ]:
                cabinet(m, s, x, w, z)
            reservoir(m, s, 7.144)
            for x in (5.84, 10.15, 13.489):
                sweep(
                    m["grime"],
                    [
                        (x, s * 0.923, 0.914),
                        (x + 0.021, s * 0.942, 0.463),
                        (x + 0.173, s * 0.968, 0.412),
                        (x + 0.372, s * 0.961, 0.548),
                        (x + 0.425, s * 0.896, 0.907),
                    ],
                    0.018,
                    7,
                )
        if num == 2:
            for i in range(10):
                x = 5.17 + 0.946 * i
                if x + 0.468 < end:
                    cabinet(m, s, x, 0.916, 0.296 if i < 6 else 0.39, vents=i % 4 != 0)
        if num == 3:
            reservoir(m, s, 5.828)
            for x, w, h, k in [
                (7.026, 0.926, 0.376, "alloy"),
                (7.91, 0.818, 0.376, "alloy"),
                (8.631, 0.576, 0.376, "alloy"),
                (9.447, 0.91, 0.326, "inverter"),
                (10.466, 1.074, 0.421, "inverter"),
                (11.397, 0.715, 0.559, "inverter"),
                (12.146, 0.694, 0.397, "roofBox"),
                (14.126, 1.15, 0.496, "truck"),
            ]:
                cabinet(m, s, x, w, h, k)
            for h in np.linspace(0.45, 0.779, 8):
                block(m["cabTrim"], (6.556, s * 0.812, h), (0.022, 0.47, 0.017))
            block(m["truck"], (10.391, s * 0.77, 0.384), (1.205, 0.602, 0.09))


def collectors(m, cut, end):
    collector = defaultdict(Mesh)
    gear.pantograph(collector)
    for s in (-1, 1):
        for x in (1.763, 3.127):
            cylinder(collector["roofBox"], (x, s * 0.408, 3.6), (x, s * 0.408, 3.724), 0.101, 10)
        for x in (2.84, 3.08):
            sweep(
                collector["steel"],
                [
                    (x, s * 0.721, 5.122),
                    (x, s * 0.858, 5.087),
                    (x, s * 0.91, 5.025),
                    (x, s * 0.947, 4.926),
                ],
                0.014,
                7,
            )
            cylinder(collector["amber"], (x, s * 0.94, 4.947), (x, s * 0.951, 4.909), 0.016, 7)
        cylinder(collector["alloy"], (1.63, s * 0.089, 4.5), (1.63, s * 0.104, 4.5), 0.042, 9)
        for y in (0.59, 0.694):
            cylinder(m["steel"], (0.2, s * y, 3.659), (end - 0.152, s * y, 3.659), 0.021, 9)
        for x in np.arange(0.63, end - 0.6, 1.19):
            block(m["roofBox"], (x, s * 0.641, 3.628), (0.071, 0.172, 0.055))
    instance(m, collector, [0.37, 0, -0.02])
    if not cut:
        instance(m, collector, [MOTOR - 0.37, 0, -0.02], reverse=True)


def running(m, num, end, cut):
    bogie(m, 2.906 if num in (1, 4) else 2.8523)
    if not cut:
        bogie(m, end - 2.8523)
    underfloor(m, num, end)
    if num == 2:
        collectors(m, cut, end)
