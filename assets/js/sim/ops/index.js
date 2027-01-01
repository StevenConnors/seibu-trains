import { RailPath } from "../core/network.js";
import { buildBlocks, findSidings, nextStep, reversePath } from "./blocks.js";
import { SITES } from "../scenery/sites.js";

// Optional so that the headless check can run without three.js.
let poseBogies = null;
import("../trains/index.js").then(module => { poseBogies = module.poseBogies ?? null; }, () => {});

// Scale: 1 mm/s on the layout is 0.54 km/h at 1:150 (90 km/h = 167 mm/s).
export const KMH = 150 * 3600 / 1e6;
const TOP_SPEED = 241;            // 130 km/h with the controller fully open
const START_NOTCH = .06;          // motors do not turn below this
const ACCEL = 15, BRAKE = 19, EMERGENCY = 75, JERK = 16; // mm/s², mm/s³
const YARD_LIMIT = 65, TURNOUT_LIMIT = 84;
const STOP_SHORT = 26, BUFFER_GAP = 24;
const STEP = 1 / 30;

export const speedFor = throttle => throttle <= START_NOTCH ? 0 : TOP_SPEED * ((throttle - START_NOTCH) / (1 - START_NOTCH)) ** 1.12;

// Owns trains, throttles, turnouts, station stops and collision protection.
//
// train: { id, spec, consist, path, throttle 0..1, speed mm/s, odometer, parked,
//   state, doors 0..1, doorSide, reversed, stopsAt Set, task, waitingFor }
// state: "running" | "stopped" | "station" | "signal" | "buffer" | "parked" | "shunting"
export function createOperations(ctx, network) {
  const switches = new Map(), trains = [], listeners = new Set();
  const pending = new Map(), marks = new Map(), platformEdges = new Set();
  for (const station of network.layout.stations ?? []) markStation(station);
  const { blocks, of: blockOf } = buildBlocks(network, platformEdges);
  const sidings = findSidings(network);
  const yardEdges = new Set(sidings.flatMap(siding => siding.steps.slice(1).map(step => step.edge)));
  const crossings = findCrossings();
  let clock = 0, signalsFor = null, signalMap = [];

  const emit = (type, train, detail) => { for (const listener of listeners) listener({ type, train, ...detail }); };
  const random = seeded(7);

  const ops = {
    trains, switches, pending, blocks, sidings, crossings, blockOf, speedFor, topSpeed: TOP_SPEED,
    on(listener) { listeners.add(listener); return () => listeners.delete(listener); },

    // False when the turnout is locked by a train.
    setTurnout(pieceIndex, route) {
      const piece = network.pieces[pieceIndex], block = blockOf.get(piece?.edges[0]);
      if (!block?.piece || ops.turnoutLocked(pieceIndex)) return false;
      if ((switches.get(pieceIndex) ?? "through") !== route) { switches.set(pieceIndex, route); emit("turnout", null, { pieceIndex, route }); }
      return true;
    },
    // Throws the turnout now, or as soon as the train holding it has cleared it.
    // True when it moved at once.
    requestTurnout(pieceIndex, route) {
      pending.delete(pieceIndex);
      if ((switches.get(pieceIndex) ?? "through") === route || ops.setTurnout(pieceIndex, route)) return true;
      pending.set(pieceIndex, route);
      return false;
    },
    turnoutLocked: pieceIndex => Boolean(blockOf.get(network.pieces[pieceIndex].edges[0]).holder),

    // Throws when the train would stand on occupied track.
    add(spec, consist) {
      const piece = network.chains[spec.at.chain]?.[spec.at.piece];
      const edge = piece?.edges.find(item => item.route === spec.at.route);
      if (!edge) throw new Error(`No track at ${JSON.stringify(spec.at)}`);
      const path = layTrain(edge, spec.direction ?? 1, consist.length, Boolean(spec.parked), spec.at.s);
      const under = [...new Set(path?.steps.map(step => blockOf.get(step.edge)) ?? [])];
      if (!path || under.some(block => block.holder)) throw new Error("No free track for this train");
      const train = {
        id: spec.id, spec, consist, path, throttle: spec.parked ? 0 : spec.speed ?? .45, speed: 0, accel: 0, odometer: 0,
        parked: Boolean(spec.parked), state: spec.parked ? "parked" : "stopped", doors: 0, doorSide: 0, dwell: 0, reversed: false,
        stopsAt: new Set(spec.stops ?? []), ahead: [], served: null, task: null, reverseRequested: false, braking: false, lastStop: null,
      };
      for (const block of under) block.holder = train;
      trains.push(train);
      pose(train);
      emit("added", train);
      return train;
    },
    remove(train) {
      const index = trains.indexOf(train);
      if (index < 0) return;
      trains.splice(index, 1);
      for (const block of blocks) if (block.holder === train) block.holder = null;
      emit("removed", train);
    },

    setThrottle(train, value) {
      train.braking = false;
      train.throttle = Math.min(1, Math.max(0, value));
      if (train.parked && train.throttle > START_NOTCH) train.parked = false;
    },
    // Full brake application; the controller returns to zero.
    stop(train) { train.throttle = 0; train.braking = true; },
    // Takes effect once the train stands still.
    reverse(train) { if (train.task?.out) return; train.reverseRequested = !train.reverseRequested; if (train.speed === 0) applyReverse(train); },

    // Sends a parked train out to the main line. Returns { ok, reason }. Where the
    // yard faces the traffic, the train draws out past the throat and sets off the
    // other way, waiting in its siding until there is room to do so.
    dispatch(train, throttle = .45) {
      if (!train.parked) return { ok: false, reason: "running" };
      const outward = walk(train, 40).some(step => step.edge.piece.def.kind === "turnout" && !step.facing) || !walk(train, 400).ended;
      if (!outward) applyReverse(train);
      const out = drawOut(train);
      if (!out && opposing(train)) { if (!outward) applyReverse(train); return { ok: false, reason: "opposing" }; }
      train.parked = false; train.throttle = throttle; train.task = out;
      if (!train.stopsAt.size && !train.spec.stops) for (const station of network.layout.stations ?? []) train.stopsAt.add(station.id);
      emit("dispatched", train);
      return { ok: true };
    },
    // Brings a running train into a free siding and parks it there.
    stable(train, sidingId) {
      if (train.parked || train.task) return { ok: false, reason: "busy" };
      const free = sidings.filter(siding => (!sidingId || siding.id === sidingId) && !blockOf.get(siding.edge).holder
        && !siding.steps.some(step => blockOf.get(step.edge).holder?.parked)
        && capacity(siding) >= train.consist.length && reaches(train, siding.throat));
      if (!free.length) return { ok: false, reason: sidings.some(siding => reaches(train, siding.throat)) ? "full" : "unreachable" };
      const siding = free.sort((a, b) => capacity(a) - capacity(b))[0];
      const approach = walk(train, 120).find(step => step.edge.piece === siding.throat);
      blockOf.get(siding.edge).holder = train;
      train.task = { siding, facing: Boolean(approach?.facing), phase: "approach", plan: approach?.facing ? siding.plan : null, resume: train.throttle };
      if (train.throttle < .3) train.throttle = .4;
      train.braking = false;
      emit("stabling", train, { siding: siding.id });
      return { ok: true, siding: siding.id };
    },
    cancelTask(train) { train.task = null; },

    // Where a train stands, as a partial spec for add().
    position(train) {
      const { edge, direction } = train.path.steps.at(-1);
      const local = train.path.front - train.path.steps.slice(0, -1).reduce((sum, step) => sum + step.edge.length, 0);
      return { at: { chain: edge.piece.chain, piece: network.chains[edge.piece.chain].indexOf(edge.piece), route: edge.route, s: direction > 0 ? local : edge.length - local }, direction };
    },

    // A free place for a train of this length, as a partial spec; null when full.
    findSlot(length, { parked } = {}) {
      const tries = [];
      if (parked !== false) for (const siding of sidings) tries.push({ edge: siding.edge, direction: siding.steps.at(-1).direction, parked: true });
      if (parked !== true) for (const edge of network.edges) if (!yardEdges.has(edge) && !blockOf.get(edge).piece && !edge.piece.def.bumper) tries.push({ edge, direction: trafficDirection(edge), parked: false });
      for (const { edge, direction, parked } of tries) {
        const path = layTrain(edge, direction, length, parked);
        if (!path) continue;
        const used = new Set(path.steps.map(step => blockOf.get(step.edge)));
        if ([...used].some(block => block.holder || (parked ? block.noStop : false))) continue;
        const chain = edge.piece.chain;
        return { at: { chain, piece: network.chains[chain].indexOf(edge.piece), route: edge.route }, direction, parked };
      }
      return null;
    },

    // Proceed aspects follow Japanese practice: "G", "Y" (next signal is red), "R".
    aspect(edge, direction) {
      const block = blockOf.get(edge);
      const mine = block.holder?.ahead.some(step => step.edge === edge && step.direction === direction) ? block.holder : null;
      const occupied = block.holder?.path.steps.some(step => blockOf.get(step.edge) === block);
      if (block.holder && (occupied || !mine)) return "R";
      let step = { edge, direction };
      for (let i = 0; i < 40 && step; i++) {
        step = nextStep(step, switches);
        if (!step) return "Y";
        const next = blockOf.get(step.edge);
        if (next === block || (next.noStop && !next.holder)) continue;
        return next.holder && next.holder !== mine ? "Y" : "G";
      }
      return "G";
    },

    update(dt) {
      for (let left = dt; left > 1e-6; left -= STEP) {
        const h = Math.min(left, STEP);
        clock += h;
        for (const [index, route] of pending) if (ops.setTurnout(index, route)) pending.delete(index);
        for (const train of trains) drive(train, h);
      }
      const hour = ctx.stage?.timeOfDay ?? 14;
      for (const train of trains) { pose(train); lights(train, hour); }
      updateCrossings();
      updateSignals();
    },
  };
  return ops;

  function drive(train, dt) {
    train.moved = 0;
    if (train.state === "station") {
      if (train.dwell > 0) {
        train.dwell -= dt;
        train.doors = Math.min(1, Math.max(0, Math.min(train.doors + dt / 1.6, train.dwell > 1.9 ? 1 : (train.dwell - .3) / 1.6)));
        if (train.dwell < 2.4 && !train.closing) { train.closing = true; emit("doorsClosing", train); }
        if (train.dwell > 0) return;
        train.doors = 0; train.closing = false;
        emit("departed", train, { station: train.served.station });
      }
    }
    if (train.reverseRequested && train.speed === 0) { applyReverse(train); }
    runTask(train);
    const wanted = train.parked || train.reverseRequested || train.task?.halt ? 0 : Math.min(speedFor(train.throttle), train.task?.out ? YARD_LIMIT : Infinity);
    if (wanted > 0 && !train.task?.out) {
      const need = train.speed ** 2 / (2 * BRAKE) + train.speed * .8 + 110;
      for (let i = 0; i < 12 && reach(train) < need; i++) if (!extend(train)) break;
    }

    const view = scan(train);
    let limit = Math.min(wanted, view.limit);
    limit = Math.min(limit, approachSpeed(view.end - view.margin));
    if (view.station) limit = Math.min(limit, approachSpeed(view.station.distance));
    const before = train.speed;
    if (before <= limit) {
      // Constant effort to mid speed, then constant power.
      const pull = ACCEL * Math.min(1, TOP_SPEED * .42 / Math.max(before, 1));
      train.accel = Math.min(pull, Math.max(0, train.accel) + JERK * dt);
      train.speed = Math.min(limit, before + train.accel * dt);
    } else {
      const rate = train.braking ? EMERGENCY : BRAKE;
      train.accel = Math.max(-rate, Math.min(0, train.accel) - (train.braking ? 200 : JERK * 2) * dt);
      const commanded = before + train.accel * dt;
      const curve = Math.min(approachSpeed(view.end - view.margin), view.station ? approachSpeed(view.station.distance) : Infinity, view.limit);
      train.speed = Math.max(0, Math.max(Math.min(commanded, curve), limit));
    }
    if (train.speed < .6 && limit < .6) { train.speed = 0; train.accel = 0; train.braking = false; }

    const distance = Math.min(train.speed * dt, Math.max(0, view.end - 2));
    if (distance > 0) {
      const count = train.path.steps.length, last = train.path.steps.at(-1).edge;
      train.moved = train.path.move(distance, train.consist.length);
      train.odometer += train.moved;
      if (train.path.steps.at(-1).edge !== last || train.path.steps.length !== count) release(train);
    }
    const { station } = view;
    if (station && station.distance < 1.2 && train.speed < 2) return arrive(train, station);
    if (train.served && train.speed > 0) {
      const gone = markDistance(train, train.served);
      if (gone === null || gone < -60) train.served = null;
    }
    train.state = train.parked ? "parked" : train.speed > 0 ? (train.task ? "shunting" : "running")
      : wanted > 0 ? (view.dead ? "buffer" : "signal") : "stopped";
  }

  // Braking curve with a soft last centimetre, as a driver eases off the brake.
  function approachSpeed(distance) { return distance <= .05 ? 0 : Math.min(Math.sqrt(2 * BRAKE * .9 * distance), 1.5 * distance + .4); }

  function arrive(train, { mark, distance }) {
    if (distance > 0) train.path.move(Math.min(distance, Math.max(0, reach(train) - 2)), train.consist.length);
    train.speed = 0; train.accel = 0; train.state = "station"; train.served = mark;
    train.dwell = 7.5 + random() * 2.5; train.closing = false; train.doorSide = mark.side * (stepOf(train, mark)?.direction ?? 1) * (train.reversed ? -1 : 1);
    train.lastStop = { station: mark.station.id, time: clock, error: markDistance(train, mark) };
    release(train);
    emit("arrived", train, { station: mark.station });
  }

  function runTask(train) {
    const { task } = train;
    if (!task) return;
    if (task.out) return runDrawOut(train);
    const throat = blockOf.get(task.siding.throat.edges[0]);
    const over = train.path.steps.some(step => step.edge.piece === task.siding.throat);
    if (task.facing) {
      if (train.state === "buffer" && train.path.steps.at(-1).edge === task.siding.edge) park(train);
    } else if (task.phase === "approach") { if (over) task.phase = "clear"; }
    else if (task.phase === "clear") {
      if (!over && tailFrom(train) > 12) { task.phase = "halt"; task.halt = true; throat.holder = train; }
    } else if (task.phase === "halt" && train.speed === 0) {
      applyReverse(train);
      Object.assign(task, { phase: "setback", halt: false, plan: task.siding.plan, facing: true });
      train.throttle = .34;
    }
  }
  // The move out of a siding whose turnout faces the traffic; null when the train can
  // simply run out with it.
  function drawOut(train) {
    const siding = sidings.find(item => blockOf.get(item.edge).holder === train);
    if (!siding) return null;
    const steps = [], room = train.consist.length + STOP_SHORT + 30;
    let step = train.path.steps.at(-1), beyond = 0, passed = false, line = null;
    while (beyond < room) {
      step = nextStep(step, switches);
      if (!step || steps.some(item => item.edge === step.edge)) return null;
      steps.push(step);
      if (passed) { beyond += step.edge.length; line ??= step; }
      if (step.edge.piece === siding.throat) passed = true;
      if (!passed && steps.length > 80) return null;
    }
    return trafficDirection(line.edge) === line.direction ? null : { out: true, phase: "wait", siding, steps };
  }
  function runDrawOut(train) {
    const { task } = train;
    if (task.phase === "wait") {
      const claimed = new Set(task.steps.map(step => blockOf.get(step.edge)));
      if (train.throttle <= START_NOTCH) return;
      for (const block of claimed) if (block.holder && block.holder !== train) { train.waitingFor = block.holder; return; }
      for (const block of claimed) block.holder = train;
      for (const { edge, route } of task.steps) if (route) setSwitch(edge.piece.index, route);
      // The train may already stand on the first of these steps.
      train.ahead = task.steps.filter(step => !train.path.steps.some(item => item.edge === step.edge));
      train.waitingFor = null; task.phase = "draw";
    } else if (train.speed === 0 && tailFrom(train) > 0 && !train.path.steps.some(step => step.edge.piece === task.siding.throat) && !train.ahead.some(step => step.edge.piece === task.siding.throat)) {
      applyReverse(train);
      train.task = null;
      closeYard(task.siding, train);
      release(train);
    }
  }
  function setSwitch(index, route) {
    if ((switches.get(index) ?? "through") === route) return;
    switches.set(index, route); emit("turnout", null, { pieceIndex: index, route });
  }
  // Leaves the throat set for the main line, so the next train does not follow into the yard.
  function closeYard(siding, train) {
    const { holder } = blockOf.get(siding.throat.edges[0]);
    if (!holder || holder === train) setSwitch(siding.throat.index, "through");
  }
  function tailFrom(train) { return train.path.front - train.consist.length; }
  function park(train) {
    const { siding } = train.task;
    train.parked = true; train.throttle = 0; train.task = null; train.state = "parked";
    release(train); closeYard(siding, train); emit("parked", train);
  }

  function applyReverse(train) {
    train.reverseRequested = false;
    reversePath(train.path, train.consist.length);
    train.reversed = !train.reversed;
    train.ahead = []; train.served = null;
    // Standing in a platform, do not stop a second time.
    const mark = [...train.path.steps.flatMap(step => marks.get(step.edge) ?? [])].find(item => Math.abs(markDistance(train, item) ?? 99) < 30);
    if (mark) train.served = mark;
    release(train);
    emit("reversed", train);
  }

  // Distance from the front to the end of reserved track.
  function reach(train) {
    const { path, ahead } = train;
    return path.steps.reduce((sum, step) => sum + step.edge.length, 0) - path.front + ahead.reduce((sum, step) => sum + step.edge.length, 0);
  }

  // Reserves the next block, together with any turnouts and the block beyond
  // them, and sets the turnouts. All or nothing.
  function extend(train) {
    const steps = [], claimed = new Set();
    let step = train.ahead.at(-1) ?? train.path.steps.at(-1);
    const current = blockOf.get(step.edge);
    let target = null;
    for (let i = 0; i < 400; i++) {
      step = nextStep(step, switches, train.task?.plan);
      if (!step) { if (!steps.length) return false; break; }
      const block = blockOf.get(step.edge);
      if (target && block !== target && !target.noStop) break;
      if (block !== current && block.holder && block.holder !== train) { train.waitingFor = block.holder; return false; }
      // A train longer than a loop would otherwise chase its own tail.
      if (block !== current && train.path.steps.some(item => blockOf.get(item.edge) === block)) return false;
      if (step.route && (switches.get(step.edge.piece.index) ?? "through") !== step.route && block.holder === train && train.ahead.some(item => blockOf.get(item.edge) === block)) return false;
      target = block; claimed.add(block); steps.push(step);
    }
    for (const { edge, route } of steps) if (route) setSwitch(edge.piece.index, route);
    for (const block of claimed) block.holder = train;
    train.ahead.push(...steps);
    train.waitingFor = null;
    return true;
  }

  function release(train) {
    // Steps the front has reached leave the reservation list.
    for (const step of train.path.steps.slice(-6)) {
      const index = train.ahead.findIndex(item => item.edge === step.edge);
      if (index >= 0) train.ahead.splice(0, index + 1);
    }
    const keep = new Set([...train.path.steps, ...train.ahead].map(step => blockOf.get(step.edge)));
    if (train.task) {
      keep.add(blockOf.get(train.task.siding.edge));
      if (["halt", "setback", "draw"].includes(train.task.phase)) keep.add(blockOf.get(train.task.siding.throat.edges[0]));
    }
    for (const block of blocks) if (block.holder === train && !keep.has(block)) block.holder = null;
  }

  // What lies ahead on reserved track: its end, speed limits and a station.
  function scan(train) {
    const { path, ahead } = train, half = train.consist.length / 2;
    let position = -path.front, limit = Infinity, station = null, last;
    const visit = ({ edge, direction }, under) => {
      const near = position, far = position + edge.length;
      const cap = edge.route === "diverge" && edge.piece.def.kind === "turnout" ? TURNOUT_LIMIT : yardEdges.has(edge) ? YARD_LIMIT : Infinity;
      if (cap < Infinity) limit = Math.min(limit, near <= 0 ? cap : Math.sqrt(cap * cap + 2 * BRAKE * .8 * near));
      if (!under || far > -half - 5) for (const mark of marks.get(edge) ?? []) {
        if (mark === train.served || train.task?.out || !train.stopsAt.has(mark.station.id)) continue;
        const distance = near + (direction > 0 ? mark.s : edge.length - mark.s) + half;
        // Ignore a platform that can no longer be made with a firm brake.
        if (distance < -1 || distance < train.speed ** 2 / (2 * EMERGENCY * .6) - 3) continue;
        if (!station || distance < station.distance) station = { mark, distance };
      }
      position = far; last = { edge, direction };
    };
    for (const step of path.steps) visit(step, true);
    for (const step of ahead) visit(step, false);
    const dead = !last.edge.ends[last.direction > 0 ? 1 : 0].links.length;
    return { end: position, margin: dead ? BUFFER_GAP : STOP_SHORT, limit, station, dead };
  }

  function stepOf(train, mark) { return [...train.path.steps, ...train.ahead].find(step => marks.get(step.edge)?.includes(mark)); }
  // Signed distance the train must still run to stand centred on a mark.
  function markDistance(train, mark) {
    let position = -train.path.front;
    for (const { edge, direction } of train.path.steps) {
      if (marks.get(edge)?.includes(mark)) return position + (direction > 0 ? mark.s : edge.length - mark.s) + train.consist.length / 2;
      position += edge.length;
    }
    return null;
  }

  function walk(train, count) {
    const steps = [];
    let step = train.path.steps.at(-1);
    for (let i = 0; i < count; i++) { step = nextStep(step, switches, train.task?.plan); if (!step) { steps.ended = true; break; } steps.push(step); }
    return steps;
  }
  function reaches(train, piece) { return walk(train, 120).some(step => step.edge.piece === piece); }
  function opposing(train) {
    const route = new Map(walk(train, 120).map(step => [step.edge, step.direction]));
    return trains.some(other => other !== train && !other.parked && !other.task?.out && other.path.steps.some(step => route.has(step.edge) && route.get(step.edge) !== step.direction));
  }
  // The way traffic already runs past an edge; otherwise left-hand running order.
  function trafficDirection(edge) {
    for (const train of trains) {
      if (train.parked || train.task?.out) continue;
      const hit = [...train.path.steps, ...walk(train, 120)].find(step => step.edge === edge);
      if (hit) return hit.direction;
    }
    return edge.route === "left" ? 1 : edge.route === "right" ? -1 : 1;
  }

  function capacity(siding) { return blockOf.get(siding.edge).length - BUFFER_GAP - 12; }

  // Puts a train with its front on `edge`; a parked one is moved up clear of
  // the turnouts. Null when it does not fit.
  function layTrain(edge, direction, length, parked, s = edge.length / 2) {
    const path = new RailPath(network, edge, s, direction, switches);
    if (edge.piece.def.bumper && parked) path.front = Math.max(2, edge.length - BUFFER_GAP);
    path.move(0, length);
    const room = () => path.steps.reduce((sum, step) => sum + step.edge.length, 0) - path.front;
    for (let i = 0; parked && i < 400 && path.steps.some(step => blockOf.get(step.edge).noStop); i++) {
      if (room() < BUFFER_GAP + 4 && !nextStep(path.steps.at(-1), switches)) break;
      path.move(4, length);
    }
    return room() >= 0 ? path : null;
  }

  function markStation(station) {
    const { center, length } = station, a = center.h * Math.PI / 180, c = Math.cos(a), sin = Math.sin(a);
    const gap = (station.trackGap ?? 33) / 2 + 4;
    for (const edge of network.edges) {
      if (station.chain && Math.abs(edge.piece.z - network.chains[station.chain][0].z) > 1) continue;
      const local = edge.points.map(p => ({ s: p.s, u: (p.x - center.x) * c + (p.y - center.y) * sin, v: (p.y - center.y) * c - (p.x - center.x) * sin }));
      if (!local.every(p => Math.abs(p.v) <= gap)) continue;
      if (local.every(p => Math.abs(p.u) <= length / 2 + 2)) platformEdges.add(edge);
      for (let i = 1; i < local.length; i++) {
        const [p, q] = [local[i - 1], local[i]];
        if (p.u === q.u || (p.u < 0) === (q.u < 0)) continue;
        const forward = q.u > p.u ? 1 : -1;
        // side: +1 when the platform is on the left of the edge's own direction.
        const list = marks.get(edge) ?? [];
        list.push({ station, s: p.s + (q.s - p.s) * p.u / (p.u - q.u), side: -Math.sign(p.v) * forward * (station.type === "side" ? -1 : 1) });
        marks.set(edge, list);
        break;
      }
    }
  }

  function findCrossings() {
    const site = SITES[ctx.sim?.layoutId];
    return (site?.roads ?? []).filter(road => road.levelCrossing).map(road => {
      const [x, y] = road.levelCrossing;
      const edges = new Set(network.edges.filter(edge => edge.piece.z < 1 && edge.points.some(p => Math.hypot(p.x - x, p.y - y) < 45)));
      return { id: road.id, x, y, edges, active: false, closed: 0 };
    });
  }
  function updateCrossings() {
    for (const crossing of crossings) {
      crossing.active = trains.some(train => {
        if (train.parked) return false;
        if (train.path.steps.some(step => crossing.edges.has(step.edge))) return true;
        if (!train.speed) return false;
        let distance = reach({ path: train.path, ahead: [] });
        for (const step of train.ahead) {
          if (crossing.edges.has(step.edge)) return distance < 120 + train.speed * 3.5;
          distance += step.edge.length;
        }
        return false;
      });
    }
  }

  function lights(train, hour) {
    const key = `${train.reversed}|${hour.toFixed(2)}|${train.parked}`;
    if (train.lightKey === key) return;
    train.lightKey = key;
const dark = hour < 6.5 || hour > 17, lead = train.parked ? "off" : "head", trail = train.parked ? "off" : "tail";
    train.consist.setLights?.({ front: train.reversed ? trail : lead, rear: train.reversed ? lead : trail, interior: train.parked ? 0 : dark ? 1 : .35 });
  }

  // track.signals entries carry { edgeId, direction }.
  function updateSignals() {
    const track = ctx.sim?.track;
    if (!track?.setSignal || !track.signals) return;
    if (signalsFor !== track) { signalsFor = track; signalMap = [...(track.signals.values?.() ?? track.signals)].map(signal => ({ signal, at: locate(signal) })); }
    for (const entry of signalMap) {
      if (!entry.at) continue;
      const aspect = ops.aspect(entry.at.edge, entry.at.direction);
      if (aspect !== entry.last) { entry.last = aspect; track.setSignal(entry.signal.edgeId, { G: "green", Y: "yellow", R: "red" }[aspect]); }
    }
  }
  function locate(signal) {
    const edge = network.edges[signal.edgeId];
    return edge ? { edge, direction: signal.direction ?? 1 } : null;
  }
}

const RAD = Math.PI / 180;
const flip = p => ({ ...p, h: p.h + 180, cant: -p.cant });

// Cars keep their own facing when a train reverses, so the last car leads.
function pose(train) {
  const { consist, path, reversed } = train;
  const order = reversed ? [...consist.cars].reverse() : consist.cars;
  const at = behind => reversed ? flip(path.at(behind)) : path.at(behind);
  let behind = 0;
  for (const car of order) {
    const middle = behind + car.length / 2, offset = reversed ? -car.bogieOffset : car.bogieOffset;
    const a = at(middle - offset), b = at(middle + offset);
    const { object } = car;
    object.position.set((a.x + b.x) / 2, (a.z + b.z) / 2, -(a.y + b.y) / 2);
    object.rotation.order = "YZX";
    object.rotation.set(-((a.cant + b.cant) / 2) * RAD, Math.atan2(a.y - b.y, a.x - b.x), Math.atan2(a.z - b.z, Math.hypot(a.x - b.x, a.y - b.y)));
    const rail = reversed ? { at: distance => at(2 * middle - distance) } : path;
    poseBogies?.(car, rail, behind, reversed ? -train.odometer : train.odometer);
    behind += car.length;
  }
}

function seeded(seed) {
  return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
