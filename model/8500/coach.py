"""Body, furnishings and single-axle running gear; local coordinates are X/Y/Z-up."""

import numpy as np

from laview import box, cylinder, grid_idx


HALF = 1.19
BOTTOM = .97
FLOOR = 1.11
EAVE = 3.14
HEIGHT = 3.29
LENGTH = 8.
STRIPES = (("greenStripe", 1.545, 1.621), ("redStripe", 1.621, 1.697), ("blueStripe", 1.697, 1.773))
CORNER = .115


def block(m, key, x, y, z, dx, dy, dz):
    box(m[key], x-dx/2, x+dx/2, y-dy/2, y+dy/2, z-dz/2, z+dz/2)


def patch(m, key, fn, u0, u1, v0, v1, normal):
    uv = np.array([[0, 1], [1, 1], [1, 0], [0, 0]])
    if normal[0] < 0:
        uv[:, 0] = 1 - uv[:, 0]
    points = [fn(u, v) for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))]
    m[key].add(points, np.tile(normal, (4, 1)), uv, [[0, 1, 2], [0, 2, 3]])


def panel(m, face, normal, rect, apertures, finish, div_u=(), div_v=()):
    u0, u1, v0, v1 = rect
    us = sorted({u0, u1, *div_u, *(u for q in apertures for u in q[:2])})
    vs = sorted({v0, v1, *div_v, *(v for q in apertures for v in q[2:])})
    for a, b in zip(us, us[1:]):
        for c, d in zip(vs, vs[1:]):
            if not any(l <= (a+b)/2 <= r and lo <= (c+d)/2 <= hi for l, r, lo, hi in apertures):
                patch(m, finish, face, a, b, c, d, normal)


def rim(rect, r):
    a, b, c, d = rect
    return np.array([(u+r*np.cos(t), v+r*np.sin(t)) for u, v, t0 in
                     [(b-r,d-r,0),(a+r,d-r,np.pi/2),(a+r,c+r,np.pi),(b-r,c+r,3*np.pi/2)]
                     for t in np.linspace(t0, t0+np.pi/2, 6)])


def bridge(m, key, face, outer, inner, normal):
    p = [face(*uv) for uv in np.vstack((outer, inner))]
    k = len(outer)
    m[key].add(p, np.tile(normal, (len(p), 1)), None,
               [[j, (j+1)%k, k+(j+1)%k] for j in range(k)] +
               [[j, k+(j+1)%k, k+j] for j in range(k)])


def rect_ring(m, key, face, rect, inset, normal, radius=.055):
    a,b,c,d = rect
    inner = (a+inset,b-inset,c+inset,d-inset)
    bridge(m, key, face, rim(rect, radius), rim(inner, max(.008, radius-inset) if radius else 0), normal)
    return inner


def pane(m, face, normal, rect, material, finish="ivory", inset=.042, split=None):
    bridge(m, finish, face, rim(rect, 0), rim(rect, .060), normal)
    inner = rect_ring(m, "seal", face, rect, inset, normal, radius=.060)
    a,b,c,d = rect_ring(m, "windowTrim", face, inner, .008, normal, radius=.018)
    def glass(u,v):
        return np.array(face(u,v)) - np.array(normal)*.008
    uv = rim((a,b,c,d), .010)
    m[material].add([glass(*v) for v in uv], np.tile(normal,(len(uv),1)), None,
                    [[0,j,j+1] for j in range(1,len(uv)-1)])
    if split is not None:
        patch(m, "windowTrim", face, a, b, split-.012, split+.012, normal)


def crown(y):
    return HEIGHT - (HEIGHT-EAVE)*(.55*(y/HALF)**2 + .45*(y/HALF)**6)


def cab_x(z):
    return np.interp(z, [BOTTOM, 1.51, 1.82, 3.04, 3.12, 3.18, 3.24, HEIGHT],
                     [.135, 0, 0, .069, .083, .104, .136, .182])


def nose_x(y, z):
    t = np.clip(abs(y)-(HALF-CORNER), 0, CORNER)
    return cab_x(z) + CORNER - np.sqrt(max(0., CORNER**2-t*t))


