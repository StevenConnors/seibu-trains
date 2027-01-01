import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

const canvas = document.getElementById("poster-canvas");
const assetManifest = JSON.parse(document.getElementById("asset-manifest").textContent);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf4f2ea);
const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, .1, 500);
const key = new THREE.DirectionalLight(0xfff0dc, 3.2);
key.position.set(-20, 32, 28);
scene.add(key, new THREE.HemisphereLight(0xf4f4ee, 0x45474b, 2.2));
const rim = new THREE.DirectionalLight(0x8abce1, 1.5);
rim.position.set(5, 16, -24);
scene.add(rim);
renderer.setPixelRatio(1);
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

new RGBELoader().loadAsync(assetManifest.railwayHdr).then(texture => {
  texture.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = texture;
});

const requestedModel = new URLSearchParams(window.location.search).get("model");
const modelName = requestedModel ? new URL(requestedModel, window.location.href).pathname.split("/").at(-1) : "001-hero.glb";
const modelPath = assetManifest.models[modelName];
new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(modelPath, gltf => {
  const model = gltf.scene;
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  model.position.sub(center);
  model.traverse(object => {
    if (!object.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) material.envMapIntensity = .8;
  });
  scene.add(model);
  camera.position.set(-size.x * .55, size.y * 1.5, size.x * 1.08);
  camera.lookAt(0, 0, 0);
  document.getElementById("poster-status").remove();
  document.documentElement.dataset.ready = "true";
  renderer.render(scene, camera);
}, undefined, error => {
  document.getElementById("poster-status").textContent = `[ ${error.message} ]`;
});
