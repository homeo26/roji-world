import * as THREE from 'three';

// One wind for every plant on the island. The sway is worked out in the vertex shader from the vertex's
// place in the world (so a trunk and its crown lean together, and gusts cross the island as waves), with
// one shared set of uniforms: nothing is done per plant on the CPU.
// uWindT is not the clock: it runs faster in stronger wind, so the sway speeds up without jumping.
export const WIND = {
  uWindT: { value: 0 },
  uWind: { value: new THREE.Vector4(0.94, 0.34, 0.6, 0) }, // x, z it blows toward (unit), strength, spare
  uStill: { value: new THREE.Vector4(0, 0, 0, 1) }, // the snow field: x0, x1, its front edge z1, how much sway is left inside
};

const GLSL = /* glsl */ `
uniform float uWindT;
uniform vec4 uWind;
uniform vec4 uStill;
uniform vec2 uSway; // this plant's bend and flutter
// bend: how far a point 1 m up leans (it grows with the square of the height, like a stem fixed at its foot)
// flutter: a quick small shiver for leaves
vec3 rojiWind(vec3 wp, float bend, float flutter) {
  float ph = wp.x * 0.12 + wp.z * 0.1;
  float gust = 0.55 + 0.45 * sin(uWindT * 0.8 - dot(wp.xz, uWind.xy) * 0.09);
  float swing = sin(uWindT * 1.7 + ph) * 0.6 + sin(uWindT * 2.9 + ph * 1.9) * 0.4;
  float h = max(wp.y, 0.0);
  // the air over the snow field is still: heavy snowy pines barely move
  float inSnow = smoothstep(uStill.x - 3.0, uStill.x, wp.x) * (1.0 - smoothstep(uStill.y, uStill.y + 3.0, wp.x)) * (1.0 - smoothstep(uStill.z, uStill.z + 3.0, wp.z));
  float amt = uWind.z * mix(1.0, uStill.w, inSnow);
  float lean = amt * bend * h * h;
  vec2 off = uWind.xy * lean * (gust * 0.7 + swing * 0.5);
  off += vec2(-uWind.y, uWind.x) * lean * 0.35 * sin(uWindT * 1.3 + ph * 1.3);
  off += flutter * amt * vec2(sin(uWindT * 6.1 + wp.x * 2.7 + wp.y * 3.1), sin(uWindT * 5.3 + wp.z * 2.3 + wp.y * 2.7));
  // a leaning stem keeps its length: the tip dips a little
  return vec3(off.x, -0.25 * dot(off, off) / max(h, 0.2), off.y);
}`;

// The same as three.js's own project_vertex, with the wind added once the vertex is in the world.
// These plants sit in the scene with no transform of their own, so the instance matrix alone places them.
// How far each kind bends is a uniform, not text in the shader, so every swaying plant with the same kind of
// material shares one compiled shader (each new shader costs loading time).
const PROJECT = /* glsl */ `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition.xyz += rojiWind( mvPosition.xyz, uSway.x, uSway.y );
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`;

function patch(material, bend, flutter, more) {
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, WIND, { uSway: { value: new THREE.Vector2(bend, flutter) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + GLSL).replace('#include <project_vertex>', PROJECT);
    more?.(sh);
  };
  material.customProgramCacheKey = () => (more ? 'wind:' + material.uuid : 'wind');
  return material;
}

// Make a material sway. It must be the plant's own material (not one shared with buildings through mat()).
export function windy(material, { bend = 0.02, flutter = 0, more = null } = {}) {
  return patch(material, bend, flutter, more);
}

// The matching material for the shadow pass, so a swaying plant's shadow sways with it. One per kind of sway.
const depthCache = new Map();
export function windyDepth({ bend = 0.02, flutter = 0 } = {}) {
  const key = bend + ':' + flutter;
  if (!depthCache.has(key)) depthCache.set(key, patch(new THREE.MeshDepthMaterial(), bend, flutter));
  return depthCache.get(key);
}

// Once a frame. W is the weather now (src/engine/weather.js): wind in m/s and where it comes from, rain, storm.
export function updateWind(dt, W) {
  const wind = W ? W.wind : 2;
  const strength = Math.min(2.4, 0.4 + wind * 0.11 + (W ? W.rain * 0.2 + W.storm * 0.5 : 0));
  // The same heading the rain is blown along (src/weatherfx.js): the reading says where the wind comes from
  const a = ((W ? W.windDir : 270) * Math.PI) / 180;
  WIND.uWind.value.set(-Math.sin(a), Math.cos(a), strength, 0);
  WIND.uWindT.value += dt * (0.55 + strength * 0.45);
  return strength;
}
