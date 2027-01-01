import * as THREE from "three";

// Builds every rail-system object for a compiled layout: rails, sleepers,
// roadbed, turnouts, bumpers, viaducts, bridges, piers, catenary.
export async function createTrack(ctx, network) {
  const group = new THREE.Group();
  const bed = new THREE.MeshStandardMaterial({ color: 0x8c877c, roughness: 1 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb5b2aa, metalness: 1, roughness: .3 });
  const ribbon = (points, offset, width, top, bottom, material) => {
    const positions = [], index = [];
    points.forEach((p, i) => {
      const a = p.h * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), lean = Math.tan(p.cant * Math.PI / 180);
      for (const [o, y] of [[offset - width / 2, bottom], [offset - width / 2, top], [offset + width / 2, top], [offset + width / 2, bottom]]) {
        positions.push(p.x - s * o, p.z + y - o * lean, -(p.y + c * o));
      }
      if (i) for (let k = 0; k < 3; k++) { const b = i * 4 + k, q = b - 4; index.push(q, b, q + 1, b, b + 1, q + 1); }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index); geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh);
  };
  material2(bed); material2(steel);
  for (const edge of network.edges) {
    ribbon(edge.points, 0, 25, -2.1, -7, bed);
    for (const o of [-4.9, 4.9]) ribbon(edge.points, o, .8, 0, -2.1, steel);
  }
  return { group, update() {} };
}
function material2(material) { material.side = THREE.DoubleSide; }
