import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { trackPitch, trackRailOffset } from "./track.js";

const data = JSON.parse(document.getElementById("home-data").textContent);
const trains = data.trains;
const stage = document.getElementById("fleet-stage");
const visual = document.getElementById("fleet-visual");
const canvas = document.getElementById("fleet-canvas");
const posterLayer = document.getElementById("fleet-posters");
const posterLinks = [...posterLayer.querySelectorAll(".fleet-poster")];
const loading = document.getElementById("fleet-loading");
const copy = document.querySelector(".fleet-copy");
const countLabel = document.getElementById("fleet-count");
const seriesLabel = document.getElementById("fleet-series");
const nameLabel = document.getElementById("fleet-name");
const nicknameLabel = document.getElementById("fleet-nickname");
const dossierLink = document.getElementById("fleet-link");
const previousButton = document.getElementById("fleet-prev");
const nextButton = document.getElementById("fleet-next");
const indexButtons = [...document.querySelectorAll(".fleet-index-button")];
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const params = new URLSearchParams(window.location.search);
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const raycaster = new THREE.Raycaster();
const angleStep = THREE.MathUtils.degToRad(7);
const noseRadius = 75;
const railLength = 52;
const fallbackSize = { length: 41, height: 5.2, width: 2.95 };
const paperColor = new THREE.Color(0xf4f2ea);
const nightColor = new THREE.Color(0x101216);
const backgroundColor = paperColor.clone();
const cameraTarget = new THREE.Vector3();
const cameraDirection = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
const cameraSettings = { length: 0, height: 0, width: 0, sideAngle: 0, elevation: 0, distance: 0, mobile: false };
const modelLoads = new Map();
const groups = trains.map((_, index) => {
  const group = new THREE.Group();
  group.userData.entryIndex = index;
  return group;
});
const dimensions = trains.map(() => ({ ...fallbackSize }));
const materialRecords = trains.map(() => []);
const modelMeshes = trains.map(() => []);
const prefetched = new Set();
const longTasks = [];
let longTaskObserver;
if (typeof PerformanceObserver !== "undefined" && PerformanceObserver.supportedEntryTypes?.includes("longtask")) {
  longTaskObserver = new PerformanceObserver(list => {
    for (const entry of list.getEntries()) if (entry.duration > 50) longTasks.push(entry.duration);
  });
  longTaskObserver.observe({ type: "longtask", buffered: true });
}

let renderer;
let scene;
let camera;
let keyLight;
let fillLight;
let rimLight;
let haloMaterial;
let bedMaterial;
let focusIndex = 0;
let targetIndex = 0;
let cameraIndex = 0;
let cameraVelocity = 0;
let nightTarget = document.documentElement.dataset.theme === "night" ? 1 : 0;
let nightMix = nightTarget;
let nightVelocity = 0;
let frameId = 0;
let lastFrame = 0;
let visible = true;
let deferredStarted = false;
let remainderStarted = false;
let neighborPromise;
let initialPromise;

const requestedFocus = Number(params.get("focus"));
if (Number.isInteger(requestedFocus) && requestedFocus >= 1 && requestedFocus <= trains.length) {
  focusIndex = requestedFocus - 1;
  targetIndex = focusIndex;
  cameraIndex = focusIndex;
}

function trackAngle(index) {
  return (index - (trains.length - 1) / 2) * angleStep;
}

function trackOrigin(index, target = cameraTarget) {
  const angle = trackAngle(index);
  target.set(noseRadius * Math.sin(angle), 0, -noseRadius * Math.cos(angle));
  return target;
}

function forwardFor(angle, target = cameraDirection) {
  return target.set(-Math.sin(angle), 0, -Math.cos(angle));
}

function rearFor(angle, target = cameraDirection) {
  return target.set(Math.sin(angle), 0, Math.cos(angle));
}