def nose_samples():
    curve = CORNER * np.sin(np.linspace(0, np.pi/2, 9)) + HALF-CORNER
    return np.unique(np.r_[-curve, np.linspace(-HALF+CORNER, HALF-CORNER, 29), curve])


def roof(m, lead):
    y = nose_samples()
    z = crown(y)
    start = np.array([nose_x(w,h) for w,h in zip(y,z)]) if lead else np.zeros_like(y)
    slope = np.gradient(z, y)
    norm = np.c_[np.zeros_like(y), -slope, np.ones_like(y)]
    for key, h, lo, hi, fac in (("roof", 0, start, LENGTH, 1), ("inner", -.055, .28 if lead else .06, 7.94, -1)):
        pts = np.c_[np.r_[np.zeros_like(y)+lo, np.full_like(y, hi)], np.tile(y, 2), np.tile(z+h, 2)]
        m[key].add(pts, np.tile(norm*fac, (2,1)), None, grid_idx(2, len(y)))


def side_shell(m, number, lead, side):
    x0 = .25 if lead else 0.
    normal = (0, side, 0)
    def windows(a,b):
        return (a,b,1.808,2.85)
    far = [(5.61,6.53),(6.60,7.56)]
    near = [(1.00,1.78),(1.85,2.96)] if lead else [(.43,1.50),(1.58,2.96)]
    if side < 0:
        windows_with_split = [(a,b, True) for a,b in near] + [(5.08,6.13,False),(6.20,7.56,True)]
    else:
        windows_with_split = [(near[0][0],near[0][1],True),(near[1][0],near[1][1],False)] + [(a,b,True) for a,b in far]
    wins = [windows(a,b) for a,b,_ in windows_with_split]
    door = (3.45,4.55,FLOOR,FLOOR+1.81)
    crew = (.32,.735,1.86,2.92) if lead else None
    holes = wins + [door] + ([crew] if crew else [])
    def tiles(at, inward=False):
        n = (0, -side if inward else side, 0)
        def f(u,v):
            side_x = nose_x(at,v) if lead and u == x0 else u
            return (side_x,side*at,v)
        splits = [BOTTOM, 1.51, 1.82, 3.04, 3.12, EAVE]
        for lo,hi in zip(splits,splits[1:]):
            openings = [(a,b,max(c,lo),min(d,hi)) for a,b,c,d in holes if c < hi and d > lo]
            panel(m, f, n, (x0,LENGTH,lo,hi), openings, "inner" if inward else "ivory")
    tiles(HALF)
    tiles(HALF-.058, True)
    def face(x,z):
        return (x, side*(HALF+.001), z)
    for rect, (_, _, split) in zip(wins, windows_with_split):
        pane(m, face, normal, rect, "window", inset=.037, split=2.49 if split else None)
    if crew:
        pane(m, face, normal, crew, "window", inset=.034)
    a,b,c,d = door
    rect_ring(m, "panelSeam", face, door, .010, normal, radius=0)
    door_window = (a+.153,b-.153,1.805,d-.12)
    for fn,n,key in [(face,normal,"ivory"),(lambda u,v:(u,side*(HALF-.057),v),(0,-side,0),"inner")]:
        panel(m, fn, n, (a+.009,b-.009,c+.009,d-.009), [door_window], key)
    pane(m, face, normal, door_window, "window", inset=.033)
    block(m,"metal",(a+b)/2,side*1.174,c+.022,b-a-.06,.055,.033)
    def stripe(x,z):
        return (x,side*(HALF+.0022),z)
    for key,lo,hi in STRIPES:
        for start,end in ((1.065 if lead else 0.,a-.003),(a+.012,b-.012),(b+.003,LENGTH)):
            patch(m,key,stripe,start,end,lo,hi,normal)
        if lead:
            p = [stripe(1.065+BOTTOM-hi,BOTTOM),stripe(1.065+BOTTOM-lo,BOTTOM),
                 stripe(1.065,lo),stripe(1.065,hi)]
            m[key].add(p,np.tile(normal,(4,1)),None,[[0,1,2],[0,2,3]])
    block(m,"gutter",(LENGTH+(.25 if lead else 0))/2,side*1.187,3.128,
          LENGTH-(.25 if lead else 0),.012,.018)
    u0 = 2.8 if side < 0 else 4.73
    patch(m, f"side{number}", lambda u,v:(u,side*(HALF+.002),v),
          u0 if side == -1 else u0+.32, u0+.32 if side == -1 else u0, 1.35,1.46,normal)
    for x in (3.35,4.65):
        block(m,"seal",x,side*1.198,2.97,.042,.025,.091)


