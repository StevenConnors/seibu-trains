import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { trackPitch, trackRailOffset } from "./track.js";
import { breathe } from "./pace.js";

const data = JSON.parse(document.getElementById("home-data").textContent);
const assetManifest = JSON.parse(document.getElementById("asset-manifest").textContent);
const trains = data.trains;
const stage = document.getElementById("fleet-stage");
const visual = document.getElementById("fleet-visual");
const canvas = document.getElementById("fleet-canvas");
const posterLayer = document.getElementById("fleet-posters");
const posterImage = document.getElementById("fleet-poster");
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
const loadingManager = new THREE.LoadingManager();
loadingManager.useImageBitmap = false;
const loader = new GLTFLoader(loadingManager);
loader.setMeshoptDecoder(MeshoptDecoder);
const meshoptStats = {
  configuredWorkers: 0,
  workerInitError: "",
  asyncDecodeCalls: 0,
  completedDecodes: 0,
  pendingDecodes: 0,
  decodedItems: 0,
  decodeMs: 0,
};
if (MeshoptDecoder.supported && typeof MeshoptDecoder.useWorkers === "function" && typeof Worker === "function") {
  try {
    meshoptStats.configuredWorkers = Math.min(2, Math.max(1, navigator.hardwareConcurrency || 2));
    MeshoptDecoder.useWorkers(meshoptStats.configuredWorkers);
  } catch (error) {
    meshoptStats.workerInitError = error instanceof Error ? error.message : String(error);
  }
}
const decodeMeshoptAsync = MeshoptDecoder.decodeGltfBufferAsync.bind(MeshoptDecoder);
if (params.has("measure")) {
  MeshoptDecoder.decodeGltfBufferAsync = (count, size, source, mode, filter) => {
    meshoptStats.asyncDecodeCalls++;
    meshoptStats.pendingDecodes++;
    meshoptStats.decodedItems += count;
    const startedAt = performance.now();
    return decodeMeshoptAsync(count, size, source, mode, filter).then(result => {
      meshoptStats.completedDecodes++;
      meshoptStats.pendingDecodes--;
      meshoptStats.decodeMs += performance.now() - startedAt;
      return result;
    }, error => {
      meshoptStats.pendingDecodes--;
      meshoptStats.decodeMs += performance.now() - startedAt;
      throw error;
    });
  };
}
const imageBitmapStats = { available: typeof window.createImageBitmap === "function", calls: 0, completed: 0, pending: 0, errors: 0, totalMs: 0 };
if (params.has("measure") && imageBitmapStats.available) {
  const createImageBitmap = window.createImageBitmap.bind(window);
  window.createImageBitmap = (...args) => {
    imageBitmapStats.calls++;
    imageBitmapStats.pending++;
    const startedAt = performance.now();
    return createImageBitmap(...args).then(result => {
      imageBitmapStats.completed++;
      imageBitmapStats.pending--;
      imageBitmapStats.totalMs += performance.now() - startedAt;
      return result;
    }, error => {
      imageBitmapStats.errors++;
      imageBitmapStats.pending--;
      imageBitmapStats.totalMs += performance.now() - startedAt;
      throw error;
    });
  };
}
const raycaster = new THREE.Raycaster();
const angleStep = THREE.MathUtils.degToRad(8);
const noseRadius = 80;
const setbackPerSlot = 8;
const railLength = 180;
const trackFrontExtension = 48;
const trackLength = railLength + trackFrontExtension;
const ballastWidth = 3.5;
const ballastEdgeExtension = 6;
const ballastLength = trackLength + ballastEdgeExtension * 2;
const fallbackSize = { length: 41, height: 5.2, width: 2.95 };
const maximumFrameDelta = 1 / 30;
const minimumTrainClearance = 3;
const paperColor = new THREE.Color(0xf4f2ea);
const nightColor = new THREE.Color(0x101216);
const ballastNightColor = new THREE.Color(0x1b1e23);
const sleeperDayColor = new THREE.Color(0xc6c1b6);
const sleeperNightColor = new THREE.Color(0x16191e);
const railDayColor = new THREE.Color(0x858b8d);
const railNightColor = new THREE.Color(0x252a2e);
const guidewayDayColor = new THREE.Color(0xc8c6be);
const guidewayNightColor = new THREE.Color(0x202327);
const guideRailDayColor = new THREE.Color(0x858b8d);
const guideRailNightColor = new THREE.Color(0x252a2e);
const backgroundColor = paperColor.clone();
const cameraTarget = new THREE.Vector3();
const cameraDirection = new THREE.Vector3();
const cameraRayDirection = new THREE.Vector3();
const cameraTrainOffset = new THREE.Vector3();
const cameraTrainCenter = new THREE.Vector3();
const cameraLocalPosition = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0);
const cameraSettings = { length: 0, height: 0, width: 0, sideAngle: 0, elevation: 0, distance: 0, mobile: false };
const modelLoads = new Map();
const groups = trains.map((_, index) => {
  const group = new THREE.Group();
  group.userData.entryIndex = index;
  return group;
});
const trackGroups = trains.map(() => null);
const dimensions = trains.map(() => ({ ...fallbackSize }));
const dimensionsReady = trains.map(() => false);
const projectedPoint = new THREE.Vector3();
const materialRecords = trains.map(() => []);
const modelMeshes = trains.map(() => []);
const headlampPoolMaterials = trains.map(() => null);
const windowSpillMaterials = trains.map(() => []);
const prefetched = new Set();
const loadTimeline = [];
const pageStart = performance.now();
const longTasks = [];
const renderTimings = [];
const startupTimings = {};
let currentLoadState;
let longTaskObserver;
let firstHeroRenderAt = 0;
let cameraFrameCount = 0;
if (params.has("measure") && typeof PerformanceObserver !== "undefined" && PerformanceObserver.supportedEntryTypes?.includes("longtask")) {
  longTaskObserver = new PerformanceObserver(list => {
    for (const entry of list.getEntries()) {
      if (entry.duration <= 50) continue;
      longTasks.push({
        startMs: Math.round(entry.startTime),
        durationMs: Math.round(entry.duration),
        attribution: [...(entry.attribution ?? [])].map(item => ({
          name: item.name,
          containerType: item.containerType,
          containerName: item.containerName,
          containerId: item.containerId,
        })),
      });
    }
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
let sleeperMaterial;
let railMaterial;
let focusIndex = 0;
let displayedFocusIndex = 0;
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
let modelQueueRunning = false;
let queueStartupReady = false;
let allModelsAllowed = false;
let firstModelRendered = false;
let initialFocusReady = false;
let initialFocusPrepared = false;
let initialFocusReadyAt = 0;
let initialRevealRequested = false;
let initialRevealTimer = 0;
let environmentPromise = Promise.resolve(null);
let environmentReady = false;
let trackFadesReady = false;
let initialMeasurement = Promise.resolve();
let initialPromise;
const failedModelLoads = new Set();

const requestedFocus = Number(params.get("focus"));
if (Number.isInteger(requestedFocus) && requestedFocus >= 1 && requestedFocus <= trains.length) {
  focusIndex = requestedFocus - 1;
  displayedFocusIndex = focusIndex;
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
  return target.set(-Math.sin(angle), 0, Math.cos(angle));
}

function rearFor(angle, target = cameraDirection) {
  return target.set(Math.sin(angle), 0, -Math.cos(angle));
}

function applyMaterialRecord(record) {
  const { material, name, focused } = record;
  material.envMapIntensity = (focused ? .94 : .34) * (1 - nightMix * .86);
  if (record.baseColor && material.color) {
    material.color.copy(record.baseColor).multiplyScalar(focused ? 1 : .66);
  }
  let opacity = record.baseOpacity;
  if (name === "window" && record.baseTransparent) opacity = .451 - nightMix * .182;
  if (record.fadeOpacity < 1) {
    if (!material.transparent) {
      material.transparent = true;
      material.needsUpdate = true;
    }
    material.depthWrite = false;
  } else {
    material.transparent = record.baseTransparent;
    material.depthWrite = record.baseDepthWrite;
  }
  material.opacity = opacity * record.fadeOpacity;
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
  rimLight.intensity = THREE.MathUtils.lerp(1.4, .42, nightMix);
  renderer.setClearColor(backgroundColor, 1);
  if (haloMaterial) haloMaterial.opacity = nightMix * 1.8;
  ballastMaterial.color.copy(paperColor).lerp(ballastNightColor, nightMix);
  if (sleeperMaterial) sleeperMaterial.color.copy(sleeperDayColor).lerp(sleeperNightColor, nightMix);
  if (railMaterial) railMaterial.color.copy(railDayColor).lerp(railNightColor, nightMix);
  for (const material of guidewayExtensionMaterials) material.color.copy(guidewayDayColor).lerp(guidewayNightColor, nightMix);
  for (const material of guidewayRailMaterials) material.color.copy(guideRailDayColor).lerp(guideRailNightColor, nightMix);
  for (let index = 0; index < trains.length; index++) {
    if (headlampPoolMaterials[index]) headlampPoolMaterials[index].opacity = index === displayedFocusIndex ? nightMix * .2 : 0;
    for (const material of windowSpillMaterials[index]) material.opacity = nightMix * .045;
  }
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

const whiteAlphaMap = new THREE.DataTexture(
  new Uint8Array([255, 255, 255, 255]),
  1,
  1,
  THREE.RGBAFormat,
);
whiteAlphaMap.minFilter = THREE.NearestFilter;
whiteAlphaMap.magFilter = THREE.NearestFilter;
whiteAlphaMap.generateMipmaps = false;
whiteAlphaMap.needsUpdate = true;
let ballastFade;

async function makeBallastFade() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  const pixels = context.createImageData(canvas.width, canvas.height);
  const noseUV = (trackFrontExtension + ballastEdgeExtension) / ballastLength;
  for (let y = 0; y < canvas.height; y++) {
    const across = Math.abs(y / (canvas.height - 1) * 2 - 1);
    for (let x = 0; x < canvas.width; x++) {
      const u = x / (canvas.width - 1);
      const along = u < noseUV ? (noseUV - u) / noseUV : (u - noseUV) / (1 - noseUV);
      const radius = Math.hypot(along, across);
      const falloff = THREE.MathUtils.clamp((radius - .18) / .82, 0, 1);
      const alpha = Math.round((1 - falloff * falloff * (3 - 2 * falloff)) * 255);
      const pixel = (y * canvas.width + x) * 4;
      pixels.data[pixel] = alpha;
      pixels.data[pixel + 1] = alpha;
      pixels.data[pixel + 2] = alpha;
      pixels.data[pixel + 3] = 255;
    }
    if (y % 16 === 15) await breathe();
  }
  context.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  return texture;
}

async function makeGuidewayFadeTexture(innerAtEnd) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  const pixels = context.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++) {
    const across = Math.abs(y / (canvas.height - 1) * 2 - 1);
    const sideFade = 1 - THREE.MathUtils.smoothstep(across, .64, 1);
    for (let x = 0; x < canvas.width; x++) {
      const u = x / (canvas.width - 1);
      const along = innerAtEnd ? 1 - u : u;
      const alpha = Math.round(THREE.MathUtils.smoothstep(along, 0, 1) * sideFade * 255);
      const pixel = (y * canvas.width + x) * 4;
      pixels.data[pixel] = alpha;
      pixels.data[pixel + 1] = alpha;
      pixels.data[pixel + 2] = alpha;
      pixels.data[pixel + 3] = 255;
    }
    if (y % 8 === 7) await breathe();
  }
  context.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  return texture;
}
const guidewayExtensionTextures = [null, null];
const guidewayExtensionMaterials = guidewayExtensionTextures.map(() => new THREE.MeshBasicMaterial({
  color: guidewayDayColor,
  alphaMap: whiteAlphaMap,
  transparent: true,
  opacity: 0,
  depthWrite: false,
  side: THREE.DoubleSide,
}));
const guidewayRailMaterials = guidewayExtensionTextures.map(() => new THREE.MeshBasicMaterial({
  color: guideRailDayColor,
  alphaMap: whiteAlphaMap,
  transparent: true,
  opacity: 0,
  depthWrite: false,
}));
const ballastGeometry = new THREE.PlaneGeometry(ballastLength, ballastWidth);
const ballastMaterial = new THREE.MeshBasicMaterial({
  color: paperColor,
  alphaMap: whiteAlphaMap,
  transparent: true,
  opacity: 0,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const contactShadowCanvas = document.createElement("canvas");
contactShadowCanvas.width = contactShadowCanvas.height = 128;
const contactShadowContext = contactShadowCanvas.getContext("2d");
const contactShadowGradient = contactShadowContext.createRadialGradient(64, 64, 8, 64, 64, 64);
contactShadowGradient.addColorStop(0, "rgba(20,18,16,.38)");
contactShadowGradient.addColorStop(.52, "rgba(20,18,16,.18)");
contactShadowGradient.addColorStop(1, "rgba(20,18,16,0)");
contactShadowContext.fillStyle = contactShadowGradient;
contactShadowContext.fillRect(0, 0, 128, 128);
const contactShadowTexture = new THREE.CanvasTexture(contactShadowCanvas);
const contactShadowMaterial = new THREE.MeshBasicMaterial({
  map: contactShadowTexture,
  transparent: true,
  depthWrite: false,
  toneMapped: false,
});
const contactShadowGeometry = new THREE.PlaneGeometry(1, 1);
const groundGlowCanvas = document.createElement("canvas");
groundGlowCanvas.width = groundGlowCanvas.height = 128;
const groundGlowContext = groundGlowCanvas.getContext("2d");
const groundGlowGradient = groundGlowContext.createRadialGradient(64, 64, 3, 64, 64, 64);
groundGlowGradient.addColorStop(0, "rgba(255,255,255,.72)");
groundGlowGradient.addColorStop(.42, "rgba(255,255,255,.32)");
groundGlowGradient.addColorStop(1, "rgba(255,255,255,0)");
groundGlowContext.fillStyle = groundGlowGradient;
groundGlowContext.fillRect(0, 0, 128, 128);
const groundGlowTexture = new THREE.CanvasTexture(groundGlowCanvas);
groundGlowTexture.minFilter = THREE.LinearMipmapLinearFilter;
groundGlowTexture.magFilter = THREE.LinearFilter;
groundGlowTexture.generateMipmaps = true;
const groundGlowGeometry = new THREE.PlaneGeometry(1, 1);

function makeGroundGlow(color) {
  const material = new THREE.MeshBasicMaterial({
    map: groundGlowTexture,
    color,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const glow = new THREE.Mesh(groundGlowGeometry, material);
  glow.rotation.x = -Math.PI / 2;
  glow.renderOrder = -.5;
  return glow;
}

function makeContactShadow(length, width) {
  const shadow = new THREE.Mesh(contactShadowGeometry, contactShadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(length * .5, -.042, 0);
  shadow.scale.set(length + 2, width + 1.2, 1);
  shadow.renderOrder = -1;
  return shadow;
}

function buildTracks() {
  const sleeperCount = Math.ceil(trackLength / trackPitch);
  const sleeperGeometry = new THREE.BoxGeometry(.225, .12, 2.07);
  sleeperMaterial = new THREE.MeshBasicMaterial({
    color: sleeperDayColor,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const railGeometry = new THREE.BoxGeometry(trackLength, .06, .045);
  railMaterial = new THREE.MeshStandardMaterial({
    color: railDayColor,
    alphaMap: whiteAlphaMap,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    metalness: .72,
    roughness: .3,
  });
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3(1, 1, 1);
  if (ballastFade) ballastFade.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  for (const texture of guidewayExtensionTextures) {
    if (texture) texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  }
  for (let trackIndex = 0; trackIndex < trains.length; trackIndex++) {
    if (trains[trackIndex].trackType === "guideway") continue;
    const angle = trackAngle(trackIndex);
    const origin = trackOrigin(trackIndex, new THREE.Vector3());
    const rear = rearFor(angle, new THREE.Vector3());
    const acrossX = Math.cos(angle);
    const acrossZ = Math.sin(angle);
    rotation.setFromAxisAngle(up, Math.PI / 2 - angle);
    const trackGroup = new THREE.Group();
    trackGroup.visible = Math.abs(trackIndex - focusIndex) <= 2.5;
    const ballast = new THREE.Mesh(ballastGeometry, ballastMaterial);
    ballast.rotation.set(-Math.PI / 2, Math.PI / 2 - angle, 0);
    ballast.position.copy(origin).addScaledVector(rear, (railLength - trackFrontExtension) / 2);
    ballast.position.y = -.24;
    ballast.receiveShadow = false;
    ballast.renderOrder = -2;
    trackGroup.add(ballast);
    const sleepers = new THREE.InstancedMesh(sleeperGeometry, sleeperMaterial, sleeperCount);
    const rails = new THREE.InstancedMesh(railGeometry, railMaterial, 2);
    for (let sleeperIndex = 0; sleeperIndex < sleeperCount; sleeperIndex++) {
      const distance = -trackFrontExtension + (sleeperIndex + .5) * trackPitch;
      position.set(origin.x + rear.x * distance, -.105, origin.z + rear.z * distance);
      sleepers.setMatrixAt(sleeperIndex, matrix.compose(position, rotation, scale));
    }
    for (const [sideIndex, side] of [-trackRailOffset, trackRailOffset].entries()) {
      position.set(
        origin.x + rear.x * (railLength - trackFrontExtension) * .5 + acrossX * side,
        -.006,
        origin.z + rear.z * (railLength - trackFrontExtension) * .5 + acrossZ * side,
      );
      rails.setMatrixAt(sideIndex, matrix.compose(position, rotation, scale));
    }
    sleepers.instanceMatrix.needsUpdate = true;
    rails.instanceMatrix.needsUpdate = true;
    sleepers.receiveShadow = false;
    rails.receiveShadow = false;
    trackGroup.add(sleepers, rails);
    scene.add(trackGroup);
    trackGroups[trackIndex] = trackGroup;
  }
}

function addGuidewayExtensions(group, length) {
  const frontLength = 48;
  const rearLength = 48;
  const overlap = 12;
  const segmentLength = frontLength + overlap;
  const surfaceGeometry = new THREE.PlaneGeometry(segmentLength, 3.4);
  const railGeometry = new THREE.BoxGeometry(segmentLength, .12, .075);
  for (let end = 0; end < 2; end++) {
    const extension = new THREE.Group();
    const surface = new THREE.Mesh(surfaceGeometry, guidewayExtensionMaterials[end]);
    surface.rotation.x = -Math.PI / 2;
    surface.position.set(end ? length + rearLength / 2 - overlap / 2 : -frontLength / 2 + overlap / 2, -.02, 0);
    surface.renderOrder = -3;
    extension.add(surface);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeometry, guidewayRailMaterials[end]);
      rail.position.set(surface.position.x, .055, side * 1.45);
      rail.renderOrder = -2;
      extension.add(rail);
    }
    group.add(extension);
  }
}

async function prepareTrackFadeTextures() {
  ballastFade = await makeBallastFade();
  await breathe();
  guidewayExtensionTextures[0] = await makeGuidewayFadeTexture(false);
  await breathe();
  guidewayExtensionTextures[1] = await makeGuidewayFadeTexture(true);
  ballastFade.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  for (const texture of guidewayExtensionTextures) texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);

  ballastMaterial.alphaMap = ballastFade;
  ballastMaterial.opacity = .28;
  railMaterial.alphaMap = ballastFade;
  railMaterial.opacity = .92;
  sleeperMaterial.opacity = .62;
  guidewayExtensionMaterials.forEach((material, index) => {
    material.alphaMap = guidewayExtensionTextures[index];
    material.opacity = .88;
  });
  guidewayRailMaterials.forEach((material, index) => {
    material.alphaMap = guidewayExtensionTextures[index];
    material.opacity = .68;
  });
  for (const texture of [ballastFade, ...guidewayExtensionTextures]) {
    try {
      renderer.initTexture(texture);
    } catch (error) {
      if (params.has("measure")) console.warn("Could not upload a track fade texture.", error);
    }
  }
  scheduleRender();
}

function loadSceneAssets() {
  if (deferredStarted) return;
  deferredStarted = true;
  void uploadTexturesWhenIdle([contactShadowTexture, groundGlowTexture, haloMaterial?.map], scheduleRender);
}

function loadSceneEnvironment() {
  return loadEnvironmentTexture(assetManifest.railwayHdr).then(hdr => {
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    try {
      renderer.initTexture(hdr);
    } catch (error) {
      if (params.has("measure")) console.warn("Could not upload the railway environment texture.", error);
    }
    scene.environment = hdr;
    environmentReady = true;
    maybeRevealFirstModel();
    scheduleRender();
    return hdr;
  }).catch(error => {
    environmentReady = true;
    console.error("Could not load fleet scene assets.", error);
    maybeRevealFirstModel();
    return null;
  });
}

async function loadEnvironmentTexture(url) {
  let data;
  try {
    const buffer = await window.__seibuHdr;
    if (!buffer) throw new Error("The HDR buffer is unavailable.");
    data = new RGBELoader().parse(buffer);
  } catch {
    return new RGBELoader().loadAsync(url);
  }
  const texture = new THREE.DataTexture(data.data, data.width, data.height, data.format ?? THREE.RGBAFormat, data.type);
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.flipY = true;
  texture.needsUpdate = true;
  return texture;
}

async function waitForInitialEnvironment(modelReadyAt) {
  if (environmentReady) return;
  const remaining = 2000 - (performance.now() - modelReadyAt);
  if (remaining <= 0) return;
  let timer = 0;
  await Promise.race([
    environmentPromise,
    new Promise(resolve => {
      timer = window.setTimeout(resolve, remaining);
    }),
  ]);
  window.clearTimeout(timer);
}

function maybeRevealFirstModel() {
  if (firstModelRendered || initialRevealRequested || !initialFocusReady) return;
  const remaining = 2000 - (performance.now() - initialFocusReadyAt);
  if ((!environmentReady || !trackFadesReady) && remaining > 0) {
    if (!initialRevealTimer) {
      initialRevealTimer = window.setTimeout(() => {
        initialRevealTimer = 0;
        maybeRevealFirstModel();
      }, remaining);
    }
    return;
  }
  if (!initialFocusPrepared) return;
  window.clearTimeout(initialRevealTimer);
  initialRevealTimer = 0;
  initialRevealRequested = true;
  document.documentElement.dataset.fleetLoadPhase = "waiting-for-first-frame";
  scheduleRender();
}

function uploadTexturesWhenIdle(textures, onComplete = () => {}) {
  const queue = [...new Set(textures.filter(Boolean))];
  let index = 0;
  return new Promise(resolve => {
    const uploadNext = () => {
      if (index >= queue.length) {
        onComplete();
        resolve();
        return;
      }
      const limit = Math.min(queue.length, index + 4);
      while (index < limit) {
        try {
          if (typeof renderer?.initTexture === "function") renderer.initTexture(queue[index]);
        } catch (error) {
          if (params.has("measure")) console.warn("Could not upload a fleet texture during idle.", error);
        }
        index++;
      }
      if (index >= queue.length) {
        onComplete();
        resolve();
      } else {
        scheduleIdle(uploadNext, 500);
      }
    };
    if (queue.length) scheduleIdle(uploadNext, 500);
    else {
      onComplete();
      resolve();
    }
  });
}

function uploadModelTexturesWhenIdle(model) {
  if (typeof renderer?.initTexture !== "function") return;
  const textures = new Set();
  model.traverse(object => {
    if (!object.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
    }
  });
  return uploadTexturesWhenIdle([...textures]);
}

function recordMaterialLighting(model, index) {
  const records = [];
  const seen = new Set();
  model.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = false;
    object.receiveShadow = false;
    modelMeshes[index].push(object);
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (seen.has(material)) continue;
      seen.add(material);
      records.push({
        material,
        name: material.name.toLowerCase(),
        focused: index === displayedFocusIndex,
        baseColor: material.color?.clone(),
        baseOpacity: material.opacity,
        baseTransparent: material.transparent,
        baseDepthWrite: material.depthWrite,
        fadeOpacity: 1,
      });
    }
  });
  materialRecords[index] = records;
  for (const record of records) applyMaterialRecord(record);
}

function setModelFade(index, opacity) {
  for (const record of materialRecords[index]) record.fadeOpacity = opacity;
}

function setModelFocus(index, focused) {
  for (const record of materialRecords[index]) {
    record.focused = focused;
    applyMaterialRecord(record);
  }
}

function loadModel(index) {
  if (modelLoads.has(index)) {
    if (displayedFocusIndex === index && !modelMeshes[index].length) {
      loading.textContent = `[ ${data.lang === "en" ? "LOADING" : "読込中"} ${String(index + 1).padStart(2, "0")} / ${String(trains.length).padStart(2, "0")} ]`;
    }
    return modelLoads.get(index);
  }
  const startedAt = performance.now();
  const decodeCallsAtStart = meshoptStats.asyncDecodeCalls;
  const completedDecodesAtStart = meshoptStats.completedDecodes;
  const decodedItemsAtStart = meshoptStats.decodedItems;
  const decodeMsAtStart = meshoptStats.decodeMs;
  const imageCallsAtStart = imageBitmapStats.calls;
  const imageCompletedAtStart = imageBitmapStats.completed;
  const imageErrorsAtStart = imageBitmapStats.errors;
  const imageMsAtStart = imageBitmapStats.totalMs;
  const heroUrl = new URL(trains[index].hero, window.location.href).href;
  currentLoadState = {
    index,
    status: "loading",
    startedAt,
    heroUrl,
    decodeCallsAtStart,
    completedDecodesAtStart,
    decodedItemsAtStart,
    decodeMsAtStart,
    imageCallsAtStart,
    imageCompletedAtStart,
    imageErrorsAtStart,
    imageMsAtStart,
  };
  document.documentElement.dataset.fleetCurrentLoad = JSON.stringify({
    id: trains[index].id,
    livery: trains[index].livery,
    startedMs: Math.round(startedAt - pageStart),
  });
  const promise = loader.loadAsync(trains[index].hero).then(async gltf => {
    const parsedAt = performance.now();
    const resource = performance.getEntriesByName(heroUrl).filter(entry => entry.entryType === "resource").at(-1);
    const responseEnd = resource?.responseEnd ?? parsedAt;
    const setupStartedAt = performance.now();
    const model = gltf.scene;
    let bounds = new THREE.Box3().setFromObject(model);
    const firstCar = model.getObjectByName("Car1");
    if (firstCar) {
      const trainCenter = bounds.getCenter(new THREE.Vector3());
      const firstCarPosition = firstCar.getWorldPosition(new THREE.Vector3());
      if (firstCarPosition.x > trainCenter.x) {
        model.rotateY(Math.PI);
        model.updateMatrixWorld(true);
        bounds = new THREE.Box3().setFromObject(model);
      }
    }
    const center = bounds.getCenter(new THREE.Vector3());
    const size = bounds.getSize(new THREE.Vector3());
    if (![size.x, size.y, size.z].every(value => Number.isFinite(value) && value > 0)) {
      throw new Error("Train model has invalid dimensions.");
    }
    model.position.x -= bounds.min.x;
    model.position.y -= bounds.min.y;
    model.position.z -= center.z;
    dimensions[index] = { length: size.x, height: size.y, width: size.z };
    dimensionsReady[index] = true;
    addHeadlights(model, index);
    recordMaterialLighting(model, index);
    const angle = trackAngle(index);
    const origin = trackOrigin(index, new THREE.Vector3());
    groups[index].position.copy(origin);
    groups[index].rotation.y = Math.PI / 2 - angle;
    const shouldFade = !reducedMotion;
    groups[index].scale.setScalar(shouldFade ? .94 : 1);
    groups[index].userData.fadeStart = 0;
    groups[index].userData.fading = shouldFade;
    setModelFade(index, shouldFade ? 0 : 1);
    groups[index].add(makeContactShadow(size.x, size.z));
    const headlampPool = makeGroundGlow(0xa8ddff);
    headlampPool.position.set(-5, -.018, 0);
    headlampPool.scale.set(14, 5.5, 1);
    headlampPoolMaterials[index] = headlampPool.material;
    groups[index].add(headlampPool);
    windowSpillMaterials[index] = [];
    for (const side of [-1, 1]) {
      const windowSpill = makeGroundGlow(0xffc77b);
      windowSpill.position.set(size.x * .52, -.02, side * size.z * .58);
      windowSpill.scale.set(size.x * .9, 3.4, 1);
      windowSpillMaterials[index].push(windowSpill.material);
      groups[index].add(windowSpill);
    }
    if (trains[index].trackType === "guideway") addGuidewayExtensions(groups[index], size.x);
    groups[index].add(model);
    const setupMs = performance.now() - setupStartedAt;
    const textureUploadStartedAt = performance.now();
    await uploadModelTexturesWhenIdle(model);
    const textureUploadMs = Math.round(performance.now() - textureUploadStartedAt);
    const initialFocusModel = !firstModelRendered && index === displayedFocusIndex;
    const modelReadyAt = performance.now();
    if (initialFocusModel) {
      initialFocusReady = true;
      initialFocusPrepared = false;
      initialFocusReadyAt = modelReadyAt;
      maybeRevealFirstModel();
      await waitForInitialEnvironment(modelReadyAt);
    } else if (!environmentReady) {
      await environmentPromise;
    }
    const compileScene = new THREE.Scene();
    compileScene.add(groups[index]);
    const compileStartedAt = performance.now();
    if (typeof renderer.compileAsync === "function") {
      try {
        await renderer.compileAsync(compileScene, camera, scene);
      } catch (error) {
        if (params.has("measure")) console.warn("Could not asynchronously precompile a fleet model.", error);
        renderer.compile(compileScene, camera, scene);
      }
    } else {
      renderer.compile(compileScene, camera, scene);
    }
    const shaderCompileMs = Math.round(performance.now() - compileStartedAt);
    scene.add(groups[index]);
    groups[index].userData.fadeStart = performance.now();
    if (shouldFade) setTimeout(() => {
      if (!groups[index].userData.fading) return;
      groups[index].userData.fading = false;
      groups[index].scale.setScalar(1);
      setModelFade(index, 1);
      scheduleRender();
    }, 400);
    loadTimeline.push({
      id: trains[index].id,
      livery: trains[index].livery,
      startedMs: Math.round(startedAt - pageStart),
      networkMs: resource ? Math.max(0, Math.round(resource.responseEnd - resource.startTime)) : null,
      parseDecodeMs: Math.round(parsedAt - responseEnd),
      setupMs: Math.round(setupMs),
      textureUploadMs,
      shaderCompileMs,
      ms: Math.round(performance.now() - pageStart),
      meshoptCalls: meshoptStats.asyncDecodeCalls - decodeCallsAtStart,
      meshoptCompletedDecodes: meshoptStats.completedDecodes - completedDecodesAtStart,
      meshoptDecodedItems: meshoptStats.decodedItems - decodedItemsAtStart,
      meshoptDecodeMs: Math.round(meshoptStats.decodeMs - decodeMsAtStart),
      workersConfigured: meshoptStats.configuredWorkers,
      imageBitmapCalls: imageBitmapStats.calls - imageCallsAtStart,
      imageBitmapCompleted: imageBitmapStats.completed - imageCompletedAtStart,
      imageBitmapErrors: imageBitmapStats.errors - imageErrorsAtStart,
      imageBitmapMs: Math.round(imageBitmapStats.totalMs - imageMsAtStart),
    });
    document.documentElement.dataset.heroLoadTimeline = JSON.stringify(loadTimeline);
    if (!firstModelRendered && index === displayedFocusIndex) {
      initialFocusPrepared = true;
      maybeRevealFirstModel();
    }
    if (displayedFocusIndex === index) loading.textContent = "";
    if (firstModelRendered) scheduleRender();
    if (currentLoadState?.startedAt === startedAt) currentLoadState.status = "ready";
    return model;
  }).catch(error => {
    modelLoads.delete(index);
    if (currentLoadState?.startedAt === startedAt) currentLoadState.status = "failed";
    loadTimeline.push({
      id: trains[index].id,
      failed: true,
      startedMs: Math.round(startedAt - pageStart),
      ms: Math.round(performance.now() - pageStart),
    });
    document.documentElement.dataset.heroLoadTimeline = JSON.stringify(loadTimeline);
    if (displayedFocusIndex === index) loading.textContent = "[ MODEL UNAVAILABLE ]";
    throw error;
  });
  modelLoads.set(index, promise);
  if (displayedFocusIndex === index && !modelMeshes[index].length) {
    loading.textContent = `[ ${data.lang === "en" ? "LOADING" : "読込中"} ${String(index + 1).padStart(2, "0")} / ${String(trains.length).padStart(2, "0")} ]`;
  }
  return promise;
}

function publishCurrentLoadDiagnostics() {
  if (!currentLoadState) return;
  const state = currentLoadState;
  const now = performance.now();
  const resource = performance.getEntriesByName(state.heroUrl).filter(entry => entry.entryType === "resource").at(-1);
  const responseEnd = resource?.responseEnd || 0;
  document.documentElement.dataset.fleetCurrentLoad = JSON.stringify({
    id: trains[state.index].id,
    livery: trains[state.index].livery,
    status: state.status,
    startedMs: Math.round(state.startedAt - pageStart),
    elapsedMs: Math.round(now - state.startedAt),
    networkMs: resource ? Math.max(0, Math.round(resource.responseEnd - resource.startTime)) : null,
    responseEndMs: responseEnd ? Math.round(responseEnd - pageStart) : null,
    parseAfterResponseMs: responseEnd ? Math.max(0, Math.round(now - responseEnd)) : null,
    workersConfigured: meshoptStats.configuredWorkers,
    meshoptCalls: meshoptStats.asyncDecodeCalls - state.decodeCallsAtStart,
    meshoptCompletedDecodes: meshoptStats.completedDecodes - state.completedDecodesAtStart,
    meshoptPendingDecodes: meshoptStats.pendingDecodes,
    meshoptDecodedItems: meshoptStats.decodedItems - state.decodedItemsAtStart,
    meshoptDecodeMs: Math.round(meshoptStats.decodeMs - state.decodeMsAtStart),
    imageBitmapCalls: imageBitmapStats.calls - state.imageCallsAtStart,
    imageBitmapCompleted: imageBitmapStats.completed - state.imageCompletedAtStart,
    imageBitmapPending: imageBitmapStats.pending,
    imageBitmapErrors: imageBitmapStats.errors - state.imageErrorsAtStart,
    imageBitmapMs: Math.round(imageBitmapStats.totalMs - state.imageMsAtStart),
  });
}

function setOverlay(index, animate = true) {
  const train = trains[index];
  countLabel.textContent = `[ ${String(index + 1).padStart(2, "0")} / ${String(trains.length).padStart(2, "0")} ]`;
  seriesLabel.textContent = `${train.id} / SERIES`;
  const displayName = train.name[data.lang];
  nameLabel.textContent = data.lang === "en" ? displayName.replace(/\bseries\b/gi, "Series") : displayName;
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
  if (!firstModelRendered) posterImage.src = train.poster;
  loading.textContent = renderer && !modelMeshes[index].length
    ? `[ ${data.lang === "en" ? "LOADING" : "読込中"} ${String(index + 1).padStart(2, "0")} / ${String(trains.length).padStart(2, "0")} ]`
    : "";
  if (animate && !reducedMotion) {
    copy.classList.remove("is-changing");
    requestAnimationFrame(() => copy.classList.add("is-changing"));
  }
}

function fitSettings(indexValue) {
  const safeIndex = THREE.MathUtils.clamp(
    Number.isFinite(indexValue) ? indexValue : displayedFocusIndex,
    0,
    trains.length - 1,
  );
  const lower = Math.floor(safeIndex);
  const upper = Math.min(trains.length - 1, lower + 1);
  const mix = safeIndex - lower;
  const length = THREE.MathUtils.lerp(dimensions[lower].length, dimensions[upper].length, mix);
  const height = THREE.MathUtils.lerp(dimensions[lower].height, dimensions[upper].height, mix);
  const width = THREE.MathUtils.lerp(dimensions[lower].width, dimensions[upper].width, mix);
  const viewportWidth = visual.clientWidth || window.innerWidth;
  const viewportHeight = visual.clientHeight || window.innerHeight || 1;
  const measuredAspect = camera.aspect;
  const fallbackAspect = Number.isFinite(viewportWidth) && viewportWidth > 0
    ? viewportWidth / Math.max(1, viewportHeight)
    : 1;
  const measuredAspectValue = Number.isFinite(measuredAspect) && measuredAspect > 0
    ? measuredAspect
    : Number.isFinite(fallbackAspect) && fallbackAspect > 0 ? fallbackAspect : 1;
  const aspect = THREE.MathUtils.clamp(measuredAspectValue, .1, 10);
  const mobile = viewportWidth < 640;
  const sideAngle = THREE.MathUtils.degToRad(mobile ? 18 : 20);
  const elevation = mobile ? .045 : .06;
  const horizontalFov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * aspect);
  const projectedWidth = length * Math.sin(sideAngle) + width * Math.cos(sideAngle);
  const projectedHeight = height * Math.cos(elevation) + length * Math.cos(sideAngle) * Math.sin(elevation);
  const horizontalDistance = projectedWidth / ((mobile ? 2 : 1.56) * Math.tan(horizontalFov / 2));
  const verticalDistance = projectedHeight / (1.62 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  const noseDistance = (length * .53 + 10) / Math.cos(sideAngle);
  const distance = Math.max(horizontalDistance, verticalDistance, noseDistance) * 1.12;
  cameraSettings.length = length;
  cameraSettings.height = height;
  cameraSettings.width = width;
  cameraSettings.sideAngle = sideAngle;
  cameraSettings.elevation = elevation;
  cameraSettings.distance = distance;
  cameraSettings.mobile = mobile;
  return cameraSettings;
}

function positionTrains(indexValue) {
  for (let index = 0; index < groups.length; index++) {
    const angle = trackAngle(index);
    const noseX = noseRadius * Math.sin(angle);
    const noseZ = -noseRadius * Math.cos(angle);
    const roll = Math.max(0, 1 - Math.abs(indexValue - index)) * 4;
    groups[index].position.set(
      noseX + Math.sin(angle) * (Math.abs(indexValue - index) * setbackPerSlot - roll),
      0,
      noseZ - Math.cos(angle) * (Math.abs(indexValue - index) * setbackPerSlot - roll),
    );
  }
}

function keepCameraOutsideTrains() {
  cameraRayDirection.copy(camera.position).sub(cameraTarget);
  const currentDistance = cameraRayDirection.length();
  if (!Number.isFinite(currentDistance) || currentDistance <= 0) return;
  cameraRayDirection.multiplyScalar(1 / currentDistance);
  let safeDistance = currentDistance;
  for (let index = 0; index < groups.length; index++) {
    const group = groups[index];
    if (!group.parent) continue;
    group.updateWorldMatrix(true, false);
    const { length, height, width } = dimensions[index];
    cameraTrainCenter.set(length * .5, height * .5, 0).applyMatrix4(group.matrixWorld);
    const scale = Math.max(Math.abs(group.scale.x), Math.abs(group.scale.y), Math.abs(group.scale.z));
    const radius = Math.hypot(length * .5, height * .5, width * .5) * scale + minimumTrainClearance;
    cameraTrainOffset.copy(cameraTrainCenter).sub(cameraTarget);
    const along = cameraTrainOffset.dot(cameraRayDirection);
    const perpendicularSquared = Math.max(0, cameraTrainOffset.lengthSq() - along * along);
    if (perpendicularSquared >= radius * radius) continue;
    const alongRadius = Math.sqrt(radius * radius - perpendicularSquared);
    const nearDistance = along - alongRadius;
    const farDistance = along + alongRadius;
    if (currentDistance >= nearDistance && currentDistance <= farDistance) {
      safeDistance = Math.max(safeDistance, farDistance + .01);
    }
  }
  if (safeDistance > currentDistance) {
    camera.position.copy(cameraTarget).addScaledVector(cameraRayDirection, safeDistance);
  }
}

function distanceToTrainBounds(index) {
  const group = groups[index];
  if (!group.parent) return null;
  group.updateWorldMatrix(true, false);
  cameraLocalPosition.copy(camera.position);
  group.worldToLocal(cameraLocalPosition);
  const { length, height, width } = dimensions[index];
  const distanceX = Math.max(0, -cameraLocalPosition.x, cameraLocalPosition.x - length);
  const distanceY = Math.max(0, -cameraLocalPosition.y, cameraLocalPosition.y - height);
  const distanceZ = Math.max(0, Math.abs(cameraLocalPosition.z) - width * .5);
  return Math.hypot(distanceX, distanceY, distanceZ) * Math.abs(group.scale.x);
}

function publishCameraFrame(delta) {
  if (!params.has("measure")) return;
  const rounded = value => Number.isFinite(value) ? Math.round(value * 1000) / 1000 : null;
  const loaded = [];
  let minimumClearance = Infinity;
  for (let index = 0; index < groups.length; index++) {
    if (!groups[index].parent) continue;
    const clearance = distanceToTrainBounds(index);
    minimumClearance = Math.min(minimumClearance, clearance);
    loaded.push({
      id: trains[index].id,
      index: index + 1,
      dimensionsReady: dimensionsReady[index],
      dimensions: dimensions[index],
      clearance: rounded(clearance),
    });
  }
  document.documentElement.dataset.fleetCameraFrame = JSON.stringify({
    frame: ++cameraFrameCount,
    timeMs: Math.round(performance.now()),
    deltaSeconds: rounded(delta),
    focusIndex: displayedFocusIndex,
    targetFocusIndex: focusIndex,
    cameraIndex: rounded(cameraIndex),
    targetIndex: rounded(targetIndex),
    cameraVelocity: rounded(cameraVelocity),
    cameraPosition: {
      x: rounded(camera.position.x),
      y: rounded(camera.position.y),
      z: rounded(camera.position.z),
    },
    aspect: rounded(camera.aspect),
    viewport: {
      width: visual.clientWidth,
      height: visual.clientHeight,
      innerHeight: window.innerHeight,
      visualHeight: window.visualViewport?.height ?? null,
      devicePixelRatio: window.devicePixelRatio,
    },
    minimumTrainClearance: Number.isFinite(minimumClearance) ? rounded(minimumClearance) : null,
    loaded,
  });
}

function cameraForIndex(indexValue) {
  const safeIndex = THREE.MathUtils.clamp(
    Number.isFinite(indexValue) ? indexValue : displayedFocusIndex,
    0,
    trains.length - 1,
  );
  const settings = fitSettings(safeIndex);
  const angle = trackAngle(safeIndex);
  const noseX = noseRadius * Math.sin(angle);
  const noseZ = -noseRadius * Math.cos(angle);
  const rearX = Math.sin(angle);
  const rearZ = -Math.cos(angle);
  const frontX = -rearX;
  const frontZ = -rearZ;
  const weight = Math.max(0, 1 - Math.abs(safeIndex - Math.round(safeIndex)));
  const roll = weight * 4;
  const targetAlongTrack = settings.mobile ? settings.length * .3 : -settings.length * .12;
  const centerX = noseX + rearX * targetAlongTrack + frontX * roll;
  const centerZ = noseZ + rearZ * targetAlongTrack + frontZ * roll;
  const trainCenterX = noseX + rearX * settings.length * .5 + frontX * roll;
  const trainCenterZ = noseZ + rearZ * settings.length * .5 + frontZ * roll;
  const centerY = settings.height * .5;
  const sideX = Math.cos(angle);
  const sideZ = Math.sin(angle);
  const viewX = frontX * Math.cos(settings.sideAngle) + sideX * Math.sin(settings.sideAngle);
  const viewZ = frontZ * Math.cos(settings.sideAngle) + sideZ * Math.sin(settings.sideAngle);
  const desktopOffset = settings.mobile
    ? 0
    : THREE.MathUtils.lerp(1.5, 4, Math.min(indexValue, 1));
  const elevation = settings.distance * settings.elevation;
  cameraTarget.set(
    settings.mobile ? centerX : trainCenterX - viewZ * desktopOffset,
    centerY,
    settings.mobile ? centerZ : trainCenterZ + viewX * desktopOffset,
  );
  camera.position.set(
    centerX + viewX * settings.distance,
    centerY + elevation,
    centerZ + viewZ * settings.distance,
  );
  keepCameraOutsideTrains();
  camera.lookAt(cameraTarget);
  keyLight.position.set(
    centerX + viewX * 22 + 12,
    centerY + 30,
    centerZ + viewZ * 22 - 10,
  );
  keyLight.target.position.copy(cameraTarget);
}

function publishScreenHeights() {
  if (!params.has("measure")) return;
  camera.updateMatrixWorld();
  const screenWidth = visual.clientWidth;
  const screenHeight = visual.clientHeight;
  const point = new THREE.Vector3();
  const heights = [];
  for (let index = 0; index < groups.length; index++) {
    const group = groups[index];
    if (!group.parent) continue;
    group.updateWorldMatrix(true, false);
    const { length, height, width } = dimensions[index];
    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    for (const x of [0, length]) {
      for (const y of [0, height]) {
        for (const z of [-width * .5, width * .5]) {
          point.set(x, y, z).applyMatrix4(group.matrixWorld).project(camera);
          const screenX = (point.x + 1) * screenWidth * .5;
          const screenY = (1 - point.y) * screenHeight * .5;
          left = Math.min(left, screenX);
          right = Math.max(right, screenX);
          top = Math.min(top, screenY);
          bottom = Math.max(bottom, screenY);
        }
      }
    }
    const visibleWidth = Math.max(0,
      THREE.MathUtils.clamp(right, 0, screenWidth) - THREE.MathUtils.clamp(left, 0, screenWidth),
    );
    const visibleTop = THREE.MathUtils.clamp(top, 0, screenHeight);
    const visibleBottom = THREE.MathUtils.clamp(bottom, 0, screenHeight);
    heights.push({
      id: trains[index].id,
      index: index + 1,
      widthPx: Math.round(visibleWidth),
      heightPx: Math.round(visibleWidth ? Math.max(0, visibleBottom - visibleTop) : 0),
    });
  }
  document.documentElement.dataset.fleetScreenHeights = JSON.stringify({
    focus: displayedFocusIndex + 1,
    target: focusIndex + 1,
    cameraIndex: Math.round(cameraIndex * 1000) / 1000,
    targetIndex: Math.round(targetIndex * 1000) / 1000,
    heights,
  });
}

function scheduleRender() {
  if (!renderer || frameId || !visible || document.hidden || (!firstModelRendered && !initialRevealRequested)) return;
  frameId = requestAnimationFrame(renderFrame);
}

function cancelRender() {
  if (frameId) cancelAnimationFrame(frameId);
  frameId = 0;
  lastFrame = 0;
}

function renderFrame(time) {
  frameId = 0;
  if (!renderer || !visible || document.hidden || (!firstModelRendered && !initialRevealRequested)) return;
  const frameTime = Number.isFinite(time) ? time : performance.now();
  const elapsed = lastFrame ? (frameTime - lastFrame) / 1000 : 1 / 60;
  const delta = Number.isFinite(elapsed)
    ? THREE.MathUtils.clamp(elapsed, 0, maximumFrameDelta)
    : 1 / 60;
  lastFrame = frameTime;
  focusIndex = Math.round(THREE.MathUtils.clamp(
    Number.isFinite(focusIndex) ? focusIndex : displayedFocusIndex,
    0,
    trains.length - 1,
  ));
  targetIndex = THREE.MathUtils.clamp(
    Number.isFinite(targetIndex) ? targetIndex : focusIndex,
    0,
    trains.length - 1,
  );
  const boundedCameraIndex = THREE.MathUtils.clamp(
    Number.isFinite(cameraIndex) ? cameraIndex : targetIndex,
    0,
    trains.length - 1,
  );
  if (boundedCameraIndex !== cameraIndex) cameraVelocity = 0;
  cameraIndex = boundedCameraIndex;
  if (!Number.isFinite(cameraVelocity)) cameraVelocity = 0;
  if (!Number.isFinite(nightMix)) nightMix = nightTarget;
  if (!Number.isFinite(nightVelocity)) nightVelocity = 0;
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
  if (!Number.isFinite(cameraIndex)) {
    cameraIndex = targetIndex;
    cameraVelocity = 0;
  } else {
    const boundedIndex = THREE.MathUtils.clamp(cameraIndex, 0, trains.length - 1);
    if (boundedIndex !== cameraIndex) cameraVelocity = 0;
    cameraIndex = boundedIndex;
  }
  if (!Number.isFinite(cameraVelocity)) cameraVelocity = 0;
  nightMix = THREE.MathUtils.clamp(Number.isFinite(nightMix) ? nightMix : nightTarget, 0, 1);
  if (!Number.isFinite(nightVelocity)) nightVelocity = 0;
  const cameraFocusIndex = THREE.MathUtils.clamp(Math.round(cameraIndex), 0, trains.length - 1);
  if (cameraFocusIndex !== displayedFocusIndex) {
    setModelFocus(displayedFocusIndex, false);
    displayedFocusIndex = cameraFocusIndex;
    setModelFocus(displayedFocusIndex, true);
    setOverlay(displayedFocusIndex);
  }
  positionTrains(cameraIndex);
  for (let index = 0; index < groups.length; index++) {
    if (!groups[index].parent) continue;
    if (groups[index].userData.fading) {
      const progress = Math.min(1, (performance.now() - groups[index].userData.fadeStart) / 400);
      const eased = 1 - (1 - progress) ** 3;
      groups[index].scale.setScalar(.94 + .06 * eased);
      setModelFade(index, eased);
      if (progress < 1) moving = true;
      else groups[index].userData.fading = false;
    }
  }
  cameraForIndex(cameraIndex);
  camera.updateMatrixWorld();
  for (let index = 0; index < trackGroups.length; index++) {
    const trackGroup = trackGroups[index];
    const group = groups[index];
    if (!trackGroup) continue;
    if (!group.parent || Math.abs(cameraIndex - index) > 2.5) {
      trackGroup.visible = false;
      continue;
    }
    group.updateWorldMatrix(true, false);
    const { length, height, width } = dimensions[index];
    let left = Infinity;
    let right = -Infinity;
    let bottom = Infinity;
    let top = -Infinity;
    let near = Infinity;
    let far = -Infinity;
    for (let corner = 0; corner < 8; corner++) {
      projectedPoint.set(
        corner & 1 ? length : 0,
        corner & 2 ? height : 0,
        corner & 4 ? width * .5 : width * -.5,
      ).applyMatrix4(group.matrixWorld).project(camera);
      left = Math.min(left, projectedPoint.x);
      right = Math.max(right, projectedPoint.x);
      bottom = Math.min(bottom, projectedPoint.y);
      top = Math.max(top, projectedPoint.y);
      near = Math.min(near, projectedPoint.z);
      far = Math.max(far, projectedPoint.z);
    }
    const visibleWidth = Math.max(0, Math.min(right, 1) - Math.max(left, -1)) * visual.clientWidth * .5;
    const visibleHeight = Math.max(0, Math.min(top, 1) - Math.max(bottom, -1)) * visual.clientHeight * .5;
    trackGroup.visible = far >= -1 && near <= 1 && visibleWidth >= 18 && visibleHeight >= 12;
  }
  updateLighting();
  const renderStartedAt = performance.now();
  renderer.render(scene, camera);
  if (initialRevealRequested && !firstModelRendered) {
    firstModelRendered = true;
    initialRevealRequested = false;
    posterLayer.classList.add("is-loaded");
    canvas.classList.add("is-visible");
    document.documentElement.dataset.fleetLoadPhase = "first-frame-rendered";
    document.documentElement.dataset.fleetFirst3DRevealMs = String(Math.round(performance.now()));
    initialMeasurement = params.has("measure") ? measureInitialLoad() : Promise.resolve();
    scheduleIdle(loadSceneAssets);
    void loadRemainingHeroes();
  }
  if (firstModelRendered && !firstHeroRenderAt) firstHeroRenderAt = performance.now();
  const renderDuration = performance.now() - renderStartedAt;
  publishScreenHeights();
  publishCameraFrame(delta);
  if (params.has("measure") && renderDuration > 20) {
    renderTimings.push({
      startMs: Math.round(renderStartedAt - pageStart),
      durationMs: Math.round(renderDuration),
    });
  }
  if (moving) scheduleRender();
  else lastFrame = 0;
}

function prefetchDossier() {
  const href = trains[displayedFocusIndex].href;
  if (prefetched.has(href)) return;
  prefetched.add(href);
  const link = document.createElement("link");
  link.rel = "prefetch";
  link.href = href;
  link.as = "document";
  document.head.append(link);
}

function selectFocus(index, preserveTarget = false) {
  const next = THREE.MathUtils.clamp(
    Number.isFinite(index) ? index : Number.isFinite(focusIndex) ? focusIndex : displayedFocusIndex,
    0,
    trains.length - 1,
  );
  if (next !== focusIndex) focusIndex = next;
  if (!preserveTarget) targetIndex = focusIndex;
  if (renderer) {
    loadModel(focusIndex).catch(error => console.error("Could not load the focused train.", error));
  }
  startModelQueue(true);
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
  let called = false;
  const run = () => {
    if (called) return;
    called = true;
    callback();
  };
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(run, { timeout });
    setTimeout(run, timeout + 100);
  } else {
    setTimeout(run, Math.min(timeout, 900));
  }
}

function nextFrame() {
  return new Promise(resolve => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, 100);
    requestAnimationFrame(finish);
  });
}

