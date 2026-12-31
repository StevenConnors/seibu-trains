"""Tessellate painted sheet metal with true holes, rebates and glazing."""

import itertools

import numpy as np
from art import BASE, LENGTH, TOP, WIDTH
from build_laview import box, grid_idx
from shapely import Polygon, constrained_delaunay_triangles, get_coordinates, get_parts
from shapely.geometry import box as rectangle
from surfaces import sweep, unit, xyz

EDGE = 3.33
CORNER = 0.24


def rounded(x, z, w, h, r=0.05, n=5):
    r = min(r, 0.49 * w, 0.49 * h)
    if not r:
        return np.array(
            [[x - w / 2, z - h / 2], [x + w / 2, z - h / 2], [x + w / 2, z + h / 2], [x - w / 2, z + h / 2]]
        )
    t = np.arange(4)[:, None] * np.pi / 2 + np.linspace(0, np.pi / 2, n)[None, :]
    a = np.cos(t)
    b = np.sin(t)
    return np.stack(
        (
            x + (w / 2 - r) * np.array([1, -1, -1, 1])[:, None] + r * a,
            z + (h / 2 - r) * np.array([1, 1, -1, -1])[:, None] + r * b,
        ),
        -1,
    ).reshape(-1, 2)


def front_x(u):
    q = np.abs(u)
    t = np.maximum(q - 1.25, 0) / (WIDTH - 1.25)
    return 0.105 * np.maximum(0, q - 0.36) ** 2 + (CORNER - 0.105 * (WIDTH - 0.36) ** 2) * (
        1 - np.sqrt(np.maximum(0, 1 - t * t))
    )


def crown(y):
    t = np.abs(y) / WIDTH
    return TOP - 0.157 * t**2 - 0.175 * (1 - np.sqrt(np.maximum(0, 1 - t**8)))


def solid(m, key, x, y, z, dx, dy, dz):
    box(m[key], x - dx / 2, x + dx / 2, y - dy / 2, y + dy / 2, z - dz / 2, z + dz / 2)


