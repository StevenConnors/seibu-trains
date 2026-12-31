"""Raked, recessed twin windows, stainless wings and separated pilot."""

import numpy as np
from parts import (
    WIDTH,
    xyz,
    panel,
    rounded,
    band,
    rect,
    block,
    cylinder,
    cushion,
    sweep,
    unit,
    grid_idx,
)

FLAT = WIDTH - 0.12
BELT = 1.963


def crown(y):
    return 3.663 - 0.207 * (np.abs(y) / FLAT) ** 2


def rake(y, z):
    return 0.083 * np.abs(y) + 0.105 * np.maximum(0, z - BELT)


def face(y, z, d=0):
    return xyz(rake(y, z) + d, y, z)


def top_ring(y):
    z = crown(y)
    x = rake(y, z)
    return [
        (x - 0.008, z - 0.08),
        (x - 0.004, z - 0.052),
        (x + 0.01, z - 0.024),
        (x + 0.034, z - 0.007),
        (x + 0.065, z),
        (0.595, z),
    ]


def loop(left, r, b, t, radius, sign, d, arched=False):
    points = rounded(left, r, b, t, radius, 6)
    # Subdivide the top chord before bowing the brow.
    points = np.insert(points, 7, np.linspace(points[6], points[7], 17)[1:-1], axis=0)
    y, z = points.T
    if arched:
        z = z + (crown(y) - 3.663) * np.clip((z - 3.04) / 0.3, 0, 1)
    return face(sign * y, z, d)


def bezel(m, s, on):
    n = [-1, s * 0.083, 0.105]

    def ring(left, r, b, t, rad, d=0, arch=True):
        return loop(left, r, b, t, rad, s, d, arch)

    edge = ring(0, FLAT, BELT, 3.583, 0.0001)
    lip = ring(0.037, 1.244, 2.003, 3.495, 0.09, -0.004)
    inner = ring(0.048, 1.233, 2.015, 3.482, 0.078, 0.009)
    well = ring(0.054, 1.228, 2.02, 3.477, 0.07, 0.045)
    band(m["butter"], edge, lip, n)
    inward = unit(xyz(0, s * 0.646 - inner[:, 1], 2.735 - inner[:, 2]))
    band(m["butter"], lip, inner, unit(inward + np.array([-1.1, 0, 0]))[:, None, :])
    band(m["butter"], inner, well, unit(inward + np.array([-0.15, 0, 0]))[:, None, :])
    glass = ring(0.078, 1.205, 2.281, 2.86, 0.043, 0.055, False)
    surround = ring(0.067, 1.216, 2.27, 2.871, 0.054, 0.044, False)
    band(m["cocoa"], well, surround, n)
    band(m["cabTrim"], surround, glass, n)
    panel(m["windscreen"], glass[:-1], n)
    if s < 0:
        shield = ring(0.101, 0.965, 3.051, 3.272, 0.044, 0.043, False)
        panel(m["seal"], shield[:-1], n)
        rect(m["board"], face(-0.533, 3.159, 0.04), (0.066, -0.802, 0), (0.020, 0, 0.19), n)
        panel(m["boardGlass"], ring(0.111, 0.955, 3.061, 3.262, 0.038, 0.037, False)[:-1], n)
        for y in (-0.405, -0.895):
            # Two rods per wiper and a separate vertical blade.
            for offset in (0, 0.036):
                sweep(
                    m["cabTrim"],
                    [
                        face(y + offset, 2.145, 0.009),
                        face(y + offset + 0.217, 2.47, -0.021),
                        face(y + offset + 0.217, 2.581, 0.016),
                    ],
                    0.009,
                    7,
                )
            cylinder(m["seal"], face(y + 0.215, 2.293, 0.023), face(y + 0.215, 2.828, 0.023), 0.012, 9)
            cylinder(m["steel"], face(y + 0.212, 2.34, 0.014), face(y + 0.212, 2.775, 0.014), 0.006, 7)
            cylinder(m["seal"], face(y, 2.141, 0.049), face(y, 2.141, -0.012), 0.024, 12)
        cylinder(m["seal"], face(-0.645, 2.143, 0.05), face(-0.645, 2.143, -0.009), 0.017, 10)
    center = face(s * 1.092, 3.124, 0.003)
    cushion(m["cocoa"], center, [0.104, 0.202, 0.24], 0.022, 0.105, 2)
    for i, h in enumerate((3.074, 3.18)):
        p = face(s * 1.092, h, -0.047)
        cushion(m["cabTrim"], p, [0.033, 0.148, 0.086], 0.014, steps=1)
        color = "cab" if i else ("tail" if on else "red")
        cushion(m[color], p + [-0.015, 0, 0], [0.028, 0.127, 0.067], 0.012, steps=1)
        for dz in (-0.015, 0, 0.015):
            block(m["seal"], p + [-0.029, 0, dz], [0.003, 0.103, 0.004])
    grab(m, s, 0.297, 2.976, 0.153, 0.043)


