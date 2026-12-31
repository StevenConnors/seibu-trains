"""Put the six render views beside credited reference photos."""

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps, PngImagePlugin

REFS = Path(__file__).resolve().parents[2] / "refs" / "7000"
SHOTS = (
    ("01_front", "Cab front", "front-7002.jpg", "7002 · Opposite cab of set 7102F", (0.525, 0.19, 0.95, 0.91)),
    ("02_quarter", "Front three-quarter", "quarter-7102.jpg", "7102 · Opening day", (0.063, 0.14, 1, 0.94)),
    ("03_side", "Side and underframe", "side-7102.jpg", "7102 · Oblique side reference", (0, 0.18, 1, 0.91)),
    ("04_detail", "Lamp bezels, skirt and coupler", "detail-skirt-7104.jpg",
     "7104 · Related set; extra brake-pipe fitting", (0, 0, 0.88, 0.86)),
    ("05_interior", "Passenger saloon", "interior-7102-saloon.jpg", "7102 · Looking from the gangway", None),
    ("06_night", "Headlights, tail lamps and saloon lighting", "quarter-7002.jpg",
     "7002 · Headlights on in daylight, not a night photo", None),
)


def source(refs, filename):
    entries = (refs / "SOURCES.md").read_text().splitlines()
    _, photograph, license_, *_ = next(line.split("|")[1:] for line in entries if f"`{filename}`" in line)

    def link(entry):
        label, url = entry.strip().split("](", 1)
        return label[1:], url[:-1]

    title, url = link(photograph)
    license_name, license_url = link(license_)
    return title.split(" — ")[-1], url, license_name, license_url


def plate(shot, renders, refs, output):
    name, title, filename, subtitle, crop = shot
    author, url, license_name, license_url = source(refs, filename)
    w, h = 950, 660
    canvas = Image.new("RGB", (2*w + 120, h + 272), "#f1eee8")
    draw = ImageDraw.Draw(canvas)

    def label(x, y, value, size, color, bold=False):
        font = ImageFont.truetype("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf", size)
        draw.text((x, y), value, fill=color, font=font, anchor="lt")

    label(44, 30, f"SEIBU 7000 SERIES   /   {name[:2]}", 21, "#45666f", True)
    label(44, 65, title, 42, "#172a30", True)
    label(44, 129, "7102F  ·  PROCEDURAL MODEL V2", 23, "#344952", True)
    label(w + 76, 129, subtitle, 23, "#344952")

    with Image.open(renders / f"{name}.png") as render, Image.open(refs / filename) as photo:
        if crop:
            photo = photo.crop(tuple(round(v*d) for v, d in zip(crop, photo.size*2)))
        for x, view in ((44, render), (w+76, photo)):
            draw.rectangle((x, 168, x+w, 168+h), fill="#dfe2e0", outline="#b5c0c0")
            image = ImageOps.contain(view.convert("RGB"), (w-2, h-2), Image.Resampling.LANCZOS)
            canvas.paste(image, (x+(w-image.width)//2, 168+(h-image.height)//2))

    draw.rectangle((0, h+186, canvas.width, canvas.height), fill="#20343c")
    edit = "cropped and resized" if crop else "resized"
    label(44, h+204, f"Photograph: {author}  ·  Wikimedia Commons  ·  {license_name} ({edit})",
          24, "#eff5f4", True)
    label(44, h+240, f"{filename}   •   {license_url}", 18, "#c1d4d9")
    metadata = PngImagePlugin.PngInfo()
    metadata.add_text("Photo credit", f"{author} / {url} / {license_name} / {license_url} / {edit}")
    canvas.save(output / f"compare_{name}.png", pnginfo=metadata)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("renders", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--refs", type=Path, default=REFS)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    for shot in SHOTS:
        plate(shot, args.renders, args.refs, args.output)
