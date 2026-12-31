"""Curved, non-gangway Smile Train cab and recessed tightlock."""

import numpy as np
from scipy.interpolate import PchipInterpolator
from shapely import Polygon, box as rect, constrained_delaunay_triangles, get_parts, union_all
from build_laview import box, cylinder, grid_idx
from coach import CAB_JOIN, cross_section
from front_lights import HEAD_Y, HEAD_Z
from geometry import fill, join, loop, quad
from paint import uv
from surfaces import cushion, sweep, unit, xyz

FRONT = (-1, 0, 0)
NOSE_BASE, ROOF_HEIGHT = 0.235, 3.62


def silhouette(levels, samples=64):
    z, w = np.array(levels).T
    z -= np.maximum(z - 2.95, 0) * (3.736 - ROOF_HEIGHT) / (3.736 - 2.95)
    spline = PchipInterpolator(z, w)
    h = np.sort(np.unique(np.r_[z, np.linspace(z[0], z[-1], samples)]))
    right = np.c_[spline(h), h]
    other = right[::-1].copy()
    other[:, 0] *= -1
    return np.vstack((right, other[other[:, 0] < -1e-8]))


OUTLINE = silhouette([
    (0.235, 0), (0.253, 0.39), (0.308, 0.72), (0.421, 0.96), (0.62, 1.105),
    (0.91, 1.233), (1.22, 1.334), (1.63, 1.422), (2.14, 1.465),
    (2.55, 1.452), (2.83, 1.414), (3.08, 1.35), (3.30, 1.233),
    (3.48, 1.061), (3.615, 0.817), (3.703, 0.465), (3.736, 0),
])
GLASS = silhouette([
    (1.932, 1.005), (2.040, 1.108), (2.230, 1.205), (2.48, 1.250), (2.80, 1.257),
    (3.025, 1.208), (3.205, 1.123), (3.399, 0.950), (3.541, 0.635), (3.600, 0),
])
SMILE = silhouette([
    (1.381, 0), (1.404, 0.332), (1.473, 0.576), (1.58, 0.757),
    (1.725, 0.903), (1.855, 0.987), (1.932, 1.015),
], 28)
POCKET = silhouette([
    (0.409, 0), (0.421, 0.28), (0.457, 0.494), (0.53, 0.659),
    (0.65, 0.764), (0.81, 0.821), (0.94, 0.832), (1.007, 0.814),
    (1.046, 0.752), (1.055, 0.62),
])
TAIL_Y, TAIL_Z = 1.106, 1.415


def head_ring(s, radius):
    t = np.linspace(0, 2 * np.pi, 56, endpoint=False)
    return np.c_[s * HEAD_Y + radius * np.cos(t), HEAD_Z + radius * np.sin(t)]


def marker_ring(s, margin=0):
    w, h = 0.021 + margin, 0.090 + margin
    ring = loop(-w, w, -h, h, w - 0.001, 7)
    angle = s * np.deg2rad(33)
    y, z = ring.T
    return np.c_[s * TAIL_Y + y * np.cos(angle) + z * np.sin(angle),
                 TAIL_Z - y * np.sin(angle) + z * np.cos(angle)]


def location(y, z, depth=0):
    y, z = np.asarray(y), np.asarray(z)
    return 0.104 * y ** 2 + 0.013 * (z - 2.17) ** 2 + 0.040 * np.maximum(2.04 - z, 0) ** 2 + depth


def face(y, z, depth=0):
    return xyz(location(y, z, depth), y, z)


def normal(y, z):
    return unit(xyz(-1, 0.208 * y, 0.026 * (z - 2.17) - 0.08 * np.maximum(2.04 - z, 0)))


def patch(mesh, shape, depth=0, texture=None, step=0.125):
    """Subdivide the silhouette before projecting it onto the compound cab surface."""
    low, base, high, top = shape.bounds
    y0, z0 = np.linspace(low, high, max(2, int(np.ceil((high - low) / step)) + 1)), np.linspace(
        base, top, max(2, int(np.ceil((top - base) / step)) + 1)
    )
    for a, b in zip(y0, y0[1:]):
        for c, d in zip(z0, z0[1:]):
            for piece in get_parts(shape.intersection(rect(a, c, b, d))):
                if piece.geom_type != "Polygon" or piece.area < 1e-11:
                    continue
                for tri in get_parts(constrained_delaunay_triangles(piece)):
                    coords = np.asarray(tri.exterior.coords)[:3]
                    y, z = coords.T
                    mesh.add(face(y, z, depth), normal(y, z), texture(y, z) if texture else None, [(0, 1, 2)])


