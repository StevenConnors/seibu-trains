"""Linear PBR colour estimates, number plates and bilingual pixel displays."""

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from finishes import FINISHES

NUMBERS = (2093, 2193, 2194, 2293, 2294, 2393, 2394, 2094)
BRUSHED = {"doorSteel"}
FABRIC = {"seat", "priority"}
FLOORING = {"floor", "floorEdge"}
PAINT = {k: FINISHES[k] for k in ("chrome", "steel", "tread", "seal", "cab", "cabTrim",
                                  "coupler", "under", "lens", "dial", "insul")}
PAINT.update({
    "yellow": ((0.94, 0.525, 0.009), 0.235, 0.035),
    "cornerSeam": ((0.69, 0.39, 0.018), 0.30, 0.08),
    "doorSteel": ((0.70, 0.675, 0.634), 0.231, 0.91),
    "interiorSteel": ((0.475, 0.49, 0.471), 0.32, 0.65),
    "cheek": ((0.51, 0.505, 0.498), 0.36, 0.82),
    "equipment": ((0.119, 0.089, 0.068), 0.60, 0.27),
    "coupler": ((0.069, 0.066, 0.058), 0.43, 0.60),
    "panel": ((0.794, 0.795, 0.753), 0.46, 0.08),
    "silver": ((0.77, 0.745, 0.654), 0.42, 0.16),
    "rib": ((0.54, 0.55, 0.54), 0.28, 0.75),
    "white": ((0.95, 0.95, 0.91), 0.26, 0.03),
    "roof": ((0.176, 0.18, 0.176), 0.66, 0.11),
    "roofBox": ((0.369, 0.356, 0.330), 0.48, 0.37),
    "roofMount": ((0.145, 0.148, 0.139), 0.54, 0.26),
    "apron": ((0.126, 0.149, 0.177), 0.41, 0.15),
    "wiper": ((0.032, 0.037, 0.035), 0.36, 0.34),
    "lamp": ((0.014, 0.017, 0.018), 0.29, 0.22),
    "tailLens": ((0.160, 0.019, 0.019), 0.25, 0.13),
    "head": ((0.94, 0.846, 0.66), 0.16, 0.22),
    "dormantHead": ((0.475, 0.483, 0.474), 0.20, 0.69),
    "tail": ((0.57, 0.019, 0.019), 0.23, 0.20),
    "screen": ((0.020, 0.031, 0.036), 0.24, 0.19),
    "windowEdge": ((0.022, 0.026, 0.022), 0.27, 0.23),
    "windscreen": ((0.025, 0.051, 0.050), 0.087, 0.42),
    "window": ((0.073, 0.104, 0.104), 0.092, 0.33),
    "doorGlass": ((0.050, 0.068, 0.070), 0.10, 0.36),
    "linen": ((0.786, 0.784, 0.695), 0.49, 0.03),
    "floor": ((0.191, 0.183, 0.173), 0.61, 0.03),
    "floorEdge": ((0.081, 0.081, 0.078), 0.63, 0.03),
    "seat": ((0.040, 0.192, 0.328), 0.88, 0.01),
    "priority": ((0.25, 0.045, 0.20), 0.70, 0.01),
    "gold": ((0.91, 0.59, 0.052), 0.52, 0.04),
    "cove": ((0.94, 0.927, 0.859), 0.37, 0.02),
})
GLAZING = {"windscreen": 0.68, "window": 0.32, "doorGlass": 0.47}
EMISSION = {"head": (0.62, 0.42, 0.23), "tail": (0.57, 0.004, 0.004),
            "cove": (0.65, 0.63, 0.58), "seat": (0.002, 0.008, 0.016),
            "floor": (0.012, 0.012, 0.011), "linen": (0.029, 0.027, 0.023)}
REGIONS = {
    "express": (0, 0, 240, 104), "shin": (249, 0, 264, 122),
    "sideLED": (522, 0, 351, 77), "interiorLED": (532, 90, 250, 56),
    "logo": (0, 280, 129, 147), "access": (138, 280, 85, 147),
    "caution": (235, 280, 168, 60), "reserved": (235, 352, 168, 83),
    "ad0": (415, 280, 285, 73), "ad1": (415, 369, 285, 73),
    "local": (0, 280, 240, 104), "kawagoe": (249, 280, 264, 122),
    "doorNotice": (727, 284, 50, 60), "maker": (791, 282, 105, 48),
}
for j in range(4):
    REGIONS["door" + str(j+1)] = (716+j*71, 374, 63, 23)
