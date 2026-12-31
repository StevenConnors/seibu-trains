"""Four-door aluminium bodysides, glazed reveals and CU723A roof housings."""

import numpy as np
from shapely import Polygon, constrained_delaunay_triangles, get_parts

from build_laview import box, cylinder, grid_idx
from front import crown
from geometry import join, loop, plane_y, quad
from paint import uv
from surfaces import sweep, unit, xyz


def stations(cab):
    return np.array([2.54, 7.35, 12.15, 16.98]) + (.50 if cab else 0)


def panel(mesh, shape, y, s, holes=(), tex=None):
    triangles = get_parts(constrained_delaunay_triangles(Polygon(shape, holes)))
    a,z = np.concatenate([np.asarray(t.exterior.coords)[:3] for t in triangles]).T
    mesh.add(xyz(a,y,z),np.tile((0,s,0),(len(a),1)),tex(a,z) if tex else None,np.arange(len(a)).reshape(-1,3))


def rect(a,b,lo,hi):
    return [(a,lo),(b,lo),(b,hi),(a,hi)]


def ring(mesh,p,q,y,s):
    panel(mesh,p,y*s,s,[q])


def window(m,s,a,b,lo,hi,orange=False,mullion=False,crew=False):
    outside = loop(a,b,lo,hi,.115 if orange else .075,6)
    margin = .051 if orange else .012
    bezel = loop(a+margin,b-margin,lo+margin,hi-margin,.060 if orange else .055,6)
    glass = loop(a+margin+.011,b-margin-.011,lo+margin+.011,hi-margin-.011,.048,6)
    ring(m["orange" if orange else "chrome"],outside,bezel,1.4005,s)
    ring(m["seal"],bezel,glass,1.401,s)
    join(m["seal"],xyz(glass[:,0],s*1.401,glass[:,1]),xyz(glass[:,0],s*1.374,glass[:,1]))
    panel(m["windscreen" if crew else "window"],glass,s*1.374,s)
    liner = loop(a-.021,b+.021,lo-.021,hi+.021,.085,6)
    join(m["liner"],xyz(liner[:,0],s*1.294,liner[:,1]),xyz(glass[:,0],s*1.374,glass[:,1]))
    if mullion:
        mid = (a+b)/2
        box(m["seal"],mid-.017,mid+.017,s*1.366-.017,s*1.366+.017,lo+.025,hi-.024)
        box(m["chrome"],mid-.010,mid+.010,s*1.372-.012,s*1.372+.012,lo+.025,hi-.024)
    return outside, liner


def door(m,s,x):
    lo,hi = 1.13,3.108
    w = .747
    outer = loop(x-w,x+w,lo,hi,[.041,.041,.159,.159],12)
    inner = loop(x-w+.027,x+w-.027,lo+.025,hi-.025,[.023,.023,.133,.133],12)
    holes, reveals = [], []
    for j in (-1,1):
        c = x + j*.349
        r0 = loop(c-.210,c+.210,2.054,2.915,.071,6)
        r1 = loop(c-.193,c+.193,2.071,2.898,.053,6)
        ring(m["seal"],r0,r1,1.388,s)
        panel(m["window"],r1,s*1.380,s)
        join(m["seal"],xyz(r1[:,0],s*1.38,r1[:,1]),xyz(r1[:,0],s*1.283,r1[:,1]))
        holes.append(r0)
        reveals.append(r1)
        p = c - .10*j
        plane_y(m["white"],s*1.382,p-.051,p+.051,2.102,2.146)
    panel(m["doorPaint"],inner,s*1.385,s,holes,
          lambda a,z: np.c_[np.clip((a-x+w)/(2*w),0,1),np.clip((hi-z)/(hi-lo),0,1)])
    ring(m["cyan"],outer,inner,1.401,s)
    panel(m["liner"],inner,s*1.283,-s,reveals)
    box(m["seal"],x-.007,x+.007,s*1.385-.007,s*1.385+.007,lo+.025,hi-.025)
    box(m["seal"],x-.007,x+.007,s*1.283-.007,s*1.283+.007,lo+.025,hi-.025)
    box(m["chrome"],x-w+.065,x+w-.065,-.016+s*1.352,.016+s*1.352,1.133,1.149)
    switch = x+s*(w+.095)
    cylinder(m["chrome"],(switch,s*1.397,1.415),(switch,s*1.413,1.415),.034,12)
    cylinder(m["under"],(switch,s*1.412,1.415),(switch,s*1.418,1.415),.019,12)
    plane_y(m["decal"],s*1.280,x-.33,x+.33,3.140,3.345,uv("lcd"),True)
    for j in (-1,1):
        a = x+j*.89
        sweep(m["wood"],[(a,s*1.291,1.51),(a,s*1.227,1.57),(a,s*1.227,2.59),(a,s*1.291,2.65)],.023,8)
    return outer,outer


