import { DistanceField, clamp, fbm, noise, polylineDistance, recall, rectDistance, segmentDistance, smooth, mix, RAD } from "./util.js";

// What the landscape adds to each site: plan coordinates in mm, heights above the ground.
// Gaussian hills are [x, y, spreadX, spreadY, height]. Every shape is clipped against
// tracks, roads and structures by the distance fields below.
const PLANS = {
  "three-tatami": {
    bulbs: [[-1305, -650], [1150, -650], [-1305, 560], [1180, 560], [-1030, -120]],
    kerbed: ["front", "back"],
    kerbs: [
      { y: -650, side: 1, spans: [[-1262, 294], [336, 582], [658, 1106]] },
      { y: -650, side: -1, spans: [[-1262, -678], [-602, 582], [658, 1106]] },
      { y: 560, side: 1, spans: [[-1262, -560], [-520, 1136]] },
      { y: 560, side: -1, spans: [[-1262, 1136]] },
    ],
    zebras: [{ x: -200, y: -650, along: 0 }, { x: 690, y: -650, along: 0 }, { x: 620, y: -698, along: 90 }, { x: 620, y: -602, along: 90 }, { x: -540, y: 560, along: 0 }, { x: -640, y: -698, along: 90 }],
    stops: [{ x: 609.5, y: -712, h: 90 }, { x: 630.5, y: -588, h: -90 }, { x: -649, y: -712, h: 90 }],
    hills: [[-1190, 820, 150, 105, 92], [-770, 870, 200, 125, 172], [-360, 880, 190, 115, 142], [-60, 850, 110, 90, 78], [170, 860, 140, 95, 86], [360, 880, 90, 80, 50], [905, 720, 120, 52, 78]],
    shrine: { x: -540, y: 716, radius: 47, height: 46, foot: 590 },
    terraces: { rect: [-1320, 608, -985, 790], step: 9 },
    bamboo: [[-430, 690, 52], [30, 655, 40]],
    ponds: [{ x: 1004, y: 165, rx: 112, ry: 118 }],
    fields: [
      { rect: [872, -345, 1030, -196], kind: "gold" }, { rect: [1036, -345, 1190, -196], kind: "stubble" },
      { rect: [872, -188, 1010, -40], kind: "flooded" }, { rect: [1016, -188, 1190, -40], kind: "veg" },
      { rect: [664, -838, 820, -692], kind: "stubble" }, { rect: [826, -838, 980, -692], kind: "veg" }, { rect: [986, -838, 1140, -692], kind: "gold" },
      { rect: [664, -612, 850, -440], kind: "stubble" }, { rect: [856, -612, 1040, -440], kind: "gold" }, { rect: [1046, -612, 1238, -440], kind: "veg" },
      { rect: [534, -336, 590, -148], kind: "veg" }, { rect: [660, -336, 864, -244], kind: "stubble" }, { rect: [660, -238, 864, -150], kind: "gold" },
      { rect: [-1120, 440, -900, 530], kind: "gold" }, { rect: [-892, 440, -690, 530], kind: "veg" }, { rect: [-682, 440, -470, 530], kind: "stubble" },
      { rect: [-460, 440, -250, 530], kind: "gold" }, { rect: [-242, 440, -50, 530], kind: "veg" },
      { rect: [545, 440, 770, 528], kind: "gold" }, { rect: [778, 440, 1000, 528], kind: "veg" }, { rect: [1006, 440, 1236, 528], kind: "stubble" },
    ],
    carpark: { rect: [236, -616, 396, -462], drive: [303, -640, 327, -610], heading: 90 },
    playground: [556, -70, 742, 70],
    sheds: [[1125, -525, 0], [-790, 487, 0], [902, -770, 90]],
    poles: [
      { y: -622.5, from: -1240, to: 1100, step: 155 }, { y: 532.5, from: -1240, to: 1130, step: 155 },
      { x: 645, from: -590, to: -150, step: 140 }, { y: -96.5, from: -900, to: 440, step: 146 },
    ],
    lamps: [{ y: -677, from: -1180, to: 1100, step: 200 }, { y: 586.5, from: -1180, to: 1120, step: 240 }, { y: -143, from: -860, to: 560, step: 220 }],
    routes: [{ loop: [[-1305, -650], [1150, -650]] }, { loop: [[-1305, 560], [1180, 560]] }, { via: true }],
  },
  "six-tatami": {
    bulbs: [[-1440, -1152.5], [1440, -1152.5], [-1180, -622], [1180, -622], [-1080, -190], [1080, -190], [-1080, 400], [1080, 400]],
    kerbed: [], kerbs: [], walks: [[-1152.5, -1380, 1380], [-622, -1100, 1100], [-190, -1020, 1020]],
    zebras: [{ x: -11, y: -1152.5, along: 0 }, { x: 560, y: -1152.5, along: 0 }, { x: 4, y: -622, along: 0 }, { x: -420, y: -190, along: 0 }, { x: 380, y: -190, along: 0 }],
    stops: [{ x: 749.5, y: -668, h: -90 }, { x: 770.5, y: -1090, h: -90 }],
    hills: [[1180, 960, 190, 105, 150], [820, 890, 130, 80, 84], [1480, 800, 120, 95, 110], [1560, 520, 70, 120, 60], [-1560, 520, 75, 130, 64], [-1600, 860, 60, 110, 44]],
    shrine: { x: 1180, y: 860, radius: 47, height: 50, foot: 730 },
    bamboo: [[900, 800, 46], [-1540, 380, 40]],
    ponds: [{ x: 930, y: 530, rx: 118, ry: 74 }],
    fields: [
      ...["gold", "stubble", "veg", "flooded", "gold", "veg", "stubble", "gold", "flooded", "veg"].map((kind, i) => ({ rect: [-1050 + i * 212, 205, -846 + i * 212, 370], kind })),
      ...["veg", "gold", "stubble", "flooded", "gold", "veg"].map((kind, i) => ({ rect: [-600 + i * 228, 432, -380 + i * 228, 606], kind })),
      { rect: [-1060, 520, -840, 612], kind: "veg" }, { rect: [-832, 520, -640, 612], kind: "stubble" },
    ],
    sheds: [[-1120, 300, 90], [790, 480, 0]],
    poles: [{ y: -596, from: -1120, to: 1120, step: 160 }, { y: 426, from: -1040, to: 1040, step: 160 }, { y: -164, from: -1040, to: 1040, step: 160 }],
    lamps: [{ y: -1180, from: -1340, to: 1340, step: 200 }, { y: -648, from: -1080, to: 1080, step: 216 }, { y: -216, from: -980, to: 980, step: 196 }],
    routes: [{ loop: [[-1440, -1152.5], [1440, -1152.5]] }, { loop: [[-1080, -190], [1080, -190]] }, { loop: [[-1080, 400], [1080, 400]] }],
  },
  "one-tatami": {
    bulbs: [[-636, 0], [636, 0]], kerbed: [], kerbs: [], walks: [[0, -560, 560]],
    zebras: [{ x: -180, y: 0, along: 0 }, { x: 260, y: 0, along: 0 }], stops: [],
    hills: [[-905, 450, 75, 62, 52], [905, -450, 70, 60, 34]], ponds: [], bamboo: [[895, 445, 24]],
    fields: [], sheds: [],
    poles: [{ y: 23.5, from: -580, to: 580, step: 145 }], lamps: [{ y: -23.5, from: -500, to: 500, step: 200 }],
    routes: [{ loop: [[-636, 0], [636, 0]] }],
  },
};

