"""FS372A/FS072 running gear, inter-car fittings and PT7116 roof equipment."""

import numpy as np

import gear
from build_laview import box, cylinder
from geometry import fill, join, parts
from surfaces import sweep, xyz


def bogie(m, motor):
    truck = parts()
    gear.bogie(truck, 0)
    for key, mesh in truck.items():
        p, n, uv, i = mesh.arrays()
        p[:, 0] *= 1.1 / 1.085
        n[:, 0] *= 1.085 / 1.1
        m[key].add(p, n, uv, i)
    for s in (-1, 1):
        y = 1.043 * s
        profile = [(-1.505, 0.71), (-0.934, 0.71), (-0.68, 0.525), (-0.50, 0.414),
                   (0.50, 0.414), (0.68, 0.525), (0.934, 0.71), (1.505, 0.71)]
        upper = np.array(profile)
        lower = (upper[::-1] - [0, 0.153])
        p = xyz(np.r_[upper[:, 0], lower[:, 0]], y, np.r_[upper[:, 1], lower[:, 1]])
        for i in range(len(upper) - 1):
            first = [i, i+1, len(p)-i-2, len(p)-i-1]
            fill(m["equipment"], p[first], (0, s, 0))
        join(m["equipment"], p, p - [0, s*0.15, 0])
        for sign in (-1, 1):
            x = sign * 1.10
            cylinder(m["cabTrim"], (x, y, 0.43), (x, s*1.131, 0.43), 0.155, 16)
            cylinder(m["equipment"], (x, s*1.131, 0.43), (x, s*1.147, 0.43), 0.105, 14)
            for k in (-1, 1):
                d = x + 0.162*k
                box(m["equipment"], d-0.049, d+0.049, *sorted((s*0.995, s*1.101)), 0.315, 0.717)
                arm = x + k*0.32
                sweep(m["cabTrim"], [(arm, y, 0.683), (arm, y, 0.454),
                                     (arm + k*0.042, y, 0.357)], 0.027, 7)
            cylinder(m["steel"], (x, s*1.144, 0.43), (x, s*1.155, 0.43), 0.066, 10)
            for offset in (-0.057, 0.057):
                cylinder(m["equipment"], (x+offset, s*1.152, 0.43), (x+offset, s*1.169, 0.43), 0.017, 8)
            pin = x - sign*0.263
            cylinder(m["steel"], (pin, s*1.060, 0.629), (pin+sign*0.113, s*1.087, 0.374), 0.021, 8)
            cylinder(m["cabTrim"], (pin, s*1.060, 0.629), (pin+sign*0.075, s*1.078, 0.459), 0.036, 9)
        cylinder(m["under"], (0, s*0.937, 0.708), (0, s*0.937, 0.886), 0.253, 20)
        for z in (0.735, 0.793, 0.85):
            cylinder(m["equipment"], (0, s*0.937, z), (0, s*0.937, z+0.022), 0.261, 18)
        cylinder(m["steel"], (0, s*0.937, 0.884), (0, s*0.937, 0.909), 0.273, 20)
        if motor:
            for x in (-0.731, 0.731):
                cylinder(m["cabTrim"], (x, -0.53, 0.489), (x, 0.53, 0.489), 0.19, 16)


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
            for j in range(8):
                x = 12.77 + 0.308*j
                outer = sorted((sign*1.127, sign*1.172))
                box(dark, x, x + 0.28, *outer, 0.248, 0.728)
                for u in (x, x+0.261):
                    box(body, u, u+0.017, *sorted((sign*1.166, sign*1.194)), 0.242, 0.745)
                for z in np.linspace(0.272, 0.711, 10):
                    box(body, x+0.017, x+0.262, *sorted((sign*1.171, sign*1.193)), z, z+0.014)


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


def pantograph(m, folded=False):
    frame = m["equipment"]
    for y in (-0.451, 0.451):
        box(m["roofMount"], -0.90, 0.89, y - 0.073, y + 0.073, 3.606, 3.660)
    for x in (-0.72, 0.71):
        for y in (-0.45, 0.45):
            cylinder(m["insul"], (x, y, 3.631), (x, y, 3.832), 0.059, 10)
            for z in (3.677, 3.724, 3.773, 3.809):
                cylinder(m["insul"], (x, y, z), (x, y, z + 0.018), 0.086, 12)
    for y in (-0.47, 0.47):
        box(frame, -0.815, 0.811, y-0.042, y+0.042, 3.825, 3.91)
    box(frame, -0.655, -0.29, -0.447, 0.458, 3.86, 3.955)
    a = (-0.52, 0, 3.948)
    b = (0.724, 0, 4.045 if folded else 4.54)
    c = (-0.335, 0, 4.152 if folded else 5.115)
    cylinder(frame, (a[0], -0.46, a[2]), (a[0], 0.46, a[2]), 0.043, 12)
    cylinder(frame, a, b, 0.054, 14)
    cylinder(m["steel"], (b[0], -0.168, b[2]), (b[0], 0.168, b[2]), 0.043, 12)
    for y in (-0.094, 0.094):
        sweep(m["steel"], [(b[0], y*1.25, b[2]), (0.28, y, (b[2] + c[2])/2),
                           (c[0], y, c[2])], 0.031, 9)
    cylinder(m["cabTrim"], (-0.08, 0.19, 3.912), (0.42, 0.10, b[2]-0.087), 0.022, 8)
    for x, dy in [(c[0] - 0.11, 0), (c[0] + 0.11, 0.006)]:
        top = c[2] + dy
        sweep(frame, [(x, -0.955, top-0.144), (x, -0.836, top-0.041),
                      (x, -0.71, top), (x, 0.71, top), (x, 0.836, top-0.041),
                      (x, 0.955, top-0.144)], 0.018, 8)
        box(m["under"], x-0.025, x+0.025, -0.728, 0.728, top+0.012,
            top + (0.056 if folded else 0.042))
        for s in (-1, 1):
            y = s * 0.245
            cylinder(frame, (c[0], y, c[2] - 0.047), (x, y, top - 0.011), 0.021, 8)
    for x, y in [(1.66, 0.22), (2.29, 0.22), (3.16, 0.22)]:
        box(m["roofMount"], x-0.13, x+0.13, y-0.09, y+0.09, 3.643, 3.712)
    sweep(m["under"], [(0.65, 0.38, 3.87), (1.23, 0.22, 3.721),
                       (3.16, 0.22, 3.719), (3.36, 0.22, 3.713)], 0.021, 8)


def receiver(m):
    box(m["roofMount"], 1.125, 1.673, -0.301, 0.301, 3.599, 3.706)
    cylinder(m["steel"], (1.228, 0, 3.705), (1.228, 0, 3.788), 0.037, 10)
    cylinder(m["steel"], (1.228, 0, 3.782), (1.588, 0, 3.798), 0.015, 8)
