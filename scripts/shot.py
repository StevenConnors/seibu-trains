"""Screenshot the simulator headlessly (software WebGL; expect seconds per frame).

python3 scripts/shot.py out.png [--url QUERY] [--js "sim.stage.setCamera('cab')"] [--run SECONDS] [--size 1600x900]
"""
import argparse
import shutil
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("out")
parser.add_argument("--url", default="")
parser.add_argument("--js", default="")
parser.add_argument("--run", type=float, default=0)
parser.add_argument("--size", default="1600x900")
parser.add_argument("--base", default="http://localhost:4173/simulator/")
args = parser.parse_args()
width, height = map(int, args.size.split("x"))
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which("google-chrome"), args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    page = browser.new_page(viewport={"width": width, "height": height})
    errors = []
    page.on("console", lambda m: print(f"[{m.type}] {m.text}") if m.type in ("error", "warning", "log") else None)
    page.on("pageerror", lambda e: errors.append(e) or print("[pageerror]", e, flush=True))
    page.goto(f"{args.base}?capture&{args.url}")
    page.wait_for_function("document.documentElement.dataset.simReady === 'true'", timeout=60000)
    if args.run:
        page.evaluate("t => { for (let i = 0; i < t * 30; i++) sim.step(1 / 30, false) }", args.run)
    if args.js:
        page.evaluate(args.js)
    page.evaluate("sim.step(1 / 30)")
    print(page.evaluate("JSON.stringify(sim.ctx.renderer.info.render)"))
    page.screenshot(path=args.out, timeout=240000)
    browser.close()
