import * as THREE from 'three';

// Keeps memory low enough for phones. iOS Safari closes a tab that uses too much memory (the page reloads,
// then "A problem repeatedly occurred") and refuses new 2D canvases past a total, and the island paints a
// few hundred canvas textures while it loads. Two parts:
// 1. On touch devices textures go to the GPU at most `maxSize` px on a side, lettering excepted (see asDrawn) (three.js scales them down
//    when it uploads them; shadows keep their size).
// 3. releaseGeometry: the merged static meshes of the town places keep their vertex arrays only until
//    they are on the GPU (their bounds are worked out first, so culling and Box3 still work). Not for
//    anything that is raycast (the weekend stops, the car, the ski hill).
// 2. Once a canvas texture is on the GPU its 2D canvas is let go: the texture keeps only a weak link to
//    it. Code that still draws into the canvas holds it, so it comes back when that texture is next
//    updated; a canvas nobody holds is freed. If code asks for a freed canvas (tex.image.getContext), it
//    gets a blank one of the same size to repaint.

class Released {
  constructor(canvas) {
    this.width = canvas.width;
    this.height = canvas.height;
    this.scale = shrunk.get(canvas) || null;
    this.ref = new WeakRef(canvas);
  }
}

// Phones: a canvas bigger than the texture cap is made the size the graphics chip keeps anyway, in place, the
// moment it is uploaded: its picture is copied down, and its context is given the same scale, so whoever
// still draws into it goes on in the coordinates it was made with (an atlas that gains a tile, the ground
// under new shade). A 2048 px atlas that its place keeps for good is 4 MB in the page instead of 16.
const shrunk = new WeakMap(); // canvas -> [sx, sy]
let cap = 0;
function shrink(c) {
  const k = cap / Math.max(c.width, c.height);
  const w = Math.max(1, Math.floor(c.width * k));
  const h = Math.max(1, Math.floor(c.height * k));
  const ctx = c.getContext('2d');
  if (!ctx) return;
  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  tmp.getContext('2d').drawImage(c, 0, 0, w, h);
  const s = [w / c.width, h / c.height];
  c.width = w; // clears it and resets its context
  c.height = h;
  ctx.drawImage(tmp, 0, 0);
  ctx.scale(s[0], s[1]);
  tmp.width = tmp.height = 0;
  shrunk.set(c, s);
}

// Lettering on a phone. The cap is on a texture's longer side, so a long thin banner lost most of its
// height with it (the horse race's 1465 x 120 banner went up as 512 x 42: letters 15 texels tall, shown 26
// CSS px tall). A canvas that has had words drawn on it, is at least six times as long as it is high (a
// banner, a strip of keys) and holds no more pixels than a capped square (cap x cap) goes to the graphics
// chip as it was drawn. Each costs at most what one capped square does (1.3 MB with its smaller copies at a
// cap of 512); measured, 1.4 MB more in the town and under 2 MB more in a minigame. Squarer signs stay
// capped: keeping all of them as drawn cost 8.5 MB in the town for letters too small on screen to gain.
const lettered = new WeakSet(); // canvases with words on them
let lettering = false; // the image three.js just read is one of those
function watchLettering() {
  const P = globalThis.CanvasRenderingContext2D?.prototype;
  if (!P || P.fillText.lettered) return;
  const fillText = P.fillText;
  const noted = function (text, x, y, max) {
    lettered.add(this.canvas);
    return max === undefined ? fillText.call(this, text, x, y) : fillText.call(this, text, x, y, max);
  };
  noted.lettered = true;
  P.fillText = noted;
}
function asDrawn(c) {
  if (!cap || !(c instanceof HTMLCanvasElement)) return false;
  const long = Math.max(c.width, c.height);
  return long > cap && long >= 6 * Math.min(c.width, c.height) && c.width * c.height <= cap * cap && lettered.has(c);
}

const SLOTS = ['map', 'alphaMap', 'emissiveMap', 'aoMap', 'lightMap', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'displacementMap', 'specularMap', 'gradientMap', 'matcap'];
let renderer = null;

