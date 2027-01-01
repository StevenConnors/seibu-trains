import * as THREE from "three";
import { ROOM, WINDOW, LANTERN, DESK_LAMP, clamp, smooth } from "./space.js";
import { skyAt, LAMP_KEY } from "./sky.js";

const DEPTH_RANGE = 5200, LIGHT_DISTANCE = 2600, WIDE = 2350;

// Two directional lights share one sun. Light 0 carries the colour and a shadow map fitted
// to the subject; light 1 adds no light, only a fixed map of the whole room, and its colour
// slots carry (is the sun, tan of the source's angular radius, filter taps). Replacing the stock chunk
// lets every material in the scene, whoever made it, use both plus the window's own shadow.
function patchChunks(film) {
  const chunk = THREE.ShaderChunk;
  if (chunk.stageSun) return;
  chunk.stageSun = "1";
  const f = n => Number(n).toFixed(4);
  chunk.shadowmap_pars_fragment += /* glsl */`
${film ? "#define STAGE_FILM" : ""}
#if NUM_DIR_LIGHTS == 2
float stageBar( float x, float half_, float w ) { return smoothstep( half_ + w, half_ - w, abs( x ) ) * min( 1.0, half_ / w ); }
float stageWindow( vec3 p, vec3 toSun, float spread ) {
  if ( toSun.x > -0.01 ) return 0.0;
  float t = ( ${f(ROOM.x0)} - p.x ) / toSun.x;
  if ( t < 0.0 ) return 1.0;
  vec3 q = p + toSun * t;
  float w = t * spread + 1.5;
  float open = smoothstep( ${f(WINDOW.z0)} - w, ${f(WINDOW.z0)} + w, q.z ) * smoothstep( ${f(WINDOW.z1)} + w, ${f(WINDOW.z1)} - w, q.z )
    * smoothstep( ${f(WINDOW.y0)} - w, ${f(WINDOW.y0)} + w, q.y ) * smoothstep( ${f(WINDOW.y1)} + w, ${f(WINDOW.y1)} - w, q.y );
  float pane = ${f((WINDOW.z1 - WINDOW.z0) / WINDOW.panes)};
  float m = mod( q.z - ${f(WINDOW.z0)} + pane * 0.5, pane ) - pane * 0.5;
  open *= 1.0 - stageBar( m, ${f(WINDOW.mullion)}, w );
  open *= 1.0 - stageBar( q.y - ${f(WINDOW.rail)}, ${f(WINDOW.railHalf)}, w );
  return open;
}
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2
// Percentage-closer soft shadows: the penumbra grows with the height of the caster.
float stagePcss( sampler2D map, vec4 coord, vec2 mapSize, float bias, float range, float extent, float spread, float slope, int taps ) {
  vec3 c = coord.xyz;
  if ( c.z > 1.0 || any( lessThan( c.xy, vec2( 0.0 ) ) ) || any( greaterThan( c.xy, vec2( 1.0 ) ) ) ) return 1.0;
  float texel = extent / mapSize.x;
  float noise = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831853;
  float search = clamp( 90.0 * spread, texel * 3.2, texel * 16.0 );
  float blockers = 0.0, depth = 0.0;
  for ( int i = 0; i < taps / 2; i ++ ) {
    float r = sqrt( ( float( i ) + 0.5 ) / float( taps / 2 ) ), a = float( i ) * 2.3999632 + noise;
    float d = unpackRGBAToDepth( texture2D( map, c.xy + vec2( cos( a ), sin( a ) ) * r * search / extent ) );
    if ( d < c.z + bias - r * search * slope / range ) { blockers += 1.0; depth += d; }
  }
  if ( blockers < 0.5 ) return 1.0;
  if ( blockers > float( taps / 2 ) - 0.5 && taps < 24 ) return 0.0;
  float radius = clamp( ( c.z - depth / blockers ) * range * spread, texel * 2.2, texel * 16.0 );
  float lit = 0.0;
  for ( int i = 0; i < taps; i ++ ) {
    float r = sqrt( ( float( i ) + 0.5 ) / float( taps ) ), a = float( i ) * 2.3999632 + noise;
    float d = unpackRGBAToDepth( texture2D( map, c.xy + vec2( cos( a ), sin( a ) ) * r * radius / extent ) );
    lit += step( c.z + bias - r * radius * slope / range, d );
  }
  return lit / float( taps );
}
#ifdef STAGE_FILM
// One filter for both maps and a fixed number of taps, with nothing wasted on paths not taken.
float stageShadow( float spread, float slope, int taps ) {
  vec2 e = abs( vDirectionalShadowCoord[ 0 ].xy - 0.5 ) * 2.0;
  float noise = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
  bool far = max( e.x, e.y ) > 0.86 + 0.1 * noise;
  vec3 c = far ? vDirectionalShadowCoord[ 1 ].xyz : vDirectionalShadowCoord[ 0 ].xyz;
  float extent = far ? directionalLightShadows[ 1 ].shadowRadius : directionalLightShadows[ 0 ].shadowRadius;
  float bias = far ? directionalLightShadows[ 1 ].shadowBias : directionalLightShadows[ 0 ].shadowBias;
  float texel = extent / directionalLightShadows[ 0 ].shadowMapSize.x, tilt = slope / ${DEPTH_RANGE}.0;
  float search = clamp( 90.0 * spread, texel * 3.2, texel * 16.0 ), blockers = 0.0, depth = 0.0, lit = 0.0;
  noise *= 6.2831853;
  for ( int i = 0; i < 4; i ++ ) {
    float r = sqrt( ( float( i ) + 0.5 ) / 4.0 ) * search, a = float( i ) * 2.3999632 + noise;
    vec2 uv = c.xy + vec2( cos( a ), sin( a ) ) * r / extent;
    float d = unpackRGBAToDepth( far ? texture2D( directionalShadowMap[ 1 ], uv ) : texture2D( directionalShadowMap[ 0 ], uv ) ), hit = step( d, c.z + bias - r * tilt );
    blockers += hit; depth += d * hit;
  }
  float radius = clamp( ( c.z - depth / max( blockers, 1.0 ) ) * ${DEPTH_RANGE}.0 * spread, texel * 2.2, texel * 16.0 );
  for ( int i = 0; i < 9; i ++ ) {
    float r = sqrt( ( float( i ) + 0.5 ) / 9.0 ) * radius, a = float( i ) * 2.3999632 + noise;
    vec2 uv = c.xy + vec2( cos( a ), sin( a ) ) * r / extent;
    lit += step( c.z + bias - r * tilt, unpackRGBAToDepth( far ? texture2D( directionalShadowMap[ 1 ], uv ) : texture2D( directionalShadowMap[ 0 ], uv ) ) );
  }
  return blockers < 0.5 || c.z > 1.0 ? 1.0 : lit / 9.0;
}
#else
float stageShadow( float spread, float slope, int taps ) {
  vec2 e = abs( vDirectionalShadowCoord[ 0 ].xy - 0.5 ) * 2.0;
  float far = smoothstep( 0.84, 0.97, max( e.x, e.y ) );
  float near0 = directionalLightShadows[ 0 ].shadowRadius, near1 = directionalLightShadows[ 1 ].shadowRadius;
  float s = 0.0;
  if ( far < 1.0 ) s += ( 1.0 - far ) * stagePcss( directionalShadowMap[ 0 ], vDirectionalShadowCoord[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowBias, ${DEPTH_RANGE}.0, near0, spread, slope, taps );
  if ( far > 0.0 ) s += far * stagePcss( directionalShadowMap[ 1 ], vDirectionalShadowCoord[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowBias, ${DEPTH_RANGE}.0, near1, spread, slope, taps );
  return s;
}
#endif
#endif
#endif
`;
  // Soft ambient light comes from nine harmonics instead of a prefiltered-map lookup, which
  // costs several texture reads per pixel; so do reflections too rough to hold an image.
  const ibl = chunk.envmap_physical_pars_fragment, from = ibl.indexOf("vec3 getIBLIrradiance"), to = ibl.indexOf("vec3 getIBLRadiance"), after = ibl.indexOf("#ifdef USE_ANISOTROPY");
  if (from < 0 || to < from || after < to) throw new Error("three.js envmap chunk changed");
  chunk.envmap_physical_pars_fragment = `${ibl.slice(0, from)}
uniform vec3 lightProbe[ 9 ];
vec3 stageHarmonics( vec3 n ) {
  return max( vec3( 0.0 ), lightProbe[ 0 ] * 0.886227 + lightProbe[ 1 ] * 1.023328 * n.y + lightProbe[ 2 ] * 1.023328 * n.z + lightProbe[ 3 ] * 1.023328 * n.x
    + lightProbe[ 4 ] * 0.858086 * n.x * n.y + lightProbe[ 5 ] * 0.858086 * n.y * n.z + lightProbe[ 6 ] * ( 0.743125 * n.z * n.z - 0.247708 )
    + lightProbe[ 7 ] * 0.858086 * n.x * n.z + lightProbe[ 8 ] * 0.429043 * ( n.x * n.x - n.y * n.y ) );
}
vec3 getIBLIrradiance( const in vec3 normal ) { return stageHarmonics( inverseTransformDirection( normal, viewMatrix ) ) * envMapIntensity; }
vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
  #ifdef ENVMAP_TYPE_CUBE_UV
  vec3 r = reflect( - viewDir, normal );
  r = inverseTransformDirection( normalize( mix( r, normal, roughness * roughness ) ), viewMatrix );
  float soft = smoothstep( 0.58, 0.72, roughness );
  vec3 c = soft > 0.0 ? stageHarmonics( r ) * RECIPROCAL_PI * soft : vec3( 0.0 );
  ${film ? "c += bilinearCubeUV( envMap, r, clamp( floor( roughnessToMip( roughness ) + 0.5 ), cubeUV_m0, CUBEUV_MAX_MIP ) ) * ( 1.0 - soft );"
    : "if ( soft < 1.0 ) c += textureCubeUV( envMap, r, roughness ).rgb * ( 1.0 - soft );"}
  return c * envMapIntensity;
  #else
  return vec3( 0.0 );
  #endif
}
${ibl.slice(after)}`;
  const source = chunk.lights_fragment_begin.replace(/irradiance \+= getLightProbeIrradiance\([^;]*;/, "#ifndef USE_ENVMAP\n irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );\n#endif");
  chunk.lights_pars_begin = chunk.lights_pars_begin.replace("uniform vec3 lightProbe[ 9 ];", "#if ! ( defined( USE_ENVMAP ) && defined( STANDARD ) )\nuniform vec3 lightProbe[ 9 ];\n#endif");
  const start = source.indexOf("#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )");
  const end = source.indexOf("#if ( NUM_RECT_AREA_LIGHTS > 0 )");
  if (start < 0 || end < 0) throw new Error("three.js lights chunk changed");
  chunk.lights_fragment_begin = `${source.slice(0, start)}
#if NUM_DIR_LIGHTS == 2 && defined( RE_Direct )
{
  getDirectionalLightInfo( directionalLights[ 0 ], directLight );
  float stageSpread = directionalLights[ 1 ].color.g;
  float stageFacing = dot( geometryNormal, directLight.direction );
  if ( directionalLights[ 1 ].color.r > 0.5 ) {
    vec3 stageWorld = ( vec4( geometryPosition - viewMatrix[ 3 ].xyz, 0.0 ) * viewMatrix ).xyz;
    vec3 stageToSun = ( vec4( directLight.direction, 0.0 ) * viewMatrix ).xyz;
    directLight.color *= stageWindow( stageWorld, stageToSun, stageSpread );
  }
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 2
  if ( receiveShadow && stageFacing > 0.0 && directLight.color.r > 0.0001 ) {
    float stageSlope = min( sqrt( 1.0 - stageFacing * stageFacing ) / max( stageFacing, 0.05 ), 8.0 );
    directLight.color *= stageShadow( stageSpread, stageSlope, int( directionalLights[ 1 ].color.b + 0.5 ) ) * smoothstep( 0.0, 0.12, stageFacing );
  }
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
}
#else
${source.slice(start, end)}
#endif
${source.slice(end)}`;
}

// Radiance around the origin as nine spherical harmonics, in three.js LightProbe order.
function harmonics(renderer, scene) {
  const size = 32, target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType }), eye = new THREE.PerspectiveCamera(90, 1, 10, 9000);
  const data = new Uint16Array(size * size * 4), sums = Array.from({ length: 9 }, () => new THREE.Vector3()), old = renderer.getRenderTarget();
  const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), ray = new THREE.Vector3(), colour = new THREE.Vector3(); let weight = 0;
  for (const [look, up] of [[[1, 0, 0], [0, 1, 0]], [[-1, 0, 0], [0, 1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, 1]], [[0, 0, 1], [0, 1, 0]], [[0, 0, -1], [0, 1, 0]]]) {
    eye.up.set(...up); eye.lookAt(...look); eye.updateMatrixWorld(); eye.matrixWorld.extractBasis(x, y, z);
    renderer.setRenderTarget(target); renderer.render(scene, eye); renderer.readRenderTargetPixels(target, 0, 0, size, size, data);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const u = (i + .5) / size * 2 - 1, v = (j + .5) / size * 2 - 1, w = 4 / ((1 + u * u + v * v) ** 1.5 * size * size), k = (j * size + i) * 4;
      ray.copy(z).negate().addScaledVector(x, u).addScaledVector(y, v).normalize(); colour.set(...[0, 1, 2].map(c => THREE.DataUtils.fromHalfFloat(data[k + c]))); weight += w;
      const { x: a, y: b, z: c } = ray;
      [.282095, .488603 * b, .488603 * c, .488603 * a, 1.092548 * a * b, 1.092548 * b * c, .315392 * (3 * c * c - 1), 1.092548 * a * c, .546274 * (a * a - b * b)].forEach((value, n) => sums[n].addScaledVector(colour, value * w));
    }
  }
  renderer.setRenderTarget(old); target.dispose();
  return sums.map(sum => sum.multiplyScalar(4 * Math.PI / weight));
}

