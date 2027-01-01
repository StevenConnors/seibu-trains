import { G, P } from "./kit.js";
import { condenser } from "./station.js";

// Parametric buildings. Each entry returns { w, d, h, item, build(k, r) }; local
// x is centred on the frontage, z = 0 is the plot's street edge, -d its back and
// y = 0 the top of the 1 mm base plate.
const ALU = 0xb4b9b8, BRONZE = 0x4b443c, WHITE = 0xe9e8e2;
const PAVE = { color: 0xb2aea3, pattern: P.paving, rough: .85, grime: .6 }, CONC = { color: 0xaaa79d, pattern: P.plain, rough: .9, grime: .8 };
const metal = color => ({ color, rough: .4, grime: .3 });

function plate(k, w, d, front, s = CONC, frontStyle = PAVE, glow = .5) {
  k.box(-w / 2, -1, -d, w, 1, d, { color: 0x9b988f, rough: .9, grime: .8 }, "Y");
  if (front > 0) k.poly([[-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, 0, -front], [-w / 2, 0, -front]], { ...frontStyle, glow: [glow * .3, glow * .3, glow, glow] });
  k.plane([-w / 2, 0, -front], [w, 0, 0], [0, 0, front - d], s);
}
const row = (W, n, gap, y, h, o = {}, inset = gap) => { const w = (W - 2 * inset - gap * (n - 1)) / n; return Array.from({ length: n }, (_, i) => ({ x: inset + i * (w + gap), y, w, h, ...(typeof o === "function" ? o(i) : o) })); };

function tank(k, x, y, z, r = 4, h = 8) {
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(x + a * r * .6 - .3, y, z + b * r * .6 - .3, .6, 4, .6, metal(0x8c9192));
  k.box(x - r * .8, y + 3.6, z - r * .8, r * 1.6, .5, r * 1.6, { ...metal(0x8c9192), under: true });
  k.tube(x, y + 4, z, r, h, { color: 0xd9d8cd, rough: .45, grime: .7 }, 14); k.tube(x, y + 4 + h, z, r * .35, .6, metal(0xc8c8c0), 8);
  k.bar([x + r + .3, y, z], [x + r + .3, y + h + 4, z], .25, metal(0x999d9d));
}
function rooftop(k, r, x, y, z, w, d, { penthouse = true, sign } = {}) {
  const pw = Math.min(w * .5, 20), pd = Math.min(d * .36, 18);
  if (penthouse) {
    const px = x + 2, pz = z - d + pd + 3, s = { color: 0xc3c0b6, pattern: P.plain, rough: .75, grime: .9 };
    k.walls(px, y, pz, pw, 14, pd, s, { front: [{ x: pw * .35, y: .2, w: 5.6, h: 12, fill: "panel", panel: { color: 0x77838a, rough: .4 } }] }); k.flatRoof(px, y + 14.5, pz, pw, pd, { parapet: 1, coping: 0xaeaca4 });
    k.box(px + .6, y + 5, pz, 4.4, 5, .5, { color: 0x9da3a0, pattern: P.grille, rough: .5, grime: .6 }); for (const e of [0, 2.2]) k.bar([px + pw + .8, y, pz - 4 - e], [px + pw + .8, y + 15.4, pz - 4 - e], .3, metal(0x9aa09e)); for (let e = 1; e < 14; e += 1.7) k.bar([px + pw + .8, y + e, pz - 4], [px + pw + .8, y + e, pz - 6.2], .25, metal(0x9aa09e));
    k.bar([px + 1.5, y + 14, pz - 2], [px + 1.5, y + 27, pz - 2], .3, metal(0xb5b9b9)); for (let i = 0; i < 4; i++) k.bar([px - .8 - i * .3, y + 24 + i * .7, pz - 2], [px + 3.8 + i * .3, y + 24 + i * .7, pz - 2], .18, metal(0xb5b9b9));
    if (r.chance(.55)) tank(k, px + pw / 2, y + 14, pz - pd / 2, Math.min(4, pd * .3), 6);
  }
  const n = Math.floor((w - 8) / 8);
  for (let i = 0; i < n; i++) if (r.chance(.75)) { condenser(k, x + 5 + i * 8, y, z - 7 - r.range(0, 2), 180, 1.15); if (r.chance(.4)) k.bar([x + 5 + i * 8, y + .4, z - 9], [x + 5 + i * 8, y + .4, z - d * .5], .5, { color: 0xd8d6ca, rough: .6 }); }
  if (penthouse && w > 30) { const bx = x + w - 12; k.box(bx, y, z - d + 5, 9, 6, 7, { color: 0xb9bab4, rough: .5, grime: .8, pattern: P.grille }); k.tube(bx + 4.5, y + 6, z - d + 8.5, 2.6, .7, metal(0x5f6566), 12); }
  if (sign) {
    const sw = Math.min(w - 4, 42), sh = sw * .52, sz = z - 3;
    for (let i = 0; i <= 4; i++) { const q = x + w / 2 - sw / 2 + sw * i / 4; k.box(q - .35, y, sz - 1.4, .7, sh + 5, .7, metal(0x757b7c)); k.bar([q, y + .2, sz - 9], [q, y + sh * .8, sz - 1.4], .5, metal(0x757b7c)); }
    k.signBox(sign, x + w / 2 - sw / 2, y + 5, sz - .8, sw, sh, .8, .9, 0xa9aca8);
  }
}
function shopfront(w, r, { h = 15, seed = r() } = {}) {
  return [{ x: 1.6, y: .8, w: w * .62 - 2.2, h, glass: G.shop, seed, mull: 2, trans: .8, frame: 0x8b9190, depth: 1.4 }, { x: w * .62 + .6, y: .2, w: w * .38 - 2.2, h: h + .6, glass: G.shop, seed: (seed + .23) % 1, mull: 2, trans: .84, frame: 0x8b9190, depth: 1.4 }];
}
function awning(k, x, y, z, w, d, color) {
  const n = Math.round(w / 2.4), a = w / n;
  for (let i = 0; i < n; i++) { const c = { color: i % 2 ? 0xe9e4d6 : color, rough: .9, grime: .5, glow: .25 }; k.poly([[x + i * a, y, z + d], [x + (i + 1) * a, y, z + d], [x + (i + 1) * a, y + 3, z], [x + i * a, y + 3, z]], c); k.plane([x + i * a, y - 1.1, z + d], [a, 0, 0], [0, 1.1, 0], c); }
  k.poly([[x, y + 2.9, z], [x + w, y + 2.9, z], [x + w, y - .1, z + d], [x, y - .1, z + d]], { color: 0xc8c0ae, rough: .9, glow: .9 });
  for (const q of [x, x + w]) { const p = [[q, y, z + d], [q, y + 3, z], [q, y, z]]; k.poly(q === x ? p.reverse() : p, { color, rough: .9 }); k.bar([q, y, z], [q, y, z + d], .25, metal(0x777777)); }
}
function fireStair(k, x, z, floors, fh, w = 7, d = 17, y0 = 0) {
  // external steel stair on a building's right-hand side; x is the wall line
  const s = metal(0x8d9a98);
  for (const [a, b] of [[.4, 0], [w, 0], [.4, -d], [w, -d]]) k.box(x + a - .4, y0, z + b - .4, .8, floors * fh + 7, .8, s);
  for (let f = 1; f <= floors; f++) {
    const y = y0 + f * fh; k.box(x, y - .5, z - 4.5, w, .5, 4.5, { ...s, under: true }); k.box(x, y - fh / 2 - .5, z - d, w, .5, 4, { ...s, under: true });
    for (const [za, ya, zb, yb, xa] of [[z - 4.5, y, z - d + 4, y - fh / 2, x + w * .27], [z - d + 4, y - fh / 2, z - 4.5, y - fh, x + w * .75]]) for (let i = 0; i < 9; i++) { const t = (i + .5) / 9; k.box(xa - w * .2, ya + (yb - ya) * t, za + (zb - za) * t - .7, w * .4, .25, 1.4, { ...s, under: true }); }
    for (const h of [3, 6]) { k.bar([x + w, y + h, z], [x + w, y + h, z - d], .3, s); k.bar([x, y + h, z], [x + w, y + h, z], .3, s); k.bar([x, y + h - fh / 2, z - d], [x + w, y + h - fh / 2, z - d], .3, s); }
  }
}

