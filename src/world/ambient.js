import * as THREE from 'three';
import { canvasTexture, rng } from '../util.js';
import { WIND } from './wind.js';

// The small life of the island: clouds round the shore, butterflies, birds, petals under the blossom trees,
// motes of light by day that turn into fireflies after dusk, and fish leaping off the shore.
// Each kind is one draw call. Everything but the birds moves in its vertex shader from one shared clock, so
// the CPU does nothing for it; the birds (a dozen) are steered here because they react to the characters.
// The whole group is hidden, and nothing here runs, while the player is inside a building.

export const AMBIENT_TIME = { value: 0 };

// Butterflies, petals, fish and birds are all placed by one vertex shader (one compiled shader for the four;
// each material says which kind it is). aLife holds four numbers per creature, read differently by each kind.
const LIFE = /* glsl */ `
vec3 home = instanceMatrix[3].xyz;
vec3 lp;
float lyaw;
if ( uKind < 0.5 ) {
  // butterfly: aLife = phase, how wide it roams
  float a = uT * 0.5 + aLife.x;
  home += vec3( cos( a ) * aLife.y, sin( uT * 2.1 + aLife.x ) * 0.35 + 0.3, sin( a * 1.3 ) * aLife.y );
  lyaw = atan( -sin( a ), 1.3 * cos( a * 1.3 ) );
  float f = sin( uT * 18.0 + aLife.x ) * 0.9 + 0.3;
  lp = vec3( cos( f ) * position.x, sin( f ) * abs( position.x ), position.z ) * uAmount;
} else if ( uKind < 1.5 ) {
  // petal: aLife = phase, angle, how far from the trunk it starts, seconds to fall
  float k = fract( uT / aLife.w + aLife.x );
  float air = min( k / 0.9, 1.0 );
  float show = step( fract( aLife.y * 5.17 ), uAmount ) * ( 1.0 - smoothstep( 0.96, 1.0, k ) ) * smoothstep( 0.0, 0.04, k );
  float spin = ( 1.0 - step( 0.9, k ) ) * ( k * 26.0 + aLife.y * 3.0 );
  lp = position * show * 1.7;
  lp = vec3( lp.x, -lp.z * sin( spin ), lp.z * cos( spin ) );
  lyaw = aLife.y * 2.0 + k * 3.0;
  vec2 drift = vec2( cos( aLife.y ), sin( aLife.y ) ) * aLife.z + uWind.xy * uWind.z * air * 1.3 + vec2( sin( k * 11.0 + aLife.y ), cos( k * 9.0 + aLife.y * 1.7 ) ) * 0.22 * air;
  home = vec3( home.x + drift.x, mix( home.y, 0.05, air * ( 0.6 + 0.4 * air ) ), home.z + drift.y );
} else {
  // fish: aLife = seconds into its wait, seconds between leaps, heading, size
  float k = mod( uT + aLife.x, aLife.y );
  float fs = aLife.w;
  if ( aPart < 0.5 ) {
    float on = step( k, 1.0 );
    float kk = clamp( k, 0.0, 1.0 );
    float pitch = atan( cos( kk * 3.14159 ) * 2.3, 1.5 );
    vec3 q = position * fs * on;
    q = vec3( q.x, q.y * cos( pitch ) + q.z * sin( pitch ), -q.y * sin( pitch ) + q.z * cos( pitch ) );
    lp = q + vec3( 0.0, sin( kk * 3.14159 ) * 0.75 * fs - 0.1, ( kk - 0.5 ) * 1.5 * fs );
  } else {
    float t0 = aPart < 1.5 ? 0.0 : 0.95;
    float rk = ( k - t0 ) / 0.9;
    float on = step( 0.0, rk ) * step( rk, 1.0 );
    float rad = ( 0.1 + rk * 0.5 ) * fs * on * mix( 1.0, mix( 0.55, 1.0, rk ), position.y );
    lp = vec3( position.x * rad, 0.03, position.z * rad + ( t0 - 0.5 ) * 1.5 * fs );
  }
  lyaw = aLife.z;
}
vec3 transformed = home + vec3( lp.x * cos( lyaw ) + lp.z * sin( lyaw ), lp.y, -lp.x * sin( lyaw ) + lp.z * cos( lyaw ) );
if ( uKind > 2.5 ) {
  // bird: steered on the CPU (its instance matrix); only the wings move here.
  // aLife = how wide the beat is, its phase, its speed, how folded the wing is (1 = tucked in);
  // aPart = the side of the wing (sign) and how far out along it (0 at the root .. 1 at the tip), 0 on the body
  vec3 bp = position;
  if ( aPart != 0.0 ) {
    float span = abs( aPart );
    float ang = aLife.x * sin( uT * aLife.z + aLife.y ) * ( 0.55 + 0.45 * span ) + 0.1 * ( 1.0 - aLife.w );
    float root = 0.04 * sign( aPart );
    float reach = ( bp.x - root ) * ( 1.0 - 0.85 * aLife.w );
    bp.x = root + reach * cos( ang );
    bp.y += abs( reach ) * sin( ang );
    bp.z -= span * 0.15 * aLife.w;
  }
  transformed = ( instanceMatrix * vec4( bp, 1.0 ) ).xyz;
}`;

