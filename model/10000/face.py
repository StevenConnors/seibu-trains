"""Compound windscreens, raked lamp band, cab, cowcatcher and Shibata coupler."""

import numpy as np
from build_laview import box, cylinder
from surfaces import patch, strip, sweep, cushion, xyz, unit
from shell import BOTTOM, TOP, END, nose
from paint import wrap_uv


def screen(t):
    relative = abs(t) / END
    corner = np.clip((relative - 0.82) / 0.18, 0, 1)
    rounding = 1 - np.sqrt(1 - corner**2)
    return 2.302 + 0.029 * relative**2 + 0.216 * rounding, 3.318 - 0.172 * relative**2 - 0.142 * rounding


def skin(m, t, z):
    u, v = np.broadcast_arrays(t, z)
    pos = nose(u, v)
    patch(m["paint"], nose, u, v, 1, wrap_uv(pos[..., 0], v, True))


def shell(m):
    t = np.unique(np.r_[np.linspace(-END, END, 97), -1.18, -1.12, -0.355, 0.355, 1.12, 1.18])
    sill, head = screen(t)
    # The coupler rises through a rounded notch cut into the base of the chin.
    d = np.clip((abs(t) - 0.313) / 0.043, 0, 1)
    low = np.where(abs(t) > 0.355, BOTTOM, 1.082 - 0.043 * (1 - np.sqrt(1 - d * d)))
    skin(m, t, np.linspace(low, 1.816, 32))
    skin(m, t, np.linspace(2.165, sill, 11))
    # The centre aperture is filled by the recessed signboard. Leave space
    # for the two circular openings on each side.
    for d in (-1, 1):
        for a, b in [(0.409, 0.66), (1.239, END)]:
            skin(m, d * np.linspace(a, b, 26), np.linspace(1.816, 2.165, 12)[:, None])
    p = nose(t, low)
    strip(m["under"], p, xyz(0.91, p[:, 1], low), [0, 0, -1])
    skin(m, t, np.linspace(head, TOP, 36))
    for z in (sill, head):
        sweep(m["seal"], nose(t, z), 0.008, 6)
        sweep(m["trim"], nose(t, z + (0.016 if z is head else -0.016)), 0.012, 8)
    for side in (-1, 1):
        for start, end, key in [
            (0, 0.007, "seal"),
            (0.007, 1.123, "windscreen"),
            (1.123, 1.135, "seal"),
            (1.135, 1.187, "trim"),
            (1.187, 1.20, "seal"),
            (1.20, END - 0.052, "driver"),
            (END - 0.052, END - 0.035, "seal"),
            (END - 0.035, END, "trim"),
        ]:
            a = side * np.linspace(start, end, max(2, int((end - start) * 42)))
            bottom, top = screen(a)
            if key == "windscreen":
                patch(m[key], nose, a, np.linspace(bottom, top - 0.151, 9))
                patch(m["shade"], nose, a, np.linspace(top - 0.151, top, 4))
            else:
                patch(m[key], nose, a, np.linspace(bottom, top, 9))
        for x in (1.134, 1.19):
            sweep(m["trim"], nose(x * side, np.linspace(*screen(x), 12)), 0.009, 6)


def signboard(m):
    def frame(w, h, depth):
        t = np.r_[-w, w, w, -w, -w]
        z = 1.9905 + np.r_[-h, -h, h, h, -h]
        return nose(t, z) + [depth, 0, 0]

    last = frame(0.409, 0.1745, 0)
    for key, w, h, d in [
        ("trim", 0.402, 0.167, 0.004),
        ("rim", 0.39, 0.154, 0.009),
        ("seal", 0.363, 0.138, 0.071),
    ]:
        edge = frame(w, h, d)
        strip(m[key], last, edge, [-1, 0, 0.3])
        last = edge
    # The destination roll behind a gently curved clear cover.
    u, v = np.meshgrid([0, 1], [0, 1])
    patch(
        m["destination"],
        lambda y, z: nose(y, z) + [0.071, 0, 0],
        0.726 * (0.5 - u),
        1.9905 + 0.276 * (0.5 - v),
        1,
        np.stack([u, v], -1),
    )
    patch(
        m["glass"],
        lambda y, z: nose(y, z) + [0.011, 0, 0],
        np.linspace(-0.389, 0.389, 13),
        np.linspace(1.838, 2.143, 9)[:, None],
    )


