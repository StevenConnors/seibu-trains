"""Passenger shells and the end cars' raked white cab fronts."""

import numpy as np

from glb_util import box, bridge, cushion, cylinder, face, fan, grid_idx, rounded, sweep
from style import decal


WIDTH = 1.21
BODY = 8.10
PITCH = 8.50
FLOOR = 1.10
TOP = 3.34
SHOULDER = 3.14
DOOR = (3.35, 4.75)


def side(sign, d=0):
    return lambda x, z: (x, sign * (WIDTH + d), z)


def quad(mesh, surf, a, b, lo, hi, normal, grain=False):
    if b > a and hi > lo:
        face(mesh, [surf(a, hi), surf(b, hi), surf(b, lo), surf(a, lo)], normal,
             [(0, 1-hi/TOP), (1, 1-hi/TOP), (1, 1-lo/TOP), (0, 1-lo/TOP)] if grain else None)


def perimeter(left, right, low, high, steps=6):
    return np.repeat([(right, high), (left, high), (left, low), (right, low)], steps, axis=0)


def opening(m, sign, x0, x1, z0, z1, radius, cell, material, surface=None, transom=False):
    n = (0, sign, 0)
    surface = surface or side(sign)
    a, b, lo, hi = cell
    boundary = perimeter(a, b, lo, hi)
    trim = rounded(x0, x1, z0, z1, radius)
    light = rounded(x0+.030, x1-.030, z0+.030, z1-.030, radius-.021)
    outside = np.array([surface(*p) for p in boundary])
    rim = np.array([surface(*p) for p in trim])
    inner = np.array([surface(*p) for p in light]) - np.array(n) * .014
    def grain(p):
        return np.c_[(p[:, 0]-a)/(b-a), 1-p[:, 2]/TOP]
    bridge(m[material], outside, rim, n, grain if material == "aluminum" else None)
    bridge(m["rubber_trim"], rim, inner, n)
    fan(m["window"], inner, n)
    for xx, zz in zip(light, np.roll(light, -1, axis=0)):
        points = np.array([surface(*xx), surface(*zz)])
        face(m["rubber_trim"], [points[0] - np.array(n)*.063, points[1] - np.array(n)*.063,
                             points[1] - np.array(n)*.014, points[0] - np.array(n)*.014], n)
    if transom:
        height = z0 + .68*(z1-z0)
        box(m["rubber_trim"], x0+.024, x1-.024,
            *sorted((sign*1.176, sign*1.208)), height-.015, height+.018)
        quad(m["steel"], side(sign, -.001), x0+.047, x1-.047, height+.010, height+.016, n)
        quad(m["steel"], side(sign, -.035), (x0+x1)*.5-.095, (x0+x1)*.5+.095,
             height+.020, height+.033, (0, -sign, 0))


def passenger_door(m, s):
    a, b = DOOR
    normal = (0, s, 0)
    for left, right in [(a-.020, a), ((a+b)/2-.007, (a+b)/2+.007), (b, b+.020)]:
        quad(m["rubber_trim"], side(s, .013 if a < left < b else .001), left, right, FLOOR-.015, 2.95, normal)
    for left, right in [(a, (a+b)/2-.007), ((a+b)/2+.007, b)]:
        opening(m, s, left+.108, right-.108, 1.32, 2.792, .108,
                (left, right, FLOOR, 2.95), "white", side(s, .012))
    quad(m["steel"], side(s, .018), a-.036, b+.036, 2.957, 2.996, normal)
    quad(m["hub"], side(s, .012), a-.033, b+.033, 1.079, 1.104, normal)


