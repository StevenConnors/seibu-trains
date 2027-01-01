import { assetUrl } from "../assets.js";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { createSurface } from "./material.js";
import { MODELS } from "./models.js";

export { MODELS };

// loadConsist(ctx, model, { cars, livery }) -> { model, cars, length, setLights, setDetail, dispose }
//   cars:    [{ object, length, bogieOffset, bogies: [{ object, x }] }] from the front, +x forwards, mm.
//   options: cars = a number (the front, middle cars with a pantograph, then the real tail car) or "full".
//   setLights({ front: "head" | "tail" | "off", rear, interior: 0..1 })
//   setDetail("auto" | "near" | "mid" | "far")
// poseBogies(car, path, behind, odometer) turns the bogies onto the rails; call it after posing car.object.
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
// Lens distances, in mm with a 35 degree lens, where a car steps down a level.
const STEPS = { high: [620, 1500], medium: [460, 1150], low: [300, 800] };
const FAR_LENS = Math.tan(17.5 * Math.PI / 180);

export const modelInfo = id => MODELS.find(model => model.id === id);

function loadModel(id) {
  let entry = cache.get(id);
  if (!entry) {
    entry = { users: 0, promise: loader.loadAsync(assetUrl(`/models/sim/${id}.glb`)).then(gltf => {
      const meshes = new Map();
      let atlas = null;
      gltf.scene.traverse(node => {
        if (!node.isMesh) return;
        meshes.set(node.name, node.geometry);
        atlas ??= node.material.map;
        node.geometry.computeBoundingSphere(); node.geometry.computeBoundingBox();
      });
      atlas.anisotropy = 8;
      return { meshes, atlas, data: gltf.scene.userData };
    }) };
    entry.promise.catch(() => cache.delete(id));
    cache.set(id, entry);
  }
  return entry;
}

// Picks which cars of the formation run: both real ends, and the middle in order.
export function pickCars(total, wanted) {
  const count = wanted === "full" || !wanted || wanted >= total ? total : Math.max(1, Math.floor(wanted));
  if (count === 1) return [0];
  return [...Array.from({ length: count - 1 }, (_, i) => i), total - 1];
}

class CarLOD extends THREE.LOD {
  constructor(shared) { super(); this.shared = shared; }
  update(camera) {
    const { shared, levels } = this;
    let level = shared.level;
    if (level === "auto") {
      eye.setFromMatrixPosition(camera.matrixWorld); here.setFromMatrixPosition(this.matrixWorld);
      const lens = camera.isPerspectiveCamera ? Math.tan(camera.getEffectiveFOV() * Math.PI / 360) / FAR_LENS : 1;
      const distance = eye.distanceTo(here) * lens, slack = index => this.current > index ? .94 : 1;
      level = distance < shared.steps[0] * slack(0) ? 0 : distance < shared.steps[1] * slack(1) ? 1 : 2;
    }
    if (level === this.current) return;
    this.current = level;
    levels.forEach(({ object }, index) => { object.visible = index === level; });
    if (this.caster) this.caster.visible = level < 2;
  }
}
const eye = new THREE.Vector3(), here = new THREE.Vector3();
const LEVEL = { near: 0, mid: 1, far: 2, auto: "auto" };

