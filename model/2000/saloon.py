"""The blue benches, longitudinal tubes and strap handles are visible from the platform."""

import numpy as np
from build_laview import box, cylinder, grid_idx
from surfaces import xyz, sweep, instance, unit
from geometry import fill, join, plane_y, parts, quad
from paint import uv
from coach import stations, PITCH, FLOOR


def grip(key, transverse=False):
    result = parts()
    box(result[key], -0.014, 0.014, -0.009, 0.009, -0.162, 0)
    t = np.linspace(0, 2 * np.pi, 23)
    # Door straps also hang on transverse rails.
    sweep(result[key], xyz(0.064 * np.cos(t), 0, -0.216 + 0.064 * np.sin(t)), 0.009, 5)
    box(result["steel"], -0.018, 0.018, -0.012, 0.012, -0.055, -0.034)
    if transverse:
        for mesh in result.values():
            for array in [mesh.p, mesh.n]:
                for points in array:
                    points[:, :2] = points[:, [1, 0]] * [-1, 1]
    return result


def bucket(mesh, x, s, width, count):
    # Continuous moquette across each bank of seats. Vary the section between
    # the crests and centre of each seat to pick up the overhead light.
    t = np.linspace(0, count, 4 * count + 1)
    dip = 0.042 * np.sin(np.pi * t) ** 2
    sections = [
        (0.827, 1.478),
        (0.738, 1.494),
        (0.716, 1.551),
        (0.731, 1.609),
        (0.761, 1.636),
        (0.835, 1.647 - dip * 0.68),
        (0.995, 1.633 - dip),
        (1.108, 1.608 - dip),
        (1.077 + dip, 1.655),
        (1.065 + dip, 1.761),
        (1.092 + dip, 1.921),
        (1.118 + dip * 0.66, 1.998),
        (1.157, 2.026),
        (1.225, 2.026),
        (1.259, 1.989),
        (1.262, 1.481),
    ]
    p = np.stack([xyz(x + width * (t / count - 0.5), s * y, z) for y, z in sections])
    normals = unit(-s * np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1)))
    mesh.add(p, normals, None, grid_idx(*p.shape[:2]))


def bench(m, s, x, width, key):
    left, right = x - width / 2, x + width / 2
    box(m["equipment"], left, right, 1.058 * s - 0.218, 1.058 * s + 0.218, 1.18, 1.529)
    bucket(m[key], x, s, width, 7 if width > 2 else 3)
    for h in np.linspace(1.244, 1.418, 7):
        box(m["steel"], left + 0.04, right - 0.04, 0.836 * s - 0.016, 0.836 * s + 0.016, h, h + 0.009)
    for i in [-1, 1]:
        edge = x + (width / 2 + 0.012) * i
        section = np.array([(0.819, 1.256), (0.741, 1.426), (0.701, 1.607),
                            (0.720, 1.785), (0.789, 1.934), (0.906, 2.041),
                            (1.046, 2.112), (1.213, 2.160), (1.247, 2.146),
                            (1.247, 1.238), (0.926, 1.224)])
        a, b = (xyz(edge + dx, s * section[:, 0], section[:, 1]) for dx in (-0.027, 0.027))
        fill(m["panel"], a, (-1, 0, 0))
        fill(m["panel"], b, (1, 0, 0))
        join(m["rib"], a if s > 0 else a[::-1], b if s > 0 else b[::-1])
        sweep(
            m["rib"],
            [
                (edge, s * 1.058, 1.558),
                (edge, s * 0.819, 1.568),
                (edge, s * 0.765, 1.614),
                (edge, s * 0.736, 1.742),
                (edge, s * 0.798, 2.205),
                (edge, s * 0.854, 2.614),
                (edge, s * 0.970, 2.894),
                (edge, s * 1.284, 2.916),
            ],
            0.020,
            9,
        )
    if width > 2:
        pole = x + 0.223 * s
        cylinder(m["rib"], (pole, s * 0.755, 1.589), (pole, s * 0.755, 3.222), 0.019, 8)
        for u in np.linspace(left, right, 20):
            cylinder(m["rib"], (u, s * 0.806, 2.889), (u, s * 1.244, 2.889), 0.005, 4, False)
        for y in np.linspace(0.817, 1.235, 6):
            cylinder(m["rib"], (left, s * y, 2.883), (right, s * y, 2.883), 0.012, 6, False)