def lamp(m, t, outer, rear):
    # Map a circular flange to the rectangular boundary of its patch in
    # developed coordinates, preserving the continuous paint across each lip.
    z = 1.96
    left, right = (0.95, 1.239) if outer else (0.66, 0.95)
    sign = np.sign(t)
    tx = np.linspace(left, right, 17)
    tz = np.linspace(1.816, 2.165, 19)
    u = sign * np.r_[tx[:-1], np.full(18, right), tx[:0:-1], np.full(19, left)]
    v = np.r_[np.full(16, tz[0]), tz[:-1], np.full(16, tz[-1]), tz[::-1]]
    a = np.arctan2(v - z, u - t)
    c, s = np.cos(a), np.sin(a)
    skin(m, np.stack([u, t + 0.122 * c]), np.stack([v, z + 0.122 * s]))

    def ring(r, depth):
        return nose(t + r * c, z + r * s) + [depth, 0, 0]

    for key, r1, r2, d1, d2 in [
        ("trim", 0.122, 0.116, 0, -0.002),
        ("steel", 0.116, 0.112, -0.002, 0.004),
        ("seal", 0.112, 0.106, 0.004, 0.008),
        ("cabTrim", 0.106, 0.096, 0.008, 0.045),
        ("seal", 0.096, 0.092, 0.045, 0.052),
        ("reflector", 0.092, 0.086, 0.052, 0.056),
    ]:
        strip(m[key], ring(r1, d1), ring(r2, d2), [-1, 0, 0.26])
    lit = rear == outer
    key = ("backlight" if rear else "head") if lit else ("tail" if outer else "inactive")
    strip(m["reflector" if lit else key], ring(0.086, 0.056), ring(0.057, 0.076), [-1, 0, 0.27])
    strip(m[key], ring(0.057, 0.076), ring(0, 0.052), [-1, 0, 0.27])
    for r1, r2, d1, d2 in [
        (0.092, 0.051, 0.049, 0.025),
        (0.051, 0.019, 0.025, 0.021),
        (0.019, 0, 0.021, 0.02),
    ]:
        strip(m["glass"], ring(r1, d1), ring(r2, d2), [-1, 0, 0.31])
    if lit:
        for angle in np.arange(0, np.pi * 2, 0.46):
            p = nose(t + 0.069 * np.cos(angle), z + 0.069 * np.sin(angle))
            cylinder(
                m["head" if not rear else "backlight"],
                p + [0.057, 0, 0],
                p + [0.06, 0, 0],
                0.006 + 0.003 * np.cos(4 * angle),
                6,
            )


def fittings(m, rear):
    signboard(m)
    for s in (-1, 1):
        lamp(m, s * 0.804, False, rear)
        lamp(m, s * 1.097, True, rear)
        y = s * np.linspace(0.49, 1.238, 23)
        # Thin, projecting brow over each pair of lights.
        for z in [2.172, 2.195]:
            sweep(m["trim"], nose(y, z) - [0.031, 0, 0], 0.009)
        p = nose(y, 2.199)
        strip(m["trim"], p, p - [0.039, 0, 0], [0, 0, 1])
        strip(m["trim"], p - [0.039, 0, 0], p - [0.039, 0, 0.028], [-1, 0, 0])
        for t in [s * 0.53, s * 1.181]:
            cylinder(m["steel"], nose(t, 2.178), nose(t, 2.178) - [0.036, 0, 0], 0.012, 8)
    for pivot in [0.261, -0.676]:
        base = nose(pivot, 2.249)
        cylinder(m["seal"], base, base - [0.060, 0, 0], 0.028, 14)
        cylinder(m["steel"], base - [0.060, 0, 0], base - [0.067, 0, 0], 0.018, 12)
        for dy in [-0.031, 0.022]:
            sweep(
                m["cab"],
                [
                    nose(pivot + dy + y, 2.25 + h) - [0.051, 0, 0]
                    for y, h in [(0, 0), (0.08, 0.066), (0.417, 0.327), (0.431, 0.349)]
                ],
                0.0075,
                6,
            )
        z = np.linspace(2.33, 2.948, 10)
        for x, key in [(0.019, "seal"), (0.031, "cabTrim")]:
            sweep(m[key], nose(pivot + 0.43 + 0.026 * (z - 2.6), z) - [x, 0, 0], 0.009, 6)
        jet = nose(pivot - 0.107, 2.242)
        cylinder(m["cab"], jet, jet - [0.03, 0, 0], 0.013, 8)


