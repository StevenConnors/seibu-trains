import * as THREE from "three";
import { SHEETS, readSheet } from "./baked.js";
import { clamp, fbm, mix, noise, random, smooth } from "./util.js";

const canvas = (w, h = w) => Object.assign(document.createElement("canvas"), { width: w, height: h });
const SIZE = 512;
export const LAYER = { grass: 0, dry: 1, soil: 2, gravel: 3, asphalt: 4, paving: 5, rock: 6, litter: 7 };

function fibres(rng, base, colours, count, length, width) {
  const c = canvas(SIZE), g = c.getContext("2d");
  g.fillStyle = base; g.fillRect(0, 0, SIZE, SIZE);
  g.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const x = rng() * SIZE, y = rng() * SIZE, a = rng() * 6.283, l = rng.range(length * .4, length);
    const depth = i / count, [r, gr, b] = rng.pick(colours), k = .58 + .44 * depth * rng.range(.75, 1.15);
    g.strokeStyle = `rgb(${r * k},${gr * k},${b * k})`; g.lineWidth = rng.range(width * .6, width);
    for (const ox of [0, x < 40 ? SIZE : -SIZE]) for (const oy of [0, y < 40 ? SIZE : -SIZE]) {
      g.beginPath(); g.moveTo(x + ox, y + oy);
      g.quadraticCurveTo(x + ox + Math.cos(a) * l * .6, y + oy + Math.sin(a) * l * .6, x + ox + Math.cos(a + .25) * l, y + oy + Math.sin(a + .25) * l);
      g.stroke();
    }
  }
  return g;
}
// Packed stones: nearest-point cells, tiling.
function stones(rng, cells, palette, gap, soilTone) {
  const pts = [], s = SIZE / cells;
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push({ x: (i + rng.range(.1, .9)) * s, y: (j + rng.range(.1, .9)) * s, c: rng.pick(palette), k: rng.range(.72, 1.2), r: rng.range(.55, 1), tx: rng.range(-.3, .3), ty: rng.range(-.3, .3) });
  return (x, y) => {
    const ci = Math.floor(x / s), cj = Math.floor(y / s); let d1 = 1e9, d2 = 1e9, best, bx = 0, by = 0;
    for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
      const p = pts[((j + cells) % cells) * cells + (i + cells) % cells];
      const dx = x - p.x - Math.floor(i / cells) * SIZE, dy = y - p.y - Math.floor(j / cells) * SIZE, d = Math.hypot(dx, dy);
      if (d < d1) { d2 = d1; d1 = d; best = p; bx = dx; by = dy; } else if (d < d2) d2 = d;
    }
    const edge = smooth(0, gap, (d2 - d1) / s), h = edge * best.r * clamp(1 - (d1 / s) ** 2 * .5 + (bx * best.tx + by * best.ty) / s);
    const k = best.k * mix(.35, 1, edge) * (.9 + .2 * noise(x * .7, y * .7, 3));
    return [mix(soilTone[0], best.c[0], edge) * k, mix(soilTone[1], best.c[1], edge) * k, mix(soilTone[2], best.c[2], edge) * k, h];
  };
}

