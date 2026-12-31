"""Compose six credited local review plates; source photos are not web assets."""

import argparse
from pathlib import Path
import re

from PIL import Image, ImageDraw, ImageFont, ImageOps, PngImagePlugin

REF = Path(__file__).resolve().parents[2]/"refs"/"40000"
VIEWS = {
    "front": ("Cab face", "Shun’ichi Murakami / Travel Watch (Impress)"),
    "front34": ("Three-quarter approach", "Seibu Railway"),
    "side": ("Car 2 broadside", "RailFile.jp"),
    "detail": ("Destination and headlamps", "Shun’ichi Murakami / Travel Watch (Impress)"),
    "interior": ("L/C seats in cross mode", "Shun’ichi Murakami / Travel Watch (Impress)"),
    "night": ("Platform lighting at night", "Shamoji / Ameba Blog"),
}


def compare(directory,name):
    title,credit = VIEWS[name]
    photo = Image.open(REF/f"{name}.jpg").convert("RGB")
    model = Image.open(directory/f"model-{name}.png").convert("RGB")
    entry = next(line for line in (REF/"SOURCES.md").read_text().splitlines()
                 if line.startswith(f"| `{name}.jpg`"))
    url = re.search(r"\]\((https?://[^)]+)\)",entry).group(1)
    w = 940
    h = round(w*photo.height/photo.width)
    gap,margin,top = 24,48,142
    sheet = Image.new("RGB",(2*(margin+w)+gap,top+h+102),"#f5f3ed")
    d = ImageDraw.Draw(sheet)
    def label(x,y,string,size,ink="#20262c"):
        d.text((x,y),string,fill=ink,font=ImageFont.truetype("DejaVuSans.ttf",size))
    label(margin,31,f"Seibu 40000 series  /  {title}",35)
    label(margin,104,"40101F  ·  Procedural model",21)
    label(margin+w+gap,104,"Reference photograph",21)
    for x,img in [(margin,model),(margin+w+gap,photo)]:
        sheet.paste(ImageOps.fit(img,(w,h),Image.Resampling.LANCZOS),(x,top))
    label(margin+w+gap,top+h+12,credit,21)
    label(margin,top+h+54,"Internal comparison only · Photo rights remain with the source",19,"#515b64")
    meta = PngImagePlugin.PngInfo()
    meta.add_text("Source",url)
    meta.add_text("Photo credit",credit)
    sheet.save(directory/f"40000-{name}.png",pnginfo=meta)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--out",type=Path,default=Path("/tmp/40000_pass1"))
    args = cli.parse_args()
    for name in VIEWS:
        compare(args.out,name)
