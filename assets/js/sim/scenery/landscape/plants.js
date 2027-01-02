import * as THREE from "three";
import { breathe } from "../../pace.js";
import { GROUND } from "../sites.js";
import { LEAF, leafCell } from "./textures.js";
import { clamp, fbm, mix, noise, random, rectDistance, shadowOnly, smooth } from "./util.js";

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

// Each species returns geometry at real size (mm). `fine` is 2 close up, 1 further off, 0 in the
// distance, where a few large cards (also the shadow caster) keep the silhouette.
const SPECIES = {
  broad(rng, fine, o = {}) {
    const { height = 64, spread = 25, base = .3, lobes = 11, cell = LEAF.broad, squash = .8 } = o, g = new Plant(), crown = V(0, height * (base + 1) / 2, 0), rise = height * (1 - base) / 2;
    const fork = V(rng.range(-1, 1), height * (base + .02), rng.range(-1, 1));
    if (fine) g.limb(V(0, -2, 0), V(0, 1.5, 0), spread * .1, spread * .066, fine > 1 ? 7 : 4); g.limb(V(0, fine ? 1.5 : -2, 0), fork, spread * .066, spread * .05, fine > 1 ? 7 : fine ? 4 : 3);
    for (let i = 0; i < lobes; i++) {
      const a = i * 2.4 + rng() * .7, t = (i + .5) / lobes, e = mix(-.62, 1, t), k = Math.sqrt(Math.max(0, 1 - e * e * .85)) * rng.range(.44, .78);
      const c = V(Math.cos(a) * k * spread, crown.y + e * rise * .68, Math.sin(a) * k * spread), r = spread * rng.range(.38, .52) * (1 - .25 * t);
      if (fine > 1 || fine && i % 3 === 0) { const m = fork.clone().lerp(c, .55).add(V(0, -2, 0)); g.limb(fork, m, spread * .034, spread * .02, fine ? 4 : 3); g.limb(m, c, spread * .02, spread * .007, 3); }
      const cards = o.cards ?? [3, 6, 21][fine];
      for (let j = 0; j < cards; j++) {
        const y = 1 - 2 * (j + .5) / cards, q = Math.sqrt(1 - y * y), b = j * 2.4 + i, out = V(Math.cos(b) * q, y * squash, Math.sin(b) * q);
        const at = c.clone().addScaledVector(out, r * rng.range(.42, .9)), fromCrown = at.clone().sub(crown).multiply(V(1 / spread, 1 / rise, 1 / spread)), depth = clamp(fromCrown.length());
        const n = fromCrown.normalize().multiplyScalar(.75).addScaledVector(out, .6).add(V(0, .32, 0)).normalize();
        out.add(V(rng.range(-.5, .5), rng.range(-.5, .5), rng.range(-.5, .5)));
        g.facing(at, out, r * [1.26, 1.14, .7][fine], cell, rng, mix(.34, 1, depth * .75 + .25 * clamp(y * .5 + .5)) * mix(.72, 1.05, clamp((at.y - height * base) / (height * (1 - base)))) * rng.range(.82, 1.14), n);
      }
    }
    return g;
  },
  cedar(rng, fine) { // sugi: a dense plumed cone
    const g = new Plant(), H = 94, n = [24, 62, 165][fine], R = 14;
    g.limb(V(0, -2, 0), V(0, H * .5, 0), 1.9, 1.2, fine > 1 ? 6 : 3, [.5, .36, .27]); if (fine > 1) g.limb(V(0, H * .5, 0), V(0, H * .95, 0), 1.2, .3, 3, [.5, .36, .27]);
    for (let i = 0; i < n; i++) {
      const t = (i + rng()) / n, h = 1 - Math.sqrt(1 - t * .985), y = mix(H * .17, H * .985, h), r = R * (1 - h ** 1.35) * smooth(-.22, .16, h) * rng.range(.5, 1.06) + .5, a = i * 2.4 + rng.range(-.4, .4), out = V(Math.cos(a), rng.range(-.1, .5), Math.sin(a));
      const size = mix(6.3, 2.5, h) * [2.05, 1.5, 1][fine] * rng.range(.85, 1.15);
      const u = V(-Math.sin(a), rng.range(-.25, .25), Math.cos(a)).normalize(), v = V(Math.cos(a) * rng.range(-.75, .1), 1, Math.sin(a) * rng.range(-.75, .1)).normalize();
      g.card(V(Math.cos(a) * r, y, Math.sin(a) * r), u.multiplyScalar(size), v.multiplyScalar(size), LEAF.cedar, V(out.x, .38, out.z).normalize(), mix(.5, 1.08, clamp(r / (R * (1 - h ** 1.35) + .6))) * mix(.72, 1.08, h));
    }
    for (let j = 0; j < 2; j++) g.card(V(0, H * .94, 0), V(Math.cos(j * 1.57) * 3, 0, Math.sin(j * 1.57) * 3), V(0, 7, 0), LEAF.cedar, V(0, 1, 0), 1);
    return g;
  },
  pine(rng, fine) {
    const g = new Plant(); let p = V(0, -2, 0), lean = V(rng.range(-.2, .2), 1, rng.range(-.2, .2));
    for (let i = 0; i < 6; i++) {
      const q = p.clone().addScaledVector(lean, 9.5); g.limb(p, q, 2.1 - i * .3, 1.8 - i * .3, fine > 1 ? 6 : 3, [.48, .34, .28]); p = q; lean = V(rng.range(-.35, .35), 1, rng.range(-.35, .35));
      if (i < 1) continue;
      for (let b = 0; b < (i > 4 ? 2 : 3); b++) {
        const a = b * 2.1 + i * 1.3, l = mix(19, 6, i / 6) * rng.range(.8, 1.15), e = p.clone().add(V(Math.cos(a) * l, rng.range(0, 3), Math.sin(a) * l)); if (fine) g.limb(p, e, .8, .3, 3, [.48, .34, .28]);
        for (let k = 0; k < [1, 5, 15][fine]; k++) { const o = V(rng.range(-1, 1), rng.range(-.15, .5), rng.range(-1, 1)), at = e.clone().addScaledVector(o, 5.4); g.facing(at, V(o.x * .5, 1, o.z * .5), [9.5, 6.8, 4.2][fine], LEAF.pine, rng, mix(.6, 1.05, o.y + .4), V(o.x, 1, o.z).normalize()); }
      }
    }
    return g;
  },
  bamboo(rng, fine) {
    const g = new Plant();
    for (let i = 0; i < [3, 4, 7][fine]; i++) {
      const a = i * 2.4, r = 2 + i * 1.2, lean = V(Math.cos(a) * .2 + rng.range(-.1, .1), 1, Math.sin(a) * .2 + rng.range(-.1, .1)); let p = V(Math.cos(a) * r, -1, Math.sin(a) * r);
      for (let s = 0; s < 4; s++) {
        const q = p.clone().addScaledVector(lean, 17); g.limb(p, q, .5 - s * .1, .4 - s * .1, 3, [.5, .58, .28]); lean.x *= 1.5; lean.z *= 1.5; p = q;
        if (s) for (let k = 0; k < [1, 4, 9][fine]; k++) { const o = V(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)); g.facing(p.clone().add(V(o.x * 5, o.y * 8, o.z * 5)), o, [12.5, 8, 5][fine], LEAF.bamboo, rng, mix(.6, 1.05, s / 3), V(o.x, .8, o.z).normalize()); }
      }
    }
    return g;
  },
  shrub(rng, fine) {
    const g = new Plant(), n = [4, 8, 20][fine];
    for (let i = 0; i < n; i++) {
      const y = 1 - (i + .5) / n, q = Math.sqrt(1 - y * y), a = i * 2.4, o = V(Math.cos(a) * q, y, Math.sin(a) * q), k = rng.range(.55, .8);
      g.facing(V(o.x * 5 * k, o.y * 4.4 * k + .4, o.z * 5 * k), V(o.x + rng.range(-.4, .4), o.y + .2, o.z + rng.range(-.4, .4)), [5.2, 4.1, 2.8][fine], LEAF.broad, rng, mix(.5, 1, y), V(o.x, o.y + .5, o.z).normalize());
    }
    return g;
  },
};
SPECIES.round = (rng, fine) => SPECIES.broad(rng, fine, { height: 52, spread: 23, base: .24, lobes: 10 });
SPECIES.keyaki = (rng, fine) => SPECIES.broad(rng, fine, { height: 82, spread: 29, base: .34, lobes: 13 });
SPECIES.maple = (rng, fine) => SPECIES.broad(rng, fine, { height: 44, spread: 22, base: .27, lobes: 9, cell: LEAF.open, squash: .55 });

