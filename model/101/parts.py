"""Shared framing, livery enamel and etched markings. Same axes as Laview."""

from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from build_laview import box, Mesh as Mesh, GLB as GLB, cylinder as cylinder, grid_idx as grid_idx
from surfaces import strip, sweep as sweep, cushion as cushion, xyz as xyz, unit as unit
from finishes import FINISHES, signs, lettering

WIDTH = 1.4023
CAB = 19.5583
MOTOR = 19.5046
GAP = 20 - MOTOR
NUMBERS = (1249, 249, 250, 1250)
GLASS = {
    "window": 0.37,
    "windscreen": 0.52,
    "doorGlass": 0.37,
    "partition": 0.69,
    "lampGlass": 0.22,
    "boardGlass": 0.26,
}

# Linear colour values, roughness, metallic fraction.
PAINT = {
    "butter": ((1, 0.615, 0.027), 0.229, 0.055),
    "sand": ((0.558, 0.412, 0.282), 0.26, 0.076),
    "cocoa": ((0.267, 0.168, 0.135), 0.274, 0.066),
    "roof": ((0.264, 0.27, 0.29), 0.64, 0.16),
    "roofBox": ((0.29, 0.268, 0.25), 0.43, 0.55),
    "skirt": ((0.221, 0.25, 0.289), 0.51, 0.31),
    "trim": ((0.937, 0.913, 0.857), 0.174, 0.93),
    "alloy": ((0.58, 0.564, 0.51), 0.33, 0.75),
    "door": ((0.725, 0.694, 0.649), 0.235, 0.78),
    "window": ((0.058, 0.11, 0.117), 0.085, 0.56),
    "windscreen": ((0.083, 0.172, 0.169), 0.066, 0.53),
    "partition": ((0.02, 0.06, 0.053), 0.21, 0.25),
    "boardGlass": ((0.14, 0.20, 0.24), 0.08, 0.55),
    "lampGlass": ((0.628, 0.731, 0.767), 0.05, 0.53),
    "reflector": ((0.948, 0.833, 0.662), 0.103, 0.85),
    "truck": ((0.163, 0.142, 0.123), 0.515, 0.38),
    "inverter": ((0.443, 0.286, 0.186), 0.427, 0.26),
    "grime": ((0.096, 0.078, 0.066), 0.6, 0.23),
    "doorGlass": ((0.065, 0.093, 0.103), 0.09, 0.40),
    "shell": ((0.875, 0.813, 0.661), 0.52, 0.03),
    "floor": ((0.218, 0.219, 0.216), 0.27, 0.21),
    "aisle": ((0.051, 0.048, 0.046), 0.33, 0.16),
    "bench": ((0.022, 0.127, 0.254), 0.91, 0.01),
    "priority": ((0.435, 0.065, 0.162), 0.89, 0.01),
    "green": ((0.14, 0.325, 0.217), 0.37, 0.15),
    "amber": ((1, 0.456, 0.016), 0.68, 0.01),
    "cove": ((1, 0.964, 0.79), 0.25, 0.02),
    "head": ((1, 0.837, 0.57), 0.11, 0.17),
    "red": ((0.45, 0.004, 0.005), 0.12, 0.2),
    "tail": ((0.24, 0.009, 0.003), 0.19, 0.3),
    "equipment": ((0.119, 0.105, 0.091), 0.53, 0.34),
}
GLOW = {
    "shell": [0.18, 0.17, 0.139],
    "bench": [0.003, 0.016, 0.036],
    "priority": [0.065, 0.009, 0.018],
    "head": [1, 0.756, 0.475],
    "reflector": [0.242, 0.13, 0.06],
    "cove": [1, 0.972, 0.876],
    "floor": [0.016, 0.016, 0.016],
}