def end_wall(m, x, sign, gangway=True):
    def end(y,z):
        return (x,y,z)
    n = (sign,0,0)
    door = (-.38,.38,1.14,2.94)
    panel(m,end,n,(-HALF,HALF,BOTTOM,EAVE),[door] if gangway else [],"ivory" if gangway else "inner")
    ys = np.linspace(-HALF,HALF,29)
    pts = np.array([(x,y,z) for y,z in zip(ys,crown(ys))] + [(x,y,EAVE) for y in ys])
    m["ivory" if gangway else "inner"].add(pts, np.tile(n,(len(pts),1)), None,
                                           [[j,j+1,j+len(ys)] for j in range(len(ys)-1)] +
                                           [[j+1,j+len(ys)+1,j+len(ys)] for j in range(len(ys)-1)])
    if gangway:
        rect_ring(m, "cast", lambda y,z:(x+sign*.024,y,z), (-.57,.57,1.045,3.058), .19, n)
        for off in (.04,.098,.154,.21):
            def frame(y,z):
                return (x+sign*off,y,z)
            rect_ring(m, "rubber", frame, (-.53,.53,1.075,3.025), .15, n, radius=0)
        pane(m,end,n,door,"window",inset=.035)
        block(m,"gear",x+sign*.14,0,.58,.36,.34,.21)


def cut_end(m, x):
    end_wall(m, x, 1, False)


def shell(m, number, lead):
    roof(m, lead)
    for side in (-1,1):
        side_shell(m,number,lead,side)
    if not lead:
        end_wall(m,0,-1)
    end_wall(m,LENGTH,1)
    block(m,"apron",4,0,.947,7.75,2.17,.15)
    floor_start = .23 if lead else .095
    block(m,"floor",(floor_start+7.905)/2,0,FLOOR-.025,7.905-floor_start,2.26,.05)


def cab(m, number, rear):
    n = (-1,0,0)
    def f(y,z):
        return (nose_x(y,z), y,z)
    def out(d):
        return lambda y,z:(nose_x(y,z)-d,y,z)
    narrow = (.43,1.025,1.86,3.008)
    wide = (-1.04,.335,1.86,3.025)
    lamp_left = (-1.04,-.535,1.135,1.407)
    lamp_right = (.535,1.04,1.135,1.407)
    ys = nose_samples()
    panel(m,f,n,(-HALF,HALF,BOTTOM,EAVE),[narrow,wide,lamp_left,lamp_right],"ivory",
          ys[1:-1], [1.51,1.82,3.04,3.12])
    p = [f(y,h) for y,h in zip(ys,crown(ys))] + [f(y,EAVE) for y in ys]
    m["ivory"].add(p,np.tile(n,(len(p),1)),None,
                   [[i,i+1,i+len(ys)] for i in range(len(ys)-1)] +
                   [[i+1,i+len(ys)+1,i+len(ys)] for i in range(len(ys)-1)])
    for rect in (narrow,wide):
        pane(m,f,n,rect,"windscreen",inset=.027)
    for a,b in zip(ys,ys[1:]):
        patch(m,"noseTrim",out(.0025),a,b,BOTTOM+.004,BOTTOM+.012,n)
    for lo,hi in zip([1.04,1.51,1.82,3.04],[1.51,1.82,3.04,3.077]):
        for a in (.381,1.064):
            patch(m,"panelSeam",out(.002),a,a+.005,lo,hi,n)
    for a,b in zip([.381,1.064],[1.064,1.069]):
        for z in (1.04,3.077):
            patch(m,"panelSeam",out(.002),a,b,z,z+.005,n)
    for key,a,b,c,d in [
        ("signDriver",.463,.992,2.758,2.965),
        ("signShuttle",-1.007,.302,2.766,2.982)
    ]:
        patch(m,key,out(-.011),a,b,c,d,n)
    for y in (-.13,-.75):
        pivot = (-.034,y,1.815)
        d = 1 if y < -.4 else -1
        tip = (-.041,y-d*.216,2.35)
        cylinder(m["cast"],(-.002,y,1.815),(-.052,y,1.815),.027,16)
        cylinder(m["chrome"],pivot,tip,.011,10)
        cylinder(m["metal"],(-.024,y-d*.217,2.407),(-.024,y-d*.087,2.095),.009,10)
    lamps(m, out, (lamp_left,lamp_right), rear)
    cylinder(m["badgeRim"],(-.004,0,1.637),(-.029,0,1.637),.167,48)
    patch(m,"leoBadge",lambda y,z:(-.030,y,z),-.185,.185,1.468,1.806,n)
    patch(m,"leoType",out(.003),-.357,.357,1.301,1.458,n)
    patch(m,"setType",out(.003),-.941,-.725,1.516,1.687,n)
    block(m,"frontApron",.264,0,.37,.43,1.89,.255)
    for y in (-.726,.726):
        block(m,"frontApron",.26,y,.694,.44,.44,.431)
        block(m,"cast",.275,y,.224,.37,.39,.098)
        block(m,"rubber",.152,y,.175,.10,.337,.105)
    patch(m,f"apron{number}",lambda y,z:(.047,y,z),-.854,-.307,.292,.445,n)
    coupler(m)


