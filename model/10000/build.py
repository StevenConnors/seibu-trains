"""Build Seibu 10108 in two paint schemes and a shortened standard web asset.

Run python3 model/10000/build.py in the supplied Laview repository. The
generator reuses that project's mesh writer, surface helpers and running gear.
Needs numpy, scipy, embreex, Pillow, the fonts from the Laview project, Liberation
Sans Bold Italic and gltf-transform 4.2.x. Use --raw DIR for Blender input.
"""

import argparse
from collections import defaultdict
from pathlib import Path
import subprocess
import sys
import tempfile

# ruff: noqa: E402 -- add the shared Laview modules before local imports.

ROOT = Path(__file__).resolve().parents[2]
sys.path.append(str(ROOT / "model"))
from build_laview import Mesh, GLB
from surfaces import instance
import equipment
from shading import contacts
import face
import shell
import interior
import paint

GAP = 0.5


def build(classic=False, hero=False):
    g = GLB()
    g.j["asset"]["generator"] = "Seibu 10000 • 10108F • build.py"
    ids = paint.materials(g, classic)

    def mesh(name, m):
        prims = []
        for key, part in m.items():
            if part.count:
                material = g.j["materials"][ids[key]]
                prims.append((part, ids[key], "baseColorTexture" in material["pbrMetallicRoughness"]))
        return g.mesh(name, prims, contacts(m, ids))

    truck = mesh("FS running gear", equipment.truck())
    gap = defaultdict(Mesh)
    equipment.gangway(gap, GAP)
    connection = mesh("Gangway", gap)
    row = interior.row()
    pairs = defaultdict(Mesh)
    for j in range(2):
        instance(pairs, row, [j * 1.07, 0, 0])
    two = mesh("Two rows", pairs)
    one = mesh("One row", row)
    accessible = mesh("Accessible row", interior.row(single=True))
    children = []
    x = 0
    last = 2 if hero else 7
    for n in range(1, last + 1):
        lead = n in (1, 7)
        rear = n == 7
        half = hero and n == 2
        length = 19.6 if lead else (9.16 if half else 19.5)
        body = defaultdict(Mesh)
        if lead:
            face.shell(body)
            face.cab(body)
            face.fittings(body, rear)
            face.skirt(body)
        shell.coach(body, n, length, half)
        interior.saloon(body, n, length, half)
        equipment.roof(body, n, length, half)
        equipment.underfloor(body, n, length, half)
        assemblies = [g.node(f"Body{n}", mesh(f"10{n}08", body))]
        station = 3.05 if lead else 2.95
        for j in range(1 if half else 2):
            assemblies.append(g.node(f"Bogie{n}_{j}", truck, (station + 13.6 * j, 0, 0)))
        bays = shell.layout(n, half)
        first = bays[0][0] + 0.335
        # Each section is instanced once per window. The last row in car
        # one has wheelchair spaces in place of the two aisle seats.
        for j in range(0, len(bays) * 2, 2):
            index = one if n == 1 and j == 8 else two
            # Turn the paired rows back towards car 1 in the reversed cab.
            x_seats = first + j * 1.07 + (1.07 if rear else 0)
            assemblies.append(
                g.node(f"Seats{n}_{j}", index, (x_seats, 0, 0), r=[0, 1, 0, 0] if rear else None)
            )
        if n == 1:
            assemblies.append(g.node("Wheelchair spaces", accessible, (first + 9 * 1.07, 0, 0)))
        if n < last:
            assemblies.append(g.node(f"Bellows{n}", connection, (length, 0, 0)))
        children.append(
            g.node(
                f"Car{n}",
                None,
                (x + length if rear else x, 0, 0),
                r=[0, 1, 0, 0] if rear else None,
                children=assemblies,
            )
        )
        x += length + GAP
    g.node("New Red Arrow", None, children=children, root=True)
    return g


def pack(g, path):
    with tempfile.TemporaryDirectory(dir=path.parent) as folder:
        tmp = Path(folder)
        raw, webp, packed = [tmp / n for n in ("raw.glb", "webp.glb", "packed.glb")]
        g.save(raw)
        subprocess.run(["gltf-transform", "webp", raw, webp, "--quality", "92"], check=True)
        subprocess.run(
            [
                "gltf-transform",
                "meshopt",
                webp,
                packed,
                "--quantize-position",
                "16",
                "--quantize-normal",
                "12",
            ],
            check=True,
        )
        packed.replace(path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", type=Path)
    parser.add_argument("--only", choices=("standard", "classic", "hero"))
    args = parser.parse_args()
    for version in ("standard", "classic", "hero"):
        if args.only and version != args.only:
            continue
        train = build(classic=version == "classic", hero=version == "hero")
        name = "10000" + ("" if version == "standard" else "-" + version) + ".glb"
        out = (args.raw or ROOT / "web") / name
        out.parent.mkdir(exist_ok=True, parents=True)
        if args.raw:
            train.save(out)
        else:
            pack(train, out)
        print(out, out.stat().st_size, flush=True)
