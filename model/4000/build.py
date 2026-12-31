"""Generate both Seibu 4000s with the Laview coordinate and GLB conventions."""

import argparse
import subprocess
import sys
import tempfile
from collections import defaultdict
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(1, str(HERE.parent))
import art
from build_laview import GLB, Mesh
from equipment import cooler_profile, fit, templates
from face import cab
from finishes import FINISHES, GLAZING
from interiors import furnish
from panels import LENGTH, WIDTH, crown, flank, roof_skin, solid
from surfaces import unit


def materials(g, dining):
    finishes = dict(FINISHES)
    finishes.update(
        {
            "ivory": ((0.881, 0.91, 0.965), 0.266, 0.18),
            "blind": ((0.49, 0.36, 0.22), 0.74, 0.018),
            "film": ((0.216, 0.489, 0.707), 0.415, 0.128),
            "windscreen": ((0.013, 0.035, 0.042), 0.053, 0.505),
            "window": ((0.013, 0.033, 0.041), 0.073, 0.562),
            "champagne": ((0.875, 0.815, 0.715), 0.346, 0.56),
            "apron": ((0.136, 0.176, 0.238), 0.401, 0.52),
            "steel": ((0.235, 0.244, 0.244), 0.344, 0.72),
            "grip": ((0.492, 0.49, 0.484), 0.269, 0.803),
            "brushed": ((0.552, 0.559, 0.574), 0.333, 0.71),
            "brass": ((0.576, 0.424, 0.258), 0.314, 0.57),
            "equipment": ((0.043, 0.046, 0.047), 0.621, 0.363),
            "cast": ((0.071, 0.066, 0.061), 0.63, 0.258),
            "warning": ((0.715, 0.053, 0.033), 0.496, 0),
            "roofFelt": ((0.136, 0.131, 0.12), 0.797, 0.084),
            "console": ((0.092, 0.19, 0.164), 0.608, 0.06),
            "wall": ((0.229, 0.112, 0.069) if dining else (0.831, 0.775, 0.658), 0.715, 0.014),
            "wood": ((0.168, 0.084, 0.043), 0.453, 0.034),
            "oak": ((0.636, 0.423, 0.212), 0.478, 0.032),
            "washi": ((0.576, 0.356, 0.18), 0.823, 0),
            "navy": ((0.035, 0.033, 0.076), 0.94, 0),
            "cocoa": ((0.183, 0.078, 0.057), 0.93, 0),
            "moquette": ((0.039, 0.101, 0.286), 0.954, 0),
            "iron": ((0.021, 0.026, 0.029), 0.478, 0.661),
            "table": ((0.279, 0.166, 0.099), 0.387, 0.049),
            "floor": ((0.66, 0.58, 0.47) if dining else (0.241, 0.167, 0.134), 0.801, 0.01),
            "markerGlass": ((0.087, 0.042, 0.021), 0.199, 0.389),
        }
    )
    ids = {}
    for key, params in finishes.items():
        ids[key] = g.material(key, *params)
        mat = g.j["materials"][-1]
        if dining and key in ("washi", "floor"):
            image = art.paper() if key == "washi" else art.carpet()
            ref = {"index": g.image(image, "PNG")}
            g.j["textures"][ref["index"]]["sampler"] = 1
            mat["pbrMetallicRoughness"]["baseColorTexture"] = ref
            if key == "washi":
                mat["emissiveTexture"] = ref
        if key in GLAZING:
            mat["pbrMetallicRoughness"]["baseColorFactor"][3] = dict(GLAZING, windscreen=0.74, window=0.602)[
                key
            ]
            mat.update(alphaMode="BLEND", doubleSided=True)
        if key in ("apron", "champagne", "wall", "seal", "washi", "cabTrim", "roofFelt", "cove"):
            mat["doubleSided"] = True
        glow = {
            "head": [1, 0.76, 0.48],
            "tail": [0.86, 0.0007, 0.002],
            "cove": [1, 0.614, 0.248] if dining else [0.867, 0.919, 1],
            "washi": [1, 0.527, 0.126],
            "oak": [0.133, 0.068, 0.016],
            "moquette": [0.009, 0.021, 0.047],
            "console": [0.022, 0.035, 0.033],
            "brushed": [0.031, 0.034, 0.036],
            "grip": [0.049, 0.053, 0.057],
            "table": [0.047, 0.022, 0.006],
            "linen": [0.09, 0.067, 0.039],
            "wood": [0.075, 0.034, 0.008],
            "wall": [0.084, 0.046, 0.012] if dining else [0.041, 0.031, 0.016],
        }
        if key in glow:
            mat["emissiveFactor"] = glow[key]
    for name, image in art.labels(dining):
        ids[name] = texture(g, name, image)
    return ids


