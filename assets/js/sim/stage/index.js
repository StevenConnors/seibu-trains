import * as THREE from "three";

// Renderer settings, lights, the room, post-processing and cameras.
export async function createStage(ctx) {
  const { scene, renderer, camera } = ctx;
  scene.background = new THREE.Color(0xcfd6d8);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
  sun.position.set(-1400, 2200, 1300); sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -1700, right: 1700, top: 1300, bottom: -1300, near: 100, far: 6000 });
  sun.shadow.normalBias = 1;
  scene.add(sun, new THREE.HemisphereLight(0xe6f1ff, 0x77705f, 1.3));
  camera.position.set(-900, 900, 1700); camera.lookAt(0, 0, 0);
  return {
    timeOfDay: 14,
    setTimeOfDay(hour) { this.timeOfDay = hour; },
    setCamera() {}, // ("orbit" | "trackside" | "cab" | "follow" | "drone" | "table", options)
    update() {}, render() { renderer.render(scene, camera); }, resize() {},
  };
}
