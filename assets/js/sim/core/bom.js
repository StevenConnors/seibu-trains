import { compileLayout } from "./network.js";
import { itemOf } from "./pieces.js";

// Item numbers used for the accessories a layout needs but does not list.
const ACCESSORY = {
  bridgePier: { 1: "23-047", 2: "23-019" }, viaductPier: { 1: "23-017-1", 2: "23-020" },
  pole: { single: "23-059-1", double: "23-061" },
  viaductFeeder: "24-828", feeder: "24-818", power: "22-018BK", turnoutSwitch: "24-840",
};
const MIN_POLE_PIECE = 120;
const MAX_SETS = 6;
const SPAN = new Set(["truss", "plate-girder", "deck-girder"]);

// One pier under every joint of an elevated line, as Kato's V13 set does.
// Joints that touch a bridge get a bridge pier.
export function viaductPiers(net) {
  const piers = [];
  for (const piece of net.pieces) {
    if (piece.def.deck === "ground") continue;
    for (const key of ["in", "out"]) {
      const at = piece.connectors[key];
      let pier = piers.find(p => Math.abs(p.z - piece.z) < 1 && Math.hypot(p.x - at.x, p.y - at.y) < 3);
      if (!pier) piers.push(pier = { x: at.x, y: at.y, h: at.h, z: piece.z, tracks: piece.def.tracks, bridge: false });
      if (SPAN.has(piece.def.deck)) pier.bridge = true;
    }
  }
  return piers.map(p => ({ ...p, item: ACCESSORY[p.bridge ? "bridgePier" : "viaductPier"][p.tracks] }));
}

// Groups of rails joined end to end. Each group runs from its own power pack.
export function circuits(net) {
  const seen = new Set(), groups = [];
  for (const first of net.edges) {
    if (seen.has(first)) continue;
    const group = [], queue = [first];
    seen.add(first);
    while (queue.length) {
      const edge = queue.pop();
      group.push(edge);
      const near = edge.ends.flatMap(end => end.links.map(link => link.edge));
      const turnout = ["turnout", "crossover"].includes(edge.piece.def.kind) ? edge.piece.edges : [];
      for (const next of [...near, ...turnout]) if (!seen.has(next)) { seen.add(next); queue.push(next); }
    }
    groups.push(group);
  }
  return groups;
}

function accessories(net) {
  const need = new Map(), why = new Map();
  const add = (item, count, reason) => {
    if (!count) return;
    need.set(item, (need.get(item) ?? 0) + count);
    why.set(item, [...new Set([...(why.get(item) ?? []), reason])]);
  };
  for (const pier of viaductPiers(net)) add(pier.item, 1, pier.bridge ? "one at each end of a bridge" : "one under every viaduct joint");
  for (const { def } of net.pieces) {
    if (def.length && def.length < MIN_POLE_PIECE) continue;
    if (def.kind === "widening") add(ACCESSORY.pole.single, 2, "one per track piece of 120 mm or more");
    else add(ACCESSORY.pole[def.tracks === 2 ? "double" : "single"], 1, "one per track piece of 120 mm or more");
  }
  const groups = circuits(net);
  for (const group of groups) {
    if (group.some(edge => edge.piece.def.feeder)) continue;
    const doubleViaduct = group.some(({ piece }) => piece.def.deck === "viaduct" && piece.def.tracks === 2);
    add(doubleViaduct ? ACCESSORY.viaductFeeder : ACCESSORY.feeder, 1, "one per circuit without a feeder track");
  }
  add(ACCESSORY.power, groups.length, "one per independent circuit");
  add(ACCESSORY.turnoutSwitch, net.pieces.filter(p => ["turnout", "crossover"].includes(p.def.kind)).length, "one per turnout");
  return { need, why };
}

const contentsOf = part => part.contents ?? { [part.item]: part.packQty ?? 1 };

// Packs to buy for `need` (count per piece id). Packs of mixed contents are opened
// first so the extra pieces inside them (turnout curves, plain 62 mm track) count.
function packsFor(need, parts, supplied = {}) {
  const left = new Map([...need].map(([id, n]) => [id, n - (supplied[id] ?? 0)]));
  const packs = new Map();
  const items = [...new Set([...need.keys()].map(itemOf))]
    .sort((a, b) => Object.keys(contentsOf(parts[b])).length - Object.keys(contentsOf(parts[a])).length);
  for (const item of items) {
    const contents = contentsOf(parts[item]);
    const own = Object.keys(contents).filter(id => itemOf(id) === item);
    const count = Math.max(0, ...own.map(id => Math.ceil((left.get(id) ?? 0) / contents[id])));
    packs.set(item, count);
    for (const [id, n] of Object.entries(contents)) if (left.has(id)) left.set(id, left.get(id) - n * count);
  }
  return packs;
}

const round = n => Math.round(n * 100) / 100;
function cost(packs, parts) {
  let usd = 0, jpy = 0;
  const noUSD = [], noJPY = [];
  for (const [item, n] of packs) {
    if (!n) continue;
    const { msrpUSD, priceJPY } = parts[item];
    if (msrpUSD.amount === null) noUSD.push(item); else usd += msrpUSD.amount * n;
    if (priceJPY === null) noJPY.push(item); else jpy += priceJPY * n;
  }
  return { usd: round(usd), jpy, unpricedUSD: noUSD, unpricedJPY: noJPY };
}

