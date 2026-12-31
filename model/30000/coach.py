"""Smile Train section, door/window bays, livery and rooftop equipment."""

import numpy as np
from scipy.interpolate import PchipInterpolator
from build_laview import box, cylinder, grid_idx
from geometry import fill, parts, plane_y, port, quad
from paint import uv
from surfaces import sweep, unit, xyz

PITCH = 4.82
BODY = 19.5
CAB_JOIN = 0.66
LOW, BELT, HEADER = 1.00, 1.81, 3.02
PROFILE = np.array([
    (LOW, 1.171), (1.12, 1.232), (1.25, 1.317), (1.41, 1.385),
    (1.60, 1.433), (BELT, 1.455), (2.08, 1.465), (2.46, 1.458), (2.78, 1.436),
    (HEADER, 1.401), (3.13, 1.369), (3.24, 1.318), (3.34, 1.249), (3.43, 1.151),
    (3.50, 1.026), (3.56, 0.829), (3.60, 0.530), (3.616, 0.272),
    (3.620, 0),
])
PROFILE_WIDTH = PchipInterpolator(*PROFILE.T)
HEIGHTS = np.unique(np.r_[PROFILE[:, 0], np.linspace(LOW, 3.62, 69)])
SECTION = np.c_[HEIGHTS, PROFILE_WIDTH(HEIGHTS)]


def stations(lead):
    return (2.54 if lead else 2.52) + np.arange(4) * PITCH


def width(z):
    return PROFILE_WIDTH(np.clip(z, LOW, 3.62))


def cross_section():
    z, y = SECTION.T
    return np.vstack((np.c_[y, z], np.c_[-y[-2::-1], z[-2::-1]]))


def curve(m):
    for mesh in m.values():
        for i, (p, n) in enumerate(zip(mesh.p, mesh.n)):
            n = n.copy()
            positive = p[:, 1] >= 0
            s = np.where(positive, 1, -1)
            z = p[:, 2]
            slope = (width(z + 0.001) - width(z - 0.001)) / 0.002
            p[:, 1] += s * (width(z) - 1.4)
            n[:, 2] -= s * slope * n[:, 1]
            mesh.n[i] = n


def skin(m, key, s, a, b, lo, hi, depth=1.4, tex=None):
    zs = np.r_[lo, SECTION[(SECTION[:, 0] > lo) & (SECTION[:, 0] < hi), 0], hi]
    for j, k in zip(zs, zs[1:]):
        tex_coords = None
        if tex:
            vs = (hi - np.array([j, k])) / (hi - lo)
            tex_coords = np.array([(0, vs[0]), (1, vs[0]), (1, vs[1]), (0, vs[1])])
        plane_y(m[key], s * depth, a, b, j, k, tex_coords, inward=key == "linen")


def block(m, key, s, a, b, y0, y1, z0, z1):
    box(m[key], a, b, *sorted((s * y0, s * y1)), z0, z1)


def door(m, s, x, crew=False):
    w = (0.315 if crew else 0.65)
    a, b = x - w, x + w
    sill, top = 1.137, 3.004
    for y in (a + 0.012, b - 0.012):
        block(m, "seal", s, y - 0.013, y + 0.013, 1.348, 1.395, sill, top)
        block(m, "rib", s, y - 0.011, y + 0.011, 1.388, 1.405, sill, top)
    block(m, "rib", s, a, b, 1.30, 1.414, sill - 0.012, sill + 0.020)
    block(m, "seal", s, a, b, 1.365, 1.401, top - 0.018, top + 0.015)
    if crew:
        port(m, s, (a + 0.015, b - 0.015, sill, top), (x - 0.196, x + 0.196, 1.44, 2.79, 0.039),
             outer="panel", door=True)
        block(m, "chrome", s, b - 0.11, b - 0.065, 1.394, 1.416, 1.70, 1.83)
    else:
        for i in (-1, 1):
            u = x + i * 0.324
            port(m, s, (u - 0.311, u + 0.311, sill, top), (u - 0.194, u + 0.194, 1.762, 2.900, 0.043),
                 outer="panel", door=True)
            plane_y(m["decal"], s * 1.335, u - 0.074, u + 0.074, 2.236, 2.308, uv("caution"))
        block(m, "seal", s, x - 0.015, x + 0.015, 1.343, 1.376, sill, top)
        for i in (-1, 1):
            a = x + i * 0.018
            skin(m, "goldEdge", s, a - 0.010, a + 0.010, sill + 0.035, top - 0.029, 1.365)


