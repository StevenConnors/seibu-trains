"""Side and roof stations digitised against the RailFile 6111 panorama."""

import numpy as np
from build_laview import box, cylinder, grid_idx
from surfaces import xyz, unit, sweep
from geometry import port, plane_y, quad, fill, loop, join
from paint import uv
from front import crown

PITCH = 4.80
SILL = 1.975
HEADER = 2.941


def stations(lead):
    return (2.573 if lead else 2.55) + np.arange(4) * PITCH


def block(mesh, sign, a, b, low, high, lo, hi):
    y0, y1 = sorted((low * sign, high * sign))
    box(mesh, a, b, y0, y1, lo, hi)


def stripe(m, s, a, b, y):
    plane_y(m["stripe"], s * (y + 0.002), a, b, 1.572, 1.846)
    plane_y(m["white"], s * (y + 0.003), a, b, 1.752, 1.778)


def wall_span(m, s, a, b, lo, hi):
    plane_y(m["panel"], s * 1.4, a, b, lo, hi)
    plane_y(m["linen"], s * 1.287, a, b, lo, hi, inward=True)


def side_door(m, s, x, crew=False):
    w = 0.312 if crew else 0.666
    a, b = x - w, x + w
    for height in (1.177, 3.03):
        block(m["steel"], s, a - 0.015, b + 0.015, 1.285, 1.411, height - 0.013, height + 0.013)
        block(m["rib"], s, a - 0.014, b + 0.014, 1.41, 1.415, height - 0.006, height + 0.006)
    for edge in (a, b):
        block(m["seal"], s, edge - 0.012, edge + 0.012, 1.282, 1.403, 1.182, 3.021)
        block(m["rib"], s, edge - 0.016, edge + 0.016, 1.398, 1.414, 1.172, 3.028)
    if crew:
        port(m, s, (a, b, 1.18, 3.03), (x - 0.183, x + 0.183, 2.109, 2.882, 0.018), door=True)
        block(m["panel"], s, x - 0.178, x + 0.178, 1.333, 1.36, 2.749, 2.866)
        block(m["rib"], s, x - 0.172, x + 0.172, 1.331, 1.361, 2.487, 2.509)
        stripe(m, s, a + 0.072, b - 0.04, 1.36)
        block(m["seal"], s, x + 0.093, x + 0.215, 1.358, 1.364, 1.865, 1.984)
        block(m["chrome"], s, x + 0.113, x + 0.241, 1.368, 1.392, 1.912, 1.944)
        fill(m["blue"], xyz([x - 0.049, x + 0.049, x], 1.366 * s, [1.439, 1.439, 1.29]), (0, s, 0))
        block(m["steel"], s, a + 0.152, b - 0.152, 1.359, 1.368, 1.202, 1.258)
        for edge in (a + 0.044, b - 0.045):
            sweep(
                m["chrome"],
                [
                    (edge, s * 1.36, 1.305),
                    (edge, s * 1.396, 1.331),
                    (edge, s * 1.396, 2.014),
                    (edge, s * 1.36, 2.042),
                ],
                0.012,
            )
        return
    for j in (-1, 1):
        middle = x + 0.329 * j
        left, right = middle - 0.317, middle + 0.317
        port(
            m,
            s,
            (left, right, 1.181, 3.024),
            (middle - 0.183, middle + 0.183, 2.089, 2.841, 0.076),
            door=True,
        )
        stripe(m, s, left, right, 1.36)
        pull = middle - j * 0.269
        block(m["rib"], s, pull - 0.029, pull + 0.029, 1.358, 1.366, 1.294, 1.441)
        block(m["steel"], s, pull - 0.013, pull + 0.013, 1.366, 1.368, 1.306, 1.432)
        block(m["steel"], s, left, right, 1.281, 1.42, 1.164, 1.186)
        for k in range(3):
            block(m["rib"], s, left, right, 1.361 + 0.019 * k, 1.369 + 0.019 * k, 1.185, 1.189)
        for z in (1.258, 2.987):
            block(m["panel"], s, left, right, 1.36, 1.361, z - 0.009, z)
        block(
            m["steel"],
            s,
            middle - 0.285 * j - 0.011,
            middle - 0.285 * j + 0.011,
            1.293,
            1.305,
            1.982,
            2.093,
        )
        for d in (0.308, -0.308):
            block(m["rib"], s, middle + d - 0.01, middle + d + 0.01, 1.357, 1.371, 1.182, 3.021)
        plane_y(m["decal"], s * 1.335, middle - 0.076, middle + 0.076, 2.133, 2.212, uv("caution"))
        plane_y(m["decal"], s * 1.333, middle - 0.076, middle + 0.076, 2.133, 2.212, uv("caution"), True)
    block(m["seal"], s, x - 0.013, x + 0.013, 1.299, 1.375, 1.177, 3.021)