// Commercial block. `style` follows the Kato building named by `item`.
export function block({ item, w, d, floors, style, color, pattern = P.plain, frame = ALU, blades = 0, sign, fascia, bays }) {
  const fh = style === "fashion" ? 22 : 20, gh = 23, H = gh + (floors - 1) * fh + 4, front = 4, escape = ["business", "tenant"].includes(style) && floors > 3, W = w + 4, D = d + front + (escape ? 9 : 3);
  return {
    w: W, d: D, h: H + 24, item,
    build(k, r) {
      plate(k, W, D, front);
      const s = { color, pattern, rough: pattern === P.tile ? .42 : .7, grime: .55 }, x = -w / 2, z = -front, n = bays ?? Math.max(2, Math.round(w / 12)), F = [], L = [], R = [], B = [];
      const at = f => gh + (f - 1) * fh;
      F.push(...shopfront(w, r));
      for (let f = 1; f < floors; f++) {
        const y = at(f), band = r(), o = i => ({ glass: G.office, seed: (band + (r.chance(.3) ? r() * .4 : i * .003)) % 1, frame, mull: 2 });
        if (style === "office") F.push(...row(w, n, 3.6, y + 5.6, 10, o, 3));
        else if (style === "business") F.push(...row(w, n, .9, y + 5.5, 10.4, o, 2.6));
        else if (style === "tenant") F.push(...row(w, n, 1.2, y + 3.6, 13.6, i => ({ ...o(i), trans: .3, glass: G.office }), 2));
        else if (style === "shopping") F.push(...row(w, n, .5, y + 1.6, 17.2, i => ({ ...o(i), trans: .2, glass: f < 2 ? G.shop : G.office, mull: 2, sill: false }), 1.2));
        else F.push(...row(w, n, 2.2, y + 3, fh - 6, i => ({ ...o(i), glass: f < 2 ? G.shop : G.office, trans: .74 }), 3));
        const sn = Math.max(2, Math.round(d / 19));
        if (style === "shopping") R.push(...row(d, Math.round(d / 11), .5, y + 1.6, 17.2, i => ({ ...o(i), trans: .2, sill: false }), 1.2)); else R.push(...row(d, sn, d / sn - 8, y + 6, 8.4, i => ({ ...o(i), glass: i % 3 === 1 ? G.frosted : G.office }), (d / sn - 8) / 2));
        L.push(...row(d, sn, d / sn - 7, y + 7, 7, i => ({ ...o(i), glass: i % 2 ? G.office : G.frosted }), (d / sn - 7) / 2));
        B.push(...row(w, Math.max(2, n - 1), 5, y + 6.5, 8, i => ({ ...o(i), glass: i ? G.office : G.frosted }), 4));
      }
      if (escape) { for (const o of B) if (o.x < 23 && o.y > gh) { o.x = 22.5 + (o.x < 6 ? 0 : 7); o.w = Math.min(o.w, 6); } for (let f = 1; f < floors; f++) B.push({ x: 4, y: at(f), w: 6, h: 13, fill: "panel", panel: { color: 0x66757a } }); }
      B.push({ x: 3, y: .2, w: 6, h: 13, fill: "panel", panel: { color: 0x717c80 } });
      if (style === "shopping") R.push(...row(d, 2, 3, 1, 16, i => ({ glass: G.shop, seed: r(), mull: 3, trans: .8, sill: false }), 3));
      const sn = Math.max(2, Math.round(d / 19)), posters = [-1, 1].map(e => style !== "office" && floors > 4 && !(style === "shopping" && e > 0) && r.chance(e > 0 ? .8 : .6)), under = o => o.y < H - 19;
      k.walls(x, 0, z, w, H, d, s, { front: F, left: posters[0] ? L.filter(under) : L, right: posters[1] ? R.filter(under) : R, back: B, backStyle: { pattern: pattern === P.tile || pattern === P.brick ? P.plain : pattern, color: style === "office" ? 0xb9ab9a : color } });
      if (style === "business") for (let f = 1; f < floors; f++) { k.box(x - .5, at(f) + .6, z - .2, w + 1, 3, 1.3, { ...s, color: 0xd8d2c2, under: true }); }
      if (style === "office") { for (let i = 0; i <= n; i++) k.box(x + 1.1 + i * (w - 4) / n, gh, z - .1, 1.6, H - gh - 3, 1, s); k.box(x - .8, H - 3.4, z - .1, w + 1.6, 2.6, 1.6, { color: 0xcfc6b4, rough: .7, under: true }); k.box(x - .5, gh - 2.6, z - .1, w + 1, 2, 1.2, { color: 0xcfc6b4, rough: .7, under: true }); }
      if (style === "fashion") { for (const q of [x, x + w - 3.4]) k.box(q, 0, z - .1, 3.4, H + 5, 1.8, { color: 0xded3bd, pattern: P.tile, rough: .5, grime: .5 }); k.box(x, H - 2, z - .1, w, 6, 1.6, { color: 0xded3bd, pattern: P.tile, rough: .5, grime: .5, under: true }); k.box(x + w * .5 - 3, gh + 2, z, 6, H - gh - 6, 2.2, { color: 0xb9654a, rough: .5, grime: .3, under: true }); }
      if (style === "tenant") k.box(x + w - 4, gh, z - .05, 3.6, H - gh, .9, { color: 0x6e7679, rough: .45, pattern: P.rib });
      k.box(x - .3, gh - 4.6, z, w + .6, .7, 3.4, { ...metal(0x80878a), under: true });
      if (fascia !== undefined) k.signBox(`fascia${fascia}`, x + 1.2, gh - 3.9, z + .1, w - 2.4, Math.min(3.9, (w - 2.4) * .134), .8, 1.05);
      for (let i = 0; i < 4; i++) k.box(x + (i + .5) * w / 4 - 1, gh - 5.1, z + 1.2, 2, .5, 1, { color: 0xffffff, glow: 1.8, under: true });
      const start = r.int(0, 11);
      for (let b = 0; b < blades; b++) { const y = gh + 3 + b * 24; if (y + 22 < H) { k.signBlade(`blade${(start + b * 5) % 12}`, x + 1.3, y, z + 1, 4.1, 22.5, 1.1, 1.15); for (const q of [3, 19]) k.box(x + .9, y + q, z, .8, .5, 1, metal(0x777777)); } }
      const roof = k.flatRoof(x, H, z, w, d, { coping: style === "fashion" ? 0xd9cfba : 0xaeb0ab, color: r.pick([0x8f9692, 0x7d8c84, 0x9a9a94]) });
      rooftop(k, r, x, roof, z, w, d, { sign });
      for (let f = 1; f < floors; f++) if (r.chance(.75)) condenser(k, x - 1.4, at(f) + 1, z - d * .6 - r.range(0, 9), -90);
      for (const [X, t] of [[x, -90], [x + w, 90]]) {
        if (style === "shopping" && X > x) continue;
        k.push(X, 0, z - d / 2, t); // side wall: local x runs along the depth
        const a = -d / 2;
        for (let f = 1; f < floors; f++) for (const q of [.3, .78]) { const p = a + d * q, y = at(f) + 15.6; k.box(p, y, 0, 1.9, 1.9, .9, { color: 0xbfc3c0, rough: .35, grime: .5 }); if (r.chance(.3)) k.bar([p + 1, y - 9, .5], [p + 1, y, .5], .55, metal(0xb9bdb9)); }
        for (const q of [1 / sn, (sn - 1) / sn - .02]) { k.bar([a + d * q, 1, .5], [a + d * q, H - 2, .5], .6, { color: r.pick([0xc9c6bb, 0x9ea4a2]), rough: .55, grime: .5 }); for (let y = 8; y < H - 4; y += 16) k.box(a + d * q - .7, y, 0, 1.4, .6, .9, metal(0x8d9290)); }
        k.box(a + d * .56, 2, 0, 5, 7, 1.4, { color: 0xb6bab4, rough: .5, grime: .6 }); k.box(a + d * .56 + 6.4, 3, 0, 2.6, 4, 1.1, { color: 0x8d9795, rough: .5 });
        if (posters[X > x ? 1 : 0]) { const bw = 20, y = H - 15; k.signBox(`billboard${r.int(0, 1)}`, a + d * .5 - bw / 2 + 2, y, .1, bw, 10.5, .8, .5, 0xa9aca8); }
        k.pop();
      }
      if (floors < 5) { k.box(x + w * .55, gh + 3, z - d - 1.6, 1.2, H - gh, 1.2, { color: 0xb9bdb9, rough: .4, grime: .6 }); for (let i = 0; i < 2; i++) k.box(x + 12 + i * 8, 9, z - d - 2, 5, 3.6, 2, { color: 0xc3c5bf, rough: .4, grime: .7 }); }
      k.bar([x - .5, 0, z - 3], [x - .5, H - 3, z - 3], .6, { color: 0xc4c2b8, rough: .6 }); k.bar([x + w - 3, 0, z - d - .5], [x + w - 3, H - 3, z - d - .5], .6, { color: 0xc4c2b8, rough: .6 });
      if (escape) { k.push(x + w - 1, gh - fh, z - d, 90); fireStair(k, 0, 0, floors - 1, fh, 6.4, 19, fh - gh); k.pop(); }
      else { const m = Math.max(2, n - 1), duct = x + w - 4 - (w - 8 - 5 * (m - 1)) / m - 4.2; k.box(duct, gh, z - d - 2.6, 3.4, H - gh + 3, 2.6, { color: 0xb5b9b6, rough: .45, grime: .7 }); for (let q = gh + 12; q < H; q += 20) k.box(duct - .4, q, z - d - 2.9, 4.2, .8, 3, metal(0x8a8f8d)); }
      for (let i = 0; i < Math.floor((w - 24) / 9); i++) condenser(k, x + 6 + i * 9, 0, z - d - 1.4, 180);
    },
  };
}

