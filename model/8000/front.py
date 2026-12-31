"""8103F cab face, emergency passage door and tightlock coupler."""

import numpy as np
from shapely import Polygon, box as rect

from build_laview import box, cylinder, grid_idx
from coach import outline
from geometry import quad
from paint import uv
from skin import face_map, opening, panel, rounded
from spec import CAB_BLEND, FLOOR, SILL
from surfaces import cushion, sweep, unit

FRONT = (-1, 0, 0)
MASK = (-1.266, 1.266, 1.995, 3.503)
DOOR = (-.362, .362, 1.360, 3.452)
BEZELS = (-.922, .922)


def face_quad(mesh, x, a, b, lo, hi, tex=None):
    p = face_map(x)(np.array(((a, lo), (b, lo), (b, hi), (a, hi))))
    quad(mesh, p, FRONT, None if tex is None else tex[[1, 0, 3, 2]])


def nose_ring(k):
    p = outline().copy()
    p[:, 0] *= 1 - .088 * k
    p[:, 1] -= k * .104 * np.maximum(0, (p[:, 1] - 3.15) / (3.665 - 3.15)) ** .7
    p[:, 1] += k * .037 * np.maximum(0, (1.36 - p[:, 1]) / (1.36 - SILL))
    return p


def ramp(m):
    rotation = np.linspace(0, np.pi / 2, 10)
    rings = [face_map(CAB_BLEND * (1 - np.cos(t)))(nose_ring(1 - np.sin(t))) for t in rotation]
    p = np.stack(rings)
    normals = unit(np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1)))
    for row in range(len(normals)):
        normals[row, 0] = -abs(normals[row, 0])
    if normals[-1, 2, 1] < 0:
        normals[:, :, 1:] *= -1
    m["white"].add(p, unit(normals), None, grid_idx(*p.shape[:2]))


def light_height(z):
    return 1.985 + (z - 1.985) * .80


def shell(m):
    ramp(m)
    front = Polygon(nose_ring(1))
    a, b, lo, hi = MASK
    mask = rounded(a, b, lo, hi, (.014, .014, .182, .182), 8).intersection(front)
    door = rounded(*DOOR, .032)
    lights = [rounded(c - .332, c + .332, light_height(1.723), 1.985, .027) for c in BEZELS]
    recesses = [rounded(c - .083, c + .083, 1.183, 1.211, .009) for c in BEZELS]
    paint = front.difference(mask.union(door))
    for hole in lights + recesses:
        paint = paint.difference(hole)
    check = rect(-1.31, 1.335, 1.31, 1.995)
    panel(m["white"], paint.difference(check), face_map(0), FRONT)
    panel(m["frontChecks"], paint.intersection(check), face_map(0), FRONT, front_texture)

    dark = mask.difference(door)
    for ae, be in ((-1.19, -.421), (.421, 1.19)):
        outer = (ae, be, 2.151, 3.427, .093)
        pane = opening(m, outer, face_map(.019), FRONT, pane="windscreen", rim="cabTrim", border=.031)
        dark = dark.difference(pane)
        wiper(m, (ae + be) / 2)
    panel(m["mask"], dark, face_map(.019), FRONT)

    d = rounded(-.336, .336, 1.381, 3.426, .025)
    panel(m["seal"], door.difference(d), face_map(.006), FRONT)
    hole = opening(m, (-.239, .239, 2.188, 3.046, .041), face_map(-.005),
                   FRONT, pane="windscreen", rim="cabTrim", border=.029)
    panel(m["mask"], d.difference(hole).intersection(rect(-1, 1.995, 1, 4)), face_map(-.005), FRONT)
    doorlower = d.intersection(rect(-1, 1.18, 1, 1.995))
    panel(m["frontChecks"], doorlower.intersection(check), face_map(-.005), FRONT, front_texture)
    panel(m["white"], doorlower.difference(check), face_map(-.005), FRONT)
    for y in (-.375, .375):
        sweep(m["cabTrim"], [(.005, y, 1.411), (-.021, y, 1.413), (-.051, y, 1.434),
                             (-.066, y, 1.47), (-.066, y, 2.064),
                             (-.025, y, 2.11)], .016, 8)
    sweep(m["chrome"], [(-.008, -.238, 2.035), (-.048, -.238, 2.035),
                        (-.048, -.238, 2.086), (-.048, -.162, 2.086)], .012, 8)
    box(m["steel"], -.076, .017, -.329, .329, 1.344, 1.374)
    box(m["sash"], -.081, -.068, -.329, .329, 1.358, 1.380)
    for c, recess in zip(BEZELS, recesses):
        panel(m["mask"], recess, face_map(.02), FRONT)
        sweep(m["steel"], [(.006, c - .081, 1.202), (-.016, c - .07, 1.204),
                           (-.016, c + .074, 1.204)], .009, 6)
    for c, key, width in ((.819, "local", .432), (0, "dest", .545)):
        depth = .056 if key == "local" else -.010
        face_quad(m["destination"], depth, c - width / 2, c + width / 2, 3.132, 3.352, uv(key))
        if key == "dest":
            panel(m["displayGlass"], rounded(c - width / 2, c + width / 2,
                                             3.132, 3.352, .014), face_map(depth - .002), FRONT)
    skirt(m)
    cab_interior(m)
    cylinder(m["steel"], (.48, 0, 3.607), (.48, 0, 3.690), .082, 14)
    cushion(m["cabTrim"], (.477, 0, 3.769), (.077, .060, .188), .019)
    cushion(m["cabTrim"], (.425, 0, 3.851), (.159, .067, .036), .013)
    cylinder(m["steel"], (.87, .29, 3.655), (.87, .29, 3.748), .027, 9)
    cylinder(m["orange"], (.87, .29, 3.741), (.87, .29, 3.765), .026, 9)


