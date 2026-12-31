import * as THREE from "three";

// Fixed formation. Bake the broad under-car shadow and the tighter shadows of
// the sleepers and rail feet in track coordinates, independent of camera angle.
export const trackPitch = 0.6;
const span = 480;
export const trackRailOffset = (1.067 + 0.065) / 2;
const pitch = trackPitch;
const railOffset = trackRailOffset;

function finish(params, length, ballast = false) {
  const material = new THREE.MeshStandardMaterial(params);
  material.onBeforeCompile = shader => {
    shader.vertexShader = "varying vec3 trackPoint;\n" + shader.vertexShader.replace(
      "#include <project_vertex>", `
      #include <project_vertex>
      vec4 point = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        point = instanceMatrix * point;
      #endif
      trackPoint = (modelMatrix * point).xyz;`
    );
    shader.fragmentShader = "varying vec3 trackPoint;\n" + shader.fragmentShader.replace(
      "#include <opaque_fragment>", `
      float x = trackPoint.x;
      float across = abs(trackPoint.z);
      float rail = abs(across - ${railOffset});
      float sleeper = abs(mod(x + .3, ${pitch}) - .3);
      float coach = smoothstep(-1.1,1.3,x) * smoothstep(-1.1,1.3,${length} - x);
      float occlusion = 1. - .88 * coach * (1. - smoothstep(.85,2.18,across));
      #ifdef BALLAST
        occlusion *= 1. - .77 * (1. - smoothstep(.10,.25,sleeper)) * (1. - smoothstep(1.,1.23,across));
        occlusion *= 1. - .42 * (1. - smoothstep(.06,.27,rail));
        diffuseColor.a *= 1. - smoothstep(1.41,2.56,across + .23 * diffuseColor.r);
      #endif
      outgoingLight *= occlusion;
      #include <opaque_fragment>`
    );
  };
  if (ballast) material.defines = { BALLAST: 1 };
  return material;
}

export function trackBed(length, gravel) {
  const track = new THREE.Group();
  const middle = length / 2;
  gravel.wrapS = gravel.wrapT = THREE.RepeatWrapping;
  gravel.colorSpace = THREE.SRGBColorSpace;
  gravel.anisotropy = 8;
  gravel.repeat.set(span / 2, 3);
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(span, 6, 240, 3),
    finish({map: gravel, transparent: true, roughness: 1}, length, true));
  bed.rotation.x = -Math.PI / 2;
  bed.position.set(middle, -0.218, 0);
  bed.renderOrder = -1;
  track.add(bed);

  const steel = finish({color: 0x999b9c, metalness: 0.92, roughness: 0.25}, length);
  const iron = finish({color: 0x684d40, metalness: 0.45, roughness: 0.75}, length);
  const concrete = finish({color: 0x928977, roughness: 0.93}, length);
  for (const z of [-railOffset, railOffset]) {
    for (const [y, height, width, material] of [
      [-0.018, 0.036, 0.065, steel],
      [-0.085, 0.098, 0.017, iron],
      [-0.143, 0.018, 0.131, iron],
    ]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(span, height, width, 240), material);
      rail.position.set(middle, y, z);
      track.add(rail);
    }
  }
  function repeat(shape, material, height, offsets) {
    const count = span / pitch;
    const instances = new THREE.InstancedMesh(shape, material, count * offsets.length);
    const transform = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const x = (i - count / 2 + Math.round(middle / pitch)) * pitch;
      offsets.forEach((z, k) => {
        instances.setMatrixAt(i * offsets.length + k, transform.makeTranslation(x, height, z));
      });
    }
    track.add(instances);
  }
  repeat(new THREE.BoxGeometry(0.225, 0.118, 2.07), concrete, -0.224, [0]);
  repeat(new THREE.BoxGeometry(0.185, 0.013, 0.253), iron, -0.1585, [-railOffset, railOffset]);
  repeat(new THREE.CylinderGeometry(0.019, 0.024, 0.043, 6), iron, -0.13,
    [-railOffset - 0.09, -railOffset + 0.09, railOffset - 0.09, railOffset + 0.09]);
  return track;
}
