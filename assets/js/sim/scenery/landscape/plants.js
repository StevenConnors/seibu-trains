import * as THREE from "three";
import { GROUND } from "../sites.js";
import { LEAF, leafCell } from "./textures.js";
import { clamp, fbm, mix, noise, random, rectDistance, smooth } from "./util.js";

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Foliage cards and bark tubes that share one atlas material.
class Plant {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.index = []; }
  card(centre, u, v, cell, normal, shade, tint = [1, 1, 1]) {
    const base = this.p.length / 3, q = leafCell(cell);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      this.p.push(centre.x + u.x * a + v.x * b, centre.y + u.y * a + v.y * b, centre.z + u.z * a + v.z * b);
      this.n.push(normal.x, normal.y, normal.z); this.uv.push(a < 0 ? q[0] : q[2], b < 0 ? q[1] : q[3]); this.c.push(shade * tint[0], shade * tint[1], shade * tint[2]);
    }
    this.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  // A card that faces roughly along `out`.
  facing(centre, out, size, cell, rng, shade, normal, tint) {
    const u = V(rng() - .5, rng() - .5, rng() - .5).cross(out).normalize(), v = out.clone().normalize().cross(u).normalize();
    this.card(centre, u.multiplyScalar(size), v.multiplyScalar(size * rng.range(.8, 1)), cell, normal, shade, tint);
  }
  limb(a, b, r0, r1, sides = 5, tint = [.5, .4, .32]) {
    const dir = b.clone().sub(a).normalize(), u = (Math.abs(dir.y) > .9 ? V(1) : V(0, 1)).cross(dir).normalize(), w = dir.clone().cross(u), base = this.p.length / 3, q = leafCell(LEAF.bark);
    for (let i = 0; i <= sides; i++) for (const [o, r, t] of [[a, r0, 0], [b, r1, 1]]) {
      const k = i / sides * Math.PI * 2, n = u.clone().multiplyScalar(Math.cos(k)).addScaledVector(w, Math.sin(k)), p = o.clone().addScaledVector(n, r);
      this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.uv.push(mix(q[0], q[2], i / sides), mix(q[1], q[3], t)); this.c.push(-tint[0], tint[1], tint[2]);
    }
    for (let i = 0; i < sides; i++) { const k = base + i * 2; this.index.push(k, k + 2, k + 1, k + 2, k + 3, k + 1); }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute("tone", new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.index); return g;
  }
}

