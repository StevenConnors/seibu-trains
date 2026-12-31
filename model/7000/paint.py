"""Procedural checker graphics, signs and material finishes."""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ATLAS_SIZE = (1024, 512)
REGIONS = {
    "face": (8, 8, 544, 160),
    "belt": (8, 180, 544, 56),
    "stripe": (8, 248, 544, 12),
    "service": (576, 8, 180, 76),
    "stadium": (768, 8, 248, 76),
    "tokorozawa": (768, 96, 248, 76),
    "side": (576, 184, 440, 66),
    "logo": (8, 278, 112, 112),
    "access": (132, 278, 112, 112),
    "woodsign": (256, 278, 156, 58),
    "sill7102": (8, 400, 128, 48),
    "step": (144, 400, 48, 48),
}
NUMBERS = ("7102", "7202", "7902", "7002")
for i, value in enumerate(NUMBERS):
    REGIONS[value] = (432 + 140 * i, 278, 128, 54)
    REGIONS["car" + str(i + 1)] = (432 + 140 * i, 347, 54, 54)

PAINT = {
    "panel": ((0.73, 0.70, 0.66), 0.32, 0.88),
    "silver": ((0.76, 0.74, 0.71), 0.30, 0.88),
    "doorSteel": ((0.75, 0.73, 0.70), 0.21, 0.88),
    "rib": ((0.69, 0.68, 0.65), 0.24, 0.88),
    "chrome": ((0.75, 0.77, 0.78), 0.21, 0.87),
    "steel": ((0.36, 0.38, 0.39), 0.40, 0.63),
    "tread": ((0.30, 0.30, 0.29), 0.34, 0.85),
    "roof": ((0.48, 0.50, 0.50), 0.75, 0.0),
    "cooler": ((0.52, 0.54, 0.55), 0.53, 0.28),
    "bogie": ((0.25, 0.28, 0.32), 0.50, 0.30),
    "equipment": ((0.20, 0.22, 0.23), 0.58, 0.45),
    "under": ((0.045, 0.045, 0.043), 0.75, 0.22),
    "cabTrim": ((0.12, 0.13, 0.135), 0.53, 0.36),
    "seal": ((0.023, 0.024, 0.025), 0.69, 0.14),
    "mask": ((0.022, 0.024, 0.027), 0.38, 0.15),
    "offSign": ((0.033, 0.041, 0.046), 0.43, 0.19),
    "apron": ((0.235, 0.265, 0.305), 0.59, 0.34),
    "coupler": ((0.20, 0.21, 0.22), 0.5, 0.49),
    "insul": ((0.255, 0.24, 0.212), 0.38, 0.15),
    "rust": ((0.26, 0.095, 0.043), 0.72, 0.20),
    "tailLens": ((0.215, 0.006, 0.012), 0.27, 0.09),
    "head": ((0.83, 0.86, 0.76), 0.27, 0.07),
    "tail": ((0.64, 0.012, 0.023), 0.26, 0.0),
    "white": ((0.84, 0.86, 0.84), 0.48, 0.0),
    "gold": ((0.88, 0.53, 0.033), 0.48, 0.09),
    "orange": ((0.86, 0.246, 0.036), 0.54, 0.0),
    "blue": ((0.025, 0.245, 0.68), 0.42, 0.0),
    "cyan": ((0.008, 0.365, 0.52), 0.43, 0.0),
    "teal": ((0.006, 0.43, 0.36), 0.42, 0.0),
    "green": ((0.012, 0.51, 0.28), 0.43, 0.0),
    "floor": ((0.078, 0.076, 0.079), 0.48, 0.04),
    "linen": ((0.69, 0.675, 0.62), 0.60, 0.0),
    "wood": ((1, 1, 1), 0.57, 0.0),
    "hanger": ((0.61, 0.47, 0.30), 0.64, 0.0),
    "seat": ((1, 1, 1), 0.77, 0.0),
    "cove": ((0.91, 0.92, 0.865), 0.32, 0.0),
    "windscreen": ((0.12, 0.18, 0.19), 0.14, 0.0),
    "window": ((0.21, 0.31, 0.34), 0.16, 0.0),
    "cover": ((0.66, 0.70, 0.68), 0.18, 0.0),
}
GLAZING = {"windscreen": 0.36, "window": 0.25, "cover": 0.12}
EMISSION = {
    "head": (0.94, 0.83, 0.68),
    "tail": (0.84, 0.005, 0.013),
    "cove": (0.90, 0.88, 0.76),
    "linen": (0.085, 0.078, 0.065),
    "floor": (0.012, 0.011, 0.012),
}


