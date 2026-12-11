// Draw calls for free. A chapter is dressed with thousands of small meshes (a blade of grass, a petal, a
// flagstone), and each one is a draw call, twice with shadows. After a chapter is built, everything in it
// that stands still is merged: one mesh per material per stretch of the level.
//
// A chapter author does nothing for this. What counts as standing still is decided here:
//   - the level's pieces, flags' rings, things to find and exit pads are never merged (the engine moves them)
//   - anything marked with L.live(obj), or with obj.userData.live = true, is never merged
//   - everything else is merged, and then watched: the day a level moves, turns, scales, hides or shows
//     something that was merged (or a group it sits in), that thing is taken back out and is an ordinary
//     live object from then on. Nothing is lost; it costs one rebuild of the batches it was in.
// So a snail that crawls or a paw that swipes just works, a frame late at worst, and L.live() is only the
// polite way to say so up front.

import * as THREE from 'three';

const M = new THREE.Matrix4();
const INV = new THREE.Matrix4();
const N3 = new THREE.Matrix3();
const V = new THREE.Vector3();
const BAND = 14; // metres of level per stretch: a merged mesh is culled as one thing, so it must not be the whole chapter // metres of level per stretch: a merged mesh is culled as one thing, so it must not be the whole chapter

const snap = (o) => [o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.scale.x, o.scale.y, o.scale.z, o.visible];
function moved(o, s) {
  const p = o.position;
  const q = o.quaternion;
  const c = o.scale;
  return p.x !== s[0] || p.y !== s[1] || p.z !== s[2] || q.x !== s[3] || q.y !== s[4] || q.z !== s[5] || q.w !== s[6] || c.x !== s[7] || c.y !== s[8] || c.z !== s[9] || o.visible !== s[10];
}

// Several meshes' geometry in one buffer. list: [{ mesh, world }], world being where each stands
export function bake(list) {
    let verts = 0;
    let idx = 0;
    let uvs = false;
    let cols = true;
    for (const s of list) {
      const g = s.mesh.geometry;
      const n = g.attributes.position.count;
      verts += n;
      idx += g.index ? g.index.count : n;
      if (g.attributes.uv) uvs = true;
      if (!g.attributes.color || g.attributes.color.itemSize !== 3) cols = false;
    }
    const pos = new Float32Array(verts * 3);
    const nor = new Float32Array(verts * 3);
    const uv = uvs ? new Float32Array(verts * 2) : null;
    const col = cols ? new Float32Array(verts * 3) : null;
    const index = verts > 65535 ? new Uint32Array(idx) : new Uint16Array(idx);
    let v0 = 0;
    let i0 = 0;
    for (const s of list) {
      const g = s.mesh.geometry;
      if (!g.attributes.normal) g.computeVertexNormals();
      const p = g.attributes.position;
      const nn = g.attributes.normal;
      const n = p.count;
      N3.getNormalMatrix(s.world);
      for (let i = 0; i < n; i++) {
        V.fromBufferAttribute(p, i).applyMatrix4(s.world);
        pos[(v0 + i) * 3] = V.x;
        pos[(v0 + i) * 3 + 1] = V.y;
        pos[(v0 + i) * 3 + 2] = V.z;
        V.fromBufferAttribute(nn, i).applyMatrix3(N3).normalize();
        nor[(v0 + i) * 3] = V.x;
        nor[(v0 + i) * 3 + 1] = V.y;
        nor[(v0 + i) * 3 + 2] = V.z;
      }
      if (uv && g.attributes.uv) for (let i = 0; i < n; i++) {
        uv[(v0 + i) * 2] = g.attributes.uv.getX(i);
        uv[(v0 + i) * 2 + 1] = g.attributes.uv.getY(i);
      }
      if (col) for (let i = 0; i < n; i++) {
        col[(v0 + i) * 3] = g.attributes.color.getX(i);
        col[(v0 + i) * 3 + 1] = g.attributes.color.getY(i);
        col[(v0 + i) * 3 + 2] = g.attributes.color.getZ(i);
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) index[i0 + i] = g.index.getX(i) + v0;
      else for (let i = 0; i < n; i++) index[i0 + i] = v0 + i;
      v0 += n;
      i0 += g.index ? g.index.count : n;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.computeBoundingSphere();
    return geo;
}

// Inside one object (a piece, a prop): the meshes under it that share a material become one mesh, in the
// object's own space, so the object can still be moved, turned and scaled as a whole. Call it once, when
// the object has been put together and before anything in it is moved separately.
export function fuse(obj) {
  obj.updateMatrixWorld(true);
  INV.copy(obj.matrixWorld).invert();
  const by = new Map();
  obj.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || o.children.length || o.userData.live) return;
    const key = `${o.material.uuid}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}`;
    if (!by.has(key)) by.set(key, []);
    by.get(key).push({ mesh: o, world: new THREE.Matrix4().multiplyMatrices(INV, o.matrixWorld) });
  });
  for (const list of by.values()) {
    if (list.length < 2) continue;
    const first = list[0].mesh;
    const m = new THREE.Mesh(bake(list), first.material);
    m.castShadow = first.castShadow;
    m.receiveShadow = first.receiveShadow;
    for (const s of list) {
      s.mesh.removeFromParent();
      s.mesh.geometry.dispose();
    }
    obj.add(m);
  }
  return obj;
}

