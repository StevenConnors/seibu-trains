"""The pressed-steel cab of the yellow 9102F."""

import numpy as np
from shapely import Polygon, box as clip, constrained_delaunay_triangles, get_coordinates

from build_laview import box, cylinder, grid_idx
from geometry import join, loop, quad
from paint import uv
from surfaces import sweep, unit, xyz

FRONT = (-1, 0, 0)
CORNER = 0.20
UPPER = 3.337
BODY_BOTTOM = 1.035
TANGENT = 1.2
SIDE = TANGENT + CORNER * np.pi / 2
WRAP = SIDE + 0.175
HEAD_Z = 1.865


def crown(y):
    y = np.asarray(y)
    return 3.664 - 0.14 * (y / 1.4) ** 2 - 0.187 * (y / 1.4) ** 8


def developed(u):
    u = np.asarray(u)
    return np.where(np.abs(u) <= TANGENT, u, np.sign(u) *
                    (TANGENT + CORNER * np.arcsin(np.clip((np.abs(u) - TANGENT) / CORNER, 0, 1))))


def angles(u):
    return np.clip((np.abs(u) - TANGENT) / CORNER, 0, np.pi / 2)


def normal(u):
    t = angles(u)
    return xyz(-np.cos(t), -np.sign(u) * np.sin(t), 0)


def face(u, h, inset=0):
    u = np.asarray(u)
    t = angles(u)
    y = np.sign(u) * (np.minimum(np.abs(u), TANGENT) + CORNER * np.sin(t))
    x = CORNER * (1 - np.cos(t)) + np.maximum(np.abs(u) - SIDE, 0)
    return xyz(x, -y, h) - np.asarray(inset)[..., None] * normal(u)


def triangulate(mesh, area, surface, normals, x_stops):
    left, bottom, right, top = area.bounds
    edges = [left, *[u for u in x_stops if left < u < right], right]
    for a, b in zip(edges, edges[1:]):
        region = area.intersection(clip(a, bottom - 1, b, top + 1))
        if region.area < 1e-10:
            continue
        ts = get_coordinates(constrained_delaunay_triangles(region))
        points = ts.reshape(-1, 4, 2)[:, :3].reshape(-1, 2)
        mesh.add(surface(*points.T), normals(*points.T), None, np.arange(len(points)).reshape(-1, 3))


CORNER_STOPS = np.r_[np.linspace(-SIDE, -TANGENT, 15), np.linspace(TANGENT, SIDE, 15)]


def patch(mesh, area, inset=0):
    triangulate(mesh, area, lambda u, h: face(u, h, inset), lambda u, h: normal(u), CORNER_STOPS)


def ring(a, b, low, high, radius):
    points = loop(a, b, low, high, radius, 8)
    points[:, 0] = developed(points[:, 0])
    return points


def rectangle(m, key, u, v, low, high, depth, label=None):
    points = face([u, v, v, u], [low, low, high, high], depth)
    quad(m[key], points, FRONT, uv(label) if label else np.array([(0, 1), (1, 1), (1, 0), (0, 0)]))


def opening(m, outline, outer_depth, inner_depth, pane, bead=0.009, mask=None):
    outer = face(*outline.T, outer_depth)
    inner = face(*outline.T, inner_depth)
    join(m["seal"], outer, inner)
    area = Polygon(outline)
    if mask is not None:
        lower = area.intersection(clip(-2, 0, 2, mask))
        patch(m["mask"], lower, inner_depth)
        area = area.difference(lower)
    patch(m[pane], area, inner_depth)
    sweep(m["seal"], np.vstack([outer, outer[0]]), bead, 7)


def cut_plate(s):
    # A finish boundary on the same surface as the body, not an overlay.
    return Polygon([(s * u, h) for u, h in [(0.465, BODY_BOTTOM), (WRAP, BODY_BOTTOM),
                    (WRAP, 1.73), (WRAP - 0.08, 1.76), (0.805, 1.76)]])


def head_opening(s):
    t = np.linspace(0, 2 * np.pi, 48, endpoint=False)
    return np.c_[s * 0.9 + 0.095 * np.cos(t), HEAD_Z + 0.095 * np.sin(t)]