def texture(g, name, image, paint=False):
    idx = g.material(name, rough=0.254 if paint else 0.415, metal=0.136 if paint else 0.024)
    mat = g.j["materials"][idx]
    ref = {"index": g.image(image, "PNG")}
    mat["pbrMetallicRoughness"]["baseColorTexture"] = ref
    if image.mode == "RGBA":
        mat.update(alphaMode="MASK", alphaCutoff=0.43)
    if name in ("display", "destination", "sideSign"):
        mat.update(
            emissiveTexture=ref,
            emissiveFactor=[0.84, 0.884, 0.921] if name == "display" else [0.28, 0.31, 0.326],
        )
    return idx


def truncate(parts, x):
    """Clip triangles at the hero cut plane, interpolating position, normal and UV."""
    clipped = defaultdict(Mesh)
    for name, mesh in parts.items():
        p, n, uv, indices = mesh.arrays()
        data = np.c_[p, n, uv]
        mask = p[indices, 0] <= x
        faces = indices[mask.all(axis=1)]
        if len(faces):
            used, rows = np.unique(faces.reshape(-1), return_inverse=True)
            clipped[name].add(p[used], n[used], uv[used], rows.reshape(-1, 3))
        for tri in data[indices[mask.any(axis=1) & ~mask.all(axis=1)]]:
            out = []
            for start, end in zip(tri, np.roll(tri, -1, axis=0)):
                if start[0] <= x:
                    out.append(start)
                if (end[0] <= x) != (start[0] <= x):
                    out.append(start + (end - start) * (x - start[0]) / (end[0] - start[0]))
            verts = np.array(out)
            clipped[name].add(
                verts[:, :3],
                unit(verts[:, 3:6]),
                verts[:, 6:],
                [[0, i, i + 1] for i in range(1, len(out) - 1)],
            )
    solid(clipped, "cabTrim", x - 0.006, 0, 2.157, 0.011, 2.798, 2.351)
    y = np.linspace(-WIDTH, WIDTH, 65)
    edge = np.stack((np.full_like(y, x), y, crown(y)), 1)
    points = np.vstack(([x, 0, 3.327], edge))
    i = np.arange(1, len(y))
    clipped["cabTrim"].add(points, np.tile([1, 0, 0], (len(points), 1)), None, np.c_[i * 0, i, i + 1])
    cy, cz = cooler_profile()
    cap = np.vstack(([x, 0, 3.61], np.column_stack((np.full_like(cy, x), cy, cz))))
    i = np.arange(1, len(cy))
    clipped["roof"].add(cap, np.tile([1, 0, 0], (len(cap), 1)), None, np.c_[i * 0, i + 1, i])
    return clipped


def bake(parts, ids):
    """Contact occlusion adapted from Laview's occlusion.contacts."""
    from embreex.mesh_construction import TriangleMesh
    from embreex.rtcore_scene import EmbreeScene

    scene = EmbreeScene()
    geometry = {}
    for name, mesh in parts.items():
        if name in GLAZING:
            continue
        p, n, _, i = mesh.arrays()
        TriangleMesh(scene, p.astype("f"), i.astype("i"))
        if name not in (
            "side",
            "nose",
            "head",
            "tail",
            "display",
            "destination",
            "sideSign",
            "cove",
            "medallion",
            "serial",
            "wordmark",
            "crest",
            "seibu",
            "seal",
            "wall",
            "roofFelt",
        ):
            geometry[name] = p.astype("f"), n.astype("f")
    samples = 32
    t = np.arange(samples)
    h = 1 - 2 * (t + 0.5) / samples
    a = t * np.pi * (3 - np.sqrt(5))
    r = np.sqrt(1 - h * h)
    rays = np.c_[r * np.cos(a), r * np.sin(a), h].astype("f")
    colors = {}
    for name, (p, n) in geometry.items():
        origin = p + 0.004 * n
        blocked = np.zeros(len(p))
        reach = 0.398 if name in ("equipment", "cast", "under", "coupler") else 0.226
        for ray in rays:
            weight = np.maximum(0, (n * ray).sum(1))
            dist = scene.run(origin, np.tile(ray, (len(p), 1)), query="DISTANCE")
            blocked += weight * np.maximum(0, 1 - dist / reach)
        visibility = np.clip(1 - 4.25 * blocked / samples, 0.22, 1)
        colors[ids[name]] = np.repeat(visibility[:, None], 3, axis=1).astype("f")
    return colors