// kind: 0 butterflies, 1 petals, 2 fish, 3 birds. amount: a uniform the caller turns (wings open, share of petals falling).
function lifeMaterial(kind, amount) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uT: AMBIENT_TIME, uWind: WIND.uWind, uKind: { value: kind }, uAmount: amount });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT;\nuniform vec4 uWind;\nuniform float uKind;\nuniform float uAmount;\nattribute vec4 aLife;\nattribute float aPart;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3( 0.0, 1.0, 0.0 );')
      .replace('#include <begin_vertex>', LIFE)
      .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4( transformed, 1.0 );\ngl_Position = projectionMatrix * mvPosition;');
  };
  material.customProgramCacheKey = () => 'roji-life';
  return material;
}

// A small list of triangles with a colour and one extra number per vertex.
class Tris {
  constructor() {
    this.p = [];
    this.c = [];
    this.e = [];
  }
  // a, b, c: [x, y, z]; col: [r, g, b] or one grey level; extra: one number or one per corner; both: seen from either side
  tri(a, b, c, col = 1, extra = 0, both = false) {
    const cc = typeof col === 'number' ? [col, col, col] : col;
    const ee = typeof extra === 'number' ? [extra, extra, extra] : extra;
    this.p.push(...a, ...b, ...c);
    this.c.push(...cc, ...cc, ...cc);
    this.e.push(...ee);
    if (both) {
      this.p.push(...a, ...c, ...b);
      this.c.push(...cc, ...cc, ...cc);
      this.e.push(ee[0], ee[2], ee[1]);
    }
  }
  geometry(extraName) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (extraName) g.setAttribute(extraName, new THREE.Float32BufferAttribute(this.e, 1));
    g.computeVertexNormals();
    return g;
  }
}

const M4 = new THREE.Matrix4();
const COL = new THREE.Color();
function instanced(geo, material, list, reach) {
  const im = new THREE.InstancedMesh(geo, material, list.length);
  list.forEach((it, i) => {
    im.setMatrixAt(i, M4.makeTranslation(it.x, it.y, it.z));
    if (it.col) im.setColorAt(i, COL.set(it.col));
  });
  // The shader moves each one round its home: grow the bounds by how far it roams
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), reach);
  im.computeBoundingSphere();
  im.castShadow = false;
  im.receiveShadow = false;
  return im;
}

