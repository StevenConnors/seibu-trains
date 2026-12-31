"""Build Seibu Smile Train set 30101F."""

import argparse
from pathlib import Path
import subprocess
import tempfile
import numpy as np

from build_laview import GLB, box
from surfaces import unit
from geometry import parts, fill
from paint import materials
from bake import contacts
import front
import coach
import saloon
import equipment

ROOT = Path(__file__).resolve().parents[2]
BODY_LENGTH, GAP = coach.BODY, 0.5
HERO_CUT = BODY_LENGTH / 2
POWERED = {2, 3, 5, 8, 9}
PANTOGRAPH_CARS = {2, 5, 8}


def truncate(source, x_limit, cap=True):
    """Clip triangles and interpolate vertex attributes at the hero cut plane."""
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
                    f = (x_limit - p[a, 0]) / (p[b, 0] - p[a, 0])
                    polygon.append(np.concatenate([(1 - f) * arr[a] + f * arr[b] for arr in (p, n, uv)]))
            cut = np.array(polygon)
            faces = [(0, 1, 2), (0, 2, 3)] if len(cut) == 4 else [(0, 1, 2)]
            result[key].add(cut[:, :3], unit(cut[:, 3:6]), cut[:, 6:], faces)
    if cap:
        coach.endwall(result, x_limit, cap=True)
        fill(result["cooler"], coach.cooler_section(x_limit), (1, 0, 0))
    return result


def body(lead, accessible, powered, hero):
    m = parts()
    length = BODY_LENGTH
    if lead:
        front.shell(m)
    coach.roof(m, length, lead)
    for s in (-1, 1):
        coach.sides(m, s, length, lead)
    saloon.interior(m, lead, length, accessible)
    equipment.underframe(m, length, lead, powered)
    return truncate(m, HERO_CUT) if hero and not lead else m


def build(hero=False, quick=False):
    train = GLB()
    train.j["asset"]["generator"] = "Seibu 30101F / build.py"
    ids = materials(train)

    def make(name, m, bake=False):
        primitives = []
        for key, part in m.items():
            if not part.count:
                continue
            brushed = key in ("silver", "panel", "rib", "cooler")
            if brushed:
                part.uv = [np.c_[p[:, 0] + p[:, 1], p[:, 2] * 1.41 + 0.02 * p[:, 0]] for p in part.p]
            if key == "seat":
                part.uv = [np.c_[p[:, 0] * 5.4, (p[:, 2] + p[:, 1]) * 5.4] for p in part.p]
            floor = key in ("aisle", "floorSide")
            if floor:
                part.uv = [p[:, :2] * 4.5 for p in part.p]
            primitives.append((part, ids[key], brushed or floor or key in
                               ("decal", "destination", "seat", "smile", "sideGradient")))
        tint = contacts(m, ids) if bake and not quick else None
        return train.mesh(name, primitives, tint)

    # Instance bogies and roof equipment in car space.
    common = {}
    for label, fn, args in [
        ("Bogie", equipment.bogie, [0]),
        ("Bellows", equipment.gangway, [GAP]),
        ("PT7116-B", equipment.pantograph, []),
    ]:
        m = parts()
        fn(m, *args)
        common[label] = make(label, m, True)
    pool = {}
    cars = []
    for number in range(1, 3 if hero else 11):
        rear = number == 10
        lead = number in (1, 10)
        accessible = number if number in (2, 9) else None
        powered = number in POWERED
        key = "Cab" if lead else ("Accessible" + str(number) if accessible else ("Motor" if powered else "Trailer"))
        if key not in pool:
            pool[key] = make(key, body(lead, accessible, powered, hero), True)
        m = parts()
        coach.markings(m, number)
        if lead:
            front.lamps(m, rear, number)
        if hero and number == 2:
            m = truncate(m, HERO_CUT, False)
        children = [
            train.node("Shell" + str(number), pool[key]),
            train.node("Fittings" + str(number), make("Trim" + str(number), m)),
        ]
        for x in (2.85, 16.65):
            if hero and number == 2 and x > HERO_CUT:
                continue
            children.append(train.node("Truck", common["Bogie"], (x, 0, 0)))
        if number in PANTOGRAPH_CARS:
            children.append(train.node("Pantograph", common["PT7116-B"]))
        if number < (2 if hero else 10):
            children.append(
                train.node(
                    "Gangway" + str(number), common["Bellows"], (BODY_LENGTH, 0, 0)
                )
            )
        start = (BODY_LENGTH + GAP) * (number - 1)
        x = start + BODY_LENGTH if rear else start
        cars.append(
            train.node(
                "Car" + str(number), None, (x, 0, 0), r=[0, 1, 0, 0] if rear else None, children=children
            )
        )
    train.node("Seibu30000", None, children=cars, root=True)
    return train


def pack(train, output):
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        raw, webp, result = (Path(tmp) / name for name in ["coach.glb", "textures.glb", "packed.glb"])
        train.save(raw)
        subprocess.run(["gltf-transform", "webp", raw, webp, "--quality", "96"], check=True)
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
        result.replace(output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--hero", action="store_true")
    parser.add_argument("--quick", action="store_true", help="skip contact shading for previews")
    parser.add_argument("--raw", type=Path, help="write this uncompressed GLB instead")
    args = parser.parse_args()
    train = build(args.hero, args.quick)
    if args.raw:
        train.save(args.raw)
    else:
        pack(train, ROOT / "public" / "models" / ("30000-hero.glb" if args.hero else "30000.glb"))
