from pathlib import Path
from PIL import Image, ImageOps

directory = Path(__file__).resolve().parent.parent / "public" / "posters"
pngs = sorted(directory.glob("*.png"))
for source in pngs:
    with Image.open(source) as image:
        image.convert("RGB").save(source.with_suffix(".webp"), "WEBP", quality=88, method=6)
    source.unlink()

names = ["001", "10000", "6000", "4000", "4000-52seki", "101"]
sheet = Image.new("RGB", (1200, 630), (244, 242, 234))
for index, name in enumerate(names):
    with Image.open(directory / f"{name}.webp") as image:
        thumb = ImageOps.contain(image.convert("RGB"), (382, 306))
        x = (index % 3) * 400 + (400 - thumb.width) // 2
        y = (index // 3) * 315 + (315 - thumb.height) // 2
        sheet.paste(thumb, (x, y))
sheet.save(directory / "lineup.webp", "WEBP", quality=86, method=6)
