import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { trackBed } from "./track.js";

const stage = document.getElementById("stage");
const main = document.querySelector(".train-main");
const data = JSON.parse(document.getElementById("train-data").textContent);
const loaderElement = document.getElementById("loader");
const percentage = document.getElementById("pct");
const fallbackElement = stage.querySelector("[data-stage-fallback]");
const fallbackLabel = fallbackElement?.querySelector("span");
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
} catch {
  console.info("WebGL is unavailable; showing the static train illustration.");
  if (fallbackLabel) fallbackLabel.textContent = `[ ${data.lang === "en" ? "3D VIEW UNAVAILABLE" : "3D表示を利用できません"} ]`;
  loaderElement?.classList.add("done");
}
if (renderer) {
  fallbackElement?.remove();
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.domElement.setAttribute("aria-hidden", "true");
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const paper = new THREE.Color(0xf4f2ea);
const charcoal = new THREE.Color(0x0f1114);
scene.fog = new THREE.Fog(paper, 48, 135);
const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 150);
const key = new THREE.DirectionalLight(0xfff1dc, 1.2);
const rim = new THREE.DirectionalLight(0x75c4ff, 0);
key.position.set(-30, 40, 30);
rim.position.set(-7, 22, -24);
scene.add(key, rim);

const materialSet = new Set();
const trackMaterials = new Set();
const upholstery = new Set(["yellow", "pillow", "linen", "tray", "porcelain"]);
const halos = [];
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
let environment;
let train;
let track;
let trainBounds;
let leadCarBounds;
let initialTrain;
let trainLength = 1;
let trainHeight = 1;
let trainStart = 0;
let trainZ = 0;
let shots = [];
let narrowScreen = false;
let time = 0;
let targetTime = 0;
let drag = 0;
let pointer = null;
let lastX = 0;
let night = document.documentElement.dataset.theme === "night";
let lastFrame = performance.now();
let dirty = true;

function materialsOf(object) {
  if (!object.material) return [];
  return Array.isArray(object.material) ? object.material : [object.material];
}

function glaze(material, panorama) {
  material.onBeforeCompile = shader => {
    shader.uniforms.panorama = { value: panorama };
    shader.fragmentShader = `uniform sampler2D panorama;\n${shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `vec3 eye = normalize(vViewPosition);
      vec3 reflection = inverseTransformDirection(reflect(-eye, normal), viewMatrix);
      vec3 sky = texture2D(panorama, equirectUv(reflection)).rgb;
      float grazing = 1.0 - max(dot(eye, normal), 0.0);
      float strength = .086 + .25 * grazing * grazing;
      outgoingLight = .72 * outgoingLight + sky * vec3(.77, .98, 1.) * envMapIntensity * strength;
      diffuseColor.a = mix(diffuseColor.a, .95, pow(grazing, 2.0));
      #include <opaque_fragment>`
    )}`;
  };
  material.needsUpdate = true;
}

function applyEnvironment(sky) {
  environment = sky;
  environment.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = environment;
  for (const material of materialSet) {
    if (["driver", "windscreen", "window"].includes(material.name)) glaze(material, environment);
  }
  dirty = true;
}

function addTrack() {
  if (track || !train || data.trackType === "guideway" || train.getObjectByName("Guideway")) return;
  track = trackBed(trainLength);
  track.traverse(object => {
    for (const material of materialsOf(object)) {
      if (material.userData.dayColor && material.userData.nightColor) trackMaterials.add(material);
    }
  });
  scene.add(track);
  dirty = true;
}

function coveLight(material) {
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", `
      #include <emissivemap_fragment>
      vec3 worldNormal = inverseTransformDirection(normal, viewMatrix);
      totalEmissiveRadiance *= .7 + .61 * worldNormal.y;
      #ifdef USE_COLOR
        totalEmissiveRadiance *= vColor.rgb;
      #endif
      #ifdef USE_MAP
        totalEmissiveRadiance *= sampledDiffuseColor.rgb;
      #endif`);
  };
}

