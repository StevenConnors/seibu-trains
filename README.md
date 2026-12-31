# Seibu trains

A bilingual static railway encyclopedia for Seibu Railway rolling stock.

## Build

Node.js 20 or newer is required.

```sh
npm install
npm run build
```

The generated site is written to `dist/`. The app itself has no runtime package dependency; Three.js 0.160.0 and its loaders are vendored under `assets/vendor/three`.

The compact Laview homepage model keeps the lead and second cars, simplifies the
geometry, and uses Meshopt compression. The home renderer clips the second car
to show roughly half. Recreate it from the full source GLB with:

```sh
npm run build:hero
```

Train dossiers live in `content/`; `content/trains.json` controls their order and model status.
