"""Passenger sidewalls, pocket lights and double-leaf stainless doors."""

import numpy as np
from parts import (
    WIDTH,
    panel,
    band,
    rounded,
    xyz,
    block,
    side_rect,
    cylinder,
    rect,
    sweep,
    cushion,
    NUMBERS,
)

SILL, LINTEL = 1.777, 2.998
BOTTOM = 0.952


def wall(m, s, a, b, lo, hi, key, offset=0):
    if b > a and hi > lo:
        side_rect(m[key], s, (a + b) / 2, (lo + hi) / 2, b - a, hi - lo, WIDTH + offset)


def light(m, s, left, r, b, t, x, w, h, z, key="sand", sash=False):
    """Wall return, pressed reveal and glass at different depths."""

    def path(width, height, radius, depth):
        xx, zz = rounded(x - width / 2, x + width / 2, z - height / 2, z + height / 2, radius).T
        return xyz(xx, s * (WIDTH - depth), zz)

    n = (0, s, 0)
    outery = WIDTH if key == "sand" else WIDTH - 0.021
    xx, zz = rounded(left, r, b, t).T
    outer = xyz(xx, s * outery, zz)
    d = WIDTH - outery
    rad = 0.061 if sash else 0.084
    rim = path(w, h, rad, d)
    edge = path(w - 0.026, h - 0.026, rad - 0.012, d + 0.016)
    seal = path(w - 0.051, h - 0.051, rad - 0.022, d + 0.028)
    band(m[key], outer, rim, n)
    band(m[key if sash else "cabTrim"], rim, edge, n)
    band(m["alloy" if sash else "seal"], edge, seal, n)
    panel(m["window" if key == "sand" else "doorGlass"], seal[:-1], n)
    # Interior lining and inset steel reveal.
    inside = path(w - 0.029, h - 0.029, rad - 0.012, 0.098)
    band(m["alloy"], seal, inside, n)
    band(m["shell" if key == "sand" else key], xyz(xx, s * (WIDTH - 0.098), zz), inside, (0, -s, 0))
    if sash:
        for height in (z - h / 2 + 0.04, z + 0.012, z + h / 2 - 0.04):
            block(m["alloy"], (x, s * (WIDTH - 0.033), height), (w - 0.05, 0.037, 0.04))
            block(m["trim"], (x, s * (WIDTH - 0.01), height + 0.018), (w - 0.05, 0.012, 0.013))
        for sign in (-1, 1):
            block(
                m["alloy"],
                (x + sign * (w / 2 - 0.036), s * (WIDTH - 0.037), z),
                (0.024, 0.039, h - 0.091),
            )


def door(m, s, x, index):
    left, r = x - 0.65, x + 0.65
    for a, b in ((left, x), (x, r)):
        light(m, s, a, b, 1.191, LINTEL, (a + b) * 0.5, 0.429, 0.82, 2.416, "door")
        side_rect(m["operator"], s, (a + b) * 0.5, 2.134, 0.104, 0.074, WIDTH - 0.046)
        block(m["seal"], (a + 0.058, s * (WIDTH - 0.022), 2.259), (0.03, 0.009, 0.125))
        block(m["chrome"], (a + 0.058, s * (WIDTH - 0.019), 2.259), (0.015, 0.008, 0.105))
    for xx in [x, left, r]:
        block(m["seal"], (xx, s * (WIDTH - 0.057), 2.086), (0.03, 0.086, 1.809))
    block(m["cabTrim"], (x, s * (WIDTH - 0.062), 2.974), (1.297, 0.093, 0.043))
    block(m["steel"], (x, s * WIDTH, 1.169), (1.32, 0.056, 0.039))
    block(m["trim"], (x, s * (WIDTH + 0.012), 1.193), (1.318, 0.047, 0.018))
    block(m["shell"], (x, s * 1.277, 3.089), (1.458, 0.091, 0.186))
    if (index % 2 == 0) == (s > 0):
        block(m["cabTrim"], (x - 0.24 * s, s * 1.224, 3.079), (0.606, 0.012, 0.077))
        for i in range(14):
            block(
                m["amber"], (x - 0.24 * s - 0.264 + i * 0.035, s * 1.215, 3.077), (0.026, 0.009, 0.024)
            )
    block(m["amber"], (x, s * 1.205, 1.193), (1.322, 0.242, 0.004))


