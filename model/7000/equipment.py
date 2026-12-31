"""Running gear, rooftop equipment and inter-car connections."""

import numpy as np
from build_laview import box, cylinder
from surfaces import xyz, sweep
from geometry import join, fill


def bogie(m, center, motor):
    steel, frame, rubber = m["steel"], m["bogie"], m["under"]
    box(rubber, center - 0.721, center + 0.721, -0.776, 0.776, 0.434, 0.721)
    for dx in (-1.10, 1.10):
        x = center + dx
        cylinder(frame, (x, -1.027, 0.43), (x, 1.027, 0.43), 0.107, 14)
        for sign in (-1, 1):

            def disk(mat, start, end, radius, seg=26):
                cylinder(mat, (x, sign * start, 0.43), (x, sign * end, 0.43), radius, seg)

            # 860 mm diameter at the running surface, with inset hub and flange.
            disk(rubber, 0.505, 0.532, 0.451)
            disk(m["tread"], 0.531, 0.64, 0.43)
            disk(rubber, 0.631, 0.65, 0.411)
            disk(frame, 0.65, 0.672, 0.297)
            disk(rubber, 0.672, 0.718, 0.187, 16)
            disk(m["cabTrim"], 0.925, 1.039, 0.141, 16)
            disk(frame, 0.767, 0.858, 0.162, 20)
            disk(frame, 1.039, 1.075, 0.108, 12)
            if not motor:
                disk(m["steel"], 0.690, 0.706, 0.266, 20)
                disk(rubber, 0.637, 0.664, 0.257, 20)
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
            x = center + d * 1.10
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
    if motor:
        for x, y in ((center - 0.67, -0.35), (center + 0.67, 0.35)):
            cylinder(frame, (x, y - 0.31, 0.51), (x, y + 0.31, 0.51), 0.205, 15)


def underframe(m, length, lead, number):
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
    if number == 3:
        groups = [(length - b, length - a, count, base) for a, b, count, base in groups]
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
                    for z in np.linspace(0.570, 0.756, 9):
                        box(dark, left + 0.088, right - 0.088, y - 0.006, y + 0.006, z, z + 0.011)
                        box(trim, left + 0.088, right - 0.088, y - 0.010, y + 0.010, z + 0.009, z + 0.013)
                for z in (base + 0.097, 0.749):
                    box(body, right - 0.044, right + 0.026, y - 0.027, y + 0.027, z, z + 0.031)
                if i % 2:
                    for x in np.linspace(left + 0.076, right - 0.076, 10):
                        box(trim, x, x + 0.014, y - 0.009, y + 0.009, base + 0.07, 0.511)
    if number == 1:
        for y, mat in ((-0.67, "rust"), (0.67, "bogie")):
            cylinder(m[mat], (4.49, y, 0.598), (5.53, y, 0.598), 0.159, 20)
            for x in (4.63, 5.32):
                cylinder(trim, (x, y, 0.598), (x+0.028, y, 0.598), 0.165, 16)
            sweep(m["steel"], [(5.53, y, 0.598), (5.61, y, 0.598),
                               (5.65, y, 0.64), (5.65, y, 0.86)], 0.016, 7)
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


def pantograph(m, version, raised=False):
    """PT7108 single arm on a low, insulated frame at the Car4 end."""
    x = 17.34
    for y in (-0.421, 0.421):
        box(m["gold"], x - 0.87, x + 0.82, y - 0.048, y + 0.048, 3.79, 3.826)
        for d in (-0.67, 0.65):
            cylinder(m["insul"], (x + d, y, 3.652), (x + d, y, 3.798), 0.052, 10)
            for z in (3.68, 3.718, 3.756):
                cylinder(m["cooler"], (x + d, y, z), (x + d, y, z + 0.014), 0.079, 12)
        sweep(m["under"], [(x + 1.80, 0.83 * np.sign(y), 3.589), (x + 1.22, y, 3.658),
                           (x + 0.74, y, 3.698), (x + 0.35, y, 3.695),
                           (x + 0.13, y, 3.812)], 0.014, 7)
        box(m["gold"], x - 0.58, x + 0.46, y - 0.016, y + 0.016, 3.828, 3.852)
    for d in (-0.71, 0.67):
        box(m["gold"], x + d - 0.036, x + d + 0.036, -0.46, 0.46, 3.792, 3.829)
    arrester = (x + 1.13, 0)
    cylinder(m["insul"], (*arrester, 3.647), (*arrester, 3.964), 0.052, 14)
    for z in np.linspace(3.69, 3.92, 8):
        cylinder(m["insul"], (*arrester, z), (*arrester, z + 0.012), 0.086, 14)
    sweep(m["under"], [(x + 1.13, 0, 3.957), (x + 1.20, 0, 3.978),
                       (x + 1.37, 0, 3.92), (x + 1.44, 0.36, 3.74)], 0.014, 7)
    pivot = (x + 0.58, 0, 3.849)
    elbow = (x - 0.51, 0, 4.49 if raised else 3.920)
    contact = (x + 0.38, 0, 5.105 if raised else 4.019)
    cylinder(m["cooler"], pivot, elbow, 0.033, 12)
    cylinder(m["steel"], (elbow[0], -0.284, elbow[2]), (elbow[0], 0.284, elbow[2]), 0.028, 10)
    for y in (-0.25, 0.25):
        sweep(m["cooler"], [(elbow[0], y, elbow[2]), (contact[0] - 0.33, y, contact[2] - 0.014),
                            (contact[0], y * 0.54, contact[2])], 0.018, 8)
        for cx in (-0.10, 0.11):
            knee = (contact[0] + cx, y * 2.66, contact[2] + 0.009)
            sweep(m["chrome"], [(contact[0] + cx, y * 0.54, contact[2]), knee], 0.013, 7)
            sweep(m["orange"], [knee, (contact[0] + cx, y * 3.02, contact[2] - 0.008),
                               (contact[0] + cx, y * 3.40, contact[2] - 0.045)], 0.016, 7)
    for offset in (-0.105, 0.105):
        box(m["under"], contact[0] + offset - 0.017, contact[0] + offset + 0.017,
            -0.679, 0.679, contact[2] + 0.023, contact[2] + 0.039)
    for y in (-0.48, 0.48):
        z = 3.725 if version == "B" else 3.743
        box(m["equipment"], x + 0.83, x + 1.22, y - 0.142, y + 0.142, 3.646, z)
        box(m["silver"], x + 0.81, x + 1.24, y - 0.157, y + 0.157, z, z + 0.047)