export async function loadConsist(ctx, model, { cars = modelInfo(model)?.defaultCars ?? 4, livery } = {}) {
  const info = modelInfo(model);
  if (!info) throw new Error(`Unknown train model ${model}`);
  const id = info.liveries?.find(item => item.id === livery)?.file ?? info.file ?? info.id;
  const entry = loadModel(id);
  entry.users++;
  const { meshes, atlas, data } = await entry.promise;
  const shared = { level: "auto", steps: STEPS[ctx?.quality] ?? STEPS[innerWidth < 800 ? "medium" : "high"] };
  const disposables = [], unit = data.unit;
  const headColor = new THREE.Color(...data.headColor).lerp(new THREE.Color(1, .93, .82), .25);
  const surface = options => { const made = createSurface({ atlas, headColor, unit, ...options }); disposables.push(made.material); return made; };
  const mesh = (name, material, shadows = false) => {
    const geometry = meshes.get(name);
    if (!geometry) return null;
    const object = new THREE.Mesh(geometry, material);
    object.scale.setScalar(unit); object.castShadow = false; object.receiveShadow = true;
    if (shadows) object.castShadow = true;
    return object;
  };
  const levels = (lod, lists) => lists.forEach((list, index) => {
    const group = new THREE.Group();
    for (const item of list) if (item) group.add(item);
    lod.addLevel(group, index); group.visible = index === 2;
  });
  const shadowMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });
  disposables.push(shadowMaterial);
  const wheels = surface({ kind: "bogie" });

  const picked = pickCars(data.cars.length, cars), list = [];
  for (const index of picked) {
    const spec = data.cars[index];
    const object = new THREE.Group();
    object.name = `${model} car ${index + 1}`;
    const body = surface({ kind: "body" }), decal = surface({ kind: "decal" }), glass = surface({ kind: "glass" });
    const lod = new CarLOD(shared);
    levels(lod, [
      [mesh(`bodies_${spec.body}_near`, body.material), mesh(`decals_${spec.decal}_near`, decal.material), mesh(`glass_${spec.glass}_near`, glass.material)],
      [mesh(`bodies_${spec.body}_mid`, body.material), mesh(`decals_${spec.decal}_near`, decal.material), mesh(`glass_${spec.glass}_mid`, glass.material)],
      [mesh(`bodies_${spec.body}_far`, body.material, true)],
    ]);
    for (const child of lod.levels.flatMap(level => level.object.children)) if (child.material === glass.material) child.renderOrder = 2;
    object.add(lod);
    // The lightest body casts the shadow at every level, so close trains stay cheap in the shadow pass.
    const caster = mesh(`bodies_${spec.body}_far`, shadowMaterial, true);
    caster.receiveShadow = false; lod.caster = caster; object.add(caster);
    const bogies = spec.bogies.map(item => {
      const bogie = new CarLOD(shared);
      levels(bogie, [[mesh(`bogies_${item.index}_near`, wheels.material)], [mesh(`bogies_${item.index}_mid`, wheels.material)], []]);
      for (const child of bogie.levels.flatMap(level => level.object.children)) child.onBeforeRender = () => wheels.wheel(item.half, item.axleY, car.spin);
      bogie.position.x = item.x; object.add(bogie);
      return { object: bogie, x: item.x, half: item.half, axleY: item.axleY };
    });
    const car = { object, length: spec.length, bogieOffset: (spec.bogies[0].x - spec.bogies[1].x) / 2, bogies, spin: 0, number: index + 1, spec, parts: { body, decal, glass } };
    list.push(car);
  }
  list.forEach((car, i) => {
    const next = list[i + 1];
    if (!next) return;
    // A skipped run of cars borrows the gangway of the car in front.
    const spec = car.spec.gangway >= 0 ? car.spec : data.cars.find(item => item.gangway >= 0);
    if (!spec) return;
    const bellows = surface({ kind: "gangway" });
    const object = mesh(`gangways_${spec.gangway}_near`, bellows.material);
    bellows.stretch(spec, car.spec, next.spec);
    object.frustumCulled = false;
    object.onBeforeRender = () => bellows.connect(car.object, next.object);
    car.gangway = object; car.bellows = bellows; car.object.add(object);
  });
  const ends = [
    { car: list[0], sign: 1 },
    { car: list.at(-1), sign: -1 },
  ].map(({ car, sign }) => {
    const lamps = car.spec.lamps.filter(lamp => Math.sign(lamp.x) === sign);
    if (!lamps.length) return { car, set() {} };
    const geometry = new THREE.BufferGeometry(), material = glowMaterial();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(lamps.flatMap(lamp => [lamp.x + sign * .7, lamp.y, lamp.z]), 3));
    geometry.setAttribute("lamp", new THREE.Float32BufferAttribute(lamps.flatMap(lamp => [lamp.kind, Math.min(Math.max(lamp.size, .7), 1.8)]), 2));
    const glow = new THREE.Points(geometry, material);
    glow.renderOrder = 5; glow.visible = false; glow.frustumCulled = false;
    material.uniforms.headColor.value.copy(headColor); material.uniforms.facing.value = sign;
    glow.onBeforeRender = (renderer, scene, camera) => {
      material.uniforms.height.value = renderer.getDrawingBufferSize(size).y * camera.projectionMatrix.elements[5] / 2;
    };
    car.object.add(glow); disposables.push(geometry, material);
    return { car, set(mode) { material.uniforms.on.value.set(Number(mode === "head"), Number(mode === "tail")); glow.visible = mode !== "off"; } };
  });

  const consist = {
    model, id, info, cars: list, length: list.reduce((sum, car) => sum + car.length, 0), formation: data.cars.length,
    lights: { front: "off", rear: "off", interior: 0 },
    setLights(next) {
      const lights = Object.assign(this.lights, next);
      for (const car of list) for (const part of Object.values(car.parts)) part.lights({ head: false, tail: false, interior: lights.interior });
      for (const car of list) car.bellows?.lights({ interior: lights.interior });
      [[ends[0], lights.front], [ends[1], lights.rear]].forEach(([end, mode]) => {
        if (mode !== "off") for (const part of Object.values(end.car.parts)) part.lights({ [mode]: true });
        end.set(mode);
      });
    },
    setDetail(level) { shared.level = LEVEL[level] ?? "auto"; },
    dispose() {
      if (this.disposed) return;
      this.disposed = true;
      disposables.forEach(item => item.dispose());
      if (--entry.users === 0) { // the last train of this kind frees the GPU copies
        for (const geometry of meshes.values()) geometry.dispose();
        atlas.dispose();
      }
    },
  };
  consist.setLights({ front: "head", rear: "tail", interior: .15 });
  return consist;
}
const size = new THREE.Vector2();

