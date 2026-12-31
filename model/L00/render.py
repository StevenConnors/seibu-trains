"""Blender 3.0 EEVEE reference renders of the web-packed L00."""

import argparse
import math
from pathlib import Path
import subprocess
import sys
import tempfile

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[2]
VIEWS = {
    "front": ((-7.65, -.15, 2.03), (.55, 0, 1.78), 53),
    "front34": ((-6.9, -6.3, 3.35), (5.55, 0, 1.55), 39),
    "side": ((8, -18.5, 3.2), (8, 0, 1.55), 35),
    "detail": ((-2.8, -2.18, 1.47), (.98, -.63, .73), 42),
    "interior": ((7.82, .043, 1.91), (1.49, .027, 1.95), 22),
    "night": ((-6.8, -4.9, 2.10), (3.58, 0, 1.58), 44),
}


def aim(obj, target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat("-Z", "Y").to_euler()


def area(name, position, target, watts, extent, color):
    lamp = bpy.data.lights.new(name, "AREA")
    lamp.energy, lamp.shape, lamp.size, lamp.color = watts, "DISK", extent, color
    obj = bpy.data.objects.new(name, lamp)
    bpy.context.collection.objects.link(obj)
    obj.location = position
    aim(obj, target)
    return lamp


def local_light(name, kind, location, color, radius):
    lamp = bpy.data.lights.new(name, kind)
    lamp.color, lamp.shadow_soft_size = color, radius
    light = bpy.data.objects.new(name, lamp)
    bpy.context.collection.objects.link(light)
    light.location = location
    return light


def load_model(path):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    with tempfile.TemporaryDirectory() as work:
        png, compatible = (Path(work) / name for name in ("png.glb", "compatible.glb"))
        subprocess.run(["gltf-transform", "png", path, png, "--formats", "webp"], check=True)
        subprocess.run(["gltf-transform", "dequantize", png, compatible], check=True)
        bpy.ops.import_scene.gltf(filepath=str(compatible))


def stage(scene, size):
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 24
    scene.eevee.use_gtao = True
    scene.eevee.gtao_distance = .72
    scene.eevee.gtao_factor = 1.24
    scene.eevee.use_bloom = True
    scene.eevee.bloom_threshold = 1.14
    scene.eevee.bloom_intensity = .065
    scene.render.resolution_x, scene.render.resolution_y = size, size*2//3
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.world.use_nodes = True
    bpy.ops.mesh.primitive_plane_add(size=160, location=(0, 0, -.278))
    ground = bpy.data.materials.new("Studio floor")
    ground.diffuse_color = (.115, .128, .142, 1)
    bpy.context.object.data.materials.append(ground)

    bpy.ops.object.camera_add()
    scene.camera = bpy.context.object
    return scene.camera


def render(model, out, size, views):
    load_model(model)
    out.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    camera = stage(scene, size)
    world = scene.world.node_tree.nodes.get("Background")
    key = area("Broad skylight", (5.5, -7, 10), (5.5, 0, 0), 2600, 11, (1, .93, .83))
    fill = area("Front fill", (-6.4, -2.9, 5.3), (0, 0, 1.9), 960, 7, (.78, .87, 1))
    rim = area("Blue rim", (9, 8, 7), (7, 0, 1), 2900, 13, (.67, .80, 1))
    bounce = [area("Saloon cove bounce", (x, 0, 2.85), (x-.55, 0, 1.2), 0, 1.4, (1, .93, .82))
              for x in (2.51, 6.18, 10.28, 14.70, 18.8, 22.40, 27.48, 31.08)]
    cab_light = local_light("Cab instrument fill", "POINT", (.79, 0, 2.62), (.80, .90, 1), .21)
    points = [local_light("Cabin window spill", "POINT", (x, y, 2.38), (.89, .93, 1), .31)
              for x in (4.02, 6.32, 10.19, 12.50, 14.68, 18.65, 21.10, 23.40, 27.55, 29.55, 31.88)
              for y in (-.89, .89)]
    beams = []
    for y in (-1.036, 1.036):
        light = local_light("Low LED headlight beam", "SPOT", (.075, y, 1.314), (.76, .89, 1), .09)
        light.data.spot_size, light.data.spot_blend = math.radians(36), .72
        aim(light, (-5.5, y*.57, -.06))
        beams.append(light)
    for material in bpy.data.materials:
        if material.name in ("destination", "cove") or material.name.startswith("head."):
            nodes = material.node_tree.nodes if material.node_tree else []
            for node in nodes:
                if node.type == "BSDF_PRINCIPLED":
                    material["base_emission"] = node.inputs["Emission Strength"].default_value
    for name in views:
        location, target, lens = VIEWS[name]
        camera.location, camera.data.lens = location, lens
        camera.data.clip_start = .014
        aim(camera, target)
        night = name == "night"
        world.inputs["Color"].default_value = (.031, .045, .072, 1) if night else (.39, .44, .53, 1)
        world.inputs["Strength"].default_value = .28 if night else .60
        key.energy, fill.energy, rim.energy = (133, 75, 845) if night else (2600, 960, 2900)
        for lamp in bounce:
            lamp.energy = 110 if name == "interior" else (72 if night else 15)
        cab_light.data.energy = 47 if night else (16 if name == "interior" else 0)
        for light in points:
            light.data.energy = 30 if night else (12 if name == "interior" else 0)
        for light in beams:
            light.data.energy = 2100 if night else 0
        for material in bpy.data.materials:
            if "base_emission" in material:
                for node in material.node_tree.nodes:
                    if node.type == "BSDF_PRINCIPLED":
                        node.inputs["Emission Strength"].default_value = material["base_emission"] * (3.3 if night else 1)
        scene.render.filepath = str((out/f"{name}.png").resolve())
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--model", type=Path, default=ROOT / "public" / "models" / "L00.glb")
    args.add_argument("--out", type=Path, default=Path.home() / "l00-work" / "renders-v2")
    args.add_argument("--size", type=int, default=1200)
    args.add_argument("--views", choices=VIEWS, nargs="+", default=list(VIEWS))
    options = args.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
    render(options.model, options.out, options.size, options.views)