// The room's ambient light is a sum of four fixed light fields (window sky, sun bounce,
// lamps, shoji), each prefiltered once and then mixed by colour as the day goes on.
function bakeBasis(renderer) {
  const generator = new THREE.PMREMGenerator(renderer);
  const { x0, x1, z0, z1, floor, ceiling } = ROOM;
  const bake = ({ walls, top, base, board, lights }) => {
    const scene = new THREE.Scene(), root = new THREE.Group(), made = [];
    root.position.y = -60; scene.add(root);
    const basic = (rgb, side = THREE.DoubleSide) => { const m = new THREE.MeshBasicMaterial({ side, toneMapped: false }); m.color.setRGB(...rgb); made.push(m); return m; };
    const add = (w, h, x, y, z, rx, ry, rgb) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), basic(rgb)); made.push(mesh.geometry);
      mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, 0); root.add(mesh); return mesh;
    };
    const w = x1 - x0, d = z1 - z0, h = ceiling - floor, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, my = (floor + ceiling) / 2;
    add(w, d, mx, floor, mz, Math.PI / 2, 0, base); add(w, d, mx, ceiling, mz, Math.PI / 2, 0, top);
    add(d, h, x0, my, mz, 0, Math.PI / 2, walls); add(d, h, x1, my, mz, 0, Math.PI / 2, walls);
    add(w, h, mx, my, z0, 0, 0, walls); add(w, h, mx, my, z1, 0, 0, walls);
    add(950, 1500, 1150, 320, z0 + 300, 0, 0, walls.map(v => v * .45)); // bookshelf
    add(2400, 1500, 0, -30, 0, Math.PI / 2, 0, board);
    lights(add, root, basic);
    const target = generator.fromScene(scene, 0, 10, 9000); target.harmonics = harmonics(renderer, scene);
    made.forEach(item => item.dispose());
    return target;
  };
  const windowPanes = (add, top, bottom) => {
    const pane = (WINDOW.z1 - WINDOW.z0) / WINDOW.panes, split = 380;
    for (let i = 0; i < WINDOW.panes; i++) {
      const z = WINDOW.z0 + pane * (i + .5);
      add(pane - 50, WINDOW.y1 - split, x0 + 12, (WINDOW.y1 + split) / 2, z, 0, Math.PI / 2, top);
      add(pane - 50, split - WINDOW.y0, x0 + 12, (split + WINDOW.y0) / 2, z, 0, Math.PI / 2, bottom);
    }
  };
  const grey = v => [v, v * .985, v * .96];
  const fields = [
    bake({ walls: grey(.062), top: grey(.085), base: [.05, .045, .032], board: [.05, .05, .04], lights: add => windowPanes(add, [1, 1, 1], [.5, .5, .5]) }),
    bake({ walls: grey(.10), top: grey(.17), base: [.2, .17, .1], board: [.22, .2, .15], lights: add => { add(1100, 2600, -1600, floor + 5, 300, Math.PI / 2, 0, [.8, .68, .44]); add(1500, 2200, -1200, ceiling - 5, 300, Math.PI / 2, 0, [.3, .28, .25]); } }),
    bake({
      walls: [.022, .0168, .0112], top: [.033, .025, .0165], base: [.016, .0105, .005], board: [.010, .008, .005],
      lights(add, root, basic) {
        for (const [spot, r, v] of [[LANTERN, LANTERN.r, 1.5], [DESK_LAMP, 60, 3]]) {
          const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12), basic([v, v * .74, v * .47]));
          ball.position.set(spot.x, spot.y + 200, spot.z); root.add(ball);
        }
        add(900, 1300, 2000, 700, z0 + 8, 0, 0, [.12, .075, .035]);
      },
    }),
    bake({ walls: grey(.05), top: grey(.07), base: [.05, .045, .03], board: [.04, .04, .03], lights: add => add(2060, 1640, -650, 400, z0 + 10, 0, 0, [1, 1, 1]) }),
  ];
  generator.dispose();
  return fields;
}

