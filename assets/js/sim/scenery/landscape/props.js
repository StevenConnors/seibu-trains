import * as THREE from "three";
import { breathe } from "../../pace.js";
import { GROUND } from "../sites.js";
import { GLASS, GLOSS, Kit, LAMP, MATTE, METAL, PAINT, RAD, RUBBER, noise, random, shadowOnly, smooth } from "./util.js";
import { SIGN, glowTexture, signAtlas, signCell } from "./textures.js";
import * as structures from "../structures/index.js";
import { addBicycle, addPerson, addVehicle } from "./figures.js";

const WHITE = [.62, 0, 0], STONE = [.9, 0, 0], GALV = [.5, .6, 0], WOOD = [.8, 0, 0];
const turned = (x, y, z, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));

// One material for every hard prop: atlas colour, per-vertex roughness and metal, and lamp channels.
export function kitMaterial(lamps) {
  const map = signAtlas(), material = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: .45, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.uniforms.lamps = lamps;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 surface; varying vec3 vSurface; uniform float lamps[8]; varying float vLamp;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurface = surface; vLamp = lamps[int(surface.z + .5)];");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vSurface; varying float vLamp;")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = clamp(vSurface.x, .04, 1.);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = vSurface.y;")
      .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * vLamp;");
  };
  material.addEventListener("dispose", () => map.dispose());
  return material;
}

