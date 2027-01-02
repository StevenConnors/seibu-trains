import * as THREE from "three";
import { breathe } from "./pace.js";

// Fixed formation. Bake the broad under-car shadow and the tighter shadows of
// the sleepers and rail feet in track coordinates, independent of camera angle.
export const trackPitch = 0.6;
const frontExtension = 48;
export const trackRailOffset = (1.067 + 0.065) / 2;
const pitch = trackPitch;
const railOffset = trackRailOffset;

function finish(params, length, ballast = false, nightColor) {
  const material = new THREE.MeshStandardMaterial(params);
  if (nightColor !== undefined) {
    material.userData.dayColor = material.color.clone();
    material.userData.nightColor = new THREE.Color(nightColor);
  }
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
      float endFade = smoothstep(-${frontExtension}.0,0.0,x) * (1.0 - smoothstep(${length.toFixed(3)},${(length + frontExtension).toFixed(3)},x));
      float occlusion = 1. - .88 * coach * (1. - smoothstep(.85,2.18,across));
      diffuseColor.a *= endFade;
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

async function makeFadeTexture(length, span) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const context = canvas.getContext("2d");
  const pixels = context.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y++) {
    const across = Math.abs(y / (canvas.height - 1) * 2 - 1);
    const sideFade = 1 - THREE.MathUtils.smoothstep(across, .58, 1);
    for (let x = 0; x < canvas.width; x++) {
      const distance = (x / (canvas.width - 1)) * span - frontExtension;
      const alongFade = THREE.MathUtils.smoothstep(distance, -frontExtension, 0)
        * (1 - THREE.MathUtils.smoothstep(distance, length, length + frontExtension));
      const alpha = Math.round(alongFade * sideFade * 255);
      const pixel = (y * canvas.width + x) * 4;
      pixels.data[pixel] = alpha;
      pixels.data[pixel + 1] = alpha;
      pixels.data[pixel + 2] = alpha;
      pixels.data[pixel + 3] = 255;
    }
    if (y % 16 === 15) await breathe();
  }
  context.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  return texture;
}

export async function trackBed(length) {
  const track = new THREE.Group();
  const span = length + frontExtension * 2;
  const middle = length / 2;
  const fade = await makeFadeTexture(length, span);
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(span, 3.5, Math.ceil(span / 1.5), 3),
    finish({
      color: 0xf4f2ea,
      alphaMap: fade,
      transparent: true,
      depthWrite: false,
      opacity: .32,
      roughness: 1,
      side: THREE.DoubleSide,
    }, length, true, 0x17191d));
  bed.material.name = "ballast";
  bed.rotation.x = -Math.PI / 2;
  bed.position.set(middle, -0.218, 0);
  bed.renderOrder = -1;
  track.add(bed);

  const steel = finish({color: 0x8b9091, transparent: true, depthWrite: false, metalness: 0.92, roughness: 0.25}, length, false, 0x2a2e31);
  const iron = finish({color: 0x786253, transparent: true, depthWrite: false, metalness: 0.45, roughness: 0.75}, length, false, 0x302b28);
  const concrete = finish({color: 0xc6c1b6, transparent: true, depthWrite: false, roughness: 0.93}, length, false, 0x45423d);
  steel.name = "rail";
  iron.name = "fastener";
  concrete.name = "sleeper";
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
    const count = Math.ceil(span / pitch);
    const instances = new THREE.InstancedMesh(shape, material, count * offsets.length);
    const transform = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const x = -frontExtension + (i + .5) * pitch;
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
