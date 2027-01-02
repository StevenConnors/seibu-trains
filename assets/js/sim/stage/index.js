import * as THREE from "three";
import { createLighting } from "./lighting.js";
import { createRoom } from "./room.js";
import { createPost } from "./post.js";
import { createCameras } from "./cameras.js";
import { smooth } from "./space.js";

// `film` is what capture uses: close to `ultra`, far cheaper on a software renderer.
export const QUALITY = {
  low: { post: false, pixelRatio: 1, shadowSize: 1024, taps: 4, wideEvery: 6 },
  medium: { post: true, pixelRatio: 1, shadowSize: 1536, taps: 6, wideEvery: 4, samples: 2, aoSlices: 1, aoSteps: 4, dofTaps: 16, bloomLevels: 4, fxaa: true },
  high: { post: true, pixelRatio: 1.5, shadowSize: 2048, taps: 10, wideEvery: 2, samples: 4, aoSlices: 2, aoSteps: 5, dofTaps: 32, bloomLevels: 5, fxaa: true },
  film: { post: true, prepass: true, pixelRatio: 1, shadowSize: 3072, taps: 12, wideEvery: 1, samples: 2, aoSlices: 2, aoSteps: 5, dofTaps: 48, bloomLevels: 6, fxaa: true },
  ultra: { post: true, prepass: true, pixelRatio: 2, shadowSize: 4096, taps: 28, wideEvery: 1, samples: 4, aoFull: true, aoSlices: 3, aoSteps: 7, dofTaps: 96, bloomLevels: 6, fxaa: true },
};

// Renderer settings, the apartment, light through the day, post-processing and cameras.
//   setTimeOfDay(hour, seconds = 0)   glide to an hour, always forwards
//   setCamera(mode, options)          orbit table follow cab trackside drone station
//   setPose({ position, target, fov, focus, aperture })   focus and lens opening in mm
//   startTour(shots?) stopTour() updateTour(dt) touring   see tour.js
//   setQuality("low" | "medium" | "high" | "film" | "ultra" | "auto")
//   onCameraChange, onTourEnd         optional callbacks for the UI
export async function createStage(ctx) {
  const { scene, renderer, camera, capture } = ctx;
  scene.background = new THREE.Color(0x0b0a09);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.BasicShadowMap;
  renderer.info.autoReset = false;
  const lighting = createLighting(ctx), room = createRoom(), post = createPost(ctx), cameras = createCameras(ctx);
  const group = new THREE.Group(); group.name = "stage"; group.add(room.group, lighting.group); scene.add(group);

  let level = null, auto = false, board = null, glide = null, skyHour = null;
  const timing = { sum: 0, count: 0, fast: 0, ceiling: "high", last: 0, skip: 8 };
  const ladder = ["low", "medium", "high"];
  const stage = {
    timeOfDay: 10, group, cameras,
    get quality() { return level; }, get isAuto() { return auto; },
    get cameraMode() { return cameras.mode; }, get touring() { return Boolean(cameras.tour); }, get tourTime() { return cameras.tour?.time ?? 0; }, get tourSeconds() { return cameras.tour?.seconds ?? 0; },
    get moving() { return Boolean(glide || cameras.moving); }, // on its way to a new hour or view
    get stats() { return post.sceneInfo; },
    set onCameraChange(listener) { cameras.onChange = listener; }, set onTourEnd(listener) { cameras.onTourEnd = listener; },
    setTimeOfDay(hour, seconds = 0) {
      const to = ((hour % 24) + 24) % 24;
      glide = seconds > 0 ? { from: stage.timeOfDay, by: (to - stage.timeOfDay + 24) % 24, at: 0, seconds } : null;
      if (!glide) stage.timeOfDay = to;
    },
    setCamera(mode, options) { if (cameras.tour) cameras.stopTour(); cameras.set(mode, options); },
    setPose(pose) { if (cameras.tour) cameras.stopTour(); cameras.setPose(pose); },
    startTour(shots) { glide = null; cameras.startTour(shots); }, stopTour() { cameras.stopTour(); },
    updateTour(dt) { const hour = cameras.updateTour(dt); if (hour !== undefined) stage.timeOfDay = hour; },
    setQuality(name) {
      if (capture && !QUALITY[name]) name = "film";
      auto = name === "auto";
      timing.ceiling = "high";
      use(auto ? ("medium") : name in QUALITY ? name : "high");
    },
    update(dt) {
      const layout = ctx.network?.layout;
      if (layout && layout.board !== board) { board = layout.board; room.setBoard(board); }
      if (glide) {
        glide.at = Math.min(1, glide.at + dt / glide.seconds);
        stage.timeOfDay = (glide.from + glide.by * smooth(0, 1, glide.at)) % 24;
        if (glide.at === 1) glide = null;
      }
      stage.updateTour(dt);
      if (skyHour !== stage.timeOfDay) { skyHour = stage.timeOfDay; lighting.setHour(skyHour); room.setSky(lighting.state); }
      cameras.update(dt);
    },
    render() {
      if (auto) adapt();
      renderer.info.reset();
      const { pose } = cameras, { state } = lighting;
      lighting.frame(pose.target);
      const night = smooth(.3, 1, state.lamp);
      post.render({ focus: pose.focus, aperture: pose.pupil * (1 - .4 * night * smooth(1000, 350, pose.focus)), exposure: state.exposure, bloom: .05 + .09 * night });
    },
    // Starts every shader the scene needs at once and resolves when the driver has them ready.
    compile: () => Promise.race([post.compile(), new Promise(resolve => setTimeout(resolve, 8000))]),
    // Call when frames were skipped or unusual, so their timing is not taken for a slow device.
    rest() { timing.sum = timing.count = 0; timing.skip = Math.max(timing.skip, 3); },
    resize(width, height) { cameras.resize(width, height); post.resize(); },
    dispose() { cameras.dispose(); post.dispose(); room.dispose(); lighting.dispose(); scene.remove(group); },
  };

  function use(name) {
    if (name === level) return;
    level = name;
    const options = QUALITY[name];
    renderer.setPixelRatio(capture ? 1 : Math.min(devicePixelRatio || 1, options.pixelRatio));
    lighting.setQuality(options); post.setQuality(options);
  }
  // Starts at medium. A third of a second of slow frames steps down (straight to low when
  // very slow); several seconds of fast ones step up, but never back to a level that failed.
  function adapt() {
    const now = performance.now(), took = now - timing.last; timing.last = now;
    if (took > 1000 || timing.skip-- > 0) return;
    timing.sum += took;
    if (++timing.count < 20 && timing.sum < 700) return;
    const mean = timing.sum / timing.count, at = ladder.indexOf(level); timing.sum = timing.count = 0;
    timing.fast = mean < 17.5 ? timing.fast + 1 : 0;
    if (mean > 25 && at > 0) { const to = mean > 50 ? 0 : at - 1; timing.ceiling = ladder[to]; change(ladder[to]); }
    else if (timing.fast >= 12 && at < ladder.indexOf(timing.ceiling)) change(ladder[at + 1]);
  }
  function change(name) { timing.fast = 0; timing.skip = 8; use(name); }

  stage.setQuality(ctx.quality ?? "auto");
  lighting.setHour(stage.timeOfDay); room.setSky(lighting.state); skyHour = stage.timeOfDay;
  cameras.set("table", { cut: true });
  return stage;
}
