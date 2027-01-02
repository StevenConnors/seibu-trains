import { el, t, store } from "./strings.js";
import { LAYOUTS } from "../core/layouts.js";
import { compileLayout } from "../core/network.js";
import { PIECES } from "../core/pieces.js";
import { headingGap } from "../core/geometry.js";
import { SITES } from "../scenery/sites.js";
import { drawTrack } from "./plan.js";

const OVAL = ["20-000", "20-000", "20-041", "20-120", "20-120", "20-120", "20-120", "20-000", "20-000", "20-040", "20-120", "20-120", "20-120", "20-120"];
const TILE = 1820;

// Chains are saved in the URL as "20-000_20-120r": r curves right, o enters by its far end.
export const encode = entries => entries.map(({ p, mirror, at }) => `${p}${mirror ? "r" : ""}${at === "out" ? "o" : ""}`).join("_");
export const decode = text => text.split("_").slice(0, 200).map(token => /^([^a-z]+)(r?)(o?)$/.exec(token)).filter(match => match && usable(match[1]))
  .map(([, p, mirror, out]) => ({ p, ...(mirror && { mirror: true }), ...(out && { at: "out", exit: "in" }) }));
const unescaped = text => { try { return decodeURIComponent(text); } catch { return ""; } };
const usable = item => PIECES[item] && PIECES[item].connectors.in && PIECES[item].connectors.out;

export function customLayout(entries) {
  const chain = { id: "main", start: { x: 0, y: 0, h: 0, z: 0 }, pieces: entries };
  const layout = { name: { en: "My layout", ja: "自作レイアウト" }, board: { width: TILE, depth: 910 }, chains: [chain], stations: [], yards: [], trains: [] };
  const points = compileLayout(layout).edges.flatMap(edge => edge.points);
  const range = key => [Math.min(...points.map(p => p[key])), Math.max(...points.map(p => p[key]))];
  const [x0, x1] = range("x"), [y0, y1] = range("y");
  Object.assign(chain.start, { x: -(x0 + x1) / 2, y: -(y0 + y1) / 2 });
  // Boards come in quarter-tatami steps with room for scenery at the edge.
  layout.board = { width: Math.max(910, Math.ceil((x1 - x0 + 160) / 455) * 455), depth: Math.max(455, Math.ceil((y1 - y0 + 160) / 455) * 455) };
  return layout;
}

export function closure(network) {
  const pieces = network.chains.main, first = pieces[0].connectors.in;
  const last = pieces.at(-1).connectors[network.layout.chains[0].pieces.at(-1).exit ?? "out"];
  return { gap: Math.hypot(first.x - last.x, first.y - last.y), angle: headingGap(first.h, last.h + 180), closed: network.open.length === 0 };
}

