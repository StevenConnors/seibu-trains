"""Roof, bolsters, electrical equipment and the single-arm current collectors."""

from collections import defaultdict

import numpy as np
import gear
from build_laview import Mesh, box, cylinder
from surfaces import sweep, xyz, strip, cushion, instance


def truck():
    m = defaultdict(Mesh)
    gear.bogie(m, 0)
    # Convert the shared Laview bogie proportions to the 2,200 mm wheelbase.
    for mesh in m.values():
        for p in mesh.p:
            # Move the axles while retaining circular tread profiles.
            p[:, 0] += 0.015 * np.clip(p[:, 0] / 0.49, -1, 1)
    for s in (-1, 1):
        y = 0.994 * s
        for d in [-1, 1]:
            sweep(
                m["equipment"],
                [(0, y, 0.351), (0.43 * d, y, 0.354), (0.83 * d, y, 0.655), (d * 1.31, y, 0.656)],
                0.099,
                8,
            )
            cylinder(m["seal"], (d * 1.03, y, 0.759), (d * 1.03, y, 0.914), 0.175, 10)
            x = 1.10 * d
            cylinder(m["dust"], (x, s * 1.084, 0.43), (x, s * 1.094, 0.43), 0.051, 12)
            box(m["equipment"], x - 0.167, x + 0.167, y - 0.112, y + 0.115, 0.574, 0.641)
            outer = 1.46 * d
            for h in (0.345, 0.698):
                cylinder(m["dust"], (outer, y, h), (outer, y + 0.137 * s, h), 0.042, 8)
            sweep(
                m["equipment"],
                [(x, y, 0.326), (outer, y, 0.345), (outer, y, 0.698), (x, y, 0.81)],
                0.043,
                6,
            )
            sweep(
                m["cabTrim"],
                [
                    (0.27 * d, s * 1.125, 0.733),
                    (0.63 * d, s * 1.119, 0.512),
                    (x, s * 1.112, 0.537),
                    (outer, s * 1.114, 0.827),
                ],
                0.016,
                6,
            )
            cylinder(m["equipment"], (0.32 * d, y, 0.331), (0.43 * d, y, 0.757), 0.072, 10)
            box(m["dust"], 0.36 * d - 0.09, 0.36 * d + 0.09, y - 0.07, y + 0.07, 0.742, 0.786)
        cylinder(m["equipment"], (0, y, 0.812), (0, y, 1.012), 0.171, 12)
        for h in (0.7, 0.771, 0.857):
            cylinder(m["cabTrim"], (0, y, h), (0, y, h + 0.067), 0.214, 18)
    return m


def plant(m, a, b, half):
    # Rounded cooler cover with sloping end caps, inlet screens and fan guards.
    y = np.array(
        [-0.927, -0.924, -0.89, -0.835, -0.718, -0.532, 0, 0.532, 0.718, 0.835, 0.89, 0.924, 0.927]
    )
    z = np.array([3.593, 3.864, 3.95, 4.008, 4.039, 4.05, 4.055, 4.05, 4.039, 4.008, 3.95, 3.864, 3.593])
    ends = [(a, 1)] if half else [(a, 1), (b, -1)]
    for x, d in ends:
        end = x + d * 0.376
        t = np.linspace(0, 1, 6)
        for i, j in zip(t, t[1:]):
            strip(
                m["roof"],
                xyz(x + 0.38 * d * i, y, 3.59 + i * (z - 3.59)),
                xyz(x + 0.38 * d * j, y, 3.59 + j * (z - 3.59)),
                [-d, 0, 0.81],
            )
        left, right = sorted([end, end + d * 0.804])
        for s in (-1, 1):
            yy = s * 0.927
            box(m["under"], left, right, yy - 0.004, yy + 0.004, 3.715, 3.931)
            for h in np.linspace(3.715, 3.922, 5):
                box(m["roof"], left, right, yy - 0.013, yy + 0.013, h, h + 0.013)
            for u in np.linspace(left, right, 12):
                box(m["roof"], u, u + 0.012, yy - 0.012, yy + 0.012, 3.719, 3.926)
            x0 = x + d * 0.833
            cy = s * 0.366
            cylinder(m["cabTrim"], (x0, cy, 4.027), (x0, cy, 4.061), 0.297, 32)
            for v in np.linspace(-0.258, 0.258, 10):
                dx = np.sqrt(0.29**2 - v * v)
                cylinder(m["roof"], (x0 - dx, cy + v, 4.064), (x0 + dx, cy + v, 4.064), 0.011, 6)
            for u in (end + d * 0.143, end + d * 0.68):
                box(m["steel"], u - 0.043, u + 0.043, yy - 0.023, yy + 0.023, 3.648, 3.677)
        for u in (end, end + d * 0.813):
            sweep(m["equipment"], xyz(u, y, z), 0.012, 6)
    if half:
        b += 0.38
        strip(m["roof"], xyz(b - 0.38, y, z), xyz(b - 0.38, y, 3.59), [1, 0, 0])
    for k in range(len(y) - 1):
        slope = np.array([0, z[k] - z[k + 1], y[k + 1] - y[k]])
        strip(
            m["roof"],
            xyz([a + 0.38, b - 0.38], y[k], z[k]),
            xyz([a + 0.38, b - 0.38], y[k + 1], z[k + 1]),
            slope,
        )
    for x in np.arange(a + 1.28, b - 0.53, 0.89):
        sweep(m["steel"], xyz(x, y, z), 0.009, 6)