def revolve_x(m, key, y, z, profile, inside=False):
    t = np.linspace(0, np.pi*2, 29)
    for (a,ra),(b,rb) in zip(profile,profile[1:]):
        p = np.array([(x,y+r*np.cos(ti),z+r*np.sin(ti)) for x,r in [(a,ra),(b,rb)] for ti in t])
        n = np.tile(np.c_[np.full_like(t,(ra-rb)*np.sign(b-a)), abs(b-a)*np.cos(t), abs(b-a)*np.sin(t)],(2,1))
        m[key].add(p,n if not inside else -n,None,grid_idx(2,len(t)))


def lamps(m, out, pods, rear):
    n = (-1,0,0)
    for a,b,c,d in pods:
        l,r,lo,hi = rect_ring(m,"chrome",out(.0045),(a,b,c,d),.024,n,radius=.019)
        wall = lambda y,z: out(-.052)(y,z) if (l < y < r and lo < z < hi) else out(.003)(y,z)
        l,r,lo,hi = rect_ring(m,"cast",wall,(l,r,lo,hi),.016,n,radius=0)
        cut = (l+r)/2
        patch(m,"seal",out(-.061),l,r,lo,hi,n)
        for (u,v), head in zip(((l,cut-.006),(cut+.006,r)), (a > 0,a < 0)):
            y,z = (u+v)/2,(lo+hi)/2
            x = out(-.022)(y,z)[0]
            if head:
                revolve_x(m,"chrome",y,z,[(x,.076),(x+.013,.064),(x+.032,.042),(x+.039,.015)],inside=True)
                cylinder(m["clearLens" if rear else "head"], (x+.026,y,z),(x+.040,y,z),.023,20)
                patch(m,"lampGlass",out(-.013),u,v,lo,hi,n)
            else:
                rect_ring(m,"chrome",out(-.014),(u,v,lo,hi),.012,n,radius=.021)
                patch(m,"tail" if rear else "redLens",out(-.019),u+.012,v-.012,lo+.012,hi-.012,n)