async function loadRemainingHeroes() {
  queueStartupReady = true;
  startModelQueue();
}

function modelLoadOrder(center) {
  const order = [center];
  for (let distance = 1; distance < trains.length; distance++) {
    const left = center - distance;
    const right = center + distance;
    if (left >= 0) order.push(left);
    if (right < trains.length) order.push(right);
  }
  return order;
}

function startModelQueue(expand = false) {
  if (expand) allModelsAllowed = true;
  if (!renderer || !queueStartupReady || modelQueueRunning) return;
  modelQueueRunning = true;
  document.documentElement.dataset.fleetLoadPhase = allModelsAllowed ? "loading-all-heroes" : "loading-priority-heroes";
  void drainModelQueue();
}

async function drainModelQueue() {
  while (true) {
    const nextIndex = modelLoadOrder(focusIndex).find(index => {
      const withinPriorityRange = Math.abs(index - focusIndex) <= 3;
      return (allModelsAllowed || withinPriorityRange)
        && !modelLoads.has(index)
        && !modelMeshes[index].length
        && !failedModelLoads.has(index);
    });
    if (nextIndex === undefined) break;
    await loadModel(nextIndex).catch(error => {
      failedModelLoads.add(nextIndex);
      console.error(`Could not load ${trains[nextIndex].id}.`, error);
    });
    await nextFrame();
  }
  await initialMeasurement;
  publishLoadMetrics();
  document.documentElement.dataset.fleetLoadPhase = allModelsAllowed ? "complete" : "priority-loaded";
  modelQueueRunning = false;
}

