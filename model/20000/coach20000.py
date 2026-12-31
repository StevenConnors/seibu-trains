"""Smooth double-skin aluminium sides, four paired doors and roof fittings."""

import numpy as np
from build_laview import box, cylinder, grid_idx
from surfaces import xyz, unit
from geometry import port, plane_y, fill, loop, join
from paint import uv
from front import crown, SEAM, SHOULDER

PITCH = 4.920
SILL = 1.980
HEADER = 2.895


def stations(lead):
    return (2.559 if lead else 2.379) + np.arange(4) * PITCH


def block(mesh, sign, a, b, low, high, lo, hi):
    y0, y1 = sorted((low * sign, high * sign))
    box(mesh, a, b, y0, y1, lo, hi)


def stripe(m, s, a, b, y):
    plane_y(m["stripe"], s * (y + 0.002), a, b, 1.562, 1.851)
    plane_y(m["white"], s * (y + 0.003), a, b, 1.747, 1.773)


def wall_span(m, s, a, b, lo, hi):
    plane_y(m["silver"], s * 1.4, a, b, lo, hi)
    plane_y(m["linen"], s * 1.287, a, b, lo, hi, inward=True)


def door(m, s, x, crew=False):
    w = 0.295 if crew else 0.668
    a, b = x - w, x + w
    lo, hi = 1.176, 3.028
    block(m["steel"], s, a, b, 1.288, 1.408, lo - 0.015, lo + 0.013)
    block(m["seal"], s, a, b, 1.288, 1.398, hi - 0.012, hi + 0.014)
    for edge in (a, b):
        block(m["seal"], s, edge - 0.012, edge + 0.012, 1.295, 1.407, lo, hi)
    if crew:
        port(m, s, (a, b, lo, hi), (x - 0.205, x + 0.205, 2.047, 2.893, 0.048), door=True)
        block(m["steel"], s, x + 0.181, x + 0.229, 1.361, 1.381, 1.874, 1.983)
        block(m["equipment"], s, a, b, 1.12, 1.383, 0.937, 0.974)
        return
    for j in (-1, 1):
        mid = x + j * 0.335
        left, right = mid - 0.323, mid + 0.323
        port(m, s, (left, right, lo, hi), (mid - 0.177, mid + 0.177, 2.051, 2.862, 0.073), door=True)
        stripe(m, s, left, right, 1.36)
        pull = mid - j * 0.235
        block(m["rib"], s, pull - 0.025, pull + 0.025, 1.36, 1.365, 1.342, 1.449)
        block(m["seal"], s, pull - 0.011, pull + 0.011, 1.362, 1.366, 1.36, 1.43)
        plane_y(m["decal"], s * 1.337, mid - 0.082, mid + 0.082, 2.173, 2.241, uv("caution"))
        plane_y(m["decal"], s * 1.332, mid - 0.082, mid + 0.082, 2.173, 2.241, uv("caution"), True)
    block(m["seal"], s, x - 0.012, x + 0.012, 1.3, 1.362, lo, hi)


def bay(m, s, a, b, pair, priority=False):
    x = (a + b) / 2
    w = 0.976 if pair else 0.3125
    port(m, s, (a, b, 1.877, 3.028), (x - w, x + w, SILL, HEADER, 0.071), "silver")
    if pair:
        block(m["rib"], s, x - 0.0335, x + 0.0335, 1.291, 1.393, SILL, HEADER)
        block(m["seal"], s, x - 0.009, x + 0.009, 1.29, 1.397, SILL, HEADER)
    elif priority:
        plane_y(m["decal"], s * 1.376, x - 0.246, x + 0.246, 2.557, 2.796, uv("reserved"))
    wall_span(m, s, a, b, 1.176, 1.877)
    stripe(m, s, a, b, 1.4)