def wrap(m):
    body = cross_section()
    # Sample both borders by normalized height so the radius closes into the shoulder.
    z = np.sort(np.unique(np.r_[OUTLINE[:, 1], NOSE_BASE + (ROOF_HEIGHT - NOSE_BASE)
                                * (body[:, 1] - 1) / (ROOF_HEIGHT - 1)]))
    side = OUTLINE[OUTLINE[:, 0] >= 0]
    sy, sz = side.T
    a = np.interp(z, sz, sy)
    along = (z - NOSE_BASE) / (ROOF_HEIGHT - NOSE_BASE)
    bz = 1 + (ROOF_HEIGHT - 1) * along
    right = body[body[:, 0] >= 0]
    end = np.interp(bz, right[:, 1], right[:, 0])
    for s in (-1, 1):
        front = face(s * a, z)
        back = xyz(CAB_JOIN, s * end, bz)
        blend = np.linspace(0, 1, 13)
        pts = []
        for t in blend:
            blend_yz = np.sin(t * np.pi / 2)
            row = front + (back - front) * np.array([t, blend_yz, blend_yz])
            pts.append(row)
        p = np.array(pts)
        target_normals = unit(s * np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0)))
        m["white"].add(p, target_normals, None, grid_idx(len(blend), len(z)))


def decal(m, key, y, z, w, h, depth=-0.009):
    points = [(y + w / 2, z - h / 2), (y - w / 2, z - h / 2),
              (y - w / 2, z + h / 2), (y + w / 2, z + h / 2)]
    Y, Z = np.array(points).T
    quad(m["decal"], face(Y, Z, depth), FRONT, uv(key))


def shell(m):
    outside, bezel, smile, opening = map(Polygon, (OUTLINE, GLASS, SMILE, POCKET))
    glass = Polygon(silhouette([
        (2.125, 1.046), (2.188, 1.103), (2.432, 1.164), (2.77, 1.174),
        (2.997, 1.121), (3.175, 1.047), (3.34, 0.877), (3.479, 0.555), (3.533, 0),
    ]))
    openings = [opening, bezel, smile]
    for s in (-1, 1):
        openings.extend((Polygon(head_ring(s, 0.090)), Polygon(marker_ring(s, 0.004))))
    patch(m["white"], outside.difference(union_all(openings)))
    patch(m["cabMask"], bezel.difference(glass), -0.002)
    upper = glass.intersection(rect(-2, 2.96, 2, 4))
    patch(m["windscreen"], glass.difference(upper))
    patch(m["signGlass"], upper)
    patch(m["smile"], smile.difference(bezel), -0.003,
          lambda y, z: np.c_[(1.022 - y) / 2.044, z * 0 + 0.5])
    wrap(m)
    sections = [(0, 1), (0.017, 0.986), (0.067, 0.957), (0.243, 0.942)]
    rings = [face(scale * POCKET[:, 0], 0.74 + (POCKET[:, 1] - 0.74) * scale, depth)
             for depth, scale in sections]
    for first, second in zip(rings, rings[1:]):
        join(m["recess"], second, first)
    patch(m["recess"], opening, 0.265)
    for s in (-1, 1):
        ys = np.linspace(0.795 * s, 1.177 * s, 23)
        zs = 0.972 - 0.041 * (np.abs(ys) - 0.795) / 0.382
        sweep(m["panel"], face(ys, zs, -0.002), 0.003, 6)
    coupler(m)
    controls(m)
    for y in (-0.532, 0.46):
        points = face([y, y + 0.12, y + 0.55], [2.047, 2.137, 2.294], -0.026)
        sweep(m["wiper"], points, 0.016, 6)
        sweep(m["wiper"], face([y + 0.34, y + 0.68], [2.235, 2.333], -0.030), 0.010, 5)
        q = face(y, 2.047, -0.011)
        cylinder(m["wiper"], q, q + [-0.025, 0, 0], 0.026, 8)
    patch(m["destination"], rect(-0.623, 3.055, 0.623, 3.264), 0.013,
          lambda y, z: np.c_[(0.623 - y) / 1.246, (3.264 - z) / 0.209])


def optic(mesh, center, axis, radius, dome):
    side = unit(np.cross((0, 0, 1), axis))
    up = np.cross(axis, side)
    theta = np.linspace(0, 2 * np.pi, 26)
    radial = np.cos(theta)[:, None] * side + np.sin(theta)[:, None] * up
    rho = np.linspace(0.001, 1, 7)[:, None, None]
    vertices = center + rho * radius * radial + (1 - rho ** 2) * dome * axis
    normals = unit(axis + 2 * (dome / radius) * rho * radial)
    mesh.add(vertices, normals, None, grid_idx(*vertices.shape[:2]))


