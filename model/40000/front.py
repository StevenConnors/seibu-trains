"""40101F's wraparound cab moulding, separate windows and low coupler pocket."""

import numpy as np
from shapely import Polygon, box as clip, constrained_delaunay_triangles, get_parts

from build_laview import box, cylinder, grid_idx
from geometry import loop, join
from paint import uv
from surfaces import xyz, unit, sweep


def crown():
    angle = np.linspace(0, np.pi/2, 37)
    y = 1.4 * np.cos(angle) ** .90
    z = 3.265 + .345 * np.sin(angle) ** .86
    return np.vstack((np.c_[-y, z], np.c_[y[-2::-1], z[-2::-1]]))


def face(u, z, depth=0):
    return xyz(.51 * (u/1.4)**4 + .174 * (z-2.16)**2 + depth, u, z)


def normal(u, z):
    return unit(xyz(-1, 4*.51*u**3/1.4**4, .348*(z-2.16)))


def patch(mesh, outline, depth=0, holes=(), tex=None):
    area = Polygon(outline, holes)
    a,b,c,d = area.bounds
    xs = np.linspace(a,c,max(2,int(np.ceil((c-a)/.080))+1))
    zs = np.linspace(b,d,max(2,int(np.ceil((d-b)/.12))+1))
    points = []
    for l,r in zip(xs,xs[1:]):
        for lo,hi in zip(zs,zs[1:]):
            cell = area.intersection(clip(l,lo,r,hi))
            if cell.area > 1e-8:
                points.extend(np.asarray(t.exterior.coords)[:3] for t in get_parts(constrained_delaunay_triangles(cell)))
    if points:
        u,z = np.concatenate(points).T
        mesh.add(face(u,z,depth), normal(u,z), tex(u,z) if tex else None, np.arange(len(u)).reshape(-1,3))


def badge(mesh, key, a, b, lo, hi, depth):
    corners = uv(key)
    patch(mesh, [(a,lo),(b,lo),(b,hi),(a,hi)], depth,
          tex=lambda u,z: np.c_[np.interp(u,[a,b],corners[[0,1],0]),
                                np.interp(z,[lo,hi],corners[[0,3],1])])


def rounded_window(a, b, top, bottom, radii):
    shape = loop(a,b,2,top,radii,9)
    y = shape[:,0]
    shape[:,1] += np.clip((2.24-shape[:,1])/.24,0,1) * (bottom + .126*y*y - 2)
    return shape


def soften(points, passes=2, closed=True):
    points = np.asarray(points)
    for _ in range(passes):
        a,b = (points,np.roll(points,-1,axis=0)) if closed else (points[:-1],points[1:])
        inner = np.stack((.8*a+.2*b,.2*a+.8*b),axis=1).reshape(-1,2)
        points = inner if closed else np.vstack((points[0],inner,points[-1]))
    return points


