import * as THREE from "three";
import { GROUND } from "../sites.js";
import { breathe } from "../../pace.js";
import { readMasks } from "./baked.js";
import { createGround } from "./ground.js";
import { planLandscape } from "./plan.js";
import { createPlants, plantTrees } from "./plants.js";
import { createProps } from "./props.js";
import { foliageAtlas, groundLayers } from "./textures.js";
import { createTraffic } from "./traffic.js";
import { random } from "./util.js";

// Ground and foliage textures are the same on every map, so they outlive map changes.
let shared = null;
function sharedTextures() {
  shared ??= Promise.all([groundLayers(), foliageAtlas()]).then(([layers, atlas]) => ({ layers, atlas }));
  shared.catch(() => { shared = null; });
  return shared;
}

// Starts the downloads early; pass the result to createLandscape.
export const loadTextures = layoutId => Promise.all([readMasks(layoutId), sharedTextures()]);

// Where everything goes, before any geometry is made.
export function planScene(network, site, layoutId, footprints) {
  const plan = planLandscape(network, site, layoutId, footprints);
  const crossings = site.roads.filter(road => road.levelCrossing).map(road => crossingAt(network, road));
  plan.crossings = crossings; plan.ramps = crossings.flatMap(c => c.ramps);
  return { plan, planting: plantTrees(plan, random(2024)) };
}

// Baseboard, ground cover, relief, roads, trees, people and road vehicles.
export async function createLandscape(ctx, network, site, footprints, textures) {
  const { plan, planting } = planScene(network, site, ctx.sim.layoutId, footprints); await breathe();
  const [masks, { layers, atlas }] = await textures;
  const ground = await createGround(plan, layers, planting.trees, masks); await breathe();
  const plants = await createPlants(plan, atlas, planting, random(7)); await breathe();
  const props = await createProps(ctx, plan, network, planting); await breathe();
  const traffic = createTraffic(ctx, plan, network, props);
  const group = new THREE.Group(); group.name = "landscape"; group.userData = { plan, vehicles: traffic.vehicles };
  group.add(ground.group, plants.group, props.group, traffic.group);
  return {
    group, plan, counts: plants.counts,
    update(dt, state) { plants.update(ctx.camera); traffic.update(dt, state); props.update(dt, state); },
    dispose() { for (const part of [ground, plants, props, traffic]) part.dispose(); },
  };
}

// Finds the rails across a north-south road and the ramps that climb to them.
function crossingAt(network, road) {
  const [x, y] = road.levelCrossing, half = road.width / 2 - 3, edge = road.width / 2 - .4, rails = [];
  for (const edge of network.edges) for (let i = 1; i < edge.points.length; i++) {
    const a = edge.points[i - 1], b = edge.points[i]; if (a.z > 12 || (a.x - x) * (b.x - x) > 0 || a.x === b.x) continue;
    const at = a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x); if (Math.abs(at - y) < 60 && !rails.some(r => Math.abs(r - at) < 2)) rails.push(at);
  }
  rails.sort((a, b) => a - b);
  const south = rails[0], north = rails.at(-1), deck = -.75, run = 84;
  const ease = t => t < .12 ? t * t / .2112 : t > .88 ? 1 - (1 - t) ** 2 / .2112 : (t - .06) / .88; // an even gradient with short vertical curves
  const climb = (from, side) => Array.from({ length: 22 }, (_, i) => i / 21).map(t => [from + side * run * t, deck + (GROUND + .05 - deck) * ease(t)]);
  const ramps = [{ x, half: edge, profile: climb(south - 6.1, -1).reverse() }, { x, half: edge, profile: climb(north + 6.1, 1) }];
  for (let i = 1; i < rails.length; i++) ramps.push({ x, half: edge, profile: [[rails[i - 1] + 6.1, deck], [rails[i] - 6.1, deck]] });
  const height = py => { const d = Math.max(south - 6.1 - py, py - north - 6.1, 0), t = Math.min(1, d / run); return deck + (GROUND - deck) * ease(t); };
  return { x, y, half, rails, south, north, ramps, height, deck, run };
}
