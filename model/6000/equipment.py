"""Running gear, rooftop equipment and inter-car connections."""

import numpy as np
from build_laview import box, cylinder
from surfaces import xyz, sweep
from geometry import join, fill


def bogie(m, center):
    steel, frame, rubber = m["steel"], m["equipment"], m["under"]
    box(rubber, center - 0.721, center + 0.721, -0.776, 0.776, 0.434, 0.721)
    for dx in (-1.05, 1.05):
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
    # Cast frames arch down to the bolster, with paired axlebox cradles.
    for sign in (-1, 1):
        y = sign * 1.011
        for d in (-1, 1):
            x = center + d * 1.05
            # Split the outer web into horizontal bands to retain the openings.
            top = [(0.001, 0.692), (0.24, 0.711), (0.548, 0.841), (0.737, 0.876), (1.561, 0.868)]
            bottom = [(0.001, 0.488), (0.24, 0.506), (0.548, 0.629), (0.737, 0.681), (1.561, 0.681)]
            for i in range(len(top) - 1):
                shape = np.array([top[i], top[i + 1], bottom[i + 1], bottom[i]])
                web = xyz(center + d * shape[:, 0], y, shape[:, 1])
                fill(frame, web, (0, sign, 0))
                join(frame, web, web - [0, sign * 0.155, 0])
            for off in (-1, 1):
                a = x + off * 0.247
                cylinder(frame, (a, y, 0.724), (a - off * 0.029, y, 0.232), 0.048, 6)
            cylinder(frame, (x - 0.222, y, 0.233), (x + 0.222, y, 0.233), 0.044, 7)
            cylinder(
                frame, (x - 0.18, y + sign * 0.029, 0.775), (x + 0.183, y + sign * 0.029, 0.775), 0.097, 12
            )
            cylinder(
                steel,
                (x + d * 0.175, y + sign * 0.032, 0.772),
                (x + d * 0.32, y + sign * 0.032, 0.772),
                0.023,
                7,
            )
            disk_y = sign * 1.117
            cylinder(frame, (x, y, 0.43), (x, disk_y, 0.43), 0.136, 15)
            cylinder(steel, (x, disk_y, 0.43), (x, disk_y + 0.013 * sign, 0.43), 0.103, 13)
            for angle in np.arange(4) * np.pi / 2:
                a = x + 0.073 * np.cos(angle)
                z = 0.43 + 0.073 * np.sin(angle)
                cylinder(frame, (a, disk_y + 0.012 * sign, z), (a, disk_y + 0.021 * sign, z), 0.012, 5)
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
            (6.45, 8.21, 3, 0.26),
            (8.38, 10.34, 2, 0.222),
            (11.22, 11.96, 1, 0.298),
            (12.22, 13.38, 2, 0.241),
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
        # Secondary tanks, contactors, and jacked-up cable clamps behind the fascia.
        y = sign * 0.946
        for x in [5.11, 10.797, 14.181] if lead else [5.842, 10.235, 14.231]:
            box(trim, x - 0.415, x + 0.41, y - 0.103, y + 0.103, 0.506, 0.921)
            box(body, x - 0.375, x + 0.366, y - 0.12, y + 0.12, 0.522, 0.848)
            cylinder(dark, (x - 0.48, y, 0.68), (x + 0.434, y, 0.68), 0.15, 10)
        cylinder(dark, (4.684, y, 0.786), (15.111, y, 0.786), 0.061, 8)
        cylinder(body, (5.11, y, 0.864), (15.716, y, 0.864), 0.034, 8)
        for start in [4.72, 13.521] if lead else [5.61, 10.434, 15.069]:
            box(body, start - 0.056, start + 0.479, y - 0.094, y + 0.109, 0.779, 0.919)
            for d in (0, 0.063):
                sweep(
                    dark,
                    [
                        (start, y + d, 0.913),
                        (start + 0.063, y + d, 0.507),
                        (start + 0.187, y + d, 0.421),
                        (start + 0.32, y + d, 0.493),
                        (start + 0.393, y + d, 0.896),
                    ],
                    0.024,
                    6,
                )
        if lead:
            box(body, 0.641, 0.701, y - 0.049, y + 0.049, 0.123, 0.926)
        else:
            cylinder(body, (9.956, y * 0.86, 0.52), (11.038, y * 0.86, 0.52), 0.236, 16)
            for x in (10.08, 10.827):
                cylinder(trim, (x, y * 0.86, 0.52), (x + 0.042, y * 0.86, 0.52), 0.247, 16)


