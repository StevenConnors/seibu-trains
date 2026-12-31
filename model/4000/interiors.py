"""4007 after the one-man rebuild and 4009 in the original event-train layout."""

from collections import defaultdict

import numpy as np
from build_laview import Mesh, cylinder, grid_idx
from panels import LENGTH, solid
from surfaces import cushion, instance, sweep, unit, xyz


def transverse():
    m = defaultdict(Mesh)
    # The window falls in the middle of the facing pair. Seat pitch 1640 mm.
    for d in (-1, 1):
        solid(m, "wall", d * 0.592, 0.848, 1.393, 0.277, 0.718, 0.333)
        cushion(m["moquette"], [d * 0.519, 0.847, 1.535], [0.561, 0.942, 0.154], 0.048, steps=1)
        solid(m, "navy", d * 0.677, 0.847, 1.942, 0.014, 0.835, 0.008)
        solid(m, "wall", d * 0.799, 0.847, 1.84, 0.035, 0.929, 0.72)
        solid(m, "brushed", d * 0.756, 0.847, 2.209, 0.117, 0.933, 0.023)
        for y in (0.619, 1.077):
            cushion(
                m["moquette"], [d * 0.737, y, 1.888], [0.113, 0.453, 0.641], 0.053, rake=0.116 * d, steps=1
            )
        solid(m, "wall", d * 0.728, 0.347, 1.777, 0.135, 0.047, 0.649)
        sweep(
            m["brushed"],
            [
                (d * 0.731, 0.338, 1.453),
                (d * 0.743, 0.338, 1.944),
                (d * 0.737, 0.338, 2.165),
                (d * 0.626, 0.338, 2.218),
                (d * 0.512, 0.338, 2.211),
            ],
            0.018,
        )
        cushion(m["wood"], [d * 0.555, 0.338, 1.795], [0.387, 0.059, 0.042], 0.018, steps=1)
    cushion(m["porcelain"], [0, 1.207, 1.897], [0.466, 0.233, 0.034], 0.013, steps=1)
    solid(m, "brushed", 0, 1.308, 1.801, 0.106, 0.048, 0.17)
    return m


def bench(m, s, x, n):
    w = n * 0.46
    solid(m, "wall", x, 1.1 * s, 1.356, w, 0.365, 0.32)
    cushion(m["moquette"], [x, s * 1.259, 1.871], [w, 0.127, 0.638], 0.053, steps=1)
    for i in range(n):
        cushion(
            m["moquette"],
            [x - w / 2 + 0.23 + i * 0.46, s * 1.043, 1.56],
            [0.455, 0.522, 0.108],
            0.042,
            steps=1,
        )
    for a in (x - w / 2, x + w / 2):
        solid(m, "wall", a, 1.07 * s, 1.532, 0.037, 0.538, 0.665)
        sweep(m["brushed"], [(a, s * 0.805, 1.812), (a, s * 0.805, 2.094), (a, s * 1.23, 2.136)], 0.018)
    cylinder(m["chrome"], (x - w / 2, 0.806 * s, 2.974), (x + w / 2, 0.806 * s, 2.974), 0.017, 8)
    theta = np.linspace(0, 2 * np.pi, 14)
    for a in np.linspace(x - w / 2 + 0.146, x + w / 2 - 0.146, 3 if n == 2 else 7):
        solid(m, "brushed", a, s * 0.806, 2.866, 0.027, 0.013, 0.236)
        sweep(
            m["porcelain"], xyz(a + 0.066 * np.sin(theta), 0.806 * s, 2.716 + 0.066 * np.cos(theta)), 0.011, 5
        )


