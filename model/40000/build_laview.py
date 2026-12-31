"""Mesh and binary glTF helpers from the Laview pipeline."""

import io, json, struct
import numpy as np

class Mesh:
    def __init__(s): s.p, s.n, s.uv, s.i = [], [], [], []; s.count = 0
    def add(s, p, n, uv, idx):
        p = np.asarray(p, float).reshape(-1, 3); n = np.asarray(n, float).reshape(-1, 3)
        uv = np.zeros((len(p), 2)) if uv is None else np.asarray(uv, float).reshape(-1, 2)
        idx = np.asarray(idx, np.int64).reshape(-1, 3)
        a, b, c = p[idx[:, 0]], p[idx[:, 1]], p[idx[:, 2]]
        fn = np.cross(b - a, c - a); vn = n[idx[:, 0]] + n[idx[:, 1]] + n[idx[:, 2]]
        good = np.linalg.norm(fn, axis=1) > 1e-10
        idx, fn, vn = idx[good], fn[good], vn[good]
        flip = (fn * vn).sum(1) < 0
        idx[flip] = idx[flip][:, [0, 2, 1]]
        s.p.append(p); s.n.append(n); s.uv.append(uv); s.i.append(idx + s.count); s.count += len(p)
    def arrays(s):
        return (np.concatenate(s.p), np.concatenate(s.n), np.concatenate(s.uv), np.concatenate(s.i))

def grid_idx(nx, ny):
    i, j = np.meshgrid(np.arange(nx - 1), np.arange(ny - 1), indexing="ij")
    a = i * ny + j; b = (i + 1) * ny + j; c = (i + 1) * ny + j + 1; d = i * ny + j + 1
    return np.stack([np.stack([a, b, c], -1), np.stack([a, c, d], -1)], -2).reshape(-1, 3)


def box(m, x0, x1, y0, y1, z0, z1):
    for ax in range(3):
        for sgn in (-1, 1):
            n = np.zeros(3); n[ax] = sgn
            lo, hi = np.array([x0, y0, z0]), np.array([x1, y1, z1])
            o = [a for a in range(3) if a != ax]
            pts = []
            for (s, t) in ((0, 0), (1, 0), (1, 1), (0, 1)):
                q = lo.copy(); q[ax] = hi[ax] if sgn > 0 else lo[ax]
                q[o[0]] = hi[o[0]] if s else lo[o[0]]; q[o[1]] = hi[o[1]] if t else lo[o[1]]
                pts.append(q)
            m.add(pts, np.tile(n, (4, 1)), None, [[0, 1, 2], [0, 2, 3]])


def cylinder(m, p0, p1, r, seg=24, caps=True):
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
    ax = p1 - p0; ax /= np.linalg.norm(ax)
    tmp = np.array([0, 0, 1.0]) if abs(ax[2]) < 0.9 else np.array([1.0, 0, 0])
    u = np.cross(ax, tmp); u /= np.linalg.norm(u); v = np.cross(ax, u)
    th = np.linspace(0, 2 * np.pi, seg + 1)
    ring = np.cos(th)[:, None] * u + np.sin(th)[:, None] * v
    p = np.concatenate([p0 + r * ring, p1 + r * ring]); n = np.concatenate([ring, ring])
    k = seg + 1
    m.add(p, n, None, [[j, j + 1, k + j + 1] for j in range(seg)] + [[j, k + j + 1, k + j] for j in range(seg)])
    if caps:
        for c, s in ((p0, -1), (p1, 1)):
            pc = np.concatenate([[c], c + r * ring]); m.add(pc, np.tile(s * ax, (k + 1, 1)), None, [[0, j + 1, j + 2] for j in range(seg)])


