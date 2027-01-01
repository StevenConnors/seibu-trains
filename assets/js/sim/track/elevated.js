import { viaductPiers } from "../core/bom.js";
import { at, edgeFrame, frameAt, pieceFrame, rgb, v3 } from "./geo.js";
import { BASE, HALF_TIE, RAIL, railAlong, shifted, tieCount, tieKind } from "./permanent-way.js";

const GREY = rgb(0xb9b9b1), PLINTH = rgb(0xaaa9a1), DIRTY = rgb(0x8f8f87), PIER = rgb(0xb0b0a8);
export const wallOf = def => def.tracks === 2 ? 22 : 16;
export const SOFFIT = -13; // underside of the girders
const UP = v3(0, 1, 0);

// Concrete deck: canted plinths, drained walkways, parapets and four girders.
export function buildViaduct(piece, out) {
  const { def } = piece, WALL = wallOf(def), kind = tieKind(def), n = tieCount(piece), curved = def.kind === "curve", half = HALF_TIE[kind], type = 1;
  const two = piece.edges.length > 1, length = Math.max(...piece.edges.map(e => e.length)), count = curved ? Math.ceil(length / 6) : 4, { deck } = out;
  const ends = [.18 / length, 1 - .18 / length], ts = [ends[0], ...Array.from({ length: count - 1 }, (_, i) => (i + 1) / count), ends[1]];
  const rows = ts.map(t => {
    const row = [], fs = piece.edges.map(e => edgeFrame(e, e.length * t));
    if (fs.length === 2 && fs[0].p.clone().sub(fs[1].p).dot(fs[0].l) < 0) fs.reverse();
    const level = f => ({ ...f, l: v3(f.l.x, 0, f.l.z).normalize(), u: UP });
    const push = (f, lat, up, color, tie) => row.push({ p: at(f, lat, up), color, tie: tie ? [t * n, half - Math.abs(lat), type] : [0, 0, 0] });
    const plinth = f => {
      const tie = kind !== "slab";
      for (const lat of [10.2, 9.3, 0, -9.3, -10.2]) push(f, lat, Math.abs(lat) > 10 ? -3.3 : -2.55, PLINTH, tie);
    };
    const L = fs[0], R = fs.at(-1), a = level(L), b = level(R);
    push(a, WALL, -9, DIRTY); push(a, WALL, 5, GREY); push(a, WALL - 1.1, 5, GREY); push(a, WALL - 1.1, -3.9, GREY); push(a, WALL - 4.3, -3.9, GREY); push(a, WALL - 4.3, -5.3, DIRTY); push(a, 11.4, -5.3, DIRTY);
    plinth(L); if (two) { push(a, -11.3, -5.3, DIRTY); push(b, 11.3, -5.3, DIRTY); plinth(R); }
    push(b, -11.4, -5.3, DIRTY); push(b, -WALL + 4.3, -5.3, DIRTY); push(b, -WALL + 4.3, -3.9, GREY); push(b, -WALL + 1.1, -3.9, GREY); push(b, -WALL + 1.1, 5, GREY); push(b, -WALL, 5, GREY); push(b, -WALL, -9, DIRTY);
    // underside, right to left
    const girder = (f, lat) => { push(f, lat - 1.7, -9, GREY); push(f, lat - 1.5, SOFFIT, DIRTY); push(f, lat + 1.5, SOFFIT, DIRTY); push(f, lat + 1.7, -9, GREY); };
    if (two) { girder(b, -14); girder(b, 3); girder(a, -3); girder(a, 14); } else { girder(a, -8); girder(a, 8); } push(a, WALL, -9, DIRTY);
    return row;
  });
  const across = [0]; for (let k = 1; k < rows[0].length; k++) across.push(across[k - 1] + rows[0][k].p.distanceTo(rows[0][k - 1].p));
  let run = 0;
  for (let i = 1; i < rows.length; i++) {
    const step = length * (ts[i] - ts[i - 1]);
    for (let k = 0; k + 1 < rows[i].length; k++) {
      const q = [rows[i - 1][k], rows[i][k], rows[i][k + 1], rows[i - 1][k + 1]];
      const n0 = q[1].p.clone().sub(q[0].p).cross(q[3].p.clone().sub(q[0].p)).negate().normalize();
      const base = deck.pos.length / 3;
      deck.quad(...q.map(x => x.p), n0, [run, across[k], run + step, across[k], run + step, across[k + 1], run, across[k + 1]], q.map(x => ({ aTie: x.tie })));
      q.forEach((x, j) => deck.col.splice((base + j) * 3, 3, ...x.color));
    }
    run += step;
  }
  // end webs and diaphragms
  const { solid } = out; solid.color = DIRTY;
  for (const t of [ends[0] + .8 / length, 1 - ends[0] - .8 / length, ...(length > 200 ? [1 / 3, 2 / 3] : [.5])]) {
    const f = pieceFrame(piece, t); solid.box(f, [0, -10.3, 0], [1.4, 3, two ? 58 : 27], "t");
  }
  for (const row of [rows[0], rows.at(-1)]) {
    deck.color = DIRTY; const f = pieceFrame(piece, row === rows[0] ? 0 : 1), nrm = f.t.clone().multiplyScalar(row === rows[0] ? -1 : 1);
    const last = row.length - (two ? 17 : 9); for (let k = 1; k + 1 < last; k++) { const c = row[k].p.clone(), d = row[k + 1].p.clone(), y = piece.z - 9; deck.quad(c, d, v3(d.x, y, d.z), v3(c.x, y, c.z), nrm); }
  }
  // parapet pilasters, coping joints, slab joints
  const panels = Math.round(length / 31);
  for (let i = 0; i < panels; i++) {
    const t = (i + .5) / panels;
    for (const s of [1, -1]) {
      const edge = piece.edges.map(e => edgeFrame(e, e.length * t)).sort((p, q) => s * (q.p.clone().sub(p.p).dot(p.l)))[0];
      const f = { ...edge, l: v3(edge.l.x, 0, edge.l.z).normalize(), u: UP };
      solid.color = GREY; solid.box(f, [0, -2.2, s * (WALL + .2)], [1.5, 13.4, .7]);
      solid.color = rgb(0x77776f); solid.box(f, [length / panels / 2, -1.8, s * (WALL - .55)], [.16, 13.7, 1.16]);
    }
    if (kind === "slab") for (const e of piece.edges) { const f = edgeFrame(e, e.length * t); solid.color = rgb(0x6c6b65); solid.box(f, [0, -2.56, 0], [.35, .06, 18.4], "b"); }
  }
}