// ---------------------------------------------------------------- clouds
// The low clouds that drift round the island: one instanced mesh, each puff sliding with its cloud.
function buildClouds() {
  const r = rng(21);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.25, flatShading: true });
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const spots = [
    [-112, 2.5, 40], [-110, 4, -10], [122, 3, 50], [122, 4.5, 0], [-18, 3.5, 83], [14, 4, 82], [-40, 5, -90], [20, 5.5, -90], [40, 3.5, 82], [-62, 3.5, 80], [-112, 4, -55], [122, 4, -52],
  ];
  const puffs = [];
  for (const [x, y, z] of spots) {
    const n = 4 + Math.floor(r() * 3);
    const speed = 0.3 + r() * 0.3;
    const phase = r() * 10;
    for (let i = 0; i < n; i++) {
      const sc = 1 + r() * 1.3;
      puffs.push({ x: x + (i - n / 2) * 1.5 + r(), y: y + r() * 0.8, z: z + (r() - 0.5) * 1.5, sc, speed, phase });
    }
  }
  const im = new THREE.InstancedMesh(geo, mat, puffs.length);
  const s = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  puffs.forEach((p, i) => im.setMatrixAt(i, M4.compose(v.set(p.x, p.y, p.z), q, s.set(p.sc * 1.2, p.sc * 0.8, p.sc))));
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.computeBoundingSphere();
  im.boundingSphere.radius += 5;
  // Each cloud slides and bobs as one: only its puffs' positions change (60 numbers a frame), and the
  // material stays a plain one, so it needs no shader of its own
  const e = im.instanceMatrix.array;
  const update = (t) => {
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      e[i * 16 + 12] = p.x + Math.sin(t * 0.05 * p.speed + p.phase) * 4;
      e[i * 16 + 13] = p.y + Math.sin(t * 0.4 + p.phase) * 0.3;
    }
    im.instanceMatrix.needsUpdate = true;
  };
  return { mesh: im, mat, update };
}

// ---------------------------------------------------------------- motes and fireflies
// By day: motes of light rising slowly all over the island. After dusk half of them go out and the rest
// sink toward the grass, turn yellow-green and blink, each to its own beat: fireflies.
function buildMotes(inLand) {
  const r = rng(22);
  const n = 520;
  const pos = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const [x, z] = inLand(r);
    pos.set([x, r() * 3, z], i * 3);
    seed[i] = r() * 10;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const tex = canvasTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,240,1)');
    g.addColorStop(0.3, 'rgba(255,230,160,0.8)');
    g.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
  const mat = new THREE.PointsMaterial({ size: 0.22, map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const uNight = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uT = AMBIENT_TIME;
    sh.uniforms.uNight = uNight;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT;\nuniform float uNight;\nattribute float aSeed;\nvarying float vBlink;\nfloat moteSize;')
      .replace(
        '#include <begin_vertex>',
        `float rise = mod( position.y + uT * 0.18, 3.2 );
vec3 transformed = vec3( position.x + sin( uT * 0.7 + aSeed ) * 0.4, 0.2 + rise * mix( 1.0, 0.4, uNight ), position.z + cos( uT * 0.6 + aSeed ) * 0.4 );
float lit = step( 0.4, fract( aSeed * 7.31 ) );
float beat = smoothstep( 0.15, 0.9, sin( uT * ( 1.1 + fract( aSeed * 3.7 ) ) + aSeed * 9.0 ) );
vBlink = mix( 1.0, lit * beat, uNight ) * smoothstep( 0.0, 0.3, rise ) * ( 1.0 - smoothstep( 2.9, 3.2, rise ) );
moteSize = mix( 1.0, 0.8 + 0.7 * beat, uNight );`,
      )
      .replace('#include <logdepthbuf_vertex>', 'gl_PointSize *= moteSize;\n#include <logdepthbuf_vertex>');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBlink;').replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( diffuse, opacity * vBlink );');
  };
  mat.customProgramCacheKey = () => 'roji-motes';
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return { mesh: pts, mat, uNight, tex };
}

// ---------------------------------------------------------------- butterflies
function buildButterflies(flowerSpots) {
  const r = rng(23);
  const T = new Tris();
  for (const sx of [1, -1]) {
    const R1 = [0.02 * sx, 0, 0.03];
    const R2 = [0.02 * sx, 0, -0.05];
    const U1 = [0.2 * sx, 0, 0.15];
    const U2 = [0.25 * sx, 0, 0.02];
    const L1 = [0.17 * sx, 0, -0.15];
    const L2 = [0.06 * sx, 0, -0.13];
    T.tri(R1, U1, U2, 1, 0, true);
    T.tri(R1, U2, R2, 0.92, 0, true);
    T.tri(R2, U2, L1, 0.85, 0, true);
    T.tri(R2, L1, L2, 0.8, 0, true);
  }
  const geo = T.geometry();
  const cols = ['#ffb4d0', '#ffe37a', '#b9a4ff', '#8fd8ff', '#ffffff', '#ffc48a'];
  const list = [];
  const fly = [];
  for (let i = 0; i < 14; i++) {
    const spot = flowerSpots[Math.floor(r() * flowerSpots.length)];
    list.push({ x: spot.x, y: 0.8, z: spot.z, col: cols[i % cols.length] });
    fly.push(r() * 10, 1.2 + r() * 2, 0, 0);
  }
  geo.setAttribute('aLife', new THREE.InstancedBufferAttribute(new Float32Array(fly), 4));
  const uShow = { value: 1 };
  return { mesh: instanced(geo, lifeMaterial(0, uShow), list, 5), uShow };
}

