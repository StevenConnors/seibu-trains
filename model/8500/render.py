"""Render the 8500 GLB in Blender 4.2: blender -b -t 8 -P render.py -- GLB OUTPUT [VIEW ...]."""

import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile

import bpy
from mathutils import Vector


SHOTS = {
    "front": ((-13, 1.15, 1.99), (.08, .06, 1.65), 96, (1080, 1080)),
    "quarter": ((-12.2, 8.1, 4.02), (3.9, .11, 1.39), 46, (1440, 1000)),
    "side": ((4.0, -22, 2.01), (4.0, 0, 1.66), 73, (1440, 650)),
    "detail": ((-1.71, -1.20, 1.18), (.05, .02, .66), 42, (1440, 940)),
    "interior": ((9.15, .02, 2.47), (15.7, .13, 2.17), 16, (1440, 1000)),
    "night": ((-10.0, 5.01, 2.82), (1.13, .26, 1.62), 58, (1440, 1030)),
}


def import_train(path):
    with path.open("rb") as source:
        source.seek(12)
        length, _ = struct.unpack("<II", source.read(8))
        used = json.loads(source.read(length)).get("extensionsUsed", [])
    with tempfile.TemporaryDirectory() as tmp:
        if "EXT_meshopt_compression" in used:
            decoded = Path(tmp) / "decoded.glb"
            subprocess.run(["gltf-transform", "dequantize", path, decoded], check=True)
            path = decoded
        if "EXT_texture_webp" in used:
            png = Path(tmp) / "train.glb"
            subprocess.run(["gltf-transform", "png", path, png, "--formats", "webp"], check=True)
            path = png
        if "FINISHED" not in bpy.ops.import_scene.gltf(filepath=str(path)):
            raise RuntimeError("GLB import failed")


def aim(obj, at):
    obj.rotation_euler = (Vector(at) - obj.location).to_track_quat("-Z", "Y").to_euler()


def light(scene, name, kind, location, target, energy, color, size=1):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = color
    if kind == "AREA":
        data.shape = "DISK"
        data.size = size
    elif kind == "SUN":
        data.angle = .16
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = location
    aim(obj, target)
    return obj


def cube(scene, name, position, size, color):
    bpy.ops.mesh.primitive_cube_add(size=1, location=position)
    obj = bpy.context.object
    obj.name, obj.dimensions = name, size
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    obj.data.materials.append(mat)
    return obj


def night_stage(scene):
    cube(scene, "Platform concrete", (16, -4.4, .45), (53, 5.6, 1.27), (.24, .24, .22))
    cube(scene, "Tactile strip", (16, -1.98, 1.095), (53, .285, .021), (.67, .46, .07))
    cube(scene, "Canopy", (16, -4.7, 4.72), (53, 8.1, .18), (.095, .108, .117))
    cube(scene, "Opposite retaining wall", (24, 6, 0), (42, .35, 2.7), (.115, .14, .15))
    for x in range(-4, 34, 5):
        cube(scene, "Canopy supports", (x, -4.4, 2.86), (.18, .2, 3.5), (.16, .18, .17))
        light(scene, "Platform fluorescent", "AREA", (x, -.62, 4.43), (x, -.08, 1), 205, (.76, .89, 1), 2.4)
    light(scene, "Cab warm fill", "AREA", (-6, 2.4, 3.5), (0, 0, 1.5), 230, (1, .84, .65), 3)
    light(scene, "Headlight spill", "AREA", (-.23, 0, 1.19), (-8, 0, -.6), 64, (1, .78, .52), .75)
    for x in (1.3,4,6.7,9.8,12.5,15.2,18.3,21,23.7,26.8,29.5,32.2):
        light(scene, "Saloon lamps", "AREA", (x, 0, 3.026), (x, 0, 1.15), 38, (1, .89, .72), 1.15)
    scene.use_nodes = True
    tree = scene.node_tree
    tree.nodes.clear()
    source = tree.nodes.new("CompositorNodeRLayers")
    glow = tree.nodes.new("CompositorNodeGlare")
    glow.glare_type, glow.quality, glow.threshold = "FOG_GLOW", "HIGH", 1.4
    output = tree.nodes.new("CompositorNodeComposite")
    tree.links.new(source.outputs["Image"], glow.inputs["Image"])
    tree.links.new(glow.outputs["Image"], output.inputs["Image"])