export function installTextureMemory(r, { maxSize = 0, slim: slimOn = false, pack: packOn = slimOn } = {}) {
  renderer = r;
  slim = slimOn;
  packed = packOn;
  share = !new URLSearchParams(location.search).has('noshare');
  if (slim) {
    // every vertex array that reaches the graphics chip is noted, so slimGeometry leaves it as it is
    const note = function () {
      onGpu.add(this);
    };
    THREE.BufferAttribute.prototype.onUploadCallback = note;
    THREE.InterleavedBuffer.prototype.onUploadCallback = note;
  }
  if (maxSize && r.capabilities.maxTextureSize > maxSize) {
    // Lettering is the exception (asDrawn): three.js reads a texture's image and then this limit when it
    // uploads, so the image getter below notes a lettered canvas and the limit answers for that one read
    const real = r.capabilities.maxTextureSize;
    Object.defineProperty(r.capabilities, 'maxTextureSize', {
      configurable: true,
      get() {
        const keep = lettering;
        lettering = false;
        return keep ? Math.min(real, maxSize * 4) : maxSize;
      },
    });
    cap = maxSize;
    watchLettering();
    // three.js notes every texture it scales down; that is the plan here, so those notes stay quiet
    const prev = THREE.getConsoleFunction();
    THREE.setConsoleFunction((type, msg, ...rest) => {
      if (type === 'warn' && typeof msg === 'string' && msg.includes('Texture has been resized')) return;
      if (prev) prev(type, msg, ...rest);
      else console[type](msg, ...rest);
    });
  }
  if (Object.getOwnPropertyDescriptor(THREE.Texture.prototype, 'image')?.get?.released) return;
  const get = function () {
    const d = this.source.data;
    if (!(d instanceof Released)) {
      lettering = asDrawn(d);
      return d;
    }
    let c = d.ref.deref();
    if (!c) {
      c = document.createElement('canvas');
      c.width = d.width;
      c.height = d.height;
      if (d.scale) {
        c.getContext('2d')?.scale(d.scale[0], d.scale[1]);
        shrunk.set(c, d.scale);
      }
    }
    this.source.data = c;
    lettering = asDrawn(c);
    return c;
  };
  get.released = true;
  Object.defineProperty(THREE.Texture.prototype, 'image', {
    configurable: true,
    get,
    set(v) {
      this.source.data = v;
    },
  });
}

function eachTexture(root, fn) {
  const seen = new Set();
  const visit = (t) => {
    if (t && t.isTexture && !seen.has(t)) {
      seen.add(t);
      fn(t);
    }
  };
  root.traverse((o) => {
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : null;
    if (!ms) return;
    for (const m of ms) {
      for (const k of SLOTS) visit(m[k]);
      if (m.uniforms) for (const u of Object.values(m.uniforms)) visit(u?.value);
    }
  });
}

// Upload the canvas textures under root (at the capped size) and let their canvases go.
// Returns how many canvases were let go.
export function releaseCanvases(root) {
  if (!renderer || !root) return 0;
  let n = 0;
  eachTexture(root, (t) => {
    const c = t.source?.data;
    if (!(c instanceof HTMLCanvasElement) || t.userData.keepCanvas || t.isVideoTexture || t.isRenderTargetTexture) return;
    if (!c.width || !c.height) return;
    if (cap && (c.width > cap || c.height > cap) && !shrunk.has(c) && !asDrawn(c)) shrink(c);
    renderer.initTexture(t); // uploads only if it changed since the last upload
    t.source.data = new Released(c);
    stat.canvases++;
    n++;
  });
  return n;
}

// What this file saved, for the record a crash leaves behind (see memoryNote)
const stat = { canvases: 0, slimmed: 0, slimKB: 0, freed: 0, freedKB: 0 };
export const memoryNote = () => `canvases let go ${stat.canvases} meshes repacked ${stat.slimmed} (-${Math.round(stat.slimKB / 1024)} MB) arrays freed ${stat.freed} (-${Math.round(stat.freedKB / 1024)} MB)`;
function freeArray() {
  onGpu.add(this);
  if (this.array) {
    stat.freed++;
    stat.freedKB += this.array.byteLength / 1024;
  }
  this.array = null;
}
// The same for geometry that was not made by bakeStatic: an empty array instead of none, so code that still
// reads it gets nothing instead of an error
function emptyArray() {
  onGpu.add(this);
  if (!this.array) return;
  stat.freed++;
  stat.freedKB += this.array.byteLength / 1024;
  this.array = new this.array.constructor(0);
}