def shell(m, rear):
    z = np.r_[np.linspace(1.02,3.265,39)[:-1],3.229]
    profile = np.vstack((xyz(0,-1.4,z)[:,1:],crown(),xyz(0,1.4,z[::-1])[:,1:]))
    rim = len(z) + 9
    outer = profile.copy()
    outer[:,0] *= .977
    outer[:,1] -= .044 * np.clip((outer[:,1]-3.1)/.51,0,1)
    blend = np.linspace(0,1,19)
    strips, norms = [], []
    for t in blend:
        y,z = (outer + (profile-outer)*np.sin(t*np.pi/2)).T
        a = face(*outer.T)[:,0]
        x = a + (.96 - a)*t
        strips.append(xyz(x,y,z))
        tangent = np.gradient(xyz(0,y,z),axis=0)
        outside = unit(xyz(0,-tangent[:,2],tangent[:,1]))
        if outside[0,1] > 0:
            outside = -outside
        norms.append(unit(normal(y,z)*(1-t)**2 + outside*(1-(1-t)**2)))
    roof_end = 13
    right = len(outer)-rim-1
    strips,norms = np.asarray(strips),np.asarray(norms)
    for key, span, rows in [("nose",slice(0,rim+1),slice(None)),
                            ("mask",slice(rim,right+1),slice(0,roof_end+1)),
                            ("nose",slice(rim,right+1),slice(roof_end,None)),
                            ("nose",slice(right,None),slice(None))]:
        a,n = strips[rows,span],norms[rows,span]
        m[key].add(a,n,None,grid_idx(*a.shape[:2]))

    # Lower glass edge, separate emergency-door frame, and the shallow lamp arch.
    seam = outer[rim:right+1]
    edge = soften([(1.228,3.273),(1.204,3.105),(1.187,2.85),(1.185,2.36),(1.175,1.88),(1.11,1.59),
                   (.971,1.366),(.85,1.332),(-.85,1.332),(-.971,1.366),(-1.11,1.59),
                   (-1.175,1.88),(-1.185,2.36),(-1.187,2.85),(-1.204,3.105),(-1.228,3.273)],closed=False)
    mask = np.vstack((seam,edge))
    paint = soften([(-1.119,2.233),(-.87,2.125),(-.57,2.056),(-.27,2.027),
                    (0,2.014),(.28,2.022),(.59,2.056),(.87,2.132),(1.119,2.233),
                    (1.073,1.84),(.99,1.56),(.84,1.404),(-.84,1.404),(-.99,1.56),(-1.073,1.84)])
    lights = soften([(-1.04,3.144),(-.87,3.314),(-.57,3.444),(0,3.488),
                     (.57,3.444),(.87,3.314),(1.04,3.144),(.68,3.124),(-.68,3.124)],3)
    panes = [
        rounded_window(-1.115,-.669,3.075,2.092,[.085,.05,.04,.067]),
        rounded_window(-.625,-.137,3.077,2.090,[.04,.03,.04,.043]),
        rounded_window(-.078,1.113,3.075,2.088,[.04,.17,.092,.04]),
    ]
    cutout = np.array([[.78,1.02],[.78,1.079],[.64,1.145],[-.64,1.145],[-.78,1.079],[-.78,1.02]])
    patch(m["nose"],np.vstack((outer[:rim+1],edge[::-1],outer[right:],cutout)))
    patch(m["mask"],mask,holes=[paint,lights,*panes])
    patch(m["nosePaint"],paint,tex=lambda u,z: np.c_[(u+1.119)/2.238,(2.233-z)/.829])
    patch(m["seal"],lights,.008)
    inset = lights*np.array([.979,.88]) + [0,3.30*.12]
    patch(m["screen"],inset,.018)
    patch(m["browGlass"],inset,-.006)
    for pane in panes:
        patch(m["windscreen"],pane,.012)
        join(m["seal"],face(*pane.T,0),face(*pane.T,.012))
    for u in (-.648,-.108):
        z = np.linspace(1.405,3.104,23)
        sweep(m["seal"],face(u,z,-.002),.008,5)
    badge(m["destination"],"motomachi" if rear else "chichibu",-.59,.59,3.193,3.410,.002)
    badge(m["decal"],"lc",-.563,-.202,2.923,3.020,.002)
    badge(m["decal"],"route",-1.04,-.71,2.815,2.951,.008)
    badge(m["decal"],"40001" if rear else "40101",-.995,-.623,1.818,1.953,-.007)
    for sign in (-1,1):
        strip = loop(.865,1.014,1.374,1.405,.010,8)
        strip[:,1] += .40*(strip[:,0]-.865)
        strip[:,0] *= sign
        patch(m["tail" if rear else "tailOff"],strip,-.003)
        housing = loop(.654,.893,3.210,3.299,.031,8)
        housing[:,1] -= .22*(housing[:,0]-.654)
        housing[:,0] *= sign
        patch(m["headOff"],housing,.004)
        for pos, h, r in ((.719,3.247,.027),(.811,3.230,.023)):
            a = sign*pos
            theta = np.linspace(0,2*np.pi,25,endpoint=False)
            ring = np.c_[a+r*np.cos(theta),h+.84*r*np.sin(theta)]
            patch(m["steel"],np.c_[a+1.40*r*np.cos(theta),h+1.22*r*np.sin(theta)],.002)
            patch(m["headOff" if rear else "head"],ring,0)
    for left,right,h in [(-1.02,-.77,2.093),(.04,.29,1.982),(.65,.91,2.070)]:
        path = face(np.linspace(left,right,9),h,-.025)
        sweep(m["chrome"],path,.013,7)
        for u in (left,right):
            cylinder(m["chrome"],face(u,h),face(u,h,-.025),.024,10)
    for u0,z0,u1,z1 in [(.24,2.009,.61,2.766),(-.19,2.025,-.36,2.739)]:
        u,z = np.linspace(u0,u1,9),np.linspace(z0,z1,9)
        sweep(m["seal"],face(u,z,-.029),.008,7)
        sweep(m["seal"],face(u[3:],z[3:],-.036),.011,6)
        cylinder(m["seal"],face(u0,z0,0),face(u0,z0,-.042),.020,9)