// Each species returns geometry at real size (mm). `fine` is the near level of detail.
const SPECIES = {
  broad(rng, fine, o = {}) {
    const { height = 64, spread = 25, base = .3, lobes = 11, cell = LEAF.broad, squash = .8 } = o, g = new Plant(), crown = V(0, height * (base + 1) / 2, 0), rise = height * (1 - base) / 2;
    const fork = V(rng.range(-1, 1), height * (base + .02), rng.range(-1, 1));
    g.limb(V(0, -2, 0), V(0, 1.5, 0), spread * .1, spread * .066, fine ? 7 : 4); g.limb(V(0, 1.5, 0), fork, spread * .066, spread * .05, fine ? 7 : 4);
    for (let i = 0; i < lobes; i++) {
      const a = i * 2.4 + rng() * .7, t = (i + .5) / lobes, e = mix(-.62, 1, t), k = Math.sqrt(Math.max(0, 1 - e * e * .85)) * rng.range(.5, .68);
      const c = V(Math.cos(a) * k * spread, crown.y + e * rise * .68, Math.sin(a) * k * spread), r = spread * rng.range(.38, .52) * (1 - .25 * t);
      if (fine || i % 3 === 0) { const m = fork.clone().lerp(c, .55).add(V(0, -2, 0)); g.limb(fork, m, spread * .034, spread * .02, fine ? 4 : 3); g.limb(m, c, spread * .02, spread * .007, 3); }
      const cards = fine ? 17 : 6;
      for (let j = 0; j < cards; j++) {
        const y = 1 - 2 * (j + .5) / cards, q = Math.sqrt(1 - y * y), b = j * 2.4 + i, out = V(Math.cos(b) * q, y * squash, Math.sin(b) * q);
        const at = c.clone().addScaledVector(out, r * rng.range(.5, .8)), fromCrown = at.clone().sub(crown).multiply(V(1 / spread, 1 / rise, 1 / spread)), depth = clamp(fromCrown.length());
        const n = fromCrown.normalize().multiplyScalar(.75).addScaledVector(out, .6).add(V(0, .32, 0)).normalize();
        out.add(V(rng.range(-.5, .5), rng.range(-.5, .5), rng.range(-.5, .5)));
        g.facing(at, out, r * (fine ? .68 : 1.02), cell, rng, mix(.34, 1, depth * .75 + .25 * clamp(y * .5 + .5)) * mix(.72, 1.05, clamp((at.y - height * base) / (height * (1 - base)))), n);
      }
    }
    return g;
  },
  cedar(rng, fine) {
    const g = new Plant(), H = 94, tiers = fine ? 20 : 10, R = 15;
    g.limb(V(0, -2, 0), V(0, H * .5, 0), 2, 1.3, fine ? 6 : 4, [.52, .33, .24]); g.limb(V(0, H * .5, 0), V(0, H * .96, 0), 1.3, .3, 4, [.52, .33, .24]);
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1), y = mix(H * .2, H * .97, t), r = R * (1 - t ** 1.5 * .9) * rng.range(.8, 1.1) * smooth(-.25, .2, t), n = fine ? Math.round(mix(8, 4, t)) : 4;
      for (let j = 0; j < n; j++) {
        const a = j / n * 6.283 + i * 1.9 + rng.range(-.3, .3), out = V(Math.cos(a), rng.range(-.42, -.05) + t * .5, Math.sin(a)).normalize(), side = V(-Math.sin(a), rng.range(-.7, .7), Math.cos(a)).normalize(), l = r * (fine ? .62 : .72);
        g.card(V(0, y, 0).addScaledVector(out, l), out.clone().multiplyScalar(l), side.multiplyScalar(l * (fine ? .85 : 1.1)), LEAF.cedar, V(out.x, .42, out.z).normalize(), mix(.55, 1.05, t) * rng.range(.84, 1.1));
      }
    }
    for (let j = 0; j < 2; j++) g.card(V(0, H * .97, 0), V(0, 7, 0), V(Math.cos(j * 1.57) * 2.6, 0, Math.sin(j * 1.57) * 2.6), LEAF.cedar, V(0, 1, 0), 1);
    return g;
  },
  pine(rng, fine) {
    const g = new Plant(); let p = V(0, -2, 0), lean = V(rng.range(-.2, .2), 1, rng.range(-.2, .2));
    for (let i = 0; i < 6; i++) {
      const q = p.clone().addScaledVector(lean, 9.5); g.limb(p, q, 2.1 - i * .3, 1.8 - i * .3, fine ? 6 : 4, [.48, .34, .28]); p = q; lean = V(rng.range(-.35, .35), 1, rng.range(-.35, .35));
      if (i < 1) continue;
      for (let b = 0; b < (i > 4 ? 2 : 3); b++) {
        const a = b * 2.1 + i * 1.3, l = mix(19, 6, i / 6) * rng.range(.8, 1.15), e = p.clone().add(V(Math.cos(a) * l, rng.range(0, 3), Math.sin(a) * l)); g.limb(p, e, .8, .3, 3, [.48, .34, .28]);
        for (let k = 0; k < (fine ? 9 : 4); k++) { const o = V(rng.range(-1, 1), rng.range(-.15, .5), rng.range(-1, 1)), at = e.clone().addScaledVector(o, 5.4); g.facing(at, V(o.x * .5, 1, o.z * .5), fine ? 4.6 : 6.6, LEAF.pine, rng, mix(.6, 1.05, o.y + .4), V(o.x, 1, o.z).normalize()); }
      }
    }
    return g;
  },
  bamboo(rng, fine) {
    const g = new Plant();
    for (let i = 0; i < (fine ? 7 : 4); i++) {
      const a = i * 2.4, r = 2 + i * 1.2, lean = V(Math.cos(a) * .2 + rng.range(-.1, .1), 1, Math.sin(a) * .2 + rng.range(-.1, .1)); let p = V(Math.cos(a) * r, -1, Math.sin(a) * r);
      for (let s = 0; s < 4; s++) {
        const q = p.clone().addScaledVector(lean, 17); g.limb(p, q, .5 - s * .1, .4 - s * .1, 3, [.5, .58, .28]); lean.x *= 1.5; lean.z *= 1.5; p = q;
        if (s) for (let k = 0; k < (fine ? 5 : 3); k++) { const o = V(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)); g.facing(p.clone().add(V(o.x * 5, o.y * 8, o.z * 5)), o, fine ? 6.2 : 8, LEAF.bamboo, rng, mix(.6, 1.05, s / 3), V(o.x, .8, o.z).normalize()); }
      }
    }
    return g;
  },
  shrub(rng, fine) {
    const g = new Plant(), n = fine ? 15 : 7;
    for (let i = 0; i < n; i++) {
      const y = 1 - (i + .5) / n, q = Math.sqrt(1 - y * y), a = i * 2.4, o = V(Math.cos(a) * q, y, Math.sin(a) * q), k = rng.range(.55, .8);
      g.facing(V(o.x * 5 * k, o.y * 4.4 * k + .4, o.z * 5 * k), V(o.x + rng.range(-.4, .4), o.y + .2, o.z + rng.range(-.4, .4)), fine ? 2.9 : 4, LEAF.broad, rng, mix(.5, 1, y), V(o.x, o.y + .5, o.z).normalize());
    }
    return g;
  },
};
SPECIES.round = (rng, fine) => SPECIES.broad(rng, fine, { height: 52, spread: 23, base: .24, lobes: 10 });
SPECIES.keyaki = (rng, fine) => SPECIES.broad(rng, fine, { height: 82, spread: 29, base: .34, lobes: 13 });
SPECIES.maple = (rng, fine) => SPECIES.broad(rng, fine, { height: 44, spread: 22, base: .27, lobes: 9, cell: LEAF.open, squash: .55 });

