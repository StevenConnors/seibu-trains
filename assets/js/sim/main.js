import * as THREE from "three";
import { LAYOUTS } from "./core/layouts.js";
import { compileLayout } from "./core/network.js";
import { createTrack } from "./track/index.js";
import { createScenery, loadTextures } from "./scenery/index.js";
import { createStage } from "./stage/index.js";
import { createOperations } from "./ops/index.js";
import { createUI } from "./ui/index.js";
import { progress, finish, fail } from "./ui/boot.js";
import { loadConsist } from "./trains/index.js";
import { breathe } from "./pace.js";

// Query: ?layout=one-tatami  ?capture (no clock; drive with sim.step)  ?time=18.5  ?debug (report shader errors)
// World units are millimetres at model scale (1:150). Rail head is height 0 + piece z.
const query = new URLSearchParams(location.search);
const canvas = document.getElementById("sim-canvas");
const capture = query.has("capture");
THREE.DefaultLoadingManager.onProgress = (url, loaded, total) => progress(.1 + .8 * loaded / Math.max(total, 12));
addEventListener("unhandledrejection", event => { if (!app.ready) fail(event.reason); });
const app = { layouts: LAYOUTS, time: 0, paused: false, rate: 1, loading: false };
progress(.08);
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture, powerPreference: "high-performance" }); }
catch (error) { const reason = new Error(`WebGL unavailable: ${error.message}`); fail(reason); throw reason; }
renderer.debug.checkShaderErrors = query.has("debug"); // asking makes every new shader block
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setPixelRatio(capture ? 1 : Math.min(devicePixelRatio || 1, 1.75));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 5, 12000);
const ctx = { THREE, scene, camera, renderer, canvas, query, capture, lang: document.documentElement.lang, quality: query.get("quality") ?? "auto" };

app.ctx = ctx;
ctx.sim = app;
window.sim = app;