async function measureInitialLoad() {
  if (!params.has("measure")) return;
  const initialTimeline = [...loadTimeline];
  const initialCutoff = performance.now();
  await Promise.all([initialPromise, document.fonts?.ready]);
  const navigation = performance.getEntriesByType("navigation")[0];
  const resources = performance.getEntriesByType("resource").filter(item => item.startTime <= initialCutoff);
  const transferBytes = (navigation?.transferSize ?? 0) + resources.reduce((total, item) => total + item.transferSize, 0);
  const fontResources = resources.filter(item => /fonts\.(googleapis|gstatic)\.com/.test(item.name));
  const fontTransferBytes = fontResources.reduce((total, item) => total + (item.transferSize || item.encodedBodySize), 0);
  const opaqueFontResources = fontResources.filter(item => item.transferSize === 0 && item.encodedBodySize === 0).length;
  const metric = {
    transferBytes,
    documentBytes: navigation?.transferSize ?? 0,
    fontTransferBytes,
    opaqueFontResources,
    startupTimings: { ...startupTimings },
    firstHeroRenderMs: firstHeroRenderAt ? Math.round(firstHeroRenderAt - pageStart) : null,
    longTaskCount: longTasks.length,
    longTaskTotalMs: Math.round(longTasks.reduce((total, entry) => total + entry.durationMs, 0)),
    longTaskMaxMs: Math.round(Math.max(0, ...longTasks.map(entry => entry.durationMs))),
    longTasks: [...longTasks],
    renderTimings: [...renderTimings],
    meshopt: { ...meshoptStats },
    imageBitmaps: { ...imageBitmapStats },
    modelLoadTimeline: initialTimeline,
  };
  window.__fleetInitialMetric = metric;
  document.documentElement.dataset.startupMetric = JSON.stringify(metric);
}