def gangway(m, gap):
    # Pleated bellows inside two guards. A short cross-gap jumper is visible
    # alongside the conductors over the end of each roof.
    box(m["under"], 0, gap, -0.802, 0.802, 1.066, 3.277)
    for x in np.arange(0.037, gap, 0.058):
        box(m["cabTrim"], x - 0.012, x + 0.012, -0.849, 0.849, 1.058, 3.317)
    for side in (-1, 1):
        y = side * 1.301
        for x, d in [(0, 1), (gap, -1)]:
            xx = x + 0.083 * d
            box(m["equipment"], xx - 0.021, xx + 0.021, y - 0.068, y + 0.068, 1.237, 2.625)
            for h in [1.286, 2.167, 2.589, 3.027]:
                sweep(
                    m["column"],
                    [
                        (x, y - 0.079 * side, h),
                        (xx, y - 0.069 * side, h),
                        (xx, y + 0.036 * side, h),
                        (x, y + 0.042 * side, h),
                    ],
                    0.012,
                    6,
                )
            sweep(
                m["equipment"],
                [
                    (x, y, 0.985),
                    (xx, y, 0.757),
                    (xx, y - 0.234 * side, 0.757),
                    (x, y - 0.234 * side, 0.987),
                ],
                0.026,
                6,
            )
            for off in (0.443, 0.882):
                x0 = x - d * 0.177
                sweep(
                    m["equipment"],
                    [
                        (x0, side * off, 3.563),
                        (x0, side * off, 3.693),
                        (x0, side * (off + 0.125), 3.684),
                        (x0, side * (off + 0.125), 3.539),
                    ],
                    0.013,
                    5,
                )
        sweep(m["under"], [(0, y, 3.399), (gap / 2, y, 3.302), (gap, y, 3.398)], 0.014, 6)
        for off in [0.071, 0.224]:
            y = side * off
            sweep(
                m["cabTrim"],
                [
                    (-0.596, y, 3.622),
                    (-0.258, y, 3.741),
                    (-0.113, y, 3.766),
                    (gap + 0.081, y, 3.751),
                    (gap + 0.276, y, 3.635),
                ],
                0.031,
                6,
            )
        t = np.linspace(0, np.pi, 14)
        sweep(
            m["under"],
            xyz(gap / 2 - 0.333 * np.cos(t), 0.737 * side, 0.914 - (0.335 + side * 0.113) * np.sin(t)),
            0.036,
        )
    cylinder(m["equipment"], (-0.084, 0, 0.824), (gap + 0.084, 0, 0.824), 0.135, 12)