function applyMaterialRecord(record) {
  const { material, name, focused } = record;
  material.envMapIntensity = (focused ? .94 : .34) * (1 - nightMix * .86);
  if (record.baseColor && material.color) {
    material.color.copy(record.baseColor).multiplyScalar(focused ? 1 : .66);
  }
  if (!material.emissive) return;
  if (name === "head" || name === "marker") {
    material.emissive.set(0xe5faff);
    material.emissiveIntensity = nightMix * (name === "head" ? 11 : 4.4);
  } else if (name === "tail" || name === "backlight") {
    material.emissive.set(0xff0711);
    material.emissiveIntensity = nightMix * 10;
  } else if (name === "window") {
    material.emissive.set(0xffc77b);
    material.emissiveIntensity = nightMix * .9;
    if (material.transparent) material.opacity = .451 - nightMix * .182;
  } else if (name === "display") {
    material.emissiveIntensity = 1.7 + nightMix * 7;
  } else if (name === "destination") {
    material.emissiveIntensity = 3.8 + nightMix * 14;
  } else if (name === "cove") {
    material.emissiveIntensity = 1.68 + nightMix * 4;
  } else if (name === "yellow" || name === "pillow" || name === "linen" || name === "tray" || name === "porcelain") {
    material.emissiveIntensity = 1.34 + nightMix * 2.2;
  }
}

function updateLighting() {
  backgroundColor.copy(paperColor).lerp(nightColor, nightMix);
  scene.fog.color.copy(backgroundColor);
  keyLight.intensity = THREE.MathUtils.lerp(3.1, .38, nightMix);
  fillLight.intensity = THREE.MathUtils.lerp(2.1, .26, nightMix);
  rimLight.intensity = THREE.MathUtils.lerp(1.4, 1.6, nightMix);
  if (haloMaterial) haloMaterial.opacity = nightMix * 1.8;
  for (const records of materialRecords) for (const record of records) applyMaterialRecord(record);
}

function makeHaloMaterial() {
  const textureCanvas = document.createElement("canvas");
  textureCanvas.width = textureCanvas.height = 128;
  const context = textureCanvas.getContext("2d");
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "#ffffffff");
  gradient.addColorStop(.13, "#ffffffed");
  gradient.addColorStop(.34, "#ffffff47");
  gradient.addColorStop(1, "#ffffff00");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  haloMaterial = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(textureCanvas),
    color: 0xa0edff,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    opacity: nightMix * 1.8,
  });
  haloMaterial.toneMapped = false;
}

function addHeadlights(model, trainIndex) {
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
  const lampBoxes = [];
  firstCar.traverse(object => {
    if (!object.isMesh) return;
    const source = Array.isArray(object.material) ? object.material : [object.material];
    const hasHead = source.some(material => /^head$/i.test(material.name));
    if (!hasHead) return;
    const updated = source.map(material => {
      if (!/^head$/i.test(material.name)) return material;
      const clone = material.clone();
      if (clone.emissive) clone.emissive.set(0xe5faff);
      return clone;
    });
    object.material = Array.isArray(object.material) ? updated : updated[0];
    const bounds = new THREE.Box3().setFromObject(object);
    if (Math.abs(bounds.min.x - face) <= carSize.x * .22) lampBoxes.push(bounds);
  });
  let positions = lampBoxes.map(bounds => firstCar.worldToLocal(bounds.getCenter(new THREE.Vector3())));
  positions = positions.filter((position, index) => positions.findIndex(other => position.distanceTo(other) < carSize.y * .12) === index).slice(0, 4);
  if (!positions.length) {
    const center = carBounds.getCenter(new THREE.Vector3());
    positions = [-1, 1].map(sign => firstCar.worldToLocal(new THREE.Vector3(
      face,
      carBounds.min.y + carSize.y * .68,
      center.z + sign * carSize.z * .34,
    )));
  }
  for (const position of positions) {
    const sprite = new THREE.Sprite(haloMaterial);
    sprite.scale.setScalar(Math.max(.3, carSize.y * .32));
    sprite.position.copy(position);
    sprite.renderOrder = 2;
    firstCar.add(sprite);
  }
  void trainIndex;
}