def grab(m, s, y, z, w, d=0):
    sweep(
        m["chrome"],
        [
            face(s * (y + dy), z, d + dx)
            for dy, dx in [
                (-w / 2, 0.003),
                (-w / 2, -0.063),
                (-w / 2 + 0.011, -0.074),
                (w / 2 - 0.011, -0.074),
                (w / 2, -0.063),
                (w / 2, 0.003),
            ]
        ],
        0.011,
    )
    for t in (-1, 1):
        pos = face(s * (y + t * w / 2), z, d)
        cylinder(m["steel"], pos + [0.006, 0, 0], pos + [-0.012, 0, 0], 0.019, 10)


def headlight(m, s, on):
    center = face(s * 1.057, 1.667)
    t = np.linspace(0, 2 * np.pi, 41)

    def circle(radius, depth):
        return center + xyz(depth, radius * np.cos(t), radius * np.sin(t))

    profile = [
        (0.15, 0.018),
        (0.15, -0.035),
        (0.144, -0.047),
        (0.138, -0.058),
        (0.122, -0.066),
        (0.114, -0.066),
        (0.103, -0.061),
        (0.094, -0.055),
        (0.072, -0.027),
        (0.029, -0.016),
    ]
    keys = ["butter", "butter", "chrome", "trim", "seal", "chrome", "chrome", "reflector", "reflector"]
    for (a, b), (c, d), key in zip(profile, profile[1:], keys):
        norm = unit(xyz(c - a, (b - d) * np.cos(t), (b - d) * np.sin(t)))
        band(
            m["lens" if not on and key == "reflector" else key],
            circle(a, b),
            circle(c, d),
            norm[:, None, :],
        )
    cylinder(m["head" if on else "lens"], center + [-0.014, 0, 0], center + [-0.043, 0, 0], 0.032, 20)
    for r in (0.095, 0.076, 0.057, 0.038, 0.019):
        norm = unit(xyz(-0.24, r * np.cos(t), r * np.sin(t)))

        def cap(u):
            return circle(u, -0.084 + u * u * 2.03)

        band(m["lampGlass"], cap(r), cap(r - 0.01899), norm[:, None, :])
    for dz in np.linspace(-0.067, 0.067, 7):
        length = np.sqrt(0.09**2 - dz**2)
        p = center + [-0.061, 0, dz]
        cylinder(m["trim"], p - [0, length, 0], p + [0, length, 0], 0.0017, 6)
    for angle in np.arange(6) * np.pi / 3:
        p = center + [-0.065, 0.13 * np.cos(angle), 0.13 * np.sin(angle)]
        cylinder(m["steel"], p, p + [-0.004, 0, 0], 0.006, 8)