export function mansion({ w, d = 48, floors, color, pattern = P.tile, rail = 0xe4e1d6 }) {
  const fh = 19.4, H = floors * fh + 3, front = 16, W = w + 8, D = d + front + 6, z = -front;
  return {
    w: W, d: D, h: H + 22, item: null,
    build(k, r) {
      plate(k, W, D, front, CONC, { color: 0x7d8a5c, pattern: P.gravel, rough: 1, grime: .5 }, 0);
      const s = { color, pattern, rough: .48, grime: .5 }, x = -w / 2, n = Math.round(w / 38), u = w / n, F = [], B = [], S = [];
      for (let f = 0; f < floors; f++) {
        const y = f * fh + .5;
        for (let i = 0; i < n; i++) {
          F.push({ x: i * u + 2.4, y: y + .6, w: u * .5 - 3, h: 13.4, seed: r(), mull: 2, sill: false, depth: .8 }, { x: i * u + u * .5 + 1.8, y: y + .6, w: u * .5 - 4.4, h: 13.4, seed: r(), mull: 2, sill: false, depth: .8 });
          B.push({ x: i * u + 4, y, w: 6, h: 13, fill: "panel", panel: { color: r.pick([0x5d6c74, 0x5d6c74, 0x6b5a4a]), rough: .4 } }, { x: i * u + 14, y: y + 5.5, w: 8, h: 7, glass: G.frosted, seed: r(), mull: 2 }, { x: i * u + 26, y: y + 5.5, w: 8, h: 7, seed: r(), mull: 2 });
        }
        S.push({ x: d * .46, y: y + 6, w: 6, h: 7, glass: f % 2 ? G.frosted : G.home, seed: r() });
      }
      k.walls(x, 0, z, w, H, d, s, { front: F, back: B, left: S, right: S.map(q => ({ ...q, seed: r() })) });
      const slab = { color: 0xd5d1c5, rough: .75, grime: .9, under: true }, bal = 8.5;
      for (let f = 0; f <= floors; f++) {
        const y = f * fh; if (f) { k.box(x, y - .9, z, w, .9, bal, slab); k.box(x, y - .9, z - d - 7.5, w, .9, 7.5, slab); }
        if (f === floors) break;
        k.box(x, y, z + bal - .7, w, 6.4, .7, { color: f % 2 || rail !== 0xe4e1d6 ? rail : color, pattern: rail === 0xe4e1d6 ? P.tile : P.plain, rough: .5, grime: .8 }); k.bar([x, y + 7.1, z + bal - .4], [x + w, y + 7.1, z + bal - .4], .45, metal(0xb9bdbb));
        k.box(x, y, z - d - 7.5, w, 6.6, .6, { color: 0xd6d2c6, rough: .6, grime: .7 });
        for (let i = 0; i < n; i++) k.box(x + (i + .5) * u - 1.5, y + fh - 1.5, z - d - 3, 3, .5, 1, { color: 0xffffff, glow: 1.6, under: true });
        for (let i = 0; i <= n; i++) k.box(x + Math.min(i * u, w - .5), y, z, .5, i % n ? 12 : fh - .9, bal - .7, { color: i % n ? 0xe9e7df : color, rough: .6, grime: .6 });
        for (let i = 0; i < n; i++) {
          condenser(k, x + i * u + r.pick([3.6, u - 4]), y, z + 2.2, 0, .9);
          if (r.chance(.34)) { const lx = x + i * u + r.range(8, 12); k.bar([lx - 1, y + 9.6, z + 5.4], [lx + 15, y + 9.6, z + 5.4], .25, metal(0xc5c9c8)); for (let q = 0; q < 14; q += 2.7) if (r.chance(.8)) k.box(lx + q, y + r.range(4.6, 6.3), z + 5.3, 2.2, 3.4, .2, { color: r.pick([0xf1efe9, 0x8fa6bd, 0xc98b86, 0xe2d7b5, 0x4f5f74]), rough: .95, grime: 0, under: true }); }
        }
        // rainwater pipe through the balconies
        k.box(x + w / 2 - .3, y, z + bal - 1.6, .6, fh, .6, { color: 0xcbc8bd, rough: .6 });
      }
      // lift and stair tower at the back
      const tw = 18, tx = x + w / 2 - tw / 2; k.walls(tx, 0, z - d - 2, tw, H + 11, 5.8, { ...s, color: 0xcfc7b6 }, { back: Array.from({ length: floors }, (_, f) => ({ x: 6, y: f * fh + 7, w: 6, h: 9, glass: G.station, seed: .3 })) }, "f"); k.flatRoof(tx, H + 11.5, z - d - 2, tw, 5.8, { parapet: 1 });
      const y = k.flatRoof(x, H, z, w, d, { coping: 0xcfcabd, color: 0x8b948f, parapet: 2.4 });
      tank(k, x + w * .22, y, z - d * .6, 6, 9); for (let i = 0; i < n; i++) k.box(x + (i + .5) * u - 2, y, z - 8, 4, 3, 4, { color: 0xb9b8b0, rough: .7, grime: .8 });
      k.bar([x + w * .8, y, z - d + 9], [x + w * .8, y + 17, z - d + 9], .35, metal(0xb5b9b9)); for (let i = 0; i < 5; i++) k.bar([x + w * .8 - 3, y + 12 + i, z - d + 9], [x + w * .8 + 3, y + 12 + i, z - d + 9], .18, metal(0xb5b9b9));
      for (const q of [x - 2, x + w + 1.4]) k.box(q, 0, -front + 1, .6, 7, front - 2, { color: 0xbab6a9, rough: .8, grime: .9 });
      k.box(-W / 2 + 1, 0, -1.6, W - 2, 5, .8, { color: 0xc8c3b4, rough: .7, pattern: P.brick, grime: .7 });
      // clipped hedge
      for (let q = -W / 2 + 2; q < W / 2 - 5; q += 4.4) k.bush(r, q, 0, -5.2, 5, r.range(5, 6.4), 3.4, r.pick([0x4d6633, 0x58713b, 0x455c30]), .12);
    },
  };
}

