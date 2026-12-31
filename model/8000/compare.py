"""Lay out the six 8103F renders alongside credited Wikimedia photographs."""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
REF = ROOT / "refs" / "8000"
MODEL = ROOT / "model" / "8000"
SHOTS = {
    "front": ("front-musashigaoka.jpg", "Cab face", "8003  /  Musashigaoka", (.159, .202, .498, .779)),
    "front34": ("quarter-8103f-20250531.jpg", "Three-quarter view", "8103F  /  Kokubunji Line", None),
    "side": ("side-m8803.jpg", "Side elevation", "8803  /  Doors, windows and running gear", None),
    "detail": ("detail-pantograph-m8203.jpg", "PT7113-B2", "8203  /  Pantograph and roof fittings", None),
    "interior": ("interior-m8803.jpg", "Passenger saloon", "8803  /  Benches, straps and racks", None),
    "night": ("quarter-8103f-20250531.jpg", "Station lighting study", "8103F  /  Daylight under a covered platform", None),
}


def plate(name, entry, sources):
    source, title, caption, crop = entry
    row = next(line for line in sources if line.startswith(f"| `{source}` |"))
    _, _, link, author, cc, _, _ = (column.strip() for column in row.split("|"))
    url = link.split("](", 1)[1][:-1]
    licence, terms = cc[1:-1].split("](", 1)
    with Image.open(REF / source) as original:
        photo = original.convert("RGB")
    if crop:
        photo = photo.crop(tuple(round(value * scale) for value, scale in
                                zip(crop, (photo.width, photo.height) * 2)))
    with Image.open(MODEL / "renders" / f"{name}.png") as render:
        model = render.convert("RGB")
    width, height = 1050, 906 if name == "front" else 700
    left, top = 80, 222
    right, bottom = left + width + 48, top + height
    canvas = Image.new("RGB", (right + width + left, bottom + 156), "white")
    draw = ImageDraw.Draw(canvas)

    def label(x, y, content, size=28, color="#171717"):
        draw.text((x, y), content, font=ImageFont.truetype("DejaVuSans.ttf", size), fill=color, anchor="lt")

    label(left, 76, f"Seibu 8000 series   /   {title}", 40)
    label(left, 166, "8103F  /  Model" if name != "night" else "8003  /  Model at night")
    label(right, 166, caption)
    for x, im in ((left, model), (right, photo)):
        canvas.paste(ImageOps.fit(im, (width, height), Image.Resampling.LANCZOS), (x, top))
        draw.rectangle((x - 1, top - 1, x + width, bottom), outline="#e0e0e0")
    label(left, bottom + 32, f"Photograph   /   {author}   ·   Wikimedia Commons   ·   {licence}", color="#666666")
    label(left, bottom + 76, terms + "   ·   Cropped to fit", 22, "#666666")
    meta = PngImagePlugin.PngInfo()
    meta.add_text("Source", url)
    meta.add_text("License", terms)
    meta.add_text("Author", author)
    if name == "night":
        note = "No open-licence night photograph was found; the reference is a covered-platform daylight view."
        label(left, bottom + 110, note, 22, "#666666")
        meta.add_text("Note", note)
    path = MODEL / "comparisons" / f"compare_{name}.png"
    canvas.save(path, pnginfo=meta)
    print(path)


if __name__ == "__main__":
    (MODEL / "comparisons").mkdir(exist_ok=True)
    sources = (REF / "SOURCES.md").read_text().splitlines()
    for name, entry in SHOTS.items():
        plate(name, entry, sources)
