"""Render the web asset or a --raw export in Blender 4.2."""

import os
import json
from pathlib import Path
import struct
import subprocess
import sys
import tempfile

import bpy
import mathutils


def import_train(path):
    # Blender 4.2 cannot read the web build's Meshopt buffers directly.
    with path.open("rb") as source:
        source.seek(12)
        length, _ = struct.unpack("<II", source.read(8))
        required = json.loads(source.read(length)).get("extensionsRequired", [])
    with tempfile.TemporaryDirectory() as tmp:
        if "EXT_meshopt_compression" in required:
            decoded = Path(tmp) / "decoded.glb"
            subprocess.run(["gltf-transform", "dequantize", path, decoded], check=True)
            path = decoded
        if "EXT_texture_webp" in required:
            png = Path(tmp) / "train.glb"
            subprocess.run(["gltf-transform", "png", path, png, "--formats", "webp"], check=True)
            path = png
        if "FINISHED" not in bpy.ops.import_scene.gltf(filepath=str(path)):
            raise RuntimeError("GLB import failed")


args = sys.argv[sys.argv.index("--") + 1 :]
glb, out = args[:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
import_train(Path(glb).resolve())
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.samples = int(os.environ.get("SAMPLES", 6))
sc.cycles.use_denoising = True
sc.cycles.max_bounces = 5
sc.cycles.transparent_max_bounces = 12
sc.render.resolution_percentage = int(os.environ.get("SCALE", 70))
sc.render.image_settings.file_format = "PNG"
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
w = bpy.data.worlds.new("Kanto")
sc.world = w
w.use_nodes = True
nodes = w.node_tree.nodes
links = w.node_tree.links
bg = nodes.get("Background")
env = nodes.new("ShaderNodeTexEnvironment")
env.image = bpy.data.images.load(str(Path(__file__).resolve().parents[2] / "public" / "assets" / "railway.hdr"))
mix = nodes.new("ShaderNodeMixRGB")
mix.inputs[2].default_value = (0.793, 0.791, 0.75, 1)
path = nodes.new("ShaderNodeLightPath")
links.new(path.outputs["Is Camera Ray"], mix.inputs[0])
links.new(env.outputs["Color"], mix.inputs[1])
links.new(mix.outputs["Color"], bg.inputs[0])


def light(name, kind, location, energy, color, angle=(0, 0, 0)):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = color
    obj = bpy.data.objects.new(name, data)
    sc.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = angle
    return data


sun = light("Sun", "SUN", (0, 0, 10), 2.1, (1, 0.961, 0.908), (0.61, -0.51, 0.2))
sun.angle = 0.093


def cube(x, y, z, dx, dy, dz, mat):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z))
    obj = bpy.context.object
    obj.dimensions = (dx, dy, dz)
    obj.data.materials.append(mat)
    return obj


def material(name, col):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*col, 1)
    return m


rail = material("Track", (0.201, 0.183, 0.162))
sleeper = material("Ties", (0.183, 0.169, 0.131))
ground = material("Base", (0.449, 0.427, 0.388))
cube(38, 0, -0.398, 170, 108, 0.167, ground)
for s in (-1, 1):
    for w, h, z in [(0.065, 0.034, -0.017), (0.016, 0.097, -0.0825), (0.132, 0.021, -0.1415)]:
        cube(38, s * 0.566, z, 120, w, h, rail)
for i in range(-30, 157):
    if i == -30:
        tie = cube(0.6 * i, 0, -0.233, 0.209, 2.06, 0.162, sleeper)
    else:
        obj = tie.copy()
        obj.location.x = 0.6 * i
        sc.collection.objects.link(obj)


# Long black flags and strips of sky for the fluted steel and glass.
# Only specular rays see these studio cards.
def bounce(name, position, size, color):
    obj = cube(*position, *size, material(name, color))
    obj.visible_shadow = obj.visible_camera = obj.visible_diffuse = False
    obj.visible_transmission = False
    return obj


for s in (-1, 1):
    bounce("Horizon", (38, s * 5, 1.59), (117, 0.04, 2.657), (0.109, 0.081, 0.065))
    bounce("Gantry", (38, s * 5, 3.37), (117, 0.04, 0.157), (0.077, 0.069, 0.062))
    for x in range(12, 100, 14):
        bounce("Mast", (x, s * 5.13, 3.15), (0.39, 0.07, 5.3), (0.081, 0.083, 0.084))
bounce("Hood", (-6, 0, 4.57), (0.05, 18, 0.285), (0.022, 0.023, 0.022))
bounce("Sky", (-6, 0, 5.19), (0.05, 17, 0.863), (0.683, 0.843, 0.985))
bounce("Cable", (-6, 0, 5.32), (0.06, 19, 0.037), (0.011, 0.022, 0.024)).rotation_euler.x = 0.142

SHOTS = {
    "front": ("01", (-36, 0, 2.02), (0, 0, 2.02), 279, 1200, 1200),
    "quarter": ("02", (-30, -10.6, 3.58), (6.6, -0.56, 2.17), 83, 1440, 960),
    "side": ("03", (9.775, -55, 2.02), (9.775, 0, 2.02), 92, 1900, 530),
    "detail": ("04", (-2.9, 2.11, 1.84), (0.17, 0.72, 1.25), 55, 1440, 960),
    "interior": ("05", (3.8, -0.025, 2.42), (11, 0.03, 2.41), 16.5, 1440, 960),
    "night": ("06", (-14, 4.9, 2.83), (2.98, 0.75, 1.94), 52, 1440, 960),
    "night-rear": ("06", (91, -2.1, 2.02), (79.55, 0, 1.81), 97, 640, 680),
}


