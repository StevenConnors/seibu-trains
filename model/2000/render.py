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
out = Path(out).resolve()
out.mkdir(parents=True, exist_ok=True)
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
if os.environ.get("HDR"):
    env = nodes.new("ShaderNodeTexEnvironment")
    env.image = bpy.data.images.load(os.environ["HDR"])
else:
    env = nodes.new("ShaderNodeRGB")
    env.outputs["Color"].default_value = (0.58, 0.65, 0.76, 1)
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


# Match the viewer's rail gauge and rail-top origin.
rail = material("Track", (0.201, 0.183, 0.162))
sleeper = material("Ties", (0.183, 0.169, 0.131))
ground = material("Base", (0.449, 0.427, 0.388))
cube(90, 0, -0.398, 316, 124, 0.167, ground)
for s in (-1, 1):
    for w, h, z in [(0.065, 0.036, -0.018), (0.020, 0.086, -0.079), (0.134, 0.021, -0.1325)]:
        cube(80, s * 0.566, z, 193, w, h, rail)
for i in range(-16, 350):
    if i == -16:
        tie = cube(0.565 * i, 0, -0.2215, 0.224, 2.06, 0.157, sleeper)
    else:
        obj = tie.copy()
        obj.location.x = 0.565 * i
        sc.collection.objects.link(obj)


# Long black flags and strips of sky for the fluted steel and glass.
# Only specular rays see these studio cards.
def bounce(name, position, size, color):
    obj = cube(*position, *size, material(name, color))
    obj.visible_shadow = obj.visible_camera = obj.visible_diffuse = False
    obj.visible_transmission = False
    return obj


for s in (-1, 1):
    bounce("Horizon", (77, s * 5, 1.59), (270, 0.04, 2.657), (0.109, 0.081, 0.065))
    bounce("Gantry", (77, s * 5, 3.37), (270, 0.04, 0.157), (0.077, 0.069, 0.062))
    for x in range(12, 100, 14):
        bounce("Mast", (x, s * 5.13, 3.15), (0.39, 0.07, 5.3), (0.081, 0.083, 0.084))
bounce("Hood", (-6, 0, 4.57), (0.05, 18, 0.285), (0.022, 0.023, 0.022))
bounce("Sky", (-6, 0, 5.19), (0.05, 17, 0.863), (0.683, 0.843, 0.985))
bounce("Cable", (-6, 0, 5.32), (0.06, 19, 0.037), (0.011, 0.022, 0.024)).rotation_euler.x = 0.142

REAR = 159.5585
SHOTS = {
    "front": ((-26, 1.21, 2.13), (0, 0.04, 1.91), 177, 1100, 1100),
    "front34": ((-23, 13.8, 4.2), (2.25, 1.0, 2.08), 79, 1440, 950),
    "side": ((29.78, 54, 2.61), (29.78, 0, 2.48), 79, 1680, 390),
    "detail": ((-4.22, 1.83, 1.87), (-0.015, 0.29, 1.47), 51, 1300, 930),
    "interior": ((2.9, -0.013, 2.42), (16, 0, 2.32), 15.5, 1350, 950),
    "night": ((REAR + 6.4, 2.04, 2.81), (REAR - 0.28, 0.046, 2.017), 40, 990, 1300),
}


