"""Refurbished 6100/6000 cab. u is horizontal in a head-on photograph."""

import numpy as np
from shapely import Polygon, box as clip, constrained_delaunay_triangles, get_parts, get_coordinates
from build_laview import box, cylinder, grid_idx
from surfaces import xyz, unit, sweep, cushion
from geometry import quad, loop, join, fill

FOLD = 1.666
UP = 0.116
DOWN = -0.236
BROW = 3.337
FRONT = (-1, 0, 0)


def crown():
    """Rounded shoulders easing into a very shallow arched crown."""
    angle = np.linspace(0, 1.363, 10)
    shoulder = xyz(0, 1.095 + 0.305 * np.cos(angle), BROW + 0.21 * np.sin(angle))[:, 1:]
    width, height = shoulder[-1]
    mid = np.linspace(-width, width, 21)[1:-1]
    center = np.column_stack((mid, 3.66 - (3.66 - height) * (mid / width) ** 2))
    return np.vstack((shoulder * [-1, 1], center, shoulder[::-1]))


def face(u, z, depth=0):
    x = np.maximum(UP * (z - FOLD), DOWN * (z - FOLD))
    return xyz(x + depth, -np.asarray(u), z)


def patch(mesh, outline, depth=0, holes=None):
    """Tessellate each side of the crease separately, including real holes for glass."""
    area = Polygon(outline, holes)
    for low, high, rake in [(0, FOLD, DOWN), (FOLD, 5, UP)]:
        section = area.intersection(clip(-2, low, 2, high))
        if section.area < 1e-9:
            continue
        triangles = get_parts(constrained_delaunay_triangles(section))
        points = get_coordinates(triangles).reshape(-1, 4, 2)[:, :3, :].reshape(-1, 2)
        normal = unit(np.array([-1, 0, rake]))
        mesh.add(
            face(*points.T, depth),
            np.broadcast_to(normal, (len(points), 3)),
            None,
            np.arange(len(points)).reshape(-1, 3),
        )


def rim(m, key, shape, front, back):
    p = face(*shape.T, front)
    q = face(*shape.T, back)
    join(m[key], p, q)
    patch(m[key], shape, front)


def glass_shape(bounds, radii, margin=0, arch=False):
    a, b, lo, hi = bounds
    r = loop(a - margin, b + margin, lo - margin, hi + margin, np.array(radii) + margin, 8)
    if arch:
        # Follow the roof across the top of the glazing.
        xs = np.linspace(r[26, 0], r[27, 0], 12)[1:-1]
        r = np.insert(r, 27, np.column_stack((xs, xs * 0 + hi + margin)), axis=0)
        top = r[:, 1] > hi - 0.26
        r[top, 1] -= 0.086 * r[top, 0] ** 2
    return r