// Terrace of small shops with flats above (one or two storeys).
export function shops({ item = "23-408A", units = 4, floors = 1, first = 0, color = 0xb7412f, u = 30, d = 42 }) {
  const w = units * u, H = floors > 1 ? 41 : 23, front = 7, W = w + 4, D = d + front + 4;
  return {
    w: W, d: D, h: H + 6, item,
    build(k, r) {
      plate(k, W, D, front);
      const z = -front, tones = [0xd9d0bc, 0xc7b79c, 0xe2ddd0, 0xb9c0ba];
      for (let i = 0; i < units; i++) {
        const x = -w / 2 + i * u, t = tones[(i + first) % 4], s = { color: floors > 1 ? t : 0xded8c8, pattern: floors > 1 ? (i % 2 ? P.siding : P.tile) : P.plain, rough: .6, grime: .65 }, key = (first + i) % 12;
        const F = shopfront(u, r, { h: 13.5 }), B = [{ x: 4, y: .2, w: 6, h: 12.6, fill: "panel", panel: { color: 0x7b807c } }, { x: 15, y: 6, w: 8, h: 6, glass: G.frosted, seed: r(), mull: 2 }];
        const shut = r.chance(.12); if (shut) F.splice(0, 2, { x: 1.6, y: .2, w: u - 3.2, h: 15, fill: "panel", depth: 1, panel: { color: 0xaeb4b2, pattern: P.grille, rough: .5, grime: .7 } });
        if (floors > 1) { F.push({ x: 3.4, y: 26, w: u - 15, h: 9, seed: r(), mull: 2 }, { x: u - 9, y: 27, w: 5.4, h: 7.5, seed: r(), glass: G.frosted }); B.push(...row(u, 2, 5, 26, 8, () => ({ seed: r(), mull: 2 }), 4)); }
        k.walls(x, 0, z, u, H, d, s, { front: F, back: B }, i && i < units - 1 ? "lr" : i ? "l" : units > 1 ? "r" : "");
        k.signBox(`fascia${key}`, x + .8, 16.2, z + .3, u - 1.6, (u - 1.6) * .134, 1, 1.05);
        if (!shut) { const c = [0xa33a2a, 0x2d6a4e, 0x2f5c8f, 0xc08a2b][(i + first) % 4]; if (i % 3 !== 1) awning(k, x + 1.5, 12.6, z + .2, u - 3, 5.2, c); else k.box(x + 1, 15, z, u - 2, .7, 5, { ...metal(0x8d9395), under: true }); }
        if (!shut && r.chance(.7)) for (let q = 0; q < 3; q++) { const px = x + 3 + q * 4.6; k.box(px, 0, z + 1.6, 4, 2.6, 2.6, { color: r.pick([0x8a6a42, 0x6b7f8c, 0x3f7350]), rough: .8, glow: .4 }); k.box(px + .3, 2.6, z + 1.9, 3.4, .7, 2, { color: r.pick([0xc2452d, 0xd99a2b, 0x5f8e3b, 0xe9e1cc]), pattern: P.gravel, rough: .8, grime: 0, glow: .5 }); }
        k.box(x - .3, 0, z - .2, .6, H + .4, .9, { color: 0x8d8b83, rough: .7 });
        if (r.chance(.6)) { k.push(x + u - 2.3, 0, z); k.signBlade(`blade${(key * 5) % 12}`, 0, floors > 1 ? 21 : 9, .6, 2.6, 14.4, .8, 1.1); k.pop(); }
      }
      const y = k.flatRoof(-w / 2, H, z, w, d, { parapet: 2, coping: color, color: 0x8b908d });
      for (let i = 0; i < units; i++) { const x = -w / 2 + i * u; condenser(k, x + 8, y, z - 12, 180, 1.1); if (i % 2) k.box(x + 17, y, z - 28, 7, 3, 6, { color: 0xb4b6b1, rough: .6, grime: .8 }); k.box(x, y, z - d + 1, .7, 2.4, d - 2, { color: 0xb5b1a6, rough: .8, grime: .9 }); k.tube(x + 23, y, z - 9, .9, 5, metal(0x9ba1a1), 8); }
      for (let i = 0; i < units; i++) {
        const q = -w / 2 + i * u; condenser(k, q + 22, 0, z - d - 1.3, 180); k.push(q, 0, z - d, 180);
        k.box(-25, 13.6, 0, 5, 3.4, 2.4, { color: 0xb9bdb9, rough: .4, grime: .8 }); k.bar([-22.5, 17, 1.2], [-22.5, H + 4, 1.2], 1.2, { color: 0xb9bdb9, rough: .4, grime: .7 }); k.bar([-.8, 0, .6], [-.8, H - 1, .6], .7, { color: 0xc9c6bb, rough: .6 });
        k.box(-5.4, 5, 0, 2.4, 3.4, 1.1, { color: 0x8d9795, rough: .5 }); k.box(-10.5, 13.4, 0, 7.4, .6, 3, { color: 0x9aa09c, rough: .6, under: true });
        for (const o of [0, 1]) if (r.chance(.6)) k.box(-18 + o * 3.6, 0, .6, 3, 3.4, 3, { color: r.pick([0x3f73a0, 0xc2a53b, 0x8b8f8a]), rough: .6 });
        k.pop();
      }
    },
  };
}

function wheelStops(k, x0, x1, z, n) { for (let i = 0; i < n; i++) k.box(x0 + (i + .22) * (x1 - x0) / n, 0, z, (x1 - x0) / n * .56, .8, .9, { color: 0xc9c6bc, rough: .9, grime: .6 }); }

export function konbini({ w = 104, d = 110 } = {}) {
  return {
    w, d, h: 46, item: "23-408B",
    build(k, r) {
      const lot = 52, z = -lot, bw = w - 8, bd = d - lot - 4, x = -bw / 2, H = 23;
      plate(k, w, d, lot - 5, CONC, { color: 0x626465, pattern: P.asphalt, rough: .95, grime: .5 }, .62);
      k.decal("parkingBays", [x, .16, -4], [bw * .84, 0, 0], [0, 0, -40], 0); wheelStops(k, x, x + bw * .84, z + 7.6, 5);
      k.box(x, 0, z, bw, .5, 5, { ...PAVE, glow: .9 });
      const s = { color: 0xe7e5dd, pattern: P.siding, rough: .5, grime: .5 };
      k.walls(x, 0, z, bw, H, bd, s, { front: row(bw, 6, .6, .9, 14.6, i => ({ glass: G.shop, seed: .1 + i * .11, mull: i === 3 ? 2 : 1, trans: .82, frame: 0xc4c9c8, depth: 1, sill: false }), 2), right: [{ x: 6, y: 1, w: 17, h: 14, glass: G.shop, seed: .55, mull: 2, trans: .8, sill: false }], back: [{ x: 8, y: .2, w: 7, h: 13, fill: "panel", panel: { color: 0x8a9192 } }] });
      k.box(x - .6, 16.6, z - .2, bw + 1.2, 7.4, 2, { color: 0xf1f1ec, rough: .35, glow: .55, under: true });
      for (const [q, c] of [[16.9, 0xef8b1c], [22, 0x1f8f77]]) k.box(x - .7, q, z + 1.5, bw + 1.4, 1.5, .5, { color: c, rough: .3, glow: 1 });
      k.decal("konbini", [x + bw / 2 - 26, 17.5, z + 2.05], [52, 0, 0], [0, 5.75, 0], 1.15);
      for (let i = 0; i < 5; i++) k.box(x + 6 + i * bw / 5, 16.1, z + .4, 8, .5, .9, { color: 0xffffff, glow: 2, under: true });
      const y = k.flatRoof(x, H + 1, z, bw, bd, { parapet: 2.2, coping: 0xdcdbd4, color: 0x9a9f9c }); for (let i = 0; i < 4; i++) condenser(k, x + 14 + i * 9, y, z - 20, 180, 1.5); k.box(x + bw - 20, y, z - 30, 12, 4, 8, { color: 0xc3c4be, rough: .5, grime: .6 });
      // pole sign, bins, ice chest, vending
      const px = w / 2 - 6; k.box(px - .7, 0, -6, 1.4, 27, 1.4, metal(0xd8dad6)); for (const t of [0, 180]) { k.push(px, 0, -5.3, t); k.decal("konbiniPole", [-6, 27, .85], [12, 0, 0], [0, 12, 0], 1.2); k.pop(); } k.box(px - 6.2, 26.8, -6.1, 12.4, 12.4, 1.6, metal(0xc9ccc9), "");
      for (let i = 0; i < 4; i++) k.box(x + bw - 13 + i * 2.6, .5, z + 1.2, 2.3, 5.4, 2.2, { color: [0x4b7fa6, 0xc9c9c2, 0x4f8a59, 0xb9843a][i], rough: .4, glow: .7 });
      for (const [i, key] of ["vending", "vending2"].entries()) { const q = x + bw - 30 + i * 7; k.box(q, .5, z + .3, 6.4, 12, 4.2, { color: i ? 0xa6281f : 0xdfe0dc, rough: .3, glow: .4 }, "Z"); k.decal(key, [q, .5, z + 4.5], [6.4, 0, 0], [0, 12, 0], 1.1); }
    },
  };
}

