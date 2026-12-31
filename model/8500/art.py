"""Original vector-style textures for the V3 insignia and destination roll."""

from PIL import Image, ImageDraw, ImageFont
import numpy as np


SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
JAPANESE = "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf"


def lettering(text, size, face, color, fill=(0, 0, 0, 0)):
    image = Image.new("RGBA", size, fill)
    draw = ImageDraw.Draw(image)
    f = ImageFont.truetype(face, 160)
    bounds = draw.textbbox((0, 0), text, font=f)
    ink = Image.new("RGBA", (bounds[2] - bounds[0], bounds[3] - bounds[1]))
    ImageDraw.Draw(ink).text((-bounds[0], -bounds[1]), text, font=f, fill=color)
    ink = ink.resize((int(size[0] * .94), int(size[1] * .86)), Image.Resampling.LANCZOS)
    image.alpha_composite(ink, ((size[0] - ink.width) // 2, (size[1] - ink.height) // 2))
    return image


def sign(japanese, size):
    image = Image.new("RGB", size, "#080e12")
    w,h = size
    label = lettering(japanese, (int(w*.83),int(h*.59)), JAPANESE, "#fffdf5")
    image.paste(label, ((w-label.width)//2,(h-label.height)//2), label)
    return image


def emblem():
    image = Image.new("RGBA", (384, 304))
    d = ImageDraw.Draw(image)
    d.ellipse((9, 8, 375, 296), fill="#fffef6")
    d.ellipse((22, 20, 362, 284), fill="#008e60", outline="#148262", width=4)
    mane = [(54,139),(61,124),(83,117),(106,92),(119,65),(144,68),(163,47),(203,52),
            (242,68),(279,91),(308,113),(338,125),(316,143),(342,152),(324,173),(292,191),
            (319,195),(299,214),(267,220),(280,231),(234,252),(194,251),(165,232),(151,210),
            (128,203),(117,185),(92,181),(82,168),(63,168)]
    d.polygon(mane, fill="#e4e1d7", outline="#aaa99e", width=3)
    d.polygon([(133,100),(154,67),(191,62),(227,70),(275,95),(311,121),(280,117),(240,100),(205,95),(179,101),(166,123)],
              fill="#f9f7ee")
    d.polygon([(75,127),(107,103),(128,100),(145,109),(161,101),(180,106),(183,133),(169,160),(155,174),
               (165,202),(145,194),(136,179),(119,179),(98,168),(84,163),(74,152)], fill="#f4f1e7")
    d.ellipse((63, 130, 91, 150), fill="#343635")
    d.polygon([(91,154),(112,152),(128,165),(124,185),(109,183),(99,174)], fill="#af4a4b")
    d.polygon([(103,154),(112,168),(114,155)], fill="#fff8e9")
    d.line([(102,121),(117,111),(135,112),(142,121)], fill="#77796d", width=4)
    d.ellipse((117, 116, 128, 126), fill="#333731")
    d.arc((139, 102, 182, 153), 190, 321, fill="#7d8177", width=5)
    for coords in [
        [(186,83),(223,86),(256,103),(301,126)], [(192,114),(227,116),(276,144),(324,155)],
        [(186,141),(221,153),(256,179),(296,188)], [(178,162),(190,191),(222,218),(260,228)],
        [(164,184),(181,223),(209,241)], [(145,126),(136,139),(144,151),(158,154)],
        [(132,158),(148,172),(161,168)],
    ]:
        d.line(coords, fill="#9b9e93", width=3, joint="curve")
    return image


def moquette(color):
    rng = np.random.default_rng(8500)
    grain = rng.normal(0, 7, (128,128,1)) + (np.indices((128,128)).sum(0)%2)[...,None]*5
    image = Image.fromarray(np.uint8(np.clip(np.array(color)+grain,0,255)))
    draw = ImageDraw.Draw(image)
    for y in range(7,128,15):
        for x in range(7,128,16):
            u,v = x+rng.integers(-4,5),y+rng.integers(-4,5)
            accent = tuple(min(c+25,255) for c in color) if (u+v)%2 else tuple(max(c-17,0) for c in color)
            draw.line([(u-4,v+2),(u,v),(u+5,v+1)],fill=accent,width=1)
    return image


def dust():
    rng = np.random.default_rng(8521)
    v = np.linspace(-1,1,128)[:,None]
    worn = np.exp(-2.8*v*v) * (9+3*np.sin(12*v))
    noise = rng.normal(0,3,(128,512)) + rng.normal(0,1.1,(128,1))
    return Image.fromarray(np.uint8(np.clip([139,136,126]+(noise-worn)[...,None],0,255)))


def labels():
    images = {
        "leoBadge": emblem(),
        "leoType": lettering("LEO LINER", (512, 112), SANS, "#0072ce"),
        "setType": lettering("V₃", (144, 113), SERIF, "#b5b0a1"),
        "signDriver": sign("ワンマン", (384,128)),
        "signShuttle": sign("西武球場前－西武遊園地", (880,128)),
        "sosLabel": lettering("SOS", (112,60), SANS, "#fffaf4", "#a21c30"),
        "blueMoquette": moquette((30,53,137)),
        "redMoquette": moquette((156,29,58)),
        "tyreDust": dust(),
    }
    for number in range(8521, 8525):
        serial = lettering(str(number), (288, 100), SANS, "#fffef7")
        images[f"apron{number}"] = serial.transform((308,100),Image.Transform.AFFINE,
                                                    (1,.24,-24,0,1,0),Image.Resampling.BICUBIC)
        images[f"side{number}"] = lettering(str(number), (180, 70), SANS, "#4d514c")
    return images