def walls(m, number, lead):
    a, b = DOOR
    for sign in (-1, 1):
        n = (0, sign, 0)
        surf = side(sign)
        if lead:
            quad(m["white"], surf, .42, .54, FLOOR, SHOULDER, n)
            inner = (.552, 1.288, 1.181, 2.995)
            opening(m, sign, .65, 1.17, 2.10, 2.87, .054, inner, "cream", side(sign, -.010))
            bridge(m["rubber_trim"], [surf(*p) for p in perimeter(.54, 1.30, 1.17, 3.005, 1)],
                   [side(sign, -.010)(*p) for p in perimeter(*inner, 1)], n)
            quad(m["white"], surf, .54, 1.30, 3.005, SHOULDER, n)
            quad(m["white"], surf, .54, 1.30, FLOOR, 1.17, n)
            quad(m["aluminum"], surf, 1.30, a, FLOOR, SHOULDER, n, grain=True)
            decal(m["leo"], side(sign, .008), 1.52, a+.006, 1.12, 2.96, n, flip=sign==1)
            x0 = 1.48 if sign < 0 else 2.69
            decal(m["destination"], side(sign, .012), x0, x0+.53, 2.77, 2.93, n, flip=sign==1)
            cylinder(m["steel"], (1.19, sign*1.209, 1.87), (1.19, sign*1.227, 1.87), .015, 10)
            sweep(m["hub"], [(1.19, sign*1.223, 1.87), (1.157, sign*1.231, 1.875),
                              (1.115, sign*1.228, 1.875)], .008)
            decal(m["crew"], side(sign, -.008), 1.183, 1.265, 2.891, 2.973, n, flip=sign==1)
            sweep(m["white"], [(.158, sign*1.151, 2.864), (.138, sign*1.215, 2.865),
                               (.118, sign*1.235, 2.91)], .016)
            cushion(m["white"], np.array([.113, sign*1.223, 2.953]), (.070, .079, .107), .019, steps=1)
            cushion(m["mask"], np.array([.099, sign*1.259, 2.951]), (.036, .012, .057), .005, steps=1)
        else:
            opening(m, sign, .58, 2.82, 1.99, 2.87, .108,
                    (0., a, FLOOR, SHOULDER), "aluminum", transom=True)
        passenger_door(m, sign)
        opening(m, sign, 5.23, 7.33, 1.99, 2.87, .108,
                (b, BODY, FLOOR, SHOULDER), "aluminum", transom=True)
        quad(m["aluminum"], surf, a, b, 2.995, SHOULDER, n, grain=True)
        for z in (1.56, 1.60, 1.64, 1.68):
            quad(m["navy"], side(sign, .004), 1.31 if lead else .03, a-.025, z, z+.012, n)
            quad(m["navy"], side(sign, .004), b+.026, BODY-.018, z, z+.012, n)
        quad(m["white"] if lead else m["aluminum"], side(sign, .005), .41 if lead else 0,
             BODY, FLOOR-.033, FLOOR+.032, n, grain=not lead)
        quad(m["navy"], side(sign, .004), .50 if lead else .01, BODY-.011, 3.00, 3.128, n)
        decal(m["cantrail_mark"], side(sign, .009), 3.58, 4.53, 3.018, 3.109, n, flip=sign==1)
        if not lead:
            x = 1.60 if sign < 0 else 6.70
            decal(m["lions_script"], side(sign, .006), x-.65, x+.65, 1.22, 1.86, n, flip=sign==1)
        decal(m["seibu_mark"], side(sign, .006), 7.43, 8.00, 1.29, 1.43, n, flip=sign==1)
        decal(m[f"number{number}"], side(sign, .007), 7.52, 7.90, 1.79, 1.94, n, flip=sign==1)
        for x0, x1 in ((.49 if lead else .05, a-.024), (b+.024, BODY-.05)):
            quad(m["interior"], side(sign, -.063), x0, x1, 1.12, 1.99, (0, -sign, 0))
            quad(m["interior"], side(sign, -.063), x0, x1, 2.90 if lead else 2.87, 3.04, (0, -sign, 0))
        for x0, x1 in ((.50, .62), (1.33, a-.08), (a-.08, a-.024), (b+.024, 5.20), (7.35, 8.04)):
            if x0 == 1.33 and not lead:
                x0 = 2.85
            quad(m["interior"], side(sign, -.063), x0, x1, 1.99, 2.90, (0, -sign, 0))


ROOF_PROFILE = [(WIDTH*np.sin(t), SHOULDER+(TOP-SHOULDER)*np.cos(t)**.55)
                for t in np.linspace(-np.pi/2, np.pi/2, 41)]
ROOF_PROFILE[0], ROOF_PROFILE[-1] = (-WIDTH, SHOULDER), (WIDTH, SHOULDER)


def roof(m, lead):
    profile = np.array(ROOF_PROFILE)
    tangent = np.gradient(profile, axis=0)
    normals = np.c_[np.zeros(len(profile)), -tangent[:, 1], tangent[:, 0]]
    normals[0], normals[-1] = (0, -1, 0), (0, 1, 0)
    front = np.array([nose_point(y, z) if lead else (0, y, z) for y, z in profile])
    end = np.c_[np.full(len(profile), BODY), profile]
    m["white"].add([front, end], [normals, normals], None, grid_idx(2, len(profile)))
    for y in (-.75, .75):
        box(m["ceiling"], .75 if lead else .06, BODY-.07, y-.18, y+.18, 2.946, 2.99)
    box(m["ceiling"], .73 if lead else .04, BODY-.04, -.51, .51, 2.972, 3.045)


def nose_point(y, z, offset=0):
    return (.013 + .13*(abs(y)/WIDTH)**4 + .135*((z-2.12)/1.23)**2 + offset, y, z)


def end_wall(m, x, sign):
    def panel(y0, y1, z0, z1, key):
        quad(m[key], lambda y, z: (x, y, z), y0, y1, z0, z1, (sign, 0, 0))
    panel(-WIDTH, -.60, FLOOR, SHOULDER, "white")
    panel(.60, WIDTH, FLOOR, SHOULDER, "white")
    panel(-.60, .60, 2.91, SHOULDER, "white")
    panel(-WIDTH, WIDTH, 1.01, FLOOR, "frame")
    fan(m["white"], [(x, y, z) for y, z in ROOF_PROFILE], (sign, 0, 0))
