import * as THREE from "three";

// Loads a model as an N-gauge consist. Cars are ordered from the front and each
// `object` has its origin at the car's centre on the rail head, pointing +x, in mm.
// Replace the placeholder boxes with the real optimised GLBs.
export async function loadConsist(ctx, model, { cars = 4 } = {}) {
  const length = 20000 / 150, width = 2800 / 150, height = 3900 / 150;
  const material = new THREE.MeshStandardMaterial({ color: { "001": 0xd8dde0, "2000": 0xf2c200, "101": 0xe0b15a }[model] ?? 0xc5cacc, roughness: .35 });
  const list = Array.from({ length: cars }, () => {
    const object = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(length - 3, height - 4, width), material);
    body.position.y = height / 2 + 2; body.castShadow = body.receiveShadow = true; object.add(body);
    // bogies: [{ object, x }] are posed on the rail separately; wheels spin by distance.
    return { object, length, bogieOffset: 13800 / 150 / 2, bogies: [] };
  });
  return {
    model, cars: list, length: list.reduce((sum, car) => sum + car.length, 0),
    setLights() {}, setDetail() {}, dispose() {},
  };
}
