import { arc, shift, straight, TRACK_PITCH } from "./geometry.js";

// Geometry of each Kato Unitrack piece, keyed by Kato item number. Each piece has
// connectors (named end poses; heading points OUT of the piece) and routes (rail
// centrelines). `cant` is superelevation in degrees at [start, end], leaning inwards.
// `kind` and `deck` drive rendering. IDs starting "TBD-" await catalog research.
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
// Widens the double track by `spread` on each side to straddle an island platform.
const widening = (length, spread) => ({
  kind: "widening", tracks: 2, length, spread, tie: "concrete", deck: "ground",
  connectors: { in: IN, out: { x: length, y: 0, h: 0 } },
  routes: [[half, spread, "left"], [-half, -spread, "right"]].map(([y, dy, id]) => ({
    id, from: "in", to: "out", start: { x: 0, y, h: 0 }, prims: [shift(length, dy)],
  })),
});

const CANT = 5;
export const PIECES = {
  "20-000": single(248), "20-010": single(186), "20-020": single(124), "20-040": single(62),
  "20-041": single(62, { feeder: true }), "20-046": single(62, { bumper: "A" }), "20-047": single(62, { bumper: "B" }),
  "20-875": single(248, { tie: "concrete" }),
  "20-100": curve(249, 45), "20-101": curve(249, 15), "20-110": curve(282, 45), "20-111": curve(282, 15),
  "20-120": curve(315, 45), "20-121": curve(315, 15), "20-130": curve(348, 30), "20-132": curve(348, 45),
  "20-140": curve(381, 30), "20-150": curve(718, 15), "20-160": curve(481, 15),
  "20-202": turnout(186, 718, 15, 1), "20-203": turnout(186, 718, 15, -1),
  "20-004": double(248), "20-012": double(186), "20-023": double(124), "20-042": double(62),
  "20-043": double(62, { feeder: true }),
  "20-181": doubleCurve(414, 381, 45, [CANT, CANT]),
  "20-182": doubleCurve(414, 381, 22.5, [0, CANT], { easement: true }),
  "20-183": doubleCurve(315, 282, 45, [CANT, CANT]),
  "20-184": doubleCurve(315, 282, 22.5, [0, CANT], { easement: true }),
  "20-051": widening(310, 16.5),
  "20-437": double(248, { deck: "truss", tie: "wood" }),
  "TBD-V248": double(248, { deck: "viaduct" }), "TBD-V186": double(186, { deck: "viaduct" }),
  "TBD-V124": double(124, { deck: "viaduct" }), "TBD-V62": double(62, { deck: "viaduct" }),
  "TBD-VC45": doubleCurve(315, 282, 45, [CANT, CANT], { deck: "viaduct" }),
  "TBD-VC22": doubleCurve(315, 282, 22.5, [0, CANT], { deck: "viaduct", easement: true }),
};

// Mirror a piece so a left-hand curve turns right.
export function mirrored(piece) {
  const flip = pose => ({ x: pose.x, y: -pose.y, h: -pose.h });
  return {
    ...piece, mirrored: true,
    ...(piece.angle !== undefined && { angle: -piece.angle }),
    connectors: Object.fromEntries(Object.entries(piece.connectors).map(([key, pose]) => [key, flip(pose)])),
    routes: piece.routes.map(route => ({
      ...route,
      start: route.start && flip(route.start),
      prims: route.prims.map(p => p.type === "arc" ? { ...p, angle: -p.angle } : p.type === "shift" ? { ...p, dy: -p.dy } : p),
    })),
  };
}