def lamps(m, rear, number):
    for s in (-1, 1):
        rim, bore = head_ring(s, 0.090), head_ring(s, 0.083)
        lip, back = face(*bore.T, 0.007), face(*bore.T, 0.094)
        join(m["cabMask"], lip, face(*rim.T))
        join(m["recess"], back, lip)
        fill(m["recess"], back, FRONT)
        patch(m["cover"], Polygon(bore), 0.008)
        for u in (-0.037, 0.037):
            axis = np.array(FRONT)
            center = face(s * HEAD_Y + u, HEAD_Z, 0.066)
            optic(m["projectorBowl"], center - axis * 0.026, axis, 0.032, -0.009)
            optic(m["lensGlass"], center + axis * 0.006, axis, 0.029, 0.008)
            optic(m["head" if not rear else "inactiveHead"], center - axis * 0.014, axis, 0.019, 0.004)
        marker, lens = marker_ring(s, 0.004), marker_ring(s)
        join(m["cabMask"], face(*lens.T, 0.004), face(*marker.T))
        fill(m["tail" if rear else "tailLens"], face(*lens.T, 0.011), FRONT)
        for a in np.linspace(-0.065, 0.065, 9):
            angle = s * np.deg2rad(33)
            y, z = s * TAIL_Y + a * np.sin(angle), TAIL_Z + a * np.cos(angle)
            optic(m["tail" if rear else "tailDiode"], face(y, z, 0.008),
                  normal(y, z), 0.009, 0.002)
        fill(m["tailCover"], face(*lens.T, 0.003), FRONT)
    decal(m, "cab" + str(number), -0.784, 2.034, 0.363, 0.067)


def coupler(m):
    body, dark, trim = m["equipment"], m["recess"], m["cabTrim"]
    cylinder(dark, (0.116, 0, 0.845), (0.81, 0, 0.845), 0.142, 22)
    box(body, -0.245, 0.096, -0.189, 0.189, 0.729, 0.963)
    box(trim, -0.252, -0.24, -0.149, 0.149, 0.780, 0.899)
    box(dark, -0.259, -0.251, -0.095, 0.078, 0.802, 0.88)
    for y in (-0.118, 0.12):
        cylinder(m["steel"], (-0.265, y, 0.886), (-0.245, y, 0.886), 0.021, 10)
    box(trim, -0.134, 0.082, -0.169, 0.169, 0.563, 0.691)
    for y in (-0.13, 0.13):
        cushion(m["steel"], (-0.243, y, 0.838), (0.052, 0.112, 0.161), 0.018)
    for z in (0.794, 0.873):
        box(m["steel"], -0.271, -0.247, -0.066, 0.061, z - 0.008, z + 0.008)
    sweep(m["steel"], [(0.14, 0.68, 0.89), (0.10, 0.57, 0.89), (0.063, 0.55, 0.762),
                      (-0.014, 0.27, 0.753), (-0.042, 0.234, 0.803)], 0.016, 10)
    for s in (-1, 1):
        box(body, 0.07, 0.30, *sorted((0.39 * s, 0.61 * s)), 0.74, 0.92)
        cylinder(m["steel"], (0.245, s * 0.49, 0.64), (0.245, s * 0.49, 1.038), 0.052, 8)
        sweep(dark, [(0.04, 0.46 * s, 0.76), (-0.025, 0.39 * s, 0.59), (0.205, 0.32 * s, 0.46),
                     (0.36, 0.28 * s, 0.61), (0.43, 0.26 * s, 0.86)], 0.037, 8)


def controls(m):
    box(m["cab"], 0.282, 0.861, -1.216, 1.216, 1.142, 2.173)
    box(m["equipment"], 0.533, 0.88, -0.826, 0.413, 2.169, 2.22)
    for y in (-0.719, -0.272, 0.287):
        box(m["instrument"], 0.631, 0.779, y - 0.084, y + 0.084, 2.22, 2.243)
    cushion(m["cabTrim"], (1.215, -0.587, 1.66), (0.459, 0.484, 0.139), 0.045, steps=1)
    cushion(m["cabTrim"], (1.426, -0.587, 1.951), (0.105, 0.438, 0.61), 0.043, steps=1)
    cylinder(m["steel"], (1.22, -0.587, 1.135), (1.22, -0.587, 1.651), 0.068, 12)
    for a, b in ((1.135, 2.185), (2.826, 3.235)):
        box(m["linen"], 1.654, 1.705, -1.352, 1.352, a, b)
    for a, b in ((-1.352, -1.210), (-0.46, -0.366), (0.366, 0.46), (1.210, 1.352)):
        box(m["linen"], 1.654, 1.705, a, b, 2.185, 2.826)
    quad(m["cabBulkheadGlass"], [(1.697, y, z) for y, z in
         ((-1.21, 2.185), (1.21, 2.185), (1.21, 2.826), (-1.21, 2.826))], (1, 0, 0))
