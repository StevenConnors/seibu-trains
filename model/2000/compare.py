"""Lay out the 2093F renders next to credited Wikimedia Commons references."""

import argparse
from pathlib import Path
import re

from PIL import Image, ImageDraw, ImageFont, ImageOps, PngImagePlugin


VIEWS = {
    "front": ("Cab elevation", "2094-station.jpg", "2094 at Kodaira · same set", (0.29, 0.44, 0.60, 0.86), (920, 920)),
    "front34": ("Approach", "2093-quarter.jpg", "2093 · exact lead cab", None, (1000, 670)),
    "side": ("Motor car side", "2179-motor-side.jpg", "2179 · refurbished sibling motor car",
             (0.085, 0.20, 0.954, 0.79), (1060, 430)),
    "detail": ("Headlamps and coupler", "2094-front.jpg", "2094 · opposite cab of the same set",
               (0.087, 0.475, 0.512, 0.939), (1000, 710)),
    "interior": ("Saloon", "2071-saloon.jpg", "2071F · refurbished sibling interior", None, (1000, 670)),
    "night": ("Night at the platform", "new-2000-night.jpg", "New 2000 sibling · lighting reference",
              None, (790, 1000)),
}

LICENSES = {
    "CC0": "https://creativecommons.org/publicdomain/zero/1.0/",
    "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
    "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
}


def credit(register, source):
    row = next(line for line in register.splitlines() if line.startswith(f"| `{source}` |"))
    _, photo, author, licence, _ = (cell.strip() for cell in row.strip("|").split("|"))
    title, url = re.fullmatch(r"\[(.+)\]\((https://[^)]+)\)", photo).groups()
    linked = re.fullmatch(r"\[(.+)\]\((https://[^)]+)\)", licence)
    if linked:
        licence, terms = linked.groups()
    else:
        terms = LICENSES[licence]
    return title, author, url, licence, terms


def plate(renders, refs, out, register, view):
    title, source, caption, crop, (w, h) = VIEWS[view]
    file_title, author, url, licence, terms = credit(register, source)
    left, top, gap = 80, 206, 48
    right = left + w + gap
    bottom = top + h
    sheet = Image.new("RGB", (right + w + left, bottom + 145), "white")
    draw = ImageDraw.Draw(sheet)

    def label(x, y, content, size, fill="#202020"):
        font = ImageFont.truetype("DejaVuSans.ttf", size)
        draw.text((x, y), content, font=font, fill=fill, anchor="lt")

    label(left, 67, f"Seibu New 2000 series   /   {title}", 44)
    label(left, 153, "2093F   /   Model", 28)
    label(right, 153, caption, 28)
    with Image.open(renders / f"{view}.png") as model, Image.open(refs / source) as original:
        photo = ImageOps.exif_transpose(original).convert("RGB")
        if crop:
            photo = photo.crop(tuple(round(n * scale) for n, scale in zip(crop, photo.size * 2)))
        for x, image in ((left, model.convert("RGB")), (right, photo)):
            draw.rectangle((x, top, x + w, bottom), fill="#f4f3f0")
            fitted = ImageOps.contain(image, (w, h), Image.Resampling.LANCZOS)
            sheet.paste(fitted, (x + (w - fitted.width)//2, top + (h - fitted.height)//2))
            draw.rectangle((x, top, x + w, bottom), outline="#deddd9")

    edit = "cropped and resized" if crop else "resized"
    label(left, bottom + 38, f"Photograph   /   {author}   ·   Wikimedia Commons   ·   {licence}   ·   {edit}", 25, "#535353")
    label(left, bottom + 84, terms, 22, "#676767")
    metadata = PngImagePlugin.PngInfo()
    metadata.add_itxt("Photograph", f"{file_title} — {author}\n{url}\n{licence}: {terms}\n{edit}")
    path = out / f"2000-compare-{view}.png"
    sheet.save(path, pnginfo=metadata)
    print(path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("renders", type=Path)
    parser.add_argument("references", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    register = (args.references / "SOURCES.md").read_text()
    for shot in VIEWS:
        plate(args.renders, args.references, args.output, register, shot)
