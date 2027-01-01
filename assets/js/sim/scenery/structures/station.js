import { G, P, random } from "./kit.js";

// Musashino: a 42 mm island platform under a steel canopy, with an overhead
// station and covered stairs to both sides. Origin is the platform centre at
// rail-head height; x runs along the platform, +z faces the south plaza.
const TOP = 7.3, HALF = 21, GROUND_TOP = -6, FLOOR = 44;
const BOX = { x0: -75, x1: 45, z0: -50, z1: 62 };
const CANOPY = [-300, 215];
const STEEL = { color: 0xd9dbd6, rough: .45, grime: .35 }, DARK = { color: 0x4d5356, rough: .5, grime: .3 };
const CREAM = { color: 0xdcd6c6, pattern: P.tile, rough: .5, grime: .55 };

// Plan offsets from the station centre: [x, y, w, d] in layout axes.
export const STATION_AREAS = [
  { dx: 0, dy: 0, w: 744, d: 42, h: 40, kind: "platform" },
  { dx: -15, dy: -6, w: 124, d: 116, h: 84, kind: "building" },
  { dx: -10, dy: -78, w: 216, d: 22, h: 72, kind: "building" },
  { dx: -65, dy: 59, w: 140, d: 18, h: 72, kind: "building" },
];

export function buildPlatform(k, length) {
  const r = random(23170), L = length / 2 - 2, lit = x => x > CANOPY[0] - 6 && x < CANOPY[1] + 6;
  const side = { color: 0xa9a69c, pattern: P.concrete, rough: .85, grime: 1 };
  for (const s of [1, -1]) {
    k.push(0, 0, 0, s > 0 ? 0 : 180);
    k.plane([-L, -7, HALF - 1.6], [2 * L, 0, 0], [0, 12.7, 0], side);
    k.plane([-L, 5.7, HALF], [2 * L, 0, 0], [0, 1.6, 0], { color: 0xc9c6bb, rough: .8, grime: .7 });
    k.plane([-L, 5.7, HALF - 1.6], [2 * L, 0, 0], [0, 0, 1.6], side);
    // recessed refuge and cable trough line
    for (let x = -L + 12; x < L - 8; x += 24) k.box(x, 1.2, HALF - 1.55, .7, 4.4, .5, { color: 0x8f8d85, rough: .9, grime: 1 });
    k.pop();
  }
  // surface strips across the platform: [z0, z1, colour, pattern]
  const strips = [[21, 19.4, 0xcfccc2, P.plain], [19.4, 18.9, 0xf0eee6, P.plain], [18.9, 15.3, 0x8b8c8a, P.asphalt], [15.3, 13.3, 0xe0b21c, P.tactile], [13.3, 0, 0x838583, P.asphalt]];
  const cuts = [-L, CANOPY[0] - 20, CANOPY[0] + 10, -75, 45, CANOPY[1] - 10, CANOPY[1] + 20, L], bright = x => x < CANOPY[0] - 15 || x > CANOPY[1] + 15 ? .1 : .62;
  for (let i = 1; i < cuts.length; i++) for (const s of [1, -1]) for (const [a, b, color, pattern] of strips) {
    const x0 = cuts[i - 1], x1 = cuts[i], g0 = bright(x0), g1 = bright(x1);
    const A = [x0, TOP, s * (s > 0 ? a : b)], w = x1 - x0;
    k.poly([A, [x1, TOP, A[2]], [x1, TOP, s * (s > 0 ? b : a)], [x0, TOP, s * (s > 0 ? b : a)]], { color, pattern, rough: .88, grime: .7, glow: [g0, g1, g1, g0] }, [[x0, a], [x1, a], [x1, b], [x0, b]]);
  }
  // patched asphalt, drains and boarding marks
  for (let i = 0; i < 16; i++) { const x = r.range(-L + 20, L - 30), w = r.range(5, 20), s = r.pick([1, -1]); if (Math.abs(x + 15) > 75) k.plane([x, TOP + .12, s * 7 + 3], [w, 0, 0], [0, 0, -r.range(2, 6)], { color: 0x6f7172, pattern: P.asphalt, rough: .95, glow: lit(x) ? .6 : .1 }); }
  for (const s of [1, -1]) for (let x = -330; x <= 335; x += 133) for (const o of [20, 53, 87, 120]) if (x + o < L - 6 && x + o - 133 > 6 - L) {
    for (const q of [-4.4, 4]) k.box(x + o + q - 133, TOP, s > 0 ? 16 : -18.4, .4, .13, 2.4, { color: 0xeeece4, rough: .7, glow: .4 });
  }
  // end ramps, fences and staff steps
  for (const e of [-1, 1]) {
    k.push(0, 0, 0, e > 0 ? 0 : 180);
    k.plane([L, -7, 21], [0, 0, -42], [0, TOP + 7, 0], side);
    k.railing([L - 1, TOP, 12], [L - 1, TOP, -12], 7.2, { color: 0xe2e2dc, rough: .4 }, { gap: 4, rails: 3 });
    for (let i = 0; i < 7; i++) k.box(L, -7, -18.5, 12 - i * 1.7, 2 * (i + 1), 5, { color: 0xaeaba1, rough: .9, grime: .9 });
    k.railing([L + .5, 6.5, -13.2], [L + 11.5, -4.5, -13.2], 6, STEEL, { gap: 6 });
    k.push(L - 2, TOP + 7.4, 0, 90).decal("name", [-6, 2, .4], [12, 0, 0], [0, 4.5, 0], .9); k.pop();
    k.pop();
  }
  canopy(k);
  furniture(k, r, L);
  for (const s of [1, -1]) flight(k, s > 0 ? BOX.x0 - 70 : BOX.x1 + 70, s);
}