def wiper(m, c):
    y, z = c - .22, 2.214
    cylinder(m["mask"], (.054, y, z), (-.017, y, z), .024, 12)
    sweep(m["cabTrim"], [(-.015, y, z), (-.018, y + .061, z + .103),
                        (-.015, y + .300, z + .398)], .009, 7)
    sweep(m["mask"], [(-.012, y + .168, z + .253), (-.012, y + .300, z + .398),
                      (-.012, y + .425, z + .553)], .013, 7)


def front_texture(p):
    return np.c_[(p[:, 0] + 1.31) / 2.62, (1.995 - p[:, 1]) / .66]


def number(m, label):
    face_quad(m["decal"], -.003, .923, 1.213, 2.012, 2.133, uv(label + "Front"))


def lamp(m, c, rear):
    outer = rounded(c - .332, c + .332, light_height(1.723), 1.985, .027)
    chrome = rounded(c - .322, c + .322, light_height(1.732), light_height(1.976), .025)
    tray = rounded(c - .312, c + .312, light_height(1.743), light_height(1.965), .022)
    panel(m["seal"], outer.difference(chrome), face_map(.001), FRONT)
    panel(m["chrome"], chrome.difference(tray), face_map(-.002), FRONT)
    panel(m["mask"], tray, face_map(.037), FRONT)
    s = np.sign(c)
    for j in (-1, 1):
        u = c + j * s * .136
        if j == -1:
            for y in (u - .053, u + .053):
                z = light_height(1.852)
                cylinder(m["chrome"], (.035, y, z), (.016, y, z), .044, 14)
                cylinder(m["head" if not rear else "inactive"], (.017, y, z),
                         (.010, y, z), .031, 14)
            panel(m["displayGlass"], rounded(u - .114, u + .114, light_height(1.779), light_height(1.928), .024),
                  face_map(.007), FRONT)
        else:
            panel(m["rubylens"], rounded(u - .110, u + .110, light_height(1.782), light_height(1.925), .022),
                  face_map(.015), FRONT)
            for y in np.linspace(u - .092, u + .092, 13):
                sweep(m["tail" if rear else "rubylens"], [(.011, y, light_height(1.797)),
                      (.009, y, light_height(1.854)), (.011, y, light_height(1.91))], .004, 6)


def skirt(m):
    polygon = Polygon([(-1.115, 1.098), (1.115, 1.098), (1.038, .655), (.94, .237),
                       (-.94, .237), (-1.038, .655)])
    hole = rounded(-.454, .454, .333, 1.11, .042)
    skirt_face = polygon.difference(hole)
    panel(m["apron"], skirt_face, face_map(.094), FRONT)
    panel(m["apron"], skirt_face, face_map(.22), (1, 0, 0))
    for a, b in zip(skirt_face.exterior.coords[:-1], skirt_face.exterior.coords[1:]):
        direction = np.array((0, b[1] - a[1], a[0] - b[0]))
        quad(m["apron"], [(.094, *a), (.22, *a), (.22, *b), (.094, *b)], unit(direction))
    box(m["under"], .19, .382, -.56, .56, .895, 1.072)
    cylinder(m["coupler"], (.31, 0, .737), (-.05, 0, .737), .091, 10)
    cushion(m["coupler"], (-.115, 0, .731), (.218, .287, .217), .038)
    cushion(m["coupler"], (-.216, -.088, .754), (.117, .110, .144), .028)
    cushion(m["steel"], (-.226, .057, .719), (.082, .114, .118), .024)
    box(m["under"], -.273, -.261, -.034, .029, .705, .775)
    sweep(m["steel"], [(-.12, -.10, .807), (-.12, -.21, .813), (-.085, -.259, .868),
                       (-.032, -.290, .870)], .012, 7)
    for y in (-.34, .34):
        sweep(m["under"], [( .21, y, .89), (-.029, y, .68), (.011, y * .8, .429), (.15, y * .68, .45)], .025, 7)
        cylinder(m["steel"], (.033, y, .424), (.084, y, .423), .034, 8)


def cab_interior(m):
    box(m["floor"], .02, 1.645, -1.34, 1.34, 1.064, FLOOR)
    box(m["liner"], 1.644, 1.677, -1.338, -.306, FLOOR, 3.33)
    box(m["liner"], 1.644, 1.677, .306, 1.338, FLOOR, 3.33)
    box(m["liner"], 1.644, 1.677, -.306, .306, 3.02, 3.33)
    for y in (-.853, .853):
        box(m["mask"], 1.623, 1.644, y - .485, y + .485, FLOOR, 3.437)
        cushion(m["cabTrim"], (.39, y, 2.062), (.435, .818, .23), .047, steps=2)
        cushion(m["cabTrim"], (1.09, y, 1.6), (.43, .404, .085), .024, steps=1)
        cushion(m["cabTrim"], (1.26, y, 1.812), (.092, .399, .475), .037, steps=2)
        cylinder(m["steel"], (1.11, y, FLOOR), (1.11, y, 1.58), .053, 9)
    for y in (.581, .728, .84):
        box(m["cab"], .451, .573, y - .036, y + .036, 2.167, 2.182)
