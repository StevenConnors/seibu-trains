import * as THREE from "three";

// HDR pipeline: MSAA scene > ground-truth ambient occlusion > macro-lens depth of field
// > bloom > AgX grade > FXAA. Distances are millimetres throughout.
const HEAD = /* glsl */`
precision highp float; precision highp sampler2D;
varying vec2 vUv;
uniform vec2 near_far;
float viewDepth( float d ) { return near_far.x * near_far.y / ( near_far.y - d * ( near_far.y - near_far.x ) ); }
`;

const AO = /* glsl */`
uniform sampler2D tDepth; uniform vec2 size; uniform vec2 lens; uniform float radius;
#define PI 3.14159265
vec3 at( vec2 uv ) { float z = viewDepth( texture2D( tDepth, uv ).x ); return vec3( ( uv * 2.0 - 1.0 ) * lens * z, -z ); }
vec3 normalAt( vec2 uv, vec3 p ) {
  vec2 px = 1.0 / size;
  vec3 r = at( uv + vec2( px.x, 0.0 ) ) - p, l = p - at( uv - vec2( px.x, 0.0 ) );
  vec3 t = at( uv + vec2( 0.0, px.y ) ) - p, b = p - at( uv - vec2( 0.0, px.y ) );
  return normalize( cross( abs( r.z ) < abs( l.z ) ? r : l, abs( t.z ) < abs( b.z ) ? t : b ) );
}
void main() {
  vec3 P = at( vUv );
  float far = -P.z;
  // At room distance a wider radius stands in for detail smaller than a pixel.
  float reach = radius * max( 1.0, far / 900.0 );
  float span = min( reach / ( lens.y * far ) * 0.5 * size.y, size.y * 0.13 );
  if ( span < 1.5 || far > near_far.y * 0.45 ) { gl_FragColor = vec4( 1.0, far, 0.0, 1.0 ); return; }
  reach = span * 2.0 / size.y * lens.y * far;
  vec3 N = normalAt( vUv, P ), V = normalize( -P );
  P += N * far * 0.0006;
  ivec2 cell = ivec2( gl_FragCoord.xy ) & 3;
  float turn = float( ( cell.x * 5 + cell.y * 7 + ( cell.x ^ cell.y ) * 3 ) & 15 ) / 16.0;
  float jitter = float( ( cell.x * 3 + cell.y * 9 + 5 ) & 15 ) / 16.0;
  float seen = 0.0;
  for ( int s = 0; s < SLICES; s ++ ) {
    float phi = ( float( s ) + turn ) * PI / float( SLICES );
    vec3 dir = vec3( cos( phi ), sin( phi ), 0.0 );
    vec3 ortho = dir - dot( dir, V ) * V, axis = normalize( cross( dir, V ) );
    vec3 flat_ = N - axis * dot( N, axis );
    float len = length( flat_ ), cosN = clamp( dot( flat_, V ) / max( len, 1e-4 ), 0.0, 1.0 );
    float n = sign( dot( ortho, flat_ ) ) * acos( cosN );
    vec2 low = vec2( cos( n + PI * 0.5 ), cos( n - PI * 0.5 ) ), top = low;
    for ( int k = 0; k < STEPS; k ++ ) {
      float t = ( float( k ) + jitter + 0.1 ) / float( STEPS ); t *= t;
      vec2 o = dir.xy * ( t * span + 1.0 ) / size;
      vec3 a = at( vUv + o ) - P, b = at( vUv - o ) - P;
      vec2 d = vec2( length( a ), length( b ) );
      vec2 fade = clamp( 1.25 - d / reach, 0.0, 1.0 );
      top = max( top, mix( low, vec2( dot( a, V ), dot( b, V ) ) / max( d, 1e-4 ), fade ) );
    }
    float h0 = -acos( clamp( top.y, -1.0, 1.0 ) ), h1 = acos( clamp( top.x, -1.0, 1.0 ) ), sn = sin( n );
    seen += len * ( cosN + 2.0 * h0 * sn - cos( 2.0 * h0 - n ) + cosN + 2.0 * h1 * sn - cos( 2.0 * h1 - n ) ) * 0.25;
  }
  gl_FragColor = vec4( clamp( seen / float( SLICES ), 0.02, 1.0 ), far, 0.0, 1.0 );
}`;

