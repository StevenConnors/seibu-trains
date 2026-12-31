"""Pair each 8500 render with its credited reference photograph."""

import argparse
from pathlib import Path
import re

from PIL import Image, ImageDraw, ImageFont, ImageOps, PngImagePlugin

from art import JAPANESE, SANS


ROOT = Path(__file__).resolve().parents[2]
REF = ROOT / "refs" / "8500"
SHOTS = {
    "front": ("front-v3.jpg", "Cab front", "V3 · 8521 at Seibukyūjō-mae"),
    "quarter": ("quarter-v3.jpg", "Front three-quarter", "V3 · Cab and side-guided running way"),
    "side": ("side-overview.jpg", "Side layout", "V1 · Oblique reference, not a broadside"),
    "detail": ("coupler-v3.jpg", "Coupler and apron", "V3 · 8521 tight-lock coupler"),
    "interior": ("saloon-lead.jpg", "Refurbished saloon", "8504 · Leading-car saloon"),
    "night": ("night-dusk.jpg", "Low light", "Covered platform · Daytime fallback"),
}


def credit(filename):
    entry = next(line for line in (REF / "SOURCES.md").read_text().splitlines()
                 if line.startswith(f"| `{filename}` |"))
    who, licence = entry.split("|")[2].strip().split(" / ", 1)
    url = re.search(r"\[Commons\]\(([^)]+)\)", entry)[1]
    terms = "https://creativecommons.org/licenses/" + licence.removeprefix("CC ").lower().replace(" ", "/") + "/"
    return who, licence, url, terms


def plate(out, name, model_label):
    filename, title, caption = SHOTS[name]
    who, licence, url, terms = credit(filename)
    width, height = 1000, 700
    left, gap, top = 60, 36, 172
    right, bottom = left+width+gap, top+height
    canvas = Image.new("RGB", (right+width+left, bottom+144), "#f7f5f0")
    draw = ImageDraw.Draw(canvas)

    def label(x, y, value, pt, color="#232628", face=SANS):
        draw.text((x, y), value, font=ImageFont.truetype(face, pt), fill=color)

    label(left, 41, f"Seibu 8500 series  /  {title}", 42)
    label(left, 120, f"V3 Leo Liner · {model_label}", 25)
    label(right, 120, caption, 25)
    for x, path in [(left, out/f"{name}.png"), (right, REF/filename)]:
        with Image.open(path) as source:
            image = ImageOps.contain(ImageOps.exif_transpose(source).convert("RGB"),
                                     (width, height), Image.Resampling.LANCZOS)
        draw.rectangle((x, top, x+width-1, bottom-1), fill="#eae7de")
        canvas.paste(image, (x+(width-image.width)//2, top+(height-image.height)//2))
    label(left, bottom+20, f"Photograph: {who} / Wikimedia Commons / {licence}", 25, face=JAPANESE)
    label(left, bottom+58, url, 18, "#525958")
    label(left, bottom+90, terms, 18, "#525958")
    info = PngImagePlugin.PngInfo()
    info.add_itxt("Photo credit", f"{who} / Wikimedia Commons / {licence}\n{url}\n{terms}")
    canvas.save(out / f"compare-{name}.png", pnginfo=info)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument("--model-label", default="First-pass model")
    args = parser.parse_args()
    for view in SHOTS:
        plate(args.out, view, args.model_label)