// ---------------------------------------------------------------- petals
// A few petals always falling from each blossom tree, carried by the wind, tumbling, then lying a moment.
function buildPetals(blossoms) {
  const r = rng(24);
  const T = new Tris();
  T.tri([-0.05, 0, 0], [0, 0, 0.035], [0.05, 0, 0], 1, 0, true);
  T.tri([-0.05, 0, 0], [0.05, 0, 0], [0, 0, -0.035], 0.9, 0, true);
  const geo = T.geometry();
  const list = [];
  const par = [];
  const white = new THREE.Color('#ffffff');
  for (const b of blossoms) {
    for (let k = 0; k < 8; k++) {
      list.push({ x: b.x, y: 2.0 * b.s, z: b.z, col: '#' + new THREE.Color(b.col).lerp(white, 0.3 + r() * 0.3).getHexString() });
      par.push(r(), r() * 6.283, (0.25 + r() * 0.85) * b.s, 5 + r() * 4.5);
    }
  }
  geo.setAttribute('aLife', new THREE.InstancedBufferAttribute(new Float32Array(par), 4));
  const uPetals = { value: 0.7 };
  return { mesh: instanced(geo, lifeMaterial(1, uPetals), list, 6), uPetals };
}

// ---------------------------------------------------------------- fish
// Now and then a fish leaps out of the sea a little way off the shore, with a ring where it leaves the
// water and another where it lands.
function buildFish(outline, centre) {
  const r = rng(25);
  const T = new Tris();
  const back = [0.36, 0.52, 0.72];
  const belly = [0.87, 0.92, 0.96];
  const N = [0, 0, 0.22];
  const Tp = [0, 0.075, 0.02];
  const Bt = [0, -0.06, 0.02];
  const Lf = [-0.04, 0, 0.03];
  const Rt = [0.04, 0, 0.03];
  const Tl = [0, 0, -0.17];
  T.tri(N, Rt, Tp, back);
  T.tri(N, Tp, Lf, back);
  T.tri(N, Bt, Rt, belly);
  T.tri(N, Lf, Bt, belly);
  T.tri(Tl, Tp, Rt, back);
  T.tri(Tl, Lf, Tp, back);
  T.tri(Tl, Rt, Bt, belly);
  T.tri(Tl, Bt, Lf, belly);
  T.tri([0, 0, -0.15], [0, 0.09, -0.28], [0, -0.08, -0.28], back, 0, true);
  // The two rings: flat, radius 1, the inner edge marked by y = 1 (the shader thins the ring as it spreads)
  for (const part of [1, 2]) {
    const seg = 12;
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2;
      const a1 = ((i + 1) / seg) * Math.PI * 2;
      const o0 = [Math.sin(a0), 0, Math.cos(a0)];
      const o1 = [Math.sin(a1), 0, Math.cos(a1)];
      const i0 = [Math.sin(a0), 1, Math.cos(a0)];
      const i1 = [Math.sin(a1), 1, Math.cos(a1)];
      T.tri(o0, o1, i1, 1, part);
      T.tri(o0, i1, i0, 1, part);
    }
  }
  const geo = T.geometry('aPart');
  const list = [];
  const par = [];
  const n = 30;
  for (let i = 0; i < n; i++) {
    const p = outline[Math.floor(((i + r() * 0.8) / n) * outline.length) % outline.length];
    const dx = p.x - centre.x;
    const dz = p.y - centre.z;
    const len = Math.hypot(dx, dz) || 1;
    const out = 4.5 + r() * 6;
    list.push({ x: p.x + (dx / len) * out, y: -1.25, z: p.y + (dz / len) * out });
    par.push(r() * 20, 7 + r() * 11, r() * 6.283, 0.9 + r() * 0.5);
  }
  geo.setAttribute('aLife', new THREE.InstancedBufferAttribute(new Float32Array(par), 4));
  return { mesh: instanced(geo, lifeMaterial(2, { value: 1 }), list, 2.5) };
}

