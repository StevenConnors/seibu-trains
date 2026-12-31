"""Photographic colour estimates, procedural sticker sheet and matrix signs."""

from PIL import Image, ImageDraw, ImageFont
import numpy as np
from finishes import FINISHES

BASE = ("chrome", "steel", "tread", "seal", "cab", "cabTrim", "coupler", "under", "lens", "dial", "insul")
PAINT = {k: FINISHES[k] for k in BASE}
PAINT.update(
    {
        "equipment": ((0.073, 0.062, 0.058), 0.49, 0.46),
        "silver": ((0.54, 0.56, 0.58), 0.195, 0.91),
        "cabSilver": ((0.20, 0.218, 0.232), 0.36, 0.52),
        "cowl": ((0.237, 0.257, 0.270), 0.30, 0.63),
        "step": ((0.19, 0.195, 0.201), 0.78, 0.35),
        "castSteel": ((0.15, 0.153, 0.146), 0.72, 0.68),
        "partition": ((0.40, 0.449, 0.418), 0.53, 0.06),
        "partitionGlass": ((0.14, 0.178, 0.162), 0.16, 0.12),
        "panel": ((0.448, 0.428, 0.416), 0.225, 0.894),
        "rib": ((0.739, 0.754, 0.78), 0.147, 0.92),
        "white": ((0.977, 0.976, 0.964), 0.219, 0.032),
        "pearl": ((0.904, 0.91, 0.913), 0.301, 0.115),
        "numeral": ((0.78, 0.797, 0.81), 0.269, 0.784),
        "blue": ((0.003, 0.114, 0.64), 0.28, 0.12),
        "louvre": ((0.005, 0.145, 0.72), 0.31, 0.12),
        "stripe": ((0.005, 0.04, 0.549), 0.292, 0.16),
        "roof": ((0.39, 0.40, 0.42), 0.54, 0.46),
        "teal": ((0.007, 0.198, 0.126), 0.36, 0.21),
        "rust": ((0.681, 0.122, 0.031), 0.53, 0.32),
        "apron": ((0.191, 0.221, 0.25), 0.365, 0.399),
        "lamp": ((0.010, 0.004, 0.006), 0.152, 0.28),
        "lampGlass": ((0.78, 0.84, 0.88), 0.078, 0.02),
        "ledGlass": ((0.52, 0.59, 0.63), 0.11, 0.09),
        "redGlass": ((0.32, 0.006, 0.008), 0.12, 0.08),
        "tailLens": ((0.291, 0.008, 0.008), 0.173, 0.125),
        "head": ((0.82, 0.82, 0.78), 0.143, 0.32),
        "tail": ((0.65, 0.003, 0.001), 0.203, 0.212),
        "screen": ((0.008, 0.017, 0.027), 0.195, 0.19),
        "visor": ((0.047, 0.211, 0.203), 0.093, 0.27),
        "cover": ((0.35, 0.40, 0.44), 0.048, 0.15),
        "windscreen": ((0.021, 0.044, 0.039), 0.105, 0.31),
        "window": ((0.118, 0.162, 0.165), 0.078, 0.44),
        "linen": ((0.84, 0.817, 0.732), 0.485, 0.037),
        "floor": ((0.51, 0.346, 0.162), 0.593, 0.04),
        "seat": ((0.78, 0.87, 1), 0.92, 0.0),
        "priority": ((0.55, 0.72, 0.89), 0.94, 0.0),
        "threshold": ((0.245, 0.25, 0.248), 0.70, 0.16),
        "diffuser": ((0.53, 0.54, 0.54), 0.56, 0.12),
        "gold": ((0.924, 0.364, 0.036), 0.527, 0.035),
        "cove": ((0.95, 0.927, 0.859), 0.37, 0.023),
    }
)
GLAZING = {"windscreen": 0.69, "window": 0.539, "partitionGlass": 0.53,
           "lampGlass": 0.12, "ledGlass": 0.19, "redGlass": 0.37}
GRAIN = ("silver", "panel", "rib", "castSteel", "step")
FABRIC = ("seat", "priority")
EMISSION = {
    "linen": (0.168, 0.16, 0.144),
    "seat": (0.002, 0.003, 0.023),
    "floor": (0.046, 0.026, 0.009),
    "head": (1, 1, 0.92),
    "tail": (1, 0.003, 0.001),
    "cove": (0.942, 0.976, 1.0),
    "gold": (0.23, 0.103, 0.004),
    "visor": (0.006, 0.054, 0.065),
}


