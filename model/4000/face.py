"""Rounded end, centre gangway, externally mounted lamps and pilot."""

import numpy as np
from build_laview import cylinder, grid_idx
from panels import BASE, WIDTH, Panel, crown, rounded, solid
from surfaces import cushion, sweep, unit, xyz


def pane(s, pad=0, bottom=1.86, top=3.323):
    points = rounded(0.874, (top + bottom) / 2, 0.877 - 2 * pad, top - bottom - 2 * pad, 0.077 - pad, 8)
    u, z = points.T
    # The lintel follows the fall of the roof towards the corner post.
    z -= 0.108 * ((u - 0.435) / 0.88) ** 1.63 * np.clip((z - 3.02) / 0.19, 0, 1)
    u *= s
    return points[::s]


def windscreens(p, s, dining):
    m = p.m
    outer = pane(s)
    clear = pane(s, 0.022, 2.211)
    p.flat("seal", outer, 0.002, [clear])
    rim = pane(s, 0.009)
    sweep(m["cabTrim"], p.pos(*np.vstack([rim, rim[0]]).T, 0.007), 0.009, 6)
    p.reveal("seal", clear, 0.002, -0.031)
    p.flat("windscreen", clear, -0.026)
    p.flat("seal", pane(s, 0.024, 2.997), -0.046)
    p.flat("cabTrim", rounded(s * 1.185, 3.114, 0.093, 0.113, 0.022), -0.037)
    if s < 0 and not dining:
        p.label("display", -0.761, 3.14, 0.452, 0.185, -0.035, 0.026)
    else:
        p.flat("cabTrim", rounded(0.761 * s, 3.14, 0.452, 0.185, 0.04), -0.034)

    def pos(u, z, d=0.049):
        return p.pos(s * u, z, d)

    # Twin wiper arms, a blade and the lower grab bar.
    for t in (-0.012, 0.012):
        sweep(m["grip"], [pos(0.816 + t, 2.107), pos(0.784 + t, 2.146), pos(0.53 + t, 2.527)], 0.009)
        cylinder(m["steel"], pos(0.816 + t, 2.107, 0.003), pos(0.816 + t, 2.107, 0.071), 0.014, 9)
    sweep(m["seal"], [pos(0.529, 2.239, 0.038), pos(0.517, 2.755, 0.038)], 0.009)
    sweep(m["cabTrim"], [pos(0.53, 2.531, 0.037), pos(0.529, 2.531, 0.008)], 0.013)
    sweep(
        m["grip"],
        [
            pos(0.52, 2.007, 0),
            pos(0.52, 2.007, 0.036),
            pos(0.774, 2.007, 0.036),
            pos(1.17, 2.007, 0.036),
            pos(1.17, 2.007, 0),
        ],
        0.009,
    )
    for h, k in [(1.37, 2.215), (2.837, 3.038)]:
        sweep(
            m["grip"], [pos(0.395, h, 0), pos(0.395, h, 0.047), pos(0.395, k, 0.047), pos(0.395, k, 0)], 0.011
        )
        for z in (h, k):
            cylinder(m["steel"], pos(0.395, z, 0), pos(0.395, z, 0.032), 0.019, 10)
    return outer


def gangway(p, dining):
    m = p.m
    edge = rounded(0, 2.166, 0.715, 1.827, 0.057)
    pane = rounded(0, 2.166, 0.682, 1.794, 0.048)
    opening = rounded(0, 2.397, 0.523, 1.061, 0.087)
    p.flat("seal", edge, 0.006, [pane])
    p.reveal("seal", pane, 0.006, 0.017)
    p.flat("nose", pane, 0.017, [opening])
    p.flat("wall", pane, -0.045, [opening], True)
    p.reveal("cabTrim", opening, 0.017, -0.045)
    p.flat("windscreen", opening, 0.002)
    solid(m, "brushed", 0.122, 0, 2.059, 0.013, 0.524, 0.055)
    solid(m, "seal", 0.131, 0, 2.059, 0.023, 0.529, 0.084)
    for h in (1.34, 2.07, 2.441, 2.877, 3.022):
        cylinder(m["chrome"], (-0.023, -0.293, h), (-0.058, -0.293, h), 0.014, 10)
    for z in (1.39, 2.89):
        cylinder(m["steel"], (-0.051, -0.293, z), (-0.051, -0.297, z - 0.084), 0.009, 8)
    cylinder(m["chrome"], (-0.064, -0.301, 2.07), (-0.064, -0.205, 2.07), 0.011, 8)
    for z in (2.718, 2.746):
        sweep(m["cabTrim"], [(-0.034, -0.307, z), (-0.067, -0.307, z), (-0.067, -0.061, z - 0.209)], 0.007)
    solid(m, "seal", -0.06, -0.056, 2.517, 0.014, 0.408, 0.012)
    solid(m, "cabTrim", 0, 0, 1.218, 0.07, 0.627, 0.041)
    if dining:
        cylinder(m["brass"], (-0.021, 0, 1.558), (-0.065, 0, 1.558), 0.295, 52)
        ang = np.linspace(0, 2 * np.pi, 52, endpoint=False)
        p.flat(
            "medallion",
            np.c_[0.285 * np.cos(ang), 1.558 + 0.285 * np.sin(ang)],
            0.067,
            uv_bounds=(0, 1.558, 0.57, 0.57),
        )
    return edge


