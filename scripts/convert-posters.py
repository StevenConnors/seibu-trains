import json
import math
from pathlib import Path
from PIL import Image, ImageOps

root = Path(__file__).resolve().parent.parent
directory = root / "public" / "posters"
pngs = sorted(directory.glob("*.png"))
for source in pngs:
    with Image.open(source) as image:
        image.convert("RGB").save(source.with_suffix(".webp"), "WEBP", quality=88, method=6)
    source.unlink()

manifest = json.loads((root / "content" / "trains.json").read_text())
names = [Path(entry["hero"]).name.removesuffix("-hero.glb") for entry in manifest["home"]]
columns = min(5, max(1, len(names)))
rows = math.ceil(len(names) / columns)
cell_width = 1200 // columns
cell_height = 630 // rows
sheet = Image.new("RGB", (1200, 630), (244, 242, 234))
for index, name in enumerate(names):
    with Image.open(directory / f"{name}.webp") as image:
        thumb = ImageOps.contain(image.convert("RGB"), (cell_width - 12, cell_height - 16))
        x = (index % columns) * cell_width + (cell_width - thumb.width) // 2
        y = (index // columns) * cell_height + (cell_height - thumb.height) // 2
        sheet.paste(thumb, (x, y))
sheet.save(directory / "lineup.webp", "WEBP", quality=86, method=6)
