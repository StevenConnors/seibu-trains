"""Run from the Laview checkout with its Python dependencies and gltf-transform 4.2 on PATH.
python model/101/build.py [--hero] [--raw file.glb]
"""

from collections import defaultdict
from pathlib import Path
import argparse
import subprocess
import tempfile
import numpy as np
from parts import (
    Mesh,
    GLB,
    materials,
    project_grain,
    xyz,
    unit,
    strip,
    cylinder,
    sweep,
    block,
    CAB,
    MOTOR,
    GAP,
    WIDTH,
)
import gear
from running import running
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene
from parts import GLASS
import nose
import coach101

ROOT = Path(__file__).resolve().parents[2]


def roof(m, lead, end, cut):
    start = 0.594 if lead else 0
    y = np.r_[
        np.linspace(-WIDTH, -nose.FLAT, 7)[:-1],
        np.linspace(-nose.FLAT, nose.FLAT, 61),
        np.linspace(nose.FLAT, WIDTH, 7)[1:],
    ]
    z = nose.crown(y) - 0.027 * np.clip((np.abs(y) - nose.FLAT) / 0.12, 0, 1) ** 3
    n = unit(xyz(0, -np.gradient(z), np.gradient(y)))
    stops = [start, start + 0.062, end - 0.042, end]
    for a, b, key in zip(stops, stops[1:], ["butter", "roof", "butter"]):
        strip(m[key], xyz(a, y, z), xyz(b, y, z), n[:, None, :])
    for s in (-1, 1):
        block(m["butter"], ((start + end) / 2, s * (WIDTH - 0.019), 3.363), (end - start, 0.038, 0.063))
    for x, s in ((start, -1), (end, 1)):
        if x == start and lead:
            continue
        strip(m["butter"], xyz(x, y, z), xyz(x, y, 3.345), [s, 0, 0])
    if lead:
        x = 1.411
        cylinder(m["roofBox"], (x, 0, 3.626), (x, 0, 3.686), 0.159, 20)
        cylinder(m["steel"], (x, 0, 3.686), (x, 0, 3.751), 0.107, 18)
        cylinder(m["aerial"], (x, 0, 3.75), (x, 0, 3.968), 0.051, 12)
        cylinder(m["aerial"], (x, 0, 3.947), (x + 0.134, 0, 3.947), 0.031, 10)
        for x in (5.27, 13.94):
            for s in (-1, 1):
                sweep(
                    m["roofBox"],
                    [
                        (x, s * y, z)
                        for y, z in ((0.43, 3.612), (0.416, 3.675), (0.262, 3.696), (0.246, 3.637))
                    ],
                    0.015,
                )
    # Central package air conditioner, mesh intakes and narrow catwalks.
    a, b = 7.925, min(end - 0.02, 11.642)
    for x in (1.005, end - 0.397):
        if cut and x > end - 1:
            continue
        for s in (-1, 1):
            sweep(
                m["alloy"],
                [
                    (x, s * y, z)
                    for y, z in ((0.84, 3.56), (0.84, 3.638), (0.644, 3.662), (0.644, 3.59))
                ],
                0.014,
                7,
            )
    yy = np.linspace(-0.972, 0.972, 23)
    zz = 4.065 - 0.113 * (yy / 0.972) ** 2
    normals = unit(xyz(0, -np.gradient(zz), np.gradient(yy)))
    strip(m["roofBox"], xyz(a, yy, zz), xyz(b, yy, zz), normals[:, None, :])
    for x, s in [(a, -1), (b, 1)]:
        strip(m["roofBox"], xyz(x, yy, zz), xyz(x, yy, 3.53), [s, 0, 0])
    for s in (-1, 1):
        block(m["roofBox"], ((a + b) / 2, s * 0.95, 3.744), (b - a, 0.047, 0.414))
        start = 7.392
        stop = min(end - 0.02, 12.175)
        block(m["alloy"], ((start + stop) / 2, s * 1.099, 3.638), (stop - start, 0.239, 0.033))
        for x in np.arange(start + 0.042, stop, 0.36):
            block(m["steel"], (x, s * 1.109, 3.544), (0.03, 0.144, 0.166))
        for x in (8.455, 11.112):
            if x > b:
                continue
            block(m["cabTrim"], (x, s * 0.98, 3.813), (0.816, 0.017, 0.172))
            for h in np.arange(3.744, 3.9, 0.024):
                block(m["roofBox"], (x, s * 0.992, h), (0.82, 0.018, 0.011))
            for step in (-0.27, 0, 0.27):
                block(m["roofBox"], (x + step, s * 0.995, 3.81), (0.014, 0.013, 0.16))
        for x in (8.041, 8.988, 10.579, 11.526):
            if x + 0.079 < b:
                cylinder(m["roofBox"], (x, s * 0.95, 3.65), (x, s * 0.95, 3.944), 0.079, 12)
                block(m["steel"], (x, s * 0.996, 3.68), (0.119, 0.08, 0.05))
    for x in [8.617] if cut else [8.617, 10.95]:
        cylinder(m["cabTrim"], (x, 0, 4.038), (x, 0, 4.066), 0.395, 36)
        for radius in np.arange(0.067, 0.4, 0.049):
            t = np.linspace(0, 2 * np.pi, 27)
            sweep(m["roofBox"], xyz(x + radius * np.sin(t), radius * np.cos(t), 4.074), 0.012, 5)
        for angle in np.arange(4) * np.pi / 4:
            v = 0.397 * np.array([np.cos(angle), np.sin(angle), 0])
            p = np.array([x, 0, 4.08])
            cylinder(m["steel"], p - v, p + v, 0.012, 6)