// 4. Every device (slim): what changes no pixel. Corners that are identical stored once (shareVertices),
//    no texture coordinates where no material of the mesh has a texture, bone numbers as bytes, and (see
//    releaseGeometry) the page's own copy of the vertex data let go once the graphics chip has it. A laptop
//    held 195 MB of vertex buffers and as much again in the page before this.
//    Phones (slim and pack): vertex data in about half the bytes, on the graphics chip and in the page. The town is
//    merged meshes of plain triangles with a normal and a colour per corner, 36 bytes each as three.js makes
//    them: 195 MB of vertex buffers at the start, and as much again in the page. slimGeometry repacks a big
//    mesh before it is first drawn: normals as signed bytes, colours as bytes, bone numbers as bytes and bone
//    weights as 16-bit numbers (three.js and the shaders read all of these as they are), and no texture
//    coordinates where no material of the mesh has a texture, and corners that are identical stored once
//    (shareVertices). Positions are untouched, so collisions, bounds
//    and taps are the same. A normal moves by less than half a degree and a colour by less than 1/255.
//    Geometry already on the chip, small shapes shared around the game, anything with a custom shader or
//    morph targets, and geometry marked userData.keepArrays are left alone.
let slim = false;
let packed = false; // phones: normals, colours and bone weights in fewer bytes as well (a normal moves by under half a degree)
let share = true; // ?noshare: repack without sharing vertices (to compare)
const onGpu = new WeakSet();
const slimSeen = new WeakSet();
const SLIM_MIN = 600; // vertices
const plainHook = THREE.Material.prototype.onBeforeCompile;
function pack(a, Type, scale, lo) {
  const src = a.array;
  const out = new Type(src.length);
  for (let i = 0; i < src.length; i++) {
    const v = src[i];
    out[i] = Math.round((v < lo ? lo : v > 1 ? 1 : v) * scale);
  }
  const b = new THREE.BufferAttribute(out, a.itemSize, true);
  b.name = a.name;
  return b;
}
function within(arr, lo, hi) {
  for (let i = 0; i < arr.length; i++) if (!(arr[i] >= lo && arr[i] <= hi)) return false;
  return true;
}
// The merged meshes are three corners per triangle, each stored on its own; corners that are the same in
// every byte (place, normal, colour, the lot) become one vertex and the triangles point at it. The picture
// is the same by construction: every corner still gets exactly the data it had. Skipped when fewer than a
// fifth of the corners are shared (the list of pointers would cost what it saves).
function shareVertices(g) {
  const names = Object.keys(g.attributes);
  const n = g.attributes.position.count;
  const views = [];
  const strides = [];
  for (const k of names) {
    const a = g.attributes[k];
    views.push(new Uint8Array(a.array.buffer, a.array.byteOffset, a.array.byteLength));
    strides.push(a.array.BYTES_PER_ELEMENT * a.itemSize);
  }
  let size = 1;
  while (size < n * 2) size <<= 1;
  const table = new Int32Array(size).fill(-1);
  const remap = new Uint32Array(n);
  const first = new Uint32Array(n); // new vertex -> the corner it was first seen at
  let unique = 0;
  for (let i = 0; i < n; i++) {
    let h = 2166136261;
    for (let v = 0; v < views.length; v++) {
      const u = views[v];
      for (let b = i * strides[v], e = b + strides[v]; b < e; b++) h = Math.imul(h ^ u[b], 16777619);
    }
    let slot = (h >>> 0) & (size - 1);
    for (;;) {
      const j = table[slot];
      if (j < 0) {
        table[slot] = unique;
        first[unique] = i;
        remap[i] = unique++;
        break;
      }
      const o = first[j];
      let same = true;
      for (let v = 0; same && v < views.length; v++) {
        const u = views[v];
        const st = strides[v];
        for (let b = 0; b < st; b++) {
          if (u[i * st + b] !== u[o * st + b]) {
            same = false;
            break;
          }
        }
      }
      if (same) {
        remap[i] = j;
        break;
      }
      slot = (slot + 1) & (size - 1);
    }
  }
  if (unique > n * 0.8) return false;
  for (const k of names) {
    const a = g.attributes[k];
    const per = a.itemSize;
    const out = new a.array.constructor(unique * per);
    for (let u = 0; u < unique; u++) for (let c = 0, o = first[u] * per; c < per; c++) out[u * per + c] = a.array[o + c];
    const b = new THREE.BufferAttribute(out, per, a.normalized);
    b.name = a.name;
    g.setAttribute(k, b);
  }
  g.setIndex(new THREE.BufferAttribute(unique > 65535 ? remap : Uint16Array.from(remap), 1));
  return true;
}

