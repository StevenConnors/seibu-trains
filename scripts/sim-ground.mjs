// Fingerprint of everything that shapes the baked ground textures in assets/sim/ground.
// Run directly, it prints the fingerprint for scripts/bake-sim-ground.py.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sim = join(root, "assets/js/sim");
const landscape = ["ground.js", "plan.js", "plants.js", "textures.js"].map(file => join(sim, "scenery/landscape", file));
const entries = [...landscape, join(sim, "scenery/structures/town.js"), join(sim, "core/layouts.js"), join(sim, "core/network.js")];

export function groundFingerprint() {
  const files = new Set(), queue = [...entries];
  while (queue.length) {
    const file = queue.pop();
    if (files.has(file)) continue;
    files.add(file);
    for (const [, target] of readFileSync(file, "utf8").matchAll(/\bfrom\s*["'](\.[^"']+)["']/g)) queue.push(resolve(dirname(file), target));
  }
  const hash = createHash("sha256");
  for (const file of [...files].sort()) hash.update(relative(root, file)).update(readFileSync(file));
  return hash.digest("hex").slice(0, 16);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(groundFingerprint());
