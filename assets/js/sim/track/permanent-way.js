import * as THREE from "three";
import { poseOnEdge } from "../core/network.js";
import { at, edgeFrame, frameAt, Geo, matrixOf, rgb, seeded, v3 } from "./geo.js";

export const RAIL = 4.95, BASE = -7, TOP = -2.62;
export const HALF_TIE = { wood: 9.2, concrete: 8.35, slab: 0 };
const PITCH = { wood: 4.96, concrete: 4.43, slab: 4.43 };
const dropTo = (p, y) => v3(p.x, y, p.z);
const stations = (length, step) => { const n = Math.max(2, Math.ceil(length / step)); return Array.from({ length: n + 1 }, (_, i) => i / n); };
export const isSlab = def => def.surface === "slab" && !(def.deck === "viaduct" && def.kind === "curve");
export const tieKind = def => def.deck !== "ground" && def.deck !== "viaduct" ? "wood" : isSlab(def) ? "slab" : def.tie;
export const tieCount = piece => Math.round(piece.edges.reduce((sum, e) => sum + e.length, 0) / piece.edges.length / PITCH[tieKind(piece.def)]);

// Code 80 section (lateral, height, polish). Head, web and foot.
const SECTION = [
  [-.34, 0, 1, 0, 1], [.34, 0, 1, 0, 1], [.45, -.11, .8, .8, .6], [.45, -.58, .1, 1, 0], [.17, -.8, 0, .7, -.7], [.17, -1.62, 0, 1, .1],
  [.86, -1.86, 0, .4, .9], [.86, -2.06, 0, 1, 0],
];
const FACES = [null, null, [1, 0], [.5, -.86], [1, .06], [.33, .94], [1, 0]];
const TOPCOL = rgb(0xd9d2c2), SIDECOL = rgb(0x948a7c);
// `clamp(offset, i)` trims the section for planed blades and frog points.
export function railAlong(geo, frames, { clamp, drop, ends = true } = {}) {
  const rows = frames.map((f, i) => [-1, 1].map(side => SECTION.map(([o, h, polish, nx, ny]) => {
    let lat = o * side; if (clamp) lat = clamp(lat, i);
    const wide = Math.abs(o) > .3 && h > -.7;
    return {
      l: f.l, u: f.u, p: at(f, lat, h - (drop?.(i) ?? 0)), n: f.l.clone().multiplyScalar(nx * side).addScaledVector(f.u, ny).normalize(),
      aSide: wide && !clamp ? [f.l.x * side, f.l.y * side, f.l.z * side, polish] : [0, 0, 0, polish],
      col: TOPCOL.map((c, k) => c * polish + SIDECOL[k] * (1 - polish)),
    };
  })));
  const quad = (a, b, c, d, face) => {
    const start = geo.pos.length / 3;
    const flat = face && a.l.clone().multiplyScalar(face[0]).addScaledVector(a.u, face[1]).normalize();
    geo.quad(a.p, b.p, c.p, d.p, flat ?? [a.n, b.n, c.n, d.n], undefined, [a, b, c, d]);
    [a, b, c, d].forEach((v, k) => geo.col.splice((start + k) * 3, 3, ...v.col));
  };
  for (let i = 1; i < rows.length; i++) {
    quad(rows[i - 1][0][1], rows[i][0][1], rows[i][1][1], rows[i - 1][1][1]);
    for (const side of [0, 1]) for (let k = 1; k + 1 < SECTION.length; k++) quad(rows[i - 1][side][k], rows[i][side][k], rows[i][side][k + 1], rows[i - 1][side][k + 1], FACES[k] && [FACES[k][0] * (side ? 1 : -1), FACES[k][1]]);
  }
  if (ends) for (const [row, f, sign] of [[rows[0], frames[0], -1], [rows.at(-1), frames.at(-1), 1]]) {
    const n = f.t.clone().multiplyScalar(sign), keep = geo.color; geo.color = SIDECOL;
    for (let k = 1; k + 1 < SECTION.length; k++) geo.quad(row[0][k].p, row[1][k].p, row[1][k + 1].p, row[0][k + 1].p, n);
    geo.color = keep;
  }
}
export const shifted = (f, lat) => ({ ...f, p: at(f, lat, 0) });