def lamps(m, s, car, dining):
    y = s * 1.034
    panel = "brass" if dining else "ivory"
    cushion(m[panel], [0.031, y, 1.428], [0.116, 0.285, 0.503], 0.018)
    z = 1.52

    def barrel(mat, x1, x2, r):
        cylinder(m[mat], (x1, y, z), (x2, y, z), r, 32)

    barrel("equipment", -0.024, -0.036, 0.119)
    barrel("brass" if dining else "brushed", -0.036, -0.061, 0.114)
    barrel("chrome", -0.061, -0.076, 0.107)
    barrel("seal", -0.076, -0.077, 0.094)
    # Convex fluted sealed beam with an inset reflector.
    t = np.linspace(0, 2 * np.pi, 33)
    r = np.array([0.092, 0.079, 0.048, 0.022, 0.001])[:, None]
    dx = np.array([0.077, 0.084, 0.09, 0.093, 0.094])[:, None]
    P = xyz(-dx, y + r * np.cos(t), z + r * np.sin(t))
    n = unit(xyz(-0.146, r * np.cos(t), r * np.sin(t)))
    m["head" if car == 1 else "lens"].add(P, n, None, grid_idx(len(r), len(t)))
    for j in (-1, 1):
        solid(m, "steel", -0.045, y + j * 0.115, z, 0.021, 0.027, 0.033)
    cushion(m["chrome"], [-0.045, y, 1.304], [0.065, 0.181, 0.144], 0.028)
    cushion(m["seal"], [-0.075, y, 1.304], [0.027, 0.145, 0.102], 0.012)
    cushion(m["tail" if car == 4 else "markerGlass"], [-0.088, y, 1.304], [0.014, 0.133, 0.087], 0.006)
    for h in np.linspace(1.271, 1.337, 5):
        solid(m, "steel", -0.096, y, h, 0.004, 0.126, 0.002)