function cabLights(car, rear) {
  const lensPattern = rear ? /^(tail|backlight)$/i : /^head$/i;
  const boxes = [];
  car.updateWorldMatrix(true, true);
  const carBounds = new THREE.Box3().setFromObject(car);
  const carSize = carBounds.getSize(new THREE.Vector3());
  const face = rear ? carBounds.max.x : carBounds.min.x;
  car.traverse(object => {
    if (!object.isMesh) return;
    const source = materialsOf(object);
    const matches = source.filter(material => lensPattern.test(material.name));
    if (!matches.length) return;
    const updated = source.map(material => {
      if (!lensPattern.test(material.name)) return material;
      const clone = material.clone();
      clone.emissive.set(rear ? 0xff0711 : 0xe2faff);
      return clone;
    });
    object.material = Array.isArray(object.material) ? updated : updated[0];
    const bounds = new THREE.Box3().setFromObject(object);
    const edge = rear ? bounds.max.x : bounds.min.x;
    if (Math.abs(edge - face) <= carSize.x * .22) boxes.push(bounds);
  });

  let positions = boxes.map(bounds => car.worldToLocal(bounds.getCenter(new THREE.Vector3())));
  positions = positions.filter((position, index) => positions.findIndex(other => position.distanceTo(other) < carSize.y * .12) === index).slice(0, 4);
  if (!positions.length) {
    const center = carBounds.getCenter(new THREE.Vector3());
    const y = carBounds.min.y + carSize.y * .66;
    const zOffset = carSize.z * .34;
    positions = [-1, 1].map(sign => car.worldToLocal(new THREE.Vector3(face, y, center.z + sign * zOffset)));
  }

  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "#ffffffff");
  gradient.addColorStop(.13, "#ffffffed");
  gradient.addColorStop(.31, "#ffffff43");
  gradient.addColorStop(1, "#ffffff00");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const glow = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(canvas),
    color: rear ? 0xff1721 : 0xa0edff,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  glow.toneMapped = false;
  halos.push(glow);
  for (const position of positions) {
    const sprite = new THREE.Sprite(glow);
    sprite.scale.setScalar(Math.max(.28, carSize.y * (rear ? .22 : .28)));
    sprite.position.copy(position);
    sprite.renderOrder = 2;
    car.add(sprite);
  }
}

function setLight(mix) {
  scene.fog.color.copy(paper).lerp(charcoal, mix);
  key.intensity = 1.2 * (1 - mix);
  rim.intensity = 2.68 * mix;
  for (const material of materialSet) {
    material.envMapIntensity = 1 - .925 * mix;
    if (material.name === "apron") material.envMapIntensity *= .85;
    if (material.name === "windscreen") material.opacity = .754 - .55 * mix;
    if (material.name === "window") material.opacity = .451 - .182 * mix;
    if (/^(head|tail|backlight)$/i.test(material.name)) material.emissiveIntensity = mix * 10;
    if (material.name === "marker") material.emissiveIntensity = 4 * mix;
    if (material.name === "display") material.emissiveIntensity = 1.7 + 7 * mix;
    if (material.name === "destination") material.emissiveIntensity = 3.8 + 14 * mix;
    if (material.name === "cove") material.emissiveIntensity = 1.68 + mix * 4;
    if (upholstery.has(material.name)) material.emissiveIntensity = 1.34 + 2.17 * mix;
  }
  for (const material of trackMaterials) {
    material.color.copy(material.userData.dayColor).lerp(material.userData.nightColor, mix);
  }
  for (const glow of halos) glow.opacity = mix * 1.79;
}

