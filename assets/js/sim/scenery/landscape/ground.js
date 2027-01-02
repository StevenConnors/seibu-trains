import * as THREE from "three";
import { breathe } from "../../pace.js";
import { GROUND } from "../sites.js";
import { LAYER, rippleNormal, woodTexture } from "./textures.js";
import { clamp, fbm, mix, noise, rectDistance, shadowOnly, smooth } from "./util.js";

const FASCIA = 9, CELL = 20;

// Two RGBA maps across the board. A: road distance, soil, gravel, lushness.
// B: paving, leaf litter, crop rows, damp/shade.
export function paintMasks(plan, trees) {
  const nx = Math.round(plan.width / 2), ny = Math.round(plan.depth / 2);
  const a = new Uint8Array(nx * ny * 4), b = new Uint8Array(nx * ny * 4);
  const shade = new Float32Array(nx * ny);
  for (const t of trees) {
    const r = t.radius * 1.15, ci = (t.x + plan.width / 2) / 2, cj = (t.y + plan.depth / 2) / 2, n = Math.ceil(r / 2);
    for (let j = Math.max(0, Math.floor(cj - n)); j < Math.min(ny, cj + n); j++) for (let i = Math.max(0, Math.floor(ci - n)); i < Math.min(nx, ci + n); i++) {
      const d = Math.hypot(i - ci, j - cj) * 2 / r; if (d < 1) shade[j * nx + i] = Math.max(shade[j * nx + i], 1 - d * d);
    }
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = (i + .5) * 2 - plan.width / 2, y = (j + .5) * 2 - plan.depth / 2, o = (j * nx + i) * 4;
    const track = plan.track(x, y), via = plan.viaduct(x, y), road = plan.road(x, y);
    const n1 = fbm(x / 70, y / 70, 4, 3), n2 = fbm(x / 14, y / 14, 3, 13), zone = plan.zoneAt(x, y);
    let soil = smooth(.6, .76, n1 * .6 + n2 * .4) * .8, gravel = 0, paving = 0, rows = 0, damp = 0, litter = 0;
    let lush = clamp(.72 + (n1 - .5) * 2.1 + (n2 - .5) * .7);
    const rough = (n2 - .5) * 14;
    gravel = Math.max(gravel, smooth(23 + rough, 15 + rough * .5, track)); soil = Math.max(soil, .75 * smooth(33 + rough, 20 + rough, track));
    gravel = Math.max(gravel, .55 * smooth(34, 24, via + rough)); soil = Math.max(soil, .85 * smooth(48, 24, via + rough));
    soil = Math.max(soil, .8 * smooth(8 + rough * .4, 1, road));
    if (zone) {
      const inside = smooth(0, -6, plan.zone(x, y));
      if (zone === "plaza" || zone === "shopping") paving = inside;
      else { const near = plan.footprints.length ? smooth(34, 10, plan.building(x, y) + rough * .4) : .5; soil = Math.max(soil, inside * .8 * near * smooth(.25, .5, n2)); gravel = Math.max(gravel, inside * near * smooth(.38, .6, fbm(x / 18, y / 18, 3, 91)) * .9); }
    }
    const [fd, field] = plan.field(x, y);
    if (fd < 7) {
      const inside = smooth(.8, -1.2, fd); lush = mix(lush, .9, smooth(7, 3, fd));
      soil = mix(soil * .3, field.kind === "gold" ? .75 : field.kind === "stubble" ? .25 : 1, inside);
      if (field.kind === "stubble") { rows = inside; lush = mix(lush, 0, inside); }
      if (field.kind === "veg") rows = .45 * inside; if (field.kind === "gold") rows = .8 * inside;
      damp = Math.max(damp, inside * (field.kind === "flooded" ? 1 : field.kind === "veg" ? .5 : .25));
      gravel *= 1 - inside;
    }
    const pond = plan.pond(x, y); if (pond < 14) { damp = Math.max(damp, smooth(6, -3, pond)); soil = Math.max(soil, smooth(7 + rough * .4, 0, pond)); }
    const h = plan.height(x, y); if (h > 4) { litter = smooth(4, 22, h) * smooth(.36, .62, n2 * .5 + n1 * .5 + .08); soil *= .7; }
    if (plan.terraces && rectDistance(x, y, plan.terraces.rect) < 0) litter *= .1;
    if (plan.shrine) {
      const s = plan.shrine, yard = smooth(s.radius + 3, s.radius - 8, Math.hypot((x - s.x) * .9, y - s.y) + rough * .3);
      gravel = Math.max(gravel, yard); litter *= 1 - yard;
    }
    if (plan.playground) soil = Math.max(soil, smooth(3, -5, rectDistance(x, y, plan.playground) + rough * .3));
    litter = Math.max(litter, shade[o / 4] * .7 * smooth(.35, .6, n2));
    a[o] = clamp(128 + road * 4, 0, 255); a[o + 1] = clamp(soil) * 255; a[o + 2] = clamp(gravel) * 255; a[o + 3] = lush * 255;
    b[o] = clamp(paving) * 255; b[o + 1] = clamp(litter) * 255; b[o + 2] = rows * 255; b[o + 3] = clamp(Math.max(damp, shade[o / 4] * .35)) * 255;
  }
  return { width: nx, height: ny, data: [a, b] };
}
function maskTextures({ width, height, data }) {
  return data.map(pixels => {
    const t = new THREE.DataTexture(pixels, width, height);
    Object.assign(t, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true }); return t;
  });
}

