import * as THREE from "three";
import { GROUND } from "../sites.js";
import { addVehicle, VEHICLE_LENGTH } from "./figures.js";
import { LANE } from "./plan.js";
import { Kit, LAMP, MATTE, METAL, PAINT, RAD, clamp, random, smooth } from "./util.js";

// A closed lane: { points, s, length }. Traffic keeps left and turns clockwise in the bulbs.
function closed(points) {
  const list = points.filter((p, i) => !i || Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) > .3), s = [0];
  for (let i = 1; i <= list.length; i++) { const a = list[i - 1], b = list[i % list.length]; s.push(s[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  return { points: list, s, length: s.at(-1) };
}
function poseAt(path, d) {
  d = (d % path.length + path.length) % path.length; let lo = 0, hi = path.points.length;
  while (hi - lo > 1) { const m = lo + hi >> 1; path.s[m] <= d ? lo = m : hi = m; }
  const a = path.points[lo], b = path.points[(lo + 1) % path.points.length], t = (d - path.s[lo]) / (path.s[lo + 1] - path.s[lo] || 1);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
const arcTo = (out, x, y, r, a0, a1) => { const n = Math.ceil(Math.abs(a1 - a0) / 8); for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * RAD; out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } };
// Enter and leave a bulb on an east-west road with easy curves. `dir` +1 is the east end.
function bulb(out, x, y, dir) {
  const R = 22, p0 = [x - dir * 48, y + dir * LANE], p3 = [x - dir * 48, y - dir * LANE], a = 128;
  const ease = (from, to) => { for (let i = 0; i <= 8; i++) { const t = i / 8, k = t * t * (3 - 2 * t); out.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * k]); } };
  const entry = [x + Math.cos((dir > 0 ? a : a + 180) * RAD) * R, y + Math.sin((dir > 0 ? a : a + 180) * RAD) * R], exit = [x + Math.cos((dir > 0 ? -a : 180 - a) * RAD) * R, y + Math.sin((dir > 0 ? -a : 180 - a) * RAD) * R];
  ease(p0, entry); dir > 0 ? arcTo(out, x, y, R, a, -a) : arcTo(out, x, y, R, a + 180, 180 - a); ease(exit, p3);
}
const loopPath = ([[x0, y], [x1]]) => { const out = []; bulb(out, x1, y, 1); bulb(out, x0, y, -1); return closed(out); };
function viaPath(plan) { // inner street, over the crossing, along the front road and back
  const out = [], x = plan.crossings[0].x, [bx, by] = plan.bulbs[4], [ex, ey] = plan.bulbs[1], r = 11;
  bulb(out, bx, by, -1);
  arcTo(out, x + LANE - r, by + LANE - r, r, 90, 0); arcTo(out, x + LANE + r, ey + LANE + r, r, 180, 270);
  bulb(out, ex, ey, 1);
  arcTo(out, x - LANE + r + 6, ey - LANE + r + 6, r + 6, 270, 180); arcTo(out, x - LANE - 6, by - LANE - 6, 6, 0, 90);
  return closed(out);
}