function cameraPoints(narrow) {
  const length = trainLength;
  const height = trainHeight;
  if (narrow && leadCarBounds) {
    const size = leadCarBounds.getSize(new THREE.Vector3());
    const center = leadCarBounds.getCenter(new THREE.Vector3());
    const verticalFov = THREE.MathUtils.degToRad(camera.fov);
    const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * camera.aspect);
    const targetY = leadCarBounds.min.y + size.y * .55;
    const cameraY = targetY + size.y * .18;
    const fitDistance = angle => {
      const radians = THREE.MathUtils.degToRad(angle);
      const width = size.x * Math.abs(Math.cos(radians)) + size.z * Math.abs(Math.sin(radians));
      const horizontal = width / (2 * Math.tan(horizontalFov / 2));
      const vertical = size.y / (2 * Math.tan(verticalFov / 2));
      return Math.max(horizontal, vertical) * 1.4;
    };
    const view = (x, angle) => [
      [x, targetY, center.z],
      angle,
      fitDistance(angle),
      cameraY,
      .5,
      .5,
    ];
    return [
      view(center.x, -22),
      view(center.x - size.x * .03, -28),
      view(center.x - size.x * .05, -32),
      view(center.x + size.x * .05, -35),
      view(center.x + size.x * .03, -28),
      view(center.x, 24),
    ];
  }
  const front = [
    [trainStart + length * .006, height * .57, trainZ],
    narrow ? -19 : -32,
    Math.max(narrow ? 22.5 : 24, length * (narrow ? .09 : .085)),
    height * (narrow ? .73 : .9),
    narrow ? .60 : .772,
    narrow ? .321 : .42,
  ];
  const detail = [
    [trainStart + Math.min(length * .065, length * .22), height * .65, trainZ - length * .008],
    narrow ? -115 : -136,
    Math.max(narrow ? 5.7 : 4.25, length * .026),
    height * .77,
    narrow ? .5 : .628,
    narrow ? .275 : .46,
  ];
  const passStart = [
    [trainStart + length * .003, height * .56, trainZ],
    narrow ? 4 : 9,
    Math.max(narrow ? 9.32 : 9.3, length * .056),
    height * .68,
    narrow ? .5 : .336,
    narrow ? .315 : .47,
  ];
  const passEnd = [
    [trainStart + length * .003, height * .56, trainZ],
    narrow ? 4 : 9,
    passStart[2],
    passStart[3],
    narrow ? .5 : .336,
    narrow ? .315 : .47,
  ];
  const rear = [
    [trainStart - length * .006, height * .6, trainZ],
    152,
    Math.max(narrow ? 11.4 : 11, length * .067),
    height * 1.46,
    narrow ? .56 : .732,
    narrow ? .26 : .485,
  ];
  const last = [
    [trainStart - length * .01, height * .72, trainZ],
    narrow ? 162 : 165,
    Math.max(narrow ? 12.2 : 12, length * .073),
    height * 1.62,
    narrow ? .58 : .72,
    narrow ? .31 : .5,
  ];
  return [front, detail, passStart, passEnd, rear, last];
}

function keepCameraOutsideTrain(target) {
  if (!narrowScreen || !trainBounds) return;
  const expanded = trainBounds.clone().expandByScalar(3);
  const ray = camera.position.clone().sub(target);
  const distance = ray.length();
  if (!Number.isFinite(distance) || distance <= 0) return;
  ray.multiplyScalar(1 / distance);
  let exitDistance = Infinity;
  for (const axis of ["x", "y", "z"]) {
    const direction = ray[axis];
    if (Math.abs(direction) < 1e-6) continue;
    const edge = direction > 0 ? expanded.max[axis] : expanded.min[axis];
    const along = (edge - target[axis]) / direction;
    if (along >= 0) exitDistance = Math.min(exitDistance, along);
  }
  if (Number.isFinite(exitDistance) && distance <= exitDistance + .05) {
    camera.position.copy(target).addScaledVector(ray, exitDistance + .05);
  }
}

