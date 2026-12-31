"""Build the full or hero Seibu L00 using the Laview GLB pipeline."""

import argparse
from collections import defaultdict
from pathlib import Path
import subprocess
import tempfile

from body import BODY, PITCH, end_wall, roof, walls
from glb_util import GLB, Mesh, cut_at
from interior import saloon
from nose import cab
from running import gangway, guideway, running
from style import materials


ROOT = Path(__file__).resolve().parents[2]
HERO_END = 12.8


def build(hero):
    g = GLB()
    ids = materials(g)

    def mesh(name, geometry, cut=None):
        prims = []
        for key, part in geometry.items():
            if part.count and cut is not None:
                part = cut_at(part, cut)
            if part.count:
                pbr = g.j["materials"][ids[key]]["pbrMetallicRoughness"]
                prims.append((part, ids[key], "baseColorTexture" in pbr))
        return g.mesh(name, prims)

    parts = defaultdict(Mesh)
    gangway(parts)
    connector = mesh("Bellows", parts)
    children = []
    for number in range(1, 3 if hero else 5):
        offset = (number-1)*PITCH
        parts = defaultdict(Mesh)
        lead = number in (1, 4)
        walls(parts, number, lead)
        roof(parts, lead)
        if lead:
            cab(parts, number)
        else:
            end_wall(parts, 0, -1)
        end_wall(parts, BODY, 1)
        saloon(parts, lead)
        running(parts, lead, number == 4)
        cut = HERO_END-offset if hero and number == 2 else None
        body = mesh(f"Coach{number}", parts, cut)
        rear = number == 4
        children.append(g.node(f"Car{number}", body, (offset+BODY if rear else offset, 0, 0),
                               r=[0, 1, 0, 0] if rear else None))
        if number < (2 if hero else 4):
            children.append(g.node(f"Gangway{number}", connector, (offset+BODY, 0, 0)))
    parts = defaultdict(Mesh)
    guideway(parts, -3, 15 if hero else 37)
    children.append(g.node("Guideway", mesh("Concrete AGT guideway", parts)))
    g.node("SeibuL00", children=children, root=True)
    return g


def pack(g, out):
    with tempfile.TemporaryDirectory(dir=out.parent) as work:
        raw, tex, packed = [Path(work) / name for name in ("source.glb", "textures.glb", "packed.glb")]
        g.save(raw)
        subprocess.run(["gltf-transform", "webp", raw, tex, "--quality", "96"], check=True)
        subprocess.run(["gltf-transform", "meshopt", tex, packed, "--quantize-position", "16",
                        "--quantize-normal", "12"], check=True)
        packed.replace(out)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--hero", action="store_true")
    parser.add_argument("--raw", type=Path, help="Write the same geometry without web packing (for Blender 3.0).")
    args = parser.parse_args()
    model = build(args.hero)
    if args.raw:
        model.save(args.raw)
    else:
        pack(model, ROOT / "public" / "models" / ("L00-hero.glb" if args.hero else "L00.glb"))