def car(number, cut):
    m = defaultdict(Mesh)
    lead = number in (1, 4)
    end = 10.61 if cut else CAB if lead else MOTOR
    doors = [(3.356 if lead else 3.3023) + 6.45 * i for i in range(2 if cut else 3)]
    if lead:
        nose.cab(m, number == 1)
    else:
        coach101.bulkhead(m, 0, -1)
    coach101.bulkhead(m, end, 1, cut)
    for sign in (-1, 1):
        coach101.wall_side(m, sign, number, doors, end)
    coach101.saloon(m, doors, lead, end)
    roof(m, lead, end, cut)
    running(m, number, end, cut)
    project_grain(m)
    return m


def contacts(parts, ids):
    """Short-range vertex shading from Laview's occlusion.py, limited to small parts."""
    scene = EmbreeScene()
    for key, mesh in parts.items():
        if mesh.count and key not in GLASS:
            p, _, _, i = mesh.arrays()
            TriangleMesh(scene, p.astype("f"), i.astype("i"))
    k = np.arange(24)
    h = 1 - 2 * (k + 0.5) / len(k)
    angle = k * np.pi * (3 - np.sqrt(5))
    radius = np.sqrt(1 - h * h)
    rays = xyz(radius * np.cos(angle), radius * np.sin(angle), h).astype("f")
    colors = {}
    for key in (
        "truck",
        "equipment",
        "grime",
        "inverter",
        "roofBox",
        "bench",
        "priority",
        "skirt",
        "green",
    ):
        mesh = parts.get(key)
        if mesh is None:
            continue
        p, n, _, _ = mesh.arrays()
        p = (p + 0.004 * n).astype("f")
        blocked = np.zeros(len(p))
        for ray in rays:
            weight = np.maximum(0, (n * ray).sum(axis=1))
            distance = scene.run(p, np.tile(ray, (len(p), 1)), query="DISTANCE")
            blocked += weight * np.maximum(0, 1 - distance / 0.209)
        visibility = np.clip(1 - 2.48 * blocked / len(rays), 0.39, 1)
        colors[ids[key]] = np.repeat(visibility[:, None], 3, axis=1).astype("f")
    return colors


def build(hero):
    g = GLB()
    g.j["asset"]["generator"] = "Seibu 1249F · model/101/build.py"
    ids = materials(g)

    def mesh(name, parts):
        prims = []
        for k, v in parts.items():
            if v.count:
                pbr = g.j["materials"][ids[k]]["pbrMetallicRoughness"]
                prims.append((v, ids[k], "baseColorTexture" in pbr))
        colors = contacts(parts, ids) if name.startswith("Coach") else None
        return g.mesh(name, prims, colors)

    gap = defaultdict(Mesh)
    gear.gangway(gap, GAP)
    gangway = mesh("Bellows", gap)
    x = 0
    children = []
    for number in range(1, 3 if hero else 5):
        parts = car(number, hero and number == 2)
        body = mesh(f"Coach{number}", parts)
        rear = number == 4
        children.append(
            g.node(
                f"Car{number}", body, (x + CAB if rear else x, 0, 0), r=[0, 1, 0, 0] if rear else None
            )
        )
        x += CAB if number in (1, 4) else MOTOR
        if not rear and not (hero and number == 2):
            children.append(g.node(f"Gangway{number}", gangway, (x, 0, 0)))
            x += GAP
    g.node("Seibu1249F", None, children=children, root=True)
    return g


def pack(g, out):
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        raw, webp, final = [Path(tmp) / name for name in ("101.glb", "textures.glb", "packed.glb")]
        g.save(raw)
        subprocess.run(["gltf-transform", "webp", raw, webp, "--quality", "96"], check=True)
        subprocess.run(
            [
                "gltf-transform",
                "meshopt",
                webp,
                final,
                "--quantize-position",
                "16",
                "--quantize-normal",
                "12",
            ],
            check=True,
        )
        final.replace(out)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", type=Path)
    parser.add_argument("--hero", action="store_true")
    args = parser.parse_args()
    train = build(args.hero)
    if args.raw:
        train.save(args.raw)
    else:
        pack(train, ROOT / "web" / ("101-hero.glb" if args.hero else "101.glb"))
