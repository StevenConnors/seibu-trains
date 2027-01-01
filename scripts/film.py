"""Render the guided tour to MP4, frame by frame, across several browsers.

python3 scripts/film.py out.mp4 [--seconds 75] [--fps 30] [--workers 4] [--size 1920x1080]
Each worker steps the deterministic simulation from zero and renders only its own slice.
"""
import argparse
import base64
import multiprocessing
import pathlib
import shutil
import subprocess
import time
from playwright.sync_api import sync_playwright


def work(index, start, stop, args, folder):
    width, height = map(int, args.size.split("x"))
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=shutil.which("google-chrome"), args=[
            "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        page = browser.new_page(viewport={"width": width, "height": height})
        page.set_default_timeout(900000)
        page.on("pageerror", lambda e: print("[pageerror]", e, flush=True))
        page.goto(f"{args.base}?capture&{args.url}")
        page.wait_for_function("document.documentElement.dataset.simReady === 'true'")
        page.evaluate("sim.stage.startTour()")
        if start:
            page.evaluate("([n, fps]) => { for (let i = 0; i < n; i++) sim.step(1 / fps, false) }", [start, args.fps])
        began = time.time()
        for frame in range(start, stop):
            data = page.evaluate("fps => { sim.step(1 / fps); return sim.ctx.canvas.toDataURL('image/jpeg', .95) }", args.fps)
            (folder / f"{frame:05}.jpg").write_bytes(base64.b64decode(data.split(",", 1)[1]))
            if (frame - start) % 30 == 0:
                print(index, frame, stop, f"{(time.time() - began) / (frame - start + 1):.2f}s/frame", flush=True)
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("out")
    parser.add_argument("--seconds", type=float, default=75)
    parser.add_argument("--start", type=float, default=0)
    parser.add_argument("--fps", type=int, default=30)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--size", default="1920x1080")
    parser.add_argument("--url", default="")
    parser.add_argument("--base", default="http://localhost:4173/simulator/")
    parser.add_argument("--frames", default="/tmp/film")
    args = parser.parse_args()
    folder = pathlib.Path(args.frames)
    folder.mkdir(parents=True, exist_ok=True)
    first, last = round(args.start * args.fps), round((args.start + args.seconds) * args.fps)
    marks = [first + (last - first) * i // args.workers for i in range(args.workers + 1)]
    jobs = [multiprocessing.Process(target=work, args=(i, marks[i], marks[i + 1], args, folder)) for i in range(args.workers)]
    for job in jobs:
        job.start()
    for job in jobs:
        job.join()
    if any(job.exitcode for job in jobs):
        raise SystemExit("A render worker failed")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-start_number", str(first), "-framerate", str(args.fps),
                    "-i", str(folder / "%05d.jpg"), "-c:v", "libx264", "-crf", "18", "-preset", "slow",
                    "-pix_fmt", "yuv420p", "-movflags", "+faststart", args.out], check=True)
