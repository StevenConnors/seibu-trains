"""Render a raw build with bpy 4.3 and the Laview viewer's HDR map and ballast.

To recreate the six comparisons, run these commands from model/10000 with
the uncompressed models from build.py --raw RAW_DIR:

    WIDTH=1280 SAMPLES=18 python render.py RAW_DIR OUT_DIR interior front night profile detail classic
    python compare.py OUT_DIR
"""

from pathlib import Path
import sys
import os

import bpy
from mathutils import Vector

WEB = Path(__file__).resolve().parents[2] / "web"
resolution = int(os.environ.get("WIDTH", 960))
samples = int(os.environ.get("SAMPLES", 4))

# Location and point of aim in metres, full-frame lens, aspect, horizontal shift
CAMERAS = {
    "front": ((-49, 2.63, 1.85), (0, 0, 1.994), 372, 1.04, -0.014),
    "standard": ((-52, -7, 1.78), (0, 0, 1.98), 267, 1.5, 0.22),
    "classic": ((-22, 6.36, 1.455), (0, 0, 2.186), 99, 1.5, -0.274),
    "side": ((9.8, -46, 2.05), (9.8, 0, 2.05), 74, 4.6, 0),
    "profile": ((14.25, -12.78, 2.385), (26.30, 0, 2.44), 41.5, 1.755, 0.045),
    "detail": ((-6.1, -4.573, 2.28), (0.329, 0, 2.434), 68, 1.61, 0.076),
    "interior": ((21.44, 0, 2.632), (35.91, 0, -0.495), 19.2, 1.5, 0),
    "night": ((-23.25, 5.46, 2.108), (0, 0, 2.09), 111, 16 / 9, -0.199),
    "three": ((-9, -7, 3.2), (4, 0, 2), 40, 1.55, 0),
    "low": ((-10.77, -5.52, 0.09), (0, 0, 2.226), 50, 1.5, 0.27),
}


def material(name, color, rough=0.65, metal=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    node = mat.node_tree.nodes.get("Principled BSDF")
    node.inputs["Base Color"].default_value = (*color, 1)
    node.inputs["Roughness"].default_value = rough
    node.inputs["Metallic"].default_value = metal
    return mat


def track():
    def beam(m, centre, size, count=1):
        bpy.ops.mesh.primitive_cube_add(size=1, location=centre)
        obj = bpy.context.object
        obj.dimensions = size
        obj.data.materials.append(m)
        if count > 1:
            array = obj.modifiers.new("Sleepers", "ARRAY")
            array.count = count
            array.relative_offset_displace = (0.6 / size[0], 0, 0)

    stone = material("ballast", (0.137, 0.128, 0.124))
    tree = stone.node_tree
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(WEB / "ballast.webp"))
    tree.links.new(tree.nodes.new("ShaderNodeTexCoord").outputs["Object"], tex.inputs[0])
    tree.links.new(tex.outputs[0], tree.nodes["Principled BSDF"].inputs["Base Color"])
    bpy.ops.mesh.primitive_plane_add(size=240, location=(52, 0, -0.218))
    bpy.context.object.data.materials.append(stone)
    concrete = material("concrete", (0.262, 0.247, 0.201), 0.91)
    rail = material("rail", (0.46, 0.465, 0.462), 0.24, 0.92)
    iron = material("iron", (0.129, 0.072, 0.042), 0.75, 0.43)
    beam(concrete, (-40, 0, -0.197), (0.25, 2.12, 0.09), 351)
    for s in [-1, 1]:
        y = s * (1.067 + 0.065) / 2
        for z, h, w, m in (
            (-0.018, 0.036, 0.065, rail),
            (-0.085, 0.098, 0.017, iron),
            (-0.143, 0.018, 0.131, iron),
        ):
            beam(m, (65, y, z), (210, w, h))
        for dy in (-0.101, 0.101):
            beam(iron, (-40, y + dy, -0.125), (0.106, 0.07, 0.064), 351)