const GREENS = {
  round: [[.25, .4, .11], [.3, .43, .13], [.21, .36, .12], [.36, .43, .14], [.27, .36, .11]],
  keyaki: [[.26, .4, .12], [.33, .43, .14], [.23, .37, .13], [.42, .41, .14]],
  cedar: [[.15, .28, .12], [.18, .31, .13], [.14, .26, .14], [.22, .31, .11]],
  pine: [[.17, .31, .14], [.2, .33, .13]],
  bamboo: [[.34, .46, .14], [.38, .48, .16]],
  maple: [[.72, .14, .06], [.78, .27, .06], [.62, .1, .07], [.8, .42, .09]],
  ginkgo: [[.84, .6, .1], [.76, .6, .14]],
  shrub: [[.25, .38, .11], [.33, .43, .14], [.19, .31, .1], [.42, .43, .18], [.28, .34, .11]],
  tea: [[.17, .36, .09], [.2, .39, .1]],
  azalea: [[.24, .37, .12], [.45, .25, .18]],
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
  const area = plan.width * plan.depth, tries = Math.round(area / 200);
  for (let i = 0; i < tries; i++) {
    const x = rng.range(-.5, .5) * plan.width, y = rng.range(-.5, .5) * plan.depth, h = plan.height(x, y); if (h < 5) continue;
    if (plan.terraces && rectDistance(x, y, plan.terraces.rect) < 5) continue;
    const stand = fbm(x / 190 + 7, y / 110, 3, 61), edge = smooth(34, 8, h), r = rng();
    if (plan.slope(x, y) > 1.25) continue;
    if (stand > .5 && edge < .6) add(x, y, "cedar", rng.range(.66, 1.02), .62);
    else if (r < .05 + edge * .11) add(x, y, "maple", rng.range(.5, .85), .66);
    else if (r < .09 + edge * .06) add(x, y, "round", rng.range(.5, .8), .66, GREENS.ginkgo);
    else if (r < .24) add(x, y, "pine", rng.range(.62, .95), .7);
    else add(x, y, r < .5 ? "keyaki" : "round", rng.range(.48, .84), .64);
  }
  // Level ground: loose groves, kept low where they would hide the trains.
  for (let i = 0; i < tries * .7; i++) {
    const x = rng.range(-.5, .5) * plan.width, y = rng.range(-.5, .5) * plan.depth; if (plan.height(x, y) >= 5 || plan.zone(x, y) < 14 && (!plan.footprints.length || rng() < .9) || plan.field(x, y)[0] < 12) continue;
    if (noise(x / 105 + 3, y / 105, 23) < .46) continue;
    const r = rng(), kind = r < .1 ? "maple" : r < .22 ? "pine" : r < .62 ? "round" : "keyaki";
    const ginkgo = rng() < .07; add(x, y, kind, rng.range(.42, kind === "keyaki" ? .72 : .86), .93, ginkgo ? GREENS.ginkgo : undefined);
  }

  const shrubs = [], bush = (x, y, scale, colours = GREENS.shrub, flat = 1) => { const c = rng.pick(colours), k = rng.range(.82, 1.16); shrubs.push({ x, y, kind: "shrub", scale, radius: 5 * scale, turn: rng() * 6.283, stretch: flat * rng.range(.8, 1.15), colour: c.map(v => v * k) }); };
  for (let i = 0; i < area / 260; i++) {
    const x = rng.range(-.5, .5) * plan.width, y = rng.range(-.5, .5) * plan.depth, scale = rng.range(.38, 1.15), zone = plan.zone(x, y); if (zone < 5 * scale + 2 && !plan.footprints.length) continue;
    const track = plan.track(x, y), via = plan.viaduct(x, y), h = plan.height(x, y), clump = noise(x / 34, y / 34, 15);
    const field = plan.field(x, y)[0], near = Math.max(smooth(43, 24, track) * .9, smooth(48, 27, via) * .5, smooth(3, 9, h) * smooth(70, 12, h) * .7, field > 2 && field < 9 ? .22 : 0, plan.pond(x, y) < 20 ? .7 : 0, .1);
    if (rng() > near * smooth(.36, .6, clump) || !plan.open(x, y, 4.4 * scale, 8) || plan.terraces && rectDistance(x, y, plan.terraces.rect) < 4) continue;
    bush(x, y, scale);
  }
  const t = plan.terraces;
  if (t) for (let x = t.rect[0]; x < t.rect[2]; x += 4.6) {
    let last = -1;
    for (let y = t.rect[1]; y < t.rect[3]; y += 1) { const k = plan.height(x, y) / t.step, n = Math.floor(k), f = k - n; if (n > 0 && f < .2 && y - last > 5.6 && plan.slope(x, y) < .32 && plan.open(x, y, 3, 6)) { bush(x + rng.range(-.4, .4), y, .72, GREENS.tea, .86); last = y; } }
  }
  if (plan.carpark) { const [x0, y0, x1, y1] = plan.carpark.rect; for (let x = x0 + 4; x < x1; x += 4.5) if (plan.viaduct(x, y1 + 6) > 30) bush(x, y1 + 5.5, .62, GREENS.azalea); for (let y = y0 + 12; y < y1; y += 4.5) bush(x1 + 5.5, y, .62, GREENS.azalea); }
  return { trees, shrubs };
}

