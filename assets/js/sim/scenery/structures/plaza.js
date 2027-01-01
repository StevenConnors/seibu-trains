import { GROUND } from "../sites.js";
import { G, P, random } from "./kit.js";
import { CATALOG } from "./buildings.js";

const metal = color => ({ color, rough: .4, grime: .3 });
const PAVE = { color: 0xbab4a6, pattern: P.paving, rough: .85, grime: .6 }, ROAD = { color: 0x5d5f60, pattern: P.asphalt, rough: .95, grime: .5 };
function lamp(k, x, z) { k.tube(x, 0, z, .55, 30, metal(0x4b5557), 8); k.tube(x, 0, z, 1.1, 2, metal(0x4b5557), 8); for (const s of [-1, 1]) { k.bar([x, 29, z], [x + s * 5, 30.5, z], .5, metal(0x4b5557)); k.box(x + s * 5 - 2, 30, z - .9, 4, .8, 1.8, { color: 0xffffff, rough: .3, glow: 1.8, under: true }); } }
function shelter(k, x, z, w, key) {
  for (const q of [x + 2, x + w - 2.8]) k.box(q, 0, z, .8, 15, .8, metal(0x6c787b));
  k.box(x, 15, z - 3, w, .9, 9, { color: 0xa8b2b1, rough: .4, grime: .5, pattern: P.rib, under: true, glow: .6 }); k.clear([x + 2, 2, z + .2], [w - 4, 0, 0], [0, 10, 0], 0xbcd2d2, 55);
  for (let q = x + 5; q < x + w - 8; q += 9) k.box(q, 0, z + 1.6, 7, 2.8, 2.2, { color: 0x8a6a48, pattern: P.wood, rough: .8, glow: .6 });
  k.box(x + w / 2 - 6, 14.5, z + 1, 12, .5, 1, { color: 0xffffff, glow: 1.9, under: true }); k.signBox(key, x + 1, 15.9, z + 5.4, 10, 3.1, .6, 1);
}
function planter(k, r, x, z, w, d) {
  k.box(x, 0, z, w, 2.6, d, { color: 0xb29a80, pattern: P.brick, rough: .8, grime: .6 }); 
  for (let q = x + .7; q < x + w - 2; q += 3.1) for (let p = z + .6; p < z + d - 2; p += 2.8) k.box(q, 2.6, p, 2.9, r.range(1.4, 3.4), 2.6, { color: r.pick([0x4d6633, 0x5d773e, 0x71803f, 0x9a5563]), pattern: P.gravel, rough: 1, grime: .1 });
}