class Panel:
    """UVs stay in car coordinates through window reveals and recessed doors."""

    def __init__(self, parts, sign=0):
        self.m = parts
        self.sign = sign
        self.paint = "side" if sign else "nose"
        self.splits = np.r_[
            -WIDTH,
            -1.396,
            -1.38,
            -1.35,
            -1.31,
            -1.25,
            -1.13,
            -0.94,
            -0.75,
            -0.56,
            -0.36,
            0.36,
            0.56,
            0.75,
            0.94,
            1.13,
            1.25,
            1.31,
            1.35,
            1.38,
            1.396,
            WIDTH,
        ]

    def pos(self, u, z, d=0):
        if self.sign:
            return xyz(u, self.sign * (WIDTH + d), z)
        return xyz(front_x(u) - d, -u, z)

    def uv(self, p):
        x, y, z = p.T
        return np.c_[x / LENGTH if self.sign else 0.5 - y / (2 * WIDTH), (TOP - z) / (TOP - BASE)]

    def flat(self, mat, outline, d=0, holes=(), inside=False, uv_bounds=None):
        shape = Polygon(outline, holes)
        patches = [shape]
        if not self.sign:
            left, _, right, _ = shape.bounds
            parts = self.splits[(self.splits > left) & (self.splits < right)]
            if len(parts):
                cuts = np.r_[left - 1, parts, right + 1]
                patches = [shape.intersection(rectangle(a, -2, b, 6)) for a, b in itertools.pairwise(cuts)]
        triangles = get_parts(constrained_delaunay_triangles(patches))
        verts = get_coordinates(triangles).reshape(-1, 4, 2)[:, :3]
        coords, index = np.unique(verts.reshape(-1, 2), axis=0, return_inverse=True)
        u, z = coords.T
        p = self.pos(u, z, d)
        if self.sign:
            normals = np.broadcast_to([0, self.sign, 0], p.shape)
        else:
            slope = (front_x(u + 0.00001) - front_x(u - 0.00001)) / 0.00002
            normals = unit(xyz(-1, -slope, 0))
        uv = None
        if mat == self.paint:
            uv = self.uv(p)
        if uv_bounds is not None:
            x, h, w, l = uv_bounds
            direction = -self.sign if self.sign else 1
            uv = np.c_[0.5 + direction * (u - x) / w, 0.5 - (z - h) / l]
        self.m[mat].add(p, -normals if inside else normals, uv, index.reshape(-1, 3))

    def reveal(self, key, path, outer, inner):
        a = self.pos(*path.T, outer)
        b = self.pos(*path.T, inner)
        c = np.roll(a, -1, axis=0)
        points = np.stack((a, b, np.roll(b, -1, axis=0), c), axis=1)
        # The paths around openings are counterclockwise.
        du, dz = (np.roll(path, -1, axis=0) - path).T
        normals = unit(xyz(-dz, 0, du) if self.sign else xyz(0, dz, du))
        uv = self.uv(points.reshape(-1, 3)) if key == self.paint else None
        idx = np.arange(len(a))[:, None, None] * 4 + np.array([[0, 1, 2], [0, 2, 3]])
        self.m[key].add(points, np.repeat(normals, 4, axis=0), uv, idx)

    def label(self, key, x, z, w, h, d=0.011, r=0):
        self.flat(key, rounded(x, z, w, h, r), d, uv_bounds=(x, z, w, h))

    def window(
        self,
        x,
        z,
        w,
        h,
        r=0.07,
        d=0,
        inside=-0.075,
        twin=False,
        covered=False,
        glass="window",
        frame="seal",
        rim=0.021,
    ):
        if covered:
            frame = "film"
            rim = 0.009
        edge = rounded(x, z, w, h, r)
        trim = rounded(x, z, w - rim * 2, h - rim * 2, max(0.01, r - rim))
        self.reveal(frame, edge, d, d - 0.011)
        self.flat(frame, edge, d - 0.011, [trim])
        self.reveal(frame, trim, d - 0.011, inside)
        self.flat(self.paint if covered else glass, trim, d - 0.026)
        self.flat("wall" if covered else frame, edge, inside, [trim] if not covered else [], True)
        if twin:
            solid(
                self.m,
                "seal",
                x,
                self.sign * (WIDTH + (d + inside) / 2),
                z,
                0.066,
                d - inside - 0.014,
                h - 0.009,
            )
            solid(self.m, "steel", x, self.sign * (WIDTH + d - 0.006), z, 0.019, 0.009, h - 0.012)
        return edge


