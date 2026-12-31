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

sys.path.insert(0, str(Path(__file__).resolve().parent))
from front_lights import HEAD_Y, HEAD_Z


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


def night_headlights():
    cab = bpy.data.objects["Car1"]
    lights = []
    for s in (-1, 1):
        name = f"Lead beam {s:+d}"
        at = (-0.025, s * HEAD_Y, HEAD_Z)
        data = light(name, "SPOT", at, 860, (1.0, 0.91, 0.75))
        data.spot_size = 0.30
        data.spot_blend = 0.68
        obj = bpy.data.objects[name]
        obj.rotation_euler = mathutils.Vector((-1, 0.045 * s, -0.11)).to_track_quat("-Z", "Y").to_euler()
        bpy.context.view_layer.update()
        pose = obj.matrix_world.copy()
        obj.parent = cab
        obj.matrix_world = pose
        lights.append(data)
    return lights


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


# Same rail-head width, gauge, pitch and rail height origin as web/track.js.
rail = material("Track", (0.201, 0.183, 0.162))
sleeper = material("Ties", (0.183, 0.169, 0.131))
ground = material("Base", (0.449, 0.427, 0.388))
cube(90, 0, -0.398, 316, 124, 0.167, ground)
for s in (-1, 1):
    for w, h, z in [(0.065, 0.034, -0.017), (0.016, 0.097, -0.0825), (0.132, 0.021, -0.1415)]:
        cube(90, s * 0.566, z, 253, w, h, rail)
for i in range(-16, 350):
    if i == -16:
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
    bounce("Horizon", (77, s * 5, 1.59), (270, 0.04, 2.657), (0.109, 0.081, 0.065))
    bounce("Gantry", (77, s * 5, 3.37), (270, 0.04, 0.157), (0.077, 0.069, 0.062))
    for x in range(12, 100, 14):
        bounce("Mast", (x, s * 5.13, 3.15), (0.39, 0.07, 5.3), (0.081, 0.083, 0.084))
bounce("Hood", (-6, 0, 4.57), (0.05, 18, 0.285), (0.022, 0.023, 0.022))
bounce("Sky", (-6, 0, 5.19), (0.05, 17, 0.863), (0.683, 0.843, 0.985))
bounce("Cable", (-6, 0, 5.32), (0.06, 19, 0.037), (0.011, 0.022, 0.024)).rotation_euler.x = 0.142

SHOTS = {
    "front": ((-34, 1.78, 2.18), (0, 0.08, 1.90), 273, 1240, 1240),
    "front34": ((-32, 11.5, 3.94), (5.6, 0, 2.05), 137, 1440, 960),
    "side": ((29.75, -47, 2.33), (29.75, 0, 2.16), 78, 1640, 460),
    "detail": ((-1.68, 1.33, 1.78), (0.111, 0.951, 1.291), 77, 1440, 960),
    "interior": ((22.24, -0.014, 2.38), (29, 0, 2.38), 16, 1440, 1080),
    "night": ((-16.5, 4.48, 2.47), (0.25, 0.15, 1.77), 108, 1440, 960),
}


def shot(name):
    loc, tgt, lens, width, height = SHOTS[name]
    night = name == "night"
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
            if node.type != "BSDF_PRINCIPLED":
                continue
            if mat.name == "silver":
                node.inputs["Anisotropic"].default_value = 0.54
            if mat.name == "windscreen":
                node.inputs["Alpha"].default_value = 0.975 if night else 0.9
            strength = ({"head": 25, "tail": 7, "destination": 11, "cove": 2.5}
                        if night else {"head": 0.02 if name == "detail" else 0.67,
                                       "tail": 0.45, "destination": 4, "cove": 2})
            if mat.name in strength:
                node.inputs["Emission Strength"].default_value = strength[mat.name]
    mix.inputs[2].default_value = (0.793, 0.791, 0.75, 1)
    if night:
        mix.inputs[2].default_value = (0.060, 0.088, 0.135, 1)
        beams = night_headlights()
        lamp = light("Canopy", "AREA", (1.65, 4.3, 4.794), 580, (0.84, 0.88, 1), (-0.87, 0, 0))
        lamp.size = 3.2
        lamp = light("Platform", "AREA", (-3.5, -2.8, 4.04), 180, (1, 0.906, 0.764), (0.5, 0.54, 0))
        lamp.size = 3
        lamp = light("Platform rim", "AREA", (7.2, 3.65, 4.47), 610, (0.902, 0.968, 1), (-0.86, 0, 0))
        lamp.size = 4
        sc.use_nodes = True
        tree = sc.node_tree
        tree.nodes.clear()
        source = tree.nodes.new("CompositorNodeRLayers")
        glare = tree.nodes.new("CompositorNodeGlare")
        glare.glare_type = "FOG_GLOW"
        glare.quality = "HIGH"
        glare.size = 7
        glare.threshold = 1.4
        output = tree.nodes.new("CompositorNodeComposite")
        tree.links.new(source.outputs[0], glare.inputs[0])
        tree.links.new(glare.outputs[0], output.inputs[0])

        # Narrow edge of platform, canopy lights behind the departing train.
        platform = material("Stone", (0.411, 0.386, 0.329))
        tactile = material("Tiles", (0.942, 0.615, 0.07))
        roof = material("Canopy steel", (0.087, 0.083, 0.073))
        platform_objects = [
            cube(31, 0, 5.137, 94, 0.016, 0.016, roof),
            cube(31, 0, 5.781, 94, 0.022, 0.022, roof),
            cube(31, -1.633, 1.112, 91, 0.152, 0.012, bpy.data.materials["white"]),
            cube(31, -4.211, 0.532, 91, 5.218, 1.151, platform),
            cube(31, -2.031, 1.112, 91, 0.292, 0.01, tactile),
            cube(31, -4.45, 5.28, 91, 6.213, 0.184, roof),
        ]
        for x in range(-14, 76):
            platform_objects.append(cube(x, -1.787, 1.111, 0.01, 0.531, 0.009, roof))
            for y in (-1.928, -2.018, -2.108):
                platform_objects.append(cube(x, y, 1.122, 0.995, 0.039, 0.012, tactile))
        for x in range(-10, 76, 8):
            platform_objects.append(cube(x, 0, 5.46, 0.012, 0.012, 0.644, roof))
            platform_objects.append(cube(x, -4.816, 3.105, 0.211, 0.26, 4.15, roof))
            platform_objects.append(cube(x, -4.315, 5.02, 0.198, 5.91, 0.247, roof))
            platform_objects.append(cube(x, -2.413, 4.842, 6.71, 0.214, 0.135, bpy.data.materials["cove"]))
    cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    cam.data.lens = lens
    sc.collection.objects.link(cam)
    cam.location = loc
    d = mathutils.Vector(tgt) - mathutils.Vector(loc)
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    sc.render.filepath = out + "_" + name + ".png"
    bpy.ops.render.render(write_still=True)
    if night:
        sc.use_nodes = False
        for obj in platform_objects:
            obj.hide_render = True
        for beam in beams:
            beam.energy = 0
        for key in ("Canopy", "Platform", "Platform rim"):
            bpy.data.lights[key].energy = 0


for name in args[2:] or SHOTS:
    shot(name)