def collector(m):
    source = defaultdict(Mesh)
    gear.pantograph(source)
    for s in (-1, 1):
        for dx in (-0.12, 0.12):
            x = 2.96 + dx
            sweep(
                source["steel"],
                [(x, s * 0.71, 5.122), (x, s * 0.84, 5.088), (x, s * 0.923, 5.003)],
                0.015,
                6,
            )
            cylinder(source["horn"], (x, s * 0.922, 5.004), (x, s * 0.964, 4.916), 0.016, 8)
        y = s * 0.409
        cylinder(source["steel"], (1.849, s * 0.069, 4.561), (2.967, s * 0.117, 5.048), 0.017, 8)
        box(source["steel"], 1.623, 3.295, y - 0.094, y + 0.094, 3.843, 3.867)
        box(source["equipment"], 0.517, 0.967, y - 0.149, y + 0.149, 3.828, 3.964)
        for x in (1.763, 3.127):
            cylinder(source["column"], (x, y, 3.748), (x, y, 3.817), 0.071, 10)
            box(source["equipment"], x - 0.11, x + 0.11, y - 0.118, y + 0.118, 3.669, 3.778)
        sweep(
            source["under"],
            [
                (2.851, y, 3.837),
                (2.748, y * 1.373, 3.76),
                (2.562, y * 1.332, 3.739),
                (2.452, y * 1.272, 3.812),
                (2.48, y, 3.862),
            ],
            0.019,
            7,
        )
    instance(m, source, [0.236, 0, -0.079])


def roof(m, number, length, half):
    lead = number in (1, 7)
    for y in np.r_[np.linspace(-0.832, -0.177, 6), np.linspace(0.177, 0.832, 6)]:
        z = 3.626 - 0.059 * y * y
        box(m["roof"], 1.942 if lead else 0.033, length - 0.026, y - 0.017, y + 0.017, z - 0.013, z + 0.009)
    middle = 9.82 if lead else 9.75
    plant(m, middle - 2.615, min(middle + 2.615, length), half)
    for x in [4.278, 14.59] if lead else [5.173, 17.275]:
        if x < length:
            box(m["cabTrim"], x - 0.204, x + 0.204, -0.224, 0.224, 3.613, 3.681)
            cushion(m["roof"], [x, 0, 3.718], [0.263, 0.29, 0.084], 0.031, steps=1)
    if lead:
        x = 2.0
        cylinder(m["roof"], (x, 0, 3.609), (x, 0, 3.702), 0.105, 16)
        cylinder(m["cabTrim"], (x, 0, 3.702), (x, 0, 3.748), 0.081, 14)
        cushion(m["equipment"], [x, 0, 3.844], [0.143, 0.062, 0.208], 0.028, 0.147, steps=2)
    if number == 7:
        cushion(m["roof"], [17.385, 0, 3.738], [2.35, 1.344, 0.244], 0.11, steps=1)
    if number in (2, 5, 6):
        collector(m)
        for y in (-0.39, 0.39):
            sweep(
                m["cabTrim"],
                [(0, y, 3.736), (0.577, y, 3.704), (1.706, y, 3.713), (2.209, y, 3.792)],
                0.031,
            )
        cylinder(m["roof"], (6.21, 0, 3.61), (6.21, 0, 3.922), 0.115, 14)


