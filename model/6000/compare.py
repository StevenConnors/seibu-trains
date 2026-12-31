"""Lay out matched camera views and credited Wikimedia photographs at print resolution."""

from pathlib import Path
import argparse
import re
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[2]
REF = ROOT / "refs" / "6000"
OUT = ROOT / "renders" / "6000"

# Image ID, photo crop, display width, title, right label.
SHOTS = {
    "front": (25, (1230, 228, 3000, 1998), 972, "Refurbished front", "6108  /  Cab profile and skirt"),
    "quarter": (2, (517, 176, 1705, 968), 1080, "Approach", "6016  /  Opposite cab of the same set"),
    "side": (81, None, 1150, "Side elevation", "6016  /  Perspective-corrected photograph"),
    "detail": (78, None, 1080, "Headlight and raised numerals", "6113  /  LED headlight"),
    "interior": (150, None, 1080, "Saloon", "6000 series  /  Blue bench seats"),
    "night": (129, None, 720, "Night at the platform", "6106  /  Earlier silver cab at night"),
}


def side_view(im):
    """Map the cab seam and far jamb of door 2 onto a 130 px/m elevation."""
    anchors = [
        (0.48, 3.03, 590, 248),
        (0.48, 1.18, 585, 599),
        (7.938, 3.03, 896, 358),
        (7.938, 1.18, 895, 502),
    ]
    a, b = [], []
    for x, y, u, v in anchors:
        x = (x - 0.48) * 130
        y = (3.34 - y) * 130
        a.extend([[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]])
        b.extend([u, v])
    matrix = np.linalg.solve(a, b)
    matrix[:6] *= im.width / 1250
    return im.transform((1150, 300), Image.Transform.PERSPECTIVE, matrix, Image.Resampling.BICUBIC)


def plate(prefix, name):
    number, crop, width, title, caption = SHOTS[name]
    source = f"wc{number:03}.jpg"
    entry = next(line for line in (REF / "SOURCES.md").read_text().splitlines() if source in line)
    (author, url), (licence, terms) = re.findall(r"\[([^\]]+)\]\(([^)]+)\)", entry)
    photo = Image.open(REF / source).convert("RGB")
    if name == "side":
        photo = side_view(photo)
    elif crop:
        photo = photo.crop(crop)
    size = width, round(width * photo.height / photo.width)
    model = Image.open(f"{prefix}_{name}.png").convert("RGB")
    offset = 80
    right = offset + width + 48
    top = 222
    bottom = top + size[1]
    canvas = Image.new("RGB", (right + width + offset, bottom + 150), "white")
    draw = ImageDraw.Draw(canvas)

    def label(x, y, s, pt=28, col="#000000", jp=False):
        face = "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf" if jp else "DejaVuSans.ttf"
        draw.text((x, y), s, font=ImageFont.truetype(face, pt), fill=col, anchor="lt")

    label(offset, 76, "Seibu 6000 series   /   " + title, 40)
    label(offset, 166, "6116F  /  Model")
    label(right, 166, caption)
    for x, im in [(offset, model), (right, photo)]:
        canvas.paste(ImageOps.fit(im, size, Image.Resampling.LANCZOS), (x, top))
        draw.rectangle([x - 1, top - 1, x + width, bottom], outline="#e0e0e0")
    credit = "Photograph   /   " + author + "   ·   Wikimedia Commons   ·   " + licence
    label(offset, bottom + 43, credit, 28, "#666666", number == 129)
    label(offset, bottom + 88, terms, 22, "#666666")
    canvas.save(OUT / f"6000-{name}.jpg", quality=95, subsampling=0, comment=f"{url}\n{terms}".encode())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("prefix", help="Same output prefix as render6000.py")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    for view in SHOTS:
        plate(args.prefix, view)
