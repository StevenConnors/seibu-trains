"""Linear PBR values plus a small set of high-resolution signage decals."""

from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont


FINISHES = {
    # name: (linear RGB, roughness, metalness)
    "silver": ((0.845, 0.867, 0.896), 0.174, 0.903),
    "apron": ((0.62, 0.639, 0.66), 0.32, 0.764),
    "chrome": ((0.89, 0.862, 0.821), 0.106, 0.965),
    "steel": ((0.374, 0.387, 0.41), 0.31, 0.91),
    "roof": ((0.531, 0.542, 0.56), 0.39, 0.76),
    "aerial": ((0.015, 0.068, 0.119), 0.355, 0.72),
    "tread": ((0.112, 0.12, 0.129), 0.341, 0.709),
    "seal": ((0.006, 0.007, 0.01), 0.58, 0.01),
    "cab": ((0.012, 0.014, 0.018), 0.74, 0.075),
    "cabTrim": ((0.038, 0.042, 0.051), 0.48, 0.36),
    "uniform": ((0.008, 0.012, 0.022), 0.86, 0.02),
    "coupler": ((0.278, 0.2, 0.124), 0.405, 0.703),
    "under": ((0.007, 0.009, 0.013), 0.773, 0.214),
    "equipment": ((0.042, 0.051, 0.064), 0.535, 0.471),
    "lens": ((0.28, 0.296, 0.304), 0.18, 0.863),
    "markerGlass": ((0.24, 0.007, 0.006), 0.218, 0.515),
    "insul": ((0.645, 0.615, 0.581), 0.346, 0.01),
    "floor": ((0.066, 0.055, 0.038), 0.9, 0.0),
    "yellow": ((0.916, 0.574, 0.031), 0.91, 0.0),
    "pillow": ((0.996, 0.707, 0.073), 0.85, 0.0),
    "velour": ((0.174, 0.142, 0.055), 0.925, 0.0),
    "tray": ((0.717, 0.477, 0.091), 0.6, 0.025),
    "linen": ((0.791, 0.718, 0.62), 0.92, 0.0),
    "porcelain": ((0.891, 0.849, 0.754), 0.41, 0.019),
    "window": ((0.036, 0.059, 0.072), 0.063, 0.75),
    "driver": ((0.022, 0.033, 0.045), 0.055, 0.63),
    "windscreen": ((0.072, 0.122, 0.132), 0.053, 0.78),
    "frost": ((0.234, 0.264, 0.185), 0.132, 0.609),
    "head": ((0.13, 0.142, 0.156), 0.193, 0.689),
    "tail": ((0.049, 0.02, 0.02), 0.231, 0.59),
    "marker": ((0.109, 0.128, 0.144), 0.28, 0.65),
    "dial": ((0.047, 0.112, 0.131), 0.3, 0.076),
    "cove": ((1, 0.87, 0.61), 0.49, 0.0),
}
GLAZING = {"windscreen": 0.80, "driver": 0.674, "window": 0.486, "frost": 0.69}
GLOW = {
    "cove": [1, 0.705, 0.344],
    "yellow": [0.285, 0.154, 0.005],
    "pillow": [0.362, 0.211, 0.014],
    "linen": [0.207, 0.155, 0.107],
    "tray": [0.202, 0.116, 0.016],
    "porcelain": [0.235, 0.198, 0.144],
}


def lettering(image, text, bounds, color, japanese=False):
    x, y, w, h = bounds
    font = "/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc" if japanese else "DejaVuSans.ttf"
    if japanese and not Path(font).exists():
        raise FileNotFoundError("Install fonts-wqy-zenhei to render the destination and operator name")
    font = ImageFont.truetype(font, 120)
    mask = Image.new("L", (int(font.getlength(text)) + 32, 220))
    ImageDraw.Draw(mask).text((10, 8), text, font=font, fill=255)
    mask = mask.crop(mask.getbbox()).resize((w, h), Image.Resampling.LANCZOS)
    image.paste(color, (x, y, x + w, y + h), mask)