def wings(m, s, on):
    n = [-1, 0.124 * s, 0]
    # Non-convex top of the coupler cut-out needs its own lower boundary.
    base = [
        (0, 1.071),
        (0.25, 1.071),
        (0.28, 1.067),
        (0.303, 1.054),
        (0.317, 1.03),
        (0.32, 1.008),
        (0.32, 0.952),
        (FLAT, 0.952),
    ]
    for (a, b), (c, d) in zip(base, base[1:]):
        if a != c:
            panel(
                m["butter"], [face(s * a, b), face(s * c, d), face(s * c, BELT), face(s * a, BELT)], n
            )
    if s > 0:
        rect(m["porcelain"], face(0, 1.09, -0.01), (0, -0.142, 0), (0, 0, 0.036), [-1, 0, 0])
    # Chromed apron overlaps the lamp shells and wraps around the corner.
    panel(
        m["trim"],
        [
            face(s * y, z, -0.006)
            for y, z in [
                (0.405, 1.108),
                (0.569, 1.498),
                (0.592, 1.532),
                (0.63, 1.551),
                (0.669, 1.555),
                (FLAT, 1.555),
                (FLAT, 1.108),
            ]
        ],
        n,
    )
    grab(m, s, 0.294, 1.882, 0.156)
    grab(m, s, 0.445, 1.494, 0.153)
    grab(m, s, 0.684, 1.01, 0.298)
    headlight(m, s, on)
    for y, z in ((0.438, 1.124), (0.815, 1.124), (1.27, 1.124), (0.676, 1.539), (1.253, 1.539)):
        p = face(s * y, z, -0.006)
        cylinder(m["steel"], p, p + [-0.004, 0, 0], 0.006, 8)


def shoulders(m, s):
    # Quarter cylinder follows the front rake up to the rolled brow.
    theta = np.linspace(0, np.pi / 2, 11)
    y = FLAT + 0.12 * np.sin(theta)

    def arc(z, d=0):
        return xyz(rake(FLAT, z) + 0.12 - (0.12 + d) * np.cos(theta), s * (y + d * np.sin(theta)), z)

    normals = xyz(-np.cos(theta), s * np.sin(theta), 0)
    for b, t, d, k in [
        (0.952, BELT, 0, "butter"),
        (BELT, 3.376, 0, "butter"),
        (1.108, 1.555, 0.006, "trim"),
    ]:
        a, c = arc(b, d), arc(t, d)
        band(m[k], a, c, normals[:, None, :])
        if d:
            panel(
                m[k],
                [
                    a[-1],
                    c[-1],
                    [0.477, s * (WIDTH + d), t],
                    [0.437, s * (WIDTH + d), 1.237],
                    [0.402, s * (WIDTH + d), 1.158],
                    [0.354, s * (WIDTH + d), 1.12],
                    [0.305, s * (WIDTH + d), b],
                ],
                [0, s, 0],
            )
        else:
            panel(m[k], [a[-1], c[-1], [0.594, s * WIDTH, t], [0.594, s * WIDTH, b]], [0, s, 0])
    # Roll into the crown with receding longitudinal stations.
    yy = np.linspace(0, FLAT, 31)
    rows = np.array([[[x, s * y0, z] for x, z in top_ring(y0)] for y0 in yy])
    surf = m["butter"]
    surf.add(
        rows,
        unit(np.cross(np.gradient(rows, axis=0), np.gradient(rows, axis=1))) * -s,
        None,
        grid_idx(*rows.shape[:2]),
    )
    corner = []
    for t in theta:
        v = np.sin(t)
        drop = 3.456 - crown(FLAT + 0.12 * v) + 0.027 * v**3
        corner.append(
            [
                [
                    x + 0.12 * (1 - np.cos(t)) * (j != 5),
                    s * (FLAT + 0.12 * v),
                    z - drop * np.clip((z - 3.376) / 0.08, 0, 1),
                ]
                for j, (x, z) in enumerate(top_ring(FLAT))
            ]
        )
    corner = np.array(corner)
    surf.add(
        corner,
        -s * unit(np.cross(np.gradient(corner, axis=0), np.gradient(corner, axis=1))),
        None,
        grid_idx(*corner.shape[:2]),
    )
    panel(surf, [*corner[-1], (0.595, s * WIDTH, 3.376)], [0, s, 0])
    sweep(
        m["chrome"],
        [
            face(s * 1.311, z, d)
            for z, d in [
                (2.073, 0.025),
                (2.08, -0.033),
                (2.101, -0.04),
                (2.654, -0.04),
                (2.668, -0.027),
                (2.668, 0.024),
            ]
        ],
        0.012,
    )