def uv(key):
    x, y, w, h = REGIONS[key]
    u, a = (x + 0.5) / ATLAS_SIZE[0], (x + w - 0.5) / ATLAS_SIZE[0]
    v, b = (y + 0.5) / ATLAS_SIZE[1], (y + h - 0.5) / ATLAS_SIZE[1]
    return np.array([(u, b), (a, b), (a, v), (u, v)])


def ramp(t):
    blue, green = np.array([0, 120, 200]), np.array([60, 184, 80])
    return tuple(int(c) for c in blue * (1 - t) + green * t)


def checker(d, key, columns, rows):
    x, y, w, h = REGIONS[key]
    d.rectangle((x, y, x + w, y + h), fill="#f2f3ef")
    for row in range(rows):
        for col in range((row + 1) % 2, columns, 2):
            t = np.clip((min(col, columns - col - 1) - 3) / (columns / 2 - 3.5), 0, 1)
            rgb = ramp(t)
            a, b = x + round(col * w / columns), y + round(row * h / rows)
            c, e = x + round((col + 1) * w / columns), y + round((row + 1) * h / rows)
            d.rectangle((a, b, c - 1, e - 1), fill=rgb)


def atlas():
    im = Image.new("RGBA", ATLAS_SIZE)
    d = ImageDraw.Draw(im)
    for key, columns, rows in (("face", 29, 13), ("belt", 53, 5)):
        checker(d, key, columns, rows)
    x, y, w, h = REGIONS["stripe"]
    for i in range(w + 1):
        d.line((x+i, y, x+i, y+h), fill=ramp(0.64 * np.sin(np.pi * i / w)))

    def label(key, value, size, color, ja=False, dy=0):
        x, y, w, h = REGIONS[key]
        path = Path("/usr/share/fonts") / (
            "opentype/ipafont-gothic/ipag.ttf" if ja else "truetype/dejavu/DejaVuSans-Bold.ttf"
        )
        d.text((x + w / 2, y + h / 2 + dy), value, fill=color,
               font=ImageFont.truetype(str(path), size), anchor="mm")

    for key in ("service", "stadium", "tokorozawa", "side"):
        x, y, w, h = REGIONS[key]
        d.rectangle((x, y, x + w, y + h), fill="#111317")
    for key, value, color in (("service", "各停", "#ffd4a1"), ("stadium", "西武球場前", "#fff6df"),
                              ("tokorozawa", "西所沢", "#fff6df"), ("side", "各停　西武球場前", "#fff6df")):
        x, y, w, h = REGIONS[key]
        matrix = Image.new("L", (w // 2, h // 2))
        font = ImageFont.truetype("/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf",
                                  min(matrix.height - 8, (matrix.width - 10) // len(value)))
        ImageDraw.Draw(matrix).text((matrix.width/2, matrix.height/2), value, font=font, fill=255, anchor="mm")
        for row, col in np.argwhere(np.asarray(matrix) >= 112):
            a, b = x + int(col)*2, y + int(row)*2
            d.rectangle((a, b, a+1, b+1), fill=color)
            d.point((a+1, b+1), fill="#756b5c")
    x, y, _, _ = REGIONS["logo"]
    d.arc((x + 27, y + 16, x + 81, y + 69), 10, 337, fill="#0581c9", width=8)
    d.arc((x + 43, y + 10, x + 84, y + 65), 101, 299, fill="#2eaa62", width=8)
    d.arc((x + 39, y + 27, x + 68, y + 55), 0, 320, fill="#16b4ba", width=5)
    label("logo", "西武鉄道", 21, "#193746", True, 34)
    label("sill7102", "7102", 38, "#15191b")
    x, y, _, _ = REGIONS["step"]
    d.polygon([(x+4, y+9), (x+44, y+9), (x+24, y+41)], fill="#0078c8")
    label("access", "♿", 72, "#f6fafb")
    x, y, w, h = REGIONS["woodsign"]
    d.rectangle((x, y, x + w, y + h), "#315a91")
    label("woodsign", "優先席", 34, "#ffffff", True)
    for i, value in enumerate(NUMBERS):
        label(value, value, 39, "#f6f5ee")
        key = "car" + str(i + 1)
        x, y, w, h = REGIONS[key]
        d.rounded_rectangle((x + 2, y + 2, x + w - 3, y + h - 3), radius=7, fill="#ecefe9")
        label(key, str(i + 1), 37, "#28556d")
    return im


def materials(g):
    ids = {name: g.material(name, *params) for name, params in PAINT.items()}
    g.j["samplers"].append(dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497))
    rng = np.random.default_rng(7102)
    steel = np.full((128, 128, 3), 255, np.uint8)
    steel[:, :, 1] = np.clip(185 + rng.normal(0, 12, (128, 1)) + rng.normal(0, 4, (128, 128)), 145, 229)
    steel_map = g.image(Image.fromarray(steel), "PNG")
    g.j["textures"][steel_map]["sampler"] = 1
    y, x = np.indices((128, 128))
    diamond = np.abs((x + 4 * ((y // 16) % 2)) % 16 - 8) + np.abs(y % 16 - 8)
    motifs = np.where(diamond < 5, 25, np.where(diamond == 6, -13, 0))
    weave = 4 * ((x + y) % 2) + rng.normal(0, 3, x.shape)
    cloth = Image.fromarray(np.clip(np.array([144, 22, 45]) + (weave + motifs)[..., None], 0, 255).astype("uint8"))
    cloth_map = g.image(cloth, "PNG")
    g.j["textures"][cloth_map]["sampler"] = 1
    grain = 5*np.sin(0.40*x + 1.4*np.sin(y/21)) + 3*np.sin(x*1.6 + y/27) + rng.normal(0, 1, x.shape)
    wood_map = g.image(Image.fromarray(np.clip(np.array([190, 135, 84]) + grain[..., None], 0, 255).astype("uint8")), "PNG")
    g.j["textures"][wood_map]["sampler"] = 1
    for name, id_ in ids.items():
        mat = g.j["materials"][id_]
        pbr = mat["pbrMetallicRoughness"]
        if name in ("silver", "panel", "rib", "doorSteel"):
            pbr["metallicRoughnessTexture"] = {"index": steel_map}
            pbr["roughnessFactor"] /= 0.73
        if name == "seat":
            pbr["baseColorTexture"] = {"index": cloth_map}
        if name == "wood":
            pbr["baseColorTexture"] = {"index": wood_map}
        if name in GLAZING:
            mat.update(alphaMode="BLEND", doubleSided=True)
            pbr["baseColorFactor"][3] = GLAZING[name]
        if name in EMISSION:
            mat["emissiveFactor"] = EMISSION[name]
    tex = {"index": g.image(atlas(), "PNG")}
    for name in ("wrap", "decal", "destination"):
        ids[name] = g.material(name, rough=0.48)
        mat = g.j["materials"][-1]
        mat["pbrMetallicRoughness"]["baseColorTexture"] = tex
        if name == "decal":
            mat.update(alphaMode="MASK", alphaCutoff=0.43)
        if name == "destination":
            mat.update(emissiveTexture=tex, emissiveFactor=[0.90, 0.85, 0.73])
    return ids
