"""Render the six 8103F reference views in Blender 4.2 / Cycles."""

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
SHOTS = {
    "front": ((-30, -.84, 2.22), (0, 0, 2.06), 209, 1100, 950),
    "front34": ((-11.6, -4.94, 2.65), (4.2, -.45, 2.22), 54, 1320, 880),
    "side": ((50.0, -20.6, 4.11), (69.15, 0, 2.33), 54, 1320, 880),
    "detail": ((56.4, -8, 5.65), (63.16, 0, 4.24), 72, 1100, 760),
    "interior": ((62.35, 0, 2.49), (74.0, 0, 2.37), 17, 1320, 880),
    "night": ((129, -4.23, 2.56), (116.1, -.18, 2.18), 55, 1320, 880),
}


def import_train(path):
    with path.open("rb") as source:
        source.seek(12)
        size, _ = struct.unpack("<II", source.read(8))
        used = json.loads(source.read(size)).get("extensionsUsed", [])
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


def cube(name, position, dimensions, material):
    bpy.ops.mesh.primitive_cube_add(size=1, location=position)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    obj.data.materials.append(material)
    return obj


def material(name, color, metallic=0, rough=.6):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = rough
    return m


def track(scene):
    rail = material("Rail steel", (.21, .166, .135), .72, .37)
    tie = material("Tie concrete", (.24, .218, .182))
    ballast = material("Ballast", (.282, .244, .199), rough=.93)
    nodes = ballast.node_tree.nodes
    links = ballast.node_tree.links
    shader = nodes.get("Principled BSDF")
    uv = nodes.new("ShaderNodeTexCoord")
    vor = nodes.new("ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 26
    links.new(uv.outputs["Object"], vor.inputs["Vector"])
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = (.086, .067, .052, 1)
    ramp.color_ramp.elements[1].color = (.337, .286, .242, 1)
    links.new(vor.outputs["Color"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], shader.inputs["Base Color"])
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Distance"].default_value = .036
    links.new(vor.outputs["Distance"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], shader.inputs["Normal"])
    cube("Ground", (57, 0, -.485), (250, 100, .20), material("Backdrop", (.353, .329, .292)))
    section = [(-2.05, -.390), (-1.99, -.363), (-1.75, -.277), (-1.59, -.251),
               (1.59, -.251), (1.75, -.277), (1.99, -.363), (2.05, -.390)]
    count = len(section)
    vertices = [(x, y, z) for x in (-39, 153) for y, z in section]
    faces = [(i, count + i, count + i + 1, i + 1) for i in range(count - 1)]
    mesh = bpy.data.meshes.new("Ballast shoulder")
    mesh.from_pydata(vertices, [], faces)
    bed = bpy.data.objects.new("Ballast bed", mesh)
    bed.data.materials.append(ballast)
    scene.collection.objects.link(bed)
    for s in (-1, 1):
        for w, h, z in ((.065, .034, -.017), (.017, .097, -.0825), (.132, .021, -.1415)):
            cube("Rail", (57, s * .566, z), (181, w, h), rail)
    sleeper = cube("Tie", (-16, 0, -.224), (.229, 2.015, .128), tie)
    for i in range(1, 267):
        obj = sleeper.copy()
        obj.location.x += .59 * i
        scene.collection.objects.link(obj)


def make_world(scene):
    world = bpy.data.worlds.new("Railway HDR")
    world.use_nodes = True
    scene.world = world
    nodes, links = world.node_tree.nodes, world.node_tree.links
    environment = nodes.new("ShaderNodeTexEnvironment")
    environment.image = bpy.data.images.load(str(ROOT / "public" / "assets" / "railway.hdr"))
    background = nodes.get("Background")
    camera = nodes.new("ShaderNodeLightPath")
    mix = nodes.new("ShaderNodeMixRGB")
    links.new(camera.outputs["Is Camera Ray"], mix.inputs[0])
    links.new(environment.outputs["Color"], mix.inputs[1])
    links.new(mix.outputs["Color"], background.inputs["Color"])
    return background, mix


def light(scene, name, kind, position, target, power, color, size=1):
    data = bpy.data.lights.new(name, kind)
    data.energy, data.color = power, color
    if kind == "AREA":
        data.shape, data.size = "DISK", size
    elif kind == "SUN":
        data.angle = size
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.location = position
    obj.rotation_euler = (Vector(target) - Vector(position)).to_track_quat("-Z", "Y").to_euler()
    return obj


def night_scene(scene):
    st = material("Platform concrete", (.254, .235, .218))
    yellow = material("Tactile strip", (.326, .206, .039))
    dark = material("Canopy", (.071, .078, .081), .4)
    slate = material("Edge marking", (.55, .544, .479))
    group = [
        cube("Platform", (102, -4.15, .47), (69, 5.26, 1.08), st),
        cube("Platform edge", (102, -1.544, 1.015), (69, .121, .026), slate),
        cube("Tactile strip", (102, -1.891, 1.022), (69, .298, .025), yellow),
        cube("Canopy", (102, -4.25, 4.84), (67, 5.24, .24), dark),
    ]
    for x in range(73, 130, 7):
        group.append(cube("Canopy post", (x, -5.46, 2.85), (.162, .19, 3.78), dark))
        group.append(light(scene, "Canopy light", "AREA", (x, -3.45, 4.57), (x, -2.7, 1.16),
                           150, (.84, .89, 1), 2.2))
    for x in (*range(84, 99, 3), *range(103, 117, 3)):
        group.append(light(scene, "Saloon spill", "AREA", (x, -.36, 2.88), (x, -2.2, 1.23),
                           60, (1, .79, .56), .75))
    group.append(light(scene, "Canopy end light", "AREA", (121.5, -2.8, 4.64),
                       (119.4, -.25, 2.45), 285, (.90, .92, 1), 2.6))
    return group


def interior_lights(scene):
    return [light(scene, "Interior overhead fill", "AREA", (x, 0, 3.19), (x + .3, 0, 1.2),
                  19, (1, .954, .881), 1.5) for x in range(61, 80, 2)]


def set_emission(night, interior):
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        name = mat.name.split(".")[0]
        value = {
            "head": 8 if night else 1.7, "tail": 8.8 if night else 1.2,
            "destination": 3.0 if night else 1.5, "cove": 6.0 if night else 4.2 if interior else 1.65,
        }.get(name)
        if value is not None:
            for node in mat.node_tree.nodes:
                if node.type == "BSDF_PRINCIPLED":
                    node.inputs["Emission Strength"].default_value = value


def shot(scene, name, out, world, sun, indoor, nighttime):
    position, target, lens, width, height = SHOTS[name]
    night, interior = name == "night", name == "interior"
    for group, visible in ((indoor, interior), (nighttime, night)):
        for obj in group:
            obj.hide_render = not visible
    background, mix = world
    background.inputs["Strength"].default_value = .061 if night else .9 if interior else 1.06
    mix.inputs[2].default_value = (.075, .107, .171, 1) if night else (.76, .779, .782, 1)
    sun.data.energy = 0 if night else 1.52
    set_emission(night, interior)
    scene.view_settings.exposure = .40 if interior else .07
    scene.use_nodes = night
    if night:
        tree = scene.node_tree
        tree.nodes.clear()
        source = tree.nodes.new("CompositorNodeRLayers")
        glare = tree.nodes.new("CompositorNodeGlare")
        glare.glare_type, glare.quality, glare.threshold = "FOG_GLOW", "HIGH", 2.4
        output = tree.nodes.new("CompositorNodeComposite")
        tree.links.new(source.outputs["Image"], glare.inputs["Image"])
        tree.links.new(glare.outputs["Image"], output.inputs["Image"])
    camera = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    scene.collection.objects.link(camera)
    camera.location = position
    camera.rotation_euler = (Vector(target) - Vector(position)).to_track_quat("-Z", "Y").to_euler()
    camera.data.lens = lens
    camera.data.clip_end = 400
    scene.camera = camera
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.filepath = str(out / (name + ".png"))
    bpy.ops.render.render(write_still=True)


def main():
    args = sys.argv[sys.argv.index("--") + 1:]
    path, out = map(Path, args[:2])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import_train(path.resolve())
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.render.image_settings.file_format = "PNG"
    scene.render.resolution_percentage = int(os.environ.get("SCALE", 100))
    scene.cycles.samples = int(os.environ.get("SAMPLES", 22))
    scene.cycles.adaptive_threshold = .07
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 7
    scene.cycles.transparent_max_bounces = 9
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    out.mkdir(parents=True, exist_ok=True)
    track(scene)
    world = make_world(scene)
    sun = light(scene, "Sun", "SUN", (-13, -19, 21), (1, 0, 0), 1.52, (1, .955, .886), .15)
    indoor = interior_lights(scene)
    nighttime = night_scene(scene)
    for name in args[2:] or SHOTS:
        shot(scene, name, out.resolve(), world, sun, indoor, nighttime)


if __name__ == "__main__":
    main()