// ---------------------------------------------------------------- birds
// Small birds sit on the grass, on rocks and on lamp posts near the player, peck and hop, and fly off to
// another perch when a character walks up to them. Gulls wheel over the nearest shore.
const SONG_COLS = ['#8a6a4f', '#5b7fbf', '#d9694a', '#f2d04b', '#7d8590', '#ffffff', '#8a6a4f', '#b98a5e', '#5b7fbf'];
const GULLS = 4;

function birdGeometry() {
  const T = new Tris();
  const nose = [0, 0.02, 0.13];
  const tail = [0, 0.0, -0.12];
  const top = [0, 0.06, 0];
  const bot = [0, -0.045, 0];
  const L = [-0.05, 0, 0];
  const R = [0.05, 0, 0];
  T.tri(nose, R, top, 0.85);
  T.tri(nose, top, L, 0.85);
  T.tri(nose, bot, R, 1);
  T.tri(nose, L, bot, 1);
  T.tri(tail, top, R, 0.8);
  T.tri(tail, L, top, 0.8);
  T.tri(tail, R, bot, 0.95);
  T.tri(tail, bot, L, 0.95);
  // head and beak
  const hc = [0, 0.075, 0.11];
  const hr = 0.045;
  const H = (x, y, z) => [hc[0] + x * hr, hc[1] + y * hr, hc[2] + z * hr];
  const hp = [H(0, 1, 0), H(0, -1, 0), H(1, 0, 0), H(-1, 0, 0), H(0, 0, 1), H(0, 0, -1)];
  for (const [a, b, c] of [[0, 4, 2], [0, 3, 4], [0, 2, 5], [0, 5, 3], [1, 2, 4], [1, 4, 3], [1, 5, 2], [1, 3, 5]]) T.tri(hp[a], hp[b], hp[c], 0.9);
  T.tri(H(0.3, 0.1, 0.9), H(-0.3, 0.1, 0.9), [0, 0.065, 0.2], [1, 0.62, 0.2]);
  T.tri(H(-0.3, 0.1, 0.9), H(0.3, 0.1, 0.9), [0, 0.065, 0.2], [1, 0.62, 0.2]);
  // tail fan
  T.tri([0, 0.005, -0.09], [0.045, 0.012, -0.24], [-0.045, 0.012, -0.24], 0.6, 0, true);
  // wings: the extra number is the side (sign) and how far out along the wing (0 root .. 1 tip)
  for (const sx of [1, -1]) {
    const r1 = [0.04 * sx, 0.03, 0.06];
    const r2 = [0.04 * sx, 0.03, -0.06];
    const m1 = [0.2 * sx, 0.03, 0.045];
    const m2 = [0.2 * sx, 0.03, -0.075];
    const tip = [0.36 * sx, 0.03, -0.045];
    T.tri(r1, m1, m2, 0.7, [0.01 * sx, 0.5 * sx, 0.5 * sx], true);
    T.tri(r1, m2, r2, 0.7, [0.01 * sx, 0.5 * sx, 0.01 * sx], true);
    T.tri(m1, tip, m2, 0.45, [0.5 * sx, sx, 0.5 * sx], true);
  }
  return T.geometry('aPart');
}

