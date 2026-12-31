"""Photographic colour estimates, procedural sticker sheet and matrix signs."""

from PIL import Image, ImageDraw, ImageFont
import numpy as np
from finishes import FINISHES

BASE = ("chrome", "steel", "tread", "seal", "cab", "cabTrim", "coupler", "under", "lens", "dial", "insul")
NUMBERS = (30101, 30201, 30301, 30401, 30501, 30601, 30701, 30801, 30901, 30001)
PAINT = {k: FINISHES[k] for k in BASE}
PAINT.update(
    {
        "equipment": ((0.073, 0.062, 0.058), 0.49, 0.46),
        "silver": ((0.64, 0.65, 0.66), 0.33, 0.85),
        "panel": ((0.56, 0.564, 0.568), 0.379, 0.69),
        "rib": ((0.739, 0.754, 0.78), 0.147, 0.92),
        "white": ((0.915, 0.924, 0.932), 0.24, 0.05),
        "roof": ((0.42, 0.447, 0.475), 0.65, 0.47),
        "cooler": ((0.43, 0.47, 0.51), 0.46, 0.64),
        "cabMask": ((0.009, 0.016, 0.023), 0.209, 0.22),
        "recess": ((0.032, 0.038, 0.045), 0.68, 0.15),
        "wiper": ((0.030, 0.036, 0.044), 0.43, 0.38),
        "inactiveHead": ((0.23, 0.254, 0.27), 0.18, 0.33),
        "projectorBowl": ((0.09, 0.105, 0.117), 0.17, 0.74),
        "lensGlass": ((0.50, 0.60, 0.65), 0.07, 0.08),
        "tailCover": ((0.43, 0.012, 0.008), 0.085, 0.05),
        "tailDiode": ((0.32, 0.013, 0.008), 0.32, 0.16),
        "goldEdge": ((0.94, 0.68, 0.046), 0.44, 0.04),
        "rack": ((0.51, 0.613, 0.643), 0.11, 0.24),
        "teal": ((0.007, 0.198, 0.126), 0.36, 0.21),
        "rust": ((0.681, 0.122, 0.031), 0.53, 0.32),
        "apron": ((0.191, 0.221, 0.25), 0.365, 0.399),
        "lamp": ((0.010, 0.004, 0.006), 0.152, 0.28),
        "tailLens": ((0.291, 0.008, 0.008), 0.173, 0.125),
        "head": ((0.82, 0.82, 0.78), 0.143, 0.32),
        "tail": ((0.65, 0.003, 0.001), 0.203, 0.212),
        "screen": ((0.008, 0.017, 0.027), 0.195, 0.19),
        "visor": ((0.047, 0.211, 0.203), 0.093, 0.27),
        "cover": ((0.35, 0.40, 0.44), 0.048, 0.15),
        "windscreen": ((0.014, 0.029, 0.028), 0.096, 0.20),
        "signGlass": ((0.010, 0.018, 0.018), 0.096, 0.18),
        "cabBulkheadGlass": ((0.012, 0.026, 0.024), 0.16, 0.05),
        "instrument": ((0.013, 0.040, 0.032), 0.41, 0.12),
        "window": ((0.055, 0.15, 0.104), 0.075, 0.16),
        "linen": ((0.84, 0.817, 0.732), 0.485, 0.037),
        "floor": ((0.117, 0.123, 0.14), 0.593, 0.18),
        "aisle": ((0.31, 0.325, 0.342), 0.78, 0.02),
        "floorSide": ((0.158, 0.17, 0.188), 0.78, 0.02),
        "seat": ((0.014, 0.072, 0.49), 0.90, 0.0),
        "priority": ((0.032, 0.184, 0.158), 0.78, 0.012),
        "gold": ((0.924, 0.364, 0.036), 0.527, 0.035),
        "strap": ((0.89, 0.89, 0.85), 0.38, 0.02),
        "frame": ((0.20, 0.205, 0.21), 0.52, 0.55),
        "cove": ((0.95, 0.927, 0.859), 0.37, 0.023),
    }
)
GLAZING = {"windscreen": 0.9, "signGlass": 0.53, "cabBulkheadGlass": 0.95,
           "window": 0.43, "rack": 0.31, "cover": 0.07, "lensGlass": 0.23, "tailCover": 0.41}
EMISSION = {
    "linen": (0.168, 0.16, 0.144),
    "seat": (0.002, 0.003, 0.023),
    "floor": (0.026, 0.028, 0.034),
    "head": (1, 1, 0.92),
    "tail": (1, 0.003, 0.001),
    "cove": (0.942, 0.976, 1.0),
    "instrument": (0.015, 0.042, 0.031),
    "gold": (0.23, 0.103, 0.004),
    "visor": (0.006, 0.054, 0.065),
}


