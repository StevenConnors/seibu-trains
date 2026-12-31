"""Post-refurbishment 2+2 saloon. Each two-row bay has a single wide pane."""

from collections import defaultdict
import numpy as np
from build_laview import Mesh, box, cylinder
from surfaces import cushion, instance, patch, sweep, strip, xyz
from shell import layout


def cloth(y, z):
    # Soft folds on the front of the antimacassar.
    x = 0.178 + 0.16 * (z - 1.9) - 0.007 * np.cos(39 * y + z * 10) - 0.0027 * np.sin(81 * y - 39 * z)
    return xyz(x, y, z + 0.005 * np.cos(y * 47))


def chair():
    m = defaultdict(Mesh)
    # Seat cushion and raked upholstered back face the local -x axis.
    cushion(m["moquette"], [-0.044, 0, 1.596], [0.495, 0.448, 0.116], 0.047, steps=1)
    cushion(m["moquette"], [0.307, 0, 1.917], [0.153, 0.455, 0.813], 0.068, 0.16)
    for s in (-1, 1):
        cushion(m["moquette"], [0.317, s * 0.188, 2.161], [0.169, 0.081, 0.318], 0.039, 0.12, steps=1)
    # Narrow the waist of the recliner and bring the two shoulder bolsters
    # forward. Project a continuous fabric texture locally before instancing.
    for points, uv in zip(m["moquette"].p, m["moquette"].uv):
        x, y, z = points.T
        y *= 1 - 0.066 * np.exp(-(((z - 1.952) / 0.18) ** 2))
        x -= 0.052 * (np.abs(y) / 0.238) ** 3 * np.clip((z - 1.76) / 0.54, 0, 1)
        uv[:, 0] = 0.5 + y * 1.96
        uv[:, 1] = (z - 1.44 - 0.21 * x) / 0.90
    # White towel, wrapped over the rounded crown.
    y = np.linspace(-0.139, 0.139, 17)
    patch(m["pillow"], cloth, y, np.linspace(2.05, 2.266, 11)[:, None])
    top = cloth(y, 2.266)
    for angle in np.linspace(0, np.pi, 10)[1:]:
        p = xyz(0.348 - 0.117 * np.cos(angle), y, 2.266 + 0.074 * np.sin(angle) + 0.004 * np.cos(y * 47))
        strip(m["pillow"], top, p, [-np.cos(angle), 0, np.sin(angle)])
        top = p
    strip(m["pillow"], top, top - [0.021, 0, 0.089], [1, 0, 0])
    u, v = np.meshgrid(np.linspace(0, 1, 17), np.linspace(0, 1, 4))
    patch(
        m["cloth"],
        lambda y, z: cloth(y, z) - [0.004, 0, 0],
        0.254 * (0.5 - u),
        2.09 + 0.031 * (0.5 - v),
        1,
        np.stack([u, v], -1),
    )
    cushion(m["tray"], [0.406, 0, 1.91], [0.041, 0.398, 0.399], 0.019, 0.16, steps=1)
    cushion(m["porcelain"], [0.433, 0, 1.911], [0.017, 0.359, 0.34], 0.008, 0.16, steps=1)
    box(m["cabTrim"], 0.463, 0.483, -0.047, 0.047, 2.051, 2.093)
    box(m["cabTrim"], 0.08, 0.284, -0.124, 0.124, 1.182, 1.564)
    box(m["tray"], 0.006, 0.344, -0.147, 0.147, 1.17, 1.225)
    cylinder(m["cabTrim"], (0.354, -0.168, 1.368), (0.354, 0.168, 1.368), 0.023, 10)
    return m


def row(single=False):
    seat = chair()
    m = defaultdict(Mesh)
    for s in (-1, 1):
        for y in [1.079] if single else [0.575, 1.079]:
            instance(m, seat, [0, s * y, 0])
        edge = 0.825 if single else 0.316
        for y in [0.825, 1.332] if single else [0.316, 0.825, 1.332]:
            y = y * s
            cushion(m["tray"], [0.032, y, 1.639], [0.403, 0.053, 0.232], 0.019, steps=1)
            cushion(m["cab"], [0.016, y, 1.766], [0.44, 0.058, 0.055], 0.019, steps=1)
            box(m["seal"], -0.196, -0.182, y - 0.031, y + 0.031, 1.706, 1.789)
        t = np.linspace(-np.pi / 2, np.pi / 2, 11)
        sweep(
            m["cab"],
            xyz(
                0.332 + 0.02 * np.sin(t),
                s * (edge + 0.064 - 0.073 * np.cos(t) - 0.013 * np.sin(t)),
                2.18 + 0.065 * np.sin(t),
            ),
            0.012,
            7,
        )
    return m


def partition(m, x, sign):
    for d in (-1, 1):
        box(m["porcelain"], x - 0.039, x + 0.039, *sorted([0.446 * d, 1.344 * d]), 1.17, 3.301)
    box(m["porcelain"], x - 0.039, x + 0.039, -0.446, 0.446, 3.037, 3.301)
    for d in (-1, 1):
        box(m["roof"], x - 0.026, x + 0.026, *sorted([0.174 * d, 0.446 * d]), 1.17, 3.037)
        box(m["cabTrim"], x - 0.027, x + 0.027, *sorted([0.15 * d, 0.174 * d]), 1.693, 2.867)
    for a, b in [(1.17, 1.693), (2.867, 3.037)]:
        box(m["roof"], x - 0.026, x + 0.026, -0.174, 0.174, a, b)
    u, v = np.meshgrid([0, 1], [0, 1])
    patch(m["glass"], lambda y, z: xyz(x, y, z), 0.3 * (u - 0.5), 1.693 + 1.174 * v)
    for d in (-1, 1):
        y = d * 0.734
        patch(
            m["notice"],
            lambda y, z: xyz(x + sign * 0.041, y, z),
            y + sign * 0.247 * (u - 0.5),
            2.545 + 0.344 * (0.5 - v),
            -sign,
            np.stack([u, v], -1),
        )
    patch(
        m["information"],
        lambda y, z: xyz(x + sign * 0.043, y, z),
        sign * 0.71 * (u - 0.5),
        3.148 + 0.146 * (0.5 - v),
        -sign,
        np.stack([u, v], -1),
    )


