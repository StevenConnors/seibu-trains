import * as THREE from "three";

export const RAD = Math.PI / 180;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export function random(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = a + 0x6d2b79f5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  next.range = (lo, hi) => lo + (hi - lo) * next();
  next.pick = list => list[Math.floor(next() * list.length)];
  return next;
}

const hash = (x, y, seed) => {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177) | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
};
// Value noise in 0..1; `period` makes it tile.
export function noise(x, y, seed = 0, period = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi;
  const wrap = n => period ? (n % period + period) % period : n;
  const x0 = wrap(xi), x1 = wrap(xi + 1), y0 = wrap(yi), y1 = wrap(yi + 1);
  const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return mix(mix(hash(x0, y0, seed), hash(x1, y0, seed), a), mix(hash(x0, y1, seed), hash(x1, y1, seed), a), b);
}
export function fbm(x, y, octaves = 4, seed = 0, period = 0) {
  let sum = 0, amp = .5, total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(x, y, seed + i * 17, period); total += amp;
    amp *= .5; x *= 2; y *= 2; period *= 2;
  }
  return sum / total;
}

export const rectDistance = (x, y, [x0, y0, x1, y1]) => {
  const dx = Math.max(x0 - x, x - x1), dy = Math.max(y0 - y, y - y1);
  return dx > 0 && dy > 0 ? Math.sqrt(dx * dx + dy * dy) : Math.max(dx, dy);
};
export function segmentDistance(x, y, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1));
  const ex = x - a[0] - dx * t, ey = y - a[1] - dy * t;
  return Math.sqrt(ex * ex + ey * ey);
}
export const polylineDistance = (x, y, points) => {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) best = Math.min(best, segmentDistance(x, y, points[i - 1], points[i]));
  return best;
};

// Remembers the last point asked for: callers query several shapes at the same spot.
export function recall(measure) {
  let lastX = NaN, lastY = NaN, result;
  return (x, y) => {
    if (x !== lastX || y !== lastY) { result = measure(x, y); lastX = x; lastY = y; }
    return result;
  };
}

// Distance to the nearest stamped point, sampled bilinearly from a coarse grid.
export class DistanceField {
  constructor(width, depth, reach, cell = 4) {
    Object.assign(this, { reach, cell, x0: -width / 2 - reach, y0: -depth / 2 - reach });
    this.nx = Math.ceil((width + 2 * reach) / cell) + 2; this.ny = Math.ceil((depth + 2 * reach) / cell) + 2;
    this.data = new Float32Array(this.nx * this.ny).fill(reach);
  }
  stamp(x, y) {
    const { cell, reach, nx, ny, data } = this, n = Math.ceil(reach / cell);
    const ci = Math.round((x - this.x0) / cell), cj = Math.round((y - this.y0) / cell);
    for (let j = Math.max(0, cj - n); j <= Math.min(ny - 1, cj + n); j++) for (let i = Math.max(0, ci - n); i <= Math.min(nx - 1, ci + n); i++) {
      const dx = this.x0 + i * cell - x, dy = this.y0 + j * cell - y, d = Math.sqrt(dx * dx + dy * dy), k = j * nx + i;
      if (d < data[k]) data[k] = d;
    }
  }
  at(x, y) {
    const u = clamp((x - this.x0) / this.cell, 0, this.nx - 1.001), v = clamp((y - this.y0) / this.cell, 0, this.ny - 1.001);
    const i = Math.floor(u), j = Math.floor(v), k = j * this.nx + i, d = this.data;
    return mix(mix(d[k], d[k + 1], u - i), mix(d[k + this.nx], d[k + this.nx + 1], u - i), v - j);
  }
}

// A mesh drawn only into shadow maps: the cheap stand-in for detailed casters.
export function shadowOnly(geometry, material, matrices) {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, matrices.length)); matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
  mesh.castShadow = true; mesh.frustumCulled = false; mesh.count = 0; mesh.userData.shadowCount = matrices.length;
  mesh.onBeforeShadow = () => { mesh.count = matrices.length; }; mesh.onAfterShadow = () => { mesh.count = 0; };
  return mesh;
}

