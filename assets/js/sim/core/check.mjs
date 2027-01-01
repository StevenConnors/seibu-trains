import { readFileSync } from "node:fs";
import { billOfMaterials, viaductPiers } from "./bom.js";
import { LAYOUTS } from "./layouts.js";
import { compileLayout, RailPath } from "./network.js";
import { PIECES, itemOf } from "./pieces.js";

const ROADBED = 7;
const SINGLE_HALF = 25 / 2, PAIR_HALF = 33 / 2;
// Kato designs pieces to touch; allow for rounding in the published dimensions.
const TOUCH = 1;
// Rail head to the underside of a viaduct: 5.4 m of raised pantograph at 1:150.
const MIN_CLEARANCE = 36;
// Half the plan size of a pier along and across the line, and half the structure
// gauge (3.8 m wide) that must stay clear around a track.
const PIER = { along: 8, across: { 1: 12.5, 2: 33 } }, GAUGE_HALF = 12.7;

const catalog = JSON.parse(readFileSync(new URL("../../../../content/kato.json", import.meta.url)));
const halfBed = piece => piece.def.tracks === 2 ? PAIR_HALF : SINGLE_HALF;

function connectedPairs(net) {
  const pairs = new Set();
  for (const edge of net.edges) for (const end of edge.ends) for (const link of end.links) {
    pairs.add(`${edge.piece.index},${link.edge.piece.index}`);
  }
  return pairs;
}

function checkSpacing(net) {
  const problems = [], joined = connectedPairs(net);
  let tightest = Infinity, headroom = Infinity;
  for (const a of net.pieces) for (const b of net.pieces) {
    if (b.index <= a.index) continue;
    const reach = halfBed(a) + halfBed(b);
    let gap = Infinity;
    for (const e of a.edges) for (const p of e.points) for (const f of b.edges) for (const q of f.points) {
      gap = Math.min(gap, Math.hypot(p.x - q.x, p.y - q.y));
    }
    const rise = Math.abs(a.z - b.z), names = `${a.chain} ${a.item} #${a.index} / ${b.chain} ${b.item} #${b.index}`;
    if (rise < 1) {
      if (joined.has(`${a.index},${b.index}`)) continue;
      tightest = Math.min(tightest, gap - reach);
      if (gap < reach - TOUCH) problems.push(`overlap ${(reach - gap).toFixed(1)} mm: ${names}`);
    } else if (gap < reach) {
      headroom = Math.min(headroom, rise - ROADBED);
      if (rise - ROADBED < MIN_CLEARANCE) problems.push(`headroom ${(rise - ROADBED).toFixed(1)} mm: ${names}`);
    }
  }
  return { problems, tightest, headroom };
}

function checkPiers(net) {
  const problems = [];
  for (const pier of viaductPiers(net)) {
    const c = Math.cos(pier.h * Math.PI / 180), s = Math.sin(pier.h * Math.PI / 180);
    let worst = Infinity, hit = null;
    for (const edge of net.edges) {
      if (edge.piece.z >= pier.z - 1) continue;
      for (const p of edge.points) {
        const dx = p.x - pier.x, dy = p.y - pier.y;
        const along = Math.max(0, Math.abs(dx * c + dy * s) - PIER.along);
        const across = Math.max(0, Math.abs(dy * c - dx * s) - PIER.across[pier.tracks]);
        const gap = Math.hypot(along, across);
        if (gap < worst) { worst = gap; hit = edge.piece; }
      }
    }
    if (worst < GAUGE_HALF) problems.push(`pier ${pier.item} at ${pier.x.toFixed(0)}, ${pier.y.toFixed(0)} is ${worst.toFixed(1)} mm from the track of ${hit.chain} ${hit.item}`);
  }
  return problems;
}

function checkBoard(net, { width, depth }) {
  const problems = [];
  for (const piece of net.pieces) {
    const out = Math.max(...piece.edges.flatMap(e => e.points.map(p =>
      Math.max(Math.abs(p.x) - width / 2, Math.abs(p.y) - depth / 2)))) + halfBed(piece);
    if (out > 0) problems.push(`${out.toFixed(1)} mm off the board: ${piece.chain} ${piece.item}`);
  }
  return problems;
}

