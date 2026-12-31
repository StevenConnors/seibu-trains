"""Running gear, rooftop equipment and inter-car connections."""

import numpy as np
from build_laview import box, cylinder, grid_idx
from surfaces import xyz, sweep, strip, cushion, unit


def bogie(m, center):
    steel, frame, rubber = m["steel"], m["equipment"], m["under"]
    box(rubber, center - 0.721, center + 0.721, -0.776, 0.776, 0.434, 0.721)
    for dx in (-1.085, 1.085):
        x = center + dx
        cylinder(frame, (x, -1.027, 0.43), (x, 1.027, 0.43), 0.107, 14)
        for sign in (-1, 1):

            def disk(mat, start, end, radius, seg=26):
                cylinder(mat, (x, sign * start, 0.43), (x, sign * end, 0.43), radius, seg)

            # 860 mm diameter at the running surface, with inset hub and flange.
            disk(rubber, 0.493, 0.52, 0.451)
            disk(m["tread"], 0.519, 0.64, 0.43)
            disk(rubber, 0.631, 0.65, 0.411)
            disk(frame, 0.65, 0.672, 0.297)
            disk(rubber, 0.672, 0.718, 0.187, 16)
            disk(m["cabTrim"], 0.925, 1.039, 0.141, 16)
            disk(frame, 0.767, 0.858, 0.162, 20)
            disk(frame, 1.039, 1.075, 0.108, 12)
            for t in np.arange(4) * np.pi / 2:
                a = x + 0.074 * np.cos(t)
                z = 0.43 + 0.074 * np.sin(t)
                cylinder(steel, (a, sign * 1.073, z), (a, sign * 1.09, z), 0.016, 6)
            y = sign * 0.887
            # Helical primary suspension and a trailing arm.
            q = np.linspace(0, np.pi * 7, 43)
            sweep(
                frame,
                xyz(x + 0.094 * np.sin(q), y + 0.094 * np.cos(q), 0.57 + 0.22 * q / q[-1]),
                0.019,
                5,
            )
            direction = np.sign(dx)
            # Brake block and vertical damper on the outboard side of the axle.
            outer = x + 0.443 * direction
            box(frame, outer - 0.057, outer + 0.057, y - 0.096, y + 0.069, 0.352, 0.598)
            cylinder(frame, (outer, y, 0.532), (outer, y, 0.851), 0.064, 10)
            cylinder(steel, (outer, y, 0.53), (outer, y, 0.43), 0.031, 10)
            cylinder(frame, (outer, y, 0.732), (x, y, 0.763), 0.078, 10)
            cylinder(frame, (x, y, 0.645), (x, y, 0.819), 0.082, 10)
            cylinder(frame, (x, y, 0.434), (x - direction * 0.561, y, 0.471), 0.063, 8)
            cylinder(frame, (x, y, 0.786), (x - direction * 0.664, y, 0.684), 0.093, 8)
            sweep(
                rubber,
                [
                    (x, sign * 0.98, 0.471),
                    (x + direction * 0.291, sign * 0.994, 0.34),
                    (x + direction * 0.39, sign * 0.976, 0.38),
                    (x + direction * 0.474, sign * 0.936, 0.881),
                ],
                0.016,
                6,
            )
    for sign in (-1, 1):
        y = sign * 0.895
        box(frame, center - 0.55, center + 0.55, y - 0.1, y + 0.1, 0.459, 0.736)
        for z in (0.473, 0.721):
            box(frame, center - 0.563, center + 0.563, y - 0.121, y + 0.121, z - 0.014, z + 0.014)
        for z in (0.434, 0.491):
            sweep(
                rubber,
                [
                    (center - 0.832, y * 1.109, 0.543),
                    (center - 0.564, y * 1.135, z),
                    (center + 0.562, y * 1.135, z),
                    (center + 0.85, y * 1.109, 0.543),
                ],
                0.019,
                6,
            )
        for step in (-0.035, 0.035):
            cylinder(rubber, (center, y, 0.792 + step), (center, y, 0.862 + step), 0.237, 20)
        cylinder(steel, (center, y, 0.895), (center, y, 0.927), 0.241, 20)
        y = sign * 1.047
        cylinder(steel, (center - 0.391, y, 0.584), (center + 0.391, y, 0.584), 0.032, 10)
        cylinder(frame, (center - 0.221, y, 0.584), (center + 0.239, y, 0.584), 0.084, 12)
        for s in (-1, 1):
            x = center + s * 0.401
            box(frame, x - 0.049, x + 0.049, y - 0.056, y + 0.056, 0.393, 0.747)
            cylinder(steel, (x, y, 0.585), (x, y + 0.071 * sign, 0.585), 0.044, 8)