def pilot(m):
    for s in (-1, 1):
        # Profile of the cutaway for the automatic coupler.
        profile = [
            (0.0, 0.198),
            (0.93, 0.198),
            (1.08, 0.241),
            (1.324, 0.401),
            (1.324, 0.746),
            (0.65, 0.746),
            (0.65, 0.493),
            (0.639, 0.452),
            (0.609, 0.424),
            (0.566, 0.415),
            (0.0, 0.415),
        ]

        def edge(y, z, d):
            return [0.027 + max(0, y - 0.905) * 0.71 + d, s * y, z]

        for a, b in zip(profile, profile[1:]):
            p, q = edge(*a, 0), edge(*b, 0)
            n = unit(np.cross(np.subtract(q, p), [1, 0, 0])) * -s
            panel(m["skirt"], [p, q, edge(*b, 0.155), edge(*a, 0.155)], n)
        for i, j in [(0, 10), (9, 8), (8, 7), (7, 6), (6, 5), (5, 4)]:
            y0, z0 = profile[i]
            y1, z1 = profile[j]
            if i == 0:
                y1, z1 = profile[9]
            if y0 == y1:
                continue
            for left, right in zip(
                [y0] + [a for a in (0.905, 0.93, 1.08) if y0 < a < y1],
                [a for a in (0.905, 0.93, 1.08) if y0 < a < y1] + [y1],
            ):

                def bottom(y):
                    return np.interp(y, [0, 0.93, 1.08, 1.324], [0.198, 0.198, 0.241, 0.401])

                def top(y):
                    return np.interp(y, [y0, y1], [0.415 if i == 0 else z0, z1])

                panel(
                    m["skirt"],
                    [
                        edge(left, bottom(left), 0),
                        edge(right, bottom(right), 0),
                        edge(right, top(right), 0),
                        edge(left, top(left), 0),
                    ],
                    [-1, 0.71 * s * (left >= 0.905), 0],
                )
        block(m["skirt"], (0.498, s * 1.3, 0.57), (0.36, 0.065, 0.348))
        for y in (0.797, 1.16):
            block(m["skirt"], (0.3, s * y, 0.854), (0.136, 0.12, 0.251))
        block(m["equipment"], (0.148, s * 0.475, 0.862), (0.248, 0.179, 0.28))
        block(m["under"], (0.017, s * 0.475, 0.86), (0.022, 0.075, 0.144))
        for h in np.linspace(0.81, 0.915, 6):
            block(m["steel"], (0.005, s * 0.475, h), (0.017, 0.065, 0.009))
        sweep(
            m["skirt"],
            [
                (0.098, s * 0.542, 0.697),
                (0.094, s * 0.381, 0.697),
                (0.094, s * 0.307, 0.778),
                (0.091, s * 0.15, 0.778),
            ],
            0.045,
            6,
        )
    block(m["under"], (0.485, 0, 0.81), (0.648, 2.288, 0.216))
    cylinder(m["equipment"], (0.64, 0, 0.833), (-0.099, 0, 0.833), 0.106, 18)
    cushion(m["equipment"], (-0.058, 0, 0.835), (0.156, 0.413, 0.312), 0.027, steps=2)
    block(m["seal"], (-0.144, 0, 0.835), (0.02, 0.326, 0.225))
    for z in (0.699, 0.974):
        block(m["coupler"], (-0.143, 0, z), (0.055, 0.357, 0.052))
        cylinder(m["coupler"], (-0.129, 0, z), (-0.175, 0, z), 0.048, 12)
        cylinder(m["seal"], (-0.176, 0, z), (-0.178, 0, z), 0.023, 10)
    # Hollow triangular coupling tongue, cast rim and bolt heads.
    t = np.linspace(0, 2 * np.pi, 22)

    def jaw(x, inner=False):
        radius = 0.038 if inner else 0.076 / (1 - 0.29 * np.cos(3 * t))
        return xyz(x, 0.045 - radius * np.cos(t), 0.835 + radius * np.sin(t))

    band(m["steel"], jaw(-0.152), jaw(-0.199), unit(xyz(0, -np.cos(t), np.sin(t)))[:, None, :])
    band(m["alloy"], jaw(-0.199), jaw(-0.199, True), [-1, 0, 0])
    band(
        m["equipment"],
        jaw(-0.199, True),
        jaw(-0.156, True),
        unit(xyz(0, np.cos(t), -np.sin(t)))[:, None, :],
    )
    for y in (-0.19, 0.19):
        block(m["truck"], (-0.151, y, 0.835), (0.033, 0.032, 0.272))
        for h in (0.72, 0.949):
            cylinder(m["steel"], (-0.163, y, h), (-0.18, y, h), 0.016, 6)
    for s in (-1, 1):
        sweep(
            m["grime"],
            [
                (0.04, 0, 0.205),
                (0.04, s * 0.922, 0.205),
                (0.142, s * 1.076, 0.249),
                (0.327, s * 1.317, 0.403),
            ],
            0.012,
            6,
        )