export class Merger {
  constructor(group) {
    this.group = group;
    this.liveSet = new Set();
    this.sources = []; // { mesh, parent, key, root }
    this.batches = new Map(); // key -> { mesh, list: [source] }
    this.watch = []; // { node, snap, root }
    this.cursor = 0;
    this.frames = 0;
    this.sealed = false;
    this.stats = { merged: 0, batches: 0, freed: 0 };
  }

  live(obj) {
    if (obj) this.liveSet.add(obj);
    return obj;
  }

  isLive(o) {
    for (let n = o; n && n !== this.group; n = n.parent) if (this.liveSet.has(n) || n.userData.live) return true;
    return false;
  }

  // Merge everything that stands still. Called once, when the chapter has been built.
  seal() {
    if (this.sealed) return;
    this.sealed = true;
    const group = this.group;
    group.updateMatrixWorld(true);
    INV.copy(group.matrixWorld).invert();
    const byKey = new Map();
    group.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.geometry?.attributes?.position) return;
      if (o.renderOrder || Object.keys(o.geometry.morphAttributes || {}).length || this.isLive(o)) return;
      for (let n = o; n && n !== group; n = n.parent) if (!n.visible) return;
      if (o.matrixWorld.determinant() < 0) return; // mirrored: its faces would turn inside out
      V.setFromMatrixPosition(o.matrixWorld);
      const key = `${o.material.uuid}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}|${Math.floor(V.z / BAND)}`;
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push(o);
    });
    const seen = new Set();
    for (const [key, list] of byKey) {
      if (list.length < 2) continue;
      const srcs = list.map((mesh) => {
        let root = mesh;
        while (root.parent && root.parent !== group) root = root.parent;
        const s = { mesh, parent: mesh.parent, key, root, world: new THREE.Matrix4().multiplyMatrices(INV, mesh.matrixWorld) };
        // Watch the mesh and every group above it: moving any of them means it is not scenery
        for (let n = mesh; n && n !== group; n = n.parent) {
          if (seen.has(n)) continue;
          seen.add(n);
          this.watch.push({ node: n, snap: snap(n), root });
        }
        return s;
      });
      this.sources.push(...srcs);
      this.batches.set(key, { mesh: null, list: srcs });
      this.build(key);
      this.stats.merged += srcs.length;
    }
    // Out of the picture: a merged mesh is taken off the tree, unless something that was not merged hangs
    // under it, in which case it only moves to a layer no camera looks at
    const merged = new Set(this.sources.map((s) => s.mesh));
    for (const s of this.sources) {
      let clean = true;
      s.mesh.traverse((o) => {
        if (o !== s.mesh && (o.isMesh || o.isLine || o.isPoints || o.isSprite || o.isLight) && !merged.has(o)) clean = false;
      });
      s.off = clean;
      s.mask = s.mesh.layers.mask;
    }
    for (const s of this.sources) {
      if (s.off) s.parent.remove(s.mesh);
      else s.mesh.layers.set(31);
    }
    this.stats.batches = this.batches.size;
  }

  // One batch: every source's geometry, moved to where it stands, in one buffer
  build(key) {
    const b = this.batches.get(key);
    if (b.mesh) {
      b.mesh.removeFromParent();
      b.mesh.geometry.dispose();
      b.mesh = null;
    }
    const list = b.list;
    if (!list.length) return this.batches.delete(key);
    const geo = bake(list);
    const first = list[0].mesh;
    const m = new THREE.Mesh(geo, first.material);
    m.castShadow = first.castShadow;
    m.receiveShadow = first.receiveShadow;
    m.userData.live = true; // a batch is not scenery to merge again
    m.name = 'sbs-batch';
    this.group.add(m);
    b.mesh = m;
  }

  // Once a frame: did the level move something that was merged? All of them for the first frames (what
  // moves from the start is caught at once), then a few a frame, round and round.
  step() {
    const w = this.watch;
    if (!w.length) return;
    const n = this.frames++ < 30 ? w.length : Math.min(w.length, 60);
    let free = null;
    for (let i = 0; i < n; i++) {
      const e = w[this.cursor];
      this.cursor = (this.cursor + 1) % w.length;
      if (moved(e.node, e.snap)) (free ||= new Set()).add(e.root);
    }
    if (free) this.release(free);
  }

  // Take these roots back out of the batches: they are live objects again
  release(roots) {
    const dirty = new Set();
    this.sources = this.sources.filter((s) => {
      if (!roots.has(s.root)) return true;
      if (s.off) s.parent.add(s.mesh);
      else s.mesh.layers.mask = s.mask;
      dirty.add(s.key);
      this.stats.freed++;
      return false;
    });
    for (const key of dirty) {
      const b = this.batches.get(key);
      b.list = b.list.filter((s) => !roots.has(s.root));
      this.build(key);
    }
    this.watch = this.watch.filter((e) => !roots.has(e.root));
    this.cursor = 0;
    for (const r of roots) this.liveSet.add(r);
    this.stats.batches = this.batches.size;
  }

  dispose() {
    for (const b of this.batches.values()) b.mesh?.geometry.dispose();
    for (const s of this.sources) s.mesh.geometry.dispose();
    this.batches.clear();
    this.sources.length = 0;
    this.watch.length = 0;
  }
}