def shell(m, number):
    y = np.unique(np.r_[np.linspace(-1.4, 1.4, 53), -1.2, 1.2])
    u = developed(y)
    skin = Polygon(np.vstack(([-WRAP, BODY_BOTTOM], [WRAP, BODY_BOTTOM], [WRAP, UPPER],
                              np.c_[u[::-1], crown(y[::-1])], [-WRAP, UPPER])))
    mains = [ring(a, b, 2.14, 3.082, 0.075) for a, b in [(-1.316, -0.436), (0.436, 1.316)]]
    upper = []
    for a, b in [(-1.322, -0.43), (0.43, 1.322)]:
        outline = loop(a, b, 3.145, 3.609, 0.073, 8)
        top = np.linspace(outline[26, 0], outline[27, 0], 15)[1:-1]
        outline = np.insert(outline, 27, np.c_[top, np.full_like(top, 3.609)], axis=0)
        outline[:, 1] -= (3.664 - crown(outline[:, 0])) * np.clip((outline[:, 1] - 3.21) / 0.399, 0, 1)
        outline[:, 0] = developed(outline[:, 0])
        upper.append(outline)
    door = ring(-0.393, 0.393, 1.08, 3.588, 0.079)
    plates = [cut_plate(s) for s in (-1, 1)]
    holes = [Polygon(h) for h in [door, *mains, *upper, *(head_opening(s) for s in (-1, 1))]]
    for area in [*holes, *plates]:
        skin = skin.difference(area)
    patch(m["yellow"], skin)
    for plate in plates:
        patch(m["stainless"], plate)
    for outline in mains:
        opening(m, outline, 0, 0.024, "cabGlass", mask=2.25)
    for outline in upper:
        patch(m["mask"], Polygon(outline), 0.101)
        opening(m, outline, 0, 0.008, "visor", bead=0.006)

    window = ring(-0.235, 0.235, 2.185, 3.074, 0.076)
    sign = ring(-0.328, 0.328, 3.249, 3.540, 0.057)
    join(m["seal"], face(*door.T), face(*door.T, 0.03))
    patch(m["yellow"], Polygon(door, [window, sign]), 0.03)
    sweep(m["seal"], face(*np.vstack([door, door[0]]).T, 0.015), 0.007, 7)
    opening(m, window, 0.03, 0.053, "cabGlass")
    opening(m, sign, 0.03, 0.068, "mask")
    rectangle(m, "destination", -0.30, 0.30, 3.273, 3.517, 0.066)
    rectangle(m, "decal", -1.173, -0.88, 2.168, 2.234, 0.022, "cab" + str(number))
    for s in (-1, 1):
        u = s * 0.356
        a, b = face(u, 1.29, -0.037), face(u, 3.015, -0.037)
        cylinder(m["chrome"], a, b, 0.009, 10)
        for p in (a, b):
            cylinder(m["chrome"], p + [-0.003, 0, 0], p + [0.071, 0, 0], 0.016, 12)
        for z in (1.475, 2.104, 3.139):
            rectangle(m, "steel", u - 0.017, u + 0.017, z, z + 0.036, 0.026)
        a, b = sorted((s * 0.429, s * 1.184))
        rectangle(m, "panelSeam", a, b, 2.076, 2.083, -0.001)
        wiper(m, s * 0.937, 2.104, s * 0.707, 2.70, 0.32)
    wiper(m, 0.143, 2.20, 0.112, 2.502, 0.23, 0.018)
    sweep(m["chrome"], [face(u, z, d) for u, z, d in
                        [(0.292, 1.926, 0.028), (0.292, 1.926, 0.004),
                         (0.292, 1.983, 0.004), (0.236, 1.983, 0.004)]], 0.01, 8)


def wiper(m, u, z, end, height, length, inset=-0.016):
    hub = face(u, z, inset)
    cylinder(m["seal"], hub - [0.016, 0, 0], hub + [0.025, 0, 0], 0.024, 16)
    cylinder(m["steel"], hub - [0.021, 0, 0], hub - [0.015, 0, 0], 0.013, 12)
    a, b = face(u, z, inset - 0.02), face(end, height, inset - 0.006)
    cylinder(m["under"], a, b, 0.008, 8)
    swing = np.array([0, (u - end) * 0.31, length / 2])
    cylinder(m["seal"], b - swing, b + swing, 0.01, 8)


def lathe(mesh, y, z, profiles, normals, segments=40):
    t = np.linspace(0, 2 * np.pi, segments + 1)
    p = np.stack([xyz(x, y + r * np.cos(t), z + r * np.sin(t)) for x, r in profiles])
    n = np.stack([unit(xyz(nx, nr * np.cos(t), nr * np.sin(t))) for nx, nr in normals])
    mesh.add(p, n, None, grid_idx(len(profiles), len(t)))


def lamps(m, rear):
    for s in (-1, 1):
        y = s * 0.9
        lathe(m["chrome"], y, HEAD_Z,
              [(0.012, 0.098), (-0.010, 0.099), (-0.019, 0.095), (-0.023, 0.088), (-0.017, 0.083), (0.005, 0.082)],
              [(0, 1), (-0.6, 1), (-1, 0.7), (-1, 0), (-1, -0.7), (0, -1)], 48)
        r = np.linspace(0.002, 0.083, 12)
        lathe(m["reflector"], y, HEAD_Z, list(zip(0.087 - 12 * r ** 2, r)), list(zip(-np.ones_like(r), -24 * r)))
        cylinder(m["reflector"], (0.074, y, HEAD_Z), (0.094, y, HEAD_Z), 0.023, 20)
        cylinder(m["bulb"] if rear else m["head"], (0.038, y, HEAD_Z), (0.075, y, HEAD_Z), 0.019, 24)
        r = np.linspace(0.001, 0.083, 9)
        lathe(m["cover"], y, HEAD_Z, list(zip(-0.017 + 1.0 * r ** 2, r)), list(zip(-np.ones_like(r), 2 * r)))
        y = s * 1.162
        box(m["tail" if rear else "tailLens"], 0.043, 0.052, y - 0.066, y + 0.066, 3.185, 3.241)
        for d in (-0.041, 0, 0.041):
            cylinder(m["tailLens"], (0.04, y + d, 3.191), (0.04, y + d, 3.235), 0.002, 6)


