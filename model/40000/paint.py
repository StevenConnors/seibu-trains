"""Procedural livery, L/C upholstery and photo-matched graphic elements."""

import numpy as np
from PIL import Image, ImageDraw, ImageFont

SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
JAPANESE = "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf"
ATLAS = {
    "chichibu": (16, 16, 496, 104), "motomachi": (528, 16, 1008, 104),
    "logo": (16, 128, 136, 248), "lc": (160, 152, 360, 208),
    "40101": (380, 152, 530, 208), "40001": (550, 152, 700, 208),
    "lcd": (724, 144, 1004, 230), "wheel": (16, 276, 104, 364),
    "route": (128, 276, 248, 334), "side1": (270, 276, 424, 334),
    "side10": (444, 276, 598, 334), "poster": (621, 266, 742, 364),
    "routeMap": (778, 269, 1001, 357),
}
PAINT = {
    "silver": ((.71, .735, .74), .29, .74),
    "nose": ((.72, .75, .76), .27, .73),
    "roof": ((.51, .54, .55), .37, .59),
    "skirt": ((.68, .69, .70), .33, .73),
    "hvac": ((.51,.485,.44), .32, .72),
    "chrome": ((.67, .70, .72), .22, .83),
    "steel": ((.26, .28, .29), .39, .80),
    "equipment": ((.125, .105, .095), .62, .35),
    "gearSatin": ((.165,.144,.123), .47, .54),
    "under": ((.047, .046, .044), .71, .14),
    "tread": ((.29, .26, .24), .42, .65),
    "cabTrim": ((.10, .103, .105), .59, .26),
    "insul": ((.27, .145, .085), .36, .16),
    "seal": ((.019, .024, .030), .40, .01),
    "mask": ((.010, .015, .026), .19, .14),
    "apron": ((.026, .029, .033), .39, .15),
    "liner": ((.81, .81, .76), .58, .02),
    "white": ((.91, .91, .87), .38, .02),
    "floor": ((.22, .205, .18), .72, .02),
    "partnerFloor": ((.38, .55, .14), .65, .01),
    "wood": ((.46, .29, .17), .51, .01),
    "orange": ((.9, .34, .053), .46, .02),
    "cyan": ((.012, .40, .67), .29, .16),
    "strap": ((.82, .85, .89), .36, .01),
    "priority": ((.88, .31, .054), .92, 0),
    "headcloth": ((.27, .29, .41), .83, 0),
    "seatArm": ((.074,.083,.092), .44, .16),
    "screen": ((.036, .064, .077), .27, .01),
}


def gradient(nose):
    w, h = 512, 512
    x = np.linspace(0, 1, w)
    cyan, lime = (0,174,239), (122,201,67)
    if nose:
        stops = [0,.24,.392,.55,.76,1]
        colors = [cyan, (6,175,211), lime, (57,181,74), (1,175,212), cyan]
    else:
        stops = [0,.30,.5,.70,1]
        colors = [cyan, (9,179,222), lime, (9,179,222), cyan]
    rgb = np.array([np.interp(x, stops, c) for c in zip(*colors)]).T
    im = np.broadcast_to(rgb, (h, w, 3)).copy()
    im *= np.linspace(1.04, .92, h)[:, None, None]
    for y in range(232 if nose else 222, h-7, 23 if nose else 11):
        a = .17 + .26*y/h if nose else .18
        stripe = a*(.65 + .35*np.sin(np.pi*x))[:,None]
        im[y:y+2] = im[y:y+2]*(1-stripe) + 255*stripe
    if not nose:
        im[:, 250:255] = (134,219,65)
        im[:, 257:262] = (188,223,83)
    return Image.fromarray(im.clip(0, 255).astype(np.uint8))