// 248 mm parallel-chord Warren through truss with open timber deck.
const COLOURS = { silver: 0xc3c7c9, green: 0x5c8a70, "light blue": 0x86b4cc, black: 0x2a2c2e, red: 0x9c3128, gray: 0x85898b };
export const TRUSS_HALF = 31, TRUSS_TOP = 47;
export function buildTruss(piece, out) {
  const { silver, rail, metal } = out, L = piece.def.length, f = pieceFrame(piece, 0), W = piece.def.tracks === 2 ? TRUSS_HALF : 15.5, SILVER = rgb(COLOURS[piece.def.colour] ?? 0xc3c7c9), SHADE = SILVER.map(c => c * .76), low = -5, high = TRUSS_TOP;
  const P = (x, lat, y) => at(f, lat, y, x), bottom = Array.from({ length: 7 }, (_, i) => 4 + i * (L - 8) / 6), pitch = (L - 8) / 6, top = Array.from({ length: 6 }, (_, i) => 4 + (i + .5) * pitch);
  silver.color = SILVER;
  for (const s of [-1, 1]) {
    const lat = s * W, across = f.l;
    silver.beam(P(1.2, lat, low), P(L - 1.2, lat, low), 3, 4.4); silver.beam(P(top[0] - 1.4, lat, high), P(top[5] + 1.4, lat, high), 3, 3.6);
    for (const y of [low + 2.3, high + 1.9]) silver.beam(P(y < 9 ? 1.2 : top[0] - 1.6, lat, y), P(y < 9 ? L - 1.2 : top[5] + 1.6, lat, y), 3.7, .35);
    silver.beam(P(1.2, lat, low - 2.3), P(L - 1.2, lat, low - 2.3), 3.7, .35);
    const normalTo = (a, b) => b.clone().sub(a).normalize().cross(across).normalize();
    top.forEach((x, i) => {
      for (const [b, heavy] of [[bottom[i], i === 0 || i === 3 || i === 4], [bottom[i + 1], i === 5 || i === 1 || i === 2]]) {
        const a = P(b, lat, low), c = P(x, lat, high), end = b === bottom[0] || b === bottom[6];
        if (end) silver.beam(a, c, 3, 3.2, normalTo(a, c)); else silver.beam(a, c, 2.4, heavy ? 2.5 : 1.9, normalTo(a, c), "H", .4);
      }
    });
    // gusset plates with rows of bolts
    for (const [xs, y, sign] of [[bottom, low, 1], [top, high, -1]]) xs.forEach((x, i) => {
      const end = i === 0 || i === xs.length - 1, w = end ? 6.5 : 10, shiftX = end ? (i ? -1.6 : 1.6) * (sign > 0 ? 1 : .7) : 0;
      for (const q of [-1, 1]) {
        const o = lat + q * 1.56, n = f.l.clone().multiplyScalar(q), a = P(x - w / 2 + shiftX, o, y - sign * 2), b = P(x + w / 2 + shiftX, o, y - sign * 2), c = P(x + w * .3 + shiftX, o, y + sign * 6.4), d = P(x - w * .3 + shiftX, o, y + sign * 6.4);
        silver.color = SHADE; silver.quad(a, b, c, d, n); silver.color = SILVER;
        if (q === s) for (let k = 0; k < 4; k++) for (let m = 0; m < 3; m++) silver.box(f, [x + shiftX + (k - 1.5) * w * .19, y + sign * (1 + m * 1.9), o + q * .07], [.42, .42, .24], "b");
      }
    });
    // inspection walkway outside the truss
    silver.color = SHADE; silver.beam(P(0.8, s * 35.2, -4.5), P(L - .8, s * 35.2, -4.5), 5.4, .5);
    for (const y of [-1.5, .9, 3.2]) silver.beam(P(1, s * 37.6, y), P(L - 1, s * 37.6, y), .42, .42);
    for (let i = 0; i <= 16; i++) { const x = 1.4 + i * (L - 2.8) / 16; silver.beam(P(x, s * 37.6, -4.6), P(x, s * 37.6, 3.4), .5, .5, f.l); if (i % 2) silver.beam(P(x, s * 32, -6.8), P(x, s * 37.6, -4.9), .6, .6); }
    silver.color = SILVER;
  }
  // floor system
  bottom.forEach(x => silver.beam(P(x, -W, -6.6), P(x, W, -6.6), 2, 4.6, UP, "H", .45));
  for (const c of piece.def.tracks === 2 ? [-16.5, 16.5] : [0]) for (const r of [-RAIL, RAIL]) silver.beam(P(1, c + r, -5), P(L - 1, c + r, -5), 1.5, 3.3, UP, "H", .35);
  silver.color = SHADE;
  for (let i = 0; i < 6; i++) { silver.beam(P(bottom[i], -W, -7.6), P(bottom[i + 1], W, -7.6), 1, .6); silver.beam(P(bottom[i], W, -7.9), P(bottom[i + 1], -W, -7.9), 1, .6); }
  if (piece.def.tracks === 2) {
  silver.beam(P(.6, 0, -2.5), P(L - .6, 0, -2.5), 8.6, .5); for (const s of [-1, 1]) silver.beam(P(.6, s * 4.2, -3), P(L - .6, s * 4.2, -3), .4, 1.3);
  for (let i = 1; i < 24; i++) silver.box(f, [i * L / 24, -2.22, 0], [.25, .1, 8.2], "b");
  }
  silver.color = SILVER;
  // top laterals, struts and portals
  top.forEach((x, i) => {
    const end = i === 0 || i === 5;
    silver.beam(P(x, -W, high - .3), P(x, W, high - .3), 2, end ? 3.2 : 2.2, UP, "H", .4);
    for (const s of [-1, 1]) silver.beam(P(x, s * (W - 1), high - 7.5), P(x, s * (W - 9), high - 1), .9, .9, f.t);
    if (i < 5) { silver.beam(P(x, -W, high + .7), P(top[i + 1], W, high + .7), 1.3, .8); silver.beam(P(x, W, high + .2), P(top[i + 1], -W, high + .2), 1.3, .8); }
  });
  for (const [x0, x1] of [[bottom[0], top[0]], [bottom[6], top[5]]]) {
    const on = (lat, y) => P(x0 + (x1 - x0) * (y - low) / (high - low), lat, y);
    silver.beam(on(-W, 42.6), on(W, 42.6), 1.2, 2, UP, "H", .35);
    for (let i = 0; i < 8; i++) { const a = -W + i * W / 4, b = a + W / 4; silver.beam(on(a, i % 2 ? 42.8 : 46), on(b, i % 2 ? 46 : 42.8), .7, .7); }
    for (const s of [-1, 1]) silver.beam(on(s * (W - .8), 31.5), on(s * (W - 9.5), 42), 1.2, 1.3, f.t);
  }
  // guard rails inside each running rail, plus bearings
  for (const edge of piece.edges) for (const s of [-1, 1]) railAlong(rail, [edgeFrame(edge, 2), edgeFrame(edge, edge.length - 2)].map(q => { const g = shifted(q, s * 2.5); g.p.y -= .12; return g; }));
  metal.color = rgb(0x5a5d5f); for (const x of [4, L - 4]) for (const s of [-1, 1]) { metal.box(f, [x, -8.3, s * W], [6, 1.5, 5]); metal.box(f, [x, -9.6, s * W], [8.5, 1.1, 7]); }
}