function checkBill(layout, net) {
  const problems = [], rows = billOfMaterials(layout, catalog), { totals, sets } = rows;
  const track = rows.filter(r => r.group === "track").reduce((sum, r) => sum + r.needed, 0);
  if (track !== net.pieces.length) problems.push(`bill lists ${track} track pieces, layout has ${net.pieces.length}`);
  for (const r of rows) {
    if (!Number.isInteger(r.needed) || !Number.isInteger(r.packs) || r.packs < 0) problems.push(`${r.item}: bad quantity`);
    if (r.group !== "structure" && r.packQty === null) problems.push(`${r.item}: pack quantity unknown`);
    if (r.unitUSD === null && r.unitJPY === null) problems.push(`${r.item}: no price in any currency`);
  }
  for (const piece of net.pieces) if (piece.def.mirrored && piece.def.kind !== "curve") problems.push(`${piece.item} is mirrored; use the opposite-hand item`);
  if (sets.totals.jpy > totals.jpy) problems.push("boxed sets cost more than loose packs");
  return { problems, rows };
}

function checkCatalog() {
  const problems = [];
  for (const [item, part] of Object.entries(catalog.parts)) {
    if (part.item !== item || !part.name?.en || !part.category || !part.sources?.length || typeof part.verified !== "boolean") problems.push(`catalog ${item}: incomplete`);
    for (const id of Object.keys(part.contents ?? {})) if (!catalog.parts[itemOf(id)]) problems.push(`catalog ${item}: contains unknown ${id}`);
  }
  for (const id of Object.keys(PIECES)) if (!catalog.parts[itemOf(id)]) problems.push(`catalog: ${id} missing`);
  return problems;
}

let failed = false;
const report = problems => { for (const problem of problems) { console.log("  FAIL", problem); failed = true; } };
report(checkCatalog());
for (const [id, layout] of Object.entries(LAYOUTS)) {
  const net = compileLayout(layout);
  const xs = net.edges.flatMap(e => e.points.map(p => p.x)), ys = net.edges.flatMap(e => e.points.map(p => p.y));
  console.log(id, net.pieces.length, "pieces; worst gap", net.worstGap.toFixed(2), "mm; x", Math.min(...xs).toFixed(0), Math.max(...xs).toFixed(0), "y", Math.min(...ys).toFixed(0), Math.max(...ys).toFixed(0));
  for (const end of net.open) console.log("  OPEN", end.edge.piece.chain, end.edge.piece.item, end.edge.route, end.end, end.x.toFixed(1), end.y.toFixed(1));
  if (net.open.length) failed = true;
  const spacing = checkSpacing(net), bill = checkBill(layout, net), { totals, sets } = bill.rows;
  report([...spacing.problems, ...checkPiers(net), ...checkBoard(net, layout.board), ...bill.problems]);
  console.log(`   tightest roadbed gap ${spacing.tightest.toFixed(1)} mm; viaduct headroom ${spacing.headroom.toFixed(1)} mm`);
  console.log(`   bill: ${bill.rows.length} items, ${totals.packs} packs, JPY ${totals.jpy} (${totals.unpricedJPY.length} unpriced), USD ${totals.usd} (${totals.unpricedUSD.length} unpriced); with sets JPY ${sets.totals.jpy}: ${sets.suggestions.map(x => x.item).join(", ") || "none"}`);
  for (const t of layout.trains) {
    const piece = net.chains[t.at.chain][t.at.piece];
    const path = new RailPath(net, piece.edges.find(e => e.route === t.at.route), 10, t.direction, new Map());
    let previous = null, jump = 0;
    for (let i = 0; i < 4000; i++) {
      path.move(3, 500);
      const p = path.at(250);
      if (previous) jump = Math.max(jump, Math.hypot(p.x - previous.x, p.y - previous.y));
      previous = p;
    }
    console.log("  ", t.id, "max step", jump.toFixed(2)); if (jump > 7) failed = true;
  }
}
process.exit(failed ? 1 : 0);