def interior(m, lead, length):
    doors = stations(lead)
    first = 1.722 if lead else 0.016
    box(m["linen"], first, length, -1.35, 1.35, 3.425, 3.47)
    box(m["floorEdge"], first, length, -1.274, -0.58, FLOOR, FLOOR + 0.004)
    box(m["floorEdge"], first, length, 0.58, 1.274, FLOOR, FLOOR + 0.004)
    white, orange, crossbar = grip("linen"), grip("gold"), grip("gold", True)
    for side in (-1, 1):
        y = side * 0.606
        box(m["cove"], first, length, y - 0.047, y + 0.047, 3.398, 3.414)
        cylinder(m["rib"], (first, y, 3.146), (length, y, 3.146), 0.018, 7)
        box(m["linen"], first, length, y + 0.641 * side - 0.124, y + 0.641 * side + 0.124, 3.217, 3.435)
        cylinder(m["chrome"], (first, y + 0.091 * side, 3.139), (length, y + 0.091 * side, 3.139), 0.015, 7)
        for i, x in enumerate(doors):
            a, b = x - 0.692, x + 0.692
            box(m["linen"], a, b, side * 1.213 - 0.074, side * 1.213 + 0.074, 2.977, 3.232)
            y0, y1 = sorted((side*1.124, side*1.174))
            if i % 2 == int(side > 0):
                box(m["cabTrim"], x - 0.29, x + 0.29, y0, y1, 3.028, 3.162)
                plane_y(m["display"], side * 1.123, x - 0.256, x + 0.256,
                        3.05, 3.145, uv("interiorLED"), True)
            box(m["gold"], x+0.34, x+0.421, y0, y1, 3.102, 3.128)
            y0, y1 = sorted((side*0.915, side*1.295))
            box(m["gold"], x - 0.621, x + 0.621, y0, y1, FLOOR + 0.004, FLOOR + 0.007)
            for end in (x - 0.742, x + 0.742):
                cylinder(m["rib"], (end, 1.217 * side, 1.283), (end, 1.217 * side, 2.973), 0.014, 7)
            for j in (-1, 1):
                instance(m, orange, (x + j * 0.349, y, 3.149))
                if side == 1:
                    instance(m, crossbar, (x, j * 0.871, 3.129))
                    instance(m, crossbar, (x, j * 0.245, 3.129))
            if side == 1:
                cylinder(m["rib"], (x, -1.203, 3.128), (x, 1.203, 3.128), 0.022, 8)
        for i in range(3):
            x = doors[i] + PITCH / 2
            bench(m, side, x, 3.025, "seat")
            for j in range(-4, 5):
                instance(m, white, (x + j * 0.324, y, 3.149))
            for h in (2.982, 3.183):
                cylinder(m["rib"], (x - 1.51, side * 1.239, h), (x + 1.51, side * 1.239, h), 0.014, 6)
            for j in (-1, 0, 1):
                u = x + j * 0.941
                box(m["linen"], u - 0.461, u + 0.461, 1.204 * side - 0.03, 1.204 * side + 0.03, 2.96, 3.211)
                plane_y(
                    m["decal"],
                    1.172 * side,
                    u - 0.432,
                    u + 0.432,
                    2.979,
                    3.189,
                    uv("ad" + str((i + j) % 2)),
                    True,
                )
        positions = [length - 0.901]
        if not lead:
            positions.append(0.901)
        for x in positions:
            if side == 1 and lead and x > 15:
                cylinder(m["rib"], (x - 0.732, 1.177, 2.004), (x + 0.732, 1.177, 2.004), 0.021, 8)
                plane_y(m["decal"], 1.24, x - 0.29, x + 0.29, 2.642, 2.884, uv("reserved"), True)
            else:
                bench(m, side, x, 1.293, "priority" if side == 1 else "seat")
            for j in (-1, 0, 1):
                instance(m, orange, (x + j * 0.419, y, 3.149))
    for x in np.arange(doors[0], length - 0.25, PITCH / 4):
        cylinder(m["rib"], (x, -1.201, 3.116), (x, 1.201, 3.116), 0.022, 8)
        for s in (-1, 1):
            box(m["panel"], x - 0.322, x + 0.322, s*0.374 - 0.042, s*0.374 + 0.042, 3.418, 3.427)
            for y in (s*0.358, s*0.387):
                box(m["rib"], x - 0.302, x + 0.302, y - 0.004, y + 0.004, 3.417, 3.419)

    for i in range(3):
        x = doors[i] + PITCH / 2
        box(m["linen"], x - 0.008, x + 0.008, -0.471, 0.471, 2.809, 3.117)
        for sign in (-1, 1):
            quad(
                m["decal"],
                [
                    (x + sign * 0.01, y, z)
                    for y, z in ((-0.454, 2.82), (0.454, 2.82), (0.454, 3.078), (-0.454, 3.078))
                ],
                (sign, 0, 0),
                uv("ad" + str(i % 2))[[1, 0, 3, 2] if sign < 0 else [0, 1, 2, 3]],
            )
