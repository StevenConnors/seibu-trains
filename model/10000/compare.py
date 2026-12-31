"""Run python3 model/10000/compare.py SHOT_DIR after render.py."""

from pathlib import Path
import sys
from urllib.parse import unquote

from PIL import Image, ImageDraw, ImageFont, ImageOps, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
REFS = ROOT / "refs/10000"
OUT = ROOT / "renders/10000"

# Camera, output slug, image ID, caption, model description, reference description
VIEWS = [
    ("front", "front", 64, "Front elevation", "10108 · Koedo", "Standard livery · 2008"),
    (
        "classic",
        "three-quarter",
        65,
        "Front three-quarter",
        "10108 · Red Arrow Classic",
        "10108 · December 2026",
    ),
    ("profile", "side", 35, "Motor car", "10208 · Raised pantograph", "10205 · Lowered pantograph"),
    ("detail", "detail", 34, "Cab detail", "10108 · 2026 revival", "10105 · Commemorative emblem"),
    ("interior", "interior", 78, "Passenger cabin", "10208 · Car 2", "10408 · Car 4"),
    ("night", "night", 80, "Koedo at night", "10108 · Simulated station lighting", "10109 · Tokorozawa"),
]


def comparison(folder, shot, slug, number, title, model, reference):
    render = Image.open(folder / f"{shot}.png").convert("RGB")
    photo = Image.open(REFS / f"{number}.jpg")
    credit = next(
        line
        for line in (REFS / "SOURCES.md").read_text().splitlines()
        if line.startswith(f"|{number}.jpg|")
    )
    _, _, original, author, licence, _ = credit.split("|")
    url = original.split("](")[1][:-1]
    name, terms = licence[1:-1].split("](")
    terms = terms.removesuffix("deed.en")
    if shot == "detail":
        w, h = photo.size
        photo = photo.crop((0, round(0.102 * h), round(0.525 * w), round(0.6 * h)))
    photo = ImageOps.fit(
        photo,
        render.size,
        method=Image.Resampling.LANCZOS,
        centering=(0.93, 0.5) if shot == "front" else (0.5, 0.5),
    )
    w, h = render.size
    page = Image.new("RGB", (2 * w + 208, h + 364), "white")
    pen = ImageDraw.Draw(page)
    label = ImageFont.truetype("LiberationSans-Regular.ttf", 28)
    heading = ImageFont.truetype("LiberationSans-Bold.ttf", 40)
    artist = label if author.isascii() else ImageFont.truetype("wqy-zenhei.ttc", 28)
    pen.text((80, 76), f"Seibu 10000 series   /   {title}", font=heading, fill="black")
    right = w + 128
    for x, image, caption in [
        (80, render, "Model   /   " + model),
        (right, photo, "Reference   /   " + reference),
    ]:
        pen.text((x, 159), caption, font=label, fill="black")
        page.paste(image, (x, 220))
        pen.rectangle((x - 1, 219, x + w, 220 + h), outline="#e0e0e0")
    change = (
        "Video frame at 00:20" if shot == "night" else "Crop" if shot in ("detail", "front") else "Resized"
    )
    pen.text((right, h + 243), author, font=artist, fill="#666666")
    line = f"   ·   Wikimedia Commons   ·   {name}   ·   {change}"
    pen.text((right + artist.getlength(author), h + 243), line, font=label, fill="#666666")
    info = PngImagePlugin.PngInfo()
    info.add_itxt("Source", url)
    info.add_itxt(
        "Description",
        f"Right panel: {unquote(url.split('File:')[1])} by {author}. {change}. {name} {terms}",
    )
    page.save(OUT / f"10000-{slug}.png", pnginfo=info)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for view in VIEWS:
        comparison(Path(sys.argv[1]), *view)
