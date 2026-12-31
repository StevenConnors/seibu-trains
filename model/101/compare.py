"""Compose credited photo comparisons from render101.py's output directory.

python model/101/build.py --raw /tmp/train.glb
SIZE=1650 SPP=12 python model/101/render101.py /tmp/train.glb /tmp/views
python model/101/compare.py /tmp/views
"""

from pathlib import Path
import re
import sys

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[2]
REFS = ROOT / "refs/101"
OUTPUT = ROOT / "renders/101"

# Crops refer to the resized source photos in refs/101.
VIEWS = [
    ("front", "Cab face", "34", "1249F beside the 7000 series", (126, 306, 1044, 1122), 864),
    ("quarter", "Front three-quarter", "153", "1249F in July 2018", None, 648),
    ("side", "Door and window spacing", "16", "Nimaibashi bridge, Tamagawa Line", None, 488),
    (
        "detail",
        "Headlamp and stainless steel trim",
        "175",
        "Koremasa station",
        (166, 396, 1021, 966),
        648,
    ),
    ("inside", "Passenger saloon", "232", "MoHa 251, a sister car", None, 648),
    ("night", "Night lighting", "night", "Tamagawa Line crossing", None, 706),
]


def compare(source, view, title, photo, subject, crop, height):
    log = (REFS / "SOURCES.md").read_text()
    match = re.search(rf"\[{photo}\.jpg\]\((.+?)\) — (.+?)(?: — |\. )", log)
    url, author = match.groups()
    if photo == "night":
        credit = f"{author}  ·  Review only"
    else:
        change = "Cropped" if crop or photo == "16" else "Resized"
        credit = f"{author}  ·  Wikimedia Commons  ·  {change}"
    render = Image.open(source / f"{view}.png").convert("RGB")
    reference = Image.open(REFS / f"{photo}.jpg").convert("RGB")
    if crop:
        reference = reference.crop(crop)

    canvas = Image.new("RGB", (2152, 280 + height), "white")
    draw = ImageDraw.Draw(canvas)
    font = ImageFont.truetype("DejaVuSans.ttf", 28)
    heading = ImageFont.truetype("DejaVuSans.ttf", 40)
    draw.text((80, 64), f"Seibu New 101 series   /   {title}", "black", heading)
    for x, label, panel in [
        (80, "Model   /   1249F", render),
        (1100, f"Photo   /   {subject}", reference),
    ]:
        draw.text((x, 140), label, "black", font)
        canvas.paste(ImageOps.fit(panel, (972, height), Image.Resampling.LANCZOS), (x, 196))
        draw.rectangle((x, 196, x + 971, 195 + height), outline="#dfdfdf", width=2)
    credit_font = ImageFont.truetype("ipagp.ttf", 24) if photo == "175" else font.font_variant(size=23)
    draw.text((1100, 216 + height), credit, "#666666", credit_font)
    canvas.save(
        OUTPUT / f"101-{view}.jpg", quality=95, subsampling=0, comment=f"{credit} • {url}".encode()
    )


if __name__ == "__main__":
    OUTPUT.mkdir(exist_ok=True, parents=True)
    for spec in VIEWS:
        compare(Path(sys.argv[1]), *spec)