export function createTraffic(ctx, plan, network, props) {
  const group = new THREE.Group(), rng = random(88), geometries = [], vehicles = [], limits = [[], [], []];
  const paths = plan.routes.map(route => route.via ? viaPath(plan) : loopPath(route.loop));
  const crossing = plan.crossings[0];
  const fleet = plan.kerbed.length ? [["bus", 0, .06], ["taxi", 0, .17, null], ["keitruck", 0, .4], ["van", 0, .66, 0xe9eaea], ["truck", 1, .1], ["wagon", 1, .36, 0x24405f], ["kei", 1, .68, 0x8fb0b8], ["sedan", 2, .08, 0x9ea3a6], ["post", 2, .3], ["kei", 2, .55, 0xd5b9a2], ["taxi", 2, .8]] : [["bus", 0, .05], ["taxi", 0, .3], ["kei", 0, .55, 0x8fb0b8], ["keitruck", 0, .8]];
  const cache = new Map();
  for (const [type, route, at, paint] of fleet) {
    const id = `${type}${paint}`; if (!cache.has(id)) { const kit = new Kit(); addVehicle(kit, type, rng, paint ?? undefined); const g = kit.build(38); cache.set(id, g); geometries.push(g); }
    const mesh = new THREE.Mesh(cache.get(id), props.material); mesh.castShadow = mesh.receiveShadow = true; mesh.rotation.order = "YZX"; group.add(mesh);
    vehicles.push({ mesh, path: paths[route], route, s: paths[route].length * at, speed: 40, cruise: type === "bus" || type === "truck" ? 44 : type === "keitruck" ? 47 : rng.range(50, 60), length: VEHICLE_LENGTH[type], stuck: 0, x: 0, y: 0, ux: 1, uy: 0 });
  }
  if (crossing) { const path = paths[2]; for (let i = 0; i < path.length; i += 1) { const [, y] = poseAt(path, i), [, next] = poseAt(path, i + 1), [x] = poseAt(path, i); if (Math.abs(x - crossing.x) > 14) continue; if (y > crossing.north + 36 && next <= crossing.north + 36 || y < crossing.south - 36 && next >= crossing.south - 36) limits[2].push(i); } }
  const place = v => {
    const half = v.length * .31, [fx, fy] = poseAt(v.path, v.s + half), [rx, ry] = poseAt(v.path, v.s - half), h = (x, y) => crossing && Math.abs(x - crossing.x) < 24 && Math.abs(y - crossing.y) < 90 ? crossing.height(y) : GROUND;
    const hf = h(fx, fy), hr = h(rx, ry), l = Math.hypot(fx - rx, fy - ry) || 1; v.x = (fx + rx) / 2; v.y = (fy + ry) / 2; v.ux = (fx - rx) / l; v.uy = (fy - ry) / l;
    v.mesh.position.set(v.x, (hf + hr) / 2 + .12, -v.y); v.mesh.rotation.set(0, Math.atan2(fy - ry, fx - rx), Math.atan2(hf - hr, l));
  };
  vehicles.forEach(place);

  // Headlight pools, drawn just above the road.
  const beamMaterial = new THREE.MeshBasicMaterial({ map: props.glow, color: 0xffe9c0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const beams = new THREE.InstancedMesh(new THREE.PlaneGeometry(52, 26).rotateX(-Math.PI / 2), beamMaterial, vehicles.length); beams.frustumCulled = false; group.add(beams); geometries.push(beams.geometry);

  let arms = null, gates = [], alarm = 0, closing = 0, flash = 0;
  if (crossing) {
    const kit = new Kit(), still = new Kit(), L = crossing.half + 3.4; // one arm covers a lane
    for (let i = 0; i < 7; i++) kit.tube([i * L / 7, 0, 0], [(i + 1) * L / 7, 0, 0], .34 - i * .018, .33 - i * .018, i % 2 ? 0x17181a : 0xe7b61c, PAINT, 6, i === 6); kit.box(-2.4, 0, 0, 4, 1.5, 1, 0x2b2e30, PAINT); for (let i = 2; i < 7; i += 2) kit.box(i * L / 7, -.1, .42, .6, .6, .25, 0xd02020, [.3, 0, LAMP.crossingA]);
    gates = [[-1, crossing.south - 23, 1], [1, crossing.south - 23, -1], [-1, crossing.north + 23, 1], [1, crossing.north + 23, -1]].map(([s, y]) => ({ x: crossing.x + s * (crossing.half + 4.6), y, s }));
    for (const g of gates) {
      const base = GROUND, k = still.at(g.x, g.y, base, g.y < crossing.y ? -90 : 90); k.box(0, 4.6, 0, 2.6, 10, 2.8, 0xd7a91f, PAINT); k.box(0, .2, 0, 4, 1.6, 4, 0x9b978c, MATTE); k.box(0, 8.3, 0, 2.7, .9, 2.9, 0x1a1b1c, PAINT);
      if ((g.y < crossing.y ? -1 : 1) !== g.s) continue; // alarm stands on the driver's left
      still.at(g.x, g.y, base, g.y < crossing.y ? -90 : 90); const sx = 4.2, H = 30; k.tube([sx, 0, 0], [sx, H, 0], .55, .5, 0x1a1b1c, PAINT, 8, true); for (let i = 0; i < 7; i++) k.tube([sx, 2 + i * 4, 0], [sx, 4 + i * 4, 0], .6, .6, 0xe7b61c, PAINT, 8);
      for (const face of [1, -1]) { for (const r of [.62, -.62]) { const m = new THREE.Matrix4().makeRotationX(r).setPosition(sx + .7 * face, 27, 0); k.within(m, () => { for (let i = 0; i < 6; i++) k.box(0, 0, -5 + i * 2, .3, 1.5, 2, i % 2 ? 0x17181a : 0xe7b61c, PAINT); }); }
        k.box(sx + .2 * face, 20, 0, .8, 1, 8, 0x1a1b1c, PAINT); for (const [z, ch] of [[-2.7, LAMP.crossingA], [2.7, LAMP.crossingB]]) { k.tube([sx + .4 * face, 20, z], [sx + .9 * face, 20, z], 2, 2, 0x141516, PAINT, 14, true); k.tube([sx + .9 * face, 20, z], [sx + 1.15 * face, 20, z], 1.15, 1.05, 0xd01414, [.2, 0, ch], 12, true); } k.box(sx + .5 * face, 15, 0, 1, 2.6, 5, 0x17181a, PAINT); k.box(sx + 1.05 * face, 15, 0, .1, 1.2, 3.4, 0x7e1414, [.3, 0, LAMP.crossingA]); }
      k.tube([sx, H, 0], [sx, H + 2, 0], 1, .7, 0x8f9492, METAL, 8, true);
      still.at(g.x + g.s * 7, g.y, base, 0); k.box(0, 6, 0, 5, 12, 4, 0xb9bdb7, PAINT); k.box(0, 12.2, 0, 5.6, .5, 4.6, 0xa3a7a1, PAINT);
    }
    const g = kit.build(), fixed = new THREE.Mesh(still.build(), props.material); fixed.castShadow = fixed.receiveShadow = true;
    arms = new THREE.InstancedMesh(g, props.material, 4); arms.castShadow = true; arms.frustumCulled = false; group.add(fixed, arms); geometries.push(g, fixed.geometry);
  }

  const matrix = new THREE.Matrix4(), yaw = new THREE.Matrix4(), lift = new THREE.Matrix4();
  function signals(dt, state) {
    let warn = false;
    for (const train of state.trains) {
      const cars = train.consist.cars; if (!cars.length || cars[0].object.position.y > 12) continue;
      for (const car of cars) if (Math.hypot(car.object.position.x - crossing.x, -car.object.position.z - crossing.y) < 88) warn = true;
      if (Math.abs(train.speed) < 6) continue;
      const lead = train.speed > 0 ? cars[0] : cars.at(-1), behind = train.speed > 0 ? 0 : train.consist.length, a = train.path.at(behind), h = (a.h + (train.speed > 0 ? 0 : 180)) * RAD, dx = crossing.x - a.x, dy = crossing.y - a.y, distance = Math.hypot(dx, dy);
      if (lead && distance < Math.max(170, Math.abs(train.speed) * 5.5) && dx * Math.cos(h) + dy * Math.sin(h) > distance * .3) warn = true;
    }
    alarm = warn ? 1.4 : Math.max(0, alarm - dt); const on = warn || alarm > 1.1; flash += dt; closing = clamp(closing + (on && flash > 0 ? dt / 2.6 : -dt / 2.2), on ? -.35 : 0, 1); if (on && closing === 0) closing = -.35;
    const beat = Math.floor(state.time * 2.2) % 2, l = props.lamps.value; l[LAMP.crossingA] = on && beat ? 7 : 0; l[LAMP.crossingB] = on && !beat ? 7 : 0;
    const angle = 84 * (1 - smooth(0, 1, closing));
    gates.forEach((g, i) => arms.setMatrixAt(i, matrix.makeTranslation(g.x, GROUND + 8.4, -g.y).multiply(yaw.makeRotationY(g.s < 0 ? 0 : Math.PI)).multiply(lift.makeRotationZ(angle * RAD)))); arms.instanceMatrix.needsUpdate = true;
    return on || closing > .25;
  }

  return {
    group, vehicles,
    update(dt, state) {
      const shut = crossing ? signals(dt, state) : false;
      vehicles.forEach((v, i) => {
        let room = 1e3; const front = v.length / 2;
        for (const limit of limits[v.route]) { const d = ((limit - v.s - front) % v.path.length + v.path.length) % v.path.length; if (shut && d < 130) room = Math.min(room, d); }
        for (const [j, o] of vehicles.entries()) {
          if (o === v || Math.hypot(o.x - v.x, o.y - v.y) > 170) continue;
          const same = o.ux * v.ux + o.uy * v.uy > .5; if (!same && (j > i || v.stuck > 4)) continue;
          if (same && v.stuck > 14 && j > i) continue;
          for (let d = front + 2; d < front + 75; d += 5) { const [x, y] = poseAt(v.path, v.s + d), dx = x - o.x, dy = y - o.y, along = dx * o.ux + dy * o.uy, across = Math.abs(dy * o.ux - dx * o.uy); if (along > -o.length / 2 - 2 && along < o.length / 2 + (same ? 2 : 4 + o.speed * .9) && across < 9) { room = Math.min(room, d - front - 9); break; } }
        }
        const [ax, ay] = poseAt(v.path, v.s + front + 14), [bx, by] = poseAt(v.path, v.s + front + 24), bend = Math.abs((bx - ax) * v.uy - (by - ay) * v.ux) / 10;
        const target = Math.min(v.cruise * (1 - .5 * clamp(bend * 1.4)), room < 1e3 ? Math.sqrt(Math.max(0, room - 2) * 2 * 42) : 1e3);
        v.speed = target < v.speed ? Math.max(target, v.speed - 130 * dt) : Math.min(target, v.speed + 26 * dt); v.stuck = v.speed < 2 && !shut ? v.stuck + dt : 0;
        v.s = (v.s + v.speed * dt) % v.path.length; place(v);
      });
      const night = Math.max(smooth(17.1, 18.3, state.hour), smooth(6.4, 5.4, state.hour)); beams.visible = night > .01; beamMaterial.opacity = night * .16;
      if (beams.visible) { vehicles.forEach((v, i) => beams.setMatrixAt(i, matrix.makeRotationY(Math.atan2(v.uy, v.ux)).setPosition(v.x + v.ux * (v.length / 2 + 24), v.mesh.position.y + .6, -v.y - v.uy * (v.length / 2 + 24)))); beams.instanceMatrix.needsUpdate = true; }
    },
    dispose() { geometries.forEach(g => g.dispose()); beamMaterial.dispose(); beams.dispose(); arms?.dispose(); },
  };
}
