# Seibu 6000 series · 6116F

Overlay the archive at the root of the Laview checkout. The generator imports the existing GLB writer, geometry helpers and finishes from the parent model directory. The renderer uses the viewer's railway HDR panorama.

Run from this directory. The build used Python 3.10, NumPy 2.2.6, SciPy 1.15.3, Pillow 12.3.0, Shapely 2.1.2, embreex 4.4.0.post1, Node 22 and @gltf-transform/cli 4.2.1. Put gltf-transform on PATH. The decal sheet and credits use DejaVu Sans and IPA Gothic at /usr/share/fonts/opentype/ipafont-gothic/ipag.ttf.

```sh
python build.py
python build.py --hero
```

Both outputs go to the existing web directory. The preview options `--quick` and `--raw preview.glb` skip occlusion and packing respectively. The brushed metal and cloth use repeating UVs, so gltf-transform leaves those texture coordinates unquantized.

The cab face crease of Car1 is at x = 0. Its coupler projects about 0.21 m forward. In glTF the train runs along +X, Y is up and the railhead is at Y = 0. The wheel flanges project below it. Car10 is reversed. The hero cuts Car2 at its midpoint, 9.75 m from the start of that body.

To reproduce the comparisons, use Blender 4.2 with Cycles and an output prefix in a writable directory.

```sh
SCALE=93 SAMPLES=27 blender -b -t 12 --python-exit-code 1 -P render6000.py -- ../../web/6000.glb /tmp/series6000 night detail side quarter front interior
python compare.py /tmp/series6000
```

The rail, lighting, studio reflection cards and night platform belong to the render scene. The model embeds the glazing, cab and interior lights, signs and material maps. The night view features the tail lamps of car 6016. See the source register in refs/6000 for the photographic credits and individual licences.