def coupler(m):
    block(m,"cast",.24,0,.525,.24,.97,.101)
    block(m,"chrome",.161,0,.553,.09,.86,.035)
    block(m,"gear",.219,.336,.675,.26,.154,.192)
    block(m,"cast",.082,.336,.675,.036,.137,.162)
    cylinder(m["rubber"],(.086,.336,.675),(.060,.336,.675),.043,18)
    cylinder(m["gear"],(.33,0,.659),(.026,0,.659),.117,28)
    revolve_x(m,"cast",0,.662,[(-.223,.087),(-.183,.108),(-.06,.090),(.037,.125)])
    block(m,"cast",-.213,0,.773,.096,.216,.046)
    block(m,"cast",-.213,0,.562,.096,.216,.041)
    for z in (.553,.774):
        block(m,"couplerWear",-.263,0,z,.009,.217,.021)
    block(m,"gear",-.230,-.062,.662,.043,.06,.168)
    revolve_x(m,"chrome",.033,.653,[(-.272,.073),(-.308,.060),(-.326,.044),(-.282,.029)])
    cylinder(m["gear"],(-.279,.033,.653),(-.282,.033,.653),.03,20)
    cylinder(m["cast"],(.107,-.113,.648),(-.209,-.113,.648),.010,10)
    t = np.linspace(0,18*np.pi,91)
    helix = np.c_[.094-.0035*t, -.113+.025*np.cos(t), .648+.025*np.sin(t)]
    for a,b in zip(helix,helix[1:]):
        cylinder(m["metal"],a,b,.0042,6,caps=False)
    for a,b in [((.127,-.145,.69),(.08,-.164,.601)),((.08,-.164,.601),(-.106,-.154,.598)),
                ((-.106,-.154,.598),(-.208,-.092,.634))]:
        cylinder(m["cast"],a,b,.013,10)


def upholstered(m, key, face, normal, w, h, thickness, radius):
    outward = np.array(normal,float)
    sections = [(0,.019),(thickness*.23,0),(thickness*.73,0),(thickness,.022)]
    rings = [rim((-w/2+s,w/2-s,-h/2+s,h/2-s), radius-s) for depth,s in sections]
    uv = np.concatenate(rings) / [w,h] + .5
    points = [np.array(face(u,v))+outward*depth for (depth,_),ring in zip(sections,rings) for u,v in ring]
    k = len(rings[0])
    vectors = []
    for weight,ring in zip((-.43,0,.38,.86),rings):
        for u,v in ring:
            radial = np.array(face(u,v))-np.array(face(np.clip(u,-w/2+radius,w/2-radius),
                                                        np.clip(v,-h/2+radius,h/2-radius)))
            vectors.append(radial/max(np.linalg.norm(radial),1e-9)+outward*weight)
    sides = [[j*k+i,j*k+(i+1)%k,(j+1)*k+(i+1)%k] for j in range(3) for i in range(k)]
    sides += [[j*k+i,(j+1)*k+(i+1)%k,(j+1)*k+i] for j in range(3) for i in range(k)]
    m[key].add(points,vectors,uv,sides)
    m[key].add(points[-k:],np.tile(normal,(k,1)),uv[-k:],[[0,i,i+1] for i in range(1,k-1)])
    m[key].add(points[:k],np.tile(-outward,(k,1)),uv[:k],[[0,i,i+1] for i in range(1,k-1)])


def seat(m, x, y, direction, key):
    block(m,"cast",x,y,1.245,.365,.66,.26)
    upholstered(m,"seatShell",lambda u,v:(x+v,y+u,1.373),(0,0,1),.82,.49,.078,.058)
    upholstered(m,key,lambda u,v:(x+.036*direction+v,y+u,1.426),(0,0,1),.774,.424,.114,.062)
    for material,w,h,z,offset,thickness in [("seatShell",.812,.663,1.69,-.244,.112),
                                           (key,.752,.473,1.74,-.147,.063)]:
        upholstered(m,material,lambda u,v:(x+direction*(offset-.125*v),y+u,z+v),
                    (direction,0,0),w,h,thickness,.068)
    hx = x-.235*direction
    handle = [(hx,y-.078,1.986),(hx,y-.065,2.055),(hx,y-.046,2.070),
              (hx,y+.046,2.070),(hx,y+.065,2.055),(hx,y+.078,1.986)]
    for a,b in zip(handle,handle[1:]):
        cylinder(m["metal"],a,b,.011,10)


