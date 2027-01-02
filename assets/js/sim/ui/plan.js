import { el, t, pick } from "./strings.js";
import { modelInfo } from "./fleet.js";

export const line = points => points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${(-p.y).toFixed(1)}`).join("");

// A static drawing of a compiled layout, highest level last.
export function drawTrack(network, { board = true } = {}) {
  const { width, depth } = network.layout.board;
  const root = el("g");
  if (board) root.append(el("rect.plan-board", { x: -width / 2, y: -depth / 2, width, height: depth, rx: 6 }));
  for (const station of network.layout.stations ?? []) {
    const { x, y, h } = station.center, d = Math.max(20, (station.trackGap ?? 66) - 30);
    root.append(el("rect.plan-platform", { x: -station.length / 2, y: -d / 2, width: station.length, height: d, rx: 5, transform: `translate(${x} ${-y}) rotate(${-h})` }));
  }
  const levels = [...new Set(network.edges.map(edge => edge.piece.z))].sort((a, b) => a - b);
  for (const z of levels) {
    const edges = network.edges.filter(edge => edge.piece.z === z), raised = z > 1;
    if (raised) for (const edge of edges) root.append(el("path.plan-deck", { d: line(edge.points) }));
    for (const edge of edges) root.append(el("path.plan-bed", { d: line(edge.points) }));
    for (const edge of edges) root.append(el("path.plan-rail", { d: line(edge.points) }));
    for (const edge of edges) for (const end of [edge.points[0], edge.points.at(-1)]) {
      const a = (end.h + 90) * Math.PI / 180, c = Math.cos(a) * 7, s = Math.sin(a) * 7;
      root.append(el("path.plan-joint", { d: `M${end.x - c} ${-(end.y - s)}L${end.x + c} ${-(end.y + s)}` }));
    }
    for (const piece of network.pieces) if (piece.z === z && piece.def.bumper) {
      const edge = piece.edges[0], end = edge.ends[1].links.length ? edge.points[0] : edge.points.at(-1), a = (end.h + 90) * Math.PI / 180, c = Math.cos(a) * 15, s = Math.sin(a) * 15;
      root.append(el("path.plan-bumper", { d: `M${end.x - c} ${-(end.y - s)}L${end.x + c} ${-(end.y + s)}` }));
    }
  }
  return root;
}

export function createPlan(app, ui) {
  const svg = el("svg.plan", { role: "group", "aria-label": t("plan"), preserveAspectRatio: "xMidYMid meet" });
  const note = el("p.sim-note", { "aria-live": "polite" }, t("tapTurnout"));
  const legend = el("ul.plan-legend.mono", {}, ...[["G", "clear"], ["Y", "caution"], ["R", "danger"]].map(([aspect, key]) => el("li", {}, el("i", { "data-aspect": aspect }), t(key))));
  const node = el("div.plan-wrap", {}, svg, legend, note);
  let network = null, trainLayer, turnouts = [], signals = [], trainNodes = new Map(), age = 1;

  function build() {
    network = app.network;
    const { width, depth } = network.layout.board, pad = 24;
    svg.setAttribute("viewBox", `${-width / 2 - pad} ${-depth / 2 - pad} ${width + pad * 2} ${depth + pad * 2}`);
    trainLayer = el("g"); trainNodes = new Map();
    const signalLayer = el("g"), turnoutLayer = el("g");
    signals = app.ops.blocks.filter(block => !block.piece && !block.noStop).map(block => {
      const dot = el("circle.plan-signal", { r: 11, visibility: "hidden" });
      signalLayer.append(dot);
      return { block, dot };
    });
    turnouts = network.pieces.filter(piece => piece.def.kind === "turnout").map((piece, number) => {
      const paths = Object.fromEntries(piece.edges.map(edge => [edge.route, el("path.plan-route", { d: line(edge.points) })]));
      const middle = piece.edges[0].points[Math.floor(piece.edges[0].points.length * .55)];
      const toggle = () => {
        const current = app.ops.switches.get(piece.index) ?? "through";
        note.textContent = app.ops.setTurnout(piece.index, current === "through" ? "diverge" : "through") ? t("tapTurnout") : t("locked");
        update(1);
      };
      const group = el("g.plan-turnout", {
        role: "switch", tabindex: "0", onclick: toggle,
        onkeydown: event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); event.stopPropagation(); toggle(); } },
      }, paths.through, paths.diverge, el("circle.plan-hit", { cx: middle.x, cy: -middle.y, r: 62 }), el("text.plan-label", { x: middle.x, y: -middle.y - 30 }, String(number + 1)));
      turnoutLayer.append(group);
      return { piece, number: number + 1, group, paths };
    });
    svg.replaceChildren(drawTrack(network), turnoutLayer, trainLayer, signalLayer,
      ...(network.layout.stations ?? []).map(station => el("text.plan-station", { x: station.center.x, y: -station.center.y + 8 }, pick(station.name))));
  }

  function placeSignals() {
    const flow = new Map();
    for (const train of app.ops.trains) {
      if (train.parked) continue;
      for (const step of [...train.ahead].reverse().concat([...train.path.steps].reverse())) flow.set(app.ops.blockOf.get(step.edge), step.direction * (app.ops.blockOf.get(step.edge).edges.indexOf(step.edge) + 1));
    }
    for (const entry of signals) {
      const seen = flow.get(entry.block);
      if (seen) entry.flow = seen;
      if (!entry.flow) continue;
      // Entry end of the block for the traffic last seen on it.
      const sense = Math.sign(entry.flow), reference = entry.block.edges[Math.abs(entry.flow) - 1];
      let edge = reference, direction = sense;
      for (let i = 0; i < entry.block.edges.length; i++) {
        const back = edge.ends[direction > 0 ? 0 : 1].links[0];
        if (!back || app.ops.blockOf.get(back.edge) !== entry.block || back.edge === reference) break;
        direction = back.end === 1 ? 1 : -1; edge = back.edge;
      }
      const p = direction > 0 ? edge.points[0] : edge.points.at(-1), h = (p.h + (direction > 0 ? 0 : 180) + 90) * Math.PI / 180;
      // Japanese signals stand on the left of the running line.
      entry.dot.setAttribute("cx", p.x + Math.cos(h) * 22); entry.dot.setAttribute("cy", -(p.y + Math.sin(h) * 22));
      entry.dot.setAttribute("visibility", "visible");
      entry.dot.dataset.aspect = app.ops.aspect(edge, direction);
    }
  }

  function update(dt) {
    age += dt;
    if (age < .1) return;
    age = 0;
    if (network !== app.network) build();
    for (const { piece, number, group, paths } of turnouts) {
      const route = app.ops.switches.get(piece.index) ?? "through", locked = app.ops.turnoutLocked(piece.index);
      for (const [key, path] of Object.entries(paths)) path.classList.toggle("is-set", key === route);
      group.classList.toggle("is-locked", locked);
      group.setAttribute("aria-checked", String(route === "diverge"));
      group.setAttribute("aria-label", `${t("turnout")} ${number}: ${t(route === "diverge" ? "diverging" : "straight")}`);
    }
    for (const [train, parts] of trainNodes) if (!app.ops.trains.includes(train)) { parts.group.remove(); trainNodes.delete(train); }
    for (const train of app.ops.trains) {
      let parts = trainNodes.get(train);
      if (!parts) {
        const info = modelInfo(train.consist.model);
        const body = el("path.plan-train", { stroke: info.color }), nose = el("circle.plan-nose", { r: 6 });
        const group = el("g.plan-consist", { onclick: () => ui.select(train) }, el("path.plan-train-edge"), body, nose);
        parts = { group, edge: group.firstChild, body, nose };
        trainNodes.set(train, parts); trainLayer.append(group);
      }
      const { length } = train.consist, count = Math.ceil(length / 24), points = [];
      for (let i = 0; i <= count; i++) points.push(train.path.at(length * i / count));
      const d = line(points);
      parts.edge.setAttribute("d", d); parts.body.setAttribute("d", d);
      const nose = train.path.at(9);
      parts.nose.setAttribute("cx", nose.x); parts.nose.setAttribute("cy", -nose.y);
      parts.group.classList.toggle("is-selected", train === ui.selected);
    }
    placeSignals();
  }
  return { node, update };
}
