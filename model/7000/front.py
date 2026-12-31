"""The retained, asymmetric Tokyu cab with its Seibu mask and skirt."""

import numpy as np
from shapely import Polygon, constrained_delaunay_triangles, get_parts

from build_laview import box, cylinder
from geometry import CORNER, EAVE, HALF_WIDTH, fill, join, loop, quad
from paint import uv
from surfaces import cushion, sweep, unit, xyz

NORMAL = (-1, 0, 0)
FACE_HALF = 1.365
FACE_STEP = 0.030
BELT = (1.185, 1.904)
WINDOWS = (
    (-1.225, -0.815, 2.145, 2.989, 0.077),
    (-0.755, -0.153, 2.133, 3.007, 0.076),
    (-0.085, 1.225, 2.150, 3.023, 0.080),
)
SIGNS = (
    (-1.169, -0.455, 3.139, 3.393, 0.048),
    (-0.350, 0.279, 3.139, 3.410, 0.048),
    (0.409, 1.164, 3.139, 3.395, 0.048),
)


def point(u, z, depth=0):
    return xyz(0.017 * np.maximum(np.asarray(z) - 1.16, 0) + depth, -np.asarray(u), z)


def crown():
    t = np.linspace(-1, 1, 33)
    return np.column_stack((HALF_WIDTH * t, EAVE + 0.200 * np.maximum(0, 1 - t**2) ** 0.61))


def rect(a, b, lo, hi):
    return np.array([(a, lo), (b, lo), (b, hi), (a, hi)])


def patch(mesh, ring, depth=0, texture=None, bounds=None, holes=()):
    faces = get_parts(constrained_delaunay_triangles(Polygon(ring, holes)))
    if not len(faces):
        return
    side = np.concatenate([np.asarray(poly.exterior.coords)[:3] for poly in faces])
    tex = None
    if texture:
        a, b, lo, hi = bounds
        src = uv(texture)
        t = (side - [a, lo]) / [b - a, hi - lo]
        tex = src[0] + t * (src[2] - src[0])
    p = point(*side.T, depth)
    mesh.add(p, np.broadcast_to(NORMAL, p.shape), tex, np.arange(len(p)).reshape(-1, 3))


def recess(m, opening, material, texture=None):
    a, b, lo, hi, r = opening
    outer = surround(opening, 0.010)
    inner = loop(a, b, lo, hi, r)
    join(m["seal"], point(*outer.T, FACE_STEP), point(*inner.T, FACE_STEP + 0.006))
    patch(m[material], inner, FACE_STEP + 0.006, texture, (a, b, lo, hi))


def surround(opening, margin):
    a, b, lo, hi, r = opening
    return loop(a - margin, b + margin, lo - margin, hi + margin, r + margin)


