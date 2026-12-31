"""The blue benches, longitudinal tubes and strap handles are visible from the platform."""

import numpy as np
from build_laview import box, cylinder, grid_idx
from surfaces import xyz, sweep, instance, unit
from geometry import plane_y, parts, quad, fill, join
from paint import uv
from coach20000 import stations, PITCH


def grip():
    result = parts()
    box(result["white"], -0.010, 0.010, -0.004, 0.004, -0.124, 0)
    t = np.linspace(0, 2 * np.pi, 25)
    sweep(result["white"], xyz(0.051 * np.cos(t) * (1 - 0.21 * np.sin(t)),
                               0, -0.177 + 0.059 * np.sin(t)), 0.008, 6)
    box(result["chrome"], -0.014, 0.014, -0.008, 0.008, -0.039, -0.019)
    return result


def bucket(mesh, x, s, width, count):
    # Continuous moquette across each bank of seats. Vary the section between
    # the crests and centre of each seat to pick up the overhead light.
    t = np.linspace(0, count, 5 * count + 1)
    dip = 0.067 * np.sin(np.pi * t) ** 2
    sections = [
        (0.827, 1.478),
        (0.738, 1.494),
        (0.716, 1.551),
        (0.731, 1.609),
        (0.761 + dip * 0.32, 1.636 - dip * 0.30),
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
        yz = np.array([(0.761, 1.447), (0.728, 1.474), (0.730, 1.810), (0.755, 1.857),
                       (0.807, 1.883), (1.207, 2.001), (1.265, 1.985), (1.265, 1.447)])
        y, z = yz.T
        a, b = [xyz(edge + side * 0.014, s * y, z) for side in (-1, 1)]
        fill(m["linen"], a, (-1, 0, 0))
        fill(m["linen"], b, (1, 0, 0))
        join(m["linen"], a, b)
        sweep(m["chrome"], xyz(edge, s * np.r_[y, y[0]], np.r_[z, z[0]]), 0.013, 7)
        sweep(m["chrome"], [(edge, s * 0.746, 1.47), (edge, s * 0.728, 1.85),
                            (edge, s * 0.728, 2.79), (edge, s * 0.752, 2.866),
                            (edge, s * 0.820, 2.908), (edge, s * 1.277, 2.908)], 0.018, 8)
        for h in (2.168, 2.485):
            cylinder(m["chrome"], (edge, s * 0.728, h), (edge, s * 1.281, h), 0.012, 8)
    if width > 2:
        pole = x + 0.223 * s
        cylinder(m["rib"], (pole, s * 0.755, 1.589), (pole, s * 0.755, 3.222), 0.019, 8)
        for u in np.linspace(left, right, 20):
            cylinder(m["rib"], (u, s * 0.806, 2.889), (u, s * 1.244, 2.889), 0.005, 4, False)
        for y in np.linspace(0.817, 1.235, 6):
            cylinder(m["rib"], (left, s * y, 2.883), (right, s * y, 2.883), 0.012, 6, False)


def interior(m, lead, length):
    doors = stations(lead)
    first = 0.53 if lead else 0.016
    box(m["linen"], first, length, -1.361, 1.361, 3.22, 3.336)
    strap = grip()
    for side in (-1, 1):
        y = side * 0.606
        box(m["cove"], first, length, y - 0.064, y + 0.064, 3.211, 3.223)
        rail = side * 0.792
        cylinder(m["chrome"], (first, rail, 3.051), (length, rail, 3.051), 0.017, 8)
        for x in doors:
            a, b = x - 0.692, x + 0.692
            box(m["linen"], a, b, side * 1.213 - 0.074, side * 1.213 + 0.074, 2.977, 3.232)
            box(m["cabTrim"], x - 0.568, x + 0.568, side * 1.137 - 0.009,
                side * 1.137 + 0.009, 3.055, 3.183)
            plane_y(m["decal"], side * 1.126, x - 0.531, x + 0.531, 3.067, 3.169, uv("header"), True)
            for end in (x - 0.742, x + 0.742):
                cylinder(m["rib"], (end, 1.217 * side, 1.283), (end, 1.217 * side, 2.973), 0.014, 7)
            if side == 1:
                cylinder(m["rib"], (x, -1.203, 3.128), (x, 1.203, 3.128), 0.022, 8)
            box(m["threshold"], x - 0.652, x + 0.652, side * 1.081 - 0.239,
                side * 1.081 + 0.239, 1.179, 1.183)
        for i in range(3):
            x = doors[i] + PITCH / 2
            bench(m, side, x, 3.025, "seat")
            for j in range(-3, 4):
                instance(m, strap, (x + j * 0.428, rail, 3.05))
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
            if side == 1 and lead:
                for z in (1.513, 1.94):
                    cylinder(m["rib"], (x - 0.728, 1.177, z), (x + 0.644, 1.177, z), 0.022, 8)
                    for a in (x - 0.692, x + 0.612):
                        cylinder(m["rib"], (a, 1.174, z), (a, 1.286, z), 0.016, 8)
                plane_y(m["decal"], 1.285, x + 0.288, x + 0.469, 2.075, 2.313, uv("accessible"), True)
            else:
                bench(m, side, x, 1.293, "priority" if side == 1 else "seat")
            for j in (-1, 0, 1):
                instance(m, strap, (x + j * 0.419, rail, 3.05))
    for x in np.arange(doors[0], length - 0.25, PITCH / 4):
        cylinder(m["rib"], (x, -1.201, 3.116), (x, 1.201, 3.116), 0.022, 8)
        box(m["diffuser"], x - 0.432, x + 0.432, -0.204, 0.204, 3.213, 3.224)
        for i in np.arange(-0.172, 0.19, 0.057):
            box(m["white"], x - 0.402, x + 0.402, i, i + 0.025, 3.207, 3.219)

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
