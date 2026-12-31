"""Running gear, rooftop equipment and inter-car connections."""

import numpy as np
from build_laview import box, cylinder
from surfaces import cushion, sweep, unit, xyz
from geometry import fill, join, quad


def bogie(m, center):
    steel, frame, rubber = m["steel"], m["bogie"], m["under"]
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


def underframe(m, kind, length):
    box(m["under"], .36, length - .12, -1.235, 1.235, .932, 1.083)
    layouts = {
        "CP": ((5.31, 6.71, .409, 2), (8.88, 10.24, .345, 2), (12.06, 13.31, .367, 1)),
        "VVVF1": ((5.38, 8.52, .341, 4), (9.46, 10.84, .451, 2), (11.65, 13.39, .373, 2)),
        "VVVF2": ((5.45, 7.01, .399, 2), (7.93, 11.36, .329, 4), (12.11, 13.83, .365, 2)),
        "SIV_BT": ((5.43, 7.81, .389, 3), (9.02, 10.59, .414, 2), (11.86, 14.26, .392, 4)),
    }
    for a, b, base, sections in layouts[kind]:
        box(m["under"], a, b, -1.119, 1.119, base + .024, .961)
        for i, edges in enumerate(zip(np.linspace(a, b, sections + 1), np.linspace(a, b, sections + 1)[1:])):
            left, right = edges[0] + .021, edges[1] - .018
            box(m["equipment"], left, right, -1.166, 1.166, base, .905)
            for s in (-1, 1):
                y = s * 1.169
                box(m["weathered" if (i + (s > 0)) % 4 == 0 else "cabTrim"], left + .046, right - .047,
                    y - .006, y + .006, base + .053, .859)
                if i % 2 == 0:
                    for z in np.linspace(base + .102, .745, 6):
                        box(m["under"], left + .095, right - .096, y - .013, y + .013, z, z + .015)
                for x in (left + .053, right - .063):
                    box(m["steel"], x - .024, x + .024, y - .017, y + .017, .722, .767)
                box(m["steel"], right - .152, right - .072, y - .015, y + .015, base + .086, base + .111)
    for s in (-1, 1):
        y = s * .885
        for a, b in ((4.549, 5.33), (10.99, 11.72), (14.28, 15.36)):
            cylinder(m["cabTrim"], (a, y, .689), (b, y, .689), .158, 12)
            for x in (a + .12, b - .11):
                cylinder(m["steel"], (x - .023, y, .689), (x + .023, y, .689), .169, 12)
        cylinder(m["under"], (4.55, y, .872), (15.62, y, .872), .036, 7)
        for x in (5.19, 11.39, 14.04):
            sweep(m["under"], [(x, y, .91), (x + .064, y, .64), (x + .28, y, .521),
                               (x + .442, y, .63), (x + .517, y, .91)], .025, 7)


def gangway(m, gap):
    box(m["floor"], 0, gap, -.50, .50, 1.069, 1.15)
    folds = np.linspace(.006, gap - .006, 19)
    for i, (x, x1) in enumerate(zip(folds, folds[1:])):
        y, y1 = (.536, .566) if i % 2 == 0 else (.566, .536)
        z, z1 = (3.204, 3.235) if i % 2 == 0 else (3.235, 3.204)
        for s in (-1, 1):
            quad(m["bellows"], [(x, s * y, 1.133), (x, s * y, z),
                                (x1, s * y1, z1), (x1, s * y1, 1.133)],
                 unit(np.array((-(y1 - y), s * (x1 - x), 0))))
        quad(m["bellows"], [(x, -y, z), (x, y, z), (x1, y1, z1), (x1, -y1, z1)],
             unit(np.array((-(z1 - z), 0, x1 - x))))
    for s in (-1, 1):
        for x in (.025, gap - .025):
            box(m["steel"], x - .022, x + .022, s * 1.341 - .030, s * 1.341 + .030, 1.245, 2.45)
        for x in np.linspace(.084, gap - .084, 4):
            sweep(m["bellows"], [(x, s * 1.322, 1.285), (x, s * 1.342, 1.42),
                                  (x, s * 1.342, 2.28), (x, s * 1.322, 2.40)], .017, 7)
        for j in range(4):
            a = np.linspace(0, np.pi, 24)
            y = s * (.836 + j * .070)
            sweep(m["cabTrim"], xyz(gap / 2 - .227 * np.cos(a), y - .042 * s * np.sin(a),
                                    .974 - (.603 + j * .026) * np.sin(a)), .019, 8)
    cylinder(m["coupler"], (-.11, 0, .73), (gap + .11, 0, .73), .077, 12)