def cab(m):
    box(m["cab"], 2.026, 2.071, -1.347, 1.347, 1.15, 3.309)
    box(m["cabTrim"], 1.979, 2.026, -0.297, 0.297, 1.34, 3.16)
    box(m["under"], 1.962, 1.979, -0.236, 0.236, 1.97, 2.95)
    for s in (-1, 1):
        y = s * 0.742
        # Driver's instruments and the electrical cabinet have different silhouettes.
        h = 2.947 if s == 1 else 2.841
        box(m["dashboard"], 1.982, 2.026, y - 0.254, y + 0.254, 2.31, h)
        box(m["screen"], 1.962, 1.982, y - 0.239, y + 0.239, 2.325, h - 0.018)
        cylinder(m["steel"], (1.952, y - 0.23, 2.33), (1.952, y + 0.23, 2.33), 0.009, 8)
        if s == 1:
            cushion(m["cabTrim"], [1.682, y, 2.268], [0.204, 0.482, 0.688], 0.076, 0.10, steps=1)
            cushion(m["cabTrim"], [1.739, y, 2.629], [0.172, 0.341, 0.163], 0.055, steps=1)
            box(m["cab"], 0.57, 0.768, y - 0.285, y + 0.285, 2.155, 2.394)
            box(m["dashboard"], 0.718, 0.756, y - 0.206, y + 0.206, 2.381, 2.412)
            cylinder(m["cabTrim"], (0.85, y + 0.152, 2.24), (0.891, y + 0.152, 2.434), 0.011, 10)
            cylinder(m["seal"], (0.891, y + 0.088, 2.434), (0.891, y + 0.216, 2.434), 0.023, 10)
        else:
            box(m["screen"], 1.834, 1.957, y - 0.279, y + 0.279, 2.539, 2.565)
            box(m["cab"], 0.716, 0.899, y - 0.21, y + 0.21, 2.259, 2.376)
            for dx in np.arange(-0.155, 0.18, 0.064):
                cylinder(m["dashboard"], (0.698, y + dx, 2.339), (0.736, y + dx, 2.339), 0.021, 10)
        box(m["cab"], 0.9, 1.1, y - 0.401, y + 0.401, 3.016, 3.13)
    box(m["cab"], 0.27, 1.11, -1.21, 1.21, 1.22, 2.266)
    box(m["cabTrim"], 0.289, 0.992, -1.267, 1.267, 2.265, 2.29)
    box(m["cab"], 0.924, 2.026, -1.229, 1.229, 3.132, 3.236)