export function restaurant() {
  const w = 186, d = 124;
  return {
    w, d, h: 65, item: "23-406",
    build(k, r) {
      const x = -60, bw = 138, z = -34, bd = 76, lift = 20, H = 27, s = { color: 0xe3d4b6, pattern: P.siding, rough: .65, grime: .5 };
      plate(k, w, d, 8, { color: 0x626465, pattern: P.asphalt, rough: .95, grime: .5, glow: .18 });
      for (const [a, b] of [[-56, -42], [4, -42]]) k.decal("parkingBays", [a, .16, b], [56, 0, 0], [0, 0, -42], 0);
      for (const q of [x + 3, x + bw / 3, x + bw * 2 / 3, x + bw - 6]) for (const p of [z - 3, z - bd + 6]) { k.box(q, 0, p - 3, 3.4, lift, 3.4, { color: 0xc9c1ae, rough: .7, grime: .6 }); k.box(q - .1, 0, p - 3.1, 3.6, 3, 3.6, { color: 0xe0b21c, rough: .6 }); }
      k.box(x, lift - 1.4, z - bd, bw, 1.4, bd, { color: 0xbdb5a2, rough: .7, glow: .3, under: true }, "Y");
      const win = (W, n) => row(W, n, 1.4, 3, 15, () => ({ glass: G.shop, seed: r(), mull: 2, trans: .78, frame: BRONZE }), 4);
      k.walls(x, lift, z, bw, H, bd, s, { front: win(bw, 8), right: win(bd, 4), left: win(bd, 4), back: row(bw, 4, 20, 9, 7, () => ({ glass: G.frosted, seed: r() }), 12) });
      for (const e of [0, 1]) k.box(x - 1.4, lift + H - 5 * e - 2, z - bd - 1.4, bw + 2.8, e ? 1 : 3, bd + 2.8, { color: e ? 0xf0e5c9 : 0xa53a1f, rough: .5, under: true }, "Y");
      const y = k.flatRoof(x - 1, lift + H + 3, z + 1, bw + 2, bd + 2, { parapet: 2, coping: 0xa53a1f, color: 0x928f86 }); rooftop(k, r, x, y, z, bw, bd, { penthouse: true });
      k.signBox("restaurant", x + 42, lift + H - 1.6, z + 1.6, 50, 8.9, 1.4, 1.1);
      k.push(x + bw + 15, 0, z - 8); k.push(0, 0, 0, 90); k.stairs(-26, 0, -14.5, 31, lift, 10, { ...CONC, glow: .4 }); for (const q of [-14.5, -4.5]) k.railing([-26, 0, q], [5, lift, q], 7, metal(0x6c5040), { gap: 4 }); k.pop(); k.box(-15, lift - 1, -14, 11, 1, 10, { ...CONC, glow: .6, under: true }); k.pop();
      k.box(w / 2 - 12, 0, -10, 2.4, 40, 2.4, metal(0xa53a1f)); k.push(w / 2 - 10.8, 40, -8.8, 0); k.signBlade("blade7", 0, 0, -7, 14, 23, 2.2, 1.1); k.pop();
      for (let q = -w / 2 + 2; q < w / 2 - 50; q += 4.6) k.bush(r, q, 0, -5.6, 5, r.range(3, 4.6), 4, r.pick([0x4d6633, 0x5c763c, 0x6b7c3f]));
    },
  };
}

function garden(k, r, w, d, { gate = 0, color = 0xb9b3a4, pattern = P.concrete } = {}) {
  const s = { color, pattern, rough: .85, grime: .9 }, h = 6.4, t = .8, g = 9;
  const gx = gate - g / 2;
  k.box(-w / 2, 0, -t, gx + w / 2, h, t, s); k.box(gx + g, 0, -t, w / 2 - gx - g, h, t, s);
  for (const q of [-w / 2, w / 2 - t]) k.box(q, 0, -d, t, h, d - t, s); k.box(-w / 2 + t, 0, -d, w - 2 * t, h, t, s);
  for (const q of [gx - 1.2, gx + g]) k.box(q, 0, -1.3, 1.4, 8, 1.6, { ...s, pattern: P.brick, color: 0x9a7357 });
  k.railing([gx + .4, .4, -.5], [gx + g - .4, .4, -.5], 5.4, metal(0x3d3b38), { gap: 4, bars: .9 });
  for (let i = 0; i < 5; i++) { const q = r.range(-w / 2 + 3, w / 2 - 8); if (Math.abs(q + 2 - gate) < 8) continue; const c = r.pick([0x4d6633, 0x5f7a3e, 0x6e8446]), hh = r.range(5, 9); k.bush(r, q, 0, -6.4, r.range(4, 6.5), hh, 4.6, c); }
  for (let i = 0; i < 4; i++) k.bush(r, r.pick([-w / 2 + 1.6, w / 2 - 6.4]), 0, r.range(-d + 4, -16), 4.6, r.range(4, 10), 4.6, r.pick([0x4d6633, 0x5f7a3e, 0x6e8446, 0x7b5a3a]));
}

