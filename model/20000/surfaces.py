"""Body sections and small swept details. Coordinates in metres, z up, tip at x=0."""

import numpy as np
from build_laview import grid_idx


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-10)


def xyz(*coords):
    return np.stack(np.broadcast_arrays(*coords), axis=-1)


def sweep(mesh, path, radius, segments=8):
    """Parallel-transport tube used for wipers, hoses and handrails."""
    path = np.array(path, float)
    tangent = unit(np.gradient(path, axis=0))
    axes = []
    axis = np.eye(3)[np.argmin(np.abs(tangent[0]))]
    for t in tangent:
        axis = unit(axis - np.dot(axis, t) * t)
        axes.append(axis)
    theta = np.linspace(0, 2 * np.pi, segments + 1)[None, :, None]
    normals = (
        np.cos(theta) * np.array(axes)[:, None] + np.sin(theta) * np.cross(tangent, axes)[:, None]
    )
    mesh.add(path[:, None] + radius * normals, normals, None, grid_idx(len(path), segments + 1))


def cushion(mesh, center, size, radius, rake=0, steps=2):
    """Rounded box, optionally sheared back from the seat base."""
    half = np.array(size) / 2
    core = half - radius
    for axis in range(3):
        a, b = (axis + 1) % 3, (axis + 2) % 3

        def spans(i):
            edge = np.linspace(core[i], half[i], steps + 1)
            return np.r_[-edge[::-1], edge]

        u, v = np.meshgrid(spans(a), spans(b))
        for sign in (-1, 1):
            p = np.roll(xyz(sign * half[axis], u, v), axis, axis=-1)
            centers = np.clip(p, -core, core)
            n = unit(p - centers)
            p = centers + radius * n
            p[..., 0] += rake * p[..., 2]
            n[..., 2] -= rake * n[..., 0]
            mesh.add(center + p, n, None, grid_idx(*u.shape))


def instance(dst, src, offset, mirror=False, reverse=False):
    """Batch repeated details by material so individual seats cost no draw calls."""
    scale = np.array([-1 if reverse else 1, -1 if mirror else 1, 1])
    for name, mesh in src.items():
        if mesh.count:
            p, n, uv, i = mesh.arrays()
            dst[name].add(p * scale + offset, n * scale, uv, i)