def crew(m, s):
    x = 1.022 if s < 0 else 0.992
    left, r = x - 0.322, x + 0.322
    for a, b in [(0.594, left), (r, 1.49)]:
        wall(m, s, a, b, BOTTOM, SILL, "butter")
        wall(m, s, a, b, SILL, LINTEL, "sand")
    wall(m, s, left, r, BOTTOM, 1.13, "butter")
    wall(m, s, left, r, 1.13, SILL, "butter", -0.007)
    light(m, s, left, r, SILL, LINTEL, x, 0.412, 0.821, 2.474, "sand")
    side_rect(m["crew"], s, x, 2.599, 0.255, 0.057, WIDTH - 0.023)
    # The beige stripe fades into rounded ends ahead of the cab door.
    t = np.linspace(0, np.pi / 2, 8)
    contour = [(0.595 - 0.123 * np.cos(a), SILL + 0.123 - 0.123 * np.sin(a)) for a in t]
    contour.extend((0.595 - 0.123 * np.cos(a), LINTEL - 0.123 + 0.123 * np.sin(a)) for a in t[::-1])
    panel(m["sand"], [(u, s * (WIDTH + 0.002), v) for u, v in contour], [0, s, 0])
    for xx in (left, r):
        block(m["cabTrim"], (xx, s * WIDTH, 2.065), (0.018, 0.018, 1.866))
        y = s * (WIDTH + 0.021)
        sweep(
            m["chrome"],
            [(xx, s * WIDTH, 1.216), (xx, y, 1.251), (xx, y, 2.399), (xx, s * WIDTH, 2.42)],
            0.012,
        )
    block(m["cabTrim"], (x, s * WIDTH, 1.172), (0.334, 0.014, 0.037))
    block(m["cabTrim"], (x, s * WIDTH, 2.989), (0.639, 0.019, 0.019))
    block(m["steel"], (x, s * WIDTH, 1.115), (0.692, 0.048, 0.025))
    cylinder(
        m["chrome"], (r - 0.045, s * WIDTH, 1.844), (r - 0.045, s * (WIDTH + 0.029), 1.844), 0.03, 10
    )
    block(m["chrome"], (r - 0.102, s * (WIDTH + 0.026), 1.846), (0.125, 0.023, 0.019))
    cylinder(m["steel"], (r - 0.061, s * WIDTH, 1.71), (r - 0.061, s * (WIDTH + 0.011), 1.71), 0.024, 9)
    block(m["seal"], (r - 0.061, s * (WIDTH + 0.013), 1.71), (0.005, 0.005, 0.023))
    side_rect(m["operator"], s, 1.501, 2.856, 0.186, 0.235, WIDTH + 0.008)


