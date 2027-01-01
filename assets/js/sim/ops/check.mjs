// Runs every layout headlessly and proves that trains keep apart, never jump,
// make every booked stop and never have a turnout moved beneath them.
// node assets/js/sim/ops/check.mjs [minutes]
import { LAYOUTS } from "../core/layouts.js";
import { compileLayout } from "../core/network.js";
import { createOperations } from "./index.js";

const MINUTES = Number(process.argv[2] ?? 40), DT = 1 / 30, CAR = 20000 / 150;
const CLEAR = 18.6; // mm between centre lines: one 2.8 m body width
let failures = 0;
const fail = message => { failures++; if (failures < 30) console.error("  FAIL", message); };

const stub = (spec, cars = spec.cars ?? 4) => ({
  model: spec.model, length: cars * CAR,
  cars: Array.from({ length: cars }, () => ({ length: CAR, bogieOffset: 46, bogies: [], object: { position: { set(x, y, z) { Object.assign(this, { x, y, z }); } }, rotation: { set(x, y, z) { Object.assign(this, { x, y, z }); } } } })),
});

function simulate(id, script = {}, label = "") {
  const network = compileLayout(LAYOUTS[id]), ctx = { sim: { layoutId: id } };
  const ops = createOperations(ctx, network);
  for (const spec of LAYOUTS[id].trains) ops.add(spec, stub(spec));
  const events = {}, lastPosition = new Map(), passes = new Map(), distances = new Map();
  let worstStop = 0, maxJump = 0, minGap = Infinity, heldTime = 0;
  ops.on(({ type, train, pieceIndex }) => {
    const key = train ? `${type} ${train.id}` : type;
    events[key] = (events[key] ?? 0) + 1;
    if (type === "turnout") for (const other of ops.trains) if (other.path.steps.some(step => step.edge.piece.index === pieceIndex)) fail(`turnout ${pieceIndex} moved under ${other.id}`);
    if (type === "reversed") lastPosition.delete(train);
    if (type === "arrived") { worstStop = Math.max(worstStop, Math.abs(train.lastStop.error)); passes.set(train, (passes.get(train) ?? 0) + 1); }
  });
  const total = MINUTES * 60 / DT;
  for (let frame = 0; frame < total; frame++) {
    const time = frame * DT;
    if (Number.isInteger(time)) script[time]?.(ops, network);
    ops.update(DT);
    for (const train of ops.trains) {
      const nose = train.path.at(0), before = lastPosition.get(train);
      if (before) {
        const jump = Math.hypot(nose.x - before.x, nose.y - before.y);
        maxJump = Math.max(maxJump, jump);
        if (jump > 241 * DT + .2) fail(`${train.id} jumped ${jump.toFixed(1)} mm at ${time.toFixed(1)} s`);
      }
      lastPosition.set(train, nose);
      distances.set(train.id, (distances.get(train.id) ?? 0) + train.moved);
      if (train.state === "signal") heldTime += DT;
      if (train.doors > 0 && train.speed > 0) fail(`${train.id} moved with its doors open`);
    }
    if (frame % 6 === 0) {
      const points = ops.trains.map(train => Array.from({ length: Math.ceil(train.consist.length / 30) + 1 }, (_, i) => train.path.at(Math.min(i * 30, train.consist.length))));
      for (let a = 0; a < points.length; a++) for (let b = a + 1; b < points.length; b++) for (const p of points[a]) for (const q of points[b]) {
        if (Math.abs(p.z - q.z) > 20) continue;
        const gap = Math.hypot(p.x - q.x, p.y - q.y);
        minGap = Math.min(minGap, gap);
        if (gap < CLEAR) fail(`${ops.trains[a].id} and ${ops.trains[b].id} ${gap.toFixed(1)} mm apart at ${time.toFixed(1)} s`);
      }
    }
  }
  if (worstStop > 2) fail(`stopped ${worstStop.toFixed(2)} mm off centre`);
  console.log(`${id}${label}: ${MINUTES} min, ${ops.blocks.length} blocks, closest ${minGap.toFixed(1)} mm, max step ${maxJump.toFixed(2)} mm, worst stop ${worstStop.toFixed(2)} mm, held ${heldTime.toFixed(0)} s`);
  for (const train of ops.trains) console.log(`  ${train.id} ${(distances.get(train.id) / 1000).toFixed(1)} m, ${passes.get(train) ?? 0} stops, ${train.state}`);
  return { ops, network, events, distances, passes };
}

const expect = (condition, message) => { if (!condition) fail(message); };

for (const id of Object.keys(LAYOUTS)) {
  const { ops, network, events, distances, passes } = simulate(id);
  for (const train of ops.trains) {
    if (train.spec.parked) { expect(distances.get(train.id) === 0, `${train.id} left the yard by itself`); continue; }
    expect(distances.get(train.id) > MINUTES * 60 * 30, `${train.id} barely moved`);
    for (const stop of train.spec.stops ?? []) {
      const lap = network.edges.filter(edge => edge.piece.z < 1 && !ops.sidings.some(siding => siding.steps.some(step => step.edge === edge))).reduce((sum, edge) => sum + edge.length, 0) / 2;
      const due = Math.floor(distances.get(train.id) / (lap * 1.05));
      expect((passes.get(train) ?? 0) >= due - 1, `${train.id} made ${passes.get(train) ?? 0} of about ${due} stops at ${stop}`);
    }
  }
}

// Yard work, reversals and a deliberately opposing movement.
const find = (ops, id) => ops.trains.find(train => train.id === id);
const yard = simulate("three-tatami", {
  20: ops => expect(ops.dispatch(find(ops, "y1")).ok, "y1 refused to leave"),
  200: ops => expect(ops.stable(find(ops, "t2")).ok, "t2 found no siding"),
  600: ops => expect(ops.dispatch(find(ops, "y2")).ok, "y2 refused to leave"),
  800: ops => expect(ops.stable(find(ops, "y1")).ok, "y1 found no siding"),
  1100: ops => { const t = find(ops, "t1"); ops.reverse(t); },
  1300: ops => ops.reverse(find(ops, "t1")),
  1400: ops => ops.reverse(find(ops, "y2")),
  1500: ops => ops.dispatch(find(ops, "t2")),
  1700: ops => ops.stop(find(ops, "t3")),
  1710: ops => ops.setThrottle(find(ops, "t3"), 1),
}, " (yard)");
console.log(" ", JSON.stringify(yard.events));
expect(yard.events["parked t2"] === 1, "t2 was not stabled");
expect(yard.events["parked y1"] === 1, "y1 was not stabled");

// Nose to tail at full power round one loop.
const ring = LAYOUTS["one-tatami"];
LAYOUTS.chase = { ...ring, trains: [
  { id: "fast", model: "001", at: { chain: "main", piece: 1, route: "right" }, direction: 1, speed: 1 },
  { id: "slow", model: "101", at: { chain: "main", piece: 11, route: "right" }, direction: 1, speed: .3 },
  { id: "head-on", model: "101", at: { chain: "main", piece: 11, route: "left" }, direction: 1, speed: .6 },
  { id: "opposed", model: "101", at: { chain: "main", piece: 1, route: "left" }, direction: -1, speed: .6 },
] };
simulate("chase");
delete LAYOUTS.chase;

console.log(failures ? `${failures} failures` : "All operations checks passed");
process.exit(failures ? 1 : 0);
