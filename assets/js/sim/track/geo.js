import * as THREE from "three";
import { poseOnEdge } from "../core/network.js";

const RAD = Math.PI / 180;
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Small deterministic generator (mulberry32).
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 0x6d2b79f5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// A frame on the rail-head plane: origin, forward t, left l, up u (world space).
export function frameAt({ x, y, z = 0, h = 0, cant = 0 }) {
  const c = Math.cos(h * RAD), s = Math.sin(h * RAD), cc = Math.cos(cant * RAD), sc = Math.sin(cant * RAD);
  const t = v3(c, 0, -s), l = v3(-s * cc, -sc, -c * cc);
  return { p: v3(x, z, -y), t, l, u: t.clone().cross(l) };
}
export const at = (f, lat, up, along = 0) => f.p.clone().addScaledVector(f.l, lat).addScaledVector(f.u, up).addScaledVector(f.t, along);
export const edgeFrame = (edge, s) => frameAt(poseOnEdge(edge, s));
export const matrixOf = (f, lat = 0, up = 0, along = 0) => new THREE.Matrix4().makeBasis(f.t, f.u, f.l.clone().negate()).setPosition(at(f, lat, up, along));

export function pieceFrame(piece, t) {
  const poses = piece.edges.map(edge => poseOnEdge(edge, edge.length * t));
  const a = poses[0], b = piece.edges.length > 1 && piece.def.tracks > 1 ? poses[1] : a;
  return frameAt({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: piece.z, h: a.h });
}

// Vertex soup with flat or supplied normals; everything merges into few meshes.
export class Geo {
  constructor(extras = {}) { this.extras = extras; this.pos = []; this.nor = []; this.uv = []; this.col = []; this.idx = []; this.more = Object.fromEntries(Object.keys(extras).map(k => [k, []])); this.color = [1, 1, 1]; }
  vert(p, n, u = 0, v = 0, extra) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v); this.col.push(...this.color);
    for (const key in this.more) this.more[key].push(...(extra?.[key] ?? Array(this.extras[key]).fill(0)));
    return this.pos.length / 3 - 1;
  }
  // a-b-c-d round the face. Winding follows the normal, so mirrored parts stay solid.
  quad(a, b, c, d, n, uvs, extras) {
    const e1 = b.clone().sub(a), e2 = d.clone().sub(a), g = e1.cross(e2);
    if (g.lengthSq() < 1e-12) g.copy(c).sub(b).cross(d.clone().sub(c));
    const ns = Array.isArray(n) ? n : null;
    const flat = ns ? ns[0] : n ?? g.clone().normalize();
    const auto = [0, 0, a.distanceTo(b), 0, a.distanceTo(b), b.distanceTo(c), 0, b.distanceTo(c)];
    const q = uvs ?? auto;
    const k = [a, b, c, d].map((p, i) => this.vert(p, ns ? ns[i] : flat, q[i * 2], q[i * 2 + 1], extras?.[i]));
    if (g.dot(flat) >= 0) this.idx.push(k[0], k[1], k[2], k[0], k[2], k[3]);
    else this.idx.push(k[0], k[2], k[1], k[0], k[3], k[2]);
  }
  // Box on a frame: centre (along, up, lat), size (length, height, width).
  box(f, [along, up, lat], [len, high, wide], skip = "") {
    const P = (a, b, c) => at(f, lat + c * wide / 2, up + b * high / 2, along + a * len / 2);
    const neg = v => v.clone().negate();
    if (!skip.includes("t")) this.quad(P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1), f.u);
    if (!skip.includes("b")) this.quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), neg(f.u));
    this.quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), f.l);
    this.quad(P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1), neg(f.l));
    if (!skip.includes("e")) {
      this.quad(P(1, -1, -1), P(1, -1, 1), P(1, 1, 1), P(1, 1, -1), f.t);
      this.quad(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), neg(f.t));
    }
  }
  // Straight member between two points. `up` orients the section (high along it).
  beam(a, b, wide, high, up = v3(0, 1, 0), section = "box", plate = .35) {
    const t = b.clone().sub(a), len = t.length(); t.divideScalar(len);
    const l = up.clone().cross(t).normalize(), f = { p: a.clone().add(b).multiplyScalar(.5), t, l, u: t.clone().cross(l) };
    if (section === "box") return this.box(f, [0, 0, 0], [len, high, wide]);
    this.box(f, [0, high / 2 - plate / 2, 0], [len, plate, wide]);
    this.box(f, [0, -high / 2 + plate / 2, 0], [len, plate, wide]);
    this.box(f, [0, 0, 0], [len, high - 2 * plate, plate], "tbe");
  }
  tube(points, radii, sides = 8, cap = true) {
    let ref = v3(.31, .17, .93).normalize();
    const rings = points.map((p, i) => {
      const t = points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(i - 1, 0)]).normalize();
      const a = ref.clone().addScaledVector(t, -ref.dot(t)).normalize(), b = t.clone().cross(a); ref = a;
      const r = Array.isArray(radii) ? radii[i] : radii;
      return Array.from({ length: sides + 1 }, (_, k) => {
        const q = k / sides * Math.PI * 2, n = a.clone().multiplyScalar(Math.cos(q)).addScaledVector(b, Math.sin(q));
        return { n, p: p.clone().addScaledVector(n, r) };
      });
    });
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < sides; k++) {
      const A = rings[i - 1], B = rings[i];
      this.quad(A[k].p, B[k].p, B[k + 1].p, A[k + 1].p, [A[k].n, B[k].n, B[k + 1].n, A[k + 1].n]);
    }
    if (cap) for (const [ring, i, sign] of [[rings[0], 0, -1], [rings.at(-1), points.length - 1, 1]]) {
      const j = i ? i - 1 : 1, n = points[i].clone().sub(points[j]).normalize();
      for (let k = 1; k + 1 < sides; k += 2) this.quad(ring[0].p, ring[k].p, ring[k + 1].p, ring[Math.min(k + 2, sides)].p, n);
    }
  }
  get empty() { return !this.idx.length; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    for (const key in this.more) g.setAttribute(key, new THREE.Float32BufferAttribute(this.more[key], this.extras[key]));
    g.setIndex(this.idx);
    // Long-lived closures may still hold this builder, so let its arrays go.
    this.pos = this.nor = this.uv = this.col = this.idx = []; this.more = {};
    return g;
  }
}
export const rgb = hex => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