def bay(m, s, a, b, has_left, has_right):
    # Narrow fixed lights in the door pockets flank a paired opening sash.
    left = a
    lo, hi = 1.886, 3.014
    x = (a + b) / 2
    if has_left:
        port(m, s, (a, a + 0.69, lo, hi), (a + 0.226, a + 0.494, 2.029, 2.883, 0.073), "panel")
        left = a + 0.69
    if has_right:
        port(m, s, (b - 0.69, b, lo, hi), (b - 0.494, b - 0.226, 2.029, 2.883, 0.073), "panel")
    right = b - 0.69 if has_right else b
    pair = has_left and has_right
    center = x if pair else (left + right) / 2
    width = 0.9485 if pair else 0.466
    port(m, s, (left, right, lo, hi), (center - width, center + width, SILL, HEADER, 0.087), "panel")
    if pair:
        block(m["silver"], s, x - 0.0335, x + 0.0335, 1.284, 1.389, SILL, HEADER)
        for offset in (-0.026, 0.026):
            block(m["rib"], s, x + offset - 0.005, x + offset + 0.005, 1.388, 1.396, SILL, HEADER)
    else:
        plane_y(m["decal"], 1.376 * s, center - 0.23, center + 0.23, 2.529, 2.756, uv("reserved"))
    wall_span(m, s, a, b, 1.18, lo)
    wall_span(m, s, a, b, hi, 3.03)
    stripe(m, s, a + 0.021, b - 0.021, 1.4)
    for h in (1.224, 1.391, 1.547, 1.864):
        cylinder(m["rib"], (a + 0.039, s * 1.4, h), (b - 0.039, s * 1.4, h), 0.012, 7, False)


def sides(m, s, length, lead):
    doors = stations(lead)
    start = 0.48 if lead else 0
    for lo, hi in [(1.004, 1.18), (3.03, 3.337)]:
        wall_span(m, s, start, length, lo, hi)
    if lead:
        wall_span(m, s, 0.48, 0.588, 1.18, 3.03)
        side_door(m, s, 0.9, True)
        wall_span(m, s, 1.212, doors[0] - 0.666, 1.18, 3.03)
        stripe(m, s, 1.251, doors[0] - 0.697, 1.4)
        plane_y(m["decal"], s * 1.403, 1.366, 1.696, 2.625, 3.01, uv("logo"))
        for z in (1.22, 1.39, 1.548):
            cylinder(m["rib"], (1.28, s * 1.4, z), (1.84, s * 1.4, z), 0.012, 7)
        block(m["steel"], s, 0.469, 0.5, 1.395, 1.409, 1.006, 3.338)
        block(m["equipment"], s, 0.574, 1.231, 1.152, 1.388, 0.921, 0.961)
    else:
        bay(m, s, 0, doors[0] - 0.666, False, True)
    for i, x in enumerate(doors):
        side_door(m, s, x)
        if i < 3:
            bay(m, s, x + 0.666, doors[i + 1] - 0.666, True, True)
    bay(m, s, doors[-1] + 0.666, length, True, False)
    for z in (1.047, 3.084, 3.302):
        cylinder(m["rib"], (start, s * 1.4, z), (length, s * 1.4, z), 0.013, 7, False)
    # Cant rail: the blue band is interrupted by speakers, indicator lights and display.
    # Fittings are staggered on the two sides.
    indicator1, indicator2 = (4.18, 8.978) if s < 0 else (7.02, 11.812)
    blocks = [
        (5.77, 0.228, "panel"),
        (indicator1, 0.086, "lamp"),
        (9.75 - 0.46 * s, 0.714, "seal"),
        (indicator2, 0.086, "lamp"),
        (13.788, 0.228, "panel"),
    ]
    blocks.sort()
    a = start + 0.05
    for x, width, key in blocks:
        b = x - width / 2
        if b > a:
            plane_y(m["stripe"], s * 1.403, a, b, 3.138, 3.211)
        block(m[key], s, b, x + width / 2, 1.399, 1.41, 3.103, 3.249)
        a = x + width / 2 + 0.015
        if key == "seal":
            plane_y(
                m["destination"],
                s * 1.414,
                x - 0.331,
                x + 0.331,
                3.113,
                3.234,
                np.array([(0, 1), (1, 1), (1, 0), (0, 0)]),
            )
        elif key == "lamp":
            block(m["tailLens"], s, x - 0.029, x + 0.029, 1.41, 1.4355, 3.136, 3.212)
            for off in (-0.056, 0.056):
                cylinder(m["chrome"], (x + off, 1.398 * s, 3.176), (x + off, 1.417 * s, 3.176), 0.019, 7)
        else:
            for j in range(6):
                plane_y(
                    m["steel"],
                    s * 1.411,
                    b + 0.023,
                    b + width - 0.023,
                    3.128 + j * 0.017,
                    3.132 + j * 0.017,
                )
    plane_y(m["stripe"], s * 1.403, a, length - 0.053, 3.138, 3.211)