def underfloor(m, number, length, half):
    lead = number in (1, 7)
    # The heavy control cabinets and resistors are concentrated on cars 2 and 5.
    motor = number in (2, 5)
    boxes = [
        (5.30, 5.933, 0.39),
        (6.27, 7.85, 0.302),
        (8.53, 9.56, 0.306),
        (10.03, 11.414, 0.268),
        (11.71, 12.246, 0.355),
        (13.16, 14.03, 0.321),
    ]
    if motor:
        boxes = [
            (5.09, 5.786, 0.35),
            (6.52, 8.18, 0.244),
            (8.292, 9.677, 0.305),
            (9.688, 10.67, 0.303),
            (10.707, 11.226, 0.303),
            (11.905, 12.921, 0.291),
        ]
    elif number in (3, 6):
        boxes = [
            (5.09, 6.483, 0.342),
            (6.62, 8.19, 0.26),
            (8.63, 10.856, 0.282),
            (11.205, 11.812, 0.39),
            (12.071, 12.983, 0.335),
        ]
    elif number == 4:
        boxes = [(5.499, 6.391, 0.42), (7.01, 8.82, 0.341), (9.03, 10.855, 0.341), (11.504, 12.475, 0.433)]
    for i, (a, b, base) in enumerate(boxes):
        if a > length:
            continue
        b = min(length, b)
        box(m["under"], a, b, -1.098, 1.098, base, 0.989)
        for s in (-1, 1):
            y = 1.133 * s
            box(m["equipment"], a + 0.013, b - 0.013, y - 0.065, y + 0.065, base + 0.025, 0.88)
            for x in (a + 0.049, b - 0.049):
                for h in (base + 0.113, 0.79):
                    box(m["steel"], x - 0.037, x + 0.037, y - 0.076, y + 0.076, h, h + 0.031)
            if motor and s == 1:
                continue
            # Recessed covers, two retaining catches and a lip.
            box(m["cabTrim"], a + 0.076, b - 0.076, y - 0.068, y + 0.068, base + 0.061, 0.841)
            box(m["equipment"], a + 0.089, b - 0.089, y - 0.072, y + 0.072, base + 0.074, 0.825)
            for x in (a + 0.167, b - 0.167):
                box(m["dust"], x - 0.042, x + 0.042, y - 0.081, y + 0.081, 0.728, 0.754)
            if motor and i == 1:
                for x in np.arange(a + 0.078, b - 0.08, 0.124):
                    box(m["under"], x, x + 0.083, y - 0.084, y + 0.084, base + 0.059, 0.829)
                for h in np.arange(base + 0.09, 0.797, 0.056):
                    box(m["cabTrim"], a, b, y - 0.09, y + 0.09, h, h + 0.013)
            else:
                for h in [0.538, 0.568, 0.598]:
                    box(m["cabTrim"], a + 0.094, a + 0.328, y - 0.07, y + 0.07, h, h + 0.015)
        if i in (1, 3):
            cylinder(m["equipment"], (a - 0.02, -1.053, 0.569), (a - 0.02, 1.053, 0.569), 0.182, 12)
    if motor:
        for a in np.arange(5.317, min(length - 0.389, 13.74), 0.419):
            box(m["equipment"], a, a + 0.386, 1.179, 1.229, 0.331, 0.878)
            box(m["under"], a + 0.031, a + 0.355, 1.227, 1.238, 0.374, 0.822)
            for h in np.arange(0.409, 0.81, 0.051):
                box(m["equipment"], a + 0.031, a + 0.355, 1.235, 1.245, h, h + 0.012)
            for x in (a + 0.113, a + 0.25):
                box(m["dust"], x, x + 0.012, 1.235, 1.247, 0.374, 0.822)
    for s in (-1, 1):
        y = 1.108 * s
        for h in (0.796, 0.846):
            cylinder(
                m["equipment"],
                (4.245, y - 0.043 * s, h),
                (length if half else length - 4.133, y - 0.043 * s, h),
                0.032,
                8,
            )
        for u in np.arange(4.93, length if half else length - 4.54, 1.443):
            box(m["cabTrim"], u - 0.038, u + 0.038, -1.292, 1.292, 0.872, 0.973)
        cylinder(
            m["cabTrim"], (4.435, y, 0.938), (length - 4.41 if not half else length, y, 0.938), 0.035, 8
        )
        if not half:
            x = 12.46 if lead else 13.308
            cylinder(m["equipment"], (x, y * 0.65, 0.573), (x, y * 0.65, 0.846), 0.213, 18)
            cylinder(m["equipment"], (x, y * 0.77, 0.562), (x + 1.178, y * 0.77, 0.562), 0.235, 16)
            for dx in [0.13, 1.02]:
                cylinder(
                    m["cabTrim"], (x + dx, y * 0.77, 0.562), (x + dx + 0.041, y * 0.77, 0.562), 0.247, 16
                )
        if lead:
            for h in [0.464, 0.697]:
                box(m["steel"], 1.247, 1.682, y - 0.096, y + 0.096, h, h + 0.024)
            for x in (1.251, 1.668):
                box(m["equipment"], x, x + 0.018, y - 0.022, y + 0.022, 0.469, 0.979)