def standard(m, car):
    pair = transverse()
    lead = car in (1, 4)
    start = 1.835 if lead else 0.061
    end = LENGTH - 0.09
    solid(m, "ivory", (start + end) / 2, 0, 3.319, end - start, 0.474, 0.034)
    for x in np.arange(start + 0.494, end - 0.494, 1.008):
        solid(m, "brushed", x, 0, 3.299, 0.907, 0.389, 0.014)
        for y in np.arange(-0.174, 0.18, 0.043):
            solid(m, "equipment", x, y, 3.287, 0.867, 0.011, 0.009)
    for s in (-1, 1):
        for i in range(-2, 3):
            instance(m, pair, [LENGTH / 2 + 1.64 * i, 0, 0], mirror=s < 0)
        for x in (5.1, 14.44):
            bench(m, s, x, 2)
        if lead:
            bench(m, s, 2.464, 2)
        else:
            bench(m, s, 1.797, 5)
        if car != 1:
            bench(m, s, LENGTH - 1.797, 5)
        elif s > 0:
            bench(m, s, 17.111, 2)
            solid(m, "wall", 18.719, 0.927, 2.256, 1.47, 0.693, 2.153)
        else:
            cylinder(m["chrome"], (16.671, -1.28, 2.046), (19.139, -1.28, 2.046), 0.017, 8)
        for x in np.arange(start + 1, end, 2.005):
            solid(m, "cove", x, s * 0.716, 3.289, 1.948, 0.158, 0.081)
        for x in np.arange(start + 0.103, end - 0.09, 0.161):
            solid(m, "steel", x, 1.078 * s, 2.946, 0.012, 0.421, 0.014)
        for dy in (0.87, 0.94, 1.012, 1.084, 1.156, 1.228):
            cylinder(m["brushed"], (start, s * dy, 2.941), (end, s * dy, 2.941), 0.016, 7)
        for x in np.arange(6.49, 14, 1.64):
            sweep(m["brushed"], [(x, s * 1.291, 3.084), (x, s * 0.903, 3.029), (x, s * 0.87, 2.941)], 0.016)


def table(m, x, s, two, summer):
    w = 0.626 if two else 1.062
    y = s * (1.312 - w / 2)
    key = "navy" if summer else "cocoa"
    for d in (-1, 1):
        cushion(m[key], [x + d * 0.669, y, 1.565], [0.511, w, 0.138], 0.045, steps=1)
        cushion(m[key], [x + d * 0.917, y, 1.856], [0.123, w, 0.566], 0.035, rake=0.094 * d, steps=1)
        solid(m, key, x + 0.753 * d, y - s * (w * 0.5 - 0.032), 1.646, 0.348, 0.072, 0.192)
        solid(m, "iron", x + 0.924 * d, y, 1.52, 0.068, w, 0.119)
        for e in (-1, 1):
            solid(m, "iron", x + 0.701 * d, y + 0.43 * w * e, 1.361, 0.054, 0.046, 0.344)
        solid(m, "iron", x + 0.902 * d, y - s * w * 0.469, 1.868, 0.038, 0.038, 0.501)
        cylinder(
            m["iron"],
            (x + 0.902 * d, y - s * w * 0.469, 2.117),
            (x + 0.902 * d, y - s * w * 0.469, 2.155),
            0.032,
            8,
        )
    cushion(m["table"], [x, y, 1.91], [0.835, w, 0.048], 0.02, steps=1)
    for a in (-0.32, 0.32):
        solid(m, "iron", x + a, y - s * (w / 2 - 0.095), 1.535, 0.034, 0.041, 0.694)
    solid(m, "iron", x, y - s * (w / 2 - 0.095), 1.291, 0.655, 0.049, 0.035)
    # Two opposing place settings per window-side chair.
    for py in [y] if two else [y + 0.245, y - 0.245]:
        for d in (-1, 1):
            solid(m, "linen", x + d * 0.224, py, 1.938, 0.318, 0.387, 0.006)
            cylinder(m["porcelain"], (x + d * 0.239, py, 1.942), (x + d * 0.239, py, 1.962), 0.104, 16)
            for e in (-1, 1):
                solid(m, "chrome", x + d * 0.221, py + e * 0.142, 1.946, 0.192, 0.012, 0.008)
            cylinder(m["linen"], (x + d * 0.269, py, 1.962), (x + d * 0.269, py, 1.972), 0.075, 12)
            cylinder(
                m["brushed"],
                (x + d * 0.115, py + 0.161, 1.945),
                (x + d * 0.115, py + 0.161, 2.011),
                0.021,
                10,
            )
            cylinder(
                m["driver"], (x + d * 0.115, py + 0.161, 2.011), (x + d * 0.115, py + 0.161, 2.079), 0.034, 10
            )
    y = s * 1.239
    solid(m, "iron", x, y, 1.95, 0.116, 0.106, 0.029)
    lamp = np.array([[-1, -1], [-1, 1], [1, 1], [1, -1], [-1, -1]])
    a = xyz(x + 0.048 * lamp[:, 0], y + 0.048 * lamp[:, 1], 1.961)
    b = xyz(x + 0.078 * lamp[:, 0], y + 0.078 * lamp[:, 1], 2.178)
    for i in range(4):
        n = (lamp[i] + lamp[i + 1]) / 2
        m["cove"].add(
            [a[i], a[i + 1], b[i + 1], b[i]], np.tile([*n, 0], (4, 1)), None, [[0, 1, 2], [0, 2, 3]]
        )
    solid(m, "cove", x, y, 2.178, 0.153, 0.153, 0.003)