def markings(m, number):
    lead = number in (1, 10)
    doors = stations(lead)
    for s in (-1, 1):
        center = (doors[0] + doors[-1]) / 2
        plane_y(
            m["decal"], s * 1.415, center - 0.189, center + 0.189, 1.25, 1.362, uv("plate" + str(number))
        )
        x = doors[-1] + 0.751 if s < 0 else doors[0] - 0.751
        if lead:
            x = doors[-1] + 0.751
        plane_y(m["decal"], s * 1.404, x - 0.053, x + 0.053, 2.901, 3.021, uv("num" + str(number)))
        if number == 1:
            for i in range(3):
                x = doors[i] + PITCH / 2 + 0.44
                plane_y(m["decal"], s * 1.375, x - 0.202, x + 0.202, 2.536, 2.724, uv("women"))


def roof(m, length, lead):
    start = 0.48 if lead else 0
    arc = crown()
    n = unit(xyz(0, -np.gradient(arc[:, 1]), np.gradient(arc[:, 0])))
    contour = xyz(0, *arc.T)
    p = np.stack([contour + [x, 0, 0] for x in (start, length)])
    m["roof"].add(p, np.broadcast_to(n, p.shape), None, grid_idx(2, len(arc)))
    for s in (-1, 1):
        for h in (3.359, 3.395):
            cylinder(m["rib"], (start, s * 1.39, h), (length, s * 1.39, h), 0.018, 9)
        for y in np.linspace(0.14, 1.11, 7):
            h = 3.654 - 0.087 * y * y
            cylinder(m["roof"], (start, s * y, h), (length, s * y, h), 0.017, 7, False)
    for x in [length] if lead else [0, length]:
        sign = 1 if x else -1
        fill(m["silver"], xyz(x, *arc.T), (sign, 0, 0))
        # Stainless inter-car door, adjacent end windows and equipment cupboards.
        for center, width, lo, hi in [
            (-0.867, 0.646, 2.045, 2.873),
            (0, 0.495, 2.06, 2.863),
            (0.867, 0.646, 2.045, 2.873),
        ]:
            left, right = (
                (0.435, 1.4) if center > 0 else ((-1.4, -0.435) if center < 0 else (-0.435, 0.435))
            )
            a, b = center - width / 2, center + width / 2
            for u, v, h, k in [
                (left, a, 1.01, 3.337),
                (b, right, 1.01, 3.337),
                (a, b, 1.01, lo),
                (a, b, hi, 3.337),
            ]:
                box(m["panel"] if center else m["linen"], x - 0.025, x + 0.025, u, v, h, k)
            glass = loop(a, b, lo, hi, 0.062)
            frame = loop(a - 0.009, b + 0.009, lo - 0.009, hi + 0.009, 0.065)

            def points(outline, d):
                return xyz(x + d * sign, *outline.T)

            # Close the four small corners between the rolled gasket and square opening.
            corners = loop(a, b, lo, hi, 0)
            for i in range(0, len(glass), 5):
                corner = np.vstack([corners[i], glass[i : i + 5]])
                fill(m["seal"], points(corner, 0), (sign, 0, 0))
            join(m["seal"], points(glass, -0.031), points(glass, 0.031))
            for d in (-0.03, 0.03):
                join(m["seal"], points(glass, d), points(frame, d), (sign, 0, 0))
            fill(m["window"], points(glass, 0), (sign, 0, 0))
            if center:
                box(m["linen"], x - 0.043, x + 0.043, left + 0.065, right - 0.065, 1.233, 2.019)
                box(m["steel"], x - 0.055, x + 0.055, center - 0.033, center + 0.033, 1.645, 1.745)
        for y in (-0.421, 0.421):
            cylinder(m["steel"], (x, y, 1.18), (x, y, 3.069), 0.033, 8)
        box(m["cabTrim"], x - 0.038, x + 0.038, -0.309, 0.309, 2.857, 2.906)
    cooler(m, 9.75)
    if lead:
        cylinder(m["equipment"], (1.19, 0, 3.655), (1.19, 0, 3.758), 0.107, 12)
        cylinder(m["steel"], (1.19, 0, 3.744), (1.134, 0, 3.975), 0.054, 8)
        box(m["steel"], 1.094, 1.409, -0.039, 0.039, 3.957, 4.009)
    box(m["under"], 0.156 if lead else 0, length, -1.383, 1.383, 0.961, 1.165)
    box(m["floor"], 0.28 if lead else 0, length, -1.325, 1.325, 1.166, 1.18)