def door(p, x, cab, covered, dining, enabled):
    m, s = p.m, p.sign
    z = 2.11
    w = 0.54 if cab else 1.30
    h = 1.84
    outer = rounded(x, z, w, h, 0.055 if not cab else 0.019)
    p.reveal("roof", outer, 0, -0.042)
    if not cab:
        solid(m, "seal", x, s * 1.381, 3.008, w - 0.074, 0.031, 0.043)
        solid(m, "brushed", x, s * 1.407, 3.039, w + 0.017, 0.026, 0.015)
    else:
        solid(m, "steel", x, s * 1.405, 3.041, w + 0.03, 0.022, 0.02)
    holes = []
    for offset in [0] if cab else [-0.335, 0.335]:
        holes.append(
            p.window(
                x + offset,
                2.49 if cab else 2.43,
                0.356 if cab else 0.407,
                0.72 if cab else 0.843,
                0.018 if cab else 0.077,
                -0.033,
                covered=covered,
                glass="driver" if cab else "window",
                rim=0.016,
            )
        )
    p.flat("side", outer, -0.033, holes)
    p.flat("wall" if cab or dining else "brushed", outer, -0.075, holes, True)
    solid(m, "steel", x, s * 1.39, 1.186, w + 0.016, 0.053, 0.026)
    if not cab:
        solid(m, "seal", x, s * 1.347, z, 0.026, 0.102, 1.828)
        if enabled:
            a = x - s * 0.806
            solid(m, "brass" if dining else "brushed", a, s * 1.412, 2.626, 0.16, 0.025, 0.252)
            solid(m, "cabTrim", a, s * 1.427, 2.653, 0.059, 0.007, 0.052)
            solid(m, "insul", a, s * 1.432, 2.653, 0.031, 0.008, 0.028)
            for h0 in (2.522, 2.547):
                solid(m, "cabTrim", a, s * 1.427, h0, 0.122, 0.007, 0.008)
    else:
        for a in [x - 0.302, x + 0.302]:
            sweep(
                m["chrome"],
                [(a, s * 1.397, 1.26), (a, s * 1.446, 1.301), (a, s * 1.446, 2.419), (a, s * 1.4, 2.45)],
                0.013,
            )
        solid(m, "steel", x + 0.245, s * 1.392, 1.98, 0.03, 0.026, 0.261)
        solid(m, "chrome", x + 0.197, s * 1.408, 1.99, 0.131, 0.022, 0.022)
    return outer


def flank(m, car, s, dining):
    lead = car in (1, 4)
    p = Panel(m, s)
    holes = []
    if lead:
        holes.append(door(p, 0.955, True, False, dining, False))
        if not dining:
            p.label("seibu", 1.70, 2.796, 0.26, 0.325)
        elif car == 4:
            p.label("wordmark", 1.698, 2.436, 0.613, 1.271)
    if car == 1:
        if not dining:
            if s == -1:
                holes.append(p.window(17.975, 2.42, 0.39, 0.634, 0.078, glass="frost"))
            else:
                holes.append(p.window(18.945, 2.718, 0.634, 0.24, 0.08, glass="frost"))
        else:
            holes.append(p.window(17.954, 2.42, 0.39, 0.78))
            p.label("wordmark", 18.584, 2.309, 0.629, 1.344)
    for i in (-1, 1):
        x = LENGTH / 2 + 6 * i
        covered = dining and car == 3 and s > 0
        holes.append(door(p, x, False, covered, dining, not dining or (i == 1 and not covered)))
        for j in (-1, 1):
            rear = i == 1 and j == 1
            blank = (
                covered
                or dining
                and (
                    (car in (2, 3, 4) and rear)
                    or (car == 1 and ((s < 0 and i == -1 and j == -1) or (s > 0 and rear)))
                )
            )
            if not (dining and car == 1 and rear and s > 0):
                holes.append(p.window(x + 1.323 * j, 2.432, 0.6, 0.836, covered=blank))
        if (i == -1 and not lead) or (i == 1 and car != 1):
            blank = covered or (dining and i == 1 and car in (2, 3, 4))
            holes.append(p.window(LENGTH / 2 + 8.70 * i, 2.465, 1.44, 0.95, twin=True, covered=blank))
    for i in range(-2, 3):
        holes.append(
            p.window(
                LENGTH / 2 + 1.64 * i, 2.465, 1.44, 0.95, twin=True, covered=dining and car == 3 and s > 0
            )
        )
        if not dining:
            # Different blind drops make the facing bays legible in elevation.
            drop = (0.17, 0.084, 0.333, 0.096, 0.224)[(i + 2 + car + s) % 5]
            solid(m, "blind", LENGTH / 2 + 1.64 * i, s * 1.318, 2.935 - drop / 2, 1.411, 0.013, drop)
            solid(m, "brushed", LENGTH / 2 + 1.64 * i, s * 1.313, 2.932 - drop, 1.408, 0.016, 0.013)
    start = CORNER if lead else 0
    outline = [(start, BASE), (LENGTH, BASE), (LENGTH, EDGE), (start, EDGE)]
    p.flat("side", outline, holes=holes)
    p.flat("wall", outline, -0.075, holes, True)
    p.reveal("side", np.array(outline), 0, -0.074)
    if dining:
        p.label("serial", LENGTH - 0.234, 1.184, 0.227, 0.065)
        p.label(f"plate{car}", 15.003, 2.946, 0.118, 0.128)
        p.label(f"plate{car}", 3.011, 2.946, 0.118, 0.128)
    else:
        p.label("serial", LENGTH / 2, 1.264, 0.427, 0.115, d=0.017)
        p.label("crest", LENGTH / 2, 1.475, 0.202, 0.202, d=0.016)
        p.label("sideSign", LENGTH / 2 - 0.31 * s, 3.17, 0.61, 0.154, r=0.019)
        x = LENGTH / 2 + 2.276 * s
        solid(m, "brushed", x, s * 1.412, 3.165, 0.097, 0.024, 0.234)
        for i in (-1, 1):
            solid(m, "markerGlass", x, s * 1.428, 3.165 + 0.044 * i, 0.047, 0.025, 0.068)