// Plate-girder (through) and deck-girder spans with an open timber deck.
export function buildGirders(piece, out) {
  const { silver } = out, L = piece.def.length, f = pieceFrame(piece, 0), through = piece.def.deck === "plate-girder", P = (x, lat, y) => at(f, lat, y, x);
  const W = through ? 14.5 : 6, high = through ? 4 : -3.5, low = -13, tint = rgb(COLOURS[piece.def.colour] ?? 0x85898b);
  silver.color = tint;
  for (const s of [-1, 1]) {
    silver.beam(P(.4, s * W, (high + low) / 2), P(L - .4, s * W, (high + low) / 2), 3, high - low, UP, "H", .5);
    for (let i = 0; i <= L / 15.5; i++) for (const q of [-1, 1]) silver.box(f, [Math.min(L - .8, .8 + i * 15.5), (high + low) / 2, s * W + q * .8], [.4, high - low - .8, 1.2], "tb");
  }
  for (let i = 0; i <= 8; i++) silver.beam(P(.8 + i * (L - 1.6) / 8, -W, -6.5), P(.8 + i * (L - 1.6) / 8, W, -6.5), 1.3, 3, UP, "H", .35);
  for (const r of [-RAIL, RAIL]) silver.beam(P(.5, r, -4.6), P(L - .5, r, -4.6), 1.5, 2.6, UP, "H", .35);
}