def cooler(m, x):
    # Arched CU72-series cover. The screened fans sit in the outer thirds.
    def top(y):
        return 4.046 - 0.181 * y * y

    def panel(key, left, right, a, b, rise=0):
        y = np.linspace(a, b, 15 if b - a > 0.3 else 2)
        profile = xyz(0, y, top(y) + rise)
        points = np.stack([profile + [v, 0, 0] for v in [left, right]])
        normals = unit(xyz(0, 0.362 * y, 1))
        m[key].add(points, np.broadcast_to(normals, points.shape), None, grid_idx(2, len(y)))

    box(m["equipment"], x - 2.155, x + 2.155, -0.792, 0.792, 3.554, 3.889)
    panel("roof", x - 2.16, x + 2.16, -0.815, 0.815)
    for s in (-1, 1):
        y = s * 0.815
        block(m["roof"], s, x - 2.159, x + 2.159, 0.786, 0.815, 3.631, top(y))
        end = x + s * 2.16
        ys = np.linspace(-0.815, 0.815, 19)
        boundary = np.r_[xyz(end, ys, top(ys)), xyz(end, [0.815, -0.815], 3.642)]
        fill(m["roof"], boundary, (s, 0, 0))
        a = x + s * 1.57
        # The square mesh over the fan follows the curvature of the housing.
        panel("under", a - 0.381, a + 0.381, -0.356, 0.356, 0.003)
        for j in np.linspace(-0.368, 0.368, 10):
            panel("roof", a + j - 0.011, a + j + 0.011, -0.364, 0.364, 0.007)
        for j in np.linspace(-0.35, 0.35, 9):
            panel("roof", a - 0.38, a + 0.38, j - 0.011, j + 0.011, 0.009)
        for t in (-1, 1):
            for j in range(4):
                v = (0.435 + 0.079 * j) * t
                panel("equipment", a - 0.464, a + 0.464, v - 0.026, v + 0.026, 0.006)
            block(m["equipment"], t, a - 0.461, a + 0.461, 0.813, 0.819, 3.775, 3.866)
            for offset in np.linspace(-0.439, 0.439, 15):
                block(m["roof"], t, a + offset - 0.01, a + offset + 0.01, 0.816, 0.821, 3.775, 3.868)
            for offset in (0.71, 1.701):
                center = x + s * offset
                block(m["roof"], t, center - 0.129, center + 0.129, 0.773, 0.854, 3.606, 3.752)
        panel("equipment", x - 1.051, x + 1.051, y * 0.735 - 0.011, y * 0.735 + 0.011, 0.004)
        for off in np.linspace(-0.971, 0.971, 7):
            block(m["equipment"], s, x + off - 0.018, x + off + 0.018, 0.589, 0.637, 3.97, 3.993)
    for u in (-2.11, -1.056, 0, 1.056, 2.11):
        panel("equipment", x + u - 0.012, x + u + 0.012, -0.814, 0.814, 0.009)
