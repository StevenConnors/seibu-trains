// Builds public/models/sim/<id>.glb: N-gauge consists from the full-size models.
//   node scripts/create-sim-trains.mjs [id ...]
//
// Every car is oriented with its front at +x and stored in units of 1/200 mm at 1:150.
// All materials collapse into one vertex-painted surface plus one atlas:
//   COLOR_0  sqrt(linear colour), alpha = glass opacity
//   _FX      metalness, roughness, kind (see KIND), strength or axle side
// Scene extras hold the formation; assets/js/sim/trains/index.js assembles it.
import { mkdirSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP, KHRMeshQuantization } from "@gltf-transform/extensions";
import { reorder } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const IDS = ["001", "10000", "10000-classic", "101", "2000", "4000", "4000-52seki", "6000", "7000", "8000", "9000", "20000", "30000", "40000"];
const UNIT = 1000 / 150 * 200; // metres to stored units
const GAP = .75; // metres between car bodies: 5 mm, so R282 mm corners clear
const SHIFT = 4.5 / 1000 * 150 - .5335; // moves wheels from 1067 mm to 9 mm gauge
export const KIND = { plain: 0, head: 1, tail: 2, interior: 3, cove: 4, sign: 5, wheel: 6, window: 7, under: 8, both: 9 };
const LAMP = /^(head|headOff|dormantHead|inactiveHead|inactive|bulb|marker|tail|tailOff|tailLens|tailDiode|backlight|rubylens|lens|lamp|markerGlass)$/;
const FOLDED = { 7000: -1, 30000: -1, 40000: -1 };
const PAINTED = /apron|skirt|silver|nose|white|pearl|paint|shell|brushed|stainless|cabMask|wrap/i; // skirts stay clean, running gear gets dusty
const SIGN = /^(destination|display|sideSign|information)$/;
// Errors in metres at full size. Near is for a lens a few centimetres away.
const LEVELS = {
  near: { exterior: .005, rooftop: .004, interior: .03, under: .01, bogie: .006, wheel: .0018, budget: 24000, bogieBudget: 4800 },
  mid: { exterior: .016, rooftop: .01, interior: .09, under: .035, bogie: .02, wheel: .008, budget: 8500, bogieBudget: 1100 },
  far: { exterior: .04, rooftop: .022, interior: Infinity, under: .08, bogie: .07, wheel: .03, budget: 2600, bogieBudget: 300 },
};

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });

const empty = () => ({ position: [], normal: [], uv: [], color: [], fx: [], index: [] });
const linear = value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
const bounds = soup => {
  const box = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
  for (let i = 0; i < soup.position.length; i++) { const k = i % 3; box.min[k] = Math.min(box.min[k], soup.position[i]); box.max[k] = Math.max(box.max[k], soup.position[i]); }
  return box;
};
const middle = (box, axis) => (box.min[axis] + box.max[axis]) / 2;
const join = (soups, move = [0, 0, 0]) => {
  const out = empty();
  for (const soup of soups) {
    const base = out.position.length / 3;
    for (let i = 0; i < soup.position.length; i++) out.position.push(soup.position[i] + move[i % 3]);
    for (const key of ["normal", "uv", "color", "fx"]) for (const value of soup[key]) out[key].push(value);
    for (const value of soup.index) out.index.push(value + base);
  }
  return out;
};

// Pulls a primitive into train space as plain arrays.
function readPrimitive(node, primitive, turn) {
  const m = node.getWorldMatrix(), soup = empty(), v = [0, 0, 0], n = [0, 0, 0], c = [1, 1, 1, 1], t = [0, 0];
  const position = primitive.getAttribute("POSITION"), normal = primitive.getAttribute("NORMAL"), color = primitive.getAttribute("COLOR_0"), uv = primitive.getAttribute("TEXCOORD_0");
  const factor = primitive.getMaterial().getBaseColorFactor();
  for (let i = 0; i < position.getCount(); i++) {
    position.getElement(i, v); normal?.getElement(i, n); color?.getElement(i, c); uv?.getElement(i, t);
    soup.position.push(turn * (m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12]), m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], turn * (m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]));
    const nx = turn * (m[0] * n[0] + m[4] * n[1] + m[8] * n[2]), ny = m[1] * n[0] + m[5] * n[1] + m[9] * n[2], nz = turn * (m[2] * n[0] + m[6] * n[1] + m[10] * n[2]);
    const size = Math.hypot(nx, ny, nz) || 1;
    soup.normal.push(nx / size, ny / size, nz / size);
    soup.color.push(factor[0] * c[0], factor[1] * c[1], factor[2] * c[2], factor[3]);
    soup.uv.push(t[0], t[1]);
  }
  const index = primitive.getIndices();
  for (let i = 0; i < (index ? index.getCount() : position.getCount()); i++) soup.index.push(index ? index.getScalar(i) : i);
  return soup;
}