def wall_side(m, s, number, doors, end):
    lead = number in (1, 4)
    start = 0.594 if lead else 0
    wall(m, s, start, end, LINTEL, 3.359, "butter")
    wall(m, -s, start, end, LINTEL, 3.182, "shell", -WIDTH * 2 + 0.103)
    block(m["butter"], ((start + end) / 2, s * (WIDTH + 0.004), 3.321), (end - start, 0.027, 0.041))
    block(m["trim"], ((start + end) / 2, s * WIDTH, 3.35), (end - start, 0.02, 0.009))
    if lead:
        crew(m, s)
        start = 1.49
    # Span-by-span schedule. 5.15 m between openings, four 800 mm sashes.
    prev = start
    for i, x in enumerate([*doors, end + 0.65]):
        stop = x - 0.65
        wall(m, s, prev, stop, BOTTOM, SILL, "butter")
        wall(m, s, prev, stop, 1.19, SILL, "shell", -0.098)
        if stop - prev < 0.36:
            wall(m, s, prev, stop, SILL, LINTEL, "sand")
        else:
            windows(m, s, prev, stop, i, lead, i == len(doors), end < 12)
        if i < len(doors):
            wall(m, s, stop, x + 0.65, BOTTOM, 1.185, "butter")
            door(m, s, x, i)
            prev = x + 0.65
    # From either platform the destination sits right of the centre doors.
    at = doors[1] - s * 2.735
    if at < end:
        side_rect(m["board"], s, at, 3.081, 0.559, 0.151, WIDTH + 0.007)
    if lead:
        side_rect(m["access"], s, 2.274, 3.077, 0.297, 0.149, WIDTH + 0.007)
    x = doors[1] + s * 1.802
    if x < end:
        side_rect(m[str(NUMBERS[number - 1])], s, x, 1.392, 0.373, 0.132, WIDTH + 0.008)
    if end > 12:
        for z, key in ((3.113, "markerGlass"), (3.042, "amber")):
            lamp = doors[1] + s * 2.27
            block(m["trim"], (lamp, s * (WIDTH + 0.009), z), (0.079, 0.025, 0.067))
            cushion(m[key], (lamp, s * (WIDTH + 0.0252), z), (0.057, 0.026, 0.054), 0.012, steps=1)
    for x in [doors[0] + 2.3, doors[-1] + 1.28]:
        if x < end:
            block(m["cabTrim"], (x, s * 1.31, 0.925), (0.155, 0.065, 0.09))


def windows(m, s, left, right, index, lead, last, cut):
    if index == 0 and lead:
        bays = [(1.818, 0.365, True), (right - 0.351, 0.329, False)]
    elif index == 0:
        bays = [(left + 0.519, 0.8, True), (left + 1.469, 0.8, True), (right - 0.351, 0.329, False)]
    elif last and cut:
        bays = []
    elif last:
        bays = [(left + 0.351, 0.329, False), (right - 1.469, 0.8, True), (right - 0.519, 0.8, True)]
    else:
        center = (left + right) * 0.5
        bays = [(left + 0.351, 0.329, False)]
        bays.extend((center + 0.95 * i, 0.8, True) for i in [-1.5, -0.5, 0.5, 1.5])
        bays.append((right - 0.351, 0.329, False))
    if not bays:
        wall(m, s, left, right, SILL, LINTEL, "sand")
        return
    edges = [left] + [(a[0] + a[1] / 2 + b[0] - b[1] / 2) / 2 for a, b in zip(bays, bays[1:])] + [right]
    for i, (x, w, sash) in enumerate(bays):
        light(
            m, s, edges[i], edges[i + 1], SILL, LINTEL, x, w, 0.918 if sash else 0.847, 2.425, sash=sash
        )


def bulkhead(m, x, sign, cut=False):
    if cut:
        block(m["cabTrim"], (x - 0.011, 0, 2.146), (0.022, 2.80, 2.39))
        return
    block(m["butter"], (x - sign * 0.049, 0, 2.16), (0.096, 2.794, 2.409))
    block(m["shell"], (x - sign * 0.102, 0, 2.221), (0.027, 2.674, 2.062))
    block(m["door"], (x - sign * 0.122, 0, 2.11), (0.038, 1.19, 1.838))
    for s in (-1, 1):
        cushion(
            m["cabTrim"], (x - sign * 0.15, s * 0.284, 2.412), (0.045, 0.438, 0.797), 0.021, steps=1
        )
        block(m["green"], (x - sign * 0.171, s * 0.284, 2.413), (0.009, 0.395, 0.749))
    block(m["seal"], (x - sign * 0.149, 0, 2.121), (0.012, 0.023, 1.803))


