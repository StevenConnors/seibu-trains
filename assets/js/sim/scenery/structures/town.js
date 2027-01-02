import { compileLayout } from "../../core/network.js";
import { LAYOUTS } from "../../core/layouts.js";
import { SITES } from "../sites.js";
import { CATALOG } from "./buildings.js";
import { STATION_AREAS } from "./station.js";

// Placement. A row is a street frontage: y is the building line, face the plan
// direction the fronts look ("S" = -y, towards the usual camera).
const ROWS = {
  "three-tatami": [
    { id: "front", x: [-1000, -345], y: -616, face: "S", list: "shops2 business parkingS tenant low2 konbini business2 office low shops2b" },
    { id: "shopping-west", x: [-1335, -672], y: -684, face: "N", list: "restaurant low shopsRed shops2 parkingS beige old" },
    { id: "shopping-east", x: [-608, 396], y: -684, face: "N", list: "low2 shopsBlue business3 parkingS low shops2b konbini low2 shops2 bikes low shopsRed" },
    { id: "lane-west", x: [-1335, -672], y: -888, face: "S", list: "family old beigeM charcoal brown blueroof old2 beige" },
    { id: "lane-east", x: [-608, 396], y: -888, face: "S", list: "old familyDark beige aptBlue brown blueroof old2 charcoal parkingS family beigeM" },
    { id: "inner-south", x: [-895, -215], y: -152, face: "N", list: "aptNavy office business mansionC tenant2 mansionD shops2", fit: 175 },
    { id: "inner-south-e", x: [-28, 396], y: -152, face: "N", list: "shopping tenant mansionD business2 fashion office business3", fit: 175 },
    { id: "inner-north", x: [-895, 396], y: -88, face: "S", list: "shops2 mansionS konbini business3 shopsBlue koban low shops2b office parkingS tenant2 fashion business2 shopsRed low2 business parkingS mansionS" },
    { id: "inner-lane", x: [-895, 396], y: 42, face: "S", list: "old beige familyDark brown old2 blueroof charcoal aptBlue beigeM family old aptNavy beige blueroof old2 brown" },
    { id: "depot", x: [-695, 118], y: 134, face: "S", list: "workshop signalTower crewOffice bikesD" },
  ],
  "six-tatami": [
    { id: "front-west", x: [-1240, -228], y: -1118.5, face: "S", list: "shops2b business parkingS tenant low2 konbini office business2 low shops2" },
    { id: "front-east", x: [204, 1240], y: -1118.5, face: "S", list: "tenant2 fashion bikes business3 koban low2 office shopsRed parkingS mansionS" },
    { id: "shopping", x: [-1390, 1390], y: -1186.5, face: "N", list: "restaurant low shopsRed shops2 parkingS beige shopsBlue low2 konbini old shops2b postal family" },
    { id: "inner", x: [-1110, 1110], y: -656, face: "N", list: "aptNavy office business mansionC tenant2 mansionD shops2 shopping tenant business2 fashion business3 parkingS" },
    { id: "town-north", x: [-1050, 1050], y: -156, face: "S", list: "shops2 mansionS konbini business3 shopsBlue koban low shops2b office parkingS tenant2 fashion business2 shopsRed low2" },
    { id: "town-north-lane", x: [-1050, 1050], y: -18, face: "S", list: "old beige familyDark brown old2 blueroof charcoal aptBlue beigeM family aptNavy" },
    { id: "town-south", x: [-1050, 1050], y: -224, face: "N", list: "mansionS low tenant shopsRed parkingS low2 business shops2b restaurant office shops2" },
    { id: "town-south-lane", x: [-1050, 1050], y: -446, face: "S", list: "beige old2 charcoal familyDark old brown aptNavy blueroof beigeM family" },
    { id: "depot", x: [-410, 610], y: 738, face: "S", list: "workshop crewOffice signalTower bikesD workshop parkingS crewOffice" },
    { id: "farm", x: [-1050, -640], y: 438, face: "S", list: "old old2 blueroof brown old family" },
  ],
  "one-tatami": [
    { id: "north", x: [-596, 596], y: 32, face: "S", list: "shopsRed business konbini tenant2 fashion tenant office parkingS business2 shopsBlue low shops2" },
    { id: "north-lane", x: [-596, 596], y: 152, face: "S", list: "old beige brown family blueroof old2 aptBlue charcoal beigeM familyDark beige old brown" },
    { id: "south", x: [-596, 596], y: -32, face: "N", list: "shops2 postal low restaurant shopsBlue low2 parkingS shops2b business3 koban low shopsRed" },
    { id: "south-lane", x: [-596, 596], y: -230, face: "S", list: "beige old2 charcoal familyDark old brown aptNavy blueroof beigeM family old beige parkingS", low: true },
  ],
};
// Back lanes, [x0, y0, x1, y1].
const ALLEYS = { "three-tatami": [[-896, 25, 396, 40.5], [-604, -899, 396, -889], [-1330, -899, -676, -889]], "six-tatami": [[-1050, -34, 1050, -20]], "one-tatami": [[-560, 143, 560, 150.5]] };
const MAKE = { ...CATALOG, parkingS: () => CATALOG.parking({ w: 64, d: 62 }), bikesD: () => CATALOG.bikes({ w: 110, d: 34 }), postal: CATALOG.postOffice };
const cache = new WeakMap();

