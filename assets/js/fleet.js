import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { trackPitch, trackRailOffset } from "./track.js";

const data = JSON.parse(document.getElementById("home-data").textContent);
const trains = data.trains;
const stage = document.getElementById("fleet-stage");
const visual = document.getElementById("fleet-visual");
const canvas = document.getElementById("fleet-canvas");
const posterStrip = document.getElementById("fleet-posters");
const loading = document.getElementById("fleet-loading");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const radius = 82;
const startAngle = -1.05;
const endAngle = 1.05;
const groups = trains.map((_, index) => {
  const group = new THREE.Group();
  group.userData.entryIndex = index;
  return group;
});
const modelLoads = new Map();
const loadedModels = new Set();
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const halos = [];
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
let renderer;
let scene;
let camera;
let focusedIndex = 0;
let targetIndex = 0;
let easedIndex = 0;
let previousTime = 0;
let night = document.documentElement.dataset.theme === "night";

const params = new URLSearchParams(window.location.search);
const requestedFocus = Number(params.get("focus"));
if (Number.isInteger(requestedFocus) && requestedFocus >= 1 && requestedFocus <= trains.length) {
  focusedIndex = requestedFocus - 1;
  targetIndex = focusedIndex;
  easedIndex = focusedIndex;
}

function arcPoint(angle, offset = 0, height = 0) {
  const arcRadius = radius + offset;
  return new THREE.Vector3(arcRadius * Math.sin(angle), height, radius - arcRadius * Math.cos(angle));
}

function trainAngle(index) {
  return startAngle + (endAngle - startAngle) * index / (trains.length - 1);
}

function buildTrack(gravel) {
  gravel.wrapS = gravel.wrapT = THREE.RepeatWrapping;
  gravel.colorSpace = THREE.SRGBColorSpace;
  gravel.anisotropy = 8;
  gravel.repeat.set(8, 2);
  const sleeperCount = Math.ceil((endAngle - startAngle) * radius / trackPitch);
  const bed = new THREE.InstancedMesh(
    new THREE.BoxGeometry(trackPitch + .06, .12, 4.65),
    new THREE.MeshStandardMaterial({ map: gravel, roughness: 1 }),
    sleeperCount,
  );
  const sleepers = new THREE.InstancedMesh(
    new THREE.BoxGeometry(.225, .12, 2.07),
    new THREE.MeshStandardMaterial({ color: 0x928977, roughness: .93 }),
    sleeperCount,
  );
  const transform = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);
  for (let index = 0; index < sleeperCount; index++) {
    const angle = startAngle + (endAngle - startAngle) * index / (sleeperCount - 1);
    rotation.setFromAxisAngle(up, -angle);
    position.copy(arcPoint(angle, 0, -.145));
    bed.setMatrixAt(index, transform.compose(position, rotation, scale));
    position.copy(arcPoint(angle, 0, -.065));
    sleepers.setMatrixAt(index, transform.compose(position, rotation, scale));
  }
  bed.instanceMatrix.needsUpdate = true;
  sleepers.instanceMatrix.needsUpdate = true;
  scene.add(bed, sleepers);

  const railMaterial = new THREE.MeshStandardMaterial({ color: 0x999b9c, metalness: .92, roughness: .25 });
  const segments = 180;
  for (const offset of [-trackRailOffset, trackRailOffset]) {
    const points = Array.from({ length: segments + 1 }, (_, index) => {
      const angle = startAngle + (endAngle - startAngle) * index / segments;
      return arcPoint(angle, offset, .02);
    });
    const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, segments, .035, 6, false), railMaterial));
  }
}

function applyMaterialLighting(object, focused = false) {
  object.traverse(item => {
    if (!item.isMesh) return;
    const materials = Array.isArray(item.material) ? item.material : [item.material];
    for (const material of materials) {
      const name = material.name.toLowerCase();
      material.envMapIntensity = night ? (focused ? .18 : .075) : (focused ? .95 : .68);
      if (!material.emissive) continue;
      if (name === "head") {
        material.emissive.set(0xe2faff);
        material.emissiveIntensity = night ? 10 : 0;
      } else if (/^(tail|backlight)$/.test(name)) {
        material.emissive.set(0xff0711);
        material.emissiveIntensity = night ? 10 : 0;
      } else if (name === "marker") {
        material.emissive.set(0xe3faff);
        material.emissiveIntensity = night ? 4 : 0;
      } else if (name === "window") {
        material.emissive.set(0xffc77b);
        material.emissiveIntensity = night ? .7 : 0;
        if (material.transparent) material.opacity = night ? .269 : .451;
      } else if (name === "display") {
        material.emissiveIntensity = night ? 8.7 : 1.7;
      } else if (name === "destination") {
        material.emissiveIntensity = night ? 17.8 : 3.8;
      } else if (name === "cove") {
        material.emissiveIntensity = night ? 5.68 : 1.68;
      } else if (["yellow", "pillow", "linen", "tray", "porcelain"].includes(name)) {
        material.emissiveIntensity = night ? 3.51 : 1.34;
      }
    }
  });
}

