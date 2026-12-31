"""Paint layout in side elevation and original redraws of the various signboards."""

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from finishes import FINISHES, signs, lettering


# Sampling the last column gives the constant-width bands on the middle cars.
def wrap_uv(x, z, lead):
    u = np.minimum(x / 4.8, 1) if lead else np.ones_like(x)
    return np.stack(np.broadcast_arrays(u, (3.75 - z) / 3.0), axis=-1)


def paint(classic):
    scale = 512
    image = Image.new("RGB", (round(4.8 * scale), 3 * scale), "#ffe4b0" if classic else "#c7c8d0")
    pen = ImageDraw.Draw(image)

    def polygon(color, *points):
        pen.polygon([(round(x * scale), round((3.75 - z) * scale)) for x, z in points], color)

    def band(color, bottom, top, start=0, lean=0):
        polygon(color, (start, bottom), (5, bottom), (5, top), (start + lean, top))

    # Nose stripe turns up at the corners, then runs along the eaves.
    if classic:
        red = "#d0091a"
        band(red, 1.24, 1.535, 0.74, 0.15)
        band(red, 3.276, 3.35, 1.20, 0.04)
        polygon(
            red,
            (0, 1.552),
            (0.18, 1.552),
            (0.29, 1.584),
            (0.4, 1.68),
            (0.52, 1.85),
            (1.278, 3.281),
            (1.292, 3.35),
            (1.196, 3.35),
            (1.118, 3.247),
            (0.948, 2.94),
            (0, 2.94),
        )
        polygon(
            "#565862",
            (0, 1.761),
            (0.32, 1.761),
            (0.43, 1.813),
            (0.499, 1.919),
            (1.113, 3.152),
            (1.01, 3.152),
            (0.908, 2.93),
            (0, 2.93),
        )
        for z in np.arange(1.795, 2.326, 0.065):
            edge = min(0.47 + (z - 1.90) * 0.45, 0.37 + (z - 1.79) * 1.34)
            polygon("#dbdce1", (0, z), (edge, z), (edge + 0.01, z + 0.024), (0, z + 0.024))
    else:
        band("#9695a5", 1.565, 3.208)
        polygon("#464353", (0, 1.762), (0.30, 1.762), (0.43, 1.812), (1.129, 3.18), (0, 3.31))
        band("#d5233b", 1.755, 1.884, 3.781, 0.046)
        band("#bfbfcd", 1.884, 1.908, 3.827, 0.009)
        band("#50505e", 1.908, 2.914, 3.836, 0.396)
    return image


def italic(size, text, color):
    layer = Image.new("RGBA", size)
    font = ImageFont.truetype("LiberationSans-BoldItalic.ttf", 135)
    mask = Image.new("L", (int(font.getlength(text)) + 48, 210))
    ImageDraw.Draw(mask).text((16, 12), text, font=font, fill=255)
    layer.paste(color, (0, 0, *size), mask.crop(mask.getbbox()).resize(size, Image.Resampling.LANCZOS))
    return layer


def nra():
    im = Image.new("RGBA", (768, 270))
    pen = ImageDraw.Draw(im)
    white = "#e9edf3"
    # Geometric strokes of the italic, striped monogram.
    pen.polygon(
        [
            (30, 187),
            (138, 6),
            (224, 6),
            (227, 129),
            (301, 6),
            (364, 6),
            (255, 187),
            (171, 187),
            (165, 70),
            (95, 187),
        ],
        white,
    )
    pen.polygon(
        [
            (280, 187),
            (341, 85),
            (463, 85),
            (487, 69),
            (484, 55),
            (471, 50),
            (362, 50),
            (388, 6),
            (515, 6),
            (541, 17),
            (550, 37),
            (540, 71),
            (520, 94),
            (478, 111),
            (489, 125),
            (485, 187),
            (420, 187),
            (426, 143),
            (413, 130),
            (383, 130),
            (348, 187),
        ],
        white,
    )
    pen.polygon([(464, 187), (661, 6), (749, 6), (735, 187), (667, 187), (681, 58), (548, 187)], white)
    for y, h in [(17, 4), (30, 5), (47, 6), (69, 7), (96, 8), (129, 9)]:
        pen.rectangle((0, y, 768, y + h), fill=(0, 0, 0, 0))
    im.alpha_composite(italic((714, 48), "NEW RED ARROW", "#ed3353"), (8, 207))
    return im


