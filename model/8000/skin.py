"""Perforated body panels with continuous glazing reveals."""

import numpy as np
from shapely import Polygon, constrained_delaunay_triangles, get_coordinates

from geometry import fill, join, loop


def rounded(a, b, lo, hi, r, steps=5):
    return Polygon(loop(a, b, lo, hi, r, steps))


def panel(mesh, shape, project, normal, texture=None):
    points = get_coordinates(constrained_delaunay_triangles(shape)).reshape(-1, 4, 2)[:, :3].reshape(-1, 2)
    if not len(points):
        return
    pos = project(points)
    mesh.add(pos, np.broadcast_to(normal, pos.shape), texture(points) if texture else None,
             np.arange(len(points)).reshape(-1, 3))


def opening(m, rect, project, normal, pane="window", rim="chrome", border=.023, reveal="seal"):
    a, b, lo, hi, r = rect
    outer = loop(a, b, lo, hi, r)
    gasket = loop(a + border * .54, b - border * .54, lo + border * .54,
                  hi - border * .54, max(r - border * .54, .008))
    glass = loop(a + border, b - border, lo + border, hi - border, max(r - border, .007))
    join(m[rim], project(outer, 0), project(gasket, .005), normal)
    join(m["seal"], project(gasket, .005), project(glass, .026), normal)
    fill(m[pane], project(glass, .027), normal)
    join(m[reveal], project(glass, .026), project(glass, .102), -np.asarray(normal))
    return Polygon(outer)


def face_map(x, direction=1):
    def project(p, depth=0):
        return np.column_stack((np.full(len(p), x + direction * depth), p))
    return project


def side_map(side, y):
    def project(p, depth=0):
        return np.column_stack((p[:, 0], np.full(len(p), side * (y - depth)), p[:, 1]))
    return project