function makeContactShadow(length, width) {
  const plane = new THREE.Mesh(contactGeometry, contactMaterial);
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(length * .52, -.012, 0);
  plane.scale.set(length + 3, width + 1.3, 1);
  plane.renderOrder = -1;
  return plane;
}

const contactCanvas = document.createElement("canvas");
contactCanvas.width = contactCanvas.height = 128;
const contactContext = contactCanvas.getContext("2d");
const contactGradient = contactContext.createRadialGradient(64, 64, 8, 64, 64, 64);
contactGradient.addColorStop(0, "rgba(22,19,16,.44)");
contactGradient.addColorStop(.52, "rgba(22,19,16,.22)");
contactGradient.addColorStop(1, "rgba(22,19,16,0)");
contactContext.fillStyle = contactGradient;
contactContext.fillRect(0, 0, 128, 128);
const contactTexture = new THREE.CanvasTexture(contactCanvas);
contactTexture.colorSpace = THREE.SRGBColorSpace;
const contactMaterial = new THREE.MeshBasicMaterial({
  map: contactTexture,
  transparent: true,
  depthWrite: false,
  toneMapped: false,
});
const contactGeometry = new THREE.PlaneGeometry(1, 1);

function buildTracks() {
  const sleeperCount = Math.ceil(railLength / trackPitch);
  const bedGeometry = new THREE.BoxGeometry(trackPitch + .08, .16, 3.55);
  bedMaterial = new THREE.MeshStandardMaterial({ color: 0x898174, roughness: 1 });
  const beds = new THREE.InstancedMesh(bedGeometry, bedMaterial, trains.length * sleeperCount);
  const sleeperGeometry = new THREE.BoxGeometry(.225, .12, 2.07);
  const sleeperMaterial = new THREE.MeshStandardMaterial({ color: 0x928977, roughness: .93 });
  const sleepers = new THREE.InstancedMesh(sleeperGeometry, sleeperMaterial, trains.length * sleeperCount);
  const railGeometry = new THREE.BoxGeometry(railLength + 1.2, .075, .07);
  const railMaterial = new THREE.MeshStandardMaterial({ color: 0x999b9c, metalness: .82, roughness: .29 });
  const rails = new THREE.InstancedMesh(railGeometry, railMaterial, trains.length * 2);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);
  let instance = 0;
  for (let trackIndex = 0; trackIndex < trains.length; trackIndex++) {
    const angle = trackAngle(trackIndex);
    const origin = trackOrigin(trackIndex, new THREE.Vector3());
    const rear = rearFor(angle, new THREE.Vector3());
    const acrossX = -Math.cos(angle);
    const acrossZ = Math.sin(angle);
    rotation.setFromAxisAngle(up, -Math.PI / 2 + angle);
    for (let sleeperIndex = 0; sleeperIndex < sleeperCount; sleeperIndex++) {
      const distance = (sleeperIndex + .5) * trackPitch;
      position.set(origin.x + rear.x * distance, -.19, origin.z + rear.z * distance);
      beds.setMatrixAt(instance, matrix.compose(position, rotation, scale));
      position.y = -.105;
      sleepers.setMatrixAt(instance, matrix.compose(position, rotation, scale));
      instance++;
    }
    for (const side of [-trackRailOffset, trackRailOffset]) {
      position.set(
        origin.x + rear.x * railLength * .5 + acrossX * side,
        -.006,
        origin.z + rear.z * railLength * .5 + acrossZ * side,
      );
      rails.setMatrixAt(trackIndex * 2 + (side > 0 ? 1 : 0), matrix.compose(position, rotation, scale));
    }
  }
  beds.instanceMatrix.needsUpdate = true;
  sleepers.instanceMatrix.needsUpdate = true;
  rails.instanceMatrix.needsUpdate = true;
  beds.receiveShadow = true;
  sleepers.receiveShadow = true;
  rails.receiveShadow = true;
  scene.add(beds, sleepers, rails);
}

