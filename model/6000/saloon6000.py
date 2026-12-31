"""The blue benches, longitudinal tubes and strap handles are visible from the platform."""

import numpy as np
from build_laview import box, cylinder, grid_idx
from surfaces import xyz, sweep, cushion, instance, unit
from geometry import plane_y, parts, quad
from paint import uv
from coach6000 import stations, PITCH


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
        cushion(m["silver"], (edge, s * 0.993, 1.727), (0.042, 0.574, 0.559), 0.019, steps=1)
        cushion(m[key], (edge - 0.029 * i, 0.994 * s, 1.847), (0.039, 0.524, 0.279), 0.019, steps=1)
        box(m["panel"], edge - 0.024, edge + 0.024, 0.998 * s - 0.143, 0.998 * s + 0.143, 1.182, 1.451)
        for z in (1.216, 1.398):
            box(
                m["tailLens"],
                edge - 0.026,
                edge + 0.026,
                0.998 * s - 0.121,
                0.998 * s + 0.121,
                z,
                z + 0.009,
            )
        sweep(
            m["rib"],
            [
                (edge, s * 1.16, 1.943),
                (edge, s * 1.16, 2.03),
                (edge, s * 0.772, 2.03),
                (edge, s * 0.729, 2.075),
                (edge, s * 0.729, 2.811),
                (edge, s * 0.817, 2.916),
                (edge, s * 1.284, 2.916),
            ],
            0.017,
            7,
        )
    if width > 2:
        pole = x + 0.223 * s
        cylinder(m["rib"], (pole, s * 0.755, 1.589), (pole, s * 0.755, 3.222), 0.019, 8)
        for u in np.linspace(left, right, 20):
            cylinder(m["rib"], (u, s * 0.806, 2.889), (u, s * 1.244, 2.889), 0.005, 4, False)
        for y in np.linspace(0.817, 1.235, 6):
            cylinder(m["rib"], (left, s * y, 2.883), (right, s * y, 2.883), 0.012, 6, False)


def interior(m, lead, length, accessible):
    doors = stations(lead)
    first = 0.473 if lead else 0.016
    box(m["linen"], first, length, -1.361, 1.361, 3.22, 3.336)
    white, orange, crossbar = grip("linen"), grip("gold"), grip("gold", True)
    for side in (-1, 1):
        y = side * 0.606
        box(m["cove"], first, length, y - 0.056, y + 0.056, 3.175, 3.213)
        cylinder(m["rib"], (first, y, 3.146), (length, y, 3.146), 0.021, 7)
        box(m["panel"], first, length, y + 0.122 * side - 0.042, y + 0.122 * side + 0.042, 3.131, 3.239)
        box(m["teal"], first, length, y + 0.065 * side - 0.011, y + 0.065 * side + 0.011, 3.113, 3.196)
        cylinder(m["chrome"], (first, y + 0.091 * side, 3.129), (length, y + 0.091 * side, 3.129), 0.018, 7)
        # Twin 17-inch widescreen displays above the doors.
        for x in doors:
            a, b = x - 0.692, x + 0.692
            box(m["linen"], a, b, side * 1.213 - 0.074, side * 1.213 + 0.074, 2.977, 3.232)
            for i, key in [(-1, "route"), (1, "news")]:
                u = x + i * 0.241
                box(
                    m["cabTrim"],
                    u - 0.209,
                    u + 0.209,
                    side * 1.137 - 0.008,
                    side * 1.137 + 0.008,
                    2.983,
                    3.213,
                )
                plane_y(m["decal"], side * 1.127, u - 0.189, u + 0.189, 2.994, 3.202, uv(key), True)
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
            for j in range(-3, 4):
                instance(m, white, (x + j * 0.428, y, 3.149))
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
            if side == 1 and ((accessible == 2 and x > 15) or (accessible == 9 and x < 2)):
                cylinder(m["rib"], (x - 0.732, 1.177, 2.004), (x + 0.732, 1.177, 2.004), 0.021, 8)
            else:
                bench(m, side, x, 1.293, "priority" if side == 1 else "seat")
            for j in (-1, 0, 1):
                instance(m, orange, (x + j * 0.419, y, 3.149))
    for x in np.arange(doors[0], length - 0.25, PITCH / 4):
        cylinder(m["rib"], (x, -1.201, 3.116), (x, 1.201, 3.116), 0.022, 8)
        box(m["cabTrim"], x - 0.432, x + 0.432, -0.204, 0.204, 3.211, 3.224)
        for i in np.arange(-0.393, 0.432, 0.058):
            box(m["steel"], x + i, x + i + 0.019, -0.201, 0.201, 3.205, 3.219)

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