const GREENS = {
  round: [[.34, .43, .15], [.4, .46, .19], [.3, .4, .16], [.45, .46, .2], [.37, .39, .14]],
  keyaki: [[.36, .44, .17], [.43, .46, .2], [.33, .41, .18], [.5, .43, .17]],
  cedar: [[.2, .29, .15], [.24, .32, .16], [.19, .27, .17], [.27, .3, .13]],
  pine: [[.24, .33, .17], [.27, .35, .17]],
  bamboo: [[.5, .58, .26], [.56, .6, .27]],
  maple: [[.72, .17, .07], [.8, .3, .08], [.66, .12, .08], [.82, .46, .1]],
  ginkgo: [[.86, .65, .13], [.8, .66, .18]],
  shrub: [[.33, .41, .15], [.42, .46, .18], [.26, .34, .13], [.5, .47, .22], [.36, .36, .14]],
  tea: [[.25, .4, .13], [.29, .43, .15]],
  azalea: [[.35, .4, .16], [.5, .3, .22]],
};

export function plantTrees(plan, rng) {
  const trees = [], cells = new Map(), key = (x, y) => `${Math.floor(x / 40)},${Math.floor(y / 40)}`;
  const crowded = (x, y, r, overlap) => { const i = Math.floor(x / 40), j = Math.floor(y / 40); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const t of cells.get(`${i + a},${j + b}`) ?? []) if (Math.hypot(t.x - x, t.y - y) < (t.radius + r) * overlap) return true; return false; };
  const radii = { round: 22, keyaki: 28, cedar: 13, pine: 20, bamboo: 11, maple: 20 }, tall = { round: 52, keyaki: 82, cedar: 94, pine: 58, bamboo: 70, maple: 44 };
  const add = (x, y, kind, scale, overlap, colours = GREENS[kind], force = false) => {
    const radius = radii[kind] * scale;
    if (!force && (!plan.open(x, y, radius, tall[kind] * scale) || crowded(x, y, radius, overlap))) return false;
    if (force && !plan.clear(x, y, radius, tall[kind] * scale)) return false;
    const c = rng.pick(colours), k = rng.range(.86, 1.14), tree = { x, y, kind, scale, radius, turn: rng() * 6.283, stretch: rng.range(.9, 1.14), colour: c.map(v => v * k * rng.range(.95, 1.05)) };
    trees.push(tree); const id = key(x, y); cells.has(id) ? cells.get(id).push(tree) : cells.set(id, [tree]); return true;
  };
  for (const [x, y, r] of plan.bamboo) for (let i = 0; i < r * 1.3; i++) { const a = rng() * 6.283, q = Math.sqrt(rng()) * r; add(x + Math.cos(a) * q, y + Math.sin(a) * q, "bamboo", rng.range(.72, 1.08), .42); }
  const s = plan.shrine;
  if (s) {
    for (const [dx, dy, kind, k] of [[-52, 22, "cedar", 1.28], [-30, 54, "cedar", 1.35], [4, 62, "cedar", 1.2], [36, 52, "cedar", 1.32], [58, 20, "cedar", 1.25], [-56, -18, "maple", .95], [52, -26, "maple", 1.05], [-34, -52, "pine", .9], [30, -62, "ginkgo", 1]])
      add(s.x + dx, s.y + dy, kind === "ginkgo" ? "round" : kind, k, .6, GREENS[kind]);
  }
  for (const pond of plan.ponds) for (let i = 0; i < 34; i++) { const a = rng() * 6.283, r = rng.range(1.12, 1.5); add(pond.x + Math.cos(a) * pond.rx * r, pond.y + Math.sin(a) * pond.ry * r, rng.pick(["maple", "pine", "round", "keyaki"]), rng.range(.62, .92), .9); }
  // Hillside forest: cedar plantations in stands, mixed broadleaf between.
  const area = plan.width * plan.depth, tries = Math.round(area / 300);
  for (let i = 0; i < tries; i++) {
    const x = rng.range(-.5, .5) * plan.width, y = rng.range(-.5, .5) * plan.depth, h = plan.height(x, y); if (h < 5) continue;
    if (plan.terraces && rectDistance(x, y, plan.terraces.rect) < 5) continue;
    const stand = fbm(x / 190 + 7, y / 110, 3, 61), edge = smooth(34, 8, h), r = rng();
    if (plan.slope(x, y) > 1.25) continue;
    if (stand > .5 && edge < .6) add(x, y, "cedar", rng.range(.66, 1.02), .62);
    else if (r < .1 + edge * .13) add(x, y, "maple", rng.range(.5, .85), .66);
    else if (r < .16) add(x, y, "round", rng.range(.5, .8), .66, GREENS.ginkgo);
    else if (r < .24) add(x, y, "pine", rng.range(.62, .95), .7);
    else add(x, y, r < .5 ? "keyaki" : "round", rng.range(.48, .84), .64);
  }
  // Level ground: loose groves, kept low where they would hide the trains.
  for (let i = 0; i < tries * .7; i++) {
    const x = rng.range(-.5, .5) * plan.width, y = rng.range(-.5, .5) * plan.depth; if (plan.height(x, y) >= 5 || plan.zone(x, y) < 14 || plan.field(x, y)[0] < 12) continue;
    if (noise(x / 105 + 3, y / 105, 23) < .46) continue;
    const r = rng(), kind = r < .16 ? "maple" : r < .26 ? "pine" : r < .62 ? "round" : "keyaki";
    const ginkgo = rng() < .1; add(x, y, kind, rng.range(.42, kind === "keyaki" ? .72 : .86), .93, ginkgo ? GREENS.ginkgo : undefined);
  }

  const shrubs = [], bush = (x, y, scale, colours = GREENS.shrub, flat = 1) => { const c = rng.pick(colours), k = rng.range(.82, 1.16); shrubs.push({ x, y, kind: "shrub", scale, radius: 5 * scale, turn: rng() * 6.283, stretch: flat * rng.range(.8, 1.15), colour: c.map(v => v * k) }); };
  for (let i = 0; i < area / 260; i++) {
    const x = rng.range(-.5, .5) * plan.width, y = rng.range(-.5, .5) * plan.depth, scale = rng.range(.38, 1.15), zone = plan.zone(x, y); if (zone < 5 * scale + 2) continue;
    const track = plan.track(x, y), via = plan.viaduct(x, y), h = plan.height(x, y), clump = noise(x / 34, y / 34, 15);
    const field = plan.field(x, y)[0], near = Math.max(smooth(43, 24, track) * .9, smooth(48, 27, via) * .5, smooth(3, 9, h) * smooth(70, 12, h) * .7, field > 2 && field < 9 ? .22 : 0, plan.pond(x, y) < 20 ? .7 : 0, .1);
    if (rng() > near * smooth(.36, .6, clump) || !plan.open(x, y, 4.4 * scale, 8) || plan.terraces && rectDistance(x, y, plan.terraces.rect) < 4) continue;
    bush(x, y, scale);
  }
  const t = plan.terraces;
  if (t) for (let x = t.rect[0]; x < t.rect[2]; x += 4.6) {
    let last = -1;
    for (let y = t.rect[1]; y < t.rect[3]; y += 1) { const k = plan.height(x, y) / t.step, n = Math.floor(k), f = k - n; if (n > 0 && f < .2 && y - last > 8.5 && plan.slope(x, y) < .32 && plan.open(x, y, 3, 6)) { bush(x + rng.range(-.4, .4), y, .72, GREENS.tea, .86); last = y; } }
  }
  if (plan.carpark) { const [x0, y0, x1, y1] = plan.carpark.rect; for (let x = x0 + 4; x < x1; x += 4.5) if (plan.viaduct(x, y1 + 6) > 30) bush(x, y1 + 5.5, .62, GREENS.azalea); for (let y = y0 + 12; y < y1; y += 4.5) bush(x1 + 5.5, y, .62, GREENS.azalea); }
  return { trees, shrubs };
}

