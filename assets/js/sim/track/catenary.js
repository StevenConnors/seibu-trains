import { poseOnEdge } from "../core/network.js";
import { at, edgeFrame, frameAt, pieceFrame, rgb, v3 } from "./geo.js";
import { wallOf } from "./elevated.js";

const CONTACT = 34, CARRY = 39.2, BEAM = 42.5, UP = v3(0, 1, 0);
const POLE = rgb(0x918f87), STEEL = rgb(0x9da3a5), GLASS = rgb(0xe6e7e2), RUST = rgb(0x6c5547);
const angleGap = (a, b) => { const d = Math.abs((a - b) % 180); return Math.min(d, 180 - d); };
const between = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };

// Poles stand clear of every track and road; the beam widens over parallel tracks.
export function planMasts(network, site) {
  const supports = new Map(network.edges.map(e => [e, []])), masts = [];
  const overhead = network.edges.filter(e => e.piece.z > 20).flatMap(e => e.points);
  const order = [...network.pieces].filter(p => p.def.deck !== "truss" && p.def.kind !== "turnout").sort((a, b) => b.def.tracks - a.def.tracks || a.index - b.index);
  for (const piece of network.pieces.filter(p => p.def.deck === "truss")) for (const edge of piece.edges) supports.get(edge).push(24, edge.length - 24);
  // Is this very track already held up nearby? Parallel neighbours do not count.
  const covered = ({ x, y, h: heading }, z, d) => masts.some(m => Math.abs(m.z - z) < 5 && m.hits.some(h => {
    const a = heading * Math.PI / 180, dx = h.x - x, dy = h.y - y;
    return Math.hypot(dx, dy) < d && Math.abs(-Math.sin(a) * dx + Math.cos(a) * dy) < 20;
  }));
  for (const piece of order) {
    const length = piece.edges[0].length, elevated = piece.def.deck === "viaduct", n = length < 120 ? 0 : piece.def.kind === "widening" ? 2 : 1;
    stationLoop: for (let i = 0; i < n; i++) for (const nudge of [0, 16, -16, 32, -32, 48, -48, 64, -64, 80, -80, 96, -96]) {
      const t = (i + .5) / n + nudge / length; if (t < .03 || t > .97) continue;
      const f = pieceFrame(piece, t), me = poseOnEdge(piece.edges[0], piece.edges[0].length * t);
      if (covered(me, piece.z, nudge ? 70 : 118)) continue stationLoop;
      if (!elevated && overhead.some(p => Math.hypot(p.x - f.p.x, p.y + f.p.z) < 62)) continue;
      const hits = [];
      for (const edge of network.edges) {
        if (Math.abs(edge.piece.z - piece.z) > 2) continue;
        for (let k = 1; k < edge.points.length; k++) {
          const a = edge.points[k - 1], b = edge.points[k], da = v3(a.x, 0, -a.y).sub(f.p).setY(0), db = v3(b.x, 0, -b.y).sub(f.p).setY(0), u = da.dot(f.t), v = db.dot(f.t);
          if (u > 0 === v > 0 || angleGap(a.h, me.h) > 20) continue;
          const w = u / (u - v), lat = da.dot(f.l) * (1 - w) + db.dot(f.l) * w;
          if (Math.abs(lat) < 230) hits.push({ edge, s: a.s + (b.s - a.s) * w, lat, h: a.h, x: a.x + (b.x - a.x) * w, y: a.y + (b.y - a.y) * w });
        }
      }
      hits.sort((a, b) => a.lat - b.lat);
      let lo = hits.findIndex(h => h.edge === piece.edges.at(-1)), hi = hits.findIndex(h => h.edge === piece.edges[0]);
      if (lo < 0 || hi < 0) continue; if (lo > hi) [lo, hi] = [hi, lo];
      const off = elevated ? wallOf(piece.def) + 1.7 : piece.def.angle ? 17.4 : 15.2; // car centres swing in on curves
      const joins = (next, gap) => gap < off + 13.4 || piece.def.tracks < 2 && next.edge.piece.def.tracks < 2 && gap < 70 && !covered(next, piece.z, 118);
      while (lo > 0 && joins(hits[lo - 1], hits[lo].lat - hits[lo - 1].lat)) lo--;
      while (hi < hits.length - 1 && joins(hits[hi + 1], hits[hi + 1].lat - hits[hi].lat)) hi++;
      const mine = hits.slice(lo, hi + 1), right = mine[0].lat - off, left = mine.at(-1).lat + off;
      const blocked = [left, right].some(lat => { const p = at(f, lat, 0); return !elevated && (site?.roads ?? []).some(r => r.points.slice(1).some((b, k) => between(p.x, -p.z, r.points[k], b) < r.width / 2 + 4)); });
      if (blocked || left - right > 185) continue;
      for (const h of mine) supports.get(h.edge).push(h.s);
      masts.push({ f, z: piece.z, hits: mine, left, right, elevated, curve: Math.sign(piece.def.angle ?? 0), index: masts.length });
      break;
    }
  }
  for (const list of supports.values()) list.sort((a, b) => a - b);
  return { masts, supports };
}