// Two arrays of 8 layers: albedo + height, and tangent normal + roughness.
export function drawLayers() {
  const rng = random(71), albedo = new Uint8Array(SIZE * SIZE * 4 * 8), normal = new Uint8Array(SIZE * SIZE * 4 * 8);
  const f = (x, y, scale, oct, seed) => fbm(x / SIZE * scale, y / SIZE * scale, oct, seed, scale);
  const grassA = fibres(rng, "#2f3a16", [[116, 132, 58], [98, 120, 48], [132, 140, 70], [86, 106, 44], [146, 142, 84]], 26000, 15, 2.2).getImageData(0, 0, SIZE, SIZE).data;
  const grassB = fibres(rng, "#5a4c2c", [[168, 150, 98], [150, 138, 84], [184, 166, 116], [128, 126, 70], [110, 116, 60]], 22000, 16, 2.1).getImageData(0, 0, SIZE, SIZE).data;
  const litter = fibres(rng, "#2b2216", [[88, 76, 46], [74, 64, 40], [110, 92, 56], [74, 86, 38], [86, 98, 44], [118, 82, 46]], 9000, 12, 6).getImageData(0, 0, SIZE, SIZE).data;
  const gravel = stones(rng, 46, [[150, 142, 130], [128, 122, 114], [170, 160, 146], [112, 104, 96], [156, 138, 118]], .35, [84, 74, 62]);
  const fine = stones(rng, 110, [[134, 134, 133], [126, 127, 128], [143, 141, 138], [120, 121, 123]], .5, [112, 112, 113]);
  const fromPixels = data => (x, y) => { const i = (y * SIZE + x) * 4, l = (data[i] + data[i + 1] + data[i + 2]) / 480; return [data[i], data[i + 1], data[i + 2], l]; };
  const layers = [
    fromPixels(grassA), fromPixels(grassB),
    (x, y) => { const n = f(x, y, 8, 5, 5), p = f(x, y, 64, 3, 9), crumb = smooth(.56, .74, p); const k = .74 + .3 * n + .2 * (p - .5) + crumb * .14; return [150 * k, 124 * k, 92 * k, n * .5 + crumb * .5]; },
    gravel, fine,
    (x, y) => { // interlocking 100 x 200 pavers
      const bw = SIZE / 16, bh = SIZE / 32, row = Math.floor(y / bh), ox = x + (row % 2) * bw / 2, col = Math.floor(ox / bw) % 16;
      const u = ox % bw, v = y % bh, e = smooth(.2, 2, Math.min(u, bw - u, v, bh - v)), t = noise(col + .5, row + .5, 31), g = f(x, y, 64, 3, 4);
      const k = mix(.5, 1, e) * (.86 + .2 * t + .14 * (g - .5)); return [172 * k, mix(158, 164, t) * k, mix(142, 154, t) * k, e * .8 + g * .2];
    },
    (x, y) => { const r = 1 - Math.abs(f(x, y, 5, 5, 12) * 2 - 1), s = f(x + f(x, y, 8, 3, 2) * 60, y * 2.2, 10, 4, 21), crack = smooth(.015, .1, Math.abs(s - .5)); const k = (.5 + .36 * r + .25 * s) * mix(.55, 1, crack); return [142 * k, 134 * k, 122 * k, r * .5 * crack + s * .5]; },
    fromPixels(litter),
  ];
  const height = new Float32Array(SIZE * SIZE), strength = [3.2, 3.2, 2, 5, .8, 2.2, 6, 3.5], rough = [.96, .96, .95, .9, .86, .84, .88, .97];
  layers.forEach((layer, n) => {
    const offset = n * SIZE * SIZE * 4;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const c = layer(x, y), i = y * SIZE + x, o = offset + i * 4; height[i] = c[3];
      albedo[o] = clamp(c[0], 0, 255); albedo[o + 1] = clamp(c[1], 0, 255); albedo[o + 2] = clamp(c[2], 0, 255); albedo[o + 3] = clamp(c[3]) * 255;
    }
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const at = (i, j) => height[(j + SIZE) % SIZE * SIZE + (i + SIZE) % SIZE];
      const dx = (at(x - 1, y) - at(x + 1, y)) * strength[n], dy = (at(x, y - 1) - at(x, y + 1)) * strength[n], l = Math.hypot(dx, dy, 1), o = offset + (y * SIZE + x) * 4;
      normal[o] = 127.5 + 127.5 * dx / l; normal[o + 1] = 127.5 + 127.5 * dy / l; normal[o + 2] = 127.5 + 127.5 / l; normal[o + 3] = rough[n] * 255;
    }
  });
  return { width: SIZE, height: SIZE * 8, data: [albedo, normal] };
}
export async function groundLayers() {
  const baked = await readSheet("layers", SHEETS.layers), [albedo, normal] = (baked ?? drawLayers()).data;
  if (baked) for (let i = 0; i < normal.length; i += 4) { const x = normal[i] / 127.5 - 1, y = normal[i + 1] / 127.5 - 1; normal[i + 2] = 127.5 + 127.5 * Math.sqrt(Math.max(0, 1 - x * x - y * y)); }
  const make = (data, space) => {
    const t = new THREE.DataArrayTexture(data, SIZE, SIZE, 8);
    Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, colorSpace: space });
    t.needsUpdate = true; return t;
  };
  return { albedo: make(albedo, THREE.SRGBColorSpace), normal: make(normal, THREE.NoColorSpace) };
}