def vestibule(m, start, end):
    if end - start < 0.14:
        return
    box(m["deck"], start, end, -1.336, 1.336, 1.17, 1.173)
    box(m["porcelain"], start, end, -1.318, 1.318, 3.126, 3.174)
    for x in np.arange(start + 0.28, end, 0.917):
        cylinder(m["cove"], (x, 0, 3.115), (x, 0, 3.133), 0.082, 14)
    for d in (-1, 1):
        x = end - 0.137
        y = d * 1.231
        sweep(
            m["steel"], [(x, y, 1.655), (x - 0.044, y, 1.695), (x - 0.044, y, 2.452), (x, y, 2.492)], 0.014
        )
        if end - start > 2.26:
            box(m["tray"], start + 1.587, end - 0.039, *sorted([d * 0.559, d * 1.332]), 1.173, 3.129)
            for z in np.arange(2.637, 2.878, 0.045):
                box(
                    m["cabTrim"],
                    start + 1.583,
                    start + 1.588,
                    *sorted([d * 0.697, d * 1.073]),
                    z,
                    z + 0.013,
                )


def saloon(m, number, length, half):
    bays = layout(number, half)
    a, b = bays[0][0] - 0.303, bays[-1][1] + 0.279
    partition(m, a, 1)
    vestibule(m, 2.104 if number in (1, 7) else 0.01, a - 0.041)
    if not half:
        partition(m, b, -1)
        vestibule(m, b + 0.041, length - 0.015)
    else:
        b = length
    # Interior window linings and folded grey curtains in each pier.
    for s in (-1, 1):
        lo, hi = sorted([1.34 * s, 1.429 * s])
        box(m["porcelain"], a, b, *sorted([s * 1.328, s * 1.35]), 1.17, 1.96)
        box(m["porcelain"], a, b, lo, hi, 2.865, 3.215)
        box(m["tray"], a, b, *sorted([s * 1.312, s * 1.429]), 1.922, 1.961)
        for j, (x1, x2) in enumerate(bays):
            pier = bays[j - 1][1] if j else a
            box(m["porcelain"], pier, x1, lo, hi, 1.954, 2.866)
            x = np.linspace(pier + 0.024, x1 - 0.021, 20)
            z0 = 1.959 + 0.009 * np.sin(69 * x)
            patch(
                m["linen"],
                lambda x, z: xyz(x, s * (1.31 + 0.019 * np.cos((x - pier) * 137)), z),
                x,
                np.stack([z0, z0 * 0 + 2.941]),
                -s,
            )
        box(m["porcelain"], x2, b, lo, hi, 1.954, 2.866)
        box(m["porcelain"], a, b, *sorted([s * 0.884, s * 1.371]), 2.968, 3.028)
        cylinder(m["steel"], (a, s * 0.889, 2.973), (b, s * 0.889, 2.973), 0.021, 10)
        for y in (0.949, 1.017):
            cylinder(m["aluminium"], (a, s * y, 2.923), (b, s * y, 2.923), 0.013, 10)
        # Curved ceiling haunch above the luggage net.
        t = np.linspace(0, np.pi / 2, 9)
        patch(
            m["porcelain"],
            lambda theta, x: xyz(x, s * (0.583 + 0.759 * np.sin(theta)), 2.998 + 0.271 * np.cos(theta)),
            t,
            np.array([a, b])[:, None],
            -s,
        )
        for x, _ in bays:
            sweep(
                m["aluminium"],
                [(x, s * 1.31, 2.972), (x, s * 1.261, 2.799), (x, s * 1.214, 2.796), (x, s * 1.212, 2.843)],
                0.009,
                6,
            )
            box(m["aluminium"], x, x + 0.026, *sorted([s * 0.887, s * 1.328]), 2.919, 2.948)
            for h in np.arange(0.643, 0.829, 0.024):
                box(m["cabTrim"], x, x + 0.347, *sorted([s * h, s * (h + 0.009)]), 3.241, 3.269)
        box(m["cabTrim"], a, b, *sorted([s * 0.352, s * 0.584]), 3.226, 3.29)
        box(m["cove"], a, b, *sorted([s * 0.369, s * 0.563]), 3.205, 3.234)
    box(m["porcelain"], a, b, -1.358, 1.358, 3.268, 3.312)
    for x in np.arange(a + 1.37, b, 4.28):
        cylinder(m["aluminium"], (x, 0, 1.17), (x, 0, 1.173), 0.093, 24)
        cylinder(m["roof"], (x, 0, 1.173), (x, 0, 1.174), 0.082, 24)
        for y in np.arange(-0.064, 0.076, 0.017):
            box(m["aluminium"], x - 0.052, x + 0.052, y, y + 0.005, 1.174, 1.176)
