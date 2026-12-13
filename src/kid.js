import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, mesh, damp, clamp } from './util.js';
import { hasSkirt, resolveLook } from './looks.js';
import { hairStrands, hairShine } from './looks/textures.js';
import { buildBody, settleLimbs, legSpec, LEG0, HIP_Y, ANKLE_UP } from './looks/clothes.js';
import { PROP } from './looks/proportions.js';
import { buildHair } from './looks/hair.js';
import { buildSkull, buildFeatures } from './looks/face.js';
import { buildAccessories } from './looks/accessories.js';

// A chibi kid (Roji, Homama or anyone in town) built from primitives and a look from looks.js.
// Frame: feet at y = 0, faces local +Z, about 1.4 units tall.
// Limb arrays: index 0 is the kid's left side (+X), index 1 the right side (-X).
// The pieces come from src/looks/: clothes.js (legs, torso, arms, every outfit), hair.js, face.js and
// accessories.js. A look without the newer fields (see looks.js) is built as it always was.

// The latest player characters built (a few at most), so each can find the other to look at. They are
// held weakly (WeakRef): a plain list kept the two of every finished minigame alive, and through their
// parents the whole finished scene with its geometry (about 10 MB of heap after a few games).
const PLAYERS = [];
// Scratch values for the leg work in update (nothing is made per frame)
const _inv = new THREE.Matrix4();
const _v = new THREE.Vector3();
const hairCache = new Map();
// One white material per shading mode for batched kid parts, shared by every kid: colour and roughness come
// from each vertex (the pieces' own values), so the shading matches the separate pieces exactly.
const batchMats = new Map();
function batchMat(m) {
  const key = `${m.flatShading}|${m.side}`;
  if (batchMats.has(key)) return batchMats.get(key);
  const bm = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 1, metalness: 0, flatShading: m.flatShading, side: m.side });
  bm.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float batchRough;\nvarying float vBatchRough;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBatchRough = batchRough;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBatchRough;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vBatchRough;');
  };
  bm.customProgramCacheKey = () => 'kid-batch';
  batchMats.set(key, bm);
  batchSet.add(bm);
  return bm;
}

// Hair: locks of strands in the map, a soft wavy shine near the top of each piece in the emissive map.
function hairMat(hex) {
  if (hairCache.has(hex)) return hairCache.get(hex);
  const map = hairStrands();
  const shine = hairShine();
  const c = new THREE.Color(hex);
  const hsl = {};
  c.getHSL(hsl);
  const glow = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 0.8), Math.min(0.85, hsl.l * 0.6 + 0.3));
  const m = new THREE.MeshStandardMaterial({ color: c, map, roughness: 0.5, emissive: glow, emissiveMap: shine, emissiveIntensity: 0.3 });
  hairCache.set(hex, m);
  return m;
}

export const EMOTES = {
  wave: { name: 'Wave', duration: 1.8 },
  dance: { name: 'Dance', duration: 3.6 },
  spin: { name: 'Spin', duration: 1.5 },
  cheer: { name: 'Cheer', duration: 1.7 },
  heart: { name: 'Heart', duration: 2.2 },
  bow: { name: 'Bow', duration: 1.4 },
  // More dances. duo: a dance for two; when the partner is close they take their place for it
  // ('side': side by side holding hands, 'face': facing each other). See src/life/npcs/dances.js.
  dabke: { name: 'Dabke', duration: 4.8, duo: 'side' },
  slow: { name: 'Slow dance', duration: 7.2, duo: 'face' },
  twirl: { name: 'Twirl', duration: 2.2 },
  robot: { name: 'Robot', duration: 3.6 },
  salsa: { name: 'Salsa', duration: 4.2, duo: 'face' },
  moonwalk: { name: 'Moonwalk', duration: 3.4 },
  hop: { name: 'Happy hop', duration: 2.8 },
  shimmy: { name: 'Shimmy', duration: 2.6 },
  ballet: { name: 'Ballet', duration: 3.8 },
  jazz: { name: 'Jazz hands', duration: 2.4 },
  // Moves for two (games and places trigger these; they are not on the dance wheel)
  kiss: { name: 'Kiss', duration: 1.6, wheel: false },
  hug: { name: 'Hug', duration: 2.4, wheel: false },
  nod: { name: 'Nod', duration: 1.6, wheel: false },
  // With people around town (src/life/npcs.js)
  highfive: { name: 'High five', duration: 1.3, wheel: false },
  handshake: { name: 'Handshake', duration: 1.6, wheel: false },
  selfie: { name: 'Selfie', duration: 2.4, wheel: false },
};

// Robot dance poses, one every 0.3 s: [left arm x, left arm z, right arm x, right arm z, body turn, head turn]
const ROBOT = [
  [-1.57, 0.1, -1.57, -0.1, 0, 0],
  [0, 1.57, -1.57, -0.1, 0.5, -0.4],
  [0, 1.57, 0, -1.57, 0, 0.4],
  [-1.57, 0.1, 0.3, -2.5, -0.5, 0],
  [0.3, 2.5, 0.3, -2.5, 0, 0],
  [-0.8, 0.9, -0.8, -0.9, 0.5, 0.4],
  [0, 1.57, -1.57, -0.1, -0.5, -0.4],
  [-1.57, 0.1, -1.57, -0.1, 0, 0],
];
const ROBOT_REST = [0, 0.18, 0, -0.18, 0, 0];
// How much each move widens the smile
const JOY = { wave: 1, cheer: 1, hug: 0.8, heart: 1, highfive: 1, selfie: 1, hop: 1, dance: 0.6, twirl: 0.7, dabke: 0.6, salsa: 0.6 };
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const bump = (x, a, b) => (x <= a || x >= b ? 0 : Math.sin((Math.PI * (x - a)) / (b - a)));

