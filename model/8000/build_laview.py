"""Procedural Seibu 001 series "Laview" -> laview.glb (meters, glTF Y-up, nose tip at origin, train along +X)."""
import io, json, struct, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUT = "/home/ubuntu/repos/laview/web/laview.glb"
A, ZC, HT, HB = 1.40, 2.25, 1.45, 1.25          # half width, section centre, up/down extents (roof 3.70, body bottom 1.00)
LN, L1, L2, GAP, RE = 2.6, 20.5, 20.0, 0.5, 0.35  # nose length, lead / middle car length, coupling gap, end rounding
NPHI = 192

# ---------------------------------------------------------------- body surface
def sect(x, kind, L):
    """half-width, top extent, bottom extent, superellipse exponents for a section at x."""
    x = np.asarray(x, float)
    a = np.full_like(x, A); ht = np.full_like(x, HT); hb = np.full_like(x, HB)
    nt = np.full_like(x, 3.0); nb = np.full_like(x, 6.0)
    if kind == "lead":
        u = np.clip((LN - x) / LN, 0, 1)
        a = A * (1 - u ** 2.0) ** (1 / 2.4)
        ht = HT * (1 - u ** 1.7) ** (1 / 2.0)
        hb = HB * (1 - u ** 5.0) ** (1 / 3.0)
        w = (1 - u) ** 1.5
        nt = 2.2 + 0.8 * w; nb = 2.4 + 3.6 * w
    else:  # rounded front end on middle cars
        e = np.clip((RE - x) / RE, 0, 1)
        s = 1 - 0.1 * (1 - np.sqrt(1 - e ** 2))
        a, ht, hb = a * s, ht * s, hb * s
    e = np.clip((x - (L - RE)) / RE, 0, 1)
    s = 1 - 0.1 * (1 - np.sqrt(np.clip(1 - e ** 2, 0, 1)))
    return a * s, ht * s, hb * s, nt, nb

def surf(x, phi, kind, L):
    a, ht, hb, nt, nb = sect(x, kind, L)
    c, s = np.cos(phi), np.sin(phi)
    up = s >= 0
    n = np.where(up, nt, nb); h = np.where(up, ht, hb)
    y = a * np.sign(c) * np.abs(c) ** (2 / n)
    z = ZC + h * np.sign(s) * np.abs(s) ** (2 / n)
    return np.stack([x * np.ones_like(phi), y, z], -1)

def surf_normal(x, phi, kind, L, e=1e-4):
    dx = surf(x + e, phi, kind, L) - surf(np.maximum(x - e, 0), phi, kind, L)
    dp = surf(x, phi + e, kind, L) - surf(x, phi - e, kind, L)
    n = np.cross(dp, dx)
    ln = np.linalg.norm(n, axis=-1, keepdims=True)
    n = np.where(ln > 1e-12, n / np.maximum(ln, 1e-12), np.array([-1.0, 0, 0]))
    return n

