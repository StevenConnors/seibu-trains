import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

const viewport = document.getElementById("arc-viewport");
const track = document.getElementById("arc-track");

if (viewport && track) {
  viewport.addEventListener("wheel", event => {
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      event.preventDefault();
      viewport.scrollLeft += event.deltaY;
    }
  }, { passive: false });

  let pointer = null;
  let pointerStart = 0;
  let scrollStart = 0;
  let moved = false;
  viewport.addEventListener("pointerdown", event => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    pointer = event.pointerId;
    pointerStart = event.clientX;
    scrollStart = viewport.scrollLeft;
    moved = false;
    viewport.setPointerCapture(pointer);
  });
  viewport.addEventListener("pointermove", event => {
    if (event.pointerId !== pointer) return;
    const distance = event.clientX - pointerStart;
    if (Math.abs(distance) > 4) moved = true;
    if (moved) {
      viewport.classList.add("is-dragging");
      viewport.scrollLeft = scrollStart - distance;
    }
  });
  const endDrag = () => {
    pointer = null;
    viewport.classList.remove("is-dragging");
  };
  viewport.addEventListener("pointerup", endDrag);
  viewport.addEventListener("pointercancel", endDrag);
  viewport.addEventListener("lostpointercapture", endDrag);
  viewport.addEventListener("click", event => {
    if (!moved) return;
    event.preventDefault();
    event.stopPropagation();
    moved = false;
  }, true);

  document.querySelectorAll(".arc-card").forEach(card => {
    card.addEventListener("pointerenter", () => card.classList.add("is-focused"));
    card.addEventListener("pointerleave", () => card.classList.remove("is-focused"));
    card.addEventListener("focus", () => card.classList.add("is-focused"));
    card.addEventListener("blur", () => card.classList.remove("is-focused"));
  });
}

function loadModel(windowElement) {
  const canvas = windowElement.querySelector("canvas");
  const card = windowElement.closest(".arc-card");
  let started = false;
  let renderer;
  const start = () => {
    if (started) return;
    started = true;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
    } catch {
      canvas.hidden = true;
      return;
    }
    canvas.hidden = false;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.localClippingEnabled = true;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 220);
    const paper = new THREE.Color(0xf4f2ea);
    const charcoal = new THREE.Color(0x101216);
    const key = new THREE.DirectionalLight(0xfff0d9, 3.1);
    const fill = new THREE.HemisphereLight(0xf5f4ed, 0x40434a, 2.1);
    const rim = new THREE.DirectionalLight(0x81b9dd, 1.4);
    key.position.set(-18, 32, 27);
    rim.position.set(4, 17, -24);
    scene.add(key, fill, rim);

    const environmentCanvas = document.createElement("canvas");
    environmentCanvas.width = 1024;
    environmentCanvas.height = 512;
    const context = environmentCanvas.getContext("2d");
    const gradient = context.createLinearGradient(0, 0, 0, 512);
    gradient.addColorStop(0, "#d9d6cf");
    gradient.addColorStop(.37, "#a7a6a2");
    gradient.addColorStop(.47, "#f0eee6");
    gradient.addColorStop(.56, "#d2d0c8");
    gradient.addColorStop(1, "#4a4b4d");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 1024, 512);
    context.fillStyle = "#ffffff";
    context.globalAlpha = .7;
    context.fillRect(0, 145, 1024, 9);
    context.globalAlpha = .35;
    context.fillRect(0, 186, 1024, 3);
    context.globalAlpha = .55;
    context.fillRect(0, 218, 1024, 20);
    const environment = new THREE.CanvasTexture(environmentCanvas);
    environment.mapping = THREE.EquirectangularReflectionMapping;
    environment.colorSpace = THREE.SRGBColorSpace;
    scene.environment = environment;

    let model;
    let modelLength = 40;
    let targetYaw = 0;
    let yaw = 0;
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const resize = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (model) {
        const center = model.userData.center;
        const range = Math.max(modelLength * 1.24, 30);
        camera.position.set(center.x - range * .12, model.userData.height * 1.4, center.z + range * .84);
        camera.lookAt(center.x, model.userData.height * .31, center.z);
      }
      renderer.render(scene, camera);
    };

    new ResizeObserver(resize).observe(canvas);
    window.addEventListener("seibu:theme", event => {
      const night = event.detail.night;
      scene.background = night ? charcoal : paper;
      key.intensity = night ? 1.6 : 3.1;
      fill.intensity = night ? 1.15 : 2.1;
      rim.intensity = night ? 2.3 : 1.4;
      renderer.render(scene, camera);
    });
    card?.addEventListener("pointermove", event => {
      const bounds = canvas.getBoundingClientRect();
      targetYaw = ((event.clientX - bounds.left) / bounds.width - .5) * .18;
    });
    card?.addEventListener("pointerleave", () => {
      targetYaw = 0;
    });

    loader.load(windowElement.dataset.homeModel, gltf => {
      model = gltf.scene;
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      modelLength = size.x;
      model.userData.center = center;
      model.userData.height = size.y;
      if (windowElement.dataset.clip === "half-second") {
        const clipAt = bounds.min.x + size.x * .76;
        const clip = new THREE.Plane(new THREE.Vector3(1, 0, 0), -clipAt);
        model.traverse(object => {
          if (!object.isMesh) return;
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) {
            material.clippingPlanes = [clip];
            material.clipShadows = true;
          }
        });
      }
      model.traverse(object => {
        if (!object.isMesh) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) material.envMapIntensity = .72;
      });
      windowElement.querySelector(".train-silhouette")?.remove();
      scene.add(model);
      resize();
      renderer.setAnimationLoop(() => {
        yaw = THREE.MathUtils.damp(yaw, targetYaw, 3, .016);
        model.rotation.y = yaw;
        renderer.render(scene, camera);
      });
    }, undefined, error => {
      console.error("The home model could not be loaded.", error);
      canvas.hidden = true;
    });
  };

  if (card?.dataset.trainId === "001") start();
  card?.addEventListener("pointerenter", start);
  card?.addEventListener("focus", start);
}

document.querySelectorAll("[data-home-model]").forEach(loadModel);
