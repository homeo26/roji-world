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

// Free the vertex arrays of the merged static meshes under root once the GPU has them. Returns how many
// geometries will be freed.
export function releaseGeometry(root) {
  let n = 0;
  root.traverse((o) => {
    const g = o.geometry;
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !g?.userData.baked || g.userData.freed) return;
    if (!g.boundingBox) g.computeBoundingBox();
    if (!g.boundingSphere) g.computeBoundingSphere();
    for (const a of Object.values(g.attributes)) a.onUpload(freeArray);
    g.index?.onUpload(freeArray);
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