export function straightRails(geo, edge, straight) {
  const gap = .13, ts = straight ? [0, 1] : stations(edge.length, 7);
  const frames = ts.map(t => edgeFrame(edge, gap + (edge.length - 2 * gap) * t));
  for (const side of [-RAIL, RAIL]) railAlong(geo, frames.map(f => shifted(f, side)));
}

// Moulded roadbed: rows of section points swept along the piece. The ends are
// chamfered so that neighbouring pieces show their joint.
function bedRows(geo, rows, { cap = true, vOffset = 0, planar } = {}) {
  const along = [0];
  for (let i = 1; i < rows.length; i++) { const m = rows[i].length >> 1; along.push(along[i - 1] + rows[i][m].p.distanceTo(rows[i - 1][m].p)); }
  const across = [0];
  const middle = rows[rows.length >> 1];
  for (let k = 1; k < middle.length; k++) across.push(across[k - 1] + middle[k].p.distanceTo(middle[k - 1].p));
  const normal = (row, k, i) => {
    const a = row[k].p, b = row[k + 1].p, other = rows[i + 1] ?? rows[i - 1];
    const t = other[k].p.clone().sub(a).multiplyScalar(rows[i + 1] ? 1 : -1);
    const n = b.clone().sub(a).cross(t); if (n.y < 0) n.negate(); return n.normalize();
  };
  const normals = rows.map((row, i) => row.slice(1).map((_, k) => normal(row, k, i)));
  for (let i = 1; i < rows.length; i++) for (let k = 0; k + 1 < rows[i].length; k++) {
    const a = rows[i - 1][k], b = rows[i][k], c = rows[i][k + 1], d = rows[i - 1][k + 1];
    geo.quad(a.p, b.p, c.p, d.p, [normals[i - 1][k], normals[i][k], normals[i][k], normals[i - 1][k]],
      planar ? [a, b, c, d].flatMap(q => planar(q.p)) : [along[i - 1], across[k] + vOffset, along[i], across[k] + vOffset, along[i], across[k + 1] + vOffset, along[i - 1], across[k + 1] + vOffset],
      [a, b, c, d].map(q => ({ aTie: q.tie })));
  }
  if (cap) for (const [row, next] of [[rows[0], rows[1]], [rows.at(-1), rows.at(-2)]]) {
    const n = row[0].p.clone().sub(next[0].p); n.y = 0; n.normalize();
    for (let k = 0; k + 1 < row.length; k++) geo.quad(row[k].p, row[k + 1].p, dropTo(row[k + 1].p, row[0].base), dropTo(row[k].p, row[0].base), n);
  }
}
const chamfered = (length, step) => {
  const e = .1 / length, c = .42 / length;
  return [[e, .3], [c, 0], ...stations(length, step).slice(1, -1).map(t => [t, 0]), [1 - c, 0], [1 - e, .3]];
};

export function groundBed(geo, piece, seed) {
  const random = seeded(seed), { def } = piece, kind = tieKind(def), n = tieCount(piece), type = kind === "concrete" ? 1 : 0, half = HALF_TIE[kind];
  const length = Math.max(...piece.edges.map(e => e.length));
  const wobble = s => (random() - .5) * s;
  const rows = chamfered(length, 2.4).map(([t, sink]) => {
    const row = [], base = piece.z + BASE;
    const point = (f, lat, up, tie = [t * n, half - Math.abs(lat), type]) => row.push({ p: at(f, lat, up - sink), tie, base });
    const fs = piece.edges.map(e => edgeFrame(e, e.length * t));
    if (fs.length === 2 && at(fs[0], 0, 0).sub(at(fs[1], 0, 0)).dot(fs[0].l) < 0) fs.reverse();
    fs.forEach((f, k) => {
      if (!k) {
        const toe = at(f, 12.35 + wobble(.25), 0); toe.y = base; row.push({ p: toe, tie: [t * n, -9, type], base });
        point(f, 10.75 + wobble(.28), TOP - .75 + wobble(.2)); point(f, 9.9 + wobble(.2), TOP + wobble(.08));
      } else point(f, 9.7, TOP);
      point(f, 0, TOP);
      if (k === fs.length - 1) {
        point(f, -9.9 + wobble(.2), TOP + wobble(.08)); point(f, -10.75 + wobble(.28), TOP - .75 + wobble(.2));
        const toe = at(f, -12.35 + wobble(.25), 0); toe.y = base; row.push({ p: toe, tie: [t * n, -9, type], base });
      } else {
        point(f, -9.7, TOP);
        const g = fs[1], gap = f.p.distanceTo(g.p), low = Math.min(1, Math.max(0, (gap - 34) / 12));
        const dip = TOP - .25 - low * 5, inset = 10.6 + low * 1.7;
        for (const [q, lat] of [[f, -inset], [g, inset]]) { const p = at(q, lat, 0); p.y = piece.z + dip + wobble(.1) - sink; row.push({ p, tie: [t * n, -3, type], base }); }
      }
    });
    return row;
  });
  bedRows(geo, rows, { vOffset: random() * 30 });
}

