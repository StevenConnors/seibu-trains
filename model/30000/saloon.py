"""The blue benches, longitudinal tubes and strap handles are visible from the platform."""

import numpy as np
from build_laview import box, cylinder, grid_idx
from surfaces import xyz, sweep, instance, unit
from geometry import fill, join, plane_y, parts, quad
from paint import uv
from coach import stations, PITCH


def grip(key, transverse=False):
    result = parts()
    box(result[key], -0.014, 0.014, -0.009, 0.009, -0.162, 0)
    t = np.linspace(0, 2 * np.pi, 22)
    sweep(result[key], xyz((0.056 - 0.018 * np.sin(t)) * np.cos(t),
                           0, -0.221 + 0.070 * np.sin(t)),
          (0.012 - 0.003 * np.sin(t))[:, None, None], 6)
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
    dip = 0.049 * np.abs(np.sin(np.pi * t)) ** 0.85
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


def partition(m, x, s):
    t = np.linspace(0, np.pi, 30)
    arc = xyz(x, s * (1.277 - 0.569 * np.sin(t) * (1 + 0.17 * np.cos(t))),
              1.664 + 0.525 * np.cos(t))
    a, b = arc + [-0.023, 0, 0], arc + [0.023, 0, 0]
    fill(m["linen"], a, (-1, 0, 0))
    fill(m["linen"], b, (1, 0, 0))
    join(m["linen"], a, b)
    sweep(m["chrome"], arc + [0, -0.009 * s, 0.008], 0.014, 8)
    sweep(m["rib"], [(x, 0.740 * s, 1.985), (x, 0.720 * s, 2.119),
                     (x, 0.720 * s, 2.778), (x, 0.799 * s, 2.906),
                     (x, 1.224 * s, 2.906)], 0.016, 8)


def bench(m, s, x, width, key):
    left, right = x - width / 2, x + width / 2
    box(m["equipment"], left, right, 1.058 * s - 0.218, 1.058 * s + 0.218, 1.18, 1.529)
    bucket(m[key], x, s, width, 7 if width > 2 else 3)
    for h in np.linspace(1.244, 1.418, 7):
        box(m["steel"], left + 0.04, right - 0.04, 0.836 * s - 0.016, 0.836 * s + 0.016, h, h + 0.009)
    for edge in (left - 0.012, right + 0.012):
        partition(m, edge, s)
    if width > 2:
        pole = x + 0.223 * s
        cylinder(m["rib"], (pole, s * 0.755, 1.589), (pole, s * 0.755, 3.222), 0.019, 8)
        box(m["rack"], left, right, *sorted((s * 0.811, s * 1.255)), 2.877, 2.895)
        for y in (0.81, 1.255):
            cylinder(m["rib"], (left, s * y, 2.883), (right, s * y, 2.883), 0.014, 7, False)


def ad_panel(m, s, x, design):
    z = np.linspace(2.964, 3.249, 11)
    v = (z - z[0]) / (z[-1] - z[0])
    y = s * (1.252 - 0.185 * v ** 1.6)
    n = unit(xyz(0, -s * np.gradient(z), s * np.gradient(y)))
    coords = np.stack([xyz(u, y, z) for u in (x - 0.459, x + 0.459)])
    m["linen"].add(coords, np.broadcast_to(n, coords.shape), None, grid_idx(2, len(z)))
    tex = uv(design)
    texture = np.stack([tex[i] + v[:, None] * (tex[j] - tex[i])
                        for i, j in ((0, 3), (1, 2))[::-s]])
    m["decal"].add(coords + [0, -s * 0.004, 0], np.broadcast_to(n, coords.shape), texture,
                   grid_idx(2, len(z)))
    for i in (0, -1):
        cylinder(m["rib"], coords[0, i], coords[1, i], 0.006, 6)


def interior(m, lead, length, accessible):
    doors = stations(lead)
    first = 1.705 if lead else 0.016
    y = np.linspace(-1.28, 1.28, 23)
    height = 3.505 - 0.328 * (np.abs(y) / 1.28) ** 2.2
    contour = xyz(0, y, height)
    p = np.stack((contour + [first, 0, 0], contour + [length, 0, 0]))
    normals = unit(xyz(0, np.gradient(height), -np.gradient(y)))
    m["linen"].add(p, np.broadcast_to(normals, p.shape), None, grid_idx(2, len(y)))
    box(m["aisle"], first, length, -0.68, 0.68, 1.133, 1.138)
    white, orange, crossbar = grip("strap"), grip("gold"), grip("strap", True)
    for side in (-1, 1):
        box(m["floorSide"], first, length, *sorted((0.68 * side, 1.28 * side)), 1.133, 1.138)
        y = side * 0.606
        box(m["cove"], first, length, y - 0.042, y + 0.042, 3.405, 3.438)
        cylinder(m["rib"], (first, y, 3.146), (length, y, 3.146), 0.021, 7)
        box(m["linen"], first, length, y + 0.122 * side - 0.042, y + 0.122 * side + 0.042, 3.39, 3.429)
        cylinder(m["chrome"], (first, y + 0.091 * side, 3.129), (length, y + 0.091 * side, 3.129), 0.018, 7)
        # Twin 17-inch widescreen displays above the doors.
        for x in doors:
            box(m["goldEdge"], x - 0.623, x + 0.623, *sorted((1.231 * side, 1.292 * side)), 1.137, 1.142)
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
                instance(m, white, (x + j * 0.349, y, 3.149))
                if side == 1:
                    instance(m, crossbar, (x, j * 0.871, 3.129))
                    instance(m, crossbar, (x, j * 0.245, 3.129))
            if side == 1:
                cylinder(m["rib"], (x, -1.203, 3.128), (x, 1.203, 3.128), 0.022, 8)
        for i in range(3):
            x = doors[i] + PITCH / 2
            bench(m, side, x, 3.025, "seat")
            for offset in np.linspace(-1.105, 1.105, 8):
                instance(m, white, (x + offset, y, 3.149))
            for j in (-1, 0, 1):
                u = x + j * 0.941
                ad_panel(m, side, u, "ad" + str((i + j) % 2))
        positions = [length - 0.901]
        if not lead:
            positions.append(0.901)
        for x in positions:
            if side == 1 and ((accessible == 2 and x > 15) or (accessible == 9 and x < 2)):
                cylinder(m["rib"], (x - 0.732, 1.177, 2.004), (x + 0.732, 1.177, 2.004), 0.021, 8)
            else:
                bench(m, side, x, 1.293, "priority" if side == 1 else "seat")
            for j in (-1, 0, 1):
                instance(m, orange if side == 1 else white, (x + j * 0.31, y, 3.149))
    for x in np.arange(doors[0], length - 0.25, PITCH / 4):
        cylinder(m["rib"], (x, -1.201, 3.116), (x, 1.201, 3.116), 0.022, 8)
        box(m["linen"], x - 0.432, x + 0.432, -0.204, 0.204, 3.447, 3.526)
        for i in np.arange(-0.393, 0.432, 0.058):
            box(m["steel"], x + i, x + i + 0.019, -0.201, 0.201, 3.442, 3.455)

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