def skirt(m, rear):
    a = np.array([(-1.33,1.017),(-1.32,.66),(-1.24,.45),(-1.11,.405),(-.81,.388),(.81,.388),
                  (1.11,.405),(1.24,.45),(1.32,.66),(1.33,1.017),(1.194,1.017),(1.194,.945),
                  (.969,.945),(.969,1.017),(.755,1.017),(.755,.805),(.65,.714),
                  (-.65,.714),(-.755,.805),(-.755,1.017),(-.969,1.017),(-.969,.945),
                  (-1.194,.945),(-1.194,1.017)])
    patch(m["skirt"],a,-.160)
    join(m["skirt"],face(*a.T,-.160),face(*a.T,.23))
    patch(m["apron"],[(-1.23,1.03),(-.79,1.03),(-.64,1.146),(.64,1.146),(.79,1.03),
                       (1.23,1.03),(1.19,.65),(-1.19,.65)],.165)
    box(m["apron"],.42,.82,-1.10,1.10,.70,1.065)
    box(m["under"],.041,.34,-.196,.196,.596,.721)
    box(m["equipment"],.035,.056,-.171,.171,.620,.697)
    cylinder(m["steel"],(.024,0,.812),(.565,0,.812),.107,18)
    box(m["steel"],.004,.134,-.134,.134,.706,.94)
    box(m["under"],.001,.005,-.095,.096,.750,.887)
    cylinder(m["chrome"],(.0004,-.057,.823),(.008,-.057,.823),.035,12)
    for s in (-1,1):
        for z in (.742,.9):
            cylinder(m["chrome"],(.003,s*.106,z),(.018,s*.106,z),.016,9)
        box(m["chrome"],.35,.48,s*1.082-.099,s*1.082+.099,.947,.960)
        box(m["equipment"],.138,.29,s*.48-.097,s*.48+.097,.781,.924)
        sweep(m["under"],[(.31,s*.64,.86),(.20,s*.61,.771),(.127,s*.50,.716),(.113,s*.34,.741)],.022,9)
        cylinder(m["steel"],(.113,s*.34,.737),(.113,s*.32,.79),.032,10)
    if rear:
        box(m["skirt"],.236,.276,.549,1.080,.381,.627)


def cab(m):
    box(m["cabTrim"],.83,1.31,-1.24,1.24,1.115,2.105)
    box(m["mask"],.70,1.38,-1.15,1.15,2.105,2.182)
    box(m["screen"],.88,1.08,.37,.84,2.182,2.27)
    cylinder(m["steel"],(1.52,.65,1.135),(1.52,.65,1.7),.071,12)
    box(m["cabTrim"],1.35,1.70,.42,.89,1.67,1.79)
    box(m["cabTrim"],1.626,1.753,.42,.89,1.72,2.13)
    box(m["wood"],1.82,1.86,-1.25,1.25,1.13,2.14)
    box(m["mask"],1.82,1.86,-1.25,1.25,2.98,3.42)
    for a,b in [(-1.25,-.91),(-.42,.10),(.55,1.25)]:
        box(m["cabTrim"],1.82,1.86,a,b,2.14,2.981)
    for a,b in [(-.91,-.42),(.10,.55)]:
        box(m["windscreen"],1.825,1.84,a,b,2.14,2.981)
