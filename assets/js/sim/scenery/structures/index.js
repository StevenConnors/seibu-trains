import * as THREE from "three";

// Footprints { x, y, w, d, h } (plan centre, size along x/y, heading) so the
// landscape can keep trees, people and vehicles clear. Must be synchronous.
export function footprints(layout) { return []; }

// Kato station, platforms and buildings, viaduct-side structures and depot.
export async function createStructures(ctx, network, site) { return { group: new THREE.Group(), update() {} }; }
