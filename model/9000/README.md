# Seibu 9000 series · 9102F

The four-car Tamako Line set is 9102 / 9202 / 9902 / 9002. The GLB uses metres, +X down the train, Y up and Y = 0 at the railhead. The front body plane is at X = 0; the coupler projects ahead. The hero keeps the lead car and clips 9202 at its body midpoint.

The builder forks the 6000 pipeline and includes the Laview geometry helpers and GLB writer it uses. It needs Python 3.10+, NumPy 2.2.6, SciPy 1.15.3, Pillow 12.3.0, Shapely 2.1.2, embreex 4.4.0.post1, glTF Transform CLI 4.2.1 on PATH, and the DejaVu Sans and IPA Gothic fonts. Run these commands from the repository root:

```sh
python model/9000/build.py
python model/9000/build.py --hero
blender -b -t 8 --python-exit-code 1 -P model/9000/render.py -- public/models/9000.glb model/9000/renders
python model/9000/compare.py /tmp/seibu9000_comparisons
```

`--raw file.glb` skips web packing; `--quick` skips contact shading. The renderer uses Blender 4.2, Cycles and the site's railway HDR. Track and platform are part of the render scene only.

The comparison script uses the local photographs and author/licence entries in `refs/9000/SOURCES.md`. Keep these plates outside the repository.
