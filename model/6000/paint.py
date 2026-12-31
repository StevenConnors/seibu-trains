"""Photographic colour estimates, procedural sticker sheet and matrix signs."""

from PIL import Image, ImageDraw, ImageFont
import numpy as np
from finishes import FINISHES

BASE = ("chrome", "steel", "tread", "seal", "cab", "cabTrim", "coupler", "under", "lens", "dial", "insul")
PAINT = {k: FINISHES[k] for k in BASE}
PAINT.update(
    {
        "equipment": ((0.073, 0.062, 0.058), 0.49, 0.46),
        "silver": ((0.566, 0.558, 0.559), 0.188, 0.89),
        "panel": ((0.448, 0.428, 0.416), 0.225, 0.894),
        "rib": ((0.739, 0.754, 0.78), 0.147, 0.92),
        "white": ((0.977, 0.976, 0.964), 0.219, 0.032),
        "pearl": ((0.904, 0.91, 0.913), 0.301, 0.115),
        "numeral": ((0.78, 0.797, 0.81), 0.269, 0.784),
        "blue": ((0.002, 0.009, 0.266), 0.263, 0.12),
        "stripe": ((0.005, 0.04, 0.549), 0.292, 0.16),
        "roof": ((0.232, 0.151, 0.11), 0.58, 0.46),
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
        "windscreen": ((0.061, 0.148, 0.169), 0.062, 0.39),
        "window": ((0.118, 0.162, 0.165), 0.078, 0.44),
        "linen": ((0.84, 0.817, 0.732), 0.485, 0.037),
        "floor": ((0.117, 0.123, 0.14), 0.593, 0.18),
        "seat": ((0.011, 0.021, 0.377), 0.566, 0.013),
        "priority": ((0.032, 0.184, 0.158), 0.78, 0.012),
        "gold": ((0.924, 0.364, 0.036), 0.527, 0.035),
        "cove": ((0.95, 0.927, 0.859), 0.37, 0.023),
    }
)
GLAZING = {"visor": 0.57, "windscreen": 0.539, "window": 0.539, "cover": 0.065}
EMISSION = {
    "linen": (0.168, 0.16, 0.144),
    "seat": (0.002, 0.003, 0.023),
    "floor": (0.026, 0.028, 0.034),
    "head": (1, 1, 0.92),
    "tail": (1, 0.003, 0.001),
    "cove": (0.942, 0.976, 1.0),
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
    im = Image.new("RGB", (768, 128), "#0b0f14")
    d = ImageDraw.Draw(im)
    d.rectangle((2, 3, 210, 124), "#ef3714")
    text(im, "急 行", (18, 9, 177, 74), "#fff5de", True)
    text(im, "EXP.", (67, 91, 81, 25), "#fff5de")
    text(im, "飯    能", (248, 9, 370, 73), "#eefaff", True)
    text(im, "HANNO", (330, 91, 199, 25), "#eefaff")
    for i in range(1, 768, 4):
        d.line((i, 0, i, 127), "#1b2025")
    for j in range(1, 128, 4):
        d.line((0, j, 767, j), "#181d21")
    return im


REGIONS = {}


def stickers():
    im = Image.new("RGBA", (1024, 512))
    d = ImageDraw.Draw(im)
    ink = "#064386"
    for i in range(1, 11):
        x, y = 256 * ((i - 1) % 4), 64 * ((i - 1) // 4)
        d.rectangle((x + 1, y + 1, x + 199, y + 60), "#bec3c5")
        text(im, str(6016 + (i % 10) * 100), (x + 12, y + 7, 176, 47), ink)
        REGIONS["plate" + str(i)] = (x, y, 200, 61)
        d.rectangle((x + 206, y + 2, x + 253, y + 60), "#323943")
        text(im, str(i), (x + 210, y + 11, 40, 38), "white")
        REGIONS["num" + str(i)] = (x + 206, y + 2, 48, 59)
    for j, (label, bg) in enumerate([("秩父へ", "#2b8053"), ("川越散歩", "#bd504d")]):
        x = 514 + j * 254
        d.rectangle((x, 129, x + 250, 194), "#fff7e5")
        text(im, label, (x + 5, 138, 121, 35), bg, True)
        d.polygon([(x + 131, 183), (x + 166, 138), (x + 186, 157), (x + 214, 136), (x + 243, 183)], bg)
        d.line((x + 7, 183, x + 123, 183), bg, width=4)
        REGIONS["ad" + str(j)] = (x, 129, 251, 66)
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
        if key in ("silver", "panel", "rib"):
            pbr["metallicRoughnessTexture"] = {"index": brushed}
            pbr["roughnessFactor"] /= 0.706
        if key in GLAZING:
            mat.update(alphaMode="BLEND", doubleSided=True)
            pbr["baseColorFactor"][3] = GLAZING[key]
        if key in EMISSION:
            mat["emissiveFactor"] = EMISSION[key]
        if key in ("apron", "seal", "steel", "white", "pearl", "linen", "roof", "silver", "panel"):
            mat["doubleSided"] = True
    # Roughness varies along the nap of the woven bench fabric.
    cloth = np.full((96, 96, 3), 255, np.uint8)
    cloth[:, :, 1] = np.clip(rng.normal(169, 28, (96, 96)), 77, 255)
    weave = g.image(Image.fromarray(cloth), "PNG")
    g.j["textures"][weave]["sampler"] = 1
    paint = g.j["materials"][ids["seat"]]["pbrMetallicRoughness"]
    paint["roughnessFactor"] = 0.644
    paint["metallicRoughnessTexture"] = {"index": weave}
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
