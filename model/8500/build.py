"""Build the V3 Leo Liner and its side-guided concrete running way."""

import argparse
from collections import defaultdict
from pathlib import Path
import subprocess
import tempfile

import numpy as np

from art import labels
from coach import cab, furnish, shell, running, guideway, cut_end
from laview import GLB, Mesh


HERE = Path(__file__).resolve().parent
BODY = 8.0
PITCH = 8.5
CUT = 4.25

FINISHES = {
    "ivory": ("f4f1e5", .26, .03), "inner": ("eeeae0", .32, .02), "roof": ("eeece4", .32, .03),
    "blueStripe": ("0070c7", .28, .03), "redStripe": ("d32038", .28, .03),
    "greenStripe": ("009875", .28, .03), "seal": ("202425", .51, .0),
    "panelSeam": ("818078", .56, .04), "metal": ("bdc5cb", .29, .63),
    "windowTrim": ("5d6669", .28, .46), "window": ("c4d5d6", .08, 0),
    "windscreen": ("96b0be", .10, 0), "lampBezel": ("d0c8b1", .36, .18),
    "head": ("ffd595", .22, .08), "tail": ("cc1337", .16, .03),
    "clearLens": ("a29c85", .20, .31), "redLens": ("920c2a", .14, .12),
    "lampGlass": ("e0e9ff", .08, .02), "frontApron": ("8e969e", .38, .17),
    "couplerWear": ("855440", .56, .3), "hubGray": ("a9afb3", .28, .58),
    "noseTrim": ("b2b8bc", .70, .12),
    "gutter": ("d9d8cb", .34, .28), "deskBlue": ("1357a4", .32, .04),
    "apron": ("45494e", .43, .13), "cast": ("535654", .64, .35),
    "gear": ("303435", .57, .32), "rubber": ("222325", .79, .0),
    "tread": ("171819", .85, .0), "chrome": ("9fa8ad", .24, .76),
    "copper": ("665044", .44, .55), "floor": ("a85d60", .33, .00),
    "seatShell": ("ebe8df", .31, .04), "vent": ("007f54", .23, .10),
    "ventDark": ("0a4b39", .38, .06), "console": ("28333b", .42, .08),
    "strap": ("eee8d8", .47, .02), "switchRed": ("d0263d", .32, .06),
    "matRed": ("522727", .67, .01), "matRib": ("713b39", .60, .01),
    "cove": ("fff1ce", .42, .0), "badgeRim": ("b8bcb6", .28, .5),
    "pavement": ("8f8c82", .92, .0), "runningStrip": ("686864", .91, .0),
    "deckEdge": ("77756e", .91, .0), "deckJoint": ("565651", .96, .0),
    "guideSteel": ("b42e36", .36, .27), "powerCover": ("993639", .56, .18),
    "conductor": ("5b5349", .46, .62), "insulator": ("d9d7cc", .46, .07),
}
EMISSION = {"head": (1, .55, .23), "tail": (.68, .007, .020), "cove": (.66, .58, .44)}


def linear(hexcode):
    srgb = np.array([int(hexcode[i:i+2], 16) for i in (0, 2, 4)]) / 255
    return np.where(srgb <= .04045, srgb / 12.92, ((srgb + .055) / 1.055) ** 2.4)