function canopy(k) {
  const roof = { color: 0xb3b7b4, pattern: P.rib, rough: .55, grime: .85 }, under = { color: 0xd6d8d2, pattern: P.rib, rough: .7, grime: .3, glow: .42 };
  const [X0, X1] = CANOPY, E = 30.2, R = 32.6, W = 23.5, C = 6.8;
  const run = (x0, x1, hole) => {
    const w = x1 - x0;
    for (const s of [1, -1]) {
      k.push(0, 0, 0, s > 0 ? 0 : 180);
      const a = s > 0 ? x0 : -x1;
      // ribs run down the slope, so the plane starts on the ridge side
      k.poly([[a, E + .7, W], [a + w, E + .7, W], [a + w, R + .7, C], [a, R + .7, C]], roof, [[0, 0], [w, 0], [w, 17], [0, 17]]);
      k.poly([[a, R, C], [a + w, R, C], [a + w, E, W], [a, E, W]], under, [[0, 0], [w, 0], [w, 17], [0, 17]]);
      k.plane([a, E - .9, W], [w, 0, 0], [0, 1.9, 0], { color: 0xe4e4de, rough: .4, grime: .5 });
      k.plane([a + w, E - .9, W - .4], [-w, 0, 0], [0, 1, 0], STEEL);
      k.box(a, E - .2, W, w, .8, .8, { color: 0x8c9192, rough: .4, under: true }, "");
      if (hole) k.plane([a + w, R - .3, C], [-w, 0, 0], [0, 1.3, 0], STEEL);
      // fluorescent battens
      for (let x = a + 5; x < a + w - 9; x += 14) k.box(x, 30.3, 12.2, 8.5, .55, .8, { color: 0xffffff, rough: .3, grime: 0, glow: 2.1, under: true });
      k.bar([a, 30.2, 12.6], [a + w, 30.2, 12.6], .35, STEEL);
      k.pop();
    }
    if (!hole) {
      k.box(x0, R, -C - .5, w, 1.7, 2 * C + 1, { color: 0xa5a9a6, rough: .6, grime: .9, pattern: P.plain, top: { pattern: P.membrane }, under: true });
      for (let x = x0 + 9; x < x1 - 12; x += 46) k.box(x, R + 1.7, -3, 11, 1.1, 6, { color: 0x9fa5a5, rough: .35 });
    }
    for (const [x, t] of [[x0, -90], [x1, 90]]) { if (Math.abs(x) === 142 || x === 112) continue; k.push(x, 0, 0, t); k.poly([[-W, E - .9, 0], [W, E - .9, 0], [C, R + 1.7, 0], [-C, R + 1.7, 0]], { color: 0xaab0ae, pattern: P.rib, rough: .55, grime: .7 }); k.box(-W, E - 1.2, 0, 2 * W, .9, .5, STEEL); k.signBox("lead", -7, E + .1, .1, 14, 3, .5, 1, 0x33383a); k.poly([[-C, R + 1.7, -.3], [C, R + 1.7, -.3], [W, E - .9, -.3], [-W, E - .9, -.3]], STEEL); k.pop(); }
  };
  run(X0, -142, false); run(-142, BOX.x0 + 1, true); run(BOX.x1 - 1, 112, true); run(112, X1, false);
  // H-section columns with haunched cross beams
  for (const x of [-290, -254, -218, -182, -150, 120, 152, 184, 206]) {
    k.box(x - .7, TOP, -.75, 1.4, 23.5, 1.5, STEEL); k.box(x - .95, TOP, -1, 1.9, 1.1, 2, { color: 0xe0b21c, rough: .6, glow: .4 });
    for (const s of [1, -1]) { k.box(x - .45, 30.2, s > 0 ? .7 : -22.4, .9, 1.1, 21.7, { ...STEEL, under: true }); k.bar([x, 25.5, s * .5], [x, 30.4, s * 7], .8, STEEL); }
  }
  for (const x of [-132, -112, -92, 62, 82, 102]) for (const s of [1, -1]) { k.box(x - .5, TOP, s * 8.4 - .5, 1, 24, 1, STEEL); k.box(x - .4, 30, s > 0 ? 8.4 : -22.4, .8, 1, 14, STEEL); }
}