def shell(m):
    edge = np.vstack(([-1.4, 1], [-1.4, FOLD], crown(), [1.4, FOLD], [1.4, 1]))
    outer = np.column_stack((-np.gradient(edge[:, 1]), np.gradient(edge[:, 0])))
    outer = unit(outer)
    inset = edge - 0.065 * outer
    # Quarter-round returns from the FRP moulding to its seam at the steel body.
    angles = np.linspace(0, np.pi / 2, 7)
    curves, normals = [], []
    for t in angles:
        u, z = (inset + 0.065 * np.sin(t) * outer).T
        curves.append(face(u, z, 0.065 * (1 - np.cos(t))))
        side_n = xyz(0, -outer[:, 0], outer[:, 1])
        nose_n = unit(xyz(-1, 0, np.where(z < FOLD, DOWN, UP)))
        normals.append(unit(side_n * np.sin(t) + nose_n * np.cos(t)))
    curves.append(xyz(0.48, -edge[:, 0], edge[:, 1]))
    normals.append(side_n)
    m["white"].add(curves, normals, None, grid_idx(len(curves), len(edge)))
    door = loop(-1.205, -0.394, 1.155, 3.06, 0.026)
    light = glass_shape((-1.158, -0.441, 3.137, 3.466), (0.018, 0.017, 0.018, 0.111), arch=True)
    wind = glass_shape((-0.23, 1.269, 2.035, 3.502), (0.036, 0.034, 0.2, 0.038), arch=True)
    pane = loop(-1.091, -0.511, 2.042, 2.926, 0.038, 8)

    # The cast surround narrows toward the glass. The top lip shades the destination.
    def bezel(margin):
        return glass_shape((-0.23, 1.269, 2.035, 3.502), (0.036, 0.034, 0.2, 0.038), margin, True)

    surround = bezel(0.054)
    blank_rim = glass_shape((-1.158, -0.441, 3.137, 3.466), (0.018, 0.017, 0.018, 0.111), 0.027, True)
    patch(m["white"], inset, holes=[door, blank_rim, surround])
    blank_seal = glass_shape((-1.158, -0.441, 3.137, 3.466), (0.018, 0.017, 0.018, 0.111), 0.011, True)
    join(m["pearl"], face(*blank_rim.T, 0), face(*blank_seal.T, 0.011), FRONT)
    join(m["seal"], face(*blank_seal.T, 0.011), face(*light.T, 0.015), FRONT)
    patch(m["screen"], light, 0.016)
    join(m["pearl"], face(*surround.T, 0), face(*bezel(0.021).T, 0.037))
    join(m["seal"], face(*bezel(0.021).T, 0.037), face(*wind.T, 0.049), FRONT)
    patch(m["windscreen"], wind, 0.049)
    for u in (-0.242, 1.28):
        for z in np.linspace(2.103, 3.143, 8):
            cylinder(m["steel"], face(u, z, 0.044), face(u, z, 0.036), 0.005, 6)

    inner = loop(-1.199, -0.4, 1.161, 3.054, 0.021)
    patch(m["seal"], door, 0.004, [inner])
    patch(m["white"], inner, 0, [pane])
    patch(m["pearl"], [(-1.199, 1.17), (-0.4, 1.17), (-0.4, FOLD), (-1.199, FOLD)], -0.001)
    patch(m["stripe"], [(-1.199, FOLD), (-0.4, FOLD), (-0.4, 1.819), (-1.199, 1.819)], -0.002)
    join(m["seal"], face(*pane.T, 0.047), face(*pane.T, 0))
    patch(m["windscreen"], pane, 0.022)
    patch(m["visor"], [(-0.23, 2.659), (1.267, 2.659), (1.267, 2.882), (-0.23, 2.882)], 0.055)
    for z in (2.659, 2.759, 2.84):
        sweep(m["cabTrim"], [face(u, z, 0.059) for u in (-0.23, 1.262)], 0.006, 6)
    # Bright gasket line across the lower edge and both sides of the pane.
    sweep(
        m["steel"],
        [
            face(u, z, 0.047)
            for u, z in (
                (-0.224, 2.834),
                (-0.224, 2.077),
                (-0.194, 2.041),
                (1.228, 2.041),
                (1.262, 2.077),
                (1.262, 2.834),
            )
        ],
        0.006,
        6,
    )
    patch(m["screen"], [(-0.235, 2.883), (1.28, 2.883), (1.28, 3.042), (-0.235, 3.042)], 0.068)
    # Header is behind the glass. Leave a slot for the LED assembly.
    box(m["cab"], 0.365, 0.44, -1.226, 0.248, 2.953, 3.52)
    patch(m["cab"], loop(-0.173, 1.088, 3.077, 3.362, 0.024), 0.074)
    points = [(-0.145, 3.117), (1.055, 3.117), (1.055, 3.317), (-0.145, 3.317)]
    quad(m["destination"], [face(u, z, 0.071) for u, z in points], FRONT, [(0, 1), (1, 1), (1, 0), (0, 0)])
    box(m["cabTrim"], 0.194, 0.322, -1.31, 0.289, 1.751, 2.061)
    patch(m["screen"], [(-0.274, 1.816), (1.313, 1.816), (1.313, 2.041), (-0.274, 2.041)], -0.01)
    apron = loop(-0.274, 1.313, 1.236, 1.822, (0.032, 0.032, 0.001, 0.001))
    patch(m["blue"], apron, -0.007)
    patch(m["stripe"], [(-0.274, FOLD), (1.313, FOLD), (1.313, 1.822), (-0.274, 1.822)], -0.009)
    for u in (-0.277, 1.315):
        sweep(m["steel"], [face(u, z, -0.009) for z in (1.256, FOLD, 1.821, 2.049)], 0.006)
    # Continuous step with raised bottom edge above the draw gear.
    outline = [
        (-1.27, 1.173),
        (1.27, 1.173),
        (1.27, 1.083),
        (0.384, 1.083),
        (0.336, 1.119),
        (-0.336, 1.119),
        (-0.384, 1.083),
        (-1.27, 1.083),
    ]
    extrude(m["white"], outline, 0.012, 0.176)
    box(m["equipment"], 0.022, 0.13, -1.239, 1.239, 1.173, 1.18)
    box(m["under"], 0.141, 0.47, -0.323, 0.323, 0.904, 1.09)

    for u in (0.323, 0.935):
        # Parallel-link wipers and rubber blades.
        for off in (-0.021, 0.021):
            sweep(
                m["cab"],
                [
                    face(u + off, 1.958, -0.057),
                    face(u - 0.039 + off, 2.01, -0.071),
                    face(u - 0.348 + off, 2.508, -0.071),
                ],
                0.008,
            )
            cylinder(
                m["steel"],
                face(u - 0.348 + off, 2.507, -0.064),
                face(u - 0.348 + off, 2.507, -0.089),
                0.014,
                8,
            )
        sweep(m["cab"], [face(u - 0.351, z, -0.083) for z in (2.229, 2.519, 2.793)], 0.009)
        sweep(m["steel"], [face(u - 0.361, z, -0.081) for z in (2.247, 2.779)], 0.004)
        cylinder(m["cabTrim"], face(u, 1.952, -0.009), face(u, 1.952, -0.088), 0.033, 12)
        cylinder(m["steel"], face(u, 1.952, -0.088), face(u, 1.952, -0.093), 0.014, 8)
    sweep(m["cab"], [face(u, 1.85, -0.038) for u in (-0.22, 0.453, 1.26)], 0.012)
    cylinder(m["chrome"], face(0.526, 1.953), face(0.526, 1.953, -0.047), 0.012, 9)


