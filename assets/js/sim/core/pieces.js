import { arc, shift, straight, TRACK_PITCH } from "./geometry.js";

// Geometry of each Kato Unitrack piece, keyed by Kato item number. Each piece has
// connectors (named end poses; heading points OUT of the piece) and routes (rail
// centrelines). `cant` is superelevation in degrees at [start, end], leaning inwards.
// `kind` and `deck` ("ground", "viaduct", "truss", "plate-girder", "deck-girder")
// drive rendering; `surface: "slab"` marks ballastless slab track. An id such as
// "20-091:29" is one of several shapes sold under one item number; see itemOf().
const half = TRACK_PITCH / 2;
const RAD = Math.PI / 180;
const end = (radius, angle) => ({
  x: radius * Math.sin(Math.abs(angle) * RAD),
  y: Math.sign(angle) * radius * (1 - Math.cos(angle * RAD)),
  h: angle,
});
const IN = { x: 0, y: 0, h: 180 };

const single = (length, extra = {}) => ({
  kind: "straight", tracks: 1, length, tie: "wood", deck: "ground",
  connectors: { in: IN, out: { x: length, y: 0, h: 0 } },
  routes: [{ id: "main", from: "in", to: "out", prims: [straight(length)] }], ...extra,
});
const double = (length, extra = {}) => ({
  kind: "straight", tracks: 2, length, tie: "concrete", deck: "ground",
  connectors: { in: IN, out: { x: length, y: 0, h: 0 } },
  routes: [half, -half].map((y, i) => ({
    id: i ? "right" : "left", from: "in", to: "out", start: { x: 0, y, h: 0 }, prims: [straight(length)],
  })), ...extra,
});
const curve = (radius, angle, extra = {}) => ({
  kind: "curve", tracks: 1, radius, angle, tie: "wood", deck: "ground",
  connectors: { in: IN, out: end(radius, angle) },
  routes: [{ id: "main", from: "in", to: "out", prims: [arc(radius, angle)] }], ...extra,
});
const doubleCurve = (outer, inner, angle, cant, extra = {}) => ({
  kind: "curve", tracks: 2, radius: (outer + inner) / 2, angle, cant, tie: "concrete", deck: "ground",
  connectors: { in: IN, out: end((outer + inner) / 2, angle) },
  routes: [[half, inner, "left"], [-half, outer, "right"]].map(([y, radius, id]) => ({
    id, from: "in", to: "out", start: { x: 0, y, h: 0 }, prims: [arc(radius, angle)],
  })), ...extra,
});
const turnout = (length, radius, angle, side) => ({
  kind: "turnout", tracks: 1, length, radius, angle: side * angle, side, tie: "wood", deck: "ground",
  connectors: { in: IN, through: { x: length, y: 0, h: 0 }, diverge: end(radius, side * angle) },
  routes: [
    { id: "through", from: "in", to: "through", prims: [straight(length)] },
    { id: "diverge", from: "in", to: "diverge", prims: [arc(radius, side * angle)] },
  ],
});
// Opens the 33 mm pair to 66 mm for an island platform. "in" is the narrow end.
// Only one track moves (left for 20-051, right for 20-052); the other runs straight.
const widening = (length, side) => ({
  kind: "widening", tracks: 2, length, spread: TRACK_PITCH, side, tie: "concrete", deck: "ground",
  connectors: { in: IN, out: { x: length, y: 0, h: 0 } },
  routes: [[half, side > 0 ? TRACK_PITCH : 0, "left"], [-half, side < 0 ? -TRACK_PITCH : 0, "right"]].map(([y, dy, id]) => ({
    id, from: "in", to: "out", start: { x: 0, y, h: 0 }, prims: [dy ? shift(length, dy) : straight(length)],
  })),
});
const doubleCrossover = length => {
  const piece = double(length, { kind: "crossover", tie: "wood" });
  const cross = [[half, -TRACK_PITCH, "left-right"], [-half, TRACK_PITCH, "right-left"]];
  return { ...piece, routes: [...piece.routes, ...cross.map(([y, dy, id]) => ({
    id, from: "in", to: "out", start: { x: 0, y, h: 0 }, prims: [shift(length, dy)],
  }))] };
};
// Two straight tracks crossing at their centres; side 1 rises to the left.
const crossing = (length, angle, side = 1) => {
  const c = Math.cos(angle * RAD) * length / 2, s = side * Math.sin(angle * RAD) * length / 2;
  return {
    kind: "crossing", tracks: 1, length, angle: side * angle, side, tie: "wood", deck: "ground",
    connectors: {
      in: IN, out: { x: length, y: 0, h: 0 },
      crossIn: { x: length / 2 - c, y: -s, h: side * angle + 180 }, crossOut: { x: length / 2 + c, y: s, h: side * angle },
    },
    routes: [
      { id: "main", from: "in", to: "out", prims: [straight(length)] },
      { id: "cross", from: "crossIn", to: "crossOut", start: { x: length / 2 - c, y: -s, h: side * angle }, prims: [straight(length)] },
    ],
  };
};

const CANT = 5;
const slab = { surface: "slab" };
const viaduct = { deck: "viaduct" };
const slabViaduct = { deck: "viaduct", surface: "slab" };
const banked = [CANT, CANT], easing = [0, CANT];
const colours = (ids, build) => Object.fromEntries(Object.entries(ids).map(([id, colour]) => [id, build(colour)]));