def underframe(m, length, lead):
    body, dark, trim = m["equipment"], m["under"], m["cabTrim"]
    box(dark, 1.876 if lead else 0.072, length - 0.045, -1.097, 1.097, 0.865, 0.957)
    groups = (
        [
            (5.79, 9.42, 5, 0.259),
            (9.51, 13.161, 5, 0.217),
            (13.719, 14.395, 1, 0.319),
            (14.701, 15.404, 1, 0.241),
        ]
        if lead
        else [
            (4.676, 5.47, 1, 0.412),
            (6.431, 9.856, 3, 0.236),
            (11.17, 12.63, 1, 0.31),
            (12.69, 15.333, 4, 0.224),
        ]
    )
    for start, end, count, base in groups:
        box(dark, start, end, -1.103, 1.103, base, 0.878)
        for i in range(count):
            left = start + (end - start) * i / count + 0.017
            right = start + (end - start) * (i + 1) / count - 0.017
            box(body, left, right, -1.132, 1.132, base + 0.02, 0.825)
            for sign in (-1, 1):
                y = 1.132 * sign
                for x in (left + 0.059, right - 0.059):
                    for z in (base + 0.071, 0.791):
                        box(trim, x - 0.043, x + 0.043, y - 0.016, y + 0.016, z - 0.022, z + 0.022)
                box(m["steel"], left + 0.129, left + 0.225, y - 0.009, y + 0.009, 0.549, 0.589)
                if i == 0 or (i == 2 and base < 0.25):
                    for z in np.linspace(0.623, 0.756, 6):
                        box(dark, left + 0.088, right - 0.088, y - 0.006, y + 0.006, z, z + 0.011)
                for z in (base + 0.097, 0.749):
                    box(body, right - 0.044, right + 0.026, y - 0.027, y + 0.027, z, z + 0.031)
                if i % 2:
                    for x in np.linspace(left + 0.076, right - 0.076, 10):
                        box(trim, x, x + 0.014, y - 0.009, y + 0.009, base + 0.07, 0.511)
    for sign in (-1, 1):
        y = sign * 0.946
        cylinder(body, (5.11, y, 0.864), (15.716, y, 0.864), 0.034, 8)
        for start in [5.32, 13.247, 14.35] if lead else [5.61, 10.434, 15.36]:
            for d in (0, 0.063):
                sweep(
                    dark,
                    [
                        (start, y + d, 0.913),
                        (start + 0.063, y + d, 0.378),
                        (start + 0.187, y + d, 0.291),
                        (start + 0.32, y + d, 0.35),
                        (start + 0.393, y + d, 0.896),
                    ],
                    0.024,
                    6,
                )
        if lead:
            box(body, 1.951, 2.011, y - 0.049, y + 0.049, 0.123, 0.926)
        else:
            cylinder(body, (9.956, y * 0.86, 0.52), (11.038, y * 0.86, 0.52), 0.236, 16)
            for x in (10.08, 10.827):
                cylinder(trim, (x, y * 0.86, 0.52), (x + 0.042, y * 0.86, 0.52), 0.247, 16)


