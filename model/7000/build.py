"""Build Seibu 7102F and its lead-car homepage crop."""

import argparse
from pathlib import Path
import subprocess
import tempfile

import numpy as np

from bake import contacts
from build_laview import GLB
import coach
import equipment
import front
from geometry import GAP, HERO_CUT, LENGTH, PITCH, parts
from paint import NUMBERS, materials
import saloon
from surfaces import unit

ROOT = Path(__file__).resolve().parents[2]
BRUSHED = {"silver", "panel", "rib", "doorSteel"}
UV_MAPPED = BRUSHED | {"wrap", "decal", "destination", "seat", "wood"}


def truncate(source, limit):
    """Clip the second car and interpolate the normals and texture coordinates."""
    result = parts()
    for key, mesh in source.items():
        if not mesh.count:
            continue
        p, n, uv, idx = mesh.arrays()
        inside = p[:, 0] <= limit
        counts = inside[idx].sum(axis=1)
        kept = idx[counts == 3]
        if len(kept):
            used, mapping = np.unique(kept, return_inverse=True)
            result[key].add(p[used], n[used], uv[used], mapping.reshape(-1, 3))
        for tri in idx[(counts > 0) & (counts < 3)]:
            polygon = []
            for a, b in zip(tri, np.roll(tri, -1)):
                if inside[a]:
                    polygon.append(np.r_[p[a], n[a], uv[a]])
                if inside[a] != inside[b]:
                    weight = (limit - p[a, 0]) / (p[b, 0] - p[a, 0])
                    polygon.append(np.concatenate([arr[a] + weight * (arr[b] - arr[a]) for arr in (p, n, uv)]))
            cut = np.array(polygon)
            faces = [(0, k, k + 1) for k in range(1, len(cut) - 1)]
            result[key].add(cut[:, :3], unit(cut[:, 3:6]), cut[:, 6:], faces)
    coach.end_wall(result, limit, False, closed=True)
    return result


def body(number, hero, raised):
    m = parts()
    cab, rear = number in (1, 4), number == 4
    if cab:
        front.shell(m, number)
        front.controls(m)
        front.skirt(m, rear)
    coach.roof(m, LENGTH, cab, number in (2, 3, 4))
    for side in (-1, 1):
        coach.sides(m, side, LENGTH, cab, number)
    saloon.interior(m, cab, LENGTH, number)
    equipment.underframe(m, LENGTH, cab, number)
    if number in (2, 3) and not hero:
        equipment.pantograph(m, "B" if number == 2 else "D", raised)
    return truncate(m, HERO_CUT) if hero and number == 2 else m


def build(hero=False, quick=False, raised=False):
    train = GLB()
    train.j["asset"]["generator"] = "Seibu 7102F / procedural Laview pipeline"
    ids = materials(train)

    def make(name, m, occlude=False):
        primitives = []
        for key, mesh in m.items():
            if not mesh.count:
                continue
            if key in BRUSHED:
                mesh.uv = [np.c_[p[:, 0] + p[:, 1], p[:, 2] * 1.63 + 0.015 * p[:, 0]] for p in mesh.p]
            if key == "seat":
                mesh.uv = [np.c_[p[:, 0] * 2.0 + p[:, 1] * 0.30, (p[:, 2] + p[:, 1]) * 2.2] for p in mesh.p]
            if key == "wood":
                mesh.uv = [np.c_[p[:, 0] * 0.9 + p[:, 1] * 0.9, p[:, 2] * 0.65] for p in mesh.p]
            primitives.append((mesh, ids[key], key in UV_MAPPED))
        shade = contacts(m, ids) if occlude and not quick else None
        return train.mesh(name, primitives, shade)

    bogies = {}
    for motor, name in ((False, "TS-1005"), (True, "TS-1004")):
        m = parts()
        equipment.bogie(m, 0, motor)
        bogies[motor] = make(name, m, True)
    m = parts()
    equipment.gangway(m, GAP)
    gangway = make("Gangway", m)
    count, cars = (2 if hero else 4), []
    for number in range(1, count + 1):
        cab, rear = number in (1, 4), number == 4
        children = [train.node("Shell" + NUMBERS[number - 1], make(NUMBERS[number - 1], body(number, hero, raised), True))]
        if cab:
            for side, name in ((-1, "CabLampsLeft"), (1, "CabLampsRight")):
                lamp = parts()
                front.lamps(lamp, rear, side)
                children.append(train.node(name, make(name, lamp)))
        for x in (2.92, LENGTH - 2.92):
            if hero and number == 2 and x > HERO_CUT:
                continue
            children.append(train.node("Truck", bogies[not cab], (x, 0, 0)))
        if number < count:
            children.append(train.node("Gangway" + str(number), gangway, (LENGTH, 0, 0)))
        start = (number - 1) * PITCH + (LENGTH if rear else 0)
        cars.append(train.node("Car" + str(number), None, (start, 0, 0),
                               r=[0, 1, 0, 0] if rear else None, children=children))
    train.node("Seibu7000", None, children=cars, root=True)
    return train


def pack(train, output):
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        raw, webp, result = (Path(tmp) / file for file in ("raw.glb", "webp.glb", "packed.glb"))
        train.save(raw)
        subprocess.run(["gltf-transform", "webp", raw, webp, "--quality", "96"], check=True)
        subprocess.run(["gltf-transform", "meshopt", webp, result, "--quantize-position", "16",
                        "--quantize-normal", "12"], check=True)
        result.replace(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--hero", action="store_true")
    parser.add_argument("--quick", action="store_true", help="skip contact occlusion")
    parser.add_argument("--raw", type=Path, help="write an unpacked GLB to this path")
    parser.add_argument("--raised", action="store_true", help="raise the pantographs for a running preview; requires --raw")
    args = parser.parse_args()
    if args.raised and (not args.raw or args.hero):
        parser.error("--raised requires a full-formation --raw export")
    train = build(args.hero, args.quick, args.raised)
    if args.raw:
        train.save(args.raw)
    else:
        pack(train, ROOT / "public" / "models" / ("7000-hero.glb" if args.hero else "7000.glb"))


if __name__ == "__main__":
    main()