// Detached house. kind: "garden" (23-403/404), "family" (23-405) or "old" (tiled, timber).
export function house({ item = "23-403A", kind = "garden", color = 0xd9cbb0, roof = 0x4b4f54, w = 76, d = 76, solar = false, mirror = 1 }) {
  return {
    w, d, h: 58, item,
    build(k, r) {
      const soil = { color: 0x8a8468, pattern: P.gravel, rough: 1, grime: .6 };
      plate(k, w, d, 13, soil, soil, 0); garden(k, r, w, d, { gate: 12 * mirror, ...(kind === "old" && { color: 0x6b5138, pattern: P.wood }) });
      k.box(12 * mirror - 3, 0, -19, 6, .3, 18, { color: 0xbdb6a5, pattern: P.paving, rough: .9 });
      if (kind === "old") return oldHouse(k, r, w, d, color, roof);
      const bw = w - 24, bd = d - 32, x = -bw / 2 - (kind === "family" ? 0 : 5 * mirror), z = -19, fam = kind === "family", H = 38;
      const s = { color, pattern: P.siding, rough: .65, grime: .5 }, low = { ...s, color: fam ? 0x8c6b52 : color, pattern: fam ? P.brick : P.siding };
      const F1 = [{ x: bw / 2 + 12 * mirror - (x + bw / 2) - 3, y: .8, w: 6, h: 13, fill: "panel", depth: 1.2, panel: { color: 0x6a4a31, pattern: P.wood } }];
      const dx = F1[0].x; for (const [a, b] of [[3, dx - 2], [dx + 8, bw - 3]]) if (b - a > 8) F1.push({ x: a + Math.max(0, (b - a - 17) / 2), y: 1, w: Math.min(17, b - a), h: 13, seed: r(), mull: 2, sill: false });
      const top = (W, n, h = 7.6) => row(W, n, (W - n * 11) / n, 6, h, i => ({ seed: r(), mull: 2, frame: i % 2 ? WHITE : ALU }), (W - n * 11) / n / 2);
      const sideW = [{ x: 6, y: 6, w: 9, h: 7, seed: r(), mull: 2 }, { x: bd - 14, y: 8, w: 6, h: 5, glass: G.frosted, seed: r() }];
      k.box(x - .5, 0, z - bd - .5, bw + 1, 1.2, bd + 1, { color: 0xa5a299, rough: .9, grime: 1 });
      k.walls(x, 0, z, bw, 19, bd, low, { front: F1, left: sideW, right: sideW.map(q => ({ ...q, seed: r() })), back: [{ x: 5, y: 7, w: 9, h: 6, glass: G.frosted, seed: r(), mull: 2 }, { x: bw - 12, y: .6, w: 6, h: 12.5, fill: "panel", panel: { color: 0x8c8f8b } }] });
      k.box(x - .4, 18.4, z - bd - .4, bw + .8, 1.2, bd + .8, { color: 0xe7e4da, rough: .6, under: true });
      k.walls(x, 19, z, bw, 19, bd, s, { front: top(bw, fam ? 3 : 2), back: top(bw, 2, 6), left: top(bd, 2), right: top(bd, 2) });
      const rs = { color: roof, pattern: kind === "family" ? P.slate : P.kawara, rough: kind === "family" ? .8 : .64, grime: .55 };
      if (fam || r.chance(.45)) k.hip(x, H, z, bw, bd, 15, rs, { over: 4 }); else k.gable(x, H, z, bw, bd, 16, rs, { over: 4, wallStyle: s });
      // porch, balcony, services
      const py = 15; k.box(12 * mirror - 6, py, z, 12, .9, 6.5, { color: roof, rough: .6, under: true }); for (const q of [-5.2, 4.4]) k.box(12 * mirror + q, 0, z + 5.2, .8, py, .8, { color: WHITE, rough: .5 });
      k.box(12 * mirror + 3.6, 10, z + .1, .9, 1.6, .7, { color: 0xffffff, glow: 1.8, under: true });
      const bx = mirror > 0 ? x + 2 : x + bw - 24; k.box(bx, 18, z, 22, .9, 7.5, { color: 0xdcd8cc, rough: .7, under: true }); k.box(bx, 18.9, z + 6.9, 22, 5.5, .6, { ...s, color: fam ? 0xc9b699 : color }); for (const q of [bx, bx + 21.4]) k.box(q, 18.9, z, .6, 5.5, 6.9, s); k.bar([bx, 25.1, z + 7.2], [bx + 22, 25.1, z + 7.2], .4, metal(ALU));
      condenser(k, x - 1.5, 0, z - 12, -90); condenser(k, x + bw + 1.5, 0, z - bd + 9, 90); for (const q of [x + .6, x + bw - .6]) k.bar([q, 0, z + .4], [q, H, z + .4], .5, { color: 0xd4d0c5, rough: .6 });
      if (solar) { const m = 15 / (bd / 2); k.decal("solar", [x + bw * .3, H + 4 * m + 1.9, z - 4], [bw * .42, 0, 0], [0, 10 * m, -10], 0); }
    },
  };
}
function oldHouse(k, r, w, d, color, roof) {
  const bw = w - 18, bd = d - 32, x = -bw / 2, z = -18, plaster = { color, rough: .85, grime: .8 }, wood = { color: 0x5b4331, pattern: P.wood, rough: .8, grime: .6 }, tile = { color: roof, pattern: P.kawara, rough: .6, grime: .5 };
  const slide = (a, b) => ({ x: a, y: 1.4, w: b, h: 12.2, seed: r(), mull: 4, trans: .35, frame: 0x4f3a29, sill: false, depth: 1 });
  k.walls(x, 0, z, bw, 17, bd, wood, { front: [slide(3, bw * .48 - 4), { ...slide(bw * .5 + 2, 14), glass: G.frosted }, { x: bw - 12, y: 6, w: 8, h: 6.5, seed: r(), mull: 2, frame: 0x4f3a29 }], left: [slide(6, 16)], right: [{ x: 9, y: 6, w: 9, h: 6, seed: r(), mull: 3, frame: 0x4f3a29 }], back: [{ x: 8, y: 7, w: 9, h: 5, glass: G.frosted, seed: r() }] });
  k.hip(x, 16.4, z, bw, bd, 8, tile, { over: 5, trim: 0x6d543c });
  const ux = x + 7, uw = bw - 14, uz = z - 5, ud = bd - 10;
  k.walls(ux, 16, uz, uw, 21, ud, plaster, { front: [{ x: 4, y: 9, w: uw - 8, h: 7.5, seed: r(), mull: 6, trans: .4, frame: 0x4f3a29 }], back: [{ x: 5, y: 9, w: 12, h: 7, seed: r(), mull: 2, frame: 0x4f3a29 }], left: [{ x: 6, y: 9, w: 10, h: 7, seed: r(), mull: 2, frame: 0x4f3a29 }], right: [{ x: 6, y: 9, w: 10, h: 7, seed: r(), mull: 2, frame: 0x4f3a29 }] });
  for (let i = 0; i <= 5; i++) k.box(ux + i * (uw - .8) / 5, 24, uz - .1, .8, 13, .35, { ...wood, pattern: P.plain });
  k.gable(ux, 37, uz, uw, ud, 13, tile, { over: 5, wallStyle: plaster, trim: 0x6d543c });
  k.railing([ux + 3, 24.4, uz + 2], [ux + uw - 3, 24.4, uz + 2], 3.6, { color: 0x5b4331, rough: .8 }, { gap: 5 }); condenser(k, x + bw + 1.5, 0, z - 14, 90);
}

export function apartment({ item = "23-402A", color = 0xa9bac4, roof = 0x4f6478, w = 120, d = 70 }) {
  return {
    w, d, h: 55, item,
    build(k, r) {
      plate(k, w, d, 10, { color: 0x9a958a, pattern: P.gravel, rough: 1, grime: .6 }, CONC, .3);
      const bw = w - 24, bd = 36, x = -bw / 2 - 6, z = -18, n = 4, u = bw / n, s = { color, pattern: P.siding, rough: .6, grime: .6 }, F = [], B = [];
      for (let f = 0; f < 2; f++) for (let i = 0; i < n; i++) {
        F.push({ x: i * u + 3, y: f * 19 + .8, w: 6, h: 12.8, fill: "panel", panel: { color: 0x7a5a42, rough: .5 } }, { x: i * u + 12, y: f * 19 + 6, w: 8, h: 6.5, seed: r(), glass: G.frosted, mull: 2 });
        B.push({ x: i * u + 4, y: f * 19 + 1.2, w: 15, h: 12.5, seed: r(), mull: 2, sill: false });
      }
      k.walls(x, 0, z, bw, 38, bd, s, { front: F, back: B, left: [{ x: 14, y: 26, w: 7, h: 6, seed: r() }], right: [{ x: 14, y: 26, w: 7, h: 6, seed: r() }] });
      k.gable(x, 38, z + 4, bw, bd + 4, 11, { color: roof, pattern: P.slate, rough: .6, grime: .6 }, { over: 4, wallStyle: s });
      k.box(x, 18, z, bw + 9, .9, 8, { color: 0xc6c3b8, rough: .7, grime: .7, under: true, glow: .2 }); k.railing([x, 18.9, z + 7.6], [x + bw + 1, 18.9, z + 7.6], 6.5, metal(0x8f9a9e), { gap: 8, bars: 1.3 });
      for (let i = 0; i <= n; i++) k.box(x + i * (bw - .9) / n, 0, z + 7, .9, 37, .9, metal(0xcfd2cf)); for (let i = 0; i < n; i++) for (const f of [0, 1]) k.box(x + i * u + 9.6, f * 19 + 12, z + .1, 1, 1.4, .8, { color: 0xffffff, glow: 1.7, under: true });
      k.push(x + bw + 9, 0, z + 4, 90); k.stairs(-4 + 0, 0, -5, 0.01 + 26, 18.9, 7, metal(0x8a9598), 15); for (const q of [-5, 2]) k.railing([-4, 0, q], [22, 18.9, q], 6.5, metal(0x8f9a9e), { gap: 5 }); k.pop();
      for (let i = 0; i < n; i++) { condenser(k, x + i * u + 21, 0, z - bd - 1.6, 180); k.box(x + i * u + 2, 18, z - bd - 5, u - 4, .8, 5, { color: 0xc6c3b8, rough: .7, under: true }); k.railing([x + i * u + 2, 18.8, z - bd - 4.8], [x + (i + 1) * u - 2, 18.8, z - bd - 4.8], 6, metal(0x8f9a9e), { gap: 7, bars: 1.6 }); }
      k.box(-w / 2 + 1, 0, -d + 1, w - 2, 6, .8, { color: 0xb2aea2, pattern: P.concrete, rough: .9, grime: .9 });
      k.box(w / 2 - 8, 0, -7, 5, 5.5, 4, { color: 0x5f7f6d, rough: .5 });
    },
  };
}

