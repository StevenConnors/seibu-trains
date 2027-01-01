"""Draw the simulator's ground and foliage textures once and save them in assets/sim/ground.

npm run build:ground    (needs Chrome, Playwright and Pillow)

Rerun after changing a layout, a site, the buildings or the landscape code. Until then
`npm run build` leaves the outdated files out and the page draws the textures itself.
"""
import base64
import json
import os
import shutil
import subprocess
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets/sim/ground"
BASE = "http://localhost:4199/simulator/"
ENCODING = {"edges": {"lossless": True, "quality": 100}, "masks": {"quality": 85}, "layers": {"quality": 85}, "foliage": {"quality": 90}}

DRAW = """async () => {
  const at = path => import(`/assets/js/sim/${path}`);
  const [{ LAYOUTS }, { compileLayout }, { SITES }, { footprints }, { planScene }, { paintMasks }, textures, { SHEETS }] = await Promise.all([
    at("core/layouts.js"), at("core/network.js"), at("scenery/sites.js"), at("scenery/structures/index.js"),
    at("scenery/landscape/index.js"), at("scenery/landscape/ground.js"), at("scenery/landscape/textures.js"), at("scenery/landscape/baked.js")]);
  const encode = bytes => { let text = ""; for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(text); };
  const pack = (name, { width, height, data }) => ({ name, width, height, tiles: SHEETS[name.split("-")[0]], data: data.map(encode) });
  const sheets = [pack("layers", textures.drawLayers()), pack("foliage", textures.drawFoliage())];
  for (const id of Object.keys(LAYOUTS)) {
    const network = compileLayout(LAYOUTS[id]), { plan, planting } = planScene(network, SITES[id], id, footprints(network.layout));
    const masks = paintMasks(plan, planting.trees);
    sheets.push(pack(`edges-${id}`, masks), pack(`masks-${id}`, masks));
  }
  return sheets;
}"""


def save(sheet):
    size = (sheet["width"], sheet["height"])
    planes = [Image.frombytes("RGBA", size, base64.b64decode(data)).split() for data in sheet["data"]]
    blank = Image.new("L", size)
    image = Image.new("RGB", (size[0] * len(sheet["tiles"]), size[1]))
    for n, channels in enumerate(sheet["tiles"]):
        bands = [planes[array][channel] for array, channel in channels]
        bands = bands * 3 if len(bands) == 1 else bands + [blank] * (3 - len(bands))
        image.paste(Image.merge("RGB", bands), (n * size[0], 0))
    path = OUT / f"{sheet['name']}.webp"
    image.save(path, method=6, **ENCODING[sheet["name"].split("-")[0]])
    print(f"{path.name}: {image.width} x {image.height}, {path.stat().st_size / 1e6:.2f} MB")


subprocess.run(["node", "scripts/build.mjs"], cwd=ROOT, check=True)
server = subprocess.Popen(["node", "scripts/serve.mjs"], cwd=ROOT, env={**os.environ, "PORT": "4199"}, stdout=subprocess.PIPE, text=True)
try:
    server.stdout.readline()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=shutil.which("google-chrome"))
        page = browser.new_page()
        page.route("**/sim/main.js*", lambda route: route.abort())
        page.goto(BASE, wait_until="domcontentloaded")
        sheets = page.evaluate(DRAW)
        browser.close()
finally:
    server.terminate()
OUT.mkdir(parents=True, exist_ok=True)
for old in OUT.glob("*.webp"):
    old.unlink()
for sheet in sheets:
    save(sheet)
fingerprint = subprocess.run(["node", "scripts/sim-ground.mjs"], cwd=ROOT, check=True, capture_output=True, text=True).stdout.strip()
(OUT / "source.json").write_text(json.dumps({"fingerprint": fingerprint}) + "\n")