function addHeadlights(model) {
  let firstCar;
  let firstCarIndex = Infinity;
  model.traverse(object => {
    const match = /^Car(\d+)$/i.exec(object.name);
    if (match && Number(match[1]) < firstCarIndex) {
      firstCar = object;
      firstCarIndex = Number(match[1]);
    }
  });
  if (!firstCar) return;
  firstCar.updateWorldMatrix(true, true);
  const carBounds = new THREE.Box3().setFromObject(firstCar);
  const carSize = carBounds.getSize(new THREE.Vector3());
  const face = carBounds.min.x;
  const boxes = [];
  firstCar.traverse(object => {
    if (!object.isMesh) return;
    const source = Array.isArray(object.material) ? object.material : [object.material];
    const matches = source.filter(material => /^head$/i.test(material.name));
    if (!matches.length) return;
    const updated = source.map(material => {
      if (!/^head$/i.test(material.name)) return material;
      const clone = material.clone();
      clone.emissive.set(0xe2faff);
      return clone;
    });
    object.material = Array.isArray(object.material) ? updated : updated[0];
    const bounds = new THREE.Box3().setFromObject(object);
    if (Math.abs(bounds.min.x - face) <= carSize.x * .22) boxes.push(bounds);
  });
  let positions = boxes.map(bounds => firstCar.worldToLocal(bounds.getCenter(new THREE.Vector3())));
  positions = positions.filter((position, index) => positions.findIndex(other => position.distanceTo(other) < carSize.y * .12) === index).slice(0, 4);
  if (!positions.length) {
    const center = carBounds.getCenter(new THREE.Vector3());
    positions = [-1, 1].map(sign => firstCar.worldToLocal(new THREE.Vector3(face, carBounds.min.y + carSize.y * .66, center.z + sign * carSize.z * .34)));
  }
  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const context = glowCanvas.getContext("2d");
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "#ffffffff");
  gradient.addColorStop(.13, "#ffffffed");
  gradient.addColorStop(.31, "#ffffff43");
  gradient.addColorStop(1, "#ffffff00");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const glow = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(glowCanvas),
    color: 0xa0edff,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    opacity: night ? 1.79 : 0,
  });
  glow.toneMapped = false;
  halos.push(glow);
  for (const position of positions) {
    const sprite = new THREE.Sprite(glow);
    sprite.scale.setScalar(Math.max(.28, carSize.y * .28));
    sprite.position.copy(position);
    sprite.renderOrder = 2;
    firstCar.add(sprite);
  }
}

function applyTheme() {
  const paper = new THREE.Color(0xf4f2ea);
  const charcoal = new THREE.Color(0x101216);
  scene.background = night ? charcoal : paper;
  scene.traverse(object => {
    if (!object.userData.isFleetLight) return;
    if (object.userData.role === "key") object.intensity = night ? .35 : 3.1;
    if (object.userData.role === "fill") object.intensity = night ? .28 : 2.1;
    if (object.userData.role === "rim") object.intensity = night ? 1.6 : 1.4;
  });
  for (let index = 0; index < groups.length; index++) applyMaterialLighting(groups[index], index === focusedIndex);
  for (const glow of halos) glow.opacity = night ? 1.79 : 0;
  renderer.render(scene, camera);
}

