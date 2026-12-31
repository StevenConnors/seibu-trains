"""Four-door New 2000 side elevations and roof stations."""

import numpy as np

from build_laview import box, cylinder, grid_idx
from geometry import fill, loop, plane_y, port, quad
from paint import uv
from surfaces import sweep, unit, xyz

PITCH = 4.72
WIDTH = 1.4
FLOOR = 1.18
BASE = 1.00
SHOULDER = 3.315
ROOF = 3.664
DOOR = 0.65
SILL = 1.99
HEADER = 2.94
FULL_UV = np.array([(0, 1), (1, 1), (1, 0), (0, 0)])
AC_SECTION = np.array([(-0.849, 3.685), (-0.845, 3.897), (-0.824, 3.958), (-0.746, 4.012),
                       (-0.51, 4.047), (0, 4.065), (0.51, 4.047), (0.746, 4.012),
                       (0.824, 3.958), (0.845, 3.897), (0.849, 3.685)])


def stations(lead):
    return (2.40 if lead else 2.52) + np.arange(4) * PITCH


def crown():
    theta = np.linspace(0, np.pi, 31)
    return np.column_stack((WIDTH * np.cos(theta), SHOULDER + (ROOF - SHOULDER) * np.sin(theta)**0.87))


def block(mesh, sign, a, b, low, high, lo, hi):
    box(mesh, a, b, *sorted((low * sign, high * sign)), lo, hi)


def wall_span(m, s, a, b, lo, hi):
    if b <= a:
        return
    plane_y(m["yellow"], s * WIDTH, a, b, lo, hi)
    plane_y(m["linen"], s * 1.287, a, b, lo, hi, inward=True)


def side_door(m, s, x, door_number=None):
    crew = door_number is None
    w = 0.272 if crew else DOOR
    a, b = x - w, x + w
    for edge in (a, b):
        block(m["seal"], s, edge - 0.009, edge + 0.009, 1.285, 1.398, 1.164, 3.044)
    block(m["steel"], s, a, b, 1.282, 1.41, 1.158, 1.177)
    if crew:
        port(m, s, (a, b, 1.167, 3.035),
             (x - 0.151, x + 0.151, 2.167, 2.897, 0.022),
             "yellow", door=True, rim="yellow")
        block(m["chrome"], s, x + 0.105, x + 0.208, 1.369, 1.403, 1.92, 1.946)
        for u in (a - 0.036, b + 0.037):
            sweep(m["chrome"], [(u, s * 1.403, 1.27), (u, s * 1.427, 1.32),
                               (u, s * 1.427, 2.19), (u, s * 1.403, 2.23)], 0.009, 7)
        return

    for j in (-1, 1):
        middle = x + 0.321 * j
        left, right = middle - 0.316, middle + 0.316
        port(m, s, (left, right, 1.162, 3.035),
             (middle - 0.159, middle + 0.159, 2.022, 2.879, 0.054),
             "doorSteel", "interiorSteel", door=True, pane="doorGlass", rim="doorSteel")
        pull = x + j * 0.084
        block(m["seal"], s, pull - 0.024, pull + 0.024, 1.359, 1.363, 1.329, 1.466)
        block(m["chrome"], s, pull - 0.013, pull + 0.013, 1.362, 1.377, 1.34, 1.451)
        block(m["steel"], s, left, right, 1.283, 1.412, 1.17, 1.179)
        plane_y(m["decal"], s * 1.335, middle - 0.067, middle + 0.067,
                2.07, 2.121, uv("caution"))
        plane_y(m["decal"], s * 1.335, middle - 0.057, middle + 0.057,
                2.416, 2.545, uv("doorNotice"))
    plane_y(m["decal"], s * 1.402, x - 0.12, x + 0.12, 3.090, 3.159,
            uv("door" + str(door_number)))
    block(m["seal"], s, x - 0.009, x + 0.009, 1.303, 1.368, 1.168, 3.031)