const inverse = new THREE.Quaternion(), turned = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, "YZX"), spot = new THREE.Vector3();
const RAD = Math.PI / 180;
export function poseBogies(car, path, behind, odometer) {
  const { object, bogies } = car;
  inverse.copy(object.quaternion).invert();
  for (const bogie of bogies) {
    const middle = behind + car.length / 2 - bogie.x;
    const a = path.at(middle - bogie.half), b = path.at(middle + bogie.half);
    euler.set(-((a.cant + b.cant) / 2) * RAD, Math.atan2(a.y - b.y, a.x - b.x), Math.atan2(a.z - b.z, Math.hypot(a.x - b.x, a.y - b.y)));
    spot.set((a.x + b.x) / 2, (a.z + b.z) / 2, -(a.y + b.y) / 2).sub(object.position).applyQuaternion(inverse);
    bogie.object.position.copy(spot);
    bogie.object.quaternion.copy(inverse).multiply(turned.setFromEuler(euler));
  }
  car.spin = -odometer / bogies[0].axleY % (Math.PI * 2);
}

function glowMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { headColor: { value: new THREE.Color() }, on: { value: new THREE.Vector2() }, height: { value: 500 }, facing: { value: 1 } },
    vertexShader: `attribute vec2 lamp; uniform vec2 on; uniform float height, facing; uniform vec3 headColor; varying vec4 glow;
      void main() {
        bool head = lamp.x < 1.5;
        vec4 eye = modelViewMatrix * vec4(position, 1.);
        float toward = dot(normalize(normalMatrix * vec3(facing, 0., 0.)), normalize(-eye.xyz));
        float lit = (head ? on.x : on.y) * smoothstep(.02, .75, toward);
        glow = vec4(head ? headColor : vec3(1., .03, .02), lit * (head ? .75 : .5));
        gl_Position = projectionMatrix * eye;
        gl_PointSize = lit > 0. ? clamp(lamp.y * (head ? 6.5 : 4.5) * height / -eye.z, 2., 220.) : 0.;
      }`,
    fragmentShader: `varying vec4 glow;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        float shine = exp(-r * r * 26.) * .9 + .3 * pow(max(1. - r, 0.), 2.6);
        gl_FragColor = vec4(glow.rgb * shine * glow.a, 1.);
      }`,
  });
}