def gangway(m, gap):
    # Leave the corridor open behind the glazed end doors.
    box(m["floor"], 0, gap, -0.69, 0.69, 1.056, 1.18)
    box(m["under"], 0, gap, -0.69, 0.69, 3.068, 3.336)
    for s in (-1, 1):
        box(m["under"], 0, gap, s * 0.549 - 0.141, s * 0.549 + 0.141, 1.18, 3.068)
    for x in np.linspace(0.021, gap - 0.021, 9):
        for s in (-1, 1):
            box(m["cabTrim"], x - 0.012, x + 0.012, s * 0.69 - 0.04, s * 0.69 + 0.04, 1.051, 3.386)
        box(m["cabTrim"], x - 0.012, x + 0.012, -0.65, 0.65, 3.32, 3.386)
    for s in (-1, 1):
        y = 1.342 * s
        for x in (0, gap):
            box(m["roof"], x - 0.096, x + 0.096, y - 0.029, y + 0.029, 1.489, 2.481)
            cylinder(m["steel"], (x, y, 0.938), (x, y, 3.298), 0.024, 8)
        u = np.linspace(0, np.pi, 14)
        sweep(m["under"], xyz(gap / 2 - 0.323 * np.cos(u), 0.943 * s, 0.884 - 0.564 * np.sin(u)), 0.049)
    cylinder(m["equipment"], (-0.084, 0, 0.824), (gap + 0.084, 0, 0.824), 0.135, 12)


def pantograph(m):
    """PT44-style diamond with paired arms and raised twin carbon strips."""
    frame, metal = m["equipment"], m["steel"]
    center = 3.26
    for s in (-1, 1):
        y = s * 0.403
        for x in (center - 0.692, center + 0.692):
            cylinder(m["insul"], (x, y, 3.628), (x, y, 3.83), 0.063, 10)
            for h in (3.671, 3.716, 3.761, 3.806):
                cylinder(m["insul"], (x, y, h), (x, y, h + 0.018), 0.091, 10)
        cylinder(frame, (center - 0.81, y, 3.84), (center + 0.81, y, 3.84), 0.042, 8)
        sweep(
            frame,
            [
                (0, y, 3.396),
                (0.064, y, 3.777),
                (0.225, y, 3.826),
                (1.18, y, 3.826),
                (1.384, y, 3.708),
                (3.34, y, 3.708),
            ],
            0.034,
            7,
        )
        for a in (0.251, 0.87, 1.544, 2.176, 3.175):
            box(frame, a - 0.033, a + 0.033, y - 0.093, y + 0.093, 3.613, 3.717)
        for d in (-1, 1):
            a = center + d * 0.796
            box(m["gold"], a - 0.045, a + 0.045, y - 0.039, y + 0.039, 3.803, 3.88)
        sweep(frame, [(0.08, y, 3.749), (0.005, y, 3.698), (-0.07, y, 3.575), (-0.073, y, 3.292)], 0.021, 6)
        q = center + s * 0.34
        knee = center + s * 1.119
        cylinder(frame, (q, -0.445, 3.855), (q, 0.445, 3.855), 0.056, 10)
        cylinder(m["rust"], (q, -0.398, 3.872), (q, 0.398, 3.872), 0.045, 10)
        cylinder(frame, (knee, -0.352, 4.36), (knee, 0.352, 4.36), 0.031, 8)
        cylinder(metal, (q, 0, 3.919), (knee, 0, 4.36), 0.035, 9)
        for side in (-1, 1):
            a = side * 0.307
            cylinder(frame, (q, a, 3.865), (knee, a, 4.36), 0.016, 8)
            cylinder(frame, (knee, a, 4.36), (center + s * 0.078, a, 5.003), 0.023, 9)
            cylinder(metal, (knee, a, 4.36), (center + s * 0.078, -a, 5.003), 0.009, 5)
            cylinder(metal, (center + s * 0.078, a, 5.003), (center + s * 0.127, a, 5.102), 0.021, 7)
            cylinder(frame, (center - 0.158, a, 5.06), (center + 0.158, a, 5.06), 0.019, 7)
            cylinder(metal, (knee, a - 0.042, 4.36), (knee, a + 0.042, 4.36), 0.049, 8)
        x = center + s * 0.124
        cylinder(frame, (x, -0.751, 5.111), (x, 0.751, 5.111), 0.019, 9)
        for side in (-1, 1):
            sweep(
                frame,
                [(x, side * 0.702, 5.11), (x, side * 0.822, 5.093), (x, side * 0.878, 5.046)],
                0.017,
                7,
            )
            cylinder(m["rust"], (x, side * 0.878, 5.046), (x, side * 0.981, 4.917), 0.019, 7)
            t = np.linspace(0, 6 * np.pi, 22)
            sweep(
                metal,
                xyz(x + 0.018 * np.cos(t), side * 0.311 + 0.018 * np.sin(t), 5.02 + 0.083 * t / t[-1]),
                0.005,
                4,
            )
    box(m["roof"], 0.468, 1.106, -0.486, 0.486, 3.788, 3.957)
    for x in np.linspace(0.51, 1.072, 6):
        box(m["equipment"], x, x + 0.04, -0.465, 0.465, 3.954, 3.971)
    cylinder(m["insul"], (5.313, 0, 3.666), (5.313, 0, 4.045), 0.067, 10)
    for h in np.linspace(3.751, 3.996, 5):
        cylinder(metal, (5.313, 0, h), (5.313, 0, h + 0.012), 0.093, 10)