def bay(m, s, a, b, center, window_width, partition=False):
    lo, hi = 1.885, 3.029
    port(m, s, (a, b, lo, hi),
         (center - window_width / 2, center + window_width / 2, SILL, HEADER, 0.069),
         "yellow", rim="yellow")
    if partition:
        block(m["windowEdge"], s, center - 0.016, center + 0.016, 1.294, 1.384, SILL, HEADER)
    wall_span(m, s, a, b, FLOOR, lo)
    wall_span(m, s, a, b, hi, 3.036)


def sides(m, s, length, lead):
    from front import CORNER

    doors = stations(lead)
    start = CORNER if lead else 0.0
    for lo, hi in [(BASE, 1.162), (3.036, SHOULDER)]:
        wall_span(m, s, start, length, lo, hi)
    for i, x in enumerate(doors):
        side_door(m, s, x, i + 1)
        if i < 3:
            bay(m, s, x + DOOR, doors[i + 1] - DOOR, x + PITCH / 2, 1.72, True)
    if lead:
        crew = 0.86
        wall_span(m, s, start, crew - 0.272, 1.162, 3.036)
        side_door(m, s, crew)
        wall_span(m, s, crew + 0.272, doors[0] - DOOR, 1.162, 3.036)
        plane_y(m["decal"], s * 1.402, 1.25, 1.57, 2.585, 2.93, uv("logo"))
        first_bay_end = doors[1] - DOOR
        plane_y(m["decal"], s * 1.402, first_bay_end - 0.235, first_bay_end - 0.055,
                2.67, 2.933, uv("access"))
        block(m["equipment"], s, 0.57, 1.143, 1.172, 1.389, 0.921, 0.973)
        plane_y(m["decal"], s * 1.402, 0.235, 0.440, 1.306, 1.404, uv("maker"))
    else:
        bay(m, s, start, doors[0] - DOOR, 0.93, 0.89)
    bay(m, s, doors[-1] + DOOR, length, length - 0.93, 0.89)
    x = length - 0.94
    plane_y(m["decal"], s * 1.375, x - 0.385, x - 0.089, 2.699, 2.854, uv("reserved"))
    cylinder(m["cornerSeam"], (start, s * 1.398, 3.292), (length, s * 1.398, 3.292), 0.009, 8, False)
    cylinder(m["yellow"], (start, s * 1.402, 3.302), (length, s * 1.402, 3.302), 0.010, 8, False)
    x = doors[1] + PITCH / 2 + 0.33 * s
    block(m["seal"], s, x - 0.285, x + 0.285, 1.398, 1.435, 3.099, 3.240)
    block(m["screen"], s, x - 0.265, x + 0.265, 1.430, 1.435, 3.109, 3.229)
    plane_y(m["display"], s * 1.4351, x - 0.253, x + 0.253, 3.114, 3.222, uv("sideLED"))
    for j in (x - 0.61, x + 3.78):
        block(m["lamp"], s, j - 0.037, j + 0.037, 1.397, 1.424, 3.087, 3.233)
        block(m["tailLens"], s, j - 0.024, j + 0.024, 1.42, 1.435, 3.115, 3.207)


def markings(m, number, lead):
    centre = stations(lead)[1] + PITCH / 2
    for s in (-1, 1):
        plane_y(m["decal"], s * 1.402, centre - 0.24, centre + 0.24, 1.29, 1.43, uv("side" + str(number)))
    if lead:
        quad(m["decal"], [(-0.022, y, z) for y, z in
                           [(0.814, 2.178), (1.077, 2.178), (1.077, 2.258), (0.814, 2.258)]],
             (-1, 0, 0), uv("front" + str(number))[[1, 0, 3, 2]])