def text(image, label, rect, color, ja=False):
    x, y, w, h = rect
    font = ImageFont.truetype(
        "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf" if ja else "DejaVuSans-Bold.ttf", 128
    )
    mask = Image.new("L", (1400, 220))
    ImageDraw.Draw(mask).text((4, 0), label, 255, font=font, stroke_width=4 if ja else 0)
    mask = mask.crop(mask.getbbox()).resize((w, h), Image.Resampling.LANCZOS)
    image.paste(color, (x, y, x + w, y + h), mask)


def matrix():
    im = Image.new("RGB", (768, 128), "#040609")
    d = ImageDraw.Draw(im)
    text(im, "各停", (17, 8, 204, 80), "#f5ddff", True)
    text(im, "Local", (70, 96, 95, 25), "#e4d5ff")
    text(im, "本川越", (255, 7, 476, 82), "#fbffed", True)
    text(im, "HON-KAWAGOE", (355, 96, 238, 25), "#fbffed")
    for i in range(1, 768, 4):
        d.line((i, 0, i, 127), "#111820")
    for j in range(1, 128, 4):
        d.line((0, j, 767, j), "#111820")
    return im


REGIONS = {}


def gradient(side=False):
    w, h = (512, 256) if side else (384, 4)
    coords = np.linspace(0, 1, w)
    stops = [0, 0.21, 0.5, 0.79, 1] if not side else [0, 0.28, 0.62, 0.85, 1]
    colors = [(14, 89, 192), (21, 132, 218), (67, 194, 116), (28, 138, 212), (21, 91, 186)]
    if side:
        colors = [(37, 152, 203), (42, 163, 187), (77, 172, 133), (38, 147, 198), (31, 119, 179)]
    row = np.stack([np.interp(coords, stops, c) for c in np.array(colors).T], axis=1)
    pixels = np.repeat(row[None, :, :], h, axis=0)
    if side:
        pixels *= np.linspace(1.12, 0.82, h)[:, None, None]
        alpha = np.full((h, w, 1), 255, np.uint8)
        for y in np.linspace(0, h, 10, dtype=int)[1:-1]:
            alpha[y - 2:y + 2] = 0
        return Image.fromarray(np.concatenate((pixels.clip(0, 255).astype(np.uint8), alpha), axis=2))
    return Image.fromarray(pixels.clip(0, 255).astype(np.uint8))