def shell(m, number):
    top = crown()
    up_u = np.linspace(-FACE_HALF, FACE_HALF, 33)
    up_z = np.interp(up_u, top[:, 0], top[:, 1])
    outer = Polygon(np.vstack(([-FACE_HALF, 1.066], [FACE_HALF, 1.066], np.c_[up_u, up_z][::-1])))
    outer = outer.buffer(-0.18, join_style="mitre").buffer(0.18, quad_segs=8)
    rim = outer.buffer(-0.060)
    opening = rim.intersection(Polygon(rect(-FACE_HALF, FACE_HALF, 1.141, 3.70)))
    edge, inner = (np.asarray(p.exterior.coords)[:-1] for p in (outer, opening))
    patch(m["silver"], edge, holes=[inner])
    join(m["steel"], point(*inner.T), point(*inner.T, FACE_STEP))
    for lo, hi, key in ((1.141, BELT[0], "steel"), (*BELT, "wrap"), (BELT[1], 3.70, "mask")):
        region = opening.intersection(Polygon(rect(-FACE_HALF, FACE_HALF, lo, hi)))
        holes = ([surround(o, 0.010) for o in (*WINDOWS, *SIGNS)] if key == "mask" else
                 [surround(lamp_opening(u, z, lower), 0.003) for u in (-1.030, 1.030)
                  for z, lower in ((1.687, False), (1.345, True))] if key == "wrap" else [])
        patch(m[key], np.asarray(region.exterior.coords)[:-1], FACE_STEP, "face" if key == "wrap" else None,
              (-FACE_HALF + 0.06, FACE_HALF - 0.06, lo, hi), holes)
    # The stainless shoulder fills the reveal from the rounded face to the side and roof.
    roof_x = 0.017 * (up_z - 1.16)
    for a, b in zip(edge, np.roll(edge, -1, axis=0)):
        if min(a[1], b[1]) < 3.36:
            continue
        u = [a[0], b[0]]
        z = np.interp(u, up_u, up_z)
        quad(m["silver"], [point(*a), point(*b), xyz(np.interp(u[1], up_u, roof_x) + 0.018, -u[1], z[1]),
                            xyz(np.interp(u[0], up_u, roof_x) + 0.018, -u[0], z[0])], (-1, 0, 0.4))
    for s in (-1, 1):
        u0, u1 = sorted((s * FACE_HALF, s * HALF_WIDTH))
        top_z = np.interp([u0, u1], top[:, 0], top[:, 1])
        p = point([u0, u1, u1, u0], [1.066, 1.066, top_z[1], top_z[0]])
        p[np.isclose(np.abs(p[:, 1]), HALF_WIDTH), 0] += CORNER
        quad(m["silver"], p, NORMAL)
        quad(m["steel"], [p[0], p[1], p[1] + (0.14, 0, 0), p[0] + (0.14, 0, 0)], (0, 0, -1))
        for h in (1.20, 1.79, 2.01, 2.21, 3.30, 3.43):
            q = point(s * 1.342, h)
            cylinder(m["rib"], q, q - [0.002, 0, 0], 0.0055, 8)
    for opening in WINDOWS:
        recess(m, opening, "windscreen")
    for opening, label in zip(SIGNS, ("service", "stadium" if number == 1 else "tokorozawa", None)):
        recess(m, opening, "destination" if label else "offSign", label)
    a, b, *_ = WINDOWS[1]
    mid = (a + b) / 2
    bounds = (mid - 0.220, mid + 0.220, 1.962, 2.105)
    patch(m["decal"], rect(*bounds), FACE_STEP - 0.002, "7102" if number == 1 else "7002", bounds)
    for u in (a, b):
        for lo, hi in ((1.144, 1.91), (1.91, 2.08), (3.045, 3.103)):
            patch(m["seal"], rect(u - 0.0025, u + 0.0025, lo, hi), FACE_STEP - 0.001)
    patch(m["seal"], rect(a, b, 3.102, 3.107), FACE_STEP - 0.001)
    for a in (-1.10, 0.122, 0.988):
        z = 2.037
        sweep(m["chrome"], [point(a - 0.13, z, 0), point(a - 0.11, z, -0.028),
                            point(a + 0.124, z, -0.028), point(a + 0.143, z, 0)], 0.009, 6)
    for u, target in ((-0.685, -0.396), (0.555, 0.261)):
        base, tip = point(u, 2.114, 0.012), point(target, 2.588, 0.009)
        cylinder(m["steel"], base, tip, 0.008, 8)
        cylinder(m["chrome"], base + [0.003, -0.018, 0.015], tip + [0.003, -0.018, 0.015], 0.006, 7)
        delta = unit(tip - base)
        cylinder(m["seal"], tip - 0.13 * delta, tip + 0.23 * delta, 0.007, 7)
    cylinder(m["chrome"], point(-0.194, 2.005, 0.008), point(-0.194, 2.075, 0.008), 0.006, 6)


def lamp_opening(center, z, lower):
    width, height = (0.268, 0.191) if lower else (0.352, 0.247)
    return center - width / 2, center + width / 2, z - height / 2, z + height / 2, 0.033


def lamp_pod(m, center, z, rear, lower):
    opening = lamp_opening(center, z, lower)
    a, b, lo, hi, _ = opening
    outer, rim, inset, back = (surround(opening, gap) for gap in (0.003, -0.002, -0.018, -0.031))
    join(m["steel"], point(*outer.T, FACE_STEP), point(*rim.T, 0.013))
    join(m["silver"], point(*rim.T, 0.013), point(*inset.T, 0.012))
    join(m["chrome"], point(*inset.T, 0.012), point(*back.T, 0.043))
    if lower:
        patch(m["tail" if rear else "tailLens"], inset, 0.016)
        for x in np.linspace(a + 0.073, b - 0.073, 6):
            cylinder(m["tailLens"], point(x, lo + 0.035, 0.014), point(x, hi - 0.035, 0.014), 0.002, 4)
    else:
        patch(m["equipment"], back, 0.044)
        for x in np.linspace(center - 0.071, center + 0.071, 6):
            for z0 in np.linspace(z - 0.043, z + 0.043, 4):
                cylinder(m["white" if rear else "head"], point(x, z0, 0.043), point(x, z0, 0.036), 0.010, 8)
        patch(m["cover"], inset, 0.014)


def lamps(m, rear, side):
    u = side * 1.030
    lamp_pod(m, u, 1.687, rear, False)
    lamp_pod(m, u, 1.345, rear, True)