// Merged geometry for every hard-surface prop. Local frame: +x forward, +y up, +z right.
// `surface` is [roughness, metalness, lamp channel].
export const LAMP = { none: 0, street: 1, crossingA: 2, crossingB: 3, head: 4, tail: 5, glow: 6, amber: 7 };
export const MATTE = [.82, 0, 0], PAINT = [.35, 0, 0], GLOSS = [.16, 0, 0], GLASS = [.06, 0, 0], METAL = [.42, .85, 0], RUBBER = [.95, 0, 0];
const colour = new THREE.Color(), vector = new THREE.Vector3();
export class Kit {
  constructor() { this.p = []; this.uv = []; this.c = []; this.m = []; this.matrix = new THREE.Matrix4(); this.stack = []; }
  // Plan pose: x, y on the board, height, heading in degrees.
  at(x, y, height = 0, heading = 0, scale = 1) {
    this.matrix.makeRotationY(heading * RAD).scale(vector.set(scale, scale, scale)).setPosition(x, height, -y);
    return this;
  }
  within(transform, draw) {
    const saved = this.matrix.clone(); this.matrix.multiply(transform); draw(); this.matrix.copy(saved); return this;
  }
  tri(a, b, c, tint, surface = MATTE, uv) {
    colour.set(tint);
    [a, b, c].forEach((v, i) => {
      vector.set(...v).applyMatrix4(this.matrix); this.p.push(vector.x, vector.y, vector.z);
      this.c.push(colour.r, colour.g, colour.b); this.m.push(...surface);
      if (uv) this.uv.push(...uv[i]); else this.uv.push(.01, .99);
    });
  }
  // Counter-clockwise when seen from the front. `cell` is [u0, v0, u1, v1].
  quad(a, b, c, d, tint, surface, cell) {
    const uv = cell && [[cell[0], cell[1]], [cell[2], cell[1]], [cell[2], cell[3]], [cell[0], cell[3]]];
    this.tri(a, b, c, tint, surface, uv && [uv[0], uv[1], uv[2]]);
    this.tri(a, c, d, tint, surface, uv && [uv[0], uv[2], uv[3]]);
  }
  box(x, y, z, lx, ly, lz, tint, surface, taper = 1) {
    const a = lx / 2, b = lz / 2, h = ly / 2, t = taper;
    const v = (i, j, k) => [x + i * a * (j > 0 ? t : 1), y + j * h, z + k * b * (j > 0 ? t : 1)];
    const q = (...s) => this.quad(...s.map(n => v(...n)), tint, surface);
    q([-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]); q([1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]);
    q([1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]); q([-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]);
    q([-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]);
    return this;
  }
  tube(a, b, r0, r1, tint, surface, sides = 6, cap = false) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), dir = B.clone().sub(A).normalize();
    const u = Math.abs(dir.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    u.cross(dir).normalize(); const w = dir.clone().cross(u);
    const ring = (o, r, i) => { const t = i / sides * Math.PI * 2; return o.clone().addScaledVector(u, Math.cos(t) * r).addScaledVector(w, Math.sin(t) * r).toArray(); };
    for (let i = 0; i < sides; i++) {
      this.quad(ring(A, r0, i), ring(A, r0, i + 1), ring(B, r1, i + 1), ring(B, r1, i), tint, surface);
      if (cap) this.tri(ring(B, r1, i), ring(B, r1, i + 1), b, tint, surface);
    }
    return this;
  }
  ball(x, y, z, rx, ry, rz, tint, surface, rows = 4, cols = 6, from = 0) {
    const v = (i, j) => { const a = mix(from, 1, i / rows) * Math.PI - Math.PI / 2, t = j / cols * Math.PI * 2; return [x + Math.cos(a) * Math.cos(t) * rx, y + Math.sin(a) * ry, z - Math.cos(a) * Math.sin(t) * rz]; };
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) this.quad(v(i, j), v(i, j + 1), v(i + 1, j + 1), v(i + 1, j), tint, surface);
    return this;
  }
  // Flat-coloured polygon facing up.
  decal(points, height, tint, surface, cell) {
    const [a, b, c, d] = points.map(([x, z]) => [x, height, z]);
    this.quad(a, b, c, d, tint, surface, cell); return this;
  }
  // Strips across the board, so off-screen props are culled.
  split(width, count) {
    const parts = Array.from({ length: count }, () => new Kit());
    for (let i = 0; i < this.p.length; i += 9) {
      const part = parts[Math.floor(clamp((this.p[i] + width / 2) / width, 0, .9999) * count)], t = i / 9;
      for (let k = 0; k < 9; k++) { part.p.push(this.p[i + k]); part.c.push(this.c[i + k]); part.m.push(this.m[i + k]); }
      for (let k = 0; k < 6; k++) part.uv.push(this.uv[t * 6 + k]);
    }
    return parts;
  }
  get triangles() { return this.p.length / 9; }
  // Averages normals across faces meeting at less than the crease angle.
  build(crease = 42) {
    const count = this.p.length / 3, faces = new Float32Array(this.p.length), normals = new Float32Array(this.p.length);
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), groups = new Map();
    for (let i = 0; i < count; i += 3) {
      A.fromArray(this.p, i * 3); B.fromArray(this.p, i * 3 + 3); C.fromArray(this.p, i * 3 + 6);
      B.sub(A).cross(C.sub(A));
      const area = B.length() || 1; B.divideScalar(area);
      for (let k = 0; k < 3; k++) {
        B.toArray(faces, (i + k) * 3);
        const key = [0, 1, 2].map(n => Math.round(this.p[(i + k) * 3 + n] * 200)).join();
        groups.has(key) ? groups.get(key).push(i + k) : groups.set(key, [i + k]);
      }
    }
    const limit = Math.cos(crease * RAD);
    for (const list of groups.values()) for (const i of list) {
      A.fromArray(faces, i * 3); C.set(0, 0, 0);
      for (const j of list) { B.fromArray(faces, j * 3); if (A.dot(B) > limit) C.add(B); }
      C.normalize().toArray(normals, i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    geometry.setAttribute("surface", new THREE.Float32BufferAttribute(this.m, 3));
    return geometry;
  }
}