function setOverlay(index) {
  const train = trains[index];
  document.getElementById("fleet-count").textContent = `[ ${String(index + 1).padStart(2, "0")} / ${String(trains.length).padStart(2, "0")} ]`;
  document.getElementById("fleet-series").textContent = `${train.id} / SERIES`;
  document.getElementById("fleet-name").textContent = train.name[data.lang];
  const nickname = document.getElementById("fleet-nickname");
  nickname.textContent = train.nickname[data.lang] || "";
  nickname.hidden = !train.nickname[data.lang];
  const link = document.getElementById("fleet-link");
  link.href = train.href;
  document.querySelectorAll(".fleet-index-button").forEach((button, buttonIndex) => {
    const selected = buttonIndex === index;
    button.classList.toggle("is-current", selected);
    button.setAttribute("aria-current", String(selected));
  });
  document.getElementById("fleet-prev").disabled = index === 0;
  document.getElementById("fleet-next").disabled = index === trains.length - 1;
  loading.textContent = !renderer || loadedModels.has(index)
    ? ""
    : `[ ${data.lang === "en" ? "LOADING" : "読込中"} ${String(index + 1).padStart(2, "0")} / ${String(trains.length).padStart(2, "0")} ]`;
  if (!renderer) {
    posterStrip.querySelector(".fleet-poster.is-current")?.classList.remove("is-current");
    const poster = posterStrip.querySelectorAll(".fleet-poster")[index];
    poster?.classList.add("is-current");
    if (poster) posterStrip.scrollTo({
      left: poster.offsetLeft - (posterStrip.clientWidth - poster.clientWidth) / 2,
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }
}

function loadModel(index) {
  if (modelLoads.has(index)) return modelLoads.get(index);
  const promise = loader.loadAsync(trains[index].hero).then(gltf => {
    const model = gltf.scene;
    const bounds = new THREE.Box3().setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    addHeadlights(model);
    applyMaterialLighting(model, focusedIndex === index);
    const angle = trainAngle(index);
    const point = arcPoint(angle);
    groups[index].add(model);
    groups[index].position.set(point.x, 0, point.z);
    groups[index].rotation.y = -angle;
    groups[index].scale.setScalar(focusedIndex === index ? 1.035 : 1);
    scene.add(groups[index]);
    loadedModels.add(index);
    if (focusedIndex === index) loading.textContent = "";
    return model;
  }).catch(error => {
    modelLoads.delete(index);
    throw error;
  });
  modelLoads.set(index, promise);
  if (focusedIndex === index && !loadedModels.has(index)) {
    loading.textContent = `[ ${data.lang === "en" ? "LOADING" : "読込中"} ${String(index + 1).padStart(2, "0")} / ${String(trains.length).padStart(2, "0")} ]`;
  }
  return promise;
}

function setFocus(index, preservePosition = false) {
  focusedIndex = THREE.MathUtils.clamp(index, 0, trains.length - 1);
  if (!preservePosition) targetIndex = focusedIndex;
  setOverlay(focusedIndex);
  groups.forEach((group, groupIndex) => {
    group.scale.setScalar(groupIndex === focusedIndex ? 1.035 : 1);
    applyMaterialLighting(group, groupIndex === focusedIndex);
  });
  if (renderer) loadModel(focusedIndex).catch(error => console.error("Could not load the focused train.", error));
}

function focusFromCanvas(event) {
  const bounds = canvas.getBoundingClientRect();
  pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -((event.clientY - bounds.top) / bounds.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  let item = raycaster.intersectObjects(groups, true)[0]?.object;
  while (item && item.userData.entryIndex === undefined) item = item.parent;
  if (item) window.location.href = trains[item.userData.entryIndex].href;
}

try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
} catch {
  canvas.hidden = true;
  posterStrip.hidden = false;
  loading.textContent = "";
}

if (renderer) {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(40, 1, .1, 600);
  const key = new THREE.DirectionalLight(0xfff0d9, 3.1);
  key.position.set(-18, 32, 27);
  key.userData = { isFleetLight: true, role: "key" };
  const fill = new THREE.HemisphereLight(0xf5f4ed, 0x40434a, 2.1);
  fill.userData = { isFleetLight: true, role: "fill" };
  const rim = new THREE.DirectionalLight(0x81b9dd, 1.4);
  rim.position.set(4, 17, -24);
  rim.userData = { isFleetLight: true, role: "rim" };
  scene.add(key, fill, rim);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const resize = () => {
    const width = visual.clientWidth;
    const height = visual.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = width < 640 ? 46 : 40;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(visual);
  window.addEventListener("resize", resize);
  window.addEventListener("seibu:theme", event => {
    night = event.detail.night;
    applyTheme();
  });
  resize();
  applyTheme();

  const updateCamera = () => {
    const angle = trainAngle(easedIndex);
    const point = arcPoint(angle);
    const tangent = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const outward = new THREE.Vector3(Math.sin(angle), 0, -Math.cos(angle));
    const mobile = window.innerWidth < 640;
    camera.position.copy(point)
      .addScaledVector(outward, mobile ? 20 : 40)
      .addScaledVector(tangent, mobile ? -48 : -30);
    camera.position.y = mobile ? 4.2 : 6.2;
    const target = point.clone().addScaledVector(tangent, mobile ? 0 : 8);
    target.y = 2.25;
    camera.lookAt(target);
    for (let index = 0; index < groups.length; index++) {
      const lift = index === focusedIndex ? .24 : 0;
      groups[index].position.y = reducedMotion ? lift : THREE.MathUtils.damp(groups[index].position.y, lift, 5, .016);
    }
  };
  renderer.setAnimationLoop(now => {
    const delta = previousTime ? Math.min((now - previousTime) / 1000, .05) : .016;
    previousTime = now;
    easedIndex = reducedMotion ? targetIndex : THREE.MathUtils.damp(easedIndex, targetIndex, 4, delta);
    updateCamera();
    renderer.render(scene, camera);
  });

  const sceneAssets = Promise.all([
    new RGBELoader().loadAsync("/assets/railway.hdr"),
    new THREE.TextureLoader().loadAsync("/assets/ballast.webp"),
  ]).then(([hdr, gravel]) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = hdr;
    buildTrack(gravel);
  }).catch(error => console.error("Could not load railway lighting or ballast.", error));

  stage.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      setFocus(focusedIndex + (event.key === "ArrowRight" ? 1 : -1));
    }
  });
  document.getElementById("fleet-prev").addEventListener("click", () => setFocus(focusedIndex - 1));
  document.getElementById("fleet-next").addEventListener("click", () => setFocus(focusedIndex + 1));
  document.querySelectorAll(".fleet-index-button").forEach(button => {
    button.addEventListener("click", () => setFocus(Number(button.dataset.focusIndex)));
  });

  let wheelDistance = 0;
  let wheelTimer;
  stage.addEventListener("wheel", event => {
    event.preventDefault();
    wheelDistance += Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => { wheelDistance = 0; }, 140);
    if (Math.abs(wheelDistance) >= 45) {
      setFocus(focusedIndex + Math.sign(wheelDistance));
      wheelDistance = 0;
    }
  }, { passive: false });

  let gesture;
  stage.addEventListener("pointerdown", event => {
    if (event.target.closest("button, a, nav")) return;
    if (event.button !== 0 && event.pointerType === "mouse") return;
    gesture = { id: event.pointerId, x: event.clientX, startIndex: targetIndex, moved: false };
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener("pointermove", event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    const delta = gesture.x - event.clientX;
    if (Math.abs(delta) > 5) gesture.moved = true;
    if (!gesture.moved) return;
    targetIndex = THREE.MathUtils.clamp(gesture.startIndex + delta / Math.max(visual.clientWidth, 1) * (trains.length - 1), 0, trains.length - 1);
    const nearest = Math.round(targetIndex);
    if (nearest !== focusedIndex) setFocus(nearest, true);
  });
  stage.addEventListener("pointerup", event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    if (gesture.moved) setFocus(Math.round(targetIndex));
    else if (event.target === canvas) focusFromCanvas(event);
    gesture = null;
  });
  stage.addEventListener("pointercancel", () => { gesture = null; });

  const priority = [focusedIndex, focusedIndex - 1, focusedIndex + 1].filter(index => index >= 0 && index < trains.length);
  setOverlay(focusedIndex);
  Promise.allSettled([...priority.map(loadModel), sceneAssets]).then(() => {
    if (params.has("measure")) {
      const size = performance.getEntriesByType("resource").reduce((total, item) => total + item.transferSize, 0);
      document.documentElement.dataset.initialTransferBytes = String(size);
    }
    for (let index = 0; index < trains.length; index++) {
      if (!priority.includes(index)) loadModel(index);
    }
  });
} else {
  setOverlay(focusedIndex);
  document.getElementById("fleet-prev").addEventListener("click", () => setFocus(focusedIndex - 1));
  document.getElementById("fleet-next").addEventListener("click", () => setFocus(focusedIndex + 1));
  document.querySelectorAll(".fleet-index-button").forEach(button => {
    button.addEventListener("click", () => setFocus(Number(button.dataset.focusIndex)));
  });
  stage.addEventListener("keydown", event => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      setFocus(focusedIndex + (event.key === "ArrowRight" ? 1 : -1));
    }
  });
}

document.getElementById("fleet-link").addEventListener("click", event => {
  event.preventDefault();
  window.location.href = trains[focusedIndex].href;
});
