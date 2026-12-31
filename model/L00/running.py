"""Rubber-tyred running gear, bellows and the concrete Yamaguchi guideway."""

import numpy as np

from body import BODY, FLOOR, PITCH
from glb_util import box, cushion, cylinder, face, grid_idx, rounded, sweep


GUIDE_INNER = 1.449
BUS_HEIGHTS = (.118, .204, .290)


def wheel_profile(mesh, x, y, z, sign, section, segments=48):
    angles = np.linspace(0, 2*np.pi, segments+1)
    cosine, sine = np.cos(angles), np.sin(angles)
    depth, radii = np.array(section).T
    d_depth, d_radial = np.gradient(depth), np.gradient(radii)
    points = np.stack((x+radii[:, None]*cosine,
                       np.broadcast_to((y+sign*depth)[:, None], (len(depth), len(angles))),
                       z+radii[:, None]*sine), axis=-1)
    n = np.stack((d_depth[:, None]*cosine,
                  np.broadcast_to((-sign*d_radial)[:, None], points.shape[:2]),
                  d_depth[:, None]*sine), axis=-1)
    mesh.add(points, n, None, grid_idx(*points.shape[:2]))


def axle(m, x):
    z = .4725
    cylinder(m["frame"], (x, -.86, z), (x, .86, z), .09, 16)
    box(m["frame"], x-.36, x+.36, -.73, .73, .54, .78)
    for sign in (-1, 1):
        y = sign*.85
        tire = [(-.138, .286), (-.147, .348), (-.139, .407), (-.119, .449),
                (-.096, .470), (-.080, .4725)]
        for d in (-.057, -.019, .019, .057):
            tire.extend([(d-.005, .4725), (d-.003, .467), (d+.003, .467), (d+.005, .4725)])
        tire += [(-d, r) for d, r in tire[:6][::-1]]
        wheel_profile(m["rubber"], x, y, z, sign, tire)
        wheel_profile(m["hub"], x, y, z, sign, [(.088, .093), (.095, .197), (.110, .226),
                      (.130, .265), (.156, .282), (.155, .303), (.145, .312), (.131, .311)])
        cylinder(m["frame"], (x, y+sign*.079, z), (x, y+sign*.096, z), .218, 32)
        cylinder(m["hub"], (x, y+sign*.100, z), (x, y+sign*.151, z), .123, 28)
        cylinder(m["steel"], (x, y+sign*.151, z), (x, y+sign*.165, z), .088, 24)
        for angle in np.arange(10)*np.pi/5:
            u, v = x+.184*np.cos(angle), z+.184*np.sin(angle)
            cylinder(m["steel"], (u, y+sign*.095, v), (u, y+sign*.109, v), .024, 12)
            cylinder(m["hub"], (u, y+sign*.109, v), (u, y+sign*.130, v), .014, 6)
        cylinder(m["rubber"], (x, sign*.54, .773), (x, sign*.54, .949), .153, 22)
        for i in (-1, 1):
            u = x+i*.52
            box(m["frame"], u-.055, u+.055, *sorted((sign*.55, sign*1.16)), .498, .578)
            box(m["frame"], u-.118, u+.119, *sorted((sign*1.095, sign*1.364)), .455, .501)
            box(m["steel"], u-.072, u+.071, *sorted((sign*1.125, sign*1.345)), .501, .516)
            box(m["frame"], *sorted((x+i*.28, u)), *sorted((sign*.53, sign*.70)), .517, .634)
            cylinder(m["rubber"], (u, sign*1.31, .395), (u, sign*1.31, .467), GUIDE_INNER-1.31, 32)
            for za, zb in ((.397, .409), (.456, .473)):
                cylinder(m["steel"], (u, sign*1.31, za), (u, sign*1.31, zb), .101, 24)
            cylinder(m["hub"], (u, sign*1.31, .473), (u, sign*1.31, .520), .051, 16)
            for dx in (-.060, .060):
                cylinder(m["hub"], (u+dx, sign*1.197, .513), (u+dx, sign*1.197, .526), .011, 6)


def collector(m, x, sign):
    def y(a, b):
        return sorted((sign*a, sign*b))
    box(m["frame"], x-.114, x+.114, *y(1.029, 1.181), .136, .485)
    for z in BUS_HEIGHTS:
        cylinder(m["ceramic"], (x, sign*1.15, z), (x, sign*1.238, z), .030, 14)
        sweep(m["frame"], [(x, sign*1.235, z), (x-.095, sign*1.305, z),
                           (x-.088, sign*1.410, z)], .019)
        box(m["conductor"], x-.175, x-.001, *y(1.408, 1.444), z-.013, z+.013)


