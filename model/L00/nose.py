"""L00 cab fascia, skirt and close-coupling assembly."""

import numpy as np

from body import ROOF_PROFILE, WIDTH, nose_point
from glb_util import box, bridge, cushion, cylinder, face, fan, rounded, sweep
from style import decal


FACE = (-1, 0, 0)


def fillet(outline, fraction=.24, steps=6):
    p = np.array(outline)
    curve = []
    for a, b, c in zip(np.roll(p, 1, axis=0), p, np.roll(p, -1, axis=0)):
        left, right = b+fraction*(a-b), b+fraction*(c-b)
        curve.extend((1-t)**2*left + 2*t*(1-t)*b + t*t*right for t in np.linspace(0, 1, steps))
    return np.array(curve)


def loop_x(loop, surface, offset=0):
    return np.array([surface(y, z, offset) for y, z in loop])


def recess(mesh, boundary, hole, surface):
    center = np.mean(hole, axis=0)
    rays = np.concatenate([boundary, hole])-center
    rays = np.unique(np.round(np.arctan2(rays[:, 1], rays[:, 0]), 10))

    def sample(loop):
        a = loop-center
        b = np.roll(loop, -1, axis=0)-loop
        points = []
        for direction in np.c_[np.cos(rays), np.sin(rays)]:
            cross = direction[0]*b[:, 1]-direction[1]*b[:, 0]
            eligible = abs(cross) > 1e-10
            t = (a[eligible, 0]*b[eligible, 1]-a[eligible, 1]*b[eligible, 0])/cross[eligible]
            u = (a[eligible, 0]*direction[1]-a[eligible, 1]*direction[0])/cross[eligible]
            points.append(center+direction*min(t[(t>0) & (u>=-1e-8) & (u<=1+1e-8)]))
        return loop_x(points, surface)

    bridge(mesh, sample(boundary), sample(hole), FACE)


def glass_and_mask(m, crown, lower):
    def fascia(key, points, d=.011):
        fan(m[key], loop_x(points, nose_point, d), FACE)

    fascia("mask", list(crown) + [(-1.008, 3.056), (1.008, 3.056)])
    fascia("mask", [(-1.008, 2.105), (1.008, 2.105), *lower[::-1]])
    for s in (-1, 1):
        a, b = sorted((s*.012, s*.986))
        rim = rounded(a, b, 2.105, 3.065, .027)
        glass = rounded(a+.011, b-.011, 2.116, 3.054, .023)
        left, right = sorted((s*.004, s*1.008))
        cell = np.repeat([(right, 3.067), (left, 3.067), (left, 2.104), (right, 2.104)], 6, axis=0)
        bridge(m["mask"], loop_x(cell, nose_point, .011), loop_x(rim, nose_point, .011), FACE)
        bridge(m["rubber_trim"], loop_x(rim, nose_point, .011), loop_x(glass, nose_point, .029), FACE)
        fascia("windscreen", glass, .029)
    path = [(max(.006, nose_point(0, z)[0]-.002), 0, z) for z in np.linspace(1.196, 3.245, 35)]
    sweep(m["seam"], path, .0042, 8)


