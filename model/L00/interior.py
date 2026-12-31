"""L00 saloon, cab and doorway fittings."""

import numpy as np

from body import BODY, DOOR, FLOOR, quad
from glb_util import box, cushion, cylinder, face, fan, sweep
from style import decal


def cab_interior(m):
    x = 1.405
    wall = lambda y, z: (x, y, z)
    for y0, y1 in ((-1.14, -.92), (-.28, -.17), (.46, .57), (.97, 1.14)):
        quad(m["mask"], wall, y0, y1, FLOOR, 2.955, (1, 0, 0))
    for z0, z1 in ((FLOOR, 1.97), (2.74, 2.955)):
        quad(m["mask"], wall, -1.14, 1.14, z0, z1, (1, 0, 0))
    for lo, hi in ((-.92, -.28), (-.17, .46), (.57, .97)):
        quad(m["window"], wall, lo, hi, 1.97, 2.74, (1, 0, 0))
    decal(m["display"], lambda y, z: (x+.002, y, z), -.15, .44, 2.797, 2.909, (1, 0, 0))
    box(m["frame"], .28, .78, -.91, -.115, 1.20, 1.92)
    box(m["mask"], .24, .63, -.93, -.10, 1.88, 2.105)
    for y0, y1 in ((-.875, -.555), (-.480, -.16)):
        decal(m["display"], lambda y, z: (.633, y, z), y0, y1, 1.926, 2.076, (1, 0, 0))
    for y in (-.80, -.71, -.42, -.24):
        cylinder(m["steel"], (.72, y, 1.92), (.72, y, 1.94), .019, 10)
    sweep(m["mask"], [(.695, -.52, 1.92), (.72, -.52, 1.99), (.745, -.52, 2.0)], .020)

    kids_seat(m)
    wheelchair_space(m)


def kids_seat(m):
    for y in (.536, 1.059):
        cushion(m["cream"], np.array([1.82, y, 1.407]), (.477, .083, .120), .034)
        cushion(m["cream"], np.array([2.031, y, 1.681]), (.108, .089, .621), .041, rake=.18)
        cushion(m["frame"], np.array([1.955, y, 1.27]), (.132, .092, .32), .035)
    cushion(m["cream"], np.array([1.812, .798, 1.466]), (.519, .588, .102), .040)
    cushion(m["cream"], np.array([2.007, .797, 1.730]), (.097, .578, .49), .041, rake=.20)
    for y in (.666, .933):
        cushion(m["seat_blue"], np.array([1.802, y, 1.53]), (.468, .261, .111), .044)
        cushion(m["seat_light"], np.array([1.937, y, 1.766]), (.083, .259, .449), .036, rake=.20)
    sweep(m["steel"], [(1.535, .479, 1.17), (1.546, .479, 1.52), (1.591, .479, 1.675),
                       (1.745, .479, 1.770), (1.94, .479, 1.779)], .016)
    cylinder(m["extinguisher"], (1.629, .673, 1.305), (1.959, .673, 1.305), .064, 24)
    cylinder(m["steel"], (1.603, .673, 1.305), (1.632, .673, 1.305), .026, 16)
    sweep(m["seam"], [(1.618, .673, 1.328), (1.589, .718, 1.355),
                      (1.662, .742, 1.357), (1.733, .725, 1.352)], .010)


def wheelchair_space(m):
    box(m["mat"], 1.49, 3.29, -1.136, -.53, FLOOR+.006, FLOOR+.011)
    decal(m["accessibility"], lambda u, v: (v, u, FLOOR+.012),
          -1.019, -.684, 1.712, 2.180, (0, 0, 1))
    cushion(m["ceiling"], np.array([2.29, -1.078, 1.35]), (1.55, .14, .399), .035)
    for z in np.linspace(1.23, 1.49, 8):
        box(m["steel"], 1.612, 2.902, -1.005, -1.00, z, z+.010)
    for z in (1.615, 1.824):
        sweep(m["steel"], [(1.56, -1.145, z), (1.60, -1.06, z), (1.68, -.989, z),
                           (2.87, -.989, z), (2.95, -1.052, z), (2.99, -1.145, z)], .018)