const overlap = (a, b, m = 0) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + m && Math.abs(a.y - b.y) < (a.d + b.d) / 2 + m;

function obstacles(layout) {
  const list = [];
  for (const edge of compileLayout(layout).edges) for (let i = 0; i < edge.points.length; i += 2) { const p = edge.points[i]; list.push([p.x, p.y, p.z > 10 ? 26 : 17]); }
  return list;
}
const clear = (f, track) => track.every(([x, y, r]) => Math.hypot(Math.max(Math.abs(x - f.x) - f.w / 2, 0), Math.max(Math.abs(y - f.y) - f.d / 2, 0)) > r);

// Deterministic plan: { buildings, paving, station } with plan rectangles.
export function planTown(layout) {
  if (cache.has(layout)) return cache.get(layout);
  const key = Object.keys(ROWS).find(id => LAYOUTS[id] === layout) ?? "one-tatami", site = SITES[key], track = obstacles(layout), buildings = [], paving = [];
  const roads = site.roads.map(({ points: [[x0, y0], [x1, y1]], width }) => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.abs(x1 - x0) || width, d: Math.abs(y1 - y0) || width }));
  const station = layout.stations[0], taken = station ? STATION_AREAS.map(a => ({ x: station.center.x + a.dx, y: station.center.y + a.dy, w: a.w, d: a.d })) : [];
  for (const line of ROWS[key]) {
    const names = line.list.split(" "); let x = line.x[0], i = 0, misses = 0;
    while (x < line.x[1] - 30 && misses < 90) {
      let placed = false;
      for (let t = 0; t < 4 && !placed; t++) {
        const name = names[(i + t) % names.length], b = MAKE[name](); if (x + b.w > line.x[1]) continue;
        const f = { x: x + b.w / 2, y: line.y + (line.face === "S" ? 1 : -1) * b.d / 2, w: b.w, d: b.d, h: line.face === "S" ? 0 : 180, height: b.h, kind: "building", item: b.item, name, row: line.id };
        if (!clear(f, track) || roads.some(r => overlap(f, r, 4)) || taken.some(r => overlap(f, r, .5))) continue;
        f.model = b; buildings.push(f); taken.push(f); x += b.w + (line.face === "S" && line.id.includes("lane") ? 3 : 1.5); i += t + 1; placed = true; misses = 0;
      }
      if (!placed) { x += 8; misses++; }
    }
  }
  const strip = (x0, y0, x1, y1, kind) => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, d: y1 - y0, h: 0, height: 1, kind });
  if (station) {
    const { x, y } = station.center;
    paving.push(strip(x - 204, y - 243, x + 182, y - 63, "plaza"), strip(x - 84, y + 51, x + 92, y + 239, "north-plaza"));
  }
  for (const [x0, y0, x1, y1] of ALLEYS[key]) paving.push(strip(x0, y0, x1, y1, "alley"));
  const plan = { key, buildings, paving, station };
  cache.set(layout, plan); return plan;
}

export function planFootprints(layout) {
  const { buildings, paving, station } = planTown(layout), out = buildings.map(({ model, ...f }) => f);
  if (station) for (const a of STATION_AREAS) out.push({ x: station.center.x + a.dx, y: station.center.y + a.dy, w: a.w, d: a.d, h: station.center.h, height: a.h, kind: a.kind, item: a.kind === "platform" ? "23-170" : "23-122" });
  return [...out, ...paving];
}