export function slimGeometry(root) {
  if (!slim || !root) return 0;
  const uses = new Map();
  root.traverse((o) => {
    const g = o.geometry;
    if (!o.isMesh || o.isBatchedMesh || !g || slimSeen.has(g)) return;
    let l = uses.get(g);
    if (!l) uses.set(g, (l = []));
    l.push(o);
  });
  let n = 0;
  for (const [g, meshes] of uses) {
    slimSeen.add(g);
    const A = g.attributes;
    const p = A.position;
    const size = () => Object.values(g.attributes).reduce((b, a) => b + (a.array?.byteLength || 0), 0);
    if (!p || p.count < SLIM_MIN || g.userData.keepArrays || Object.keys(g.morphAttributes).length) continue;
    const list = Object.values(A);
    if (list.some((a) => !a.isBufferAttribute || !a.array || onGpu.has(a) || a.usage !== THREE.StaticDrawUsage)) continue;
    const mats = meshes.flatMap((o) => (Array.isArray(o.material) ? o.material : [o.material]));
    if (mats.some((m) => !m || m.isShaderMaterial)) continue;
    // a material whose shader the game patches (onBeforeCompile) may read the texture coordinates itself
    const patched = mats.some((m) => m.onBeforeCompile !== plainHook);
    const before = size();
    const f32 = (a, size) => a && a.array instanceof Float32Array && !a.normalized && (!size || a.itemSize === size);
    if (packed && f32(A.normal, 3)) g.setAttribute('normal', pack(A.normal, Int8Array, 127, -1));
    if (packed && f32(A.color) && within(A.color.array, 0, 1)) g.setAttribute('color', pack(A.color, Uint8Array, 255, 0));
    if (A.uv && !A.uv1 && !patched && mats.every((m) => !SLOTS.some((k) => m[k]))) g.deleteAttribute('uv');
    const si = A.skinIndex;
    if (si && si.array instanceof Uint16Array && within(si.array, 0, 255)) g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint8Array.from(si.array), si.itemSize));
    if (packed && f32(A.skinWeight, 4) && within(A.skinWeight.array, 0, 1)) g.setAttribute('skinWeight', pack(A.skinWeight, Uint16Array, 65535, 0));
    if (!g.index && share) shareVertices(g);
    stat.slimmed++;
    stat.slimKB += (before - size() - (g.index?.array.byteLength || 0)) / 1024;
    n++;
  }
  return n;
}

// One shader per material on instanced meshes instead of two. three.js builds a second variant of a material's
// shader for an instanced mesh that has a colour per instance, and the town used both kinds with the same
// materials: nine shaders at the start that differed in nothing else, each compiled while loading (and again
// by any game or room that mixed the two). Every instanced mesh now answers with colours when asked: the same
// all-white list three.js itself makes at the first setColorAt, made on first use. White times a colour is
// that colour, so nothing is drawn differently; a mesh the game colours keeps its own list as before.
const IC = Symbol('instanceColor');
Object.defineProperty(THREE.InstancedMesh.prototype, 'instanceColor', {
  configurable: true,
  get() {
    if (this[IC] == null && this.instanceMatrix) this[IC] = new THREE.InstancedBufferAttribute(new Float32Array(this.instanceMatrix.count * 3).fill(1), 3);
    return this[IC] ?? null;
  },
  set(v) {
    this[IC] = v;
  },
});
// Vertex arrays warmAhead already sent to the GPU, before releaseGeometry was asked to free them
const early = new WeakSet();
function noteUpload() {
  early.add(this);
}

// Free the vertex arrays of the merged static meshes under root once the GPU has them. Returns how many
// geometries will be freed.
// all: also the big meshes that other code merged (not marked baked) and the animals' and people's skinned
// meshes, for a root nothing taps on or measures later (phones, the town's places)
export function releaseGeometry(root, { all = false } = {}) {
  let n = 0;
  slimGeometry(root);
  root.traverse((o) => {
    const g = o.geometry;
    if (!o.isMesh || o.isInstancedMesh || !g || g.userData.freed || g.userData.keepArrays) return;
    const baked = !!g.userData.baked && !o.isSkinnedMesh;
    if (!baked && !(all && g.type === 'BufferGeometry' && g.attributes.position?.count >= SLIM_MIN && g.attributes.position.array)) return;
    const list = [...Object.values(g.attributes), g.index].filter(Boolean);
    if (!baked && list.some((a) => !a.isBufferAttribute || a.usage !== THREE.StaticDrawUsage)) return;
    if (!g.boundingBox) g.computeBoundingBox();
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (o.isSkinnedMesh) {
      // three.js works these out from the arrays the first time the mesh is culled: do it while they are here
      if (!o.boundingSphere) o.computeBoundingSphere();
      if (!o.boundingBox) o.computeBoundingBox();
    }
    // (a warm-up may have sent it already: then the copy in the page goes now)
    const free = baked ? freeArray : emptyArray;
    for (const a of list) early.has(a) || onGpu.has(a) ? free.call(a) : a.onUpload(free);
    g.userData.freed = true;
    n++;
  });
  return n;
}


