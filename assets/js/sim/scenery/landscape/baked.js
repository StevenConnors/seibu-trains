import { assetUrl, hasAsset } from "../../assets.js";

// Ground textures drawn ahead of time by scripts/bake-sim-ground.py. Each WebP holds its
// channels side by side as opaque tiles, so no browser premultiplies or recolours them.
// `tiles` lists, per tile, the output channels (array index, channel) its red, green and blue fill.
// Every reader returns null when the file is missing, and the caller draws the texture itself.
export const SHEETS = {
  edges: [[[0, 0], [1, 0], [1, 2]]], // crisp, so stored without loss
  masks: [[[0, 1]], [[0, 2]], [[0, 3]], [[1, 1]], [[1, 3]]],
  layers: [[[0, 0], [0, 1], [0, 2]], [[0, 3]], [[1, 0]], [[1, 1]], [[1, 3]]],
  foliage: [[[0, 0], [0, 1], [0, 2]], [[0, 3]]],
};
const path = name => `/assets/sim/ground/${name}.webp`;

export const readMasks = async layoutId => {
  const data = [], [edges, masks] = await Promise.all(["edges", "masks"].map(kind => readSheet(`${kind}-${layoutId}`, SHEETS[kind], data)));
  return edges && masks;
};

export async function readSheet(name, tiles, out = []) {
  if (!hasAsset(path(name))) return null;
  try {
    const response = await fetch(assetUrl(path(name)));
    if (!response.ok) throw new Error(`${response.status} ${response.url}`);
    const sheet = await createImageBitmap(await response.blob(), { colorSpaceConversion: "none" });
    const width = sheet.width / tiles.length, { height } = sheet;
    const g = Object.assign(document.createElement("canvas"), { width, height }).getContext("2d", { willReadFrequently: true });
    for (const [n, channels] of tiles.entries()) {
      g.drawImage(sheet, -n * width, 0);
      const { data } = g.getImageData(0, 0, width, height);
      channels.forEach(([array, channel], from) => {
        const to = out[array] ??= new Uint8Array(data.length);
        for (let i = 0; i < data.length; i += 4) to[i + channel] = data[i + from];
      });
    }
    sheet.close();
    return { width, height, data: out };
  } catch (error) { console.warn(`Drawing ${name} here instead:`, error); return null; }
}
