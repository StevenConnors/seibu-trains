# Seibu 30000 series · 30101F

The procedural pipeline builds the standard-livery ten-car Smile Train. It uses local geometry helpers from the 6000 and Laview pipelines; the original archive is not needed. Run from this directory with Python 3.10+, NumPy, SciPy, Pillow, Shapely 2.1+, embreex, and Node 22 with @gltf-transform/cli 4.2.1 on PATH. The artwork uses DejaVu Sans and IPA Gothic (Linux system fonts).

```sh
python3 build.py
python3 build.py --hero
```

The WebP and Meshopt outputs are written to `../../public/models/30000.glb` and `../../public/models/30000-hero.glb`. Use `--quick` to skip contact shading and `--raw preview.glb` to skip packing.

The train runs along +X; glTF Y is up and the railhead is at Y=0. Track gauge is 1,067 mm and the cab nose starts at X=0; the coupler projects forward. Car10 faces the opposite way. The hero includes Car1 and Car2 cut 9.75 m into its body. The folded pantographs are on Car2, Car5 and Car8.

```sh
mkdir -p "$HOME/30000-final"
SCALE=85 SAMPLES=18 blender -b -t 8 --python-exit-code 1 -P render.py -- ../../public/models/30000.glb "$HOME/30000-final/render"
python3 compare.py "$HOME/30000-final/render"
```

Blender 4.2 uses the site's railway HDRI and AgX, and builds the track and lighting outside the web model. Comparisons use the local research images from `refs/30000/`. The night reference is for private review only; see the source register for licences.