// Glazed stair between platform and concourse; dir +1 climbs to +x.
function flight(k, x, dir) {
  k.push(x, 0, 0, dir > 0 ? 0 : 180);
  const run = 70, rise = FLOOR - TOP, m = rise / run, w = 5.6, step = { color: 0xb5b3ab, rough: .8, grime: .6, glow: .5 };
  k.stairs(0, TOP, -w, run, rise, w * 2, step);
  for (const s of [1, -1]) {
    const z = s * (w + .5), lo = h => [0, TOP + h, z], hi = h => [run, FLOOR + h, z];
    const side = (h0, h1, st) => { const a = [lo(h0), hi(h0), hi(h1), lo(h1)]; k.poly(s > 0 ? a : a.reverse(), st); const b = a.map(p => [p[0], p[1], p[2] - s * .4]).reverse(); k.poly(b, { ...st, glow: .5 }); };
    side(-2.4, 6.2, { color: 0xe0ddd2, rough: .5, grime: .5 });
    side(17.5, 20, { color: 0xe0ddd2, rough: .5, grime: .5 });
    const c0 = lo(6.2); k.clear(s > 0 ? c0 : c0, [run, rise, 0], [0, 11.3, 0], 0xbcd2d2, 58);
    for (let i = 0; i <= 9; i++) { const px = run * i / 9; k.box(px - .3, TOP + m * px + 6, z - .3, .6, 11.8, .6, STEEL); }
    k.bar([0, TOP + 5.4, z - s * 1], [run, FLOOR + 5.4, z - s * 1], .45, { color: 0xc9cccb, rough: .25 });
  }
  const seam = { color: 0x8f9694, pattern: P.seam, rough: .5, grime: .6 };
  k.poly([[0, TOP + 20, 7.2], [run, FLOOR + 20, 7.2], [run, FLOOR + 20, -7.2], [0, TOP + 20, -7.2]], seam);
  k.poly([[0, TOP + 19.5, -7.2], [run, FLOOR + 19.5, -7.2], [run, FLOOR + 19.5, 7.2], [0, TOP + 19.5, 7.2]], { ...STEEL, glow: .5 });
  for (const s of [1, -1]) { const a = [[0, TOP + 19, s * 7.2], [run, FLOOR + 19, s * 7.2], [run, FLOOR + 20.3, s * 7.2], [0, TOP + 20.3, s * 7.2]]; k.poly(s > 0 ? a : a.reverse(), DARK); }
  for (let i = 1; i < 6; i++) { const px = run * i / 6; k.box(px - 2, TOP + m * px + 18.6, -.5, 4, .6, 1, { color: 0xffffff, glow: 2, under: true }); }
  k.push(-.3, 0, 0, -90); k.signBox("lead", -5.6, 23.4, 0, 11.2, 2.4, .6, 1); k.pop();
  k.pop();
}

