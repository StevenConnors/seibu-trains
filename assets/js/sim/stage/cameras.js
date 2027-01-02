import * as THREE from "three";
import { footprints } from "../scenery/structures/index.js";
import { ROOM, GROUND, clamp, random, smooth } from "./space.js";
import { TOUR } from "./tour.js";

const RAD = Math.PI / 180;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const toWorld = (pose, up = 0) => V(pose.x, pose.z + up, -pose.y);
const headingOf = pose => V(Math.cos(pose.h * RAD), 0, -Math.sin(pose.h * RAD));
const decay = (dt, seconds) => 1 - Math.exp(-dt / seconds);

// A camera is a pose { position, target, fov, focus (mm along the lens axis), pupil (lens
// opening, mm) }. Each mode returns one per frame; the rig blends, limits and applies it.
export function createCameras(ctx) {
  const { camera, canvas } = ctx;
  const pose = { position: V(-900, 900, 1700), target: V(), fov: 35, focus: 1800, pupil: 6 };
  const rig = { mode: "table", options: {}, pose, tour: null, onChange: null, get moving() { return Boolean(blend); } };
  const orbit = { target: V(0, 0, 40), yaw: -.42, pitch: .46, distance: 2300, want: { target: V(0, 0, 40), yaw: -.42, pitch: .46, distance: 2300 } };
  const offset = { yaw: 0, pitch: 0, zoom: 1, want: { yaw: 0, pitch: 0, zoom: 1 } };
  let clock = 0, blend = null, memory = {}, aspect = 16 / 9;

  const board = () => ctx.network?.layout.board ?? { width: 2730, depth: 1820 };
  const trains = () => ctx.ops?.trains ?? [];
  const length = train => train.consist.length;
  function findTrain(wanted) {
    const list = trains();
    for (const item of [wanted].flat()) { const found = list.find(train => train === item || train.id === item); if (found) return found; }
    return list.find(train => !train.parked) ?? list[0];
  }
  // Rail ahead of the train's nose, without disturbing its path.
  function ahead(train, distance) {
    const path = train.path;
    if (distance <= 0) return path.at(-distance);
    let step = path.steps.at(-1), s = path.front + distance;
    for (const passed of path.steps.slice(0, -1)) s -= passed.edge.length;
    while (s > step.edge.length) { const next = path.follow(step, true); if (!next) { s = step.edge.length; break; } s -= step.edge.length; step = next; }
    const { points, length: size } = step.edge, along = clamp(step.direction > 0 ? s : size - s, 0, size);
    let i = 1; while (i < points.length - 1 && points[i].s < along) i++;
    const a = points[i - 1], b = points[i], f = (along - a.s) / (b.s - a.s || 1), mix = key => a[key] + (b[key] - a[key]) * f;
    const flip = step.direction < 0;
    return { x: mix("x"), y: mix("y"), z: mix("z"), h: mix("h") + (flip ? 180 : 0), cant: mix("cant") * (flip ? -1 : 1) };
  }

  // Tripod spots: near the line, clear of other track, buildings and viaduct legs.
  let clearFor = null, clear = null;
  function isClear(x, y, z, own) {
    if (clearFor !== ctx.network) {
      clearFor = ctx.network;
      clear = { points: ctx.network.edges.flatMap(edge => edge.points.filter((_, i) => i % 3 === 0)), buildings: footprints(ctx.network.layout) ?? [] };
    }
    for (const p of clear.points) {
      const reach = Math.abs(p.z - own) < 5 ? 21 : 34;
      if (Math.abs(p.x - x) < reach && Math.abs(p.y - y) < reach && Math.hypot(p.x - x, p.y - y) < reach) return false;
    }
    return !clear.buildings.some(b => {
      const a = -(b.h ?? 0) * RAD, dx = x - b.x, dy = y - b.y;
      return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) < b.w / 2 + 14 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) < b.d / 2 + 14;
    });
  }
  function findTripod(train, { lead = 0, low = false } = {}) {
    const next = random(Math.round((memory.cuts = (memory.cuts ?? 0) + 1) * 97 + train.id.charCodeAt(train.id.length - 1) * 13));
    let best = null;
    for (let d = lead || 340; d <= (lead || 340) + 320; d += 40) for (const side of [-1, 1]) for (const out of [30, 42, 56, 74, 96]) {
      const rail = ahead(train, d), way = headingOf(rail), at = toWorld(rail).addScaledVector(V(way.z, 0, -way.x), side * out);
      const height = low ? 9 + next() * 5 : 12 + next() * 26;
      if (!isClear(at.x, -at.z, 0, rail.z)) continue;
      // Prefer the sunny (window, -x) side, a close but not cramped stance and a short wait.
      const score = next() * .5 + (side * way.z < 0 ? .35 : 0) - Math.abs(out - (low ? 60 : 74)) / 90 - Math.abs(d - (lead || 420)) / 500;
      if (!best || score > best.score) best = { score, position: V(at.x, Math.max(rail.z + height, GROUND + 9), at.z), low };
    }
    const fallback = toWorld(ahead(train, 420), 90).add(V(-90, 0, 90));
    return best ?? { position: fallback, low };
  }

  const modes = {
    orbit() {
      const { target, yaw, pitch, distance } = orbit;
      const c = Math.cos(pitch);
      return { position: V(Math.sin(yaw) * c, Math.sin(pitch), Math.cos(yaw) * c).multiplyScalar(distance).add(target), target: target.clone(), fov: 32, pupil: clamp(distance * .012, 2.2, 8) };
    },
    table() {
      const k = board().width / 2730, drift = Math.sin(clock * .11) * .05;
      const yaw = -.47 + drift, reach = 2060 * (.35 + .65 * k);
      return { position: V(Math.sin(yaw) * reach, 760 * (.4 + .6 * k), Math.cos(yaw) * reach), target: V(40 * k, -20, 70 * k), fov: 37, pupil: 6 };
    },
    follow(dt, options) {
      const train = findTrain(options.train); if (!train) return modes.table(dt, {});
      const lead = ahead(train, 20), middle = train.path.at(Math.min(length(train) * .32, 150)), way = headingOf(lead).add(headingOf(middle)).normalize();
      const turn = Math.atan2(way.x, way.z);
      if (memory.turn === undefined) memory.turn = turn;
      memory.turn += Math.atan2(Math.sin(turn - memory.turn), Math.cos(turn - memory.turn)) * decay(dt, 1.4);
      const side = options.side ?? (memory.side ??= Math.sin(turn + Math.PI / 2) < 0 ? 1 : -1);
      const reach = (options.distance ?? 320) * offset.zoom, yaw = memory.turn + side * (Math.PI / 2 - (options.yaw ?? .7)) + offset.yaw;
      const pitch = clamp(Math.atan2((options.height ?? 92), options.distance ?? 320) + offset.pitch, .06, 1.35);
      const target = toWorld(middle, 11);
      return { position: target.clone().add(V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(reach)), target, fov: options.fov ?? 30, pupil: 2.6 };
    },
    cab(dt, options) {
      const train = findTrain(options.train); if (!train) return modes.table(dt, {});
      const nose = train.path.at(0), way = headingOf(nose), far = toWorld(ahead(train, 190), 9);
      const position = toWorld(nose, options.height ?? 20).addScaledVector(way, options.forward ?? 3.5);
      const look = position.clone().addScaledVector(way, 190); look.y -= 11;
      look.lerp(far, .45);
      memory.look ??= look.clone().sub(position);
      memory.look.lerp(look.sub(position), decay(dt, .35));
      return { position, target: position.clone().add(memory.look), fov: 50, pupil: .35, focusAt: 170, roll: -(nose.cant ?? 0) * RAD * .9, tight: true };
    },
    trackside(dt, options) {
      const train = findTrain(options.train); if (!train) return modes.table(dt, {});
      if (!memory.spot) { memory.spot = options.spot ? { position: V(...options.spot) } : findTripod(train, options); memory.began = clock; memory.aim = null; }
      const { position } = memory.spot, nose = toWorld(train.path.at(0), 11);
      const gone = nose.clone().sub(position).dot(headingOf(train.path.at(0)));
      const behind = gone < -40 ? 12 : clamp(12 + (gone + 40) * .8, 12, length(train) * .8);
      const aim = toWorld(train.path.at(behind), memory.spot.low ? 15 : 11);
      memory.aim ? memory.aim.lerp(aim, decay(dt, .16)) : memory.aim = aim;
      const range = position.distanceTo(memory.aim), still = clock - memory.began;
      if (!options.hold && !options.spot && (gone > length(train) + 330 || still > 16 || (still > 5 && Math.abs(train.speed) < 1))) memory.next = true;
      if (memory.next) { memory.next = false; memory.spot = null; return modes.trackside(dt, options); }
      return { position: position.clone(), target: memory.aim.clone(), fov: options.fov ?? clamp(3900 / range + 18, 22, 52), pupil: clamp(range * .0065, .7, 2.2), tight: true };
    },
    drone(dt, options) {
      const { width, depth } = board(), t = (options.start ?? 0) + clock * .045 * (options.speed ?? 1);
      const position = V(-Math.cos(t) * width * .47, 330 + Math.sin(t * 1.7) * 130, Math.sin(t) * depth * .62 + 120);
      return { position, target: V(Math.cos(t * 1.3 + .4) * width * .15, 0, Math.sin(t * .8) * depth * .14), fov: 34, pupil: 5.5 };
    },
    station(dt, options) {
      const station = ctx.network?.layout.stations.find(item => item.id === options.station) ?? ctx.network?.layout.stations[0];
      if (!station) return modes.trackside(dt, options);
      const train = findTrain(options.train), { center, length: size } = station;
      const way = headingOf(center), middle = toWorld({ ...center, z: 0 });
      if (memory.end === undefined) {
        // Stand at the end the train will stop at, looking back down the platform.
        memory.end = options.end ?? (train && headingOf(train.path.at(0)).dot(way) < 0 ? -1 : 1);
      }
      const out = V(way.z, 0, -way.x), end = memory.end;
      const position = middle.clone().addScaledVector(way, end * (size / 2 + 96)).addScaledVector(out, options.across ?? 7); position.y = options.height ?? 27;
      const target = middle.clone().addScaledVector(way, end * (size / 2 - 150)).addScaledVector(out, -6); target.y = 12;
      position.addScaledVector(way, -end * smooth(0, 12, clock) * 22);
      let focusAt = position.distanceTo(target);
      if (train) { const nose = toWorld(train.path.at(0)).sub(position), depth = -nose.dot(way) * end; if (depth > 60 && depth < size && Math.abs(nose.dot(out)) < 70) focusAt = depth; }
      memory.focus = (memory.focus ?? focusAt) + (focusAt - (memory.focus ?? focusAt)) * decay(dt, .5);
      return { position, target, fov: options.fov ?? 27, pupil: 1.5, focusAt: memory.focus, tight: true };
    },
    pose(dt, options) { return { ...options, position: options.position.clone(), target: options.target.clone() }; },
    path(dt, { path, seconds }) {
      const at = clamp(clock / seconds, 0, 1), eased = (at * .55 + at * at * (3 - 2 * at) * .45) * (path.length - 1);
      const i = Math.min(Math.floor(eased), path.length - 2), f = eased - i, mix = (a, b) => a + (b - a) * f;
      memory.keys ??= path.map(key => ({ ...key, p: V(...resolve(key.p)), t: V(...resolve(key.t)) }));
      const a = memory.keys[i], b = memory.keys[i + 1];
      const spline = key => new THREE.CatmullRomCurve3(memory.keys.map(item => item[key])).getPoint(eased / (path.length - 1));
      return { position: path.length > 2 ? spline("p") : a.p.clone().lerp(b.p, f), target: path.length > 2 ? spline("t") : a.t.clone().lerp(b.t, f), fov: mix(a.fov, b.fov), pupil: mix(a.pupil, b.pupil), focusAt: typeof a.focus === "number" ? mix(a.focus, b.focus) : undefined, tight: true };
    },
  };

  const scout = {
    train: id => toWorld(findTrain(id).path.at(0)).toArray(),
    piece: item => { const piece = ctx.network.pieces.find(entry => entry.item === item); return toWorld({ ...piece.edges[0].points[piece.edges[0].points.length >> 1] }).toArray(); },
    // Offsets along x, up and towards the front edge, from where the truss crosses the main line.
    bridge(dx, up, dz) {
      const spans = ctx.network.pieces.filter(piece => piece.def.deck === "truss");
      const front = piece => piece.edges[0].points[piece.edges[0].points.length >> 1].y;
      const truss = spans.sort((a, b) => front(a) - front(b))[0];
      if (!truss) return [dx, up, dz];
      const points = truss.edges[0].points, middle = points[points.length >> 1];
      return [middle.x + dx, up, -middle.y + dz];
    },
    // Offsets along, up and sideways from the nose of the first stabled train.
    parked(along, up, across) {
      const train = trains().find(item => item.parked) ?? findTrain(), nose = train.path.at(0), way = headingOf(nose);
      return toWorld(nose).addScaledVector(way, along).add(V(-way.z * across, up, way.x * across)).toArray();
    },
  };
  function resolve(value) { return typeof value === "function" ? value(scout) : value; }

  function limit(next) {
    const p = next.position, { width, depth } = board(), margin = 90;
    p.x = clamp(p.x, ROOM.x0 + margin, ROOM.x1 - margin); p.z = clamp(p.z, ROOM.z0 + margin, ROOM.z1 - margin); p.y = Math.min(p.y, ROOM.ceiling - margin);
    const over = Math.abs(p.x) < width / 2 + 40 && Math.abs(p.z) < depth / 2 + 40;
    p.y = Math.max(p.y, over ? GROUND + 6 : ROOM.floor + 120);
  }
  function apply(next) {
    limit(next);
    camera.position.copy(next.position);
    camera.up.set(0, 1, 0); camera.lookAt(next.target);
    if (next.roll) camera.rotateZ(next.roll);
    // Portrait phones get a taller lens so the subject keeps its width.
    const tan = Math.tan(next.fov * RAD / 2) * (aspect < 1.5 ? (1.5 / aspect) ** .62 : 1);
    camera.fov = Math.atan(tan) / RAD * 2;
    // and the subject rides above the control sheet that covers the lower third.
    if (aspect < .8) camera.rotateX(-Math.atan(tan * .3));
    // Pull the near plane as far out as the surroundings allow, to keep depth precise.
    const { width, depth } = board(), p = next.position;
    const gap = Math.hypot(Math.max(Math.abs(p.x) - width / 2, 0), Math.max(p.y - 125, 0), Math.max(Math.abs(p.z) - depth / 2, 0));
    camera.near = clamp(gap * .5, 1, 60); camera.far = 32000;
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    const forward = camera.getWorldDirection(V());
    Object.assign(pose, { position: next.position.clone(), target: next.target.clone(), fov: next.fov, pupil: next.pupil ?? 4, focus: Math.max(next.focusAt ?? next.target.clone().sub(next.position).dot(forward), 15) });
  }

  rig.set = (mode, options = {}) => {
    if (!modes[mode]) mode = "table";
    const cuts = options.cut ?? (ctx.capture || ["cab", "trackside", "station", "pose", "path"].includes(mode) || ["cab", "trackside", "station"].includes(rig.mode));
    blend = cuts ? null : { from: { ...pose, position: pose.position.clone(), target: pose.target.clone() }, at: 0, seconds: 1.6 };
    if (mode === "orbit" && !options.keep) {
      if (options.target) orbit.want.target.fromArray(options.target.toArray?.() ?? options.target);
      for (const key of ["yaw", "pitch", "distance"]) if (options[key] !== undefined) orbit.want[key] = options[key];
      Object.assign(orbit, { ...orbit.want, target: orbit.want.target.clone(), want: orbit.want });
    }
    rig.mode = mode; rig.options = options; clock = 0; memory = {};
    Object.assign(offset, { yaw: 0, pitch: 0, zoom: 1, want: { yaw: 0, pitch: 0, zoom: 1 } });
    rig.onChange?.(mode, options);
  };
  rig.setPose = ({ position, target, fov = 30, focus, aperture = 4 }) => {
    const vector = value => value.isVector3 ? value.clone() : V(...value);
    rig.set("pose", { position: vector(position), target: vector(target), fov, focusAt: focus, pupil: aperture, tight: true });
  };
  rig.startTour = (shots = TOUR) => { rig.tour = { shots, index: -1, left: 0, time: 0, seconds: shots.reduce((sum, shot) => sum + shot.seconds, 0) }; };
  rig.stopTour = () => { rig.tour = null; rig.onChange?.(rig.mode, rig.options); };
  // Returns the hour the film wants, or undefined when no tour is running.
  rig.updateTour = dt => {
    const tour = rig.tour; if (!tour) return undefined;
    tour.time += dt; tour.left -= dt;
    while (tour.left <= 1e-6) {
      const shot = tour.shots[++tour.index];
      if (!shot) { rig.tour = null; rig.set("table"); rig.onTourEnd?.(); return undefined; }
      tour.left += shot.seconds; rig.set(shot.path ? "path" : shot.mode, { ...shot, cut: true });
    }
    const shot = tour.shots[tour.index], f = 1 - tour.left / shot.seconds;
    return Array.isArray(shot.hour) ? shot.hour[0] + (shot.hour[1] - shot.hour[0]) * clamp(f, 0, 1) : shot.hour;
  };
  rig.update = dt => {
    clock += dt;
    const ease = decay(dt, .11), want = orbit.want;
    orbit.target.lerp(want.target, ease);
    for (const key of ["yaw", "pitch", "distance"]) orbit[key] += (want[key] - orbit[key]) * ease;
    for (const key of ["yaw", "pitch", "zoom"]) offset[key] += (offset.want[key] - offset[key]) * ease;
    const next = modes[rig.mode](dt, rig.options);
    if (blend) {
      blend.at += dt / blend.seconds;
      const f = smooth(0, 1, blend.at), { from } = blend;
      if (blend.at >= 1) blend = null;
      else {
        next.position.lerpVectors(from.position, next.position, f); next.target.lerpVectors(from.target, next.target, f);
        next.fov = from.fov + (next.fov - from.fov) * f; next.pupil = from.pupil + (next.pupil - from.pupil) * f;
      }
    }
    apply(next);
  };
  rig.resize = (width, height) => { aspect = width / height; };

  // Hands on: drag to turn, right-drag or two fingers to slide, wheel or pinch to zoom.
  const pointers = new Map(); let pinch = null;
  function grab() {
    if (rig.tour) rig.stopTour();
    if (["orbit", "follow", "cab"].includes(rig.mode)) return rig.mode !== "cab";
    const way = pose.position.clone().sub(pose.target), want = orbit.want;
    // Put the pivot on the layout, straight ahead, so letting go never jumps the view.
    const target = pose.position.clone().addScaledVector(way, -1);
    if (way.y > 5) { const k = clamp(pose.position.y / way.y, .05, 6); target.copy(pose.position).addScaledVector(way, -k); }
    want.target.copy(target); want.distance = pose.position.distanceTo(target);
    want.yaw = Math.atan2(way.x, way.z); want.pitch = Math.asin(clamp(way.y / way.length(), -1, 1));
    settle(); rig.set("orbit", { cut: false }); return true;
  }
  function settle() {
    const want = orbit.want, { width, depth } = board();
    want.distance = clamp(want.distance, 70, 2900 * Math.max(1, width / 2730)); want.pitch = clamp(want.pitch, .05, 1.5);
    want.target.x = clamp(want.target.x, -width / 2, width / 2); want.target.z = clamp(want.target.z, -depth / 2, depth / 2); want.target.y = clamp(want.target.y, 0, 90);
    // Keep the lens above the scenery: low angles are only for short distances.
    const floor = want.distance > 400 ? .1 : .05;
    want.pitch = Math.max(want.pitch, floor);
  }
  function turn(dx, dy) {
    const k = 2.6 / Math.min(canvas.clientHeight || 800, 900);
    if (rig.mode === "follow") { offset.want.yaw -= dx * k; offset.want.pitch = clamp(offset.want.pitch + dy * k, -.4, 1.1); return; }
    orbit.want.yaw -= dx * k; orbit.want.pitch += dy * k; settle();
  }
  function slide(dx, dy) {
    if (rig.mode !== "orbit") return;
    const k = 2 * orbit.distance * Math.tan(camera.fov * RAD / 2) / (canvas.clientHeight || 800), { yaw } = orbit;
    orbit.want.target.x -= (Math.cos(yaw) * dx + Math.sin(yaw) * dy * 1.3) * k; orbit.want.target.z -= (-Math.sin(yaw) * dx + Math.cos(yaw) * dy * 1.3) * k; settle();
  }
  function zoom(factor) {
    if (rig.mode === "follow") offset.want.zoom = clamp(offset.want.zoom * factor, .32, 4);
    else if (rig.mode === "orbit") { orbit.want.distance *= factor; settle(); }
  }
  const spread = () => { const [a, b] = [...pointers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(8, Math.hypot(a.x - b.x, a.y - b.y)) }; };
  const events = {
    pointerdown(event) { if (!grab()) return; pointers.set(event.pointerId, { x: event.clientX, y: event.clientY, pan: event.button === 2 || event.button === 1 || event.shiftKey }); try { canvas.setPointerCapture(event.pointerId); } catch {} pinch = pointers.size === 2 ? spread() : null; },
    pointermove(event) {
      const point = pointers.get(event.pointerId); if (!point) return;
      const dx = event.clientX - point.x, dy = event.clientY - point.y; point.x = event.clientX; point.y = event.clientY;
      if (pointers.size >= 2) { const now = spread(); if (pinch) { zoom(pinch.d / now.d); slide(now.x - pinch.x, now.y - pinch.y); } pinch = now; }
      else if (point.pan) slide(dx, dy); else turn(dx, dy);
    },
    pointerup(event) { pointers.delete(event.pointerId); pinch = null; },
    pointercancel(event) { pointers.delete(event.pointerId); pinch = null; },
    wheel(event) { event.preventDefault(); if (grab()) zoom(Math.exp(clamp(event.deltaY * (event.deltaMode ? 16 : 1), -160, 160) * .0016)); },
    contextmenu(event) { event.preventDefault(); },
  };
  for (const [name, handler] of Object.entries(events)) canvas.addEventListener(name, handler, { passive: false });
  rig.dispose = () => { for (const [name, handler] of Object.entries(events)) canvas.removeEventListener(name, handler); };
  return rig;
}