// One pier per joint, matching the parts list. A pier that would stand on a track or
// road slides along the viaduct beside it, never under a bridge span.
export function planPiers(network, site) {
  const low = network.edges.filter(e => e.piece.z < 20).flatMap(e => e.points), roads = site?.roads ?? [];
  const clear = (f, deep, half) => {
    const inside = (px, py, margin) => { const d = v3(px, f.p.y, -py).sub(f.p); return Math.abs(d.dot(f.t)) < deep + margin && Math.abs(d.dot(f.l)) < half + margin; };
    if (low.some(p => inside(p.x, p.y, 14))) return false;
    return !roads.some(r => r.points.slice(1).some((b, i) => {
      const a = r.points[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4);
      for (let k = 0; k <= n; k++) if (inside(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, r.width / 2 + 2)) return true;
      return false;
    }));
  };
  const piers = [], skipped = [];
  for (const spot of viaductPiers(network)) {
    const type = spot.tracks === 1 ? "column" : spot.bridge ? "pier" : "frame", home = v3(spot.x, spot.z, -spot.y);
    const size = { column: [7, 13], pier: [9.5, 28], frame: [22, 28] }[type], options = [frameAt(spot)];
    const sides = network.pieces.filter(p => p.def.deck === "viaduct" && Math.abs(p.z - spot.z) < 1).flatMap(p => [0, 1].filter(t => pieceFrame(p, t).p.distanceTo(home) < 4).map(t => [p, t]));
    for (let d = 2; d < 110; d += 2) for (const [p, t] of sides) { const u = d / p.edges[0].length; if (u <= 1) options.push(pieceFrame(p, t ? 1 - u : u)); }
    const f = options.find(o => clear(o, ...size));
    if (f) piers.push({ f, type }); else skipped.push([spot.x, spot.y]);
  }
  return { piers, skipped };
}