export function buildMast(mast, out) {
  const { f: source, left, right, hits, elevated } = mast, { mast: geo } = out, f = { ...source, u: UP }, foot = elevated ? -9 : -7, top = 53, rise = 4.2;
  const P = (lat, up, along = 0) => at(f, lat, up, along);
  for (const lat of [left, right]) {
    const s = lat === left ? 1 : -1;
    geo.color = POLE; geo.tube([P(lat, foot), P(lat, top)], [1.15, .8], 10);
    if (elevated) geo.box(f, [0, -4.5, lat - s * .9], [4, 8, 2.2]); else geo.box(f, [0, foot + .9, lat], [5.4, 2, 5.4], "b");
    geo.color = STEEL;
    for (const y of [BEAM, BEAM + rise, top - 3.4]) geo.tube([P(lat, y - .6), P(lat, y + .6)], 1.15, 8);
    geo.beam(P(lat, BEAM - 7), P(lat - s * 6.5, BEAM), .6, .6, f.t);
    geo.beam(P(lat - s * 2.6, top - 3.4), P(lat + s * 3.4, top - 3.4), .5, .5); // feeder arm
    for (const x of [-2.3, 3]) { geo.color = GLASS; geo.tube([P(lat + s * x, top - 3.1), P(lat + s * x, top - 1.5)], [.42, .3], 6); geo.color = STEEL; }
  }
  for (const along of [-.75, .75]) for (const y of [BEAM, BEAM + rise]) geo.beam(P(right, y, along), P(left, y, along), .42, .5);
  const n = Math.max(6, Math.round((left - right) / 6)), step = (left - right) / n;
  for (let i = 0; i < n; i++) { const a = right + i * step, up = i % 2; for (const along of [-.75, .75]) geo.beam(P(a, BEAM + (up ? rise : 0), along), P(a + step, BEAM + (up ? 0 : rise), along), .34, .34, f.t); if (i) geo.beam(P(a, BEAM + (up ? rise : 0), -.75), P(a, BEAM + (up ? rise : 0), .75), .3, .3); }
  hits.forEach((h, i) => {
    const side = i % 2 ? 1 : -1, sway = .9 * side, x = h.lat;
    geo.color = STEEL; geo.beam(P(x, BEAM, 0), P(x, CARRY + 1.9), .5, .5, f.t);
    geo.color = GLASS; for (const y of [0, .55, 1.1]) geo.tube([P(x, CARRY + .35 + y), P(x, CARRY + .7 + y)], [.72, .38], 8, false);
    geo.color = STEEL; geo.beam(P(x + side * 6.6, BEAM), P(x + side * 6.6, CONTACT + 2.2), .42, .42, f.t);
    geo.color = GLASS; geo.tube([P(x + side * 6.5, CONTACT + 2.3), P(x + side * 5, CONTACT + 2.3)], .5, 6);
    geo.color = RUST; geo.beam(P(x + side * 5, CONTACT + 2.3), P(x - sway, CONTACT + .25), .3, .3, f.t);
  });
}

// Contact wire, sagging messenger and droppers, as camera-facing ribbons.
export function buildWires(network, { supports }, wire) {
  const overhead = network.edges.filter(e => e.piece.z > 20).flatMap(e => e.points);
  const ribbon = (points, radius) => {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], t = b.clone().sub(a).normalize(), base = wire.pos.length / 3;
      for (const [p, s] of [[a, -1], [a, 1], [b, 1], [b, -1]]) wire.vert(p, UP, 0, 0, { aRun: [t.x, t.y, t.z, s * radius] });
      wire.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  };
  // distance from an edge end to the next support along the line
  const beyond = (edge, end, depth = 0, seen = new Set()) => {
    if (depth > 5 || seen.has(edge)) return 80; seen.add(edge);
    const link = edge.ends[end].links[0]; if (!link) return 80;
    const list = supports.get(link.edge), L = link.edge.length;
    if (list.length) return link.end === 0 ? list[0] : L - list.at(-1);
    return L + beyond(link.edge, 1 - link.end, depth + 1, seen);
  };
  for (const edge of network.edges) {
    const stops = [-beyond(edge, 0), ...supports.get(edge), edge.length + beyond(edge, 1)];
    const carry = s => {
      let i = 1; while (i < stops.length - 1 && stops[i] < s) i++;
      const a = stops[i - 1], b = stops[i], q = (s - a) / (b - a || 1), sag = Math.min(3.4, (b - a) ** 2 / 9000);
      return CARRY - sag * 4 * q * (1 - q);
    };
    const n = Math.max(1, Math.ceil(edge.length / 12)), low = [], high = [];
    for (let i = 0; i <= n; i++) {
      const s = edge.length * i / n, p = poseOnEdge(edge, s), f = frameAt({ ...p, cant: 0 });
      const under = edge.piece.z < 20 && overhead.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 50);
      low.push(at(f, 0, CONTACT)); high.push(at(f, 0, under ? Math.min(carry(s), 36.4) : carry(s)));
      if (i % 2) ribbon([low.at(-1), high.at(-1)], .035);
    }
    ribbon(low, .075); ribbon(high, .065);
  }
}
