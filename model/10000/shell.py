"""NRA cross section, glazed bays, plug recesses and painted plating."""

from functools import partial

import numpy as np
from build_laview import box, cylinder
from coach import outline
from surfaces import patch, section, strip, sweep, xyz
from paint import wrap_uv

BOTTOM, BELT, TOP = 0.975, 3.04, 3.625
# The sides taper towards the solebar. There is a small crease just below the waist.
width = section(
    [
        (0.975, 1.386, 0.093),
        (1.15, 1.399, 0.082),
        (1.48, 1.432, 0.079),
        (1.565, 1.438, 0.064),
        (1.75, 1.446, 0.04),
        (1.91, 1.45, 0),
        (2.95, 1.45, 0),
        (3.15, 1.444, -0.09),
        (3.29, 1.406, -0.38),
        (3.43, 1.329, -0.87),
        (3.52, 1.225, -2.7),
        (3.596, 0.75, -9),
        (3.617, 0.4, -23),
        (3.625, 0, -85),
    ]
)
# Tip setback from the forwardmost part of the painted shell.
tip = section(
    [
        (0.975, 0.218, -0.148),
        (1.078, 0.184, -0.52),
        (1.35, 0.055, -0.315),
        (1.59, 0.008, -0.111),
        (1.71, 0, 0),
        (1.92, 0.027, 0.241),
        (2.301, 0.17, 0.47),
        (3.301, 0.67, 0.50),
        (3.48, 0.814, 1.4),
        (3.575, 1.071, 4.7),
        (3.61, 1.331, 13),
        (3.625, 1.656, 39),
    ]
)
LOW = np.r_[BOTTOM, 1.055, 1.17, 1.31, 1.48, 1.565, 1.64, 1.75, 1.91, 2.15, 2.86, 2.95, BELT]
HIGH = np.r_[
    np.linspace(BELT, 3.44, 17), np.linspace(3.45, 3.59, 15), 3.60, 3.61, 3.617, 3.62, 3.623, 3.624, TOP
]
END = 1.04 + 0.41 * np.pi / 2


def nose(t, z):
    """Developed width t runs across the face, then around both 410 mm corners."""
    q = np.clip((abs(t) - 1.04) / 0.41, 0, np.pi / 2)
    y = np.sign(t) * (np.minimum(abs(t), 1.04) + 0.41 * np.sin(q))
    x = 0.032 * np.minimum(abs(t), 1.04) ** 2 + 0.41 * (1 - np.cos(q))
    return xyz(tip(z) + x * width(z) / 1.45, y * width(z) / 1.45, z)


def side(x, z, sign, inset=0):
    return xyz(x, sign * (width(z) - inset), z)


def heights(z0, z1):
    return np.r_[z0, LOW[(LOW > z0) & (LOW < z1)], z1]


def panel(m, sign, lead, a, b, z, inset=0):
    x, z = (
        np.broadcast_arrays(np.stack(np.broadcast_arrays(a, b)), z)
        if np.ndim(a) or np.ndim(b)
        else np.meshgrid([a, b], z, indexing="ij")
    )
    # Preserve the livery boundary even when a long roof or waist crosses
    # the last column of the decal atlas.
    if lead and x.min() < 4.8 < x.max():
        x = np.stack([x[0], np.clip(4.8, x[0], x[1]), x[1]])
        z = np.broadcast_to(z[0], x.shape)
    patch(m["paint"], partial(side, sign=sign, inset=inset), x, z, sign, wrap_uv(x, z, lead))


def opening(m, sign, lead, a, b, bounds, kind, inset=0):
    # Side apertures are real holes, inset into a continuous stamped reveal.
    x0, x1, z0, z1, r = bounds
    low, high = (1.17, 3.02) if inset else (BOTTOM, BELT)
    panel(m, sign, lead, a, b, heights(low, z0), inset)
    panel(m, sign, lead, a, b, heights(z1, high), inset)
    left, right, z = outline(x0, x1, z0, z1, r)
    panel(m, sign, lead, a, left, z, inset)
    panel(m, sign, lead, right, b, z, inset)
    rim = side(np.r_[left, right[::-1], left[0]], np.r_[z, z[::-1], z[0]], sign, inset)
    sweep(m["seal"], rim, 0.012, 6)
    sweep(m["cabTrim"], rim - [0, 0.022 * sign, 0], 0.013, 5)
    strip(m["seal"], rim, rim - [0, 0.065 * sign, 0], [0, sign, 0])
    patch(m[kind], partial(side, sign=sign, inset=inset + 0.014), np.stack([left, right]), z, sign)