def seats(m, s, a, b, priority=False):
    length = b - a
    x = (a + b) / 2
    key = "priority" if priority else "bench"
    block(m["alloy"], (x, s * 1.114, 1.353), (length, 0.405, 0.323))
    n = 10 if length > 3 else max(2, round(length / 0.46))
    for i in range(n):
        cx = a + length * (i + 0.5) / n
        cushion(m[key], (cx, s * 1.059, 1.553), (length / n - 0.001, 0.517, 0.132), 0.026, steps=1)
    for i in range(2 if length > 3 else 1):
        width = length / (2 if length > 3 else 1)
        cushion(
            m[key],
            (a + width * (i + 0.5), s * 1.242, 1.775),
            (width - 0.009, 0.121, 0.422),
            0.05,
            steps=1,
        )
    for pole in (a, b):
        direction = 1 if pole == b else -1
        for depth, radius, finish in ((0.012, 0.084, "trim"), (0.017, 0.072, "under")):
            cylinder(
                m[finish],
                (pole, s * 1.069, 1.344),
                (pole + direction * depth, s * 1.069, 1.344),
                radius,
                16,
            )
        sweep(
            m["chrome"],
            [
                (pole, s * 1.313, 1.39),
                (pole, s * 0.854, 1.39),
                (pole, s * 0.806, 1.414),
                (pole, s * 0.775, 1.466),
                (pole, s * 0.775, 2.836),
            ],
            0.017,
        )
        cylinder(m["chrome"], (pole, s * 0.798, 1.942), (pole, s * 1.31, 1.942), 0.016, 8)
        cylinder(m["chrome"], (pole, s * 0.998, 1.39), (pole, s * 0.998, 1.942), 0.012, 7)
        if length > 3:
            sweep(
                m["amber"],
                [
                    (pole, s * y, z)
                    for y, z in (
                        (0.801, 1.956),
                        (0.83, 1.853),
                        (0.894, 1.807),
                        (0.98, 1.855),
                        (1, 1.956),
                    )
                ],
                0.018,
                6,
            )
    if length > 3:
        cylinder(m["chrome"], (x, s * 0.78, 1.603), (x, s * 0.78, 2.854), 0.017, 9)
    for y in np.linspace(0.81, 1.3, 13):
        cylinder(m["alloy"], (a, y * s, 2.853), (b, y * s, 2.853), 0.006, 5)
    for support in np.arange(a, b, 0.38):
        cylinder(m["alloy"], (support, s * 0.8, 2.845), (support, s * 1.3, 2.845), 0.009, 5)
    cylinder(m["trim"], (a, 0.799 * s, 2.854), (b, 0.799 * s, 2.854), 0.022, 8)


def overhead(m, s, left, right):
    for x in np.arange(left + 0.97, right, 1.97):
        block(m["cove"], (x, s * 0.64, 3.129), (1.89, 0.107, 0.057))
        cylinder(m["alloy"], (x, s * 0.72, 2.85), (x, s * 0.72, 3.167), 0.016, 7)
        block(m["alloy"], (x, s * 0.249, 3.154), (1.49, 0.115, 0.013))
        for y in (0.214, 0.239, 0.264, 0.289):
            block(m["cabTrim"], (x, s * y, 3.144), (1.463, 0.009, 0.008))
    # Poster strips follow a quarter roll between the ceiling and door lintel.
    t = np.linspace(0, np.pi / 2, 6)
    y = s * (1.068 + 0.231 * np.sin(t))
    z = 2.927 + 0.231 * np.cos(t)
    for i, x in enumerate(np.arange(left + 0.414, right - 0.41, 0.864)):
        for j in range(5):
            p = [
                (x + dx, y[k], z[k])
                for dx, k in [(-s * 0.404, j), (s * 0.404, j), (s * 0.404, j + 1), (-s * 0.404, j + 1)]
            ]
            uv = [(0, j / 5), (1, j / 5), (1, (j + 1) / 5), (0, (j + 1) / 5)]
            panel(m[f"ad{i % 3}"], p, (0, -s * np.sin(t[j]), -np.cos(t[j])), uv)