function publishLoadMetrics() {
  const firstHeroRenderMs = firstHeroRenderAt ? Math.round(firstHeroRenderAt - pageStart) : null;
  const metric = {
    ...(window.__fleetInitialMetric ?? {}),
    startupTimings: { ...startupTimings },
    firstHeroRenderMs,
    modelLoadTimeline: loadTimeline.map(entry => ({
      ...entry,
      readyAfterFirstRenderMs: firstHeroRenderMs === null ? null : Math.max(0, entry.ms - firstHeroRenderMs),
    })),
    allLoadLongTaskCount: longTasks.length,
    allLoadLongTaskTotalMs: Math.round(longTasks.reduce((total, entry) => total + entry.durationMs, 0)),
    allLoadLongTaskMaxMs: Math.round(Math.max(0, ...longTasks.map(entry => entry.durationMs))),
    longTasks: [...longTasks],
    renderTimings: [...renderTimings],
    meshopt: { ...meshoptStats },
    imageBitmaps: { ...imageBitmapStats },
  };
  window.__fleetLoadMetrics = metric;
  document.documentElement.dataset.fleetLoadMetrics = JSON.stringify(metric);
}

function setFallback() {
  canvas.hidden = true;
  posterLayer.classList.add("is-fallback");
  posterLayer.removeAttribute("aria-hidden");
  loading.textContent = "";
}