function furniture(k, r, L) {
  const seat = (x, z, turn, color) => {
    k.push(x, TOP, z, turn);
    for (let i = 0; i < 4; i++) { const q = i * 3.3 - 6.6; k.box(q, 2.5, -1, 2.9, .5, 2.6, { color, rough: .35, grime: .1, glow: .5, under: true }); k.box(q, 3, -1.3, 2.9, 2.9, .5, { color, rough: .35, grime: .1, glow: .5 }); }
    k.box(-6.4, 1.9, -.2, 12.6, .6, .8, DARK); for (const q of [-5, 4.6]) k.box(q, 0, -.3, .6, 2, 1, DARK); k.pop();
  };
  for (const [x, c] of [[-272, 0x2b62a6], [-236, 0x2b62a6], [-200, 0xb8612c], [136, 0x2b62a6], [168, 0xb8612c]]) { seat(x, 2.6, 0, c); seat(x, -2.6, 180, c); }
  const vend = (x, z, turn, key) => { k.push(x, TOP, z, turn); k.box(-3.3, 0, -2.4, 6.6, 12.2, 4.8, { color: key === "vending" ? 0xdfe0dc : 0xa6281f, rough: .3, grime: .2, glow: .15 }, "Z"); k.decal(key, [-3.3, 0, 2.4], [6.6, 0, 0], [0, 12.2, 0], 1.1); k.pop(); };
  vend(-259, 0, -90, "vending"); vend(-164.5, 2.7, 0, "vending"); vend(-171.5, 2.7, 0, "vending2"); vend(-164.5, -2.7, 180, "vending2"); vend(-171.5, -2.7, 180, "vending");
  // kiosk, as on platform A
  k.push(186, TOP, 0);
  const kw = { color: 0xe6e2d6, rough: .45, glow: .5 }, open = [{ x: 1.2, y: 5.4, w: 21.6, h: 8.6, glass: G.shop, seed: .31, mull: 4, frame: 0x9da3a3 }];
  k.walls(-12, 0, 6, 24, 17, 12, kw, { front: open, back: [{ ...open[0], seed: .62 }], left: [{ x: 4, y: .4, w: 5, h: 13, fill: "panel", panel: { color: 0x7f8b90 } }] });
  k.box(-12.6, 17, -6.6, 25.2, 1, 13.2, { color: 0x8b908f, under: true });
  for (const s of [1, -1]) { k.push(0, 0, 0, s > 0 ? 0 : 180); k.decal("fascia1", [-11, 14.3, 6.1], [22, 0, 0], [0, 2.6, 0], 1); k.box(-11, 4.3, 6, 22, .7, 2.2, { color: 0xc8b890, glow: .6, under: true }); k.box(-10, 1, 6, 7, 3.3, 1.5, { color: 0xd8d8d0, glow: .5 }); k.pop(); }
  k.pop();
  // name boards, hung signs, clock, bins, extinguisher boxes
  const board = (x, z, turn) => { k.push(x, TOP, z, turn); for (const q of [-6.6, 6.1]) k.box(q, 0, -.25, .5, 14.5, .5, STEEL); k.box(-6.5, 8, -.5, 13, 5.6, 1, { color: 0xd5d6d1, rough: .4 }); for (const t of [0, 180]) { k.push(0, 0, 0, t); k.decal("name", [-6.2, 8.5, .55], [12.4, 0, 0], [0, 4.65, 0], .95); k.pop(); } k.pop(); };
  for (const x of [-344, -318, 246, 318]) board(x, 0, 0);
  for (const x of [-225, 142]) for (const z of [9.5, -9.5]) { k.push(x, 0, z); for (const t of [0, 180]) { k.push(0, 0, 0, t); k.decal("name", [-6.2, 24.2, .5], [12.4, 0, 0], [0, 4.65, 0], .95); k.pop(); } k.box(-6.4, 24, -.45, 12.8, 5, .9, DARK); for (const q of [-5, 5]) k.box(q, 29, -.15, .3, 2, .3, DARK); k.pop(); }
  for (const x of [-246, -190, 130, 176]) { k.push(x, 0, 0, 90); for (const t of [0, 180]) { k.push(0, 0, 0, t); k.signBox("lead", -7, 24.8, 0, 14, 3, .6, 1.1, 0x33383a); k.pop(); } k.pop(); }
  for (const x of [-209, 161]) { k.push(x, 0, 0, 90); for (const t of [0, 180]) { k.push(0, 0, 0, t); k.decal("clock", [-10.6, 24.6, .55], [4, 0, 0], [0, 4, 0], 1); k.pop(); } k.box(-10.7, 24.5, -.5, 4.2, 4.2, 1, DARK); k.pop(); }
  for (const x of [-286, -214, 148]) { k.box(x, TOP, 2.2, 1.9, 5.6, 1.9, { color: 0x3f6d91, rough: .4, glow: .4 }); k.box(x + 2.2, TOP, 2.2, 1.9, 5.6, 1.9, { color: 0x8b9192, rough: .4, glow: .4 }); k.box(x + 4.6, TOP, 2.4, 1.4, 5, 1.4, { color: 0xb3241b, rough: .4, glow: .4 }); }
  // lamp posts on the open platform ends
  for (const x of [-362, -331, 232, 262, 292, 332, 358]) { k.tube(x, TOP, 0, .45, 24, STEEL, 6); for (const s of [1, -1]) { k.bar([x, TOP + 23.6, 0], [x, TOP + 24.4, s * 8], .45, STEEL); k.box(x - .8, TOP + 24, s > 0 ? 6 : -10.4, 1.6, .7, 4.4, { color: 0xf2f2ec, rough: .3, glow: 1.8, under: true }); } }
}