def pilot(m, dining):
    # Cross-section around the corner, swept backwards by the lower edge.
    key = "champagne" if dining else "apron"

    def pos(u, z, d=0):
        t = np.maximum(0, np.abs(u) - 0.981) / 0.365
        y = u * (0.90 + 0.10 * (z - 0.147) / 0.837)
        return xyz(-0.024 + 0.154 * (1 - z) + 0.204 * t**2 + d, y, z)

    def patch(u, z):
        a, b = np.meshgrid(u, z, indexing="ij")
        pts = pos(a, b)
        normals = unit(np.cross(np.gradient(pts, axis=1), np.gradient(pts, axis=0)))
        if normals[0, 0, 0] > 0:
            normals *= -1
        m[key].add(pts, normals, None, grid_idx(*pts.shape[:2]))

    # Round the corners of the coupler aperture and lip of each step.
    patch([-0.446, 0, 0.446], [0.156, 0.397])
    angle = np.linspace(0, np.pi / 2, 9)
    for s in (-1, 1):
        u = 0.446 + 0.097 * np.sin(angle)
        v = 0.494 - 0.097 * np.cos(angle)
        a = np.stack((pos(s * u, 0.156), pos(s * u, v)), axis=1)
        m[key].add(a, np.tile([-1, 0, -0.16], (len(u) * 2, 1)), None, grid_idx(len(u), 2))
        patch(s * np.r_[0.543, 0.837, 0.981, np.linspace(1.01, 1.39, 22)], [0.156, 0.397, 0.805])
        patch(s * np.r_[0.543, 0.837, 0.981, 1.031], [0.805, 1.014])
        lip = 0.805 + 0.043 * (1 - np.cos(angle))
        for d in (-1, 1):
            u = (1.074 if d < 0 else 1.323) + d * 0.043 * np.sin(angle)
            a = np.stack((pos(s * u, 0.805), pos(s * u, lip)), axis=1)
            m[key].add(a, np.tile([-1, 0, -0.16], (len(u) * 2, 1)), None, grid_idx(len(u), 2))
        patch(s * np.linspace(1.366, 1.39, 4), [0.805, 1.016])
        solid(m, "under", 0.161, s * 1.184, 0.908, 0.089, 0.305, 0.24)
        cylinder(m["steel"], (0.109, s * 1.109, 0.892), (0.109, s * 1.109, 0.995), 0.029, 10)
        sweep(m[key], [pos(0.413 * s, 0.157, -0.003), pos(0.413 * s, 0.397, -0.003)], 0.005)
        sweep(
            m[key],
            [pos(0.446 * s, 0.397), pos(0.524 * s, 0.437), pos(0.543 * s, 0.494), pos(0.543 * s, 0.998)],
            0.011,
        )
        # Raised footboard beneath the lamp housing.
        p = Panel(m)
        pts = [(0.461 * s, 1.002), (WIDTH * s, 1.002), (WIDTH * s, 1.184), (0.461 * s, 1.184)]
        p.flat("nose", pts, 0.034)
        points = np.array([0.473, 0.789, 1.02, 1.21, 1.299, 1.336, 1.38]) * s
        sweep(m["champagne" if dining else "ivory"], p.pos(points, 1.187, 0.036), 0.008, 6)
        p.reveal("nose", np.array(pts[::s]), 0.034, -0.025)
        solid(m, "equipment", 0.31, s * 0.47, 0.755, 0.39, 0.054, 0.47)
        solid(m, "cabTrim", 0.301, s * 1.146, 0.89, 0.08, 0.057, 0.228)
    solid(m, "under", 0.514, 0, 0.726, 0.266, 2.52, 0.804)
    # Coupler pocket, draft gear, the open metal yoke and electric jumper.
    solid(m, "under", 0.104, 0, 1.129, 0.195, 0.816, 0.167)
    for s in (-1, 1):
        solid(m, "equipment", 0.129, s * 0.452, 1.069, 0.168, 0.053, 0.206)
        solid(m, "steel", -0.036, s * 0.25, 1.176, 0.094, 0.071, 0.048)
        for y in (0.346, 0.408):
            sweep(
                m["under"],
                [
                    (0.21, s * y, 0.991),
                    (-0.023, s * y, 0.824),
                    (-0.061, s * y, 0.552),
                    (0.023, s * y, 0.474),
                    (0.196, s * y, 0.495),
                ],
                0.029,
            )
    solid(m, "equipment", 0.24, 0, 0.812, 0.746, 0.366, 0.204)
    solid(m, "cabTrim", -0.079, 0, 0.815, 0.162, 0.412, 0.274)
    for s in (-1, 1):
        solid(m, "coupler", -0.177, 0, 0.815 + s * 0.135, 0.18, 0.433, 0.049)
        solid(m, "coupler", -0.17, s * 0.19, 0.815, 0.192, 0.052, 0.266)
        cylinder(m["coupler"], (-0.26, 0, 0.815 + s * 0.139), (-0.286, 0, 0.815 + s * 0.139), 0.045, 15)
        cylinder(m["seal"], (-0.286, 0, 0.815 + s * 0.139), (-0.289, 0, 0.815 + s * 0.139), 0.022, 13)
        sweep(
            m["equipment"],
            [
                (0.19, s * 0.16, 0.633),
                (0.103, s * 0.26, 0.633),
                (0.103, s * 0.388, 0.757),
                (0.103, s * 0.489, 0.757),
            ],
            0.037,
        )
        for y in (-0.128, 0.128):
            cylinder(m["steel"], (-0.27, y, 0.815 + s * 0.136), (-0.28, y, 0.815 + s * 0.136), 0.017, 6)
            cylinder(m["seal"], (-0.197, y, 0.575), (-0.209, y, 0.575), 0.035, 10)
    for y in (-0.126, 0.126):
        cylinder(m["cabTrim"], (-0.151, y, 0.809), (-0.196, y, 0.809), 0.041, 12)
    for z in (0.766, 0.855):
        cylinder(m["steel"], (-0.303, 0.096, 0.812), (-0.26, 0.026, z), 0.021, 9)
    cylinder(m["steel"], (-0.302, 0.096, 0.76), (-0.302, 0.096, 0.857), 0.031, 9)
    solid(m, "cabTrim", -0.084, 0, 0.571, 0.211, 0.455, 0.127)
    cylinder(m["steel"], (-0.176, -0.173, 0.571), (-0.176, 0.173, 0.571), 0.083, 22)