for i, number in enumerate(NUMBERS):
    REGIONS["side" + str(number)] = (i * 127, 156, 119, 39)
    REGIONS["front" + str(number)] = (i * 127, 209, 112, 47)


def text(im, label, rect, color, ja=False):
    x, y, w, h = rect
    font = ImageFont.truetype(
        "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf" if ja else "DejaVuSans-Bold.ttf", 100
    )
    mask = Image.new("L", (1200, 190))
    ImageDraw.Draw(mask).text((7, 0), label, 255, font=font)
    mask = mask.crop(mask.getbbox()).resize((w, h), Image.Resampling.LANCZOS)
    im.paste(color, (x, y, x + w, y + h), mask)


def signs():
    im = Image.new("RGB", (1024, 512), "#0d1111")
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((14, 8, 227, 95), 4, fill="#641d18")
    text(im, "急 行", (35, 12, 170, 50), "#e19b71", True)
    text(im, "EXP.", (86, 73, 68, 17), "#e6ab85")
    text(im, "西武新宿", (267, 14, 226, 59), "#cccac0", True)
    text(im, "SEIBU-SHINJUKU", (271, 82, 218, 20), "#c9c9be")
    text(im, "各 停", (35, 290, 170, 50), "#c49779", True)
    text(im, "LOCAL", (80, 350, 80, 17), "#c49779")
    text(im, "本川越", (275, 294, 212, 59), "#cccac0", True)
    text(im, "HON-KAWAGOE", (278, 362, 206, 20), "#c9c9be")
    d.rectangle((529, 7, 619, 68), fill="#651e18")
    text(im, "急行", (537, 10, 74, 35), "#e6ab85", True)
    text(im, "EXP.", (553, 50, 40, 13), "#fff4db")
    text(im, "西武新宿", (646, 10, 181, 37), "#fff2e9", True)
    text(im, "SEIBU-SHINJUKU", (650, 51, 172, 16), "#fff2e9")
    text(im, "次は 高田馬場", (541, 101, 221, 32), "#f8a232", True)
    for key in ("express", "shin", "local", "kawagoe", "sideLED", "interiorLED"):
        x, y, w, h = REGIONS[key]
        for u in range(x + 2, x + w, 4):
            d.line((u, y, u, y + h - 1), fill="#2a241e", width=1)
        for v in range(y + 2, y + h, 4):
            d.line((x, v, x + w - 1, v), fill="#2a241e", width=1)
    return im


