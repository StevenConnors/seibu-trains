// Runs every layout headlessly and proves that trains keep apart, never jump,
// make every booked stop and never have a turnout moved beneath them.
// node assets/js/sim/ops/check.mjs [minutes]
import { LAYOUTS } from "../core/layouts.js";
import { compileLayout } from "../core/network.js";
import { createOperations } from "./index.js";

const MINUTES = Number(process.argv[2] ?? 40), DT = 1 / 30, CAR = 140; // the longest car, a Laview over its couplings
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
const order = (ops, id, action) => { const { ok, reason } = ops[action](find(ops, id)); expect(ok, `${id} refused to ${action}: ${reason}`); };
const yard = simulate("three-tatami", {
  20: ops => order(ops, "y1", "dispatch"),
  200: ops => order(ops, "t1", "stable"),
  500: ops => order(ops, "y2", "dispatch"),
  700: ops => order(ops, "y1", "stable"),
  1000: ops => order(ops, "t1", "dispatch"),
  1100: ops => expect(ops.stable(find(ops, "t2")).reason === "unreachable", "t2 was sent to a yard it cannot reach"),
  1700: ops => ops.stop(find(ops, "t3")),
  1710: ops => ops.setThrottle(find(ops, "t3"), 1),
}, " (yard)");
for (const key of ["parked t1", "parked y1"]) expect(yard.events[key] === 1, `${key} did not happen`);
for (const id of ["y2", "t1"]) expect(find(yard.ops, id).state !== "signal" && !find(yard.ops, id).task, `${id} did not get away`);

// A busy yard: two trains in, then four out at once among the express traffic.
const depot = simulate("six-tatami", {
  20: ops => order(ops, "e1", "stable"),
  30: ops => order(ops, "e2", "stable"),
  500: ops => { for (const id of ["y1", "y3", "y9", "e1"]) order(ops, id, "dispatch"); },
  1500: ops => { for (const id of ["y1", "y3"]) order(ops, id, "stable"); },
}, " (yard)");
for (const key of ["parked e1", "parked e2", "parked y1", "parked y3"]) expect(depot.events[key] === 1, `${key} did not happen`);
for (const id of ["y9", "e1"]) expect(!find(depot.ops, id).task && depot.distances.get(id) > 30000, `${id} did not get away`);
for (const train of simulate("six-tatami", {}, " (parking)").ops.trains) if (train.parked) expect(!train.path.steps.some(step => step.edge.piece.def.kind === "turnout"), `${train.id} stands on a turnout`);

const meet = simulate("six-tatami", {
  5: ops => { order(ops, "y4", "dispatch"); order(ops, "e1", "stable"); },
}, " (one out, one in)");
expect(meet.events["parked e1"] === 1, "e1 was not stabled past y4");
for (const id of ["y4", "e2"]) expect(find(meet.ops, id).state !== "signal", `${id} is stuck`);

// Hands on everything: levers, throttles and reversers moved at random.
for (const id of Object.keys(LAYOUTS)) {
  let seed = 11;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, script = {};
  for (let time = 3; time < MINUTES * 60; time += 3) script[time] = (ops, network) => {
    const turnouts = network.pieces.filter(piece => piece.def.kind === "turnout"), train = ops.trains[Math.floor(random() * ops.trains.length)];
    if (turnouts.length) ops.requestTurnout(turnouts[Math.floor(random() * turnouts.length)].index, random() < .5 ? "through" : "diverge");
    if (random() < .3) ops.setThrottle(train, random());
    if (random() < .1) ops.reverse(train);
    if (random() < .05) ops.stop(train);
  };
  simulate(id, script, " (hands on)");
}

// A lever thrown under a train waits for it, then moves.
{
  const network = compileLayout(LAYOUTS["six-tatami"]), ops = createOperations({ sim: { layoutId: "six-tatami" } }, network);
  for (const spec of LAYOUTS["six-tatami"].trains) ops.add(spec, stub(spec));
  const { index } = ops.sidings[0].throat;
  for (let i = 0; i < 9000 && !ops.turnoutLocked(index); i++) ops.update(DT);
  expect(ops.turnoutLocked(index) && !ops.requestTurnout(index, "diverge") && ops.pending.has(index), "a held turnout did not wait");
  for (let i = 0; i < 9000 && ops.pending.size; i++) ops.update(DT);
  expect(ops.switches.get(index) === "diverge" && !ops.pending.size, "a waiting turnout never moved");
}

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
