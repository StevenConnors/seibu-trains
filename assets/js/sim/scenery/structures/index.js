import * as THREE from "three";
import { GROUND } from "../sites.js";
import { buildPlaza, buildNorthPlaza } from "./plaza.js";
import { Kit, random } from "./kit.js";
import { createMaterials } from "./materials.js";
import { createAtlas } from "./signs.js";
import { buildPlatform, buildStation } from "./station.js";
import { planFootprints, planTown } from "./town.js";
export { INSPIRATION } from "./inspiration.js";

// Plan rectangles { x, y, w, d, h, height, kind, item }: centre, size along the
// rectangle's own axes, heading in degrees, height above ground. kind is
// "building", "platform", "plaza" or "north-plaza"; people may stand on the last
// three. Synchronous and cached per layout.
export const footprints = layout => planFootprints(layout);

// Kato items represented, with how many of each the scene contains.
export function itemsUsed(layout) {
  const used = {};
  for (const { item } of planTown(layout).buildings) if (item) used[item] = (used[item] ?? 0) + 1;
  if (layout.stations.length) { used["23-170"] = 1; used["23-122"] = 1; }
  return used;
}

// Places to stand, in plan coordinates with the surface height (mm), for figures.
export function standing(layout) {
  const station = layout.stations[0]; if (!station) return [];
  const r = random(24204), spots = [], { x, y } = station.center;
  for (let i = 0; i < 60; i++) { const px = r.range(-330, 330); if (px > -150 && px < 120) continue; spots.push({ x: x + px, y: y + r.pick([-1, 1]) * r.range(9.5, 12.5), z: 7.3, h: r.range(0, 360), on: "platform" }); }
  for (let i = 0; i < 30; i++) spots.push({ x: r.range(-318, 48), y: r.range(-506, -490), z: GROUND + 1, h: r.range(0, 360), on: "plaza" });
  return spots;
}

export async function createStructures(ctx, network, site) {
  const group = new THREE.Group(); group.name = "structures";
  const atlas = createAtlas(), materials = createMaterials(atlas), plan = planTown(network.layout), chunks = new Map();
  const chunk = id => { if (!chunks.has(id)) chunks.set(id, new Kit(atlas)); return chunks.get(id); };
  plan.buildings.forEach((b, i) => {
    const s = b.h ? -1 : 1, k = chunk(`${b.row.split("-")[0]}-${b.x < (plan.station ? -200 : 0) ? "w" : "e"}`);
    k.push(b.x, GROUND + 1, -(b.y - s * b.d / 2), b.h); b.model.build(k, random(7001 + i * 131)); k.pop();
  });
  if (plan.station) {
    const { center: c, length } = plan.station, k = chunk("station");
    k.push(c.x, 0, -c.y, c.h); buildPlatform(k, length); buildStation(k); k.pop();
    buildPlaza(k, plan.paving[0]); buildNorthPlaza(k, plan.paving[1]);
  }
  let triangles = 0;
  for (const [id, k] of chunks) for (const mesh of k.meshes(materials, id)) { triangles += mesh.geometry.index.count / 3; group.add(mesh); }
  group.userData.stats = { meshes: group.children.length, triangles, atlas: atlas.used };
  return {
    group,
    update(dt, state) { materials.update(state.hour ?? 14, ctx.scene.environment); },
    dispose() { for (const mesh of group.children) mesh.geometry.dispose(); materials.dispose(); },
  };
}