def roof_skin(m, lead):
    start = 0.49 if lead else 0
    t = np.linspace(-np.pi / 2, np.pi / 2, 65)
    y = WIDTH * np.sin(t)
    z = crown(y)
    for x in [0, LENGTH] if not lead else [LENGTH]:
        p = xyz(x, y, z)
        q = xyz(x, y, EDGE - 0.02)
        vertices = np.stack((p, q), 1)
        m["side"].add(
            vertices,
            np.broadcast_to([1 if x else -1, 0, 0], vertices.shape),
            np.stack(
                (xyz(x / LENGTH, (TOP - z) / (TOP - BASE), 0), xyz(x / LENGTH, np.full_like(z, 0.126), 0)), 1
            )[..., :2],
            grid_idx(len(y), 2),
        )
        solid(m, "wall", x + (0.022 if not x else -0.022), 0, 2.19, 0.042, WIDTH * 2, 2.39)
        solid(m, "brushed", x + (0.05 if not x else -0.05), 0, 2.15, 0.022, 0.86, 1.92)
        solid(m, "driver", x + (0.064 if not x else -0.064), 0, 2.522, 0.01, 0.61, 0.741)
    points = np.stack([xyz(x, y, z) for x in (start, LENGTH)])
    normals = unit(xyz(0, -np.gradient(z), np.gradient(y)))
    m["roofFelt"].add(points, np.tile(normals, (2, 1, 1)), None, grid_idx(2, len(y)))
    for s in (-1, 1):
        solid(m, "roof", 0.5 * (start + LENGTH), s * 1.402, EDGE + 0.001, LENGTH - start, 0.024, 0.035)
    # Recess the inner slabs behind the curved nose instead of cutting through the cab.
    start_inner = 0.246 if lead else 0.052
    x = (LENGTH + start_inner) / 2
    span = LENGTH - start_inner - 0.003
    solid(m, "floor", x, 0, 1.095, span, 2.726, 0.19)
    solid(m, "wall", x, 0, 3.383, span, 2.574, 0.072)
    solid(m, "under", x, 0, 0.974, span, 2.65, 0.073)
    if lead:
        # Turn the rounded cap back onto the roof, preserving the printed artwork.
        a = np.linspace(0, np.pi / 2, 8)[:, None]
        xs = front_x(y)
        cut = 0.095 * np.maximum(0, 1 - (y / WIDTH) ** 12)
        P = xyz(xs + (start - xs) * (1 - np.cos(a)) ** 2, y, z - cut + cut * np.sin(a))
        normals = unit(np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)))
        uv = Panel(m).uv(P.reshape(-1, 3))
        uv[:, 1] += np.repeat(0.078 * (1 - np.cos(a[:, 0])), len(t))
        m["nose"].add(P, normals, uv, grid_idx(len(a), len(t)))