// Splits a soup into connected pieces, so lamps, wheels and seats can be told apart.
function components(soup) {
  const count = soup.position.length / 3, parent = Int32Array.from({ length: count }, (_, i) => i), seen = new Map();
  const find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  for (let i = 0; i < count; i++) {
    const key = `${Math.round(soup.position[i * 3] * 5000)},${Math.round(soup.position[i * 3 + 1] * 5000)},${Math.round(soup.position[i * 3 + 2] * 5000)}`;
    if (seen.has(key)) parent[i] = seen.get(key); else seen.set(key, i);
  }
  for (let i = 0; i < soup.index.length; i += 3) { const a = find(soup.index[i]); parent[find(soup.index[i + 1])] = a; parent[find(soup.index[i + 2])] = a; }
  const groups = new Map();
  for (let i = 0; i < soup.index.length; i += 3) { const key = find(soup.index[i]); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(soup.index[i], soup.index[i + 1], soup.index[i + 2]); }
  return [...groups.values()].map(list => {
    const part = empty(), map = new Map();
    for (const source of list) {
      if (!map.has(source)) {
        map.set(source, map.size);
        part.position.push(...soup.position.slice(source * 3, source * 3 + 3)); part.normal.push(...soup.normal.slice(source * 3, source * 3 + 3));
        part.uv.push(soup.uv[source * 2], soup.uv[source * 2 + 1]); part.color.push(...soup.color.slice(source * 4, source * 4 + 4));
      }
      part.index.push(map.get(source));
    }
    part.box = bounds(part);
    return part;
  });
}

const paint = (soup, material, kind, strength = 0) => {
  const metal = material.getMetallicFactor(), rough = material.getRoughnessFactor();
  for (let i = 0; i < soup.position.length / 3; i++) soup.fx.push(metal, rough, kind / 255, strength);
};

