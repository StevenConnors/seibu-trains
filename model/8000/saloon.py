"""Longitudinal moquette benches, luggage racks and the lit passenger saloon."""

import numpy as np

from build_laview import box, cylinder, grid_idx
from geometry import parts, plane_y, quad
from paint import uv
from skin import face_map, opening, panel, rounded
from spec import DOOR_HALF, FLOOR, LENGTH, doors
from surfaces import cushion, instance, sweep, unit, xyz


def seat(mesh, x, side, width, count):
    t = np.linspace(0, count, 8 * count + 1)
    groove = np.cos(np.pi * t) ** 8
    taper = np.clip(np.minimum(t, count - t) / .18, 0, 1)
    depth = .035 * groove * taper
    section = [
        (.788, 1.443), (.748, 1.457), (.723, 1.490), (.715, 1.542),
        (.729, 1.594), (.769, 1.629 - depth * .35), (.849, 1.643 - depth * .8),
        (.957, 1.627 - depth), (1.050, 1.594 - depth), (1.082, 1.639),
        (1.058 + depth, 1.721), (1.067 + depth, 1.832), (1.096 + depth, 1.932),
        (1.121 + depth * .5, 1.983), (1.161, 2.008), (1.210, 2.009),
        (1.248, 1.972), (1.270, 1.462), (1.222, 1.443),
    ]
    p = np.stack([xyz(x + width * (t / count - .5),
                      side * (y + (.038 * (1 - taper) * (1.24 - y) / .53)),
                      z - .020 * (1 - taper)) for y, z in section])
    n = unit(-side * np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1)))
    mesh.add(p, n, None, grid_idx(*p.shape[:2]))
    quad(mesh, [p[-1, 0], p[-1, -1], p[0, -1], p[0, 0]], (0, 0, -1))


def bench(m, x, side, width, key, count):
    a, b = x - width / 2, x + width / 2
    box(m["sash"], a + .028, b - .028, side * 1.044 - .225, side * 1.044 + .225, FLOOR, 1.478)
    box(m["steel"], a + .032, b - .032, side * 1.041 - .244, side * 1.041 + .244, 1.157, 1.187)
    seat(m[key], x, side, width - .090, count)
    for s in (-1, 1):
        d = x + s * (width / 2 - .063)
        cushion(m[key], (d, side * 1.002, 1.527), (.118, .552, .173), .051)
        cushion(m[key], (d, side * 1.177, 1.790), (.112, .200, .433), .050)
        e = x + s * (width / 2 - .023)
        for k, reach, bottom, top in (("cabTrim", .006, 1.218, 1.424),
                                      ("sash", .011, 1.227, 1.415)):
            box(m[k], e + s * reach - .003, e + s * reach + .003,
                side * 1.044 - .104, side * 1.044 + .104, bottom, top)
        cylinder(m["steel"], (e, side * 1.044, 1.260), (e + s * .016, side * 1.044, 1.260), .012, 8)
        sweep(m["chrome"], [(e, side * 1.211, 1.438), (e, side * .973, 1.438),
                             (e, side * .892, 1.455), (e, side * .847, 1.509),
                             (e, side * .836, 1.566), (e, side * .836, 2.91),
                             (e, side * .897, 2.959), (e - s * .065, side * .973, 2.953)], .017, 8)
        cylinder(m["chrome"], (e, side * .839, 2.167), (e, side * 1.337, 2.167), .014, 8)
        cylinder(m["chrome"], (e, side * 1.065, 1.435), (e, side * 1.065, 2.169), .013, 8)
    for mid in np.linspace(a + width / 4, b - width / 4, 2):
        half = min(.198, width * .18)
        box(m["cabTrim"], mid - half, mid + half, side * .816 - .007, side * .816 + .007, 1.246, 1.386)
        for z in np.linspace(1.263, 1.374, 5):
            box(m["steel"], mid - half + .012, mid + half - .012,
                side * .809 - .005, side * .809 + .005, z, z + .007)
    if count == 7:
        cylinder(m["chrome"], (x + .22 * side, side * .769, 1.577),
                 (x + .22 * side, side * .769, 3.25), .014, 8)


def strap(key):
    result = parts()
    box(result[key], -.012, .012, -.009, .009, -.152, 0)
    pp = np.array(((0, -.153), (-.058, -.214), (-.054, -.239), (.053, -.239),
                   (.057, -.214), (0, -.153)))
    sweep(result[key], xyz(pp[:, 0], .0, pp[:, 1]), .009, 6)
    return result