def sides(m, s, length, lead):
    doors = stations(lead)
    start = SEAM if lead else 0
    for lo, hi in [(1.089, 1.176), (3.028, SHOULDER)]:
        wall_span(m, s, start, length, lo, hi)
    # The plain lower extrusion curves inward beneath the side.
    for y0, y1, z0, z1 in [(1.4, 1.386, 1.089, 1.028), (1.386, 1.35, 1.028, 0.992)]:
        p = np.array([[(x, s*y, z) for x in (start, length)] for y, z in [(y0,z0), (y1,z1)]])
        n = unit(np.array([0, s*(z0-z1), y1-y0]))
        m["silver"].add(p, np.broadcast_to(n, p.shape), None, grid_idx(2, 2))
    if lead:
        crew = 0.867
        wall_span(m, s, start, crew - 0.295, 1.176, 3.028)
        door(m, s, crew, True)
        wall_span(m, s, crew + 0.295, doors[0] - 0.668, 1.176, 3.028)
        stripe(m, s, crew + 0.295, doors[0] - 0.668, 1.4)
        plane_y(m["decal"], s * 1.403, 1.292, 1.797, 2.433, 2.987, uv("logo"))
        for key, z in (("accessible", 2.744), ("stroller", 2.551)):
            plane_y(m["decal"], s * 1.403, doors[0] + 0.714, doors[0] + 0.866, z, z + 0.170, uv(key))
    else:
        bay(m, s, start, doors[0] - 0.668, False, priority=s > 0)
    for i, x in enumerate(doors):
        door(m, s, x)
        if i < 3:
            bay(m, s, x + 0.668, doors[i + 1] - 0.668, True)
    bay(m, s, doors[-1] + 0.668, length, False, priority=s < 0)

    x = length * 0.519
    plane_y(m["stripe"], s * 1.403, start + 0.032, x - 0.508, 3.183, 3.252)
    plane_y(m["stripe"], s * 1.403, x + 0.508, length - 0.038, 3.183, 3.252)
    block(m["steel"], s, x - 0.508, x + 0.508, 1.398, 1.405, 3.107, 3.291)
    block(m["seal"], s, x - 0.494, x + 0.494, 1.402, 1.407, 3.117, 3.281)
    plane_y(m["destination"], s * 1.409, x - 0.461, x + 0.461, 3.130, 3.268,
            np.array([(0, 1), (1, 1), (1, 0), (0, 0)]))
    for a, key in [(x - 1.314, "tailLens"), (x + 1.541, "lamp")]:
        block(m["steel"], s, a - 0.055, a + 0.055, 1.399, 1.421, 3.177, 3.272)
        block(m[key], s, a - 0.03, a + 0.03, 1.415, 1.427, 3.197, 3.253)


def markings(m, number, length):
    lead = number in (1, 10)
    for s in (-1, 1):
        x = length * 0.51
        plane_y(m["decal"], s * 1.404, x - 0.252, x + 0.252, 1.174, 1.288, uv("plate" + str(number)))
        x = stations(lead)[0] + 0.847 if lead else stations(lead)[0] - 0.836
        plane_y(m["decal"], s * 1.404, x - 0.056, x + 0.056, 2.877, 3.013, uv("num" + str(number)))


def roof(m, length, lead):
    start = SEAM if lead else 0
    arc = crown()
    n = unit(xyz(0, np.gradient(arc[:, 1]), -np.gradient(arc[:, 0])))
    contour = xyz(0, *arc.T)
    p = np.stack([contour + [x, 0, 0] for x in (start, length)])
    m["roof"].add(p, np.broadcast_to(n, p.shape), None, grid_idx(2, len(arc)))
    for x in [length] if lead else [0, length]:
        sign = 1 if x else -1
        fill(m["silver"], xyz(x, *arc.T), (sign, 0, 0))
        # Stainless inter-car door, adjacent end windows and equipment cupboards.
        for center, width, lo, hi in [
            (-0.867, 0.646, 2.045, 2.873),
            (0, 0.495, 2.06, 2.863),
            (0.867, 0.646, 2.045, 2.873),
        ]:
            left, right = (
                (0.435, 1.4) if center > 0 else ((-1.4, -0.435) if center < 0 else (-0.435, 0.435))
            )
            a, b = center - width / 2, center + width / 2
            for u, v, h, k in [
                (left, a, 1.01, SHOULDER),
                (b, right, 1.01, SHOULDER),
                (a, b, 1.01, lo),
                (a, b, hi, SHOULDER),
            ]:
                box(m["panel"] if center else m["linen"], x - 0.025, x + 0.025, u, v, h, k)
            glass = loop(a, b, lo, hi, 0.062)
            frame = loop(a - 0.009, b + 0.009, lo - 0.009, hi + 0.009, 0.065)

            def points(outline, d):
                return xyz(x + d * sign, *outline.T)

            # Close the four small corners between the rolled gasket and square opening.
            corners = loop(a, b, lo, hi, 0)
            for i in range(0, len(glass), 5):
                corner = np.vstack([corners[i], glass[i : i + 5]])
                fill(m["seal"], points(corner, 0), (sign, 0, 0))
            join(m["seal"], points(glass, -0.031), points(glass, 0.031))
            for d in (-0.03, 0.03):
                join(m["seal"], points(glass, d), points(frame, d), (sign, 0, 0))
            fill(m["window"], points(glass, 0), (sign, 0, 0))
            if center:
                box(m["linen"], x - 0.043, x + 0.043, left + 0.065, right - 0.065, 1.233, 2.019)
                box(m["steel"], x - 0.055, x + 0.055, center - 0.033, center + 0.033, 1.645, 1.745)
        for y in (-0.421, 0.421):
            cylinder(m["steel"], (x, y, 1.18), (x, y, 3.069), 0.033, 8)
        box(m["cabTrim"], x - 0.038, x + 0.038, -0.309, 0.309, 2.857, 2.906)
    cooler(m, length / 2)
    if lead:
        cylinder(m["equipment"], (1.19, 0, 3.655), (1.19, 0, 3.692), 0.061, 12)
        cylinder(m["steel"], (1.19, 0, 3.687), (1.159, 0, 3.928), 0.028, 12)
        box(m["steel"], 1.136, 1.219, -0.020, 0.020, 3.877, 3.919)
    box(m["under"], 0.156 if lead else 0, length, -1.383, 1.383, 0.961, 1.165)
    box(m["floor"], 0.28 if lead else 0, length, -1.325, 1.325, 1.166, 1.18)