// Loose relief along both shoulders, so the edge of the bed is stones and not a line.
export function collectStones(piece, add) {
  const random = seeded(piece.index * 53 + 29), turn = new THREE.Quaternion(), axis = v3(), size = v3();
  const outer = piece.edges.slice(0, 2);
  for (const edge of outer) for (const side of [-1, 1]) {
    if (outer.length > 1) {
      const other = outer.find(e => e !== edge), a = edgeFrame(edge, edge.length / 2), b = edgeFrame(other, other.length / 2);
      if (b.p.clone().sub(a.p).dot(a.l) * side > 0) continue;
    }
    for (let s = .8; s < edge.length - .8; s += .2 + random() * .5) {
      const f = edgeFrame(edge, s), t = random(), r = .24 + .24 * random() ** 2, lat = 9.9 + 2.5 * t, slope = t < .3 ? -.9 * t : -.27 - 4.1 * (t - .3) / .7;
      const p = at(f, side * lat, TOP + slope + r * .12);
      axis.set(random() - .5, random() - .5, random() - .5).normalize(); turn.setFromAxisAngle(axis, random() * 6.3); size.set(r, r * (.6 + random() * .4), r * (.75 + random() * .25));
      const pick = random(); add("stone", new THREE.Matrix4().compose(p, turn, size), pick < .07 ? .42 : pick < .2 ? .11 : .2 + random() * .16);
    }
  }
}

// Sleepers, grouped in cells so near cells get full detail and far ones none.
export function collectTies(piece, add) {
  const { def } = piece, kind = tieKind(def), n = tieCount(piece), random = seeded(piece.index * 31 + 7);
  for (const edge of piece.edges) for (let i = 0; i < n; i++) {
    const f = edgeFrame(edge, edge.length * (i + .5) / n);
    add(kind, matrixOf(f), .9 + random() * .2);
  }
}

export function tieGeometry(kind, detail) {
  const g = new Geo(), f = frameAt({ x: 0, y: 0 }), steel = rgb(0x4a4038);
  const wood = rgb(0x322a24), crete = rgb(0xbab8b0), base = -3.3;
  const body = (half, w, top, chamfer, tint, u0) => {
    g.color = tint;
    const P = (x, y, z) => at(f, z, y, x), a = w / 2, b = a - chamfer, e = half - chamfer;
    const uv = [u0, 0, u0 + .45, 0, u0 + .45, 1, u0, 1];
    g.quad(P(-b, top, -e), P(b, top, -e), P(b, top, e), P(-b, top, e), f.u, uv);
    for (const s of [-1, 1]) {
      const nx = v3(s, 0, 0), nz = v3(0, 0, -s), slant = v3(s, 1.3, 0).normalize();
      g.quad(P(s * b, top, -e), P(s * b, top, e), P(s * a, top - chamfer, half), P(s * a, top - chamfer, -half), slant, uv);
      g.quad(P(s * a, top - chamfer, -half), P(s * a, top - chamfer, half), P(s * a, base, half), P(s * a, base, -half), nx, uv);
      g.quad(P(-b, top, s * e), P(b, top, s * e), P(a, top - chamfer, s * half), P(-a, top - chamfer, s * half), v3(0, 1.3, -s).normalize(), uv);
      g.quad(P(-a, top - chamfer, s * half), P(a, top - chamfer, s * half), P(a, base, s * half), P(-a, base, s * half), nz, uv);
    }
  };
  if (kind === "wood" || kind === "timber") body(9.2, 2.15, -2.03, .16, wood, .02);
  if (kind === "concrete") body(8.35, 1.8, -2.03, .22, crete, .53);
  if (kind === "slab") for (const r of [-RAIL, RAIL]) { g.color = crete.map(c => c * .86); g.box(f, [0, -2.35, r], [1.9, .62, 3.3], "b"); }
  if (kind === "timber") return g.build();
  if (detail) for (const r of [-RAIL, RAIL]) {
    g.color = steel; if (kind === "wood") g.box(f, [0, -1.985, r], [1.5, .1, 2.9], "b");
    for (const s of [-1, 1]) {
      if (kind === "wood") for (const q of [-1, 1]) g.box(f, [q * .42, -1.74, r + s * .98], [.3, .42, .34], "b");
      else {
        g.color = rgb(0x6d6a64); g.box(f, [0, -1.88, r + s * 1.2], [.95, .34, .42], "b");
        g.color = rgb(0x3c3a37); g.box(f, [0, -1.68, r + s * .96], [.5, .2, .74], "b");
      }
    }
  }
  return g.build();
}

