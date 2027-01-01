import * as THREE from "three";
import { GROUND } from "../sites.js";

// Baseboard, ground cover, relief, roads, trees, people and road vehicles.
export async function createLandscape(ctx, network, site, footprints) {
  const { width, depth } = network.layout.board;
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(width, 20, depth), new THREE.MeshStandardMaterial({ color: 0x76845a, roughness: 1 }));
  base.position.y = GROUND - 10; base.receiveShadow = true; group.add(base);
  return { group, update() {} };
}
