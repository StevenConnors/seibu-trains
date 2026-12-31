"""Generate web-packed glTF models of Seibu 40101F in cross-seat configuration."""

import argparse
from pathlib import Path
import subprocess
import tempfile

import numpy as np

from build_laview import GLB, box
import coach
import equipment
import front
from geometry import fill, parts
from paint import materials
import saloon
from surfaces import unit

ROOT = Path(__file__).resolve().parents[2]
CAB, MID, GAP, HERO_CUT = 19.935, 19.5, .5, 9.75


def truncate(source, limit):
    result = parts()
    for key, mesh in source.items():
        p,n,uv,idx = mesh.arrays()
        keep = p[:,0] <= limit
        counts = keep[idx].sum(axis=1)
        idx_in = idx[counts == 3]
        if len(idx_in):
            used, remap = np.unique(idx_in, return_inverse=True)
            result[key].add(p[used], n[used], uv[used], remap.reshape(-1,3))
        for tri in idx[(counts > 0) & (counts < 3)]:
            loop = []
            for a,b in zip(tri,np.roll(tri,-1)):
                if keep[a]:
                    loop.append(np.r_[p[a],n[a],uv[a]])
                if keep[a] != keep[b]:
                    t = (limit-p[a,0])/(p[b,0]-p[a,0])
                    loop.append(np.r_[p[a],n[a],uv[a]]*(1-t) + np.r_[p[b],n[b],uv[b]]*t)
            a = np.asarray(loop)
            result[key].add(a[:,:3],unit(a[:,3:6]),a[:,6:],[(0,j,j+1) for j in range(1,len(a)-1)])
    arc = front.crown()
    fill(result["silver"],np.vstack(([limit,-1.4,1.02],np.c_[np.full(len(arc),limit),arc],
                                     [limit,1.4,1.02])),(1,0,0))
    return result


def body(number, hero):
    m = parts()
    cab = number in (1,10)
    length = CAB if cab else MID
    if cab:
        front.shell(m,number == 10)
        front.skirt(m,number == 10)
        front.cab(m)
        tip = min(a[:,0].min() for part in m.values() for a in part.p)
        scale = .96 / (.96-tip)
        for part in m.values():
            part.p = [p*[1,-1,1] for p in part.p]
            part.n = [n*[1,-1,1] for n in part.n]
            for points,normals in zip(part.p,part.n):
                nose = points[:,0] < .96
                points[nose,0] = (points[nose,0]-tip)*scale
                normals[nose,0] /= scale
            part.i = [i[:,[0,2,1]] for i in part.i]
        coach.aerial(m,number == 10)
    coach.roof(m,length,cab)
    for side in (-1,1):
        coach.sides(m,side,number,length)
    saloon.interior(m,number,length)
    equipment.underframe(m,length,cab)
    if number == 4:
        for s in (-1,1):
            for z in (1.72,2.48):
                box(m["steel"],length-.046,length+.075,s*1.286-.027,s*1.286+.027,z-.028,z+.028)
    return truncate(m,HERO_CUT) if hero and number == 2 else m


def build(hero=False):
    g = GLB()
    g.j["asset"]["generator"] = "Seibu 40101F / build.py"
    mats = materials(g)
    tiled = {"seat","seatNavy","floorGrain"}
    textured = tiled | {"partition","decal","destination","doorPaint","nosePaint"}
    def mesh(name, groups):
        for key in tiled & groups.keys():
            part = groups[key]
            part.uv = [np.c_[p[:,0]*3.1,(p[:,1]+p[:,2])*3.3] for p in part.p]
        return g.mesh(name,[(m,mats[key],key in textured) for key,m in groups.items() if m.count])
    def accessory(name, fn, *args):
        geom = parts()
        fn(geom,*args)
        return mesh(name,geom)
    bogie = accessory("SS185 bogie",equipment.bogie,0)
    bellows = accessory("Inter-car gangway",equipment.gangway,GAP)
    panto = accessory("PT7116-D",equipment.pantograph)
    pool, cars = {}, []
    for number in range(1,3 if hero else 11):
        cab = number in (1,10)
        rear = number == 10
        key = number if number in (1,2,4,9,10) else 3
        if key not in pool:
            pool[key] = mesh("Body " + str(key),body(number,hero))
        children = [g.node("Bodyshell",pool[key])]
        first = ((CAB if cab else MID)-13.8)/2
        for x in (first,first+13.8):
            if not (hero and number == 2 and x > HERO_CUT):
                children.append(g.node("Truck",bogie,(-x,0,0)))
        if number in (2,5,8):
            children.append(g.node("Pantograph",panto))
        if number < (2 if hero else 10):
            children.append(g.node("Gangway",bellows,(-(CAB if cab else MID),0,0)))
        start = 0 if number == 1 else CAB + GAP + (number-2)*(MID+GAP)
        x = -(start+CAB if rear else start)
        cars.append(g.node(f"Car{number}",t=(x,0,0),r=[0,1,0,0] if rear else None,children=children))
    g.node("Seibu 40101F",children=cars,root=True)
    return g


def pack(g, dest, limit):
    with tempfile.TemporaryDirectory(dir=dest.parent) as work:
        raw,webp,packed = (Path(work)/name for name in ("raw.glb","webp.glb","packed.glb"))
        g.save(raw)
        subprocess.run(["gltf-transform","webp",raw,webp,"--quality","94"],check=True)
        subprocess.run(["gltf-transform","meshopt",webp,packed,"--quantize-position","16",
                        "--quantize-normal","12"],check=True)
        if packed.stat().st_size > limit:
            raise ValueError(f"{dest.name}: {packed.stat().st_size:,} bytes exceeds {limit:,}")
        packed.replace(dest)
    print(f"{dest.name}: {dest.stat().st_size:,} bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--hero",action="store_true")
    parser.add_argument("--raw",type=Path,help="write an unpacked GLB instead")
    args = parser.parse_args()
    asset = build(args.hero)
    if args.raw:
        asset.save(args.raw)
    else:
        suffix = "-hero" if args.hero else ""
        pack(asset,ROOT/"public"/"models"/f"40000{suffix}.glb",1_500_000 if args.hero else 5_000_000)