export function buildStation(k) {
  const { x0, x1, z0, z1 } = BOX, w = x1 - x0, d = z1 - z0, H = 21;
  const concrete = { color: 0xb9b6ac, pattern: P.concrete, rough: .8, grime: .8 };
  // frame: outer legs on the ground, inner legs on the platform
  for (const x of [-71, -43, -15, 13, 41]) {
    for (const z of [51.5, -48.5]) { k.box(x - 1.9, -7, z - 1.9, 3.8, 47, 3.8, concrete); k.box(x - 2.6, -7, z - 2.6, 5.2, 1.5, 5.2, concrete); }
    k.box(x - 1.3, TOP, -1.3, 2.6, 33, 2.6, { ...concrete, glow: .2 }); k.box(x - 1.35, TOP, -1.35, 2.7, 2, 2.7, { color: 0xe0b21c, rough: .6, glow: .4 });
    k.box(x - 1.3, 38.4, z0 + 1, 2.6, 2.6, d - 2, { ...concrete, under: true });
  }
  k.box(x0, 41, z0, w, 3, d, { color: 0xc4c1b6, rough: .75, grime: .8, under: true }, "Y");
  // concourse: ribbon windows over the tracks, entrances at the stairs
  const ribbon = (W, gaps = [], seed = 0) => { const a = []; for (let x = 3; x < W - 12; x += 13.2) if (!gaps.some(([p, q]) => x + 11.6 > p && x < q)) a.push({ x, y: 6, w: 11.6, h: 10, glass: G.station, seed: (seed + x * .017) % 1, mull: 2, trans: .68, frame: 0xa9afae }); for (const [p, q] of gaps) a.push({ x: p, y: .3, w: q - p, h: 15.5, glass: G.station, seed: .4, mull: 4, trans: .8, frame: 0x8f9797 }); return a; };
  k.walls(x0, FLOOR, z1, w, H, d, CREAM, { front: ribbon(w, [[52, 84]], .1), back: ribbon(w, [[72, 96]], .3), left: ribbon(d, [], .5), right: ribbon(d, [], .7) });
  for (const [x, z, W, t] of [[x0, z1, w, 0], [x1, z0, w, 180], [x1, z1, d, 90], [x0, z0, d, -90]]) { k.push(x, FLOOR, z, t); k.box(0, 17.6, 0, W, 1, .35, { color: 0x1d4f9c, rough: .4, under: true }); k.box(0, .2, 0, W, 1.4, .3, { color: 0x8b8779, rough: .7, under: true }); k.pop(); }
  // standing-seam gable, ridge across the tracks, with raised vents
  k.push(0, 0, 0, 90);
  k.gable(-z1, FLOOR + H, x1, d, w, 15, { color: 0x5c5148, pattern: P.seam, rough: .55, grime: .7 }, { over: 5, t: 1.1, wallStyle: CREAM, trim: 0xc9c5b8, ridge: { color: 0x4c433c } });
  for (const q of [-40, -14, 12]) { k.box(q, FLOOR + H + 14.2, x1 - w / 2 - 4, 13, 4.4, 8, { color: 0x6a6058, rough: .6, pattern: P.grille }); k.box(q - .6, FLOOR + H + 18.6, x1 - w / 2 - 5, 14.2, .7, 10, { color: 0x574d45, rough: .5, under: true }); }
  k.pop();
  k.signBox("station", -62, FLOOR + H - .8, z1 + 4.4, 48, 5.9, 1, 1);
  // south bridge and twin covered stairs to the plaza
  descent(k, -25, 9, z1, 20, [-1, 1]);
  k.push(0, 0, 0, 180); descent(k, 1, 19, 50, 14, [1]); k.pop();
  // lift tower
  k.push(24, GROUND_TOP, 82);
  k.walls(-8, 0, 0, 16, 68, 15, { color: 0xd0cdc2, pattern: P.tile, rough: .5, grime: .5 }, { front: [{ x: 3, y: 16, w: 10, h: 46, glass: G.station, seed: .2, mull: 2, trans: .5, frame: 0x7f8a8c }, { x: 4, y: .3, w: 8, h: 13, fill: "panel", panel: { color: 0xa9b0b1, rough: .25, glow: .6 }, depth: 1 }], right: [{ x: 4, y: 16, w: 7, h: 46, glass: G.station, seed: .7, frame: 0x7f8a8c }] });
  k.flatRoof(-8, 68.6, 0, 16, 15, { parapet: 1.5 });
  k.box(-9, 14.5, 0, 18, .9, 5, { color: 0x8b9191, rough: .4, under: true });
  k.pop();
  // equipment on the north side wall
  for (let i = 0; i < 4; i++) condenser(k, -60 + i * 9, FLOOR + .5, z0 - 3.4, 180);
}

