import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO, PropertyType } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, flatten, join, meshopt, prune, simplify, weld } from "@gltf-transform/functions";
import { MeshoptDecoder } from "../assets/vendor/three/examples/jsm/libs/meshopt_decoder.module.js";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = resolve(root, "public/models/001.glb");
const target = resolve(root, "public/models/001-hero.glb");
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.encoder": MeshoptEncoder,
  });
const document = await io.read(source);
const scene = document.getRoot().listScenes()[0];
const model = scene?.listChildren().find(node => node.getName() === "Laview");
if (!model) throw new Error("The source GLB does not contain the expected Laview node.");

const selected = new Set(["Car1", "Gangway1", "Car2"]);
const children = model.listChildren();
if (![...selected].every(name => children.some(node => node.getName() === name))) {
  throw new Error("The source GLB must contain Car1, Gangway1, and Car2.");
}
for (const child of children) {
  if (!selected.has(child.getName())) child.dispose();
}

await document.transform(
  prune(),
  weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: 0.25, error: 0.01 }),
  dedup({ propertyTypes: [PropertyType.MATERIAL] }),
  flatten(),
  join({ keepNamed: false }),
  meshopt({ encoder: MeshoptEncoder, level: "high" }),
);
mkdirSync(dirname(target), { recursive: true });
await io.write(target, document);
console.log(`Created ${target}`);
