"""Laview coordinates internally: x along the train, z up, -y to driver's left."""

from collections import defaultdict
import numpy as np
from build_laview import Mesh, grid_idx
from surfaces import unit, xyz

HALF_WIDTH = 1.385
EAVE = 3.465
FLOOR = 1.170
LENGTH = 19.55
PITCH = 20.0
GAP = PITCH - LENGTH
HERO_CUT = LENGTH / 2
CORNER = 0.115


def parts():
    return defaultdict(Mesh)


def quad(mesh, points, normal, uv=None):
    mesh.add(points, np.broadcast_to(normal, (4, 3)), uv, [(0, 1, 2), (0, 2, 3)])


def plane_y(mesh, y, a, b, lo, hi, uv=None, inward=False):
    sign = np.sign(y) * (-1 if inward else 1)
    if uv is not None and sign > 0:
        uv = uv[[1, 0, 3, 2]]
    quad(mesh, [(a, y, lo), (b, y, lo), (b, y, hi), (a, y, hi)], (0, sign, 0), uv)


def loop(a, b, lo, hi, radius, steps=4):
    """Counterclockwise corner arcs, starting just below the lower left."""
    angles = np.linspace(0, np.pi / 2, steps + 1) + np.arange(2, 6)[:, None] * np.pi / 2
    dx = np.cos(angles)
    dz = np.sin(angles)
    r = np.broadcast_to(radius, (4,))[:, None]
    x = np.array([a, b, b, a])[:, None] + r * (dx + np.array([1, -1, -1, 1])[:, None])
    z = np.array([lo, lo, hi, hi])[:, None] + r * (dz + np.array([1, 1, -1, -1])[:, None])
    return np.column_stack((x.ravel(), z.ravel()))


def fill(mesh, ring, normal):
    count = len(ring)
    idx = [[0, i, i + 1] for i in range(1, count - 1)]
    mesh.add(ring, np.broadcast_to(normal, ring.shape), None, idx)


def join(mesh, first, second, normal=None):
    p = np.stack((first, second), axis=1)
    if normal is None:
        tangent = unit(np.roll(first, -1, axis=0) - first)
        normals = unit(np.cross(tangent, second - first))
        normal = unit(normals + np.roll(normals, 1, axis=0))[:, None, :]
    n = np.broadcast_to(normal, p.shape)
    idx = grid_idx(len(first) + 1, 2) % (2 * len(first))
    mesh.add(p, n, None, idx)


def wall(ring, y):
    return xyz(ring[:, 0], y, ring[:, 1])


def port(m, sign, cell, opening, outer="silver", inner="linen", door=False, pane="window"):
    """Actual through-hole. Recessed reveals with bright rolled edges and a rubber gasket."""
    a, b, lo, hi = cell
    u, v, bottom, top, r = opening
    side = 1.353 if door else HALF_WIDTH
    back = 1.302 if door else 1.280

    def ring(depth, margin):
        cut = loop(u - margin, v + margin, bottom - margin, top + margin, r + margin, 3)
        return wall(cut, sign * depth)

    def panel(key, y, face):
        # Map each outer corner onto the rectangular boundary around this window.
        outline = loop(a, b, lo, hi, 0, 3)
        strip = wall(outline, sign * y)
        rim = ring(y, 0.028)
        for i in range(4):
            j = i * 4
            k = (j + 4) % 16
            p = np.vstack((strip[j], rim[j : j + 4]))
            fill(m[key], p, (0, sign * face, 0))
            quad(m[key], [strip[j], rim[j + 3], rim[k], strip[k]], (0, sign * face, 0))

    panel(outer, side, 1)
    panel(inner, back, -1)
    path = [
        (side, 0.028),
        (side + 0.003, 0.020),
        (side - 0.014, 0.011),
        (side - 0.021, 0),
        (back + 0.011, 0),
        (back, 0.012),
        (back, 0.028),
    ]
    for (y0, w0), (y1, w1), key in zip(
        path, path[1:], ["silver", "chrome", "seal", "seal", "steel", inner]
    ):
        # On the negative-y side inward depth is +y. Flip winding on the opposite side.
        p, q = ring(y0, w0), ring(y1, w1)
        join(m[key], p[:: -int(sign)], q[:: -int(sign)])
    fill(m[pane], ring(side - 0.027, 0.002), (0, sign, 0))
