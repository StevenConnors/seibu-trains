"""Build Seibu 20101F. See README.md for dependencies."""

import argparse
from pathlib import Path
import subprocess
import tempfile
import numpy as np

from build_laview import GLB, box
from surfaces import unit
from geometry import parts, fill
from paint import FABRIC, GRAIN, materials
from bake import contacts
import front
import coach20000 as coach
import saloon20000 as saloon
import equipment

ROOT = Path(__file__).resolve().parents[2]
CAB_LENGTH, BODY_LENGTH, GAP = 20.270, 20.000, 0.5
CUT = BODY_LENGTH / 2
MOTOR_CARS = (2, 3, 5, 8, 9)
PANTOGRAPH_CARS = (2, 5, 8)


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
        box(result["panel"], x_limit - 0.025, x_limit, -1.399, 1.399, 0.992, front.SHOULDER)
        arc = front.crown()
        fill(result["roof"], np.column_stack((np.full(len(arc), x_limit), arc)), (1, 0, 0))
        box(result["roof"], x_limit - 0.022, x_limit, -0.789, 0.789, 3.632, 3.889)
        y = np.linspace(-0.815, 0.815, 19)
        fill(result["roof"], np.column_stack((y * 0 + x_limit, y, coach.cooler_top(y))), (1, 0, 0))
    return result


def body(lead, motor, hero):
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
    equipment.underframe(m, length, lead, motor)
    return truncate(m, CUT) if hero and not lead else m


def build(hero=False, quick=False):
    train = GLB()
    train.j["asset"]["generator"] = "Seibu 20101F / build.py"
    ids = materials(train)

    def make(name, m, bake=False):
        primitives = []
        for key, part in m.items():
            if not part.count:
                continue
            brushed = key in GRAIN
            if key in ("silver", "panel"):
                # Very slight rolling and press distortion at the edges of the bays.
                part.n = [n.copy() for n in part.n]
                for p, n in zip(part.p, part.n):
                    lateral = np.abs(n[:, 1]) > 0.99
                    n[lateral, 0] += 0.002 * np.sin(0.75 * p[lateral, 0])
                    n[lateral, 2] += 0.004 * np.cos(6.33 * p[lateral, 2] + p[lateral, 0])
            if brushed:
                part.uv = [np.c_[p[:, 0] + p[:, 1], p[:, 2] * 1.41 + 0.02 * p[:, 0]] for p in part.p]
            if key in FABRIC:
                part.uv = [np.c_[p[:, 0] * 7.6, (p[:, 2] + np.abs(p[:, 1])) * 6.5] for p in part.p]
            primitives.append((part, ids[key], brushed or key in FABRIC or key in ("decal", "destination")))
        tint = contacts(m, ids) if bake and not quick else None
        return train.mesh(name, primitives, tint)

    common = {}
    for label, fn, args in [
        ("SS150A", equipment.bogie, [0, True]),
        ("SS050A", equipment.bogie, [0, False]),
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
        motor = number in MOTOR_CARS
        key = "Cab" if lead else ("Motor" if motor else "Trailer")
        length = CAB_LENGTH if lead else BODY_LENGTH
        if key not in pool:
            pool[key] = make(key, body(lead, motor, hero), True)
        m = parts()
        coach.markings(m, number, length)
        if lead:
            front.lamps(m, rear)
        if hero and number == 2:
            m = truncate(m, CUT, False)
        children = [
            train.node("Shell" + str(number), pool[key]),
            train.node("Fittings" + str(number), make("Trim" + str(number), m)),
        ]
        bogie = "SS150A" if motor else "SS050A"
        for x in (length / 2 - 6.9, length / 2 + 6.9):
            if hero and number == 2 and x > CUT:
                continue
            children.append(train.node(bogie, common[bogie], (x, 0, 0)))
        if number in PANTOGRAPH_CARS:
            children.append(train.node("PT7116-B", common["PT7116-B"]))
        if number < (2 if hero else 10):
            children.append(
                train.node(
                    "Gangway" + str(number), common["Bellows"], (CAB_LENGTH if lead else BODY_LENGTH, 0, 0)
                )
            )
        start = 0 if number == 1 else (BODY_LENGTH + GAP) * (number - 1) + CAB_LENGTH - BODY_LENGTH
        x = start + CAB_LENGTH if rear else start
        cars.append(
            train.node(
                "Car" + str(number), None, (x, 0, 0), r=[0, 1, 0, 0] if rear else None, children=children
            )
        )
    train.node("Seibu20000", None, children=cars, root=True)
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
        pack(train, ROOT / "public" / "models" / ("20000-hero.glb" if args.hero else "20000.glb"))
