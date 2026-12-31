"""Painted steel, procedural ichimatsu tiles and LED destination textures."""

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from finishes import FINISHES
from spec import FORMATION, side_checks

IVORY = (244, 239, 221)
BLUE, GREEN = np.array((0, 84, 192)), np.array((0, 162, 90))
TEXTURED = {"sideChecks", "frontChecks", "shoulder", "destination", "decal", "aisle"}
GLAZING = {"window": 0.26, "windscreen": 0.37}
FONT_JA = "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf"
FONT_EN = "DejaVuSans-Bold.ttf"
ATLAS_SIZE = (768, 384)
CHECKS_ATLAS_SIZE = (1024, 724)
CHECKS_REGIONS = {(cab, i): ((i % 2) * 512 + 4, (i // 2 + 3 * cab) * 120 + 4, 504, 112)
                  for cab in (False, True) for i in range(5)}
REGIONS = {
    "local": (8, 8, 156, 120), "dest": (172, 8, 336, 120),
    "side": (8, 138, 448, 72), "interior": (8, 220, 448, 48),
    "symbol": (664, 8, 94, 111), "priority": (624, 218, 134, 50),
    "ad": (470, 140, 288, 65),
}
for i, (number, _) in enumerate(FORMATION):
    for j, suffix in enumerate(("Front", "Side")):
        REGIONS[number + suffix] = (8 + i * 126, 278 + j * 49, 116, 42)


def linear(rgb):
    x = np.asarray(rgb) / 255
    return tuple(np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4))


def blend(u):
    t = np.sin(np.pi * u) ** 2
    return BLUE + (GREEN - BLUE) * t[..., None]


def checks(width, height, extent, front=False):
    u, v = np.meshgrid((np.arange(width) + .5) / width, (np.arange(height) + .5) / height)
    x, z = u * extent, v * (.66 if front else .69)
    i, j = np.floor(x / .05), np.floor(z / .05)
    px, pz = np.abs(x % .05 - .025), np.abs(z % .05 - .025)
    dist = np.hypot(np.maximum(px - .019, 0), np.maximum(pz - .019, 0))
    a = np.clip((.0045 - dist) / .0027 + .5, 0, 1) * ((i + j) % 2 == 0)
    if front:
        bottom = .459 * np.sqrt(np.clip(1 - (np.abs(u - .5) / .473) ** 3.5, 0, 1))
        a *= np.clip((bottom - z) / .024, 0, 1)
    colors = np.array(IVORY) + (blend(u) - IVORY) * a[..., None]
    return Image.fromarray(colors.round().astype(np.uint8))


def side_texture():
    atlas = Image.new("RGB", CHECKS_ATLAS_SIZE, IVORY)
    for (cab, i), (x, y, w, h) in CHECKS_REGIONS.items():
        left, right = side_checks(cab, i)
        atlas.paste(checks(w, h, right - left), (x, y))
    return atlas


def shoulder():
    u, v = np.meshgrid(np.linspace(0, 1, 768), np.linspace(0, 1, 32))
    top = np.array((119, 200, 231))
    upper = .55 * (1 - v[..., None]) ** 2
    colors = blend(u) * (1 - upper) + top * upper
    return Image.fromarray(colors.round().astype(np.uint8))


def floor_speckle():
    rng = np.random.default_rng(8103)
    flecks = rng.normal(0, 4.0, (256, 256, 1))
    flecks += rng.choice((0, -12, 12), (256, 256, 1), p=(.90, .06, .04))
    return Image.fromarray(np.clip(np.array((180, 146, 108)) + flecks, 0, 255).astype(np.uint8))


def text_fit(im, at, label, size, font_path, fill):
    mask = Image.new("L", (1400, 180))
    draw = ImageDraw.Draw(mask)
    draw.text((4, 2), label, 255, font=ImageFont.truetype(font_path, 109))
    mask = mask.crop(mask.getbbox()).resize(size, Image.Resampling.LANCZOS)
    im.paste(fill, at, mask)


def atlases():
    signs = Image.new("RGB", ATLAS_SIZE, (7, 9, 10))
    labels = Image.new("RGBA", ATLAS_SIZE)
    ds, dl = ImageDraw.Draw(signs), ImageDraw.Draw(labels)
    for key, label, latin in (("local", "各 停", "LOCAL"), ("dest", "東村山", "HIGASHI-MURAYAMA"),
                              ("side", "各停 東村山", "LOCAL   HIGASHI-MURAYAMA"),
                              ("interior", "次は　東村山", "")):
        x, y, w, h = REGIONS[key]
        ds.rounded_rectangle((x, y, x + w - 1, y + h - 1), radius=7,
                             fill=(191, 42, 23) if key == "local" else (6, 7, 8))
        jp = (255, 208, 135) if key == "local" else (255, 170, 72)
        text_fit(signs, (x + w // 12, y + h // 8), label, (w * 5 // 6, h * 5 // 9), FONT_JA, jp)
        if latin:
            text_fit(signs, (x + w // 12, y + h * 3 // 4), latin,
                     (w * 5 // 6, h // 7), FONT_EN, (255, 223, 160))
        for line in range(y + 3, y + h - 2, 5):
            ds.line((x + 5, line, x + w - 5, line), fill=(108, 32, 21) if key == "local" else (38, 25, 16))
    for number, _ in FORMATION:
        for suffix, color in (("Front", (250, 249, 239, 255)), ("Side", (55, 65, 69, 255))):
            x, y, w, h = REGIONS[number + suffix]
            text_fit(labels, (x + 3, y + 3), number, (w - 6, h - 6), FONT_EN, color)
    x, y, w, h = REGIONS["symbol"]
    dl.ellipse((x + 17, y + 17, x + w - 18, y + w - 18), outline=(0, 122, 184), width=9)
    dl.ellipse((x + 28, y + 8, x + 44, y + 24), fill=(1, 160, 93))
    dl.ellipse((x + 48, y + 8, x + 64, y + 24), fill=(0, 132, 186))
    text_fit(labels, (x + 1, y + 83), "SEIBU", (w - 2, 20), FONT_EN, (22, 110, 173, 255))
    x, y, w, h = REGIONS["priority"]
    dl.rectangle((x, y, x + w - 1, y + h - 1), fill=(13, 86, 141))
    text_fit(labels, (x + 12, y + 4), "優先席", (w - 24, 26), FONT_JA, (255, 255, 255, 255))
    text_fit(labels, (x + 20, y + 33), "PRIORITY SEATS", (w - 40, 11), FONT_EN, (255, 255, 255, 255))
    x, y, w, h = REGIONS["ad"]
    dl.rectangle((x, y, x + w - 1, y + h - 1), fill=(232, 236, 229))
    dl.rectangle((x + 4, y + 6, x + w - 5, y + 24), fill=(36, 117, 133))
    dl.line((x + 12, y + 46, x + w - 13, y + 46), fill=(4, 159, 106), width=5)
    for a in np.linspace(x + 14, x + w - 14, 11):
        dl.ellipse((a - 3, y + 42, a + 3, y + 49), fill="white", outline=(46, 58, 61))
    return signs, labels


def uv(key):
    if isinstance(key, tuple):
        x, y, w, h = CHECKS_REGIONS[key[1:]]
        sw, sh = CHECKS_ATLAS_SIZE
    else:
        x, y, w, h = REGIONS[key]
        sw, sh = ATLAS_SIZE
    u, v, r, b = (x + .5) / sw, (y + .5) / sh, (x + w - .5) / sw, (y + h - .5) / sh
    return np.array(((u, b), (r, b), (r, v), (u, v)))


def materials(g):
    ids = {}
    colors = {
        "white": (IVORY, .34, .035), "liner": ((232, 232, 222), .54, .03),
        "mask": ((20, 23, 25), .35, .05), "roof": ((108, 113, 116), .68, .18),
        "ac": ((124, 127, 128), .58, .22), "grille": ((49, 45, 42), .67, .2),
        "apron": ((75, 76, 77), .58, .24), "steel": ((119, 123, 123), .42, .64),
        "sash": ((189, 190, 187), .38, .52), "strap": ((247, 246, 237), .51, .02),
        "chrome": ((195, 197, 195), .27, .76), "rib": ((160, 165, 168), .38, .68),
        "equipment": ((79, 76, 70), .68, .29), "cabTrim": ((52, 58, 60), .58, .14),
        "under": ((40, 38, 35), .84, .09), "weathered": ((77, 71, 64), .76, .11),
        "bogie": ((91, 94, 96), .58, .22), "bellows": ((152, 152, 147), .74, .10),
        "coupler": ((66, 66, 63), .46, .64), "porcelain": ((236, 233, 223), .37, .05),
        "signalYellow": ((255, 188, 15), .48, .17), "rubylens": ((87, 8, 14), .24, .28),
        "displayGlass": ((32, 39, 44), .18, .12),
        "gold": ((230, 154, 41), .43, .03), "yellow": ((248, 204, 29), .45, .04),
        "orange": ((243, 100, 23), .43, .08), "seal": ((32, 34, 34), .75, .04),
        "floor": ((104, 78, 60), .73, .03), "aisle": ((255, 255, 255), .68, .02),
        "seat": ((195, 24, 65), .79, .0), "priority": ((62, 65, 137), .73, .0),
        "window": ((47, 100, 103), .09, .08), "windscreen": ((36, 58, 71), .12, .08),
        "head": ((214, 211, 191), .23, .42), "tail": ((141, 17, 23), .26, .28),
        "inactive": ((86, 89, 87), .26, .42), "cove": ((248, 244, 233), .41, .04),
    }
    for key in ("tread", "cab"):
        ids[key] = g.material(key, *FINISHES[key])
    for key, (rgb, rough, metal) in colors.items():
        ids[key] = g.material(key, linear(rgb), rough, metal)
        mat = g.j["materials"][-1]
        if key in GLAZING or key == "displayGlass":
            mat.update(alphaMode="BLEND", doubleSided=True)
            mat["pbrMetallicRoughness"]["baseColorFactor"][3] = GLAZING.get(key, .20)
        if key in ("head", "tail", "cove", "seat", "liner", "floor", "aisle"):
            mat["emissiveFactor"] = {
                "head": [.82, .76, .64], "tail": [.69, .008, .004], "cove": [.88, .9, .92],
                "seat": [.027, .002, .008], "liner": [.085, .084, .077],
                "floor": [.02, .015, .013], "aisle": [.046, .029, .018],
            }[key]
    signs, labels = atlases()
    for key, tex in (("frontChecks", checks(864, 308, 2.62, front=True)), ("sideChecks", side_texture()),
                     ("shoulder", shoulder()), ("destination", signs), ("decal", labels)):
        ids[key] = g.material(key, rough=.34, metal=.035)
        mat = g.j["materials"][-1]
        tex_info = {"index": g.image(tex, "PNG")}
        mat["pbrMetallicRoughness"]["baseColorTexture"] = tex_info
        if key == "destination":
            mat.update(emissiveFactor=[.79, .76, .7], emissiveTexture=tex_info)
        if key == "decal":
            mat.update(alphaMode="MASK", alphaCutoff=.45)
    aisle = g.j["materials"][ids["aisle"]]["pbrMetallicRoughness"]
    aisle["baseColorTexture"] = {"index": g.image(floor_speckle(), "PNG")}
    return ids