def decals(classic):
    logo = next(signs())[1]
    if not classic:
        logo.paste("#ffffff", (0, 0, *logo.size), logo.getchannel("A"))
    yield "seibu", logo
    badge = Image.new("RGBA", (768, 296))
    if classic:
        badge.alpha_composite(italic((517, 70), "RED ARROW", "#941528"), (217, 51))
        badge.alpha_composite(italic((368, 70), "CLASSIC", "#941528"), (343, 169))
    else:
        badge.alpha_composite(nra(), (0, 22))
    yield "wordmark", badge

    headrest = Image.new("RGBA", (512, 64))
    headrest.alpha_composite(italic((114, 32), "NRA", "#c24558"), (199, 3))
    pen = ImageDraw.Draw(headrest)
    for x in [0, 328]:
        pen.line((x, 23, x + 184, 23), "#c24558", 3)
    lettering(headrest, "NEW RED ARROW", (183, 39, 146, 13), "#c24558")
    yield "cloth", headrest

    for front in (True, False):
        display = Image.new("RGB", (640, 240), "#101016")
        lettering(display, "特急", (89, 84, 166, 94), "#e41938", True)
        lettering(display, "Ltd. Exp.", (104, 185, 142, 24), "#e41938")
        lettering(display, "小江戸" if front else "西武新宿", (267, 82, 287, 96), "#fffae2", True)
        lettering(
            display,
            "Koedo" if front else "Seibu-Shinjuku",
            (344 if front else 286, 183, 130 if front else 238, 23),
            "#fff8e2",
        )
        yield "destination" if front else "display", display

    for i in range(1, 8):
        panel = Image.new("RGBA", (256, 64))
        lettering(panel, f"10{i}08", (9, 3, 238, 58), "#282832")
        yield f"fleet{i}", panel
        number = Image.new("RGBA", (92, 210))
        pen = ImageDraw.Draw(number)
        pen.rectangle((0, 0, 91, 111), "#282636")
        lettering(number, str(i), (24, 12, 46, 83), "#ffffff")
        pen.ellipse((7, 126, 85, 204), fill="#f7f4e5", outline="#bc1b28", width=10)
        pen.rectangle((23, 162, 65, 168), "#1a1b21")
        pen.line((16, 136, 75, 194), "#ba1829", 9)
        yield f"number{i}", number
    access = Image.new("RGB", (128, 128), "#184e96")
    lettering(access, "♿", (12, 10, 104, 107), "#ffffff")
    yield "access", access

    information = Image.new("RGB", (576, 116), "#101012")
    lettering(information, "特急 小江戸", (64, 24, 221, 64), "#d07d27", True)
    lettering(information, "西武新宿", (322, 24, 181, 64), "#94dd66", True)
    yield "information", information
    notice = Image.new("RGB", (176, 255), "#fcf0d8")
    draw = ImageDraw.Draw(notice)
    draw.rectangle((0, 0, 175, 126), "#7aafb9")
    draw.polygon([(0, 128), (0, 90), (44, 42), (98, 114), (147, 62), (176, 87), (176, 128)], "#305c71")
    lettering(notice, "川越", (44, 154, 88, 40), "#233348", True)
    lettering(notice, "KAWAGOE", (27, 211, 122, 16), "#233348")
    yield "notice", notice


def rgb(code):
    return (np.array(list(bytes.fromhex(code))) / 255) ** 2.2


def fabric():
    # Alternating indigo and rusty flecks in a staggered woven repeat.
    y, x = np.indices((576, 320))
    row = y // 9
    dx = (x + row * 4) % 10 - 5
    dy = y % 9 - 4
    cloth = np.empty((576, 320, 3))
    cloth[:] = [45, 54, 108]
    cloth[dx**2 + dy**2 < 11] = [34, 39, 77]
    cloth[(dx == 1) & (dy < 1)] = [101, 51, 74]
    cloth += np.where(((x + y) % 4 < 2), 7, -7)[..., None]
    return Image.fromarray(cloth.astype("uint8"))