def bench(m, sign, left, count, priority_end=None):
    step = .454
    right = left + step*count
    box(m["frame"], left+.02, right-.02, *sorted([sign*.72, sign*1.13]), 1.197, 1.443)
    for i in range(count):
        x = left + step*(i+.5)
        cushion(m["seat"], np.array([x, sign*.865, 1.481]), (.446, .491, .146), .067)
        cushion(m["seat"], np.array([x, sign*1.072, 1.753]), (.445, .170, .521), .076)
        priority = priority_end == "left" and i < 2 or priority_end == "right" and i >= count-2
        key = "priority" if priority else "seat_blue"
        cushion(m[key], np.array([x, sign*.994, 1.756]), (.258, .068, .486), .031)
        decal(m["priority_mark" if priority else "seat_mark"], lambda u, z: (u, sign*.958, z),
              x-.098, x+.098, 1.790, 1.928, (0, -sign, 0), flip=sign==-1)
    for x in (left-.023, right+.023):
        outer = [(x, sign*y, z) for y, z in [
            (.64, 1.155), (.61, 1.45), (.695, 1.715), (.88, 1.924), (1.11, 2.027)]]
        inner = [(x, sign*y, z) for y, z in [
            (.70, 1.156), (.675, 1.45), (.751, 1.691), (.915, 1.873), (1.11, 1.960)]]
        sweep(m["steel"], outer, .018)
        sweep(m["steel"], inner, .013)
        points = [(x, sign*y, z) for y, z in [
            (.699, 1.268), (.698, 1.450), (.765, 1.681), (.927, 1.852), (1.111, 1.944), (1.111, 1.268)]]
        fan(m["acrylic"], points, (1, 0, 0))
        decal(m["acrylic_mark"], lambda y, z: (x+.002, y, z), *sorted((sign*.8, sign*1.083)),
              1.598, 1.655, (1, 0, 0))


def floor(m, lead):
    x = .31 if lead else 0
    box(m["floor_edge"], x, BODY, -1.205, 1.205, 1.02, FLOOR)
    for start, end in zip((x+.03, 2.63, 5.26), (2.63, 5.26, BODY-.03)):
        box(m["floor"], start, end, -.63, .63, FLOOR, FLOOR+.004, textured=True)
    phi = np.linspace(0, 2*np.pi, 9, endpoint=False)
    for x in np.arange(1.57 if lead else .16, BODY-.10, .108):
        for y in (-.163, -.055, .055, .163):
            radius = .029 + .008*(abs(y)<.10) + .0015*np.sin(2*np.pi*x/3)
            points = np.c_[x+radius*np.cos(phi), y+radius*np.sin(phi), np.full_like(phi, FLOOR+.0048)]
            fan(m["dots"], points, (0, 0, 1))
    decal(m["priority_floor"], lambda u, v: (u, v, FLOOR+.006),
          5.05, 5.92, .295, .519, (0, 0, 1))


def ceiling(m, lead):
    start = 1.54 if lead else .19
    for x in (3.21, 4.89):
        cross = [(x, -.733, FLOOR+.018), (x, -.733, 2.614), (x, -.72, 2.725),
                 (x, -.678, 2.806), (x, -.61, 2.87), (x, -.526, 2.897),
                 (x, .526, 2.897), (x, .61, 2.87), (x, .678, 2.806),
                 (x, .72, 2.725), (x, .733, 2.614), (x, .733, FLOOR+.018)]
        sweep(m["steel"], cross, .019)
    for sign in (-1, 1):
        box(m["cove"], start, BODY-.16, *sorted((sign*.521, sign*.568)), 2.959, 2.972)
        y = sign*.74
        sweep(m["steel"], [(start, sign*.85, 2.959), (start+.09, y, 2.829),
                           (BODY-.22, y, 2.829), (BODY-.15, sign*.85, 2.959)], .016)
        for x in np.arange(start+.18, BODY-.23, .42):
            priority = 4.86 < x < 5.94 and sign == 1
            cylinder(m["priority" if priority else "rubber_trim"], (x, y, 2.666), (x, y, 2.828), .012, 8)
            sweep(m["priority" if priority else "navy"], [(x, y, 2.677), (x-.072, y, 2.553),
                   (x-.055, y, 2.531), (x+.055, y, 2.531), (x+.072, y, 2.553), (x, y, 2.677)], .011, 8)
        a, b = DOOR
        y = sign*1.146
        q = lambda x, z: (x, y, z)
        quad(m["ceiling"], q, a-.03, b+.03, 2.806, 2.97, (0, -sign, 0))
        decal(m["display"], lambda x, z: (x, y-sign*.002, z), a+.22, a+.67, 2.822, 2.958,
              (0, -sign, 0), flip=sign==-1)
        box(m["priority"], a+.008, b-.008, *sorted((sign*.99, sign*1.13)), FLOOR, FLOOR+.007)


def saloon(m, lead):
    floor(m, lead)
    ceiling(m, lead)
    if lead:
        cab_interior(m)
    else:
        for sign in (-1, 1):
            bench(m, sign, .78, 5)
    for sign in (-1, 1):
        bench(m, sign, 5.048, 5, "left" if sign == 1 else None)