export const PIECES = {
  // Single track, wooden sleepers
  "20-000": single(248), "20-010": single(186), "20-020": single(124), "20-030": single(64), "20-040": single(62),
  "20-041": single(62, { feeder: true }), "20-045": single(62, { adapter: true }), "20-032": single(64, { uncoupler: true }),
  "20-021": single(124, { roadCrossing: true }), "20-605": single(124, { signal: true }),
  "20-050": single(78, { expansion: [78, 108] }), "20-091:29": single(29), "20-091:45.5": single(45.5),
  // `overall` includes the buffer stop beyond the 62 mm of plain track.
  "20-046": single(62, { bumper: "A", overall: 95 }), "20-047": single(62, { bumper: "B", overall: 95 }), "20-048": single(50, { bumper: "C" }),
  "20-875": single(248, { tie: "concrete" }),
  "20-100": curve(249, 45), "20-101": curve(249, 15), "20-110": curve(282, 45), "20-111": curve(282, 15),
  "20-120": curve(315, 45), "20-121": curve(315, 15), "20-130": curve(348, 30), "20-132": curve(348, 45),
  "20-140": curve(381, 30), "20-150": curve(718, 15), "20-160": curve(481, 15),
  "20-170": curve(216, 45), "20-171": curve(216, 15),
  // Turnouts and crossings
  "20-202": turnout(186, 718, 15, 1), "20-203": turnout(186, 718, 15, -1),
  "20-220": turnout(126, 481, 15, 1), "20-221": turnout(126, 481, 15, -1),
  "20-210": doubleCrossover(310),
  "20-300": crossing(186, 15, 1), "20-301": crossing(186, 15, -1), "20-320": crossing(124, 90),
  // Double track, concrete sleepers
  "20-004": double(248), "20-012": double(186), "20-023": double(124), "20-042": double(62),
  "20-043": double(62, { feeder: true }),
  "20-181": doubleCurve(414, 381, 45, banked), "20-182": doubleCurve(414, 381, 22.5, easing, { easement: true }),
  "20-183": doubleCurve(315, 282, 45, banked), "20-184": doubleCurve(315, 282, 22.5, easing, { easement: true }),
  "20-185": doubleCurve(480, 447, 45, banked), "20-186": doubleCurve(480, 447, 22.5, easing, { easement: true }),
  "20-051": widening(310, 1), "20-052": widening(310, -1),
  // Double track, slab
  "20-006": double(248, slab), "20-014": double(186, slab), "20-025": double(124, slab), "20-044": double(62, slab),
  "20-187": doubleCurve(414, 381, 45, banked, slab), "20-188": doubleCurve(414, 381, 22.5, easing, { ...slab, easement: true }),
  // Viaducts. Kato makes no 62 mm or R315/282 double-track viaduct.
  "20-400": single(248, viaduct), "20-410": single(186, viaduct), "20-420": single(124, viaduct), "20-440": single(62, viaduct),
  "20-505": curve(249, 45, viaduct), "20-510": curve(282, 45, viaduct), "20-520": curve(315, 45, viaduct),
  "20-530": curve(348, 45, viaduct), "20-531": curve(348, 30, viaduct), "20-540": curve(381, 30, viaduct),
  "20-401": double(248, slabViaduct), "20-411": double(186, slabViaduct), "20-422": double(124, slabViaduct),
  "20-544": doubleCurve(414, 381, 45, banked, slabViaduct),
  "20-545": doubleCurve(414, 381, 22.5, easing, { ...slabViaduct, easement: true }),
  // Bridges
  ...colours({ "20-430": "red", "20-431": "green", "20-432": "gray", "20-433": "silver", "20-434": "black" },
    colour => single(248, { deck: "truss", colour })),
  ...colours({ "20-435": "green", "20-436": "light blue", "20-437": "silver", "20-438": "black" },
    colour => double(248, { deck: "truss", tie: "wood", colour })),
  ...colours({ "20-450": "red", "20-451": "green", "20-452": "gray", "20-453": "silver", "20-454": "black" },
    colour => single(186, { deck: "plate-girder", colour })),
  ...colours({ "20-460": "red", "20-461": "green", "20-462": "gray", "20-464": "black" },
    colour => single(124, { deck: "deck-girder", colour })),
};

export const itemOf = id => id.split(":")[0];

// Mirror a piece so a left-hand curve turns right.
export function mirrored(piece) {
  const flip = pose => ({ x: pose.x, y: -pose.y, h: -pose.h });
  return {
    ...piece, mirrored: true,
    ...(piece.angle !== undefined && { angle: -piece.angle }),
    ...(piece.side !== undefined && { side: -piece.side }),
    connectors: Object.fromEntries(Object.entries(piece.connectors).map(([key, pose]) => [key, flip(pose)])),
    routes: piece.routes.map(route => ({
      ...route,
      start: route.start && flip(route.start),
      prims: route.prims.map(p => p.type === "arc" ? { ...p, angle: -p.angle } : p.type === "shift" ? { ...p, dy: -p.dy } : p),
    })),
  };
}
