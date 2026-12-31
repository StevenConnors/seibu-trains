"""Paint, glazing and procedurally drawn sign textures."""

import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from glb_util import face


WHITE = (.91, .927, .939)
NAVY = (.005, .011, .045)
MATERIALS = {
    "white": (WHITE, .21, .11),
    "cream": ((.86, .843, .789), .32, .07),
    "navy": (NAVY, .28, .23),
    "mask": ((.007, .009, .015), .145, .27),
    "seam": ((.016, .019, .025), .38, .18),
    "rubber": ((.014, .015, .017), .74, 0),
    "bellows": ((.024, .027, .030), .79, 0),
    "rubber_trim": ((.023, .027, .032), .48, 0),
    "frame": ((.094, .104, .116), .57, .58),
    "steel": ((.47, .50, .55), .28, .74),
    "hub": ((.79, .815, .83), .205, .79),
    "joint": ((.145, .15, .15), .9, 0),
    "conductor": ((.26, .14, .10), .46, .63),
    "ceramic": ((.825, .819, .774), .30, .07),
    "interior": ((.86, .82, .73), .61, 0),
    "ceiling": ((.93, .914, .873), .48, 0),
    "extinguisher": ((.62, .016, .012), .32, .16),
    "mat": ((.018, .027, .040), .88, 0),
    "floor_edge": ((.013, .027, .049), .62, 0),
    "dots": ((.071, .232, .452), .71, 0),
    "seat": ((.024, .028, .034), .88, 0),
    "seat_blue": ((.024, .091, .47), .87, 0),
    "seat_light": ((.16, .47, .83), .87, 0),
    "priority": ((.91, .51, .019), .82, 0),
    "cove": ((.95, .93, .83), .49, 0),
    "head": ((1, .95, .74), .20, 0),
    "head_unlit": ((.18, .17, .145), .20, .22),
    "tail": ((.59, .006, .006), .27, 0),
    "light_off": ((.11, .005, .008), .26, .15),
}

EMISSIVE = {"cove": (.75, .70, .58), "head": (1, .88, .64), "tail": (.80, .025, .015)}


def font(family, size):
    name = subprocess.check_output(["fc-match", "-f", "%{file}", family], text=True)
    return ImageFont.truetype(name, size)