def headlights(m, sign, number, cheek):
    def point(y, z, delta=0):
        return nose_point(y, z, delta)

    s = sign
    outline = np.array([(s*y, z) for y, z in [
        (.784, 1.172), (1.134, 1.165), (1.186, 1.219), (1.178, 1.513),
        (1.137, 1.661), (1.110, 1.667), (1.057, 1.579), (.959, 1.392)]])
    rim = fillet(outline)
    inner = rim.mean(0)+.932*(rim-rim.mean(0))
    recess(m["white"], cheek, rim, point)
    bridge(m["steel"], loop_x(rim, point), loop_x(inner, point, .014), FACE)
    fan(m["mask"], loop_x(inner, point, .016), FACE)
    y, z = s*1.036, 1.314
    x = point(y, z)[0]
    cylinder(m["rubber_trim"], (x+.001, y, z), (x+.036, y, z), .101, 36)
    for radius, near in ((.089, .000), (.078, -.003), (.067, -.006)):
        cylinder(m["hub"], (x+near, y, z), (x+near+.006, y, z), radius, 32)
    cylinder(m["mask"], (x-.008, y, z), (x-.003, y, z), .056, 28)
    lens = "head_unlit" if number == 4 else ("head_left" if s == 1 else "head_right")
    for angle in np.arange(6)*np.pi/3:
        u, v = y+.027*np.cos(angle), z+.027*np.sin(angle)
        cylinder(m[lens], (x-.014, u, v), (x-.008, u, v), .011, 14)
    cylinder(m[lens], (x-.014, y, z), (x-.008, y, z), .014, 16)
    fan(m["lamp_glass"], loop_x(inner, point, -.022), FACE)


def skirt(m, s, number):
    wing = fillet([(s*y, z) for y, z in [
        (.482, .393), (.782, .396), (.901, .431), (1.005, .524), (1.067, .703),
        (1.106, 1.099), (.797, 1.100), (.733, 1.070), (.677, .995), (.659, .951),
        (.674, .914), (.655, .874), (.605, .861), (.551, .875), (.500, .816)]], .20)

    def panel_point(y, z, d=0):
        return (.114 + .025*((abs(y)-.77)/.33)**2 + d, y, z)

    a, b = sorted((s*.756, s*1.042))
    panel = rounded(a, b, .674, 1.045, .019)
    inset = rounded(a+.007, b-.007, .681, 1.038, .015)
    recess(m["white"], wing, panel, panel_point)
    bridge(m["rubber_trim"], loop_x(panel, panel_point), loop_x(inset, panel_point, .013), FACE)
    fan(m["cream"], loop_x(inset, panel_point, .011), FACE)
    front = loop_x(wing, panel_point)
    back = front.copy()
    back[:, 0] += .26
    fan(m["white"], back, (1, 0, 0))
    for i, j in zip(range(len(wing)), np.roll(np.arange(len(wing)), -1)):
        dy, dz = wing[j]-wing[i]
        face(m["white"], [front[i], front[j], back[j], back[i]], (0, s*dz, -s*dy))
    for latch_z in (.704, 1.016):
        for y in (a+.050, b-.050):
            x = panel_point(y, latch_z, .010)[0]
            box(m["steel"], x-.007, x+.002, y-.018, y+.018, latch_z-.006, latch_z+.007)
    if s < 0:
        decal(m[f"number{number}"], lambda y, z: panel_point(y, z, .004),
              a+.036, b-.036, .823, .954, FACE, flip=True)
    y = s*.594
    cylinder(m["rubber_trim"], (.111, y, .932), (.206, y, .932), .075, 26)
    lens = ("tail_left" if s == 1 else "tail_right") if number == 4 else "light_off"
    cylinder(m[lens], (.106, y, .932), (.111, y, .932), .052, 26)
    for off_y in (-.022, 0, .022):
        for off_z in (-.022, 0, .022):
            cylinder(m[lens], (.103, y+off_y, .932+off_z), (.106, y+off_y, .932+off_z), .0065, 10)