def atlas():
    im = Image.new("RGBA", (1024, 384))
    d = ImageDraw.Draw(im)
    def label(key, value, size, fill, bg=None, ja=False):
        a, b, c, e = ATLAS[key]
        if bg:
            d.rounded_rectangle((a, b, c, e), 7, fill=bg)
        d.text(((a+c)/2, (b+e)/2), value, font=ImageFont.truetype(JAPANESE if ja else SANS, size),
               anchor="mm", fill=fill)
    for key, title, english in (("chichibu", "西武秩父", "SEIBU-CHICHIBU"),
                                ("motomachi", "元町・中華街", "MOTOMACHI-CHUKAGAI")):
        a, b, c, e = ATLAS[key]
        d.rectangle((a, b, c, e), fill=(12, 23, 25))
        d.rectangle((a+5,b+8,a+105,e-8), fill=(122,178,185))
        d.text((a+55,b+34),"S",fill=(15,104,82),font=ImageFont.truetype(SANS,48),anchor="mm")
        d.text((a+55,e-17),"S-TRAIN",fill=(24,60,88),font=ImageFont.truetype(SANS,15),anchor="mm")
        d.text((a+290,b+32),title,fill=(206,232,238),font=ImageFont.truetype(JAPANESE,51),anchor="mm")
        d.text((a+290,e-15),english,fill=(181,218,231),font=ImageFont.truetype(SANS,19),anchor="mm")
        for j in range(b+3,e,4):
            d.line((a,j,c,j),fill=(11,22,24))
        for i in range(a+3,c,4):
            d.line((i,b,i,e),fill=(11,22,24))
    a,b,c,e = ATLAS["logo"]
    d.ellipse((a+12,b+40,c-12,e-20), outline=(22,139,195), width=12)
    d.ellipse((a+32,b+43,c-32,e-17), outline=(22,139,195), width=8)
    d.polygon([(a+47,b+32),(a+24,b+19),(a+49,b+22),(a+61,b+29),(a+77,b+20),(c-22,b+16),(a+70,b+33)],
              fill=(53,154,78))
    d.text(((a+c)/2,e-9),"西武鉄道",font=ImageFont.truetype(JAPANESE,17),anchor="mm",fill=(22,112,165))
    label("lc", "LONG / CROSS", 24, "white", (0, 174, 239))
    label("40101", "40101", 33, "white")
    label("40001", "40001", 33, "white")
    label("side1", "40101", 32, (76, 82, 87))
    label("side10", "40001", 32, (76, 82, 87))
    label("lcd", "S-TRAIN    西武秩父", 26, (205,231,244), (41,75,104), True)
    label("poster", "西武線", 25, "white", (26,122,93), True)
    label("routeMap", "S-TRAIN", 26, (195,234,241), (31,62,84))
    d.line((811,322,965,322),fill=(74,174,189),width=3)
    for x in range(818,966,23):
        d.ellipse((x-3,319,x+3,325),fill=(210,240,244))
    label("route", "64M", 33, (194,222,246))
    label("wheel", "♿", 52, "white", (25,153,207))
    return im


def uv(key):
    a, b, c, e = ATLAS[key]
    return (np.array([(a,e),(c,e),(c,b),(a,b)], dtype=float) + .5) / [1024,384]


def materials(g):
    ids = {name: g.material(name, *values) for name, values in PAINT.items()}
    def put(key, color, rough, metal=0, im=None, emi=None, alpha=1, cut=False):
        idx = ids[key] = g.material(key, color, rough, metal)
        mat = g.j["materials"][idx]
        pbr = mat["pbrMetallicRoughness"]
        pbr["baseColorFactor"][3] = alpha
        if im is not None:
            pbr["baseColorTexture"] = {"index": im}
        if emi:
            mat["emissiveFactor"] = emi
        if alpha < 1:
            mat.update(alphaMode="BLEND", doubleSided=True)
        if cut:
            mat.update(alphaMode="MASK", alphaCutoff=.48)
    for name, cab in (("doorPaint", False), ("nosePaint", True)):
        put(name, (1,1,1), .34, .08, g.image(gradient(cab), "PNG"))
    sheet = g.image(atlas(), "PNG")
    put("decal", (1,1,1), .42, im=sheet, cut=True)
    put("destination", (1,1,1), .34, im=sheet, emi=[1,1,1])
    g.j["materials"][ids["destination"]]["emissiveTexture"] = {"index": sheet}
    put("windscreen", (.045,.103,.13), .09, alpha=.44)
    put("window", (.035,.10,.075), .14, alpha=.29)
    put("browGlass", (.018,.035,.056), .16, alpha=.19)
    put("head", (.91,.96,1), .16, emi=[1,.95,.79])
    put("tail", (.36,.004,.008), .21, emi=[.61,.004,.007])
    put("headOff", (.082,.089,.10), .2)
    put("tailOff", (.10,.018,.024), .27)
    put("cove", (.91,.96,1), .32, emi=[.83,.93,1])
    rng = np.random.default_rng(40101)
    grain = rng.integers(0, 30, (64,64,1))
    g.j["samplers"].append(dict(g.j["samplers"][0], wrapS=10497, wrapT=10497))
    for key, base, variation, rough in (
        ("seat",[18,49,135],[1,1,2],.93),
        ("seatNavy",[12,22,54],[.4,.5,.7],.94),
        ("floorGrain",[144,145,139],[1,.95,.91],.74),
    ):
        texture = g.image(Image.fromarray((np.array(base)+grain*variation).astype(np.uint8)), "PNG")
        put(key,(1,1,1),rough,im=texture)
        g.j["textures"][texture]["sampler"] = 1
    dots = Image.new("RGBA",(192,192),(213,227,231,15))
    stipple = ImageDraw.Draw(dots)
    for i,y in enumerate(range(5,190,8)):
        for x in range(3+i%2*4,190,8):
            opacity = (y/192)**1.6
            r = 1 + 2.8*opacity
            stipple.ellipse((x-r,y-r,x+r,y+r),fill=(219,232,235,round(29+168*opacity)))
    put("partition",(.82,.92,.94),.22,im=g.image(dots,"PNG"),alpha=.67)
    put("rackGlass",(.70,.83,.85),.24,alpha=.32)
    return ids