function loadSceneAssets() {
  if (deferredStarted) return;
  deferredStarted = true;
  import("three/addons/loaders/RGBELoader.js").then(({ RGBELoader }) => Promise.all([
    new RGBELoader().loadAsync("/assets/railway.hdr"),
    new THREE.TextureLoader().loadAsync("/assets/ballast.webp"),
  ])).then(([hdr, gravel]) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = hdr;
    gravel.wrapS = gravel.wrapT = THREE.RepeatWrapping;
    gravel.colorSpace = THREE.SRGBColorSpace;
    gravel.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
    gravel.repeat.set(7, 1.5);
    bedMaterial.map = gravel;
    bedMaterial.needsUpdate = true;
    scheduleRender();
  }).catch(error => console.error("Could not load railway lighting or ballast.", error));
}

function recordMaterialLighting(model, index) {
  const records = [];
  const seen = new Set();
  model.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
    modelMeshes[index].push(object);
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (seen.has(material)) continue;
      seen.add(material);
      records.push({
        material,
        name: material.name.toLowerCase(),
        focused: index === focusIndex,
        baseColor: material.color?.clone(),
      });
    }
  });
  materialRecords[index] = records;
  for (const record of records) applyMaterialRecord(record);
}

function setModelFocus(index, focused) {
  for (const record of materialRecords[index]) {
    record.focused = focused;
    applyMaterialRecord(record);
  }
}

function loadModel(index) {
  if (modelLoads.has(index)) return modelLoads.get(index);
  const promise = loader.loadAsync(trains[index].hero).then(gltf => {
    const model = gltf.scene;
    const bounds = new THREE.Box3().setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    model.position.x -= bounds.min.x;
    model.position.y -= bounds.min.y;
    model.position.z -= center.z;
    dimensions[index] = { length: size.x, height: size.y, width: size.z };
    addHeadlights(model, index);
    recordMaterialLighting(model, index);
    const angle = trackAngle(index);
    const origin = trackOrigin(index, new THREE.Vector3());
    groups[index].position.copy(origin);
    groups[index].rotation.y = -Math.PI / 2 + angle;
    groups[index].add(makeContactShadow(size.x, size.z));
    groups[index].add(model);
    scene.add(groups[index]);
    posterLinks[index]?.classList.add("is-loaded");
    if (focusIndex === index) loading.textContent = "";
    scheduleRender();
    return model;
  }).catch(error => {
    modelLoads.delete(index);
    if (focusIndex === index) loading.textContent = "[ MODEL UNAVAILABLE ]";
    throw error;
  });
  modelLoads.set(index, promise);
  if (focusIndex === index && !modelMeshes[index].length) {
    loading.textContent = `[ ${data.lang === "en" ? "LOADING" : "読込中"} ${String(index + 1).padStart(2, "0")} / ${String(trains.length).padStart(2, "0")} ]`;
  }
  return promise;
}

function setOverlay(index, animate = true) {
  const train = trains[index];
  countLabel.textContent = `[ ${String(index + 1).padStart(2, "0")} / ${String(trains.length).padStart(2, "0")} ]`;
  seriesLabel.textContent = `${train.id} / SERIES`;
  nameLabel.textContent = train.name[data.lang];
  nicknameLabel.textContent = train.nickname[data.lang] || "";
  nicknameLabel.hidden = !train.nickname[data.lang];
  dossierLink.href = train.href;
  previousButton.disabled = index === 0;
  nextButton.disabled = index === trains.length - 1;
  indexButtons.forEach((button, buttonIndex) => {
    const selected = buttonIndex === index;
    button.classList.toggle("is-current", selected);
    button.setAttribute("aria-current", String(selected));
  });
  posterLinks.forEach((link, posterIndex) => link.classList.toggle("is-current", posterIndex === index));
  loading.textContent = renderer && !modelMeshes[index].length
    ? `[ ${data.lang === "en" ? "LOADING" : "読込中"} ${String(index + 1).padStart(2, "0")} / ${String(trains.length).padStart(2, "0")} ]`
    : "";
  if (animate && !reducedMotion) {
    copy.classList.remove("is-changing");
    requestAnimationFrame(() => copy.classList.add("is-changing"));
  }
}