function onScroll() {
  const rootTop = narrowScreen && main ? main.getBoundingClientRect().top : 0;
  const scrollTop = narrowScreen && main ? main.scrollTop : window.scrollY;
  const index = Math.max(0, [...sections].findLastIndex(section => section.getBoundingClientRect().top <= rootTop));
  const section = sections[index];
  if (!section) return;
  const start = scrollTop + section.getBoundingClientRect().top - rootTop;
  targetTime = Math.min(sections.length - 1, index + Math.max(0, scrollTop - start) / Math.max(section.offsetHeight, 1));
  progress.forEach((dot, position) => dot.classList.toggle("on", Math.round(targetTime) === position));
}

const sections = [...document.querySelectorAll(".train-section[data-shot]")];
const progress = [...document.querySelectorAll("[data-progress]")];

function resize() {
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  if (!width || !height) return;
  renderer.setSize(width, height, false);
  narrowScreen = matchMedia("(max-width: 800px), (max-aspect-ratio: 1/1)").matches;
  camera.fov = narrowScreen ? Math.max(49, THREE.MathUtils.radToDeg(2 * Math.atan(.215 * height / width))) : 32;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  shots = cameraPoints(narrowScreen);
  onScroll();
  dirty = true;
}

function frame() {
  const cameraTime = Math.min(shots.length - 2, Math.floor(time));
  const a = shots[cameraTime];
  const b = shots[cameraTime + 1];
  const fraction = THREE.MathUtils.smoothstep(time - cameraTime, 0, 1);
  const value = index => THREE.MathUtils.lerp(a[index], b[index], fraction);
  const target = new THREE.Vector3(...a[0]).lerp(new THREE.Vector3(...b[0]), fraction);
  const passing = !narrowScreen && cameraTime === 2 ? Math.sin(Math.PI * fraction) : 0;
  if (passing) target.x += trainLength * fraction;
  const viewWidth = 2 * camera.aspect * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const pullback = passing * Math.min(trainLength / viewWidth, narrowScreen ? 57 : 215);
  const distance = value(2) + pullback;
  camera.near = .05 + passing * .4;
  camera.far = 150 + pullback;
  scene.fog.near = 48 + pullback;
  scene.fog.far = 135 + pullback;
  const nearestCab = Math.min(target.x - trainStart, trainStart + trainLength - target.x);
  const dragRange = 1 - .58 * THREE.MathUtils.smoothstep(nearestCab, trainLength * .006, trainLength * .03);
  const angle = THREE.MathUtils.degToRad(value(1)) + drag * dragRange;
  camera.position.set(target.x - distance * Math.cos(angle), value(3) + .085 * pullback, target.z + distance * Math.sin(angle));
  keepCameraOutsideTrain(target);
  camera.lookAt(target);
  const width = stage.clientWidth;
  const height = stage.clientHeight;
  const vertical = THREE.MathUtils.lerp(value(5), .615, passing * passing);
  camera.setViewOffset(width, height, (.5 - value(4)) * width, (.5 - vertical) * height, width, height);
}

function animate(now) {
  const elapsed = Math.min((now - lastFrame) / 1000, .1);
  lastFrame = now;
  if (!dirty && !Math.abs(time - targetTime) && !Math.abs(drag) && Number(night) === light) return;
  const approach = (current, target, speed) => Math.abs(target - current) < .0005 ? target : THREE.MathUtils.damp(current, target, speed, elapsed);
  time = approach(time, targetTime, 11);
  light = approach(light, Number(night), 5);
  if (pointer === null) drag = approach(drag, 0, 3);
  setLight(light);
  frame();
  renderer.render(scene, camera);
  dirty = false;
}

let light = Number(night);

function findEndCar(root) {
  let endCar = null;
  let highest = 0;
  root.traverse(object => {
    const match = /^Car(\d+)$/.exec(object.name);
    if (match && Number(match[1]) > highest) {
      highest = Number(match[1]);
      endCar = object;
    }
  });
  return endCar;
}