def materials(g):
    ids = {}
    for key, (color, roughness, metalness) in FINISHES.items():
        ids[key] = g.material(key, linear(color), roughness, metalness)
        mat = g.j["materials"][-1]
        if key in ("window", "windscreen", "lampGlass"):
            mat["pbrMetallicRoughness"]["baseColorFactor"][3] = {"window":.075,"windscreen":.155,"lampGlass":.095}[key]
            mat.update(alphaMode="BLEND", doubleSided=True)
        if key in ("ivory", "roof", "inner", "floor", "vent"):
            g.j["extensionsUsed"] = ["KHR_materials_clearcoat"]
            mat["extensions"] = {"KHR_materials_clearcoat": {"clearcoatFactor":.25,"clearcoatRoughnessFactor":.27}}
        if key in EMISSION:
            mat["emissiveFactor"] = EMISSION[key]
    for key, image in labels().items():
        name = "destination" if key.startswith("sign") else key
        roughness = .93 if key == "tyreDust" else .82 if key.endswith("Moquette") else .36
        ids[key] = g.material(name, rough=roughness)
        mat = g.j["materials"][-1]
        tex = {"index": g.image(image, "PNG")}
        mat["pbrMetallicRoughness"]["baseColorTexture"] = tex
        if image.mode == "RGBA":
            mat.update(alphaMode="MASK", alphaCutoff=.42)
        if key.startswith("sign"):
            mat.update(emissiveTexture=tex, emissiveFactor=[.75, .75, .73])
    return ids


def truncate(parts, x):
    """Clip triangles at the hero cut, preserving their interpolated normals and UVs."""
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
            verts = np.asarray(out)
            for i in range(1, len(out) - 1):
                idx = [0, i, i + 1]
                a, b, c = verts[idx, :3]
                if np.linalg.norm(np.cross(b - a, c - a)) > 1e-10:
                    clipped[name].add(verts[idx, :3], verts[idx, 3:6], verts[idx, 6:], [[0, 1, 2]])
    cut_end(clipped, x)
    return clipped


def primitive_mesh(g, name, parts, ids):
    meshes = []
    for key, mesh in parts.items():
        if mesh.count:
            textured = "baseColorTexture" in g.j["materials"][ids[key]]["pbrMetallicRoughness"]
            meshes.append((mesh, ids[key], textured))
    return g.mesh(name, meshes)


def build(hero):
    g = GLB()
    g.j["asset"]["generator"] = "Seibu 8500 / Laview procedural pipeline"
    ids = materials(g)
    kids = []
    for car in range(1, 3 if hero else 5):
        number = 8520 + car
        rear = car == 4
        lead = car in (1, 4)
        m = defaultdict(Mesh)
        shell(m, number, lead)
        if lead:
            cab(m, number, rear)
        furnish(m, number, lead)
        running(m, lead, car in (1, 2))
        if hero and car == 2:
            m = truncate(m, CUT)
        mesh = primitive_mesh(g, f"Coach{number}", m, ids)
        body = g.node(f"Body{number}", mesh)
        kids.append(g.node(f"Car{car}", None, ((car - 1) * PITCH + (BODY if rear else 0), 0, 0),
                           [0, 1, 0, 0] if rear else None, children=[body]))
    route = defaultdict(Mesh)
    guideway(route, PITCH + CUT if hero else 3 * PITCH + BODY + .8)
    kids.append(g.node("Guideway", primitive_mesh(g, "YamaguchiLine", route, ids)))
    g.node("Seibu8500", None, children=kids, root=True)
    return g


def pack(g, out):
    with tempfile.TemporaryDirectory(dir=out.parent) as tmp:
        raw, webp, result = [Path(tmp) / name for name in ("raw.glb", "webp.glb", "result.glb")]
        g.save(raw)
        subprocess.run(["gltf-transform", "webp", raw, webp, "--quality", "94"], check=True)
        subprocess.run(["gltf-transform", "meshopt", webp, result, "--quantize-position", "16",
                        "--quantize-normal", "12"], check=True)
        result.replace(out)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--hero", action="store_true")
    parser.add_argument("--raw", type=Path)
    parser.add_argument("--out", type=Path, default=HERE.parents[1] / "public" / "models")
    args = parser.parse_args()
    train = build(args.hero)
    if args.raw:
        train.save(args.raw)
    else:
        args.out.mkdir(parents=True, exist_ok=True)
        pack(train, args.out / ("8500-hero.glb" if args.hero else "8500.glb"))