export async function createProps(ctx, plan, network, planting) {
  const rng = random(311), group = new THREE.Group(), lamps = { value: new Float32Array(8) }, material = kitMaterial(lamps);
  const flat = new Kit(), kit = new Kit(), people = new Kit(), pools = [];
  const at = (k, x, y, h = 0, heading = 0, scale = 1) => k.at(x, y, GROUND + h, heading, scale);
  const floor = (x, y) => plan.height(x, y);

  // ---------- road surface ----------
  await breathe();
  const roadTop = (x, y) => { for (const c of plan.crossings) if (Math.abs(x - c.x) < c.half && y > c.south - 94 && y < c.north + 94) return c.height(y) - GROUND; return 0; };
  const stripe = (x, y, along, length, width, tint, lift = .14) => {
    const a = along * RAD, ux = Math.cos(a) * length / 2, uy = Math.sin(a) * length / 2, vx = -Math.sin(a) * width / 2, vy = Math.cos(a) * width / 2;
    const v = (i, j) => { const px = x + i * ux + j * vx, py = y + i * uy + j * vy; return [px, GROUND + roadTop(px, py) + lift, -py]; };
    flat.matrix.identity(); flat.quad(v(-1, -1), v(1, -1), v(1, 1), v(-1, 1), tint, WHITE);
  };
  const nearZebra = (x, y, r = 14) => plan.zebras.some(z => Math.hypot(x - z.x, y - z.y) < r + (Math.abs(z.along) ? Math.abs(x - z.x) < 22 ? 0 : 99 : 0) && (z.along ? Math.abs(y - z.y) < 15 : Math.abs(x - z.x) < 15));
  for (const road of plan.roads) {
    const half = plan.kerbed.includes(road.id) ? 17 : road.width / 2 - 1, yellow = ["front", "back", "crossing", "main"].includes(road.id);
    for (let s = 1; s < road.points.length; s++) {
      const [ax, ay] = road.points[s - 1], [bx, by] = road.points[s], length = Math.hypot(bx - ax, by - ay), h = Math.atan2(by - ay, bx - ax) / RAD, ux = (bx - ax) / length, uy = (by - ay) / length;
      const inset = half === 17 ? 3.1 : 5.2;
      for (let t = 12; t < length - 10; t += 4) {
        const px = ax + ux * t, py = ay + uy * t, expected = plan.road(px, py), plain = Math.abs(expected + half) < 1.2;
        const rail = plan.crossings.some(c => road.levelCrossing && py > c.south - 13 && py < c.north + 13), zebra = nearZebra(px, py);
        if (!plain || rail || zebra) continue;
        for (const side of [-1, 1]) { const ex = px - uy * (half - inset) * side, ey = py + ux * (half - inset) * side; if (Math.abs(plan.road(ex, ey) + inset) < .5) stripe(ex, ey, h, 4.02, .95, 0xe4e3da); }
        if (yellow) stripe(px, py, h, 4.02, 1, 0xd89a1e); else if (Math.floor(t / 4) % 7 < 3) stripe(px, py, h, 4.02, .9, 0xe0dfd6);
      }
    }
  }
  for (const z of plan.zebras) {
    const half = plan.kerbed.length && !z.along ? 17 : Math.abs(z.along) ? 20 : 19;
    for (let o = -half + 3.4; o <= half - 3; o += 5) { const a = z.along * RAD; stripe(z.x - Math.sin(a) * o, z.y + Math.cos(a) * o, z.along, 20, 2.5, 0xeae9e0); }
    for (const side of [-1, 1]) { const a = z.along * RAD, o = -side * half / 2; if (!z.along) stripe(z.x - side * 15, z.y + side * half / 2 - .4, 90, half - 5, 2.1, 0xeae9e0); }
  }
  for (const s of plan.stops) {
    const a = s.h * RAD, ux = Math.cos(a), uy = Math.sin(a); stripe(s.x, s.y, s.h + 90, 15, 2.8, 0xeae9e0);
    at(flat, s.x - ux * 22, s.y - uy * 22, .15, s.h - 90); flat.decal([[-5.4, 15], [5.4, 15], [5.4, -15], [-5.4, -15]], 0, 0xeae9e0, WHITE, signCell(SIGN.tomare));
  }
  for (const c of plan.crossings) {
    for (const [y, side] of [[c.south - 32, -1], [c.north + 32, 1]]) stripe(c.x + side * (c.half / 2), y, 0, c.half - 6, 2.8, 0xeae9e0);
    // Timber-look rubber panels inside each track, clear of the flanges.
    for (const r of c.rails) {
      at(flat, c.x, r, 0, 0); flat.box(0, -GROUND - 1.35, 0, c.half * 2, 1.2, 6.9, 0x4d4c49, RUBBER);
      for (let i = -3; i <= 3; i++) flat.box(i * 5.4, -GROUND - .73, 0, .24, .04, 6.9, 0x24231f, RUBBER);
      for (const s of [-1, 1]) flat.box(0, -GROUND - .95, s * 5.75, c.half * 2, .5, .55, 0x3b3935, METAL);
    }
    for (const side of [-1, 1]) for (let q = c.south - 15; q < c.north + 15; q += 3) stripe(c.x + side * (c.half - 2.2), q, 90, 3.02, .9, 0xe4e3da, .2);
  }
  // Pavements: kerb stone, slab and tactile strip by the crossings.
  for (const k of plan.kerbs) for (const [x0, x1] of k.spans) {
    const mid = (x0 + x1) / 2, y = k.y + k.side * 21.9, s = k.side;
    at(flat, mid, y); flat.box(0, .45, 0, x1 - x0, 1.3, 7.4, 0xaaa69c, MATTE);
    at(flat, mid, k.y + s * 17.9); flat.box(0, .5, 0, x1 - x0, 1.5, 1.1, 0xc4c1b8, STONE);
    for (let x = x0 + 4; x < x1; x += 4) { at(flat, x, y); flat.box(0, 1.1, 0, .14, .03, 7.3, 0x77736b, STONE); at(flat, x, k.y + s * 17.9); flat.box(0, 1.26, 0, .12, .02, 1.1, 0x8a867e, STONE); }
    for (const z of plan.zebras) if (!z.along && z.y === k.y && z.x > x0 && z.x < x1) { at(flat, z.x, k.y + s * 20.4); flat.box(0, 1.12, 0, 18, .06, 2, 0xd9a520, MATTE); }
  }
  for (const road of plan.roads) { const [a, b] = road.points, n = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = 60; t < n - 40; t += rng.range(90, 170)) { const k = t / n, x = a[0] + (b[0] - a[0]) * k + rng.range(-7, 7), y = a[1] + (b[1] - a[1]) * k + 4; if (plan.road(x, y) < -7 && !roadTop(x, y)) { at(flat, x, y, .1); flat.decal([[-2.2, 2.2], [2.2, 2.2], [2.2, -2.2], [-2.2, -2.2]], 0, 0xffffff, [.55, .5, 0], signCell(SIGN.manhole)); } } }
  if (plan.carpark) {
    const [x0, y0, x1, y1] = plan.carpark.rect;
    for (const [y, dir] of [[y1 - 19, 90], [y0 + 20, -90]]) for (let x = x0 + 9, i = 0; x < x1 - 4; x += 18, i++) {
      const gap = y < (y0 + y1) / 2 && x > 292 && x < 338; if (gap) continue;
      stripe(x - 9, y, 90, 34, .8, 0xe4e3da); if (x + 18 >= x1 - 4) stripe(x + 9, y, 90, 34, .8, 0xe4e3da);
      at(kit, x, y + Math.sign(dir) * 13, 0, 0); for (const o of [-4, 4]) kit.box(o, .45, 0, 4, .9, 1.1, 0xb9b6ab, MATTE);
      if (rng() < .72) { at(kit, x + rng.range(-.5, .5), y, 0, dir + (rng() < .6 ? 180 : 0)); addVehicle(kit, rng.pick(["sedan", "kei", "van", "wagon", "kei"]), rng); }
    }
  }

  // ---------- poles, wires, lamps, signs ----------
  await breathe();
  const ok = (x, y, r = 1.5) => plan.track(x, y) > 17 && plan.viaduct(x, y) > 27 && plan.road(x, y) > r - .5 && plan.building(x, y) > r && plan.pond(x, y) > 2;
  for (const line of plan.poles) {
    let last = null; const vertical = line.x !== undefined;
    for (let s = line.from, i = 0; s <= line.to; s += line.step, i++) {
      const x = vertical ? line.x : s, y = vertical ? s : line.y; if (!ok(x, y)) { last = null; continue; }
      const g = floor(x, y), H = 74, heading = vertical ? 90 : 0; at(kit, x, y, g, heading);
      kit.tube([0, -1, 0], [0, H, 0], 1.15, .72, 0x9c988e, MATTE, 8, true);
      for (let b = 0; b < 9; b++) kit.tube([b % 2 ? -.9 : .9, 14 + b * 5, 0], [b % 2 ? -2 : 2, 14 + b * 5, 0], .13, .13, 0x777777, GALV, 3);
      kit.box(0, H - 3, 0, .8, .8, 12, 0x6c6e6c, GALV); kit.box(0, H - 10, 0, .7, .7, 9, 0x6c6e6c, GALV);
      for (const z of [-5.4, -2, 5.4]) kit.tube([0, H - 2.6, z], [0, H - .7, z], .42, .26, 0xd8d4c8, GLOSS, 6, true);
      if (i % 2) { kit.tube([0, H - 24, 3], [0, H - 16.5, 3], 2, 2, 0xa9aca8, PAINT, 12, true); kit.box(0, H - 16, 3, 1.2, .8, 1.2, 0x8c8f8b, GALV); kit.box(0, H - 20, 1.2, 2.6, 1, 2, 0x6c6e6c, GALV); }
      else kit.box(0, H - 21, 1.6, 2, 3.4, 1.5, 0xb8b9b2, PAINT);
      for (let b = 0; b < 5; b++) { kit.tube([0, 2.5 + b * 2.2, 0], [0, 3.6 + b * 2.2, 0], 1.22, 1.2, b % 2 ? 0x1d1d1b : 0xe0b020, PAINT, 8); }
      const here = [x, y, GROUND + g];
      if (last) {
        const mx = (x + last[0]) / 2, my = (y + last[1]) / 2; let free = true;
        for (let t = 0; t <= 10; t++) if (plan.viaduct(last[0] + (x - last[0]) * t / 10, last[1] + (y - last[1]) * t / 10) < 30) free = false;
        if (free) for (const [o, h, sag, r] of [[-5.4, H - .7, 3.2, .085], [-2, H - .7, 3.4, .085], [5.4, H - .7, 3.1, .085], [-3.6, H - 9.6, 3.6, .095], [3.6, H - 9.6, 4, .095], [.6, H - 23, 4.6, .15]]) {
          const px = vertical ? o : 0, pz = vertical ? 0 : o; kit.matrix.identity(); let p = null;
          for (let t = 0; t <= 12; t++) { const k = t / 12, q = [last[0] + (x - last[0]) * k + px, last[2] + (here[2] - last[2]) * k + h - sag * 4 * k * (1 - k), -(last[1] + (y - last[1]) * k) + pz]; if (p) kit.tube(p, q, r, r, 0x3b3e40, RUBBER, 3); p = q; }
        }
      }
      last = here;
    }
  }
  for (const line of plan.lamps) for (let x = line.from, i = 0; x <= line.to; x += line.step, i++) {
    const y = line.y; if (!ok(x, y)) continue;
    const toward = plan.road(x, y + 3) < plan.road(x, y - 3) ? 1 : -1, g = floor(x, y), H = 46; at(kit, x, y, g, toward > 0 ? 90 : -90);
    kit.tube([0, -1, 0], [0, H, 0], .7, .42, 0x8f9794, GALV, 7); kit.box(0, 1.4, 0, 2.4, 2.4, 2.4, 0x8f9794, GALV, .8);
    kit.tube([0, H, 0], [9, H + 2.6, 0], .36, .3, 0x8f9794, GALV, 5); kit.box(11.4, H + 2.7, 0, 5.4, .8, 2, 0xa7adaa, PAINT, .8); kit.box(11.6, H + 2.25, 0, 4.2, .25, 1.5, 0xfff0d2, [.3, 0, LAMP.street]);
    pools.push([x, y + toward * 11, 46, .9]);
  }
  const sign = (x, y, heading, cells, size = 3.6, h = 15) => {
    if (!ok(x, y, .6)) return; at(kit, x, y, floor(x, y), heading); kit.tube([0, -1, 0], [0, h + 2, 0], .3, .3, 0xbfc3c2, GALV, 6);
    cells.forEach((n, i) => { const c = signCell(n), y0 = h - i * size * 1.06, r = size / 2; kit.quad([.42, y0 - r, r], [.42, y0 - r, -r], [.42, y0 + r, -r], [.42, y0 + r, r], 0xffffff, PAINT, c); kit.quad([.36, y0 - r, -r], [.36, y0 - r, r], [.36, y0 + r, r], [.36, y0 + r, -r], 0x8f9492, GALV, c); });
  };
  const kx = plan.crossings[0];
  for (const s of plan.stops) { const a = s.h * RAD; sign(s.x - Math.sin(a) * 15.2, s.y + Math.cos(a) * 15.2, s.h + 180, [SIGN.stop], 4.8, 16); }
  for (const z of plan.zebras) if (!z.along) for (const d of [-1, 1]) sign(z.x - d * 13, z.y + d * (plan.kerbed.length ? 24 : 21), d > 0 ? 180 : 0, [SIGN.crossing], 4.4, 16);
  if (plan.kerbed.length) for (const [x, y, h, c] of [[-900, -626, 180, [SIGN.limit, SIGN.noPark]], [180, -674, 0, [SIGN.limit]], [860, -626, 180, [SIGN.noPark]], [-1000, 584, 180, [SIGN.thirty, SIGN.noPark]], [280, 536, 0, [SIGN.thirty]], [296, -612, -90, [SIGN.parking]], [596, -300, 90, [SIGN.thirty]]]) sign(x, y, h, c, 4.2, 17);
  const mirror = (x, y, heading) => { if (!ok(x, y, .8)) return; at(kit, x, y, floor(x, y), heading); kit.tube([0, -1, 0], [0, 17, 0], .45, .45, 0xe4701e, PAINT, 7); const c = signCell(SIGN.mirror), r = 3; kit.quad([.8, 14.5, r], [.8, 14.5, -r], [.8, 14.5 + 2 * r, -r], [.8, 14.5 + 2 * r, r], 0xffffff, [.05, .6, 0], c); kit.box(.4, 20.8, 0, 1.8, .35, 4, 0xe4701e, PAINT); };
  if (plan.kerbed.length) { mirror(592, -676, 45); mirror(648, -624, 225); mirror(-612, -622, 250); mirror(646, -97, 225); }

  // White guard rails (ガードレール) where roads meet the railway or a pond.
  const guard = (ax, ay, bx, by) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 13)), h = Math.atan2(by - ay, bx - ax) / RAD, step = Math.hypot(bx - ax, by - ay) / n;
    for (let i = 0; i <= n; i++) { const x = ax + (bx - ax) * i / n, y = ay + (by - ay) * i / n; if (!ok(x, y, .1)) continue; at(kit, x, y, Math.max(roadTop(x, y), floor(x, y)), h); kit.tube([0, -5, 0], [0, 5.3, 0], .42, .42, 0xdedfd9, PAINT, 6, true); if (i < n && ok(x + (bx - ax) / n, y + (by - ay) / n, .1)) for (const [y0, z] of [[3.1, .55], [3.75, .95], [4.45, .55]]) kit.box(step / 2, y0, z, step + .3, .62, .22, 0xe8e9e3, PAINT); }
  };
  if (kx) for (const s of [-1, 1]) { guard(kx.x + s * 23.6, kx.south - 76, kx.x + s * 23.6, kx.south - 26); guard(kx.x + s * 23.6, kx.north + 26, kx.x + s * 23.6, kx.north + 80); }
  if (plan.kerbed.length) { guard(720, -628.5, 850, -628.5); guard(-1180, 538.5, -880, 538.5); guard(760, -673, 900, -673); guard(-470, 537.5, -250, 537.5); }

  // ---------- field furniture ----------
  await breathe();
  for (const field of plan.fields) if (field.kind === "stubble") {
    const [x0, y0, x1, y1] = field.rect, rows = Math.max(1, Math.floor((y1 - y0) / 62)); // はざかけ rice racks
    for (let r = 0; r < rows; r++) {
      const y = y0 + (y1 - y0) * (r + .55) / rows;
      for (let x = x0 + 22; x < x1 - 20; x += 5) {
        if (field.sdf(x, y) > -9 || Math.floor((x - x0) / 60) % 3 === 2) continue; at(kit, x, y, -.9);
        for (let q = 0; q < 4; q++) { const o = q * 1.3 + rng.range(-.2, .2), t = rng.range(.86, 1.1); for (const s of [-1, 1]) { const c = new THREE.Color(.62 * t, .46 * t, .2 * t); kit.quad([o - .8, 7.4, 0], [o + .8, 7.4, 0], [o + 1, 1.7 + rng(), s * rng.range(2.6, 3.4)], [o - 1, 1.7 + rng(), s * rng.range(2.6, 3.4)], c, STONE); } }
        kit.tube([-1, 7.5, 0], [4.6, 7.5, 0], .3, .3, 0x77603c, WOOD, 4); if (Math.round(x - x0) % 15 < 5) for (const s of [-1, 1]) kit.tube([0, 0, s * 2.6], [0, 8.4, -s * .4], .28, .24, 0x77603c, WOOD, 4);
      }
    }
  }
  for (const [x, y, h] of plan.sheds) { // vinyl greenhouse
    at(kit, x, y, floor(x, y), h); const L = 62, R = 12, n = 10, arc = i => { const a = Math.PI * i / n; return [-Math.cos(a) * R, Math.sin(a) * 15]; };
    for (let i = 0; i < n; i++) { const [z0, y0] = arc(i), [z1, y1] = arc(i + 1); kit.quad([-L / 2, y0, z0], [-L / 2, y1, z1], [L / 2, y1, z1], [L / 2, y0, z0], 0xd9e0dd, [.22, 0, 0]); for (const s of [-1, 1]) kit.tri([s * L / 2, 0, 0], [s * L / 2, y0, z0], [s * L / 2, y1, z1], 0xcdd6d2, [.25, 0, 0]); for (let k = 0; k <= 8; k++) kit.tube([-L / 2 + k * L / 8, y0 * 1.01, z0 * 1.01], [-L / 2 + k * L / 8, y1 * 1.01, z1 * 1.01], .2, .2, 0x9ca5a2, GALV, 3); }
    for (const s of [-1, 1]) kit.box(s * (L / 2 + .1), 5.5, 0, .4, 11, 7, 0xa9b4b0, PAINT);
  }

  if (plan.shrine) shrine(kit, plan, at, pools);
  if (plan.playground) playground(kit, plan, at, rng);
  if (plan.carpark) { // bicycles in a rack, vending machines, bus stop
    for (let x = 84; x < 222; x += 3.3) if (plan.building(x, -606) > 7 && rng() < .9) { at(flat, x, -606 + rng.range(-.6, .6), 0, 78 + rng.range(-5, 5)); addBicycle(flat, rng); }
    at(kit, 152, -606); kit.box(0, .15, 0, 142, .3, 16, 0xa39f95, MATTE); for (let x = -70; x <= 70; x += 35) kit.tube([x, 0, -7], [x, 15, -7], .45, .45, 0xd0d4d2, GALV, 6); for (let i = 0; i < 6; i++) { const a = i / 6, b = (i + 1) / 6, f = t => [-9 + 17 * t, 15 + 3 * Math.sin(t * 2.4)]; const [z0, y0] = f(a), [z1, y1] = f(b); kit.quad([-71, y0, z0], [71, y0, z0], [71, y1, z1], [-71, y1, z1], 0x9fb4b4, [.3, .2, 0]); }
    for (const [x, c] of [[229, SIGN.vending], [229, SIGN.vending2]].map(([a, b], i) => [222 + i * 8, b])) { at(kit, x, -624 + 9); kit.box(0, 6.2, 0, 6.6, 12.2, 5, c === SIGN.vending ? 0xb01c22 : 0x1f5fa8, PAINT); kit.quad([-3.1, .6, 2.55], [3.1, .6, 2.55], [3.1, 12, 2.55], [-3.1, 12, 2.55], 0xffffff, [.2, 0, LAMP.glow], signCell(c)); }
    for (const [x, y, h] of [[-130, -626.5, 90], [40, -673, -90]]) { at(kit, x, y, 1, h); kit.tube([0, 0, 0], [0, 17, 0], .4, .4, 0xd5d7d2, PAINT, 6); kit.box(0, .4, 0, 3, .8, 3, 0x8d8a82, MATTE); const c = signCell(SIGN.busStop); for (const s of [-1, 1]) kit.quad([-2.8, 14.4, s * .5], [2.8, 14.4, s * .5], [2.8, 20, s * .5], [-2.8, 20, s * .5], 0xffffff, PAINT, c); kit.box(0, 10, 0, 3.4, 5, .5, 0xffffff, PAINT); }
  }

  // ---------- rocks ----------
  await breathe();
  const boulders = (x, y, r) => { at(flat, x, y, floor(x, y) - r * .35, rng() * 360); const v = []; for (let i = 0; i <= 4; i++) { v.push([]); for (let j = 0; j < 7; j++) { const a = i / 4 * Math.PI - Math.PI / 2, b = j / 7 * 6.283, q = r * rng.range(.72, 1.12); v[i].push([Math.cos(a) * Math.cos(b) * q * 1.3, Math.sin(a) * q * .8, -Math.cos(a) * Math.sin(b) * q]); } } for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) { const t = rng.range(.15, .25); flat.quad(v[i][j], v[i][(j + 1) % 7], v[i + 1][(j + 1) % 7], v[i + 1][j], new THREE.Color(t, t * .96, t * .87), STONE); } };
  for (const p of plan.ponds) for (let i = 0; i < 64; i++) { const a = i / 64 * 6.283 + rng() * .06; for (let r = .7; r < 1.3; r += .012) { const x = p.x + Math.cos(a) * p.rx * r, y = p.y + Math.sin(a) * p.ry * r; if (p.sdf(x, y) > 0) { if (rng() < .8) boulders(x, y, rng.range(1.8, 4.6)); break; } } }
  for (const p of plan.ponds) for (let i = 0; i < 420; i++) { // lotus pads in drifts
    const x = p.x + rng.range(-1, 1) * p.rx, y = p.y + rng.range(-1, 1) * p.ry, d = p.sdf(x, y); if (d > -5 || d < -44 || noise(x / 34 + 9, y / 34, 33) < .6) continue;
    const r = rng.range(1, 2.3), turn = rng() * 360, t = rng.range(.8, 1.2); at(flat, x, y, -1.9 + rng.range(.12, .3), turn); for (let j = 0; j < 7; j++) { const a = .3 + j * .8, b = a + .8; flat.tri([0, 0, 0], [Math.cos(a) * r, .1, -Math.sin(a) * r], [Math.cos(b) * r, .1, -Math.sin(b) * r], new THREE.Color(.1 * t, .2 * t, .06 * t), [.45, 0, 0]); }
  }
  for (let i = 0; i < 900; i++) { const x = rng.range(-.5, .5) * plan.width, y = rng.range(-.5, .5) * plan.depth; if (plan.height(x, y) > 8 && plan.slope(x, y) > .95 && plan.open(x, y, 6, 10)) boulders(x, y, rng.range(3, 8)); }

  // ---------- people ----------
  await breathe();
  const shade = new Kit(), crowd = new Kit();
  const stand = (x, y, h, heading, pose) => {
    people.at(x, y, h, heading, 1); const { k, top, legs, hair } = addPerson(people, rng, pose), low = pose === "sit" ? .6 : 1;
    crowd.at(x, y, h, heading, k); crowd.tube([0, 0, 0], [0, 5.5 * low, 0], .6, .85, legs, MATTE, 4); crowd.tube([0, 5.4 * low, 0], [0, 9.3 * low, 0], .95, 1.1, top, MATTE, 5, true); crowd.ball(0, 10.5 * low, 0, .78, .95, .72, hair, MATTE, 2, 5);
    shade.at(x, y, h, heading, k); shade.tube([0, 0, 0], [0, 5.5 * low, 0], .7, .95, legs, MATTE, 4); shade.tube([0, 5.5 * low, 0], [0, 11.3 * low, 0], 1.25, .6, top, MATTE, 4);
  };
  const station = network.layout.stations?.[0], spots = structures.standing?.(network.layout) ?? [];
  for (const spot of spots) stand(spot.x, spot.y, spot.z, spot.on === "platform" && rng() < .7 ? Math.sign(spot.y - station.center.y) * 90 + rng.range(-25, 25) : spot.h, rng() < (spot.on === "platform" ? .15 : .6) ? "walk" : "stand");
  if (station && !spots.length) for (let i = 0; i < 58; i++) { // loose queues near the door marks, 4 mm from either edge
    const { x, y } = station.center, side = rng() < .5 ? -1 : 1, lane = rng.range(9.5, 14);
    stand(x + Math.round(rng.range(-16, 16)) * 21 + rng.range(-3, 3), y + side * lane, 7.3, rng() < .7 ? side * 90 + rng.range(-25, 25) : rng() * 360, rng() < .2 ? "walk" : "stand");
  }
  for (const k of plan.kerbs) for (const [x0, x1] of k.spans) for (let x = x0 + rng.range(10, 60); x < x1; x += rng.range(28, 105)) { const y = k.y + k.side * rng.range(20, 24); if (plan.viaduct(x, y) < 26) continue; const heading = rng() < .5 ? 0 : 180; stand(x, y, GROUND + 1.12, heading + rng.range(-12, 12), rng() < .75 ? "walk" : "stand"); if (rng() < .25) stand(x + 4, y + rng.range(-1, 1), GROUND + 1.12, heading, "walk"); }
  for (let i = 0, n = 0; i < 900 && n < (spots.length ? 24 : 46); i++) { const x = rng.range(-324, 54), y = rng.range(-620, -455); if (!plan.kerbed.length || plan.building(x, y, true) < 5 || plan.track(x, y) < 22) continue; n++; stand(x, y, GROUND + (plan.building(x, y) < 0 ? 1 : .2), rng() * 360, rng() < .55 ? "walk" : "stand"); }
  for (const c of plan.crossings) { stand(c.x - 17, c.south - 37, GROUND + .1, 90, "stand"); stand(c.x - 15, c.south - 41, GROUND + .1, 80, "stand"); stand(c.x + 17, c.north + 38, GROUND + .1, -90, "stand"); }
  for (const [list, pose, n] of [[plan.fields.filter(f => f.kind !== "flooded"), "stand", 11]]) for (let i = 0; i < n && list.length; i++) { const f = list[i * 3 % list.length], x = rng.range(f.rect[0] + 20, f.rect[2] - 20), y = rng.range(f.rect[1] + 12, f.rect[3] - 12); if (f.sdf(x, y) < -6) stand(x, y, GROUND + floor(x, y), rng() * 360, i % 2 ? "bend" : pose); }
  for (let i = 0; i < (plan.ponds.length ? 7 : 0); i++) { const p = plan.ponds[0], a = i * .9 + .4; for (let r = .9; r < 1.5; r += .02) { const x = p.x + Math.cos(a) * p.rx * r, y = p.y + Math.sin(a) * p.ry * r; if (p.sdf(x, y) > 6) { stand(x, y, GROUND + floor(x, y), a / RAD + 180, i % 2 ? "stand" : "sit"); break; } } }
  if (plan.shrine) for (const [dx, dy, h] of [[-8, -6, 90], [7, -12, 80], [0, -72, 90], [18, 10, 200]]) { const x = plan.shrine.x + dx, y = plan.shrine.y + dy; stand(x, y, GROUND + floor(x, y) + .8, h, "walk"); }
  for (const [line, from, to] of plan.walks ?? []) for (let x = from; x < to; x += rng.range(30, 90)) { const y = line + (rng() < .5 ? 1 : -1) * 17.2; stand(x, y, GROUND + .1, rng() < .5 ? 0 : 180, "walk"); }

  const meshes = [], solid = (k, cast) => { if (!k.p.length) return null; const mesh = new THREE.Mesh(k.build(), material); mesh.castShadow = cast; mesh.receiveShadow = true; group.add(mesh); meshes.push(mesh); return mesh; };
  await breathe();
  for (const [parts, cast] of [[flat, false], [kit, true]]) for (const k of parts.split(plan.width, 4)) { solid(k, cast); await breathe(); }
  // Figures swap to simple ones when they are only a few pixels tall.
  const near = people.split(plan.width, 6), figures = crowd.split(plan.width, 6).map((k, i) => { const far = solid(k, false), fine = solid(near[i], false); far?.geometry.computeBoundingBox(); return far && { far, fine, box: far.geometry.boundingBox }; }).filter(Boolean);
  if (shade.p.length) { const proxy = shadowOnly(shade.build(), material, [new THREE.Matrix4()]); group.add(proxy); meshes.push(proxy); }

  // Soft light on the ground under lamps, fading in at dusk.
  const glow = glowTexture(), poolMaterial = new THREE.MeshBasicMaterial({ map: glow, color: 0xffc98a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const poolMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), poolMaterial, Math.max(1, pools.length)), matrix = new THREE.Matrix4();
  pools.forEach(([x, y, r], i) => poolMesh.setMatrixAt(i, matrix.makeScale(r, 1, r).setPosition(x, GROUND + 1.5 + floor(x, y), -y))); poolMesh.count = pools.length; poolMesh.visible = false; group.add(poolMesh);

  return {
    group, material, lamps, glow,
    update(dt, state) {
      for (const { far, fine, box } of figures) { const close = box.distanceToPoint(ctx.camera.position) < 520 * ctx.camera.projectionMatrix.elements[5] / 3.17; fine.visible = close; far.visible = !close; }
      const night = Math.max(smooth(17.1, 18.3, state.hour), smooth(6.4, 5.4, state.hour)), l = lamps.value;
      l[LAMP.street] = night * 5; l[LAMP.head] = .15 + night * 5; l[LAMP.tail] = .1 + night * 1.6; l[LAMP.glow] = .12 + night * 1.1; l[LAMP.amber] = .1;
      poolMesh.visible = night > .01; poolMaterial.opacity = night * .1;
    },
    dispose() { meshes.forEach(mesh => mesh.geometry.dispose()); material.dispose(); glow.dispose(); poolMaterial.dispose(); poolMesh.geometry.dispose(); poolMesh.dispose(); },
  };
}