// Boxed sets that lower the yen total, chosen one at a time by largest saving.
function suggestSets(need, parts) {
  const sets = Object.values(parts).filter(part => part.category === "set" && part.contents && part.priceJPY !== null);
  const chosen = new Map();
  let supplied = {}, packs = packsFor(need, parts), now = cost(packs, parts);
  const suggestions = [];
  for (let pass = 0; pass < MAX_SETS; pass++) {
    let best = null;
    for (const set of sets) {
      const stock = { ...supplied };
      for (const [id, n] of Object.entries(set.contents)) stock[id] = (stock[id] ?? 0) + n;
      const nextPacks = packsFor(need, parts, stock), next = cost(nextPacks, parts);
      const savingJPY = now.jpy - next.jpy - set.priceJPY;
      if (savingJPY <= (best?.savingJPY ?? 0)) continue;
      const sameGaps = now.unpricedUSD.join() === next.unpricedUSD.join() && set.msrpUSD.amount !== null;
      const replaces = [...packs].map(([item, n]) => ({ item, packs: n - nextPacks.get(item) })).filter(r => r.packs > 0);
      best = { set, stock, nextPacks, next, savingJPY, savingUSD: sameGaps ? round(now.usd - next.usd - set.msrpUSD.amount) : null, replaces };
    }
    if (!best) break;
    chosen.set(best.set.item, (chosen.get(best.set.item) ?? 0) + 1);
    suggestions.push({ item: best.set.item, name: best.set.name, priceUSD: best.set.msrpUSD.amount, priceJPY: best.set.priceJPY, savingUSD: best.savingUSD, savingJPY: best.savingJPY, replaces: best.replaces });
    supplied = best.stock; packs = best.nextPacks; now = best.next;
  }
  return { suggestions, chosen, packs };
}

// Everything to buy for a layout. Returns an array of rows, one per item number:
// { item, name, category, group, needed, packs, packQty, spare, unitUSD, unitJPY,
//   lineUSD, lineJPY, note }. Unknown prices are null and are left out of the sums.
// The array also carries `totals` and `sets` (cheaper boxed sets).
export function billOfMaterials(layout, catalog) {
  const parts = catalog.parts;
  const net = compileLayout(layout);
  const track = new Map();
  for (const { item, def } of net.pieces) {
    const id = parts[item]?.contents?.[`${item}:L`] ? `${item}:${def.mirrored ? "R" : "L"}` : item;
    track.set(id, (track.get(id) ?? 0) + 1);
  }
  const extra = accessories(net);
  const need = new Map([...track, ...extra.need]);
  for (const { item, quantity } of layout.structures ?? []) need.set(item, (need.get(item) ?? 0) + quantity);
  for (const id of need.keys()) if (!parts[itemOf(id)]) throw new Error(`${itemOf(id)} is not in the catalog`);

  // Structures are listed in packs; everything else in pieces.
  const structureIds = new Set((layout.structures ?? []).map(s => s.item));
  const pieceNeed = new Map([...need].filter(([id]) => !structureIds.has(id)));
  const packs = packsFor(pieceNeed, parts);
  for (const id of structureIds) packs.set(id, need.get(id));

  const rows = [...packs].map(([item, count]) => {
    const part = parts[item];
    const needed = [...need].filter(([id]) => itemOf(id) === item).reduce((sum, [, n]) => sum + n, 0);
    const own = Object.entries(contentsOf(part)).filter(([id]) => itemOf(id) === item).reduce((sum, [, n]) => sum + n, 0);
    const structure = structureIds.has(item);
    const unitUSD = part.msrpUSD.amount, unitJPY = part.priceJPY;
    return {
      item, name: part.name, category: part.category, group: structure ? "structure" : extra.need.has(item) ? "accessory" : "track",
      needed, packs: count, packQty: part.packQty, spare: structure ? 0 : Math.max(0, count * own - needed),
      unitUSD, unitJPY, lineUSD: unitUSD === null ? null : round(unitUSD * count), lineJPY: unitJPY === null ? null : unitJPY * count,
      note: extra.why.get(item)?.join("; ") ?? null,
    };
  });
  const order = ["track", "accessory", "structure"];
  rows.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.category.localeCompare(b.category) || a.item.localeCompare(b.item));

  const sum = cost(packs, parts);
  const { suggestions, chosen, packs: loose } = suggestSets(pieceNeed, parts);
  const withSets = cost(new Map([...loose, ...chosen, ...[...structureIds].map(id => [id, packs.get(id)])]), parts);
  rows.totals = { ...sum, pieces: net.pieces.length, packs: [...packs.values()].reduce((a, b) => a + b, 0), groups: Object.fromEntries(order.map(group => [group, {
    usd: round(rows.filter(r => r.group === group).reduce((s, r) => s + (r.lineUSD ?? 0), 0)),
    jpy: rows.filter(r => r.group === group).reduce((s, r) => s + (r.lineJPY ?? 0), 0),
  }])) };
  rows.sets = { suggestions, totals: withSets };
  return rows;
}
