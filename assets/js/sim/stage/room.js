import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { ROOM, WINDOW, LANTERN, DESK_LAMP, TABLE_TOP, random, smooth } from "./space.js";
import * as textures from "./textures.js";

const { x0, x1, z0, z1, floor, ceiling } = ROOM;
const color = new THREE.Color();

// Collects parts that share a material and bakes them into a single mesh. Boxes get
// UVs in millimetres, with the grain (u) along their longest side.
class Batch {
  constructor(tile) { this.parts = []; this.tile = tile; this.random = random(tile[0] * 7 + 3); }
  put(geometry, tint, matrix) {
    let part = geometry.index ? geometry.toNonIndexed() : geometry;
    if (matrix) part.applyMatrix4(matrix);
    const count = part.attributes.position.count, colors = new Float32Array(count * 3);
    color.set(tint);
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
    part.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    for (const name of Object.keys(part.attributes)) if (!["position", "normal", "uv", "color"].includes(name)) part.deleteAttribute(name);
    this.parts.push(part);
    return this;
  }
  // Box by its minimum corner and size.
  box(x, y, z, w, h, d, tint = 0xffffff, turn = 0) {
    const geometry = new THREE.BoxGeometry(w, h, d).toNonIndexed(), { position, normal, uv } = geometry.attributes;
    const long = w >= h && w >= d ? 0 : h >= d ? 1 : 2, shiftU = this.random(), shiftV = this.random();
    for (let i = 0; i < position.count; i++) {
      const p = [position.getX(i), position.getY(i), position.getZ(i)];
      const n = Math.abs(normal.getX(i)) > .5 ? 0 : Math.abs(normal.getY(i)) > .5 ? 1 : 2;
      const axes = [0, 1, 2].filter(axis => axis !== n);
      const u = axes.includes(long) ? long : axes[0], v = axes.find(axis => axis !== u);
      uv.setXY(i, p[u] / this.tile[0] + shiftU, p[v] / this.tile[1] + shiftV);
    }
    const matrix = new THREE.Matrix4().makeRotationY(turn).setPosition(x + w / 2, y + h / 2, z + d / 2);
    return this.put(geometry, tint, matrix);
  }
  mesh(material, shadows = true) {
    const mesh = new THREE.Mesh(mergeGeometries(this.parts), material);
    this.parts.forEach(part => part.dispose()); this.parts = [];
    mesh.castShadow = shadows; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
    return mesh;
  }
}

const shared = { uTable: { value: new THREE.Vector4(2700, 1800, 300, 0) }, uDay: { value: 1 } };

