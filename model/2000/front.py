"""2093F cab face and equipment, in car-local coordinates."""

import numpy as np
from shapely import Polygon, box as rectangle, constrained_delaunay_triangles, get_parts

from build_laview import box, cylinder, grid_idx
from coach import BASE, FLOOR, WIDTH, crown
from geometry import loop, quad
from paint import uv
from surfaces import sweep, unit

CORNER = 0.143
FLAT = WIDTH - CORNER


def face_x(y, z=0):
    u = np.clip(np.abs(y) - FLAT, 0, CORNER)
    brow = 0.045 * np.clip((np.asarray(z) - 3.44) / 0.224, 0, 1)**2
    return CORNER - np.sqrt(np.maximum(0, CORNER**2 - u**2)) + brow


def surface(mesh, ring, holes=(), offset=0, skirt=False):
    outline = Polygon(ring, holes)
    edge = (FLAT, 1.30, 1.34, 1.37, 1.386, 1.396, WIDTH)
    cutting = tuple(-y for y in reversed(edge)) + edge
    for left, right in zip(cutting, cutting[1:]):
        region = outline.intersection(rectangle(left, 0, right, 4))
        for tri in get_parts(constrained_delaunay_triangles(region)):
            yz = np.asarray(tri.exterior.coords)[:3]
            y, z = yz.T
            x = face_x(y, z) + offset
            if skirt:
                x += 0.118 + (0.99 - z) * 0.17
            d = np.clip(np.abs(y) - FLAT, 0, CORNER - 0.00025)
            d = d / np.sqrt(CORNER**2 - d**2) * np.sign(y)
            normals = unit(np.column_stack((-np.ones(len(y)), d, np.full(len(y), -0.19 if skirt else 0))))
            mesh.add(np.column_stack((x, y, z)), normals, None, [(0, 1, 2)])


def face_box(mesh, a, b, lo, hi, key_uv=None, x=-0.016):
    if key_uv is not None:
        key_uv = uv(key_uv)[[1, 0, 3, 2]]
    quad(mesh, [(x, y, z) for y, z in [(a, lo), (b, lo), (b, hi), (a, hi)]], (-1, 0, 0), key_uv)


def expand(ring, dy, dz):
    center = (ring.min(0) + ring.max(0)) / 2
    return center + (ring - center) * (1 + 2 * np.array([dy, dz]) / np.ptp(ring, axis=0))


def pane(m, border, window, key="windscreen"):
    surface(m["seal"], border, [window], -0.012)
    lip = expand(window, -0.005, -0.005)
    surface(m["windowEdge"], window, [lip], -0.016)
    surface(m[key], lip, offset=0.007)


def upper_panels():
    slope = np.array([[0.409, 3.105], [1.239, 3.107], [1.292, 3.142], [1.292, 3.293],
                      [1.255, 3.338], [1.137, 3.397], [0.950, 3.467], [0.751, 3.519],
                      [0.544, 3.549], [0.452, 3.536], [0.416, 3.496], [0.400, 3.144]])
    return [expand(slope, 0.012, 0.012), loop(-0.337, 0.337, 3.107, 3.551, 0.069, 6),
            expand(slope, 0.012, 0.012) * [-1, 1]]