class Birds {
  // perches: [{ x, y, z, ground }] where a bird may sit; shore(x, z) -> [x, z] 9 m off the nearest shore
  constructor(perches, shore) {
    const r = rng(26);
    this.r = r;
    this.perches = perches;
    this.shore = shore;
    const n = SONG_COLS.length + GULLS;
    const geo = birdGeometry();
    this.flap = new Float32Array(n * 4);
    this.flapAttr = new THREE.InstancedBufferAttribute(this.flap, 4);
    this.flapAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aLife', this.flapAttr);
    const mat = lifeMaterial(3, { value: 1 });
    this.mesh = new THREE.InstancedMesh(geo, mat, n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; // they fly anywhere; the mesh is hidden when no bird is about
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.birds = [];
    for (let i = 0; i < n; i++) {
      const gull = i >= SONG_COLS.length;
      this.mesh.setColorAt(i, COL.set(gull ? '#f6f8fa' : SONG_COLS[i]));
      this.birds.push({
        gull,
        state: 'hidden',
        wait: gull ? 0 : 0.3 + i * 0.5,
        pos: new THREE.Vector3(0, -50, 0),
        from: new THREE.Vector3(),
        to: new THREE.Vector3(),
        yaw: r() * 6.28,
        pitch: 0,
        roll: 0,
        size: gull ? 1.5 : 1.15 + r() * 0.25,
        k: 0,
        dur: 1,
        spot: null,
        idle: 1 + r() * 3,
        act: null,
        // gulls: their own circle round the flock's centre
        rad: 5 + r() * 6,
        turn: (0.32 + r() * 0.2) * (r() < 0.5 ? -1 : 1),
        ang: r() * 6.28,
        high: 4.5 + r() * 3,
        ph: r() * 10,
      });
    }
    this.centre = new THREE.Vector3(0, 0, 200);
    this.centreTo = new THREE.Vector3();
    this.centreAt = -1;
    this.shown = 0;
    this.e = new THREE.Euler(0, 0, 0, 'YXZ');
    this.q = new THREE.Quaternion();
    this.s = new THREE.Vector3();
    this.zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, this.zero);
  }

