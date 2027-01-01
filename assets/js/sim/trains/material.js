import * as THREE from "three";

// One satin-plastic surface for the whole train. The geometry carries colour
// (square-rooted), metalness, roughness and what each vertex is; see KIND in
// scripts/create-sim-trains.mjs. All variants share one atlas and few programs.
const hash = `
  float simHash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float simNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(simHash(i), simHash(i + vec3(1,0,0)), f.x), mix(simHash(i + vec3(0,1,0)), simHash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(simHash(i + vec3(0,0,1)), simHash(i + vec3(1,0,1)), f.x), mix(simHash(i + vec3(0,1,1)), simHash(i + vec3(1,1,1)), f.x), f.y), f.z); }`;

export function createSurface({ atlas, headColor, unit, kind }) {
  const uniforms = {
    simLamp: { value: new THREE.Vector4() }, // head, tail, interior
    simHead: { value: headColor },
    simUnit: { value: unit },
    simWheel: { value: new THREE.Vector3() },
    simNext: { value: new THREE.Matrix4() },
    simSpan: { value: new THREE.Vector4() },
    simEnds: { value: new THREE.Vector2() },
  };
  const material = new THREE.MeshStandardMaterial({ map: atlas, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 1 });
  material.name = `train ${kind}`;
  if (kind === "decal") { material.alphaTest = .42; material.polygonOffset = true; material.polygonOffsetFactor = -1; material.polygonOffsetUnits = -2; }
  if (kind === "glass") { material.transparent = true; material.depthWrite = false; material.forceSinglePass = true; }
  const define = { bogie: "SIM_WHEEL", gangway: "SIM_BELLOWS", glass: "SIM_GLASS" }[kind];
  if (define) material.defines = { ...material.defines, [define]: "" };
  material.customProgramCacheKey = () => `sim-train-${define ?? ""}`;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = `attribute vec4 _fx; varying vec4 vFx; varying vec3 vSim; uniform float simUnit;
      #ifdef SIM_WHEEL
        uniform vec3 simWheel;
      #endif
      #ifdef SIM_BELLOWS
        uniform mat4 simNext; uniform vec4 simSpan; uniform vec2 simEnds;
      #endif
      ${shader.vertexShader}`
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
        #ifdef SIM_WHEEL
          bool rolls = abs(_fx.z * 255. - 6.) < .5;
          float rs = sin(simWheel.z), rc = cos(simWheel.z);
          if (rolls) objectNormal.xy = mat2(rc, rs, -rs, rc) * objectNormal.xy;
        #endif`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vFx = _fx; vSim = position * simUnit;
        #ifdef SIM_WHEEL
          if (rolls) { vec2 hub = vec2(_fx.w > .5 ? simWheel.x : -simWheel.x, simWheel.y) / simUnit;
            transformed.xy = hub + mat2(rc, rs, -rs, rc) * (transformed.xy - hub); }
        #endif
        #ifdef SIM_BELLOWS
          vec3 at = position * simUnit;
          float along = clamp((simSpan.y - at.x) / (simSpan.y - simSpan.x), 0., 1.);
          vec3 rear = (simNext * vec4(at - vec3(simSpan.z - simEnds.y, 0., 0.), 1.)).xyz;
          transformed = mix(at + vec3(simEnds.x, 0., 0.), rear, along) / simUnit;
        #endif`);
    shader.fragmentShader = `varying vec4 vFx; varying vec3 vSim; uniform vec4 simLamp; uniform vec3 simHead;${hash}
      ${shader.fragmentShader}`
      .replace("#include <color_fragment>", `
        int part = int(vFx.z * 255. + .5);
        vec3 tone = clamp(vColor.rgb, 0., 1.); // multisampled edges extrapolate
        diffuseColor.rgb *= tone * tone;
        #ifdef SIM_GLASS
          diffuseColor.a = vColor.a;
        #endif
        float grain = simNoise(vSim * 1.7), speck = simNoise(vSim * 9.);
        bool below = part == 8 || part == 6;
        if (below) { // moulded plastic, dry-brushed with brake dust
          float dust = .16 + .3 * grain * (1. - smoothstep(1., 9., vSim.y));
          diffuseColor.rgb = mix(diffuseColor.rgb + .012, vec3(.115, .088, .066), dust) * mix(.55, 1., smoothstep(0., 6., vSim.y));
        }
        if (part == 3) diffuseColor.rgb *= .62;`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = clamp(vFx.y + .05 + (below ? .12 : 0.) + (speck - .5) * .07, .1, 1.);`)
      .replace("#include <metalnessmap_fragment>", `float metalnessFactor = clamp(vFx.x, 0., 1.) * (below ? .45 : .82);`)
      .replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>
        // Opposed normals can cancel on thin parts; a NaN here would bloom into a black spot.
        if (!(dot(vNormal, vNormal) > 1e-6)) { normal = normalize(vViewPosition); nonPerturbedNormal = normal; }`)
      .replace("#include <opaque_fragment>", `outgoingLight = clamp(outgoingLight, vec3(0.), vec3(200.));
        #include <opaque_fragment>`)
      .replace("#include <emissivemap_fragment>", `
        vec3 saloon = mix(vec3(1., .78, .52), vec3(1., .95, .86), .55) * simLamp.z;
        if (part == 1) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.6), simLamp.x * .5); totalEmissiveRadiance += simHead * simLamp.x * 7. * vFx.w; }
        else if (part == 2) totalEmissiveRadiance += vec3(1., .018, .012) * simLamp.y * 5.;
        else if (part == 9) totalEmissiveRadiance += simHead * simLamp.x * 7. + vec3(1., .018, .012) * simLamp.y * 5.;
        else if (part == 3) totalEmissiveRadiance += diffuseColor.rgb * saloon * (1.25 + .8 * smoothstep(8., 20., vSim.y));
        else if (part == 4) totalEmissiveRadiance += saloon * 3.2;
        else if (part == 5) totalEmissiveRadiance += diffuseColor.rgb * (.35 + 1.5 * simLamp.z);
        #ifndef SIM_GLASS
          else if (part == 7) totalEmissiveRadiance += saloon * (.42 + .22 * simNoise(vec3(floor(vSim.x / 2.2), vSim.y * .2, sign(vSim.z))));
        #else
          else if (part == 7) totalEmissiveRadiance += saloon * .07;
        #endif`);
  };
  const local = new THREE.Matrix4();
  return {
    material,
    lights({ head, tail, interior }) {
      const { value } = uniforms.simLamp;
      if (head !== undefined) value.x = Number(head);
      if (tail !== undefined) value.y = Number(tail);
      if (interior !== undefined) value.z = interior;
    },
    wheel(half, axleY, angle) { uniforms.simWheel.value.set(half, axleY, angle); material.uniformsNeedUpdate = true; },
    stretch(spec, front, next) {
      uniforms.simSpan.value.set(spec.span[0], spec.span[1], spec.next, 0);
      // Consists may join cars that are not neighbours in the source, so re-seat both ends.
      const following = spec.nextHigh ?? next.high;
      uniforms.simEnds.value.set(front.low - spec.low, next.high - following);
    },
    connect(front, next) {
      uniforms.simNext.value.copy(local.copy(front.matrixWorld).invert().multiply(next.matrixWorld));
      material.uniformsNeedUpdate = true;
    },
  };
}
