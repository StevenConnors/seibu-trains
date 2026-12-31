"""Compose six attributed L00 reference comparisons from local source photos."""

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

from style import font


ROOT = Path(__file__).resolve().parents[2]
WORK = Path.home() / "l00-work"
SQUARE = "Seibu_SeriesL00_L41.jpg"
OFFICIAL = "seibu_official_L00.jpg"
COUPLER = "Seibu_L00_series_tight_lock_coupler_L11_20260424-IMG_3226.jpg"
INTERIOR = "Seibu_Series_L00-L11_Inside.jpg"
PHOTOS = {
    SQUARE: ("くだんした / Wikimedia Commons · CC BY-SA 4.0", "File:Seibu SeriesL00 L41.jpg"),
    OFFICIAL: ("Seibu Railway · official L00 encyclopedia",
               "© SEIBU Lions / TEZUKA PRODUCTIONS / SEIBU RAILWAY Co., LTD."),
    COUPLER: ("SEMISAYAMASHI / Wikimedia Commons · CC BY-SA 4.0", "L11 close-coupling assembly"),
    INTERIOR: ("MaedaAkihiko / Wikimedia Commons · CC0", "L11 saloon, looking towards the cab"),
}
VIEWS = {
    "front": ("Cab front", SQUARE, (.46, .025, 1, .94), "L41 cab for comparison with the model’s L11"),
    "front34": ("Front three-quarter", OFFICIAL, None, "L11 · official studio photograph"),
    "side": ("Side glazing and Lions livery", OFFICIAL, (.405, .12, .988, .83),
             "L11 · side visible in the official three-quarter photograph"),
    "detail": ("Skirt and tight-lock coupler", COUPLER, None, "L11 · close-up detail"),
    "interior": ("Saloon and Kids SEAT", INTERIOR, None, "L11 · interior daylight"),
    "night": ("Low-light comparison", OFFICIAL, None, "Official dark-studio photograph, not an outdoor night exposure"),
}


def fit(path, size, crop=None):
    with Image.open(path) as source:
        im = ImageOps.exif_transpose(source).convert("RGB")
        if crop:
            im = im.crop(tuple(round(ratio*im.size[i%2]) for i, ratio in enumerate(crop)))
        return ImageOps.contain(im, size, Image.Resampling.LANCZOS)


def comparison(view, renders, refs, out):
    title, filename, crop, note = VIEWS[view]
    credit, source = PHOTOS[filename]
    page = Image.new("RGB", (1712, 803), "#ebe8e1")
    draw = ImageDraw.Draw(page)
    sans = "DejaVu Sans"
    bold = "DejaVu Sans:style=Bold"
    text = "#1b2634"
    draw.text((40, 33), "SEIBU L00   /   " + title.upper(), font=font(bold, 33), fill=text)
    draw.text((40, 103), "01   PROCEDURAL MODEL", font=font(bold, 20), fill=text)
    draw.text((872, 103), "02   REFERENCE PHOTOGRAPH", font=font(bold, 20), fill=text)
    for xpos, path, framing in ((40, renders / (view+".png"), None), (872, refs / filename, crop)):
        panel = (800, 534)
        draw.rectangle((xpos, 140, xpos+panel[0]-1, 140+panel[1]-1), fill="#202831")
        pic = fit(path, panel, framing)
        page.paste(pic, (xpos+(panel[0]-pic.width)//2, 140+(panel[1]-pic.height)//2))
    draw.line((40, 702, 1671, 702), fill="#949892", width=1)
    draw.text((40, 720), note, font=font(sans, 21), fill=text)
    # Draw the Japanese author name separately to ensure coverage without font fallback.
    if credit.startswith("くだんした"):
        name = "くだんした"
        jf = font("IPAGothic", 21)
        draw.text((872, 720), name, font=jf, fill=text)
        draw.text((872+int(jf.getlength(name)), 720), credit[len(name):], font=font(sans, 19), fill=text)
    else:
        draw.text((872, 720), credit, font=font(sans, 19), fill=text)
    draw.text((872, 750), source, font=font(sans, 16), fill=text)
    page.save(out / ("compare_"+view+".png"), optimize=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--renders", type=Path, default=WORK / "renders-v2")
    parser.add_argument("--refs", type=Path, default=ROOT / "refs" / "L00")
    parser.add_argument("--out", type=Path, default=WORK / "comparisons")
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    for view in VIEWS:
        comparison(view, args.renders, args.refs, args.out)