def digit(m, center, six):
    """Raised stainless plates. The six has an open arched terminal and an oval counter."""
    if not six:
        outline = loop(center - 0.012, center + 0.012, 1.69, 1.795, 0.002)
        rim(m, "numeral", outline, -0.011, -0.003)
        return
    ring = np.linspace(0, 2 * np.pi, 28, endpoint=False)
    outer = np.linspace(np.pi, 3 * np.pi, 34)
    hook = np.linspace(np.pi, 0.84, 17)
    curve = np.column_stack((center + 0.039 * np.cos(outer), 1.727 + 0.036 * np.sin(outer)))
    top = np.column_stack((center + 0.049 * np.cos(hook) + 0.01, 1.727 + 0.069 * np.sin(hook)))
    inside = np.column_stack(
        (center + 0.031 * np.cos(hook[::-1]) + 0.01, 1.727 + 0.047 * np.sin(hook[::-1]))
    )
    shape = np.array(Polygon(curve).union(Polygon(np.vstack((inside, top)))).exterior.coords[:-1])
    hole = np.column_stack((center + 0.022 * np.cos(ring), 1.727 + 0.017 * np.sin(ring)))
    patch(m["numeral"], shape, -0.011, [hole])
    for s in (shape, hole[::-1]):
        join(m["chrome"], face(*s.T, -0.011), face(*s.T, -0.003))


