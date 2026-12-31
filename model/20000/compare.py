"""Lay out Cycles views and credited Wikimedia photographs side by side."""

import argparse
from pathlib import Path
import re

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[2]
REF = ROOT / "refs" / "20000"
OUT = Path.home() / "tools" / "seibu20000-renders" / "comparisons"

SHOTS = {
    "front": ("front-approach.jpg", "Cab face", "20108F · Updated lamps and destination display"),
    "quarter": ("quarter-20101.jpg", "Front three-quarter", "20101F · Seibu-Shinjuku express"),
    "side": ("side-20153-crossing.jpg", "Side and doors", "20153F · Side at a level crossing"),
    "detail": ("detail-coupler-20151.jpg", "Coupler and skirt", "20151F · CSD90 with protective cover"),
    "interior": ("interior-20101.jpg", "Saloon", "20101 · Blue benches and tan floor"),
    "night": ("night-20103-dusk.jpg", "After dark", "20103F · Headlights at dusk"),
}


def credits(ref):
    result = {}
    for line in (ref / "SOURCES.md").read_text(encoding="utf-8").splitlines():
        if line.startswith("| `"):
            source = line.split("`", 2)[1]
            links = re.findall(r"\[([^\]]+)\]\(([^)]+)\)", line)
            if len(links) == 2:
                result[source] = links
    missing = [source for source, _, _ in SHOTS.values() if source not in result]
    if missing:
        raise ValueError("No photo credit or licence in SOURCES.md for: " + ", ".join(missing))
    return result


def plate(prefix, name, ref, out, credit):
    source, title, caption = SHOTS[name]
    (author, url), (licence, terms) = credit[source]
    paths = [prefix.with_name(f"{prefix.name}_{name}.png"), ref / source]
    panels = []
    for path in paths:
        with Image.open(path) as im:
            panels.append(ImageOps.contain(ImageOps.exif_transpose(im).convert("RGB"), (1080, 900)))

    margin, gutter, top = 80, 48, 222
    width, height = 1080, max(im.height for im in panels)
    right = margin + width + gutter
    bottom = top + height
    canvas = Image.new("RGB", (right + width + margin, bottom + 150), "white")
    draw = ImageDraw.Draw(canvas)

    def label(x, y, value, size=28, color="#171717", japanese=False):
        font_path = "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf" if japanese else "DejaVuSans.ttf"
        draw.text((x, y), value, font=ImageFont.truetype(font_path, size), fill=color, anchor="lt")

    label(margin, 76, f"Seibu 20000 series   /   {title}", 40)
    label(margin, 166, "20101F   /   Model")
    label(right, 166, caption)
    for x, im in zip((margin, right), panels):
        draw.rectangle((x - 1, top - 1, x + width, bottom), fill="#f4f4f4", outline="#e0e0e0")
        canvas.paste(im, (x + (width - im.width) // 2, top + (height - im.height) // 2))
    label(margin, bottom + 43, f"Photograph   /   {author}   ·   Wikimedia Commons   ·   {licence}",
          color="#666666", japanese=not author.isascii())
    label(margin, bottom + 88, f"{terms}   ·   Resized for layout", 22, "#666666")
    canvas.save(out / f"20000-{name}.jpg", quality=95, subsampling=0, comment=f"{url}\n{terms}".encode())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("prefix", type=Path, help="Same output prefix as render.py")
    parser.add_argument("--refs", type=Path, default=REF, help="Directory with SOURCES.md and the photos")
    parser.add_argument("--out", type=Path, default=OUT, help="Output directory")
    args = parser.parse_args()
    credit = credits(args.refs)
    args.out.mkdir(parents=True, exist_ok=True)
    for view in SHOTS:
        plate(args.prefix, view, args.refs, args.out, credit)
