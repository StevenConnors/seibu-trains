"""Four-door painted-steel bodysides and rounded, ventilated AC cabinets."""

import numpy as np
from shapely import Polygon, box as rect

from build_laview import box, grid_idx
from geometry import fill, join, loop, plane_y, quad
from paint import uv
from skin import face_map, opening, panel, rounded, side_map
from spec import AC_TOP, CAB_BLEND, DOOR_HALF, FLOOR, HALF_WIDTH, LENGTH, ROOF, SHOULDER, SILL
from spec import doors, side_checks, side_portions
from surfaces import unit


def roof_profile():
    t = np.linspace(0, np.pi, 39)
    y = HALF_WIDTH * np.cos(t)
    z = SHOULDER + (ROOF - SHOULDER) * np.sin(t) ** .78
    return np.c_[y, z]


def outline():
    return np.vstack(([HALF_WIDTH, SILL], roof_profile(), [-HALF_WIDTH, SILL]))


def windows(a, b, index, cab):
    lo, hi = 2.067, 2.925
    if index == 0 and cab:
        return [(a + .27, a + .64, 2.39, 3.04, .075),
                (a + 1.16, a + 1.73, 2.19, 3.025, .078),
                (b - .48, b - .18, lo + .025, hi - .025, .12)]
    if index == 0:
        return [(a + .24, b - .62, lo, hi, .085),
                (b - .48, b - .17, lo + .025, hi - .025, .115)]
    if index == 4:
        return [(a + .17, a + .48, lo + .025, hi - .025, .115),
                (a + .62, b - .235, lo, hi, .085)]
    return [(a + .17, a + .45, lo + .025, hi - .025, .112),
            (a + .61, b - .61, lo, hi, .08),
            (b - .45, b - .17, lo + .025, hi - .025, .112)]


def side_body(m, sign, cab):
    side = side_map(sign, HALF_WIDTH)
    inside = side_map(sign, 1.338)
    normal, inward = (0, sign, 0), (0, -sign, 0)
    for i, (a, b) in enumerate(side_portions(cab)):
        shape = rect(a, SILL, b, SHOULDER)
        ports = windows(a, b, i, cab)
        for j, port in enumerate(ports):
            twin = 0 < i < 4 and j == 1
            pocket = port[1] - port[0] < .33
            border = .012 if pocket else .028
            shape = shape.difference(opening(m, port, side, normal, rim="sash",
                                             border=border, reveal="sash"))
            if twin:
                a0, b0, lo, hi, _ = port
                x = (a0 + b0) / 2
                box(m["sash"], x - .010, x + .010, sign * (HALF_WIDTH - .039) - .015,
                    sign * (HALF_WIDTH - .039) + .015, lo + border - .006, hi - border + .006)
        if i == 0 and cab:
            crew = rounded(a + .215, a + .71, 1.145, 3.113, .048)
            panel(m["seal"], crew.difference(rounded(a + .224, a + .701, 1.154, 3.104, .043)),
                  lambda p: side(p, -.0014), normal)
            plane_y(m["chrome"], sign * (HALF_WIDTH + .004), a + .601, a + .652, 2.08, 2.11)
        for key, mapping, n in (("white", side, normal), ("liner", inside, inward)):
            panel(m[key], shape, mapping, n)
        for x in (a, b):
            box(m["seal"], x - .005, x + .005, sign * 1.41 - .023, sign * 1.41 + .023, SILL, 3.123)

        l, r = side_checks(cab, i)
        plane_y(m["sideChecks"], sign * (HALF_WIDTH + .0009), l, r, 1.309, 1.999,
                uv(("checks", cab, i)))

    for x in doors(cab):
        sliding_door(m, sign, x)

    start, end = (CAB_BLEND + .015 if cab else .115), LENGTH - .115
    plane_y(m["shoulder"], sign * (HALF_WIDTH + .0012), start, end, 3.191, 3.327,
            np.array(((0, 1), (1, 1), (1, 0), (0, 0))))


def sliding_door(m, sign, x):
    a, b = x - DOOR_HALF, x + DOOR_HALF
    side = side_map(sign, HALF_WIDTH - .013)
    inside = side_map(sign, 1.353)
    normal, inward = (0, sign, 0), (0, -sign, 0)
    slide = rounded(a + .012, b - .012, 1.119, 3.078, .078)
    sweep = rect(a, SILL, b, SHOULDER)
    panel(m["white"], sweep.difference(slide), side_map(sign, HALF_WIDTH), normal)
    panel(m["liner"], sweep.difference(slide), inside, inward)
    inner_edge = rounded(a + .028, b - .028, 1.137, 3.064, .065)
    panel(m["seal"], slide.difference(inner_edge), side, normal)
    leaf = inner_edge
    for x0, x1 in [(a + .151, x - .146), (x + .146, b - .151)]:
        port = (x0, x1, 2.075, 2.91, .082)
        aperture = opening(m, port, side, normal, rim="sash", border=.020, reveal="sash")
        panel(m["sash"], aperture.difference(rounded(x0 + .020, x1 - .020, 2.095, 2.89, .062)),
              lambda p: inside(p, .002), inward)
        leaf = leaf.difference(aperture)
    for key, proj, n in (("white", side, normal), ("liner", inside, inward)):
        panel(m[key], leaf, proj, n)
    plane_y(m["yellow"], sign * (HALF_WIDTH - .010), x - .024, x + .024, 1.149, 3.051)
    plane_y(m["yellow"], sign * 1.351, x - .020, x + .020, 1.152, 3.049, inward=True)
    plane_y(m["seal"], sign * (HALF_WIDTH - .009), x - .004, x + .004, 1.151, 3.053)
    box(m["steel"], a + .036, b - .036, sign * 1.411 - .039, sign * 1.411 + .039, 1.133, FLOOR)