const AO_BLUR = /* glsl */`
uniform sampler2D tAO; uniform vec2 size;
void main() {
  float z = texture2D( tAO, vUv ).y, sum = 0.0, weight = 0.0;
  for ( int y = -2; y <= 2; y ++ ) for ( int x = -2; x <= 2; x ++ ) {
    vec2 s = texture2D( tAO, vUv + vec2( x, y ) / size ).xy;
    float w = ( abs( x ) == 2 ? 0.5 : 1.0 ) * ( abs( y ) == 2 ? 0.5 : 1.0 ) * max( 1e-4, 1.0 - abs( s.y - z ) / ( z * 0.012 ) );
    sum += s.x * w; weight += w;
  }
  gl_FragColor = vec4( sum / weight, z, 0.0, 1.0 );
}`;

// Colour with occlusion applied, signed blur radius (px, full size; negative in front) in alpha.
const PREPARE = /* glsl */`
uniform sampler2D tColor, tDepth, tAO; uniform vec2 aoSize; uniform float aoAmount, focus, cocScale, maxCoc;
void main() {
  vec3 c = texture2D( tColor, vUv ).rgb;
  // One undefined pixel would spread into a dark disc once blurred.
  if ( isnan( c.r + c.g + c.b ) ) c = texture2D( tColor, vUv + 2.0 / vec2( textureSize( tColor, 0 ) ) ).rgb;
  if ( isnan( c.r + c.g + c.b ) ) c = vec3( 0.2 );
  c = clamp( c, 0.0, 60.0 );
  float z = viewDepth( texture2D( tDepth, vUv ).x );
  float ao = 1.0;
  #ifdef USE_AO
  // Depth-aware upsample keeps occlusion off silhouettes.
  vec2 f = vUv * aoSize - 0.5, b = floor( f ); f -= b;
  float sum = 0.0, weight = 0.0;
  for ( int y = 0; y < 2; y ++ ) for ( int x = 0; x < 2; x ++ ) {
    vec2 s = texture2D( tAO, ( b + vec2( x, y ) + 0.5 ) / aoSize ).xy;
    float w = ( x == 0 ? 1.0 - f.x : f.x ) * ( y == 0 ? 1.0 - f.y : f.y ) / ( 0.002 + abs( s.y - z ) / z ) + 1e-5;
    sum += s.x * w; weight += w;
  }
  ao = pow( sum / weight, aoAmount );
  // Occlusion only dims ambient light: sunlit and glowing pixels keep most of theirs.
  float lum = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  ao = mix( ao, 1.0, smoothstep( 1.2, 6.0, lum ) * 0.75 );
  #endif
  vec3 albedo = clamp( c / ( max( max( c.r, c.g ), c.b ) + 1e-4 ), 0.0, 1.0 ) * 0.55;
  vec3 tint = max( vec3( ao ), ( ( ao * ( 2.0404 * albedo - 0.3324 ) - ( 4.7951 * albedo - 0.6417 ) ) * ao + ( 2.7552 * albedo + 0.6903 ) ) * ao );
  float coc = clamp( ( z - focus ) / z * cocScale, -maxCoc, maxCoc );
  gl_FragColor = vec4( c * tint, coc );
}`;

const HALVE = /* glsl */`
uniform sampler2D tColor; uniform vec2 size;
void main() {
  vec2 px = 0.5 / size; vec3 sum = vec3( 0.0 ); float w = 0.0, coc = 0.0, best = 1e9;
  for ( int i = 0; i < 4; i ++ ) {
    vec4 s = texture2D( tColor, vUv + vec2( i % 2 == 0 ? -0.5 : 0.5, i < 2 ? -0.5 : 0.5 ) * px );
    float k = 1.0 / ( 1.0 + max( s.r, max( s.g, s.b ) ) * 0.25 );
    sum += s.rgb * k; w += k;
    if ( s.a < best ) { best = s.a; coc = s.a; }
  }
  gl_FragColor = vec4( sum / w, coc * 0.5 );
}`;