def signs101():
    logo = Image.new("RGB", (300, 380), "white")
    mark = next(signs())[1]
    logo.paste(mark, (22, 30), mark)
    yield "operator", logo
    dest = Image.new("RGB", (600, 146), "#0d1015")
    lettering(dest, "武 蔵 境", (60, 13, 354, 79), "#fdfcf2", True)
    lettering(dest, "Musashi-Sakai", (105, 104, 267, 29), "#f9f7ed")
    ImageDraw.Draw(dest).line((463, 0, 463, 146), fill="#24252b", width=3)
    yield "board", dest
    crew = Image.new("RGB", (272, 64), "#344341")
    lettering(crew, "乗務員室", (5, 6, 262, 51), "white", True)
    yield "crew", crew
    plaque = Image.new("RGB", (372, 228), "#242832")
    dr = ImageDraw.Draw(plaque)
    dr.rectangle((0, 0, 371, 107), fill="#d7d9d9")
    dr.rounded_rectangle((245, 14, 356, 93), 9, fill="#242832")
    lettering(plaque, "1 号車", (256, 32, 90, 39), "white", True)
    lettering(plaque, "1249", (32, 32, 166, 41), "#25212a")
    lettering(plaque, "1980   東急車輛", (22, 130, 204, 23), "white", True)
    lettering(plaque, "2010   武蔵丘車両検修場", (22, 165, 204, 23), "white", True)
    dr.ellipse((266, 129, 339, 202), fill="white", outline="#cb092a", width=9)
    dr.line((275, 170, 326, 170), fill="black", width=5)
    dr.line((278, 138, 329, 193), fill="#cb092a", width=8)
    yield "plate1249", plaque
    for num in NUMBERS:
        plate = Image.new("RGB", (280, 110), "#b7aea1")
        lettering(plate, str(num), (20, 16, 240, 78), "#1d1714")
        yield str(num), plate
    icons = Image.new("RGB", (290, 150), "#153e91")
    dr = ImageDraw.Draw(icons)
    dr.rectangle((138, 0, 151, 149), fill="#e6b523")
    dr.ellipse((50, 12, 74, 36), fill="white")
    dr.arc((25, 54, 102, 131), 10, 292, fill="white", width=10)
    dr.line([(62, 40), (70, 80), (96, 80), (115, 114), (125, 111)], fill="white", width=10)
    dr.line((64, 55, 95, 55), fill="white", width=8)
    dr.pieslice((196, 22, 266, 98), 180, 270, fill="white")
    dr.pieslice((196, 30, 266, 100), 0, 180, fill="white")
    dr.line((176, 43, 188, 43, 208, 97), fill="white", width=6)
    for x in (212, 252):
        dr.ellipse((x - 11, 102, x + 11, 124), outline="white", width=6)
    yield "access", icons
    for i, (title, sub, col) in enumerate(
        [
            ("多摩川線", "TAMAGAWA LINE", "#015f86"),
            ("西武鉄道", "SEIBU RAILWAY", "#33755c"),
            ("是 政", "KOREMASA", "#b26345"),
        ]
    ):
        ad = Image.new("RGB", (480, 177), "#f6eee0")
        dr = ImageDraw.Draw(ad)
        dr.rectangle((0, 125, 480, 177), fill=col)
        for j in range(4):
            dr.ellipse(
                (5 + 23 * j, 10 + 13 * j, 75 + 23 * j, 84 + 13 * j),
                fill=[col, "#b7d2bb", "#f6cc6b", col][j],
            )
        lettering(ad, title, (169, 23, 285, 77), col, True)
        lettering(ad, sub, (100, 136, 280, 28), "white")
        yield f"ad{i}", ad


def materials(g):
    ids = {}
    for key, params in (FINISHES | PAINT).items():
        ids[key] = g.material(key, *params)
        mat = g.j["materials"][-1]
        if key in GLASS:
            mat["pbrMetallicRoughness"]["baseColorFactor"][3] = GLASS[key]
            mat.update(alphaMode="BLEND", doubleSided=True)
        if key in GLOW:
            mat["emissiveFactor"] = GLOW[key]
        if key in ("sand", "butter", "cocoa", "door", "shell", "alloy", "trim", "roof"):
            mat["doubleSided"] = True
    for key, image in signs101():
        ids[key] = g.material(key, rough=0.34)
        mat = g.j["materials"][-1]
        texture = {"index": g.image(image, "PNG")}
        mat["pbrMetallicRoughness"]["baseColorTexture"] = texture
        if key == "board":
            mat.update(emissiveTexture=texture, emissiveFactor=[1, 1, 0.953])
    g.j["samplers"].append(dict(g.j["samplers"][0], wrapS=10497, wrapT=10497))
    rng = np.random.default_rng(101)
    for key in ("bench", "trim", "door"):
        if key == "bench":
            grain = rng.normal(190, 39, (128, 128))
            grain += rng.normal(0, 27, (16, 16)).repeat(8, 0).repeat(8, 1)
        else:
            grain = rng.normal(232, 12, (192, 8))
        tile = Image.fromarray(np.clip(grain, 0, 255).astype("uint8")).convert("RGB")
        pbr = g.j["materials"][ids[key]]["pbrMetallicRoughness"]
        pbr["baseColorTexture"] = {"index": g.image(tile, "PNG")}
        g.j["textures"][-1]["sampler"] = 1
    return ids


def project_grain(parts):
    for key in ("bench", "trim", "door"):
        if key not in parts:
            continue
        mesh = parts[key]
        for points, uv in zip(mesh.p, mesh.uv):
            x, y, z = points.T
            if key == "bench":
                uv[:] = np.column_stack((x / 1.26, (z - y * np.sign(y)) / 0.93))
            else:
                uv[:] = np.column_stack(((x + y) / 2, z / 0.58))


def rounded(left, r, b, t, radius=0.001, steps=4):
    """Counterclockwise outline with matching vertex counts on all frames."""
    corners = []
    for i, (cx, cz) in enumerate(
        [
            (r - radius, t - radius),
            (left + radius, t - radius),
            (left + radius, b + radius),
            (r - radius, b + radius),
        ]
    ):
        angle = np.linspace(i, i + 1, steps + 1) * np.pi / 2
        corners.extend(zip(cx + radius * np.cos(angle), cz + radius * np.sin(angle)))
    return np.array(corners + [corners[0]])


def panel(m, p, n, uv=None):
    m.add(p, np.broadcast_to(n, np.shape(p)), uv, [[0, j, j + 1] for j in range(1, len(p) - 1)])


def band(m, a, b, n):
    strip(m, a, b, n)


def rect(mesh, loc, right, up, n):
    c = np.array(loc)
    a = np.array(right) / 2
    b = np.array(up) / 2
    panel(mesh, [c - a - b, c + a - b, c + a + b, c - a + b], n, [[0, 1], [1, 1], [1, 0], [0, 0]])


def block(m, c, s):
    low = np.array(c) - np.array(s) * 0.5
    high = np.array(c) + np.array(s) * 0.5
    box(m, low[0], high[0], low[1], high[1], low[2], high[2])


def side_rect(m, sign, x, z, w, h, y):
    rect(m, (x, sign * y, z), (-sign * w, 0, 0), (0, 0, h), (0, sign, 0))
