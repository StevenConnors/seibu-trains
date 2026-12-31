"""Steel cab module and electrical fittings for the 20101F end cars."""

import numpy as np
from shapely import Polygon, constrained_delaunay_triangles, get_parts, get_coordinates
from build_laview import box, cylinder, grid_idx
from surfaces import xyz, unit, sweep, cushion
from geometry import quad, loop, join
from paint import uv

SEAM = 0.53
SHOULDER = 3.36
FRONT = (-1, 0, 0)


def crown():
    angle = np.linspace(0, np.pi / 2, 12)
    shoulder = np.c_[1.07 + 0.33 * np.cos(angle), SHOULDER + 0.22 * np.sin(angle)]
    mid = np.linspace(1.07, -1.07, 25)[1:-1]
    return np.vstack((shoulder, np.c_[mid, 3.66 - 0.08 * (mid / 1.07) ** 2], shoulder[::-1] * [-1, 1]))


def face(u, z, depth=0):
    u, z = np.asarray(u), np.asarray(z)
    x = 0.048 * (z - 1.16) + 0.059 * (u / 1.4) ** 2
    return xyz(x + depth, -u, z)


def patch(mesh, outline, depth=0, holes=None):
    triangles = get_coordinates(get_parts(constrained_delaunay_triangles(Polygon(outline, holes))))
    points = triangles.reshape(-1, 4, 2)[:, :3].reshape(-1, 2)
    u, z = points.T
    mesh.add(face(u, z, depth), unit(xyz(-1, -0.118 * u / 1.4**2, 0.048)), None,
             np.arange(len(points)).reshape(-1, 3))


def graphic(m, key, a, b, low, high, depth, coords=None):
    if coords is None:
        coords = [(0, 1), (1, 1), (1, 0), (0, 0)]
    quad(m[key], face([a, b, b, a], [low, low, high, high], depth), FRONT, coords)


def cowl_outline():
    arc = crown()
    corners = loop(-1.4, 1.4, 1.092, SHOULDER, (0.216, 0.216, 0, 0), 12)
    return np.vstack((arc, corners[:26]))


LAMP_X = 0.721


def lamp_opening(u, margin=0):
    return loop(u - 0.103 - margin, u + 0.103 + margin, 1.304 - margin,
                1.704 + margin, 0.026 + margin, 8)


def shell(m):
    edge = cowl_outline()
    u, z = edge.T
    inner = edge * [0.955, 0.959] + [0, 0.10]
    rings = [face(*inner.T, 0.010)]
    for a, depth in ((0.22, -0.001), (0.48, 0.003), (0.72, 0.018), (0.91, 0.049), (1, 0.093)):
        rings.append(face(*(inner + a * (edge - inner)).T, depth))
    for a, b in zip(rings[:4], rings[1:4]):
        join(m["cowl"], a[::-1], b[::-1])
    for a, b in zip(rings[3:], rings[4:]):
        for i in range(len(edge)):
            j = (i + 1) % len(edge)
            key = "stripe" if min(z[i], z[j]) >= SHOULDER else "cowl"
            pts = np.array([b[i], b[j], a[j], a[i]])
            n = unit(np.cross(pts[1] - pts[0], pts[3] - pts[0]))
            quad(m[key], pts, n)
    seam_u = np.abs(u) >= 1.18
    # Continue the blue brow and cheeks behind the projecting cowl, not on its front.
    boundary = xyz(np.where(seam_u, SEAM - 0.01, 0.38), -u, z)
    join(m["stripe"], rings[-1][::-1], boundary[::-1])
    join(m["roof"], boundary[::-1], xyz(SEAM, -u, z)[::-1])

    mask = loop(-1.267, 1.267, 1.941, 3.551, (0.078, 0.078, 0.174, 0.174), 16)
    mask[:, 1] -= np.where(mask[:, 1] > 3.34, 0.045 * mask[:, 0] ** 2, 0)
    panel = loop(-0.844, 0.844, 1.289, 1.922, (0.021, 0.021, 0.007, 0.007), 8)
    groove = loop(-1.202, 1.202, 1.924, 1.934, 0.004)
    patch(m["cabSilver"], inner, 0.010, [mask, panel, groove])
    patch(m["seal"], groove, 0.014)
    join(m["seal"], face(*mask.T, 0.010), face(*mask.T, 0.043), FRONT)
    glass = loop(-1.188, 1.188, 2.199, 3.447, (0.043, 0.043, 0.13, 0.13), 12)
    patch(m["screen"], mask, 0.043, [glass])
    patch(m["windscreen"], glass, 0.051)
    sign = loop(-0.545, 0.545, 3.156, 3.421, 0.018)
    patch(m["screen"], sign, 0.093)
    graphic(m, "destination", -0.497, 0.497, 3.184, 3.394, 0.080)
    # The dark transom behind the same glass leaves just the display aperture lit.
    transom = loop(-1.184, 1.184, 3.147, 3.427, (0.025, 0.025, 0.10, 0.10), 8)
    aperture = loop(-0.524, 0.524, 3.167, 3.412, 0.010)
    patch(m["screen"], transom, 0.095, [aperture])

    patch(m["blue"], panel, 0.012, [lamp_opening(s * LAMP_X) for s in (-1, 1)])
    for z in np.arange(1.311, 1.919, 0.019):
        a = 0.826 if z > 1.337 else 0.815
        a = LAMP_X - 0.106 if z < 1.707 else a
        u = np.linspace(-a, a, 19)
        sweep(m["louvre"], face(u, np.full_like(u, z), 0.007), 0.0048, 5)

    for u in (-0.371, 0.755):
        pivot = face(u, 2.220, 0.033)
        sweep(m["seal"], [pivot, face(u - 0.045, 2.292, 0.030), face(u - 0.35, 2.419, 0.027)], 0.010, 7)
        sweep(m["cabTrim"], [face(u - 0.55, 2.491, 0.025), face(u - 0.22, 2.361, 0.026)], 0.008, 6)
        cylinder(m["steel"], face(u, 2.22, 0.051), pivot, 0.016, 10)

    # Rounded projecting footstep with a dark gritted tread and painted centre mark.
    u = np.linspace(-1.268, 1.268, 43)
    base = 1.153 + 0.056 * (u / 1.27) ** 6
    projection = -0.069 * (1 - (u / 1.27) ** 8)
    a = face(u, base, 0.007)
    b = face(u, base + 0.014, projection)
    c = face(u, base + 0.044, projection + 0.009)
    d = face(u, base + 0.056, 0.007)
    for first, second, key, normal in ((a, b, "cowl", (0, 0, -1)), (b, c, "cowl", FRONT),
                                       (c, d, "step", (-0.2, 0, 1))):
        pts = np.stack((first, second))
        m[key].add(pts, np.broadcast_to(unit(np.array(normal)), pts.shape), None, grid_idx(2, len(u)))
    graphic(m, "white", -0.089, 0.089, 1.171, 1.185, -0.075)