def skirt(m):
    # Flat-bottomed, raked apron. Its trailing edge curls up in front of the axles.
    def bow(t, z):
        a = np.clip((abs(t) - 0.966) / 0.409, 0, np.pi / 2)
        y = (np.minimum(abs(t), 0.966) + 0.409 * np.sin(a)) * np.sign(t)
        x = 0.105 + 0.189 * (z - 0.223) + 0.405 * (1 - np.cos(a)) + 0.016 * y * y
        return xyz(x, y * (1 - 0.103 * (0.881 - z) / 0.658), z)

    edge = 0.966 + 0.409 * np.pi / 2
    t = np.unique(np.r_[np.linspace(-edge, edge, 97), -0.36, -0.345, -0.33, -0.31, 0.31, 0.33, 0.345, 0.36])
    h = np.where(abs(t) < 0.359, 0.566 + 0.022 * np.clip((abs(t) - 0.318) / 0.04, 0, 1) ** 2, 0.881)
    a, z = np.broadcast_arrays(t, np.linspace(0.223, h, 12))
    patch(m["apron"], bow, a, z)
    for z in (0.223, h):
        line = bow(t, z)
        strip(m["equipment"], line, line + [0.049, 0, 0], [0, 0, 1 if z is h else -1])
    for s in (-1, 1):
        z = np.linspace(0.223, 0.881, 29)
        p = bow(s * edge, z)
        q = xyz(0.635 + 0.74 * ((z - 0.223) / 0.658) ** 0.44, p[:, 1], z)
        strip(m["apron"], p, q, [0, s, -0.17])
        strip(m["steel"], q, q - [0, 0.028 * s, 0], [1, 0, -1])
        for y in (0.52, 0.98):
            box(m["equipment"], 0.348, 0.436, s * y - 0.012, s * y + 0.012, 0.744, 1.023)
        box(m["under"], 0.377, 0.46, 0.689 * s - 0.346, 0.689 * s + 0.346, 0.85, 1)
        for t in (0.651, 0.996):
            x = bow(s * t, 0.882)[0]
            box(m["steel"], x + 0.019, x + 0.061, t * s - 0.013, t * s + 0.013, 0.86, 1.002)
        sweep(m["column"], bow(s * 0.862, np.linspace(0.223, 0.88, 13)) - [0.001, 0, 0], 0.0027, 5)
    box(m["under"], 0.42, 0.97, -1.169, 1.169, 0.512, 1.159)
    box(m["seal"], 0.286, 0.43, -0.362, 0.362, 0.546, 1.081)
    box(m["equipment"], 0.105, 0.59, -0.236, 0.236, 0.72, 0.941)
    box(m["equipment"], -0.091, 0.349, -0.26, 0.26, 0.66, 0.709)
    box(m["cabTrim"], -0.132, 0.165, -0.152, 0.152, 0.698, 0.986)
    for side in (-1, 1):
        cylinder(m["equipment"], (0.02, side * 0.282, 0.685), (0.32, side * 0.282, 0.685), 0.028, 10)
        cylinder(m["steel"], (-0.021, side * 0.264, 0.685), (0.006, side * 0.264, 0.685), 0.018, 6)
    for h in (0.713, 0.984):
        box(m["equipment"], -0.174, 0.18, -0.171, 0.171, h - 0.034, h + 0.034)
        cylinder(m["coupler"], (-0.186, 0, h), (-0.17, 0, h), 0.042, 18)
        cylinder(m["seal"], (-0.19, 0, h), (-0.185, 0, h), 0.026, 18)
        for s in (-1, 1):
            y = 0.103 * s
            cylinder(m["coupler"], (-0.188, y, h), (-0.173, y, h), 0.028, 10)
            cylinder(m["seal"], (-0.192, y, h), (-0.187, y, h), 0.017, 10)
    # Triangular tongue beside the mating socket.
    tri = np.array([[-0.013, 0.923], [0.145, 0.923], [0.145, 0.764]])
    tip_pt = np.array([-0.298, 0.058, 0.854])
    for a, b in zip(tri, np.roll(tri, -1, axis=0)):
        p = np.array([[-0.132, *a], [-0.132, *b], tip_pt])
        n = unit(np.cross(p[1] - p[0], p[2] - p[0]))
        if n[0] > 0:
            n = -n
        m["steel"].add(p, np.tile(n, (3, 1)), None, [[0, 1, 2]])
    # Open triangular socket and the offset locking link.
    ring = np.array([[-0.15, 0.77], [-0.014, 0.77], [-0.15, 0.921], [-0.15, 0.77]])
    sweep(m["steel"], xyz(-0.145, ring[:, 0], ring[:, 1]), 0.009, 6)
    box(m["under"], -0.134, -0.13, -0.15, -0.013, 0.767, 0.923)
    sweep(
        m["coupler"],
        [(-0.086, -0.119, 0.758), (-0.156, -0.202, 0.765), (-0.157, -0.205, 0.895), (-0.07, -0.159, 0.927)],
        0.017,
        8,
    )
    sweep(m["steel"], [(-0.1, 0.145, 0.769), (-0.125, 0.177, 0.71), (-0.126, 0.255, 0.703)], 0.012, 8)