// Bus rotary in front of the south stairs; the apron joins the front road.
export function buildPlaza(k, { x, y, w, d }) {
  const r = random(23411), z0 = -d / 2, z1 = d / 2, x0 = -w / 2, x1 = w / 2, top = .5;
  k.push(x, GROUND + .5, -y);
  k.box(x0, -.5, z0, w, .5, d, ROAD, "Y");
  const edge = z0 + 78, glow = .32; // footway beside the railway, carriageway beyond
  k.box(x0, 0, z0, w, top, edge - z0, { ...PAVE, top: { glow } });
  k.poly([[x0, 0, z1], [x1, 0, z1], [x1, 0, edge], [x0, 0, edge]], { ...ROAD, glow: .1 });
  k.box(x0, 0, edge, w, top + .1, .9, { color: 0xc9c5ba, rough: .85, grime: .7 });
  for (const q of [x0 + .01, x1 - 26]) k.box(q, 0, edge + .9, 26, top, z1 - edge - .9, { ...PAVE, top: { glow: .2 } });
  // central island
  const iz = edge + 42, iw = 168; k.box(-iw / 2, 0, iz, iw, .8, 22, { color: 0xc3bfb3, rough: .85, grime: .6 }); k.box(-iw / 2 + 1, .8, iz + 1, iw - 2, .05, 20, PAVE); planter(k, r, -iw / 2 + 6, iz + 5, 56, 11); planter(k, r, iw / 2 - 62, iz + 5, 56, 11);
  k.push(0, .8, iz + 11); k.tube(0, 0, 0, 1.2, 28, metal(0x6b5a48), 10); for (const t of [0, 90, 180, 270]) { k.push(0, 0, 0, t); k.decal("clock", [-4, 28.5, 4.25], [8, 0, 0], [0, 8, 0], 1); k.pop(); } k.box(-4.2, 28.2, -4.2, 8.4, 8.6, 8.4, metal(0x4b4238)); k.box(-5, 36.8, -5, 10, 1, 10, { ...metal(0x4b4238), under: true }); k.pop();
  // road lettering and bays
  k.decal("bus", [-118, .16, edge + 15], [36, 0, 0], [0, 0, -11]); k.decal("bus", [-40, .16, edge + 15], [36, 0, 0], [0, 0, -11]); k.decal("taxi", [70, .16, edge + 15], [36, 0, 0], [0, 0, -11]);
  for (const [a, b] of [[-136, -70], [-58, 8], [52, 118]]) { for (const q of [a, b]) k.box(q, 0, edge + 1.5, 1, .15, 16, { color: 0xe3e0d5, rough: .8 }); k.box(a, 0, edge + 17.5, b - a + 1, .15, 1, { color: 0xe3e0d5, rough: .8 }); }
  // tactile route and shelters
  k.push(0, top, 0);
  k.box(x0 + 30, 0, z0 + 52, w - 60, .15, 2, { color: 0xdcae1b, pattern: P.tactile, rough: .8, glow }); 
  shelter(k, -130, edge - 12, 52, "bus"); shelter(k, -52, edge - 12, 52, "bus"); shelter(k, 58, edge - 12, 40, "taxi");
  for (const q of [-168, -72, 24, 112, 168]) lamp(k, q, edge - 3);
  planter(k, r, 130, z0 + 32, 34, 8); planter(k, r, -183, z0 + 60, 24, 7);
  k.railing([x0 + 4, 0, z0 + 1], [-118, 0, z0 + 1], 8, metal(0xaab3b0), { gap: 8, bars: 1.5 }); k.railing([134, 0, z0 + 1], [x1 - 4, 0, z0 + 1], 8, metal(0xaab3b0), { gap: 8, bars: 1.5 });
  k.push(x0 + 30, 0, z0 + 54); CATALOG.koban().build(k, r); k.pop();
  k.push(x1 - 32, 0, z0 + 29, 0); CATALOG.bikes({ w: 54, d: 26 }).build(k, r); k.pop();
  for (let i = 0; i < 4; i++) { k.box(140 + i * 9, 0, edge - 20, 7, 2.8, 2.6, { color: 0x8a6a48, pattern: P.wood, rough: .8, glow: .3 }); }
  k.pop(); k.pop();
}
export function buildNorthPlaza(k, { x, y, w, d }) {
  const r = random(23412), z0 = -d / 2, z1 = d / 2; k.push(x, GROUND + 1, -y);
  k.box(-w / 2, -1, z0, w, 1, d, { ...PAVE, top: { glow: .22 } });
  planter(k, r, -w / 2 + 8, z0 + 24, 34, 12); planter(k, r, w / 2 - 42, z0 + 24, 34, 12); planter(k, r, -w / 2 + 8, z0 + 62, 34, 12); planter(k, r, w / 2 - 42, z0 + 62, 34, 12);
  for (const q of [-50, 50]) for (const p of [z0 + 18, z0 + 84]) lamp(k, q, p);
  k.box(-1, 0, z0 + 3, 2, .15, d - 46, { color: 0xdcae1b, pattern: P.tactile, rough: .8, glow: .3 });
  for (const q of [-9, 5]) for (const p of [z0 + 36, z0 + 74]) k.box(q, 0, p, 2.4, 2.8, 9, { color: 0x8a6a48, pattern: P.wood, rough: .8, glow: .3 });
  k.push(-58, 0, z0 + 130); CATALOG.bikes({ w: 50, d: 28 }).build(k, r); k.pop(); k.pop();
}