def fittings(m, number, cab):
    for s in (-1, 1):
        side = s * (HALF_WIDTH + .0021)
        plane_y(m["decal"], side, LENGTH - .90, LENGTH - .39, 3.007, 3.143, uv(number + "Side"))
        x = doors(cab)[0] + DOOR_HALF + .09
        plane_y(m["decal"], side, x, x + .256, 1.266, 1.333, uv(number + "Side"))
        x = 10.0
        plane_y(m["mask"], side, x - .38, x + .38, 2.995, 3.129)
        plane_y(m["destination"], s * (HALF_WIDTH + .0036), x - .343, x + .343, 3.009, 3.115, uv("side"))
        x = 1.177 if cab else LENGTH - 2.335
        plane_y(m["decal"], side, x - .13, x + .13, 2.96, 3.164, uv("symbol"))


def car_end(m, x, s):
    outline2d = Polygon(outline())
    project = face_map(x, -s)
    hole = rounded(-.455, .455, FLOOR, 3.04, .072)
    panel(m["white"], outline2d.difference(hole), project, (s, 0, 0))
    trim = rounded(-.505, .505, FLOOR, 3.089, .093)
    panel(m["seal"], trim.difference(hole), lambda p: project(p, -.0028), (s, 0, 0))
    box(m["chrome"], x - .007, x + .007, -.44, .44, 1.14, 1.166)


def roof_skin(m, cab):
    profile = roof_profile()
    start = CAB_BLEND if cab else 0
    normals = unit(np.c_[np.zeros(len(profile)), np.gradient(profile[:, 1]), -np.gradient(profile[:, 0])])
    for key, indices in (("white", slice(0, 6)), ("roof", slice(5, -5)), ("white", slice(-6, None))):
        path = profile[indices]
        p = np.array([np.c_[np.full(len(path), x), path] for x in (start, LENGTH)])
        m[key].add(p, np.broadcast_to(normals[indices], p.shape), None, grid_idx(2, len(path)))


def air_conditioner(m, x, length):
    half = length / 2
    bottom = loop(x - half, x + half, -.864, .864, .35)
    lower = loop(x - half + .042, x + half - .042, -.827, .827, .343)
    upper = loop(x - half + .185, x + half - .185, -.683, .683, .27)
    top = loop(x - half + .262, x + half - .262, -.548, .548, .231)
    low_z, high_z = 3.696, 3.924
    rings = [np.c_[p, np.full(len(p), z)] for p, z in
             ((bottom, 3.59), (lower, low_z), (upper, high_z), (top, AC_TOP))]
    join(m["ac"], rings[0][::-1], rings[1][::-1])
    join(m["ac"], rings[2][::-1], rings[3][::-1])
    fill(m["ac"], rings[-1], (0, 0, 1))
    for i, (a, b) in enumerate(zip(lower, np.roll(lower, -1, axis=0))):
        if abs(a[1] - b[1]) > 1e-7:
            ix = (i + 1) % len(lower)
            a0, b0, c0, d0 = rings[1][ix], rings[1][i], rings[2][i], rings[2][ix]
            quad(m["ac"], [a0, b0, c0, d0], unit(np.cross(b0 - a0, d0 - a0)))
    for s in (-1, 1):
        slope = (.827 - .683) / (high_z - low_z)
        normal = unit(np.array((0, s, slope)))
        def project(p, depth=0):
            y = .827 - (p[:, 1] - low_z) * slope - depth
            return np.c_[p[:, 0], s * y, p[:, 1]]

        fa, fb = x - half + .385, x + half - .385
        flank = Polygon([(fa, low_z), (fb, low_z), (fb - .07, high_z), (fa + .07, high_z)])
        for mid in (x - length * .235, x + length * .235):
            a, b = mid - length * .125, mid + length * .125
            edge = loop(a, b, 3.735, 3.884, .023)
            grille = Polygon(edge)
            flank = flank.difference(grille)
            join(m["ac"], project(edge), project(edge, .024), normal)
            panel(m["grille"], grille, lambda p: project(p, .024), normal)
            for z in np.linspace(3.751, 3.862, 6):
                panel(m["steel"], rect(a + .024, z, b - .024, z + .008),
                      lambda p: project(p, .010), normal)
        panel(m["ac"], flank, project, normal)
    for mid in [x - length * .19, x + length * .19]:
        for delta in np.linspace(-.19, .19, 9):
            box(m["grille"], mid + delta, mid + delta + .012, -.35, .35, AC_TOP - .008, AC_TOP - .001)


def roof_equipment(m, pantograph):
    for x, length in ((8.62, 4.88), (15.32, 5.06)) if pantograph else ((5.52, 5.26), (14.15, 5.26)):
        air_conditioner(m, x, length)