app.loadLayout = async id => {
  app.loading = true;
  try { await buildLayout(id); } finally { app.loading = false; }
};
async function buildLayout(id) {
  app.layoutId = LAYOUTS[id] ? id : "three-tatami";
  for (const part of [app.track, app.scenery]) if (part) { scene.remove(part.group); part.dispose?.(); }
  app.track = app.scenery = null;
  for (const train of app.ops?.trains ?? []) { for (const car of train.consist.cars) scene.remove(car.object); train.consist.dispose(); }
  const network = app.network = ctx.network = compileLayout(LAYOUTS[app.layoutId]);
  app.ops = ctx.ops = createOperations(ctx, network);
  // Trains and textures download while the world is built; allSettled so that either can fail first.
  const specs = network.layout.trains, loads = Promise.allSettled(specs.map(loadFor)), textures = loadTextures(app.layoutId);
  textures.catch(() => {});
  try {
    await breathe();
    app.track = await createTrack(ctx, network); scene.add(app.track.group);
    app.scenery = await createScenery(ctx, network, textures); scene.add(app.scenery.group);
    const results = await loads, failed = results.find(result => result.status === "rejected");
    if (failed) throw failed.reason;
    specs.forEach((spec, i) => place(spec, results[i].value));
  } catch (error) {
    const placed = new Set(app.ops.trains.map(train => train.consist));
    for (const { value } of await loads) if (value && !placed.has(value)) value.dispose();
    throw error;
  }
  app.ops.update(0);
  if (app.ready) await warmUp();
}
// Compiles shaders and uploads geometry for the views people switch to, so that the first
// visit to each does not stall. The canvas stays hidden until the current view is back.
async function warmUp() {
  if (capture) return;
  const { stage } = app, { cameras } = stage, { mode, options } = cameras, { onChange } = cameras, hour = stage.timeOfDay;
  const draw = () => {
    const state = { time: app.time, dt: 0, hour: stage.timeOfDay, trains: app.ops.trains, switches: app.ops.switches };
    stage.update(0); app.track.update(0, state); app.scenery.update(0, state); stage.render();
  };
  cameras.onChange = null; canvas.style.visibility = "hidden";
  try {
    stage.update(0);
    await stage.compile();
    for (const [view, at] of [["follow", 12], ["cab", 22]]) { await breathe(); stage.setTimeOfDay(at); cameras.set(view, { cut: true }); draw(); }
  } finally {
    stage.setTimeOfDay(hour); cameras.set(mode, { ...options, cut: true, keep: true }); cameras.onChange = onChange; canvas.style.visibility = "";
  }
  draw(); stage.rest();
}
// While paused nothing is drawn, except for a moment after anything that could change the picture.
let awake = 0;
const redraw = app.redraw = () => { awake = performance.now() + 1500; };
const loadFor = spec => loadConsist(ctx, spec.model, { cars: spec.cars, livery: spec.livery });
const place = (spec, consist) => {
  const train = app.ops.add(spec, consist);
  for (const car of consist.cars) scene.add(car.object);
  redraw(); return train;
};
app.addTrain = async spec => {
  const consist = await loadFor(spec);
  try { return place(spec, consist); } catch (error) { consist.dispose(); throw error; }
};
// Swaps model, livery or length where the train stands; restores it if the new one does not fit.
app.replaceTrain = async (train, changes) => {
  const old = { ...train.spec, model: train.consist.model, cars: train.consist.cars.length, stops: [...train.stopsAt], speed: train.throttle, parked: train.parked };
  const spec = { ...old, ...changes }, consist = await loadFor(spec), spare = await loadFor(old);
  const where = app.ops.position(train);
  app.removeTrain(train);
  try { const next = place({ ...spec, ...where }, consist); spare.dispose(); return next; }
  catch (error) { consist.dispose(); place({ ...old, ...where }, spare); throw error; }
};
app.removeTrain = train => {
  for (const car of train.consist.cars) scene.remove(car.object);
  app.ops.remove(train); train.consist.dispose(); redraw();
};
app.step = (dt, render = true, viewTime = dt) => {
  app.time += dt;
  app.ops.update(dt);
  const state = { time: app.time, dt, hour: app.stage.timeOfDay, trains: app.ops.trains, switches: app.ops.switches };
  app.stage.update(viewTime, state); app.track.update(dt, state); app.scenery.update(dt, state); app.ui.update(dt, state);
  if (render) app.stage.render();
};

function savedLayout() { try { return !capture && JSON.parse(localStorage.getItem("seibu-sim.layout")) || "three-tatami"; } catch { return "three-tatami"; } }

function resize() {
  const width = canvas.clientWidth || innerWidth, height = canvas.clientHeight || innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height; camera.updateProjectionMatrix();
  app.stage.resize(width, height);
}

app.stage = ctx.stage = await createStage(ctx);
if (query.has("time")) app.stage.setTimeOfDay(Number(query.get("time")));
app.ui = { update() {} };
await app.loadLayout(query.get("layout") ?? savedLayout());
app.ui = createUI(app);
resize();
addEventListener("resize", resize);
await warmUp();
app.step(0);
app.ready = true; finish();
document.documentElement.dataset.simReady = "true";
if (!capture) {
  for (const type of ["resize", "pointerdown", "pointerup", "wheel", "keydown", "input", "change", "click", "visibilitychange"]) addEventListener(type, redraw, { capture: true, passive: true });
  addEventListener("pointermove", event => { if (event.buttons) redraw(); }, { capture: true, passive: true });
  canvas.addEventListener("webglcontextrestored", redraw);
  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min(Math.max(now - last, 0) / 1000, .05);
    last = now;
    if (app.loading) return;
    if (app.paused && now > awake && !app.stage.moving) return app.stage.rest();
    // The camera still answers while the trains are paused.
    if (app.paused) app.step(0, true, app.stage.touring ? 0 : dt); else app.step(dt * app.rate);
  });
}