# ---------------------------------------------------------------- 2D helpers
def sm(e0, e1, v):
    t = np.clip((v - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

def sd_rrect(px, pz, x0, x1, z0, z1, r):
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    hx, hz = (x1 - x0) / 2 - r, (z1 - z0) / 2 - r
    qx, qz = np.abs(px - cx) - hx, np.abs(pz - cz) - hz
    return np.hypot(np.maximum(qx, 0), np.maximum(qz, 0)) + np.minimum(np.maximum(qx, qz), 0) - r

AA = 0.004
def cover(d): return 1 - sm(-AA, AA, d)          # 1 inside (d<0)
def lerp(a, b, t): return a + (b - a) * t[..., None] if a.ndim == 3 or b.ndim == 3 else a + (b - a) * t

SILVER = np.array([0.80, 0.81, 0.82]); BLACK = np.array([0.025, 0.025, 0.028])
YELLOW = np.array([0.88, 0.66, 0.10])

class Layers:
    def __init__(s, shape):
        s.col = np.ones(shape + (3,)) * SILVER
        s.rough = np.full(shape, 0.22); s.metal = np.full(shape, 0.9)
        s.emi = np.zeros(shape + (3,))
    def paint(s, t, col=None, rough=None, metal=None, emi=None):
        t = np.clip(t, 0, 1)
        if col is not None: s.col = s.col + (np.broadcast_to(col, s.col.shape) - s.col) * t[..., None]
        if rough is not None: s.rough = s.rough + (np.broadcast_to(rough, s.rough.shape) - s.rough) * t
        if metal is not None: s.metal = s.metal + (np.broadcast_to(metal, s.metal.shape) - s.metal) * t
        if emi is not None: s.emi = s.emi + (np.broadcast_to(emi, s.emi.shape) - s.emi) * t[..., None]

def interior(lx, lz, w, h, wx0):
    """Fake cabin seen through a side window. lx,lz local coords inside the window (m)."""
    col = np.ones(lx.shape + (3,)) * np.array([0.05, 0.055, 0.06])
    far = sm(0.10 * h, 0.2 * h, lz) * (1 - sm(0.86 * h, 0.92 * h, lz))      # far-side windows (daylight)
    col += far[..., None] * np.array([0.26, 0.30, 0.30])
    ceil = sm(0.93 * h, 0.97 * h, lz)
    col = col + (np.array([0.75, 0.70, 0.60]) - col) * ceil[..., None]
    wx = lx + wx0
    for far_row, (shade, off) in enumerate([(0.55, 0.38), (1.0, 0.0)]):    # far row first (behind)
        ph = np.mod(wx - off, 1.025)
        zz = lz + 0.0
        top = 0.78 * h + (0.08 if far_row == 0 else 0.0) * h * 0
        tilt = 0.10 * (zz / h)
        d = sd_rrect(ph - tilt, zz, 0.18, 0.42, -0.3, top - (0.12 * h if far_row == 0 else 0), 0.07)
        head = sd_rrect(ph - tilt, zz, 0.22, 0.40, top - 0.02, top + 0.10 - (0.12 * h if far_row == 0 else 0), 0.05)
        m = np.maximum(cover(d), cover(head))
        grad = 0.75 + 0.25 * (zz / h)
        seat = YELLOW[None, None, :] * (shade * grad)[..., None]
        col = col + (seat - col) * m[..., None]
    col = col * np.array([0.52, 0.56, 0.58])                                 # tinted glass
    emi = (np.array([0.9, 0.72, 0.45]) * 0.9) * ceil[..., None] + np.array([0.20, 0.15, 0.07]) * (1 - ceil)[..., None] * 0.6
    return col, emi

def side_features(Ly, P, N, wins, doors, small_wins, logos):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    side = (np.abs(y) > 0.95) & (np.abs(N[..., 1]) > 0.35)
    sf = side.astype(float)
    for (x0, x1, z0, z1, r) in wins:
        d = sd_rrect(x, z, x0, x1, z0, z1, r)
        Ly.paint(cover(d) * sf, BLACK, 0.55, 0.0)                              # rubber gasket
        di = d + 0.022
        if (x1 - x0) > 0.7:
            col, emi = interior(x - x0, z - z0, x1 - x0, z1 - z0, x0)
        else:
            col = np.ones(x.shape + (3,)) * np.array([0.04, 0.045, 0.05]); emi = np.zeros(x.shape + (3,))
        t = cover(di) * sf
        Ly.paint(t, None, 0.04, 0.0)
        Ly.col = Ly.col + (col - Ly.col) * t[..., None]
        Ly.emi = Ly.emi + (emi - Ly.emi) * t[..., None]
    for (x0, x1, z0, z1) in doors:
        d = sd_rrect(x, z, x0, x1, z0, z1, 0.05)
        seam = cover(np.abs(d) - 0.004) * sf
        Ly.paint(seam, np.array([0.18, 0.18, 0.19]), 0.5, 0.3)
        wx0, wx1 = x0 + 0.12, x1 - 0.12
        dw = sd_rrect(x, z, wx0, wx1, z1 - 0.85, z1 - 0.18, 0.06)
        Ly.paint(cover(dw) * sf, BLACK, 0.5, 0.0)
        Ly.paint(cover(dw + 0.018) * sf, np.array([0.05, 0.055, 0.06]), 0.04, 0.0)
        hd = sd_rrect(x, z, x0 + 0.05, x0 + 0.09, 1.95, 2.25, 0.015)             # recessed handle
        Ly.paint(cover(hd) * sf, np.array([0.35, 0.36, 0.37]), 0.35, 0.8)
    for (cx, cz) in logos:
        rr = np.hypot(x - cx, z - cz)
        ring = cover(np.abs(rr - 0.105) - 0.028) * sf
        Ly.paint(ring, np.array([0.05, 0.38, 0.78]), 0.35, 0.0)
        leaf = cover(np.hypot((x - cx) * 1.6, z - (cz + 0.155)) - 0.035) * sf
        Ly.paint(leaf, np.array([0.15, 0.62, 0.30]), 0.35, 0.0)
    under = sm(-0.55, -0.85, N[..., 2])
    Ly.paint(under, np.array([0.10, 0.10, 0.11]), 0.7, 0.2)

def text_img(txt, wpx, hpx):
    f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf", int(hpx * 0.8))
    im = Image.new("L", (wpx, hpx), 0); d = ImageDraw.Draw(im)
    bb = d.textbbox((0, 0), txt, font=f)
    d.text(((wpx - (bb[2] - bb[0])) / 2 - bb[0], (hpx - (bb[3] - bb[1])) / 2 - bb[1]), txt, fill=255, font=f)
    return np.asarray(im).astype(float) / 255

DEST = text_img("LTD.EXP  CHICHIBU", 640, 64)

def nose_features(Ly, P, N):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    front = (x < 1.9).astype(float) * sm(0.15, 0.35, -N[..., 0] + 0.6)
    ay, az = np.abs(y), np.abs(z - 2.66)
    f = (ay / 1.16) ** 2.4 + (az / 0.64) ** 2.4
    fr = f ** (1 / 2.4) - 1                                                   # ~ normalized distance (0 at edge)
    d = fr * 0.64
    Ly.paint(cover(d) * front, BLACK, 0.45, 0.0)
    glass = cover(d + 0.035) * front
    # cab interior behind windshield
    cab = np.ones(x.shape + (3,)) * np.array([0.035, 0.04, 0.045])
    dash = sm(2.25, 2.15, z)
    cab = cab + (np.array([0.10, 0.10, 0.11]) - cab) * dash[..., None]
    cab = cab + (np.array([0.16, 0.17, 0.18]) - cab) * (sm(3.10, 3.3, z))[..., None]
    Ly.paint(glass, None, 0.03, 0.0)
    Ly.col = Ly.col + (cab - Ly.col) * glass[..., None]
    Ly.paint(cover(ay - 0.022) * glass, BLACK, 0.4, 0.0)                         # centre pillar
    for sy in (-1, 1):                                                         # headlights + tail lights
        r = np.hypot(y - sy * 0.60, z - 3.10)
        Ly.paint(cover(r - 0.085) * glass, np.array([0.25, 0.25, 0.26]), 0.2, 0.5)
        Ly.paint(cover(r - 0.055) * glass, np.array([1.0, 1.0, 0.97]), 0.1, 0.0, np.array([1.0, 0.98, 0.92]) * 3)
        r2 = np.hypot(y - sy * 0.86, z - 3.02)
        Ly.paint(cover(r2 - 0.04) * glass, np.array([0.35, 0.03, 0.03]), 0.1, 0.0, np.array([0.25, 0.0, 0.0]))
    # destination display (viewer's lower right -> -y)
    y0, y1, z0, z1 = -0.80, -0.28, 2.15, 2.27
    inside = (y > y0) & (y < y1) & (z > z0) & (z < z1)
    Ly.paint(inside * glass, np.array([0.02, 0.02, 0.02]), 0.05, 0.0)
    ci = np.clip(((y1 - y) / (y1 - y0) * DEST.shape[1]).astype(int), 0, DEST.shape[1] - 1)
    ri = np.clip(((z1 - z) / (z1 - z0) * DEST.shape[0]).astype(int), 0, DEST.shape[0] - 1)
    tx = DEST[ri, ci] * inside * glass
    Ly.paint(tx, np.array([1.0, 0.55, 0.1]), None, None, np.array([1.0, 0.45, 0.05]) * 2)
    # chrome "smile" slot and centre seam under the glass
    slot = sd_rrect(y, z, -0.36, 0.36, 1.92, 1.965, 0.02)
    Ly.paint(cover(slot) * front, np.array([0.12, 0.12, 0.13]), 0.3, 0.6)
    Ly.paint(cover(sd_rrect(y, z, -0.36, 0.36, 1.955, 1.965, 0.005)) * front, np.array([0.95, 0.95, 0.96]), 0.05, 1.0)
    seam = cover(ay - 0.004) * (z < 1.90) * (z > 1.05) * front
    Ly.paint(seam, np.array([0.2, 0.2, 0.21]), 0.5, 0.3)
    for sy in (-1, 1):
        seam2 = cover(np.abs(y - sy * 0.98) - 0.004) * (z < 2.0) * (z > 1.05) * front
        Ly.paint(seam2, np.array([0.2, 0.2, 0.21]), 0.5, 0.3)

def bake(kind, L, xmap, W, H, feats):
    U, V = np.meshgrid((np.arange(W) + .5) / W, (np.arange(H) + .5) / H)
    X = xmap(U); PHI = -np.pi / 2 + V * 2 * np.pi
    P = surf(X, PHI, kind, L); N = surf_normal(X, PHI, kind, L)
    Ly = Layers(U.shape); feats(Ly, P, N)
    return Ly

def to_img(arr, q=92):
    im = Image.fromarray((np.clip(arr, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8)) if arr.ndim == 3 else None
    return im

def layer_images(Ly):
    col = Image.fromarray((np.clip(Ly.col, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8))
    mr = np.stack([np.ones_like(Ly.rough), Ly.rough, Ly.metal], -1)
    mr = Image.fromarray((np.clip(mr, 0, 1) * 255 + .5).astype(np.uint8))
    emi = Image.fromarray((np.clip(Ly.emi / 3.0, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8))
    return col, mr, emi

# ---------------------------------------------------------------- meshes
class Mesh:
    def __init__(s): s.p, s.n, s.uv, s.i = [], [], [], []; s.count = 0
    def add(s, p, n, uv, idx):
        p = np.asarray(p, float).reshape(-1, 3); n = np.asarray(n, float).reshape(-1, 3)
        uv = np.zeros((len(p), 2)) if uv is None else np.asarray(uv, float).reshape(-1, 2)
        idx = np.asarray(idx, np.int64).reshape(-1, 3)
        a, b, c = p[idx[:, 0]], p[idx[:, 1]], p[idx[:, 2]]
        fn = np.cross(b - a, c - a); vn = n[idx[:, 0]] + n[idx[:, 1]] + n[idx[:, 2]]
        flip = (fn * vn).sum(1) < 0
        idx[flip] = idx[flip][:, [0, 2, 1]]
        s.p.append(p); s.n.append(n); s.uv.append(uv); s.i.append(idx + s.count); s.count += len(p)
    def arrays(s):
        return (np.concatenate(s.p), np.concatenate(s.n), np.concatenate(s.uv), np.concatenate(s.i))

def grid_idx(nx, ny):
    i, j = np.meshgrid(np.arange(nx - 1), np.arange(ny - 1), indexing="ij")
    a = i * ny + j; b = (i + 1) * ny + j; c = (i + 1) * ny + j + 1; d = i * ny + j + 1
    return np.stack([np.stack([a, b, c], -1), np.stack([a, c, d], -1)], -2).reshape(-1, 3)

def loft(m, kind, L, xs, us, cap_start=None, cap_end=False):
    phis = -np.pi / 2 + np.linspace(0, 1, NPHI + 1) * 2 * np.pi
    X, PH = np.meshgrid(xs, phis, indexing="ij")
    P = surf(X, PH, kind, L); N = surf_normal(X, PH, kind, L)
    UV = np.stack(np.meshgrid(us, np.linspace(0, 1, NPHI + 1), indexing="ij"), -1)
    m.add(P, N, UV, grid_idx(len(xs), NPHI + 1))
    if cap_start == "tip":
        ring = P[0]; tip = np.array([[0.0, 0.0, ZC]])
        p = np.concatenate([tip, ring]); n = np.concatenate([[[-1.0, 0, 0]], N[0]])
        uv = np.concatenate([[[0.0, 0.5]], UV[0]])
        idx = [[0, k + 1, k + 2] for k in range(NPHI)]
        m.add(p, n, uv, idx)
    for end, flag, sgn in ((0, cap_start == "flat", -1), (-1, cap_end, 1)):
        if flag:
            ring = P[end]; cen = ring.mean(0, keepdims=True)
            p = np.concatenate([cen, ring]); n = np.tile([[sgn * 1.0, 0, 0]], (len(p), 1))
            uv = np.tile(UV[end][:1], (len(p), 1))
            m.add(p, n, uv, [[0, k + 1, k + 2] for k in range(NPHI)])

def box(m, x0, x1, y0, y1, z0, z1):
    for ax in range(3):
        for sgn in (-1, 1):
            n = np.zeros(3); n[ax] = sgn
            lo, hi = np.array([x0, y0, z0]), np.array([x1, y1, z1])
            o = [a for a in range(3) if a != ax]
            pts = []
            for (s, t) in ((0, 0), (1, 0), (1, 1), (0, 1)):
                q = lo.copy(); q[ax] = hi[ax] if sgn > 0 else lo[ax]
                q[o[0]] = hi[o[0]] if s else lo[o[0]]; q[o[1]] = hi[o[1]] if t else lo[o[1]]
                pts.append(q)
            m.add(pts, np.tile(n, (4, 1)), None, [[0, 1, 2], [0, 2, 3]])

def extrude(m, poly, z0, z1):
    poly = np.asarray(poly, float); k = len(poly)
    nxt = np.roll(poly, -1, 0); prv = np.roll(poly, 1, 0)
    t = nxt - prv; nrm = np.stack([t[:, 1], -t[:, 0]], 1); nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
    cen = poly.mean(0)
    if ((poly - cen) * nrm).sum() < 0: nrm = -nrm
    p = np.concatenate([np.c_[poly, np.full(k, z0)], np.c_[poly, np.full(k, z1)]])
    n = np.concatenate([np.c_[nrm, np.zeros(k)]] * 2)
    idx = [[j, (j + 1) % k, k + (j + 1) % k] for j in range(k)] + [[j, k + (j + 1) % k, k + j] for j in range(k)]
    m.add(p, n, None, idx)
    for z, s in ((z0, -1), (z1, 1)):
        pc = np.concatenate([[[cen[0], cen[1], z]], np.c_[poly, np.full(k, z)]])
        m.add(pc, np.tile([0, 0, s], (k + 1, 1)), None, [[0, j + 1, (j + 1) % k + 1] for j in range(k)])

def cylinder(m, p0, p1, r, seg=24, caps=True):
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
    ax = p1 - p0; ax /= np.linalg.norm(ax)
    tmp = np.array([0, 0, 1.0]) if abs(ax[2]) < 0.9 else np.array([1.0, 0, 0])
    u = np.cross(ax, tmp); u /= np.linalg.norm(u); v = np.cross(ax, u)
    th = np.linspace(0, 2 * np.pi, seg + 1)
    ring = np.cos(th)[:, None] * u + np.sin(th)[:, None] * v
    p = np.concatenate([p0 + r * ring, p1 + r * ring]); n = np.concatenate([ring, ring])
    k = seg + 1
    m.add(p, n, None, [[j, j + 1, k + j + 1] for j in range(seg)] + [[j, k + j + 1, k + j] for j in range(seg)])
    if caps:
        for c, s in ((p0, -1), (p1, 1)):
            pc = np.concatenate([[c], c + r * ring]); m.add(pc, np.tile(s * ax, (k + 1, 1)), None, [[0, j + 1, j + 2] for j in range(seg)])

def bogie(mats, xc):
    fr, wh = mats["dark"], mats["steel"]
    box(fr, xc - 1.45, xc + 1.45, -1.0, 1.0, 0.50, 0.78)
    for sy in (-1, 1):
        box(fr, xc - 1.6, xc + 1.6, sy * 0.92 - 0.12, sy * 0.92 + 0.12, 0.38, 0.72)
        for dx in (-1.05, 1.05):
            cylinder(wh, (xc + dx, sy * 0.53, 0.43), (xc + dx, sy * 0.68, 0.43), 0.43, 36)
            cylinder(fr, (xc + dx, sy * 0.68, 0.43), (xc + dx, sy * 0.86, 0.43), 0.14, 16)
    for dx in (-1.05, 1.05):
        cylinder(wh, (xc + dx, -0.53, 0.43), (xc + dx, 0.53, 0.43), 0.08, 12, False)

def underframe(mats, x0, x1, b1, b2):
    box(mats["under"], x0, x1, -1.22, 1.22, 0.72, 1.02)
    for (a, b) in ((b1 + 1.9, b2 - 1.9),):
        n = 5; xs = np.linspace(a, b, n + 1)
        for k in range(n):
            box(mats["dark"], xs[k] + 0.08, xs[k + 1] - 0.08, -1.18, 1.18, 0.48, 0.74)

def roof_gear(mats, x0, x1):
    g = mats["roof"]
    box(g, x0, x1, -0.85, 0.85, 3.60, 3.86)
    for k in np.arange(x0 + 0.3, x1 - 0.2, 0.18):
        for sy in (-1, 1):
            box(mats["dark"], k, k + 0.07, sy * 0.86 - 0.01, sy * 0.86 + 0.01, 3.64, 3.82)

def pantograph(mats, xc):
    g, d = mats["dark"], mats["roof"]
    box(g, xc - 0.6, xc + 0.6, -0.65, 0.65, 3.68, 3.76)
    for sy in (-0.45, 0.45):
        cylinder(d, (xc - 0.5, sy, 3.66), (xc - 0.5, sy, 3.78), 0.06, 12)
        cylinder(d, (xc + 0.5, sy, 3.66), (xc + 0.5, sy, 3.78), 0.06, 12)
    a0 = (xc - 0.35, 0, 3.80); a1 = (xc + 0.65, 0, 4.15); a2 = (xc - 0.1, 0, 4.45)
    for sy in (-0.12, 0.12):
        cylinder(g, (a0[0], sy, a0[2]), (a1[0], sy, a1[2]), 0.03, 10)
    cylinder(g, a1, a2, 0.025, 10)
    cylinder(g, (a2[0], -0.8, a2[2]), (a2[0], 0.8, a2[2]), 0.025, 10)
    cylinder(d, (a2[0] + 0.12, -0.75, a2[2] + 0.02), (a2[0] + 0.12, 0.75, a2[2] + 0.02), 0.02, 10)

def skirt(mats):
    hw, p, x0, depth = 1.12, 3.0, 0.30, 0.45
    ys = np.linspace(-1, 1, 81)
    front = [(x0 + depth * (1 - (1 - np.abs(t) ** p) ** (1 / p)), t * hw) for t in ys]
    poly = front + [(2.2, hw), (2.2, -hw)]
    extrude(mats["silver"], poly, 0.60, 1.02)
    box(mats["black"], x0 - 0.02, 0.9, -0.36, 0.36, 0.80, 1.03)          # coupler recess
    box(mats["dark"], x0 - 0.06, 0.6, -0.12, 0.12, 0.86, 0.97)           # coupler head

def gangway(mats, x0, x1):
    box(mats["black"], x0, x1, -0.62, 0.62, 1.15, 3.25)

# ---------------------------------------------------------------- glb writer
class GLB:
    def __init__(s):
        s.j = {"asset": {"version": "2.0", "generator": "build_laview.py"}, "scene": 0, "scenes": [{"nodes": []}],
               "nodes": [], "meshes": [], "materials": [], "textures": [], "images": [], "samplers": [
                   {"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}],
               "accessors": [], "bufferViews": [], "buffers": []}
        s.bin = bytearray()
    def view(s, data, target=None):
        while len(s.bin) % 4: s.bin.append(0)
        v = {"buffer": 0, "byteOffset": len(s.bin), "byteLength": len(data)}
        if target: v["target"] = target
        s.bin += data; s.j["bufferViews"].append(v); return len(s.j["bufferViews"]) - 1
    def acc(s, arr, typ, comp, target, minmax=False):
        bv = s.view(arr.tobytes(), target)
        a = {"bufferView": bv, "componentType": comp, "count": len(arr), "type": typ}
        if minmax: a["min"] = arr.min(0).tolist(); a["max"] = arr.max(0).tolist()
        s.j["accessors"].append(a); return len(s.j["accessors"]) - 1
    def image(s, im, fmt="JPEG"):
        b = io.BytesIO(); im.save(b, fmt, quality=90) if fmt == "JPEG" else im.save(b, fmt, optimize=True)
        bv = s.view(b.getvalue())
        s.j["images"].append({"bufferView": bv, "mimeType": "image/jpeg" if fmt == "JPEG" else "image/png"})
        s.j["textures"].append({"sampler": 0, "source": len(s.j["images"]) - 1}); return len(s.j["textures"]) - 1
    def material(s, name, color=(1, 1, 1), rough=0.5, metal=0.0, tex=None, emissive=None):
        pbr = {"baseColorFactor": list(color) + [1.0], "roughnessFactor": rough, "metallicFactor": metal}
        m = {"name": name, "pbrMetallicRoughness": pbr}
        if tex:
            c, mr, e = tex
            pbr["baseColorTexture"] = {"index": c}; pbr["metallicRoughnessTexture"] = {"index": mr}
            pbr["roughnessFactor"] = 1.0; pbr["metallicFactor"] = 1.0
            m["emissiveTexture"] = {"index": e}; m["emissiveFactor"] = [1, 1, 1]
        s.j["materials"].append(m); return len(s.j["materials"]) - 1
    def mesh(s, name, prims, colors=None):
        out = []
        for mesh, mat, has_uv in prims:
            p, n, uv, i = mesh.arrays()
            p = np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1).astype(np.float32)
            n = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1).astype(np.float32)
            n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
            attrs = {"POSITION": s.acc(p, "VEC3", 5126, 34962, True), "NORMAL": s.acc(n, "VEC3", 5126, 34962)}
            if colors and mat in colors:
                attrs["COLOR_0"] = s.acc(colors[mat], "VEC3", 5126, 34962)
            if has_uv: attrs["TEXCOORD_0"] = s.acc(uv.astype(np.float32), "VEC2", 5126, 34962)
            out.append({"attributes": attrs, "indices": s.acc(i.astype(np.uint32).reshape(-1), "SCALAR", 5125, 34963),
                        "material": mat})
        s.j["meshes"].append({"name": name, "primitives": out}); return len(s.j["meshes"]) - 1
    def node(s, name, mesh=None, t=(0, 0, 0), r=None, children=None, root=False):
        nd = {"name": name, "translation": list(t)}
        if mesh is not None: nd["mesh"] = mesh
        if r: nd["rotation"] = r
        if children: nd["children"] = children
        s.j["nodes"].append(nd); k = len(s.j["nodes"]) - 1
        if root: s.j["scenes"][0]["nodes"].append(k)
        return k
    def save(s, path):
        while len(s.bin) % 4: s.bin.append(0)
        s.j["buffers"] = [{"byteLength": len(s.bin)}]
        js = json.dumps(s.j, separators=(",", ":")).encode()
        while len(js) % 4: js += b" "
        with open(path, "wb") as f:
            f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(s.bin)))
            f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
            f.write(struct.pack("<II", len(s.bin), 0x004E4942)); f.write(s.bin)

# ---------------------------------------------------------------- build
def lead_side(Ly, P, N):
    wins = [(1.65, 2.25, 2.40, 3.00, 0.08), (4.55, 5.55, 1.60, 2.95, 0.10)]
    wins += [(6.05 + k * 2.05, 6.05 + k * 2.05 + 1.58, 1.60, 2.95, 0.10) for k in range(6)]
    side_features(Ly, P, N, wins, [(3.10, 3.70, 1.12, 3.05), (18.75, 19.65, 1.12, 3.05)], [], [(4.12, 2.70)])

def mid_side(Ly, P, N):
    wins = [(2.15 + k * 2.05, 2.15 + k * 2.05 + 1.58, 1.60, 2.95, 0.10) for k in range(8)]
    side_features(Ly, P, N, wins, [(0.55, 1.45, 1.12, 3.05)], [], [(1.85, 2.70)])

def main():
    g = GLB()
    print("baking nose"); nose = bake("lead", L1, lambda u: LN * u ** 2, 2048, 2048,
                                     lambda Ly, P, N: (nose_features(Ly, P, N), lead_side(Ly, P, N)))
    print("baking lead body"); lb = bake("lead", L1, lambda u: LN + u * (L1 - LN), 4096, 2048, lead_side)
    print("baking mid body"); mb = bake("mid", L2, lambda u: u * L2, 4096, 2048, mid_side)
    texs = {}
    for k, Ly in (("nose", nose), ("lead", lb), ("mid", mb)):
        c, mr, e = layer_images(Ly)
        c.save(f"/home/ubuntu/repos/laview/model/tex_{k}_color.jpg", quality=90)
        texs[k] = (g.image(c), g.image(mr), g.image(e))
    M = {k: g.material(f"body_{k}", tex=texs[k]) for k in texs}
    mats_def = {"silver": ((0.80, 0.81, 0.82), 0.25, 0.9), "black": ((0.02, 0.02, 0.022), 0.7, 0.0),
                "dark": ((0.07, 0.07, 0.075), 0.6, 0.3), "under": ((0.05, 0.05, 0.055), 0.75, 0.1),
                "steel": ((0.55, 0.55, 0.56), 0.35, 1.0), "roof": ((0.62, 0.63, 0.64), 0.4, 0.8)}
    MI = {k: g.material(k, *v) for k, v in mats_def.items()}

    def car(name, kind, L):
        meshes = {k: Mesh() for k in mats_def}
        body = Mesh(); prims = []
        if kind == "lead":
            nm = Mesh(); t = np.linspace(0, 1, 121)[1:]
            loft(nm, "lead", L, LN * t ** 2, t, cap_start="tip"); prims.append((nm, M["nose"], True))
            xs = np.concatenate([np.linspace(LN, L - RE, 70), L - RE + RE * np.sin(np.linspace(0, np.pi / 2, 14))[1:]])
            loft(body, "lead", L, xs, (xs - LN) / (L - LN), cap_end=True); prims.append((body, M["lead"], True))
            skirt(meshes); b1, b2 = 3.9, L - 3.6
            underframe(meshes, 2.2, L - 0.4, b1, b2); roof_gear(meshes, 8.0, 12.5)
        else:
            xs = np.concatenate([RE * (1 - np.cos(np.linspace(0, np.pi / 2, 14))), np.linspace(RE, L - RE, 70)[1:-1],
                                 L - RE + RE * np.sin(np.linspace(0, np.pi / 2, 14))])
            loft(body, "mid", L, xs, xs / L, cap_start="flat", cap_end=True); prims.append((body, M["mid"], True))
            b1, b2 = 3.4, L - 3.4
            underframe(meshes, 0.4, L - 0.4, b1, b2); roof_gear(meshes, 6.5, 11.0); pantograph(meshes, 15.5)
        bogie(meshes, b1); bogie(meshes, b2)
        for k, mm in meshes.items():
            if mm.count: prims.append((mm, MI[k], False))
        return g.mesh(name, prims)

    lead = car("lead", "lead", L1); mid = car("mid", "mid", L2)
    gw = {k: Mesh() for k in mats_def}; gangway(gw, -0.15, GAP + 0.15)
    gwm = g.mesh("gangway", [(gw["black"], MI["black"], False)])
    kids = [g.node("Car1_Tc001", lead)]
    x = L1 + GAP
    kids.append(g.node("Gangway1", gwm, (L1, 0, 0)))
    kids.append(g.node("Car2_M001", mid, (x, 0, 0)))
    x2 = x + L2 + GAP
    kids.append(g.node("Gangway2", gwm, (x + L2, 0, 0)))
    s = math.sqrt(0.5)
    kids.append(g.node("Car3_M001", mid, (x2 + L2, 0, 0), r=[0, 1, 0, 0]))  # 180deg about Y
    g.node("Laview", None, (0, 0, 0), children=kids, root=True)
    g.save(OUT); print("wrote", OUT, len(g.bin) / 1e6, "MB")

if __name__ == "__main__":
    main()