// Outer half of a sleeper plate with its spikes, for turnout stock rails.
export function clipGeometry() {
  const g = new Geo(), f = frameAt({ x: 0, y: 0 }); g.color = rgb(0x4a4038);
  g.box(f, [0, -1.985, -.95], [1.5, .1, 1], "b"); for (const q of [-.42, .42]) g.box(f, [q, -1.74, -.98], [.3, .42, .34], "b");
  return g.build();
}

// UniJoiner: grey moulded shoe with the folded metal rail joiner inside it.
export function joinerGeometry() {
  const g = new Geo(), f = frameAt({ x: 0, y: 0 });
  g.color = rgb(0x55575a);
  g.box(f, [0, -2.72, 0], [9.6, 1.1, 4.1], "b");
  for (const s of [-1, 1]) { g.box(f, [0, -1.95, s * 1.62], [7.4, .74, .7], "b"); g.box(f, [0, -1.5, s * 1.72], [2.4, .24, .46], "b"); }
  g.color = rgb(0xaaa294);
  for (const s of [-1, 1]) g.box(f, [0, -1.78, s * .6], [5.6, .3, .74], "b");
  return g.build();
}

/* Turnout ------------------------------------------------------------- */
// Built in a left-hand local frame (y > 0 is the diverging side) and placed with
// `side`, so both hands and mirrored pieces share one description.
export function buildTurnout(piece, out, materials) {
  const { def } = piece, side = Math.sign(def.angle), R = def.radius, L = def.length, A = Math.abs(def.angle) * Math.PI / 180, arcLength = R * A;
  const placed = (x, y, h = 0) => {
    const H = piece.pose.h * Math.PI / 180, yy = y * side;
    return frameAt({ x: piece.pose.x + Math.cos(H) * x - Math.sin(H) * yy, y: piece.pose.y + Math.sin(H) * x + Math.cos(H) * yy, z: piece.z, h: piece.pose.h + h * side });
  };
  const line = y => x => placed(x, y);
  const curve = offset => s => { const a = s / R; return placed((R - offset) * Math.sin(a), R - (R - offset) * Math.cos(a), a * 180 / Math.PI); };
  const run = (path, from, to, step = 6) => stations(to - from, step).map(t => path(from + (to - from) * t));
  const bed = out.bed, rail = out.rail, g = .13;

  // roadbed: one surface from the straight edge to the curved one
  const random = seeded(piece.index * 97 + 3), rows = chamfered(L, 2.4).map(([t, sink]) => {
    const row = [], base = piece.z + BASE, s = arcLength * t, a = s / R, w = () => (random() - .5) * .2;
    const through = placed(L * t, 0), branch = placed(R * Math.sin(a), R - R * Math.cos(a), a * 180 / Math.PI);
    const inner = at(branch, -12.35 * side, 0), split = v3().subVectors(inner, through.p).dot(through.l) * side;
    const add = (f, lat, y) => { const p = at(f, lat * side, 0); p.y = piece.z + y - (y > -6 ? sink : 0); row.push({ p, tie: [0, 0, 0], base }); };
    add(through, -12.35 + w(), BASE); add(through, -10.75 + w(), TOP - .75); add(through, -9.9 + w(), TOP); add(through, 0, TOP);
    add(through, Math.max(.2, Math.min(12.3, split + 12.3 * (1 - t) + 1)), TOP - .05);
    if (split > 11) add(branch, -12.2, TOP - .05); else add(through, Math.max(.4, Math.min(12.31, split + 12.3 * (1 - t) + 1.2)), TOP - .05);
    add(branch, 0, TOP); add(branch, 9.9 + w(), TOP); add(branch, 10.75 + w(), TOP - .75); add(branch, 12.35 + w(), BASE);
    return row;
  });
  const home = placed(0, 0);
  bedRows(bed, rows, { planar: p => { const d = p.clone().sub(home.p), lat = d.dot(home.l) * side; return [d.dot(home.t), lat + (d.y + 2.6) * (lat > 0 ? -1.4 : 1.4)]; } });

  // long timbers, fanning half-way between the two roads
  const n = Math.round(L / 4.96);
  for (let i = 0; i < n; i++) {
    const t = (i + .5) / n, a = arcLength * t / R, y = R * (1 - Math.cos(a));
    const scaled = (x, yy, h, half) => matrixOf(placed(x, yy, h)).multiply(new THREE.Matrix4().makeScale(1, 1, half / 9.2));
    if (y < 17.6) out.tie("timber", scaled(L * t, y / 2, a * 90 / Math.PI * .6, 9.2 + y / 2), .95 + random() * .1);
    else { out.tie("timber", scaled(L * t, 0, 0, 9.2), 1); out.tie("timber", scaled(R * Math.sin(a), y, a * 180 / Math.PI, 9.2), 1); }
  }

  for (let i = 0; i < n; i++) for (const [path, span, s] of [[line(-RAIL), L, -1], [curve(RAIL), arcLength, 1]]) out.tie("clip", matrixOf(path(span * (i + .5) / n)).multiply(new THREE.Matrix4().makeScale(1, 1, -s * side)), 1);

  // stock rails
  railAlong(rail, run(line(-RAIL), g, L - g, 400));
  railAlong(rail, run(curve(RAIL), g, arcLength - g));

  const aFrog = Math.acos((R - RAIL) / (R + RAIL)), xFrog = (R + RAIL) * Math.sin(aFrog), sFrog = aFrog * R;
  const toe = 23, heel = 73, flange = 1.05 + .9;
  // closure rails to the wings; they bend at the throat and run beside the point
  const bend = (path, sign, throat, end) => {
    const fs = [], count = 16;
    for (let i = 0; i <= count; i++) {
      const s = heel + (end - heel) * i / count, k = Math.max(0, (s - throat) / (end - throat));
      fs.push(shifted(path(s), sign * side * (k * 3.6)));
    }
    railAlong(rail, fs);
  };
  bend(line(RAIL), 1, xFrog - 11, xFrog + 11);
  bend(curve(-RAIL), -1, sFrog - 11, sFrog + 11);
  // the V, planed to its centre line
  const tip = 1.5;
  const vRail = (path, sign, from, to) => {
    const xs = stations(to - from, 4).map(t => from + (to - from) * t);
    const half = xs.map(s => Math.max(.04, ((s - (sign > 0 ? sFrog : xFrog)) * Math.sin(aFrog)) / 2));
    railAlong(rail, xs.map(path), { clamp: (lat, i) => { const q = lat * side * sign; return Math.max(-half[i] * 1.02, q < 0 ? Math.max(q, -half[i]) : q) * side * sign; } });
  };
  vRail(line(RAIL), -1, xFrog + tip, L - g);
  vRail(curve(-RAIL), 1, sFrog + tip, arcLength - g);

  // black frog tray, check rails and lever, as moulded on #6
  const dark = out.plastic; dark.color = rgb(0x24231f);
  const tray = s => { const f = placed(xFrog + s, RAIL + s * Math.tan(aFrog / 2), aFrog * 90 / Math.PI), w = 3.3 + Math.abs(s) * .075; return [at(f, w, -1.97), at(f, -w, -1.97)]; };
  for (let s = -22; s < 22; s += 11) { const [a, b] = tray(s), [c, d] = tray(s + 11); dark.quad(a, c, d, b, v3(0, 1, 0)); }
  const check = (path, sign, mid) => {
    const fs = stations(38, 3).map(t => { const d = (t - .5) * 38; return shifted(path(mid + d), sign * side * (flange - .1 + Math.max(0, Math.abs(d) - 12) * .11)); });
    for (let i = 1; i < fs.length; i++) for (const [a, b] of [
      [[-.26, -.2], [.26, -.2]],
    ]) {
      const A = fs[i - 1], B = fs[i], up = v3(0, 1, 0);
      dark.quad(at(A, a[0], a[1]), at(B, a[0], a[1]), at(B, b[0], b[1]), at(A, b[0], b[1]), up);
      for (const q of [-1, 1]) dark.quad(at(A, q * .26, -.2), at(B, q * .26, -.2), at(B, q * .34, -2.1), at(A, q * .34, -2.1), A.l.clone().multiplyScalar(q));
    }
    for (const f of [fs[0], fs.at(-1)]) dark.box(f, [0, -1.15, 0], [.2, 1.9, .6], "b");
  };
  check(line(-RAIL), 1, xFrog - 3); check(curve(RAIL), -1, sFrog - 3);
  dark.box(placed(35, -11.2), [0, -2.5, 0], [5, .7, 1.3], "b"); dark.color = rgb(0x4a4a48); dark.box(placed(33.8, -11.2), [0, -1.9, 0], [1, .9, .8], "b");

  // heel blocks
  const metal = out.metal; metal.color = rgb(0xb5a98f);
  const heelY = R - (R + RAIL) * Math.cos(heel / R);
  for (const y of [RAIL, heelY]) { metal.box(placed(heel, y), [0, -1.9, 0], [5, .6, 2.7], "b"); metal.tube([at(placed(heel, y), 0, -1.7), at(placed(heel, y), 0, -1.2)], .55, 8); }

  // moving blades with their stretcher, one mesh, offset by throw
  const blades = [];
  for (const [path, stock, sign] of [[line(RAIL), -1, 1], [curve(-RAIL), 1, -1]]) {
    const geo = new Geo({ aSide: 4 });
    const xs = stations(heel - toe - .6, 3).map(t => toe + (heel - toe - .6) * t);
    const room = xs.map(s => R - (R) * Math.cos(s / R)); // distance to the adjacent stock rail
    railAlong(geo, xs.map(path), {
      clamp: (lat, i) => { const q = lat * side * sign, w = Math.abs(q); return (q > 0 ? Math.min(q, Math.max(-.3 * (1 - i / xs.length), room[i] - w - .04)) : q) * side * sign; },
      drop: i => .75 * Math.max(0, 1 - i / 6) ** 1.5,
    });
    const mesh = new THREE.Mesh(geo.build(), materials.rail), pivot = path(heel).p;
    mesh.geometry.translate(-pivot.x, -pivot.y, -pivot.z);
    const holder = new THREE.Group(); holder.position.copy(pivot); holder.add(mesh); mesh.receiveShadow = true;
    out.group.add(holder); blades.push({ holder, sign });
  }
  const bar = new Geo(); bar.color = rgb(0x8e8777);
  bar.box(placed(toe + 1.6, 0), [0, -1.75, 0], [1.5, .35, 9.4]); bar.color = rgb(0x2a2927); bar.box(placed(toe + 1.6, -1 * 7.2), [0, -1.95, 0], [.8, .3, 6]);
  const stretcher = new THREE.Mesh(bar.build(), materials.metal); out.group.add(stretcher);
  const lateral = placed(0, 0).l.clone().multiplyScalar(side), travel = 1.5, arm = heel - toe;
  let position = null;
  const set = x => {
    // 0 = through (left blade closed), 1 = diverge (right blade closed)
    for (const { holder, sign } of blades) { const shift = sign > 0 ? -travel * x : travel * (1 - x); holder.rotation.y = -shift / arm * side; }
    stretcher.position.copy(lateral).multiplyScalar(travel * (.5 - x));
  };
  return {
    update(dt, switches) {
      const goal = switches?.get(piece.index) === "diverge" ? 1 : 0;
      if (position === goal) return;
      if (position === null) position = goal;
      else position += Math.sign(goal - position) * Math.min(Math.abs(goal - position), dt * 2.6);
      set(position * position * (3 - 2 * position));
    },
  };
}