const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
export const LANE = 8.6;

export function planLandscape(network, site, layoutId, footprints) {
  const { width, depth } = network.layout.board;
  const plan = { width, depth, ...(PLANS[layoutId] ?? PLANS["one-tatami"]), roads: site.roads, footprints };
  const ground = new DistanceField(width, depth, 72), raised = new DistanceField(width, depth, 72);
  for (const edge of network.edges) for (const p of edge.points) (p.z > 12 ? raised : ground).stamp(p.x, p.y);
  plan.track = (x, y) => ground.at(x, y);
  plan.viaduct = (x, y) => raised.at(x, y);

  const lines = site.roads.map(road => {
    const half = plan.kerbed.includes(road.id) ? 17 : road.width / 2 - 1;
    return { points: road.points, half };
  });
  const apart = (dx, dy) => Math.sqrt(dx * dx + dy * dy);
  plan.road = recall((x, y) => {
    let d = 1e3;
    for (const { points, half } of lines) d = smin(d, polylineDistance(x, y, points) - half, 16);
    for (const [bx, by] of plan.bulbs) d = smin(d, apart(x - bx, y - by) - 37, 14);
    for (const [bx, by] of plan.bulbs) d = Math.max(d, 9 - apart(x - bx, y - by));
    if (plan.carpark) { d = Math.min(d, rectDistance(x, y, plan.carpark.rect)); d = smin(d, rectDistance(x, y, plan.carpark.drive), 8); }
    return d;
  });
  // Road, kerb and pavement, for keeping other things off.
  const kerbs = plan.kerbs.flatMap(k => k.spans.map(([a, b]) => [a, k.y + Math.min(17 * k.side, 26 * k.side), b, k.y + Math.max(17 * k.side, 26 * k.side)]));
  plan.street = recall((x, y) => {
    let d = plan.road(x, y);
    for (const kerb of kerbs) d = Math.min(d, rectDistance(x, y, kerb));
    return d;
  });
  const built = Object.entries(site.zones).filter(([, zone]) => zone.owner === "structures");
  const open = kind => kind === "platform" || kind?.endsWith("plaza");
  const blocks = footprints.map(f => {
    const a = (f.h ?? 0) * RAD;
    return { x: f.x, y: f.y, c: Math.cos(a), s: Math.sin(a), rect: [-f.w / 2, -f.d / 2, f.w / 2, f.d / 2], reach: Math.hypot(f.w, f.d) / 2 + .01, open: open(f.kind) };
  });
  plan.building = (x, y, walking = false) => {
    let d = 1e3;
    for (const f of blocks) {
      if (walking && f.open) continue;
      const dx = x - f.x, dy = y - f.y, far = d + f.reach;
      if (far < 0 || dx * dx + dy * dy > far * far) continue; // cannot be nearer than the best so far
      d = Math.min(d, rectDistance(f.c * dx + f.s * dy, f.c * dy - f.s * dx, f.rect));
    }
    return d;
  };
  plan.zone = (x, y) => { let d = 1e3; for (const [, zone] of built) d = Math.min(d, rectDistance(x, y, zone.rect)); return d; };
  plan.zoneAt = (x, y) => built.find(([, zone]) => rectDistance(x, y, zone.rect) <= 0)?.[0];

  for (const field of plan.fields) field.sdf = (x, y) => {
    const r = rectDistance(x, y, field.rect);
    return r > 14 ? r : Math.max(r, 37 - plan.track(x, y), 40 - plan.viaduct(x, y), 9 - plan.street(x, y));
  };
  plan.field = recall((x, y) => {
    let best = null, d = 1e3;
    for (const field of plan.fields) {
      if (rectDistance(x, y, field.rect) >= d) continue;
      const s = field.sdf(x, y); if (s < d) { d = s; best = field; }
    }
    return [d, best];
  });
  for (const pond of plan.ponds) pond.sdf = (x, y) => {
    const dx = (x - pond.x) / pond.rx, dy = (y - pond.y) / pond.ry, a = Math.atan2(dy, dx);
    const edge = (Math.hypot(dx, dy) - (.86 + .2 * noise(3 + Math.cos(a) * 1.7, 3 + Math.sin(a) * 1.7, 5))) * Math.min(pond.rx, pond.ry);
    return Math.max(edge, 46 - plan.track(x, y));
  };
  plan.pond = recall((x, y) => plan.ponds.reduce((d, pond) => Math.min(d, pond.sdf(x, y)), 1e3));

  const bare = (x, y) => {
    let h = 0;
    for (const [hx, hy, sx, sy, amp] of plan.hills) h += amp * Math.exp(-(((x - hx) / sx) ** 2 + ((y - hy) / sy) ** 2) / 2);
    if (h < .4) return 0;
    const mask = smooth(0, 95, Math.min(plan.viaduct(x, y) < 71.9 ? plan.viaduct(x, y) - 40 : 200, plan.track(x, y) < 71.9 ? plan.track(x, y) - 30 : 200)) * smooth(7, 75, Math.min(plan.road(x, y), 90));
    const ridge = 1 - Math.abs(fbm(x / 130, y / 130, 4, 41) * 2 - 1);
    return Math.max(0, h * (.66 + .46 * ridge) + (fbm(x / 34, y / 34, 3, 8) - .5) * Math.min(14, h * .3)) * mask;
  };
  plan.height = (x, y) => {
    let h = bare(x, y);
    const t = plan.terraces, s = plan.shrine;
    if (t && h > .5) {
      const inside = smooth(6, -26, rectDistance(x, y, t.rect));
      if (inside > 0) { const k = h / t.step, f = k - Math.floor(k); h = mix(h, (Math.floor(k) + smooth(.72, 1, f)) * t.step, inside); }
    }
    if (s) {
      const yard = Math.hypot((x - s.x) * .9, y - s.y); h = mix(s.height, h, smooth(s.radius, s.radius + 34, yard));
      const top = s.y - s.radius + 4;
      if (y < top + 8 && Math.abs(x - s.x) < 34) {
        const climb = clamp((y - s.foot) / (top - s.foot)) * s.height - .8;
        h = mix(climb, h, smooth(9, 32, Math.abs(x - s.x)));
      }
    }
    const [d, field] = plan.field(x, y);
    if (field && d < 7) h += 1.3 * smooth(7, 4.5, d) * smooth(-.5, 1.5, d) - (field.kind === "flooded" ? 2.6 : 1.1) * smooth(.8, -1.2, d);
    const p = plan.pond(x, y);
    if (p < 16) h += 1.2 * smooth(16, 7, p) * smooth(-2, 5, p) - 9 * smooth(3, -26, p) - 2 * smooth(3, -3, p);
    return h;
  };
  plan.slope = (x, y) => Math.hypot(plan.height(x + 4, y) - plan.height(x - 4, y), plan.height(x, y + 4) - plan.height(x, y - 4)) / 8;

  // True when a disc of radius r and height h clears everything solid.
  plan.clear = (x, y, r, h = 10) => Math.abs(x) < width / 2 - 12 - r && Math.abs(y) < depth / 2 - 12 - r
    && plan.track(x, y) > 20.5 + r && plan.viaduct(x, y) > (h > 30 ? 34 : 23) + r
    && plan.street(x, y) > r && plan.building(x, y) > r + 2;
  plan.open = (x, y, r, h) => plan.clear(x, y, r, h) && plan.field(x, y)[0] > r * .7 && plan.pond(x, y) > r * .6 + 2
    && (!plan.shrine || (Math.hypot(x - plan.shrine.x, y - plan.shrine.y) > plan.shrine.radius - 4 + r * .5 && !(y < plan.shrine.y && Math.abs(x - plan.shrine.x) < 11 + r * .6)))
    && (!plan.playground || rectDistance(x, y, plan.playground) > r);
  return plan;
}