// Largest foreground blur around each tile, so a sharp pixel knows what may spill over it.
const TILE = /* glsl */`
uniform sampler2D tHalf; uniform vec2 size;
void main() {
  float m = 0.0;
  for ( int y = 0; y < 8; y ++ ) for ( int x = 0; x < 8; x ++ )
    m = max( m, -texture2D( tHalf, vUv + ( vec2( x, y ) - 3.5 ) / 8.0 / size ).a );
  gl_FragColor = vec4( m );
}`;
const DILATE = /* glsl */`
uniform sampler2D tTile; uniform vec2 size;
void main() {
  float m = 0.0;
  for ( int y = -REACH; y <= REACH; y ++ ) for ( int x = -REACH; x <= REACH; x ++ ) m = max( m, texture2D( tTile, vUv + vec2( x, y ) / size ).r );
  gl_FragColor = vec4( m );
}`;

const BOKEH = /* glsl */`
uniform sampler2D tHalf, tNear; uniform vec2 size;
void main() {
  vec4 centre = texture2D( tHalf, vUv );
  float own = abs( centre.a ), spill = texture2D( tNear, vUv ).r, R = max( own, spill );
  if ( R < 0.35 ) { gl_FragColor = vec4( centre.rgb, 0.0 ); return; }
  float noise = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
  vec3 sum = centre.rgb; float total = 1.0, over = 0.0;
  for ( int i = 0; i < TAPS; i ++ ) {
    float r = sqrt( ( float( i ) + noise ) / float( TAPS ) ) * R, a = float( i ) * 2.3999632 + noise * 6.2831853;
    vec4 s = texture2D( tHalf, vUv + vec2( cos( a ), sin( a ) ) * r / size );
    float reach = abs( s.a );
    if ( s.a > centre.a ) reach = min( reach, own * 1.6 );
    float m = smoothstep( r - 0.6, r + 0.6, reach );
    sum += mix( sum / total, s.rgb, m ); total += 1.0;
    if ( s.a < -0.35 && s.a < centre.a - 0.3 ) over += m;
  }
  gl_FragColor = vec4( sum / total, max( smoothstep( 0.35, 1.0, own ), min( 1.0, over / float( TAPS ) * 1.6 ) ) );
}`;
const BOKEH_SOFTEN = /* glsl */`
uniform sampler2D tBokeh; uniform vec2 size;
void main() {
  vec4 sum = vec4( 0.0 ); float w = 0.0; vec4 c = texture2D( tBokeh, vUv );
  for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
    vec4 s = texture2D( tBokeh, vUv + vec2( x, y ) / size );
    float k = ( x == 0 ? 2.0 : 1.0 ) * ( y == 0 ? 2.0 : 1.0 ) * ( 1.02 - abs( s.a - c.a ) );
    sum += s * k; w += k;
  }
  gl_FragColor = sum / w;
}`;
const COMBINE = /* glsl */`
uniform sampler2D tColor, tBokeh;
void main() {
  vec4 c = texture2D( tColor, vUv );
  #ifdef USE_DOF
  vec4 b = texture2D( tBokeh, vUv );
  c.rgb = mix( c.rgb, b.rgb, max( b.a, smoothstep( 0.7, 1.8, abs( c.a ) ) ) );
  #endif
  gl_FragColor = vec4( c.rgb, 1.0 );
}`;

const DOWN = /* glsl */`
uniform sampler2D tColor; uniform vec2 size; uniform float first;
vec3 s( float x, float y ) { return texture2D( tColor, vUv + vec2( x, y ) * 0.5 / size ).rgb; }
void main() {
  vec3 a = s( -1., -1. ) + s( 1., -1. ) + s( -1., 1. ) + s( 1., 1. );
  vec3 b = s( -2., -2. ) + s( 2., -2. ) + s( -2., 2. ) + s( 2., 2. );
  vec3 c = s( 0., -2. ) + s( -2., 0. ) + s( 2., 0. ) + s( 0., 2. );
  vec3 r = a * 0.125 + b * 0.03125 + c * 0.0625 + s( 0., 0. ) * 0.125;
  if ( first > 0.0 ) { float l = max( r.r, max( r.g, r.b ) ) * first; r *= max( 0.0, l - 0.7 ) / ( 1.0 + l * 0.12 ) / max( l, 1e-4 ); }
  gl_FragColor = vec4( r, 1.0 );
}`;
const UP = /* glsl */`
uniform sampler2D tColor, tWide; uniform vec2 size; uniform float spread;
void main() {
  vec3 r = vec3( 0.0 );
  for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ )
    r += texture2D( tWide, vUv + vec2( x, y ) * 0.5 / size ).rgb * ( x == 0 ? 2.0 : 1.0 ) * ( y == 0 ? 2.0 : 1.0 ) / 16.0;
  gl_FragColor = vec4( texture2D( tColor, vUv ).rgb + r * spread, 1.0 );
}`;

