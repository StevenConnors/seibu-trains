"""Build yellow set 9102F. See README.md for dependencies."""

import argparse
from pathlib import Path
import subprocess
import tempfile
import numpy as np

from build_laview import GLB, box
from surfaces import unit
from geometry import fill, parts
from paint import BRUSHED, MOTTLED, materials
from bake import contacts
import front
import coach
import saloon
import equipment

ROOT = Path(__file__).resolve().parents[2]
CAB_LENGTH, BODY_LENGTH = coach.CAB_LENGTH, coach.BODY_LENGTH
LENGTH_OVER_COUPLERS, BOGIE_CENTERS = 20.0, 13.8
HERO_LIMIT = BODY_LENGTH / 2


def truncate(source, x_limit):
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
    coach.bulkhead(result, x_limit, 1)
    box(result["panel"], x_limit - 0.025, x_limit, -0.439, 0.439, 1.035, 3.047)
    y = np.linspace(-0.887, 0.887, 19)
    y = np.r_[y, 0.887, -0.887]
    z = np.r_[coach.cooler_top(y[:-2]), 3.585, 3.585]
    fill(result["aluminium"], np.column_stack((y * 0 + x_limit, y, z)), (1, 0, 0))
    return result


def body(number, lead, hero):
    m = parts()
    length = CAB_LENGTH if lead else BODY_LENGTH
    if lead:
        front.shell(m, number)
        front.controls(m)
        front.skirt(m)
        front.lamps(m, number == 4)
    else:
        coach.bulkhead(m, 0, -1)
        coach.gangway_door(m, 0, -1)
    coach.bulkhead(m, length, 1)
    coach.gangway_door(m, length, 1)
    coach.roof(m, length, lead)
    for s in (-1, 1):
        coach.sides(m, s, length, lead, number)
    saloon.interior(m, lead, length)
    equipment.underframe(m, length, lead)
    return truncate(m, HERO_LIMIT) if hero and not lead else m


def build(hero=False, quick=False):
    train = GLB()
    train.j["asset"]["generator"] = "Seibu 9102F / build.py"
    ids = materials(train)

    def make(name, m, bake=False):
        primitives = []
        for key, part in m.items():
            if not part.count:
                continue
            brushed = key in BRUSHED
            if key in ("silver", "panel"):
                # Very slight rolling and press distortion at the edges of the bays.
                part.n = [n.copy() for n in part.n]
                for p, n in zip(part.p, part.n):
                    lateral = np.abs(n[:, 1]) > 0.99
                    n[lateral, 0] += 0.007 * np.sin(7.45 * p[lateral, 0])
                    n[lateral, 2] += 0.012 * np.cos(6.33 * p[lateral, 2] + p[lateral, 0])
            if brushed:
                part.uv = [np.c_[np.where(np.abs(n[:, 0]) > 0.7, p[:, 1], p[:, 0]),
                                  p[:, 2] * 2.4] for p, n in zip(part.p, part.n)]
            if key == "seat":
                part.uv = [np.c_[p[:, 0] * 5.4, (p[:, 2] + p[:, 1]) * 5.4] for p in part.p]
            if key in MOTTLED:
                part.uv = [np.c_[p[:, 0] + 0.57 * p[:, 1], p[:, 2] + 0.21 * p[:, 1]] * 2.3 for p in part.p]
            primitives.append((part, ids[key], brushed or key in MOTTLED or key in ("decal", "destination", "seat")))
        tint = contacts(m, ids) if bake and not quick else None
        return train.mesh(name, primitives, tint)

    end_gap = LENGTH_OVER_COUPLERS - (CAB_LENGTH + BODY_LENGTH) / 2
    middle_gap = LENGTH_OVER_COUPLERS - BODY_LENGTH
    common = {}
    for label, fn, args in [
        ("Bogie", equipment.bogie, [0]),
        ("InterCarEnd", equipment.gangway, [end_gap]),
        ("InterCarMiddle", equipment.gangway, [middle_gap]),
        ("PT7116-B", equipment.single_arm, []),
    ]:
        m = parts()
        fn(m, *args)
        common[label] = make(label, m, True)
    cars = []
    start = 0
    for number in range(1, 3 if hero else 5):
        rear = number == 4
        lead = number in (1, 4)
        length = CAB_LENGTH if lead else BODY_LENGTH
        mesh = make("Cab" if lead else "Motor", body(number, lead, hero), True)
        children = []
        for x in ((length - BOGIE_CENTERS) / 2, (length + BOGIE_CENTERS) / 2):
            if hero and number == 2 and x > HERO_LIMIT:
                continue
            children.append(train.node("Truck", common["Bogie"], (x, 0, 0)))
        if number == 2:
            children.append(train.node("PT7116-B", common["PT7116-B"]))
        if number < (2 if hero else 4):
            children.append(
                train.node(
                    "Gangway" + str(number), common["InterCarMiddle" if number == 2 else "InterCarEnd"],
                    (length, 0, 0)
                )
            )
        x = start + length if rear else start
        cars.append(
            train.node(
                "Car" + str(number), mesh, (x, 0, 0), r=[0, 1, 0, 0] if rear else None, children=children
            )
        )
        start += length + (middle_gap if number == 2 else end_gap)
    train.node("Seibu9102F", None, children=cars, root=True)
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
        pack(train, ROOT / "public" / "models" / ("9000-hero.glb" if args.hero else "9000.glb"))