def saloon(m, doors, lead, end):
    left = 1.61 if lead else 0.192
    right = end - 0.185
    block(m["under"], (end / 2 + 0.24, 0, 1.049), (end - 0.48, 2.733, 0.187))
    block(m["aisle"], (end / 2 + 0.234, 0, 1.162), (end - 0.476, 2.688, 0.056))
    block(m["floor"], ((left + right) / 2, 0, 1.19), (right - left, 1.02, 0.003))
    block(m["shell"], ((left + right) / 2, 0, 3.192), (right - left, 2.708, 0.068))
    if lead:
        block(m["shell"], (1.632, 0, 1.728), (0.068, 2.645, 1.073))
        block(m["shell"], (1.632, 0, 3.05), (0.068, 2.645, 0.389))
        for y in (-1.25, -0.379, 0.379, 1.25):
            block(m["shell"], (1.632, y, 2.446), (0.068, 0.123, 0.993))
        block(m["alloy"], (1.671, 0, 1.719), (0.039, 0.775, 1.063))
        block(m["alloy"], (1.671, 0, 2.962), (0.039, 0.775, 0.17))
    for s in (-1, 1):
        a = left
        for i, x in enumerate([*doors, right + 0.723]):
            b = x - 0.723
            if lead and i == 0 and s > 0:
                for z in (1.922, 2.213):
                    cylinder(m["trim"], (a, s * 1.24, z), (b, s * 1.24, z), 0.017, 8)
                block(m["shell"], (a + 0.187, s * 1.249, 1.794), (0.123, 0.096, 0.164))
                block(m["red"], (a + 0.187, s * 1.195, 1.809), (0.056, 0.019, 0.054))
            elif b - a > 0.6:
                seats(m, s, a, b, priority=i == 3)
            a = x + 0.723
        cylinder(m["alloy"], (left, s * 0.722, 2.853), (right, s * 0.722, 2.853), 0.02, 10)
        for i, x in enumerate(np.arange(left + 0.173, right, 0.332)):
            priority = i > 0 and x > doors[-1] + 0.71 and end > 12
            key = "amber" if priority else "porcelain"
            z = 2.489 if priority else 2.628 if min(abs(x - d) for d in doors) < 0.65 else 2.577
            block(m[key], (x, s * 0.721, (z + 2.914) / 2), (0.032, 0.012, 2.8 - z))
            t = np.linspace(0, 2 * np.pi, 13)
            sweep(m[key], xyz(x + 0.062 * np.cos(t), s * 0.721, z + 0.062 * np.sin(t)), 0.011, 5)
        overhead(m, s, left, right)
        # Two transverse straps in each doorway and between adjacent doors.
        for x in [*doors, *[(a + b) / 2 for a, b in zip(doors, doors[1:])]]:
            cylinder(m["alloy"], (x, 0, 2.856), (x, s * 0.721, 2.856), 0.018, 7)
            block(m["porcelain"], (x, s * 0.236, 2.768), (0.013, 0.032, 0.18))
            t = np.linspace(0, 2 * np.pi, 15)
            sweep(
                m["porcelain"],
                xyz(x, s * 0.236 + 0.062 * np.cos(t), 2.62 + 0.062 * np.sin(t)),
                0.011,
                5,
            )
    for i, x in enumerate(np.arange(left + 1.7, right, 3.13)):
        block(m["alloy"], (x, 0, 3.138), (0.031, 0.989, 0.026))
        for s in (-1, 1):
            block(m["steel"], (x, s * 0.44, 3.152), (0.059, 0.052, 0.051))
            for k in (0, 1):
                rect(
                    m[f"ad{(i + k) % 3}"],
                    (x + s * 0.002, (k - 0.5) * 0.473, 3.015),
                    (0, s * 0.469, 0),
                    (0, 0, 0.233),
                    (s, 0, 0),
                )
