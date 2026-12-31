"""Tamako Line passenger fittings."""

import numpy as np
from shapely import Polygon, constrained_delaunay_triangles, get_coordinates

from build_laview import box, cylinder, grid_idx
from coach import DOOR, PITCH, stations
from geometry import plane_y, quad
from paint import uv
from surfaces import cushion, sweep, unit, xyz


def bench(m, s, a, b):
    length = b - a
    box(m["equipment"], a + 0.018, b - 0.018, *sorted((s * 0.85, s * 1.275)), 1.197, 1.51)
    count = 7 if length > 2 else max(2, round(length / 0.44))
    t = np.linspace(0, count, 8 * count + 1)
    x = a + length * t / count
    dip = np.sin(np.pi * t) ** 2
    profile = ((0.811, 1.502, 0), (0.757, 1.533, 0), (0.748, 1.59, 0.005),
               (0.784, 1.629, 0.012), (0.838, 1.642, 0.021), (0.984, 1.628, 0.024),
               (1.092, 1.605, 0.014), (1.116, 1.678, 0.008), (1.116, 1.755, 0.004),
               (1.136, 1.865, 0.013), (1.157, 1.977, 0.016), (1.184, 2.043, 0.008),
               (1.227, 2.051, 0.004), (1.261, 2.021, 0), (1.272, 1.937, 0))
    p = np.stack([xyz(x, s * (y + (f * dip if z > 1.65 else 0)), z - f * dip) for y, z, f in profile])
    n = unit(-s * np.cross(np.gradient(p, axis=0), np.gradient(p, axis=1)))
    m["seat"].add(p, n, None, grid_idx(*p.shape[:2]))
    for i, sign in ((0, -1), (-1, 1)):
        edge = np.r_[p[:, i], xyz(p[0, i, 0], s * 1.269, 1.497)[None]]
        triangles = constrained_delaunay_triangles(Polygon(edge[:, 1:]))
        yz = get_coordinates(triangles).reshape(-1, 4, 2)[:, :3].reshape(-1, 2)
        m["seat"].add(xyz(edge[0, 0], *yz.T), np.tile((sign, 0, 0), (len(yz), 1)), None,
                      np.arange(len(yz)).reshape(-1, 3))
    box(m["kickplate"], a + 0.022, b - 0.022, *sorted((s * 0.827, s * 0.858)), 1.207, 1.485)
    for edge in (a - 0.026, b + 0.026):
        cushion(m["kickplate"], (edge, s * 0.968, 1.352), (0.048, 0.41, 0.256), 0.021, steps=2)
        for h in (1.71, 1.935):
            sweep(m["chrome"], [(edge, s * 1.257, h), (edge, s * 0.88, h),
                                (edge, s * 0.813, h - 0.035), (edge, s * 0.794, h - 0.09),
                                (edge, s * 0.794, 1.33)], 0.015, 10)
        sweep(m["chrome"], [(edge, s * 0.813, 1.875), (edge, s * 0.813, 2.79),
                            (edge, s * 0.87, 2.894), (edge, s * 0.975, 2.935)], 0.016, 10)
    if length > 2:
        divider = a + length * (3 if s < 0 else 4) / 7
        sweep(m["chrome"], [(divider, s * 0.75, 1.613), (divider, s * 0.744, 2.81),
                            (divider, s * 0.781, 2.916), (divider, s * 0.88, 2.937)], 0.016, 10)
        for x in np.linspace(a + 0.032, b - 0.032, 16):
            cylinder(m["steel"], (x, s * 0.883, 2.938), (x, s * 1.249, 2.938), 0.006, 5, False)
        for y in np.linspace(0.881, 1.25, 5):
            cylinder(m["chrome"], (a - 0.026, s * y, 2.937), (b + 0.026, s * y, 2.937), 0.009, 6, False)
    else:
        cylinder(m["chrome"], (a - 0.026, s * 0.975, 2.935), (b + 0.026, s * 0.975, 2.935), 0.013, 8)
        for x in (a - 0.026, b + 0.026):
            cylinder(m["chrome"], (x, s * 0.975, 2.935), (x, s * 1.277, 3.17), 0.012, 8)