  // A free perch between rmin and rmax of (x, z), not right beside either character
  pick(x, z, rmin, rmax, a, b, awayX = 0, awayZ = 0) {
    const P = this.perches;
    for (let tries = 0; tries < 24; tries++) {
      const s = P[Math.floor(this.r() * P.length)];
      if (s.taken) continue;
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < rmin || d > rmax) continue;
      if ((s.x - a.x) ** 2 + (s.z - a.z) ** 2 < 36 || (s.x - b.x) ** 2 + (s.z - b.z) ** 2 < 36) continue;
      if ((awayX || awayZ) && (s.x - x) * awayX + (s.z - z) * awayZ < 0 && tries < 16) continue;
      return s;
    }
    return null;
  }

  flyTo(b, spot, fromFar) {
    if (b.spot) b.spot.taken = false;
    b.spot = spot;
    if (spot) {
      spot.taken = true;
      b.to.set(spot.x, spot.y, spot.z);
    }
    if (fromFar) {
      const a = this.r() * 6.283;
      b.pos.set(b.to.x + Math.cos(a) * 24, 9 + this.r() * 3, b.to.z + Math.sin(a) * 24);
    }
    b.from.copy(b.pos);
    b.k = 0;
    b.dur = Math.min(6, Math.max(1.3, b.from.distanceTo(b.to) / 7.5));
    b.state = 'fly';
    b.act = null;
  }

  // show: 1 when birds are about (day, no heavy rain or snow), 0 when they are gone
  // gulls: false when the player is too far inland to see the shore (the gulls are then left out)
  update(dt, t, a, b, show, gulls = true) {
    this.shown += (show - this.shown) * Math.min(1, dt * 1.2);
    let any = false;
    let moved = false; // only send the birds to the GPU on frames when one of them moved
    const F = this.flap;
    // The gulls' centre follows the shore nearest the player, slowly
    if (t - this.centreAt > 1) {
      this.centreAt = t;
      const [sx, sz] = this.shore(a.x, a.z);
      this.centreTo.set(sx, 0, sz);
      if (this.centre.distanceTo(this.centreTo) > 110) this.centre.copy(this.centreTo);
    }
    const cd = this.centre.distanceTo(this.centreTo);
    if (cd > 0.01) this.centre.lerp(this.centreTo, Math.min(1, (4 * dt) / cd));

    this.birds.forEach((bd, i) => {
      const f = i * 4;
      let scale = bd.size;
      if (bd.gull && !gulls) scale = 0;
      else if (bd.gull) {
        moved = true;
        bd.ang += bd.turn * dt;
        const flapNow = 0.5 + 0.5 * Math.sin(t * 0.35 + bd.ph * 3) > 0.72;
        bd.pos.set(this.centre.x + Math.cos(bd.ang) * bd.rad, bd.high + Math.sin(t * 0.5 + bd.ph) * 0.6, this.centre.z + Math.sin(bd.ang) * bd.rad);
        // heading along the circle, banked into the turn
        bd.yaw = Math.atan2(-Math.sin(bd.ang) * bd.turn, Math.cos(bd.ang) * bd.turn);
        bd.roll = -Math.sign(bd.turn) * 0.32;
        bd.pitch = 0;
        F[f] += ((flapNow ? 0.75 : 0.12) - F[f]) * Math.min(1, dt * 4);
        F[f + 1] = bd.ph;
        F[f + 2] = 7;
        F[f + 3] = 0;
        scale *= this.shown;
      } else if (bd.state === 'hidden') {
        scale = 0;
        bd.wait -= dt;
        if (show > 0.5 && bd.wait < 0) {
          const s = this.pick(a.x, a.z, 9, 28, a, b);
          if (s) this.flyTo(bd, s, true);
          else bd.wait = 1.5;
        }
      } else if (bd.state === 'fly') {
        moved = true;
        bd.k = Math.min(1, bd.k + dt / bd.dur);
        const k = bd.k * bd.k * (3 - 2 * bd.k);
        const dist = bd.from.distanceTo(bd.to);
        const px = bd.pos.x;
        const py = bd.pos.y;
        const pz = bd.pos.z;
        bd.pos.lerpVectors(bd.from, bd.to, k);
        bd.pos.y += Math.sin(Math.PI * k) * (1.6 + dist * 0.07);
        const vx = bd.pos.x - px;
        const vy = bd.pos.y - py;
        const vz = bd.pos.z - pz;
        const vh = Math.hypot(vx, vz);
        if (vh > 1e-4) {
          bd.yaw = Math.atan2(vx, vz);
          bd.pitch = Math.atan2(vy, vh) * 0.7;
        }
        bd.roll = 0;
        F[f] = bd.k > 0.88 ? 0.35 : 0.95;
        F[f + 1] = bd.ph;
        F[f + 2] = 24;
        F[f + 3] = 0;
        if (bd.k >= 1) {
          if (bd.spot) {
            bd.state = 'perch';
            bd.pitch = 0;
            bd.idle = 0.6 + this.r() * 2.5;
          } else {
            bd.state = 'hidden';
            bd.wait = 2 + this.r() * 4;
          }
        }
      } else {
        // perched
        F[f] = 0;
        F[f + 3] = 1;
        const da = (bd.pos.x - a.x) ** 2 + (bd.pos.z - a.z) ** 2;
        const db = (bd.pos.x - b.x) ** 2 + (bd.pos.z - b.z) ** 2;
        const near = bd.spot.ground ? 3.4 : 2.4;
        if (show < 0.5) {
          // off to shelter: up and away, then gone
          const ang = this.r() * 6.283;
          bd.to.set(bd.pos.x + Math.cos(ang) * 22, 11, bd.pos.z + Math.sin(ang) * 22);
          this.flyTo(bd, null, false);
        } else if (da < near * near || db < near * near) {
          const who = da < db ? a : b;
          const s = this.pick(bd.pos.x, bd.pos.z, 8, 30, a, b, bd.pos.x - who.x, bd.pos.z - who.z);
          if (s) this.flyTo(bd, s, false);
          else {
            const len = Math.sqrt(Math.min(da, db)) || 1;
            bd.to.set(bd.pos.x + ((bd.pos.x - who.x) / len) * 20, 10, bd.pos.z + ((bd.pos.z - who.z) / len) * 20);
            this.flyTo(bd, null, false);
          }
        } else if (da > 46 * 46) {
          // left behind: come and sit near the player again
          const s = this.pick(a.x, a.z, 9, 28, a, b);
          if (s) this.flyTo(bd, s, da > 70 * 70);
        } else {
          bd.idle -= dt;
          if (!bd.act && bd.idle < 0) {
            const roll = this.r();
            bd.act = roll < 0.5 ? { type: 'peck', t: 0, dur: 0.5 } : roll < 0.8 || !bd.spot.ground ? { type: 'turn', t: 0, dur: 0.18, by: (this.r() - 0.5) * 2.6 } : { type: 'hop', t: 0, dur: 0.32, dir: this.r() * 6.283 };
            if (bd.act.type === 'hop') bd.yaw = Math.atan2(Math.cos(bd.act.dir), Math.sin(bd.act.dir));
            bd.idle = 0.7 + this.r() * 2.8;
          }
          if (bd.act) {
            moved = true;
            const A = bd.act;
            const step = Math.min(dt, A.dur - A.t) / A.dur;
            A.t += dt;
            const k = Math.min(1, A.t / A.dur);
            if (A.type === 'peck') bd.pitch = -Math.abs(Math.sin(k * Math.PI * 2)) * 0.7;
            else if (A.type === 'turn') bd.yaw += A.by * step;
            else {
              bd.pos.x += Math.cos(A.dir) * 0.3 * step;
              bd.pos.z += Math.sin(A.dir) * 0.3 * step;
              bd.pos.y = bd.spot.y + Math.sin(k * Math.PI) * 0.09;
            }
            if (k >= 1) {
              bd.act = null;
              bd.pitch = 0;
              bd.pos.y = bd.spot.y;
            }
          }
        }
      }
      if (scale > 0.01) {
        any = true;
        this.e.set(-bd.pitch, bd.yaw, bd.roll);
        this.mesh.setMatrixAt(i, M4.compose(bd.pos, this.q.setFromEuler(this.e), this.s.setScalar(scale)));
      } else this.mesh.setMatrixAt(i, this.zero);
    });
    this.mesh.visible = any;
    // One more send on the frame after the last move, so a bird that just landed is drawn folded and still
    if (moved || this.wasMoved || any !== this.wasAny) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.flapAttr.needsUpdate = true;
    }
    this.wasMoved = moved;
    this.wasAny = any;
  }
}

