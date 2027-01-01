import { el, t, lang, pick, store } from "./strings.js";
import { modelInfo } from "./fleet.js";
import { KMH } from "../ops/index.js";
import { createPlan } from "./plan.js";
import { createTrainsPanel, stateText } from "./trains-panel.js";
import { createDesk } from "./desk.js";
import { createMaps } from "./maps.js";
import { createPartsPanel } from "./parts.js";
import { createEditor } from "./editor.js";
import { createSound } from "./sound.js";

const CAMERAS = ["orbit", "table", "trackside", "follow", "cab", "drone"];
const SWEEP = 135;
const ICONS = {
  play: "M7 5l11 7-11 7z", pause: "M8 5v14M16 5v14", sound: "M4 10v4h4l5 4V6l-5 4zM16 9q3 3 0 6M18.500 6.500q5 5.500 0 11", mute: "M4 10v4h4l5 4V6l-5 4zM17 10l4 4M21 10l-4 4",
  hide: "M4 9l8 7 8-7", show: "M4 15l8-7 8 7", left: "M14 6l-6 6 6 6", right: "M10 6l6 6-6 6", close: "M6 6l12 12M18 6L6 18", sun: "M12 8a4 4 0 100 8 4 4 0 000-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2",
};
const icon = name => el("svg.icon", { viewBox: "0 0 24 24", "aria-hidden": "true" }, el("path", { d: ICONS[name] }));
const clockText = hour => { const minutes = Math.round(hour * 60) % 1440; return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`; };

// Page controls. `app` is the object built in ../main.js.
export function createUI(app) {
  const root = document.getElementById("sim-ui"), { query, capture } = app.ctx;
  const ui = { selected: null, select, changeLayout, update, startCustom: () => view("build").start(), watch: (train, mode) => { select(train); setCamera(mode); } };
  const sound = createSound(app);
  let camera = store.get("camera", "orbit"), open = null, age = 1, hidden = false, lastNetwork = null;
  if (!CAMERAS.includes(camera)) camera = "orbit";

  // ---- Power pack
  const pointer = el("i.knob-pointer"), knob = el("div.knob", {
    role: "slider", tabindex: "0", "aria-label": t("throttle"), "aria-valuemin": 0, "aria-valuemax": 100, "aria-orientation": "horizontal",
    onkeydown: event => {
      const change = { ArrowUp: .05, ArrowRight: .05, ArrowDown: -.05, ArrowLeft: -.05, PageUp: .2, PageDown: -.2, Home: -1, End: 1 }[event.key];
      if (change) { event.preventDefault(); event.stopPropagation(); nudge(change); }
    },
    onwheel: event => { event.preventDefault(); nudge(-Math.sign(event.deltaY) * .03); },
  }, el("span.knob-cap", {}, pointer));
  knob.addEventListener("wheel", event => event.preventDefault(), { passive: false });
  let grip = null;
  const angleAt = event => { const box = knob.getBoundingClientRect(); return Math.atan2(event.clientX - box.left - box.width / 2, box.top + box.height / 2 - event.clientY) * 180 / Math.PI; };
  knob.addEventListener("pointerdown", event => { knob.setPointerCapture(event.pointerId); grip = angleAt(event); knob.classList.add("is-held"); });
  knob.addEventListener("pointermove", event => {
    if (grip === null || !ui.selected) return;
    const angle = angleAt(event), turn = ((angle - grip) % 360 + 540) % 360 - 180;
    grip = angle;
    nudge(turn / (SWEEP * 2));
  });
  for (const type of ["pointerup", "pointercancel"]) knob.addEventListener(type, () => { grip = null; knob.classList.remove("is-held"); });
  const marks = el("svg.knob-scale", { viewBox: "-50 -50 100 100", "aria-hidden": "true" }, ...Array.from({ length: 11 }, (_, i) => {
    const a = (-SWEEP + i * SWEEP / 5) * Math.PI / 180, r = i % 5 ? 44 : 41;
    return el("line", { x1: Math.sin(a) * r, y1: -Math.cos(a) * r, x2: Math.sin(a) * 48, y2: -Math.cos(a) * 48 });
  }));

  const swatch = el("i.swatch"), name = el("span.dock-name"), status = el("span.dock-status.mono", { "aria-live": "polite" });
  const speed = el("output.dock-speed", {}, "0");
  const ahead = el("button", { type: "button", onclick: () => direction(false) }, t("forward")), back = el("button", { type: "button", onclick: () => direction(true) }, t("backward"));
  const stop = el("button.stop-button", { type: "button", onclick: () => ui.selected && app.ops.stop(ui.selected) }, t("stop"));
  const nudge = change => { if (!ui.selected) return; const base = ui.selected.parked ? 0 : ui.selected.throttle; app.ops.setThrottle(ui.selected, base + change); age = 1; };
  function direction(reversed) {
    const train = ui.selected;
    if (train && (train.reversed !== train.reverseRequested) !== reversed) { app.ops.reverse(train); age = 1; }
  }

  // ---- View
  const cameras = el("div.segmented.camera-modes", { role: "group", "aria-label": t("camera") }, ...CAMERAS.map(mode => el("button", { type: "button", "data-mode": mode, onclick: () => setCamera(mode) }, t(mode))));
  const clock = el("output.time-value.mono"), time = el("input.time-slider", { type: "range", min: 0, max: 24, step: .25, "aria-label": t("time"), oninput: () => setTime(Number(time.value)) });
  const pauseButton = iconButton("pause", t("pause"), togglePause), soundButton = iconButton("mute", t("sound"), toggleSound), hideButton = iconButton("hide", t("hide"), () => setHidden(true));
  soundButton.setAttribute("aria-pressed", "false");

  const dock = el("section.dock", { "aria-label": t("drive") },
    el("div.dock-train", {}, iconButton("left", t("previous"), () => cycle(-1)), el("button.dock-title", { type: "button", onclick: () => show("trains") }, swatch, el("span", {}, name, status)), iconButton("right", t("next"), () => cycle(1))),
    el("div.dock-power", {}, el("div.knob-wrap", {}, marks, knob), el("div.power-side", {}, el("div.readout", {}, speed, el("span.mono", {}, t("kmh"))), el("div.power-buttons", {}, el("div.segmented.direction", { role: "group", "aria-label": t("direction") }, ahead, back), stop))),
    el("div.dock-view", {}, cameras, el("label.time", {}, icon("sun"), time, clock)),
    el("div.dock-tools", {}, pauseButton, soundButton, hideButton));

  // ---- Header and panels
  const mapName = el("span"), mapButton = el("button.layout-picker", { type: "button", "aria-expanded": "false", onclick: () => show(open === "maps" ? null : "maps") }, mapName, icon("hide"));
  const other = lang === "ja" ? "en" : "ja";
  const language = el("a.sim-language.mono", { href: lang === "ja" ? "/simulator/" : "/ja/simulator/", lang: other, hreflang: other, onclick: () => { language.href = language.getAttribute("href").split(/[?#]/)[0] + `?layout=${app.layoutId === "custom" ? "three-tatami" : app.layoutId}` + location.hash; } }, lang === "ja" ? "EN" : "日本語");
  const panels = {};
  const tabs = el("nav.sim-tabs", { "aria-label": t("settings") });
  const title = el("h2", { tabindex: "-1" }), content = el("div.panel-body"), panel = el("aside.sim-panel", { hidden: true, "aria-labelledby": "panel-title" }, el("header", {}, title, iconButton("close", t("close"), () => show(null))), content);
  title.id = "panel-title";
  const views = { maps: () => createMaps(app, ui), desk: () => createDesk(app, ui), trains: () => createTrainsPanel(app, ui), plan: () => createPlan(app, ui), parts: () => createPartsPanel(app), build: () => createEditor(app, ui), settings: settingsPanel };
  for (const id of Object.keys(views)) {
    if (id === "maps") { panels.maps = { button: mapButton, view: null }; continue; }
    const button = el("button", { type: "button", "aria-expanded": "false", onclick: () => show(open === id ? null : id) }, t(id));
    panels[id] = { button, view: null };
    tabs.append(button);
  }
  const desk = el("section.desk", { hidden: true, "aria-label": t("desk") });
  const reveal = el("button.reveal", { type: "button", "aria-label": t("show"), hidden: true, onclick: () => setHidden(false) }, icon("show"));
  root.replaceChildren(el("header.sim-header", {}, el("a.brand", { href: lang === "ja" ? "/ja/" : "/", "aria-label": t("home") }, "Seibu ", el("i", {}, "trains")), mapButton, language), tabs, panel, dock, desk, reveal);
  // The 3D view shrinks to what the desk leaves free.
  new ResizeObserver(() => { app.ctx.canvas.style.height = desk.hidden ? "" : `calc(100% - ${desk.offsetHeight}px)`; dispatchEvent(new Event("resize")); }).observe(desk);

  function view(id) { return panels[id].view ??= views[id](); }
  function show(id) {
    const previous = open;
    open = id;
    for (const [key, { button }] of Object.entries(panels)) button.setAttribute("aria-expanded", String(key === id));
    panel.hidden = !id || id === "desk"; desk.hidden = id !== "desk";
    root.classList.toggle("has-panel", !panel.hidden); root.classList.toggle("has-desk", !desk.hidden);
    if (!id) { if (previous) panels[previous].button.focus({ preventScroll: true }); return; }
    if (id === "desk") { desk.replaceChildren(view(id).node); view(id).update(1); return; }
    title.textContent = t(id); panel.dataset.panel = id;
    content.replaceChildren(view(id).node); content.scrollTop = 0;
    view(id).update(1);
    title.focus({ preventScroll: true });
  }

  function settingsPanel() {
    const quality = el("div.segmented", { role: "group", "aria-label": t("quality") }, ...["auto", "low", "medium", "high"].map(level => el("button", { type: "button", "data-level": level, "aria-pressed": String(level === app.ctx.quality), onclick: () => {
      store.set("quality", level); setQuality(level);
      for (const button of quality.children) button.setAttribute("aria-pressed", String(button.dataset.level === level));
    } }, t(level))));
    const volume = el("input", { type: "range", min: 0, max: 1, step: .05, value: store.get("volume", .6), "aria-label": t("volume"), oninput: () => { sound.setVolume(Number(volume.value)); store.set("volume", Number(volume.value)); } });
    const keys = [["↑ ↓", "kThrottle"], ["R", "direction"], ["S", "stop"], ["[ ]", "kTrains"], ["1–6", "kCamera"], ["T P L B", "kPanels"], ["C", "kDesk"], ["Space", "pause"], ["M", "sound"], ["H", "kHide"]];
    return { update() {}, node: el("div.settings", {}, el("h3", {}, t("quality")), quality, el("h3", {}, t("volume")), volume, el("h3", {}, t("keys")), el("dl.keys", {}, ...keys.flatMap(([key, label]) => [el("dt.mono", {}, key), el("dd", {}, t(label))]))) };
  }
  function setQuality(level) { app.ctx.quality = level; app.stage.setQuality?.(level); }

  // ---- Actions
  function iconButton(name, label, onclick) { return el("button.icon-button", { type: "button", "aria-label": label, title: label, onclick }, icon(name)); }
  const swapIcon = (button, name, label) => { button.replaceChildren(icon(name)); button.setAttribute("aria-label", label); button.title = label; };
  function select(train) {
    ui.selected = app.selected = train ?? null; age = 1;
    if (["follow", "cab", "trackside", "drone"].includes(camera) && train) applyCamera();
  }
  function cycle(step) { const { trains } = app.ops; if (trains.length) select(trains[(trains.indexOf(ui.selected) + step + trains.length) % trains.length]); }
  function applyCamera() { app.stage.setCamera?.(camera, { train: ui.selected }); }
  function setCamera(mode) { camera = mode; store.set("camera", mode); applyCamera(); markCamera(); }
  function markCamera() { for (const button of cameras.children) button.setAttribute("aria-pressed", String(button.dataset.mode === camera)); }
  function setTime(hour, save = true) {
    app.stage.setTimeOfDay(hour); time.value = hour; clock.textContent = clockText(hour); time.setAttribute("aria-valuetext", clockText(hour));
    time.style.setProperty("--at", hour / 24);
    document.documentElement.dataset.theme = hour < 5.75 || hour >= 18.25 ? "night" : "morning";
    if (save) store.set("time", hour);
  }
  function togglePause() { app.paused = !app.paused; swapIcon(pauseButton, app.paused ? "play" : "pause", t(app.paused ? "resume" : "pause")); pauseButton.setAttribute("aria-pressed", String(app.paused)); }
  async function toggleSound() { const on = await sound.toggle(); swapIcon(soundButton, on ? "sound" : "mute", t("sound")); soundButton.setAttribute("aria-pressed", String(on)); }
  function setHidden(value) { hidden = value; root.classList.toggle("is-hidden", value); reveal.hidden = !value; if (value) { show(null); reveal.focus({ preventScroll: true }); } }

  async function changeLayout(id) {
    if (app.loading) return;
    root.classList.add("is-loading"); root.setAttribute("aria-busy", "true");
    await new Promise(resolve => setTimeout(resolve, 30));
    try { await app.loadLayout(id); store.set("layout", id === "custom" ? null : id); }
    catch (error) { console.error(error); if (id !== "three-tatami") await app.loadLayout("three-tatami"); }
    root.classList.remove("is-loading"); root.removeAttribute("aria-busy");
    refreshLayout();
  }
  function refreshLayout() {
    lastNetwork = app.network;
    mapName.textContent = pick(app.network.layout.name);
    mapButton.setAttribute("aria-label", `${t("layout")}: ${mapName.textContent}`);
    select(app.ops.trains.find(train => !train.parked) ?? app.ops.trains[0]);
    applyCamera();
  }

  addEventListener("keydown", event => {
    if (app.loading || event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.("input, select, textarea")) return;
    const key = event.key.toLowerCase();
    const panelKey = { t: "trains", p: "plan", l: "parts", b: "build", c: "desk" }[key];
    if (key === "escape") { if (open) show(null); else if (hidden) setHidden(false); return; }
    if (panelKey) { if (hidden) setHidden(false); show(open === panelKey ? null : panelKey); }
    else if (open === "desk" && view("desk").press(key)) { /* the cabs took it */ }
    else if (key === " ") { if (event.target.closest?.("button, a, [role=switch]")) return; togglePause(); }
    else if (key === "h") setHidden(!hidden);
    else if (key === "arrowup") nudge(.05);
    else if (key === "arrowdown") nudge(-.05);
    else if (key === "r") ui.selected && direction(!(ui.selected.reversed !== ui.selected.reverseRequested));
    else if (key === "s") stop.click();
    else if (key === "[") cycle(-1);
    else if (key === "]") cycle(1);
    else if (key === "m") toggleSound();
    else if (CAMERAS[key - 1]) setCamera(CAMERAS[key - 1]);
    else return;
    event.preventDefault();
  });

  function update(dt) {
    sound.update(dt);
    age += dt || .02;
    if (lastNetwork !== app.network && !app.loading) refreshLayout();
    if (open) view(open).update(dt || .02);
    if (age < .08) return;
    age = 0;
    if (ui.selected && !app.ops.trains.includes(ui.selected)) select(app.ops.trains[0]);
    const train = ui.selected;
    dock.classList.toggle("no-train", !train);
    if (!train) { name.textContent = t("noTrains"); status.textContent = ""; speed.textContent = "0"; return; }
    const info = modelInfo(train.consist.model), throttle = train.parked ? 0 : train.throttle;
    swatch.style.setProperty("--swatch", info.color);
    if (name.textContent !== info.name) name.textContent = info.name;
    const line = stateText(train);
    if (status.textContent !== line) status.textContent = line;
    speed.textContent = Math.round(train.speed * KMH);
    pointer.parentNode.style.transform = `rotate(${-SWEEP + throttle * SWEEP * 2}deg)`;
    knob.setAttribute("aria-valuenow", Math.round(throttle * 100));
    const reversed = train.reversed !== train.reverseRequested;
    ahead.setAttribute("aria-pressed", String(!reversed)); back.setAttribute("aria-pressed", String(reversed));
    dock.classList.toggle("is-turning", train.reverseRequested);
  }

  sound.setVolume(store.get("volume", .6));
  if (!capture) { const quality = store.get("quality", null); if (quality && !query.has("quality")) setQuality(quality); }
  setTime(query.has("time") || capture ? app.stage.timeOfDay : store.get("time", app.stage.timeOfDay), false);
  markCamera(); refreshLayout();
  if (query.has("hide")) setHidden(true);
  if (/#build=/.test(location.hash)) { show("build"); }
  if (query.has("panel") && views[query.get("panel")]) show(query.get("panel"));
  update(0);
  // Test and capture hooks.
  return Object.assign(ui, { show, setCamera, setTime, setHidden, sound });
}