// Bumper track carries on past its plain rails to the buffer stop.
export function extended(piece) {
  const edge = piece.edges[0], extra = (piece.def.overall ?? piece.def.length) - piece.def.length;
  if (extra <= 0) return piece;
  const last = edge.points.at(-1), a = last.h * Math.PI / 180, s = edge.length + extra;
  const points = [...edge.points, { ...last, x: last.x + Math.cos(a) * extra, y: last.y + Math.sin(a) * extra, s }];
  return { ...piece, edges: [{ ...edge, points, length: s }] };
}

/* Small fittings ------------------------------------------------------ */
export function buildBumper(piece, out, lamps) {
  const edge = piece.edges[0], f = edgeFrame(edge, edge.length - 12), { metal, plastic } = out;
  const cord = (from, to, w, h) => metal.beam(at(f, from[1], from[2], from[0]), at(f, to[1], to[2], to[0]), w, h);
  if (piece.def.bumper === "A") {
    metal.color = rgb(0x5f5147);
    for (const s of [-RAIL, RAIL]) { cord([-9, s, -.5], [0, s, 7], .8, .95); cord([5, s, -.6], [0, s, 7.3], .8, .95); cord([-4.5, s, 2.9], [3.3, s, 2.1], .6, .6); }
    for (const [x, y] of [[-.6, 5.4], [1.6, 2.2]]) cord([x, -RAIL, y], [x, RAIL, y], .7, .7);
    for (let i = 0; i < 8; i++) { plastic.color = rgb(i % 2 ? 0x25241f : 0xe0ae1b); plastic.box(f, [-.9, 7.4, -7 + 2 * i], [1.7, 1.9, 2]); }
  } else {
    plastic.color = rgb(0xb5b3aa); plastic.box(f, [2, 1.3, 0], [8, 7.6, 17]);
    plastic.color = rgb(0x4a3b30); plastic.box(f, [-2.9, 4.1, 0], [1.9, 1.8, 15.5]);
    metal.color = rgb(0x4b4c4d); for (const s of [-RAIL, RAIL]) metal.tube([at(f, s, 4.1, -3.8), at(f, s, 4.1, -6)], [1.3, 1.3], 10);
  }
  plastic.color = rgb(0x1d1e1e); plastic.box(f, [-.3, 9.8, 0], [1, 2.1, 2.1]); plastic.box(f, [-.3, 8.6, 0], [.5, .7, .5]);
  lamps.push({ p: at(f, 0, 9.8, -.86), r: .7, color: 0xff2a18, n: f.t.clone().negate() });
}

export function buildFeeder(piece, out) {
  const edge = piece.edges.at(-1), t = .5, f0 = edgeFrame(edge, edge.length * t), f1 = edgeFrame(piece.edges[0], piece.edges[0].length * t);
  const outward = f0.p.clone().sub(f1.p).dot(f0.l) > 0 ? 1 : -1, { plastic } = out;
  plastic.color = rgb(0x303234); plastic.box(f0, [0, -5.7, outward * 12.6], [7, 2.3, 2.2], "b");
  [[-.55, 0x2c5fae], [.55, 0xe4e4df]].forEach(([x, color]) => {
    plastic.color = rgb(color);
    const knots = [[13, -5.7, 0], [16, -6, .3], [19, -6.35, 1.6], [21.5, -6.5, 4.4], [23, -6.6, 8.5], [24.4, -6.9, 13], [26, -8.6, 17]];
    const pts = new THREE.CatmullRomCurve3(knots.map(([lat, up, run], i) => at(f0, outward * (lat + (x < 0 ? .5 : 0) * i * .35), up, x * (1 + i * .12) + run))).getPoints(26);
    plastic.tube(pts, .42, 7);
  });
}