// Atlas: whole textures on shelves; repeating ones become their average colour.
async function buildAtlas(textures) {
  const tiles = [];
  for (const texture of textures) {
    const image = sharp(texture.getImage()).ensureAlpha(), meta = await image.metadata();
    const scale = Math.min(1, 2040 / Math.max(meta.width, meta.height));
    const width = Math.max(1, Math.round(meta.width * scale)), height = Math.max(1, Math.round(meta.height * scale));
    const { data } = await image.resize(width, height, { fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
    // Bleed the nearest artwork colour into transparent texels so mipmaps keep clean edges.
    const solid = new Uint8Array(width * height), queue = [];
    for (let i = 0; i < width * height; i++) if (data[i * 4 + 3] > 24) { solid[i] = 1; queue.push(i); }
    for (let head = 0; head < queue.length; head++) {
      const i = queue[head], x = i % width;
      for (const j of [x ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) if (j >= 0 && j < width * height && !solid[j]) { solid[j] = 1; data[j * 4] = data[i * 4]; data[j * 4 + 1] = data[i * 4 + 1]; data[j * 4 + 2] = data[i * 4 + 2]; queue.push(j); }
    }
    const mean = [0, 0, 0]; let weight = 0;
    for (let i = 0; i < data.length; i += 4) { const a = data[i + 3] / 255; weight += a; for (let k = 0; k < 3; k++) mean[k] += linear(data[i + k] / 255) * a; }
    tiles.push({ texture, data, width, height, mean: mean.map(value => value / (weight || 1)) });
  }
  const pad = 8, place = width => {
    let x = 24, y = 0, shelf = 24;
    for (const tile of tiles) {
      if (x + tile.width + pad * 2 > width) { x = 0; y += shelf; shelf = 0; }
      tile.x = x + pad; tile.y = y + pad; x += tile.width + pad * 2; shelf = Math.max(shelf, tile.height + pad * 2);
    }
    return y + shelf;
  };
  tiles.sort((a, b) => b.height - a.height);
  let width = tiles.some(tile => tile.width > 1000) ? 2048 : 1024, height = place(width);
  while (height > width && width < 4096) { width *= 2; height = place(width); }
  height = Math.ceil(height / 256) * 256;
  const pixels = Buffer.alloc(width * height * 4, 255);
  for (const tile of tiles) for (let y = -pad; y < tile.height + pad; y++) for (let x = -pad; x < tile.width + pad; x++) {
    const sx = Math.min(Math.max(x, 0), tile.width - 1), sy = Math.min(Math.max(y, 0), tile.height - 1);
    tile.data.copy(pixels, ((tile.y + y) * width + tile.x + x) * 4, (sy * tile.width + sx) * 4, (sy * tile.width + sx) * 4 + 4);
  }
  return {
    width, height, white: [12 / width, 12 / height], tiles: new Map(tiles.map(tile => [tile.texture, tile])),
    image: await sharp(pixels, { raw: { width, height, channels: 4 } }).webp({ quality: 90, alphaQuality: 90, smartSubsample: true }).toBuffer(),
  };
}

function simplify(soup, error, prune = true) {
  if (!Number.isFinite(error) || !soup.index.length) return empty();
  // Weld first: identical vertices only, so colour and texture seams stay.
  const seen = new Map(), map = [], welded = empty();
  for (let i = 0; i < soup.position.length / 3; i++) {
    const key = [...soup.position.slice(i * 3, i * 3 + 3).map(value => Math.round(value * 4000)), ...soup.normal.slice(i * 3, i * 3 + 3).map(value => Math.round(value * 16)), ...soup.uv.slice(i * 2, i * 2 + 2).map(value => Math.round(value * 8192)), ...soup.color.slice(i * 4, i * 4 + 4).map(value => Math.round(value * 64)), ...soup.fx.slice(i * 4, i * 4 + 4).map(value => Math.round(value * 255))].join();
    if (!seen.has(key)) {
      seen.set(key, seen.size);
      for (const [name, size] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 4], ["fx", 4]]) for (let k = 0; k < size; k++) welded[name].push(soup[name][i * size + k]);
    }
    map.push(seen.get(key));
  }
  const index = Uint32Array.from(soup.index, value => map[value]);
  const count = welded.position.length / 3, attributes = new Float32Array(count * 5);
  for (let i = 0; i < count; i++) { for (let k = 0; k < 3; k++) attributes[i * 5 + k] = welded.normal[i * 3 + k]; attributes[i * 5 + 3] = welded.uv[i * 2]; attributes[i * 5 + 4] = welded.uv[i * 2 + 1]; }
  const weight = Math.min(.5, error * 12);
  const [result] = MeshoptSimplifier.simplifyWithAttributes(index, Float32Array.from(welded.position), 3, attributes, 5, [weight * .35, weight * .35, weight * .35, 1, 1], null, 0, error, prune ? ["ErrorAbsolute", "Prune"] : ["ErrorAbsolute"]);
  welded.index = Array.from(result);
  return compact(welded);
}
function compact(soup) {
  const map = new Map(), out = empty();
  for (const source of soup.index) {
    if (!map.has(source)) { map.set(source, map.size); for (const [name, size] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 4], ["fx", 4]]) for (let k = 0; k < size; k++) out[name].push(soup[name][source * size + k]); }
    out.index.push(map.get(source));
  }
  return out;
}
// Loosens the error until the parts fit the budget.
function reduce(parts, errors, budget) {
  for (let scale = 1; ; scale *= 1.4) {
    const made = parts.map(({ soup, zone }) => simplify(soup, errors[zone] * (zone === "wheel" ? 1 : scale), zone !== "rooftop"));
    if (made.reduce((sum, soup) => sum + soup.index.length / 3, 0) <= budget || scale > 12) return join(made);
  }
}