def bay(m, s, a, b, count, center=None):
    if center is None:
        center = (a + b) / 2
    if count == 2:
        for left, right, c in ((a, center, center - 0.475), (center, b, center + 0.475)):
            port(m, s, (left, right, BELT, HEADER), (c - 0.460, c + 0.460, 1.877, 2.972, 0.056))
        skin(m, "seal", s, center - 0.013, center + 0.013, 1.871, 2.978, 1.403)
    elif count == 1:
        port(m, s, (a, b, BELT, HEADER), (center - 0.325, center + 0.325, 1.877, 2.972, 0.054))
    else:
        skin(m, "silver", s, a, b, BELT, HEADER)
        skin(m, "linen", s, a, b, BELT, HEADER, 1.287)
    skin(m, "silver", s, a, b, LOW, BELT)
    skin(m, "linen", s, a, b, 1.135, BELT, 1.287)


def sides(m, s, length, lead):
    side = parts()
    start = CAB_JOIN if lead else 0
    doors = stations(lead)
    first, last = doors[0] - 0.65, doors[-1] + 0.65
    if lead:
        crew = 1.004
        bay(side, s, start, crew - 0.315, 0)
        door(side, s, crew, True)
        skin(side, "silver", s, crew - 0.315, crew + 0.315, LOW, 1.125)
        skin(side, "silver", s, crew - 0.315, crew + 0.315, 3.004, HEADER)
        bay(side, s, crew + 0.315, first, 0)
    else:
        bay(side, s, start, first, 1, 0.735)
    for i, x in enumerate(doors):
        door(side, s, x)
        skin(side, "silver", s, x - 0.65, x + 0.65, LOW, 1.125)
        skin(side, "linen", s, x - 0.65, x + 0.65, 3.004, HEADER, 1.287)
        skin(side, "silver", s, x - 0.65, x + 0.65, 3.004, HEADER)
        if i < 3:
            a, b = x + 0.65, doors[i + 1] - 0.65
            bay(side, s, a, b, 2)
            skin(side, "sideGradient", s, a + 0.105, b - 0.105, 1.288, 1.823, 1.404, tex=True)
    bay(side, s, last, length, 1, length - 0.746)
    led = 10.48 if s > 0 else 9.03
    block(side, "seal", s, led - 0.377, led + 0.377, 1.394, 1.425, 3.036, 3.186)
    plane_y(side["destination"], s * 1.428, led - 0.346, led + 0.346, 3.047, 3.173,
            np.array([(0, 1), (1, 1), (1, 0), (0, 0)]))
    if lead:
        x = 1.595
        plane_y(side["decal"], s * 1.412, x - 0.166, x + 0.166, 2.57, 2.944, uv("logo"))
    block(side, "tailLens", s, 5.58, 5.66, 1.4, 1.451, 3.066, 3.112)
    curve(side)
    for key, mesh in side.items():
        m[key].add(*mesh.arrays())


def markings(m, number):
    decals = parts()
    for s in (-1, 1):
        x = 3.43 if s > 0 else 15.99
        plane_y(decals["decal"], s * 1.411, x - 0.293, x + 0.293, 3.002, 3.141, uv("plate" + str(number)))
        if number in (2, 9):
            x = 1.405
            plane_y(decals["decal"], s * 1.414, x - 0.117, x + 0.117, 2.755, 2.856, uv("reserved"))
    curve(decals)
    m["decal"].add(*decals["decal"].arrays())


