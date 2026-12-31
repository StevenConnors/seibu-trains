"""Body sections and small swept details. Coordinates in metres, z up, tip at x=0."""

import numpy as np
from scipy.interpolate import CubicHermiteSpline
from build_laview import grid_idx


def section(samples):
    z, v, slope = np.array(samples).T
    return CubicHermiteSpline(z, v, slope)


BOTTOM, TOP = 0.95, 3.75
# Width stations and tangents. Keep a little crown on the broad window band.
width = section(
    [
        (0.95, 1.155, 7),
        (0.967, 1.225, 2.3),
        (1.02, 1.301, 0.91),
        (1.15, 1.368, 0.255),
        (1.44, 1.402, 0.061),
        (2.1, 1.42, 0),
        (2.85, 1.397, -0.065),
        (3.13, 1.368, -0.17),
        (3.34, 1.312, -0.41),
        (3.50, 1.206, -1.06),
        (3.63, 0.967, -3.0),
        (3.716, 0.545, -7.5),
        (3.742, 0.269, -16),
        (3.75, 0, -50),
    ]
)


# RailFile profile, with the central vertical arc of the screen held to R=1500.
def front(z):
    return 1.5 - np.sqrt(2.25 - (np.clip(z, 1.39, 3.37) - 2.14) ** 2)


def arc_slope(z):
    return (z - 2.14) / (1.5 - front(z))


chin = section(
    [
        (0.95, 0.742, -6),
        (1.012, 0.552, -1.95),
        (1.15, 0.349, -1.04),
        (1.39, front(1.39), arc_slope(1.39)),
    ]
)
crown = section(
    [
        (3.37, front(3.37), arc_slope(3.37)),
        (3.55, 0.961, 2.29),
        (3.692, 1.46, 5.5),
        (3.74, 1.88, 15),
        (3.75, 2.25, 55),
    ]
)


def tip(z):
    return np.where(z < 1.39, chin(z), np.where(z > 3.37, crown(z), front(z)))


def depth(z):
    return width(z) ** 2 / 1.47


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-10)


def xyz(*coords):
    return np.stack(np.broadcast_arrays(*coords), axis=-1)


def nose(theta, z):
    y = width(z) * np.sin(theta)
    # Lift the centre of the chin to clear the coupler, fading into the side.
    arch = np.maximum(0, 1 - (y / 1.03) ** 4) ** 2
    chin_rise = 0.204 * np.clip((1.5 - z) / 0.55, 0, 1) ** 2 * arch
    return xyz(tip(z) + depth(z) * (1 - np.cos(theta)), y, z + chin_rise)


def face(y, z, offset=0):
    """Location on the shell seen in front elevation. Positive offset is forward."""
    return nose(np.arcsin(y / width(z)), z) - [offset, 0, 0]


def side(x, z, sign, lead, inset=0):
    half = width(z)
    if lead:
        c = np.clip(1 - (x - tip(z)) / np.maximum(depth(z), 0.00001), 0, 1)
        half = half * np.sqrt(1 - c * c)
    return xyz(x, sign * (half - inset), z)


def patch(mesh, fn, u, v, sign=1, uv=None):
    """Parametric sheet with analytic-surface normals shared across patch boundaries."""
    e = 0.00001
    p = fn(u, v)
    du = fn(u + e, v) - fn(u - e, v)
    dv = fn(u, v + e) - fn(u, v - e)
    normals = sign * unit(np.cross(dv, du))
    mesh.add(p, normals, uv, grid_idx(*p.shape[:2]))


def strip(mesh, left, right, normal):
    p = np.stack([left, right], axis=1)
    mesh.add(p, np.broadcast_to(normal, p.shape), None, grid_idx(len(p), 2))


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
