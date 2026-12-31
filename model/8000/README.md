# Seibu 8000 series · 8103F

Procedural model of the six-car Seibu repaint: 8103, 8203, 8303,
8803, 8903, 8003. Four sliding-door pairs per side, painted ivory steel, baked
ichimatsu textures, longitudinal interiors, and position-specific roof and
underframe fittings. The raised pantograph reaches above the 4.04 m AC datum.
Door and window placement, the skirt, and equipment housings are photo-based
estimates. Track and stations are render scenery, not part of the GLBs.

The generator forks the 6000-series build, geometry, and running gear. Its
shared Laview GLB writer, finishes, and surface helpers are bundled here. The
model uses metres; local +X runs from the lead cab toward the train, with the
lead cab face at X=0 and the coupler projecting ahead of it. In glTF, +Y is up
and rail top is Y=0. The car groups are named `Car1` through `Car6`. The hero
keeps Car1 and 9.81 m of Car2's body; the cut is capped.

## Build

Python 3.10 with NumPy, SciPy, Pillow, and Shapely 2.1+; DejaVu Sans and IPA
Gothic fonts; Node 22 with `@gltf-transform/cli` 4.2.1 on PATH.

```sh
python3 model/8000/build.py
python3 model/8000/build.py --hero
```

The outputs are `public/models/8000.glb` and `public/models/8000-hero.glb`.
Packing converts textures to WebP and compresses quantized meshes with Meshopt.
Use `--raw PATH` with either command to skip web packing.

## Render

```sh
SAMPLES=18 blender -b -t 7 --python-exit-code 1 -P model/8000/render.py -- \
  public/models/8000.glb model/8000/renders
```

The Blender 4.2/Cycles script unwraps the web asset for Blender import and
lights it with the site's `public/assets/railway.hdr`. To render a subset,
append any of `front front34 side detail interior night`. The night shot is
a generated station lighting study, not a match to a verified night reference.

Generate the credited side-by-side PNGs from the rendered views and the source
register in `refs/8000/`:

```sh
python3 model/8000/compare.py
```

The plates are written to `model/8000/comparisons/`; source photographs and
comparison plates are not part of the integration branch.
