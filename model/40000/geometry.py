"""Laview coordinates internally: x along the train, z up, -y to driver's left."""

from collections import defaultdict
import numpy as np
from build_laview import Mesh, grid_idx
from surfaces import unit, xyz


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
