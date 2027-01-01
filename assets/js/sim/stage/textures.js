import * as THREE from "three";
import { random } from "./space.js";

// Every room texture is drawn here from seeded noise; nothing is downloaded.
function lattice(seed, period) {
  const next = random(seed), cells = Float32Array.from({ length: period * period }, next);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = n => ((n % period) + period) % period;
    const at = (a, b) => cells[w(b) * period + w(a)];
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
  };
}

function paint(width, height, shade, { srgb = true } = {}) {
  const canvas = document.createElement("canvas"); canvas.width = width; canvas.height = height;
  const context = canvas.getContext("2d"), image = context.createImageData(width, height);
  for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i += 4) {
    const [r, g, b] = shade(x, y);
    image.data[i] = r; image.data[i + 1] = g; image.data[i + 2] = b; image.data[i + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 8;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Woven rush: fine reeds across the warp threads. One tile is 128 x 128 mm.
export function tatami() {
  const tone = lattice(11, 64), streak = lattice(12, 128), size = 512;
  return paint(size, size, (x, y) => {
    const reed = y / size * 64, warp = Math.abs((x / size * 10) % 1 - .5) * 2;
    const round = Math.sin((reed % 1) * Math.PI) ** .6, seam = warp > .9 ? .86 : 1;
    const v = (.66 + .34 * round) * seam * (.86 + .22 * streak(x / size * 8, Math.floor(reed) * 2) + .08 * tone(x / 8, y / 8));
    return [190 * v, 176 * v, 120 * v];
  });
}

// Straight-grained timber running along u. One tile is 600 mm (u) x 200 mm (v).
export function timber() {
  const broad = lattice(21, 16), fine = lattice(22, 256), pore = lattice(23, 256);
  return paint(1024, 512, (x, y) => {
    const bend = broad(x / 128, y / 128) * 1.6, ring = (y / 512 * 16 + bend + broad(x / 256, y / 32) * .5) % 1;
    const late = ring ** 3 * .17, grain = fine(x / 32, y / 2) * .14 + pore(x / 8, y / 1.5) * .08;
    const v = 1.02 - late - grain;
    return [238 * v, 226 * v ** 1.05, 210 * v ** 1.14];
  });
}

// Fibrous sand plaster (juraku). One tile is 400 mm.
export function plaster() {
  const a = lattice(31, 32), b = lattice(32, 128), c = lattice(33, 256);
  return paint(512, 512, (x, y) => {
    const v = .88 + .06 * a(x / 16, y / 16) + .07 * b(x / 4, y / 4) + .07 * c(x / 2, y / 2);
    return [238 * v, 232 * v, 216 * v];
  });
}

// Mulberry paper: cloudy, with a few long fibres. One tile is 300 mm.
export function washi() {
  const cloud = lattice(41, 16), fibre = lattice(42, 128), fine = lattice(43, 256);
  return paint(512, 512, (x, y) => {
    const f = Math.abs(fibre((x + y * .3) / 20, y / 5) - .5) < .03 ? .05 : 0;
    const v = .90 + .08 * cloud(x / 32, y / 32) + .04 * fine(x / 2, y / 2) - f;
    return [252 * v, 249 * v, 240 * v];
  });
}

export function cloth() {
  const tone = lattice(51, 32);
  return paint(256, 256, (x, y) => {
    const v = .76 + .12 * Math.sin(x * Math.PI / 2) ** 2 + .12 * Math.sin(y * Math.PI / 2) ** 2 - .08 * tone(x / 8, y / 8);
    return [255 * v, 255 * v, 255 * v];
  });
}

// Framed print for the east wall: a flat-colour mountain and a passing train.
export function print() {
  const canvas = document.createElement("canvas"); canvas.width = 512; canvas.height = 720;
  const g = canvas.getContext("2d");
  const sky = g.createLinearGradient(0, 0, 0, 500); sky.addColorStop(0, "#29445e"); sky.addColorStop(.55, "#d9b48a"); sky.addColorStop(1, "#efe2c4");
  g.fillStyle = "#f1ebdd"; g.fillRect(0, 0, 512, 720); g.fillStyle = sky; g.fillRect(44, 44, 424, 632);
  g.fillStyle = "#c8452f"; g.beginPath(); g.arc(340, 210, 46, 0, 7); g.fill();
  g.fillStyle = "#4d6579"; g.beginPath(); g.moveTo(44, 470); g.quadraticCurveTo(170, 400, 225, 252); g.lineTo(290, 252); g.quadraticCurveTo(350, 400, 468, 460); g.lineTo(468, 676); g.lineTo(44, 676); g.fill();
  g.fillStyle = "#eef0ec"; g.beginPath(); g.moveTo(196, 322); g.lineTo(225, 252); g.lineTo(290, 252); g.lineTo(320, 322); g.lineTo(292, 302); g.lineTo(266, 334); g.lineTo(240, 304); g.fill();
  g.fillStyle = "#39503c"; g.fillRect(44, 520, 424, 156); g.fillStyle = "#e2b52a"; g.fillRect(44, 560, 330, 42); g.fillStyle = "#26323a";
  for (let x = 54; x < 360; x += 26) g.fillRect(x, 568, 17, 14);
  g.fillStyle = "#26323a"; g.fillRect(44, 602, 424, 5);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  return texture;
}
