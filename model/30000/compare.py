"""Compose six model/photo comparison plates from Blender's PNG exports."""

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, PngImagePlugin

ROOT = Path(__file__).resolve().parents[2]
SHOTS = {
    "front": ("Front", "front-near-square.jpg", "ITA-ATU", "CC0 1.0",
              "https://commons.wikimedia.org/wiki/File:Seibu-38810.jpg"),
    "front34": ("Front three-quarter", "front-three-quarter.jpg", "MaedaAkihiko", "CC BY-SA 4.0",
                "https://commons.wikimedia.org/wiki/File:Seibu-Series30000-30001_Haijima-Line_Express.jpg"),
    "side": ("Side", "side-intermediate-angle.jpg", "The RW place", "CC BY-SA 3.0",
             "https://commons.wikimedia.org/wiki/File:Seibu30000-38709.jpg"),
    "detail": ("Cab detail", "detail-cab-led.jpg", "SEMISAYAMASHI", "CC BY-SA 4.0",
               "https://commons.wikimedia.org/wiki/File:Seibu_30101_LED_unlit.jpg"),
    "interior": ("Interior", "interior-saloon.png", "Ichiken-home", "CC BY-SA 3.0",
                 "https://commons.wikimedia.org/wiki/File:" + "西武30000系（7次車）の車内（2014-01-05、飯能駅にて停車中を撮影）_2014-01-21_21-32.png"),
    "night": ("Night", "night-smile-train.jpg", "ebiten / 2nd-train", "Reference only — not for publication",
              "https://2nd-train.net/topics/article/67693/"),
}
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"


def plate(prefix, refs, name):
    title, photo, author, licence, url = SHOTS[name]
    canvas = Image.new("RGB", (2000, 907), "#f3f0ea")
    draw = ImageDraw.Draw(canvas)

    def label(x, y, content, size, color="#302f2c"):
        draw.text((x, y), content, fill=color, font=ImageFont.truetype(FONT, size))

    def image(path, x):
        im = Image.open(path).convert("RGB")
        im.thumbnail((940, 666), Image.Resampling.LANCZOS)
        draw.rectangle((x, 110, x + 939, 775), fill="#e6e0d7")
        canvas.paste(im, (x + (940 - im.width) // 2, 110 + (666 - im.height) // 2))

    label(44, 30, "Seibu 30000 series  /  " + title, 44)
    image(prefix.with_name(f"{prefix.name}_{name}.png"), 44)
    image(refs / photo, 1016)
    label(44, 801, "Procedural model  /  30101F", 26)
    label(1016, 801, "Reference photograph  /  " + author, 26)
    label(1016, 842, licence + " · scaled to fit", 22)
    metadata = PngImagePlugin.PngInfo()
    metadata.add_itxt("Reference source", url)
    metadata.add_itxt("Reference credit", f"{author} · {licence} · scaled to fit")
    canvas.save(prefix.parent / f"compare_{name}.png", pnginfo=metadata)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("prefix", type=Path, help="Same output prefix as render.py")
    parser.add_argument("--refs", type=Path, default=ROOT / "refs" / "30000")
    args = parser.parse_args()
    for view in SHOTS:
        plate(args.prefix, args.refs, view)
