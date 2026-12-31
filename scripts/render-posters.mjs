import { mkdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const output = join(root, "public/posters");
const chrome = "/opt/.devin/chrome/chrome/linux-156.0.8078.47/chrome-linux64/chrome";
const trains = JSON.parse(readFileSync(join(root, "content/trains.json"), "utf8"));
mkdirSync(output, { recursive: true });

for (const entry of trains.home) {
  const filename = entry.hero.replace(/-hero\.glb$/, "");
  const url = `http://127.0.0.1:5173/poster-render.html?model=${encodeURIComponent(`/models/${entry.hero}`)}`;
  const result = spawnSync(chrome, [
    "--headless=new",
    `--user-data-dir=/tmp/hc-seibu-poster-${filename}`,
    "--no-sandbox",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
    "--window-size=1200,800",
    "--virtual-time-budget=40000",
    `--screenshot=${join(output, `${filename}.png`)}`,
    url,
  ], { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Poster render failed for ${filename}: ${result.status}`);
}
