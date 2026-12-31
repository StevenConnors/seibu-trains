"""Cross-seat saloon and the end-car Partner Zone."""

import numpy as np

from build_laview import box, cylinder
from coach import stations
from geometry import plane_y, quad
from paint import uv
from surfaces import cushion, sweep, xyz


def seat(m,x,y,facing):
    for yy in (y-.235,y+.235):
        box(m["steel"],x-.123,x+.117,yy-.106,yy+.106,1.152,1.492)
        cushion(m["seat"],(x,yy,1.523),(.477,.448,.113),.047)
        cushion(m["seat"],(x-.173*facing,yy,1.768),(.134,.447,.43),.052,-.17*facing)
        cushion(m["seatNavy"],(x-.224*facing,yy,2.017),(.142,.447,.206),.058,-.17*facing)
        cushion(m["headcloth"],(x-.235*facing,yy,2.093),(.153,.195,.104),.039,-.17*facing)
        box(m["seatArm"],x-.086,x+.09,yy-.015,yy+.015,1.54,1.65)
        cushion(m["seatArm"],(x-.01,yy,1.655),(.233,.040,.032),.015)
    aisle = y-np.sign(y)*.44
    sweep(m["wood"],[(x-.232*facing,aisle,1.956),(x-.272*facing,aisle,2.018),
                     (x-.249*facing,aisle,2.094),(x-.221*facing,aisle,2.10)],.018,8)
    for yy in (y-.449,y+.449):
        box(m["seatArm"],x-.103,x+.071,yy-.011,yy+.011,1.53,1.679)
        cushion(m["seatArm"],(x-.007,yy,1.683),(.215,.036,.028),.013)
    box(m["steel"],x-.149,x+.172,y-.33,y+.33,1.18,1.30)
    for yy in np.linspace(y-.26,y+.26,9):
        box(m["cabTrim"],x-.153,x-.149,yy-.014,yy+.014,1.21,1.265)


def end_bench(m,x,s,width):
    box(m["liner"],x-width/2,x+width/2,s*1.054-.174,s*1.054+.174,1.135,1.5)
    for a in x+np.linspace(-width/3,width/3,3):
        cushion(m["priority"],(a,s*1.04,1.54),(width/3-.011,.45,.110),.045)
        cushion(m["priority"],(a,s*1.24,1.81),(width/3-.013,.102,.46),.038)


def strap(m,x,y,z,key):
    cylinder(m[key],(x,y,z),(x,y,z-.161),.010,6)
    t = np.linspace(0,2*np.pi,13)
    sweep(m[key],xyz(x+(.051+.017*np.cos(t))*np.sin(t),y+.012*np.sin(t),
                      z-.222+.072*np.cos(t)),.011,7)


def partition(m,x,s):
    y,z = np.array([[.665,1.24],[.665,1.86],[.677,1.993],[.731,2.104],[.832,2.18],
                    [.960,2.22],[1.255,2.22],[1.255,1.24]]).T
    y *= s
    p = xyz(x,y,z)
    m["partition"].add(p,np.broadcast_to([1,0,0],p.shape),np.c_[(abs(y)-.665)/.59,(2.22-z)/.98],
                       [(7,i,i+1) for i in range(6)])
    sweep(m["chrome"],xyz(x+.004*(2.22-z),y,z)[:-1],.022,9)


def rack(m,x,s):
    a,b = x-1.31,x+1.31
    outer,inner = s*1.25,s*.916
    quad(m["rackGlass"],[(a,inner,2.978),(b,inner,2.978),(b,outer,2.998),(a,outer,2.998)],(0,0,1))
    cylinder(m["chrome"],(a,inner,2.985),(b,inner,2.985),.017,10)
    for xx in (a,x,b):
        sweep(m["steel"],[(xx,outer,3.105),(xx,outer,3.030),
                          (xx,s*1.19,2.977),(xx,inner,2.974)],.019,8)


def overhead(m,x):
    a = np.array([[-.60,3.12],[.60,3.12],[.65,3.37],[-.65,3.37]])
    for d in (-1,1):
        face = xyz(x+d*.084,*a.T)
        quad(m["white"],face,(d,0,0))
        for y in (-.272,.272):
            box(m["cabTrim"],x+d*.082-.005,x+d*.082+.005,y-.250,y+.250,3.132,3.365)
            ys = d*np.array([y-.230,y+.230,y+.230,y-.230])
            key = "lcd" if (y*d)<0 else "routeMap"
            quad(m["decal"],xyz(x+d*.091,ys,[3.143,3.143,3.354,3.354]),(d,0,0),uv(key))
    box(m["white"],x-.082,x+.082,-.60,.60,3.120,3.37)


