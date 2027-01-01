import { DistanceField, clamp, fbm, noise, polylineDistance, rectDistance, segmentDistance, smooth, mix, RAD } from "./util.js";

// What the landscape adds to each site: plan coordinates in mm, heights above the ground.
// Gaussian hills are [x, y, spreadX, spreadY, height]. Every shape is clipped against
// tracks, roads and structures by the distance fields below.
const PLANS = {
  "three-tatami": {
    bulbs: [[-1305, -650], [1305, -650], [-1305, 560], [1305, 560], [-1030, -120]],
    kerbed: ["front", "back"],
    kerbs: [
      { y: -650, side: 1, spans: [[-1262, 294], [336, 582], [658, 1262]] },
      { y: -650, side: -1, spans: [[-1262, -678], [-602, 582], [658, 1262]] },
      { y: 560, side: 1, spans: [[-1262, -560], [-520, 1262]] },
      { y: 560, side: -1, spans: [[-1262, 1262]] },
    ],
    zebras: [{ x: -200, y: -650, along: 0 }, { x: 560, y: -650, along: 0 }, { x: 620, y: -700, along: 90 }, { x: 620, y: -600, along: 90 }, { x: -540, y: 560, along: 0 }, { x: -640, y: -700, along: 90 }],
    stops: [{ x: 611, y: -690, h: 90 }, { x: 629, y: -610, h: -90 }, { x: -649, y: -690, h: 90 }],
    hills: [[-1190, 820, 150, 105, 92], [-770, 870, 200, 125, 172], [-360, 880, 190, 115, 142], [-60, 850, 110, 90, 62], [1150, 850, 150, 110, 128], [960, 900, 90, 80, 50]],
    shrine: { x: -540, y: 716, radius: 47, height: 46, foot: 590 },
    terraces: { rect: [-1320, 608, -985, 790], step: 9 },
    bamboo: [[-430, 690, 52]],
    ponds: [{ x: 1004, y: 165, rx: 112, ry: 118 }],
    fields: [
      { rect: [872, -345, 1030, -196], kind: "gold" }, { rect: [1036, -345, 1190, -196], kind: "stubble" },
      { rect: [872, -188, 1010, -40], kind: "flooded" }, { rect: [1016, -188, 1190, -40], kind: "veg" },
      { rect: [880, -888, 1030, -692], kind: "stubble" }, { rect: [1036, -888, 1186, -692], kind: "gold" }, { rect: [1192, -888, 1345, -692], kind: "veg" },
      { rect: [1000, -612, 1160, -450], kind: "flooded" }, { rect: [1166, -612, 1345, -400], kind: "gold" },
      { rect: [1232, -392, 1345, -210], kind: "veg" }, { rect: [1232, 190, 1345, 400], kind: "stubble" },
      { rect: [418, -330, 582, -240], kind: "veg" }, { rect: [418, -234, 582, -148], kind: "gold" },
      { rect: [-1120, 440, -900, 530], kind: "gold" }, { rect: [-892, 440, -690, 530], kind: "veg" }, { rect: [-682, 440, -470, 530], kind: "stubble" },
      { rect: [-460, 440, -250, 530], kind: "flooded" }, { rect: [-242, 440, -50, 530], kind: "veg" },
      { rect: [880, 440, 1060, 528], kind: "gold" }, { rect: [1066, 440, 1240, 528], kind: "stubble" },
    ],
    carpark: { rect: [236, -616, 396, -462], drive: [303, -640, 327, -610], heading: 90 },
    playground: [556, -70, 742, 70],
    sheds: [[1290, -290, 90], [-790, 485, 0], [1270, -790, 90]],
    poles: [
      { y: -622.5, from: -1240, to: 1240, step: 155 }, { y: 532.5, from: -1240, to: 1240, step: 155 },
      { x: 645, from: -590, to: -150, step: 140 }, { y: -96.5, from: -900, to: 560, step: 146 },
    ],
    lamps: [{ y: -677, from: -1180, to: 1220, step: 200 }, { y: 586.5, from: -1180, to: 1220, step: 240 }, { y: -143, from: -860, to: 560, step: 220 }],
    routes: [
      { loop: [[-1305, -650], [1305, -650]] },
      { loop: [[-1305, 560], [1305, 560]] },
      { via: true },
    ],
  },
  "one-tatami": {
    bulbs: [[-636, 0], [636, 0]], kerbed: [], kerbs: [],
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
  plan.road = (x, y) => {
    let d = 1e3;
    for (const { points, half } of lines) d = smin(d, polylineDistance(x, y, points) - half, 16);
    for (const [bx, by] of plan.bulbs) d = smin(d, Math.hypot(x - bx, y - by) - 37, 14);
    for (const [bx, by] of plan.bulbs) d = Math.max(d, 9 - Math.hypot(x - bx, y - by));
    if (plan.carpark) { d = Math.min(d, rectDistance(x, y, plan.carpark.rect)); d = smin(d, rectDistance(x, y, plan.carpark.drive), 8); }
    return d;
  };
  // Road, kerb and pavement, for keeping other things off.
  plan.street = (x, y) => {
    let d = plan.road(x, y);
    for (const k of plan.kerbs) for (const [a, b] of k.spans) d = Math.min(d, rectDistance(x, y, [a, k.y + Math.min(17 * k.side, 26 * k.side), b, k.y + Math.max(17 * k.side, 26 * k.side)]));
    return d;
  };
  const built = Object.entries(site.zones).filter(([, zone]) => zone.owner === "structures");
  plan.building = (x, y) => {
    let d = 1e3;
    for (const f of footprints) {
      const a = (f.h ?? 0) * RAD, dx = x - f.x, dy = y - f.y, u = Math.cos(a) * dx + Math.sin(a) * dy, v = Math.cos(a) * dy - Math.sin(a) * dx;
      d = Math.min(d, rectDistance(u, v, [-f.w / 2, -f.d / 2, f.w / 2, f.d / 2]));
    }
    return d;
  };
  plan.zone = (x, y) => { let d = 1e3; for (const [, zone] of built) d = Math.min(d, rectDistance(x, y, zone.rect)); return d; };
  plan.zoneAt = (x, y) => built.find(([, zone]) => rectDistance(x, y, zone.rect) <= 0)?.[0];

  for (const field of plan.fields) field.sdf = (x, y) => {
    const r = rectDistance(x, y, field.rect);
    return r > 14 ? r : Math.max(r, 37 - plan.track(x, y), 40 - plan.viaduct(x, y), 9 - plan.street(x, y));
  };
  plan.field = (x, y) => { let best = null, d = 1e3; for (const field of plan.fields) { const s = field.sdf(x, y); if (s < d) { d = s; best = field; } } return [d, best]; };
  for (const pond of plan.ponds) pond.sdf = (x, y) => {
    const dx = (x - pond.x) / pond.rx, dy = (y - pond.y) / pond.ry, a = Math.atan2(dy, dx);
    return (Math.hypot(dx, dy) - (.86 + .2 * noise(3 + Math.cos(a) * 1.7, 3 + Math.sin(a) * 1.7, 5))) * Math.min(pond.rx, pond.ry);
  };
  plan.pond = (x, y) => plan.ponds.reduce((d, pond) => Math.min(d, pond.sdf(x, y)), 1e3);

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