def sides(m,s,number,length):
    cab = number in (1,10)
    x0 = .96 if cab else 0
    doors = stations(cab)
    outside, inside = [], []
    def opening(a,b,lo,hi,**kwargs):
        outer,inner = window(m,s,a,b,lo,hi,**kwargs)
        outside.append(outer)
        inside.append(inner)
    for d in doors:
        outer,inner = door(m,s,d)
        outside.append(outer)
        inside.append(inner)
    for i,c in enumerate((doors[:-1]+doors[1:])/2):
        partner = number == 10 and i == 0
        opening(c-.92,c+.92,1.799 if partner else 1.912,3.042 if partner else 2.958,
                orange=partner,mullion=not partner and not (number == 1 and i == 0 and s < 0))
    if cab:
        opening(1.36,1.77,2.135,3.03,crew=True)
        for a in (1.15,1.95):
            plane_y(m["seal"],s*1.401,a,a+.011,1.174,3.102)
        plane_y(m["seal"],s*1.401,1.15,1.961,3.095,3.106)
        plane_y(m["decal"],s*1.402,2.01,2.348,2.385,2.723,uv("logo"))
        plane_y(m["decal"],s*1.402,1.986,2.368,2.300,2.421,uv("side1" if number == 1 else "side10"))
        for a in (1.217,1.913):
            sweep(m["chrome"],[(a,s*1.401,1.525),(a,s*1.447,1.57),(a,s*1.447,2.405),(a,s*1.401,2.45)],.011,7)
    elif not (number == 9 and s < 0):
        opening(.432,1.087,2.005,2.941)
    if not ((number == 4 and s > 0) or (number == 2 and s < 0)):
        opening(length-1.086,length-.431,2.005,2.941)
    else:
        plane_y(m["roof"],s*1.401,length-1.06,length-.44,2.955,2.971)
    wall = rect(x0,length,1.02,3.265)
    panel(m["silver"],wall,s*1.4,s,outside)
    panel(m["liner"],wall,s*1.294,-s,inside)
    plane_y(m["chrome"],s*1.402,x0,length,1.023,1.045)
    line = (doors[1]+doors[2])/2
    plane_y(m["decal"],s*1.403,line-.45,line-.08,3.09,3.188,uv("lc"))
    plane_y(m["screen"],s*1.405,line-.028,line+.45,3.081,3.19)
    plane_y(m["destination"],s*1.406,line-.011,line+.436,3.091,3.177,uv("motomachi" if number == 10 else "chichibu"))
    if number in (1,2,4,9,10):
        d = doors[1] if number in (1,10) else doors[3 if number in (2,4) else 0]
        plane_y(m["decal"],s*1.404,d+.32,d+.66,3.03,3.241,uv("wheel"))
    for a in doors:
        plane_y(m["steel"],s*1.402,a-.053,a+.053,3.168,3.212)


def roof(m,length,cab):
    profile = crown()
    a = .96 if cab else 0
    y,z = profile.T
    n = unit(xyz(0,-np.gradient(z),np.gradient(y)))
    m["silver"].add([xyz(a,y,z),xyz(length,y,z)],[n,n],None,grid_idx(2,len(y)))
    inner = profile*np.array([.92,.58]) + [0,1.34]
    yy,zz = inner.T
    m["liner"].add([xyz(a,yy,zz),xyz(length,yy,zz)],[-n,-n],None,grid_idx(2,len(y)))
    for x,s in [(length,1)] + ([] if cab else [(0,-1)]):
        p = Polygon(np.vstack(([-1.4,1.02],profile,[1.4,1.02])),
                    [rect(-.46,.46,1.11,3.024)])
        pts = np.concatenate([np.asarray(t.exterior.coords)[:3] for t in get_parts(constrained_delaunay_triangles(p))])
        m["roof"].add(xyz(x,*pts.T),np.tile([s,0,0],(len(pts),1)),None,np.arange(len(pts)).reshape(-1,3))
    center = .5*length
    box(m["hvac"],center-2.70,center+2.70,-.67,.67,3.549,3.668)
    for x in (center-2.47,center,center+2.47):
        box(m["roof"],x-.122,x+.122,-.89,.89,3.532,3.697)
    ring = np.array([[-.91,3.65],[-.98,3.72],[-.98,3.93],[-.84,4.026],
                     [.84,4.026],[.98,3.93],[.98,3.72],[.91,3.65]])
    ends = []
    for x,f in ((-2.94,.83),(-2.73,1),(2.73,1),(2.94,.83)):
        ys,zs = ((ring-[0,3.82])*f+[0,3.82]).T
        ends.append(xyz(center+x,ys,zs))
    for a,b in zip(ends,ends[1:]):
        for i,j in zip(range(len(ring)),np.roll(np.arange(len(ring)),-1)):
            n = unit(np.cross(b[i]-a[i],a[j]-a[i]))
            quad(m["hvac"],[a[i],a[j],b[j],b[i]],n)
    for direction,end in [(-1,ends[0]),(1,ends[-1])]:
        m["hvac"].add(end,np.tile([direction,0,0],(len(end),1)),None,[(0,i,i+1) for i in range(1,len(end)-1)])
    for s in (-1,1):
        for x in center+np.array([-1.73,0,1.73]):
            box(m["equipment"],x-.69,x+.69,s*.983-.010,s*.983+.010,3.752,3.913)
            for z in np.linspace(3.761,3.899,7):
                box(m["steel"],x-.67,x+.67,s*.997-.006,s*.997+.006,z,z+.006)
            for a in np.linspace(x-.625,x+.625,17):
                box(m["hvac"],a-.005,a+.005,s*.993-.005,s*.993+.005,3.755,3.906)
    for x in (center-1.69,center+1.69):
        cylinder(m["equipment"],(x,0,4.023),(x,0,4.033),.385,22)
        for y in np.linspace(-.30,.30,9):
            dx = np.sqrt(.365**2-y*y)
            box(m["hvac"],x-dx,x+dx,y-.012,y+.012,4.033,4.042)


def aerial(m,rear):
    x = 1.39
    box(m["roof"],x-.115,x+.115,-.064,.064,3.589,3.634)
    sweep(m["steel"],[(x,0,3.624),(x,0,3.791),(x+.032,0,3.824),(x+.181,0,3.824)],.018,10)
    if rear:
        for y in (-.34,.34):
            box(m["roof"],2.29,2.49,y-.046,y+.046,3.586,3.648)