function fitSettings(indexValue) {
  const lower = Math.floor(indexValue);
  const upper = Math.min(trains.length - 1, lower + 1);
  const mix = indexValue - lower;
  const length = THREE.MathUtils.lerp(dimensions[lower].length, dimensions[upper].length, mix);
  const height = THREE.MathUtils.lerp(dimensions[lower].height, dimensions[upper].height, mix);
  const width = THREE.MathUtils.lerp(dimensions[lower].width, dimensions[upper].width, mix);
  const viewportWidth = visual.clientWidth || window.innerWidth;
  const aspect = camera.aspect;
  const mobile = viewportWidth < 640;
  const sideAngle = THREE.MathUtils.degToRad(mobile ? 12 : 20);
  const elevation = mobile ? .045 : .06;
  const horizontalFov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * aspect);
  const projectedWidth = length * Math.sin(sideAngle) + width * Math.cos(sideAngle);
  const projectedHeight = height * Math.cos(elevation) + length * Math.cos(sideAngle) * Math.sin(elevation);
  const horizontalDistance = projectedWidth / (1.56 * Math.tan(horizontalFov / 2));
  const verticalDistance = projectedHeight / (1.62 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  const noseDistance = (length * .53 + 10) / Math.cos(sideAngle);
  const distance = Math.max(horizontalDistance, verticalDistance, noseDistance);
  cameraSettings.length = length;
  cameraSettings.height = height;
  cameraSettings.width = width;
  cameraSettings.sideAngle = sideAngle;
  cameraSettings.elevation = elevation;
  cameraSettings.distance = distance;
  cameraSettings.mobile = mobile;
  return cameraSettings;
}

function cameraForIndex(indexValue) {
  const settings = fitSettings(indexValue);
  const angle = trackAngle(indexValue);
  const noseX = noseRadius * Math.sin(angle);
  const noseZ = -noseRadius * Math.cos(angle);
  const rearX = Math.sin(angle);
  const rearZ = Math.cos(angle);
  const frontX = -rearX;
  const frontZ = -rearZ;
  const weight = Math.max(0, 1 - Math.abs(indexValue - Math.round(indexValue)));
  const roll = weight * 2;
  const centerX = noseX - rearX * settings.length * .12 + frontX * roll;
  const centerZ = noseZ - rearZ * settings.length * .12 + frontZ * roll;
  const centerY = settings.height * .5;
  const sideX = -Math.cos(angle);
  const sideZ = Math.sin(angle);
  const viewX = frontX * Math.cos(settings.sideAngle) + sideX * Math.sin(settings.sideAngle);
  const viewZ = frontZ * Math.cos(settings.sideAngle) + sideZ * Math.sin(settings.sideAngle);
  const elevation = settings.distance * settings.elevation;
  cameraTarget.set(centerX, centerY, centerZ);
  camera.position.set(
    centerX + viewX * settings.distance,
    centerY + elevation,
    centerZ + viewZ * settings.distance,
  );
  camera.lookAt(cameraTarget);
  keyLight.position.set(
    centerX + viewX * 22 + 12,
    centerY + 30,
    centerZ + viewZ * 22 - 10,
  );
  keyLight.target.position.copy(cameraTarget);
}

function scheduleRender() {
  if (!renderer || frameId || !visible || document.hidden) return;
  frameId = requestAnimationFrame(renderFrame);
}