def alias(im):
    return im.resize((im.width // 2, im.height // 2), Image.Resampling.LANCZOS)


def label(text, size=(480, 140), color="white", family="DejaVu Sans:style=Bold", background=None):
    im = Image.new("RGBA", size, background or (0, 0, 0, 0))
    stamp(im, text, (12, 8, size[0] - 12, size[1] - 8), color, family)
    return alias(im)


def stamp(im, text, bounds, color, family):
    draw = ImageDraw.Draw(im)
    x, y, right, bottom = bounds
    for size in range(bottom - y, 5, -2):
        f = font(family, size) if size == bottom-y else f.font_variant(size=size)
        l, t, r, b = draw.textbbox((0, 0), text, font=f)
        if r-l <= right-x and b-t <= bottom-y:
            draw.text((x + (right-x-r+l)/2-l, y + (bottom-y-b+t)/2-t), text, font=f, fill=color)
            return


def destination():
    im = Image.new("RGBA", (512, 144), "#070b0e")
    draw = ImageDraw.Draw(im)
    draw.rounded_rectangle((7, 16, 69, 81), 6, fill="#dd5251")
    stamp(im, "SY", (13, 18, 64, 48), "white", "DejaVu Sans:style=Bold")
    stamp(im, "01", (13, 47, 64, 79), "white", "DejaVu Sans:style=Bold")
    stamp(im, "西武球場前", (82, 6, 503, 87), "#f4f2e9", "IPAGothic")
    stamp(im, "SEIBUKYUJO-MAE", (80, 86, 503, 138), "#63f0a3", "DejaVu Sans:style=Bold")
    for y in range(5, im.height, 6):
        draw.line((5, y, im.width-4, y), fill="#172526", width=1)
    for x in range(5, im.width, 6):
        draw.line((x, 4, x, im.height-4), fill="#263333", width=1)
    return alias(im)


def cab_logo():
    im = Image.new("RGBA", (480, 154))
    ImageDraw.Draw(im).rectangle((8, 12, 31, 141), fill="#51b5e2")
    stamp(im, "LEO LINER", (46, 5, 476, 91), "white", "DejaVu Sans:style=Bold Oblique")
    stamp(im, "SERIES L00", (49, 94, 292, 145), "white", "DejaVu Sans:style=Bold")
    return alias(im)


def bezier(start, spans):
    p = np.array(start)
    points = [tuple(p)]
    for a, b, c in np.array(spans):
        points.extend(tuple((1-t)**3*p + 3*t*(1-t)**2*a + 3*t*t*(1-t)*b + t**3*c)
                      for t in np.linspace(.05, 1, 20))
        p = c
    return points


def wordmark(color):
    im = Image.new("RGBA", (440, 216))
    draw = ImageDraw.Draw(im)
    def line(start, spans, width):
        draw.line(bezier(start, spans), fill=color, width=width, joint="curve")
    line((25, 109), [((4, 51), (77, 5), (99, 31)), ((125, 61), (70, 113), (65, 167)),
                     ((75, 142), (100, 140), (114, 159)), ((123, 172), (131, 147), (150, 143))], 16)
    line((34, 184), [((64, 167), (85, 170), (104, 178)), ((122, 192), (137, 156), (145, 146))], 7)
    line((154, 90), [((144, 104), (140, 117), (134, 133)),
                      ((128, 157), (143, 159), (162, 135))], 13)
    draw.polygon([(151, 63), (161, 53), (168, 63), (156, 73)], fill=color)
    line((199, 91), [((171, 81), (150, 136), (167, 151)), ((183, 166), (214, 139), (218, 109)),
                      ((222, 83), (201, 79), (193, 92)), ((190, 107), (213, 116), (239, 97))], 13)
    line((244, 84), [((244, 102), (229, 128), (221, 151))], 14)
    line((235, 123), [((251, 96), (279, 78), (291, 92)),
                      ((301, 105), (262, 143), (275, 149)), ((284, 153), (306, 137), (317, 119))], 13)
    line((366, 88), [((358, 77), (327, 86), (320, 104)), ((312, 124), (353, 114), (345, 135)),
                      ((339, 155), (310, 158), (303, 146))], 14)
    line((76, 198), [((183, 204), (287, 158), (395, 163)), ((409, 164), (424, 170), (431, 177))], 7)
    return im


def lion():
    im = Image.new("RGBA", (640, 672))
    outline = bezier((636, 116), [
        ((599, 86), (561, 100), (534, 86)), ((507, 68), (492, 43), (455, 37)),
        ((387, 22), (343, 33), (312, 62)), ((279, 27), (224, 27), (200, 65)),
        ((181, 94), (199, 127), (206, 153)), ((185, 172), (154, 186), (146, 213)),
        ((115, 218), (86, 226), (63, 242)), ((45, 255), (21, 258), (16, 277)),
        ((9, 295), (17, 325), (32, 337)), ((40, 351), (60, 349), (65, 363)),
        ((70, 377), (67, 389), (94, 389)), ((109, 390), (143, 385), (151, 403)),
        ((159, 422), (133, 424), (150, 449)), ((160, 464), (188, 456), (204, 451)),
        ((223, 512), (199, 563), (212, 624)), ((235, 615), (249, 598), (257, 579)),
        ((265, 617), (286, 639), (320, 653)), ((313, 619), (320, 595), (326, 581)),
        ((341, 616), (360, 638), (403, 651)), ((390, 629), (383, 604), (393, 580)),
        ((419, 617), (453, 639), (497, 641)), ((474, 617), (456, 584), (468, 560)),
        ((515, 599), (579, 624), (636, 613)), ((632, 479), (634, 277), (636, 116)),
    ])
    draw = ImageDraw.Draw(im)
    draw.polygon(outline, fill="#0a1335")
    draw.line(outline, fill="#e9edf1", width=5, joint="curve")
    im.alpha_composite(wordmark("#f9f6ed").resize((425, 209), Image.Resampling.LANCZOS), (181, 239))
    return alias(im)


def seat_label(priority):
    im = Image.new("RGBA", (240, 176))
    if priority:
        stamp(im, "♡", (48, 1, 192, 109), "#4c340d", "DejaVu Sans:style=Bold")
        stamp(im, "PRIORITY SEAT", (4, 108, 236, 150), "#4c340d", "DejaVu Sans:style=Bold")
    else:
        for i, word in enumerate(("LEO", "LINER")):
            stamp(im, word, (15, 8+i*72, 225, 79+i*72), "white", "DejaVu Sans:style=Bold Oblique")
    return alias(im)


def priority_floor():
    im = Image.new("RGBA", (480, 160), "#191b1d")
    draw = ImageDraw.Draw(im)
    for x in (13, 377):
        for y in (34, 66, 98):
            draw.polygon([(x+10, y), (x+89, y), (x+79, y+18), (x, y+18)], fill="#f18a38")
    stamp(im, "優先席", (115, 13, 363, 88), "#fff5e8", "IPAGothic")
    stamp(im, "PRIORITY SEAT", (111, 91, 369, 141), "#fff5e8", "DejaVu Sans:style=Bold")
    return alias(im)


def accessibility():
    im = Image.new("RGBA", (220, 240))
    draw = ImageDraw.Draw(im)
    ink = "#dbe3df"
    draw.ellipse((89, 15, 125, 51), fill=ink)
    draw.arc((34, 94, 156, 214), 20, 266, fill=ink, width=13)
    draw.line([(107, 59), (107, 123), (152, 123), (176, 174), (195, 169)], fill=ink, width=14, joint="curve")
    draw.line([(109, 91), (150, 91)], fill=ink, width=12)
    return alias(im)


def surface_texture(seed, base, strength, brushed=False):
    rng = np.random.default_rng(seed)
    noise = rng.normal(0, strength, (256, 256))
    if brushed:
        noise += rng.normal(0, strength*2.25, (256, 1))
    else:
        soft = Image.fromarray(np.uint8(np.clip(rng.normal(128, 14, (32, 32)), 0, 255)))
        noise += (np.asarray(soft.resize((256, 256), Image.Resampling.BICUBIC), dtype=float)-128)*.72
    return Image.fromarray(np.uint8(np.clip(np.array(base)+noise[..., None], 0, 255)))


def wear_texture():
    rng = np.random.default_rng(71)
    v = np.linspace(-1, 1, 128)
    opacity = np.clip((1-abs(v)**2.1)*.42, 0, .42)
    alpha = (np.clip(opacity[:, None] + rng.normal(0, .055, (128, 256)), 0, 1)*255).astype("uint8")
    alpha[[0, -1], :] = 0
    data = np.zeros((128, 256, 4), dtype="uint8")
    data[:, :, :3] = (27, 31, 35)
    data[:, :, 3] = alpha
    return Image.fromarray(data)


def display():
    im = Image.new("RGBA", (384, 164), "#092144")
    draw = ImageDraw.Draw(im)
    draw.rectangle((0, 0, 384, 34), fill="#15569e")
    draw.rectangle((10, 48, 365, 131), fill="#edf4eb")
    draw.line((58, 85, 322, 85), fill="#26a992", width=6)
    for x in (58, 186, 322):
        draw.ellipse((x-9, 76, x+9, 94), fill="#236791")
    stamp(im, "YAMAGUCHI LINE", (15, 4, 291, 31), "white", "DejaVu Sans:style=Bold")
    return alias(im)


def materials(g):
    ids = {name: g.material(name, *args, emissive=EMISSIVE.get(name))
           for name, args in MATERIALS.items() if name not in ("head", "tail")}
    for name in ("head", "tail"):
        for side, factor in (("left", 1), ("right", .995)):
            rgb, rough, metal = MATERIALS[name]
            ids[f"{name}_{side}"] = g.material(name, tuple(c*factor for c in rgb),
                                                rough, metal, emissive=EMISSIVE[name])
    ids["windscreen"] = g.material("windscreen", (.018, .029, .046), .14, .11, alpha=.57)
    ids["window"] = g.material("window", (.033, .052, .078), .10, .17, alpha=.28)
    ids["lamp_glass"] = g.material("lamp_glass", (.34, .38, .44), .12, .04, alpha=.13)
    ids["acrylic"] = g.material("acrylic", (.30, .45, .57), .08, 0, alpha=.15)
    surface = surface_texture(2, (220, 224, 228), 4.4, brushed=True)
    rough = surface_texture(3, (255, 157, 255), 10, brushed=True)
    ids["aluminum"] = g.material("aluminum", (.94, .96, .97), .40, .83,
                                tex=g.image(surface), rough_tex=g.image(rough))
    for name, seed, colors, grain in (("concrete", 13, (122, 126, 127), 9),
                                      ("trough", 53, (111, 116, 119), 10),
                                      ("floor", 31, (29, 83, 158), 14)):
        ids[name] = g.material(name, rough=.90, tex=g.image(surface_texture(seed, colors, grain)))
    ids["wear"] = g.material("wear", rough=.95, tex=g.image(wear_texture(), "PNG"), alpha=1)
    textures = {
        "destination": destination(), "nasal_mark": cab_logo(), "leo": lion(),
        "lions_script": alias(wordmark("#101a3b")),
        "cantrail_mark": label("≡ LEO LINER ≡", (560, 98), family="DejaVu Sans:style=Bold Oblique"),
        "seibu_mark": label("◉ SEIBU", (416, 90), color="#11509f"),
        "priority_mark": seat_label(True),
        "seat_mark": seat_label(False),
        "accessibility": accessibility(),
        "priority_floor": priority_floor(),
        "acrylic_mark": label("LEO LINER", (280, 74)),
        "crew": label("乗務員", (128, 104), family="IPAGothic", background="#1b263c"),
        "display": display(),
    }
    for car in range(1, 5):
        textures[f"number{car}"] = label(f"L{car}1", (228, 122), color="#131a29", family="DejaVu Sans")
    for key, tex in textures.items():
        glow = (1, 1, 1) if key in ("destination", "display") else None
        ids[key] = g.material(key, rough=.46, tex=g.image(tex, "PNG"), emissive=glow)
    return ids


def decal(mesh, surface, left, right, low, high, normal, flip=False):
    points = [surface(x, z) for x, z in [(left, high), (right, high), (right, low), (left, low)]]
    u = [1, 0] if flip else [0, 1]
    face(mesh, points, normal, [(u[0], 0), (u[1], 0), (u[1], 1), (u[0], 1)])