function initRenderer() {
  const rendererStartedAt = performance.now();
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "low-power" });
  } catch {
    if (params.has("measure")) startupTimings.rendererConstructorMs = Math.round(performance.now() - rendererStartedAt);
    setFallback();
    return;
  }
  renderer.debug.checkShaderErrors = new URLSearchParams(location.search).has("debug");
  if (params.has("measure")) startupTimings.rendererConstructorMs = Math.round(performance.now() - rendererStartedAt);
  const setupStartedAt = performance.now();
  posterLayer.setAttribute("aria-hidden", "true");
  renderer.setClearColor(backgroundColor, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = true;
  scene = new THREE.Scene();
  scene.background = null;
  scene.fog = new THREE.Fog(paperColor, 48, 105);
  camera = new THREE.PerspectiveCamera(36, 1, .1, 180);
  keyLight = new THREE.DirectionalLight(0xfff0d9, 3.1);
  keyLight.castShadow = false;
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
  if (params.has("measure")) startupTimings.rendererSetupMs = Math.round(performance.now() - setupStartedAt);
}

function resizeRenderer() {
  if (!renderer) return;
  const width = visual.clientWidth;
  const height = visual.clientHeight;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;
  const measuredAspect = width / height;
  if (!Number.isFinite(measuredAspect) || measuredAspect <= 0) return;
  const aspect = THREE.MathUtils.clamp(measuredAspect, .1, 10);
  const mobile = width < 640;
  const reportedPixelRatio = window.devicePixelRatio;
  const devicePixelRatio = Number.isFinite(reportedPixelRatio) && reportedPixelRatio > 0 ? reportedPixelRatio : 1;
  const pixelRatio = mobile
    ? Math.min(devicePixelRatio, 1.5)
    : Math.min(Math.max(devicePixelRatio, 1.5), 1.75);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height, false);
  camera.aspect = aspect;
  camera.fov = mobile ? 42 : width < 1100 ? 26 : 22;
  camera.updateProjectionMatrix();
  if (firstModelRendered) scheduleRender();
}