def shell(m):
    outer = np.vstack(([( -WIDTH, 3.315), (-WIDTH, BASE), (-0.390, BASE), (-0.350, 1.125),
                        (0.350, 1.125), (0.390, BASE), (WIDTH, BASE)], crown()))
    door = loop(-0.331, 0.331, 1.136, 3.079, 0.025, 6)
    pane_l = loop(0.397, 1.333, 2.155, 3.064, 0.084, 6)
    pane_r = pane_l * [-1, 1]
    boards = upper_panels()
    surface(m["yellow"], outer, [door, pane_l, pane_r, *boards])
    for s in (-1, 1):
        # The upright side begins where the rounded corner ends.
        box(m["cornerSeam"], CORNER - 0.003, CORNER + 0.003, *sorted((1.398*s, 1.401*s)), BASE, 3.314)
        cheek = np.array([(0.451, 1.073), (1.376, 1.073), (1.393, 1.092), (1.393, 1.577),
                          (0.653, 1.577), (0.630, 1.563), (0.458, 1.089)]) * [s, 1]
        surface(m["cheek"], cheek, offset=-0.008)
        for y in (0.714, 0.876, 1.037, 1.186, 1.291):
            for z in (1.102, 1.552):
                x = float(face_x(y)) - 0.012
                cylinder(m["chrome"], (x - 0.003, y*s, z), (x + 0.004, y*s, z), 0.0045, 6)
        for y, lo, hi in [(0.358, 1.301, 2.306), (0.358, 2.639, 3.047)]:
            sweep(m["chrome"], [(0.013, s*y, lo), (-0.043, s*y, lo + 0.035),
                               (-0.043, s*y, hi - 0.038), (0.013, s*y, hi)], 0.009, 7)
        for z, a, b in [(2.094, 0.475, 1.14), (1.047, 0.674, 1.148)]:
            sweep(m["chrome"], [(0.003, s*a, z), (-0.047, s*(a + 0.05), z),
                               (-0.047, s*(b - 0.035), z), (0.003, s*b, z)], 0.009, 7)
    pane(m, pane_l, loop(0.438, 1.30, 2.289, 3.027, 0.055, 6))
    pane(m, pane_r, loop(0.438, 1.30, 2.215, 3.027, 0.055, 6) * [-1, 1])
    for panel in boards:
        inset = expand(panel, -0.011, -0.010)
        surface(m["windowEdge"], panel, [inset], -0.004)
        surface(m["lamp"], inset, offset=0.002)

    inset = expand(door, -0.007, -0.007)
    surface(m["seal"], door, [inset], 0.001)
    glass = loop(-0.244, 0.244, 2.100, 2.946, 0.043, 6)
    surface(m["yellow"], inset, [glass], 0.001)
    pane(m, glass, expand(glass, -0.012, -0.012))
    box(m["doorSteel"], -0.017, 0.017, -0.319, 0.319, 1.142, 1.193)
    sweep(m["chrome"], [(0.003, -0.316, 2.025), (-0.032, -0.300, 2.025),
                       (-0.032, -0.244, 2.025), (0.002, -0.234, 2.025)], 0.009, 8)
    for z in (1.316, 2.991):
        sweep(m["chrome"], [(0.007, 0.303, z), (-0.024, 0.300, z + 0.01),
                           (-0.024, 0.300, z + 0.05), (0.007, 0.303, z + 0.06)], 0.010, 8)
    for s in (-1, 1):
        y = s * 0.753
        cylinder(m["wiper"], (0.016, y, 2.226), (-0.039, y, 2.226), 0.024, 12)
        sweep(m["wiper"], [(-0.031, y, 2.226), (-0.031, y-s*0.18, 2.532),
                          (-0.022, y-s*0.215, 2.624)], 0.010, 7)
        sweep(m["wiper"], [(-0.028, y-s*0.069, 2.383), (-0.028, y-s*0.268, 2.716)], 0.009, 6)
    sweep(m["wiper"], [(-0.032, -0.205, 2.497), (-0.031, -0.09, 2.342),
                      (-0.029, 0.085, 2.258)], 0.007, 6)
    cylinder(m["wiper"], (0.006, -0.205, 2.497), (-0.038, -0.205, 2.497), 0.014, 9)

    cylinder(m["roofMount"], (0.756, 0, 3.645), (0.756, 0, 3.766), 0.079, 14)
    for z in (3.681, 3.708, 3.735):
        cylinder(m["steel"], (0.756, 0, z), (0.756, 0, z + 0.010), 0.083, 14)
    cylinder(m["roofMount"], (0.756, 0, 3.750), (0.756, 0, 3.873), 0.030, 12)


def lamps(m, rear):
    for s in (-1, 1):
        y, z = 0.873 * s, 1.802
        angle = np.linspace(0, 2*np.pi, 33)
        cylinder(m["yellow"], (0.006, y, z), (-0.041, y, z), 0.151, 32)
        profile = [(-0.039, 0.145), (-0.072, 0.142), (-0.101, 0.125), (-0.111, 0.108), (-0.093, 0.103)]
        p = np.array([np.column_stack((np.full_like(angle, x), y+r*np.cos(angle), z+r*np.sin(angle)))
                      for x, r in profile])
        n = unit(np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1)))
        m["chrome"].add(p, n, None, grid_idx(*p.shape[:2]))
        cylinder(m["lens"], (-0.084, y, z), (-0.093, y, z), 0.106, 32)
        cylinder(m["dormantHead" if rear else "head"], (-0.094, y, z), (-0.101, y, z), 0.082, 32)
        if rear:
            for j in (-1, 1):
                sweep(m["steel"], [(-0.104, y + j * 0.032, z - 0.071),
                                  (-0.104, y + j * 0.032, z + 0.071)], 0.002, 5)
        surround = loop(1.142, 1.264, 3.135, 3.306, 0.014) * [s, 1]
        surface(m["cabTrim"], surround, offset=-0.009)
        for z, key in [(3.174, "tail" if rear else "tailLens"), (3.266, "screen")]:
            surface(m[key], loop(1.152, 1.254, z - 0.030, z + 0.030, 0.009) * [s, 1], offset=-0.013)
    face_box(m["destination"], 0.531, 1.021, 3.196, 3.404, "local" if rear else "express", -0.005)
    face_box(m["destination"], -0.278, 0.278, 3.192, 3.438, "kawagoe" if rear else "shin", -0.005)
    surface(m["screen"], loop(-0.980, -0.499, 3.198, 3.399, 0.030), offset=-0.006)