export function createEditor(app, ui) {
  let entries = [], mirror = false, tracks = 1;
  const svg = el("svg.plan.editor-plan", { role: "img", "aria-label": t("plan") });
  const status = el("p.editor-status", { "aria-live": "polite" }), note = el("p.sim-note", { "aria-live": "polite" }, t("buildIntro"));
  const palette = el("div.palette");
  const kind = el("div.segmented", { role: "group" }), right = el("button.sim-button", { type: "button", "aria-pressed": "false", onclick: () => { mirror = !mirror; draw(); } }, t("mirror"));
  const undo = el("button.sim-button", { type: "button", onclick: () => set(entries.slice(0, -1)) }, t("undo"));
  const clear = el("button.sim-button.is-quiet", { type: "button", onclick: () => set([]) }, t("clearAll"));
  const run = el("button.sim-button.is-solid", { type: "button", onclick: start }, t("run"));
  const share = el("button.sim-button", { type: "button", onclick: async () => {
    const url = `${location.origin}${location.pathname}#build=${encode(entries)}`;
    history.replaceState(null, "", url);
    try { await navigator.clipboard.writeText(url); note.textContent = t("copied"); } catch { note.textContent = url; }
  } }, t("share"));
  const example = el("button.sim-button", { type: "button", onclick: () => set(OVAL.map(p => ({ p }))) }, t("example"));
  for (const [count, label] of [[1, "single"], [2, "double"]]) kind.append(el("button", { type: "button", "data-tracks": count, onclick: () => { if (!entries.length) { tracks = count; draw(); } } }, t(label)));
  const node = el("div.editor", {}, svg, status, el("div.editor-tools", {}, undo, right, clear, example), el("div.editor-tools", {}, run, share), note, kind, palette);

  const fromURL = /#build=([^&]+)/.exec(location.hash)?.[1];
  set(decode(fromURL ? unescaped(fromURL) : store.get("build", "")));

  function set(next) { entries = next; if (entries.length) tracks = PIECES[entries[0].p].tracks; store.set("build", encode(entries)); draw(); }
  function append(p) {
    // Easements are laid in pairs: the closing one goes in back to front.
    const def = PIECES[p], out = def.easement && entries.filter(entry => PIECES[entry.p].easement).length % 2 === 1;
    const right = mirror && ["curve", "turnout"].includes(def.kind);
    set([...entries, { p, ...((out ? !right : right) && { mirror: true }), ...(out && { at: "out", exit: "in" }) }]);
  }

  function draw() {
    const groups = { straightPieces: [], curves: [], special: [] };
    for (const [item, def] of Object.entries(PIECES)) {
      if (def.tracks !== tracks || !usable(item)) continue;
      const group = def.kind === "curve" ? "curves" : def.kind === "straight" && !def.bumper && !def.feeder && def.deck === "ground" ? "straightPieces" : "special";
      const size = def.kind === "curve" ? `R${Math.round(def.radius)} ${def.angle}°` : `${Math.round(def.length * 10) / 10} mm`;
      groups[group].push(el("button.palette-piece", { type: "button", onclick: () => append(item), "aria-label": `${item}, ${size}` }, glyph(def), el("b.mono", {}, item), el("span", {}, size)));
    }
    palette.replaceChildren(...Object.entries(groups).filter(([, items]) => items.length).map(([key, items]) => el("section", {}, el("h3.mono", {}, t(key)), el("div.palette-row", {}, ...items))));
    for (const button of kind.children) { const on = Number(button.dataset.tracks) === tracks; button.setAttribute("aria-pressed", String(on)); button.disabled = entries.length > 0 && !on; }
    right.setAttribute("aria-pressed", String(mirror));
    undo.disabled = clear.disabled = share.disabled = run.disabled = !entries.length;
    example.hidden = entries.length > 0;
    if (!entries.length) { svg.setAttribute("viewBox", "-910 -455 1820 910"); svg.replaceChildren(el("rect.plan-board", { x: -900, y: -445, width: 1800, height: 890, rx: 6 })); status.textContent = t("empty"); status.dataset.closed = "false"; return; }
    const layout = customLayout(entries), network = compileLayout(layout), { width, depth } = layout.board, result = closure(network), end = tip(network);
    svg.setAttribute("viewBox", `${-width / 2 - 12} ${-depth / 2 - 12} ${width + 24} ${depth + 24}`);
    svg.replaceChildren(drawTrack(network), ...(result.closed ? [] : [el("path.editor-tip", { d: "M-16 -20L20 0L-16 20Z", transform: `translate(${end.x} ${-end.y}) rotate(${-end.h})` })]));
    status.dataset.closed = String(result.closed);
    status.textContent = `${result.closed ? t("closed") : `${t("gap")} ${result.gap.toFixed(1)} mm · ${t("angle")} ${result.angle.toFixed(1)}°`} — ${entries.length} ${t("pieces")} · ${(width / 1000).toFixed(2)} × ${(depth / 1000).toFixed(2)} m${crosses(network) ? ` · ${t("overlap")}` : ""}`;
  }
  function tip(network) { const entry = entries.at(-1); return network.chains.main.at(-1).connectors[entry.exit ?? "out"]; }

  async function start() {
    LAYOUTS.custom = customLayout(entries);
    SITES.custom = { roads: [], zones: {} };
    store.set("build", encode(entries));
    await ui.changeLayout("custom");
    const length = 4 * 20000 / 150;
    for (const [id, model] of [["c1", "001"], ["c2", "2000"]]) {
      const slot = [4, 2, 1].map(cars => ({ cars, slot: app.ops.findSlot(cars * length / 4) })).find(item => item.slot);
      if (slot) ui.select(await app.addTrain({ id, model, cars: slot.cars, speed: .45, ...slot.slot }));
    }
    app.ops.update(0);
  }
  return { node, update() {}, start, get ready() { return entries.length > 0; }, fromURL: Boolean(fromURL) };
}

function crosses(network) {
  const points = network.edges.flatMap(edge => edge.points.map(p => ({ p, edge })));
  return points.some(({ p, edge }, i) => i % 3 === 0 && points.some((q, j) => j > i && j % 3 === 0 && q.edge.piece !== edge.piece && Math.abs(q.edge.piece.index - edge.piece.index) > 1
    && Math.abs(q.edge.piece.index - edge.piece.index) < network.pieces.length - 1 && Math.hypot(p.x - q.p.x, p.y - q.p.y) < 20));
}
function glyph(def) {
  const points = def.routes.map(route => {
    const angle = def.kind === "curve" ? def.angle : 0;
    return angle ? `M4 20Q24 20 ${24 + 18 * Math.cos(angle / 45)} ${20 - angle * .32}` : `M4 16H${8 + Math.min(36, def.length / 7)}`;
  });
  return el("svg", { viewBox: "0 0 48 26", "aria-hidden": "true" }, el("path", { d: points[0] }), def.tracks > 1 && el("path", { d: points[0], transform: "translate(0 5)" }));
}
