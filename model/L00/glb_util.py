"""Mesh primitives and glTF writer adapted from Laview build_laview.py and surfaces.py."""

import io
import json
import struct

import numpy as np


class Mesh:
    def __init__(s): s.p, s.n, s.uv, s.i = [], [], [], []; s.count = 0
    def add(s, p, n, uv, idx):
        p = np.asarray(p, float).reshape(-1, 3); n = np.asarray(n, float).reshape(-1, 3)
        uv = np.zeros((len(p), 2)) if uv is None else np.asarray(uv, float).reshape(-1, 2)
        idx = np.asarray(idx, np.int64).reshape(-1, 3)
        a, b, c = p[idx[:, 0]], p[idx[:, 1]], p[idx[:, 2]]
        fn = np.cross(b - a, c - a); vn = n[idx[:, 0]] + n[idx[:, 1]] + n[idx[:, 2]]
        flip = (fn * vn).sum(1) < 0
        idx[flip] = idx[flip][:, [0, 2, 1]]
        s.p.append(p); s.n.append(n); s.uv.append(uv); s.i.append(idx + s.count); s.count += len(p)
    def arrays(s):
        return (np.concatenate(s.p), np.concatenate(s.n), np.concatenate(s.uv), np.concatenate(s.i))

def grid_idx(nx, ny):
    i, j = np.meshgrid(np.arange(nx - 1), np.arange(ny - 1), indexing="ij")
    a = i * ny + j; b = (i + 1) * ny + j; c = (i + 1) * ny + j + 1; d = i * ny + j + 1
    return np.stack([np.stack([a, b, c], -1), np.stack([a, c, d], -1)], -2).reshape(-1, 3)

def box(m, x0, x1, y0, y1, z0, z1, textured=False):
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
            uv = [(0, 1), (1, 1), (1, 0), (0, 0)] if textured else None
            m.add(pts, np.tile(n, (4, 1)), uv, [[0, 1, 2], [0, 2, 3]])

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

def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-10)


def xyz(*coords):
    return np.stack(np.broadcast_arrays(*coords), axis=-1)

def sweep(mesh, path, radius, segments=8):
    """Parallel-transport tube used for wipers, hoses and handrails."""
    path = np.array(path, float)
    tangent = unit(np.gradient(path, axis=0))
    axes = []
    axis = np.eye(3)[np.argmin(np.abs(tangent[0]))]
    for t in tangent:
        axis = unit(axis - np.dot(axis, t) * t)
        axes.append(axis)
    theta = np.linspace(0, 2 * np.pi, segments + 1)[None, :, None]
    normals = (
        np.cos(theta) * np.array(axes)[:, None] + np.sin(theta) * np.cross(tangent, axes)[:, None]
    )
    mesh.add(path[:, None] + radius * normals, normals, None, grid_idx(len(path), segments + 1))


def cushion(mesh, center, size, radius, rake=0, steps=2):
    """Rounded box, optionally sheared back from the seat base."""
    half = np.array(size) / 2
    core = half - radius
    for axis in range(3):
        a, b = (axis + 1) % 3, (axis + 2) % 3

        def spans(i):
            edge = np.linspace(core[i], half[i], steps + 1)
            return np.r_[-edge[::-1], edge]

        u, v = np.meshgrid(spans(a), spans(b))
        for sign in (-1, 1):
            p = np.roll(xyz(sign * half[axis], u, v), axis, axis=-1)
            centers = np.clip(p, -core, core)
            n = unit(p - centers)
            p = centers + radius * n
            p[..., 0] += rake * p[..., 2]
            n[..., 2] -= rake * n[..., 0]
            mesh.add(center + p, n, None, grid_idx(*u.shape))