const FRAGMENT = /* glsl */`
  vec2 plan = vec2(vLand.x, -vLand.z), gridUv = plan / boardSize + .5;
  vec4 maskA = texture2D(landA, gridUv), maskB = texture2D(landB, gridUv);
  vec3 up = normalize(vLandNormal);
  float big = texture(landAlbedo, vec3(plan / 830. + .3, 2.)).a, mid = texture(landAlbedo, vec3(plan / 210., 2.)).a;
  vec2 turned = mat2(.8, .6, -.6, .8) * plan;
  #define LAND(uv, layer) texture(landAlbedo, vec3(uv, layer))
  #define BUMP(uv, layer) texture(landNormal, vec3(uv, layer))
  vec4 ga = mix(LAND(plan / 62., 0.), LAND(turned / 83., 0.), smoothstep(.35, .6, mid)), gb = LAND(turned / 66., 1.);
  float blade = mix(ga.a, gb.a, .5);
  float lush = smoothstep(.25, .75, maskA.a + (mid - .5) * .7 + (blade - .5) * .4);
  vec4 land = mix(gb, ga, lush), bump = mix(BUMP(turned / 66., 1.), BUMP(plan / 62., 0.), lush);
  land.rgb *= mix(vec3(.88, .84, .72), vec3(1.05, 1.06, .96), big);
  float layerHeight = blade;
  // Height-aware blending keeps blades standing out of the soil.
  #define OVER(weight, tex, nrm, soft) { vec4 t_ = tex; float w_ = smoothstep(0., soft, (weight) * 1.5 - 1. + soft * .5 + (t_.a - layerHeight) * .45 + (weight) * .5); w_ *= step(.004, weight); land = mix(land, t_, w_); bump = mix(bump, nrm, w_); layerHeight = mix(layerHeight, t_.a, w_); }
  OVER(maskB.g, LAND(turned / 58., 7.) * vec4(.95, .95, .95, 1.), BUMP(turned / 58., 7.), .7)
  OVER(maskA.g, LAND(plan / 74., 2.), BUMP(plan / 74., 2.), .6)
  OVER(maskA.b, LAND(turned / 42., 3.), BUMP(turned / 42., 3.), .5)
  float steep = smoothstep(.70, .58, up.y + (mid - .5) * .2);
  vec2 cliff = vec2(vLand.x + vLand.z * .4, vLand.y * 1.1 + vLand.z * .25) / 95.;
  OVER(steep, LAND(cliff, 6.), BUMP(cliff, 6.), .4)
  if (maskB.b > .02) {
    float row = .5 + .5 * sin(plan.y * 2.1 + (mid - .5) * .8);
    land.rgb = mix(land.rgb, mix(vec3(.13, .09, .05), vec3(.56, .42, .2), smoothstep(.25, .8, row)) * (.6 + .7 * blade), maskB.b * .72);
  }
  land.rgb *= mix(.82, 1.12, big) * mix(.9, 1.08, mid);
  float pave = smoothstep(.45, .55, maskB.r);
  vec4 tile = LAND(plan / 23., 5.);
  land = mix(land, vec4(tile.rgb * mix(.8, 1.02, mid), tile.a), pave); bump = mix(bump, BUMP(plan / 23., 5.), pave);
  // Asphalt, its concrete gutter and the dust along the edge.
  float road = (maskA.r * 255. - 128.) / 4., aa = max(fwidth(road), .12), asphalt = 1. - smoothstep(-aa, aa, road);
  vec4 tar = LAND(plan / 30., 4.); vec4 tarN = BUMP(plan / 30., 4.);
  float stain = smoothstep(.35, .75, texture(landAlbedo, vec3(plan * vec2(.0031, .0057) + .2, 2.)).a);
  tar.rgb *= mix(.72, 1.06, stain) * mix(.9, 1.06, mid);
  tar.rgb = mix(tar.rgb, vec3(.215, .215, .21), .45); float seam = abs(LAND(turned / 260., 6.).a - .46); tar.rgb *= mix(mix(1., .74, smoothstep(.5, .7, stain)), 1., smoothstep(0., .007 + fwidth(seam), seam));
  float gutter = smoothstep(-2.5 - aa, -2.5 + aa, road);
  tar.rgb = mix(tar.rgb, vec3(.36, .35, .325) * (.75 + .35 * mid), gutter);
  tar.rgb = mix(tar.rgb, vec3(.34, .29, .22), .5 * smoothstep(-5., 0., road) * smoothstep(.4, .7, mid));
  land = mix(land, tar, asphalt); bump = mix(bump, tarN, asphalt);
  land.rgb *= mix(1., .5, maskB.a * (1. - asphalt));
  float landRough = mix(bump.a, .5, maskB.a * .6 * (1. - asphalt));
  diffuseColor.rgb = land.rgb * vec3(1., .985, .95);
`;