// ---- A kid's shadow in one draw call
// The sun's shadow pass draws every solid piece of a kid again: about 18 draw calls for Roji. That pass keeps
// depth only, so the pieces' points are copied once into one geometry with the number of the piece they
// belong to, and a depth shader moves each point by its own piece's matrix. The same triangles land in the
// same place in the shadow map with one draw call (two when some pieces are drawn on both sides). The
// pieces themselves stop casting, and the mesh that carries the copy is never part of the picture.
const SHADOW_PIECES = 48; // matrices the depth shader takes; pieces over that keep casting on their own
const SHADOW_MIN = 4; // fewer casting pieces than this are not worth a carrier
const SHADOW_SYNC = 30; // updates between checks that the pieces are still the ones that were copied
const SHADOW_IDLE = 20; // checks in a row with no shadow pass drawing the kid before its copy is let go
// The frustums of the picture (not of a light). Learnt from the round blob under a kid: it casts no
// shadow, so only the picture pass ever asks whether it is in view.
const viewFrustums = new WeakSet();
const shadowSphere = new THREE.Sphere(new THREE.Vector3(), 3);
// What a carrier is drawn with if a picture pass ever reaches it: nothing at all. See-through on purpose,
// so code that gathers a kid's solid pieces (the batch above, skins, silhouettes) leaves it alone.
const carrierMats = new Map();
function carrierMat(side) {
  if (!carrierMats.has(side)) carrierMats.set(side, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, transparent: true, side }));
  return carrierMats.get(side);
}
function freeArray() {
  this.array = null;
}
function emptyArray() {
  if (this.array) this.array = new this.array.constructor(0);
}
function shadowCarrier(kid, list, side) {
  const root = kid.root;
  const geos = list.map((o) => o.geometry);
  let nv = 0;
  let ni = 0;
  for (const g of geos) {
    nv += g.attributes.position.count;
    ni += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(nv * 3);
  const piece = new Uint8Array(nv);
  const index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0;
  let k = 0;
  geos.forEach((g, n) => {
    const a = g.attributes.position;
    if (a.isBufferAttribute && a.itemSize === 3 && a.array instanceof Float32Array) pos.set(a.array.subarray(0, a.count * 3), v * 3);
    else {
      for (let i = 0; i < a.count; i++) {
        pos[(v + i) * 3] = a.getX(i);
        pos[(v + i) * 3 + 1] = a.getY(i);
        pos[(v + i) * 3 + 2] = a.getZ(i);
      }
    }
    piece.fill(n, v, v + a.count);
    // A mirrored piece (a left arm made from the right one) has its triangles turned back to face out
    const flip = list[n].matrixWorld.determinant() < 0;
    const k0 = k;
    if (g.index) for (let i = 0; i < g.index.count; i++) index[k++] = v + g.index.getX(i);
    else for (let i = 0; i < a.count; i++) index[k++] = v + i;
    if (flip) {
      for (let i = k0; i + 2 < k; i += 3) {
        const t = index[i + 1];
        index[i + 1] = index[i + 2];
        index[i + 2] = t;
      }
    }
    v += a.count;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('kidPiece', new THREE.BufferAttribute(piece, 1));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  // The copy is only ever read by the graphics chip: let the arrays go once it has them (as texmem.js does
  // for the town's merged meshes), so a kid's shadow costs no memory in the page
  for (const a of [geo.attributes.position, geo.attributes.kidPiece, geo.index]) a.onUpload(freeArray);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
  // Its points sit by the world's origin until the shader moves them: code that measures a place or a kid
  // (Box3.setFromObject) must not count them, so its box is the empty one. The pieces are measured anyway.
  geo.boundingBox = new THREE.Box3();
  const mats = new Float32Array(SHADOW_PIECES * 16);
  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (sh) => {
    sh.uniforms.kidMats = { value: mats };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute float kidPiece;\nuniform mat4 kidMats[${SHADOW_PIECES}];`).replace('#include <begin_vertex>', 'vec3 transformed = (kidMats[int(kidPiece + 0.5)] * vec4(position, 1.0)).xyz;');
  };
  depth.customProgramCacheKey = () => 'kid-shadow';
  const c = new THREE.Mesh(geo, carrierMat(side));
  c.customDepthMaterial = depth;
  c.castShadow = true;
  c.receiveShadow = false;
  // It stays at the origin: the pieces' own world matrices place the points
  c.matrixAutoUpdate = false;
  c.matrixWorldAutoUpdate = false;
  c.userData.shadowCarrier = true;
  c.userData.srcs = list;
  // In a light's view it is where the kid is; in the picture's view it is nowhere
  c.intersectsFrustum = (f) => {
    if (viewFrustums.has(f)) return false;
    const e = root.matrixWorld.elements;
    shadowSphere.center.set(e[12], e[13] + 0.8, e[14]);
    return f.intersectsSphere(shadowSphere);
  };
  // Just before it is drawn into a shadow map: where every piece is now. A piece that is hidden, taken off
  // or under something hidden shrinks to nothing, as it would have dropped out of the pass on its own.
  c.onBeforeShadow = () => {
    kid.shadowIdle = 0;
    for (let i = 0; i < list.length; i++) {
      const src = list[i];
      let on = src.geometry === geos[i];
      if (!on) kid.shadowT = 0; // rebuilt by a place: copy it again on the next update
      let o = src;
      while (on && o !== root) {
        if (!o || !o.visible) on = false;
        else o = o.parent;
      }
      if (on) mats.set(src.matrixWorld.elements, i * 16);
      else mats.fill(0, i * 16, i * 16 + 16);
    }
  };
  c.raycast = () => {}; // a pointer never lands on it
  root.add(c);
  return c;
}

// ---- A kid's picture in a few draw calls (its "coat")
// The same idea for the picture: a kid's own solid pieces are copied once into one geometry per kind of
// material, each point with the number of its piece, its colour and its roughness, and the vertex shader
// moves every point by its own piece's matrix. A kid is then drawn with one call for all its plain pieces,
// one for its textured hair and one for each other material two pieces share, however it is posed. The
// pieces stay where they are in the kid (places and games still reach for them, hide them, move them and
// hit them with a pointer); they only stop being drawn, and the coat follows them every frame. The coat
// casts the kid's shadow too (the casting pieces come first in its index), so nothing is copied twice.
const COAT_PIECES = 40; // matrices one coat's shader takes; pieces over that stay their own draw call
const COAT_TINY = 600; // a textured coat with fewer casting points than this casts no shadow of its own
const COAT_SYNC = 30; // updates between checks that the pieces are still the ones that were copied
const COAT_FAR = 40; // further from the camera than this a kid in view is posed every third update
const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams('');
const COAT_AUTO = !params.has('nocoat'); // ?nocoat: every kid drawn piece by piece, as before (to compare)
const LOD_AUTO = !params.has('nolod'); // ?nolod: every kid posed on every update, as before
let PIC = null; // the frustum of the last picture pass seen
const coatSphere = new THREE.Sphere(new THREE.Vector3(), 2.2);
// A coated piece is never drawn itself. No shadow pass asks it (it casts nothing), so who asks is a picture.
function never(f) {
  if (f !== PIC && !this.castShadow) {
    PIC = f;
    viewFrustums.add(f);
  }
  return false;
}
const plainStandard = (m) => m.isMeshStandardMaterial && !m.map && !m.transparent && m.metalness === 0 && !(m.emissiveIntensity > 0 && m.emissive.getHex() !== 0);
const batchSet = new Set(); // the shared materials of batched pieces (colour and roughness per vertex)
const stockCompile = THREE.Material.prototype.onBeforeCompile;
const stockRender = THREE.Object3D.prototype.onBeforeRender;
const fullArray = (a, size) => !!a && a.isBufferAttribute && a.itemSize === size && !!a.array && a.array.length >= a.count * size;
// Can this piece go into a coat, and which one? Returns the coat's key, or null.
function coatKey(o) {
  if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.isBatchedMesh || !o.userData.kidOwn || !o.frustumCulled) return null;
  const m = o.material;
  const g = o.geometry;
  if (!m || Array.isArray(m) || !m.visible || m.transparent || m.alphaTest > 0 || m.alphaMap || m.displacementMap || m.alphaToCoverage || m.wireframe) return null;
  if (o.customDepthMaterial !== undefined || (o.onBeforeRender !== stockRender && !o.onBeforeRender.kidSpy) || !g || g.userData.freed || g.morphAttributes.position) return null;
  const at = g.attributes;
  if (!fullArray(at.position, 3) || !(at.position.array instanceof Float32Array) || !fullArray(at.normal, 3) || (g.index && !(g.index.array && g.index.array.length >= g.index.count))) return null;
  const tail = `${m.side}|${o.receiveShadow}`;
  if (batchSet.has(m)) return fullArray(at.color, 3) && fullArray(at.batchRough, 1) ? `plain|${m.flatShading}|${tail}` : null;
  if (m.onBeforeCompile !== stockCompile || m.vertexColors) return null;
  if (plainStandard(m)) return `plain|${m.flatShading}|${tail}`;
  if (!m.isMeshStandardMaterial && !m.isMeshBasicMaterial && !m.isMeshLambertMaterial && !m.isMeshPhongMaterial) return null;
  if ((m.map || m.emissiveMap || m.normalMap || m.roughnessMap || m.metalnessMap || m.aoMap) && !fullArray(at.uv, 2)) return null;
  return `same|${m.uuid}|${tail}`;
}
function coatShader(sh, mats, plain) {
  sh.uniforms.kidMats = { value: mats };
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\nattribute float kidPiece;\nuniform mat4 kidMats[${COAT_PIECES}];`)
    // A normal follows its piece (the division keeps it square to the surface on a piece that is stretched)
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ mat3 kidN = mat3(kidMats[int(kidPiece + 0.5)]); objectNormal = kidN * (objectNormal / max(vec3(dot(kidN[0], kidN[0]), dot(kidN[1], kidN[1]), dot(kidN[2], kidN[2])), 1e-12)); }')
    .replace('#include <begin_vertex>', 'vec3 transformed = (kidMats[int(kidPiece + 0.5)] * vec4(position, 1.0)).xyz;');
  // Plain pieces: the colour attribute's fourth number is the piece's roughness
  if (plain) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vColor.a;');
}
function coatCarrier(kid, list, key) {
  const root = kid.root;
  const plain = key.startsWith('plain|');
  const m0 = list[0].material;
  const geos = list.map((o) => o.geometry);
  const mats0 = list.map((o) => o.material);
  const textured = !plain && fullArray(geos[0].attributes.uv, 2) && list.every((o) => fullArray(o.geometry.attributes.uv, 2));
  let nv = 0;
  let ni = 0;
  for (const g of geos) {
    nv += g.attributes.position.count;
    ni += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(nv * 3);
  const nor = new Int16Array(nv * 3);
  const piece = new Uint8Array(nv);
  const col = plain ? new Uint16Array(nv * 4) : null;
  const uv = textured ? new Float32Array(nv * 2) : null;
  const index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  const q = (x) => Math.round(clamp(x, 0, 1) * 65535);
  let v = 0;
  let k = 0;
  let castN = 0; // how many index entries belong to pieces that cast a shadow (they come first)
  let castV = 0;
  list.forEach((o, n) => {
    const g = geos[n];
    const a = g.attributes.position;
    const cnt = a.count;
    pos.set(a.array.subarray(0, cnt * 3), v * 3);
    const b = g.attributes.normal;
    for (let i = 0; i < cnt; i++) {
      nor[(v + i) * 3] = Math.round(clamp(b.getX(i), -1, 1) * 32767);
      nor[(v + i) * 3 + 1] = Math.round(clamp(b.getY(i), -1, 1) * 32767);
      nor[(v + i) * 3 + 2] = Math.round(clamp(b.getZ(i), -1, 1) * 32767);
    }
    piece.fill(n, v, v + cnt);
    if (col) {
      const m = mats0[n];
      if (batchSet.has(m)) {
        const c = g.attributes.color;
        const r = g.attributes.batchRough;
        for (let i = 0; i < cnt; i++) {
          col[(v + i) * 4] = q(c.getX(i));
          col[(v + i) * 4 + 1] = q(c.getY(i));
          col[(v + i) * 4 + 2] = q(c.getZ(i));
          col[(v + i) * 4 + 3] = q(r.getX(i));
        }
      } else {
        const c = [q(m.color.r), q(m.color.g), q(m.color.b), q(m.roughness)];
        for (let i = 0; i < cnt; i++) col.set(c, (v + i) * 4);
      }
    }
    if (uv) uv.set(g.attributes.uv.array.subarray(0, cnt * 2), v * 2);
    // A mirrored piece (a left arm made from the right one) has its triangles turned back to face out
    const flip = o.matrixWorld.determinant() < 0;
    const k0 = k;
    if (g.index) for (let i = 0; i < g.index.count; i++) index[k++] = v + g.index.getX(i);
    else for (let i = 0; i < cnt; i++) index[k++] = v + i;
    if (flip) {
      for (let i = k0; i + 2 < k; i += 3) {
        const t = index[i + 1];
        index[i + 1] = index[i + 2];
        index[i + 2] = t;
      }
    }
    if (o.castShadow) {
      castN = k;
      castV += cnt;
    }
    v += cnt;
  });
  // A coat of small trims only (cuffs, a hair tie): their shadows fall inside the limbs' and the hair's
  if (!plain && castV < COAT_TINY) castN = 0;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true));
  geo.setAttribute('kidPiece', new THREE.BufferAttribute(piece, 1));
  if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  // Only the graphics chip reads the copy: the arrays go once it has them (the pieces keep theirs)
  // (an empty array and not none, so code that reads a kid's meshes after all gets nothing instead of an error)
  for (const a of [...Object.values(geo.attributes), geo.index]) a.onUpload(emptyArray);
  geo.userData.keepArrays = true; // (texmem.js leaves it alone: it is packed already)
  // Nothing culls the coat by this sphere (see intersectsFrustum below). It is tiny on purpose: code that
  // gathers a kid's pieces by size (the silhouette behind a house, feel/xray.js, reads their points) takes
  // the pieces and leaves the coat, whose points are no longer in the page
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.01);
  geo.boundingBox = new THREE.Box3(); // empty: measuring a kid counts its pieces, not this
  const mats = new Float32Array(COAT_PIECES * 16);
  let material;
  if (plain) material = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 1, metalness: 0, flatShading: m0.flatShading, side: m0.side });
  else material = m0.clone();
  material.onBeforeCompile = (sh) => coatShader(sh, mats, plain);
  material.customProgramCacheKey = () => (plain ? 'kid-coat' : 'kid-coat-same');
  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (sh) => {
    sh.uniforms.kidMats = { value: mats };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute float kidPiece;\nuniform mat4 kidMats[${COAT_PIECES}];`).replace('#include <begin_vertex>', 'vec3 transformed = (kidMats[int(kidPiece + 0.5)] * vec4(position, 1.0)).xyz;');
  };
  depth.customProgramCacheKey = () => 'kid-coat-shadow';
  const c = new THREE.Mesh(geo, material);
  c.customDepthMaterial = depth;
  c.castShadow = castN > 0;
  c.receiveShadow = list[0].receiveShadow;
  // Drawn when its latest piece would have been (the silhouette of a hidden kid is drawn before the kid)
  c.renderOrder = list.reduce((r, o) => Math.max(r, o.renderOrder), list[0].renderOrder);
  c.matrixAutoUpdate = false; // it stays at the origin: the pieces' own world matrices place the points
  c.matrixWorldAutoUpdate = false;
  c.userData.shadowCarrier = true; // (the shadow carriers and code that gathers pieces leave it alone)
  c.userData.coat = key;
  c.userData.srcs = list;
  c.userData.cast0 = list.map((o) => o.castShadow);
  c.userData.sig = list.map((o) => o.geometry.id + ':' + o.material.id).join(',');
  c.intersectsFrustum = (f) => {
    const e = root.matrixWorld.elements;
    coatSphere.radius = 2.2 * Math.max(1, Math.hypot(e[4], e[5], e[6]));
    coatSphere.center.set(e[12], e[13] + 0.8, e[14]);
    const hit = f.intersectsSphere(coatSphere);
    if (viewFrustums.has(f)) kid.spied(hit);
    return hit;
  };
  // Just before it is drawn, into a shadow map or the picture: where every piece is now. A piece that is
  // hidden, taken off or under something hidden shrinks to nothing, as it would have dropped out of the pass.
  const fill = () => {
    for (let i = 0; i < list.length; i++) {
      const src = list[i];
      if (src.geometry !== geos[i] || src.material !== mats0[i]) kid.coatStale(); // changed by a place: copied again shortly
      if (src.renderOrder > c.renderOrder) c.renderOrder = src.renderOrder;
      let on = true;
      let o = src;
      while (on && o !== root) {
        if (!o || !o.visible) on = false;
        else o = o.parent;
      }
      if (on) mats.set(src.matrixWorld.elements, i * 16);
      else mats.fill(0, i * 16, i * 16 + 16);
    }
  };
  c.onBeforeShadow = () => {
    fill();
    geo.setDrawRange(0, castN);
  };
  c.onBeforeRender = (renderer, scene, camera) => {
    fill();
    geo.setDrawRange(0, Infinity);
    const e = root.matrixWorld.elements;
    const ce = camera.matrixWorld.elements;
    kid.camDist = Math.hypot(e[12] - ce[12], e[13] - ce[13], e[14] - ce[14]);
  };
  c.raycast = () => {}; // a pointer lands on the pieces, never on it
  // Code that paints every mesh of a kid in one material (a ghost, a night look) paints the pieces; the coat
  // keeps its own and is made again from the painted pieces on the next update
  Object.defineProperty(c, 'material', {
    get: () => material,
    set: () => {
      kid.coatStale();
    },
    configurable: true,
  });
  root.add(c);
  return c;
}

// Is a piece under `part` a bone of a skinned mesh somewhere above it? (a place drew the kid as one skin)
function inSkin(part) {
  let piece = null;
  part.traverse((o) => (piece ||= o.isMesh ? o : null));
  if (!piece) return false;
  for (let p = part.parent; p; p = p.parent) {
    for (const c of p.children) if (c.isSkinnedMesh && c.skeleton?.bones.includes(piece)) return true;
  }
  return false;
}

export class Kid {
  constructor(look) {
    this.root = new THREE.Group();
    this.root.userData.kid = look?.id || true; // a character (for tools and tests that walk the scene)
    // A child's legs are made at their size as soon as the place has scaled the kid and asks where its
    // pieces are, not only on the first update: a place that turns the kid into one skinned mesh while it
    // builds (skinify) then skins the legs the child keeps, and nothing is left to draw beside the skin.
    const place = this.root.updateMatrixWorld;
    this.root.updateMatrixWorld = (force) => {
      const root = this.root;
      if (!this.sized && this.legAuto && root.scale.y < 0.93) this.sizeLegs();
      // A kid whose update chose not to pose it this time (out of view or far away, see rest) has moved
      // nothing below its root: if the root is where it was, all its pieces are too
      // (for the next two passes only: whoever stops calling update may move the pieces by hand after it)
      if (this.still > 0 && this.placed) {
        if (root.matrixAutoUpdate) root.updateMatrix();
        const p = root.parent;
        if (p) _inv.multiplyMatrices(p.matrixWorld, root.matrix);
        else _inv.copy(root.matrix);
        const a = _inv.elements;
        const b = root.matrixWorld.elements;
        let same = true;
        for (let i = 0; i < 16; i++) if (a[i] !== b[i]) same = false;
        if (same) {
          this.still--;
          root.matrixWorldNeedsUpdate = false;
          return;
        }
      }
      place.call(root, force);
      this.placed = true; // (until the next pose: see rest)
    };
    // The body hangs in the rig, which lifts it onto its legs when the kid stands (see update)
    this.rig = new THREE.Group();
    this.root.add(this.rig);
    this.body = new THREE.Group();
    this.rig.add(this.body);
    // The two feet while walking: where each is planted (in the space the kid moves in) or how far its
    // swing has got, and where it is now in the kid's own space
    this.feet = [0, 1].map(() => ({ on: true, px: 0, pz: 0, lx: 0, ly: 0, lz: 0, sx: 0, sz: 0, c: 0, t: 0, own: false, pitch: 0, solved: false }));
    this.gaitOn = false;
    this.footSep = 0;
    this.frames = 0;
    this.walkPhase = 0;
    this.walkAmount = 0;
    this.blinkTimer = 2 + Math.random() * 2;
    this.blink = 0;
    this.lookYaw = 0;
    this.tailSwing = new THREE.Vector2();
    this.tailVel = new THREE.Vector2();
    this.squash = 1;
    this.pose = 'stand'; // stand | sit | sleep | ride | drive | swim | ski | bike | scoot
    this.hands = null; // null | carry | type | stir | read | hold | wave2 (arms on top of any pose)
    this.flip = 0; // 0..1 progress of a forward flip (double jump)
    this.holdSide = 0; // +1 holding with the left hand, -1 with the right
    this.emoteType = null;
    this.emoteTime = 0;
    this.onEmoteFx = null;
    this.swayPhase = Math.random() * 10; // so two people standing together do not sway as one
    this.glanceT = 1 + Math.random() * 2;
    this.glanceYaw = 0;
    this.glancePitch = 0;
    this.lookPitch = 0;
    this.blob = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 24),
      new THREE.MeshBasicMaterial({ color: '#2b3b2a', transparent: true, opacity: 0.22, depthWrite: false }),
    );
    this.blob.rotation.x = -Math.PI / 2;
    this.blob.position.y = 0.015;
    this.blob.renderOrder = 1;
    this.root.add(this.blob);
    // (see viewFrustums above)
    this.blob.intersectsFrustum = (f) => {
      if (!this.blob.castShadow) {
        viewFrustums.add(f);
        // A kid with no coat (a place draws it as one skin): the blob says whether it is in view
        if (!this.coats.length) {
          const e = this.root.matrixWorld.elements;
          coatSphere.radius = 2.2 * Math.max(1, Math.hypot(e[4], e[5], e[6]));
          coatSphere.center.set(e[12], e[13] + 0.8, e[14]);
          this.camDist = 0;
          this.spied(f.intersectsSphere(coatSphere));
        }
      }
      return f.intersectsObject(this.blob);
    };
    this.shadowCarriers = [];
    this.shadowSig = null;
    this.shadowT = 0;
    this.shadowSeen = false;
    this.shadowIdle = 0;
    this.coats = [];
    this.coatSig = null;
    this.coatT = 0;
    this.coatWait = 0;
    this.coatBuilds = 0;
    this.coatAge = 0;
    this.wantCoat = false; // a picture pass has drawn the kid piece by piece: time for its coat
    this.noCoat = false;
    this.askedAt = -1e9; // when a picture pass last asked whether the kid is in view, and when it was
    this.seenAt = -1e9;
    this.camDist = 0;
    this.calls = 0;
    this.rested = 0;
    this.owed = 0;
    this.still = 0;
    this.placed = false;
    this.restKey = null;
    this.spy = (renderer) => {
      if (this.wantCoat) return;
      this.wantCoat = true;
      // A graphics chip with too few numbers for a vertex shader to take a coat's matrices: no coats there
      if (renderer?.capabilities && renderer.capabilities.maxVertexUniforms < COAT_PIECES * 4 + 96) {
        this.noCoat = true;
        return;
      }
      // A kid a place posed and nobody updates gets its coat all the same, once this picture is done
      setTimeout(() => {
        if (!this.coats.length && !this.noCoat && this.root.parent) this.autoCoat();
      }, 0);
    };
    this.spy.kidSpy = true;
    this.setLook(look);
  }

  get name() {
    return this.look.name;
  }

  setLook(look) {
    this.look = { ...look };
    this.dropCoat();
    this.wantCoat = false; // the new pieces get their coat when a picture has drawn them
    this.coatWait = 0;
    this.dropShadow();
    for (const c of [...this.body.children]) {
      c.traverse((o) => o.geometry?.dispose());
      this.body.remove(c);
    }
    this.build();
    if (this.autoBatch) this.batch();
  }

  // Fewer draw calls, the same look. Inside each moving part (the body, the head, each leg and arm, each
  // hair tail) and each fixed accessory group, the fixed pieces merge:
  // - plain pieces (no texture, no glow, not see-through) into one mesh that keeps each piece's colour and
  //   roughness per vertex, so shading is unchanged;
  // - textured hair pieces into one mesh per material (the pieces a helmet hides into their own mesh,
  //   marked userData.hairTop);
  // - see-through pieces with the same material settings (the cheeks) into one mesh.
  // Moving pieces (torso, mouth, eyes) stay as they are. Set autoBatch to redo it after setLook.
  batch() {
    this.dropCoat();
    this.dropShadow(); // the pieces get their own shadow flags back before they are sorted by them
    if (!this.sized) this.sizeLegs();
    const joints = [...(this.knees || []), ...(this.elbows || []), ...(this.ankles || [])];
    const moving = new Set([this.torso, this.mouth, this.carryAnchor, this.head, this.blob, ...this.legs, ...this.arms, ...joints, ...this.eyes, ...this.tails.map((t) => t.pivot), ...this.skirts.map((s) => s.pivot)]);
    const parts = [this.body, this.head, ...this.legs, ...this.arms, ...joints, ...this.eyes, ...this.tails.map((t) => t.pivot), ...this.skirts.map((s) => s.pivot)];
    // Fixed groups (accessories, a bow, glasses) merge inside themselves, also when nested
    const walk = (part) => {
      for (const c of part.children) {
        if (c.isMesh || moving.has(c) || !c.children.length) continue;
        parts.push(c);
        walk(c);
      }
    };
    for (const part of [...parts]) walk(part);
    const HC = new THREE.Vector3(0, 0.29, 0);
    const v = new THREE.Vector3();
    for (const part of parts) {
      const buckets = new Map();
      for (const o of part.children) {
        // The hair that sticks up stays its own mesh, so a hat can still hide it
        if (!o.isMesh || moving.has(o) || o.children.length || !o.visible || !o.geometry.attributes.normal || o.userData.crown || o.userData.eyeState) continue;
        const m = o.material;
        if (Array.isArray(m) || m.vertexColors) continue;
        // A phone lets the page's copy of a room's bigger shapes go once they are drawn (texmem.js): a piece
        // with nothing left to copy stays as it is
        if (o.geometry.userData.freed || !fullArray(o.geometry.attributes.position, 3) || !fullArray(o.geometry.attributes.normal, 3) || (o.geometry.index && o.geometry.index.array.length < o.geometry.index.count)) continue;
        const shadow = `${o.castShadow}|${o.receiveShadow}|${o.renderOrder}`;
        let key = null;
        let kind = null;
        if (m.isMeshStandardMaterial && !m.map && !m.transparent && m.metalness === 0 && !(m.emissiveIntensity > 0 && m.emissive.getHex() !== 0)) {
          kind = 'plain';
          // Small details that cast no shadow of their own (buttons, laces, a watch) join the pieces they
          // sit on: one draw call fewer, and their shadow falls inside the bigger one. Not on the face,
          // where a brow or a nose would shade the skin under it.
          key = `plain|${m.flatShading}|${m.side}|${part === this.head ? shadow : `${o.receiveShadow}|${o.renderOrder}`}`;
        } else if (m.map && !m.transparent) {
          kind = 'same';
          // A helmet hides the cap and the pieces on top of the head (see addHelmet in places/karting/kart.js)
          let top = false;
          if (part === this.head) {
            v.copy(o.position).sub(HC);
            top = (v.length() < 1e-3 && o.geometry.parameters?.thetaStart === 0) || (v.length() > 1e-3 && v.y > 0.1);
          }
          key = `same|${m.uuid}|${shadow}|${top}`;
        } else if (m.transparent && m.isMeshBasicMaterial && !m.map) {
          kind = 'same';
          key = `clear|${m.color.getHex()}|${m.opacity}|${m.depthWrite}|${m.side}|${shadow}`;
        }
        if (!key) continue;
        if (!buckets.has(key)) buckets.set(key, { kind, list: [] });
        buckets.get(key).list.push(o);
      }
      for (const [key, { kind, list }] of buckets) {
        if (list.length < 2) continue;
        const keepNames = kind === 'plain' ? ['position', 'normal'] : ['position', 'normal', 'uv'];
        let ok = true;
        const geos = list.map((o) => {
          o.updateMatrix();
          const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
          for (const name of Object.keys(g.attributes)) if (!keepNames.includes(name)) g.deleteAttribute(name);
          for (const name of keepNames) if (!g.attributes[name]) ok = false;
          // (a phone packs the normals of bigger shapes into bytes: back to numbers that merge with the rest)
          for (const name of keepNames) {
            const at = g.attributes[name];
            if (!at || (at.array instanceof Float32Array && !at.normalized)) continue;
            const f = new Float32Array(at.count * at.itemSize);
            for (let i = 0; i < at.count; i++) for (let j = 0; j < at.itemSize; j++) f[i * at.itemSize + j] = at.getComponent(i, j);
            g.setAttribute(name, new THREE.BufferAttribute(f, at.itemSize));
          }
          g.clearGroups();
          g.morphAttributes = {};
          g.applyMatrix4(o.matrix);
          if (kind === 'plain') {
            const c = o.material.color;
            const r = o.material.roughness;
            const n = g.attributes.position.count;
            const col = new Float32Array(n * 3);
            const rough = new Float32Array(n).fill(r);
            for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
            g.setAttribute('color', new THREE.BufferAttribute(col, 3));
            g.setAttribute('batchRough', new THREE.BufferAttribute(rough, 1));
          }
          return g;
        });
        const merged = ok ? mergeGeometries(geos, false) : null;
        for (const g of geos) g.dispose();
        if (!merged) continue;
        const m0 = list[0].material;
        const out = new THREE.Mesh(merged, kind === 'plain' ? batchMat(m0) : m0);
        out.castShadow = list.some((o) => o.castShadow);
        out.receiveShadow = list[0].receiveShadow;
        out.renderOrder = list[0].renderOrder;
        out.userData.batched = true;
        out.userData.own = true;
        out.userData.kidOwn = list.every((o) => o.userData.kidOwn);
        if (key.endsWith('|true') && key.startsWith('same|')) out.userData.hairTop = true;
        for (const o of list) {
          o.removeFromParent();
          o.geometry.dispose();
        }
        part.add(out);
      }
    }
    // The shoes skip the shadow pass: the round shadow under the kid covers where theirs would fall
    for (const a of this.ankles || []) for (const o of a.children) if (o.isMesh) o.castShadow = false;
    this.batched = true;
    for (const o of this.head.children) if (!this.ownHead.has(o) && o.userData.batched) this.ownHead.add(o);
    this.headCount = this.head.children.length;
    return this;
  }

  build() {
    const L = this.look;
    const F = resolveLook(L);
    this.lookParts = F;
    const skin = mat(L.skin, { rough: 0.6 });
    const hair = hairMat(L.hair);
    const accent = mat(L.accent || '#ff7fa3', { rough: 0.5 });
    const B = this.body;
    // The two player characters are built with the small details (fingers, laces, rounder limbs); everyone
    // else gets the same shapes with fewer faces, so a crowd costs what it did
    this.hi = L.id === 'roji' || L.id === 'homama' || L.detail === 'high';
    if (this.hi) {
      let known = false;
      for (let i = PLAYERS.length - 1; i >= 0; i--) {
        const p = PLAYERS[i].deref();
        if (!p) PLAYERS.splice(i, 1); // freed since
        else if (p === this) known = true;
      }
      if (!known) PLAYERS.push(new WeakRef(this));
      if (PLAYERS.length > 8) PLAYERS.shift();
    }
    // Hair down the back hangs a little further back over a hood or a backpack. Long hair would then hide
    // the backpack, so with long or wavy hair the backpack sits over the hair instead
    const bag = !!(F.acc.bunnybag || F.acc.backpack);
    const hoodPush = F.design === 'hoodiedress' || F.design === 'cosy' ? 0.04 : 0;
    this.bagOverHair = bag && ['long', 'wavy', 'halfup'].includes(L.hairstyle) ? 0.15 + hoodPush : 0;
    this.backPush = (bag && !this.bagOverHair ? 0.06 : 0) + hoodPush;

    // Leg length: grown-up legs unless the look says otherwise (look.legs: the extra over a child's legs).
    // A kid a place scales down is a child and gets a child's legs on its first update (sizeLegs).
    this.legAuto = typeof L.legs !== 'number';
    this.leg = legSpec(this.legAuto ? PROP.legExtra : L.legs);
    this.sized = false;
    // Legs, torso, arms and clothes (sets legs, arms, torso, skirts, armRest)
    buildBody(this, L, F);

    // The bigger hands hang a little further out, clear of the hips and the skirt
    this.armRest = (this.armRest ?? 0.18) + PROP.armOut;
    this.arms.forEach((a, i) => (a.rotation.z = this.armRest * (i ? -1 : 1)));

    // Next to no neck: a short wide one that the collar and the chin hide, so the head rests on the body
    const neck = mesh(new THREE.CylinderGeometry(PROP.neckR[0], PROP.neckR[1], 0.08, this.hi ? 14 : 10), skin);
    neck.position.y = 0.775;
    B.add(neck);

    // The head rests on the shoulders. It is a little bigger than the size its hair and hats were drawn
    // at: the whole head group grows from the neck up, and everything put on it grows with it.
    this.head = new THREE.Group();
    this.head.position.y = PROP.headY;
    this.head.scale.setScalar(PROP.headScale);
    B.add(this.head);
    const HC = new THREE.Vector3(0, 0.29, 0);
    const R = 0.3;
    buildSkull(this, F, skin, HC, R);
    this.tails = [];
    const bare = new Set(this.head.children);
    buildHair(this, L.hairstyle, hair, accent, HC, L);
    // Everything the hair (or a headscarf) added to the head, for a hat to press in under its crown
    this.hairPieces = [];
    for (const o of this.head.children) if (!bare.has(o)) o.traverse((m) => m.isMesh && this.hairPieces.push(m));
    buildFeatures(this, L, F, HC, R);
    // kid.bow: everything worn on the head (places hide it, bow.visible = false, under a hat)
    buildAccessories(this, L, F, HC);
    // The eyes and the mouth sit on the face, so their shadow falls inside the head's: they skip the shadow pass
    for (const o of [...this.eyes, this.mouth]) o?.traverse((m) => m.isMesh && (m.castShadow = false));
    // Knees and elbows: what hangs below a joint moves onto it, and the limbs' own pieces are marked, so a
    // prop a place puts in a hand (a cup, a racket) keeps that arm straight and stays in the hand
    settleLimbs(this);
    for (const limb of [...this.legs, ...this.arms]) limb.traverse((o) => o !== limb && (o.userData.own = true));

    // On the two players every piece of the body and the limbs casts a shadow with the piece it sits on
    // (buttons, laces, a watch), so code that merges a kid's pieces by their shadow flags gets one mesh
    // for each part and not two. Their shadows fall inside the bigger ones. The face keeps its own flags.
    if (this.hi) for (const o of B.children) if (o !== this.head) o.traverse((m) => m.isMesh && (m.castShadow = true));

    // What the head holds now; a hat a place adds later hides the kid's own headwear (see checkHats)
    this.ownHead = new Set(this.head.children);
    this.headCount = this.head.children.length;
    this.underHat = false;

    // The kid's own pieces (a coat takes these and nothing a place adds later), and the piece that says
    // when a picture first draws the kid
    B.traverse((o) => o.isMesh && (o.userData.kidOwn = true));
    if (this.torso?.isMesh && COAT_AUTO) this.torso.onBeforeRender = this.spy;

    // Anchor in front of the chest for carried things (gift box, book, plate)
    this.carryAnchor = new THREE.Group();
    this.carryAnchor.position.set(0, 0.5, 0.3);
    B.add(this.carryAnchor);
    if (this.carried) this.carryAnchor.add(this.carried);
  }

  // A place put a hat on the kid (a chef hat, a beanie, a surgical cap: anything on top of the head that
  // is not the kid's own): the kid's own headwear (kid.bow) and the hair sticking up hide under it, and
  // come back when it goes.
  checkHats() {
    this.headCount = this.head.children.length;
    let hat = false;
    for (const o of this.head.children) if (!this.ownHead.has(o) && o.visible && (o.userData.hat || o.position.y - 0.29 > 0.12)) hat = true;
    if (hat === this.underHat) return;
    this.underHat = hat;
    if (this.bow) this.bow.visible = !hat;
    const own = this.lookParts.acc.sunhat || this.lookParts.acc.cap;
    for (const o of this.head.children) if (o.userData.crown) o.visible = !hat && !own;
  }

  // Hold an object in both hands in front of the chest (null to let go). Returns the previous one.
  carry(obj) {
    const prev = this.carried || null;
    if (prev) prev.removeFromParent();
    this.carried = obj || null;
    this.hands = obj ? 'carry' : this.hands === 'carry' ? null : this.hands;
    if (obj) this.carryAnchor.add(obj);
    return prev;
  }

  emote(type) {
    if (!EMOTES[type] || this.pose !== 'stand') return;
    this.emoteType = type;
    this.emoteTime = 0;
    if (type === 'heart') setTimeout(() => this.onEmoteFx?.('heart', this), 500);
  }

  wave() {
    this.emote('wave');
  }

  cancelEmote() {
    this.emoteType = null;
  }

  // speed: ground speed; air: height above ground; turnRate: rad/s
  update(dt, t, speed = 0, air = 0, turnRate = 0) {
    if (this.head.children.length !== this.headCount) this.checkHats();
    if (this.rest(dt, speed, air)) return;
    dt += this.owed; // (the time of the updates that were rested, a quarter of a second at most)
    this.owed = 0;
    this.frames++;
    if (!this.sized) this.sizeLegs();
    if (this.coats.length) {
      if (--this.coatT <= 0) this.syncCoat();
      if (++this.coatAge > 900) this.coatAge = this.coatBuilds = 0;
    } else if (this.wantCoat && !this.noCoat && --this.coatWait < 0) this.autoCoat();
    if (--this.shadowT <= 0) {
      this.shadowT = SHADOW_SYNC;
      this.syncShadow();
    }
    const pose = this.pose;
    const standing = pose === 'stand';
    const grounded = air <= 0.01;
    const leg = this.leg;
    // The body rides on its legs. Standing, it is lifted by what the legs have over the short legs the game
    // began with, so the feet are on the ground; on a seat, a saddle or a bed the hips stay where the place
    // put them, and the longer legs fold or reach from there
    const liftTo = standing || pose === 'ski' || pose === 'scoot' ? leg.ext : 0;
    const eased = this.frames > 1 && (standing || pose === 'swim') && (this.liftPose === 'stand' || this.liftPose === 'swim');
    this.rig.position.y = eased ? damp(this.rig.position.y, liftTo, 12, dt) : liftTo;
    this.liftPose = pose;
    const moving = clamp(speed / 4.5, 0, 1.4);
    // In the air the stride dies away quickly (it used to stay at a fifth, so the legs kept walking)
    this.walkAmount = damp(this.walkAmount, standing && grounded ? moving : 0, grounded ? 10 : 20, dt);
    // How fast the legs turn over on foot: a planted foot covers no more ground than the legs can reach,
    // so the strides come quicker the faster the kid goes (see walkFeet). Other poses keep their own beat.
    const gd = 0.22 + 0.4 * Math.exp(-speed / 2.6); // the share of a stride each foot is on the ground
    const reach = leg.len * 0.47;
    const cadence = Math.max(1.5 + 0.12 * speed, (speed * gd) / (2 * reach)); // strides a second
    // The stride only turns over with the feet on the ground: through a jump or a double jump the legs
    // hold where they were and tuck, instead of running on in the air
    if (grounded || !standing) this.walkPhase += dt * (standing ? cadence * Math.PI * 2 : 4.4 + speed * 2.6);
    if (this.emoteType && moving > 0.2) this.emoteType = null;
    // On foot the legs are placed by walkFeet at the end; sg: which foot is ahead (+ the left), for the
    // arms and the shoulders to swing against
    const gait = standing && grounded && !this.emoteType && this.flip <= 0;
    if (!gait) this.gaitOn = false;
    const s = Math.sin(this.walkPhase);
    const sg = this.gaitOn ? this.footSep : -s;
    const w = this.walkAmount;
    const B = this.body;
    const [legL, legR] = this.legs;
    const [armL, armR] = this.arms;
    // Joint bends this frame, set by the pose below and applied at the end: knees (+ bends back), elbows
    // (- brings the forearm forward, ez sideways, ey turns the forearm so the palm shows) and extra pitch
    // on the ankles (+ toes down)
    const J = this.bend || (this.bend = { kL: 0, kR: 0, eL: 0, eR: 0, ezL: 0, ezR: 0, eyL: 0, eyR: 0, aL: 0, aR: 0, flat: 1 });
    const c = Math.cos(this.walkPhase);
    const run = clamp((moving - 0.8) / 0.6, 0, 1);
    const idle = standing && grounded && !this.emoteType ? 1 - Math.min(1, w * 2) : 0;

    // A jump: a quick crouch as the feet leave the ground, a stretch on the way up, and bent knees and a
    // squash on landing
    const airPrev = this.airPrev || 0;
    const vAir = dt > 0 ? (air - airPrev) / dt : 0;
    if (standing && airPrev <= 0.01 && !grounded) this.squash = Math.min(this.squash, 0.9);
    if (standing && airPrev > 0.12 && grounded) {
      this.land = 1;
      this.squash = Math.min(this.squash, 0.86);
    }
    this.airPrev = air;
    this.land = Math.max(0, (this.land || 0) - dt * 4);
    const land = standing ? this.land * this.land : 0;
    this.rise = damp(this.rise || 0, standing && !grounded ? clamp(vAir / 3, 0, 1) : 0, 12, dt);
    const rise = this.rise;

    // Base walk pose: the legs swing from the hips, which turn a little with each stride while the
    // shoulders turn the other way; the body bobs, leans into its speed and into a turn
    const stride = (0.72 + 0.14 * run) * w;
    const twist = standing ? sg * (0.09 + 0.05 * run) * w : 0;
    const hipTurn = standing ? -sg * 0.13 * w - twist : 0;
    const sway = idle ? Math.sin(t * 0.55 + this.swayPhase) * idle : 0;
    legL.rotation.set(s * stride, -twist, -sway * 0.03);
    legR.rotation.set(-s * stride, -twist, -sway * 0.03);
    legL.position.z = -0.1 * Math.sin(hipTurn);
    legR.position.z = 0.1 * Math.sin(hipTurn);
    B.position.set(sway * 0.012 + sg * 0.008 * w, (gait ? 0 : Math.abs(c) * 0.06 * w) - land * (0.06 + 0.2 * leg.ext), 0);
    // Walk lean is kept apart from the body rotation, so a flip or a bow never carries into the next frame
    this.lean = damp(this.lean || 0, (0.1 + 0.1 * run) * w, 8, dt);
    this.roll = damp(this.roll || 0, standing && grounded ? clamp(-turnRate * 0.045, -0.16, 0.16) * Math.min(1, w * 1.6) : 0, 6, dt);
    B.rotation.set(this.lean + land * 0.12, twist, this.roll + sway * 0.03);
    const breathe = Math.sin(t * 2.2) * 0.012;
    this.torso.scale.set(1 + breathe * 0.5, 1 + breathe, 1 + breathe * 0.5);
    // The arms swing against the legs, wider and with the elbows out a little at a run
    const swingA = sg * (0.6 + 0.3 * run) * w;
    const rest = (this.armRest ?? 0.18) + 0.08 * run * w + Math.sin(t * 1.1 + this.swayPhase) * 0.012 * idle; // wider for full skirts, so the hands hang outside them
    armL.rotation.set(swingA, 0, damp(armL.rotation.z, rest, 10, dt));
    armR.rotation.set(-swingA, 0, damp(armR.rotation.z, -rest, 10, dt));
    if (!grounded) {
      // Arms fly up on the way up and float out on the way down
      armL.rotation.z = damp(armL.rotation.z, 1.2 + 0.9 * rise, 12, dt);
      armR.rotation.z = damp(armR.rotation.z, -1.2 - 0.9 * rise, 12, dt);
    }
    // Walking and running: the knee folds as the leg swings forward and is nearly straight under the body;
    // the elbows bend a little, more on the arm swinging forward and much more when running. The foot
    // stays flat while it is on the ground, points down as it pushes off and lifts its toes before it lands.
    const fold = 0.55 + 0.45 * run;
    J.kL = w * (0.08 + fold * Math.max(0, -c)) + land * 0.9;
    J.kR = w * (0.08 + fold * Math.max(0, c)) + land * 0.9;
    J.eL = -(0.12 + w * (0.2 + 0.75 * run) + 0.3 * w * Math.max(0, -sg));
    J.eR = -(0.12 + w * (0.2 + 0.75 * run) + 0.3 * w * Math.max(0, sg));
    J.ezL = J.ezR = J.eyL = J.eyR = 0;
    J.aL = 0.5 * w * Math.max(0, -c) * s;
    J.aR = -0.5 * w * Math.max(0, c) * s;
    J.flat = 1;
    if (!grounded) {
      J.eL = J.eR = -0.3;
      J.aL = J.aR = 0.5;
      J.flat = 0;
    }
    if (land && !gait) {
      legL.rotation.x -= land * 0.45;
      legR.rotation.x -= land * 0.45;
    }

    // Holding hands: the arm on the partner's side reaches out
    if (this.holdSide && standing) {
      const arm = this.holdSide > 0 ? armL : armR;
      arm.rotation.z = 0.78 * this.holdSide;
      arm.rotation.x = swingA * 0.25;
      if (this.holdSide > 0) J.eL = -0.1;
      else J.eR = -0.1;
    }

    // Seated poses
    if (pose === 'sit' || pose === 'drive' || pose === 'ride') {
      legL.rotation.x = legR.rotation.x = pose === 'ride' ? -0.5 : -1.5;
      if (pose === 'ride') {
        // The short legs have to open wider to drape over an animal's barrel instead of vanishing into it
        legL.rotation.z = 0.8;
        legR.rotation.z = -0.8;
      }
      const reach = pose === 'drive' ? -1.15 : pose === 'ride' ? -0.95 : -0.55;
      // Driving, the mittens come in to the rim's width; on a seat they rest a little further out
      const out = pose === 'drive' ? 0.06 : 0.12;
      armL.rotation.set(reach, 0, out);
      armR.rotation.set(reach, 0, -out);
      B.rotation.x = pose === 'ride' ? 0.08 : -0.05;
      // On a seat the lower legs hang down a little (not on the floor); riding they wrap the horse's sides;
      // the hands rest on the lap, the wheel or the reins
      J.kL = J.kR = pose === 'ride' ? 0.85 : pose === 'drive' ? 0.6 : 0;
      J.eL = J.eR = pose === 'sit' ? -0.5 : pose === 'ride' ? -0.35 : -0.15;
    } else if (pose === 'sleep') {
      armL.rotation.set(0, 0, 0.12);
      armR.rotation.set(-0.4, 0, -0.5);
      B.position.y = Math.sin(t * 1.6) * 0.008;
      J.kL = 0.3;
      J.kR = 0.18;
      J.eL = -0.2;
      J.eR = -0.6;
      J.aL = J.aR = 0.3;
      J.flat = 0;
    } else if (pose === 'swim') {
      // speed > 0.4: front crawl; otherwise tread water upright
      this.swimPhase = (this.swimPhase || 0) + dt * (3 + speed * 1.6);
      const sp = this.swimPhase;
      const crawl = clamp(speed / 2, 0, 1);
      this.swimLean = damp(this.swimLean || 0, crawl, 4, dt);
      const lean = this.swimLean;
      B.rotation.x = lean * 1.25;
      B.position.set(0, -0.62 + lean * 0.38 + Math.sin(t * 2.4) * 0.03, -lean * 0.2);
      // Pointed toes
      J.aL = J.aR = 0.55;
      J.flat = 0;
      legL.rotation.set(Math.sin(sp * 2.2) * (0.25 + lean * 0.3), 0, 0.08);
      legR.rotation.set(-Math.sin(sp * 2.2) * (0.25 + lean * 0.3), 0, -0.08);
      if (lean > 0.3) {
        armL.rotation.set(-sp % (Math.PI * 2), 0, 0.15);
        armR.rotation.set(-(sp + Math.PI) % (Math.PI * 2), 0, -0.15);
        // The elbow bends as the arm comes back over the water, and the knees flick with the kick
        J.eL = -0.9 * Math.max(0, Math.sin(sp));
        J.eR = -0.9 * Math.max(0, -Math.sin(sp));
        J.kL = 0.15 + 0.3 * Math.max(0, Math.sin(sp * 2.2));
        J.kR = 0.15 + 0.3 * Math.max(0, -Math.sin(sp * 2.2));
      } else {
        armL.rotation.set(-0.3, 0, 1.0 + Math.sin(sp * 1.5) * 0.35);
        armR.rotation.set(-0.3, 0, -1.0 - Math.sin(sp * 1.5) * 0.35);
        // Treading water: the legs cycle and the forearms scull
        J.kL = 0.45 + 0.35 * Math.sin(sp * 1.5);
        J.kR = 0.45 - 0.35 * Math.sin(sp * 1.5);
        J.eL = J.eR = -0.35 - 0.2 * Math.sin(sp * 1.5);
      }
    } else if (pose === 'ski') {
      const tuck = clamp(speed / 10, 0, 1);
      legL.rotation.set(-0.35 - tuck * 0.25, 0, 0.04);
      legR.rotation.set(-0.35 - tuck * 0.25, 0, -0.04);
      B.position.y = -(0.06 + tuck * 0.05) * (1 + 2.4 * leg.ext);
      B.rotation.set(0.22 + tuck * 0.2, 0, clamp(-turnRate * 0.12, -0.35, 0.35));
      armL.rotation.set(-0.55 + Math.sin(t * 3) * 0.05, 0, 0.35);
      armR.rotation.set(-0.55 - Math.sin(t * 3) * 0.05, 0, -0.35);
      // Bent knees (twice the hip's angle keeps the feet under the body) and bent elbows on the poles
      J.kL = J.kR = 2 * (0.35 + tuck * 0.25);
      J.eL = J.eR = -0.5;
    } else if (pose === 'scoot') {
      // On a kick scooter: standing on the deck (13 cm up), hands on the bar, the back foot kicks while
      // the scooter speeds up and rests on the deck when it glides
      const want = clamp(this.kickWant ?? 0, 0, 1);
      this.kickAmt = damp(this.kickAmt || 0, want, 6, dt);
      this.kickPhase = (this.kickPhase || 0) + dt * 6.5;
      const kick = Math.max(0, Math.sin(this.kickPhase)) * this.kickAmt;
      B.position.set(0, 0.13 + kick * 0.015, 0);
      B.rotation.set(0.1 + clamp(speed / 14, 0, 1) * 0.1, 0, clamp(-turnRate * 0.1, -0.3, 0.3));
      legL.rotation.set(-0.08, 0, 0.03);
      legR.rotation.set(0.12 + kick * 0.75, 0, -0.06);
      armL.rotation.set(-1.05, 0, 0.16);
      armR.rotation.set(-1.05, 0, -0.16);
      J.kL = 0.16;
      J.kR = 0.25 + kick * 0.65;
      J.eL = J.eR = -0.15;
    } else if (pose === 'bike') {
      this.pedal = (this.pedal || 0) + dt * (2 + speed * 2.2);
      legL.rotation.set(-1.15 + Math.sin(this.pedal) * 0.55, 0, 0.06);
      legR.rotation.set(-1.15 - Math.sin(this.pedal) * 0.55, 0, -0.06);
      armL.rotation.set(-1.05, 0, 0.1);
      armR.rotation.set(-1.05, 0, -0.1);
      // The knee folds as the pedal comes up and straightens as it goes down
      J.kL = 0.95 - 0.6 * Math.sin(this.pedal);
      J.kR = 0.95 + 0.6 * Math.sin(this.pedal);
      J.eL = J.eR = -0.2;
      B.rotation.set(0.28, 0, clamp(-turnRate * 0.1, -0.3, 0.3));
    }

    // Tucked legs mid-air
    if (standing && air > 0.15) {
      const tk = clamp((air - 0.15) * 2, 0, 1) * 0.7;
      legL.rotation.x -= tk;
      legR.rotation.x -= tk * 0.6;
      J.kL += tk * 1.5;
      J.kR += tk * 1.1;
    }

    // Arm presets that sit on top of any pose
    if (this.hands) {
      const h = this.hands;
      if (h === 'carry') {
        // The big mittens go either side of the thing at its own height, not piled on top of it
        armL.rotation.set(-1.04, 0, -0.14);
        armR.rotation.set(-1.04, 0, 0.14);
        J.eL = J.eR = -0.15;
      } else if (h === 'type') {
        armL.rotation.set(-1.35 + Math.max(0, Math.sin(t * 17)) * 0.12, 0, -0.18);
        armR.rotation.set(-1.35 + Math.max(0, Math.sin(t * 15 + 1)) * 0.12, 0, 0.18);
        J.eL = J.eR = -0.3;
        // Palms down on the keys
        J.eyL = -1.3;
        J.eyR = 1.3;
      } else if (h === 'stir') {
        armL.rotation.set(-0.9, 0, -0.15);
        armR.rotation.set(-1.05 + Math.sin(t * 6) * 0.18, Math.cos(t * 6) * 0.25, 0.1);
        J.eL = -0.4;
        J.eR = -0.3;
      } else if (h === 'read') {
        armL.rotation.set(-1.05, 0, -0.42);
        armR.rotation.set(-1.05, 0, 0.42);
        J.eL = J.eR = -0.55;
      } else if (h === 'hold') {
        armR.rotation.set(-1.2, 0, 0.1);
        J.eR = -0.45;
      } else if (h === 'wave2') {
        armL.rotation.set(0, 0, 2.3 + Math.sin(t * 12) * 0.3);
        armR.rotation.set(0, 0, -2.3 - Math.sin(t * 12 + 1) * 0.3);
        J.eL = J.eR = -0.3;
        J.eyL = 1.4;
        J.eyR = -1.4;
      }
    }

    // Forward flip around the waist (double jump)
    if (this.flip > 0) {
      const a = this.flip * Math.PI * 2;
      B.rotation.x += a;
      B.position.y += 0.5 - 0.5 * Math.cos(a);
      B.position.z -= 0.5 * Math.sin(a);
      // A tucked somersault: knees pulled in, the hands round the shins
      const tuck = Math.sin(this.flip * Math.PI);
      legL.rotation.x -= 1.25 * tuck;
      legR.rotation.x -= 1.25 * tuck;
      J.kL += 1.6 * tuck;
      J.kR += 1.6 * tuck;
      armL.rotation.x += (-0.85 - armL.rotation.x) * tuck;
      armR.rotation.x += (-0.85 - armR.rotation.x) * tuck;
      armL.rotation.z += (0.2 - armL.rotation.z) * tuck;
      armR.rotation.z += (-0.2 - armR.rotation.z) * tuck;
      J.eL -= 1.0 * tuck;
      J.eR -= 1.0 * tuck;
      J.flat = 0;
    }

    // Emotes
    if (this.emoteType && standing) {
      this.emoteTime += dt;
      const e = this.emoteType;
      const T = this.emoteTime;
      const D = EMOTES[e].duration;
      const k = Math.min(1, T * 4, (D - T) * 4);
      if (e === 'wave') {
        armR.rotation.z = -0.18 - k * (2.25 + Math.sin(t * 14) * 0.15);
        armR.rotation.x = 0;
        // The forearm waves from the elbow
        J.ezR = -k * (0.35 + Math.sin(t * 14) * 0.35);
        J.eR = -0.2 * k;
        J.eyR = -1.45 * k; // the palm faces whoever is being waved at
      } else if (e === 'dance') {
        const b = T * 8;
        B.position.y += Math.abs(Math.sin(b)) * 0.12 * k;
        B.rotation.y = Math.sin(T * 4) * 0.45 * k;
        armL.rotation.z = 0.2 + (1 + Math.sin(b)) * 1.1 * k;
        armR.rotation.z = -(0.2 + (1 + Math.sin(b + Math.PI)) * 1.1 * k);
        legL.rotation.x = Math.max(0, Math.sin(b)) * -0.5 * k;
        legR.rotation.x = Math.max(0, -Math.sin(b)) * -0.5 * k;
        J.kL = Math.max(0, Math.sin(b)) * 0.9 * k;
        J.kR = Math.max(0, -Math.sin(b)) * 0.9 * k;
        J.eL = -(0.3 + 0.45 * Math.max(0, Math.sin(b))) * k;
        J.eR = -(0.3 + 0.45 * Math.max(0, -Math.sin(b))) * k;
      } else if (e === 'spin') {
        const p = Math.min(1, T / (D * 0.85));
        B.rotation.y = (1 - Math.pow(1 - p, 3)) * Math.PI * 2;
        armL.rotation.z = 1.4 * k;
        armR.rotation.z = -1.4 * k;
        B.position.y += Math.sin(p * Math.PI) * 0.12;
        J.eL = J.eR = -0.05;
      } else if (e === 'cheer') {
        const up = Math.abs(Math.sin((T / 0.8) * Math.PI));
        B.position.y += up * 0.35 * k;
        armL.rotation.z = 0.18 + 2.6 * k;
        armR.rotation.z = -0.18 - 2.6 * k;
        J.eL = J.eR = -0.15 * k;
        J.eyL = 1.3 * k;
        J.eyR = -1.3 * k;
        J.kL = J.kR = (1 - up) * 0.5 * k; // a little crouch between the jumps
        J.aL = J.aR = up * 0.45 * k;
      } else if (e === 'heart') {
        armL.rotation.set(-0.35 * k, 0, 0.18 + 2.2 * k);
        armR.rotation.set(-0.35 * k, 0, -0.18 - 2.2 * k);
        B.rotation.z = Math.sin(T * 3) * 0.06 * k;
        // The forearms curve in over the head so the hands meet
        J.ezL = 0.95 * k;
        J.ezR = -0.95 * k;
        J.eL = J.eR = -0.25 * k;
      } else if (e === 'bow') {
        B.rotation.x = 0.55 * Math.sin(Math.min(1, T / D) * Math.PI);
        armL.rotation.x = armR.rotation.x = 0.3 * k;
      } else if (e === 'kiss') {
        // Lean in on tiptoe, a little peck, then back
        const p = Math.sin(Math.min(1, T / D) * Math.PI);
        B.rotation.x = 0.22 * p;
        B.position.y += 0.05 * p;
        B.position.z += 0.06 * p;
        armL.rotation.set(-0.5 * p, 0, 0.3 * p + 0.18);
        armR.rotation.set(-0.5 * p, 0, -0.3 * p - 0.18);
        this.mouth.scale.set(1 - 0.45 * p, 1, 1);
        J.eL = J.eR = -0.12 - 0.35 * p;
        J.kR = 0.5 * p; // one foot pops up behind
      } else if (e === 'hug') {
        // Arms wrap forward round the other one, with a gentle sway
        armL.rotation.set(-1.4 * k, 0, 0.3 * k + 0.18 * (1 - k));
        armR.rotation.set(-1.4 * k, 0, -0.3 * k - 0.18 * (1 - k));
        B.rotation.x = 0.04 * k;
        // The forearms wrap round
        J.eL = J.eR = -0.08 * k;
        J.ezL = -0.55 * k;
        J.ezR = 0.55 * k;
        // The heads are too big to meet nose to nose: each leans to its own right, so two who face each
        // other end up cheek to cheek, with the head tipped back toward the other's
        B.rotation.z = (0.2 + Math.sin(T * 2.6) * 0.05) * k;
        B.position.x -= 0.05 * k;
        this.emoteHead = [0, 0.3 * k, -0.16 * k];
      } else this.moreMoves(e, T, D, k, t, dt);
      // A bigger smile in a happy moment
      const joy = JOY[e] || 0;
      if (e !== 'kiss') this.mouth.scale.set(1 + 0.2 * joy * k, 1 + 0.4 * joy * k, 1);
      if (e === 'jazz') this.mouth.scale.set(1 + 0.3 * k, 1 + 0.5 * k, 1);
      if (T >= D) this.emoteType = e === 'dance' && this.danceLoop ? (this.emoteTime = 0, 'dance') : null;
    } else if (this.emoteHead || this.blob.position.z) {
      this.emoteHead = null;
      this.blob.position.z = 0;
      this.mouth.scale.set(1, 1, 1);
    }

    // Squash and stretch (taller on the way up in a jump)
    this.squash = damp(this.squash, 1, 12, dt);
    const sq = this.squash * (1 + 0.07 * rise);
    B.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));

    // Legs. The pose above turned the hips and bent the knees as the short legs had them; here the legs are
    // placed for the length they have: planted feet on foot, feet on the floor from a seat, feet where the
    // pedals are, and never under the ground. A leg a place fixed something to (skates) stays straight.
    const F = this.feet;
    const stiffL = this.legProps(0);
    const stiffR = this.legProps(1);
    if (!standing) legL.position.z = legR.position.z = 0;
    F[0].solved = F[1].solved = false;
    F[0].flat = F[1].flat = 1;
    // The body is lifted onto its legs, and it still leans and bows about its feet as it did on short
    // legs, not about a point in mid air (a flip turns about the waist, as it always did)
    const lifted = this.rig.position.y;
    if (lifted > 0 && this.flip <= 0) {
      const th = B.rotation.x;
      const tilt = gait ? th : clamp(th, -0.2, 0.2);
      if (tilt === th) {
        _v.set(0, lifted, 0).applyEuler(B.rotation);
        B.position.x += _v.x;
        B.position.y += _v.y - lifted;
        B.position.z += _v.z;
      } else {
        // A deep bow bends at the hips: the legs stay nearly upright under them
        const up = HIP_Y + lifted;
        _v.set(0, HIP_Y, 0).applyEuler(B.rotation);
        B.position.x -= _v.x;
        B.position.y += up * Math.cos(tilt) - lifted - _v.y;
        B.position.z += up * Math.sin(tilt) - _v.z;
        legL.rotation.x -= th - tilt;
        legR.rotation.x -= th - tilt;
      }
    }
    if (gait) this.walkFeet(dt, speed, gd, cadence, reach, stiffL, stiffR);
    else {
      B.updateMatrix();
      _inv.copy(B.matrix).invert();
      const rigY = this.rig.position.y;
      const T = leg.T;
      const S = leg.S;
      for (let i = 0; i < 2; i++) {
        if (i ? stiffR : stiffL) continue;
        const f = F[i];
        const hip = this.legs[i];
        const k0 = i ? J.kR : J.kL;
        f.pitch = 0;
        if (pose === 'sit') {
          // The floor under the seat, in the kid's own space. Not known on the very first frame (a kid a
          // place poses once and leaves): then the legs hang as from a chair.
          const floor = this.frames > 1 ? -this.root.matrixWorld.elements[13] / (this.root.scale.y || 1) : -9;
          if (floor > -0.06) continue; // sitting on the ground: legs out in front, as the pose set them
          _v.copy(hip.position).applyMatrix4(B.matrix);
          const hx = _v.x;
          const hy = _v.y;
          const hz = _v.z;
          const H = hy - floor - ANKLE_UP; // from the hip down to an ankle whose foot is on the floor
          // The thighs slope down from the seat only as far as it takes for the feet to rest on the floor
          // with the shins upright; a little further and the toes rest; any further and the legs hang
          let a = (H - S) / T;
          let y = floor + ANKLE_UP;
          let z = 0;
          if (a <= 0.62) {
            a = Math.asin(Math.max(0.05, a));
            const up = H - T * Math.sin(a);
            z = Math.sqrt(Math.max(0, S * S - up * up));
          } else if (this.ankles[i] && (H - 0.05 - S) / T <= 0.62) {
            a = Math.asin((H - 0.05 - S) / T);
            y += 0.05;
            f.pitch = 0.5;
          } else {
            a = 0.2;
            y = hy - T * Math.sin(a) - S * Math.cos(0.15);
            z = S * Math.sin(0.15);
            f.pitch = 0.35;
          }
          _v.set(hx, y, hz + T * Math.cos(a) + z).applyMatrix4(_inv);
          this.solveLeg(i, _v.x, _v.y, _v.z);
        } else if (pose === 'drive' || pose === 'bike') {
          // The pedals are where they were: the ankle goes where the short leg put it (a little further
          // and lower at the wheel), and the longer leg folds, knees up
          const th = hip.rotation.x;
          const far = pose === 'drive' ? 0.3 * leg.ext : 0;
          this.solveLeg(i, hip.position.x, hip.position.y - LEG0.T * Math.cos(th) - LEG0.S * Math.cos(th + k0) - far * 0.4, hip.position.z - LEG0.T * Math.sin(th) - LEG0.S * Math.sin(th + k0) + far);
          f.flat = 0.45;
        } else if (pose === 'ski') {
          // Both skis stay on the snow under the hips
          _v.copy(hip.position).applyMatrix4(B.matrix);
          _v.set(_v.x, ANKLE_UP - rigY, _v.z + 0.05).applyMatrix4(_inv);
          this.solveLeg(i, _v.x, _v.y, _v.z);
        } else if (standing && grounded && this.flip <= 0) {
          // A dance or a bow: a foot the move would push under the ground stays on it, and the knee bends
          this.ankleAt(i, k0, _v);
          if (_v.y < ANKLE_UP - 0.004) {
            _v.set(_v.x, ANKLE_UP - rigY, _v.z).applyMatrix4(_inv);
            this.solveLeg(i, _v.x, _v.y, _v.z);
          }
        }
      }
    }

    // Head: it stays level and looks ahead while the shoulders turn under it; standing still it looks up
    // at the camera, and glances around now and then (at the other one of the two when they are near)
    if (idle > 0.5) {
      this.glanceT -= dt;
      if (this.glanceT <= 0) this.pickGlance();
    } else {
      this.glanceYaw = this.glancePitch = 0;
      this.glanceT = 0.8;
    }
    this.lookYaw = damp(this.lookYaw, idle * this.glanceYaw, 4.5, dt);
    this.lookPitch = damp(this.lookPitch, idle * this.glancePitch, 4.5, dt);
    this.head.rotation.set(-0.06 * w - 0.2 * idle + this.lookPitch - land * 0.1, this.lookYaw - twist * 0.85, Math.sin(this.walkPhase) * 0.04 * w + Math.sin(t * 0.9) * 0.03 * idle - this.roll * 0.5);
    if (this.emoteType === 'nod') {
      const kn = Math.min(1, this.emoteTime * 4, (EMOTES.nod.duration - this.emoteTime) * 4);
      this.head.rotation.x += Math.max(0, Math.sin(this.emoteTime * 9)) * 0.32 * kn;
    }
    if (this.emoteType === 'kiss') this.head.rotation.x -= 0.12;
    if (this.emoteType && this.emoteHead) {
      this.head.rotation.x += this.emoteHead[0];
      this.head.rotation.y += this.emoteHead[1];
      this.head.rotation.z += this.emoteHead[2];
    }
    if (this.emoteType && !standing) this.emoteType = null;
    if (pose === 'sleep') this.head.rotation.set(0, 0, 0.12);

    // Blink, or closed eyes while asleep
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.blink = 0.14;
      this.blinkTimer = 2.2 + Math.random() * 3;
    }
    if (this.blink > 0) this.blink -= dt;
    // Eyes: shut for a blink, asleep and in the middle of a kiss; smiling arcs in a happy moment
    const et = this.emoteType;
    const mid = et ? Math.min(this.emoteTime, EMOTES[et].duration - this.emoteTime) : 0;
    this.setEyes(pose === 'sleep' || this.blink > 0 || (et === 'kiss' && mid > 0.3) ? 1 : (et === 'cheer' || et === 'hug' || et === 'heart' || et === 'hop') && mid > 0.2 ? 2 : 0);

    // Hair spring
    const kick = Math.cos(this.walkPhase * 2) * 2.2 * w;
    this.tailVel.x += (-this.tailSwing.x * 60 - this.tailVel.x * 7 + turnRate * 4) * dt;
    this.tailVel.y += (-this.tailSwing.y * 60 - this.tailVel.y * 7 + kick + (air > 0.01 ? 6 : 0) + (this.emoteType === 'dance' ? Math.sin(t * 16) * 8 : 0)) * dt;
    this.tailSwing.addScaledVector(this.tailVel, dt);
    for (const { pivot, side, base, soft } of this.tails) {
      const amt = soft ? 0.25 : 1;
      if (side) {
        pivot.rotation.z = (base[0] + this.tailSwing.y * 0.6 * side) + this.tailSwing.x * 0.5;
        pivot.rotation.x = base[1] + this.tailSwing.y * 0.4 + w * 0.25;
      } else {
        pivot.rotation.z = this.tailSwing.x * 0.6 * amt;
        pivot.rotation.x = base[1] + (this.tailSwing.y * 0.5 + w * 0.3) * amt;
      }
    }

    // Skirts and robes follow the legs: they flare as a leg swings, kicks or spreads, sway with the walk,
    // and a long robe rides up to the knee while seated, so legs never poke through
    if (this.skirts.length) {
      const fwd = Math.max(0, -legL.rotation.x, -legR.rotation.x);
      const bwd = Math.max(0, legL.rotation.x, legR.rotation.x);
      const spread = Math.max(Math.abs(legL.rotation.z), Math.abs(legR.rotation.z));
      this.skirtFlare = damp(this.skirtFlare || 0, Math.max(fwd, bwd) * 0.2 + spread * 0.5, 14, dt);
      // On long legs a skirt or a robe lets the legs swing under it, opening out a little, and rides up to
      // the lap only for a high knee or a seat; on a child's short legs it lifts sooner
      const lifted = Math.max(fwd, bwd * 0.6, spread * 2.2);
      const tall = leg.ext > 0.1;
      this.skirtUp = damp(this.skirtUp || 0, tall ? smooth((lifted - 0.9) / 0.4) : smooth((lifted - 0.45) / 0.7), 10, dt);
      const sway = Math.sin(this.walkPhase) * 0.03 * w - clamp(turnRate * 0.015, -0.06, 0.06);
      for (const sk of this.skirts) {
        const k = sk.long ? (tall ? 1.6 : 1) : sk.knee ? 1 : 0.6;
        const f = 1 + Math.min(0.5, this.skirtFlare * k);
        const sy = sk.long || sk.knee ? 1 - (1 - sk.seatY) * this.skirtUp : 1 - Math.min(0.14, fwd * 0.08);
        sk.pivot.scale.set(f, sy, f);
        sk.pivot.rotation.set(Math.sin(this.walkPhase * 2) * 0.02 * w, 0, sway);
      }
    }

    // Knees, ankles and elbows: what the pose set (or the leg work above), kept straight on a limb holding
    // a prop a place gave it
    if (this.knees) {
      for (let i = 0; i < 2; i++) {
        const kn = this.knees[i];
        const el = this.elbows[i];
        const an = this.ankles?.[i];
        const f = F[i];
        const stiff = i ? stiffR : stiffL;
        if (kn && !f.solved) kn.rotation.x = stiff ? 0 : clamp(i ? J.kR : J.kL, 0, 2.7);
        if (an) {
          const shin = this.legs[i].rotation.x + (kn ? kn.rotation.x : 0);
          if (f.solved) {
            // A placed foot: the sole level with the ground (less so on a pedal), plus the roll of a step
            an.rotation.x = clamp(-(B.rotation.x + shin) * f.flat + f.pitch, -1.3, 1.3);
            an.rotation.y = gait ? -B.rotation.y : 0;
          } else {
            // The sole stays level with the ground while the shin is near upright; the further the leg is
            // lifted (a kick, a saddle) the more the foot just hangs from it
            const hang = smooth((Math.abs(shin) - 0.55) / 0.7);
            an.rotation.x = stiff ? 0 : clamp(-shin * (1 - 0.6 * hang) * J.flat + (i ? J.aR : J.aL), -0.75, 0.85);
            an.rotation.y = 0;
          }
        }
        if (el) {
          const held = this.limbHasProps(this.arms[i], el);
          el.rotation.x = held ? 0 : clamp(i ? J.eR : J.eL, -2.1, 0.05);
          el.rotation.z = held ? 0 : i ? J.ezR : J.ezL;
          el.rotation.y = held ? 0 : i ? J.eyR : J.eyL;
        }
      }
    }

    this.blob.visible = standing;
    this.blob.scale.setScalar(1 - Math.min(0.6, air * 0.35));
    this.blob.position.y = 0.015 - air;
    this.blob.material.opacity = 0.22 * (1 - Math.min(0.7, air * 0.4));
    // Whatever the kid sits on may finish the pose (a horse seats its rider: src/horse/rider.js)
    if (this.poseFn) this.poseFn(this, dt, t);
  }

  // The dances added for the wheel and the moves used with people around town (see EMOTES).
  // this.duet (set by src/life/npcs/dances.js while dancing with the partner):
  //   { side: +1 partner on my left (+X) | -1 on my right, mirror: +1 | -1, hold: 'shoulders' | 'waist', lead }
  // this.emoteBeat counts the hits of a move (a stamp, a beep, a landing) and this.beatKind names the
  // last one, so town life code can add a puff or a sound without touching the animation.
  moreMoves(e, T, D, k, t, dt) {
    const B = this.body;
    const [legL, legR] = this.legs;
    const [armL, armR] = this.arms;
    const duo = this.duet;
    const head = (this.emoteHead = [0, 0, 0]);
    if (T <= dt + 1e-6) this.beatStep = -1;
    const TAU = Math.PI * 2;
    if (e === 'dabke') {
      // Step, kick, hop, stamp, three rounds; the kicking leg swaps each round
      const c = T / 1.6;
      const n = Math.floor(c);
      const u = c - n;
      const s = n % 2 ? -1 : 1;
      const kick = s > 0 ? legL : legR;
      const stamp = s > 0 ? legR : legL;
      B.position.x += Math.sin(u * TAU) * 0.04 * s * k;
      kick.rotation.x = -1.05 * bump(u, 0.2, 0.55) * k;
      B.rotation.x -= 0.08 * bump(u, 0.2, 0.55) * k;
      B.position.y += 0.13 * bump(u, 0.45, 0.72) * k;
      stamp.rotation.x = -0.75 * bump(u, 0.6, 0.86) * k;
      if (u > 0.86 && this.beat('stamp', n)) this.squash = 0.84;
      const bob = Math.sin(u * TAU) * 0.08 * k;
      if (duo) {
        // The hand on the partner's side holds theirs; the leader rolls the other hand up high
        const inner = duo.side > 0 ? armL : armR;
        const outer = duo.side > 0 ? armR : armL;
        inner.rotation.set(-0.12 + bob, 0, 0.62 * duo.side);
        if (duo.lead) outer.rotation.set(0.3 * k, 0, -duo.side * (0.18 + (2.15 + Math.sin(t * 7) * 0.2) * k));
        else outer.rotation.set(-0.12 + bob, 0, -duo.side * (0.18 + 0.35 * k));
      } else {
        armR.rotation.set(0.3 * k, 0, -0.18 - (2.15 + Math.sin(t * 7) * 0.2) * k);
        armL.rotation.set(-0.12 + bob, 0, 0.18 + 0.4 * k);
      }
    } else if (e === 'slow') {
      // Sway from foot to foot; with the partner: hands on the shoulders or the waist
      const w = Math.sin(T * 1.8);
      const m = duo?.mirror ?? 1;
      B.rotation.z = w * 0.07 * k * m;
      B.position.x += w * 0.025 * k * m;
      legL.rotation.x = -Math.max(0, w) * 0.16 * k;
      legR.rotation.x = -Math.max(0, -w) * 0.16 * k;
      head[0] = -0.08 * k;
      head[2] = (0.1 - w * 0.05 * m) * k;
      if (duo?.hold === 'shoulders') {
        armL.rotation.set(-1.72 * k, 0, 0.18 * (1 - k));
        armR.rotation.set(-1.72 * k, 0, -0.18 * (1 - k));
        B.rotation.x += 0.07 * k;
      } else if (duo) {
        armL.rotation.set(-1.05 * k, 0, 0.18 * (1 - k));
        armR.rotation.set(-1.05 * k, 0, -0.18 * (1 - k));
        B.rotation.x += 0.05 * k;
      } else {
        armL.rotation.set(-1.3 * k, 0, 0.18 - 0.4 * k);
        armR.rotation.set(-1.3 * k, 0, -0.18 + 0.4 * k);
      }
    } else if (e === 'twirl') {
      // Two turns on tiptoe with one hand up, then a little curtsy
      B.rotation.y = smooth((T - 0.15) / 1.45) * TAU * 2;
      B.position.y += 0.06 * k + 0.05 * bump(T, 0.15, 1.6);
      armR.rotation.set(0.35 * k, 0, -0.18 - 2.35 * k);
      armL.rotation.set(-1.0 * k, 0, 0.18 + 0.35 * k);
      const dip = bump(T, 1.65, D);
      B.position.y -= 0.1 * dip;
      B.rotation.x += 0.12 * dip;
      legL.rotation.x = -0.2 * dip;
      legR.rotation.x = 0.35 * dip;
      head[2] = 0.15 * k;
      if (T > 1.6) this.beat('sparkle', 0);
    } else if (e === 'robot') {
      // Stiff poses that snap into place, a beep on each
      const i = Math.floor(T / 0.3);
      const a = ROBOT[i % ROBOT.length];
      const b = i === 0 ? ROBOT_REST : ROBOT[(i - 1) % ROBOT.length];
      const f = smooth(((T % 0.3) / 0.3) * 4);
      const P = (j) => ROBOT_REST[j] + (b[j] + (a[j] - b[j]) * f - ROBOT_REST[j]) * k;
      armL.rotation.set(P(0), 0, P(1));
      armR.rotation.set(P(2), 0, P(3));
      B.rotation.y = P(4);
      head[1] = P(5) - P(4) * 0.5;
      B.position.y -= (i % 2 ? 0.025 : 0) * k;
      legL.rotation.x = (i % 4 === 1 ? -0.3 : 0) * k;
      legR.rotation.x = (i % 4 === 3 ? -0.3 : 0) * k;
      this.beat('beep', i);
    } else if (e === 'salsa') {
      // Side steps with swinging hips; facing the partner, the follower turns under a raised hand
      const om = TAU / 1.2;
      const w = Math.sin(T * om);
      const m = duo?.mirror ?? 1;
      B.position.x += w * 0.08 * k * m;
      B.rotation.z = -w * 0.09 * k * m;
      B.rotation.y = Math.sin(T * om * 2) * 0.12 * k;
      legL.rotation.x = -Math.max(0, w) * 0.35 * k;
      legR.rotation.x = -Math.max(0, -w) * 0.35 * k;
      const turn = bump(T, 2.3, 3.4);
      const fwd = -1.0 * k * (1 - turn) + 0.4 * turn;
      if (duo && duo.hold !== 'shoulders') {
        // The lead holds both hands and lifts the right one for the follower's turn
        armL.rotation.set(-1.0 * k, 0, 0.18 * (1 - k));
        armR.rotation.set(fwd, 0, -0.18 * (1 - k) - 2.2 * turn);
      } else if (duo) {
        // The follower turns under the lifted hand
        B.rotation.y += smooth((T - 2.4) / 0.9) * TAU;
        armL.rotation.set(fwd, 0, 0.18 * (1 - k) + 2.2 * turn);
        armR.rotation.set(-1.0 * k, 0, -0.18 * (1 - k));
      } else {
        armL.rotation.set((-0.7 + w * 0.2) * k, 0, 0.18 + 0.6 * k);
        armR.rotation.set((-0.7 - w * 0.2) * k, 0, -0.18 - 0.6 * k);
      }
      this.beat('shake', Math.floor((T * om) / Math.PI));
    } else if (e === 'moonwalk') {
      // Glide backwards, a spin back to the start, then a pose with a hand at the brow
      const glide = smooth(T / 2.4) * (1 - smooth((T - 2.4) / 0.7));
      B.position.z -= 0.42 * glide;
      this.blob.position.z = -0.42 * glide;
      const g = k * (1 - smooth((T - 2.25) / 0.2));
      const w = Math.sin((T * Math.PI) / 0.6);
      legL.rotation.x = (0.3 * Math.max(0, w) - 0.12 * Math.max(0, -w)) * g;
      legR.rotation.x = (0.3 * Math.max(0, -w) - 0.12 * Math.max(0, w)) * g;
      B.position.y += 0.03 * Math.abs(w) * g + 0.06 * bump(T, 2.4, D);
      armL.rotation.x = w * 0.25 * g;
      armR.rotation.x = -w * 0.25 * g;
      B.rotation.y = smooth((T - 2.4) / 0.6) * TAU;
      const tip = bump(T, 2.85, D + 0.1);
      if (tip > 0) armR.rotation.set(-2.7 * tip, 0, -0.18 - 0.12 * tip);
      head[0] = 0.14 * g - 0.1 * tip;
      if (T > 2.95) this.beat('pop', 0);
    } else if (e === 'hop') {
      // Bunny hops from side to side, arms flapping, a squash on each landing
      const c = T / 0.7;
      const n = Math.floor(c);
      const v = c - n;
      const h = bump(v, 0.08, 0.86) * k;
      const from = n === 0 ? 0 : (n % 2 ? -0.09 : 0.09);
      const to = n % 2 ? 0.09 : -0.09;
      B.position.x += (from + (to - from) * smooth((v - 0.08) / 0.78)) * k;
      B.position.y += 0.27 * h;
      legL.rotation.x = legR.rotation.x = -0.55 * h;
      armL.rotation.z = 0.18 + (0.5 + 1.6 * h) * k;
      armR.rotation.z = -0.18 - (0.5 + 1.6 * h) * k;
      B.rotation.z = (n % 2 ? 0.1 : -0.1) * h;
      head[2] = (n % 2 ? 0.08 : -0.08) * h;
      if (v > 0.86 && this.beat('land', n)) this.squash = 0.8;
    } else if (e === 'shimmy') {
      // Quick shoulder shakes while dipping down low and back up
      const dip = Math.sin(Math.min(1, T / D) * Math.PI);
      const sh = Math.sin(T * 30) * 0.14 * k;
      B.rotation.y = sh;
      B.rotation.x -= 0.1 * k;
      B.position.y -= 0.07 * dip;
      legL.rotation.x = legR.rotation.x = -0.28 * dip;
      armL.rotation.set(-0.5 * k, 0, 0.18 + 0.85 * k);
      armR.rotation.set(-0.5 * k, 0, -0.18 - 0.85 * k);
      head[1] = -sh * 0.7;
      this.beat('shimmer', Math.floor(T / 0.6));
    } else if (e === 'ballet') {
      // Up on the toes, arms in a crown, a pirouette, then an arabesque
      const up = smooth(T / 0.45) * (1 - smooth((T - (D - 0.45)) / 0.45));
      B.position.y += 0.08 * up;
      B.rotation.y = smooth((T - 0.45) / 1.45) * TAU;
      const passe = bump(T, 0.4, 2.0);
      const ara = smooth((T - 2.0) / 0.5) * (1 - smooth((T - 3.1) / 0.45));
      B.rotation.x += 0.32 * ara;
      legL.rotation.x = -0.32 * ara;
      legR.rotation.set(-0.95 * passe + 1.2 * ara, 0, -0.35 * passe);
      const crown = up * (1 - ara);
      armL.rotation.set(0.45 * crown - 1.6 * ara, 0, 0.18 + 2.25 * crown + 0.1 * ara);
      armR.rotation.set(0.45 * crown + 0.3 * ara, 0, -0.18 - 2.25 * crown - 1.3 * ara);
      head[0] = -0.12 * up - 0.2 * ara;
      if (T > 1.9) this.beat('sparkle', 0);
    } else if (e === 'jazz') {
      // Hands up and out, shaking, a side step and a kick
      const sh = Math.sin(T * 32) * 0.09 * k;
      armL.rotation.set(-0.35 * k, 0, 0.18 + 1.8 * k + sh);
      armR.rotation.set(-0.35 * k, 0, -0.18 - 1.8 * k - sh);
      this.bend.eyL = 1.4 * k;
      this.bend.eyR = -1.4 * k;
      B.position.x += Math.sin((T * Math.PI) / 0.6) * 0.06 * k;
      B.position.y += Math.abs(Math.sin((T * Math.PI) / 0.3)) * 0.04 * k;
      const kick = bump(T, 1.0, 1.5);
      legL.rotation.set(-0.3 * kick, 0, 0.5 * kick);
      B.rotation.z = -0.08 * kick;
      head[2] = Math.sin((T * Math.PI) / 0.6) * 0.08 * k;
      this.beat('twinkle', Math.floor(T / 0.8));
    } else if (e === 'highfive') {
      // Hand up, a slap forward, back down
      const up = smooth(T / 0.32);
      const slap = smooth((T - 0.32) / 0.14);
      const back = smooth((T - 0.85) / 0.4);
      armR.rotation.set((-0.3 * up + 1.2 * slap) * (1 - back), 0, -0.18 - 2.5 * up * (1 - back));
      this.bend.eyR = -1.45 * up * (1 - back);
      B.rotation.x += 0.08 * slap * (1 - back);
      B.position.y += 0.06 * bump(T, 0.3, 0.6);
      if (T > 0.44) this.beat('slap', 0);
    } else if (e === 'handshake') {
      // A hand forward, a few friendly shakes and a small nod
      const shake = bump(T, 0.35, 1.25);
      armR.rotation.set(-1.2 * k + Math.sin(T * 18) * 0.12 * shake, 0, -0.18 * (1 - k) + 0.1 * k);
      B.rotation.x += 0.08 * shake;
      head[0] = 0.12 * shake;
      if (T > 0.5) this.beat('shake', 0);
    } else if (e === 'selfie') {
      // Phone up high in one hand, a peace sign by the cheek, head tilted
      armR.rotation.set(-2.5 * k, 0, -0.18 - 0.27 * k);
      armL.rotation.set(-2.7 * k, 0, 0.18 + 0.12 * k);
      B.rotation.z = 0.05 * k;
      head[2] = 0.16 * k;
      head[0] = -0.1 * k;
    }
  }

  // Standing still: where the head turns next. Mostly a glance to one side or back to the front; one of
  // the two player characters often looks at the other when they are near and in front.
  pickGlance() {
    this.glanceT = 1.5 + Math.random() * 2.8;
    let yaw = Math.random() < 0.35 ? 0 : (Math.random() - 0.5) * 0.9;
    let pitch = 0;
    if (this.hi && Math.random() < 0.6) {
      const m = this.root.matrixWorld.elements;
      for (const ref of PLAYERS) {
        const p = ref.deref();
        if (!p || p === this || p.look.id === this.look.id || !p.root.parent || !this.root.parent) continue;
        const q = p.root.matrixWorld.elements;
        const dx = q[12] - m[12];
        const dz = q[14] - m[14];
        const d = Math.hypot(dx, dz);
        if (d < 0.3 || d > 3.2 || Math.abs(q[13] - m[13]) > 0.6) continue;
        // Their direction in this kid's own frame (x to its left, z ahead)
        const a = Math.atan2(dx * m[0] + dz * m[2], dx * m[8] + dz * m[10]);
        if (Math.abs(a) > 1.5) continue;
        yaw = clamp(a, -1, 1);
        pitch = 0.16;
        this.glanceT = 1.3 + Math.random() * 1.6;
        break;
      }
    }
    this.glanceYaw = yaw;
    this.glancePitch = pitch;
  }

  // A picture pass asked whether the kid is in view (its coat, or the round blob under a kid without one)
  spied(hit) {
    const now = performance.now();
    this.askedAt = now;
    if (hit) this.seenAt = now;
  }

  // Should this update leave the kid as it is? A townsperson nobody sees (out of the picture, or in a
  // place that is hidden) is posed on every twelfth update, one far from the camera on every third, with
  // the time that passed, so it is where it should be when it comes into view. The two players, a kid no
  // picture pass has asked about lately (nothing is known about it) and a kid whose pose, hands or move
  // just changed are posed on every update, as before.
  rest(dt, speed, air) {
    this.calls++;
    let every = 1;
    if (LOD_AUTO && !this.hi && this.calls > 120 && !this.alwaysPosed) {
      const now = performance.now();
      if (now - this.askedAt < 400) every = now - this.seenAt > 250 ? 12 : this.camDist > COAT_FAR ? 3 : 1;
      else if (this.askedAt > -1e8) {
        // Asked about before and not now: is it hidden (its room is not shown)?
        let o = this.root;
        while (o && o.visible) o = o.parent;
        if (o) every = 12;
      }
    }
    if (every > 1) {
      const key = this.restKey || (this.restKey = { pose: null, hands: null, emote: null, side: 0, carried: null, fn: null, air: false });
      const up = air > 0.01;
      if (key.pose !== this.pose || key.hands !== this.hands || key.emote !== this.emoteType || key.side !== this.holdSide || key.carried !== this.carried || key.fn !== this.poseFn || key.air !== up) {
        key.pose = this.pose;
        key.hands = this.hands;
        key.emote = this.emoteType;
        key.side = this.holdSide;
        key.carried = this.carried;
        key.fn = this.poseFn;
        key.air = up;
        every = 1;
      }
    }
    if (every > 1 && ++this.rested < every) {
      this.owed = Math.min(0.25, this.owed + dt);
      this.still = 2;
      return true;
    }
    this.rested = 0;
    this.still = 0;
    this.placed = false;
    return false;
  }

  // A piece of a coat was changed by a place: the coat is made again on the next update, or shortly by
  // itself on a kid nobody updates
  coatStale() {
    this.coatT = 0;
    if (this.staleTimer) return;
    this.staleTimer = setTimeout(() => {
      this.staleTimer = 0;
      if (this.coats.length && this.coatT <= 0 && this.root.parent) this.syncCoat();
    }, 60);
  }

  // The pieces are drawn one by one again and the coats go (before the pieces are rebuilt or merged)
  dropCoat() {
    for (const c of this.coats || []) {
      const srcs = c.userData.srcs;
      for (let i = 0; i < srcs.length; i++) {
        const o = srcs[i];
        if (o.intersectsFrustum === never) delete o.intersectsFrustum;
        o.castShadow = c.userData.cast0[i] && (c.castShadow || !c.userData.castWant);
      }
      c.removeFromParent();
      c.geometry.dispose();
      c.material.dispose();
      c.customDepthMaterial.dispose();
    }
    this.coats = [];
    this.coatSig = null;
    this.coatT = 0;
  }

  // The first time a picture has drawn the kid piece by piece (and after setLook): merge its fixed pieces
  // and give it its coat. A kid a place turned into one skin, froze or took apart is left as the place made it.
  autoCoat() {
    this.coatWait = 90;
    if (!this.torso?.parent || this.autoBatch === false || inSkin(this.head)) {
      this.noCoat = true;
      return;
    }
    if (!this.batched || !this.autoBatch) {
      this.autoBatch = true;
      this.batch();
    }
    this.syncCoat();
  }

  // Gather the kid's own solid pieces into coats (see coatCarrier above). Runs when a picture first draws
  // the kid and now and then after it; does nothing while the pieces are the ones already copied.
  syncCoat() {
    this.coatT = COAT_SYNC;
    const cast = new Map();
    for (const c of this.coats) {
      const srcs = c.userData.srcs;
      // Someone switched the whole kid's shadows off, or on again: the coat keeps what they chose
      if (c.userData.castWant) this.coatShadowOff = !c.castShadow;
      for (let i = 0; i < srcs.length; i++) {
        if (srcs[i].castShadow) {
          c.userData.cast0[i] = true;
          srcs[i].castShadow = false;
        }
        cast.set(srcs[i], c.userData.cast0[i]);
      }
    }
    for (const c of this.shadowCarriers) for (const o of c.userData.srcs) if (!cast.has(o)) cast.set(o, c.castShadow || o.castShadow);
    const found = [];
    let sig = '';
    this.body.traverse((o) => {
      const key = coatKey(o);
      if (!key) return;
      const m = o.material;
      const casts = cast.has(o) ? cast.get(o) : o.castShadow;
      found.push([o, key, casts]);
      sig += `${o.id}:${o.geometry.id}:${m.id}:${casts ? 1 : 0}:${key}:${batchSet.has(m) ? '' : m.color.getHex() + ':' + m.roughness},`;
    });
    if (sig === this.coatSig) return;
    this.dropCoat();
    this.dropShadow();
    // A kid something keeps changing (a material swapped every few frames) is better off without a coat
    if (++this.coatBuilds > 8) {
      this.noCoat = true;
      return;
    }
    this.coatSig = sig;
    this.root.updateWorldMatrix(true, true);
    const groups = new Map();
    for (const f of found) {
      if (!groups.has(f[1])) groups.set(f[1], []);
      groups.get(f[1]).push(f);
    }
    for (const [key, all] of groups) {
      if (all.length < 2) continue;
      // The casting pieces first (the shadow pass draws that part of the index only)
      const list = [...all.filter((f) => f[2]), ...all.filter((f) => !f[2])].slice(0, COAT_PIECES);
      for (const f of list) f[0].castShadow = f[2];
      const c = coatCarrier(this, list.map((f) => f[0]), key);
      c.userData.castWant = c.castShadow;
      if (this.coatShadowOff) c.castShadow = false;
      for (const f of list) {
        f[0].castShadow = false;
        f[0].intersectsFrustum = never;
      }
      this.coats.push(c);
    }
  }

  // The pieces cast their own shadows again and the carriers go (before the pieces are rebuilt or merged)
  dropShadow() {
    for (const c of this.shadowCarriers || []) {
      for (const o of c.userData.srcs) o.castShadow = c.castShadow;
      c.removeFromParent();
      c.geometry.dispose();
      c.customDepthMaterial.dispose();
    }
    this.shadowCarriers = [];
    this.shadowSig = null;
    this.shadowT = 0;
    this.shadowIdle = 0;
  }

  // Gather the solid pieces that cast a shadow into one carrier per side (see shadowCarrier above). Runs on
  // the first update and now and then after it; does nothing while the pieces are the ones already copied.
  // Only a kid a shadow pass really draws gets the copy (it is memory), and one no pass has drawn for a
  // while gives it back: the pieces cast on their own again until a pass draws them.
  syncShadow() {
    if (this.shadowCarriers.length && ++this.shadowIdle > SHADOW_IDLE) {
      this.dropShadow();
      this.shadowSeen = false;
    }
    const carried = new Set();
    for (const c of this.shadowCarriers) {
      // Someone switched the whole kid's shadows off, or on again: the pieces follow the carrier
      if (c.castShadow) for (const o of c.userData.srcs) o.castShadow = false;
      for (const o of c.userData.srcs) carried.add(o);
    }
    const found = [];
    let sig = '';
    const walk = (o) => {
      if (!o.visible) return;
      if (o.isMesh && o !== this.blob && !o.userData.shadowCarrier) {
        const m = o.material;
        if ((o.castShadow || carried.has(o)) && !o.isSkinnedMesh && !o.isInstancedMesh && !o.isBatchedMesh && !Array.isArray(m) && m.visible && !m.transparent && !(m.alphaTest > 0) && !m.alphaMap && !m.displacementMap && !m.alphaToCoverage && o.customDepthMaterial === undefined && o.geometry.attributes.position && !o.geometry.morphAttributes.position) {
          found.push(o);
          sig += `${o.id}:${o.geometry.id}:${m.shadowSide ?? m.side},`;
        }
      }
      const ch = o.children;
      for (let i = 0; i < ch.length; i++) walk(ch[i]);
    };
    walk(this.root);
    if (!this.shadowSeen) {
      // Not drawn into a shadow map so far: the first casting piece says when it is
      if (found.length && !found[0].userData.shadowSpy) {
        found[0].userData.shadowSpy = true;
        found[0].onBeforeShadow = () => (this.shadowSeen = true);
      }
      return;
    }
    if (sig === this.shadowSig) return;
    this.dropShadow();
    this.shadowSig = sig;
    this.shadowT = SHADOW_SYNC;
    if (found.length < SHADOW_MIN) return;
    this.root.updateWorldMatrix(true, true);
    const sides = new Map();
    for (const o of found) {
      const side = o.material.shadowSide ?? o.material.side;
      if (!sides.has(side)) sides.set(side, []);
      if (sides.get(side).length < SHADOW_PIECES) sides.get(side).push(o);
    }
    for (const [side, list] of sides) {
      // One piece alone on its side gains nothing from a carrier
      if (list.length < 2) continue;
      this.shadowCarriers.push(shadowCarrier(this, list, side));
      for (const o of list) o.castShadow = false;
    }
  }

  // A kid the place scaled down is a child, and children keep short legs: the legs, shorts and skirts are
  // made again at the child's size. Checked once, on the first update or batch, when the scale is known.
  sizeLegs() {
    this.sized = true;
    const sc = this.root.scale.y;
    if (!this.legAuto || sc >= 0.93) return;
    const k = smooth((sc - 0.74) / 0.19);
    // A child is younger: shorter legs and a head a little bigger for its body
    this.head.scale.setScalar(PROP.headScale * (1 + PROP.childHead * (1 - k)));
    const ext = PROP.legExtra * k;
    if (Math.abs(ext - this.leg.ext) < 0.01) return;
    this.refit(legSpec(ext));
    for (const leg of this.legs) leg.traverse((o) => o.isMesh && o.userData.own && (o.userData.kidOwn = true));
    if (this.batched) this.batch();
  }

  // Bend leg i so its ankle is at (x, y, z) in the body's space: the hip turns (forward and sideways) and
  // the knee bends, always forward. A leg a place fixed something to stays straight and only points there.
  solveLeg(i, x, y, z, stiff = false) {
    const hip = this.legs[i];
    const T = this.leg.T;
    const S = this.leg.S;
    const dx = x - hip.position.x;
    const dy = y - hip.position.y;
    const dz = z - hip.position.z;
    const D = Math.hypot(dx, dy, dz) || 1e-6;
    const Dc = stiff ? T + S : clamp(D, Math.abs(T - S) + 0.03, (T + S) * 0.999);
    const k = stiff ? 0 : Math.acos(clamp((Dc * Dc - T * T - S * S) / (2 * T * S), -1, 1));
    // The ankle in the leg's own frame, with that knee bend
    const yl = -T - S * Math.cos(k);
    const zl = -S * Math.sin(k);
    const q = Dc / D;
    const side = Math.asin(clamp((dx * q) / -yl, -0.9, 0.9));
    let fwd = Math.atan2(dz * q, dy * q) - Math.atan2(zl, yl * Math.cos(side));
    if (fwd > Math.PI) fwd -= Math.PI * 2;
    if (fwd < -Math.PI) fwd += Math.PI * 2;
    hip.rotation.set(fwd, 0, side);
    this.knees[i].rotation.x = k;
    this.feet[i].solved = true;
  }

  // Where leg i's ankle is in the kid's own space, from how the leg is turned now (knee bend k)
  ankleAt(i, k, out) {
    const hip = this.legs[i];
    out.set(0, -this.leg.T - this.leg.S * Math.cos(k), -this.leg.S * Math.sin(k)).applyEuler(hip.rotation).add(hip.position).applyMatrix4(this.body.matrix);
    out.y += this.rig.position.y;
    return out;
  }

  // Walking and running with planted feet. Each foot is either planted (it stays on its spot on the ground
  // while the body passes over it) or swinging to its next spot; the body rides at a height the planted
  // leg can reach, and the legs are then bent to reach the feet. A foot's spot is kept in the space the
  // kid moves in, so it holds whatever speed the place gives the kid. gd: the share of a stride a foot is
  // on the ground; cadence: strides a second; reach: how far ahead of the hips a foot lands at most.
  walkFeet(dt, speed, gd, cadence, reach, stiffL, stiffR) {
    const B = this.body;
    const leg = this.leg;
    const F = this.feet;
    const root = this.root;
    const sc = root.scale.x || 1;
    const yaw = root.rotation.y;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const rx = root.position.x;
    const rz = root.position.z;
    const first = !this.gaitOn;
    this.gaitOn = true;
    // A kid walking on the spot (a preview, a wall) has the ground moved under it instead
    const want = speed * dt * sc;
    const mx = first ? 0 : rx - this.lastX;
    const mz = first ? 0 : rz - this.lastZ;
    const still = mx * mx + mz * mz < 0.09 * want * want;
    this.lastX = rx;
    this.lastZ = rz;
    const sweep = speed > 0.03 ? (speed * gd) / cadence : 0; // the ground a planted foot covers
    const ph = (((this.walkPhase / (Math.PI * 2)) % 1) + 1) % 1;
    const go = smooth(speed / 0.9);
    const runK = smooth((0.5 - gd) / 0.14);
    const rigY = this.rig.position.y;
    B.updateMatrix();
    let drop = 0;
    let planted = 0;
    for (let i = 0; i < 2; i++) {
      const f = F[i];
      const x0 = (i ? -0.1 : 0.1) * (1 - 0.3 * runK); // feet land nearer the middle at a run
      const c = (ph + i * 0.5) % 1;
      // The hips, which lean ahead of the feet
      _v.copy(this.legs[i].position).applyMatrix4(B.matrix);
      const hx = _v.x;
      const hy = _v.y + rigY;
      const hz = _v.z;
      const zc = hz + 0.02 * go;
      if (first) {
        // Start in step with the stride
        f.on = c < gd;
        f.own = false;
        f.lx = f.sx = x0;
        f.lz = zc + (f.on ? sweep * (0.5 - c / gd) : -sweep / 2);
        f.sz = f.lz;
        f.px = rx + sc * (f.lx * cy + f.lz * sy);
        f.pz = rz + sc * (-f.lx * sy + f.lz * cy);
      } else if (f.on) {
        if (still) {
          f.px -= sy * want;
          f.pz -= cy * want;
        }
        const dx = (f.px - rx) / sc;
        const dz = (f.pz - rz) / sc;
        f.lx = dx * cy - dz * sy;
        f.lz = dx * sy + dz * cy;
        // Lift off when its share of the stride is over, or when it was left too far from the hips
        const due = f.c < gd && c >= gd;
        const far = f.lz - zc < -reach * 1.3 || f.lz - zc > reach * 1.7 || Math.abs(f.lx - x0) > 0.2;
        if ((due || far) && (go > 0.05 || Math.hypot(f.lx - x0, f.lz - zc) > 0.02)) {
          f.on = false;
          f.own = !due;
          f.t = 0;
          f.sx = f.lx;
          f.sz = f.lz;
        }
      }
      if (!f.on) {
        // Swing to the next spot, in step with the stride (or on its own clock after an early lift)
        f.t += (dt * cadence) / (1 - gd);
        const u = f.own ? f.t : c >= gd ? (c - gd) / (1 - gd) : 1;
        if (u >= 1) {
          f.on = true;
          f.lx = x0;
          f.lz = zc + sweep * (0.5 - (!f.own && c < gd ? c / gd : 0));
          f.px = rx + sc * (f.lx * cy + f.lz * sy);
          f.pz = rz + sc * (-f.lx * sy + f.lz * cy);
        } else {
          const e = u * u * (3 - 2 * u);
          const tz = zc + sweep / 2;
          const far = Math.hypot(f.sx - x0, f.sz - tz);
          f.lx = f.sx + (x0 - f.sx) * e;
          f.lz = f.sz + (tz - f.sz) * e;
          // The foot lifts, more at a run, and at least a little for any step it takes
          const arc = Math.sin(Math.PI * Math.pow(u, 0.8));
          f.ly = (go * (0.03 + 0.09 * runK + 0.07 * leg.ext) + Math.min(0.05, far * 0.3)) * arc;
          f.pitch = (0.75 * (1 - u) - 0.35 * u) * arc * go;
        }
      }
      if (f.on) {
        f.ly = 0;
        f.pitch = 0;
        planted++;
        // How high the hips can ride over this foot with the leg all but straight
        const lm = leg.len * 0.992;
        drop = Math.min(drop, ANKLE_UP + Math.sqrt(Math.max(0.0004, lm * lm - (f.lx - hx) * (f.lx - hx) - (f.lz - hz) * (f.lz - hz))) - hy);
      }
      f.c = c;
    }
    // The body's height through the stride: walking, it rises over each planted foot; running, it sinks on
    // the planted leg and flies between steps
    const lm = leg.len * 0.992;
    const ext = Math.sqrt(Math.max(0.0004, lm * lm - sweep * sweep * 0.25)) - leg.len;
    const hh = (ph % 0.5) / 0.5;
    const fly = gd < 0.5 && hh >= 2 * gd;
    const runY = fly ? ext + (0.03 + 0.06 * leg.ext) * Math.sin((Math.PI * (hh - 2 * gd)) / (1 - 2 * gd)) : ext - (0.03 + 0.05 * leg.ext) * Math.sin((Math.PI * hh) / Math.min(1, 2 * gd));
    let rideY = drop + (runY - drop) * runK * go;
    if (planted) rideY = Math.min(rideY, drop);
    B.position.y += rideY;
    B.updateMatrix();
    _inv.copy(B.matrix).invert();
    for (let i = 0; i < 2; i++) {
      const f = F[i];
      _v.set(f.lx, ANKLE_UP + f.ly - rigY, f.lz).applyMatrix4(_inv);
      this.solveLeg(i, _v.x, _v.y, _v.z, i ? stiffR : stiffL);
    }
    this.footSep = clamp((F[0].lz - F[1].lz) / (sweep + 0.1), -1, 1) * go;
  }

  // What the eyes show: 0 open, 1 shut, 2 smiling arcs (each eye has a hidden stroke for both, see
  // buildFeatures). Code in places used to close an eye by squashing it (eye.scale.y under 0.5): that
  // still works, it shows the shut eye. The squash is undone here every frame, as it always was.
  setEyes(state) {
    for (let i = 0; i < this.eyes.length; i++) {
      const e = this.eyes[i];
      const shut = this.eyeShut?.[i];
      if (!shut) {
        e.scale.y = 1;
        continue;
      }
      const ext = e.scale.y;
      const st = ext < 0.5 ? 1 : state;
      // A squash set after this update is still on the eye when it is drawn: stretch the stroke back
      shut.scale.y = ext < 0.5 && shut.userData.drawn < 0.5 ? 1 / ext : 1;
      e.scale.y = 1;
      if (e.userData.state === st) continue;
      const joy = this.eyeJoy[i];
      // A place may draw the whole kid as one skinned mesh (skinify in places/zoo/rig.js): every piece is
      // hidden and the skin follows the pieces. Seen here when what the eye showed until now has been
      // hidden by someone else. Showing a piece again would draw it a second time on top of the skin, so
      // on such a kid a piece is put away by shrinking it to nothing, which the skin follows.
      if (!e.userData.skin) {
        const was = e.userData.state || 0;
        let shown = false;
        for (const c of e.children) {
          if (c === shut) shown ||= was === 1 && c.visible;
          else if (c === joy) shown ||= was === 2 && c.visible;
          else if (was !== 0) continue;
          else if (c.isMesh) shown ||= c.visible;
          else for (const m of c.children) shown ||= m.visible;
        }
        if (!shown) e.userData.skin = inSkin(e);
      }
      e.userData.state = st;
      for (const c of e.children) {
        const on = c === shut ? st === 1 : c === joy ? st === 2 : st === 0;
        if (e.userData.skin) {
          if (!c.userData.wide) c.userData.wide = [c.scale.x, c.scale.z];
          c.scale.x = on ? c.userData.wide[0] : 0;
          c.scale.z = on ? c.userData.wide[1] : 0;
        } else if (c === shut || c === joy || c.isMesh) c.visible = on;
        else for (const m of c.children) m.visible = on;
      }
    }
  }

  // Count a hit of the current move once per step (see moreMoves). Returns true when it counts.
  beat(kind, step) {
    if (step === this.beatStep) return false;
    this.beatStep = step;
    this.emoteBeat = (this.emoteBeat || 0) + 1;
    this.beatKind = kind;
    return true;
  }

  // World position of a hand (0 left, 1 right), for hand-holding checks.
  handWorld(i, out = new THREE.Vector3()) {
    const e = this.elbows?.[i];
    return e ? e.localToWorld(out.set(0, -0.28 - e.position.y, 0)) : this.arms[i].localToWorld(out.set(0, -0.28, 0));
  }

  // The same for a leg. What a place hangs on a leg was placed for the short legs (skates under the foot, a
  // plaster on the shin): it is moved, once, to the same spot on the leg as it is now.
  legProps(i) {
    const limb = this.legs[i];
    const j = this.knees[i];
    let has = false;
    for (const c of limb.children) {
      if (c === j || c.userData.own) continue;
      has = true;
      if (c.userData.legFit) continue;
      c.userData.legFit = true;
      const { T, S, ext } = this.leg;
      // Where it sits: its own height, or that of what it holds when it is a group at the hip
      const y = Math.abs(c.position.y) < 1e-4 && c.children.length ? c.children[0].position.y : c.position.y;
      const to = y > -LEG0.T ? (y * T) / LEG0.T : y > -(LEG0.T + LEG0.S) ? -T + ((y + LEG0.T) * S) / LEG0.S : y - ext;
      c.position.y += to - y;
    }
    for (const c of j.children) if (!c.userData.own) has = true;
    return has;
  }

  // A place put something on this limb (a prop in the hand, skates, a plaster): the joint stays straight
  limbHasProps(limb, j) {
    for (const c of limb.children) if (c !== j && !c.userData.own) return true;
    for (const c of j.children) if (!c.userData.own) return true;
    return false;
  }
}

export { hasSkirt };