def hatch(m, x):
    box(m["stainless"], x - 0.276, x + 0.276, -0.233, 0.233, 1.178, 1.185)
    box(m["floor"], x - 0.252, x + 0.252, -0.209, 0.209, 1.183, 1.189)
    for a in (x - 0.161, x + 0.161):
        box(m["stainless"], a - 0.045, a + 0.045, -0.035, 0.035, 1.185, 1.19)
        box(m["cabTrim"], a - 0.034, a + 0.034, -0.026, 0.026, 1.19, 1.191)


def hanging_ad(m, x):
    box(m["stainless"], x - 0.018, x + 0.018, -0.451, 0.451, 2.949, 3.185)
    for s in (-1, 1):
        p = [(x + s * 0.019, y, z) for y, z in
             ((-0.42, 2.972), (0.42, 2.972), (0.42, 3.157), (-0.42, 3.157))]
        quad(m["decal"], p, (s, 0, 0), uv("ad1") if s > 0 else uv("ad1")[[1, 0, 3, 2]])
        cylinder(m["chrome"], (x, s * 0.41, 3.17), (x, s * 0.41, 3.243), 0.01, 6)


def interior(m, lead, length):
    first = 1.36 if lead else 0.032
    doors = stations(lead)
    box(m["linen"], 0.2 if lead else 0, length, -1.288, 1.288, 3.246, 3.337)
    if lead:
        for a, b in ((-1.287, -0.358), (0.358, 1.287)):
            box(m["linen"], 1.29, first, a, b, 1.18, 3.248)
        box(m["linen"], 1.29, first, -0.358, 0.358, 2.935, 3.248)
        box(m["cab"], 1.283, 1.289, -1.287, 1.287, 1.18, 3.248)
        box(m["cabTrim"], 1.273, 1.283, -0.351, 0.351, 1.19, 2.934)
        box(m["linen"], 1.289, first, -0.351, 0.351, 1.18, 2.935)
        for y in (-0.79, 0.79):
            box(m["cove"], 0.813, 1.225, y - 0.042, y + 0.042, 3.213, 3.246)
    cushion(m["linen"], ((length + first) / 2, 0, 3.227), (length - first, 0.605, 0.161),
            0.052, steps=3)
    for x in doors[:-1] + PITCH * 0.5:
        hatch(m, x)
        hanging_ad(m, x + 0.26)
        for i in range(10):
            box(m["aluminium"], x - 0.26 + i * 0.055, x - 0.252 + i * 0.055,
                -0.183, 0.183, 3.144, 3.147)
    ring = np.linspace(0, 2 * np.pi, 17)
    for s in (-1, 1):
        rail = s * 0.611
        for a in np.arange(first, length - 0.2, 2.37):
            b = min(a + 2.21, length - 0.034)
            box(m["linen"], a, b, rail - 0.049, rail + 0.049, 3.219, 3.247)
            cylinder(m["cove"], (a + 0.012, rail, 3.223), (b - 0.012, rail, 3.223), 0.017, 10)
        cylinder(m["chrome"], (first, rail, 3.154), (length - 0.075, rail, 3.154), 0.014, 8)
        for x in doors:
            box(m["gold"], x - DOOR + 0.015, x + DOOR - 0.015,
                *sorted((s * 0.889, s * 1.283)), 1.179, 1.186)
            for end in (x - DOOR - 0.054, x + DOOR + 0.054):
                cylinder(m["chrome"], (end, s * 1.193, 1.188), (end, s * 1.193, 2.951), 0.017, 8)
            box(m["linen"], x - DOOR, x + DOOR, *sorted((s * 1.183, s * 1.285)), 3.022, 3.246)
            plane_y(m["decal"], s * 1.181, x - 0.436, x + 0.436, 3.035, 3.211, uv("route"), True)
        for x in doors[:-1] + PITCH / 2:
            bench(m, s, x - 1.523, x + 1.523)
            for d in (-0.96, 0, 0.96):
                plane_y(m["decal"], s * 1.279, x + d - 0.407, x + d + 0.407, 2.982, 3.184, uv("ad0"), True)
        if not lead:
            bench(m, s, 0.19, doors[0] - DOOR - 0.145)
        bench(m, s, doors[-1] + DOOR + 0.151, length - 0.196)
        for x in np.arange(first + 0.3, length - 0.35, 0.585):
            box(m["linen"], x - 0.011, x + 0.011, rail - 0.008, rail + 0.008, 3.022, 3.16)
            sweep(m["linen"], xyz(x + 0.057 * np.cos(ring), rail, 2.970 + 0.057 * np.sin(ring)), 0.009, 5)