def console(m):
    for s in (-1, 1):
        solid(m, "cab", 0.386, 0.857 * s, 1.676, 0.523, 0.862, 0.926)
        solid(m, "console", 0.387, 0.842 * s, 2.154, 0.465, 0.858, 0.073)
        if s < 0:
            cushion(m["console"], [0.381, -0.837, 2.249], [0.236, 0.658, 0.152], 0.037)
            for y in (-1.05, -0.91, -0.758, -0.646):
                cylinder(m["seal"], (0.485, y, 2.25), (0.508, y, 2.25), 0.043, 16)
                cylinder(m["insul"], (0.508, y, 2.25), (0.511, y, 2.25), 0.035, 16)
            cylinder(m["steel"], (0.607, -1.112, 2.187), (0.614, -1.111, 2.288), 0.02, 10)
            cushion(m["cabTrim"], [1.027, -0.841, 1.83], [0.502, 0.506, 0.097], 0.039)
            cushion(m["cabTrim"], [1.249, -0.841, 2.061], [0.092, 0.49, 0.502], 0.042)
        for y in (0.43, 1.281):
            solid(m, "console", 1.797, s * y, 2.26, 0.076, 0.058, 2.113)
        solid(m, "console", 1.797, 0.84 * s, 1.62, 0.072, 0.849, 0.866)
    for y in (-0.853, 0, 0.853):
        solid(m, "cab", 1.795, y, 2.866, 0.036, 0.816, 0.24)
        solid(m, "cab", 1.795, y, 2.201, 0.036, 0.816, 0.187)
        for e in (-1, 1):
            solid(m, "cab", 1.795, y + e * 0.34, 2.477, 0.036, 0.135, 0.585)
        solid(m, "driver", 1.762, y, 2.501, 0.019, 0.659, 0.733)
        solid(m, "console", 1.729, y, 2.124, 0.061, 0.721, 0.039)
    solid(m, "brushed", 0.314, 0.876, 2.264, 0.242, 0.651, 0.048)
    solid(m, "cabTrim", 0.275, 0.877, 2.303, 0.064, 0.58, 0.039)
    solid(m, "cab", 1.793, 0, 3.131, 0.082, 2.708, 0.406)
    solid(m, "cab", 1.793, 0, 1.618, 0.082, 0.85, 0.849)
    solid(m, "brushed", 1.793, 0, 2.226, 0.055, 0.822, 0.093)


def cab(m, car, dining):
    p = Panel(m)
    holes = [windscreens(p, s, dining) for s in (-1, 1)]
    holes.append(gangway(p, dining))
    sign = rounded(0, 3.223, 0.66, 0.258, 0.067, 8)
    holes.append(sign)
    p.reveal("seal", sign, 0.008, -0.042)
    p.flat("seal", sign, -0.026)
    p.label("destination", 0, 3.223, 0.606, 0.206, -0.019, 0.036)
    u = WIDTH * np.sin(np.linspace(np.pi / 2, -np.pi / 2, 65))
    lintel = crown(u) - 0.095 * np.maximum(0, 1 - (u / WIDTH) ** 12)
    outline = [
        (-WIDTH, BASE),
        (-0.334, BASE),
        (-0.312, 1.097),
        (0.312, 1.097),
        (0.334, BASE),
        (WIDTH, BASE),
        *zip(u, lintel),
    ]
    p.flat("nose", outline, holes=holes)
    p.flat("console", outline, -0.052, holes, True)
    for s in (-1, 1):
        lamps(m, s, car, dining)
    pilot(m, dining)
    console(m)
