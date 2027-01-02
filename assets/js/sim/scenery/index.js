import * as THREE from "three";
import { breathe } from "../pace.js";
import { createLandscape, loadTextures } from "./landscape/index.js";
import { createStructures, footprints } from "./structures/index.js";
import { SITES } from "./sites.js";

export { loadTextures };
export async function createScenery(ctx, network, textures = loadTextures(ctx.sim.layoutId)) {
  const site = SITES[ctx.sim.layoutId];
  const parts = [await createLandscape(ctx, network, site, footprints(network.layout), textures)]; await breathe();
  parts.push(await createStructures(ctx, network, site)); await breathe();
  const group = new THREE.Group();
  for (const part of parts) group.add(part.group);
  return {
    group,
    update(dt, state) { for (const part of parts) part.update(dt, state); },
    dispose() { for (const part of parts) part.dispose?.(); },
  };
}