def shot(name):
    loc, tgt, lens, width, height = SHOTS[name]
    night = name == "night"
    interior = name == "interior"
    sc.render.resolution_x = width
    sc.render.resolution_y = height
    sun.energy = 0 if night else (3.85 if interior else 2.60)
    bpy.data.objects["Sun"].rotation_euler = (1.005, -0.35, -0.18) if interior else (0.51, -0.613, 0.21)
    bg.inputs[1].default_value = 0.135 if night else (1.32 if interior else 1.0)
    sc.view_settings.exposure = 0.65 if interior else 0.12
    links.new(env.outputs["Color"] if interior else mix.outputs["Color"], bg.inputs[0])
    # Mirror the Laview viewer's night emissive intensity controls.
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        for node in mat.node_tree.nodes:
            if node.type == "BSDF_PRINCIPLED" and mat.name in ("head", "tail", "destination", "display", "cove"):
                strength = (
                    {"head": 9, "tail": 2.7, "destination": 1.6, "display": 1.6, "cove": 3.0}
                    if night
                    else {"head": 3.0, "tail": 0.6, "destination": 0.24, "display": 0.35, "cove": 1.32}
                )
                node.inputs["Emission Strength"].default_value = strength[mat.name]
    mix.inputs[2].default_value = (0.793, 0.791, 0.75, 1)
    if night:
        mix.inputs[2].default_value = (0.248, 0.317, 0.452, 1)
        lamp = light("Canopy", "AREA", (REAR + 0.06, 2.94, 4.794), 325, (0.91, 0.94, 1), (-0.65, 0, 0))
        lamp.size = 3.2
        lamp = light("Platform", "AREA", (REAR + 3.5, -2.8, 4.04), 167, (1, 0.906, 0.764), (0.5, 0.54, 0))
        lamp.size = 3
        lamp = light("Cab", "AREA", (REAR - 0.45, 0, 3.104), 16, (1, 0.983, 0.88))
        lamp.size = 1
        lamp = light("Platform rim", "AREA", (REAR - 3.64, 2.715, 4.47), 225, (0.902, 0.968, 1), (-0.413, 0, 0))
        lamp.size = 4
        saloon_light_names = []
        for i, x in enumerate((4.2, 7.0, 10.5, 14.0, 17.5)):
            light_name = f"Saloon {i}"
            saloon_light_names.append(light_name)
            lamp = light(light_name, "AREA", (REAR - x, 0, 3.305), 28, (1, 0.960, 0.857))
            lamp.size = 1.45
        sc.use_nodes = True
        tree = sc.node_tree
        tree.nodes.clear()
        source = tree.nodes.new("CompositorNodeRLayers")
        glare = tree.nodes.new("CompositorNodeGlare")
        glare.glare_type = "FOG_GLOW"
        glare.quality = "HIGH"
        glare.size = 7
        glare.threshold = 1.42
        glare.mix = -0.64
        output = tree.nodes.new("CompositorNodeComposite")
        tree.links.new(source.outputs[0], glare.inputs[0])
        tree.links.new(glare.outputs[0], output.inputs[0])

        # Narrow edge of platform, canopy lights behind the departing train.
        platform = material("Stone", (0.411, 0.386, 0.329))
        tactile = material("Tiles", (0.942, 0.615, 0.07))
        roof = material("Canopy steel", (0.087, 0.083, 0.073))
        platform_objects = [
            cube(162, 0, 5.137, 126, 0.016, 0.016, roof),
            cube(162, 0, 5.781, 126, 0.022, 0.022, roof),
            cube(162, 1.71, 1.112, 117, 0.152, 0.012, material("Edge", (0.78, 0.78, 0.77))),
            cube(162, 4.211, 0.532, 117, 5.378, 1.151, platform),
            cube(162, 2.031, 1.112, 117, 0.292, 0.01, tactile),
            cube(162, 4.45, 5.28, 117, 6.213, 0.184, roof),
        ]
        for x in range(105, 221):
            platform_objects.append(cube(x, 1.787, 1.111, 0.01, 0.531, 0.009, roof))
            for y in (1.928, 2.018, 2.108):
                platform_objects.append(cube(x, y, 1.122, 0.995, 0.039, 0.012, tactile))
        for x in range(115, 221, 8):
            platform_objects.append(cube(x, 0, 5.46, 0.012, 0.012, 0.644, roof))
            platform_objects.append(cube(x, 4.816, 3.105, 0.211, 0.26, 4.15, roof))
            platform_objects.append(cube(x, 4.315, 5.02, 0.198, 5.91, 0.247, roof))
            platform_objects.append(cube(x, 2.413, 4.842, 6.71, 0.214, 0.135, bpy.data.materials["cove"]))
    cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    cam.data.lens = lens
    sc.collection.objects.link(cam)
    cam.location = loc
    d = mathutils.Vector(tgt) - mathutils.Vector(loc)
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    sc.render.filepath = str(out / (name + ".png"))
    bpy.ops.render.render(write_still=True)
    if night:
        sc.use_nodes = False
        for obj in platform_objects:
            obj.hide_render = True
        for key in ("Canopy", "Platform", "Cab", "Platform rim", *saloon_light_names):
            bpy.data.lights[key].energy = 0


for name in args[2:] or SHOTS:
    shot(name)