function foliageMaterial(atlas, grass) {
  const material = new THREE.MeshStandardMaterial({ map: atlas, roughness: .93, side: THREE.DoubleSide, alphaTest: .42, envMapIntensity: .75 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 tone; varying vec3 vTone; varying float vBark;")
      .replace("#include <color_vertex>", "vColor = vec3(1.); vBark = step(tone.x, -.001); vTone = abs(tone); vTone *= mix(instanceColor.rgb, vec3(1.), vBark);")
      .replace("#include <begin_vertex>", grass ? `vec3 transformed = position; { float away = distance(cameraPosition, (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz); transformed *= 1. - smoothstep(620., 980., away); }` : "#include <begin_vertex>");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vTone; varying float vBark;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        { vec2 texel = vMapUv * vec2(2048., 1024.); float lod = max(0., .5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel))))); diffuseColor.a *= 1. + lod * .24; }`)
      .replace("#include <color_fragment>", "diffuseColor.rgb *= vTone * 1.75;")
      // Cards are lit by the crown's shape, whichever side faces the camera.
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
  };
  return material;
}

export function createPlants(plan, atlas, { trees, shrubs }, rng) {
  const group = new THREE.Group(), material = foliageMaterial(atlas), grassMaterial = foliageMaterial(atlas, true), sets = [], disposables = [material, grassMaterial];
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = V(0, 1, 0), place = V(), size = V(), colour = new THREE.Color();
  const pose = item => { const s = item.scale; return new THREE.Matrix4().compose(place.set(item.x, plan.height(item.x, item.y) + GROUND - (item.kind === "shrub" ? .5 * s : .2), -item.y), turn.setFromAxisAngle(up, item.turn), size.set(s, s * item.stretch, s)); };
  const all = [...trees, ...shrubs]; for (const item of all) item.matrix = pose(item);
  let triangles = 0;
  for (const kind of Object.keys(SPECIES)) {
    const items = all.filter(item => item.kind === kind); if (!items.length) continue;
    const seed = kind.length * 101 + kind.charCodeAt(0), levels = [true, false].map(fine => {
      const geometry = SPECIES[kind](random(seed), fine).build(), mesh = new THREE.InstancedMesh(geometry, material, items.length);
      mesh.setColorAt(0, colour.setRGB(1, 1, 1)); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.castShadow = kind !== "shrub" || fine; mesh.receiveShadow = true; group.add(mesh); disposables.push(geometry); return mesh;
    });
    sets.push({ items, levels, range: kind === "shrub" ? 480 : 820 });
  }

  // Tufts of static grass, rice and vegetables in tiles shown only near the camera.
  const tuft = new Plant();
  for (const a of [0, 1.57]) tuft.card(V(0, .48, 0), V(Math.cos(a) * .55, 0, Math.sin(a) * .55), V(0, .5, 0), LEAF.grass, V(Math.cos(a + 1.57) * .25, 1, Math.sin(a + 1.57) * .25).normalize(), .8);
  const tuftGeometry = tuft.build(), tiles = new Map(), TILE = 330; disposables.push(tuftGeometry);
  const blade = (x, y, h, wide, tint) => { const id = `${Math.floor(x / TILE)},${Math.floor(y / TILE)}`; if (!tiles.has(id)) tiles.set(id, []); tiles.get(id).push([x, y, h, wide, tint]); };
  const jitter = (c, k = .14) => { const m = rng.range(1 - k, 1 + k); return c.map(v => v * m * rng.range(.96, 1.04)); };
  for (let i = 0; i < plan.width * plan.depth / 46; i++) {
    const x = rng.range(-.5, .5) * plan.width, y = rng.range(-.5, .5) * plan.depth, track = plan.track(x, y), via = plan.viaduct(x, y), n1 = fbm(x / 70, y / 70, 4, 3), n2 = fbm(x / 14, y / 14, 3, 13);
    const weeds = Math.max(smooth(36, 20, track), .8 * smooth(44, 22, via)), zone = plan.zoneAt(x, y);
    if (zone === "plaza" || zone === "shopping" || track < 15.5 || plan.street(x, y) < 1 || plan.building(x, y) < 1.5) continue;
    if (Math.abs(x) > plan.width / 2 - 12 || Math.abs(y) > plan.depth / 2 - 12 || plan.field(x, y)[0] < 1.5 || plan.pond(x, y) < 3) continue;
    if (plan.playground && rectDistance(x, y, plan.playground) < 0 && rng() > .1) continue;
    const s = plan.shrine; if (s && (Math.hypot((x - s.x) * .9, y - s.y) < s.radius - 3 || y < s.y && Math.abs(x - s.x) < 10)) continue;
    if (rng() > (zone ? .25 : 1) * mix(smooth(.68, .42, n1 * .6 + n2 * .4), .62 * smooth(.3, .6, n2), weeds)) continue;
    const lush = clamp(.72 + (n1 - .5) * 2.1 + (n2 - .5) * .7 - weeds * .22), h = rng.range(1.1, 2.3) * mix(1, 1.75, weeds * rng()); blade(x, y, h, rng.range(2.4, 4), jitter([mix(.52, .36, lush), mix(.43, .44, lush), mix(.24, .15, lush)]));
  }
  for (const field of plan.fields) {
    const [x0, y0, x1, y1] = field.rect; if (field.kind !== "gold" && field.kind !== "veg") continue;
    const gold = field.kind === "gold", beds = [[.36, .46, .14], [.27, .41, .2], [.46, .52, .18], [.3, .34, .15]];
    for (let y = y0 + 2; y < y1; y += gold ? 3.6 : 6) { const bed = beds[Math.floor((y - y0) / 24) % 4]; for (let x = x0 + 2; x < x1; x += gold ? 4.1 : 4.4) { const px = x + rng.range(-.7, .7), py = y + rng.range(-.4, .4); if (field.sdf(px, py) > -2.2 || !gold && rng() < .08) continue; blade(px, py, gold ? rng.range(5, 6.4) : rng.range(1.8, 3), gold ? rng.range(4.4, 5.8) : rng.range(3, 4.6), jitter(gold ? [.66, .5, .17] : bed, .1)); } }
  }
  const grass = [];
  for (const [id, list] of tiles) {
    const mesh = new THREE.InstancedMesh(tuftGeometry, grassMaterial, list.length), [i, j] = id.split(",").map(Number);
    list.forEach(([x, y, h, wide, tint], n) => { mesh.setMatrixAt(n, matrix.compose(place.set(x, plan.height(x, y) + GROUND - .1, -y), turn.setFromAxisAngle(up, rng() * 6.283), size.set(wide, h, wide))); mesh.setColorAt(n, colour.setRGB(...tint)); });
    mesh.receiveShadow = true; mesh.frustumCulled = true; mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 10; mesh.userData.centre = V((i + .5) * TILE, 0, -(j + .5) * TILE); group.add(mesh); grass.push(mesh);
  }

  const seen = V(1e9, 0, 0);
  return {
    group, counts: { trees: trees.length, shrubs: shrubs.length, tufts: [...tiles.values()].reduce((n, l) => n + l.length, 0) },
    update(camera) {
      if (camera.position.distanceTo(seen) < 25) return; seen.copy(camera.position);
      for (const { items, levels, range } of sets) {
        const n = [0, 0];
        for (const item of items) { const e = item.matrix.elements, far = Math.hypot(e[12] - seen.x, e[13] - seen.y, e[14] - seen.z) > range ? 1 : 0, mesh = levels[far]; mesh.setMatrixAt(n[far], item.matrix); mesh.setColorAt(n[far]++, colour.setRGB(...item.colour)); }
        levels.forEach((mesh, i) => { mesh.count = n[i]; mesh.visible = n[i] > 0; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; });
      }
      for (const mesh of grass) mesh.visible = mesh.userData.centre.distanceTo(seen) < 980 + TILE * .7;
    },
    dispose() { disposables.forEach(item => item.dispose()); for (const { levels } of sets) levels.forEach(mesh => mesh.dispose()); grass.forEach(mesh => mesh.dispose()); },
  };
}