def lamps(m, rear):
    graphic(m, "decal", -0.925, -0.543, 2.018, 2.144, 0.035, uv("cabRear" if rear else "cabLead"))
    for s in (-1, 1):
        u = s * LAMP_X
        opening = lamp_opening(u)
        glass = lamp_opening(u, -0.009)
        join(m["seal"], face(*opening.T, 0.012), face(*glass.T, 0.019), FRONT)
        join(m["lamp"], face(*glass.T, 0.020), face(*glass.T, 0.093))
        patch(m["lamp"], glass, 0.093)
        patch(m["lampGlass"], glass, 0.017)
        theta = np.linspace(0, 2 * np.pi, 32, endpoint=False)
        for h, radius, key, active in ((1.574, 0.069, "head", not rear), (1.401, 0.055, "tail", rear)):
            def ring(r, depth):
                return face(u + r * np.cos(theta), h + r * np.sin(theta), depth)
            join(m["steel"], ring(radius, 0.072), ring(radius * 0.89, 0.064), FRONT)
            join(m["lens"], ring(radius * 0.89, 0.064), ring(radius * 0.69, 0.077), FRONT)
            lens = "ledGlass" if key == "head" else "redGlass"
            patch(m[lens], np.c_[u + radius * 0.83 * np.cos(theta), h + radius * 0.83 * np.sin(theta)], 0.057)
            # Faceted optics around a small square LED array behind the lens.
            for dv in (-0.022, 0, 0.022):
                for dz in (-0.018, 0, 0.018):
                    w = 0.0085 if key == "head" else 0.007
                    graphic(m, key if active else ("lens" if key == "head" else "tailLens"),
                            u + dv - w, u + dv + w, h + dz - w, h + dz + w, 0.072)