function initializeInteraction() {
  stage.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    selectFocus(focusIndex + (event.key === "ArrowLeft" ? -1 : 1));
  });
  previousButton.addEventListener("click", () => selectFocus(focusIndex - 1));
  nextButton.addEventListener("click", () => selectFocus(focusIndex + 1));
  indexButtons.forEach(button => button.addEventListener("click", () => selectFocus(Number(button.dataset.focusIndex))));
  dossierLink.addEventListener("pointerenter", prefetchDossier);
  dossierLink.addEventListener("focus", prefetchDossier);
  dossierLink.addEventListener("click", event => {
    event.preventDefault();
    window.location.href = trains[displayedFocusIndex].href;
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
    if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
    const start = THREE.MathUtils.clamp(
      Number.isFinite(targetIndex) ? targetIndex : displayedFocusIndex,
      0,
      trains.length - 1,
    );
    gesture = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      start,
      startFocus: THREE.MathUtils.clamp(focusIndex, 0, trains.length - 1),
      mode: "",
      moved: false,
    };
  });
  stage.addEventListener("pointermove", event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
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
    const nextTarget = gesture.start - deltaX / Math.max(visual.clientWidth, 1) * (trains.length - 1);
    if (!Number.isFinite(nextTarget)) return;
    targetIndex = THREE.MathUtils.clamp(
      nextTarget,
      0,
      trains.length - 1,
    );
    const nearest = Math.round(targetIndex);
    if (nearest !== focusIndex) {
      focusIndex = nearest;
      loadModel(focusIndex).catch(error => console.error("Could not load the focused train.", error));
      startModelQueue(true);
    }
    scheduleRender();
  }, { passive: false });
  stage.addEventListener("pointerup", event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    if (gesture.mode === "horizontal") {
      selectFocus(Math.round(Number.isFinite(targetIndex) ? targetIndex : gesture.startFocus));
    }
    else if (!gesture.mode && event.target === canvas) {
      focusFromCanvas(event);
    }
    gesture = null;
  });
  const cancelGesture = () => {
    if (!gesture) return;
    const restoreFocus = gesture.startFocus;
    gesture = null;
    selectFocus(restoreFocus);
  };
  stage.addEventListener("pointercancel", event => {
    if (!gesture || gesture.id !== event.pointerId) return;
    cancelGesture();
  });
  stage.addEventListener("touchend", () => {
    if (!gesture) return;
    const nextFocus = gesture.mode === "horizontal" && Number.isFinite(targetIndex)
      ? Math.round(targetIndex)
      : gesture.startFocus;
    gesture = null;
    selectFocus(nextFocus);
  }, { passive: true });
  stage.addEventListener("touchcancel", cancelGesture, { passive: true });
}

initRenderer();
initializeInteraction();
setOverlay(displayedFocusIndex, false);
if (params.has("measure")) window.setInterval(publishCurrentLoadDiagnostics, 250);

if (renderer) {
  const resizeObserver = new ResizeObserver(resizeRenderer);
  resizeObserver.observe(visual);
  window.addEventListener("resize", resizeRenderer);
  window.visualViewport?.addEventListener("resize", resizeRenderer);
  window.addEventListener("seibu:theme", event => {
    nightTarget = event.detail.night ? 1 : 0;
    scheduleRender();
  });
  environmentPromise = loadSceneEnvironment();
  initialPromise = loadModel(focusIndex);
  void prepareTrackFadeTextures().then(() => {
    trackFadesReady = true;
    maybeRevealFirstModel();
  }).catch(error => {
    trackFadesReady = true;
    console.error("Could not prepare fleet track fades.", error);
    maybeRevealFirstModel();
  });
  initialPromise.catch(error => console.error("Could not load the initial train.", error));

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
  posterImage.src = trains[focusIndex].poster;
}