export function koban() {
  return { w: 38, d: 34, h: 34, item: null, build(k, r) {
    plate(k, 38, 34, 7); const s = { color: 0xd8cfbe, pattern: P.tile, rough: .45, grime: .4 };
    k.walls(-15, 0, -7, 30, 25, 23, s, { front: [{ x: 9, y: .3, w: 12, h: 15, glass: G.station, seed: .3, mull: 2, trans: .8, sill: false }, { x: 23, y: 5, w: 5, h: 10, glass: G.station, seed: .3 }, { x: 2.5, y: 5, w: 5, h: 10, glass: G.station, seed: .3 }], right: [{ x: 8, y: 5, w: 8, h: 9, glass: G.station, seed: .6, mull: 2 }] });
    k.box(-16.5, 17.4, -7, 33, 5.6, 3.5, { color: 0xe9e6dc, rough: .5, under: true }); k.decal("koban", [-12, 18.3, -3.4], [24, 0, 0], [0, 4.6, 0], 1); k.tube(0, 24.5, -4.6, 1.2, 2, { color: 0xc61f1a, rough: .2, glow: 2 }, 10);
    k.flatRoof(-15, 25.5, -7, 30, 23, { parapet: 1.6 }); for (const q of [-15, 13]) k.box(q, 0, -4.8, .8, 17.4, .8, metal(0x8c9294));
  } };
}
export function postOffice() {
  const w = 82, d = 66;
  return { w, d, h: 36, item: "23-454", build(k, r) {
    plate(k, w, d, 12); const bw = 74, bd = 48, z = -12, H = 25, s = { color: 0xdcd5c4, pattern: P.tile, rough: .5, grime: .5 };
    k.walls(-37, 0, z, bw, H, bd, s, { front: [{ x: 5, y: 4, w: 22, h: 11.5, glass: G.office, seed: .08, mull: 3 }, { x: 31, y: .3, w: 13, h: 15, glass: G.station, seed: .3, mull: 2, trans: .8, sill: false }, { x: 49, y: 4, w: 20, h: 11.5, glass: G.office, seed: .09, mull: 3 }], left: row(bd, 2, 14, 6, 9, () => ({ glass: G.office, seed: .08, mull: 2 }), 7), right: row(bd, 2, 14, 6, 9, () => ({ glass: G.office, seed: .1, mull: 2 }), 7), back: [{ x: 9, y: .3, w: 16, h: 15, fill: "panel", panel: { color: 0xa9afac, pattern: P.grille, rough: .5 } }, { x: 50, y: 7, w: 10, h: 7, glass: G.frosted, seed: .4, mull: 2 }] });
    k.signBox("post", -19, 18, z + .1, 38, 5.1, .7, 1); k.box(-8, 16.2, z, 16, .8, 6, { color: 0x9aa09e, rough: .4, under: true }); for (const q of [-7.4, 6.6]) k.box(q, 0, z + 5, .8, 16.2, .8, metal(0x8c9294));
    k.tube(-16, 0, -5, 1.9, 8.6, { color: 0xb8221a, rough: .3, grime: .2 }, 12); k.tube(-16, 8.6, -5, 2.2, .8, { color: 0xb8221a, rough: .3, grime: .2 }, 12);
    const y = k.flatRoof(-37, H + .5, z, bw, bd, { parapet: 2 }); for (let i = 0; i < 4; i++) condenser(k, -24 + i * 9, y, z - 30, 180, 1.3);
  } };
}
export function parking({ w = 78, d = 70 } = {}) {
  return { w, d, h: 30, item: null, build(k, r) {
    plate(k, w, d, 6, { color: 0x626465, pattern: P.asphalt, rough: .95, grime: .5, glow: .12 }, { color: 0x626465, pattern: P.asphalt, rough: .95, grime: .5 }, .2);
    k.decal("parkingBays", [-w / 2 + 3, .16, -d + 48], [w - 14, 0, 0], [0, 0, -44]); wheelStops(k, -w / 2 + 3, w / 2 - 11, -d + 6, 5);
    k.railing([-w / 2 + .6, 0, -d + .8], [w / 2 - .6, 0, -d + .8], 8, metal(0xb9bfbd), { gap: 8, bars: 1.4 }); for (const q of [-w / 2 + .6, w / 2 - .6]) k.railing([q, 0, -d + .8], [q, 0, -8], 8, metal(0xb9bfbd), { gap: 8, bars: 1.4 });
    k.box(w / 2 - 8, 0, -9, 1, 28, 1, metal(0xb9bfbd)); k.signBox("parking", w / 2 - 12.2, 15, -8, 9, 13.4, .8, 1.1, 0xb9bcb8); k.box(w / 2 - 9, 0, -16, 4, 10, 3, { color: 0xe3b81f, rough: .4, glow: .4 });
    k.box(-w / 2 + 5, 0, -7, .8, 26, .8, metal(0x9aa0a0)); k.box(-w / 2 + 3.6, 26, -8.4, 3.6, .8, 4.4, { color: 0xffffff, glow: 1.8, under: true });
  } };
}
export function bikes({ w = 90, d = 30 } = {}) {
  return { w, d, h: 20, item: null, build(k, r) {
    plate(k, w, d, 4, { ...CONC, glow: .4 });
    for (let q = -w / 2 + 3; q < w / 2; q += 16.6) { k.box(q, 0, -d + 4, .8, 14, .8, metal(0x86908f)); k.bar([q + .4, 14, -d + 4], [q + .4, 16, -5], .8, metal(0x86908f)); }
    k.poly([[-w / 2, 15.6, -4], [w / 2, 15.6, -4], [w / 2, 13.6, -d + 2], [-w / 2, 13.6, -d + 2]], { color: 0xa9b6b6, pattern: P.rib, rough: .4, grime: .7 }); k.poly([[-w / 2, 13.2, -d + 2], [w / 2, 13.2, -d + 2], [w / 2, 15.2, -4], [-w / 2, 15.2, -4]], { color: 0xc8cdcb, rough: .6, glow: .5 }); k.signBox("bikes", -14, 13.8, -4, 28, 3.6, .6, 1);
    for (let q = -w / 2 + 4; q < w / 2 - 3; q += 2.9) if (r.chance(.82)) { const c = metal(r.pick([0x2c3034, 0x8d9396, 0x7b2a25, 0x2d4f73, 0xc9c6bb])), zz = -d + 8 + r.range(0, 1.2); for (const a of [0, 7.2]) { k.push(q, 0, zz + a, 90); for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4, t1 = t + Math.PI / 4; k.bar([Math.cos(t) * 2.1, 2.2 + Math.sin(t) * 2.1, 0], [Math.cos(t1) * 2.1, 2.2 + Math.sin(t1) * 2.1, 0], .22, metal(0x2b2c2d)); } k.pop(); } k.bar([q, 2.2, zz], [q, 5, zz + 2], .3, c); k.bar([q, 4.6, zz + 1.8], [q, 5.2, zz + 5.8], .35, c); k.bar([q, 2.2, zz + 7.2], [q, 6.6, zz + 5.6], .3, c); k.bar([q - 1.5, 6.6, zz + 5.5], [q + 1.5, 6.6, zz + 5.5], .28, c); k.box(q - .4, 5.6, zz + 1, .9, .5, 1.8, metal(0x24201e)); if (r.chance(.6)) k.box(q - 1.1, 4.8, zz + 6.6, 2.2, 1.8, 2, { color: 0x9b9d99, pattern: P.grille, rough: .5 }); }
  } };
}