def skirt(m, rear):
    outline = Polygon([(-1.28, 0.76), (1.28, 0.76), (1.24, 0.43), (1.14, 0.29),
                       (1.01, 0.175), (-1.01, 0.175), (-1.14, 0.29), (-1.24, 0.43)])
    cutout = Polygon(loop(-0.41, 0.41, 0.33, 0.71, 0.036))
    interior = outline.buffer(-0.014, join_style="mitre")

    def form(ring, behind=0):
        u, z = ring.T
        return xyz(0.125 + 0.105 * u**4 + 0.145 * (0.76 - z) ** 2 + behind, -u, z)

    def edge(poly):
        ring = np.asarray(poly.exterior.coords)
        return np.vstack([a + np.arange(8)[:, None] * (b - a) / 8 for a, b in zip(ring, ring[1:])])

    face = Polygon(edge(interior), [edge(cutout)])
    for tri in get_parts(constrained_delaunay_triangles(face)):
        ring = np.asarray(tri.exterior.coords)[:3]
        u, z = ring.T
        n = unit(xyz(-1, -0.42 * u**3, 0.29 * (z - 0.76)))
        m["apron"].add(form(ring), n, None, [(0, 1, 2)])
    join(m["apron"], form(edge(interior)), form(edge(outline), 0.013))
    join(m["apron"], form(edge(outline), 0.013), form(edge(outline), 0.039))
    join(m["apron"], form(edge(cutout)), form(edge(cutout), 0.039))
    box(m["under"], 0.44, 0.75, -1.18, 1.18, 0.70, 1.03)
    cushion(m["coupler"], (-0.089, 0, 0.765), (0.244, 0.307, 0.191), 0.025)
    cushion(m["steel"], (-0.177, -0.083, 0.777), (0.122, 0.142, 0.142), 0.019)
    box(m["under"], -0.224, -0.177, 0.016, 0.110, 0.735, 0.821)
    cylinder(m["steel"], (-0.204, 0.079, 0.779), (-0.150, 0.079, 0.779), 0.037, 10)
    cylinder(m["coupler"], (-0.04, 0, 0.766), (0.89, 0, 0.766), 0.084, 14)
    cushion(m["coupler"], (-0.10, 0, 0.619), (0.195, 0.212, 0.080), 0.015)
    box(m["seal"], -0.201, -0.196, -0.085, 0.085, 0.595, 0.646)
    for y in np.linspace(-0.065, 0.065, 6):
        cylinder(m["gold"], (-0.203, y, 0.620), (-0.199, y, 0.620), 0.005, 6)
    sweep(m["under"], [(0.41, -0.29, 0.79), (0.17, -0.29, 0.53), (0.098, -0.17, 0.49),
                       (0.135, 0.064, 0.54), (0.26, 0.10, 0.65)], 0.030, 9)
    y = 0.80 if rear else -0.80
    box(m["tailLens"], 0.23, 0.37, y - 0.06, y + 0.06, 0.72, 0.84)


def controls(m):
    box(m["floor"], 0.10, 2.02, -1.280, 1.280, 1.097, 1.170)
    box(m["mask"], 0.242, 0.728, -1.155, -0.21, 1.542, 2.258)
    box(m["cabTrim"], 0.466, 0.678, -1.11, -0.29, 2.23, 2.345)
    for y in (-0.97, -0.65, -0.36):
        box(m["seal"], 0.638, 0.692, y - 0.073, y + 0.074, 2.244, 2.335)
    for y in (-1.039, -0.901):
        box(m["mask"], 0.355, 0.493, y - 0.064, y + 0.064, 2.970, 3.103)
    cushion(m["seat"], (1.108, -0.791, 1.695), (0.419, 0.439, 0.11), 0.042, steps=1)
    cushion(m["seat"], (1.305, -0.791, 1.897), (0.095, 0.44, 0.447), 0.032, steps=1)
    cylinder(m["steel"], (1.107, -0.791, 1.17), (1.107, -0.791, 1.657), 0.052, 10)
    for a, b in ((-1.281, -0.648), (0.057, 1.281)):
        box(m["wood"], 1.84, 1.895, a, b, 1.170, 2.158)
        box(m["linen"], 1.84, 1.895, a, b, 2.890, 3.303)
        box(m["wood"], 1.84, 1.895, a, a + 0.068, 2.155, 2.895)
        box(m["wood"], 1.84, 1.895, b - 0.068, b, 2.155, 2.895)
        box(m["window"], 1.856, 1.862, a + 0.058, b - 0.058, 2.158, 2.890)