function cancelRender() {
  if (!frameId) return;
  cancelAnimationFrame(frameId);
  frameId = 0;
  lastFrame = 0;
}

function renderFrame(time) {
  frameId = 0;
  if (!renderer || !visible || document.hidden) return;
  const delta = lastFrame ? Math.min((time - lastFrame) / 1000, .05) : .016;
  lastFrame = time;
  let moving = false;
  if (reducedMotion) {
    cameraIndex = targetIndex;
    cameraVelocity = 0;
    nightMix = nightTarget;
    nightVelocity = 0;
  } else {
    const omega = 8.2;
    const offset = cameraIndex - targetIndex;
    const decay = Math.exp(-omega * delta);
    const spring = (cameraVelocity + omega * offset) * delta;
    cameraIndex = targetIndex + (offset + spring) * decay;
    cameraVelocity = (cameraVelocity - omega * spring) * decay;
    if (Math.abs(cameraIndex - targetIndex) < .001 && Math.abs(cameraVelocity) < .006) {
      cameraIndex = targetIndex;
      cameraVelocity = 0;
    } else {
      moving = true;
    }
    const nightOffset = nightMix - nightTarget;
    const nightSpring = (nightVelocity + omega * nightOffset) * delta;
    nightMix = nightTarget + (nightOffset + nightSpring) * decay;
    nightVelocity = (nightVelocity - omega * nightSpring) * decay;
    if (Math.abs(nightMix - nightTarget) < .002 && Math.abs(nightVelocity) < .01) {
      nightMix = nightTarget;
      nightVelocity = 0;
    } else {
      moving = true;
    }
  }
  cameraForIndex(cameraIndex);
  for (let index = 0; index < groups.length; index++) {
    if (!groups[index].parent) continue;
    const angle = trackAngle(index);
    const noseX = noseRadius * Math.sin(angle);
    const noseZ = -noseRadius * Math.cos(angle);
    const roll = Math.max(0, 1 - Math.abs(cameraIndex - index)) * 2;
    groups[index].position.set(
      noseX - Math.sin(angle) * roll,
      0,
      noseZ - Math.cos(angle) * roll,
    );
  }
  updateLighting();
  renderer.render(scene, camera);
  if (moving) scheduleRender();
  else lastFrame = 0;
}

function prefetchDossier() {
  const href = trains[focusIndex].href;
  if (prefetched.has(href)) return;
  prefetched.add(href);
  const link = document.createElement("link");
  link.rel = "prefetch";
  link.href = href;
  link.as = "document";
  document.head.append(link);
}

function selectFocus(index, preserveTarget = false) {
  const next = THREE.MathUtils.clamp(index, 0, trains.length - 1);
  if (next !== focusIndex) {
    setModelFocus(focusIndex, false);
    focusIndex = next;
    setModelFocus(focusIndex, true);
    setOverlay(focusIndex);
  }
  if (!preserveTarget) targetIndex = focusIndex;
  if (renderer) {
    loadModel(focusIndex).catch(error => console.error("Could not load the focused train.", error));
    startRemainder();
  }
  scheduleRender();
}

function focusFromCanvas(event) {
  const bounds = canvas.getBoundingClientRect();
  const pointer = new THREE.Vector2(
    (event.clientX - bounds.left) / bounds.width * 2 - 1,
    -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
  );
  raycaster.setFromCamera(pointer, camera);
  const intersections = raycaster.intersectObjects(groups, true);
  let item = intersections[0]?.object;
  while (item && item.userData.entryIndex === undefined) item = item.parent;
  if (item) window.location.href = trains[item.userData.entryIndex].href;
}

function scheduleIdle(callback, timeout = 1800) {
  if ("requestIdleCallback" in window) window.requestIdleCallback(callback, { timeout });
  else setTimeout(callback, Math.min(timeout, 900));
}

function adjacentIndices(index) {
  return [index - 1, index + 1].filter(value => value >= 0 && value < trains.length);
}