class GLB:
    def __init__(s):
        s.j = {"asset": {"version": "2.0", "generator": "Seibu L00 · model/L00/build.py"}, "scene": 0, "scenes": [{"nodes": []}],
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
    def material(s, name, color=(1, 1, 1), rough=0.5, metal=0.0, tex=None, emissive=None, alpha=None,
                 rough_tex=None):
        pbr = {"baseColorFactor": list(color) + [1.0], "roughnessFactor": rough, "metallicFactor": metal}
        m = {"name": name, "pbrMetallicRoughness": pbr}
        if tex is not None:
            pbr["baseColorTexture"] = {"index": tex}
            m["alphaMode"] = "MASK"
            if emissive:
                m["emissiveTexture"] = {"index": tex}
        if emissive:
            m["emissiveFactor"] = list(emissive)
        if rough_tex is not None:
            pbr["metallicRoughnessTexture"] = {"index": rough_tex}
        if alpha is not None:
            pbr["baseColorFactor"][3] = alpha
            m.update(alphaMode="BLEND", doubleSided=True)
        s.j["materials"].append(m); return len(s.j["materials"]) - 1
    def mesh(s, name, prims):
        out = []
        for mesh, mat, has_uv in prims:
            p, n, uv, i = mesh.arrays()
            p = np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1).astype(np.float32)
            n = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1).astype(np.float32)
            n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
            attrs = {"POSITION": s.acc(p, "VEC3", 5126, 34962, True), "NORMAL": s.acc(n, "VEC3", 5126, 34962)}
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


def face(mesh, points, normal, uv=None):
    mesh.add(points, np.broadcast_to(normal, (len(points), 3)), uv,
             [[0, i, i + 1] for i in range(1, len(points) - 1)])


def fan(mesh, points, normal):
    points = np.asarray(points)
    n = len(points)
    mesh.add(np.vstack([points.mean(0), points]), np.broadcast_to(normal, (n + 1, 3)), None,
             [[0, i + 1, (i + 1) % n + 1] for i in range(n)])


def bridge(mesh, outer, inner, normal, uv=None):
    for i in range(len(outer)):
        j = (i + 1) % len(outer)
        pts = np.array([outer[i], outer[j], inner[j], inner[i]])
        triangles = [[0, 1, 2], [0, 2, 3]]
        keep = [t for t in triangles if np.linalg.norm(np.cross(
            pts[t[1]] - pts[t[0]], pts[t[2]] - pts[t[0]])) > 1e-10]
        if keep:
            mesh.add(pts, np.broadcast_to(normal, (4, 3)), uv(pts) if uv else None, keep)


def rounded(left, right, bottom, top, radius, steps=5):
    points = []
    for x, y, start in [(right-radius, top-radius, 0), (left+radius, top-radius, 90),
                        (left+radius, bottom+radius, 180), (right-radius, bottom+radius, 270)]:
        for t in np.radians(np.linspace(start, start + 90, steps + 1)):
            points.append((x + radius*np.cos(t), y + radius*np.sin(t)))
    return np.array(points)


def cut_at(mesh, limit):
    p, n, uv, idx = mesh.arrays()
    data = np.c_[p, n, uv]
    inside = p[idx, 0] <= limit
    clipped = Mesh()
    whole = inside.all(axis=1)
    if whole.any():
        unique, remapped = np.unique(idx[whole].ravel(), return_inverse=True)
        clipped.add(p[unique], n[unique], uv[unique], remapped)
    for tri in idx[inside.any(axis=1) & ~whole]:
        polygon = []
        for a, b in zip(data[tri], data[np.roll(tri, -1)]):
            if a[0] <= limit:
                polygon.append(a)
            if (a[0] < limit < b[0]) or (b[0] < limit < a[0]):
                intersection = a + (b - a) * ((limit - a[0]) / (b[0] - a[0]))
                intersection[0] = limit
                polygon.append(intersection)
        if len(polygon) >= 3:
            vertices = np.array(polygon)
            clipped.add(vertices[:, :3], vertices[:, 3:6], vertices[:, 6:],
                        [[0, i, i + 1] for i in range(1, len(vertices) - 1)])
    return clipped