def roof(m, lead):
    a, b = (7.9, 13.4) if lead else (7.3, 12.8)
    # A shallow rounded fairing with separate grilles over the intake ends.
    profile = [
        (0, 3.99),
        (0.37, 3.98),
        (0.677, 3.945),
        (0.792, 3.912),
        (0.842, 3.874),
        (0.856, 3.829),
        (0.856, 3.625),
    ]
    half = np.array(profile)
    y, z = np.concatenate([half[:0:-1] * [-1, 1], half]).T
    p = np.stack([xyz(x, y, z) for x in (a, b)])
    n = unit(xyz(0, -np.gradient(z), np.gradient(y)))
    m["roof"].add(p, np.tile(n, (2, 1, 1)), None, grid_idx(*p.shape[:2]))
    for x, d in ((a, 1), (b, -1)):
        strip(m["roof"], xyz(x, y, z), xyz(x, y, 3.62), [-d, 0, 0])
        end = x + d * 1.135
        left, right = sorted((x, end))
        for sign in (-1, 1):
            y0 = 0.862 * sign
            box(m["cabTrim"], left + 0.046, right - 0.046, y0 - 0.007, y0 + 0.007, 3.721, 3.846)
            for h in np.linspace(3.733, 3.829, 4):
                box(m["roof"], left + 0.047, right - 0.047, y0 - 0.013, y0 + 0.013, h, h + 0.009)
            for rib in np.linspace(left + 0.1, right - 0.1, 9):
                box(m["roof"], rib, rib + 0.014, y0 - 0.014, y0 + 0.014, 3.72, 3.844)
        cylinder(m["steel"], (end, -0.597, 3.966), (end, 0.597, 3.966), 0.012, 8)
        for yy in (-0.327, 0.327):
            cylinder(m["equipment"], (x + d * 0.631, yy, 3.957), (x + d * 0.631, yy, 3.995), 0.279, 24)
            for dy in np.linspace(-0.23, 0.23, 7):
                span = np.sqrt(0.28**2 - dy**2)
                cylinder(
                    m["roof"],
                    (x + d * 0.631 - span, yy + dy, 4),
                    (x + d * 0.631 + span, yy + dy, 4),
                    0.012,
                    6,
                )
    for sign in (-1, 1):
        y0 = sign * 0.823
        box(
            m["roof"],
            2.48 if lead else 0.23,
            20.42 if lead else 19.87,
            y0 - 0.042,
            y0 + 0.042,
            3.639,
            3.722,
        )
    if lead:
        for x in (4.4, 6.2):
            cylinder(m["steel"], (x, 0, 3.73), (x, 0, 3.807), 0.084, 12)
            cylinder(m["aerial"], (x, 0, 3.8), (x + 0.035, 0, 3.992), 0.053, 10)
            cushion(m["aerial"], [x + 0.158, 0, 4.0], [0.339, 0.084, 0.058], 0.021, steps=1)


def pantograph(m):
    frame, metal = m["equipment"], m["steel"]
    for y in (-0.408, 0.408):
        for x in (1.763, 3.127):
            cylinder(m["insul"], (x, y, 3.719), (x, y, 3.869), 0.072, 10)
            for h in (3.757, 3.805):
                cylinder(m["cabTrim"], (x, y, h), (x, y, h + 0.017), 0.089, 10)
        cylinder(frame, (1.66, y, 3.867), (3.239, y, 3.867), 0.045, 8)
    cylinder(frame, (2.6, -0.47, 3.893), (2.6, 0.47, 3.893), 0.068, 12)
    knee = np.array([1.63, 0, 4.5])
    head = np.array([2.96, 0, 5.1])
    for y in (-0.232, 0.232):
        cylinder(frame, (2.6, y, 3.9), knee + [0, y * 0.23, 0], 0.036, 10)
    cylinder(frame, knee, head, 0.03, 10)
    cylinder(metal, (2.85, 0, 3.9), knee + [0.2, 0, 0.05], 0.015, 8)
    cylinder(metal, knee - [0, 0.088, 0], knee + [0, 0.088, 0], 0.062, 12)
    for dx in (-0.12, 0.12):
        cylinder(metal, head + [dx, -0.79, 0.022], head + [dx, 0.79, 0.022], 0.023, 10)
    for s in (-1, 1):
        cylinder(frame, head + [-0.15, s * 0.73, 0], head + [0.15, s * 0.73, 0], 0.02, 8)
        sweep(
            frame,
            [head + [0, s * 0.67, 0], head + [0, s * 0.856, -0.04], head + [0, s * 0.93, -0.166]],
            0.021,
        )
        y = s * 0.286
        sweep(
            m["under"],
            [
                (0.09, y, 3.694),
                (0.231, y, 3.911),
                (0.357, y, 3.978),
                (1.024, y, 3.978),
                (1.334, y, 3.708),
            ],
            0.045,
        )
    box(frame, 0.343, 1.078, -0.396, 0.396, 3.966, 4.029)


def gangway(m, gap):
    box(m["under"], 0, gap, -1.187, 1.187, 1.056, 3.336)
    for x in np.linspace(0.021, gap - 0.021, 9):
        box(m["cabTrim"], x - 0.012, x + 0.012, -1.222, 1.222, 1.051, 3.386)
    for s in (-1, 1):
        y = 1.247 * s
        for x in (0, gap):
            box(m["roof"], x - 0.096, x + 0.096, y - 0.029, y + 0.029, 1.489, 2.481)
            cylinder(m["steel"], (x, y, 0.938), (x, y, 3.298), 0.024, 8)
        u = np.linspace(0, np.pi, 14)
        sweep(
            m["under"], xyz(gap / 2 - 0.323 * np.cos(u), 0.943 * s, 0.884 - 0.564 * np.sin(u)), 0.049
        )
    cylinder(m["equipment"], (-0.084, 0, 0.824), (gap + 0.084, 0, 0.824), 0.135, 12)