async function convert(id) {
  const source = await io.read(resolve(root, `public/models/${id}.glb`));
  const model = source.getRoot().listScenes()[0].listChildren()[0];
  const nodes = model.listChildren();
  const first = nodes.find(node => node.getName() === "Car1");
  const turn = first.listChildren().length && boundsOf(first).max <= .01 ? 1 : -1; // 40000 already faces +x
  const used = new Set();
  const cars = nodes.filter(node => /^Car\d+$/.test(node.getName())).map(node => ({ number: Number(node.getName().slice(3)), name: node.getName(), parts: [], gangway: [] }));
  let headColor = null;

  const read = (node, car, inGangway) => {
    if (id in FOLDED && node.getName() === "Pantograph") { raise(node, car); return; }
    const gangway = inGangway || /^(Gangway|Bellows)/.test(node.getName());
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      const material = primitive.getMaterial(), name = material.getName(), texture = material.getBaseColorTexture();
      const soup = readPrimitive(node, primitive, turn);
      if (texture) {
        let low = [1e9, 1e9], high = [-1e9, -1e9];
        for (let i = 0; i < soup.uv.length; i++) { low[i % 2] = Math.min(low[i % 2], soup.uv[i]); high[i % 2] = Math.max(high[i % 2], soup.uv[i]); }
        soup.tiled = low[0] < -.02 || low[1] < -.02 || high[0] > 1.02 || high[1] > 1.02;
        if (!soup.tiled) used.add(texture);
      }
      if (name === "head" && Math.max(...material.getEmissiveFactor()) > .2) headColor = material.getEmissiveFactor();
      (gangway ? car.gangway : car.parts).push({ name, material, texture, soup });
    }
    for (const child of node.listChildren()) read(child, car, gangway);
  };
  // Sets modelled with pantographs down borrow the 9000's raised single arm, seated on the same insulators.
  const donor = id in FOLDED ? (await io.read(resolve(root, "public/models/9000.glb"))).getRoot().listNodes().find(node => node.getName() === "PT7116-B") : null;
  const raise = (node, car) => {
    const read = (from, turned) => from.getMesh().listPrimitives().map(primitive => ({ name: primitive.getMaterial().getName(), material: primitive.getMaterial(), texture: null, soup: readPrimitive(from, primitive, turned) }));
    const old = node ? bounds(join(read(node, turn).map(({ soup }) => soup))) : bounds(join(car.folded.map(({ soup }) => soup))), made = read(donor, FOLDED[id]), box = bounds(join(made.map(({ soup }) => soup)));
    const move = [middle(old, 0) - middle(box, 0), old.min[1] - box.min[1], 0];
    for (const part of made) part.soup = { ...join([part.soup], move), tiled: false };
    car.parts.push(...made);
  };
  for (const car of cars) read(nodes.find(node => node.getName() === car.name), car, false);
  for (const node of nodes) if (/^Gangway\d+$/.test(node.getName())) read(node, cars.find(car => car.number === Number(node.getName().slice(7))), true);

  const tiledTextures = new Set();
  for (const car of cars) for (const part of [...car.parts, ...car.gangway]) if (part.texture && part.soup.tiled) tiledTextures.add(part.texture);
  const atlas = await buildAtlas(used), averages = await buildAtlas(tiledTextures);
  for (const car of cars) for (const part of [...car.parts, ...car.gangway]) {
    const { soup, texture } = part, tile = atlas.tiles.get(texture);
    for (let i = 0; i < soup.uv.length; i += 2) {
      if (!texture || soup.tiled) { soup.uv[i] = atlas.white[0]; soup.uv[i + 1] = atlas.white[1]; continue; }
      const u = Math.min(Math.max(soup.uv[i], 0), 1), v = Math.min(Math.max(soup.uv[i + 1], 0), 1);
      soup.uv[i] = (tile.x + .5 + u * (tile.width - 1)) / atlas.width; soup.uv[i + 1] = (tile.y + .5 + v * (tile.height - 1)) / atlas.height;
    }
    if (texture && soup.tiled) { const mean = averages.tiles.get(texture).mean; for (let i = 0; i < soup.color.length; i++) if (i % 4 < 3) soup.color[i] *= mean[i % 4]; }
  }

  cars.sort((a, b) => a.number - b.number);
  if (id === "7000") for (const car of cars.slice(1, -1)) { // here the lowered pantograph is part of the shell
    const base = -20 * (car.number - 1);
    car.folded = [];
    for (const part of car.parts) {
      const kept = [];
      for (const soup of components(part.soup)) {
        const x = base - middle(soup.box, 0);
        if (x > 16.2 && x < 19.4 && soup.box.min[1] > 3.72 && soup.box.max[0] - soup.box.min[0] < 3) car.folded.push({ soup }); else kept.push(soup);
      }
      part.soup = join(kept);
    }
    car.parts = car.parts.filter(part => part.soup.index.length);
    raise(null, car);
    const white = car.parts.filter(part => !part.texture);
    for (const { soup } of white.slice(-5)) for (let i = 0; i < soup.uv.length; i++) soup.uv[i] = atlas.white[i % 2];
  }
  // Axles come from the tread pieces; they locate bogies even where the source has one mesh.
  for (const car of cars) {
    car.pieces = car.parts.flatMap(part => components(part.soup).map(soup => ({ ...part, soup })));
    const xs = [];
    for (const piece of car.pieces) if (piece.name === "tread" && piece.soup.box.min[1] < .1) { const x = middle(piece.soup.box, 0); if (!xs.some(value => Math.abs(value - x) < .3)) xs.push(x); }
    xs.sort((a, b) => b - a);
    if (xs.length !== 4) throw new Error(`${id} ${car.name}: found ${xs.length} axles`);
    car.axles = xs; car.centres = [(xs[0] + xs[1]) / 2, (xs[2] + xs[3]) / 2];
  }
  const report = { near: 0, mid: 0, far: 0, bogie: 0 }, out = { bodies: [], decals: [], glass: [], bogies: [], gangways: [], cars: [] };
  cars.forEach((car, i) => {
    const before = cars[i - 1], after = cars[i + 1];
    car.frontJoint = before && (before.centres[1] + car.centres[0]) / 2;
    car.rearJoint = after && (car.centres[1] + after.centres[0]) / 2;
    const embedded = after && !car.gangway.length;
    car.groups = { body: [], decal: [], glass: [], bogie: [[], []] };
    for (const piece of car.pieces) {
      const { box } = piece.soup, x = middle(box, 0), length = box.max[0] - box.min[0];
      const bogie = car.centres.findIndex(centre => Math.abs(x - centre) < 1.75 && box.max[1] < 1.03 && box.max[0] < centre + 1.95 && box.min[0] > centre - 1.95);
      if (bogie >= 0 && piece.material.getAlphaMode() === "OPAQUE") { car.groups.bogie[bogie].push(piece); continue; }
      const joint = [car.frontJoint, car.rearJoint].find(value => value !== undefined && Math.abs(x - value) < .36 && length < .9);
      if (embedded && joint === car.rearJoint && joint !== undefined) { car.gangway.push(piece); continue; }
      const mode = piece.material.getAlphaMode();
      car.groups[mode === "BLEND" ? "glass" : mode === "MASK" ? "decal" : "body"].push(piece);
    }
    // Joints are measured on the full-width sides, cab noses on anything broad.
    const boxes = car.groups.body.map(({ soup }) => soup.box), long = boxes.filter(box => box.max[0] - box.min[0] > 1.5), wide = Math.max(...long.map(box => box.max[2]));
    const sides = long.filter(box => box.max[2] > wide - .07), nose = boxes.filter(box => box.max[2] - box.min[2] > .8);
    car.low = Math.min(...(after ? sides : nose).map(box => box.min[0])); car.high = Math.max(...(before ? sides : nose).map(box => box.max[0]));
  });
  // The source lights one end white and the other red. Both lamp sets, seen from
  // the cab, say which lenses at either end can show which colour.
  const cabEnds = [{ car: cars[0], x: cars[0].high, sign: 1 }, { car: cars.at(-1), x: cars.at(-1).low, sign: -1 }];
  const seen = { head: [], tail: [] };
  const fromCab = (box, end) => ({ depth: (end.x - middle(box, 0)) * end.sign, y: middle(box, 1), z: middle(box, 2) * end.sign, size: Math.max(box.max[1] - box.min[1], box.max[2] - box.min[2]) });
  const isLit = piece => Math.max(...piece.material.getEmissiveFactor()) > .2;
  for (const end of cabEnds) for (const mode of ["head", "tail"]) {
    const named = end.car.groups.body.filter(piece => (mode === "head" ? /^head$/ : /^(tail|backlight)$/).test(piece.name));
    const lit = named.filter(isLit), other = cabEnds.some(item => item.car.groups.body.some(piece => (mode === "head" ? /^head$/ : /^(tail|backlight)$/).test(piece.name) && isLit(piece)));
    for (const piece of lit.length ? lit : other ? [] : named) { const at = fromCab(piece.soup.box, end); if (at.depth > -.2 && at.depth < 2.5) seen[mode].push(at); }
  }
  const matches = (at, mode) => seen[mode].some(point => Math.hypot(point.y - at.y, Math.abs(point.z) - Math.abs(at.z)) < Math.max(.05, point.size * .45) && Math.abs(point.depth - at.depth) < .35);
  const lampsAt = end => ["head", "tail"].flatMap(mode => {
    const spots = [];
    for (const point of seen[mode].flatMap(item => [item, { ...item, z: -item.z }])) {
      const close = spots.find(spot => Math.hypot(spot.y - point.y, spot.z - point.z) < .22);
      if (!close) spots.push({ ...point }); else { close.depth = Math.min(close.depth, point.depth); close.size = Math.max(close.size, Math.min(.3, Math.hypot(close.y - point.y, close.z - point.z) + point.size)); }
    }
    return spots.map(spot => ({ kind: KIND[mode], x: end.x - spot.depth * end.sign, y: spot.y, z: spot.z * end.sign, size: spot.size }));
  });
  const ids = { bodies: new Map(), decals: new Map(), glass: new Map(), bogies: new Map(), gangways: new Map() };
  const store = (type, signature, make) => {
    if (!ids[type].has(signature)) { ids[type].set(signature, out[type].length); out[type].push(make()); }
    return ids[type].get(signature);
  };
  const signature = (pieces, origin) => { // order-free, to the centimetre
    const sums = new Map();
    for (const { name, soup } of pieces) { const key = `${name}/${soup.index.length}`; sums.set(key, (sums.get(key) ?? 0) + Math.round((soup.box.min[0] - origin) * 10) + Math.round(soup.box.max[2] * 10) * 3 + Math.round(soup.uv[0] * 512) * 7); }
    return [...sums].sort().join("|");
  };
  cars.forEach((car, i) => {
    const before = cars[i - 1], after = cars[i + 1];
    const front = before ? car.high + GAP / 2 : car.high, rear = after ? car.low - GAP / 2 : car.low;
    const origin = (front + rear) / 2, half = Math.max(...car.groups.body.map(({ soup }) => soup.box.max[2]));
    car.origin = origin;
    const cabs = [!before && car.high, !after && car.low].filter(value => value !== false);
    const lamps = cabEnds.filter(end => end.car === car).flatMap(lampsAt).map(lamp => ({ ...lamp, x: lamp.x - origin }));
    for (const piece of [...car.groups.body, ...car.groups.glass]) {
      const { box } = piece.soup, name = piece.name, x = middle(box, 0);
      const atCab = cabs.some(cab => Math.abs(x - cab) < 2.4), nearCab = cabs.some(cab => Math.abs(x - cab) < 2.3);
      const glass = piece.material.getAlphaMode() === "BLEND";
      piece.zone = box.max[1] < 1.15 ? "under" : box.min[1] > 3.75 && Math.max(box.max[1] - box.min[1], box.max[0] - box.min[0]) > .45 && !/roof|hvac|silver/i.test(name) && piece.soup.index.length < 9000 ? "rooftop" : "exterior";
      // Door leaves sit inside the body line but are still the outside of the train.
      const tall = box.max[1] - box.min[1];
      const leaf = box.max[0] - box.min[0] < 2.5 && Math.abs(middle(box, 2)) > half - .3 && (tall > 1.4 || (tall < .2 && box.min[1] < 1.35));
      let kind = piece.zone === "under" && !PAINTED.test(name) ? KIND.under : KIND.plain, strength = 0;
      const end = atCab && !glass && LAMP.test(name) && cabEnds.find(item => item.car === car);
      const at = end && fromCab(box, end), head = at && matches(at, "head"), tail = at && matches(at, "tail");
      if (name === "marker" && atCab) { kind = KIND.head; strength = .25; }
      else if ((head || tail) && at.size < .7) { kind = head && tail ? KIND.both : head ? KIND.head : KIND.tail; strength = 1; }
      else if (SIGN.test(name)) kind = KIND.sign;
      else if (name === "cove") { kind = KIND.cove; piece.zone = "interior"; }
      else if (!nearCab && !leaf && box.min[1] > .98 && box.max[1] < 3.62 && Math.max(box.max[2], -box.min[2]) < half - .05 && box.max[0] < car.high - .05 && box.min[0] > car.low + .05) { kind = KIND.interior; piece.zone = "interior"; }
      else if (glass && box.max[1] > 1.2 && !nearCab) kind = KIND.window;
      paint(piece.soup, piece.material, kind, strength);
    }
    for (const piece of car.groups.decal) { piece.zone = "exterior"; paint(piece.soup, piece.material, KIND.plain); }
    const move = [-origin, 0, 0], pack = pieces => pieces.map(({ soup, zone }) => ({ soup: join([soup], move), zone }));
    const merge = pieces => [...Map.groupBy(pieces, piece => `${piece.name}/${piece.zone}`).values()].map(list => ({ zone: list[0].zone, soup: join(list.map(({ soup }) => soup), move) }));
    const body = merge(car.groups.body), glass = merge(car.groups.glass);

    const bogies = car.groups.bogie.map((pieces, side) => {
      const centre = car.centres[side], axles = car.axles.slice(side * 2, side * 2 + 2), tread = pieces.find(piece => piece.name === "tread").soup.box;
      const axleY = middle(tread, 1), wheelbase = axles[0] - axles[1];
      const index = store("bogies", signature(pieces, centre), () => {
        for (const piece of pieces) {
          const { box } = piece.soup, x = middle(box, 0);
          const axle = axles.findIndex(value => Math.abs(x - value) < .05 && Math.abs(middle(box, 1) - axleY) < .05 && box.max[0] - box.min[0] < 1 && Math.max(box.max[2], -box.min[2]) < .78);
          piece.zone = "bogie";
          if (axle >= 0) for (let k = 2; k < piece.soup.position.length; k += 3) if (Math.abs(piece.soup.position[k]) > .4) piece.soup.position[k] += Math.sign(piece.soup.position[k]) * SHIFT;
          piece.wheel = axle >= 0;
          paint(piece.soup, piece.material, axle >= 0 ? KIND.wheel : KIND.under, axle === 0 ? 1 : 0);
        }
        const local = [...Map.groupBy(pieces, piece => `${piece.name}/${piece.wheel}`).values()].map(list => ({ zone: list[0].wheel ? "wheel" : "bogie", soup: join(list.map(({ soup }) => soup), [-centre, 0, 0]) }));
        return Object.fromEntries(Object.entries(LEVELS).map(([level, rule]) => [level, reduce(local, rule, rule.bogieBudget)]));
      });
      return { index, x: centre - origin, half: wheelbase / 2, axleY };
    });
    const bodyIndex = store("bodies", signature(car.groups.body, origin) + bogies.map(bogie => bogie.index), () => {
      const made = { near: reduce(body, LEVELS.near, LEVELS.near.budget), mid: reduce(body, LEVELS.mid, LEVELS.mid.budget) };
      made.far = join([
        reduce([...body, ...glass.map(part => ({ ...part, zone: "exterior" }))], LEVELS.far, LEVELS.far.budget),
        ...bogies.map(bogie => join([out.bogies[bogie.index].far], [bogie.x, 0, 0])),
      ]);
      return made;
    });
    const glassIndex = store("glass", signature(car.groups.glass, origin), () => ({ near: reduce(glass, LEVELS.near, 4000), mid: reduce(glass, LEVELS.mid, 1200) }));
    const decalIndex = car.groups.decal.length ? store("decals", `${i}`, () => ({ near: reduce(pack(car.groups.decal), LEVELS.near, 3000) })) : -1;

    const entry = { body: bodyIndex, glass: glassIndex, decal: decalIndex, length: front - rear, low: car.low - origin, high: car.high - origin, bogies, lamps, gangway: -1 };
    out.cars.push(entry);
    if (after) {
      const next = (after.high + GAP / 2 + (cars[i + 2] ? after.low - GAP / 2 : after.low)) / 2; // the next car's origin in source space
      const pieces = car.gangway;
      if (pieces.length) {
        for (const piece of pieces) { piece.zone = "exterior"; if (!piece.soup.fx.length) paint(piece.soup, piece.material, KIND.plain); }
        const local = join(pieces.map(({ soup }) => soup), move), box = bounds(local);
        entry.gangway = store("gangways", signature(pieces.map(piece => ({ ...piece, soup: { ...piece.soup, box: piece.soup.box ?? bounds(piece.soup) } })), origin) + Math.round((next - origin) * 100), () => ({ near: simplify(local, .003) }));
        entry.span = [box.min[0], box.max[0]]; entry.next = next - origin; entry.nextHigh = after.high - next;
      }
    }
    for (const level of ["near", "mid", "far"]) report[level] += out.bodies[bodyIndex][level].index.length / 3;
    report.near += out.glass[glassIndex].near.index.length / 3 + bogies.reduce((sum, bogie) => sum + out.bogies[bogie.index].near.index.length / 3, 0);
    report.mid += out.glass[glassIndex].mid.index.length / 3 + bogies.reduce((sum, bogie) => sum + out.bogies[bogie.index].mid.index.length / 3, 0);
  });

  const target = new Document(), buffer = target.createBuffer(), scene = target.createScene(id);
  target.createExtension(KHRMeshQuantization).setRequired(true); target.createExtension(EXTTextureWebP).setRequired(true);
  const material = target.createMaterial("livery").setBaseColorTexture(target.createTexture("atlas").setImage(new Uint8Array(atlas.image)).setMimeType("image/webp"));
  const accessor = (array, type, normalized = false) => target.createAccessor().setArray(array).setType(type).setNormalized(normalized).setBuffer(buffer);
  const byte = value => Math.round(Math.min(Math.max(value, 0), 1) * 255);
  for (const type of ["bodies", "decals", "glass", "bogies", "gangways"]) out[type].forEach((levels, index) => {
    for (const [level, soup] of Object.entries(levels)) {
      if (!soup.index.length) continue;
      const count = soup.position.length / 3, position = new Int16Array(count * 3);
      soup.position.forEach((value, i) => { position[i] = Math.round(value * UNIT); });
      const primitive = target.createPrimitive().setMaterial(material)
        .setIndices(accessor(count > 65535 ? Uint32Array.from(soup.index) : Uint16Array.from(soup.index), "SCALAR"))
        .setAttribute("POSITION", accessor(position, "VEC3"))
        .setAttribute("NORMAL", accessor(Int8Array.from(soup.normal, value => Math.round(value * 127)), "VEC3", true))
        .setAttribute("TEXCOORD_0", accessor(Uint16Array.from(soup.uv, value => Math.round(value * 65535)), "VEC2", true))
        .setAttribute("COLOR_0", accessor(Uint8Array.from(soup.color, (value, i) => byte(i % 4 === 3 ? value : Math.sqrt(value))), "VEC4", true))
        .setAttribute("_FX", accessor(Uint8Array.from(soup.fx, byte), "VEC4", true));
      scene.addChild(target.createNode(`${type}_${index}_${level}`).setMesh(target.createMesh().addPrimitive(primitive)));
    }
  });
  const round = value => Array.isArray(value) ? value.map(round) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, round(item)])) : typeof value === "number" ? Math.round(value * 1e4) / 1e4 : value;
  const mm = 1000 / 150;
  scene.setExtras({ unit: 1 / 200, headColor: round(headColor ?? [.86, .95, 1]), cars: out.cars.map(car => round({
    ...car, length: car.length * mm, low: car.low * mm, high: car.high * mm, span: car.span?.map(value => value * mm), next: car.next && car.next * mm, nextHigh: car.nextHigh && car.nextHigh * mm,
    bogies: car.bogies.map(bogie => ({ index: bogie.index, x: bogie.x * mm, half: bogie.half * mm, axleY: bogie.axleY * mm })),
    lamps: car.lamps.map(lamp => ({ kind: lamp.kind, x: lamp.x * mm, y: lamp.y * mm, z: lamp.z * mm, size: lamp.size * mm })),
  })) });
  await target.transform(reorder({ encoder: MeshoptEncoder, target: "size" }));
  target.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  const path = resolve(root, `public/models/sim/${id}.glb`);
  mkdirSync(dirname(path), { recursive: true });
  await io.write(path, target);
  console.log(id, `cars ${cars.length}, bodies ${out.bodies.length}, glass ${out.glass.length}, bogies ${out.bogies.length}, gangways ${out.gangways.length}, atlas ${atlas.width}x${atlas.height}`,
    `triangles per car near ${report.near / cars.length | 0} mid ${report.mid / cars.length | 0} far ${report.far / cars.length | 0}`, `${(statSync(path).size / 1e6).toFixed(2)} MB`,
    "lengths", out.cars.map(car => (car.length * mm).toFixed(1)).join(" "), "lamps", out.cars.filter(car => car.lamps.length).map(car => car.lamps.map(lamp => "-ht"[lamp.kind]).join("")).join(" / "));
}
function boundsOf(node) {
  let max = -1e9;
  node.traverse(child => { const m = child.getWorldMatrix(); for (const primitive of child.getMesh()?.listPrimitives() ?? []) { const p = primitive.getAttribute("POSITION"), v = []; for (let i = 0; i < p.getCount(); i++) { p.getElement(i, v); max = Math.max(max, m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12]); } } });
  return { max };
}

const wanted = process.argv.slice(2);
for (const id of wanted.length ? wanted : IDS) await convert(id);