def furnish(m, number, lead):
    for y in (-.692,.692):
        for x,d in [( .49,1),(1.58,-1),(1.99,1),(3.06,-1),(4.96,1),(5.99,-1),(6.38,1),(7.43,-1)]:
            if lead and (x < 1.1 or (y < 0 and x == 1.58)) or (number % 2 and y > 0 and x == 3.06):
                continue
            seat(m,x,y,d,"redMoquette" if x == 7.43 or x == .49 else "blueMoquette")
    for y in (-1,1):
        block(m,"vent",4,y*1.057,2.994,7.75,.105,.160)
        for z in (2.97,3.0,3.03):
            block(m,"ventDark",4,y*.976,z,7.66,.003,.008)
        for x in (.45,1.93,3.47,5.01,6.55,7.69):
            block(m,"vent",x,y*.973,2.997,.034,.013,.096)
        for x in (1.6,5.65):
            block(m,"windowTrim",x,y*1.119,1.64,.69,.020,.153)
            for i in range(17):
                for z in (1.607,1.643,1.679):
                    patch(m,"seal",lambda u,v:(u,y*1.107,v),x-.312+i*.037,x-.299+i*.037,z,z+.009,(0,-y,0))
        for x in (1.28,4,6.72):
            block(m,"cove",x,y*.55,3.089,2.44,.116,.048)
        for x in (3.40,4.59):
            cylinder(m["metal"],(x,y*.923,1.14),(x,y*.923,3.022),.017,12)
        block(m,"matRed",4,y*.956,1.115,1.008,.333,.012)
        for x in np.linspace(3.53,4.47,26):
            block(m,"matRib",x,y*.956,1.123,.009,.31,.006)
        block(m,"metal",4.679,y*1.112,2.12,.096,.04,.135)
        cylinder(m["switchRed"],(4.679,y*1.095,2.103),(4.679,y*1.083,2.103),.019,12)
        patch(m,"sosLabel",lambda u,v:(u,y*1.09,v),4.64 if y<0 else 4.718,
              4.718 if y<0 else 4.64,2.13,2.173,(0,-y,0))
        cylinder(m["metal"],(.88,y*.42,2.986),(7.71,y*.42,2.986),.013,16)
    cylinder(m["metal"],(.65,0,3.024),(7.78,0,3.024),.015,16)
    for y in (-.42,.42):
        for x in (1.31,2.21,3.24,4.73,5.72,6.73):
            cylinder(m["metal"],(x,y,3.104),(x,y,2.985),.012,10)
            block(m,"strap",x,y,2.932,.035,.011,.11)
            loop = [(x,y,2.884),(x-.055,y,2.819),(x-.048,y,2.799),
                    (x+.048,y,2.799),(x+.055,y,2.819),(x,y,2.884)]
            for a,b in zip(loop,loop[1:]):
                cylinder(m["strap"],a,b,.008,8)
    if lead:
        block(m,"console",.407,-.57,1.667,.716,1.029,.235)
        upholstered(m,"deskBlue",lambda u,v:(.372+v,-.592+u,1.779+.19*v),
                    (0,0,1),.958,.537,.116,.072)
        block(m,"console",.61,-.69,1.282,.388,.76,.58)
        block(m,"seatShell",1.055,-.687,1.429,.38,.38,.12)
        block(m,"console",1.219,-.687,1.658,.075,.39,.484)
        for i in range(10):
            block(m,"vent" if i%3 else "lampBezel",.329,-.26-i*.067,1.789,.023,.022,.016)
        cylinder(m["console"],(.56,-.74,1.85),(.54,-.73,1.95),.014,12)
        cylinder(m["console"],(.54,-.683,1.95),(.54,-.777,1.95),.017,12)
        block(m,"inner",1.315,-.61,1.49,.067,.997,.744)
        pane(m,lambda y,z:(1.349,y,z),(1,0,0),(-1.103,-.19,1.864,2.91),"window",inset=.037)


