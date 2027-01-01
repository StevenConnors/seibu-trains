// A chain is a run of connected pieces. It starts at an explicit pose, or at
// another piece's connector ("tag.connector"). Entries are item numbers or
// { p, at, exit, mirror, tag }: `at` names the connector joined to the previous
// piece (default "in"), `exit` the one the chain continues from.
const many = (count, piece) => Array(count).fill(piece);
const bend = (curve, easement) => [easement, curve, curve, curve, { p: easement, at: "out" , exit: "in", mirror: true }];
const main180 = bend("20-181", "20-182");
const viaduct180 = bend("20-544", "20-545");

export const LAYOUTS = {
  "three-tatami": {
    name: { en: "Three tatami", ja: "三畳レイアウト" },
    board: { width: 2730, depth: 1820 },
    stations: [], yards: [], trains: [],
  },
};

// 20-051 and 20-052 move only the up track, so the island sits 16.5 mm above the
// main line's axis. Spread platform roads are single pieces, so the main line is written as a
// double chain up to each gap and resumed from an explicit offset.
const main = LAYOUTS["three-tatami"];
main.chains = [
  { id: "station-in", start: { x: -806, y: -397.5, h: 0, z: 0 }, pieces: [{ p: "20-051", tag: "wideA" }] },
  { id: "platform-up", start: { from: "wideA.out", dy: 49.5 }, pieces: many(3, "20-875") },
  { id: "platform-down", start: { from: "wideA.out", dy: -16.5 }, pieces: many(3, "20-875") },
  {
    id: "main", start: { from: "wideA.out", dx: 744 },
    pieces: [
      { p: "20-052", at: "out", exit: "in", tag: "wideB" }, { p: "20-004", tag: "under" }, ...main180,
      { p: "20-012", tag: "beforeYard" },
    ],
  },
  { id: "yard-outer", start: { from: "beforeYard.out", dy: -16.5 }, pieces: ["20-010"] },
  {
    id: "yard-lead", start: { from: "beforeYard.out", dy: 16.5 },
    pieces: [{ p: "20-202", tag: "y1", exit: "through" }],
  },
  // Plain single track beside the first yard curve, which a double roadbed would overlap.
  { id: "back-up", start: { from: "y1.through" }, pieces: ["20-040"] },
  { id: "back-down", start: { from: "beforeYard.out", dx: 186, dy: -16.5 }, pieces: ["20-040"] },
  {
    id: "back", start: { from: "beforeYard.out", dx: 248 },
    pieces: [...many(4, "20-004"), "20-023", { p: "20-043", tag: "feed" }, ...main180],
  },
  {
    id: "yard-1", start: { from: "y1.diverge" },
    pieces: [{ p: "20-150", mirror: true }, { p: "20-202", tag: "y2", exit: "through" }, ...many(3, "20-000"), "20-020", "20-046"],
  },
  {
    id: "yard-2", start: { from: "y2.diverge" },
    pieces: [{ p: "20-150", mirror: true }, { p: "20-202", tag: "y3", exit: "through" }, ...many(2, "20-000"), "20-020", "20-046"],
  },
  {
    id: "yard-3", start: { from: "y3.diverge" },
    pieces: [{ p: "20-150", mirror: true }, "20-000", "20-020", "20-046"],
  },
  // Trusses carry the west side over the station throat and the yard lead; the
  // east side runs outside the main loop.
  {
    id: "viaduct", start: { x: 1295, y: -465, h: 90, z: 50 },
    pieces: [
      ...many(3, "20-401"), "20-411", ...viaduct180,
      "20-437", "20-411", "20-401", "20-437", ...viaduct180,
    ],
  },
];
main.stations = [{ id: "musashino", name: { en: "Musashino", ja: "武蔵野" }, type: "island", chain: "platform-up", center: { x: -124, y: -381, h: 0 }, length: 744, trackGap: 66 }];
// Left-hand running: each train has the opposite track on its right.
main.trains = [
  { id: "t1", model: "001", at: { chain: "platform-up", piece: 2, route: "main" }, direction: 1, speed: 0.55, stops: ["musashino"] },
  { id: "t2", model: "2000", at: { chain: "platform-down", piece: 0, route: "main" }, direction: -1, speed: 0.45, stops: ["musashino"] },
  { id: "t3", model: "40000", at: { chain: "viaduct", piece: 2, route: "left" }, direction: 1, speed: 0.5 },
  { id: "t4", model: "30000", at: { chain: "viaduct", piece: 12, route: "right" }, direction: -1, speed: 0.45 },
  { id: "y1", model: "101", at: { chain: "yard-1", piece: 3, route: "main" }, direction: 1, speed: 0, parked: true },
  { id: "y2", model: "9000", at: { chain: "yard-2", piece: 3, route: "main" }, direction: 1, speed: 0, parked: true },
];

LAYOUTS["one-tatami"] = {
  name: { en: "One tatami", ja: "一畳レイアウト" },
  board: { width: 1820, depth: 910 },
  chains: [
    { id: "main", start: { x: -465, y: -397.5, h: 0, z: 0 }, pieces: [...many(3, "20-004"), "20-012", ...main180, "20-043", ...many(2, "20-004"), "20-012", "20-012", ...main180] },
    { id: "viaduct", start: { x: -465, y: -315, h: 0, z: 50 }, pieces: [...many(3, "20-400"), "20-410", ...many(4, "20-520"), "20-440", ...many(2, "20-400"), ...many(2, "20-410"), ...many(4, "20-520")] },
  ],
  stations: [], yards: [],
  trains: [
    { id: "t1", model: "001", at: { chain: "main", piece: 1, route: "left" }, direction: 1, speed: 0.5 },
    { id: "t2", model: "101", at: { chain: "main", piece: 2, route: "right" }, direction: -1, speed: 0.4 },
    { id: "t3", model: "2000", at: { chain: "viaduct", piece: 1, route: "main" }, direction: 1, speed: 0.4 },
  ],
};

// Station, buildings, vehicles and figures, as Kato item numbers and packs to buy.
// Building counts match itemsUsed() in scenery/structures/index.js.
const list = text => text.trim().split(/\s+/).map(entry => {
  const [item, quantity = "1"] = entry.split("*");
  return { item, quantity: Number(quantity) };
});
main.structures = list(`
  23-170 23-122 23-300*2 23-315*3
  23-437C*2 23-436C*4 23-433A 23-431A*8 23-435A*16 23-408A*8 23-408B*8 23-406
  23-402A*2 23-402D*2 23-403A*8 23-403D*3 23-404A*7 23-405A*3 23-405D*2
  23-506 23-505 24-204 24-207
`);
LAYOUTS["one-tatami"].structures = list(`
  23-437C 23-436C*2 23-431A*2 23-435A*8 23-408A*6 23-408B*5 23-454*2 23-406
  23-402A 23-402D 23-403A*5 23-403D*2 23-404A*5 23-405A*2 23-405D*2
  23-505 24-212
`);