def cab(m, on):
    for sign in (-1, 1):
        wings(m, sign, on)
        shoulders(m, sign)
        bezel(m, sign, on)
    pilot(m)
    block(m["green"], (0.56, 0, 1.817), (0.56, 2.54, 0.812))
    cushion(m["green"], (0.56, -0.615, 2.272), (0.46, 1.02, 0.156), 0.023, steps=1)
    block(m["cab"], (0.705, -0.625, 2.31), (0.137, 0.572, 0.147))
    for i in range(4):
        y = -0.826 + i * 0.134
        cylinder(m["alloy"], (0.771, y, 2.309), (0.787, y, 2.309), 0.055, 14)
        cylinder(m["cab"], (0.787, y, 2.309), (0.79, y, 2.309), 0.047, 14)
    for y in (-0.986, -0.256):
        cylinder(m["cabTrim"], (0.745, y, 2.252), (0.745, y, 2.415), 0.022, 10)
        cylinder(m["seal"], (0.745, y - 0.052, 2.41), (0.745, y + 0.052, 2.41), 0.03, 12)
    block(m["green"], (0.54, -1.13, 2.439), (0.17, 0.101, 0.255))
    block(m["cabTrim"], (0.537, -0.154, 2.348), (0.039, 0.174, 0.118))
    cushion(m["alloy"], (0.464, 0.904, 2.299), (0.211, 0.422, 0.123), 0.019, steps=1)
    block(m["seal"], (0.356, 0.904, 2.294), (0.007, 0.402, 0.008))
    cushion(m["cabTrim"], (1.254, -0.654, 2.084), (0.123, 0.487, 0.729), 0.052, steps=1)
    block(m["cab"], (1.002, 0, 3.076), (1.204, 2.671, 0.26))
    block(m["green"], (1.56, 0, 1.722), (0.112, 2.683, 1.061))
    block(m["green"], (1.56, 0, 3.03), (0.115, 2.691, 0.348))
    for y in (-1.252, -0.379, 0.379, 1.252):
        block(m["green"], (1.56, y, 2.554), (0.112, 0.123, 0.61))
    for y, w in ((-0.814, 0.748), (0, 0.636), (0.814, 0.748)):
        key = "doorGlass" if y == 0 else "partition"
        rect(m[key], (1.614, y, 2.555), (0, -w, 0), (0, 0, 0.615), (-1, 0, 0))
        for z in (2.252, 2.856):
            block(m["cabTrim"], (1.61, y, z), (0.112, w, 0.021))
        for z in [2.321] if y == 0 else [2.321, 2.468]:
            cylinder(m["alloy"], (1.695, y - w / 2, z), (1.695, y + w / 2, z), 0.013, 8)
    if on:
        rect(m["plate1249"], (1.674, 0.846, 3.003), (0, 0.236, 0), (0, 0, 0.145), (1, 0, 0))