// Casters that never move are drawn into a map of their own, only when the sun or the map's
// frame changes. Each frame starts from a copy of it and adds the casters that do move.
// Which is which is found by watching, so no module has to declare anything.
function createShadowCache(renderer, scene, lights) {
  const gl = renderer.getContext(), { shadowMap, properties } = renderer, draw = shadowMap.render;
  const seen = new Map(), moving = new Set(), stores = new Map(lights.map(light => [light, { target: null, stale: true }]));
  let fixed = [], movers = [], members = "";
  function sort() {
    fixed = []; movers = [];
    let sum = 0, count = 0, changed = false;
    scene.traverse(item => {
      if (!item.castShadow || !item.isMesh) return;
      const e = item.matrixWorld.elements, small = item.isInstancedMesh && item.instanceMatrix.count <= 16;
      const past = seen.get(item);
      if (!past) seen.set(item, { e: Float32Array.from(e), version: small ? item.instanceMatrix.version : 0 });
      else if (!moving.has(item)) {
        let moved = small && item.instanceMatrix.version !== past.version;
        for (let i = 0; i < 16 && !moved; i++) moved = Math.abs(e[i] - past.e[i]) > 1e-3;
        if (moved) { moving.add(item); changed = true; }
      }
      if (moving.has(item)) movers.push(item); else { fixed.push(item); sum += item.id; count++; }
    });
    const now = `${count}:${sum}`;
    if (changed || now !== members) {
      members = now; for (const store of stores.values()) store.stale = true;
      if (seen.size > (fixed.length + movers.length) * 2) { const live = new Set([...fixed, ...movers]); for (const item of seen.keys()) if (!live.has(item)) { seen.delete(item); moving.delete(item); } }
    }
  }
  const without = (items, run) => { for (const item of items) item.castShadow = false; try { run(); } finally { for (const item of items) item.castShadow = true; } };
  function copy(from, to) {
    const source = properties.get(from).__webglFramebuffer, target = properties.get(to).__webglFramebuffer, { width, height } = to;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, source);
    gl.blitFramebuffer(0, 0, width, height, 0, 0, width, height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, target);
  }
  shadowMap.render = function (list, root, camera) {
    if (root !== scene || !list.length) return draw.call(shadowMap, list, root, camera);
    sort();
    for (const light of list) {
      const store = stores.get(light), { shadow } = light;
      if (!store) { draw.call(shadowMap, [light], root, camera); continue; }
      if (store.stale) {
        const live = shadow.map;
        shadow.map = store.target; shadow.needsUpdate = true;
        without(movers, () => draw.call(shadowMap, [light], root, camera));
        store.target = shadow.map; shadow.map = live; shadow.needsUpdate = true; store.stale = false;
      }
      if (!shadow.needsUpdate) continue;
      const clear = renderer.clear;
      renderer.clear = () => copy(store.target, shadow.map);
      try { without(fixed, () => draw.call(shadowMap, [light], root, camera)); } finally { renderer.clear = clear; }
    }
  };
  return {
    forget(resized = false, only = null) {
      for (const [light, store] of stores) { if (only && light !== only) continue; store.stale = true; if (resized) { store.target?.dispose(); store.target = null; } }
    },
    dispose() { shadowMap.render = draw; for (const store of stores.values()) store.target?.dispose(); },
  };
}