const GRADE = /* glsl */`
uniform sampler2D tColor, tBloom; uniform float exposure, bloom, vignette, aspect, night;
vec3 curve( vec3 x ) { vec3 a = x * x, b = a * a; return 15.5 * b * a - 40.14 * b * x + 31.96 * b - 6.868 * a * x + 0.4298 * a + 0.1191 * x - 0.00232; }
vec3 agx( vec3 c ) {
  c = mat3( 0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956 ) * c;
  c = mat3( 0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859 ) * c;
  c = clamp( ( log2( max( c, 1e-10 ) ) + 12.47393 ) / 16.5, 0.0, 1.0 );
  c = curve( c );
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = pow( max( c, 0.0 ), vec3( 1.22 ) ) * 1.08;            // a touch more contrast than neutral AgX
  l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = l + ( c - l ) * 1.26;
  c = mat3( 1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405 ) * c;
  c = pow( max( c, 0.0 ), vec3( 2.2 ) );
  return mat3( 1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187 ) * c;
}
void main() {
  vec3 c = texture2D( tColor, vUv ).rgb + texture2D( tBloom, vUv ).rgb * bloom;
  vec2 q = ( vUv - 0.5 ) * vec2( min( aspect, 1.8 ) / 1.8, 1.0 ) * 2.0;
  c *= exposure * ( 1.0 - vignette * smoothstep( 0.35, 2.2, dot( q, q ) ) );
  c = clamp( agx( c ), 0.0, 1.0 );
  c = mix( 12.92 * c, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) );
  float noise = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
  gl_FragColor = vec4( c + ( noise - 0.5 ) / 255.0, 1.0 );
}`;

const FXAA = /* glsl */`
uniform sampler2D tColor; uniform vec2 size;
float luma( vec3 c ) { return dot( c, vec3( 0.299, 0.587, 0.114 ) ); }
void main() {
  vec2 px = 1.0 / size;
  vec3 m = texture2D( tColor, vUv ).rgb;
  float lm = luma( m );
  float nw = luma( texture2D( tColor, vUv + vec2( -0.5, 0.5 ) * px ).rgb ), ne = luma( texture2D( tColor, vUv + vec2( 0.5, 0.5 ) * px ).rgb );
  float sw = luma( texture2D( tColor, vUv + vec2( -0.5, -0.5 ) * px ).rgb ), se = luma( texture2D( tColor, vUv + vec2( 0.5, -0.5 ) * px ).rgb );
  float lo = min( lm, min( min( nw, ne ), min( sw, se ) ) ), hi = max( lm, max( max( nw, ne ), max( sw, se ) ) );
  if ( hi - lo < max( 0.035, hi * 0.11 ) ) { gl_FragColor = vec4( m, 1.0 ); return; }
  vec2 d = vec2( sw + se - nw - ne, nw + sw - ne - se );
  d = clamp( d / ( min( abs( d.x ), abs( d.y ) ) + ( nw + ne + sw + se ) * 0.03125 + 0.008 ), -6.0, 6.0 ) * px;
  vec3 a = 0.5 * ( texture2D( tColor, vUv - d / 6.0 ).rgb + texture2D( tColor, vUv + d / 6.0 ).rgb );
  vec3 b = a * 0.5 + 0.25 * ( texture2D( tColor, vUv - d * 0.5 ).rgb + texture2D( tColor, vUv + d * 0.5 ).rgb );
  float lb = luma( b );
  gl_FragColor = vec4( lb < lo || lb > hi ? a : b, 1.0 );
}`;

