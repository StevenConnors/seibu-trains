const manifest = globalThis.document?.getElementById("sim-assets");
const urls = manifest ? JSON.parse(manifest.textContent) : {};

export const hasAsset = path => path in urls;
export const assetUrl = path => urls[path] ?? path;