class GLB:
    def __init__(s):
        s.j = {"asset": {"version": "2.0", "generator": "build_laview.py"}, "scene": 0, "scenes": [{"nodes": []}],
               "nodes": [], "meshes": [], "materials": [], "textures": [], "images": [], "samplers": [
                   {"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}],
               "accessors": [], "bufferViews": [], "buffers": []}
        s.bin = bytearray()
    def view(s, data, target=None):
        while len(s.bin) % 4: s.bin.append(0)
        v = {"buffer": 0, "byteOffset": len(s.bin), "byteLength": len(data)}
        if target: v["target"] = target
        s.bin += data; s.j["bufferViews"].append(v); return len(s.j["bufferViews"]) - 1
    def acc(s, arr, typ, comp, target, minmax=False):
        bv = s.view(arr.tobytes(), target)
        a = {"bufferView": bv, "componentType": comp, "count": len(arr), "type": typ}
        if minmax: a["min"] = arr.min(0).tolist(); a["max"] = arr.max(0).tolist()
        s.j["accessors"].append(a); return len(s.j["accessors"]) - 1
    def image(s, im, fmt="JPEG"):
        b = io.BytesIO(); im.save(b, fmt, quality=90) if fmt == "JPEG" else im.save(b, fmt, optimize=True)
        bv = s.view(b.getvalue())
        s.j["images"].append({"bufferView": bv, "mimeType": "image/jpeg" if fmt == "JPEG" else "image/png"})
        s.j["textures"].append({"sampler": 0, "source": len(s.j["images"]) - 1}); return len(s.j["textures"]) - 1
    def material(s, name, color=(1, 1, 1), rough=0.5, metal=0.0, tex=None, emissive=None):
        pbr = {"baseColorFactor": list(color) + [1.0], "roughnessFactor": rough, "metallicFactor": metal}
        m = {"name": name, "pbrMetallicRoughness": pbr}
        if tex:
            c, mr, e = tex
            pbr["baseColorTexture"] = {"index": c}; pbr["metallicRoughnessTexture"] = {"index": mr}
            pbr["roughnessFactor"] = 1.0; pbr["metallicFactor"] = 1.0
            m["emissiveTexture"] = {"index": e}; m["emissiveFactor"] = [1, 1, 1]
        s.j["materials"].append(m); return len(s.j["materials"]) - 1
    def mesh(s, name, prims, colors=None):
        out = []
        for mesh, mat, has_uv in prims:
            p, n, uv, i = mesh.arrays()
            p = np.stack([-p[:, 0], p[:, 2], p[:, 1]], 1).astype(np.float32)
            n = np.stack([-n[:, 0], n[:, 2], n[:, 1]], 1).astype(np.float32)
            n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
            attrs = {"POSITION": s.acc(p, "VEC3", 5126, 34962, True), "NORMAL": s.acc(n, "VEC3", 5126, 34962)}
            if colors and mat in colors:
                attrs["COLOR_0"] = s.acc(colors[mat], "VEC3", 5126, 34962)
            if has_uv: attrs["TEXCOORD_0"] = s.acc(uv.astype(np.float32), "VEC2", 5126, 34962)
            out.append({"attributes": attrs, "indices": s.acc(i.astype(np.uint32).reshape(-1), "SCALAR", 5125, 34963),
                        "material": mat})
        s.j["meshes"].append({"name": name, "primitives": out}); return len(s.j["meshes"]) - 1
    def node(s, name, mesh=None, t=(0, 0, 0), r=None, children=None, root=False):
        nd = {"name": name, "translation": list(t)}
        if mesh is not None: nd["mesh"] = mesh
        if r: nd["rotation"] = r
        if children: nd["children"] = children
        s.j["nodes"].append(nd); k = len(s.j["nodes"]) - 1
        if root: s.j["scenes"][0]["nodes"].append(k)
        return k
    def save(s, path):
        while len(s.bin) % 4: s.bin.append(0)
        s.j["buffers"] = [{"byteLength": len(s.bin)}]
        js = json.dumps(s.j, separators=(",", ":")).encode()
        while len(js) % 4: js += b" "
        with open(path, "wb") as f:
            f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(s.bin)))
            f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
            f.write(struct.pack("<II", len(s.bin), 0x004E4942)); f.write(s.bin)