def text(image, label, rect, color, ja=False, face="DejaVuSans-Bold.ttf"):
    x, y, w, h = rect
    font = ImageFont.truetype(
        "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf" if ja else face, 128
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
    text(im, "西武新宿", (229, 9, 513, 73), "#eefaff", True)
    text(im, "SEIBU-SHINJUKU", (280, 91, 409, 25), "#eefaff")
    for i in range(1, 768, 4):
        d.line((i, 0, i, 127), "#1b2025")
    for j in range(1, 128, 4):
        d.line((0, j, 767, j), "#181d21")
    return im


REGIONS = {}


def stickers():
    im = Image.new("RGBA", (1024, 1024))
    d = ImageDraw.Draw(im)
    ink = "#064386"
    for i in range(1, 11):
        x, y = 256 * ((i - 1) % 4), 64 * ((i - 1) // 4)
        d.rectangle((x + 1, y + 1, x + 199, y + 60), "#bec3c5")
        text(im, str(20001 + (i % 10) * 100), (x + 12, y + 7, 176, 47), ink)
        REGIONS["plate" + str(i)] = (x, y, 200, 61)
        d.rectangle((x + 206, y + 2, x + 253, y + 60), "#323943")
        text(im, str(i), (x + 210, y + 11, 40, 38), "white")
        REGIONS["num" + str(i)] = (x + 206, y + 2, 48, 59)
    for j, (label, bg) in enumerate([("秩父へ", "#2b8053"), ("川越散歩", "#bd504d")]):
        x = 514 + j * 254
        d.rectangle((x, 129, x + 250, 194), "#fff7e5")
        text(im, label, (x + 5, 138, 121, 35), bg, True)
        d.rectangle((x + 134, 129, x + 250, 194), bg)
        d.ellipse((x + 204, 137, x + 235, 168), "#ffe8a7")
        d.rounded_rectangle((x + 145, 157, x + 228, 182), radius=6, fill="#f7f0db")
        for off in (151, 168, 185, 202):
            d.rectangle((x + off, 160, x + off + 12, 169), "#395b6b")
        d.line((x + 7, 180, x + 113, 180), bg, width=2)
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
    for j, (key, number) in enumerate((("cabLead", "20101"), ("cabRear", "20001"))):
        x = 5 + j * 124
        text(im, number, (x + 13, 523, 90, 42), "white", face="DejaVuSans.ttf")
        REGIONS[key] = (x, 520, 118, 48)
    d.rectangle((274, 520, 334, 588), "#1255a5")
    d.ellipse((295, 527, 308, 540), "white")
    d.arc((284, 543, 316, 577), 276, 629, "white", 4)
    d.line([(302, 540), (299, 556), (313, 556), (323, 574), (329, 574)], "white", width=4)
    REGIONS["accessible"] = (274, 520, 61, 69)
    d.rectangle((350, 520, 410, 588), "#1255a5")
    d.pieslice((367, 534, 403, 561), 180, 270, fill="white")
    d.line([(357, 539), (362, 540), (368, 561), (402, 561), (405, 547)], "white", width=4)
    for x in (375, 394):
        d.ellipse((x - 4, 566, x + 4, 574), "white")
    REGIONS["stroller"] = (350, 520, 61, 69)
    for j, key in enumerate(("route", "header")):
        x = 270 + j * 365
        if key == "header":
            d.rectangle((x, 326, x + 351, 502), "#15181c")
            text(im, "つぎは 東村山", (x + 26, 370, 299, 76), "#ffad42", True)
            for col in range(x, x + 352, 6):
                d.line((col, 326, col, 502), "#292825")
            REGIONS[key] = (x, 326, 352, 177)
            continue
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
    u, v = (x + 0.5) / 1024, (y + 0.5) / 1024
    a, b = (x + w - 0.5) / 1024, (y + h - 0.5) / 1024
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
        if key in GRAIN:
            pbr["metallicRoughnessTexture"] = {"index": brushed}
            pbr["roughnessFactor"] = min(pbr["roughnessFactor"] / 0.706, 1)
        if key in GLAZING:
            mat.update(alphaMode="BLEND", doubleSided=True)
            pbr["baseColorFactor"][3] = GLAZING[key]
        if key in EMISSION:
            mat["emissiveFactor"] = EMISSION[key]
        if key in ("apron", "seal", "steel", "white", "pearl", "linen", "roof", "silver", "panel", "stripe"):
            mat["doubleSided"] = True
    y, x = np.indices((128, 128))
    dots = ((x - 5 - 8 * (y // 16 % 2)) % 16 - 8) ** 2 + ((y - 3) % 16 - 8) ** 2 < 9
    cloth = np.where(dots[..., None], [75, 139, 217], [19, 53, 145])
    cloth = np.clip(cloth + rng.normal(0, 4, (128, 128, 1)), 0, 255).astype("uint8")
    weave = g.image(Image.fromarray(cloth), "PNG")
    g.j["textures"][weave]["sampler"] = 1
    for key in FABRIC:
        g.j["materials"][ids[key]]["pbrMetallicRoughness"]["baseColorTexture"] = {"index": weave}
    for name, im in [("decal", stickers()), ("destination", matrix().resize((1024, 128)))]:
        ids[name] = g.material(name, rough=0.395)
        mat = g.j["materials"][-1]
        tex = {"index": g.image(im, "PNG")}
        mat["pbrMetallicRoughness"]["baseColorTexture"] = tex
        if name == "decal":
            mat.update(alphaMode="MASK", alphaCutoff=0.4)
        else:
            mat.update(emissiveTexture=tex, emissiveFactor=[0.92, 0.948, 0.98])
    return ids
