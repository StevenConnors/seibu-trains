# Seibu 20000 series · 20101F

Procedural first pass of the standard silver-and-blue ten-car set, with the Seibu-Shinjuku express display photographed on 20101F. All geometry and textures are generated locally from Python. The mesh writer and surface helpers are adapted from Laview; no separate Laview checkout is used.

## Build

Run from the site repository root. Requires Python 3.10+, NumPy, Pillow, Shapely 2.1+, embreex, DejaVu Sans Bold and IPA Gothic (Debian package `fonts-ipafont-gothic`), Node and `gltf-transform` on PATH.

```sh
python3 model/20000/build.py
python3 model/20000/build.py --hero
```

These commands bake contact occlusion and pack WebP textures and Meshopt geometry to `public/models/20000.glb` and `public/models/20000-hero.glb`. Only use `--quick` for previews. The hero stops 10 m into Car2. Geometry uses metres, +X along the train, rail-top zero, 1,067 mm gauge and the front of Car1 at the origin. In glTF, Y is up; the front coupler projects ahead of the body datum.

## Render

Blender 4.2+ with Cycles. The renderer reads the existing `public/assets/railway.hdr` and decodes the web model through `gltf-transform` before import.

```sh
mkdir -p ~/tools/seibu20000-renders/pass1
SAMPLES=12 SCALE=70 blender -b --python-exit-code 1 --python model/20000/render.py -- \
  public/models/20000.glb ~/tools/seibu20000-renders/pass1/20000
```

This renders front, quarter, side, detail, interior and night. Append a shot name to render it by itself. Interior and running-gear dimensions not available from published specifications are estimated from photos.
