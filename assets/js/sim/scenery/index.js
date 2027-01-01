import * as THREE from "three";
import { createLandscape } from "./landscape/index.js";
import { createStructures, footprints } from "./structures/index.js";
import { SITES } from "./sites.js";

export async function createScenery(ctx, network) {
  const site = SITES[ctx.sim.layoutId];
  const parts = await Promise.all([
    createLandscape(ctx, network, site, footprints(network.layout)),
    createStructures(ctx, network, site),
  ]);
  const group = new THREE.Group();
  for (const part of parts) group.add(part.group);
  return {
    group,
    update(dt, state) { for (const part of parts) part.update(dt, state); },
    dispose() { for (const part of parts) part.dispose?.(); },
  };
}