// ---------------------------------------------------------------- all of it
// o: { outline, centre: { x, z }, inLand(r) -> [x, z], flowerSpots, blossoms: [{ x, z, s, col }], perches, shore }
export function buildAmbient(scene, o) {
  const group = new THREE.Group();
  const clouds = buildClouds();
  const motes = buildMotes(o.inLand);
  const butterflies = buildButterflies(o.flowerSpots);
  const petals = o.blossoms.length ? buildPetals(o.blossoms) : null;
  const fish = buildFish(o.outline, o.centre);
  const birds = new Birds(o.perches, o.shore);
  group.add(clouds.mesh, motes.mesh, butterflies.mesh, fish.mesh, birds.mesh);
  if (petals) group.add(petals.mesh);
  scene.add(group);
  const fire = new THREE.Color('#d6ff7a');
  const white = new THREE.Color('#ffffff');
  let fair = 1; // 1 fair weather .. 0 heavy rain or snow
  let frame = 0;
  return {
    group,
    cloudMat: clouds.mat,
    sparkleMat: motes.mat,
    sparkleTex: motes.tex,
    birds, // read by tests
    // night: 0 day .. 1 full night; W: the weather now; a, b: where the two characters are
    update(dt, t, { inside, night, W, a, b, strength, nearSea, nearShore }) {
      group.visible = !inside;
      if (inside) return;
      AMBIENT_TIME.value = t;
      // The clouds move a few millimetres a frame: placing them every fourth frame is enough
      if (frame++ % 4 === 0) clouds.update(t);
      const wet = W ? Math.min(1, Math.max(W.rain, W.snow) * 1.6) : 0;
      fair += (1 - wet - fair) * Math.min(1, dt * 0.8);
      // Motes by day, fireflies by night; neither in rain or snow
      motes.uNight.value = night;
      motes.mat.opacity = (0.55 + Math.sin(t * 1.7) * 0.2 * (1 - night)) * (1 + night * 0.8) * fair;
      motes.mat.size = 0.22 + night * 0.3;
      motes.mat.color.copy(white).lerp(fire, night);
      motes.mesh.visible = fair > 0.03;
      // Butterflies in daylight and fair weather only: they fold away as it turns
      const bf = Math.max(0, Math.min(1, (fair - 0.6) / 0.3)) * Math.max(0, Math.min(1, (0.5 - night) / 0.25));
      butterflies.uShow.value = bf;
      butterflies.mesh.visible = bf > 0.01;
      if (petals) {
        petals.uPetals.value = Math.min(1, 0.4 + strength * 0.4) * (W ? 1 - Math.min(1, W.snow * 2) : 1);
        petals.mesh.visible = petals.uPetals.value > 0.02;
      }
      fish.mesh.visible = !!nearSea;
      birds.update(dt, t, a, b, night < 0.55 && fair > 0.45 ? 1 : 0, nearShore);
    },
  };
}