def interior(m,number,length):
    cab = number in (1,10)
    a = .89 if cab else .007
    c = 1.87 if cab else a
    doors = stations(cab)
    mids = (doors[:-1]+doors[1:])/2
    if number == 10:
        lo,hi = doors[0]+.735,doors[1]-.735
        for l,r,key in ((a,lo,"floorGrain"),(lo,hi,"partnerFloor"),(hi,length,"floorGrain")):
            box(m[key],l,r,-1.305,1.305,1.018,1.135)
        for s in (-1,1):
            for z in (1.84,2.14):
                sweep(m["chrome"],[(lo+.28,s*1.28,z),(lo+.38,s*1.16,z),
                                    (hi-.38,s*1.16,z),(hi-.28,s*1.28,z)],.019,7)
            for x in (lo+.33,hi-.33):
                cushion(m["headcloth"],(x,s*1.256,1.78),(.36,.073,.29),.032)
        x = mids[0]
        for y in (-.32,.32):
            cylinder(m["chrome"],(x,y,1.14),(x,y,3.265),.024,9)
        cushion(m["seat"],(x,0,1.841),(.24,.73,.17),.071)
        box(m["steel"],x-.080,x+.080,-.35,.35,1.65,1.80)
    else:
        box(m["floorGrain"],a,length,-1.305,1.305,1.018,1.135)
    if number == 4:
        x = length-1.45
        box(m["wood"],x-.052,x,.44,1.29,1.135,3.301)
        box(m["liner"],x,length-.03,.392,.449,1.135,3.301)
        box(m["silver"],x+.226,length-.175,.380,.394,1.17,3.10)
        cylinder(m["chrome"],(x+.354,.379,2.30),(x+.354,.32,2.30),.022,7)
    for s in (-1,1):
        y = s*.776
        for i,x in enumerate(mids):
            if number == 10 and i == 0 or number == 1 and i == 0 and s < 0:
                continue
            for row in (-1,0,1):
                seat(m,x+row*.85,y,-1)
            rack(m,x,s)
            for offset in (-1.345,1.345):
                partition(m,x+offset,s)
            for offset in (-1.14,1.14):
                ad = x+offset
                box(m["chrome"],ad-.172,ad+.172,s*1.289-.013,s*1.289+.013,2.31,2.595)
                plane_y(m["decal"],s*1.273,ad-.152,ad+.152,2.325,2.580,uv("poster"),True)
        if not cab and not (number == 9 and s < 0):
            end_bench(m,.835,s,1.39)
        if not (number == 4 and s > 0 or number == 2 and s < 0):
            end_bench(m,length-.83,s,1.39)
        for x in doors:
            box(m["screen"],x-.362,x+.362,s*1.283-.006,s*1.283+.006,3.136,3.35)
            for d in (-.66,.66):
                cylinder(m["chrome"],(x+d,s*.65,1.145),(x+d,s*.65,3.333),.020,8)
            for d in (-.31,.31):
                strap(m,x+d,s*.74,3.235,"strap")
        for x in mids:
            for i,d in enumerate(np.linspace(-1.04,1.04,7)):
                strap(m,x+d,s*.939,3.262-(i%2)*.081,
                      "white" if number == 10 and x == mids[0] else "strap")
        cylinder(m["chrome"],(c,s*.93,3.283),(length-.08,s*.93,3.283),.013,7)
        box(m["cove"],c,length-.015,s*.345-.016,s*.345+.016,3.358,3.374)
        box(m["white"],c,length-.015,s*.395-.029,s*.395+.029,3.367,3.411)
    box(m["cabTrim"],c,length-.016,-.233,.233,3.374,3.415)
    for y in np.linspace(-.21,.21,11):
        box(m["steel"],c,length-.016,y-.006,y+.006,3.359,3.378)
    for x in (mids[0]+1.5,mids[1]-1.56,mids[1]+1.56,mids[2]-1.54):
        overhead(m,x)