def skirt(m):
    half = [(1.389, 0.823), (1.368, 0.730), (1.343, 0.698), (1.257, 0.324),
            (1.205, 0.252), (1.165, 0.238), (-1.165, 0.238), (-1.205, 0.252),
            (-1.257, 0.324), (-1.343, 0.698), (-1.368, 0.730), (-1.389, 0.823)]
    top = [(-1.157, 0.823), (-1.144, 0.978), (-0.432, 0.978), (-0.419, 0.536),
           (-0.402, 0.505), (-0.375, 0.493), (0.375, 0.493), (0.402, 0.505),
           (0.419, 0.536), (0.432, 0.978), (1.144, 0.978), (1.157, 0.823)]
    outer = half + top
    surface(m["apron"], outer, skirt=True)
    for s in (-1, 1):
        side = [(float(face_x(y)) + 0.118 + (0.99-z)*0.17, y*s, z)
                for y, z in [(1.389, 0.823), (1.368, 0.730), (1.343, 0.698), (1.257, 0.324), (1.205, 0.252)]]
        back = [(0.63, y, z) for _, y, z in side]
        for a, b, c, d in zip(side, side[1:], back[1:], back):
            quad(m["apron"], [a, b, c, d], unit((-0.16, s, -0.1)))
        box(m["under"], 0.373, 0.991, *sorted((0.68*s, 1.29*s)), 0.71, 0.994)
    box(m["under"], 0.346, 0.548, -0.499, 0.499, 0.477, 1.101)
    box(m["equipment"], -0.158, 0.434, -0.108, 0.108, 0.803, 0.951)
    shape = [(-0.132, 0.928), (-0.092, 1.001), (0.091, 1.001), (0.144, 0.953),
             (0.144, 0.853), (0.089, 0.82), (-0.136, 0.82)]
    surface(m["coupler"], shape, offset=-0.212)
    cylinder(m["steel"], (-0.100, -0.154, 0.655), (-0.100, 0.154, 0.655), 0.086, 20)
    for y in (-0.149, 0.149):
        cylinder(m["coupler"], (-0.100, y - 0.019, 0.655), (-0.100, y + 0.019, 0.655), 0.090, 16)
        box(m["equipment"], -0.115, 0.071, y-0.028, y+0.028, 0.635, 0.817)
    box(m["steel"], -0.212, -0.193, -0.094, 0.078, 0.869, 0.962)
    for y, z in [(-0.058, 0.906), (0.051, 0.906), (0.0, 0.976)]:
        cylinder(m["under"], (-0.222, y, z), (-0.207, y, z), 0.024, 14)
    for s in (-1, 1):
        for delta in (0, 0.052):
            sweep(m["seal"], [(0.337, s*(0.375-delta), 0.884), (0.153, s*(0.342-delta), 0.773),
                              (0.118, s*(0.279-delta), 0.582), (0.014, s*(0.215-delta), 0.610),
                              (-0.005, s*(0.197-delta), 0.659)], 0.014, 8)
        cylinder(m["tailLens"], (0.064, s*0.298, 0.665), (0.016, s*0.298, 0.665), 0.019, 12)
        box(m["cabTrim"], 0.12, 0.349, *sorted((s*0.249, s*0.432)), 0.675, 0.746)
    box(m["coupler"], -0.140, 0.009, -0.103, 0.103, 0.958, 1.041)
    for y in (-0.068, 0, 0.068):
        cylinder(m["chrome"], (-0.143, y, 0.992), (-0.124, y, 0.992), 0.021, 10)
        cylinder(m["under"], (-0.145, y, 0.992), (-0.141, y, 0.992), 0.013, 10)


def controls(m):
    for s in (-1, 1):
        a, b = sorted((0.416*s, 1.212*s))
        box(m["cab"], 0.165, 0.68, a, b, 1.957, 2.171)
        box(m["cabTrim"], 0.496, 0.669, a + 0.055, b - 0.055, 2.153, 2.224)
        for y in np.linspace(a + 0.116, b - 0.108, 5):
            cylinder(m["dial"], (0.577, y, 2.218), (0.577, y, 2.241), 0.024, 12)
        cylinder(m["chrome"], (0.647, 0.82*s, 2.213), (0.638, 0.81*s, 2.31), 0.012, 9)
        box(m["wiper"], 0.61, 0.67, 0.81*s - 0.039, 0.81*s + 0.028, 2.306, 2.336)
        box(m["equipment"], 1.075, 1.403, 0.842*s - 0.191, 0.842*s + 0.191, 1.37, 1.55)
        box(m["seat"], 1.024, 1.421, 0.842*s - 0.212, 0.842*s + 0.212, 1.549, 1.639)
        box(m["seat"], 1.38, 1.462, 0.842*s - 0.212, 0.842*s + 0.212, 1.63, 2.028)
    x = 1.711
    for a, b in [(-1.289, -0.351), (0.351, 1.289)]:
        box(m["linen"], x - 0.038, x, a, b, FLOOR, 2.154)
        box(m["linen"], x - 0.038, x, a, b, 2.896, 3.398)
        box(m["linen"], x - 0.038, x, a, a + 0.078, 2.154, 2.896)
        box(m["linen"], x - 0.038, x, b - 0.076, b, 2.154, 2.896)
        face_box(m["window"], a + 0.075, b - 0.072, 2.149, 2.9, x=x - 0.018)
    box(m["linen"], x - 0.038, x, -0.351, 0.351, 3.153, 3.398)