def tyre(m, x, side):
    c = .85*side
    centre = .418
    y = c + side*np.array([-.146,-.145,-.129,-.105,-.081,-.074,-.067,
                           -.014,-.007,0,.052,.059,.066,.102,.134,.151,.154])
    r = np.array([.265,.32,.359,.378,.388,.383,.388,.388,.383,.388,
                  .388,.383,.388,.378,.361,.319,.265]) * (centre/.388)
    angle = np.linspace(0,np.pi*2,41)
    cosine,sine = np.cos(angle),np.sin(angle)
    for j in range(len(r)-1):
        p = np.c_[x+np.r_[r[j]*cosine,r[j+1]*cosine],
                  np.repeat(y[j:j+2],len(angle)),
                  centre+np.r_[r[j]*sine,r[j+1]*sine]]
        radial = abs(y[j+1]-y[j])
        lateral = (r[j]-r[j+1])*side
        n = np.c_[radial*cosine,np.full_like(cosine,lateral),radial*sine]
        m["tread" if j in (4,5,7,8,10,11) else "rubber"].add(p,np.tile(n,(2,1)),None,grid_idx(2,len(angle)))
    for key,a,b,r in [("gear",-.165,.151,.279),("chrome",.151,.175,.258),("hubGray",.175,.189,.211),
                      ("chrome",.189,.213,.117),("hubGray",.213,.221,.089)]:
        cylinder(m[key],(x,c+a*side,centre),(x,c+b*side,centre),r,36)
    for t in np.linspace(0,np.pi*2,10,endpoint=False):
        a,z=x+.138*np.cos(t),centre+.138*np.sin(t)
        cylinder(m["chrome"],(a,c+side*.187,z),(a,c+side*.214,z),.014,8)


def running(m, lead, front_half):
    for axle in (1.5,6.5):
        outer = -1 if axle < 4 else 1
        driven = (axle > 4) == (front_half or lead)
        cylinder(m["gear"],(axle,-.88,.392),(axle,.88,.392),.075,16)
        block(m,"gear",axle,0,.604,.58,1.4,.29)
        if driven:
            block(m,"cast",axle+outer*.28,0,.485,.378,.79,.368)
        for side in (-1,1):
            tyre(m,axle,side)
            cylinder(m["rubber"],(axle,side*.546,.55),(axle,side*.546,.801),.11,18)
            x = axle+outer*.45
            block(m,"cast",x,side*.894,.24,.19,.79,.116)
            block(m,"cast",x,side*1.157,.37,.21,.17,.257)
            cylinder(m["gear"],(x,side*1.325,.219),(x,side*1.325,.351),.124,20)
            cylinder(m["chrome"],(x,side*1.325,.341),(x,side*1.325,.357),.066,16)
            for z in (.49,.55):
                cylinder(m["metal"],(x-outer*.033,side*1.105,z),(x+outer*.17,side*1.352,z-.037),.022,12)
            block(m,"copper",x+outer*.17,side*1.383,.477,.077,.102,.073)
    for x,y,dx in [(2.67,.69,1.12),(4.98,.715,1.32),(3.91,-.66,1.54),(5.45,-.66,.73)]:
        block(m,"gear",x,y,.717,dx,.48,.403)
        for i in range(9):
            block(m,"cast",x,y+np.sign(y)*.241,.57+i*.031,dx*.87,.023,.008)
    block(m,"gear",4,0,.81,4.18,.85,.26)


def guideway(m, end):
    start = -.8
    length = end-start
    mid = (start+end)/2
    block(m,"pavement",mid,0,-.126,length,2.96,.236)
    block(m,"pavement",mid,0,-.004,length,1.222,.008)
    for y in (-1,1):
        block(m,"pavement",mid,y*1.2845,-.004,length,.391,.008)
        block(m,"runningStrip",mid,y*.85,-.0045,length,.478,.007)
        patch(m,"tyreDust",lambda x,v:(x,y*.85+v,0),start,end,-.239,.239,(0,0,1))
        block(m,"deckEdge",mid,y*1.618,-.113,length,.30,.156)
        block(m,"guideSteel",mid,y*1.496,.288,length,.091,.134)
        for height in (.227,.353):
            block(m,"guideSteel",mid,y*1.509,height,length,.138,.023)
        block(m,"conductor",mid,y*1.473,.47,length,.059,.046)
        block(m,"powerCover",mid,y*1.529,.482,length,.046,.123)
        block(m,"powerCover",mid,y*1.502,.548,length,.097,.018)
        for x in np.arange(.12,end-.14,.89):
            block(m,"deckEdge",x,y*1.641,.135,.164,.198,.33)
            block(m,"cast",x,y*1.573,.332,.087,.115,.126)
            for offset in (.0,.018,.036):
                cylinder(m["insulator"],(x,y*(1.540+offset),.469),(x,y*(1.550+offset),.469),.035,12)
    for x in np.arange(2.15,end-.015,4.25):
        block(m,"deckJoint",x,0,.00055,.013,2.88,.0011)
