# Seibu 4000 series and Type 52

Run from the Laview repository root. This generator uses the parent model directory's GLB writer, material palette, mesh helpers, bogies, pantograph and gangways. The paint and interior textures are generated in memory.

Tested with Python and NumPy 2.2.6, Pillow 12.3.0, SciPy 1.15.3, Shapely 2.1.2 and embreex 4.4.0.post1. Install DejaVu Sans and Serif and the WenQuanYi Zen Hei font at the path used by `model/finishes.py`. For packing, put `gltf-transform` from `@gltf-transform/cli@4.2.1` on PATH with Node 22.

```sh
python model/4000/build.py
python model/4000/build.py --hero
python model/4000/build.py --dining
python model/4000/build.py --dining --hero
```

Outputs default to `web/`. Use `--out DIR` to redirect them. For an unpacked preview use `--quick --raw preview.glb` to skip vertex occlusion and compression.

Coordinates follow the shared generator. In glTF, X increases down the train, Y is up, and the rail runs at Y = 0. The flat cab face is at X = 0 with the coupler projecting forward. The 20 m spacing is measured between corresponding points on cars. Car4 is turned around at its cab end. Each hero cuts Car2 at 10.585 m and closes the cut with a plain cap. Use the existing MeshoptDecoder setup and a WebP-capable browser. See `refs/4000/SOURCES.md` for dimensions, colour estimates and photographic credits.
