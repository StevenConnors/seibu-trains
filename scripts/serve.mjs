import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const dist = resolve(fileURLToPath(new URL("../dist", import.meta.url)));
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".glb": "model/gltf-binary", ".svg": "image/svg+xml" };
const port = Number(process.env.PORT ?? 4173);
createServer(async (request, response) => {
  let path = join(dist, normalize(decodeURIComponent(new URL(request.url, "http://x").pathname)));
  try {
    if (!path.startsWith(dist)) throw new Error("outside dist");
    if ((await stat(path)).isDirectory()) path = join(path, "index.html");
    const body = await readFile(path);
    response.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream", "cache-control": "no-store" });
    response.end(body);
  } catch { response.writeHead(404).end("Not found"); }
}).listen(port, () => console.log(`http://localhost:${port}/simulator/`));