export function createLighting(ctx) {
  patchChunks(ctx.capture ? ctx.quality !== "ultra" : ctx.quality === "film");
  const { scene, renderer, camera } = ctx;
  const group = new THREE.Group();
  const near = new THREE.DirectionalLight(0xffffff, 1), wide = new THREE.DirectionalLight(0xffffff, 1);
  for (const light of [near, wide]) {
    light.castShadow = true;
    light.shadow.camera.near = 1; light.shadow.camera.far = DEPTH_RANGE;
    light.shadow.autoUpdate = false;
    group.add(light, light.target);
  }
  const glow = new THREE.PointLight(0xffc28a, 0, 3600, 2);
  glow.position.set(LANTERN.x - 40, LANTERN.y + 30, LANTERN.z + 60);
  group.add(glow);

  const fields = bakeBasis(renderer);
  const { width, height } = fields[0];
  const env = new THREE.WebGLRenderTarget(width, height, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false, type: THREE.HalfFloatType, format: THREE.RGBAFormat, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false });
  env.texture.mapping = THREE.CubeUVReflectionMapping;
  const mix = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { t: { value: fields.map(field => field.texture) }, w: { value: fields.map(() => new THREE.Vector3()) } },
    vertexShader: "varying vec2 u; void main() { u = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }",
    fragmentShader: "uniform sampler2D t[4]; uniform vec3 w[4]; varying vec2 u; void main() { gl_FragColor = vec4( texture2D( t[0], u ).rgb * w[0] + texture2D( t[1], u ).rgb * w[1] + texture2D( t[2], u ).rgb * w[2] + texture2D( t[3], u ).rgb * w[3], 1.0 ); }",
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mix); quad.frustumCulled = false;
  const quadScene = new THREE.Scene(); quadScene.add(quad);
  const quadCamera = new THREE.OrthographicCamera();
  scene.environment = env.texture;
  const probe = new THREE.LightProbe(); group.add(probe);

  const cache = createShadowCache(renderer, scene, [near, wide]);
  const direction = new THREE.Vector3(), exact = new THREE.Vector3(), held = { centre: new THREE.Vector3(1e9, 0, 0), radius: 0, part: new THREE.Vector3() }, right = new THREE.Vector3(), up = new THREE.Vector3(), centre = new THREE.Vector3(), forward = new THREE.Vector3();
  const lighting = { group, state: null, wideEvery: 1 };
  let frame = 0, lastHour = null, mapSize = 0;

  function place(light, target, radius) {
    // Move in whole texels so shadow edges hold still while the camera travels.
    right.set(0, 1, 0).cross(direction).normalize(); up.copy(direction).cross(right);
    const texel = radius * 2 / mapSize, d = target.dot(direction);
    const a = Math.round(target.dot(right) / texel) * texel, b = Math.round(target.dot(up) / texel) * texel;
    light.target.position.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(direction, d);
    light.position.copy(light.target.position).addScaledVector(direction, LIGHT_DISTANCE);
    light.target.updateMatrixWorld(); light.updateMatrixWorld();
    const view = light.shadow.camera;
    if (view.right !== radius) { view.left = view.bottom = -radius; view.right = view.top = radius; view.updateProjectionMatrix(); }
    light.shadow.normalBias = texel * 1.6;
    light.shadow.bias = -(.12 + texel * .6) / DEPTH_RANGE;
    light.shadow.radius = radius * 2; // read as the map's extent in mm by stagePcss
  }

  lighting.setQuality = ({ shadowSize, taps, wideEvery }) => {
    lighting.wideEvery = wideEvery;
    wide.color.b = taps;
    if (shadowSize !== mapSize) {
      mapSize = shadowSize;
      for (const light of [near, wide]) { light.shadow.mapSize.set(mapSize, mapSize); light.shadow.map?.dispose(); light.shadow.map = null; }
      cache.forget(true);
    }
    frame = 0;
  };

  lighting.setHour = hour => {
    if (hour === lastHour) return;
    lastHour = hour;
    const sky = lighting.state = skyAt(hour);
    const el = sky.el * Math.PI / 180, az = sky.az * Math.PI / 180;
    if (sky.isSun) exact.set(-Math.cos(el) * Math.cos(az), Math.sin(el), -Math.cos(el) * Math.sin(az));
    else exact.set(LANTERN.x, 1500, LANTERN.z - 200).normalize();
    // Steps of a twentieth of a degree are invisible and spare the cached shadow maps.
    if (exact.distanceTo(direction) > 9e-4) { direction.copy(exact); cache.forget(); }
    const lampKey = sky.isSun ? 0 : smooth(0, .8, sky.lamp - .34) * LAMP_KEY;
    near.color.setRGB(...sky.sun); near.intensity = sky.isSun ? sky.sunI : lampKey;
    if (!sky.isSun) near.color.setRGB(1, .77, .54);
    wide.color.r = sky.isSun ? 1 : 0; wide.color.g = sky.isSun ? .0048 : .035;
    glow.intensity = 90000 * sky.lamp;
    const weights = mix.uniforms.w.value;
    weights[0].set(...sky.sky); weights[1].set(...sky.bounce).multiplyScalar(sky.bounceI);
    weights[2].setScalar(sky.lamp); weights[3].set(...sky.shoji);
    probe.sh.coefficients.forEach((sum, n) => { sum.set(0, 0, 0); fields.forEach((field, k) => sum.add(held.part.copy(field.harmonics[n]).multiply(weights[k]))); });
    const old = renderer.getRenderTarget();
    renderer.setRenderTarget(env); renderer.render(quadScene, quadCamera); renderer.setRenderTarget(old);
  };

  // `focus` is what the camera looks at; the near map covers it and the ground in between.
  lighting.frame = focus => {
    camera.getWorldDirection(forward);
    const distance = camera.position.distanceTo(focus);
    const lens = Math.tan(camera.fov * Math.PI / 360) * Math.max(camera.aspect, 1);
    const wanted = clamp(distance * lens * 1.7 + 70, 170, 1700);
    const radius = 170 * 2 ** (Math.ceil(Math.log2(wanted / 170) * 2) / 2);
    centre.copy(camera.position).addScaledVector(forward, Math.max(distance * .9, radius * .8));
    centre.y = clamp(centre.y, -7, 80);
    // Hold the map still until the view has clearly left it, so its fixed casters can be reused.
    if (radius > held.radius || radius < held.radius * .6 || centre.distanceTo(held.centre) > held.radius * .2) { held.centre.copy(centre); held.radius = radius; cache.forget(false, near); }
    place(near, held.centre, held.radius); near.shadow.needsUpdate = true;
    centre.set(0, 0, 0); place(wide, centre, WIDE);
    if (frame++ % lighting.wideEvery === 0) wide.shadow.needsUpdate = true;
  };

  lighting.forgetShadows = () => cache.forget();
  lighting.dispose = () => {
    cache.dispose();
    fields.forEach(field => field.dispose()); env.dispose(); mix.dispose(); quad.geometry.dispose();
    near.dispose(); wide.dispose(); glow.dispose();
    if (scene.environment === env.texture) scene.environment = null;
  };
  return lighting;
}