def rack(m, a, b, s):
    for y in np.linspace(.976, 1.305, 8):
        cylinder(m["chrome"], (a, s * y, 2.953), (b, s * y, 2.953), .009, 5, False)
    for x in (a, b):
        sweep(m["steel"], [(x, s * 1.322, 2.87), (x, s * .953, 2.932),
                            (x, s * .95, 2.964), (x, s * 1.326, 2.991)], .015, 7)
    for x in np.linspace(a + .45, b - .45, 3):
        plane_y(m["decal"], s * 1.273, x - .342, x + .342, 3.015, 3.193, uv("ad"), True)


def vestibule(m, x, s):
    shape = rounded(-.435, .435, 1.161, 3.035, .069)
    p = face_map(x, -s)
    pane = opening(m, (-.214, .214, 1.977, 2.698, .06), p, (s, 0, 0), "window", "sash", reveal="sash")
    panel(m["liner"], shape.difference(pane), p, (s, 0, 0))
    box(m["steel"], x - .016, x + .016, .27, .327, 1.863, 2.018)


def interior(m, cab):
    first, last = (1.677 if cab else .018), LENGTH - .013
    door = doors(cab)
    box(m["floor"], first, last, -1.36, 1.36, 1.078, FLOOR)
    for y in (-.56, .56):
        box(m["cabTrim"], first, last, y - .012, y + .012, 1.149, 1.152)
    for start in np.arange(first, last, 1):
        stop = min(start + 1, last)
        quad(m["aisle"], [(start, -.548, 1.153), (stop, -.548, 1.153),
                          (stop, .548, 1.153), (start, .548, 1.153)],
             (0, 0, 1), [(0, 0), (stop - start, 0), (stop - start, 1), (0, 1)])
    box(m["liner"], first, last, -1.355, 1.355, 3.296, 3.37)
    box(m["grille"], first, last, -.342, .342, 3.264, 3.305)
    for y in np.linspace(-.331, .331, 23):
        box(m["sash"], first + .015, last - .015, y - .007, y + .007, 3.253, 3.267)
    for x in np.arange(first + .48, last, 1.19):
        box(m["sash"], x - .012, x + .012, -.342, .342, 3.250, 3.268)
    white, amber = strap("strap"), strap("gold")
    for s in (-1, 1):
        y = s * .69
        box(m["cove"], first + .04, last - .04, y - .043, y + .043, 3.248, 3.261)
        cylinder(m["chrome"], (first, s * .81, 3.109), (last, s * .81, 3.109), .015, 7)
        for a, b in zip(door, door[1:]):
            a, b = a + DOOR_HALF + .113, b - DOOR_HALF - .113
            mid = (a + b) / 2
            bench(m, mid, s, b - a, "seat", 7)
            rack(m, a + .06, b - .06, s)
            for x in np.linspace(a + .193, b - .193, 7):
                instance(m, white, (x, s * .81, 3.106))
        intervals = ((first + .04, door[0] - DOOR_HALF - .073),
                     (door[-1] + DOOR_HALF + .12, last - .077))
        for j, (a, b) in enumerate(intervals):
            if b <= a:
                continue
            if cab and s == 1 and j == 1:
                cylinder(m["chrome"], (a, s * 1.287, 1.947), (b, s * 1.287, 1.947), .019, 10)
            else:
                bench(m, (a + b) / 2, s, min(b - a, 1.562), "priority" if j == 1 else "seat", 3)
            if b - a > 1:
                rack(m, a + .045, b - .045, s)
            if j == 1:
                plane_y(m["decal"], s * 1.304, b - .31, b - .047, 2.61, 2.715, uv("priority"), True)
            for x in np.linspace(a + .2, b - .2, 3):
                instance(m, amber if j == 1 else white, (x, s * .81, 3.106))
        for x in door:
            for t in (-.711, .711):
                cylinder(m["chrome"], (x + t, s * 1.287, FLOOR), (x + t, s * 1.287, 3.213), .017, 7)
            for t in (-.33, .33):
                instance(m, white, (x + t, s * .81, 3.106))
            box(m["liner"], x - .63, x + .63, s * 1.277 - .061, s * 1.277 + .061, 3.067, 3.29)
            plane_y(m["mask"], s * 1.213, x - .332, x + .332, 3.127, 3.201, inward=True)
            plane_y(m["destination"], s * 1.211, x - .315, x + .315, 3.135, 3.191, uv("interior"), True)
    for x in door:
        cylinder(m["chrome"], (x, -1.08, 3.102), (x, 1.08, 3.102), .013, 8)
    vestibule(m, LENGTH - .015, -1)
    if not cab:
        vestibule(m, .02, 1)
