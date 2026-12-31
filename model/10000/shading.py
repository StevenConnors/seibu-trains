"""Short-range vertex occlusion adapted from the Laview Embree bake."""

import numpy as np
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene


def contacts(parts, ids):
    # Keep the broad reflective skins free of interpolated false shadows.
    shaded = {
        "moquette",
        "pillow",
        "porcelain",
        "cab",
        "equipment",
        "coupler",
        "steel",
        "tray",
        "dust",
        "dashboard",
        "roof",
        "cabTrim",
        "linen",
        "aluminium",
    }
    scene = EmbreeScene()
    baked = {}
    for key, mesh in parts.items():
        if not mesh.count or key in {"glass", "driver", "window", "shade", "windscreen", "cloth"}:
            continue
        points, normals, _, triangles = mesh.arrays()
        TriangleMesh(scene, points.astype("f"), triangles.astype("i"))
        if key in shaded:
            baked[ids[key]] = points.astype("f"), normals.astype("f")

    count = 36
    k = np.arange(count)
    z = 1 - 2 * (k + 0.5) / count
    angle = k * np.pi * (3 - np.sqrt(5))
    radius = np.sqrt(1 - z * z)
    directions = np.c_[radius * np.cos(angle), radius * np.sin(angle), z].astype("f")
    colors = {}
    for key, (p, n) in baked.items():
        origin = p + 0.004 * n
        blocked = np.zeros(len(p))
        for ray in directions:
            weights = np.maximum(0, (n * ray).sum(1))
            distance = scene.run(origin, np.tile(ray, (len(p), 1)), query="DISTANCE")
            blocked += weights * np.maximum(0, 1 - distance / 0.316)
        visibility = np.clip(1 - 3.17 * blocked / count, 0.26, 1)
        colors[key] = np.repeat(visibility[:, None], 3, axis=1).astype("f")
    return colors
