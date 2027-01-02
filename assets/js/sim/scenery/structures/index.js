import * as THREE from "three";
import { GROUND } from "../sites.js";
import { breathe } from "../../pace.js";
import { buildPlaza, buildNorthPlaza } from "./plaza.js";
import { Kit, P, random } from "./kit.js";
import { createMaterials } from "./materials.js";
import { createAtlas } from "./signs.js";
import { buildPlatform, buildStation } from "./station.js";
import { planFootprints, planTown } from "./town.js";
export { INSPIRATION } from "./inspiration.js";

// Plan rectangles { x, y, w, d, h, height, kind, item }: centre, size along the
// rectangle's own axes, heading in degrees, height above ground. kind is
// "building", "platform", "plaza", "north-plaza" or "alley"; people may stand on all but the first. Synchronous and cached per layout.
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
  for (let i = 0; i < 30; i++) spots.push({ x: x + r.range(-194, 172), y: y + r.range(-125, -109), z: GROUND + 1, h: r.range(0, 360), on: "plaza" });
  return spots;
}

export async function createStructures(ctx, network, site) {
  const group = new THREE.Group(); group.name = "structures";
  const atlas = createAtlas(), materials = createMaterials(atlas), plan = planTown(network.layout), chunks = new Map();
  const chunk = id => { if (!chunks.has(id)) chunks.set(id, new Kit(atlas)); return chunks.get(id); };
  for (const [i, b] of plan.buildings.entries()) {
    await breathe();
    const s = b.h ? -1 : 1, k = chunk(`${b.row.split("-")[0]}-${b.x < (plan.station ? -200 : 0) ? "w" : "e"}`);
    k.push(b.x, GROUND + 1, -(b.y - s * b.d / 2), b.h); b.model.build(k, random(7001 + i * 131)); k.pop();
  }
  if (plan.station) {
    const { center: c, length } = plan.station, k = chunk("station");
    k.push(c.x, 0, -c.y, c.h); buildPlatform(k, length); buildStation(k); k.pop();
    buildPlaza(k, plan.paving[0]); buildNorthPlaza(k, plan.paving[1]);
  }
  const lanes = chunk("front-w");
  for (const p of plan.paving) if (p.kind === "alley") lanes.box(p.x - p.w / 2, GROUND, -p.y - p.d / 2, p.w, .7, p.d, { color: 0x6b6c6b, pattern: P.asphalt, rough: .95, grime: .7, top: { glow: .06 } });
  let triangles = 0;
  for (const [id, k] of chunks) { await breathe(); for (const mesh of k.meshes(materials, id)) { triangles += mesh.geometry.index.count / 3; group.add(mesh); } }
  const coarse = new THREE.BufferGeometry(); coarse.setAttribute("position", new THREE.Float32BufferAttribute([...chunks.values()].flatMap(k => k.shadow), 3));
  const caster = new THREE.Mesh(coarse, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); caster.name = "structures-shadow"; caster.castShadow = true; caster.matrixAutoUpdate = false; group.add(caster);
  chunks.clear();
  group.userData.stats = { shadowTriangles: coarse.attributes.position.count / 3, meshes: group.children.length, triangles, atlas: atlas.used };
  return {
    group,
    update(dt, state) { materials.update(state.hour ?? 14, ctx.scene.environment); },
    dispose() { for (const mesh of group.children) mesh.geometry.dispose(); caster.material.dispose(); materials.dispose(); },
  };
}
