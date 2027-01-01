# N-gauge simulator

`/simulator/` runs the Seibu models on a layout of real Kato Unitrack pieces at 1:150 on 9 mm gauge.
One world unit is one millimetre on the layout. Rail head is at the piece's `z`; ground is -7.

| Path under `assets/js/sim/` | Owns |
| --- | --- |
| `core/` | Piece geometry (`pieces.js`), layouts, rail graph and `RailPath`; `npm run check:layouts` proves closure |
| `track/` | Unitrack rails and roadbed, turnouts, viaducts, bridges, piers, catenary |
| `trains/` | Optimised consists, bogies, lights, level of detail |
| `scenery/structures/` | Kato stations and buildings |
| `scenery/landscape/` | Ground, roads, trees, people, vehicles |
| `stage/` | Renderer, lighting, room, post-processing, cameras |
| `ops/` | Throttles, blocks, station stops, turnouts |
| `ui/` | Controls, control desk (`desk.js`), map picker and parts list |

Each module exports the function documented at the top of its `index.js`; `main.js` wires them.

```sh
npm run build && npm run serve        # http://localhost:4173/simulator/
python3 scripts/shot.py out.png --run 10 --js "sim.stage.setCamera('table')"
```

`?capture` stops the clock so scripts can drive frames with `sim.step(dt)`.

Maps are the entries of `LAYOUTS` in `core/layouts.js`; the map picker lists every one. A new map also needs its roads
and zones in `scenery/sites.js`, a landscape in `scenery/landscape/plan.js` and building rows in `scenery/structures/town.js`.
`node assets/js/sim/ops/check.mjs` runs the trains on every map and proves that they keep apart and the yards work.

## Loading

The world is generated in the browser. Long builders call `breathe()` from `pace.js` so that the page can paint between slices.
Ground and foliage textures are drawn ahead of time into `assets/sim/ground`. After changing a layout, a site, the town or the
landscape code, run `npm run build:ground` (needs Chrome, Playwright and Pillow) and commit the result. If you forget,
`npm run build` warns and leaves the outdated files out; the page then draws its own, which looks right but loads slowly.
Add `?debug` to the address to report shader errors, which are otherwise not checked.