// Warm-up: a place far from the start is only sent to the GPU (its meshes uploaded, its textures made)
// the first time it comes into view, which stalls that frame while you drive or walk into it. warmPlace
// draws a few town objects at a time (places, stops, trees...) into a single pixel of the screen with the real lights, shadows and shaders, so that
// work happens one place at a time on the start screen instead (the next frame paints over the pixel).
// Returns false when nothing was left to warm. shadows: false skips the shadow pass and keeps its own list,
// so a later warm-up with shadows still visits every object (once the meshes are uploaded it costs little).
const scissor = new THREE.Vector4();
const viewport = new THREE.Vector4();
const warmed = new WeakSet();
const uploaded = new WeakSet();
const isLight = (o) => o.isLight || o.isCamera || o.type === 'Object3D' && !o.children.length;
// The pieces warmPlace draws at a time: each top-level object, or the parts of a big group (the town's merged
// buildings and props come as one group of many parts)
function warmUnits(scene) {
  const units = [];
  for (const o of scene.children) {
    if (isLight(o)) continue;
    if (!o.isMesh && o.children.length > 8) units.push(...o.children);
    else units.push(o);
  }
  return units;
}
// How many pieces a full warm-up draws (for a progress bar)
export const warmTotal = (scene) => warmUnits(scene).length;
export function warmPlace(scene, camera, { shadows = true, max = 24 } = {}) {
  if (!renderer) return false;
  const done = shadows ? warmed : uploaded;
  const units = warmUnits(scene);
  const batch = new Set();
  for (const o of units) {
    if (batch.size >= max) break;
    if (!done.has(o)) batch.add(o);
  }
  if (!batch.size) return false;
  for (const o of batch) done.add(o);
  drawUnits(scene, camera, units, batch, shadows);
  return true;
}

// How many pieces are already on the GPU (for a progress bar that starts where warmAhead left off)
export const warmDone = (scene) => warmUnits(scene).reduce((n, o) => n + (uploaded.has(o) ? 1 : 0), 0);

// Warm-up while the town is still being built. Loading used to build the whole town first and only then
// send it to the GPU: the GPU had nothing to do for the first third of loading, and the page did nothing
// but wait for it during the rest. warmAhead takes the finished pieces under roots (places, which do not
// change once built) as soon as they exist. Their shaders are all made first and waited for together, and
// only then are the pieces drawn, once, into one pixel, without waiting for the result: so the GPU compiles
// and uploads a place while the page builds the next one. (Drawn the usual way, each new shader waits for
// every draw before it, and nothing overlaps.) Same shaders, same uploads, same order; only earlier.
// draw: false starts the shaders and nothing else, for browsers that compile them in the background.
// Returns how many pieces it took. The warm-up before Ready skips the ones drawn here.
// A place is only handed over once the GPU has finished the one before (a fence tells, without waiting): on a
// slow GPU the page would otherwise stand and wait for it at every place, where it could be building. What is
// skipped here goes with a later call, or with the warm-up before Ready as it always did.
const ahead = new WeakSet();
let fence = null;
function gpuBusy(gl) {
  if (!fence || !gl.clientWaitSync) return false;
  if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return true;
  gl.deleteSync(fence);
  fence = null;
  return false;
}
export function warmAhead(scene, camera, roots, { draw = true } = {}) {
  if (!renderer) return 0;
  const gl = renderer.getContext();
  if (draw && gpuBusy(gl)) return 0;
  const done = draw ? uploaded : ahead;
  const units = warmUnits(scene);
  const batch = new Set();
  for (const o of units) if (!done.has(o) && (roots.includes(o) || roots.includes(o.parent))) batch.add(o);
  if (!batch.size) return 0;
  for (const o of batch) done.add(o);
  for (const o of batch) slimGeometry(o);
  // What a draw of these pieces draws: a piece is shown for its draw, the parts inside keep their own switch
  const drawn = [];
  const visit = (o) => {
    if (o.material && (o.isMesh || o.isPoints || o.isLine || o.isSprite)) drawn.push(o);
    for (const c of o.children) if (c.visible) visit(c);
  };
  for (const o of batch) visit(o);
  // compile() only walks what it is given: hand it the list (the town's lights come from the scene itself)
  renderer.compile({ traverseVisible() {}, traverse: (f) => drawn.forEach(f) }, camera, scene);
  if (!draw) {
    gl.flush(); // start now, not when the page next pauses
    return batch.size;
  }
  for (const p of renderer.info.programs) {
    p.getUniforms(); // waits for this shader; kept by three.js, so the draw below does not wait again
    p.getAttributes();
  }
  for (const o of drawn) {
    const g = o.geometry;
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !g?.userData.baked || g.userData.freed) continue;
    for (const a of Object.values(g.attributes)) a.onUpload(noteUpload);
    g.index?.onUpload(noteUpload);
  }
  drawUnits(scene, camera, units, batch, false);
  if (gl.fenceSync) fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  return batch.size;
}

