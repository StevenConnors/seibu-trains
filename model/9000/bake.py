"""Bake short-range contact occlusion into glTF vertex colours (linear)."""

import numpy as np
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene
from paint import GLAZING


def contacts(parts, ids):
    scene = EmbreeScene()
    geometry = {}
    exposed = {
        "silver",
        "stainless",
        "reflector",
        "bulb",
        "yellow",
        "seal",
        "windscreen",
        "cove",
        "lamp",
        "head",
        "tail",
        "lens",
        "white",
        "blue",
        "stripe",
        "decal",
        "destination",
        "numeral",
        "linen",
        "floor",
        "roof",
        "panel",
    }
    for name, mesh in parts.items():
        if not mesh.count or name in GLAZING:
            continue
        pts, normals, _, indices = mesh.arrays()
        TriangleMesh(scene, pts.astype("f"), indices.astype("i"))
        if name not in exposed:
            geometry[name] = pts.astype("f"), normals.astype("f")
    samples = 48
    k = np.arange(samples)
    h = 1 - 2 * (k + 0.5) / samples
    a = k * np.pi * (3 - np.sqrt(5))
    r = np.sqrt(1 - h * h)
    rays = np.c_[r * np.cos(a), r * np.sin(a), h].astype("f")
    tint = {}
    for name, (pts, normals) in geometry.items():
        if name in ("apron", "steel", "chrome", "coupler"):
            reach = 0.44
        elif name in ("seat", "priority"):
            reach = 0.54
        else:
            reach = 0.246
        origin = pts + 0.004 * normals
        blocked = np.zeros(len(pts))
        for ray in rays:
            weight = np.maximum(0, (normals * ray).sum(1))
            distance = scene.run(origin, np.tile(ray, (len(pts), 1)), query="DISTANCE")
            blocked += weight * np.maximum(0, 1 - distance / reach)
        visibility = np.clip(1 - 4.25 * blocked / samples, 0.13, 1)
        tint[ids[name]] = np.repeat(visibility[:, None], 3, axis=1).astype("f")
    return tint
