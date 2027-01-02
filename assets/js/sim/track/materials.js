import * as THREE from "three";
import { breathe } from "../pace.js";
import { seeded } from "./geo.js";

const canvasTexture = (canvas, srgb, size) => {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / size, 1 / size);
  t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const blank = size => { const c = document.createElement("canvas"); c.width = c.height = size; return c; };

function normalCanvas(height, N, strength) {
  const canvas = blank(N), g = canvas.getContext("2d"), image = g.createImageData(N, N), d = image.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    const dx = (height[y * N + (x + 1) % N] - height[y * N + (x + N - 1) % N]) * strength;
    const dy = (height[((y + 1) % N) * N + x] - height[((y + N - 1) % N) * N + x]) * strength;
    const k = 1 / Math.hypot(dx, dy, 1);
    d[i * 4] = (-dx * k * .5 + .5) * 255; d[i * 4 + 1] = (dy * k * .5 + .5) * 255; d[i * 4 + 2] = (k * .5 + .5) * 255; d[i * 4 + 3] = 255;
  }
  g.putImageData(image, 0, 0); return canvas;
}

// Crushed stone: overlapping faceted domes stamped into one height field.
function ballast(N, size) {
  const random = seeded(9021), height = new Float32Array(N * N), id = new Uint16Array(N * N);
  const px = N / size, tones = [[104, 103, 100]], count = Math.round(size * size * 15);
  for (let n = 1; n <= count; n++) {
    const r = (.16 + .17 * random() ** 1.5) * px, cx = random() * N, cy = random() * N, turn = random() * 6.3, squash = .6 + random() * .4;
    const base = random() * .32, tx = (random() - .5) * .7, ty = (random() - .5) * .7, sides = 5 + (random() * 3 | 0), c = Math.cos(turn), s = Math.sin(turn);
    const pick = random(), tone = pick < .07 ? 168 + random() * 24 : pick < .2 ? 78 + random() * 20 : 116 + random() * 32, warm = (random() - .5) * 7;
    tones.push([tone + warm, tone + warm * .25 + .5, tone - warm + 1]);
    for (let y = Math.floor(-r); y <= r; y++) for (let x = Math.floor(-r); x <= r; x++) {
      const a = (c * x + s * y) / r, b = (-s * x + c * y) / r / squash;
      const q = Math.atan2(b, a), edge = Math.cos(((q * sides / 6.2832) % 1 + 1.5) % 1 * 6.2832 / sides - 3.1416 / sides);
      const d = Math.hypot(a, b) * edge / .86;
      if (d >= 1) continue;
      const h = base + Math.min(.34, (1 - d * d) * .8) + (a * tx + b * ty) * .5;
      const i = ((cy + y | 0) + N) % N * N + ((cx + x | 0) + N) % N;
      if (h > height[i]) { height[i] = h; id[i] = n; }
    }
  }
  const color = blank(N), g = color.getContext("2d"), image = g.createImageData(N, N), d = image.data;
  for (let i = 0; i < N * N; i++) {
    const shade = .6 + .4 * Math.min(1, Math.max(0, height[i] - .08) / .55), t = tones[id[i]], grain = (random() - .5) * 12;
    for (let k = 0; k < 3; k++) d[i * 4 + k] = (t[k] + grain) * shade;
    d[i * 4 + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  return { color, normal: normalCanvas(height, N, px * .16) };
}

function smoothNoise(N, cells, random) {
  const grid = Float32Array.from({ length: cells * cells }, random), out = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N * cells, v = y / N * cells, i = u | 0, j = v | 0, f = (u - i) ** 2 * (3 - 2 * (u - i)), g = (v - j) ** 2 * (3 - 2 * (v - j));
    const q = (a, b) => grid[(b % cells) * cells + a % cells];
    out[y * N + x] = (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g;
  }
  return out;
}
function concrete(N) {
  const random = seeded(77), a = smoothNoise(N, 5, random), b = smoothNoise(N, 23, random), c = smoothNoise(N, 128, random), h = new Float32Array(N * N);
  const color = blank(N), g = color.getContext("2d"), image = g.createImageData(N, N);
  for (let i = 0; i < N * N; i++) {
    const pore = random() < .006 ? 1 : 0, v = 226 + (a[i] - .5) * 26 + (b[i] - .5) * 16 + (c[i] - .5) * 12 + (random() - .5) * 9 - pore * 34;
    h[i] = c[i] * .35 + random() * .16 - pore * .5;
    image.data.set([v, v - 1, v - 4, 255], i * 4);
  }
  g.putImageData(image, 0, 0);
  return { color, normal: normalCanvas(h, N, .55) };
}
// Left half wood grain, right half fine concrete, both running along v.
function sleeperSkin() {
  const c = blank(256), g = c.getContext("2d"), random = seeded(5);
  g.fillStyle = "#d8d8d8"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 260; i++) {
    const v = 120 + random() * 135 | 0; g.strokeStyle = `rgba(${v},${v},${v},.5)`; g.lineWidth = .5 + random() * 2;
    const x = random() * 120 + 3; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + random() * 8 - 4, 80, x + random() * 8 - 4, 170, x, 256); g.stroke();
  }
  for (let i = 0; i < 5000; i++) { const v = 190 + random() * 65 | 0; g.fillStyle = `rgba(${v},${v},${v},.5)`; g.fillRect(130 + random() * 126, random() * 256, 1.5, 1.5); }
  return c;
}

