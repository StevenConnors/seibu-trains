import * as THREE from "three";

// Surface patterns understood by the solid material (see materials.js).
export const P = { plain: 0, tile: 1, rib: 2, siding: 3, kawara: 4, concrete: 5, membrane: 6, paving: 7, brick: 8, slate: 9, seam: 10, tactile: 11, asphalt: 12, gravel: 13, wood: 14, grille: 15 };
// Window kinds understood by the glass material.
export const G = { home: 0, office: 1, shop: 2, station: 3, frosted: 4 };

export function random(seed) {
  let a = seed >>> 0;
  const next = () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  next.range = (a, b) => a + (b - a) * next();
  next.int = (a, b) => Math.floor(next.range(a, b + 1));
  next.pick = list => list[Math.floor(next() * list.length)];
  next.chance = p => next() < p;
  return next;
}

class Bucket {
  constructor() { this.position = []; this.normal = []; this.uv = []; this.color = []; this.data = []; this.index = []; }
  get count() { return this.position.length / 3; }
  geometry(dataName, colorSize) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(this.normal), 4, true));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(this.color), 4, true));
    g.setAttribute(dataName, new THREE.Float32BufferAttribute(this.data, 4));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.index, 1) : new THREE.Uint16BufferAttribute(this.index, 1));
    return g;
  }
}

const v = new THREE.Vector3(), n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
const len = a => Math.hypot(a[0], a[1], a[2]);
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

// Accumulates geometry in a local frame: x along the frontage, y up, z towards
// the street. Everything ends up in four merged meshes per chunk.
export class Kit {
  constructor(atlas) {
    this.atlas = atlas;
    this.buckets = { solid: new Bucket(), glass: new Bucket(), sign: new Bucket(), clear: new Bucket() };
    this.shadow = []; this.casting = true;
    this.matrix = new THREE.Matrix4(); this.stack = [];
    this.surface = { color: 0xffffff, pattern: 0, rough: .8, grime: .4, glow: 0 };
  }
  push(x = 0, y = 0, z = 0, turn = 0) {
    this.stack.push(this.matrix.clone());
    this.matrix.multiply(new THREE.Matrix4().makeRotationY(turn * Math.PI / 180).setPosition(x, y, z));
    return this;
  }
  pop() { this.matrix = this.stack.pop(); return this; }