def materials(g, classic):
    ids = {}
    colors = {
        "paint": ("ffffff", 0.18, 0.31),
        "apron": ("dcdfed", 0.285, 0.20),
        "trim": ("c6c6cd" if classic else "4c4c5c", 0.255, 0.41),
        "rim": ("d4aa4b" if classic else "343642", 0.21, 0.66),
        "roof": ("959392", 0.39, 0.49),
        "equipment": ("514943", 0.57, 0.28),
        "window": ("283434", 0.057, 0.72),
        "windscreen": ("374b52", 0.052, 0.46),
        "driver": ("20272b", 0.065, 0.39),
        "head": ("ffcc80", 0.11, 0.44),
        "tail": ("230b15", 0.127, 0.57),
        "reflector": ("cb9869", 0.124, 0.82),
        "glass": ("222331", 0.088, 0.35),
        "shade": ("1d2e3b", 0.13, 0.44),
        "column": ("eeece1" if classic else "c2c1cd", 0.24, 0.38),
        "horn": ("d37f28", 0.29, 0.42),
        "dust": ("745245", 0.71, 0.19),
        "backlight": ("792027", 0.2, 0.28),
        "inactive": ("323036", 0.18, 0.56),
        "cove": ("fff9db", 0.5, 0),
        "floor": ("394544", 0.295, 0.18),
        "linen": ("c9c8c8", 0.78, 0),
        "porcelain": ("eee8cf", 0.254, 0.095),
        "pillow": ("f9f7f2", 0.85, 0),
        "moquette": ("ffffff", 0.93, 0),
        "deck": ("b49d7c", 0.56, 0.13),
        "aluminium": ("d0d1cc", 0.28, 0.63),
        "tray": ("888995", 0.65, 0.05),
        "cab": ("292e34", 0.72, 0.12),
        "dashboard": ("849091", 0.5, 0.27),
        "screen": ("434643", 0.54, 0.18),
    }
    emission = {
        "cove": [1, 0.95, 0.78],
        "head": [1, 0.53, 0.139],
        "backlight": [0.85, 0.01, 0.01],
        "porcelain": [0.13, 0.12, 0.10],
        "pillow": [0.122, 0.117, 0.113],
        "linen": [0.08, 0.08, 0.08],
        "tray": [0.04, 0.04, 0.057],
    }
    for key in [
        "chrome",
        "steel",
        "insul",
        "tread",
        "seal",
        "cabTrim",
        "coupler",
        "under",
        "lens",
        "markerGlass",
    ]:
        ids[key] = g.material(key, *FINISHES[key])
    for key, (color, rough, metal) in colors.items():
        ids[key] = g.material(key, rgb(color), rough, metal)
        mat = g.j["materials"][-1]
        if key in emission:
            mat["emissiveFactor"] = emission[key]
        if key in ("head", "cove"):
            mat["extensions"] = {
                "KHR_materials_emissive_strength": {"emissiveStrength": 7 if key == "head" else 2.55}
            }
        if key in ("window", "windscreen", "driver", "glass", "shade"):
            mat["alphaMode"] = "BLEND"
            mat["doubleSided"] = True
            mat["pbrMetallicRoughness"]["baseColorFactor"][3] = {
                "window": 0.755,
                "windscreen": 0.555,
                "driver": 0.58,
                "glass": 0.22,
                "shade": 0.66,
            }[key]
        if key == "moquette":
            weave = {"index": g.image(fabric(), "PNG")}
            mat["pbrMetallicRoughness"]["baseColorTexture"] = weave
            mat.update(emissiveTexture=weave, emissiveFactor=[0.235, 0.262, 0.28])
        if key == "paint":
            mat["pbrMetallicRoughness"]["baseColorTexture"] = {"index": g.image(paint(classic), "PNG")}
    g.j["extensionsUsed"] = ["KHR_materials_emissive_strength"]
    for key, image in decals(classic):
        ids[key] = g.material(key, rough=0.44)
        mat = g.j["materials"][-1]
        tex = {"index": g.image(image, "PNG")}
        mat["pbrMetallicRoughness"]["baseColorTexture"] = tex
        if image.mode == "RGBA":
            mat.update(alphaMode="MASK", alphaCutoff=0.42)
        if key in ("destination", "display", "information"):
            mat.update(emissiveTexture=tex, emissiveFactor=[0.48, 0.47, 0.42])
    return ids