const NOISE = `
float tHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float tNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(tHash(i),tHash(i+vec2(1,0)),f.x),mix(tHash(i+vec2(0,1)),tHash(i+vec2(1,1)),f.x),f.y);}
`;
export const WOOD = 0x322a24, CONCRETE_TIE = 0xbab8b0;

// The same on every map, so drawn once.
let stone = null, crete = null;

export async function createMaterials() {
  const uniforms = { uHeight: { value: 900 } };
  stone ??= ballast(1024, 30); await breathe(); crete ??= concrete(512); await breathe();
  const owned = [];
  const own = m => (owned.push(m), m);

  // Sleepers are also painted on the bed with an analytic box filter, so they stay
  // steady at a distance after the modelled ones are switched off.
  const sleeperPaint = (material, wear) => {
    material.onBeforeCompile = shader => {
      shader.uniforms.uWood = { value: new THREE.Color(WOOD) }; shader.uniforms.uCrete = { value: new THREE.Color(CONCRETE_TIE) };
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aTie; varying vec3 vTie; varying vec3 vW;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTie=aTie; vW=(modelMatrix*vec4(position,1.)).xyz;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vTie; varying vec3 vW; uniform vec3 uWood,uCrete;${NOISE}
float tPulse(float x,float d){return floor(x)*d+min(fract(x),d);}`)
        .replace("#include <map_fragment>", `#include <map_fragment>
float tMacro=tNoise(vW.xz*.011)*.5+tNoise(vW.xz*.05+9.)*.3+tNoise(vW.xz*.23)*.2;
diffuseColor.rgb*=mix(1.-${wear.toFixed(2)},1.+${wear.toFixed(2)},tMacro);
{ float w=max(fwidth(vTie.x),.015),d=vTie.z>.5?.40:.43,x=vTie.x-.5+d*.5;
  float cover=(tPulse(x+w*.5,d)-tPulse(x-w*.5,d))/w;
  float ew=max(fwidth(vTie.y),.03),inside=clamp(vTie.y/ew+.5,0.,1.)*step(.001,abs(vTie.x)+abs(vTie.z));
  float rust=smoothstep(3.2,0.,abs(abs(vTie.y-9.)-4.9))*inside;
  diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.86,.77,.68),rust*.55);
  diffuseColor.rgb=mix(diffuseColor.rgb,vTie.z>.5?uCrete:uWood,clamp(cover,0.,1.)*inside); }`);
    };
    return material;
  };
  const bed = own(sleeperPaint(new THREE.MeshStandardMaterial({
    map: canvasTexture(stone.color, true, 30), normalMap: canvasTexture(stone.normal, false, 30), normalScale: new THREE.Vector2(.8, .8), roughness: .96,
  }), .1));
  const concreteMap = canvasTexture(crete.color, true, 46), concreteNormal = canvasTexture(crete.normal, false, 46);
  const deck = own(sleeperPaint(new THREE.MeshStandardMaterial({ map: concreteMap, normalMap: concreteNormal, normalScale: new THREE.Vector2(.5, .5), vertexColors: true, roughness: .88 }), .09));
  deck.customProgramCacheKey = () => "track-deck"; bed.customProgramCacheKey = () => "track-bed";

  // aSide pushes the rail head out to one pixel when it would be thinner than that,
  // fading towards the bed so its average brightness is unchanged.
  const rail = own(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .9, roughness: .3 }));
  rail.onBeforeCompile = shader => {
    shader.uniforms.uHeight = uniforms.uHeight;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aSide; varying float vShine,vThin; uniform float uHeight; varying vec3 vW;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vShine=aSide.w; vThin=1.; vW=position;
{ float depth=-(modelViewMatrix*vec4(position,1.)).z, px=2.*depth/(projectionMatrix[1][1]*uHeight);
  float grow=max(0.,px*.55-.45); transformed+=aSide.xyz*grow; vThin=.45/(.45+grow); }`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nvarying float vShine,vThin; varying vec3 vW;${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
float streak=tNoise(vec2(vW.x+vW.z,vW.x-vW.z)*vec2(.35,.5)); diffuseColor.rgb*=.9+.2*streak; diffuseColor.rgb=mix(vec3(.24,.235,.22),diffuseColor.rgb,vThin);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=mix(.72,.2+.14*streak,vShine);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=mix(.45,.92,vShine)*vThin;");
  };
  rail.customProgramCacheKey = () => "track-rail";

  const skin = canvasTexture(sleeperSkin(), true, 1);
  const sleeper = own(new THREE.MeshStandardMaterial({ map: skin, vertexColors: true, roughness: .86 }));
  const solid = own(new THREE.MeshStandardMaterial({ map: concreteMap, normalMap: concreteNormal, normalScale: new THREE.Vector2(.6, .6), vertexColors: true, roughness: .92 }));
  const silver = own(new THREE.MeshStandardMaterial({ normalMap: concreteNormal, normalScale: new THREE.Vector2(.14, .14), vertexColors: true, metalness: .5, roughness: .4 }));
  const plastic = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .58 }));
  const metal = own(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .55, roughness: .5 }));

  const stoneChip = own(new THREE.MeshStandardMaterial({ color: 0xfffdf8, roughness: .95, flatShading: true }));

  const wire = own(new THREE.MeshBasicMaterial({ color: 0x3d3c38, transparent: true, side: THREE.DoubleSide }));
  wire.onBeforeCompile = shader => {
    shader.uniforms.uHeight = uniforms.uHeight;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aRun; varying float vAlpha; uniform float uHeight;")
      .replace("#include <project_vertex>", `vec4 mvPosition=modelViewMatrix*vec4(transformed,1.);
vec3 along=normalize(mat3(modelViewMatrix)*aRun.xyz), across=normalize(cross(along,normalize(mvPosition.xyz)));
float px=-2.*mvPosition.z/(projectionMatrix[1][1]*uHeight), wide=max(abs(aRun.w),px*.8);
vAlpha=min(1.,abs(aRun.w)/wide*1.5); mvPosition.xyz+=across*sign(aRun.w)*wide; gl_Position=projectionMatrix*mvPosition;`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vAlpha;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a*=vAlpha;");
  };
  const lamp = own(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  return { bed, stone: stoneChip, deck, rail, sleeper, solid, silver, plastic, metal, wire, lamp, uniforms,
    dispose() { for (const m of owned) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); } } };
}