def coupler(m):
    box(m["mask"], .36, .65, -.56, .56, .44, 1.105)
    cushion(m["frame"], np.array([.259, 0, .585]), (.12, 1.11, .105), .021, steps=2)
    for z in (.553, .585, .617):
        box(m["mask"], .193, .204, -.543, .543, z-.005, z+.005)
    for y in (-.438, .438):
        box(m["frame"], .204, .485, y-.087, y+.087, .625, .897)
        for z in (.676, .851):
            cylinder(m["hub"], (.198, y, z), (.214, y, z), .014, 8)
    cushion(m["frame"], np.array([.233, 0, .806]), (.385, .325, .186), .040)
    for y in (-.128, .128):
        sweep(m["steel"], [(.083, y*.70, .766), (.207, y, .718), (.33, y*1.08, .765)], .018)
    for k in range(12):
        x = .139+.015*k
        cylinder(m["steel"], (x, -.157, .818), (x+.005, -.157, .818), .027, 12)
    mouth = rounded(-.095, .095, .735, .882, .023)
    port = rounded(-.047, .047, .773, .848, .017)
    outer = loop_x(mouth, lambda y, z, d: (.001, y, z))
    inner = loop_x(port, lambda y, z, d: (.010, y, z))
    bridge(m["steel"], outer, inner, FACE)
    fan(m["mask"], inner, FACE)
    for y in (-.074, .074):
        cylinder(m["hub"], (0, y, .856), (.003, y, .856), .010, 10)


def cab(m, number):
    p = np.array(ROOF_PROFILE[::-1])
    t = np.linspace(0, np.pi, len(p))
    yy = 1.008*np.cos(t)
    zz = 3.065 + .180*np.sqrt(np.clip(1-(abs(yy)/1.008)**10, 0, 1))
    crown = np.c_[yy, zz]
    upper = [(-WIDTH, 1.86), (-WIDTH, 1.13), (-.72, 1.13), (0., 1.13),
             (.72, 1.13), (WIDTH, 1.13), (WIDTH, 1.86)]
    lower = [(-1.008, 1.833), (-.885, 1.579), (-.674, 1.214), (0., 1.188),
             (.674, 1.214), (.885, 1.579), (1.008, 1.833)]
    shell = np.vstack([p, upper])
    mask = np.vstack([crown, lower])
    lip = mask.copy()
    lip[:, 0] *= 1.018
    lip[:, 1] = 2.22+(lip[:, 1]-2.22)*1.014
    shell_xyz, lip_xyz, mask_xyz = (loop_x(part, nose_point, offset)
                                     for part, offset in ((shell, 0), (lip, 0), (mask, .011)))
    k = len(p)
    for i in range(len(shell)):
        j = (i+1)%len(shell)
        if i not in (k, k+1, k+4, k+5):
            face(m["white"], [shell_xyz[i], shell_xyz[j], lip_xyz[j], lip_xyz[i]], FACE)
    bridge(m["seam"], lip_xyz, mask_xyz, FACE)
    glass_and_mask(m, crown, lower)
    for s, indices in ((-1, [k, k+1, k+2]), (1, [k+4, k+5, k+6])):
        cheek = np.vstack([shell[indices], lip[indices[::-1]]])
        headlights(m, s, number, cheek)
        skirt(m, s, number)
        z_values = (1.13, 1.86, 2.21, 2.54, 2.84, 3.14)
        points = [nose_point(s*WIDTH, z) for z in z_values]
        for v, w in zip(points, points[1:]):
            face(m["white"], [v, (.425, v[1], v[2]), (.425, w[1], w[2]), w], (0, s, 0))

    decal(m["nasal_mark"], lambda y, z: nose_point(y, z, .003), -.86, -.12, 1.553, 1.779, FACE, flip=True)
    decal(m["destination"], lambda y, z: (.13, y, z), -.895, -.352, 2.845, 3.009, FACE, flip=True)
    def wiper(y, z, d):
        return (max(nose_point(y, z, d)[0], .015), y, z)
    pivot = wiper(-.549, 2.000, -.013)
    cylinder(m["seam"], (pivot[0]-.009, *pivot[1:]), (pivot[0]+.032, *pivot[1:]), .026, 20)
    sweep(m["seam"], [pivot, wiper(-.439, 2.146, -.013), wiper(-.308, 2.373, -.009)], .011)
    blade = [wiper(-.408, 2.151, -.006), wiper(-.303, 2.375, -.008), wiper(-.186, 2.610, -.009)]
    sweep(m["rubber_trim"], blade, .0075)
    box(m["white"], .17, .425, -WIDTH, WIDTH, 1.074, 1.13)
    coupler(m)