def dining_room(m, summer):
    start = 2.03 if summer else 1.878
    end = 15.013
    four_side = 1 if summer else -1
    for s in (-1, 1):
        two = s != four_side
        for x in np.linspace(start + 1.211, end - 1.206, 5 if two else 4):
            table(m, x, s, two, summer)
        solid(m, "wood", 8.512, 1.282 * s, 1.953, 12.883, 0.093, 0.055)
        solid(m, "wood", 8.512, s * 1.232, 3.041, 12.883, 0.179, 0.208)
        solid(m, "cove", 8.512, s * 1.245, 2.943, 12.883, 0.078, 0.035)
        solid(m, "wood", 8.512, s * 1.309, 1.59, 12.883, 0.038, 0.71)
        for x in (start + 0.12, end - 0.165):
            solid(m, "wood", x, s * 1.279, 2.452, 0.118, 0.126, 1.093)
        solid(m, "wood", end, s * 0.878, 2.247, 0.064, 0.933, 2.139)
        solid(m, "wood", 18.15, s * 0.853, 2.247, 2.592, 0.87, 2.139)
        if summer:
            solid(m, "wood", start, s * 0.878, 2.247, 0.064, 0.933, 2.139)
        for i in range(5):
            x = LENGTH / 2 + (i - 2) * 1.64
            solid(m, "wood", x + 0.82, 1.302 * s, 2.475, 0.17, 0.057, 1.113)
    solid(m, "cabTrim", end - 0.049, 0.852 * four_side, 2.733, 0.04, 0.701, 0.395)
    solid(m, "seal", end - 0.073, 0.852 * four_side, 2.733, 0.013, 0.652, 0.344)
    # Chichibu-meisen curtain across the service passage
    for i in range(12):
        y = 0.067 * (i - 5.5)
        solid(m, "navy", end - 0.051, y, 2.878, 0.017, 0.065, 0.817)
        for j in range(3):
            z = 3.118 - j * 0.242
            t = (-1) ** i
            sweep(
                m["oak"],
                [(end - 0.062, y, z - 0.113), (end - 0.062, y + 0.025 * t, z), (end - 0.062, y, z + 0.113)],
                0.009,
                4,
            )
    solid(m, "wood", end, 0.0, 2.231, 0.067, 0.837, 2.116)
    if summer:
        arches(m, start, end)
    else:
        for x in np.arange(start, end, 0.146):
            for s in (-1, 1):
                pitch = 0.245 + 0.055 * np.sin(x * 1.21)
                rib = np.array(
                    [[x, -0.025, 3.314], [x, 0.682 * s, 3.314 - pitch / 2], [x, 1.274 * s, 3.314 - pitch]]
                )
                sweep(m["oak"], rib, 0.041, 4)
        for x in np.arange(start + 1, end, 1.8):
            for s in (-1, 1):
                cylinder(m["cove"], (x, s * 0.665, 3.1), (x, s * 0.665, 3.181), 0.048, 9)