def roof(m, length, lead):
    start = CAB_JOIN if lead else 0
    z, y = SECTION[SECTION[:, 0] >= HEADER].T
    for s in (-1, 1):
        contour = xyz(0, s * y, z)
        n = unit(xyz(0, s * np.gradient(z), -np.gradient(y)))
        p = np.stack([contour + [x, 0, 0] for x in (start, length)])
        m["roof"].add(p, np.broadcast_to(n, p.shape), None, grid_idx(2, len(z)))
    for x in ([length] if lead else [0, length]):
        endwall(m, x)
    box(m["under"], 0.38 if lead else 0, length, -1.252, 1.252, 0.983, 1.113)
    box(m["floor"], 0.49 if lead else 0, length, -1.37, 1.37, 1.102, 1.135)
    cooler(m, 9.58)
    if lead:
        box(m["roof"], 1.390, 1.556, -0.043, 0.043, 3.607, 3.642)
        sweep(m["roof"], [(1.466, 0, 3.63), (1.466, 0, 3.749), (1.475, 0, 3.79),
                          (1.493, 0, 3.802), (1.625, 0, 3.802)], 0.010, 9)


def endwall(m, x, cap=False):
    d = 1 if x else -1
    outline = cross_section()
    if cap:
        fill(m["panel"], xyz(x, *outline.T), (d, 0, 0))
        return
    ring = xyz(x, *outline[outline[:, 1] >= 3.02].T)
    fill(m["panel"], ring, (d, 0, 0))
    for s in (-1, 1):
        edge = outline[(outline[:, 0] * s > 0) & (outline[:, 1] <= HEADER)]
        edge = edge[np.argsort(edge[:, 1])]
        fill(m["panel"], np.concatenate([xyz(x, *edge.T), xyz(x, s * 0.55, [HEADER, LOW])]), (d, 0, 0))
    box(m["linen"], x - 0.026, x + 0.026, -0.55, 0.55, 2.99, 3.02)
    box(m["linen"], x - 0.026, x + 0.026, -0.55, 0.55, 1.12, 1.82)
    for s in (-1, 1):
        box(m["linen"], x - 0.024, x + 0.024, *sorted((s * 0.46, s * 0.55)), 1.82, 2.99)
    quad(m["window"], xyz(x, [-0.46, 0.46, 0.46, -0.46], [1.82, 1.82, 2.99, 2.99]), (d, 0, 0))


def cooler_section(x, width=0.866, rise=0):
    u = np.linspace(-1, 1, 31)
    return np.r_[xyz(x, width * u, 4.06 - 0.18 * u ** 2 + rise),
                 xyz(x, [width, width * 0.91, -width * 0.91, -width],
                     [3.658, 3.545, 3.545, 3.658])]


def cooler(m, x):
    profile = [(1.98, 0.727, -0.111), (1.922, 0.804, -0.078),
               (1.77, 0.852, -0.029), (1.61, 0.866, 0)]
    sections = [(x - dx, w, h) for dx, w, h in profile]
    sections += [(x + dx, w, h) for dx, w, h in profile[::-1]]
    points = np.array([cooler_section(*params) for params in sections])
    points = np.concatenate([points, points[:, :1]], axis=1)
    normals = unit(np.cross(np.gradient(points, axis=0), np.gradient(points, axis=1)))
    m["cooler"].add(points, normals, None, grid_idx(*points.shape[:2]))
    fill(m["cooler"], points[0, :-1], (-1, 0, 0))
    fill(m["cooler"], points[-1, :-1], (1, 0, 0))
    for s in (-1, 1):
        for a in (x - 0.98, x + 0.98):
            block(m, "frame", s, a - 0.606, a + 0.606, 0.864, 0.879, 3.702, 3.853)
            block(m, "under", s, a - 0.583, a + 0.583, 0.878, 0.881, 3.711, 3.844)
            for h in np.linspace(3.718, 3.839, 10):
                block(m, "frame", s, a - 0.580, a + 0.580, 0.880, 0.887, h, h + 0.006)