def tapered_tube(m, start, end, first, last):
    direction = unit(np.subtract(end, start))
    across = unit(np.cross(direction, (0, 1, 0)))
    lateral = np.cross(across, direction)
    a = np.arange(10) * (2 * np.pi / 10)
    ring = np.cos(a)[:, None] * across + np.sin(a)[:, None] * lateral
    join(m, start + first * ring, end + last * ring, ring[:, None])
    fill(m, start + first * ring, -direction)
    fill(m, end + last * ring, direction)


def insulator(m, x, y, start, top, radius):
    cylinder(m["porcelain"], (x, y, start), (x, y, top), radius * .70, 12)
    for z in np.linspace(start + .015, top - .022, 3):
        cylinder(m["porcelain"], (x, y, z), (x, y, z + .013), radius, 12)


def pantograph(m):
    """PT7113-B2 with one articulated lower arm and a sprung twin-strip head."""
    for y in (-.459, .459):
        for x in (2.16, 3.59):
            box(m["weathered"], x - .136, x + .136, y - .138, y + .138, 3.607, 3.693)
            for dx in (-.093, .093):
                box(m["weathered"], x + dx - .034, x + dx + .034, y - .11, y + .11, 3.571, 3.621)
            insulator(m, x, y, 3.691, 3.798, .075)
            box(m["steel"], x - .12, x + .12, y - .091, y + .091, 3.796, 3.818)
        box(m["steel"], 2.025, 3.729, y - .047, y + .047, 3.813, 3.841)
        box(m["signalYellow"], 2.11, 3.67, y - .043, y + .043, 3.843, 3.892)
        for x in (2.18, 3.57):
            cylinder(m["chrome"], (x, y, 3.887), (x, y, 3.906), .017, 8)
        cylinder(m["steel"], (2.676, y * .63, 3.921), (3.355, y * .63, 3.921), .058, 13)
        cylinder(m["sash"], (3.08, y * .63, 3.921), (3.396, y * .63, 3.921), .074, 14)
        cylinder(m["chrome"], (2.29, y * .63, 3.921), (2.701, y * .63, 3.921), .024, 11)
    for x in (2.231, 3.53):
        box(m["signalYellow"], x - .045, x + .045, -.493, .493, 3.849, 3.888)
        cylinder(m["steel"], (x, -.49, 3.904), (x, .49, 3.904), .039, 11)
    knee, center = 2.023, 2.901
    tapered_tube(m["sash"], (3.40, 0, 3.928), (knee, 0, 4.352), .068, .031)
    cylinder(m["steel"], (knee, -.115, 4.352), (knee, .115, 4.352), .056, 12)
    cylinder(m["chrome"], (knee, -.134, 4.352), (knee, .134, 4.352), .025, 12)
    for s in (-1, 1):
        tapered_tube(m["chrome"], (knee, s * .08, 4.352), (center, s * .31, 4.865), .029, .016)
        cylinder(m["steel"], (center - .171, s * .313, 4.85), (center + .171, s * .313, 4.85), .019, 8)
    cylinder(m["steel"], (2.965, -.220, 3.872), (knee - .032, -.109, 4.291), .016, 10)
    for x in (center - .129, center + .129):
        box(m["under"], x - .022, x + .022, -.742, .742, 4.868, 4.906)
        for s in (-1, 1):
            sweep(m["chrome"], [(x, s * .715, 4.882), (x, s * .817, 4.871),
                                 (x, s * .903, 4.813)], .018, 8)
            sweep(m["orange"], [(x, s * .903, 4.813), (x, s * .955, 4.727),
                                (x, s * .986, 4.632)], .019, 8)
    for x in (4.60, 5.03):
        box(m["weathered"], x - .095, x + .095, -.165, .165, 3.64, 3.692)
        insulator(m, x, 0, 3.686, 3.810, .084)
    cushion(m["ac"], (4.817, 0, 3.870), (.669, .407, .144), .046)
    box(m["steel"], 4.482, 5.152, -.207, .207, 3.881, 3.898)
    for y in (-.577, .577):
        sweep(m["sash"], [(2.11, y, 3.842), (2.22, y, 3.736), (2.40, y, 3.691),
                           (4.62, y, 3.691), (4.84, y * .76, 3.698), (4.90, y * .32, 3.829)], .015, 9)
        for x in (2.55, 3.33, 4.22, 4.57):
            box(m["weathered"], x - .025, x + .025, y - .041, y + .041, 3.620, 3.700)
            cylinder(m["steel"], (x, y - .027, 3.692), (x, y + .027, 3.692), .021, 8)
        cushion(m["cabTrim"], (3.64, y * 1.36, 3.593), (3.83, .120, .054), .021)
        for x in np.arange(1.80, 5.52, .096):
            box(m["roof"], x - .011, x + .011, y * 1.36 - .042, y * 1.36 + .042, 3.619, 3.623)