function shrine(kit, plan, at, pools) {
  const s = plan.shrine, top = s.y - s.radius + 4, RED = 0xb23a22, steps = Math.round(s.height / 1.25), stone = 0x9a968a;
  for (let i = 0; i < steps; i++) { const t = (i + 1) / steps, y = s.foot + (top - s.foot) * (i + .5) / steps; at(kit, s.x, y, t * s.height - 2.5); kit.box(0, 0, 0, 13, 5, (top - s.foot) / steps + .5, i % 2 ? 0x989487 : 0xa39f93, STONE); }
  for (const side of [-1, 1]) { kit.matrix.identity(); const x = s.x + side * 7.2; kit.within(new THREE.Matrix4(), () => { const a = [x, GROUND + .2, -s.foot], b = [x, GROUND + s.height + .2, -top]; kit.quad([a[0] - .7, a[1] - 5, a[2]], [a[0] - .7, a[1] + 1.6, a[2]], [b[0] - .7, b[1] + 1.6, b[2]], [b[0] - .7, b[1] - 5, b[2]], stone, STONE); kit.quad([a[0] + .7, a[1] - 5, a[2]], [b[0] + .7, b[1] - 5, b[2]], [b[0] + .7, b[1] + 1.6, b[2]], [a[0] + .7, a[1] + 1.6, a[2]], stone, STONE); kit.quad([a[0] - .7, a[1] + 1.6, a[2]], [a[0] + .7, a[1] + 1.6, a[2]], [b[0] + .7, b[1] + 1.6, b[2]], [b[0] - .7, b[1] + 1.6, b[2]], 0xaaa69a, STONE); }); }
  const torii = (y, h, k, tint) => {
    at(kit, s.x, y, h, 0, k); for (const x of [-9, 9]) { kit.tube([x, -2, 0], [x * .93, 21, 0], 1.15, .95, tint, PAINT, 10); kit.tube([x, -1, 0], [x, 1.8, 0], 1.6, 1.5, 0x2a2a28, MATTE, 10, true); }
    kit.box(0, 16.2, 0, 21.5, 1.5, 1, tint, PAINT); kit.box(0, 18.6, 0, 1.6, 3.4, 1, tint, PAINT); const c = signCell(SIGN.shrine); kit.quad([-1.3, 17.1, .7], [1.3, 17.1, .7], [1.3, 20.5, .7], [-1.3, 20.5, .7], 0xffffff, MATTE, c);
    for (let i = -6; i < 6; i++) { const f = j => .012 * j * j * 2.2, x = i * 2.1; kit.within(turned(x + 1.05, 21.4 + (f(i) + f(i + 1)) / 2, 0, 0, 0, Math.atan((f(i + 1) - f(i)) / 2.1)), () => { kit.box(0, 0, 0, 2.2, 1.3, 1.5, tint, PAINT); kit.box(0, 1, 0, 2.2, .75, 2.1, 0x252422, MATTE); }); }
  };
  torii(s.foot + 1.5, .2, 1.05, RED); torii(top + 7, s.height, .72, 0x9a968a);
  const lantern = (x, y, h) => { at(kit, x, y, h); kit.box(0, .6, 0, 3, 1.4, 3, stone, STONE); kit.tube([0, 1, 0], [0, 5.2, 0], .7, .6, stone, STONE, 6); kit.box(0, 5.6, 0, 2.6, .7, 2.6, stone, STONE); kit.box(0, 7, 0, 1.7, 2.1, 1.7, 0xf0dca8, [.8, 0, LAMP.glow]); kit.box(0, 8.6, 0, 3.6, 1.3, 3.6, stone, STONE, .25); kit.ball(0, 9.7, 0, .5, .6, .5, stone, STONE, 3, 5); };
  for (const x of [-12, 12]) { lantern(s.x + x, s.foot + 4, plan.height(s.x + x, s.foot + 4)); lantern(s.x + x, top + 9, s.height); lantern(s.x + x * .8, s.y - 2, s.height); }
  // Stone path, then the hall with its irimoya roof in verdigris copper.
  for (let y = top + 1; y < s.y + 6; y += 4) { at(kit, s.x, y + 2, s.height + .1); kit.box(0, .1, 0, 8, .5, 3.7, 0xa8a498, STONE); }
  const hall = (x, y, k, W, D) => {
    at(kit, x, y, s.height, 0, k); kit.box(0, 1, 0, W + 6, 2.4, D + 6, 0x908c80, STONE); kit.box(0, 3, 0, W + 3.5, 1, D + 3.5, 0x6d5238, WOOD); kit.box(0, 9, 0, W, 12, D, 0xd9cfba, MATTE);
    for (let i = 0; i <= 4; i++) for (const z of [-D / 2, D / 2]) kit.tube([-W / 2 + W * i / 4, 3, z], [-W / 2 + W * i / 4, 15.4, z], .7, .7, 0x6a3e26, WOOD, 7);
    for (const i of [-1, 0, 1]) { kit.box(i * W / 4, 8.4, D / 2 + .1, W / 4 - 1.6, 9, .3, 0x5a4029, WOOD); for (let j = -2; j <= 2; j++) { kit.box(i * W / 4 + j * 1, 9.4, D / 2 + .32, .22, 6.6, .12, 0xcdb98e, WOOD); } }
    kit.box(0, 15.5, 0, W + 2, 1.1, D + 2, 0x6a3e26, WOOD);
    const roof = 0x5e7d6c, n = 7, slope = t => 15.6 + 12.5 * (t * .62 + t * t * .38), wide = t => t > .55 ? W / 2 + 1.6 : W / 2 + 7 - t * 9.8;
    for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, za = (1 - a) * (D / 2 + 7), zb = (1 - b) * (D / 2 + 7), ya = slope(a), yb = slope(b), wa = wide(a), wb = wide(b);
      for (const q of [1, -1]) { kit.quad([-wa * q, ya, za * q], [wa * q, ya, za * q], [wb * q, yb, zb * q], [-wb * q, yb, zb * q], i % 2 ? roof : 0x577565, [.6, .15, 0]); kit.quad([wa * q, ya, za * q], [wa * q, ya, -za * q], [wb * q, yb, -zb * q], [wb * q, yb, zb * q], a > .5 ? 0xd9cfba : roof, [.6, .1, 0]); } }
    for (const q of [1, -1]) kit.box(0, 15.5, q * (D / 2 + 6.9), W + 14, .9, .5, 0x3e4d44, PAINT); kit.box(0, 28.6, 0, W + 5, 1.7, 1.8, 0x44594d, PAINT); for (const q of [-1, 1]) for (const r of [-1, 1]) kit.within(turned(q * (W / 2 + 1), 30.5, r * .6, 0, r * .55), () => kit.box(0, 0, 0, .6, 6, .6, 0x44594d, PAINT));
  };
  hall(s.x, s.y + 21, .9, 28, 20);
  kit.at(s.x, s.y + 5.5, GROUND + s.height); kit.box(0, 1.6, 0, 6, 2.6, 2.6, 0x6a4a2e, WOOD); for (let i = -2; i <= 2; i++) kit.box(i * 1.1, 3, 0, .4, .2, 2.4, 0x4c3520, WOOD);
  at(kit, s.x - 25, s.y - 8, s.height); kit.box(0, 1.6, 0, 9, 3, 4.6, 0x85817a, STONE); kit.box(0, 3, 0, 7.6, .3, 3.4, 0x26362f, GLASS); for (const x of [-5.4, 5.4]) for (const z of [-3.4, 3.4]) kit.tube([x, 0, z], [x, 13, z], .5, .5, 0x6a4a2e, WOOD, 6); for (const q of [-1, 1]) kit.quad([-8 * q, 12, 6 * q], [8 * q, 12, 6 * q], [8 * q, 16.5, 0], [-8 * q, 16.5, 0], 0x5e7d6c, [.6, .15, 0]);
  at(kit, s.x + 25, s.y - 4, s.height, 180); for (const x of [-5, 5]) kit.tube([x, 0, 0], [x, 9, 0], .4, .4, 0x77603c, WOOD, 5); kit.box(0, 6, 0, 11, 5, .6, 0x77603c, WOOD); for (let i = 0; i < 12; i++) kit.box(-4.4 + i % 6 * 1.75, 7.2 - Math.floor(i / 6) * 2.1, .45, 1.3, 1.5, .25, 0xd3b383, WOOD);
  pools.push([s.x, s.y - 20, 40], [s.x, s.foot + 6, 34]);
}