def end_wall(m, x, n):
    for a, b, lo, hi in [(-1.40, -0.49, BASE, SHOULDER), (0.49, 1.40, BASE, SHOULDER),
                         (-0.49, 0.49, 3.087, SHOULDER)]:
        quad(m["yellow"], [(x, y, z) for y, z in [(a, lo), (b, lo), (b, hi), (a, hi)]], (n, 0, 0))
    fill(m["roof"], np.column_stack((np.full(len(crown()), x), crown())), (n, 0, 0))
    for y in (-0.50, 0.50):
        cylinder(m["seal"], (x, y, FLOOR), (x, y, 3.09), 0.024, 8)
    x -= 0.027 * n
    for a, b, lo, hi in [(-0.463, 0.463, FLOOR, 2.02), (-0.463, 0.463, 2.778, 3.073),
                         (-0.463, -0.266, 2.02, 2.778), (0.266, 0.463, 2.02, 2.778)]:
        quad(m["interiorSteel"], [(x, y, z) for y, z in [(a, lo), (b, lo), (b, hi), (a, hi)]], (n, 0, 0))
    fill(m["window"], np.column_stack((np.full(20, x), loop(-0.268, 0.268, 2.02, 2.778, 0.045))),
         (n, 0, 0))


def roof(m, length, lead):
    from front import face_x

    yz = crown()
    normals = unit(np.column_stack((np.zeros(len(yz)), -np.gradient(yz[:, 1]), np.gradient(yz[:, 0])))) * -1
    start = face_x(yz[:, 0], yz[:, 1]) if lead else np.zeros(len(yz))
    for x0, x1, key in [(start, start * 0 + 0.32, "yellow" if lead else "roof"), (start * 0 + 0.32, start * 0 + length, "roof")]:
        p = np.stack([np.column_stack((x, yz)) for x in (x0, x1)])
        m[key].add(p, np.broadcast_to(normals, p.shape), None, grid_idx(2, len(yz)))
    x = length / 2
    cooler(m, x)
    if not lead:
        end_wall(m, 0, -1)
    end_wall(m, length, 1)
    box(m["under"], 0.11 if lead else 0.0, length, -1.39, 1.39, BASE, 1.142)
    box(m["floor"], 0.11 if lead else 0.0, length, -1.315, 1.315, 1.143, FLOOR)


def cooler(m, x):
    box(m["roofMount"], x - 1.73, x + 1.73, -0.853, 0.853, 3.53, 3.697)
    ring = AC_SECTION
    rows = [np.column_stack((np.full(len(ring), x + dx), ring * [width, height] + [0, 3.685*(1-height)]))
            for dx, width, height in [(-1.85, 0.964, 0.67), (-1.76, 0.986, 0.86), (-1.58, 1, 0.99),
                                      (-1.33, 1, 1), (1.33, 1, 1), (1.58, 1, 0.99),
                                      (1.76, 0.986, 0.86), (1.85, 0.964, 0.67)]]
    fill(m["roofBox"], rows[0], (-1, 0, 0))
    fill(m["roofBox"], rows[-1], (1, 0, 0))
    for a, b in zip(rows, rows[1:]):
        for j in range(len(ring) - 1):
            p, q = a[j], a[j+1]
            quad(m["roofBox"], [p, b[j], b[j+1], q], unit(np.cross(b[j] - p, q - p)))
    for s in (-1, 1):
        for d in (-1, 1):
            h = x + 1.10 * d
            block(m["seal"], s, h - 0.41, h + 0.41, 0.841, 0.854, 3.791, 3.887)
            for z in np.linspace(3.800, 3.874, 5):
                block(m["roofBox"], s, h - 0.396, h + 0.396, 0.848, 0.864, z, z + 0.008)
            for i in range(5):
                t = h - 0.20 + i * 0.083
                block(m["equipment"], s, t - 0.022, t + 0.022, 0.85, 0.863, 3.736, 3.772)
        for d in (-0.84, -0.27, 0.29, 0.85):
            block(m["roofMount"], s, x + d - 0.012, x + d + 0.012, 0.842, 0.857, 3.705, 3.888)