function softenGuideway(guideway) {
  guideway.updateWorldMatrix(true, true);
  const bounds = new THREE.Box3().setFromObject(guideway);
  const fadeLength = Math.min(12, Math.max(6, (bounds.max.x - bounds.min.x) * .2));
  const centerZ = (bounds.min.z + bounds.max.z) / 2;
  const halfWidth = (bounds.max.z - bounds.min.z) / 2;
  const surfaceMaterials = new Set(["concrete", "trough", "pavement", "runningstrip", "wear", "deckedge"]);
  guideway.traverse(object => {
    if (!object.isMesh) return;
    const source = materialsOf(object);
    const updated = source.map(original => {
      const material = original.clone();
      const isSurface = surfaceMaterials.has(material.name.toLowerCase());
      material.transparent = true;
      material.depthWrite = false;
      if (isSurface) material.opacity *= .62;
      material.onBeforeCompile = shader => {
        shader.vertexShader = "varying vec3 guidewayPoint;\n" + shader.vertexShader.replace(
          "#include <project_vertex>", `
          #include <project_vertex>
          vec4 point = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
            point = instanceMatrix * point;
          #endif
          guidewayPoint = (modelMatrix * point).xyz;`
        );
        const sideFade = isSurface
          ? `1. - smoothstep(${(halfWidth * .58).toFixed(3)},${halfWidth.toFixed(3)},abs(guidewayPoint.z - ${centerZ.toFixed(3)}))`
          : "1.";
        shader.fragmentShader = "varying vec3 guidewayPoint;\n" + shader.fragmentShader.replace(
          "#include <opaque_fragment>", `
          float endFade = smoothstep(${bounds.min.x.toFixed(3)},${(bounds.min.x + fadeLength).toFixed(3)},guidewayPoint.x)
            * (1. - smoothstep(${(bounds.max.x - fadeLength).toFixed(3)},${bounds.max.x.toFixed(3)},guidewayPoint.x));
          diffuseColor.a *= endFade * ${sideFade};
          #include <opaque_fragment>`
        );
      };
      material.customProgramCacheKey = () => `guideway-${bounds.min.x.toFixed(2)}-${bounds.max.x.toFixed(2)}-${isSurface}`;
      material.needsUpdate = true;
      return material;
    });
    object.material = Array.isArray(object.material) ? updated : updated[0];
  });
}

function releaseModel() {
  if (!train) return;
  scene.remove(train);
  train.traverse(object => {
    if (!object.isMesh) return;
    object.geometry.dispose();
    for (const material of materialsOf(object)) material.dispose();
  });
  train = null;
  trainBounds = null;
  leadCarBounds = null;
  materialSet.clear();
  halos.splice(0).forEach(glow => {
    glow.map?.dispose();
    glow.dispose();
  });
}