function loadNeighbors() {
  if (!neighborPromise) {
    neighborPromise = Promise.allSettled(adjacentIndices(focusIndex).map(loadModel));
  }
  return neighborPromise;
}

function startRemainder() {
  if (remainderStarted || !renderer) return;
  remainderStarted = true;
  loadSceneAssets();
  Promise.resolve(initialPromise).then(loadNeighbors).then(() => Promise.allSettled(
    trains.map((_, index) => index).filter(index => !modelLoads.has(index)).map(loadModel),
  ));
}

async function measureInitialLoad() {
  if (!params.has("measure")) return;
  await Promise.all([initialPromise, document.fonts?.ready]);
  const navigation = performance.getEntriesByType("navigation")[0];
  const resources = performance.getEntriesByType("resource");
  const transferBytes = (navigation?.transferSize ?? 0) + resources.reduce((total, item) => total + item.transferSize, 0);
  const fontResources = resources.filter(item => /fonts\.(googleapis|gstatic)\.com/.test(item.name));
  const fontTransferBytes = fontResources.reduce((total, item) => total + (item.transferSize || item.encodedBodySize), 0);
  const opaqueFontResources = fontResources.filter(item => item.transferSize === 0 && item.encodedBodySize === 0).length;
  const metric = {
    transferBytes,
    documentBytes: navigation?.transferSize ?? 0,
    fontTransferBytes,
    opaqueFontResources,
    longTaskCount: longTasks.length,
    longTaskTotalMs: Math.round(longTasks.reduce((total, duration) => total + duration, 0)),
    longTaskMaxMs: Math.round(Math.max(0, ...longTasks)),
  };
  document.documentElement.dataset.startupMetric = JSON.stringify(metric);
}

function setFallback() {
  canvas.hidden = true;
  posterLayer.classList.add("is-fallback");
  posterLayer.removeAttribute("aria-hidden");
  posterLinks.forEach(link => link.removeAttribute("tabindex"));
  loading.textContent = "";
}

function initRenderer() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    setFallback();
    return;
  }
  posterLayer.setAttribute("aria-hidden", "true");
  posterLinks.forEach(link => { link.tabIndex = -1; });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = true;
  scene = new THREE.Scene();
  scene.background = null;
  scene.fog = new THREE.Fog(paperColor, 48, 105);
  camera = new THREE.PerspectiveCamera(36, 1, .1, 180);
  keyLight = new THREE.DirectionalLight(0xfff0d9, 3.1);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -64;
  keyLight.shadow.camera.right = 64;
  keyLight.shadow.camera.top = 42;
  keyLight.shadow.camera.bottom = -38;
  keyLight.shadow.camera.near = .1;
  keyLight.shadow.camera.far = 135;
  keyLight.shadow.camera.updateProjectionMatrix();
  keyLight.shadow.bias = -.00045;
  keyLight.shadow.normalBias = .025;
  fillLight = new THREE.HemisphereLight(0xf5f4ed, 0x40434a, 2.1);
  rimLight = new THREE.DirectionalLight(0x81b9dd, 1.4);
  rimLight.position.set(-18, 20, -26);
  scene.add(keyLight, keyLight.target, fillLight, rimLight);
  makeHaloMaterial();
  buildTracks();
  resizeRenderer();
  scheduleRender();
}

function resizeRenderer() {
  if (!renderer) return;
  const width = visual.clientWidth;
  const height = visual.clientHeight;
  if (!width || !height) return;
  const mobile = width < 640;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.fov = mobile ? 42 : width < 1100 ? 26 : 22;
  camera.updateProjectionMatrix();
  scheduleRender();
}