def skirt(m):
    u = np.linspace(-1.365, 1.365, 97)
    v = np.linspace(0, 1, 9)
    # One pressed wraparound sheet; the opening interpolates into the top edge.
    a = np.abs(u)
    portion = np.clip((a - 0.54) / 0.146, 0, 1)
    top = 0.991 - 0.236 * (1 - portion * portion * (3 - 2 * portion))
    bottom = 0.205 + 0.124 * (a / 1.365) ** 5
    z = bottom + (top - bottom) * v[:, None]
    lateral = u * (0.90 + 0.10 * v[:, None])
    depth = 0.104 + 0.424 * (a / 1.365) ** 3.6 + (1 - v[:, None]) * 0.10
    shell = xyz(depth, -lateral, z)
    normals = unit(np.cross(np.gradient(shell, axis=1), np.gradient(shell, axis=0)))
    m["apron"].add(shell, normals, None, grid_idx(*shell.shape[:2]))
    for boundary, normal in ((shell[0], (0, 0, -1)), (shell[-1], (0, 0, 1))):
        p = np.stack((boundary, boundary + [0.030, 0, 0]))
        m["apron"].add(p, np.broadcast_to(normal, p.shape), None, grid_idx(*p.shape[:2]))
    for i in (0, -1):
        p = np.stack((shell[:, i], shell[:, i] + [0.36, 0, 0.023]))
        m["apron"].add(p, np.broadcast_to((0, -np.sign(u[i]), 0), p.shape), None, grid_idx(*p.shape[:2]))
    for s in (-1, 1):
        box(m["under"], 0.57, 0.88, s * 0.979 - 0.33, s * 0.979 + 0.33, 0.744, 1.092)
        y = s * 0.422
        cylinder(m["equipment"], (0.108, y, 0.851), (0.536, y, 0.851), 0.072, 14)
        cylinder(m["steel"], (0.066, y, 0.851), (0.128, y, 0.851), 0.038, 12)
        t = np.linspace(0, 10 * np.pi, 42)
        sweep(m["castSteel"], xyz(0.156 + t * 0.233 / t[-1], y + 0.077 * np.cos(t),
                                  0.851 + 0.077 * np.sin(t)), 0.012, 6)

    cylinder(m["castSteel"], (-0.034, 0, 0.884), (0.683, 0, 0.884), 0.108, 18)
    cushion(m["castSteel"], (-0.047, 0, 0.873), (0.239, 0.337, 0.247), 0.027, steps=3)
    cushion(m["under"], (-0.167, 0.051, 0.889), (0.024, 0.143, 0.128), 0.011, steps=2)
    cushion(m["castSteel"], (-0.176, -0.071, 0.884), (0.092, 0.095, 0.137), 0.023, steps=2)
    for y in (-0.115, 0.115):
        for z in (0.805, 0.952):
            cylinder(m["steel"], (-0.174, y, z), (-0.155, y, z), 0.015, 8)
    sweep(m["castSteel"], [(-0.104, -0.144, 0.946), (-0.019, -0.253, 0.972),
                           (0.044, -0.296, 1.023), (0.056, -0.398, 1.025)], 0.016, 8)
    sweep(m["under"], [(0.195, -0.284, 0.944), (0.248, -0.308, 0.799),
                       (0.395, -0.311, 0.761), (0.56, -0.315, 0.942)], 0.026, 7)


def controls(m):
    box(m["cabTrim"], 0.48, 1.746, -1.29, 1.29, 1.09, 1.207)
    box(m["cab"], 0.189, 0.895, -1.257, 0.329, 1.181, 2.034)
    box(m["cabTrim"], 0.421, 0.824, -1.144, 0.173, 2.022, 2.163)
    box(m["equipment"], 0.402, 0.843, -1.177, 0.189, 2.145, 2.176)
    for y in (-0.703, -0.184):
        box(m["dial"], 0.834, 0.855, y - 0.19, y + 0.19, 2.04, 2.159)
    cushion(m["cabTrim"], (1.281, -0.579, 1.721), (0.459, 0.484, 0.139), 0.045, steps=1)
    cushion(m["cabTrim"], (1.503, -0.579, 2.036), (0.105, 0.438, 0.682), 0.047, 0.092, 1)
    cylinder(m["steel"], (1.288, -0.581, 1.19), (1.288, -0.581, 1.757), 0.068, 12)
    sweep(
        m["cab"],
        [
            (0.316, 0.61, 1.85),
            (0.34, 0.61, 2.123),
            (0.34, 0.68, 2.19),
            (0.34, 0.962, 2.19),
            (0.34, 1.016, 2.091),
            (0.34, 1.016, 1.78),
        ],
        0.02,
    )
    windows = [(-1.223, -0.469), (-0.265, 0.261), (0.492, 1.224)]
    x0, x1 = 1.648, 1.731
    for low, high in ((1.175, 2.208), (2.86, 3.243)):
        box(m["partition"], x0, x1, -1.35, 1.35, low, high)
    previous = -1.35
    for a, b in windows:
        box(m["partition"], x0, x1, previous, a, 2.208, 2.86)
        previous = b
        glass = loop(a, b, 2.208, 2.86, 0.048)
        opening = loop(a + 0.017, b - 0.017, 2.225, 2.843, 0.041)
        for x in (x0, x1):
            n = (-1, 0, 0) if x == x0 else (1, 0, 0)
            join(m["cabTrim"], xyz(x, *glass.T), xyz(x, *opening.T), n)
        patch_pts = xyz(1.69, *opening.T)
        m["partitionGlass"].add(patch_pts, np.broadcast_to(FRONT, patch_pts.shape), None,
                                [(0, i, i + 1) for i in range(1, len(opening) - 1)])
    box(m["partition"], x0, x1, previous, 1.35, 2.208, 2.86)
