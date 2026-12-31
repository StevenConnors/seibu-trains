"""Blender camera plates for the six 40101F reference views."""

import argparse
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
VIEWS = {
    "front": ((24,.08,1.83),(0,0,1.91),139,(1050,700)),
    "front34": ((31,-10,3.19),(-2.75,1.0,2.02),139,(975,716)),
    "side": ((-30.185,40,2.07),(-30.185,0,2.07),67,(1200,352)),
    "detail": ((8.7,-.04,3.17),(0,0,3.12),121,(1050,700)),
    "interior": ((-22.90,.01,2.32),(-32.1,.01,2.05),20,(1050,700)),
    "night": ((-204,7.6,3.43),(-195.8,-.48,1.70),39,(1080,609)),
}


def import_train(path):
    with path.open("rb") as src:
        src.seek(12)
        length, _ = struct.unpack("<II",src.read(8))
        ext = set(json.loads(src.read(length)).get("extensionsUsed",[]))
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        if ext & {"EXT_meshopt_compression","KHR_meshopt_compression"}:
            target = tmp/"decoded.glb"
            subprocess.run(["gltf-transform","dequantize",path,target],check=True)
            path = target
        if "EXT_texture_webp" in ext:
            target = tmp/"png.glb"
            subprocess.run(["gltf-transform","png",path,target,"--formats","webp"],check=True)
            path = target
        if "FINISHED" not in bpy.ops.import_scene.gltf(filepath=str(path)):
            raise RuntimeError("GLB import failed")


def surface(name,color,rough=.78):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color,1)
    bsdf.inputs["Roughness"].default_value = rough
    return mat


def cube(location,size,mat):
    bpy.ops.mesh.primitive_cube_add(size=1,location=location)
    obj = bpy.context.object
    obj.dimensions = size
    obj.data.materials.append(mat)
    return obj


def track(scene):
    rail = surface("Rail",(.22,.177,.145),.37)
    tie_mat = surface("Sleeper",(.17,.133,.104))
    ballast = surface("Ballast",(.26,.23,.19))
    nodes = ballast.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 12
    coords = nodes.new("ShaderNodeTexCoord")
    ballast.node_tree.links.new(coords.outputs["Object"],noise.inputs["Vector"])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = .52
    bump.inputs["Distance"].default_value = .125
    ballast.node_tree.links.new(noise.outputs["Fac"],bump.inputs["Height"])
    ballast.node_tree.links.new(bump.outputs["Normal"],bsdf.inputs["Normal"])
    cube((-94,0,-.39),(285,60,.19),ballast)
    for y in (-.569,.569):
        for w,h,z in [(.071,.034,-.017),(.018,.10,-.084),(.125,.022,-.145)]:
            cube((-94,y,z),(243,w,h),rail)
    prototype = cube((13.2,0,-.229),(.205,2.19,.145),tie_mat)
    for i in range(1,390):
        tie = prototype.copy()
        tie.location.x = 13.2-i*.6
        scene.collection.objects.link(tie)


def lamp(scene,name,kind,loc,energy,color,target=None,size=None):
    data = bpy.data.lights.new(name,kind)
    data.energy = energy
    data.color = color
    if size is not None:
        data.size = size
    obj = bpy.data.objects.new(name,data)
    scene.collection.objects.link(obj)
    obj.location = loc
    if target:
        obj.rotation_euler = (Vector(target)-Vector(loc)).to_track_quat("-Z","Y").to_euler()
    return obj


def setup(asset):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import_train(asset)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = int(os.environ.get("SAMPLES",12))
    scene.cycles.use_denoising = True
    scene.cycles.transparent_max_bounces = 12
    scene.render.resolution_percentage = int(os.environ.get("SCALE",100))
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    track(scene)

    world = scene.world = bpy.data.worlds.new("Railway HDR")
    world.use_nodes = True
    nodes,links = world.node_tree.nodes,world.node_tree.links
    bg = nodes.get("Background")
    hdr = nodes.new("ShaderNodeTexEnvironment")
    hdr.image = bpy.data.images.load(str(ROOT/"public"/"assets"/"railway.hdr"))
    mix = nodes.new("ShaderNodeMixRGB")
    path = nodes.new("ShaderNodeLightPath")
    links.new(path.outputs["Is Camera Ray"],mix.inputs[0])
    links.new(hdr.outputs["Color"],mix.inputs[1])
    links.new(mix.outputs[0],bg.inputs["Color"])
    sun = lamp(scene,"Sun","SUN",(5,-5,7),2.1,(1,.974,.920),(0,0,0))
    sun.data.angle = .10
    return scene,bg,mix,sun


def render(scene,bg,mix,sun,name,out):
    loc,tgt,lens,size = VIEWS[name]
    night,interior = name == "night",name == "interior"
    sun.data.energy = 0 if night else 2.3
    bg.inputs["Strength"].default_value = .23 if night else 1.05
    mix.inputs[2].default_value = (.13,.174,.245,1) if night else (.63,.67,.69,1)
    scene.view_settings.exposure = .16 if not interior else .56
    for key,level in dict(head=12,tail=3.2 if night else 1,destination=2.3 if night else 1.15,
                          cove=11 if night else 3).items():
        mat = bpy.data.materials.get(key)
        if mat and mat.use_nodes:
            mat.node_tree.nodes.get("Principled BSDF").inputs["Emission Strength"].default_value = level
    lights = []
    if night:
        for x in (-201,-193,-185,-177,-169):
            fixture = lamp(scene,"Platform strip","AREA",(x,2.9,5.8),570,(.86,.93,1),(x,0,1.9),6.4)
            fixture.data.shape = "RECTANGLE"
            fixture.data.size_y = .32
            lights.append(fixture)
        for x in range(-199,-153,3):
            lights.append(lamp(scene,"Saloon bounce","AREA",(x,0,3.32),33,(.82,.91,1),size=.95))
    if interior:
        for x in (-22,-26,-30,-34,-38):
            lights.append(lamp(scene,"Saloon bounce","AREA",(x,0,3.33),79,(1,.97,.92),size=1.4))
    camera = bpy.data.objects.new(name,bpy.data.cameras.new(name))
    scene.collection.objects.link(camera)
    camera.location = loc
    camera.rotation_euler = (Vector(tgt)-Vector(loc)).to_track_quat("-Z","Y").to_euler()
    camera.data.lens = lens
    scene.camera = camera
    scene.render.resolution_x,scene.render.resolution_y = size
    scene.render.filepath = str(out/f"model-{name}.png")
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(camera,do_unlink=True)
    for light in lights:
        bpy.data.objects.remove(light,do_unlink=True)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--glb",type=Path,default=ROOT/"public"/"models"/"40000.glb")
    cli.add_argument("--out",type=Path,default=Path("/tmp/40000_pass1"))
    cli.add_argument("view",metavar="VIEW",nargs="*")
    args = cli.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    invalid = sorted(set(args.view) - VIEWS.keys())
    if invalid:
        cli.error("unknown views: "+", ".join(invalid))
    args.out.mkdir(parents=True,exist_ok=True)
    scene,bg,mix,sun = setup(args.glb.resolve())
    for name in args.view or VIEWS:
        render(scene,bg,mix,sun,name,args.out)