// Bridge from the concourse wall at z, then flights along x reaching the ground.
function descent(k, a, b, z, depth, dirs) {
  const wall = { color: 0xdcd6c6, rough: .55, grime: .55, pattern: P.tile }, roof = { color: 0x8f9694, pattern: P.seam, rough: .5, grime: .6 };
  const end = z + depth, rise = FLOOR - GROUND_TOP;
  k.box(a, FLOOR - 3, z, b - a, 3, depth, { color: 0xb9b6ac, rough: .8, grime: .7, under: true, top: { glow: .6 } });
  k.walls(a, FLOOR, end, b - a, 17, depth, wall, { front: [{ x: 2, y: 4.5, w: b - a - 4, h: 9.5, glass: G.station, seed: .3, mull: 3, trans: .6, frame: 0x8f9797 }] }, dirs.length > 1 ? "blr" : dirs[0] > 0 ? "br" : "bl");
  k.box(a - .8, FLOOR + 17, z, b - a + 1.6, 1.2, depth + 1.2, { color: 0xa2a7a4, rough: .5, grime: .6, under: true });
  for (const x of [a + 2.5, b - 2.5]) k.box(x - 1.4, -7, end - 4.5, 2.8, FLOOR + 4, 2.8, { color: 0xb9b6ac, pattern: P.concrete, rough: .8, grime: .8 });
  for (const dir of dirs) {
    k.push(dir > 0 ? b : a, 0, end - 7.6, dir > 0 ? 0 : 180);
    // local: descends along +x from FLOOR to the ground with a mid landing
    const w = 6.4, st = { color: 0xb5b3ab, rough: .82, grime: .7, glow: .45 }, half = rise / 2, run = 39, land = 9;
    const parts = [[0, FLOOR, run, FLOOR - half], [run, FLOOR - half, run + land, FLOOR - half], [run + land, FLOOR - half, 2 * run + land, GROUND_TOP]];
    for (const [xa, ya, xb, yb] of parts) {
      if (ya !== yb) { k.push(xb, 0, 0, 180); k.stairs(0, yb, -w, xb - xa, ya - yb, 2 * w, st, 25); k.pop(); }
      else k.box(xa, ya - 2.2, -w, xb - xa, 2.2, 2 * w, { ...st, under: true });
      for (const s of [1, -1]) {
        const zz = s * (w + .35), q = (h0, h1) => { const p = [[xa, ya + h0, zz], [xb, yb + h0, zz], [xb, yb + h1, zz], [xa, ya + h1, zz]]; return s > 0 ? p : p.reverse(); };
        k.poly(q(-2.6, 6), wall); k.poly(q(-2.6, 6).map(p => [p[0], p[1], p[2] - s * .5]).reverse(), { ...wall, glow: .45 });
        k.clear([xa, ya + 6, zz], [xb - xa, yb - ya, 0], [0, 9.5, 0], 0xbcd2d2, 52);
        k.bar([xa, ya + 6.1, zz], [xb, yb + 6.1, zz], .7, STEEL); k.bar([xa, ya + 15.4, zz], [xb, yb + 15.4, zz], .8, STEEL);
        const n = Math.max(1, Math.round((xb - xa) / 9)); for (let i = 0; i <= n; i++) { const x = xa + (xb - xa) * i / n, y = ya + (yb - ya) * i / n; k.box(x - .3, y + 6, zz - .3, .6, 9.6, .6, STEEL); }
        k.bar([xa, ya + 5, zz - s * 1.1], [xb, yb + 5, zz - s * 1.1], .4, { color: 0xccd0d0, rough: .25 });
      }
      k.poly([[xa, ya + 16.4, w + 1.6], [xb, yb + 16.4, w + 1.6], [xb, yb + 16.4, -w - 1.6], [xa, ya + 16.4, -w - 1.6]], roof);
      k.poly([[xa, ya + 15.8, -w - 1.6], [xb, yb + 15.8, -w - 1.6], [xb, yb + 15.8, w + 1.6], [xa, ya + 15.8, w + 1.6]], { ...STEEL, glow: .5 });
      for (const s of [1, -1]) { const p = [[xa, ya + 15.3, s * (w + 1.6)], [xb, yb + 15.3, s * (w + 1.6)], [xb, yb + 16.7, s * (w + 1.6)], [xa, ya + 16.7, s * (w + 1.6)]]; k.poly(s > 0 ? p : p.reverse(), DARK); }
      k.box((xa + xb) / 2 - 3, (ya + yb) / 2 + 15, -.5, 6, .6, 1, { color: 0xffffff, glow: 2, under: true });
    }
    for (const x of [run + 1, run + land - 1]) for (const z2 of [-5, 5]) k.box(x - .9, -7, z2 - .9, 1.8, FLOOR - half + 5, 1.8, { color: 0xb9b6ac, rough: .8, grime: .8 });
    k.push(2 * run + land, 0, 0, 90); k.signBox("exit", -6.4, GROUND_TOP + 13.2, .1, 12.8, 2.8, .8, 1.1); k.pop();
    k.pop();
  }
}

export function condenser(k, x, y, z, turn = 0, s = 1) {
  k.push(x, y, z, turn);
  k.box(-2.7 * s, .4, -1 * s, 5.4 * s, 4 * s, 2 * s, { color: 0xd3d2c9, rough: .5, grime: .6 }, "Z");
  k.decal("fan", [-2.7 * s, .4, s], [3.9 * s, 0, 0], [0, 4 * s, 0]); k.plane([1.2 * s, .4, s], [1.5 * s, 0, 0], [0, 4 * s, 0], { color: 0xcac9c0, rough: .5 });
  for (const q of [-2.2, 1.6]) k.box(q * s, 0, -1 * s, .6, .4, 2.2 * s, { color: 0x6d6d69 });
  k.pop();
}