def stickers():
    im = Image.new("RGBA", (1024, 512))
    d = ImageDraw.Draw(im)
    for number in NUMBERS:
        x, y, w, h = REGIONS["side" + str(number)]
        d.rectangle((x + 2, y + 2, x + w - 3, y + h - 3), fill="#a1a09a", outline="#787875", width=2)
        text(im, str(number), (x + 13, y + 7, w - 26, h - 14), "#20232a")
        x, y, w, h = REGIONS["front" + str(number)]
        text(im, str(number), (x + 4, y + 4, w - 8, h - 8), "#f1f0e7")
    d.rounded_rectangle((4, 283, 124, 422), fill="#f4f1df", radius=3)
    for x in (48, 77):
        d.ellipse((x - 28, 323, x + 28, 380), outline="#1388c0", width=7)
    d.polygon([(62, 326), (35, 303), (55, 305), (64, 314), (75, 305), (94, 303)], fill="#159b87")
    text(im, "西武鉄道", (15, 389, 99, 19), "#25415d", True)
    for i, pic in enumerate(("♿", "A")):
        x, y = 151, 287 + 65*i
        d.rounded_rectangle((x, y, x + 59, y + 58), radius=3, fill="#1b68ad")
        text(im, pic, (x + 9, y + 8, 41, 45), "white")
        if i == 1:
            d.rectangle((x+7, y+7, x+53, y+47), fill="#1b68ad")
            d.pieslice((x+17, y+8, x+46, y+38), 180, 270, fill="white")
            d.line((x+13, y+21, x+19, y+42, x+44, y+42, x+49, y+24), fill="white", width=5)
            for dx in (20, 42):
                d.ellipse((x+dx-4, y+43, x+dx+4, y+51), fill="white")
    for key, label, color in [("caution", "ドアにご注意", "#eaeae0"), ("reserved", "優先席", "#1d59a3"),
                              ("ad0", "西武線でおでかけ", "#f4eee1"), ("ad1", "お客さまへのご案内", "#ebefe5")]:
        x, y, w, h = REGIONS[key]
        d.rectangle((x + 1, y + 1, x + w - 2, y + h - 2), fill=color)
        text(im, label, (x + 9, y + 9, w - 18, int(h * 0.48)), "#26494e" if key != "reserved" else "white", True)
    d.rectangle((729, 286, 774, 341), fill="#ecede6")
    d.polygon([(752, 291), (735, 319), (770, 319)], fill="#dea532")
    text(im, "注意", (733, 322, 37, 14), "#283738", True)
    d.rectangle((792, 283, 894, 327), fill="#8e8f87", outline="#5e625b", width=2)
    text(im, "西武鉄道", (801, 290, 86, 16), "#151c1c", True)
    for j in range(4):
        x, y, w, h = REGIONS["door" + str(j+1)]
        d.rectangle((x+1, y+1, x+w-2, y+h-2), fill="#ecece1")
        text(im, f"{j+1}  A", (x+7, y+4, w-14, h-8), "#3d5861")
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
    grain = rng.normal(0, 16, (1, 128)) + rng.normal(0, 4, (128, 128))
    texture = np.full((128, 128, 3), 255, np.uint8)
    texture[:, :, 1] = np.clip(183 + grain, 126, 244)
    brushed = g.image(Image.fromarray(texture), "PNG")
    g.j["textures"][brushed]["sampler"] = 1
    mottling = Image.fromarray(np.uint8(rng.uniform(55, 245, (32, 32))))
    mottling = np.asarray(mottling.resize((128, 128), Image.Resampling.BICUBIC), dtype=float)
    fabric = g.image(Image.fromarray(np.uint8(np.clip(204 + 0.43*(mottling - 150)
                     + rng.normal(0, 12, mottling.shape), 130, 255))), "PNG")
    speckle = g.image(Image.fromarray(np.uint8(np.clip(rng.normal(223, 15, (128, 128))
                      - 34*(rng.random((128, 128)) < 0.16), 125, 255))), "PNG")
    for texture_id in (fabric, speckle):
        g.j["textures"][texture_id]["sampler"] = 1
    for key, params in PAINT.items():
        ids[key] = g.material(key, *params)
        mat = g.j["materials"][-1]
        pbr = mat["pbrMetallicRoughness"]
        if key in BRUSHED:
            pbr["metallicRoughnessTexture"] = {"index": brushed}
            pbr["roughnessFactor"] /= 0.72
        if key in FABRIC | FLOORING:
            pbr["baseColorTexture"] = {"index": fabric if key in FABRIC else speckle}
        if key in GLAZING:
            mat.update(alphaMode="BLEND", doubleSided=True)
            pbr["baseColorFactor"][3] = GLAZING[key]
        if key in EMISSION:
            mat["emissiveFactor"] = EMISSION[key]
        if key in ("seat", "priority", "apron", "yellow", "seal", "steel", "linen", "roof", "interiorSteel", "panel"):
            mat["doubleSided"] = True
    display = g.image(signs(), "PNG")
    for name in ("decal", "destination", "display"):
        ids[name] = g.material(name, rough=0.42)
        mat = g.j["materials"][-1]
        tex = {"index": g.image(stickers(), "PNG") if name == "decal" else display}
        mat["pbrMetallicRoughness"]["baseColorTexture"] = tex
        if name == "decal":
            mat.update(alphaMode="MASK", alphaCutoff=0.38)
        else:
            mat.update(emissiveTexture=tex, emissiveFactor=[0.37, 0.35, 0.33])
    return ids