def build(dining, hero, ao):
    g = GLB()
    if dining:
        g.j["samplers"].append(dict(g.j["samplers"][0], wrapS=10497, wrapT=10497))
    title = "52 Seats of Happiness" if dining else "Seibu 4000"
    g.j["asset"]["generator"] = "Seibu 4000 / Laview procedural pipeline"
    ids = materials(g, dining)
    kids = []
    gear = templates()
    for car in range(1, 3 if hero else 5):
        number = [4007, 4107, 4108, 4008][car - 1] + 2 * int(dining)
        print(title, number, flush=True)
        lead = car in (1, 4)
        m = defaultdict(Mesh)
        roof_skin(m, lead)
        if lead:
            cab(m, car, dining)
        for s in (-1, 1):
            flank(m, car, s, dining)
        fit(m, car, dining, gear)
        furnish(m, car, dining)
        half_car = hero and car == 2
        if half_car:
            m = truncate(m, 10.585)
        if dining:
            floor = m["floor"]
            floor.uv = [p[:, :2] / 3.2 for p in floor.p]
        for nose in [True, False] if lead else [False]:
            name = "nose" if nose else "side"
            if name not in ids or dining:
                image = art.paint(car, dining, nose)
                if dining and half_car:
                    # Trim away the unused portion of the summer car's wrap.
                    cut = round(image.width * 10.61 / LENGTH)
                    for uv in m["side"].uv:
                        uv[:, 0] *= image.width / cut
                    image = image.crop((0, 0, cut, image.height))
                ids[name] = texture(g, name + str(car), image, True)
        if "serial" in m:
            ids["serial"] = texture(g, "serial" + str(car), art.number_plate(number, dining))
        primitives = []
        for name, mesh in m.items():
            pbr = g.j["materials"][ids[name]]["pbrMetallicRoughness"]
            primitives.append((mesh, ids[name], "baseColorTexture" in pbr))
        colors = bake(m, ids) if ao else None
        mesh = g.mesh(f"Coach{number}", primitives, colors)
        rear = car == 4
        body = g.node(f"Body{number}", mesh)
        kids.append(
            g.node(
                f"Car{car}",
                None,
                ((car - 1) * 20 + (LENGTH if rear else 0), 0, 0),
                [0, 1, 0, 0] if rear else None,
                children=[body],
            )
        )
    g.node(title, None, children=kids, root=True)
    return g


def pack(g, out):
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        raw, webp, result = [Path(tmp) / name for name in ("raw.glb", "webp.glb", "result.glb")]
        g.save(raw)
        subprocess.run(
            ["gltf-transform", "webp", raw, webp, "--quality", "89" if "hero" in out.stem else "94"],
            check=True,
        )
        subprocess.run(
            [
                "gltf-transform",
                "meshopt",
                webp,
                result,
                "--quantize-position",
                "16",
                "--quantize-normal",
                "12",
            ],
            check=True,
        )
        result.replace(out)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dining", action="store_true")
    parser.add_argument("--hero", action="store_true")
    parser.add_argument("--raw", type=Path)
    parser.add_argument("--quick", action="store_true", help="Skip AO for drafts")
    parser.add_argument("--out", type=Path, default=HERE.parents[1] / "web")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    name = "4000" + ("-52seki" if args.dining else "") + ("-hero" if args.hero else "") + ".glb"
    g = build(args.dining, args.hero, not args.quick)
    if args.raw:
        g.save(args.raw)
    else:
        pack(g, args.out / name)