def signs():
    logo = Image.new("RGBA", (256, 320))
    draw = ImageDraw.Draw(logo)
    for x, color in ((4, "#008ed6"), (66, "#0055ac")):
        draw.ellipse((x, 72, x + 185, 257), outline=color, width=30)
    draw.polygon(
        [(45, 6), (91, 12), (128, 31), (166, 12), (217, 6), (182, 46), (154, 54), (108, 54), (77, 45)],
        fill="#00ae8e",
    )
    lettering(logo, "西武鉄道", (19, 273, 218, 45), "#004fa8", True)
    yield "seibu", logo
    name = Image.new("RGBA", (512, 100))
    lettering(name, "L a v i e w", (6, 8, 500, 83), "#ffffff")
    yield "wordmark", name
    cushion = Image.new("RGBA", (256, 48))
    lettering(cushion, "L a v i e w", (3, 2, 250, 44), "#553314")
    yield "pillowLogo", cushion
    net = Image.new("RGBA", (256, 128))
    draw = ImageDraw.Draw(net)
    draw.rectangle((0, 0, 255, 127), outline="#261e11", width=9)
    for x in range(-128, 384, 22):
        for dx in (-128, 128):
            draw.line((x, 0, x + dx, 128), fill="#352d20", width=3)
    yield "net", net
    guide = Image.new("RGBA", (512, 144))
    draw = ImageDraw.Draw(guide)
    draw.rectangle((4, 1, 503, 60), fill="#644f37")
    for x in range(26, 504, 50):
        draw.ellipse((x - 12, 12, x + 12, 36), fill="#efddb6")
        draw.line((x, 40, x, 52), fill="#efddb6", width=4)
    lettering(guide, "Laview   |   Seibu Railway", (44, 81, 421, 31), "#675137")
    yield "instructions", guide
    dest = Image.new("RGB", (512, 128), "#0b0c12")
    lettering(dest, "特 急", (15, 13, 159, 68), "#ee503c", True)
    lettering(dest, "ち ち ぶ", (190, 12, 309, 70), "#fdffff", True)
    lettering(dest, "LTD. EXP.   CHICHIBU", (48, 92, 416, 23), "#effbff")
    yield "destination", dest
    yield "display", dest
    for i in range(1, 9):
        label = Image.new("RGBA", (288, 80))
        lettering(label, f"001-C{i}", (4, 9, 280, 62), "#252b31")
        yield f"plate{i}", label
        num = Image.new("RGBA", (80, 100))
        lettering(num, str(i), (12, 6, 56, 88), "#21242a")
        yield f"number{i}", num


def materials(g):
    ids = {}
    # Fine rolled grain in the roughness channel, and a short pile on the seats.
    g.j["samplers"].append(dict(magFilter=9729, minFilter=9987, wrapS=10497, wrapT=10497))
    rng = np.random.default_rng(1)
    grain = rng.normal(0, 7, (256, 1)) + rng.normal(0, 8, (256, 256))
    texture = np.full((256, 256, 3), 255, np.uint8)
    texture[:, :, 1] = np.clip(161 + grain, 120, 200)
    metal = g.image(Image.fromarray(texture), "PNG")
    fabric = np.clip(rng.normal(234, 23, (256, 256)), 157, 255).astype("uint8")
    cloth = g.image(Image.fromarray(fabric).convert("RGB"), "PNG")
    for index in (metal, cloth):
        g.j["textures"][index]["sampler"] = 1
    for name, params in FINISHES.items():
        ids[name] = g.material(name, *params)
        mat = g.j["materials"][-1]
        pbr = mat["pbrMetallicRoughness"]
        if name in ("silver", "apron"):
            pbr["metallicRoughnessTexture"] = {"index": metal}
            pbr["roughnessFactor"] /= 0.63
        if name in ("yellow", "pillow", "velour"):
            pbr["baseColorTexture"] = {"index": cloth}
        if name in GLAZING:
            mat["pbrMetallicRoughness"]["baseColorFactor"][3] = GLAZING[name]
            mat["alphaMode"] = "BLEND"
        if name in ("silver", "linen", "seal"):
            mat["doubleSided"] = True
        if name in GLOW:
            mat["emissiveFactor"] = GLOW[name]
    for name, image in signs():
        texture = {"index": g.image(image, "PNG")}
        ids[name] = g.material(name, rough=0.47)
        mat = g.j["materials"][-1]
        mat["pbrMetallicRoughness"]["baseColorTexture"] = texture
        if image.mode == "RGBA":
            mat.update(alphaMode="MASK", alphaCutoff=0.42)
        else:
            mat.update(emissiveFactor=[0.388, 0.411, 0.465], emissiveTexture=texture)
    return ids
