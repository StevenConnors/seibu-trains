import argparse
import math
import os
import subprocess
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

root = Path(__file__).resolve().parent.parent
dist = root / "dist"
default_chrome = "/opt/.devin/chrome/chrome/linux-156.0.8078.47/chrome-linux64/chrome"

parser = argparse.ArgumentParser()
parser.add_argument("--base-url", default="http://127.0.0.1:5173")
parser.add_argument("--chrome", default=os.environ.get("CHROME", default_chrome))
parser.add_argument("--output", type=Path, default=root / "screenshots" / "page-audit")
parser.add_argument("--lang", choices=("all", "en", "ja"), default="all")
parser.add_argument("--virtual-time-budget", type=int, default=40000)
args = parser.parse_args()


def page_routes():
    routes = []
    for page in dist.rglob("index.html"):
        parts = page.parent.relative_to(dist).parts
        route = "/" if not parts else f"/{'/'.join(parts)}/"
        routes.append((route, "-".join(parts) or "home"))
    return sorted(routes)


def capture(url, path, width, height):
    with tempfile.TemporaryDirectory(prefix="seibu-page-capture-") as profile:
        command = [
            args.chrome,
            "--headless=new",
            f"--user-data-dir={profile}",
            "--no-sandbox",
            "--use-angle=swiftshader",
            "--enable-unsafe-swiftshader",
            "--ignore-gpu-blocklist",
            "--force-device-scale-factor=1",
            "--hide-scrollbars",
            f"--window-size={width},{height}",
            f"--virtual-time-budget={args.virtual_time_budget}",
            f"--screenshot={path}",
            url,
        ]
        subprocess.run(command, cwd=root, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=180)
    with Image.open(path) as image:
        if image.size != (width, height):
            raise RuntimeError(f"Unexpected screenshot size for {url}: {image.size}")


def make_contact_sheet(captures, viewport, output):
    width, height = viewport
    columns = 5
    thumb_width = 360 if width > 500 else 112
    thumb_height = round(thumb_width * height / width)
    label_height = 24
    cell_width = thumb_width + 12
    cell_height = thumb_height + label_height
    rows = math.ceil(len(captures) / columns)
    sheet = Image.new("RGB", (columns * cell_width, rows * cell_height), "#f4f2ea")
    draw = ImageDraw.Draw(sheet)
    font = ImageFont.load_default()
    for index, (route, path) in enumerate(captures):
        column = index % columns
        row = index // columns
        cell_x = column * cell_width
        cell_y = row * cell_height
        with Image.open(path) as image:
            thumbnail = ImageOps.contain(image.convert("RGB"), (thumb_width, thumb_height), Image.Resampling.LANCZOS)
        x = cell_x + (cell_width - thumbnail.width) // 2
        sheet.paste(thumbnail, (x, cell_y))
        draw.text((cell_x + 5, cell_y + thumb_height + 4), route or "/", font=font, fill="#161614")
    sheet.save(output)


routes = page_routes()
if args.lang == "ja":
    routes = [(route, slug) for route, slug in routes if route == "/ja/" or route.startswith("/ja/trains/")]
elif args.lang == "en":
    routes = [(route, slug) for route, slug in routes if route == "/" or route.startswith("/trains/")]
if not routes:
    raise RuntimeError(f"No built pages found under {dist}")

output = args.output.resolve()
output.mkdir(parents=True, exist_ok=True)
base_url = args.base_url.rstrip("/")
viewports = {
    "desktop": (1440, 900),
    "mobile": (390, 844),
}

for name, (width, height) in viewports.items():
    captures = []
    viewport_dir = output / name
    viewport_dir.mkdir(exist_ok=True)
    for route, slug in routes:
        path = viewport_dir / f"{slug}.png"
        capture(f"{base_url}{route}", path, width, height)
        captures.append((route, path))
        print(f"{name} {route} -> {path}")
    contact_sheet = output / f"contact-{name}-{width}x{height}.png"
    make_contact_sheet(captures, (width, height), contact_sheet)
    print(f"Contact sheet: {contact_sheet}")

if args.lang in ("all", "en"):
    for width in (1440, 1280, 1024):
        path = output / f"home-focus8-{width}.png"
        capture(f"{base_url}/?focus=8", path, width, 900)
        print(f"Home focus 8 at {width}px -> {path}")

print(f"Captured {len(routes)} {args.lang} routes at both viewports.")