export function createPost({ renderer, scene, camera }) {
  const view = new THREE.OrthographicCamera(), quadScene = new THREE.Scene();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const quad = new THREE.Mesh(geometry); quad.frustumCulled = false; quadScene.add(quad);
  const nearFar = { value: new THREE.Vector2() };
  let materials = {}, targets = {}, levels = [], options = null;
  const drawing = new THREE.Vector2();

  const make = (source, uniforms = {}, defines = {}) => new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, defines,
    uniforms: { near_far: nearFar, ...Object.fromEntries(Object.entries(uniforms).map(([key, value]) => [key, { value }])) },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }",
    fragmentShader: HEAD + source,
  });
  const target = (width, height, extra) => new THREE.WebGLRenderTarget(Math.max(1, width), Math.max(1, height), { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...extra });
  const pass = (material, out) => { quad.material = material; renderer.setRenderTarget(out); renderer.render(quadScene, view); };
  const v2 = (w, h) => new THREE.Vector2(w, h);

  function release() {
    for (const item of [...Object.values(targets), ...levels.flatMap(level => [level.down, level.up])]) { item.depthTexture?.dispose(); item.dispose(); }
    Object.values(materials).forEach(item => item.dispose());
    targets = {}; levels = []; materials = {};
  }

  // Shading dwarfs everything else on a software renderer: lay down the depth of the solid
  // meshes first, so that only the surface that will be seen is shaded. A first, invisible
  // mesh gives the moment to do it inside the scene's own render.
  const solid = [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide].map(side => new THREE.MeshBasicMaterial({ side, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }));
  const starter = new THREE.Mesh(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(9), 3)), solid[0]);
  starter.renderOrder = -1e9; starter.frustumCulled = false; starter.name = "stage-prepass";
  const frustum = new THREE.Frustum(), clip = new THREE.Matrix4();
  starter.onBeforeRender = () => {
    if (!options?.prepass) return;
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    scene.traverseVisible(item => {
      const { material } = item;
      if (!item.isMesh || Array.isArray(material) || !material.isMeshStandardMaterial || material.transparent || material.alphaTest || material.alphaToCoverage || !material.depthWrite) return;
      // Extra defines mean a module bends the shape in its own vertex shader.
      if (Object.keys(material.defines ?? {}).some(key => key !== "STANDARD" && key !== "PHYSICAL")) return;
      if (item.frustumCulled && !frustum.intersectsObject(item)) return;
      item.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, item.matrixWorld);
      renderer.renderBufferDirect(camera, null, item.geometry, solid[material.side], item, null);
    });
  };
  scene.add(starter);

  const post = {
    setQuality(next) { options = next; post.resize(); },
    resize() {
      release();
      if (!options?.post) return;
      renderer.getDrawingBufferSize(drawing);
      const w = drawing.x, h = drawing.y, hw = w >> 1, hh = h >> 1;
      const aw = options.aoFull ? w : hw, ah = options.aoFull ? h : hh;
      const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
      targets.scene = target(w, h, { samples: options.samples, depthBuffer: true, depthTexture: depth });
      targets.color = target(w, h); targets.final = target(w, h);
      const nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
      if (options.aoSlices) {
        targets.ao = target(aw, ah, nearest); targets.aoSoft = target(aw, ah, nearest);
        materials.ao = make(AO, { tDepth: depth, size: v2(aw, ah), lens: v2(1, 1), radius: 20 }, { SLICES: options.aoSlices, STEPS: options.aoSteps });
        materials.aoBlur = make(AO_BLUR, { tAO: targets.ao.texture, size: v2(aw, ah) });
      }
      materials.prepare = make(PREPARE, { tColor: targets.scene.texture, tDepth: depth, tAO: targets.aoSoft?.texture ?? null, aoSize: v2(aw, ah), aoAmount: 1.25, focus: 500, cocScale: 0, maxCoc: 1 }, options.aoSlices ? { USE_AO: 1 } : {});
      if (options.dofTaps) {
        const tw = Math.ceil(hw / 8), th = Math.ceil(hh / 8);
        targets.half = target(hw, hh); targets.bokeh = target(hw, hh); targets.bokehSoft = target(hw, hh);
        targets.tile = target(tw, th, nearest); targets.near = target(tw, th);
        materials.halve = make(HALVE, { tColor: targets.color.texture, size: v2(hw, hh) });
        materials.tile = make(TILE, { tHalf: targets.half.texture, size: v2(tw, th) });
        materials.dilate = make(DILATE, { tTile: targets.tile.texture, size: v2(tw, th) }, { REACH: Math.max(1, Math.ceil(post.maxCoc(h) / 2 / 8)) });
        materials.bokeh = make(BOKEH, { tHalf: targets.half.texture, tNear: targets.near.texture, size: v2(hw, hh) }, { TAPS: options.dofTaps });
        materials.soften = make(BOKEH_SOFTEN, { tBokeh: targets.bokeh.texture, size: v2(hw, hh) });
      }
      materials.combine = make(COMBINE, { tColor: targets.color.texture, tBokeh: targets.bokehSoft?.texture ?? null }, options.dofTaps ? { USE_DOF: 1 } : {});
      for (let i = 0, bw = hw, bh = hh; i < options.bloomLevels && bh > 8; i++, bw >>= 1, bh >>= 1) levels.push({ down: target(bw, bh), up: target(bw, bh), size: v2(bw, bh) });
      materials.down = make(DOWN, { tColor: null, size: v2(1, 1), first: 0 });
      materials.up = make(UP, { tColor: null, tWide: null, size: v2(1, 1), spread: 1 });
      materials.grade = make(GRADE, { tColor: targets.final.texture, tBloom: null, exposure: 1, bloom: 0, vignette: .16, aspect: w / h });
      if (options.fxaa) {
        targets.ldr = target(w, h, { type: THREE.UnsignedByteType });
        materials.fxaa = make(FXAA, { tColor: targets.ldr.texture, size: v2(w, h) });
      }
    },
    maxCoc: height => height * .03,
    // Programs depend on where the scene is drawn, so this sets up the same target as render().
    compile() {
      if (options?.post) renderer.setRenderTarget(targets.scene);
      else { renderer.toneMapping = THREE.AgXToneMapping; renderer.setRenderTarget(null); }
      const ready = renderer.compileAsync(scene, camera); renderer.setRenderTarget(null);
      return ready;
    },
    // `lens` = { focus, aperture (entrance pupil, mm), exposure, bloom }
    render(lens) {
      if (!options?.post) {
        renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = lens.exposure * 1.15;
        renderer.setRenderTarget(null); renderer.render(scene, camera);
        post.sceneInfo = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
        return;
      }
      const h = drawing.y, tan = Math.tan(camera.fov * Math.PI / 360);
      nearFar.value.set(camera.near, camera.far);
      renderer.setRenderTarget(targets.scene); renderer.clear(); renderer.render(scene, camera);
      post.sceneInfo = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
      if (materials.ao) {
        materials.ao.uniforms.lens.value.set(tan * camera.aspect, tan);
        pass(materials.ao, targets.ao); pass(materials.aoBlur, targets.aoSoft);
      }
      const p = materials.prepare.uniforms;
      p.focus.value = lens.focus; p.maxCoc.value = post.maxCoc(h);
      p.cocScale.value = lens.aperture * .5 / (2 * lens.focus * tan) * h;
      pass(materials.prepare, targets.color);
      if (materials.bokeh) { pass(materials.halve, targets.half); pass(materials.tile, targets.tile); pass(materials.dilate, targets.near); pass(materials.bokeh, targets.bokeh); pass(materials.soften, targets.bokehSoft); }
      pass(materials.combine, targets.final);
      let source = targets.final.texture;
      levels.forEach((level, i) => {
        materials.down.uniforms.tColor.value = source;
        materials.down.uniforms.size.value.copy(i ? levels[i - 1].size : drawing); materials.down.uniforms.first.value = i ? 0 : lens.exposure;
        pass(materials.down, level.down); source = level.down.texture;
      });
      for (let i = levels.length - 2; i >= 0; i--) {
        materials.up.uniforms.tColor.value = levels[i].down.texture; materials.up.uniforms.tWide.value = source;
        materials.up.uniforms.size.value.copy(levels[i + 1].size); materials.up.uniforms.spread.value = .85;
        pass(materials.up, levels[i].up); source = levels[i].up.texture;
      }
      const g = materials.grade.uniforms;
      g.tBloom.value = source; g.exposure.value = lens.exposure; g.bloom.value = levels.length ? lens.bloom : 0;
      pass(materials.grade, targets.ldr ?? null);
      if (materials.fxaa) pass(materials.fxaa, null);
    },
    dispose() { release(); solid.forEach(item => item.dispose()); starter.geometry.dispose(); scene.remove(starter); geometry.dispose(); },
  };
  return post;
}