async function loadTrain(url, firstLoad = false) {
  const model = await loader.loadAsync(url, event => {
    if (event.total && percentage) percentage.textContent = String(Math.round(event.loaded / event.total * 100));
  });
  releaseModel();
  train = model.scene;
  let bounds = new THREE.Box3().setFromObject(train);
  const firstCar = train.getObjectByName("Car1");
  if (firstCar) {
    const trainCenter = bounds.getCenter(new THREE.Vector3());
    const firstCarPosition = firstCar.getWorldPosition(new THREE.Vector3());
    if (firstCarPosition.x > trainCenter.x) {
      train.rotateY(Math.PI);
      train.updateMatrixWorld(true);
      bounds = new THREE.Box3().setFromObject(train);
    }
  }
  const originalLength = bounds.max.x - bounds.min.x;
  train.position.x -= bounds.min.x;
  train.updateMatrixWorld(true);
  bounds = new THREE.Box3().setFromObject(train);
  trainBounds = bounds.clone();
  leadCarBounds = firstCar ? new THREE.Box3().setFromObject(firstCar) : bounds.clone();
  const guideway = train.getObjectByName("Guideway");
  if (data.trackType === "guideway" && guideway) softenGuideway(guideway);
  const size = bounds.getSize(new THREE.Vector3());
  trainLength = Math.max(size.x, originalLength);
  trainHeight = size.y;
  const leadOrigin = new THREE.Vector3();
  if (firstCar) firstCar.getWorldPosition(leadOrigin);
  trainStart = firstCar ? leadOrigin.x : bounds.min.x;
  trainZ = (bounds.min.z + bounds.max.z) / 2;
  const endCar = findEndCar(train);
  if (firstCar) cabLights(firstCar, false);
  if (endCar && endCar !== firstCar) cabLights(endCar, true);

  train.traverse(object => {
    if (!object.isMesh) return;
    for (const material of materialsOf(object)) {
      materialSet.add(material);
      if (material.transparent) material.depthWrite = false;
      if (environment && ["driver", "windscreen", "window"].includes(material.name)) glaze(material, environment);
      if (upholstery.has(material.name)) coveLight(material);
      if (material.name === "marker") material.emissive.set(0xe3faff);
    }
  });
  scene.add(train);
  if (firstLoad) addTrack();
  const triangles = [];
  train.traverse(object => {
    if (object.isMesh && object.geometry.index) triangles.push(object.geometry.index.count / 3);
  });
  const stat = document.getElementById("stat");
  if (stat) stat.textContent = `[ ${(triangles.reduce((sum, value) => sum + value, 0) / 1e6).toFixed(1)}M TRIS · ${(Number(model.parser.json.buffers?.[0]?.byteLength ?? 0) / 1e6).toFixed(1)} MB GLB ]`;
  resize();
}

stage.addEventListener("pointerdown", event => {
  if (!event.isPrimary) return;
  pointer = event.pointerId;
  lastX = event.clientX;
  stage.setPointerCapture(pointer);
});
stage.addEventListener("pointermove", event => {
  if (pointer !== event.pointerId) return;
  drag = THREE.MathUtils.clamp(drag + (event.clientX - lastX) * .004, -1.16, 1.16);
  lastX = event.clientX;
  dirty = true;
});
stage.addEventListener("lostpointercapture", () => {
  pointer = null;
});
main?.addEventListener("scroll", onScroll, { passive: true });
window.addEventListener("scroll", onScroll, { passive: true });
window.addEventListener("resize", resize);
window.addEventListener("seibu:theme", event => {
  night = event.detail.night;
  dirty = true;
});
window.addEventListener("seibu:livery", event => {
  initialTrain.then(() => loadTrain(event.detail.glb)).catch(error => {
    console.error("Could not load the selected livery.", error);
  });
});

try {
  const requestedLivery = new URLSearchParams(window.location.search).get("livery");
  const initialLivery = data.liveries.find(item => item.id === requestedLivery && item.glb) ?? data.liveries.find(item => item.glb);
  document.querySelectorAll(".livery-button").forEach(button => {
    const active = button.dataset.livery === initialLivery?.id;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
    if (active) {
      const note = document.querySelector(".livery-note");
      if (note) note.textContent = button.dataset.note;
    }
  });
  initialTrain = loadTrain(initialLivery?.glb ?? "/models/001.glb", true);
  void new RGBELoader().loadAsync("/assets/railway.hdr").then(applyEnvironment).catch(error => {
    console.warn("Could not load railway lighting.", error);
  });
  await initialTrain;
  fallbackElement?.remove();
  time = targetTime;
  lastFrame = performance.now();
  animate(lastFrame);
  renderer.setAnimationLoop(animate);
} catch (error) {
  console.error(error);
  if (loaderElement) loaderElement.textContent = `[ ${data.lang === "en" ? "Could not load the train" : "車両を読み込めません"} ]`;
}
}
