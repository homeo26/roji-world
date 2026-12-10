import * as THREE from 'three';

// Keeps memory low enough for phones. iOS Safari closes a tab that uses too much memory (the page reloads,
// then "A problem repeatedly occurred") and refuses new 2D canvases past a total, and the island paints a
// few hundred canvas textures while it loads. Two parts:
// 1. On touch devices textures go to the GPU at most `maxSize` px on a side (three.js scales them down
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
    this.ref = new WeakRef(canvas);
  }
}

const SLOTS = ['map', 'alphaMap', 'emissiveMap', 'aoMap', 'lightMap', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'displacementMap', 'specularMap', 'gradientMap', 'matcap'];
let renderer = null;

export function installTextureMemory(r, { maxSize = 0 } = {}) {
  renderer = r;
  if (maxSize && r.capabilities.maxTextureSize > maxSize) {
    r.capabilities.maxTextureSize = maxSize;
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
    if (!(d instanceof Released)) return d;
    let c = d.ref.deref();
    if (!c) {
      c = document.createElement('canvas');
      c.width = d.width;
      c.height = d.height;
    }
    this.source.data = c;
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
    renderer.initTexture(t); // uploads only if it changed since the last upload
    t.source.data = new Released(c);
    n++;
  });
  return n;
}

function freeArray() {
  this.array = null;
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
export function releaseGeometry(root) {
  let n = 0;
  root.traverse((o) => {
    const g = o.geometry;
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !g?.userData.baked || g.userData.freed) return;
    if (!g.boundingBox) g.computeBoundingBox();
    if (!g.boundingSphere) g.computeBoundingSphere();
    // (warmAhead may have sent it already: then the copy in the page goes now)
    for (const a of Object.values(g.attributes)) early.has(a) ? freeArray.call(a) : a.onUpload(freeArray);
    if (g.index) early.has(g.index) ? freeArray.call(g.index) : g.index.onUpload(freeArray);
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