  raw(bucket, points, uvs, color, data, glows) {
    const b = this.buckets[bucket], base = b.count;
    e1.fromArray(points[1]).sub(v.fromArray(points[0])); e2.fromArray(points.at(-1)).sub(v);
    n.crossVectors(e1, e2).transformDirection(this.matrix);
    points.forEach((p, i) => {
      v.fromArray(p).applyMatrix4(this.matrix);
      b.position.push(v.x, v.y, v.z);
      b.normal.push(Math.round(n.x * 127), Math.round(n.y * 127), Math.round(n.z * 127), 0);
      b.uv.push(uvs[i][0], uvs[i][1]);
      b.color.push(color >> 16 & 255, color >> 8 & 255, color & 255, data.alpha ?? 255);
      b.data.push(data[0], data[1], data[2], glows ? glows[i] : data[3]);
    });
    for (let i = 2; i < points.length; i++) b.index.push(base, base + i - 1, base + i);
  }
  // Shadows come from one coarse mesh: closed blocks for walls, and any other face
  // big enough to matter. Faces lying on the ground never cast.
  castShadow(points) {
    let area = 0;
    for (let i = 2; i < points.length; i++) { e1.fromArray(points[i - 1]).sub(v.fromArray(points[0])); e2.fromArray(points[i]).sub(v); area += n.crossVectors(e1, e2).length() / 2; }
    if (area < 11) return;
    const world = points.map(p => v.fromArray(p).applyMatrix4(this.matrix).toArray());
    if (world.every(p => p[1] < -5)) return;
    for (let i = 2; i < world.length; i++) this.shadow.push(...world[0], ...world[i - 1], ...world[i]);
  }
  // Convex polygon, anticlockwise from outside. uvs are millimetres.
  poly(points, s = {}, uvs) {
    const q = { ...this.surface, ...s };
    if (!uvs) {
      const U = points[1].map((c, i) => c - points[0][i]), l = len(U) || 1, u = U.map(c => c / l);
      const W = points.at(-1).map((c, i) => c - points[0][i]), k = W[0] * u[0] + W[1] * u[1] + W[2] * u[2];
      const w0 = W.map((c, i) => c - k * u[i]), m = len(w0) || 1, w = w0.map(c => c / m);
      uvs = points.map(p => { const d = p.map((c, i) => c - points[0][i]); return [d[0] * u[0] + d[1] * u[1] + d[2] * u[2], d[0] * w[0] + d[1] * w[1] + d[2] * w[2]]; });
    }
    if (this.casting) this.castShadow(points);
    this.raw("solid", points, uvs, q.color, [q.pattern, q.rough, q.grime, Array.isArray(q.glow) ? 0 : q.glow], Array.isArray(q.glow) ? q.glow : null);
  }
  // Parallelogram o + U + V; normal U x V.
  plane(o, U, V, s) { this.poly([o, add(o, U), add(add(o, U), V), add(o, V)], s); }
  // Axis-aligned box from its minimum corner. `skip` holds faces to omit: x X y Y z Z
  // (capital = positive side). The underside is omitted unless `under` is set.
  box(x, y, z, w, h, d, s = {}, skip = "") {
    const X = x + w, Y = y + h, Z = z + d, has = f => !skip.includes(f), top = s.top ? { ...s, ...s.top } : s;
    if (has("Z")) this.plane([x, y, Z], [w, 0, 0], [0, h, 0], s);
    if (has("z")) this.plane([X, y, z], [-w, 0, 0], [0, h, 0], s);
    if (has("X")) this.plane([X, y, Z], [0, 0, -d], [0, h, 0], s);
    if (has("x")) this.plane([x, y, z], [0, 0, d], [0, h, 0], s);
    if (has("Y")) this.plane([x, Y, Z], [w, 0, 0], [0, 0, -d], top);
    if (s.under) this.plane([x, y, z], [w, 0, 0], [0, 0, d], s);
  }
  // Square bar between two points.
  bar(a, b, t, s) {
    const D = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = len(D), d = D.map(c => c / l);
    const up = Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
    const c = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    const r0 = c(d, up), m = len(r0), r = r0.map(k => k / m), w = c(r, d), h = t / 2;
    for (const [p, q] of [[r, w], [w, r.map(k => -k)], [r.map(k => -k), w.map(k => -k)], [w.map(k => -k), r]]) {
      // face with outward normal p, spanning q and d
      const o = add(add(a, p, h), q, -h);
      this.plane(o, q.map(k => k * t), D, s);
    }
  }
  tube(x, y, z, r, h, s, sides = 8, cap = true) {
    const ring = i => { const a = i / sides * Math.PI * 2; return [x + Math.cos(a) * r, z - Math.sin(a) * r]; };
    for (let i = 0; i < sides; i++) { const [x0, z0] = ring(i), [x1, z1] = ring(i + 1); this.plane([x0, y, z0], [x1 - x0, 0, z1 - z0], [0, h, 0], s); }
    if (cap) this.poly(Array.from({ length: sides }, (_, i) => { const [a, b] = ring(i); return [a, y + h, b]; }), s);
  }
  glass(o, U, V, kind, seed, tint = 0xffffff) {
    this.raw("glass", [o, add(o, U), add(add(o, U), V), add(o, V)], [[0, 0], [1, 0], [1, 1], [0, 1]], tint, [seed, kind, len(U), len(V)]);
  }
  clear(o, U, V, color = 0xcfe3e6, alpha = 60) {
    this.raw("clear", [o, add(o, U), add(add(o, U), V), add(o, V)], [[0, 0], [1, 0], [1, 1], [0, 1]], color, Object.assign([0, 0, 0, 0], { alpha }));
  }
  // Atlas picture on a parallelogram; glow is its brightness at night.
  decal(key, o, U, V, glow = 0) {
    const r = this.atlas.rects[key]; if (!r) throw new Error(`No sign ${key}`);
    this.raw("sign", [o, add(o, U), add(add(o, U), V), add(o, V)], [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]], 0xffffff, [glow, 0, 0, 0]);
  }
  // Lit box sign parallel to the wall (faces +z) or projecting (faces +x and -x).
  signBox(key, x, y, z, w, h, d, glow = 1, frame = 0x55585a) {
    this.box(x, y, z, w, h, d, { color: frame, under: true }, "Z");
    this.decal(key, [x, y, z + d], [w, 0, 0], [0, h, 0], glow);
  }
  signBlade(key, x, y, z, d, h, t = 1.1, glow = 1, frame = 0x4b4e50) {
    this.box(x - t / 2, y, z, t, h, d, { color: frame, under: true }, "xX");
    this.decal(key, [x + t / 2, y, z + d], [0, 0, -d], [0, h, 0], glow);
    this.decal(key, [x - t / 2, y, z], [0, 0, d], [0, h, 0], glow);
  }
  // Wall with real openings: reveals, frames, mullions and glass set back behind them.
  // `o` is the lower left corner seen from outside, `u` the unit direction to the right.
  wall(o, u, W, H, s, openings = []) {
    const at = (x, y, z = 0) => [o[0] + u[0] * x + u[2] * z * -1, o[1] + y, o[2] + u[2] * x + u[0] * z];
    const U = w => [u[0] * w, 0, u[2] * w], V = h => [0, h, 0], N = k => [-u[2] * k, 0, u[0] * k];
    const ys = [...new Set([0, H, ...openings.flatMap(w => [w.y, w.y + w.h])])].filter(y => y >= 0 && y <= H).sort((a, b) => a - b);
    for (let i = 1; i < ys.length; i++) {
      const y0 = ys[i - 1], y1 = ys[i]; if (y1 - y0 < 1e-4) continue;
      let x = 0;
      const emit = to => { if (to - x > 1e-4) { const p = at(x, y0), X = at(to, y0); this.poly([p, X, at(to, y1), at(x, y1)], s, [[x, y0], [to, y0], [to, y1], [x, y1]]); } };
      for (const w of openings.filter(w => w.y < y1 - 1e-4 && w.y + w.h > y0 + 1e-4).sort((a, b) => a.x - b.x)) { emit(w.x); x = w.x + w.w; }
      emit(W);
    }
    for (const w of openings) {
      const d = w.depth ?? .7, edge = { ...s, pattern: 0, ...w.reveal };
      const a = at(w.x, w.y), b = at(w.x + w.w, w.y), c = at(w.x + w.w, w.y + w.h), e = at(w.x, w.y + w.h), back = N(-d);
      if (w.y > .05) this.poly([a, b, add(b, back), add(a, back)], { ...edge, grime: .8 });
      this.poly([b, c, add(c, back), add(b, back)], edge);
      this.poly([c, e, add(e, back), add(c, back)], edge);
      this.poly([e, a, add(a, back), add(e, back)], edge);
      if (w.fill === "void") continue;
      const f = w.frame ?? 0xb9bcba, t = w.bar ?? .32, fs = { color: f, rough: .35, grime: .15 };
      if (w.fill === "panel") { this.plane(add(a, back), U(w.w), V(w.h), { ...fs, ...w.panel }); continue; }
      this.glass(add(a, back), U(w.w), V(w.h), w.glass ?? G.home, w.seed ?? .5, w.tint);
      const strip = (x, y, bw, bh) => {
        const p = add(add(add(a, U(x)), V(y)), back, .55);
        this.plane(p, U(bw), V(bh), fs);
        if (bh > bw) { if (x > .01) this.plane(add(p, back, .45), N(d * .45), V(bh), fs); if (x + bw < w.w - .01) this.plane(add(p, U(bw)), N(-d * .45), V(bh), fs); }
      };
      strip(0, 0, w.w, t); strip(0, w.h - t, w.w, t); strip(0, t, t, w.h - 2 * t); strip(w.w - t, t, t, w.h - 2 * t);
      for (let i = 1; i < (w.mull ?? 1); i++) strip(w.w * i / w.mull - t / 2, t, t, w.h - 2 * t);
      if (w.trans) strip(t, w.h * w.trans, w.w - 2 * t, t);
      if (w.sill !== false && w.y > 1) {
        const p = add(add(a, U(-.3)), V(-.35));
        this.plane(add(p, N(.35)), U(w.w + .6), V(.35), { color: w.sillColor ?? f, rough: .5 });
        this.plane(add(add(p, N(.35)), V(.35)), U(w.w + .6), N(-.35), { color: w.sillColor ?? f, rough: .5 });
      }
    }
  }
  // Four walls of a block whose front is at z, spanning x..x+w and z-d..z.
  walls(x, y, z, w, h, d, s, open = {}, skip = "") {
    const X = x + w, Z = z - d, Y = y + h, casting = this.casting;
    for (const p of [[[x, y, z], [X, y, z], [X, Y, z], [x, Y, z]], [[X, y, z], [X, y, Z], [X, Y, Z], [X, Y, z]], [[X, y, Z], [x, y, Z], [x, Y, Z], [X, Y, Z]], [[x, y, Z], [x, y, z], [x, Y, z], [x, Y, Z]]]) this.castShadow(p);
    this.casting = false;
    if (!skip.includes("f")) this.wall([x, y, z], [1, 0, 0], w, h, s, open.front);
    if (!skip.includes("r")) this.wall([x + w, y, z], [0, 0, -1], d, h, s, open.right);
    if (!skip.includes("b")) this.wall([x + w, y, z - d], [-1, 0, 0], w, h, { ...s, ...open.backStyle }, open.back);
    if (!skip.includes("l")) this.wall([x, y, z - d], [0, 0, 1], d, h, s, open.left);
    this.casting = casting;
  }
  // Flat roof sunk behind a coping; y is the parapet top.
  flatRoof(x, y, z, w, d, { parapet = 3, coping = 0xb9b9b4, color = 0x8c918e, t = 1, pattern = P.membrane } = {}) {
    const c = { color: coping, rough: .6, grime: .6 };
    for (const [bx, bz, bw, bd] of [[x - .3, z - t, w + .6, t + .3], [x - .3, z - d - .3, w + .6, t + .3], [x - .3, z - d + t, t + .3, d - 2 * t], [x + w - t, z - d + t, t + .3, d - 2 * t]]) this.box(bx, y - .6, bz, bw, .7, bd, { ...c, under: true });
    const i = { color: coping, rough: .8, grime: .9, pattern: 0 }, r = y - parapet;
    this.plane([x + w - t, r, z - t], [2 * t - w, 0, 0], [0, parapet, 0], i);
    this.plane([x + t, r, z - d + t], [w - 2 * t, 0, 0], [0, parapet, 0], i);
    this.plane([x + t, r, z - t], [0, 0, 2 * t - d], [0, parapet, 0], i);
    this.plane([x + w - t, r, z - d + t], [0, 0, d - 2 * t], [0, parapet, 0], i);
    this.plane([x + t, r, z - t], [w - 2 * t, 0, 0], [0, 0, 2 * t - d], { color, pattern, rough: .9, grime: 1 });
    return r;
  }
  // Gable roof with its ridge along x. y is the eave height at the wall line.
  gable(x, y, z, w, d, rise, s, { over = 3, t = .9, wallStyle, trim = 0xd8d4c8, ridge } = {}) {
    const m = z - d / 2, slope = rise / (d / 2), e = over * slope, x0 = x - over * .7, W = w + over * 1.4, top = y + rise;
    const V = [0, rise + e, -(d / 2 + over)], k = { color: trim, rough: .6, grime: .3 };
    this.plane([x0, y - e + t, z + over], [W, 0, 0], V, s);
    this.plane([x0 + W, y - e + t, z - d - over], [-W, 0, 0], [0, rise + e, d / 2 + over], s);
    this.plane([x0, y - e, z + over], [W, 0, 0], [0, t, 0], k);
    this.plane([x0 + W, y - e, z - d - over], [-W, 0, 0], [0, t, 0], k);
    this.plane([x0 + W, y - e, z + over], [-W, 0, 0], V, { ...k, grime: .8 });
    this.plane([x0, y - e, z - d - over], [W, 0, 0], [0, rise + e, d / 2 + over], { ...k, grime: .8 });
    for (const [X, a, b] of [[x0, z - d - over, z + over], [x0 + W, z + over, z - d - over]]) {
      this.poly([[X, y - e, a], [X, top, m], [X, top + t, m], [X, y - e + t, a]], k);
      this.poly([[X, top, m], [X, y - e, b], [X, y - e + t, b], [X, top + t, m]], k);
    }
    const r = { ...s, pattern: 0, ...ridge };
    this.box(x0 - .2, top + t - .5, m - .7, W + .4, 1.3, 1.4, r);
    if (s.pattern === P.kawara) for (const X of [x0 - .5, x0 + W - .6]) this.box(X, top + t - .8, m - 1, 1.1, 2.5, 2, r);
    if (wallStyle) {
      this.poly([[x + w, y, z], [x + w, y, z - d], [x + w, top, m]], wallStyle);
      this.poly([[x, y, z - d], [x, y, z], [x, top, m]], wallStyle);
    }
    for (const Z of [z + over, z - d - over - .8]) this.box(x0, y - e - .2, Z, W, .7, .8, { color: 0x6a655e, rough: .5, under: true });
  }
  hip(x, y, z, w, d, rise, s, { over = 3, t = .9, trim = 0xd8d4c8 } = {}) {
    const X0 = x - over, X1 = x + w + over, Z0 = z + over, Z1 = z - d - over, m = z - d / 2, run = d / 2 + over, r0 = X0 + run, r1 = X1 - run, k = { color: trim, rough: .6, under: true };
    this.box(X0, y - .2, Z1, X1 - X0, t, Z0 - Z1, k, "Y");
    const b = y - .2 + t, top = b + rise * run / (d / 2);
    this.poly([[X0, b, Z0], [X1, b, Z0], [r1, top, m], [r0, top, m]], s);
    this.poly([[X1, b, Z1], [X0, b, Z1], [r0, top, m], [r1, top, m]], s);
    this.poly([[X1, b, Z0], [X1, b, Z1], [r1, top, m]], s);
    this.poly([[X0, b, Z1], [X0, b, Z0], [r0, top, m]], s);
    const r = { ...s, pattern: 0 };
    for (const [A, B] of [[[X0, b, Z0], [r0, top, m]], [[X0, b, Z1], [r0, top, m]], [[X1, b, Z0], [r1, top, m]], [[X1, b, Z1], [r1, top, m]], [[r0, top, m], [r1, top, m]]]) this.bar(A, B, 1, r);
  }
  // Straight flight climbing along +x from (x,y) with the treads spanning z..z+w.
  stairs(x, y, z, run, rise, w, s, steps = Math.round(rise)) {
    const a = run / steps, h = rise / steps;
    for (let i = 0; i < steps; i++) {
      this.plane([x + a * i, y + h * i, z], [0, 0, w], [0, h, 0], { ...s, grime: 1 });
      this.plane([x + a * i, y + h * (i + 1), z + w], [a, 0, 0], [0, 0, -w], s);
    }
    this.poly([[x + run, y + rise - 2.2, z], [x + 2.2 * a / h, y, z], [x, y, z], [x + run, y + rise, z]].reverse(), s);
    this.poly([[x, y, z + w], [x + 2.2 * a / h, y, z + w], [x + run, y + rise - 2.2, z + w], [x + run, y + rise, z + w]], s);
    this.plane([x + 2.2 * a / h, y, z], [run - 2.2 * a / h, rise - 2.2, 0], [0, 0, w], s);
  }
  // Clipped or loose shrub: two displaced rings and a crown.
  bush(r, x, y, z, w, h, d, color, loose = .22) {
    const n = 7, cx = x + w / 2, cz = z + d / 2, s = { color, pattern: P.gravel, rough: 1, grime: .25 };
    const ring = (k, v) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, c = Math.cos(a), t = Math.sin(a), q = k / Math.max(Math.abs(c), Math.abs(t)) ** .55 * r.range(1 - loose, 1 + loose * .5); return [cx + c * q * w / 2, y + h * v * r.range(.93, 1.07), cz - t * q * d / 2]; });
    const rings = [ring(.8, 0), ring(1, .5), ring(.72, .9)], top = [cx, y + h, cz];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; for (const l of [0, 1]) this.poly([rings[l][i], rings[l][j], rings[l + 1][j], rings[l + 1][i]], { ...s, grime: l ? .2 : .8 }); this.poly([rings[2][i], rings[2][j], top], s); }
  }
  // Post-and-rail fence along x.
  railing(a, b, h, s, { gap = 8, bars = 0, t = .35, rails = 2 } = {}) {
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]), count = Math.max(1, Math.round(l / gap)), D = b.map((c, i) => c - a[i]);
    for (let i = 1; i <= rails; i++) this.bar(add(a, [0, h * i / rails, 0]), add(b, [0, h * i / rails, 0]), t, s);
    for (let i = 0; i <= count; i++) { const p = add(a, D, i / count); this.box(p[0] - t / 2, p[1], p[2] - t / 2, t, h, t, s); }
    if (bars) { const k = Math.round(l / bars); for (let i = 1; i < k; i++) { const p = add(a, D, i / k); this.bar(p, add(p, [0, h, 0]), t * .5, s); } }
  }
  meshes(materials, name) {
    const out = [];
    for (const [key, b] of Object.entries(this.buckets)) {
      if (!b.count) continue;
      const mesh = new THREE.Mesh(b.geometry("aData"), materials[key]);
      mesh.name = `${name}-${key}`; mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false; out.push(mesh);
    }
    return out;
  }
}