def shot(name, output=None):
    order, loc, tgt, lens, width, height = SHOTS[name]
    night = name.startswith("night")
    interior = name == "interior"
    sc.render.resolution_x = width
    sc.render.resolution_y = height
    sun.energy = 0 if night else (6.7 if interior else 2.4)
    bpy.data.objects["Sun"].rotation_euler = (1.005, -0.35, -0.18) if interior else (0.51, -0.613, 0.21)
    bg.inputs[1].default_value = 0.104 if night else (2.3 if interior else 1.15)
    sc.view_settings.exposure = 1.241 if interior else 0.183
    links.new(env.outputs["Color"] if interior else mix.outputs["Color"], bg.inputs[0])
    # Mirror the Laview viewer's night emissive intensity controls.
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        for node in mat.node_tree.nodes:
            if node.type == "BSDF_PRINCIPLED" and mat.name in ("head", "tail", "destination", "cove"):
                strength = (
                    {"head": 22, "tail": 11, "destination": 16, "cove": 3.5}
                    if night
                    else {"head": 10, "tail": 2, "destination": 2, "cove": 2}
                )
                node.inputs["Emission Strength"].default_value = strength[mat.name]
    mix.inputs[2].default_value = (0.793, 0.791, 0.75, 1)
    if night:
        mix.inputs[2].default_value = (0.248, 0.317, 0.452, 1)
        lamp = light("Canopy", "AREA", (6.4, 2.94, 4.794), 430, (0.84, 0.88, 1), (-0.65, 0, 0))
        lamp.size = 3.2
        lamp = light("Platform", "AREA", (-2, -2.8, 4.04), 100, (1, 0.906, 0.764), (0.5, 0.54, 0))
        lamp.size = 3
        lamp = light("Cab", "AREA", (0.96, 0, 3.104), 45, (0.862, 1, 0.937))
        lamp.size = 1
        lamp = light("Platform rim", "AREA", (15.84, 2.715, 4.47), 290, (0.902, 0.968, 1), (-0.413, 0, 0))
        lamp.size = 4
        sc.use_nodes = True
        tree = sc.node_tree
        tree.nodes.clear()
        source = tree.nodes.new("CompositorNodeRLayers")
        glare = tree.nodes.new("CompositorNodeGlare")
        glare.glare_type = "FOG_GLOW"
        glare.quality = "HIGH"
        glare.size = 7
        glare.threshold = 1.5
        glare.mix = -0.35
        composite = tree.nodes.new("CompositorNodeComposite")
        tree.links.new(source.outputs[0], glare.inputs[0])
        tree.links.new(glare.outputs[0], composite.inputs[0])

        if name == "night-rear":
            lamp = light("Rear platform", "AREA", (82.9, -3.0, 4.93), 380, (0.86, 0.91, 1), (0.45, 0.49, 0))
            lamp.size = 4.5
        else:
            for s in (-1, 1):
                direction = mathutils.Vector((-1, -s*0.08, -0.20))
                lamp = light("Headlight beam", "SPOT", (-0.04, s*1.03, 1.687), 485,
                             (1.0, 0.90, 0.77), direction.to_track_quat("-Z", "Y").to_euler())
                lamp.spot_size = 0.44
                lamp.spot_blend = 0.65
        for x in (3.5, 7.9, 12.3, 16.7, 22.5, 26.9, 72.0, 76.5):
            lamp = light("Saloon", "AREA", (x, 0, 3.215), 48, (1, 0.87, 0.73))
            lamp.shape = "RECTANGLE"
            lamp.size = 2.6
            lamp.size_y = 0.58
    cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    cam.data.lens = lens
    sc.collection.objects.link(cam)
    cam.location = loc
    d = mathutils.Vector(tgt) - mathutils.Vector(loc)
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    sc.render.filepath = str(output or Path(out) / f"{order}_{name}.png")
    bpy.ops.render.render(write_still=True)
    if night:
        sc.use_nodes = False
        for data in bpy.data.lights:
            if data != sun:
                data.energy = 0


def night_comparison():
    with tempfile.TemporaryDirectory() as tmp:
        lead, rear = Path(tmp) / "lead.png", Path(tmp) / "rear.png"
        shot("night", lead)
        shot("night-rear", rear)
        output = Path(out) / "06_night.png"
        subprocess.run(["python", "-c", """
import sys
from PIL import Image, ImageOps
with Image.open(sys.argv[1]) as lead, Image.open(sys.argv[2]) as rear:
    size = (round(lead.width * 0.23), round(lead.height * 0.38))
    inset = ImageOps.expand(ImageOps.fit(rear.convert("RGB"), size), border=2, fill="#8191a3")
    lead.paste(inset, (lead.width - inset.width - 12, 12))
    lead.save(sys.argv[3])
""", str(lead), str(rear), str(output)], check=True)
        print(f"Saved: '{output}'", flush=True)


Path(out).mkdir(parents=True, exist_ok=True)
for name in args[2:] or ["front", "quarter", "side", "detail", "interior", "night"]:
    if name == "night":
        night_comparison()
    else:
        shot(name)