def lamps(m, rear):
    for i, c in enumerate("6016" if rear else "6116"):
        u = -0.797 + (i - 1.5) * 0.088
        if c == "0":
            outer = loop(u - 0.043, u + 0.043, 1.69, 1.795, 0.041)
            inner = loop(u - 0.023, u + 0.023, 1.71, 1.775, 0.022)
            patch(m["numeral"], outer, -0.016, [inner])
            join(m["chrome"], face(*outer.T, -0.016), face(*outer.T, -0.002))
        else:
            digit(m, u, c == "6")
    for sign in (-1, 1):
        u = sign * 0.83

        def frame(width, height, radius):
            return loop(u - width / 2, u + width / 2, 1.483 - height / 2, 1.483 + height / 2, radius, 7)

        # A continuous rim, gasket and recessed reflector tray under a single lens.
        flange = frame(0.555, 0.295, 0.042)
        opening = frame(0.491, 0.232, 0.025)
        glass = frame(0.48, 0.222, 0.021)
        join(m["white"], face(*flange.T, -0.032), face(*flange.T, -0.011))
        patch(m["white"], flange, -0.032, [opening])
        join(m["seal"], face(*opening.T, -0.032), face(*glass.T, -0.029), FRONT)
        join(m["steel"], face(*glass.T, -0.029), face(*glass.T, -0.012))
        patch(m["silver"], glass, -0.012)
        patch(m["cover"], glass, -0.031)
        for corner in (-1, 1):
            for z in (1.356, 1.61):
                a = u + 0.241 * corner
                cylinder(m["steel"], face(a, z, -0.032), face(a, z, -0.034), 0.004, 7)
        outer = u + sign * 0.126
        rim(
            m,
            "tail" if rear else "lamp",
            loop(outer - 0.104, outer + 0.104, 1.405, 1.561, 0.02),
            -0.015,
            -0.012,
        )
        if not rear:
            for z in np.linspace(1.418, 1.547, 12):
                sweep(
                    m["lamp"], [face(outer - 0.087, z, -0.016), face(outer + 0.087, z, -0.016)], 0.0013, 4
                )
        x = u - sign * 0.108
        rim(m, "chrome", loop(x - 0.088, x + 0.088, 1.405, 1.561, 0.022), -0.015, -0.012)
        # Every reflector follows the rake of the lower cab panel.
        theta = np.linspace(0, 2 * np.pi, 18, endpoint=False)

        def disc(key, a, z, r, d):
            ring = np.column_stack((a + r * np.cos(theta), z + r * np.sin(theta)))
            rim(m, key, ring, d, d + 0.002)

        disc("steel", x, 1.483, 0.066, -0.018)
        disc("lens", x, 1.483, 0.059, -0.021)
        for t in [None, *np.arange(8) * np.pi / 4]:
            a, z = (x, 1.483) if t is None else (x + 0.039 * np.cos(t), 1.483 + 0.039 * np.sin(t))
            disc("rib", a, z, 0.015, -0.024)
            disc("lens" if rear else "head", a, z, 0.0128, -0.027)


def extrude(mesh, points, start, end):
    poly = Polygon(points)
    tris = (
        get_coordinates(get_parts(constrained_delaunay_triangles(poly)))
        .reshape(-1, 4, 2)[:, :3]
        .reshape(-1, 2)
    )
    for x, normal in [(start, FRONT), (end, (1, 0, 0))]:
        p = xyz(x, -tris[:, 0], tris[:, 1])
        mesh.add(p, np.broadcast_to(normal, p.shape), None, np.arange(len(p)).reshape(-1, 3))
    u, z = np.array(points).T
    join(mesh, xyz(start, -u, z), xyz(end, -u, z))


