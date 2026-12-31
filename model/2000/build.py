"""Build the eight-car Seibu New 2000 set 2093F and its homepage cutaway."""

import argparse
from pathlib import Path
import subprocess
import sys
import tempfile
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent / "laview_common"))
from build_laview import GLB, box
from surfaces import unit
from geometry import parts, fill
from paint import BRUSHED, FABRIC, FLOORING, NUMBERS, materials
from bake import contacts
import front
import coach
import saloon
import equipment

CAB_LENGTH, BODY_LENGTH = 19.5585, 19.505
PITCH = 20.0
HERO_CUT = BODY_LENGTH / 2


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
            if len(cut) >= 3:
                result[key].add(cut[:, :3], unit(cut[:, 3:6]), cut[:, 6:], faces)
    if cap:
        box(result["yellow"], x_limit - 0.025, x_limit + 0.0001, -1.399, 1.399, 1.006, coach.SHOULDER)
        arc = coach.crown()
        fill(result["roof"], np.column_stack((np.full(len(arc), x_limit), arc)), (1, 0, 0))
        fill(result["roofBox"], np.column_stack((np.full(len(coach.AC_SECTION), x_limit), coach.AC_SECTION)),
             (1, 0, 0))
    return result


def body(lead, hero):
    m = parts()
    length = CAB_LENGTH if lead else BODY_LENGTH
    if lead:
        front.shell(m)
        front.controls(m)
        front.skirt(m)
    coach.roof(m, length, lead)
    for s in (-1, 1):
        coach.sides(m, s, length, lead)
    saloon.interior(m, lead, length)
    equipment.underframe(m, length, lead)
    return truncate(m, HERO_CUT) if hero and not lead else m


def build(hero=False, quick=False, folded=False):
    train = GLB()
    train.j["asset"]["generator"] = "Seibu New 2000 · 2093F / Laview procedural pipeline"
    ids = materials(train)

    def make(name, m, bake=False):
        primitives = []
        for key, part in m.items():
            if not part.count:
                continue
            if key in BRUSHED:
                part.uv = [np.c_[p[:, 0] * 2.8, p[:, 2] * 0.8] for p in part.p]
            elif key in FABRIC:
                part.uv = [np.c_[p[:, 0] * 3.4, (p[:, 1] + p[:, 2]) * 3.4] for p in part.p]
            elif key in FLOORING:
                part.uv = [p[:, :2] * 2.6 for p in part.p]
            primitives.append((part, ids[key], key in BRUSHED | FABRIC | FLOORING | {"decal", "destination", "display"}))
        tint = contacts(m, ids) if bake and not quick else None
        return train.mesh(name, primitives, tint)

    common = {}
    motor_gap = PITCH - BODY_LENGTH
    cab_gap = PITCH - (CAB_LENGTH + BODY_LENGTH) / 2
    for label, fn, args in [
        ("FS072", equipment.bogie, [False]),
        ("FS372A", equipment.bogie, [True]),
        ("CabBellows", equipment.gangway, [cab_gap]),
        ("Bellows", equipment.gangway, [motor_gap]),
        ("PT7116", equipment.pantograph, [folded]),
    ]:
        if hero and label == "Bellows":
            continue
        m = parts()
        fn(m, *args)
        common[label] = make(label, m, True)
    pool = {}
    cars = []
    for number, serial in enumerate(NUMBERS[:2] if hero else NUMBERS, 1):
        rear = number == 8
        lead = number in (1, 8)
        length = CAB_LENGTH if lead else BODY_LENGTH
        key = "Cab" if lead else "Motor"
        if key not in pool:
            pool[key] = make(key, body(lead, hero), True)
        m = parts()
        coach.markings(m, serial, lead)
        if lead:
            front.lamps(m, rear)
        if rear:
            equipment.receiver(m)
        if hero and number == 2:
            m = truncate(m, HERO_CUT, False)
        children = [
            train.node(f"Shell{serial}", pool[key]),
            train.node(f"Fittings{serial}", make(f"Trim{serial}", m)),
        ]
        for x in ((length - 13.8) / 2, (length + 13.8) / 2):
            if hero and number == 2 and x > HERO_CUT:
                continue
            truck = "FS072" if lead else "FS372A"
            children.append(train.node(truck, common[truck], (x, 0, 0)))
        if number in (2, 4, 6):
            children.append(train.node("Pantograph", common["PT7116"], (3.29, 0, 0)))
        if number < (2 if hero else 8):
            children.append(
                train.node(
                    "Gangway" + str(number), common["CabBellows" if number in (1, 7) else "Bellows"],
                    (length, 0, 0)
                )
            )
        start = PITCH * (number - 1) + (CAB_LENGTH - length) / 2
        x = start + length if rear else start
        cars.append(
            train.node(
                "Car" + str(number), None, (x, 0, 0), r=[0, 1, 0, 0] if rear else None, children=children
            )
        )
    train.node("Seibu New 2000 · 2093F", None, children=cars, root=True)
    return train


def pack(train, output):
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        raw, webp, result = (Path(tmp) / name for name in ["coach.glb", "textures.glb", "packed.glb"])
        train.save(raw)
        subprocess.run(["gltf-transform", "webp", raw, webp, "--quality", "94"], check=True)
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
    parser.add_argument("--folded", action="store_true", help="lower the pantographs to 4.214 m")
    parser.add_argument("--raw", type=Path, help="also write this uncompressed GLB, for Blender")
    parser.add_argument("--raw-only", action="store_true")
    args = parser.parse_args()
    if args.raw_only and not args.raw:
        parser.error("--raw-only requires --raw")
    train = build(args.hero, args.quick, args.folded)
    if args.raw:
        train.save(args.raw)
    if not args.raw_only:
        pack(train, ROOT / "public" / "models" / ("2000-hero.glb" if args.hero else "2000.glb"))