// Signal tower and crew office (23-315), plus a corrugated workshop for the yard side.
export function signalTower() {
  return { w: 61.5, d: 40, h: 58, item: "23-315", build(k, r) {
    plate(k, 61.5, 40, 5); const s = { color: 0xd3cab6, rough: .75, grime: .8 }, x = -20;
    k.walls(x, 0, -6, 40, 24, 28, s, { front: [{ x: 4, y: .4, w: 6, h: 13, fill: "panel", panel: { color: 0x53665f } }, ...[15, 27].map(q => ({ x: q, y: 7, w: 9, h: 8, glass: G.office, seed: .4, mull: 2 }))], right: [{ x: 9, y: 7, w: 9, h: 8, glass: G.office, seed: .44, mull: 2 }], back: [{ x: 14, y: 8, w: 10, h: 7, glass: G.frosted, seed: .2 }] });
    k.box(x - 1.5, 23.4, -35.5, 43, 1.4, 31, { color: 0xb5ad9b, rough: .8, grime: .7, under: true });
    const win = (W, n) => row(W, n, .7, 5, 10.5, i => ({ glass: G.station, seed: .5 + i * .02, mull: 2, trans: .7, frame: 0x6f7d78 }), 1.6); k.walls(x + 1, 24.8, -7, 38, 19, 26, s, { front: win(38, 4), left: win(26, 3), right: win(26, 3), back: [{ x: 15, y: 7, w: 8, h: 7, glass: G.station, seed: .5 }] });
    k.hip(x + 1, 43.8, -7, 38, 26, 8, { color: 0x5d625e, pattern: P.slate, rough: .6, grime: .7 }, { over: 4 }); k.push(x + 50, 0, -10, 180); k.stairs(0, 0, 0, 10, 24, 7, metal(0x7d8886), 20); k.pop(); condenser(k, x + 20, 0, -36, 180); k.signBox("crew", x + 4, 19.4, -5.8, 30, 4, .5, .9);
  } };
}
export function crewOffice({ w = 150, d = 46 } = {}) {
  return { w, d, h: 56, item: "23-315", build(k, r) {
    plate(k, w, d, 5); const x = -w / 2 + 4, bw = w - 8, bd = d - 9, s = { color: 0xcfcdc2, rough: .7, grime: .8 }, n = 9, F = [], B = [];
    for (let f = 0; f < 2; f++) { const b = r(); F.push(...row(bw, n, 4, f * 20 + 6.5, 9, i => ({ glass: G.office, seed: (b + i * .004) % 1, mull: 2 }), 4)); B.push(...row(bw, n, 5, f * 20 + 7, 8, i => ({ glass: i % 4 ? G.office : G.frosted, seed: (b + i * .004) % 1, mull: 2 }), 5)); }
    F[4] = { x: F[4].x, y: .4, w: F[4].w, h: 15, glass: G.station, seed: .3, mull: 2, trans: .8, sill: false };
    k.walls(x, 0, -5, bw, 43, bd, s, { front: F, back: B, left: [{ x: 12, y: 27, w: 8, h: 8, glass: G.office, seed: .3, mull: 2 }], right: [{ x: 12, y: 27, w: 8, h: 8, glass: G.office, seed: .3, mull: 2 }] });
    k.box(x - .3, 19, -5.1, bw + .6, 1.6, 1, { color: 0x7f9aa3, rough: .6, under: true }); k.box(-9, 16.5, -5, 18, .9, 4.6, { color: 0x9aa0a0, rough: .5, under: true }); k.signBox("crew", -19, 36.8, -4.9, 38, 5, .5, .9);
    const y = k.flatRoof(x, 43, -5, bw, bd, { parapet: 2 }); rooftop(k, r, x, y, -5, bw, bd); condenser(k, x + 20, 0, -d + 1.6, 180);
  } };
}
export function workshop({ w = 187, d = 60 } = {}) {
  return { w, d, h: 62, item: "23-300", build(k, r) {
    plate(k, w, d, 4, CONC, CONC); const x = -w / 2 + 5, bw = w - 10, bd = d - 8, s = { color: 0xaebbb7, pattern: P.rib, rough: .5, grime: .9 }, H = 38, n = 6, u = bw / n, F = [], B = [];
    for (let i = 0; i < n; i++) { F.push(i % 3 === 1 ? { x: i * u + 4, y: .3, w: u - 8, h: 25, fill: "panel", depth: .8, panel: { color: 0x7c9299, pattern: P.grille, rough: .5, grime: .8 } } : { x: i * u + 5, y: 9, w: u - 10, h: 12, glass: G.station, seed: .2 + i * .05, mull: 4, trans: .5, frame: 0x7b8583 }); F.push({ x: i * u + 5, y: 29, w: u - 10, h: 5, glass: G.station, seed: .3, mull: 4, frame: 0x7b8583 }); B.push({ x: i * u + 5, y: 11, w: u - 10, h: 12, glass: G.station, seed: .25, mull: 4, trans: .5, frame: 0x7b8583 }); }
    k.walls(x, 0, -4, bw, H, bd, s, { front: F, back: B, left: [{ x: 14, y: .3, w: 22, h: 27, fill: "panel", panel: { color: 0x6f8790, pattern: P.rib } }] });
    k.box(x - .2, 0, -4 - bd - .2, bw + .4, 4.5, bd + .4, { color: 0xa5a299, pattern: P.concrete, rough: .9, grime: 1 }, "YZz");
    k.gable(x, H, -4, bw, bd, 11, { color: 0x8d9a98, pattern: P.rib, rough: .5, grime: 1 }, { over: 2.5, wallStyle: s, trim: 0xb9bebb });
    for (let i = 0; i < 4; i++) { const q = x + (i + .5) * bw / 4 - 6; k.box(q, H + 10.5, -4 - bd / 2 - 4, 12, 4.6, 8, { color: 0x7f8b89, pattern: P.grille, rough: .5, grime: .8 }); k.box(q - 1, H + 15, -4 - bd / 2 - 5, 14, .7, 10, { color: 0x8d9a98, rough: .5, under: true }); }
    for (let i = 0; i <= n; i++) k.bar([x + i * (bw - 1) / n + .5, 0, -3.6], [x + i * (bw - 1) / n + .5, H, -3.6], .6, { color: 0xb5bbb8, rough: .5 });
  } };
}

export const CATALOG = {
  fashion: () => block({ item: "23-437C", style: "fashion", w: 72, d: 66, floors: 7, color: 0xcdbb9d, pattern: P.tile, sign: "billboard0", fascia: 7, bays: 4, frame: BRONZE }),
  tenant: () => block({ item: "23-436C", style: "tenant", w: 46, d: 66, floors: 8, color: 0x9fa4a3, pattern: P.tile, blades: 5, fascia: 3, sign: "billboard1" }),
  tenant2: () => block({ item: "23-436C", style: "tenant", w: 38, d: 60, floors: 6, color: 0xc3b8a4, pattern: P.tile, blades: 4, fascia: 8 }),
  shopping: () => block({ item: "23-433A", style: "shopping", w: 60, d: 62, floors: 6, color: 0x6f8ca3, blades: 2, fascia: 9, frame: 0x8fa3b0 }),
  office: () => block({ item: "23-431A", style: "office", w: 70, d: 62, floors: 6, color: 0x8a5f4c, pattern: P.brick, fascia: 4 }),
  business: () => block({ item: "23-435A", style: "business", w: 40, d: 64, floors: 6, color: 0xd9d0b8, blades: 3, fascia: 5 }),
  business2: () => block({ item: "23-435A", style: "business", w: 36, d: 58, floors: 7, color: 0xb7bcae, blades: 4, fascia: 0 }),
  business3: () => block({ item: "23-435A", style: "business", w: 34, d: 56, floors: 5, color: 0xc4ab92, pattern: P.tile, blades: 3, fascia: 10 }),
  low: () => block({ item: "23-435A", style: "tenant", w: 36, d: 50, floors: 3, color: 0xd6d1c3, blades: 1, fascia: 2 }),
  low2: () => block({ item: "23-431A", style: "office", w: 44, d: 50, floors: 3, color: 0xa0806a, pattern: P.brick, blades: 1, fascia: 11 }),
  mansionA: () => mansion({ w: 152, floors: 10, color: 0xb98f6f }), mansionB: () => mansion({ w: 114, floors: 12, color: 0xcfc4ae }), mansionC: () => mansion({ w: 152, floors: 7, color: 0xa3a79f, rail: 0xc7d0cf }), mansionD: () => mansion({ w: 114, floors: 8, color: 0x9c8068 }),
  mansionS: () => mansion({ w: 114, floors: 5, color: 0xb98f6f }),
  shopsRed: () => shops({ item: "23-408A" }), shopsBlue: () => shops({ item: "23-408B", units: 4, first: 4, color: 0x2f5f92 }),
  shops2: () => shops({ item: "23-408A", units: 3, floors: 2, first: 8, color: 0x8b8f8c }), shops2b: () => shops({ item: "23-408B", units: 2, floors: 2, first: 3, color: 0x8b8f8c, u: 32 }),
  konbini, restaurant, koban, postOffice, parking, bikes, signalTower, crewOffice, workshop,
  aptBlue: () => apartment({}), aptNavy: () => apartment({ item: "23-402D", color: 0xe0dccf, roof: 0x2f3b50 }),
  beige: () => house({ item: "23-403A" }), beigeM: () => house({ item: "23-403A", mirror: -1, color: 0xe2dccb, roof: 0x6b4a3a }), charcoal: () => house({ item: "23-403D", color: 0x80807b, roof: 0x33363a, solar: true }),
  brown: () => house({ item: "23-404A", color: 0xb58e68, roof: 0x5a3f33, w: 80, mirror: -1 }), blueroof: () => house({ item: "23-404A", color: 0xdfdccf, roof: 0x3c5a74, w: 78 }),
  family: () => house({ item: "23-405A", kind: "family", color: 0xc9cac3, roof: 0x595c5e, w: 92, d: 78 }), familyDark: () => house({ item: "23-405D", kind: "family", color: 0x9c978d, roof: 0x3c3a3a, w: 88, d: 78, mirror: -1 }),
  old: () => house({ item: null, kind: "old", color: 0xe5dec9, roof: 0x4a5258, w: 84, d: 78 }), old2: () => house({ item: null, kind: "old", color: 0xc9a878, roof: 0x5b6064, w: 78, d: 76 }),
};