def skirt(m):
    # The central sheet wraps around the opening for the draw gear.
    def point(u, z):
        return (0.064 + 0.362 * max(0, abs(u) - 0.976) + 0.115 * (1 - z), -u, z)

    # Folded wings and a radiused U-shaped cutout in the centre sheet.
    u, z = loop(-0.636, 0.636, 0.526, 1.065, 0.086, 7)[:16].T
    polygon = [
        (-0.98, 0.18),
        (0.98, 0.18),
        (0.98, 1.006),
        (0.636, 1.006),
        *zip(u[::-1], z[::-1]),
        (-0.636, 1.006),
        (-0.98, 1.006),
    ]
    tri = (
        get_coordinates(get_parts(constrained_delaunay_triangles(Polygon(polygon))))
        .reshape(-1, 4, 2)[:, :3]
        .reshape(-1, 2)
    )
    p = [point(a, b) for a, b in tri]
    m["apron"].add(
        p,
        np.broadcast_to(unit(np.array([-1, 0, -0.115])), (len(p), 3)),
        None,
        np.arange(len(p)).reshape(-1, 3),
    )
    border = [point(a, b) for a, b in polygon]
    join(m["apron"], np.array(border), np.array(border) + [0.027, 0, 0])
    for s in (-1, 1):
        quad(
            m["apron"],
            [
                point(s * 0.98, 0.18),
                point(s * 1.166, 0.18),
                point(s * 1.359, 0.825),
                point(s * 0.98, 0.825),
            ],
            (-1, -0.34 * s, -0.11),
        )
        quad(
            m["apron"],
            [
                point(s * 1.166, 0.18),
                point(s * 1.359, 0.825),
                (0.86, s * -1.379, 0.825),
                (0.684, -s * 1.227, 0.18),
            ],
            (0, -s, -0.28),
        )
        sweep(m["steel"], [point(s * 0.401, z) for z in (0.183, 0.526)], 0.003, 5)
        hatch = loop(0.754, 1.119, 0.571, 0.801, 0.021)
        sweep(m["steel"], [point(s * u, z) for u, z in [*hatch, hatch[0]]], 0.003, 6)
        for u, h in [(0.795, 0.791), (0.929, 0.791), (1.091, 0.721)]:
            a, b, c = point(s * u, h)
            box(m["steel"], a - 0.019, a, b - 0.034, b + 0.034, c - 0.012, c + 0.012)
        y = 0.494 * s
        box(m["equipment"], 0.097, 0.361, y - 0.116, y + 0.116, 0.91, 1.107)
        extrude(
            m["steel"],
            [(s * 0.403, 0.91), (s * 0.588, 0.91), (s * 0.555, 0.694), (s * 0.439, 0.694)],
            0.118,
            0.291,
        )
        cylinder(m["under"], (0.115, y, 0.811), (0.117, y, 0.811), 0.043, 12)
        for z in np.linspace(0.779, 0.842, 5):
            box(m["steel"], 0.111, 0.116, y - 0.027, y + 0.027, z, z + 0.005)
    box(m["under"], 0.381, 0.755, -1.025, 1.025, 0.446, 1.055)
    extrude(
        m["equipment"],
        [
            (-0.55, 0.669),
            (-0.398, 0.669),
            (-0.344, 0.744),
            (0.344, 0.744),
            (0.398, 0.669),
            (0.55, 0.669),
            (0.55, 0.603),
            (0.377, 0.603),
            (0.32, 0.676),
            (-0.32, 0.676),
            (-0.377, 0.603),
            (-0.55, 0.603),
        ],
        0.112,
        0.31,
    )
    cylinder(m["equipment"], (-0.073, 0, 0.875), (0.713, 0, 0.875), 0.12, 20)
    # Close coupler: a triangular jaw beside an open receiving socket.
    for z in (0.768, 0.989):
        box(m["coupler"], -0.141, 0.089, -0.16, 0.16, z - 0.034, z + 0.034)
    for y in (-0.157, -0.004, 0.14):
        box(m["coupler"], -0.134, 0.095, y - 0.017, y + 0.017, 0.801, 0.956)
    for y, z, r in [(-0.097, 0.99, 0.028), (0.097, 0.99, 0.028), (0, 1, 0.046), (0, 0.762, 0.047)]:
        cylinder(m["equipment"], (-0.166, y, z), (-0.12, y, z), r, 14)
        cylinder(m["under"], (-0.168, y, z), (-0.166, y, z), r * 0.57, 14)
    for start, end in [
        ((-0.135, 0.023, 0.955), (-0.194, 0.14, 0.809)),
        ((-0.194, 0.14, 0.809), (-0.131, 0.126, 0.95)),
        ((-0.139, 0.019, 0.947), (-0.14, 0.144, 0.95)),
    ]:
        cylinder(m["steel"], start, end, 0.023, 8)
    extrude(m["steel"], [(-0.143, 0.796), (-0.013, 0.798), (-0.139, 0.932)], -0.19, -0.129)
    cylinder(m["equipment"], (-0.197, 0.104, 0.834), (-0.19, 0.104, 0.834), 0.019, 10)


def controls(m):
    box(m["cabTrim"], 0.48, 1.746, -1.29, 1.29, 1.09, 1.207)
    box(m["cab"], 0.189, 0.895, -1.257, 0.329, 1.181, 2.034)
    box(m["cabTrim"], 0.421, 0.824, -1.144, 0.173, 2.022, 2.163)
    box(m["equipment"], 0.402, 0.843, -1.177, 0.189, 2.145, 2.176)
    # Corner stanchions and transom inside the driver’s cab.
    for y in (-1.216, 0.315):
        cylinder(m["steel"], (0.482, y, 2.03), (0.482, y, 3.157), 0.018, 8)
    cylinder(m["steel"], (0.483, -1.215, 2.767), (0.483, 0.308, 2.767), 0.019, 8)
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
    # Rear partition and passenger-side observation panes.
    for y0, y1 in [(-1.362, -1.211), (-0.436, -0.352), (0.372, 0.449), (1.128, 1.362)]:
        box(m["panel"], 1.648, 1.731, y0, y1, 1.177, 3.247)
    for a, b in [(1.175, 2.227), (2.826, 3.243)]:
        box(m["panel"], 1.648, 1.731, -1.337, 1.337, a, b)
    box(m["cabTrim"], 1.659, 1.679, -1.213, 1.128, 2.227, 2.255)
    quad(
        m["window"],
        [(1.69, y, z) for y, z in ((-1.22, 2.228), (1.143, 2.228), (1.143, 2.826), (-1.22, 2.826))],
        (1, 0, 0),
    )
