import { el, t, lang } from "./strings.js";
import { modelInfo } from "./fleet.js";
import { drawTrack, line } from "./plan.js";
import { stateText } from "./trains-panel.js";
import { nextStep } from "../ops/blocks.js";
import { KMH } from "../ops/index.js";

const trackName = number => lang === "ja" ? `${number}番線` : `Track ${number}`;
const LOOKAHEAD = 1900; // mm of route drawn in front of each cab's train
const CABS = [{ id: "a", letter: "A", keys: ["w", "s"] }, { id: "b", letter: "B", keys: ["arrowup", "arrowdown"] }];

// The control desk: two cabs, each driving its own train, and a lever for every turnout.
export function createDesk(app, ui) {
  const maps = el("div.desk-maps"), levers = el("div.desk-levers", { role: "group", "aria-label": t("levers") });
  const note = el("p.desk-note", { "aria-live": "polite" }), normal = el("button.sim-button", { type: "button", onclick: () => { for (const { piece } of turnouts) app.ops.requestTurnout(piece.index, "through"); refresh(); } }, t("allStraight"));
  const cabs = CABS.map(createCab);
  const node = el("div.desk-inner", {}, cabs[0].node, el("div.desk-track", {}, maps, el("div.desk-bar", {}, note, normal), levers), cabs[1].node);
  let network = null, turnouts = [], drawings = [], age = 1;

  function refresh() { age = 1; update(0); }

  function createCab({ id, letter, keys }) {
    const cab = { id, train: null };
    const pick = el("select", { "aria-label": `${t("cabName")} ${letter}: ${t("trains")}`, onchange: () => assign(cab, app.ops.trains[Number(pick.value)]) });
    const speed = el("output.cab-speed", {}, "0"), status = el("span.cab-status.mono");
    const handle = el("i.cab-handle"), lever = el("div.cab-lever", {
      role: "slider", tabindex: "0", "aria-orientation": "vertical", "aria-label": `${t("cabName")} ${letter}: ${t("throttle")}`, "aria-valuemin": 0, "aria-valuemax": 100,
      onkeydown: event => {
        const change = { ArrowUp: .05, ArrowRight: .05, ArrowDown: -.05, ArrowLeft: -.05, PageUp: .2, PageDown: -.2, Home: -1, End: 1 }[event.key];
        if (change) { event.preventDefault(); event.stopPropagation(); cab.nudge(change); }
      },
    }, handle);
    const aim = event => {
      const box = lever.getBoundingClientRect(), inset = 15;
      drive(1 - (event.clientY - box.top - inset) / (box.height - inset * 2));
    };
    lever.addEventListener("pointerdown", event => { if (lever.getAttribute("aria-disabled") === "true") return; lever.setPointerCapture(event.pointerId); aim(event); });
    lever.addEventListener("pointermove", event => { if (lever.hasPointerCapture(event.pointerId)) aim(event); });
    const drive = value => { if (!cab.train || cab.train.parked) return; app.ops.setThrottle(cab.train, value); refresh(); };
    const turn = reversed => { const { train } = cab; if (train && (train.reversed !== train.reverseRequested) !== reversed) app.ops.reverse(train); refresh(); };
    const ahead = el("button", { type: "button", onclick: () => turn(false) }, t("forward")), back = el("button", { type: "button", onclick: () => turn(true) }, t("backward"));
    const stop = el("button.stop-button", { type: "button", onclick: () => { if (cab.train) app.ops.stop(cab.train); refresh(); } }, t("stop"));
    const sendOut = el("button.sim-button.is-solid", { type: "button", onclick: () => { const result = app.ops.dispatch(cab.train); note.textContent = result.ok ? "" : t(result.reason); refresh(); } }, t("dispatch"));
    const look = mode => el("button", { type: "button", onclick: () => cab.train && ui.watch(cab.train, mode) }, t(mode));
    cab.nudge = change => cab.train && drive(cab.train.throttle + change);
    cab.node = el(`section.cab.cab-${id}`, { "aria-label": `${t("cabName")} ${letter}` },
      el("header", {}, el("b.cab-letter", {}, letter), pick),
      el("div.cab-body", {}, lever, el("div.cab-side", {},
        el("div.readout", {}, speed, el("span.mono", {}, t("kmh"))), status,
        el("div.segmented.direction", { role: "group", "aria-label": t("direction") }, ahead, back), stop, sendOut,
        el("div.segmented.cab-look", { role: "group", "aria-label": t("camera") }, look("follow"), look("cab")))),
      el("p.cab-keys.mono", {}, keys.map(key => ({ arrowup: "↑", arrowdown: "↓" })[key] ?? key.toUpperCase()).join(" / ")));
    let listed = "";
    cab.update = () => {
      const { train } = cab, { trains } = app.ops;
      const now = trains.map(item => item.id + item.consist.model + item.parked).join() + trains.indexOf(train);
      if (now !== listed) {
        listed = now;
        const options = parked => trains.map((item, i) => [item, i]).filter(([item]) => item.parked === parked).map(([item, i]) => el("option", { value: i, selected: item === train }, `${i + 1} · ${modelInfo(item.consist.model).name}`));
        const group = (label, children) => { if (!children.length) return null; const node = el("optgroup", { label }); node.append(...children); return node; };
        pick.replaceChildren(...[group(t("mainLine"), options(false)), group(t("yard"), options(true))].filter(Boolean));
      }
      const throttle = !train || train.parked ? 0 : train.throttle, reversed = train && train.reversed !== train.reverseRequested;
      lever.style.setProperty("--at", throttle);
      lever.setAttribute("aria-valuenow", Math.round(throttle * 100));
      lever.setAttribute("aria-disabled", String(!train || train.parked));
      speed.textContent = train ? Math.round(train.speed * KMH) : 0;
      status.textContent = train ? stateText(train) : t("noTrains");
      ahead.setAttribute("aria-pressed", String(Boolean(train) && !reversed)); back.setAttribute("aria-pressed", String(Boolean(reversed)));
      for (const button of [ahead, back]) button.disabled = !train || train.parked || Boolean(train.task);
      stop.hidden = Boolean(train?.parked); sendOut.hidden = !train?.parked;
    };
    return cab;
  }

  // Two cabs never share a train: taking the other cab's train swaps them.
  function assign(cab, train) {
    const other = cabs.find(item => item !== cab);
    if (other.train === train) other.train = cab.train;
    cab.train = train ?? null;
    refresh();
  }

  function build() {
    network = app.network;
    const running = app.ops.trains.filter(train => !train.parked), first = ui.selected && !ui.selected.parked ? ui.selected : running[0];
    cabs[0].train = first ?? null;
    cabs[1].train = running.find(train => train !== first) ?? null;
    const leads = new Map();
    app.ops.sidings.forEach((siding, i) => { const last = siding.steps.filter(step => step.route === "diverge" || siding.plan.get(step.edge.piece.index) === "diverge").at(-1); if (last) leads.set(last.edge.piece.index, trackName(i + 1)); });
    const throats = new Set(app.ops.sidings.map(siding => siding.throat.index));
    turnouts = network.pieces.filter(piece => piece.def.kind === "turnout").map((piece, i) => {
      const toggle = () => throwLever(piece);
      const button = el("button.lever", { type: "button", role: "switch", onclick: toggle },
        el("span.lever-number.mono", {}, String(i + 1)), el("span.lever-plate", {}, el("i.lever-bat")), el("i.lever-lamp"), el("span.lever-to", {}, throats.has(piece.index) ? t("yardEntry") : leads.get(piece.index) ?? ""));
      return { piece, number: i + 1, button, toggle };
    });
    levers.replaceChildren(...turnouts.map(item => item.button));
    levers.hidden = normal.hidden = !turnouts.length;
    note.textContent = turnouts.length ? t("leverHelp") : t("noTurnouts");
    drawings = [drawing("whole")];
    if (turnouts.length) drawings.push(drawing("yard"));
    maps.replaceChildren(...drawings.map(item => item.svg));
  }

  function drawing(kind) {
    const { width, depth } = network.layout.board, routes = el("g"), points = el("g"), trains = el("g");
    let box = [-width / 2 - 20, -depth / 2 - 20, width + 40, depth + 40];
    if (kind === "yard") {
      const used = [...new Set(app.ops.sidings.flatMap(siding => siding.steps.map(step => step.edge)).concat(turnouts.flatMap(({ piece }) => piece.edges)))].flatMap(edge => edge.points);
      const xs = used.map(p => p.x), ys = used.map(p => -p.y), pad = 48;
      box = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + pad * 2, Math.max(...ys) - Math.min(...ys) + pad * 2];
    }
    const marks = kind === "yard" ? turnouts.map(({ piece, number, toggle }) => {
      const paths = Object.fromEntries(piece.edges.map(edge => [edge.route, el("path.plan-route", { d: line(edge.points) })]));
      const middle = piece.edges[0].points[Math.floor(piece.edges[0].points.length * .55)];
      const group = el("g.plan-turnout", { onclick: toggle }, paths.through, paths.diverge, el("circle.plan-hit", { cx: middle.x, cy: -middle.y, r: 62 }), el("text.plan-label", { x: middle.x + 16, y: -middle.y + 62 }, String(number)));
      points.append(group);
      return { piece, group, paths };
    }) : [];
    if (kind === "yard") app.ops.sidings.forEach((siding, i) => {
      const end = siding.edge.points.find((_, k, all) => k === (siding.edge.ends[1].links.length ? 0 : all.length - 1));
      points.append(el("text.plan-label.desk-track-number", { x: end.x - 26, y: -end.y + 11 }, String(i + 1)));
    });
    const svg = el(`svg.plan.desk-${kind}`, { viewBox: box.join(" "), "aria-hidden": "true" }, drawTrack(network, { board: false }), routes, points, trains);
    return { svg, marks, routes, trains, nodes: new Map() };
  }

  function throwLever(piece) {
    const { ops } = app, current = ops.switches.get(piece.index) ?? "through", aim = ops.pending.get(piece.index) ?? current;
    const thrown = ops.requestTurnout(piece.index, aim === "through" ? "diverge" : "through");
    note.textContent = thrown ? t("leverHelp") : t("leverWaits");
    refresh();
  }

  // The rails a train will take with the points as they lie now.
  function routeAhead(train) {
    const steps = [];
    let step = train.path.steps.at(-1), length = 0;
    while (length < LOOKAHEAD && (step = nextStep(step, app.ops.switches, train.task?.plan)) && !steps.includes(step.edge)) { steps.push(step.edge); length += step.edge.length; }
    return [train.path.steps.at(-1).edge, ...steps].map(edge => line(edge.points)).join("");
  }

  function update(dt) {
    age += dt;
    if (age < .1) return;
    age = 0;
    if (network !== app.network) build();
    const { ops } = app;
    for (const cab of cabs) {
      // Changing a train's model replaces it with a new one of the same name.
      if (cab.train && !ops.trains.includes(cab.train)) cab.train = ops.trains.find(train => train.id === cab.train.id) ?? ops.trains.find(train => !train.parked && !cabs.some(item => item.train === train)) ?? null;
      cab.update();
    }
    for (const { piece, number, button } of turnouts) {
      const route = ops.switches.get(piece.index) ?? "through", waiting = ops.pending.has(piece.index), locked = ops.turnoutLocked(piece.index), aim = ops.pending.get(piece.index) ?? route;
      button.setAttribute("aria-checked", String(aim === "diverge"));
      button.dataset.lamp = waiting ? "wait" : locked ? "locked" : route;
      button.setAttribute("aria-label", `${t("turnout")} ${number}: ${t(route === "diverge" ? "diverging" : "straight")}${waiting ? `, ${t("waiting")}` : locked ? `, ${t("inUse")}` : ""}`);
    }
    for (const { marks, routes, trains, nodes } of drawings) {
      for (const { piece, group, paths } of marks) {
        const route = ops.switches.get(piece.index) ?? "through";
        for (const [key, path] of Object.entries(paths)) path.classList.toggle("is-set", key === route);
        group.classList.toggle("is-locked", ops.turnoutLocked(piece.index));
      }
      routes.replaceChildren(...cabs.filter(cab => cab.train && !cab.train.parked).map(cab => el(`path.desk-route.is-${cab.id}`, { d: routeAhead(cab.train) })));
      for (const [train, path] of nodes) if (!ops.trains.includes(train)) { path.remove(); nodes.delete(train); }
      for (const train of ops.trains) {
        if (!nodes.has(train)) { const path = el("path"); nodes.set(train, path); trains.append(path); }
        const cab = cabs.find(item => item.train === train), { length } = train.consist, count = Math.ceil(length / 30);
        nodes.get(train).setAttribute("class", `desk-train ${cab ? `is-${cab.id}` : ""}`);
        nodes.get(train).setAttribute("d", line(Array.from({ length: count + 1 }, (_, i) => train.path.at(length * i / count))));
      }
    }
  }

  // Returns true when the desk used the key.
  function press(key) {
    for (const [i, { keys: [up, down] }] of CABS.entries()) if (key === up || key === down) { cabs[i].nudge(key === up ? .05 : -.05); return true; }
    return false;
  }
  return { node, update, press };
}