def arches(m, start, end):
    """Longitudinal paper vaults between dark soffits."""
    a = np.linspace(-1, 1, 15)
    b = np.linspace(0, np.pi, 35)
    x = start + (end - start) * (1 - np.cos(b[:, None])) / 2
    for y in [-0.943, -0.315, 0.315, 0.943]:
        height = 3.26 - 0.082 * y**2
        p = xyz(
            x,
            y + a * 0.239,
            height + 0.042 * np.sin(b[:, None]) - 0.097 * a**2 - 0.178 * np.abs(np.cos(b[:, None])) ** 33,
        )
        n = unit(np.cross(np.gradient(p, axis=1), np.gradient(p, axis=0)))
        uv = xyz((x - start) / 3.252, (a + 1) * 0.5, 0)[..., :2]
        m["washi"].add(p, n, uv, grid_idx(len(b), len(a)))
    for y in (-1.223, -0.628, 0, 0.628, 1.223):
        solid(m, "wood", 8.521, y, 3.178 - 0.061 * y * y, 13.023, 0.195, 0.26)
        solid(m, "iron", 8.521, y, 3.045 - 0.061 * y * y, 13.03, 0.041, 0.024)
        for a in np.arange(3, 14, 1.35):
            cylinder(m["cove"], (a, y, 3.019 - 0.061 * y * y), (a, y, 3.042 - 0.061 * y * y), 0.012, 7)
    solid(m, "iron", (start + end) / 2, 0, 3.326, end - start, 2.594, 0.036)


def kitchen(m):
    solid(m, "wood", 3.985, 0.962, 2.259, 5.519, 0.839, 2.119)
    solid(m, "steel", 11.073, 0.969, 1.641, 8.217, 0.618, 0.905)
    solid(m, "iron", 11.073, 0.973, 2.101, 8.217, 0.619, 0.038)
    solid(m, "wood", 7.976, -0.073, 1.645, 13.46, 0.518, 0.921)
    solid(m, "porcelain", 7.976, -0.073, 2.112, 13.489, 0.583, 0.059)
    solid(m, "wall", 3.985, -0.073, 2.691, 5.519, 0.518, 1.118)
    solid(m, "window", 10.71, -0.29, 2.557, 8.018, 0.021, 0.844)
    solid(m, "wood", 10.71, -0.074, 3.129, 8.027, 0.543, 0.311)
    for x in np.arange(6.71, 14.77, 1.602):
        solid(m, "brass", x, -0.29, 2.551, 0.035, 0.042, 0.873)
        solid(m, "cove", x, 0.431, 3.042, 0.887, 0.08, 0.103)
        for y in (0.888, 1.142):
            cylinder(m["seal"], (x, y, 2.121), (x, y, 2.143), 0.107, 16)
            cylinder(m["steel"], (x, y, 2.143), (x, y, 2.267), 0.099, 16)
            cylinder(m["cabTrim"], (x, y, 2.267), (x, y, 2.277), 0.089, 16)
    for x in np.arange(7.1, 14.45, 0.91):
        solid(m, "steel", x, 0.654, 1.685, 0.858, 0.039, 0.736)
        solid(m, "chrome", x, 0.626, 1.915, 0.274, 0.019, 0.028)
        cylinder(m["porcelain"], (x, -0.094, 2.14), (x, -0.094, 2.173), 0.144, 20)
    for y in np.linspace(-1.174, 1.174, 8):
        solid(m, "oak", 9.753, y, 3.247, 18.564, 0.26, 0.169)
        solid(m, "cove", 9.753, y + 0.151, 3.296, 18.564, 0.044, 0.028)
    solid(m, "wood", 18.259, -0.996, 1.732, 2.258, 0.66, 1.063)
    solid(m, "porcelain", 18.259, -0.996, 2.27, 2.289, 0.688, 0.059)


def events(m):
    for x in (4.741, 14.817):
        for s in (-1, 1):
            solid(m, "wall", x, s * 0.917, 2.226, 0.062, 0.847, 2.089)
            solid(m, "window", x, s * 0.247, 2.227, 0.016, 0.477, 2.017)
            solid(m, "steel", x, s * 0.465, 2.227, 0.028, 0.026, 2.021)
            solid(m, "seal", 14.766, s * 0.901, 2.69, 0.049, 0.746, 0.41)
    solid(m, "wall", 18, 0.827, 2.247, 2.799, 1.003, 2.139)
    solid(m, "oak", 2.459, 0.774, 1.32, 0.978, 1.026, 0.26)
    solid(m, "wall", 2.459, -0.996, 2.235, 0.969, 0.497, 2.087)
    for s in (-1, 1):
        solid(m, "cove", 9.882, s * 0.847, 3.323, 15.965, 0.094, 0.035)


def furnish(m, car, dining):
    if not dining:
        standard(m, car)
    elif car == 1:
        events(m)
    elif car == 3:
        kitchen(m)
    else:
        dining_room(m, car == 2)