// Warm a room before anyone goes in, as if they were inside: drawn from a camera in the room, with the room's
// own lights on (a light changes every shader it falls on) and the kids drawn with it; everything else stays as
// it is, so what a visit also draws (things that are never culled) gets ready too. room: the room's group
// (hidden); camera: a camera looking into the room; extra: the kids' roots. Call until it returns false.
const roomsDone = new WeakMap();
export function warmRoom(scene, camera, room, extra = [], { max = 8 } = {}) {
  if (!renderer) return false;
  if (!roomsDone.has(room)) roomsDone.set(room, new WeakSet());
  const done = roomsDone.get(room);
  const units = warmUnits(scene);
  const inRoom = (o) => {
    for (let p = o; p; p = p.parent) if (p === room) return true;
    return false;
  };
  const batch = new Set();
  for (const o of units) {
    if (batch.size >= max) break;
    if (!done.has(o) && (extra.includes(o) || inRoom(o))) batch.add(o);
  }
  if (!batch.size) return false;
  for (const o of batch) done.add(o);
  const lit = [];
  room.traverse((o) => {
    if (o.isLight && !o.visible) {
      o.visible = true;
      lit.push(o);
    }
  });
  const shown = room.visible;
  room.visible = true;
  try {
    drawUnits(scene, camera, units, batch, true, false);
  } finally {
    room.visible = shown;
    for (const o of lit) o.visible = false;
  }
  return true;
}

// One warm draw into one pixel: the units in batch are shown (with the group they sit in) with culling off;
// the other units are hidden for it, or left as they are (alone: false)
function drawUnits(scene, camera, units, batch, shadows, alone = true) {
  for (const o of batch) slimGeometry(o);
  const vis = units.map((o) => o.visible);
  const culled = [];
  units.forEach((o) => (o.visible = batch.has(o) || (!alone && o.visible)));
  // A part of a hidden place still gets drawn: show its group for this one draw
  const shown = [];
  for (const o of batch) {
    if (o.parent && !o.parent.isScene && !o.parent.visible) {
      o.parent.visible = true;
      shown.push(o.parent);
    }
    o.traverse((c) => {
      if (c.frustumCulled) {
        c.frustumCulled = false;
        culled.push(c);
      }
    });
  }
  const clear = renderer.autoClear;
  const shadowAuto = renderer.shadowMap.autoUpdate;
  // Skip the shadow pass only once the shadow maps exist: until then the shaders would sample a missing map
  const noMaps = scene.children.some((o) => o.isLight && o.castShadow && !o.shadow?.map);
  if (!shadows && !noMaps) renderer.shadowMap.autoUpdate = false;
  const test = renderer.getScissorTest();
  renderer.getScissor(scissor);
  renderer.getViewport(viewport);
  renderer.autoClear = false;
  try {
    renderer.setScissorTest(true);
    renderer.setScissor(0, 0, 1, 1);
    renderer.render(scene, camera);
  } finally {
    renderer.setScissor(scissor);
    renderer.setScissorTest(test);
    renderer.setViewport(viewport);
    renderer.autoClear = clear;
    renderer.shadowMap.autoUpdate = shadowAuto;
    for (const o of culled) o.frustumCulled = true;
    units.forEach((o, i) => (o.visible = vis[i]));
    for (const g of shown) g.visible = false;
  }
}