export function buildPier({ f: source, type }, out) {
  const { solid } = out, f = { ...source, u: UP }, z = source.p.y, ground = -7 - z;
  solid.color = PIER;
  if (type === "frame") { // six-legged precast frame, as 23-020
    const top = SOFFIT, slab = 2.2;
    solid.box(f, [0, top - slab / 2, 0], [46, slab, 62]);
    for (const x of [-18.5, 0, 18.5]) solid.box(f, [x, top - slab - 1.6, 0], [3.6, 3.2, 58], "t");
    for (const y of [-24, 24]) solid.box(f, [0, top - slab - 1.5, y], [40, 3, 3.6], "t");
    for (const x of [-18.5, 0, 18.5]) for (const y of [-24, 24]) {
      const from = top - slab - 3; solid.box(f, [x, (from + ground) / 2, y], [4.4, from - ground, 4.4], "tb");
      solid.box(f, [x, ground + .8, y], [7.2, 1.7, 7.2], "b");
      for (const s of [-1, 1]) if (x + s * 6 > -20 && x + s * 6 < 20) solid.beam(at(f, y, from - 2.6, x + s * 1.6), at(f, y, from + .6, x + s * 4.8), 3.2, 1.6, f.l);
    }
    solid.color = DIRTY; for (const y of [-19.5, 2.5, -2.5, 19.5]) solid.box(f, [0, top + .1, y], [5, .5, 3]);
    return;
  }
  // rounded hammerhead for bridges (23-019) and single track (23-017)
  const ring = (w, d, y) => Array.from({ length: 24 }, (_, i) => { const a = (i + .5) / 24 * Math.PI * 2, r = d / 2; return { p: at(f, Math.sign(Math.cos(a)) * (w / 2 - r) + Math.cos(a) * r, y, Math.sin(a) * r), n: f.l.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.t, Math.sin(a)) }; });
  const head = type === "pier" ? -10.3 : SOFFIT, [foot, stem, cap] = type === "pier" ? [56, 46, 68] : [28, 21, 30];
  const rings = [ring(foot, 19, ground), ring(foot, 19, ground + 2.4), ring(stem, 13, ground + 2.5), ring(stem, 13, head - 11), ring(cap, 16, head - 4), ring(cap, 16, head)];
  const spans = [0]; for (let k = 0; k < 24; k++) spans.push(spans[k] + rings[2][k].p.distanceTo(rings[2][(k + 1) % 24].p));
  for (let i = 1; i < rings.length; i++) for (let k = 0; k < 24; k++) {
    const m = (k + 1) % 24, a = rings[i - 1], b = rings[i], run = spans[k];
    solid.quad(a[k].p, a[m].p, b[m].p, b[k].p, i === 2 ? UP : [a[k].n, a[m].n, b[m].n, b[k].n], [run, a[k].p.y, spans[k + 1], a[k].p.y, spans[k + 1], b[k].p.y, run, b[k].p.y]);
  }
  for (let k = 1; k < 23; k++) solid.quad(rings[5][0].p, rings[5][k].p, rings[5][k + 1].p, rings[5][k + 1].p, UP);
}