def door(m, sign, lead, a, b, crew=False):
    depth = 0.015 if crew else 0.026
    c = (a + b) / 2
    window_x = c if crew else a + 0.285 if lead else b - 0.285
    half = 0.18 if crew else 0.158
    opening(
        m,
        sign,
        lead,
        a,
        b,
        (window_x - half, window_x + half, 2.15 if crew else 1.96, 2.894 if crew else 2.864, 0.039),
        "driver",
        depth,
    )
    panel(m, sign, lead, a, b, heights(BOTTOM, 1.17))
    panel(m, sign, lead, a, b, [3.02, BELT])
    z = heights(1.17, 3.02)
    for x, d in [(a, 1), (b, -1)]:
        line = side(x, z, sign)
        strip(m["dashboard"], line, line - [0, sign * depth, 0], [d, 0, 0])
        sweep(m["seal"], line - [0, sign * depth, 0], 0.009, 6)
        if crew:
            rail = side(x - d * 0.048, heights(1.29, 2.55), sign, -0.029)
            sweep(m["column"], rail, 0.012, 8)
            for p in [rail[0], rail[-1]]:
                cylinder(m["column"], p, p - [0, sign * 0.036, 0], 0.014, 8)
    for h in (1.17, 3.02):
        line = side([a, b], h, sign)
        strip(m["equipment"], line, line - [0, sign * depth, 0], [0, 0, 1 if h < 2 else -1])
        sweep(m["seal"], line - [0, sign * depth, 0], 0.011, 6)
    # Rounded extruded door surrounds, drip edge and steel tread.
    left, right, h = outline(a, b, 1.17, 3.02, 0.048)
    profile = side(np.r_[left, right[::-1], left[0]], np.r_[h, h[::-1], h[0]], sign, -0.003)
    sweep(m["column"], profile, 0.01, 6)
    y = sign * width(3.05)
    box(m["column"], a - 0.015, b + 0.015, y - 0.019, y + 0.019, 3.04, 3.056)
    y = sign * width(1.17)
    box(m["steel"], a, b, y - 0.037, y + 0.037, 1.142, 1.17)
    if crew:
        x = b - 0.057
        y = sign * 1.441
        box(m["steel"], x - 0.022, x + 0.022, y - 0.015, y + 0.015, 1.803, 1.92)
        cylinder(m["chrome"], (x, y, 1.885), (x - 0.115, y, 1.885), 0.015, 10)
        box(m["seal"], a + 0.058, b - 0.058, y - 0.004, y + 0.004, 2.906, 2.938)
        cylinder(m["steel"], (x, y, 1.822), (x, y + 0.022 * sign, 1.822), 0.017, 10)


def decal(m, key, sign, x, z, w, h):
    u, v = np.meshgrid([0, 1], np.linspace(0, 1, 5))
    patch(
        m[key],
        partial(side, sign=sign, inset=-0.016 if key == "display" else -0.006),
        x + sign * w * (0.5 - u),
        z + h * (0.5 - v),
        sign,
        np.stack([u, v], -1),
    )


def layout(number, half=False):
    count = {1: 5, 7: 6}.get(number, 4 if half else 8)
    start = 4.259 if number in (1, 7) else 0.581
    return [(start + 2.14 * i, start + 2.14 * i + 1.74) for i in range(count)]


def coach(m, number, length, half):
    lead = number in (1, 7)
    bays = layout(number, half)
    for sign in (-1, 1):
        if lead:
            z = np.unique(np.r_[LOW, np.linspace(BOTTOM, BELT, 55)])
            panel(m, sign, True, nose(END, z)[:, 0], 1.2, z)
            door(m, sign, True, 1.2, 1.68, True)
            panel(m, sign, True, 1.68, 2.25, LOW)
            decal(m, "seibu", sign, 1.96, 2.855, 0.243, 0.318)
            door(m, sign, True, 2.25, 3.15)
            decal(m, f"number{number}", sign, 3.236, 2.772, 0.092, 0.212)
            decal(m, "wordmark", sign, 18.00, 2.293, 1.79, 0.70)
            if number == 1:
                y = sign * 1.45
                box(m["column"], 17.46, 17.741, y - 0.003, y + 0.003, 2.711, 2.957)
                for h in np.linspace(2.771, 2.906, 4):
                    box(m["cabTrim"], 17.49, 17.716, y - 0.005, y + 0.005, h, h + 0.016)
                cylinder(m["seal"], (17.70, y, 2.735), (17.70, y + 0.012 * sign, 2.735), 0.011, 8)
            start = 3.15
            high_start = nose(END, HIGH)[:, 0]
        else:
            start = high_start = 0
        panel(m, sign, lead, high_start, length, HIGH)
        for j, (a, b) in enumerate(bays):
            end = b + 0.20
            opening(m, sign, lead, start, end, (a, b, 1.96, 2.866, 0.063), "window")
            start = end
        if number != 7 and not half:
            x, w = (15.225, 1.03) if lead else (18.431, 0.9)
            panel(m, sign, lead, start, x, LOW)
            door(m, sign, lead, x, x + w)
            start = x + w
            decal(m, f"number{number}", sign, x - 0.084, 2.782, 0.09, 0.215)
            if lead:
                decal(m, "access", sign, x - 0.22, 2.787, 0.13, 0.13)
        panel(m, sign, lead, start, length, LOW)
        if not half:
            decal(m, f"fleet{number}", sign, 9.47 if lead else 10.04, 1.206, 0.249, 0.056)
            dx = 9.795 if lead else 10.385
            y = sign * 1.45
            box(m["seal"], dx - 0.308, dx + 0.308, y - 0.004, y + 0.004, 2.985, 3.16)
            decal(m, "display", sign, dx, 3.072, 0.592, 0.162)
            xx = dx - 0.99
            for h in [2.975, 3.038, 3.101]:
                cylinder(m["steel"], (xx, y, h), (xx, y + sign * 0.019, h), 0.038, 10)
                cylinder(m["markerGlass"], (xx, y + sign * 0.019, h), (xx, y + sign * 0.034, h), 0.025, 10)
    for x in [length] if lead else [0, length]:
        z = np.r_[LOW[:-1], HIGH]
        strip(m["equipment"], xyz(x, -width(z), z), xyz(x, width(z), z), [1 if x else -1, 0, 0])
    box(m["under"], 0.79 if lead else 0, length, -1.342, 1.342, 0.965, 1.097)
    box(m["floor"], 1.2 if lead else 0, length, -1.344, 1.344, 1.096, 1.17)