// Corner and under-table shading the single light probe cannot know about.
function inRoom(material) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRoom;")
      .replace("#include <project_vertex>", `#include <project_vertex>
      vec4 roomP = vec4( transformed, 1.0 );
      #ifdef USE_INSTANCING
      roomP = instanceMatrix * roomP;
      #endif
      vRoom = ( modelMatrix * roomP ).xyz;`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vRoom; uniform vec4 uTable; uniform float uDay;
      float roomCorner( float d, float facing ) { return mix( 1.0 - 0.5 * exp( -max( d, 0.0 ) / 260.0 ), 1.0, smoothstep( 0.3, 0.9, facing ) ); }
      float roomShade( vec3 p, vec3 n ) {
        float s = roomCorner( p.x - ${x0}.0, n.x ) * roomCorner( ${x1}.0 - p.x, -n.x ) * roomCorner( p.z - ${z0}.0, n.z ) * roomCorner( ${z1}.0 - p.z, -n.z )
          * roomCorner( p.y + ${-floor}.0, n.y ) * roomCorner( ${ceiling}.0 - p.y, -n.y );
        float below = ${TABLE_TOP.toFixed(1)} - p.y;
        if ( below > 1.0 ) {
          vec2 q = max( abs( p.xz ) - uTable.xy * 0.5, 0.0 ); float h = below * 0.9 + 50.0;
          vec2 inside = clamp( ( uTable.xy * 0.5 - abs( p.xz ) ) / h, 0.0, 1.0 );
          s *= 1.0 - ( 0.55 + 0.35 * min( inside.x, inside.y ) ) * exp( -dot( q, q ) / ( h * h ) );
        }
        return s * mix( 1.0, mix( 1.25, 0.72, smoothstep( 0.0, 4200.0, p.x - ${x0}.0 ) ), uDay );
      }`)
      .replace("#include <aomap_fragment>", `#include <aomap_fragment>
      float roomS = roomShade( vRoom, inverseTransformDirection( normal, viewMatrix ) );
      reflectedLight.indirectDiffuse *= roomS; reflectedLight.indirectSpecular *= mix( roomS, 1.0, 0.4 );`);
  };
  material.customProgramCacheKey = () => "stage-room";
  return material;
}

// What the window looks out on: sky, a low skyline and, after dark, lit flats.
function outside() {
  return new THREE.ShaderMaterial({
    toneMapped: false,
    uniforms: { sky: { value: new THREE.Vector3() }, sun: { value: new THREE.Vector3() }, night: { value: 0 } },
    vertexShader: "varying vec2 u; void main() { u = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }",
    fragmentShader: /* glsl */`
      uniform vec3 sky, sun; uniform float night; varying vec2 u;
      float h1( float n ) { return fract( sin( n * 127.1 + 3.7 ) * 43758.5453 ); }
      float h2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float noise( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h2( i ), h2( i + vec2( 1., 0. ) ), f.x ), mix( h2( i + vec2( 0., 1. ) ), h2( i + 1. ), f.x ), f.y ); }
      void main() {
        float up = clamp( u.y / 5200.0 + 0.35, 0.0, 1.0 );
        float cloud = noise( u / vec2( 2600., 620. ) ) * 0.6 + noise( u / vec2( 900., 260. ) ) * 0.3 + noise( u / vec2( 330., 120. ) ) * 0.1;
        vec3 c = sky * mix( vec3( 1.25, 1.12, 1.0 ), vec3( 0.72, 0.88, 1.12 ), up ) * ( 0.85 + 0.5 * smoothstep( 0.45, 0.8, cloud ) ) + sun * 0.045 * ( 1.0 - up );
        for ( int k = 0; k < 3; k ++ ) {
          float d = float( k ), w = 620.0 + 340.0 * d, id = floor( u.x / w + d * 7.3 ), x = fract( u.x / w + d * 7.3 );
          float top = mix( 520.0, -240.0, d / 2.0 ) + ( h1( id + d * 31. ) - 0.5 ) * mix( 900.0, 560.0, d / 2.0 );
          if ( u.y < top ) {
            vec3 wall = mix( vec3( 0.50, 0.50, 0.52 ), vec3( 0.30, 0.27, 0.25 ), h1( id * 3.1 + d ) ) * mix( 1.0, 0.55, d / 2.0 );
            vec2 cell = vec2( x * floor( 3.0 + 3.0 * h1( id ) ), ( top - u.y ) / 190.0 ), q = fract( cell ), i = floor( cell );
            float pane = step( 0.22, q.x ) * step( q.x, 0.8 ) * step( 0.25, q.y ) * step( q.y, 0.78 );
            float on = step( 0.62, h2( i + id * 9.7 + d * 3.0 ) ) * pane;
            c = sky * wall * mix( 1.0, 0.6, pane ) + sun * 0.02 * wall;
            c += on * night * mix( vec3( 0.9, 0.62, 0.3 ), vec3( 0.7, 0.8, 0.9 ), step( 0.75, h2( i.yx + id ) ) ) * 0.34;
          }
        }
        gl_FragColor = vec4( c, 1.0 );
      }`,
  });
}

export function createRoom() {
  const group = new THREE.Group();
  const maps = { tatami: textures.tatami(), timber: textures.timber(), plaster: textures.plaster(), washi: textures.washi(), cloth: textures.cloth(), print: textures.print() };
  const standard = options => inRoom(new THREE.MeshStandardMaterial({ vertexColors: true, ...options }));
  const wood = standard({ map: maps.timber, bumpMap: maps.timber, bumpScale: .6, roughness: .52 });
  const mat = standard({ map: maps.tatami, bumpMap: maps.tatami, bumpScale: 1.2, roughness: .82 });
  const wall = standard({ map: maps.plaster, bumpMap: maps.plaster, bumpScale: 1, roughness: .96 });
  const fabric = standard({ map: maps.cloth, bumpMap: maps.cloth, bumpScale: .8, roughness: .95 });
  const satin = standard({ roughness: .42 });
  const gloss = standard({ roughness: .1, metalness: .25 });
  const paper = inRoom(new THREE.MeshStandardMaterial({ map: maps.washi, emissiveMap: maps.washi, emissive: 0xffffff, color: 0xd8d4c8, roughness: .95 }));
  const shade = new THREE.MeshStandardMaterial({ map: maps.washi, emissiveMap: maps.washi, emissive: 0xffb469, color: 0xd9d3c4, roughness: .95, side: THREE.DoubleSide });
  const acrylic = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .04, transparent: true, opacity: .09, depthWrite: false });
  const view = outside();
  const add = (mesh, { cast = true, receive = true } = {}) => { mesh.castShadow = cast; mesh.receiveShadow = receive; group.add(mesh); return mesh; };

  const timberBatch = new Batch([600, 200]), matBatch = new Batch([128, 128]), wallBatch = new Batch([400, 400]), clothBatch = new Batch([12, 12]);
  const plain = new Batch([100, 100]), shiny = new Batch([100, 100]), paperBatch = new Batch([300, 300]), clear = new Batch([100, 100]);
  const cedar = 0xc9a273, dark = 0x5a3d28, cream = 0xefe9da;

  // Ten mats with their dark cloth borders.
  const L = 1760, W = 880, edge = 0x25392f;
  const lay = (x, z, along) => {
    const w = along ? L : W, d = along ? W : L;
    const ax = Math.max(x, x0), az = Math.max(z, z0), bx = Math.min(x + w, x1), bz = Math.min(z + d, z1);
    if (bx - ax < 20 || bz - az < 20) return;
    const g = new THREE.PlaneGeometry(bx - ax - 2, bz - az - 2); g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = p.getX(i) / 128, b = p.getZ(i) / 128; uv.setXY(i, along ? b : a, along ? a : b); }
    matBatch.put(g, [0xffffff, 0xf7f8ea, 0xfffaf0][Math.round(Math.abs(x * 7 + z * 3)) % 3], new THREE.Matrix4().setPosition((ax + bx) / 2, floor, (az + bz) / 2));
    for (const side of [0, 1]) {
      if (along) clothBatch.box(ax, floor - 1, side ? z + d - 31 : z + 1, bx - ax, 4, 30, edge);
      else clothBatch.box(side ? x + w - 31 : x + 1, floor - 1, az, 30, 4, bz - az, edge);
    }
  };
  lay(x0, z0, true); lay(x0 + L, z0, true); lay(x0 + 2 * L, z0, false); lay(x0, z0 + W, false); lay(x0 + W, z0 + W, true);
  lay(x0 + W, z0 + 2 * W, true); lay(x0 + 2 * L, z0 + 2 * W, false); lay(x0 + W + L, z0 + W, false); lay(x0, z0 + 3 * W, true); lay(x0 + L, z0 + 3 * W, true);
  lay(x0 + 2 * L, z0 + 4 * W, false); lay(x0, z0 + 4 * W, true); lay(x0 + L, z0 + 4 * W, true);
  plain.box(x0, floor - 30, z0, x1 - x0, 28, z1 - z0, 0x3a2c20);

  // Walls, with an opening for the window, and a board ceiling.
  const H = ceiling - floor, t = 60;
  wallBatch.box(x0, floor, z0 - t, x1 - x0, H, t, cream).box(x1, floor, z0, t, H, z1 - z0, cream).box(x0, floor, z1, x1 - x0, H, t, cream);
  wallBatch.box(x0 - 140, floor, z0, 140, H, WINDOW.z0 - z0, cream).box(x0 - 140, floor, WINDOW.z1, 140, H, z1 - WINDOW.z1, cream);
  wallBatch.box(x0 - 140, WINDOW.y1, WINDOW.z0, 140, ceiling - WINDOW.y1, WINDOW.z1 - WINDOW.z0, cream).box(x0 - 140, floor, WINDOW.z0, 140, WINDOW.y0 - floor, WINDOW.z1 - WINDOW.z0, cream);
  for (let z = z0; z < z1; z += 455) { const d = Math.min(452, z1 - z); timberBatch.box(x0, ceiling, z, x1 - x0, 12, d, 0xd8bd95).box(x0, ceiling - 26, z - 12, x1 - x0, 26, 24, 0x8a6746); }
  // Posts, lintel rail and skirting.
  for (const [x, z] of [[x0, z0], [x1 - 90, z0], [x0, z1 - 90], [x1 - 90, z1 - 90], [455, z0]]) timberBatch.box(x, floor, z, 90, H, 90, cedar);
  timberBatch.box(x0, 1355, z0, x1 - x0, 90, 34, cedar).box(x1 - 34, 1355, z0, 34, 90, z1 - z0, cedar).box(x0, 1355, z1 - 34, x1 - x0, 90, 34, cedar);
  timberBatch.box(x0, floor, z0, x1 - x0, 45, 20, dark).box(x1 - 20, floor, z0, 20, 45, z1 - z0, dark);

  // Aluminium sash.
  const pane = (WINDOW.z1 - WINDOW.z0) / WINDOW.panes, sash = 0x9a9488;
  for (let i = 0; i <= WINDOW.panes; i++) plain.box(x0 - 50, WINDOW.y0, WINDOW.z0 + i * pane - WINDOW.mullion, 50, WINDOW.y1 - WINDOW.y0, WINDOW.mullion * 2, sash);
  plain.box(x0 - 50, WINDOW.rail - WINDOW.railHalf, WINDOW.z0, 50, WINDOW.railHalf * 2, WINDOW.z1 - WINDOW.z0, sash)
    .box(x0 - 60, WINDOW.y0 - 30, WINDOW.z0, 70, 34, WINDOW.z1 - WINDOW.z0, sash).box(x0 - 60, WINDOW.y1 - 4, WINDOW.z0, 70, 40, WINDOW.z1 - WINDOW.z0, sash);
  clear.box(x0 - 30, WINDOW.y0, WINDOW.z0, 4, WINDOW.y1 - WINDOW.y0, WINDOW.z1 - WINDOW.z0);
  for (let z = -1700; z < 2700; z += 110) plain.box(x0 - 900, -330, z, 22, 900, 14, 0x6f736f); // balcony
  plain.box(x0 - 912, 560, -1700, 46, 30, 4400, 0x7a7e7a).box(x0 - 1000, floor - 20, -2200, 860, 20, 5200, 0x77736b);
  // Linen curtains gathered at either end.
  for (const [start, end] of [[z0 + 110, WINDOW.z0 + 150], [WINDOW.z1 - 130, z1 - 110]]) {
    const columns = 90, g = new THREE.PlaneGeometry(1, WINDOW.y1 + 60 - floor - 25, columns, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + .5, fold = Math.sin(u * 46) * 26 + Math.sin(u * 19 + 1) * 12;
      p.setXYZ(i, x0 + 75 + fold, p.getY(i) + (WINDOW.y1 + 60 + floor + 25) / 2, start + (end - start) * u);
    }
    for (let i = 0, uv = g.attributes.uv; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 40, uv.getY(i) * 180);
    g.computeVertexNormals(); clothBatch.put(g, 0xe9e2d0);
  }
  timberBatch.box(x0 + 50, WINDOW.y1 + 50, z0 + 90, 36, 36, z1 - z0 - 180, dark);

  // Shoji on the back wall, glowing with the light of the room behind.
  for (let i = 0; i < 3; i++) {
    const w = 838, x = x0 + 92 + i * (w - 3), z = z0 + (i % 2 ? 44 : 20), y = floor + 24, h = 1355 - y;
    paperBatch.box(x + 20, y + 300, z + 8, w - 40, h - 320, 3);
    timberBatch.box(x, y, z, 34, h, 26, cedar).box(x + w - 34, y, z, 34, h, 26, cedar).box(x, y, z, w, 46, 26, cedar).box(x, y + h - 36, z, w, 36, 26, cedar)
      .box(x, y + 270, z, w, 36, 26, cedar).box(x + 30, y + 46, z + 6, w - 60, 226, 8, 0xb98f60);
    for (let k = 1; k < 4; k++) timberBatch.box(x + w * k / 4 - 4, y + 300, z + 10, 8, h - 330, 12, cedar);
    for (let k = 1; k < 7; k++) timberBatch.box(x + 30, y + 300 + (h - 330) * k / 7 - 4, z + 11, w - 60, 8, 12, cedar);
  }
  timberBatch.box(x0, floor, z0, 2605, 22, 90, cedar);

  // Bookshelf: books below, train cases and display boxes above.
  const pick = random(77), sx = 590, sw = 1120, sd = 300, sh = 1640, sz = z0 + 4, rows = 5;
  const walnut = 0x7b5537;
  timberBatch.box(sx, floor, sz, 24, sh, sd, walnut).box(sx + sw - 24, floor, sz, 24, sh, sd, walnut).box(sx, floor, sz, sw, sh, 8, 0x5d3f29).box(sx + sw / 2 - 10, floor, sz, 20, sh, sd - 4, walnut);
  const shelfY = Array.from({ length: rows + 1 }, (_, i) => floor + 50 + i * (sh - 74) / rows);
  for (const y of shelfY) timberBatch.box(sx, y, sz, sw, 24, sd, walnut);
  const spines = [0x8c3b2e, 0x2f4f63, 0xd9c9a3, 0x3f5a44, 0xc7873a, 0xe6dfd0, 0x51394a, 0x23303a, 0xb9b2a4, 0x6c7d86];
  const liveries = [[0xe9c21a, 0x303a40], [0xd5d9da, 0x2a5ca8], [0xf0ead8, 0xc13a2b], [0xd9dde0, 0x3b8f4f], [0xe2e5e6, 0xd9722a], [0x8f2b2a, 0xf0e6cf]];
  const model = (x, y, z, [body, band]) => {
    plain.box(x, y, z, 430, 5, 30, 0x54504a);
    for (let k = 0; k < 3; k++) {
      shiny.box(x + 8 + k * 139, y + 9, z + 6, 134, 21, 18.6, body).box(x + 9 + k * 139, y + 30, z + 7.5, 132, 3, 15.6, 0xa9acac);
      plain.box(x + 14 + k * 139, y + 19, z + 24.3, 122, 7, .6, 0x1d2327).box(x + 9 + k * 139, y + 14, z + 24.3, 132, 2.4, .7, band).box(x + 20 + k * 139, y + 5, z + 8, 110, 5, 15, 0x2b2b2b);
    }
  };
  for (let row = 0; row < rows; row++) for (const side of [0, 1]) {
    const y = shelfY[row] + 24, left = sx + 26 + side * (sw / 2 - 12), width = sw / 2 - 44, room = shelfY[row + 1] - y;
    if (row >= 2 && (row + side) % 2 === 0) {
      for (const [dz, k] of [[70, 0], [140, 1], [210, 2]]) model(left + 40, y + (2 - k) * 46 + 2, sz + dz, liveries[Math.floor(pick() * 6)]);
      for (const k of [0, 1]) plain.box(left + 30, y, sz + 60 + k * 70, 450, (2 - k) * 46, 60, 0x2f2c29);
      clear.box(left + 18, y, sz + 46, 476, 190, 214);
      continue;
    }
    for (let x = left; x < left + width - 40;) {
      const cases = row === 1 || pick() < .25, w = cases ? 46 : 14 + pick() * 26, h = cases ? 214 : 150 + pick() * Math.min(95, room - 175), d = cases ? 168 : 130 + pick() * 60;
      const tint = cases ? [0x2b3138, 0x39424a, 0x24333f][Math.floor(pick() * 3)] : spines[Math.floor(pick() * spines.length)];
      (cases ? shiny : plain).box(x, y, sz + 250 - d, w - 1, h, d, tint);
      if (cases) plain.box(x + 5, y + 120, sz + 250, w - 11, 70, .8, 0xe8e4d8).box(x + 5, y + 60, sz + 250, w - 11, 14, .8, liveries[Math.floor(pick() * 6)][0]);
      else plain.box(x + 2, y + h * .66, sz + 250, w - 5, h * .16, .6, 0xe6dcc0);
      x += w + (pick() < .05 ? 60 : 0);
    }
  }
  model(sx + 120, shelfY[rows] + 24, sz + 120, liveries[0]);

  // Low chest with a desk lamp, a controller and a print above.
  const cx = x1 - 400, cz = -160, top = floor + 440;
  timberBatch.box(cx, top - 26, cz, 396, 26, 1160, walnut).box(cx + 8, floor + 40, cz + 10, 380, top - floor - 66, 1140, 0x86603f);
  for (let k = 0; k < 3; k++) { timberBatch.box(cx - 6, floor + 60, cz + 24 + k * 374, 16, top - floor - 106, 364, walnut); plain.box(cx - 18, top - 210, cz + 156 + k * 374, 14, 10, 100, 0x3a3632); }
  plain.box(cx + 90, top, cz + 760, 220, 34, 160, 0x26282a).box(cx + 110, top + 34, cz + 790, 60, 6, 70, 0xb33a2c);
  for (let k = 0; k < 4; k++) plain.box(cx + 120 + k * 6, top + k * 26, cz + 960, 170, 25, 240 - k * 14, spines[k + 2], .06 * k - .1);
  const lathe = (points, x, y, z, batch, tint, segments = 32) => batch.put(new THREE.LatheGeometry(points.map(([a, b]) => new THREE.Vector2(a, b)), segments), tint, new THREE.Matrix4().setPosition(x, y, z));
  const rod = (a, b, r, batch, tint) => {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), way = to.clone().sub(from);
    const g = new THREE.CylinderGeometry(r, r, way.length(), 10);
    batch.put(g, tint, new THREE.Matrix4().compose(from.add(to).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()), new THREE.Vector3(1, 1, 1)));
  };
  const { x: lx, z: lz } = DESK_LAMP;
  lathe([[0, 16], [70, 14], [78, 6], [78, 0]], lx + 90, top, lz, shiny, 0x2c3530);
  rod([lx + 90, top, lz], [lx + 110, top + 260, lz], 6, shiny, 0xa8925c); rod([lx + 110, top + 260, lz], [lx, top + 400, lz], 6, shiny, 0xa8925c);
  lathe([[16, 70], [40, 55], [88, -20], [84, -22], [36, 50]], lx, top + 340, lz, shiny, 0x2c4a3e);
  plain.box(x1 - 22, 480, 130, 20, 620, 450, 0x33261c);

  // Floor cushions.
  for (const [x, z, turn, tint] of [[-420, 1480, .12, 0x3f5573], [420, 1560, -.2, 0x8f5a3c]]) {
    const g = new THREE.BoxGeometry(540, 90, 540, 24, 6, 24), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 270, v = p.getZ(i) / 270, puff = (1 - u ** 4) * (1 - v ** 4), dimple = Math.exp(-(u * u + v * v) * 60) * 18;
      p.setXYZ(i, p.getX(i) * (1 - .05 * (1 - v * v)), (p.getY(i) * (.12 + .88 * puff ** .5)) - Math.sign(p.getY(i)) * dimple, p.getZ(i) * (1 - .05 * (1 - u * u)));
    }
    for (let i = 0, uv = g.attributes.uv; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 45, uv.getY(i) * 45);
    g.computeVertexNormals(); clothBatch.put(g, tint, new THREE.Matrix4().makeRotationY(turn).setPosition(x, floor + 44, z));
  }

  // Rubber plant by the window.
  const px = -1690, pz = -1230, leaves = [];
  lathe([[0, 0], [110, 0], [150, 250], [158, 262], [146, 262], [138, 232], [0, 230]], px, floor, pz, plain, 0xd8d2c4);
  for (let k = 0; k < 3; k++) {
    const turn = k * 2.1 + .4, lean = .1 + k * .07, high = 1180 - k * 210;
    const tip = [px + Math.cos(turn) * lean * high, floor + 230 + high, pz + Math.sin(turn) * lean * high];
    rod([px + Math.cos(turn) * 20, floor + 225, pz + Math.sin(turn) * 20], tip, 7, plain, 0x5b4632);
    for (let i = 0; i < 13; i++) { const f = .25 + .75 * i / 12; leaves.push([px + (tip[0] - px) * f, floor + 230 + high * f, pz + (tip[2] - pz) * f, i * 2.4 + k, 1.2 - f * .9, .75 + pick() * .45]); }
  }
  const leaf = new THREE.PlaneGeometry(1, 1, 4, 8);
  for (let i = 0, p = leaf.attributes.position; i < p.count; i++) {
    const v = p.getY(i) + .5, u = p.getX(i) * 2, half = 52 * Math.sin(Math.PI * v ** .8) ** .8;
    p.setXYZ(i, u * half, -Math.abs(u) * -12 - v * v * 46, v * 230 + 20);
  }
  leaf.computeVertexNormals();
  const foliage = new THREE.InstancedMesh(leaf, inRoom(new THREE.MeshStandardMaterial({ color: 0x35552f, roughness: .3, side: THREE.DoubleSide })), leaves.length);
  const pose = new THREE.Object3D(); pose.rotation.order = "YXZ";
  leaves.forEach(([x, y, z, turn, droop, size], i) => { pose.position.set(x, y, z); pose.rotation.set(droop - .9, turn, 0); pose.scale.setScalar(size); pose.updateMatrix(); foliage.setMatrixAt(i, pose.matrix); });

  // Paper lantern on wire legs, and the ceiling light.
  const ball = new THREE.SphereGeometry(LANTERN.r, 48, 40), bp = ball.attributes.position;
  for (let i = 0; i < bp.count; i++) { const v = bp.getY(i) / LANTERN.r, k = 1 + .012 * Math.cos(v * 60); bp.setXYZ(i, bp.getX(i) * k, bp.getY(i) * .92, bp.getZ(i) * k); }
  ball.computeVertexNormals(); ball.translate(LANTERN.x, LANTERN.y, LANTERN.z);
  for (let k = 0; k < 3; k++) { const a = k * 2.094 + .5; rod([LANTERN.x + Math.cos(a) * 60, LANTERN.y - 150, LANTERN.z + Math.sin(a) * 60], [LANTERN.x + Math.cos(a) * 190, floor, LANTERN.z + Math.sin(a) * 190], 5, plain, 0x23211f); }
  const pendant = new THREE.CylinderGeometry(250, 250, 60, 48); pendant.translate(100, ceiling - 62, 250);
  const bulb = new THREE.SphereGeometry(34, 16, 12); bulb.translate(lx, top + 345, lz);
  const glowing = new THREE.Mesh(mergeGeometries([ball, bulb]), shade), overhead = new THREE.Mesh(pendant, paper);
  timberBatch.box(-165, ceiling - 34, -15, 530, 30, 530, dark);

  const picture = new THREE.Mesh(new THREE.PlaneGeometry(422, 592), new THREE.MeshStandardMaterial({ map: maps.print, roughness: .35 }));
  picture.rotation.y = -Math.PI / 2; picture.position.set(x1 - 24, 790, 355);

  const sky = new THREE.Mesh(new THREE.PlaneGeometry(22000, 12000), view); sky.rotation.y = Math.PI / 2; sky.position.set(-6800, 300, 300);
  add(sky, { cast: false, receive: false });
  add(matBatch.mesh(mat), { cast: false }); add(wallBatch.mesh(wall), { cast: false }); add(paperBatch.mesh(paper), { cast: false });
  add(timberBatch.mesh(wood)); add(plain.mesh(satin)); add(shiny.mesh(gloss)); add(clothBatch.mesh(fabric)); fabric.side = THREE.DoubleSide;
  add(foliage); add(glowing, { cast: false }); add(overhead, { cast: false }); add(picture, { cast: false });
  add(clear.mesh(acrylic), { cast: false, receive: false });

  let table = null;
  const room = {
    group,
    // The table is built to suit the baseboard and stays inside its fascia.
    setBoard({ width, depth }) {
      if (table) { group.remove(table); table.geometry.dispose(); }
      const w = width - 50, d = depth - 50, batch = new Batch([600, 200]), leg = 78, tint = 0xb98d5f;
      const planks = Math.round(d / 190), each = d / planks;
      for (let i = 0; i < planks; i++) batch.box(-w / 2, TABLE_TOP - 32, -d / 2 + i * each, w, 32, each - 1.5, tint);
      for (const s of [-1, 1]) {
        batch.box(-w / 2 + 70, TABLE_TOP - 112, s * (d / 2 - 84) - 14, w - 140, 80, 28, tint).box(s * (w / 2 - 84) - 14, TABLE_TOP - 112, -d / 2 + 70, 28, 80, d - 140, tint);
        for (const r of width > 2000 ? [-1, 0, 1] : [-1, 1]) batch.box(r * (w / 2 - 100) - leg / 2, floor, s * (d / 2 - 100) - leg / 2, leg, TABLE_TOP - 32 - floor, leg, tint);
      }
      table = batch.mesh(wood); group.add(table);
      shared.uTable.value.set(width, depth, 0, 0);
    },
    setSky(state) {
      const day = Math.min(1, (state.sky[1]) / 2.5);
      shared.uDay.value = day;
      view.uniforms.sky.value.set(...state.sky).multiplyScalar(1.05);
      view.uniforms.sun.value.set(...state.sun).multiplyScalar(state.isSun ? state.sunI : 0);
      view.uniforms.night.value = smooth(1.2, .1, state.sky[1]);
      paper.emissive.setRGB(...state.shoji); paper.emissiveIntensity = .85;
      shade.emissiveIntensity = 1.5 * state.lamp;
    },
    dispose() {
      group.traverse(item => { item.geometry?.dispose(); item.dispose?.(); });
      for (const item of [wood, mat, wall, fabric, satin, gloss, paper, shade, acrylic, view, foliage.material, picture.material, ...Object.values(maps)]) item.dispose();
    },
  };
  return room;
}