function playground(kit, plan, at, rng) {
  const [x0, y0, x1, y1] = plan.playground, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, blue = 0x2b6fa8, yellow = 0xdfae26, red = 0xb8342a;
  at(kit, cx - 40, cy + 22, 0, 20); // slide
  for (const z of [-2.4, 2.4]) { for (const x of [-4, 0]) kit.tube([x, 0, z], [x, 14, z], .35, .35, yellow, PAINT, 6); kit.tube([-9, 0, z * .8], [-4, 10.5, z * .8], .3, .3, yellow, PAINT, 5); } for (let i = 1; i < 6; i++) kit.tube([-9 + i * .9, i * 1.9, -2], [-9 + i * .9, i * 1.9, 2], .2, .2, 0xb9bdbb, METAL, 4);
  kit.box(-2, 10.3, 0, 4.4, .5, 5, blue, PAINT); for (let i = 0; i < 7; i++) { const f = t => [t * 19, 10.4 * (1 - t) ** 1.25 + .9], [a, b] = f(i / 7), [c, d] = f((i + 1) / 7); kit.quad([a, b, 1.8], [c, d, 1.8], [c, d, -1.8], [a, b, -1.8], 0xb9c0c2, [.25, .9, 0]); for (const z of [-1, 1]) kit.quad([a, b - .3, z * 2], [c, d - .3, z * 2], [c, d + 1.2, z * 2], [a, b + 1.2, z * 2], red, PAINT); }
  at(kit, cx + 34, cy + 26, 0, -10); for (const x of [-15, 0, 15]) for (const z of [-5, 5]) kit.tube([x, 0, z], [x, 15, 0], .42, .42, blue, PAINT, 6); kit.tube([-15.5, 15, 0], [15.5, 15, 0], .42, .42, blue, PAINT, 6); for (const x of [-10.5, -4.5, 4.5, 10.5]) { const w = rng.range(-1.2, 1.2); for (const q of [-1.3, 1.3]) kit.tube([x + q, 15, 0], [x + q, 3, w], .1, .1, 0x777777, METAL, 3); kit.box(x, 2.9, w, 3, .4, 1.3, 0x3a332c, RUBBER); }
  at(kit, cx - 28, cy - 32, 0, 8); kit.box(0, .5, 0, 30, 1.2, 24, 0xa9a59a, STONE); kit.box(0, .85, 0, 27.6, .7, 21.6, 0xcdb78c, STONE);
  at(kit, cx + 36, cy - 26, 0, 0); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; kit.tube([Math.cos(a) * 11, 0, Math.sin(a) * 11], [Math.cos(a) * 11, 14, Math.sin(a) * 11], .6, .6, 0x7a5a3a, WOOD, 6); const b = a + Math.PI / 3; kit.tri([Math.cos(a) * 16, 13, Math.sin(a) * 16], [0, 21, 0], [Math.cos(b) * 16, 13, Math.sin(b) * 16], i % 2 ? 0x6d4a35 : 0x75503a, MATTE); } kit.box(0, 2.9, 0, 12, .7, 2.6, 0x8a6a46, WOOD); kit.box(0, 4.6, -7, 12, .6, 3, 0x8a6a46, WOOD);
  for (const [dx, dy, h] of [[-4, 50, 180], [30, 56, 180], [-66, 0, 90], [66, 8, -90]]) { at(kit, cx + dx, cy + dy, 0, h); kit.box(0, 2.9, 0, 11, .5, 2.8, 0x8a6a46, WOOD); kit.box(0, 5, -1.5, 11, 2.2, .4, 0x8a6a46, WOOD); for (const x of [-4, 4]) kit.box(x, 1.4, 0, .6, 2.8, 2.4, 0x3b3f40, PAINT); }
}
