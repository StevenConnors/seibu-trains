# Seibu L00 · Lions set

From the repository root, with Python 3, NumPy, Pillow, Fontconfig, the IPA Gothic
and DejaVu fonts, and glTF Transform CLI 4.5 on PATH:

```sh
python3 model/L00/build.py
python3 model/L00/build.py --hero
```

The exports use metres. The leading coupler starts at X = 0, the cars extend
along +X, and the concrete running surface is at glTF Y = 0. This four-car
set has 8.50 m car pitch (8.10 m bodies with 0.40 m inter-car gaps). The hero
cut exposes the section through Car 2 at X = 12.8 m.

Render all six views from the packed full model with Blender 3.0.1 and EEVEE:

```sh
blender -b --python-use-system-env --python model/L00/render.py -- --out "$HOME/l00-work/renders-v2"
python3 model/L00/compare.py
```

The render script decodes meshopt, converts WebP textures to PNG, and
dequantizes the packed geometry into a temporary file for Blender's older
glTF importer. Signs and graphics are drawn procedurally from references;
they are not photo projections. The comparison script expects the local
reference photos under `refs/L00/` and writes the credited plates outside the
repository.