export async function createGround(plan, layers, trees, masks) {
  const group = new THREE.Group(), disposables = [];
  const w = plan.width - 2 * FASCIA + 2, d = plan.depth - 2 * FASCIA + 2;
  const nx = Math.round(w / CELL), ny = Math.round(d / CELL), cx = w / nx, cy = d / ny, x0 = -w / 2, y0 = -d / 2;
  const level = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!i) await breathe();
    let n = 1, lo = 1e9, hi = -1e9, detail = false;
    for (let v = 0; v <= 4; v++) for (let u = 0; u <= 4; u++) {
      const x = x0 + (i + u / 4) * cx, y = y0 + (j + v / 4) * cy, h = plan.height(x, y); lo = Math.min(lo, h); hi = Math.max(hi, h);
      if (plan.field(x, y)[0] < 9 || Math.abs(plan.pond(x, y)) < 16) detail = true;
    }
    if (hi - lo > .05) n = detail ? 4 : 3;
    level[j * nx + i] = n;
  }
  const positions = [], normals = [], index = [], normal = new THREE.Vector3();
  const height = (x, y) => plan.height(x, y);
  const push = (x, y, h) => {
    positions.push(x, h + GROUND, -y);
    normal.set(height(x - 1.5, y) - height(x + 1.5, y), plan.terraces && rectDistance(x, y, plan.terraces.rect) < 8 ? 7 : 3, -(height(x, y - 1.5) - height(x, y + 1.5))).normalize(); normals.push(normal.x, normal.y, normal.z);
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!i) await breathe();
    const n = level[j * nx + i], ox = x0 + i * cx, oy = y0 + j * cy, base = positions.length / 3;
    const near = (a, b) => a < 0 || b < 0 || a >= nx || b >= ny ? n : level[b * nx + a];
    const along = (m, t, f) => { const k = Math.min(m - 1, Math.floor(t * m)); return mix(f(k / m), f((k + 1) / m), t * m - k); };
    for (let v = 0; v <= n; v++) for (let u = 0; u <= n; u++) {
      const s = u / n, t = v / n, x = ox + s * cx, y = oy + t * cy;
      let h;
      // Match a coarser neighbour's edge so the mesh stays watertight.
      const edge = u === 0 ? near(i - 1, j) : u === n ? near(i + 1, j) : v === 0 ? near(i, j - 1) : v === n ? near(i, j + 1) : n;
      if (edge < n && (u === 0 || u === n)) h = along(edge, t, q => height(x, oy + q * cy));
      else if (edge < n) h = along(edge, s, q => height(ox + q * cx, y));
      else h = height(x, y);
      push(x, y, h);
      if (u && v) { const k = base + v * (n + 1) + u; index.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1); }
    }
  }
  // Ramps and panels where roads climb to rail level share the ground surface.
  for (const ramp of plan.ramps ?? []) {
    const { x, half, profile } = ramp;
    for (let i = 1; i < profile.length; i++) {
      const [ya, ha] = profile[i - 1], [yb, hb] = profile[i], k = positions.length / 3;
      for (const [px, py, h, s] of [[x - half, ya, ha], [x + half, ya, ha], [x + half, yb, hb], [x - half, yb, hb]]) { positions.push(px, h, -py); normals.push(0, 1, 0); }
      index.push(k, k + 1, k + 2, k, k + 2, k + 3);
      for (const side of [-1, 1]) {
        const q = positions.length / 3;
        for (const [py, h] of [[ya, ha], [yb, hb], [yb, GROUND - .5], [ya, GROUND - .5]]) { positions.push(x + side * half, h, -py); normals.push(side, .2, 0); }
        side > 0 ? index.push(q, q + 2, q + 1, q, q + 3, q + 2) : index.push(q, q + 1, q + 2, q, q + 2, q + 3);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3)); geometry.setIndex(index);
  const [landA, landB] = maskTextures(masks ?? paintMasks(plan, trees));
  const material = new THREE.MeshStandardMaterial({ roughness: 1 });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { landA: { value: landA }, landB: { value: landB }, landAlbedo: { value: layers.albedo }, landNormal: { value: layers.normal }, boardSize: { value: new THREE.Vector2(plan.width, plan.depth) } });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vLand; varying vec3 vLandNormal;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLand = position; vLandNormal = normal;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vLand; varying vec3 vLandNormal; uniform sampler2D landA, landB; uniform highp sampler2DArray landAlbedo, landNormal; uniform vec2 boardSize;`)
      .replace("#include <map_fragment>", FRAGMENT)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = landRough;")
      .replace("#include <normal_fragment_maps>", "vec2 tilt = bump.xy * 2. - 1.; normal = normalize(mat3(viewMatrix) * normalize(up + vec3(tilt.x, 0., -tilt.y) * .9));");
  };
  const mesh = new THREE.Mesh(geometry, material); mesh.receiveShadow = true; group.add(mesh);
  const hill = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!i) await breathe();
    const at = (a, b) => { const x = x0 + (i + a) * cx, y = y0 + (j + b) * cy, h = height(x, y); return [x, h + GROUND - 2.5, -y, h]; }, q = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)];
    if (Math.max(...q.map(p => p[3])) > 7) for (const k of [0, 1, 2, 0, 2, 3]) hill.push(...q[k].slice(0, 3));
  }
  if (hill.length) { const shade = new THREE.BufferGeometry(); shade.setAttribute("position", new THREE.Float32BufferAttribute(hill, 3)); const plain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); disposables.push(shade, plain); group.add(shadowOnly(shade, plain, [new THREE.Matrix4()])); }
  disposables.push(geometry, material, landA, landB);

  group.add(fascia(plan, disposables), water(plan, disposables));
  return { group, triangles: index.length / 3, dispose: () => disposables.forEach(item => item.dispose()) };
}

// Varnished profile board around the edge; it follows the hills.
function fascia(plan, disposables) {
  const p = [], uv = [], index = [], W = plan.width / 2, D = plan.depth / 2, bottom = GROUND - 20;
  const corners = [[-W, -D], [W, -D], [W, D], [-W, D]];
  const inset = ([x, y]) => [x - Math.sign(x) * FASCIA, y - Math.sign(y) * FASCIA];
  corners.forEach((a, k) => {
    const b = corners[(k + 1) % 4], ai = inset(a), bi = inset(b), length = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(length / 10);
    const nx = Math.sign(b[1] - a[1]), ny = -Math.sign(b[0] - a[0]), strips = [[], [], [], [], [], []];
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = mix(a[0], b[0], t), y = mix(a[1], b[1], t), xi = mix(ai[0], bi[0], t), yi = mix(ai[1], bi[1], t);
      let h = 0; for (let q = -3; q <= 3; q++) h += plan.height(clamp(xi + (k % 2 ? 0 : q * 8), -W + 12, W - 12), clamp(yi + (k % 2 ? q * 8 : 0), -D + 12, D - 12)) / 7;
      const top = GROUND + Math.max(0, h) + 1.6, s = (x + y) / 190, B = 1.1;
      strips[0].push([x, bottom, y, s, 0]); strips[1].push([x, top - B, y, s, (top - B - bottom) / 46]);
      strips[2].push([x - nx * B, top, y - ny * B, s, (top - bottom) / 46]); strips[3].push([xi, top, yi, s, (top - bottom + FASCIA) / 46]);
      strips[4].push([xi, GROUND + Math.min(0, h) - 1, yi, s, 0]);
    }
    for (const [lo, hi] of [[0, 1], [1, 2], [2, 3], [3, 4]]) {
      const base = p.length / 3;
      for (let i = 0; i <= n; i++) { for (const v of [strips[lo][i], strips[hi][i]]) { p.push(v[0], v[1], -v[2]); uv.push(v[3], v[4]); } if (i) { const q = base + i * 2; index.push(q - 2, q, q - 1, q, q + 1, q - 1); } }
    }
  });
  const base = p.length / 3; for (const [x, y] of corners) { p.push(x, bottom, -y); uv.push(x / 190, y / 46); } index.push(base, base + 2, base + 1, base, base + 3, base + 2);
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geometry.setIndex(index); geometry.computeVertexNormals();
  const map = woodTexture(), material = new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: .6, roughness: .42 });
  disposables.push(geometry, material, map);
  const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true; return mesh;
}

function water(plan, disposables) {
  const p = [], c = [], sheet = ([x0, y0, x1, y1], h, tint) => { for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y0], [x1, y1], [x0, y1]]) { p.push(x, h, -y); c.push(...tint); } };
  for (const pond of plan.ponds) sheet([pond.x - pond.rx * 1.15, pond.y - pond.ry * 1.15, pond.x + pond.rx * 1.15, pond.y + pond.ry * 1.15], GROUND - 1.9, [.035, .062, .045]);
  for (const field of plan.fields) if (field.kind === "flooded") sheet(field.rect, GROUND - .9, [.05, .06, .05]);
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); geometry.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); geometry.setAttribute("uv", new THREE.Float32BufferAttribute(p.filter((_, i) => i % 3 !== 1).map(v => v / 95), 2));
  const normalMap = rippleNormal(), material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .035, metalness: 0, transparent: true, opacity: .9, normalMap, normalScale: new THREE.Vector2(.07, .07), depthWrite: false });
  disposables.push(geometry, material, normalMap);
  const mesh = new THREE.Mesh(geometry, material); mesh.receiveShadow = true; mesh.visible = p.length > 0; return mesh;
}
