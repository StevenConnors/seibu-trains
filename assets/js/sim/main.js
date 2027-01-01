import * as THREE from "three";
import { LAYOUTS } from "./core/layouts.js";
import { compileLayout } from "./core/network.js";
import { createTrack } from "./track/index.js";
import { createScenery } from "./scenery/index.js";
import { createStage } from "./stage/index.js";
import { createOperations } from "./ops/index.js";
import { createUI } from "./ui/index.js";
import { loadConsist } from "./trains/index.js";

// Query: ?layout=one-tatami  ?capture (no clock; drive with sim.step)  ?time=18.5
// World units are millimetres at model scale (1:150). Rail head is height 0 + piece z.
const query = new URLSearchParams(location.search);
const canvas = document.getElementById("sim-canvas");
const capture = query.has("capture");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: capture, powerPreference: "high-performance" });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setPixelRatio(capture ? 1 : Math.min(devicePixelRatio || 1, 1.75));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 5, 12000);
const ctx = { THREE, scene, camera, renderer, canvas, query, capture, lang: document.documentElement.lang, quality: query.get("quality") ?? "auto" };

const app = { ctx, layouts: LAYOUTS, time: 0, paused: false, rate: 1 };
ctx.sim = app;
window.sim = app;

app.loadLayout = async id => {
  app.layoutId = LAYOUTS[id] ? id : "three-tatami";
  for (const part of [app.track, app.scenery]) if (part) { scene.remove(part.group); part.dispose?.(); }
  for (const train of app.ops?.trains ?? []) { for (const car of train.consist.cars) scene.remove(car.object); train.consist.dispose(); }
  const network = app.network = ctx.network = compileLayout(LAYOUTS[app.layoutId]);
  app.ops = ctx.ops = createOperations(ctx, network);
  [app.track, app.scenery] = await Promise.all([createTrack(ctx, network), createScenery(ctx, network)]);
  scene.add(app.track.group, app.scenery.group);
  await Promise.all(network.layout.trains.map(spec => app.addTrain(spec)));
  app.ops.update(0);
};
app.addTrain = async spec => {
  const consist = await loadConsist(ctx, spec.model, { cars: spec.cars, livery: spec.livery });
  for (const car of consist.cars) scene.add(car.object);
  return app.ops.add(spec, consist);
};
app.removeTrain = train => {
  for (const car of train.consist.cars) scene.remove(car.object);
  app.ops.remove(train); train.consist.dispose();
};
app.step = (dt, render = true) => {
  app.time += dt;
  app.ops.update(dt);
  const state = { time: app.time, dt, hour: app.stage.timeOfDay, trains: app.ops.trains, switches: app.ops.switches };
  app.track.update(dt, state); app.scenery.update(dt, state); app.stage.update(dt, state); app.ui.update(dt, state);
  if (render) app.stage.render();
};

function resize() {
  const width = canvas.clientWidth || innerWidth, height = canvas.clientHeight || innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height; camera.updateProjectionMatrix();
  app.stage.resize(width, height);
}

app.stage = ctx.stage = await createStage(ctx);
if (query.has("time")) app.stage.setTimeOfDay(Number(query.get("time")));
app.ui = { update() {} };
await app.loadLayout(query.get("layout") ?? "three-tatami");
app.ui = createUI(app);
resize();
addEventListener("resize", resize);
app.step(0);
app.ready = true;
document.documentElement.dataset.simReady = "true";
if (!capture) {
  let last = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = Math.min((now - last) / 1000, .05);
    last = now;
    app.step(app.paused ? 0 : dt * app.rate);
  });
}