def equipment(m):
    x, z = 3.68, .675
    for sign in (-1, 1):
        s = sign
        cylinder(m["rubber_trim"], (x, s*.969, z), (x, s*.994, z), .217, 32)
        cylinder(m["hub"], (x, s*.994, z), (x, s*.998, z), .204, 32)
        cylinder(m["seam"], (x, s*.998, z), (x, s*1.009, z), .183, 32)
        for zz in z+np.arange(-.146, .147, .032):
            half = (.174**2-(zz-z)**2)**.5
            box(m["frame"], x-half, x+half, *sorted((s*1.010, s*1.023)), zz-.004, zz+.004)
        for a in np.arange(6)*np.pi/3:
            u, v = x+.199*np.cos(a), z+.199*np.sin(a)
            cylinder(m["hub"], (u, s*1.004, v), (u, s*1.016, v), .011, 8)


def running(m, lead, rear):
    box(m["frame"], .42 if lead else .06, BODY-.06, -1.06, 1.06, .937, 1.065)
    for x in (BODY/2-2.50, BODY/2+2.50):
        axle(m, x)
    collector(m, 1.92 if rear else 6.94, -1 if rear else 1)
    for x, width, h, material in [(2.64, .87, .42, "frame"), (3.72, .97, .48, "steel"),
                                  (4.87, .95, .39, "frame"), (5.57, .32, .39, "frame")]:
        box(m[material], x-width/2, x+width/2, -.97, .97, .95-h, .95)
        if material == "steel":
            continue
        for sign in (-1, 1):
            for k in range(7):
                y0, y1 = sorted((sign*.971, sign*.992))
                z0 = .895-h+k*.040+.076
                box(m["mask"], x-width*.32, x+width*.32, y0, y1, z0, z0+.014)
            cylinder(m["hub"], (x+width*.405, sign*.97, .86), (x+width*.405, sign*.985, .86), .012, 8)
            if x > 4:
                cushion(m["frame"], np.array([x, sign*.977, .622]), (width*.65, .053, .106), .019, steps=1)
    equipment(m)


def gangway(m):
    gap = PITCH-BODY
    def section(x, outside):
        a = .70 if outside else .589
        top = 2.963 if outside else 2.875
        low = 1.035 if outside else 1.096
        return np.c_[np.full(24, x), rounded(-a, a, low, top, .095)]
    rings = [section(x, i%2==0) for i, x in enumerate(np.linspace(0, gap, 11))]
    for a, b in zip(rings, rings[1:]):
        for i in range(len(a)):
            j = (i+1)%len(a)
            y, z = (a[i]+a[j])[1:]/2
            face(m["bellows"], [a[i], a[j], b[j], b[i]], (0, y, z-2))
    # An inner skin faces through the open passage.
    for a, b in zip(rings, rings[1:]):
        p = a.copy()
        q = b.copy()
        for ring in (p, q):
            ring[:, 1] *= .94
            ring[:, 2] = 2 + .93*(ring[:, 2]-2)
        for i in range(len(p)):
            j = (i+1)%len(p)
            pts = [p[i], p[j], q[j], q[i]]
            n = np.array([0, -(p[i, 1]+p[j, 1])/2, 2-(p[i, 2]+p[j, 2])/2])
            face(m["bellows"], pts, n)
    box(m["floor_edge"], 0, gap, -.57, .57, 1.052, FLOOR)
    box(m["frame"], 0, gap, -.19, .19, .65, .90)


def guideway(m, start, end):
    for x in np.arange(start, end, 2.42):
        x1 = min(x+2.42, end)
        box(m["trough"], x, x1, -1.67, 1.67, -.27, 0, textured=True)
        if x > start:
            box(m["joint"], x-.008, x+.008, -1.497, 1.497, -.005, .001)
        for y in (-.85, .85):
            face(m["wear"], [(x, y-.25, .0016), (x1, y-.25, .0016),
                            (x1, y+.25, .0016), (x, y+.25, .0016)],
                 (0, 0, 1), [(0, 0), (1, 0), (1, 1), (0, 1)])
    for sign in (-1, 1):
        y = lambda a, b: sorted((sign*a, sign*b))
        for x in np.arange(start, end, 2.42):
            box(m["concrete"], x, min(x+2.42, end), *y(1.50, 1.68), 0, .65, textured=True)
        box(m["steel"], start, end, *y(GUIDE_INNER, 1.496), .413, .466)
        box(m["frame"], start, end, *y(1.464, 1.48), .396, .481)
        for x in np.arange(start+.24, end-.15, .62):
            box(m["ceramic"], x-.052, x+.052, *y(1.447, 1.506), .338, .399)
            cylinder(m["steel"], (x, sign*1.449, .355), (x, sign*1.439, .355), .018, 10)
        if sign == 1:
            for z in BUS_HEIGHTS:
                box(m["conductor"], start, end, *y(1.443, 1.491), z-.012, z+.013)
                for x in np.arange(start+.40, end-.14, 1.28):
                    cylinder(m["ceramic"], (x, 1.497, z), (x, 1.459, z), .033, 16)
                    cylinder(m["ceramic"], (x, 1.486, z), (x, 1.475, z), .039, 16)