function foliageMaterial(atlas, grass) {
  const material = new THREE.MeshStandardMaterial({ map: atlas, roughness: .93, side: THREE.DoubleSide, alphaTest: .4, envMapIntensity: .75 });
  material.customProgramCacheKey = () => `foliage${grass}`;
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 tone; varying vec3 vTone; varying float vBark;")
      .replace("#include <color_vertex>", "vColor = vec3(1.); vBark = step(tone.x, -.001); vTone = abs(tone); vTone *= mix(instanceColor.rgb, vec3(1.), vBark);")
      .replace("#include <begin_vertex>", grass ? `vec3 transformed = position; { float away = distance(cameraPosition, (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz); transformed *= 1. - smoothstep(${grass[0]}., ${grass[1]}., away); }` : "#include <begin_vertex>");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vTone; varying float vBark;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        { vec2 texel = vMapUv * vec2(2048., 1024.); float lod = max(0., .5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel))))); diffuseColor.a *= 1. + lod * .11; }`)
      .replace("#include <color_fragment>", "diffuseColor.rgb *= vTone * 2.3;")
      // Cards are lit by the crown's shape, whichever side faces the camera.
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;");
  };
  return material;
}

export async function createPlants(plan, atlas, { trees, shrubs }, rng) {
  const group = new THREE.Group(), material = foliageMaterial(atlas), grassMaterial = foliageMaterial(atlas, [430, 700]), cropMaterial = foliageMaterial(atlas, [1350, 1750]), sets = [], caster = new THREE.MeshBasicMaterial({ map: atlas, alphaTest: .4, side: THREE.DoubleSide }), disposables = [material, grassMaterial, cropMaterial, caster];
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = V(0, 1, 0), place = V(), size = V(), colour = new THREE.Color();
  const pose = item => { const s = item.scale; return new THREE.Matrix4().compose(place.set(item.x, plan.height(item.x, item.y) + GROUND - (item.kind === "shrub" ? .5 * s : .2), -item.y), turn.setFromAxisAngle(up, item.turn), size.set(s, s * item.stretch, s)); };
  const all = [...trees, ...shrubs]; for (const item of all) item.matrix = pose(item);
  let triangles = 0;
  for (const kind of Object.keys(SPECIES)) {
    await breathe();
    const items = all.filter(item => item.kind === kind); if (!items.length) continue;
    const seed = kind.length * 101 + kind.charCodeAt(0), levels = [2, 1, 0].map(fine => {
      const geometry = SPECIES[kind](random(seed), fine).build(), mesh = new THREE.InstancedMesh(geometry, material, items.length);
      mesh.setColorAt(0, colour.setRGB(1, 1, 1)); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.receiveShadow = true; group.add(mesh); disposables.push(geometry); return mesh;
    });
    if (kind !== "shrub") {
      const hull = levels[2].geometry.clone(); hull.setIndex(Array.from(hull.index.array).filter((_, i) => i < 18 || Math.floor(i / 6) % 4)); disposables.push(hull); // three cards in four are enough for a shadow
      group.add(shadowOnly(hull, caster, items.map(item => item.matrix)));
    }
    levels[0].geometry.computeBoundingSphere(); const ball = levels[0].geometry.boundingSphere;
    sets.push({ items, levels, ranges: kind === "shrub" ? [230, 520] : [330, 820], lift: ball.center.y, reach: ball.radius });
  }

  // Tufts of static grass, rice and vegetables in tiles shown only near the camera.
  const tuft = new Plant();
  for (const a of [0, 1.57]) tuft.card(V(0, .48, 0), V(Math.cos(a) * .55, 0, Math.sin(a) * .55), V(0, .5, 0), LEAF.grass, V(Math.cos(a + 1.57) * .25, 1, Math.sin(a + 1.57) * .25).normalize(), .8);
  const tuftGeometry = tuft.build(), tiles = new Map(), TILE = 455; disposables.push(tuftGeometry);
  const blade = (x, y, h, wide, tint, crop = "") => { const id = `${Math.floor(x / TILE)},${Math.floor(y / TILE)}${crop}`; if (!tiles.has(id)) tiles.set(id, []); tiles.get(id).push([x, y, h, wide, tint]); };
  const jitter = (c, k = .14) => { const m = rng.range(1 - k, 1 + k); return c.map(v => v * m * rng.range(.96, 1.04)); };
  for (let i = 0; i < plan.width * plan.depth / 46; i++) {
    if (i % 500 === 0) await breathe();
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
    await breathe();
    const [x0, y0, x1, y1] = field.rect; if (field.kind !== "gold" && field.kind !== "veg") continue;
    const gold = field.kind === "gold", beds = [[.36, .46, .14], [.27, .41, .2], [.46, .52, .18], [.3, .34, .15]];
    for (let y = y0 + 2; y < y1; y += gold ? 3.6 : 6) { const bed = beds[Math.floor((y - y0) / 24) % 4]; for (let x = x0 + 2; x < x1; x += gold ? 4.1 : 4.4) { const px = x + rng.range(-.7, .7), py = y + rng.range(-.4, .4); if (field.sdf(px, py) > -2.2 || !gold && rng() < .08) continue; blade(px, py, gold ? rng.range(5, 6.4) : rng.range(1.8, 3), gold ? rng.range(4.4, 5.8) : rng.range(3, 4.6), jitter(gold ? [.66, .5, .17] : bed, .1), ",crop"); } }
  }
  for (const pond of plan.ponds) for (let i = 0; i < 5200; i++) {
    const x = pond.x + rng.range(-1.2, 1.2) * pond.rx, y = pond.y + rng.range(-1.2, 1.2) * pond.ry, d = pond.sdf(x, y);
    if (d > -11 && d < 6 && noise(x / 24, y / 24, 51) > .56) blade(x, y, rng.range(5, 12) - Math.min(0, d) * .3, rng.range(3, 5), jitter(rng() < .25 ? [.55, .44, .2] : [.3, .42, .13]));
  }
  for (const field of plan.fields) if (field.kind === "flooded") for (let y = field.rect[1] + 3; y < field.rect[3]; y += 5.2) for (let x = field.rect[0] + 3; x < field.rect[2]; x += 3.4) if (field.sdf(x, y) < -4) blade(x + rng.range(-.4, .4), y + rng.range(-.3, .3), rng.range(3.4, 4.6), 2.5, jitter([.3, .5, .13]), ",crop");
  const grass = [];
  for (const [id, list] of tiles) {
    await breathe();
    const mesh = new THREE.InstancedMesh(tuftGeometry, id.endsWith("crop") ? cropMaterial : grassMaterial, list.length), [i, j] = id.split(",").map(Number);
    list.forEach(([x, y, h, wide, tint], n) => { mesh.setMatrixAt(n, matrix.compose(place.set(x, plan.height(x, y) + GROUND - .1, -y), turn.setFromAxisAngle(up, rng() * 6.283), size.set(wide, h, wide))); mesh.setColorAt(n, colour.setRGB(...tint)); });
    mesh.receiveShadow = true; mesh.frustumCulled = true; mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 10; mesh.userData.centre = V((i + .5) * TILE, 0, -(j + .5) * TILE); mesh.userData.crop = id.endsWith("crop"); group.add(mesh); grass.push(mesh);
  }

  // Every plant is culled against the view and given its level of detail here, so a
  // handful of draw calls covers the whole board. Shadow casters are separate.
  const view = new THREE.Matrix4(), last = new THREE.Matrix4().set(...Array(16).fill(0)), frustum = new THREE.Frustum(), eye = V(), bound = new THREE.Sphere();
  return {
    group, counts: { trees: trees.length, shrubs: shrubs.length, tufts: [...tiles.values()].reduce((n, l) => n + l.length, 0) },
    update(camera) {
      camera.updateMatrixWorld(); view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (view.equals(last)) return; last.copy(view); frustum.setFromProjectionMatrix(view); eye.setFromMatrixPosition(camera.matrixWorld);
      const zoom = Math.tan(17.5 * Math.PI / 180) * camera.projectionMatrix.elements[5]; // a long lens needs detail further away
      for (const { items, levels, ranges, lift, reach } of sets) {
        const n = [0, 0, 0], poses = levels.map(mesh => mesh.instanceMatrix.array), tints = levels.map(mesh => mesh.instanceColor.array);
        for (const item of items) {
          const e = item.matrix.elements; bound.center.set(e[12], e[13] + lift * item.scale, e[14]); bound.radius = reach * item.scale * 1.15;
          if (!frustum.intersectsSphere(bound)) continue;
          const away = eye.distanceTo(bound.center) / zoom, k = away < ranges[0] ? 0 : away < ranges[1] ? 1 : 2, i = n[k]++;
          poses[k].set(e, i * 16); tints[k].set(item.colour, i * 3);
        }
        levels.forEach((mesh, i) => { mesh.count = n[i]; mesh.visible = n[i] > 0; mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true; });
      }
      for (const mesh of grass) mesh.visible = mesh.userData.centre.distanceTo(eye) < (mesh.userData.crop ? 1750 : 700) + TILE * .72;
    },
    dispose() { disposables.forEach(item => item.dispose()); for (const { levels } of sets) levels.forEach(mesh => mesh.dispose()); grass.forEach(mesh => mesh.dispose()); },
  };
}