function initializeInteraction() {
  stage.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    selectFocus(focusIndex + (event.key === "ArrowRight" ? 1 : -1));
  });
  previousButton.addEventListener("click", () => selectFocus(focusIndex - 1));
  nextButton.addEventListener("click", () => selectFocus(focusIndex + 1));
  indexButtons.forEach(button => button.addEventListener("click", () => selectFocus(Number(button.dataset.focusIndex))));
  dossierLink.addEventListener("pointerenter", prefetchDossier);
  dossierLink.addEventListener("focus", prefetchDossier);
  dossierLink.addEventListener("click", event => {
    event.preventDefault();
    window.location.href = trains[focusIndex].href;
  });

  let wheelTotal = 0;
  let wheelTimer = 0;
  stage.addEventListener("wheel", event => {
    const clearHorizontal = Math.abs(event.deltaX) > Math.max(4, Math.abs(event.deltaY) * 1.35);
    if (!event.shiftKey && !clearHorizontal) return;
    event.preventDefault();
    wheelTotal += event.shiftKey ? event.deltaY : event.deltaX;
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => { wheelTotal = 0; }, 150);
    if (Math.abs(wheelTotal) >= 45) {
      selectFocus(focusIndex + Math.sign(wheelTotal));
      wheelTotal = 0;
    }
  }, { passive: false });

  let gesture;
  stage.addEventListener("pointerdown", event => {
    if (event.target.closest("button, a, nav")) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, start: targetIndex, mode: "", moved: false };
  });
  stage.addEventListener("pointermove", event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    const deltaX = event.clientX - gesture.x;
    const deltaY = event.clientY - gesture.y;
    if (!gesture.mode && Math.hypot(deltaX, deltaY) > 8) {
      if (Math.abs(deltaX) > Math.abs(deltaY) * 1.18) {
        gesture.mode = "horizontal";
        stage.setPointerCapture(event.pointerId);
      } else {
        gesture.mode = "vertical";
        return;
      }
    }
    if (gesture.mode !== "horizontal") return;
    event.preventDefault();
    gesture.moved = true;
    targetIndex = THREE.MathUtils.clamp(
      gesture.start - deltaX / Math.max(visual.clientWidth, 1) * (trains.length - 1),
      0,
      trains.length - 1,
    );
    const nearest = Math.round(targetIndex);
    if (nearest !== focusIndex) {
      setModelFocus(focusIndex, false);
      focusIndex = nearest;
      setModelFocus(focusIndex, true);
      setOverlay(focusIndex);
      loadModel(focusIndex).catch(error => console.error("Could not load the focused train.", error));
      startRemainder();
    }
    scheduleRender();
  }, { passive: false });
  stage.addEventListener("pointerup", event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    if (gesture.mode === "horizontal") selectFocus(Math.round(targetIndex));
    else if (!gesture.mode && event.target === canvas) {
      startRemainder();
      focusFromCanvas(event);
    }
    gesture = null;
  });
  stage.addEventListener("pointercancel", () => { gesture = null; });
}

initRenderer();
initializeInteraction();
setOverlay(focusIndex, false);

if (renderer) {
  const resizeObserver = new ResizeObserver(resizeRenderer);
  resizeObserver.observe(visual);
  window.addEventListener("resize", resizeRenderer);
  window.addEventListener("seibu:theme", event => {
    nightTarget = event.detail.night ? 1 : 0;
    scheduleRender();
  });
  initialPromise = loadModel(focusIndex);
  const startupPromise = initialPromise.then(async () => {
    if (params.has("measure")) await measureInitialLoad();
    scheduleIdle(() => {
      loadSceneAssets();
      loadNeighbors();
    });
  });
  startupPromise.catch(error => console.error("Could not load the initial train.", error));
  setTimeout(() => {
    if (params.has("measure")) startupPromise.then(startRemainder);
    else startRemainder();
  }, 4000);

  const observer = new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    if (visible) scheduleRender();
    else cancelRender();
  }, { threshold: .05 });
  observer.observe(stage);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelRender();
    else scheduleRender();
  });
} else {
  posterLinks.forEach((link, index) => link.classList.toggle("is-current", index === focusIndex));
}