def skirt_surface(u, z, depth=0):
    u, z = np.broadcast_arrays(u, z)
    v = np.abs(u) / 1.56
    p = face(u, z, 0.115 + 0.105 * v ** 2 + depth)
    p[..., 1] *= 0.91 + 0.087 * (z - 0.22) / (BODY_BOTTOM - 0.22)
    p[..., 0] += 0.09 * (BODY_BOTTOM - z)
    return p


def skirt(m):
    notch = loop(-0.527, 0.527, 0.351, 1.18, 0.093, 8)
    shape = clip(-1.56, 0.22, 1.56, BODY_BOTTOM).difference(Polygon(notch))

    def normals(u, z):
        return unit(np.cross(skirt_surface(u + 1e-5, z) - skirt_surface(u - 1e-5, z),
                             skirt_surface(u, z + 1e-5) - skirt_surface(u, z - 1e-5)))

    triangulate(m["apron"], shape, skirt_surface, normals, np.unique(np.r_[CORNER_STOPS, np.linspace(-1.56, 1.56, 49)]))
    boundary = np.asarray(shape.exterior.coords)[:-1]
    join(m["apron"], skirt_surface(*boundary.T), skirt_surface(*boundary.T, 0.036))
    box(m["under"], 0.52, 0.61, -0.57, 0.57, 0.36, 1.015)
    coupler(m)


def coupler(m):
    def casting(key, outline, x0, x1):
        y, z = np.asarray(outline).T
        a, b = xyz(x0, y, z), xyz(x1, y, z)
        join(m[key], a, b)
        ts = get_coordinates(constrained_delaunay_triangles(Polygon(outline)))
        yz = ts.reshape(-1, 4, 2)[:, :3].reshape(-1, 2)
        for s, x in [(-1, x0), (1, x1)]:
            m[key].add(xyz(x, *yz.T), np.broadcast_to([s, 0, 0], (len(yz), 3)), None,
                       np.arange(len(yz)).reshape(-1, 3))

    z = 0.744
    cylinder(m["steel"], (-0.019, 0, z), (0.61, 0, z), 0.077, 20)
    cylinder(m["under"], (0.22, 0, z), (0.48, 0, z), 0.112, 20)
    casting("draft", [(-0.157, 0.662), (-0.114, 0.616), (0.102, 0.616), (0.178, 0.670),
                      (0.178, 0.796), (0.119, 0.858), (-0.137, 0.858), (-0.184, 0.806)], -0.195, 0.035)
    casting("steel", [(-0.135, 0.683), (-0.108, 0.655), (0.092, 0.655), (0.121, 0.683),
                      (0.121, 0.798), (0.093, 0.822), (-0.112, 0.822), (-0.135, 0.803)], -0.222, -0.192)
    casting("draft", [(-0.111, 0.693), (-0.08, 0.675), (-0.026, 0.702), (-0.026, 0.778),
                      (-0.056, 0.798), (-0.111, 0.783)], -0.223, -0.220)
    casting("steel", [(0.035, 0.696), (0.092, 0.682), (0.145, 0.713), (0.145, 0.77),
                      (0.097, 0.793), (0.035, 0.777)], -0.228, -0.216)
    box(m["draft"], -0.095, 0.093, 0.145, 0.241, 0.712, 0.781)
    cylinder(m["chrome"], (-0.072, 0.224, 0.744), (-0.072, 0.259, 0.744), 0.019, 12)
    for s in (-1, 1):
        sweep(m["under"], [(0.465, s * 0.255, 0.842), (0.37, s * 0.23, 0.494),
                           (0.204, s * 0.205, 0.447), (0.057, s * 0.172, 0.632)], 0.025, 10)


def controls(m):
    box(m["cab"], 0.22, 0.816, -1.275, -0.44, 2.038, 2.208)
    box(m["cabTrim"], 0.37, 0.56, -1.14, -0.583, 2.208, 2.258)
    for y in (-1.02, -0.86, -0.70):
        cylinder(m["dial"], (0.438, y, 2.256), (0.438, y, 2.265), 0.054, 16)
    cylinder(m["steel"], (0.661, -0.94, 2.197), (0.661, -0.94, 2.307), 0.019, 8)
    box(m["cabTrim"], 0.898, 1.199, -1.073, -0.682, 1.653, 1.734)
    box(m["cabTrim"], 1.15, 1.216, -1.073, -0.682, 1.72, 2.116)