def setup():
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = int(os.environ.get("SAMPLES", 20))
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 6
    sc.cycles.transparent_max_bounces = 12
    sc.render.resolution_percentage = int(os.environ.get("SCALE", 85))
    sc.render.image_settings.file_format = "PNG"
    sc.view_settings.view_transform = "AgX"
    w = bpy.data.worlds.new("Kanto")
    sc.world = w
    w.use_nodes = True
    nodes, links = w.node_tree.nodes, w.node_tree.links
    bg = nodes["Background"]
    env = nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(str(Path(__file__).resolve().parents[2] / "public/assets/railway.hdr"))
    mix = nodes.new("ShaderNodeMixRGB")
    ray = nodes.new("ShaderNodeLightPath")
    links.new(ray.outputs["Is Camera Ray"], mix.inputs[0])
    links.new(env.outputs["Color"], mix.inputs[1])
    links.new(mix.outputs["Color"], bg.inputs[0])
    cube(sc, "Studio ground", (13, 0, -.365), (200, 110, .11), (.35, .34, .30))
    sun = light(sc, "Sun", "SUN", (-4, 4, 9), (0, 0, 0), 2.2, (1, .91, .81))
    fill = light(sc, "Saloon fill", "AREA", (11.1, 0, 3.078), (13.0, 0, 1.45), 48, (.92, .98, 1), 1.1)
    camera = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    sc.collection.objects.link(camera)
    sc.camera = camera
    return sc, bg, mix, sun, fill


def shot(scene, bg, mix, sun, fill, name, out):
    loc, target, lens, size = SHOTS[name]
    night, interior = name == "night", name == "interior"
    scene.render.resolution_x, scene.render.resolution_y = size
    sun.data.energy = 0 if night else 2.35
    fill.hide_render = not interior
    bg.inputs[1].default_value = .13 if night else .75
    mix.inputs[2].default_value = (.15, .20, .30, 1) if night else (.58, .62, .65, 1)
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        for node in mat.node_tree.nodes:
            if node.type != "BSDF_PRINCIPLED":
                continue
            if mat.name.startswith("destination"):
                node.inputs["Emission Strength"].default_value = 1.7 if night else .52
            if mat.name in ("head", "tail", "cove"):
                node.inputs["Emission Strength"].default_value = {"head": 10, "tail": 6, "cove": 3.8}[mat.name] if night else .85
    backdrop = []
    if interior:
        for side in (-1,1):
            backdrop.append(cube(scene, "Platform", (14,side*3.7,.96), (21,3.2,.28), (.35,.36,.32)))
            for x in range(7,24,3):
                backdrop.append(cube(scene, "Platform posts", (x,side*3.1,2.61), (.16,.14,3.1), (.33,.37,.32)))
            backdrop.append(cube(scene, "Distant planting", (15,side*9,1.7), (22,3,2.4), (.20,.32,.13)))
    if night:
        night_stage(scene)
    camera = scene.camera
    camera.location = loc
    camera.data.lens = lens
    aim(camera, target)
    scene.render.filepath = str(out / f"{name}.png")
    bpy.ops.render.render(write_still=True)
    for obj in backdrop:
        bpy.data.objects.remove(obj,do_unlink=True)


if __name__ == "__main__":
    glb, out, *views = sys.argv[sys.argv.index("--") + 1:]
    out = Path(out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import_train(Path(glb).resolve())
    studio = setup()
    for view in sorted(views or SHOTS, key=lambda name: name == "night"):
        shot(*studio, view, out)
