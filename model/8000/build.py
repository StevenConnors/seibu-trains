"""Build the 8103F web assets or raw Blender input."""

import argparse
from pathlib import Path
import subprocess
import tempfile

import numpy as np
from shapely import Polygon

from build_laview import GLB
import coach
import equipment
import front
from geometry import parts
from paint import TEXTURED, materials
import saloon
from skin import face_map, panel
from spec import FORMATION, GAP, LENGTH, PITCH
from surfaces import unit

ROOT = Path(__file__).resolve().parents[2]
HERO_CUT = LENGTH / 2


def truncate(source, x_limit):
    result = parts()
    for key, mesh in source.items():
        if not mesh.count:
            continue
        p, n, uv, idx = mesh.arrays()
        inside = p[:, 0] <= x_limit
        kept = inside[idx].sum(axis=1)
        retained = idx[kept == 3]
        if len(retained):
            used, mapping = np.unique(retained, return_inverse=True)
            result[key].add(p[used], n[used], uv[used], mapping.reshape(-1, 3))
        for tri in idx[(kept == 1) | (kept == 2)]:
            polygon = []
            for a, b in zip(tri, np.roll(tri, -1)):
                if inside[a]:
                    polygon.append(np.r_[p[a], n[a], uv[a]])
                if inside[a] != inside[b]:
                    t = (x_limit - p[a, 0]) / (p[b, 0] - p[a, 0])
                    polygon.append(np.concatenate([(1 - t) * arr[a] + t * arr[b] for arr in (p, n, uv)]))
            cut = np.unique(np.asarray(polygon), axis=0, return_index=True)[1]
            if len(cut) < 3:
                continue
            cut = np.asarray(polygon)[np.sort(cut)]
            faces = [(0, 1, 2), (0, 2, 3)] if len(cut) == 4 else [(0, 1, 2)]
            result[key].add(cut[:, :3], unit(cut[:, 3:6]), cut[:, 6:], faces)
    return result


def shell(cab, powered, clip):
    m = parts()
    if cab:
        front.shell(m)
    else:
        coach.car_end(m, 0, -1)
    coach.car_end(m, LENGTH, 1)
    coach.roof_skin(m, cab)
    coach.roof_equipment(m, powered)
    for s in (-1, 1):
        coach.side_body(m, s, cab)
    saloon.interior(m, cab)
    if clip:
        m = truncate(m, HERO_CUT)
        panel(m["white"], Polygon(coach.outline()), face_map(HERO_CUT), (1, 0, 0))
    return m


def build(hero=False):
    train = GLB()
    train.j["asset"]["generator"] = "Seibu 8103F / Laview procedural pipeline"
    ids = materials(train)

    def mesh(name, m):
        return train.mesh(name, [(part, ids[key], key in TEXTURED)
                                 for key, part in m.items() if part.count])

    def emit(name, fn, *args):
        m = parts()
        fn(m, *args)
        return mesh(name, m)

    bogie = emit("Bogie", equipment.bogie, 0)
    pantograph = emit("PT7113-B2", equipment.pantograph)
    gangway = emit("Bellows and jumpers", equipment.gangway, GAP)
    cars, shells, underframes = [], {}, {}
    for i, (number, kind) in enumerate(FORMATION[:2] if hero else FORMATION):
        rear = i == 5
        cab = i in (0, 5)
        powered = kind.startswith("VVVF")
        clip = hero and i == 1
        role = "Cab" if cab else "Motor" if powered else "Trailer"
        if role not in shells:
            shells[role] = mesh(role, shell(cab, powered, clip))
        if kind not in underframes:
            under = parts()
            equipment.underframe(under, kind, LENGTH)
            underframes[kind] = mesh(kind, truncate(under, HERO_CUT) if clip else under)
        trim = parts()
        coach.fittings(trim, number, cab)
        if cab:
            front.number(trim, number)
        children = [
            train.node("Shell" + number, shells[role]),
            train.node("Fittings" + number, mesh("Trim" + number, truncate(trim, HERO_CUT) if clip else trim)),
            train.node(kind, underframes[kind])
        ]
        for x in (2.87, LENGTH - 2.87):
            if not clip or x < HERO_CUT:
                children.append(train.node("Truck", bogie, (x, 0, 0)))
        if powered:
            children.append(train.node("Pantograph", pantograph))
        if cab:
            for y in front.BEZELS:
                children.append(train.node("Tail lamp" if rear else "Headlamp", emit("Lamp housing", front.lamp, y, rear)))
        if i < (1 if hero else 5):
            children.append(train.node("Gangway" + str(i + 1), gangway, (LENGTH, 0, 0)))
        cars.append(train.node("Car" + str(i + 1), None, (i * PITCH + (LENGTH if rear else 0), 0, 0),
                               r=[0, 1, 0, 0] if rear else None, children=children))
    train.node("Seibu8000", None, children=cars, root=True)
    return train


def pack(train, output, hero):
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        raw, webp, result = (Path(tmp) / name for name in ("raw.glb", "webp.glb", "packed.glb"))
        train.save(raw)
        subprocess.run(["gltf-transform", "webp", raw, webp, "--quality", "91" if hero else "95"], check=True)
        subprocess.run(["gltf-transform", "meshopt", webp, result, "--quantize-position", "16",
                        "--quantize-normal", "12"], check=True)
        result.replace(output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--hero", action="store_true")
    parser.add_argument("--raw", type=Path, help="write an uncompressed GLB instead")
    opts = parser.parse_args()
    model = build(opts.hero)
    if opts.raw:
        model.save(opts.raw)
    else:
        output = ROOT / "public" / "models" / ("8000-hero.glb" if opts.hero else "8000.glb")
        pack(model, output, opts.hero)
