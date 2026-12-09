import * as THREE from 'three';

// The sea, all in one draw call: the flat water plane, with its shader working out how far each point is
// from the island's shore. From that distance it paints lighter shallows, foam lapping at the shore, lines
// of foam rolling in, a slow swell and glints of sun. Everything is lit by the scene's own lights, so it is
// right at noon, at sunset, at night and under cloud without being told the time.
export function buildSea(island, timeUniform) {
  const mat = new THREE.MeshStandardMaterial({ color: '#6fc9d4', roughness: 0.35, metalness: 0 });
  const uniforms = {
    uSeaT: timeUniform,
    uIsle: { value: new THREE.Vector4(island.cx, island.cz, island.hx - island.r, island.hz - island.r) },
    uIsleR: { value: island.r },
    uCalm: { value: 1 }, // 1 on a clear day; rain and cloud take the glints away
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSeaW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSeaW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
varying vec2 vSeaW;
uniform float uSeaT;
uniform vec4 uIsle;
uniform float uIsleR;
uniform float uCalm;
float seaFoam = 0.0;
float seaHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float seaNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(seaHash(i), seaHash(i + vec2(1.0, 0.0)), f.x), mix(seaHash(i + vec2(0.0, 1.0)), seaHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#include <map_fragment>
  // Distance out from the shore: the island is a rounded box whose edge bulges up to a metre (src/world.js, islandOutline)
  vec2 seaD = vSeaW - uIsle.xy;
  vec2 seaQ = abs(seaD) - uIsle.zw;
  float seaA = atan(seaD.y, seaD.x);
  float seaSd = length(max(seaQ, 0.0)) + min(max(seaQ.x, seaQ.y), 0.0) - uIsleR - (0.5 + (sin(seaA * 7.0) * 0.45 + sin(seaA * 13.0 + 1.3) * 0.25 + sin(seaA * 3.0 + 0.5) * 0.3) * 0.5);
  // Slow swell: broad bands of lighter and darker water drifting across
  float seaSwell = sin(dot(vSeaW, vec2(0.21, 0.13)) + uSeaT * 0.45) * sin(dot(vSeaW, vec2(-0.09, 0.17)) - uSeaT * 0.3);
  diffuseColor.rgb *= 1.0 + 0.07 * seaSwell;
  // The rest only matters near the shore (and not under the island, where the water is never seen)
  if (seaSd > -1.0 && seaSd < 11.0) {
    // Lighter over the shallows
    float seaShallow = 1.0 - smoothstep(0.0, 11.0, seaSd);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(1.0), 0.3), seaShallow * seaShallow);
    // Foam: a band that laps in and out at the shore, and broken lines rolling in behind it
    float seaN = seaNoise(vSeaW * 0.9 + vec2(uSeaT * 0.11, -uSeaT * 0.07));
    float seaLap = 0.5 + 0.5 * sin(uSeaT * 0.8 + seaA * 9.0);
    float seaEdge = 1.0 - smoothstep(0.35, 1.0 + 0.9 * seaLap + 0.7 * seaN, seaSd);
    float seaGaps = smoothstep(-0.2, 0.3, sin(dot(vSeaW, vec2(0.37, 0.23)) + 1.7) + sin(dot(vSeaW, vec2(-0.19, 0.41))));
    float seaLines = smoothstep(0.78, 0.98, sin(seaSd * 1.05 + uSeaT * 0.6 + seaN * 1.6)) * (1.0 - smoothstep(1.5, 7.5, seaSd)) * seaGaps;
    seaFoam = clamp(max(seaEdge, seaLines * 0.8), 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.97, 1.0, 1.0), seaFoam * 0.9);
  }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `#include <normal_fragment_maps>
  // The swell tips the surface a little, so the shine moves over it
  normal = normalize(normal + (viewMatrix * vec4(0.05 * cos(dot(vSeaW, vec2(0.21, 0.13)) + uSeaT * 0.45), 0.0, 0.05 * cos(dot(vSeaW, vec2(-0.09, 0.17)) - uSeaT * 0.3), 0.0)).xyz);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `#include <emissivemap_fragment>
  #if NUM_DIR_LIGHTS > 0
  if (uCalm > 0.02 && seaFoam < 0.98) {
    // Glints: small flecks that flash on and off, most where the water mirrors the sun (or the moon)
    vec2 gp = vSeaW * 1.7 + vec2(uSeaT * 0.25, uSeaT * 0.12);
    vec2 gc = floor(gp);
    float gh = seaHash(gc);
    float gd = length(fract(gp) - 0.5 - (vec2(gh, fract(gh * 7.3)) - 0.5) * 0.5);
    float flash = smoothstep(0.82, 1.0, sin(uSeaT * (1.2 + gh * 2.4) + gh * 40.0));
    float fleck = (1.0 - smoothstep(0.05, 0.16, gd)) * flash;
    vec3 seaV = normalize(vViewPosition);
    float mirror = pow(max(dot(reflect(-seaV, normal), directionalLights[0].direction), 0.0), 3.0);
    totalEmissiveRadiance += directionalLights[0].color * fleck * (0.1 + 0.9 * mirror) * 0.4 * uCalm * (1.0 - seaFoam);
  }
  #endif`,
      )
      // Foam is matt: no mirror shine on it
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 1.0, seaFoam);');
  };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), mat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = -1.25;
  water.receiveShadow = true;
  return { water, uniforms };
}
