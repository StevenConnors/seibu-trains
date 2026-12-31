"""Photographic colour estimates, procedural sticker sheet and matrix signs."""

from PIL import Image, ImageDraw, ImageFont
import numpy as np
from finishes import FINISHES


def linear(rgb):
    return tuple(((int(rgb[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (0, 2, 4))

BASE = ("chrome", "steel", "tread", "seal", "cab", "cabTrim", "coupler", "under", "lens", "dial", "insul")
PAINT = {k: FINISHES[k] for k in BASE}
PAINT.update(
    {
        "equipment": ((0.073, 0.062, 0.058), 0.49, 0.46),
        "yellow": (linear("EDBA24"), 0.16, 0.04),
        "aerial": (linear("5A8A9A"), 0.39, 0.13),
        "aluminium": (linear("BBC0C2"), 0.36, 0.55),
        "stainless": ((0.70, 0.71, 0.72), 0.22, 0.95),
        "reflector": ((0.88, 0.89, 0.9), 0.12, 0.87),
        "bulb": ((0.73, 0.73, 0.68), 0.15, 0.29),
        "draft": (linear("434545"), 0.42, 0.79),
        "mask": ((0.002, 0.0023, 0.0024), 0.23, 0.05),
        "panelSeam": (linear("967521"), 0.38, 0.14),
        "kickplate": (linear("BDA981"), 0.41, 0.52),
        "ceramic": (linear("F6F4ED"), 0.23, 0),
        "horn": (linear("DE521D"), 0.42, 0.05),
        "silver": ((0.566, 0.558, 0.559), 0.188, 0.89),
        "panel": ((0.448, 0.428, 0.416), 0.225, 0.894),
        "rib": ((0.739, 0.754, 0.78), 0.147, 0.92),
        "white": ((0.977, 0.976, 0.964), 0.219, 0.032),
        "pearl": ((0.904, 0.91, 0.913), 0.301, 0.115),
        "numeral": ((0.78, 0.797, 0.81), 0.269, 0.784),
        "blue": ((0.002, 0.009, 0.266), 0.263, 0.12),
        "stripe": ((0.005, 0.04, 0.549), 0.292, 0.16),
        "roof": (linear("6D6C68"), 0.78, 0.11),
        "teal": ((0.007, 0.198, 0.126), 0.36, 0.21),
        "rust": ((0.681, 0.122, 0.031), 0.53, 0.32),
        "apron": ((0.191, 0.221, 0.25), 0.365, 0.399),
        "lamp": ((0.010, 0.004, 0.006), 0.152, 0.28),
        "tailLens": ((0.291, 0.008, 0.008), 0.173, 0.125),
        "head": ((0.82, 0.82, 0.78), 0.143, 0.32),
        "tail": ((0.65, 0.003, 0.001), 0.203, 0.212),
        "screen": ((0.008, 0.017, 0.027), 0.195, 0.19),
        "visor": ((0.026, 0.028, 0.03), 0.11, 0.05),
        "cover": ((0.87, 0.9, 0.92), 0.09, 0.0),
        "cabGlass": ((0.54, 0.61, 0.63), 0.085, 0.0),
        "windscreen": ((0.061, 0.148, 0.169), 0.062, 0.39),
        "window": ((0.079, 0.089, 0.093), 0.111, 0.22),
        "linen": ((0.84, 0.817, 0.732), 0.485, 0.037),
        "floor": (linear("827264"), 0.34, 0.08),
        "seat": (linear("BE371C"), 0.89, 0),
        "priority": ((0.032, 0.184, 0.158), 0.78, 0.012),
        "gold": (linear("E5C210"), 0.53, 0.035),
        "cove": ((0.97, 0.926, 0.83), 0.37, 0.023),
    }
)
GLAZING = {"visor": 0.38, "cabGlass": 0.16, "window": 0.44, "cover": 0.105}
BRUSHED = ("silver", "panel", "rib", "stainless")
MOTTLED = ("equipment", "draft")
EMISSION = {
    "linen": (0.168, 0.16, 0.144),
    "seat": (0.009, 0.0014, 0.0004),
    "floor": (0.019, 0.013, 0.008),
    "head": (1, 1, 0.92),
    "tail": (1, 0.003, 0.001),
    "cove": (1.0, 0.88, 0.72),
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
    mask = Image.new("RGB", (768, 288), "black")
    text(mask, "国分寺", (39, 19, 690, 168), "white", True)
    text(mask, "KOKUBUNJI", (82, 214, 604, 51), "white")
    samples = np.asarray(mask.convert("L").resize((128, 48), Image.Resampling.BOX))
    im = Image.new("RGB", mask.size, "black")
    d = ImageDraw.Draw(im)
    for y, x in np.argwhere(samples > 106):
        a, b = x * 6, y * 6
        d.rectangle((a + 1, b + 1, a + 4, b + 4), "#f0f5ff")
    return im


REGIONS = {}


def stickers():
    im = Image.new("RGBA", (1024, 512))
    d = ImageDraw.Draw(im)
    ink = "#064386"
    for i, number in enumerate((9102, 9202, 9902, 9002), 1):
        x, y = 256 * ((i - 1) % 4), 64 * ((i - 1) // 4)
        text(im, str(number), (x + 12, y + 7, 176, 47), "#f9fafb")
        text(im, str(number), (x + 12, y + 72, 176, 47), "#282419")
        REGIONS["cab" + str(i)] = (x, y, 200, 61)
        REGIONS["side" + str(i)] = (x, y + 65, 200, 61)
    for j, (label, bg) in enumerate([("秩父へ", "#2b8053"), ("川越散歩", "#bd504d")]):
        x = 514 + j * 254
        d.rectangle((x, 129, x + 250, 194), "#fff7e5")
        text(im, label, (x + 5, 138, 121, 35), bg, True)
        d.polygon([(x + 131, 183), (x + 166, 138), (x + 186, 157), (x + 214, 136), (x + 243, 183)], bg)
        d.line((x + 7, 183, x + 123, 183), bg, width=4)
        REGIONS["ad" + str(j)] = (x, 129, 251, 66)
    d.rounded_rectangle((0, 200, 249, 482), 5, fill="#f8f8f5", outline="#c2c7c8", width=2)
    # Paired interlocking rings and green leaves on the Seibu emblem.
    for x in (95, 155):
        d.ellipse((x - 79, 256, x + 79, 408), outline="#0086cb", width=23)
    for s in (-1, 1):
        d.polygon([(125, 256), (125 + 94 * s, 207), (125 + 34 * s, 211), (125, 226)], "#00a066")
    text(im, "西武鉄道", (15, 426, 220, 51), ink, True)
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
            im, "多摩湖線" if j == 0 else "西武鉄道", (x + 40, 340, 173, 50), ink if j == 0 else "white", True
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
    g.j["samplers"].append(dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497))
    rng = np.random.default_rng(6)
    grain = rng.normal(0, 14, (256, 1)) + rng.normal(0, 5, (256, 256))
    texture = np.full((256, 256, 3), 255, np.uint8)
    texture[:, :, 1] = np.clip(205 + grain * 0.73, 164, 243)
    brushed = g.image(Image.fromarray(texture), "PNG")
    g.j["textures"][brushed]["sampler"] = 1
    roughness = np.full((64, 64, 3), 255, np.uint8)
    patches = np.clip(rng.normal(209, 19, (8, 8)), 175, 244).astype(np.uint8)
    roughness[:, :, 1] = np.asarray(Image.fromarray(patches).resize((64, 64), Image.Resampling.BICUBIC))
    cast = g.image(Image.fromarray(roughness), "PNG")
    g.j["textures"][cast]["sampler"] = 1
    for key, params in PAINT.items():
        ids[key] = g.material(key, *params)
        mat = g.j["materials"][-1]
        pbr = mat["pbrMetallicRoughness"]
        if key in BRUSHED:
            pbr["metallicRoughnessTexture"] = {"index": brushed}
            pbr["roughnessFactor"] /= 0.804
        if key in MOTTLED:
            pbr["metallicRoughnessTexture"] = {"index": cast}
            pbr["roughnessFactor"] /= 0.82
        if key == "yellow":
            mat["extensions"] = {"KHR_materials_clearcoat": {"clearcoatFactor": 0.9, "clearcoatRoughnessFactor": 0.15}}
            g.j.setdefault("extensionsUsed", []).append("KHR_materials_clearcoat")
        if key in GLAZING:
            mat.update(alphaMode="BLEND", doubleSided=True)
            pbr["baseColorFactor"][3] = GLAZING[key]
        if key in EMISSION:
            mat["emissiveFactor"] = EMISSION[key]
        if key in ("yellow", "apron", "seal", "steel", "white", "pearl", "linen", "roof", "silver", "panel", "stainless"):
            mat["doubleSided"] = True
    # Roughness varies along the nap of the woven bench fabric.
    cloth = np.full((96, 96, 3), 255, np.uint8)
    cloth[:, :, 1] = np.clip(rng.normal(234, 4, (96, 96)), 220, 246)
    nap = np.clip(rng.normal(237, 8, (96, 96)), 211, 255).astype(np.uint8)
    weave = g.image(Image.fromarray(cloth), "PNG")
    g.j["textures"][weave]["sampler"] = 1
    paint = g.j["materials"][ids["seat"]]["pbrMetallicRoughness"]
    paint["roughnessFactor"] = 0.97
    paint["metallicRoughnessTexture"] = {"index": weave}
    paint["baseColorTexture"] = {"index": g.image(Image.fromarray(nap).convert("RGB"), "PNG")}
    g.j["textures"][-1]["sampler"] = 1
    for name, im in [("decal", stickers()), ("destination", matrix())]:
        ids[name] = g.material(name, rough=0.395)
        mat = g.j["materials"][-1]
        tex = {"index": g.image(im, "PNG")}
        mat["pbrMetallicRoughness"]["baseColorTexture"] = tex
        if name == "decal":
            mat.update(alphaMode="MASK", alphaCutoff=0.4)
        else:
            mat.update(emissiveTexture=tex, emissiveFactor=[0.92, 0.948, 0.98])
    return ids
