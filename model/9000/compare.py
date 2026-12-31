"""Generate credited comparison plates from the local render and reference sets."""

import argparse
from pathlib import Path
import re

from PIL import Image, ImageDraw, ImageFont, ImageOps

HERE = Path(__file__).resolve().parent
REFS = HERE.parents[1] / "refs" / "9000"
SHOTS = {
    "front": ("Cab face and skirt", "03_front_9005_tamako.jpg", (0.22, 0.18, 0.90, 0.84),
              "9005 · Tamako Line"),
    "front34": ("Four-car Tamako Line set", "02_front_9102_tamako.jpg", None,
                "9102F · Tamako Line"),
    "side": ("Doors, windows and running gear", "04_side_9104f_hoya.jpg", (0.28, 0.25, 0.95, 0.78),
             "9104F · side oblique"),
    "detail": ("Headlight, stainless corner and coupling", "12_station_9104f_akitsu.jpg",
               (0.59, 0.34, 0.99, 0.85), "9104F · Akitsu cab detail"),
    "interior": ("Moquette seats and saloon fittings", "08_interior_9108f_oneman.jpg", None,
                 "9108F · one-man saloon"),
    "night": ("Rear markers and interior lighting", "12_station_9104f_akitsu.jpg", None,
              "9104F · station-light reference (not a night photograph)"),
}


def credits():
    source = (REFS / "SOURCES.md").read_text(encoding="utf-8")
    return {file: (author, licence) for file, author, licence in re.findall(
        r"- `([^`]+)`[^\n]*\n  - URL: [^\n]+\n  - Author: ([^\n]+)\n  - Licence: ([^\n]+)", source)}


def plate(name, shot, credit, out):
    title, photo, crop, description = shot
    canvas = Image.new("RGB", (1800, 855), "#eeeae2")
    d = ImageDraw.Draw(canvas)
    header = ImageFont.truetype("DejaVuSans-Bold.ttf", 35)
    label = ImageFont.truetype("DejaVuSans-Bold.ttf", 22)
    note = ImageFont.truetype("DejaVuSans.ttf", 18)
    d.text((28, 23), title, font=header, fill="#292722")
    d.text((1772, 38), "SEIBU 9000 / 9102F", font=label, fill="#6b5730", anchor="ra")
    with Image.open(HERE / "renders" / (name + ".png")) as model, Image.open(REFS / photo) as real:
        real = ImageOps.exif_transpose(real)
        if crop:
            a, b, c, e = crop
            real = real.crop(tuple(round(v) for v in (a * real.width, b * real.height,
                                                       c * real.width, e * real.height)))
        for x, im, caption in ((28, model, "MODEL · 9102F"), (910, real, description)):
            d.rectangle((x, 100, x + 862, 751), fill="#d6d3cb")
            im = ImageOps.contain(im.convert("RGB"), (862, 651), Image.Resampling.LANCZOS)
            canvas.paste(im, (x + (862 - im.width) // 2, 100 + (651 - im.height) // 2))
            d.text((x, 770), caption, font=label, fill="#292722")
    author, licence = credit
    d.text((910, 811), f"{author} / Wikimedia Commons / {licence}" + (" · cropped" if crop else ""),
           font=note, fill="#59544a")
    canvas.save(out / f"compare_{name}.png", optimize=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    register = credits()
    for key, shot in SHOTS.items():
        plate(key, shot, register[shot[1]], args.output)