def light(kind, loc, energy, color, target):
    data = bpy.data.lights.new(kind, kind)
    data.energy = energy
    data.color = color
    obj = bpy.data.objects.new(kind, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return data


def setup(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(path))
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.max_bounces = 5
    scene.cycles.use_denoising = True
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.use_nodes = True
    tree = scene.world.node_tree
    env = tree.nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(str(WEB / "railway.hdr"))
    rays = tree.nodes.new("ShaderNodeLightPath")
    mix = tree.nodes.new("ShaderNodeMixRGB")
    mix.inputs[2].default_value = (0.86, 0.86, 0.87, 1)
    tree.links.new(rays.outputs["Is Camera Ray"], mix.inputs[0])
    tree.links.new(env.outputs[0], mix.inputs[1])
    bg = tree.nodes["Background"]
    tree.links.new(mix.outputs[0], bg.inputs[0])
    sun = light("SUN", (-6, -3, 7), 2, (1, 0.954, 0.895), (0, 0, 0))
    sun.angle = 0.056
    sun.energy = 3.56
    # Reflections of the bright station canopy across the compound glass.
    for y in (-8, 8):
        strip = light("AREA", (23, y, 4.8), 630, (0.91, 0.964, 1), (23, 0, 1.5))
        strip.shape = "RECTANGLE"
        strip.size = 86
        strip.size_y = 1.67
    sky = light("AREA", (-8, -1, 9), 610, (0.83, 0.92, 1), (0, 0, 2.5))
    sky.shape = "RECTANGLE"
    sky.size = 16
    sky.size_y = 4
    track()
    return scene, bg, sun


def shot(scene, bg, sun, name, out):
    loc, tgt, lens, aspect, shift = CAMERAS[name]
    cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    scene.collection.objects.link(cam)
    cam.data.lens = lens
    cam.data.shift_x = shift
    cam.data.clip_start = 0.026
    cam.data.clip_end = 500
    cam.location = loc
    cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    scene.render.resolution_x = resolution
    scene.render.resolution_y = round(resolution / aspect)
    scene.render.filepath = str(out / (name + ".png"))
    sun_object = next(obj for obj in scene.objects if obj.data == sun)
    direction = (4, -6, -7) if name in ("classic", "front") else (6, 3, -7)
    sun_object.rotation_euler = Vector(direction).to_track_quat("-Z", "Y").to_euler()
    scene.view_settings.exposure = -0.19
    if name == "interior":
        scene.view_settings.exposure = 1.09
        for y in (-2.23, 2.23):
            light("AREA", (28, y, 2.72), 160, (1, 0.97, 0.87), (28, 0, 2.15)).size = 9
        for x in range(21, 38, 3):
            for y in (-0.573, 0.573):
                light("AREA", (x, y, 3.127), 13, (1, 0.968, 0.875), (x, y * 1.58, 1.71)).size = 1.1
    if name == "night":
        scene.view_settings.exposure = 0.38
        sun.energy = 0
        bg.inputs["Strength"].default_value = 0.13
        mix = scene.world.node_tree.nodes.get("Mix (Legacy)")
        if mix:
            mix.inputs[2].default_value = (0.095, 0.126, 0.163, 1)
        for source in bpy.data.lights:
            if source.type == "AREA":
                source.energy *= 0.102
        # Expose the lamp reflectors and sign as in the viewer's night setting.
        for material_name, strength in [("head", 84), ("destination", 4), ("display", 2), ("cove", 4)]:
            mat = bpy.data.materials[material_name]
            mat.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = strength
        canopy = material("canopy", (0.074, 0.074, 0.083))
        lamp = material("tube", (0.787, 0.847, 0.829))
        bsdf = lamp.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Emission Color"].default_value = (1, 0.931, 0.77, 1)
        bsdf.inputs["Emission Strength"].default_value = 6
        for y in (-4.4, 4.4):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(51, y, 5.226))
            bpy.context.object.dimensions = (171, 4.45, 0.154)
            bpy.context.object.data.materials.append(canopy)
            for x in range(-24, 137, 5):
                bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y * 0.699, 5.073))
                bpy.context.object.dimensions = (4.673, 0.212, 0.122)
                bpy.context.object.data.materials.append(lamp)
        for s in (-1, 1):
            light("POINT", (-0.09, 0.8 * s, 1.96), 6, (1, 0.42, 0.114), (0, 0, 0)).shadow_soft_size = 0.158
        light("AREA", (1.17, 0, 3.115), 4, (1, 0.84, 0.61), (1.943, 0, 1.938)).size = 1.8
        for x in range(-4, 130, 9):
            for s in (-1, 1):
                light("AREA", (x, s * 2.7, 5.104), 335, (0.93, 0.95, 1), (x, 0, 1.8)).size = 3.2
        scene.use_nodes = True
        tree = scene.node_tree
        glare = tree.nodes.new("CompositorNodeGlare")
        glare.glare_type = "FOG_GLOW"
        glare.threshold = 1.4
        glare.size = 8
        tree.links.new(tree.nodes["Render Layers"].outputs[0], glare.inputs[0])
        tree.links.new(glare.outputs[0], tree.nodes["Composite"].inputs[0])
    bpy.ops.render.render(write_still=True)
    if name == "interior":
        for obj in list(scene.objects):
            if obj.type == "LIGHT" and obj.data.type == "AREA" and obj.location.z < 4:
                bpy.data.objects.remove(obj, do_unlink=True)


if __name__ == "__main__":
    folder, out = map(Path, sys.argv[1:3])
    out.mkdir(parents=True, exist_ok=True)
    names = sys.argv[3:] or list(CAMERAS)
    for classic in (False, True):
        selection = [n for n in names if (n in ("classic", "profile", "detail", "low")) == classic]
        if selection:
            scene, bg, sun = setup(folder / ("10000-classic.glb" if classic else "10000.glb"))
            for name in sorted(selection, key=lambda n: n == "night"):
                shot(scene, bg, sun, name, out)