def cooler_top(y):
    return 4.051 - 0.286 * y * y


def cooler(m, x):
    top = cooler_top

    def panel(key, left, right, a, b, rise=0):
        y = np.linspace(a, b, 15 if b - a > 0.3 else 2)
        profile = xyz(0, y, top(y) + rise)
        points = np.stack([profile + [v, 0, 0] for v in [left, right]])
        normals = unit(xyz(0, 0.572 * y, 1))
        m[key].add(points, np.broadcast_to(normals, points.shape), None, grid_idx(2, len(y)))

    box(m["equipment"], x - 2.15, x + 2.15, -0.768, 0.768, 3.554, 3.747)
    panel("roof", x - 1.91, x + 1.91, -0.815, 0.815)
    for s in (-1, 1):
        y = s * 0.815
        block(m["roof"], s, x - 1.91, x + 1.91, 0.786, 0.815, 3.631, top(y))
        ys = np.linspace(-0.815, 0.815, 19)
        t = np.linspace(0, np.pi / 2, 13)
        px, py = np.meshgrid(x + s * (1.91 + 0.25 * np.sin(t)), ys, indexing="ij")
        pz = top(py) - (top(py) - 3.748) * (1 - np.cos(t[:, None]))
        points = xyz(px, py, pz)
        normals = unit(np.cross(np.gradient(points, axis=0), np.gradient(points, axis=1))) * s
        m["roof"].add(points, normals, None, grid_idx(*points.shape[:2]))
        for j in (0, -1):
            lip = points[:, j]
            p = np.stack((lip, xyz(lip[:, 0], lip[:, 1], 3.631)))
            n = (0, np.sign(lip[0, 1]), 0)
            m["roof"].add(p, np.broadcast_to(n, p.shape), None, grid_idx(*p.shape[:2]))
        end = x + s * 2.16
        boundary = xyz(end, [-0.815, 0.815, 0.815, -0.815], [3.748, 3.748, 3.631, 3.631])
        fill(m["roof"], boundary, (s, 0, 0))
        a = x + s * 1.43
        # The square mesh over the fan follows the curvature of the housing.
        panel("under", a - 0.381, a + 0.381, -0.356, 0.356, 0.003)
        for j in np.linspace(-0.368, 0.368, 10):
            panel("roof", a + j - 0.011, a + j + 0.011, -0.364, 0.364, 0.007)
        for j in np.linspace(-0.35, 0.35, 9):
            panel("roof", a - 0.38, a + 0.38, j - 0.011, j + 0.011, 0.009)
        for t in (-1, 1):
            for j in range(4):
                v = (0.435 + 0.079 * j) * t
                panel("equipment", a - 0.464, a + 0.464, v - 0.026, v + 0.026, 0.006)
            block(m["equipment"], t, a - 0.461, a + 0.461, 0.813, 0.819, 3.725, 3.834)
            for offset in np.linspace(-0.439, 0.439, 15):
                block(m["roof"], t, a + offset - 0.01, a + offset + 0.01, 0.816, 0.821, 3.725, 3.836)
            for offset in (0.71, 1.701):
                center = x + s * offset
                block(m["roof"], t, center - 0.129, center + 0.129, 0.773, 0.854, 3.606, 3.752)
        panel("equipment", x - 1.051, x + 1.051, y * 0.735 - 0.011, y * 0.735 + 0.011, 0.004)
        for off in np.linspace(-0.971, 0.971, 7):
            block(m["equipment"], s, x + off - 0.018, x + off + 0.018, 0.589, 0.637, 3.925, 3.95)
    for u in (-1.056, 0, 1.056):
        panel("equipment", x + u - 0.012, x + u + 0.012, -0.814, 0.814, 0.009)