export function rippleNormal() {
  const n = 256, c = canvas(n), g = c.getContext("2d"), img = g.createImageData(n, n);
  const h = (x, y) => fbm(x / n * 6, y / n * 9, 3, 77, 0 || 6 * 9);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4; img.data[i] = 128 + (h(x, y) - h(x + 1, y)) * 900; img.data[i + 1] = 128 + (h(x, y) - h(x, y + 1)) * 900; img.data[i + 2] = 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; return t;
}

// Foliage atlas, 4 x 2 cells of 512.
export const LEAF = { broad: 0, open: 1, cedar: 2, pine: 3, bamboo: 4, grass: 5, bark: 6, weed: 7 };
export const leafCell = n => { const u = n % 4 / 4, v = 1 - (Math.floor(n / 4) + 1) / 2, e = .004; return [u + e, v + e, u + .25 - e, v + .5 - e]; };
export function drawFoliage() {
  const c = canvas(2048, 1024), g = c.getContext("2d"), rng = random(97);
  const tone = (k, warm = 0) => { k = clamp(k * 255, 0, 255); return `rgb(${clamp(k * (1 + warm), 0, 255)},${k},${k * (1 - Math.abs(warm) * .9 - .06)})`; };
  const cell = (n, draw) => { g.save(); g.beginPath(); g.rect(n % 4 * 512 + 2, Math.floor(n / 4) * 512 + 2, 508, 508); g.clip(); g.translate(n % 4 * 512 + 256, Math.floor(n / 4) * 512 + 256); draw(); g.restore(); };
  // Crumbs of clump foliage: many small ragged lobes of leaves, lit from above, with gaps between.
  const clump = (lobes, leaves, size, spread, lo, hi) => {
    const centres = Array.from({ length: lobes }, (_, i) => { const a = i * 2.4 + rng(), r = Math.sqrt((i + .3) / lobes) * spread; return [Math.cos(a) * r, Math.sin(a) * r, rng.range(lo, hi), rng.range(-.14, .12)]; });
    for (let i = 0; i < leaves; i++) {
      const t = i / leaves, [cx, cy, r, tint] = rng.pick(centres), a = rng() * 6.283, q = Math.sqrt(rng()) * r * mix(1.25, .8, t);
      const x = cx + Math.cos(a) * q, y = cy + Math.sin(a) * q; if (Math.hypot(x, y) > 244) continue;
      const light = clamp(.2 + .5 * t + .24 * (-Math.sin(a) * q / r) + tint + rng.range(-.16, .16), .07, 1), s = size * rng.range(.55, 1.3);
      g.fillStyle = tone(light, rng.range(-.07, .12));
      g.save(); g.translate(x, y); g.rotate(rng() * 6.283); g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(0, -s * .85, s, 0); g.quadraticCurveTo(0, s * .85, -s, 0); g.fill(); g.restore();
    }
  };
  const spray = (x, y, angle, length, k) => { // feathered twig
    for (let d = 0; d < length; d += 4) for (const side of [-1, 1]) {
      const l = mix(25, 9, d / length) * rng.range(.7, 1.2), b = angle + side * rng.range(.35, .75), px = x + Math.cos(angle) * d, py = y + Math.sin(angle) * d;
      g.strokeStyle = tone(clamp(k + .28 * d / length + rng.range(-.1, .12), .06, 1), rng.range(-.05, .12)); g.lineWidth = rng.range(3, 5.5); g.lineCap = "round"; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(b) * l, py + Math.sin(b) * l); g.stroke();
    }
  };
  cell(LEAF.broad, () => clump(34, 5200, 7.6, 212, 20, 44));
  cell(LEAF.open, () => clump(26, 2100, 10, 215, 20, 44));
  cell(LEAF.cedar, () => { for (let i = 0; i < 46; i++) { const a = rng() * 6.283, r = Math.sqrt(rng()) * 140; spray(Math.cos(a) * r, Math.sin(a) * r, Math.atan2(Math.sin(a) * .8 - .55, Math.cos(a)), rng.range(55, 95), .1 + .42 * i / 46); } });
  cell(LEAF.pine, () => {
    for (let i = 0; i < 120; i++) {
      const a = rng() * 6.283, r = Math.sqrt(rng()) * 195, x = Math.cos(a) * r, y = Math.sin(a) * r, k = .14 + .5 * i / 120;
      for (let j = 0; j < 20; j++) { const b = rng() * 6.283, l = rng.range(20, 42); g.strokeStyle = tone(clamp(k + rng.range(-.1, .2), .06, 1), rng.range(-.04, .1)); g.lineWidth = 3.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); g.stroke(); }
    }
  });
  cell(LEAF.bamboo, () => {
    for (let i = 0; i < 300; i++) {
      const a = rng() * 6.283, r = Math.sqrt(rng()) * 205, x = Math.cos(a) * r, y = Math.sin(a) * r, l = rng.range(30, 58), b = rng.range(.3, 2.8);
      g.fillStyle = tone(.14 + .6 * i / 300 + rng.range(-.1, .16), rng.range(-.02, .14)); g.save(); g.translate(x, y); g.rotate(b);
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * .4, -7, l, 0); g.quadraticCurveTo(l * .4, 7, 0, 0); g.fill(); g.restore();
    }
  });
  const blades = (count, lean, lo, hi, width) => {
    for (let i = 0; i < count; i++) {
      const x = rng.range(-150, 150) * Math.sqrt(rng()), dx = rng.range(-1, 1) * lean + x * .35, h = rng.range(lo, hi), w = rng.range(width * .6, width);
      const grd = g.createLinearGradient(0, 256, 0, 256 - h), k = rng.range(.55, .95), warm = rng.range(-.06, .2); grd.addColorStop(0, tone(k * .42, warm)); grd.addColorStop(1, tone(k, warm)); g.fillStyle = grd;
      g.beginPath(); g.moveTo(x - w, 258); g.quadraticCurveTo(x + dx * .3 - w * .6, 256 - h * .6, x + dx, 256 - h); g.quadraticCurveTo(x + dx * .3 + w * .8, 256 - h * .6, x + w, 258); g.fill();
    }
  };
  cell(LEAF.grass, () => blades(90, 95, 190, 490, 9));
  cell(LEAF.bark, () => {
    const img = g.createImageData(508, 508);
    for (let y = 0; y < 508; y++) for (let x = 0; x < 508; x++) { const k = clamp(.3 + .6 * fbm(x / 9, y / 55, 4, 8)) * 255, i = (y * 508 + x) * 4; img.data.set([k, k * .96, k * .9, 255], i); }
    g.putImageData(img, LEAF.bark % 4 * 512 + 2, 514);
  });
  cell(LEAF.weed, () => {
    blades(26, 110, 190, 380, 7);
    for (let i = 0; i < 300; i++) { const t = rng(), x = rng.range(-190, 190) * (.4 + t * .6), y = 250 - t * 330 - rng() * 60, s = rng.range(9, 20); g.fillStyle = tone(.35 + .5 * t + rng.range(-.12, .12), rng.range(-.05, .1)); g.beginPath(); g.ellipse(x, y, s, s * .5, rng() * 6.28, 0, 6.3); g.fill(); }
  });
  // Bleed leaf colour into the transparent surround so mipmaps keep their hue.
  const img = g.getImageData(0, 0, 2048, 1024), d = img.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = 96; d[i + 1] = 100; d[i + 2] = 88; d[i + 3] = 0; }
  return { width: 2048, height: 1024, data: [d] };
}
export async function foliageAtlas() {
  const { width, height, data: [pixels] } = await readSheet("foliage", SHEETS.foliage) ?? drawFoliage();
  const t = new THREE.DataTexture(pixels, width, height); t.flipY = true;
  Object.assign(t, { colorSpace: THREE.SRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return t;
}

// Signs, road lettering and small printed details, 8 x 8 cells of 128.
export const SIGN = { white: 0, stop: 1, tomare: 2, zebra: 3, limit: 4, noPark: 5, crossing: 6, parking: 7, manhole: 8, vending: 9, vending2: 10, plate: 11, notice: 12, busStop: 13, mirror: 14, kanban: 15, headlamp: 16, taxi: 17, shrine: 18, shutter: 19, arrow: 20, thirty: 21, grille: 22, playground: 23 };
export const signCell = n => { const u = n % 8 / 8, v = 1 - (Math.floor(n / 8) + 1) / 8, e = .002; return [u + e, v + e, u + .125 - e, v + .125 - e]; };
export function signAtlas() {
  const c = canvas(1024), g = c.getContext("2d"), rng = random(5);
  g.fillStyle = "#fff"; g.fillRect(0, 0, 1024, 1024);
  const font = (px, text, x, y, fill = "#fff", max = 120, weight = 800) => { g.fillStyle = fill; g.font = `${weight} ${px}px "Hiragino Sans","Noto Sans JP","Yu Gothic","IPAPGothic",sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, x, y, max); };
  const cell = (n, draw, transparent = false) => { g.save(); g.translate(n % 8 * 128, Math.floor(n / 8) * 128); g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); if (transparent) g.clearRect(0, 0, 128, 128); draw(); g.restore(); };
  const disc = (r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(64, 64, r, 0, 7); g.fill(); };
  cell(SIGN.stop, () => { const t = (r, f) => { g.fillStyle = f; g.beginPath(); g.moveTo(64 - r, 64 - r * .62); g.lineTo(64 + r, 64 - r * .62); g.lineTo(64, 64 + r * 1.06); g.fill(); }; t(60, "#fff"); t(52, "#c4161c"); font(23, "止まれ", 64, 50, "#fff", 66); }, true);
  cell(SIGN.tomare, () => { g.save(); ["止", "ま", "れ"].forEach((s, i) => font(44, s, 64, 21 + i * 43, "#fff")); g.restore(); }, true);
  cell(SIGN.limit, () => { disc(62, "#fff"); disc(58, "#c4161c"); disc(45, "#fff"); font(58, "40", 64, 68, "#1c3f94"); }, true);
  cell(SIGN.thirty, () => { disc(62, "#fff"); disc(58, "#c4161c"); disc(45, "#fff"); font(58, "30", 64, 68, "#1c3f94"); }, true);
  cell(SIGN.noPark, () => { disc(62, "#fff"); disc(58, "#c4161c"); disc(46, "#1c50a0"); g.strokeStyle = "#c4161c"; g.lineWidth = 11; g.beginPath(); g.moveTo(30, 30); g.lineTo(98, 98); g.stroke(); }, true);
  cell(SIGN.crossing, () => { g.fillStyle = "#1c50a0"; g.beginPath(); g.moveTo(64, 4); g.lineTo(124, 122); g.lineTo(4, 122); g.fill(); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(64, 26); g.lineTo(106, 112); g.lineTo(22, 112); g.fill(); g.strokeStyle = "#111"; g.lineWidth = 7; g.beginPath(); g.moveTo(64, 62); g.lineTo(58, 84); g.lineTo(44, 106); g.moveTo(58, 84); g.lineTo(76, 106); g.moveTo(46, 74); g.lineTo(80, 76); g.stroke(); g.fillStyle = "#111"; g.beginPath(); g.arc(66, 54, 7, 0, 7); g.fill(); }, true);
  cell(SIGN.parking, () => { g.fillStyle = "#1c50a0"; g.fillRect(0, 0, 128, 128); font(104, "P", 64, 70); });
  cell(SIGN.manhole, () => { disc(62, "#4b4c4c"); disc(55, "#5f605f"); g.fillStyle = "#3c3d3d"; for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) if (Math.hypot(x, y) < 4.9) g.fillRect(61 + x * 10, 61 + y * 10, 6, 6); disc(13, "#6c6c6a"); }, true);
  const vending = (body, accent) => () => { g.fillStyle = body; g.fillRect(0, 0, 128, 128); g.fillStyle = "#e9eef0"; g.fillRect(8, 8, 112, 66); for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) { g.fillStyle = `hsl(${rng() * 360},65%,${rng.range(30, 65)}%)`; g.fillRect(12 + i * 12, 11 + r * 21, 8, 16); g.fillStyle = "#333"; g.fillRect(12 + i * 12, 28 + r * 21, 8, 2); } g.fillStyle = accent; g.fillRect(8, 78, 72, 30); g.fillStyle = "#222"; g.fillRect(16, 112, 70, 11); g.fillRect(94, 80, 20, 26); };
  cell(SIGN.vending, vending("#b81c22", "#fff")); cell(SIGN.vending2, vending("#1f5fa8", "#dfe8ef"));
  cell(SIGN.plate, () => { g.fillStyle = "#f3f3ee"; g.fillRect(0, 0, 128, 128); font(38, "所沢 500", 64, 32, "#1b5a35"); font(60, "13-46", 64, 88, "#1b5a35"); });
  cell(SIGN.notice, () => { g.fillStyle = "#ede6d2"; g.fillRect(0, 0, 128, 128); g.fillStyle = "#555"; for (let i = 0; i < 6; i++) g.fillRect(14, 40 + i * 13, rng.range(50, 100), 4); font(22, "お知らせ", 64, 20, "#7c2020"); });
  cell(SIGN.busStop, () => { disc(62, "#f0efe8"); g.fillStyle = "#e0701c"; g.fillRect(0, 46, 128, 38); font(28, "バスのりば", 64, 66, "#fff", 112); font(20, "武蔵野駅", 64, 30, "#222"); }, true);
  cell(SIGN.mirror, () => { disc(63, "#e4701e"); const q = g.createLinearGradient(0, 10, 0, 118); q.addColorStop(0, "#b9cbd6"); q.addColorStop(.45, "#e6ebe8"); q.addColorStop(.52, "#6f7d60"); q.addColorStop(1, "#555a58"); disc(55, q); }, true);
  cell(SIGN.kanban, () => { g.fillStyle = "#f6f2e6"; g.fillRect(0, 0, 128, 128); g.fillStyle = "#1d6a3a"; g.fillRect(0, 0, 128, 34); font(24, "狭山茶", 64, 18); font(30, "直売所", 64, 66, "#a22"); font(18, "この先 200m →", 64, 104, "#222"); });
  cell(SIGN.taxi, () => { g.fillStyle = "#e9f1ff"; g.fillRect(0, 0, 128, 128); font(48, "TAXI", 64, 66, "#15307a"); });
  cell(SIGN.shrine, () => { g.fillStyle = "#2c241b"; g.fillRect(0, 0, 128, 128); ["氷", "川", "神", "社"].forEach((s, i) => font(29, s, 64, 18 + i * 31, "#d9b45a")); });
  cell(SIGN.arrow, () => { g.fillStyle = "#1a1a1a"; g.fillRect(0, 0, 128, 128); font(70, "←→", 64, 64, "#e33", 118); });
  cell(SIGN.grille, () => { g.fillStyle = "#555"; g.fillRect(0, 0, 128, 128); g.fillStyle = "#15171a"; for (let i = 0; i < 8; i++) g.fillRect(4, 6 + i * 15, 120, 9); });
  cell(SIGN.playground, () => { g.fillStyle = "#fff"; g.fillRect(0, 0, 128, 128); font(24, "中央児童公園", 64, 64, "#1b5a35"); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function woodTexture() {
  const w = 1024, h = 128, c = canvas(w, h), g = c.getContext("2d"), img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const bend = fbm(x / 210, y / 50, 3, 5) * 5, ring = Math.sin((y / 9 + bend) * 3.2) * .5 + .5, pore = smooth(.6, .8, noise(x / 26, y * .9, 9)), k = .8 + .17 * ring - .16 * pore + .1 * (fbm(x / 300, y / 40, 2, 3) - .5);
    img.data.set([150 * k, 102 * k, 62 * k, 255], (y * w + x) * 4);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function glowTexture() {
  const c = canvas(128), g = c.getContext("2d"), q = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  q.addColorStop(0, "rgba(255,255,255,1)"); q.addColorStop(.35, "rgba(255,255,255,.42)"); q.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = q; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
