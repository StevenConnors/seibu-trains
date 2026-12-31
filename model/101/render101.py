"""CPU proof renders from a raw export. Run with Python 3.11 + bpy 4.2."""

import os
import sys
import math
from pathlib import Path
import bpy
import mathutils

ROOT = Path(__file__).resolve().parents[2]
glb, out, *views = sys.argv[1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(Path(glb).resolve()))
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.samples = int(os.getenv("SPP", "5"))
sc.cycles.use_denoising = True
sc.cycles.max_bounces = 4
sc.render.resolution_x = int(os.getenv("SIZE", "960"))
sc.render.resolution_y = sc.render.resolution_x * 2 // 3
sc.render.image_settings.file_format = "PNG"
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
world = bpy.data.worlds.new("Light")
sc.world = world
world.use_nodes = True
nt = world.node_tree
sky = nt.nodes.new("ShaderNodeTexEnvironment")
sky.image = bpy.data.images.load(str(ROOT / "web/railway.hdr"))
mix = nt.nodes.new("ShaderNodeMixRGB")
path = nt.nodes.new("ShaderNodeLightPath")
mix.inputs[2].default_value = (0.69, 0.686, 0.66, 1)
nt.links.new(path.outputs["Is Camera Ray"], mix.inputs[0])
nt.links.new(sky.outputs["Color"], mix.inputs[1])
bg = nt.nodes["Background"]
nt.links.new(mix.outputs[0], bg.inputs[0])
bg.inputs[1].default_value = 0.95


def light(name, kind, energy, loc, color=(1, 1, 1)):
    obj = bpy.data.objects.new(name, bpy.data.lights.new(name, kind))
    obj.data.energy = energy
    obj.data.color = color
    sc.collection.objects.link(obj)
    obj.location = loc
    return obj


sun = light("sun", "SUN", 2.05, (0, 0, 0), (1, 0.942, 0.854))
sun.rotation_euler = (math.radians(51), math.radians(8), math.radians(-47))
sun.data.angle = 0.075


def material(name, color, metal):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bs = mat.node_tree.nodes["Principled BSDF"]
    bs.inputs["Base Color"].default_value = (*color, 1)
    bs.inputs["Metallic"].default_value = metal
    return mat


def cube(mat, loc, size):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.dimensions = size
    o.data.materials.append(mat)
    return o


# Scene only. Gauge, sleeper pitch and rail section from web/track.js.
steel = material("Rail", (0.35, 0.344, 0.336), 0.87)
iron = material("Iron", (0.149, 0.091, 0.066), 0.49)
stone = material("Concrete", (0.268, 0.245, 0.224), 0.03)
bed = material("Gravel", (0.206, 0.197, 0.186), 0.028)
nt = bed.node_tree
tc = nt.nodes.new("ShaderNodeTexCoord")
tex = nt.nodes.new("ShaderNodeTexImage")
tex.image = bpy.data.images.load(str(ROOT / "web/ballast.webp"))
nt.links.new(tc.outputs["Object"], tex.inputs[0])
nt.links.new(tex.outputs[0], nt.nodes["Principled BSDF"].inputs["Base Color"])
cube(bed, (38, 0, -0.31), (132, 6, 0.18))
for s in (-1, 1):
    for z, h, w, mat in [
        (-0.018, 0.036, 0.065, steel),
        (-0.085, 0.098, 0.017, iron),
        (-0.143, 0.018, 0.131, iron),
    ]:
        cube(mat, (38, 0.566 * s, z), (132, w, h))
sleeper = cube(stone, (-21, 0, -0.224), (0.225, 2.07, 0.118))
arr = sleeper.modifiers.new("Sleepers", "ARRAY")
arr.relative_offset_displace = (0.6 / 0.225, 0, 0)
arr.count = 203
cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
sc.collection.objects.link(cam)
sc.camera = cam
shots = {
    "front": ((-22, 0, 2.25), (0, 0, 2.044), 118),
    "quarter": ((-14, 5.81, 1.37), (8.53, 0, 2.43), 70),
    "side": ((9.79, -63, 2.42), (9.79, 0, 2.199), 103),
    "detail": ((-3.7, -3.4, 2.72), (0.37, -0.94, 1.863), 60),
    "inside": ((17.472, 0, 2.471), (1.63, 0, 1.891), 18),
    "night": ((-10.52, 14.36, 1.37), (5.96, 0, 2.92), 42),
    "roof": ((-14, -8.32, 8.29), (8.9, 0, 2.43), 46),
}
for name in views or list(shots):
    night = name == "night"
    sun.data.energy = 0.073 if night else 2.28
    bg.inputs[1].default_value = 0.059 if night else 1.13
    mix.inputs[2].default_value = (0.115, 0.157, 0.388, 1) if night else (0.773, 0.783, 0.789, 1)
    sc.use_nodes = night
    if night:
        tree = sc.node_tree
        glare = tree.nodes.new("CompositorNodeGlare")
        glare.glare_type = "FOG_GLOW"
        glare.threshold = 1.49
        glare.size = 7
        tree.links.new(tree.nodes["Render Layers"].outputs[0], glare.inputs[0])
        tree.links.new(glare.outputs[0], tree.nodes["Composite"].inputs[0])
    for key, power in [("head", 78), ("reflector", 22), ("board", 3.1), ("cove", 7.6)]:
        shader = bpy.data.materials[key].node_tree.nodes["Principled BSDF"]
        shader.inputs["Emission Strength"].default_value = power if night else 1
    lights = []
    if night:
        for s in (-1, 1):
            lights.append(light("beam", "SPOT", 354, (-0.061, s * 1.057, 1.667), (1, 0.681, 0.38)))
            lights[-1].rotation_euler = (
                mathutils.Vector((-1, 0, -0.229)).to_track_quat("-Z", "Y").to_euler()
            )
            lights[-1].data.spot_size = 0.643
            lights[-1].data.spot_blend = 0.82
        lights.append(light("crossing", "AREA", 327, (1.7, 3, 5.23), (1, 0.57, 0.297)))
        lights[-1].data.size = 5
        lights.append(light("overhead", "AREA", 414, (-2, -0.3, 6.12), (0.474, 0.597, 1)))
        lights[-1].data.size = 3
        lights.append(light("reflected", "POINT", 94, (-1.5, 3.3, 0.522), (0.486, 0.692, 1)))
        lights.append(light("street", "AREA", 604, (12, 5.96, 5.87), (0.417, 0.552, 1)))
        lights[-1].data.size = 8
    if name in ("front", "quarter", "detail"):
        lights.append(light("desk", "AREA", 4.6, (1, 0, 2.938), (0.739, 0.877, 1)))
        lights[-1].data.size = 1.29
    if night or name == "inside":
        for i in range(3, 79 if night else 20, 3):
            lights.append(
                light("ceiling", "AREA", 134 if night else 31, (i, 0, 3.055), (1, 0.979, 0.93))
            )
            lights[-1].data.size = 2
    loc, tgt, lens = shots[name]
    cam.location = loc
    cam.data.lens = lens
    cam.rotation_euler = (mathutils.Vector(tgt) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.render.filepath = str(Path(out, f"{name}.png").resolve())
    bpy.ops.render.render(write_still=True)
    for o in lights:
        bpy.data.objects.remove(o, do_unlink=True)

# Some Linux bpy 4.2 wheels crash while unloading Cycles at interpreter shutdown.
sys.stdout.flush()
os._exit(0)
