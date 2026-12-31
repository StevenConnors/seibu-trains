# Seibu 40000 series · 40101F

The procedural model depicts the first long/cross 10-car set in cross-seat
mode. Build from the repository root with Python 3, NumPy, Pillow, Shapely
2.1+, DejaVu Sans Bold, IPA Gothic, and the glTF Transform CLI:

```sh
python3 model/40000/build.py
python3 model/40000/build.py --hero
gltf_validator -o public/models/40000.glb
gltf_validator -o public/models/40000-hero.glb
```

The full model and half-Car2 hero are published to `public/models/`. Each uses
embedded WebP and Meshopt. The authoring coordinates are longitudinal X,
lateral Y, and vertical Z; export maps the cab at the origin to glTF Y-up,
with the consist extending towards negative X.

```sh
blender -b --python-exit-code 1 --python model/40000/render40000.py -- front front34 side detail interior night
python3 model/40000/compare.py
```

Blender reads the packed GLB through glTF Transform and lights the six views
using `public/assets/railway.hdr`. Both scripts default to `/tmp/40000_pass1`.
The comparison tool also requires the separate `refs/40000/` photo set and
source register. Only the generated model assets belong under `public/`.