def stickers():
    im = Image.new("RGBA", (1024, 512))
    d = ImageDraw.Draw(im)
    ink = "#064386"
    for i in range(1, 11):
        x, y = 256 * ((i - 1) % 4), 64 * ((i - 1) // 4)
        text(im, str(NUMBERS[i - 1]), (x + 7, y + 12, 104, 39), "#4e565d")
        text(im, str(NUMBERS[i - 1]), (x + 132, y + 12, 110, 39), "#f1f5f6")
        REGIONS["plate" + str(i)] = (x, y, 117, 61)
        REGIONS["cab" + str(i)] = (x + 122, y, 129, 61)
    for j, (label, bg) in enumerate([("秩父へ", "#2b8053"), ("川越散歩", "#bd504d")]):
        x = 514 + j * 254
        d.rectangle((x, 129, x + 250, 194), "#fff7e5")
        text(im, label, (x + 5, 138, 121, 35), bg, True)
        d.polygon([(x + 131, 183), (x + 166, 138), (x + 186, 157), (x + 214, 136), (x + 243, 183)], bg)
        d.line((x + 7, 183, x + 123, 183), bg, width=4)
        REGIONS["ad" + str(j)] = (x, 129, 251, 66)
    # Paired interlocking rings and green leaves on the Seibu emblem.
    for x in (93, 157):
        d.ellipse((x - 65, 253, x + 65, 411), outline="#0d78be", width=23)
    for s in (-1, 1):
        d.polygon([(125, 256), (125 + 94 * s, 207), (125 + 34 * s, 211), (125, 226)], "#00a066")
    text(im, "SEIBU", (19, 426, 215, 43), ink)
    REGIONS["logo"] = (0, 200, 250, 283)
    for j, (key, c, label) in enumerate(
        [
            ("women", "#de3879", "女性専用車"),
            ("reserved", "#1058a4", "優先席"),
            ("caution", "#e8be2e", "ドアにご注意"),
        ]
    ):
        x = 270 + j * 246
        d.rectangle((x, 204, x + 232, 310), c, outline="#dce4df", width=4)
        text(im, label, (x + 13, 220, 206, 47), "white" if j != 2 else "#423e33", True)
        for k in (276, 285, 294):
            d.rectangle((x + 19, k, x + 211, k + 3), "#ffebdd")
        REGIONS[key] = (x, 204, 233, 107)
    for j, key in enumerate(("route", "news")):
        x = 270 + j * 365
        d.rectangle((x, 326, x + 351, 502), "#d7dee1" if j == 0 else "#116ea1")
        text(
            im, "飯 能" if j == 0 else "西武鉄道", (x + 40, 340, 173, 50), ink if j == 0 else "white", True
        )
        d.line((x + 15, 447, x + 335, 447), "#01a2cb", width=9)
        for i in range(10):
            a = x + 26 + i * 33
            d.ellipse((a - 8, 439, a + 8, 455), "white", ink, width=3)
            d.rectangle((a - 9, 413, a + 9, 425), ink)
        REGIONS[key] = (x, 326, 352, 177)
    return im


def uv(key):
    x, y, w, h = REGIONS[key]
    u, v = (x + 0.5) / 1024, (y + 0.5) / 512
    a, b = (x + w - 0.5) / 1024, (y + h - 0.5) / 512
    return np.array([(u, b), (a, b), (a, v), (u, v)])


def materials(g):
    ids = {}
    g.j.setdefault("extensionsUsed", []).append("KHR_materials_anisotropy")
    g.j["samplers"].append(dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497))
    rng = np.random.default_rng(6)
    grain = rng.normal(0, 14, (256, 1)) + rng.normal(0, 5, (256, 256))
    texture = np.full((256, 256, 3), 255, np.uint8)
    texture[:, :, 1] = np.clip(180 + grain, 135, 237)
    brushed = g.image(Image.fromarray(texture), "PNG")
    g.j["textures"][brushed]["sampler"] = 1
    for key, params in PAINT.items():
        ids[key] = g.material(key, *params)
        mat = g.j["materials"][-1]
        pbr = mat["pbrMetallicRoughness"]
        if key in ("silver", "panel", "rib", "cooler"):
            pbr["metallicRoughnessTexture"] = {"index": brushed}
            pbr["roughnessFactor"] /= 0.706
        if key == "silver":
            mat["extensions"] = {"KHR_materials_anisotropy": {"anisotropyStrength": 0.54}}
        if key in GLAZING:
            mat.update(alphaMode="BLEND", doubleSided=True)
            pbr["baseColorFactor"][3] = GLAZING[key]
        if key in EMISSION:
            mat["emissiveFactor"] = EMISSION[key]
        if key in ("apron", "seal", "steel", "white", "linen", "roof", "silver", "panel", "cabMask", "recess"):
            mat["doubleSided"] = True
    # Roughness varies along the nap of the woven bench fabric.
    cloth = np.full((96, 96, 3), 255, np.uint8)
    cloth[:, :, 1] = np.clip(rng.normal(232, 13, (96, 96)), 192, 255)
    weave = g.image(Image.fromarray(cloth), "PNG")
    g.j["textures"][weave]["sampler"] = 1
    paint = g.j["materials"][ids["seat"]]["pbrMetallicRoughness"]
    paint["roughnessFactor"] = 1.0
    paint["metallicRoughnessTexture"] = {"index": weave}
    flecks = np.clip(rng.normal(230, 19, (128, 128)), 154, 255).astype(np.uint8)
    vinyl = g.image(Image.fromarray(np.repeat(flecks[..., None], 3, axis=2)), "PNG")
    g.j["textures"][vinyl]["sampler"] = 1
    for key in ("aisle", "floorSide"):
        g.j["materials"][ids[key]]["pbrMetallicRoughness"]["baseColorTexture"] = {"index": vinyl}
    for name, im in [("decal", stickers()), ("destination", matrix()),
                      ("smile", gradient()), ("sideGradient", gradient(side=True))]:
        ids[name] = g.material(name, rough=0.395)
        mat = g.j["materials"][-1]
        tex = {"index": g.image(im, "PNG")}
        mat["pbrMetallicRoughness"]["baseColorTexture"] = tex
        if name in ("decal", "sideGradient"):
            mat.update(alphaMode="MASK", alphaCutoff=0.4)
        elif name == "destination":
            mat.update(emissiveTexture=tex, emissiveFactor=[0.92, 0.948, 0.98])
        else:
            mat["doubleSided"] = True
    return ids
