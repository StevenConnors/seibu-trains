import { el, t } from "./strings.js";
import { fleet, modelInfo } from "./fleet.js";
import { KMH } from "../ops/index.js";

const MAX_CARS = 10;
export const stateText = train => t(train.task && train.state === "running" ? "shunting" : train.state);

export function createTrainsPanel(app, ui) {
  const list = el("ol.train-list"), message = el("p.sim-note", { "aria-live": "polite" });
  const form = el("form.add-train", { onsubmit: event => { event.preventDefault(); add(); } });
  const node = el("div", {}, list, message, form);
  let rows = new Map(), key = "", age = 1, serial = 1, working = false;
  const say = text => { message.textContent = text ?? ""; };

  const models = fleet();
  const model = el("select", { id: "add-model", onchange: fillLiveries }, ...models.map(item => el("option", { value: item.id }, item.name)));
  const livery = el("select", { id: "add-livery" }), liveryField = el("label.field", {}, el("span.mono", {}, t("livery")), livery);
  const cars = el("select", { id: "add-cars" }, ...Array.from({ length: MAX_CARS - 1 }, (_, i) => el("option", { value: i + 2, selected: i === 2 }, `${i + 2} ${t("cars")}`)));
  const place = el("select", { id: "add-place" }, el("option", { value: "" }, t("anywhere")), el("option", { value: "main" }, t("mainLine")), el("option", { value: "yard" }, t("yard")));
  const button = el("button.sim-button.is-solid", { type: "submit" }, t("addButton"));
  form.append(el("h3", {}, t("add")), el("label.field", {}, el("span.mono", {}, t("model")), model), liveryField,
    el("label.field", {}, el("span.mono", {}, t("cars")), cars), el("label.field", {}, el("span.mono", {}, t("place")), place), button);
  fillLiveries();

  function fillLiveries() {
    const { liveries } = modelInfo(model.value);
    livery.replaceChildren(...liveries.map(item => el("option", { value: item.id }, item.name)));
    liveryField.hidden = liveries.length < 2;
  }

  async function busy(task) {
    if (working) return;
    working = true; node.setAttribute("aria-busy", "true"); button.textContent = t("loading");
    try { await task(); say(); }
    catch (error) { console.warn(error); say(/free track/i.test(error.message) ? t("noSpace") : t("failed")); }
    working = false; node.removeAttribute("aria-busy"); button.textContent = t("addButton"); key = ""; update(1);
  }
  const add = () => busy(async () => {
    const count = Number(cars.value), parked = place.value === "yard" ? true : place.value === "main" ? false : undefined;
    const slot = app.ops.findSlot(count * 20000 / 150, { parked });
    if (!slot) throw new Error("No free track");
    const stops = (app.network.layout.stations ?? []).map(station => station.id);
    ui.select(await app.addTrain({ id: `added-${serial++}`, model: model.value, livery: livery.value || undefined, cars: count, speed: .45, stops, ...slot }));
  });
  const change = (train, patch) => busy(async () => { const next = await app.replaceTrain(train, patch); if (ui.selected === train) ui.select(next); });

  function row(train) {
    const { spec } = train, info = modelInfo(train.consist.model), count = train.consist.cars.length;
    const status = el("span.train-status.mono");
    const yard = el("button.sim-button", { type: "button", onclick: () => {
      const result = train.parked ? app.ops.dispatch(train) : app.ops.stable(train);
      say(result.ok ? "" : t(result.reason)); update(1);
    } });
    const choose = el("button.train-pick", { type: "button", onclick: () => ui.select(train) }, el("i.swatch", { style: `--swatch:${info.color}` }), el("span.train-name", {}, info.name));
    const swap = el("select", { "aria-label": t("model"), onchange: event => change(train, { model: event.target.value, livery: undefined }) },
      ...models.map(item => el("option", { value: item.id, selected: item.id === train.consist.model }, item.name)));
    const paint = info.liveries.length > 1 && el("select", { "aria-label": t("livery"), onchange: event => change(train, { livery: event.target.value }) },
      ...info.liveries.map(item => el("option", { value: item.id, selected: item.id === spec.livery }, item.name)));
    const stations = app.network.layout.stations?.length;
    const stops = stations > 0 && el("label.check", {}, el("input", { type: "checkbox", checked: train.stopsAt.size > 0, onchange: event => {
      train.stopsAt.clear(); if (event.target.checked) for (const station of app.network.layout.stations) train.stopsAt.add(station.id);
    } }), t("stops"));
    const item = el("li.train-row", {}, el("div.train-head", {}, choose, status),
      el("div.train-tools", {}, swap, paint,
        el("span.stepper", { role: "group", "aria-label": t("cars") },
          el("button", { type: "button", "aria-label": t("fewer"), disabled: count <= 1, onclick: () => change(train, { cars: count - 1 }) }, "−"),
          el("output.mono", {}, `${count} ${t("cars")}`),
          el("button", { type: "button", "aria-label": t("more"), disabled: count >= MAX_CARS, onclick: () => change(train, { cars: count + 1 }) }, "+")),
        stops, app.ops.sidings.length > 0 && yard,
        el("button.sim-button.is-quiet", { type: "button", onclick: () => { app.removeTrain(train); update(1); } }, t("remove"))));
    return { item, status, yard, choose };
  }

  function update(dt) {
    age += dt;
    if (age < .25) return;
    age = 0;
    const now = app.ops.trains.map(train => train.id).join() + app.layoutId + app.ops.trains.map(train => train.consist.cars.length + train.consist.model).join();
    if (now !== key) {
      key = now;
      rows = new Map(app.ops.trains.map(train => [train, row(train)]));
      list.replaceChildren(...(rows.size ? [...rows.values()].map(entry => entry.item) : [el("li.sim-note", {}, t("noTrains"))]));
    }
    for (const [train, entry] of rows) {
      entry.status.textContent = train.speed > 0 ? `${stateText(train)} · ${Math.round(train.speed * KMH)} km/h` : stateText(train);
      entry.yard.textContent = t(train.parked ? "dispatch" : "stable");
      entry.yard.disabled = Boolean(train.task);
      entry.item.classList.toggle("is-selected", train === ui.selected);
      entry.choose.setAttribute("aria-pressed", String(train === ui.selected));
    }
  }
  return { node, update };
}
