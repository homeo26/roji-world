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
const BAND = 14; // metres of level per stretch: a merged mesh is culled as one thing, so it must not be the whole chapter
const C = new THREE.Color();

// Plain materials that differ in colour only can share one draw call: the colour goes into the vertices
// and one white copy of the material draws them all. `plain` is everything else that must be equal for
// two materials to look the same; null means this material is drawn as it is (a texture, glass, a shader).
const MAPS = ['map', 'alphaMap', 'aoMap', 'bumpMap', 'normalMap', 'displacementMap', 'emissiveMap', 'envMap', 'lightMap', 'metalnessMap', 'roughnessMap', 'specularMap', 'gradientMap', 'matcap'];
const PLAIN = { MeshStandardMaterial: 1, MeshLambertMaterial: 1, MeshPhongMaterial: 1, MeshBasicMaterial: 1 };
const PROTO = THREE.Material.prototype;
const OBJ = THREE.Object3D.prototype;
function plain(m) {
  if (!PLAIN[m.type] || m.transparent || m.opacity !== 1 || m.alphaTest || m.wireframe || !m.visible || !m.depthTest || !m.depthWrite || !m.colorWrite) return null;
  if (m.onBeforeCompile !== PROTO.onBeforeCompile || m.customProgramCacheKey !== PROTO.customProgramCacheKey || m.clippingPlanes || m.blending !== THREE.NormalBlending || m.polygonOffset || m.userData.keep) return null;
  for (const k of MAPS) if (m[k]) return null;
  return `${m.type}|${m.side}|${m.flatShading ? 1 : 0}|${m.fog ? 1 : 0}|${m.toneMapped ? 1 : 0}|${m.roughness ?? ''}|${m.metalness ?? ''}|${m.emissive ? m.emissive.getHex() : ''}|${m.emissiveIntensity ?? ''}|${m.shininess ?? ''}|${m.specular ? m.specular.getHex() : ''}|${m.envMapIntensity ?? ''}|${m.dithering ? 1 : 0}`;
}
// What a tinted material looked like when it was merged: a level that changes it later gets its meshes back
const msnap = (m) => [m.color.getHex(), m.emissive ? m.emissive.getHex() : 0, m.emissiveIntensity ?? 0, m.opacity, m.transparent, m.visible, m.roughness ?? 0, m.metalness ?? 0, m.version];
function mchanged(m, s) {
  return m.color.getHex() !== s[0] || (m.emissive ? m.emissive.getHex() : 0) !== s[1] || (m.emissiveIntensity ?? 0) !== s[2] || m.opacity !== s[3] || m.transparent !== s[4] || m.visible !== s[5] || (m.roughness ?? 0) !== s[6] || (m.metalness ?? 0) !== s[7] || m.version !== s[8];
}

// What a watched thing looked like when it was merged: where it stood, whether it showed, what it hung under,
// and for a mesh its shape and material too (a game that edits the vertices or swaps the material gets it back)
const snap = (o) => [o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w, o.scale.x, o.scale.y, o.scale.z, o.visible, o.parent, o.geometry || null, o.geometry?.attributes?.position?.version ?? 0, o.material || null, !!o.castShadow, !!o.receiveShadow];
function moved(o, s) {
  const p = o.position;
  const q = o.quaternion;
  const c = o.scale;
  if (p.x !== s[0] || p.y !== s[1] || p.z !== s[2] || q.x !== s[3] || q.y !== s[4] || q.z !== s[5] || q.w !== s[6] || c.x !== s[7] || c.y !== s[8] || c.z !== s[9] || o.visible !== s[10] || o.parent !== s[11]) return true;
  return (o.geometry || null) !== s[12] || (o.geometry?.attributes?.position?.version ?? 0) !== s[13] || (o.material || null) !== s[14] || !!o.castShadow !== s[15] || !!o.receiveShadow !== s[16];
}

// Several meshes' geometry in one buffer. list: [{ mesh, world }], world being where each stands.
// tint: each mesh's material colour is written into its vertices (times its own vertex colours, if its
// material uses them), 16 bits a channel, for one white material to draw the lot.
export function bake(list, tint = false) {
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
    if (tint) cols = false;
    const tcol = tint ? new Uint16Array(verts * 3) : null;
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
      if (tcol) {
        const m = s.mesh.material;
        const own = m.vertexColors && g.attributes.color ? g.attributes.color : null;
        C.copy(m.color);
        for (let i = 0; i < n; i++) {
          tcol[(v0 + i) * 3] = Math.round(Math.min(1, Math.max(0, C.r * (own ? own.getX(i) : 1))) * 65535);
          tcol[(v0 + i) * 3 + 1] = Math.round(Math.min(1, Math.max(0, C.g * (own ? own.getY(i) : 1))) * 65535);
          tcol[(v0 + i) * 3 + 2] = Math.round(Math.min(1, Math.max(0, C.b * (own ? own.getZ(i) : 1))) * 65535);
        }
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
    if (tcol) geo.setAttribute('color', new THREE.BufferAttribute(tcol, 3, true));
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
  // keep: for a scene somebody else wrote (a minigame's, engine/arena.js). Nothing merged leaves the tree
  // (it only moves to a layer no camera draws), so taking one out of the scene is seen like any other
  // change, and what could change without being seen is never merged: see-through things, things with
  // their own matrices or draw hooks, characters.
  constructor(group, { keep = false } = {}) {
    this.group = group;
    this.keep = keep;
    this.pre = null;
    this.liveSet = new Set();
    this.sources = []; // { mesh, parent, key, root }
    this.batches = new Map(); // key -> { mesh, list: [source] }
    this.watch = []; // { node, snap, root }
    this.tints = new Map(); // what a material must share -> the one white, vertex-coloured copy that draws them
    this.mats = []; // { mat, snap }: the materials whose colour went into the vertices
    this.mcursor = 0;
    this.cursor = 0;
    this.frames = 0;
    this.sealed = false;
    this.tint = !globalThis.__sbsNoTint; // __sbsNoTint: the draw-call test's "before"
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

  // Before seal(), some frames earlier: note where everything stands, so what moves from the start (or is
  // made in between) is never merged in the first place
  prepare() {
    this.pre = new Map();
    this.group.traverse((o) => {
      if (o !== this.group) this.pre.set(o, snap(o));
    });
  }

  // Merge everything that stands still. Called once, when the chapter has been built.
  seal() {
    if (this.sealed) return;
    this.sealed = true;
    const group = this.group;
    if (this.pre) {
      group.traverse((o) => {
        if (o === group) return;
        const was = this.pre.get(o);
        if (!was ? o.isMesh : moved(o, was)) this.liveSet.add(o);
      });
      this.pre = null;
    }
    group.updateMatrixWorld(true);
    INV.copy(group.matrixWorld).invert();
    const byKey = new Map();
    group.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.geometry?.attributes?.position) return;
      if (o.renderOrder || Object.keys(o.geometry.morphAttributes || {}).length || this.isLive(o)) return;
      // Vertex arrays that were let go after their upload (engine/texmem.js does that on phones) cannot be read
      const pa = o.geometry.attributes.position;
      if (!pa.array || pa.array.length < pa.count * 3 || o.geometry.userData.freed || (o.geometry.attributes.normal && !o.geometry.attributes.normal.array?.length)) return;
      for (let n = o; n && n !== group; n = n.parent) if (!n.visible) return;
      if (this.keep) {
        const m = o.material;
        if (m.transparent || !m.depthWrite || o.customDepthMaterial || o.onBeforeRender !== OBJ.onBeforeRender || o.onAfterRender !== OBJ.onAfterRender || o.geometry.attributes.position.usage !== THREE.StaticDrawUsage) return;
        for (let n = o; n && n !== group; n = n.parent) if (!n.matrixAutoUpdate || n.userData.kid) return;
      }
      if (o.matrixWorld.determinant() < 0) return; // mirrored: its faces would turn inside out
      // Where it is: the middle of its geometry, not its origin (a chapter's own merged strip of scenery
      // sits at the origin with its vertices 200 m away, and all of those used to land in one stretch)
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      V.copy(o.geometry.boundingSphere.center).applyMatrix4(o.matrixWorld);
      if (globalThis.__sbsOldBand) V.setFromMatrixPosition(o.matrixWorld); // the draw-call test's "before"
      const sig = this.tint ? plain(o.material) : null;
      const key = `${sig ? 'T' + sig : o.material.uuid}|${o.castShadow ? 1 : 0}${o.receiveShadow ? 1 : 0}|${Math.floor(V.z / BAND)}`;
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push(o);
    });
    // Light scenery (a stretch's worth of one look is under 1,500 triangles) is cheap to draw and dear to
    // walk: it goes into stretches three times as long, so a view has a third of those draw calls. What is
    // heavy stays in short stretches, where leaving one out saves real work.
    if (!globalThis.__sbsOldBand) {
      const wide = new Map();
      for (const [key, list] of byKey) {
        let tri = 0;
        for (const o of list) tri += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
        if (tri >= 1500) continue;
        const cut = key.lastIndexOf('|');
        const wk = `${key.slice(0, cut)}|w${Math.floor(Number(key.slice(cut + 1)) / 3)}`;
        if (!wide.has(wk)) wide.set(wk, []);
        wide.get(wk).push(...list);
        byKey.delete(key);
      }
      for (const [wk, list] of wide) byKey.set(wk, list);
    }
    const seen = new Set();
    const mseen = new Set();
    for (const [key, list] of byKey) {
      if (list.length < 2) continue;
      if (key[0] === 'T') for (const o of list) {
        if (mseen.has(o.material)) continue;
        mseen.add(o.material);
        this.mats.push({ mat: o.material, snap: msnap(o.material) });
      }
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
      s.off = clean && !this.keep;
      s.mask = s.mesh.layers.mask;
    }
    for (const s of this.sources) {
      if (s.off) s.parent.remove(s.mesh);
      else s.mesh.layers.set(31);
    }
    for (const e of this.watch) e.snap[11] = e.node.parent; // the ones just taken off the tree hang under nothing now
    // keep: these were drawn for some frames before they were merged, so the graphics chip holds each of
    // them as well as the batch. Its copies go (a mesh that is given back is uploaded again when it is drawn).
    if (this.keep) {
      const still = new Set();
      group.traverse((o) => o.geometry && o.layers.mask !== 0x80000000 && still.add(o.geometry));
      for (const s of this.sources) if (!still.has(s.mesh.geometry)) s.mesh.geometry.dispose();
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
    const first = list[0].mesh;
    let mat = first.material;
    const tint = key[0] === 'T';
    if (tint) {
      const tk = key.slice(1, key.lastIndexOf('|', key.lastIndexOf('|') - 1));
      mat = this.tints.get(tk);
      if (!mat) {
        mat = first.material.clone();
        mat.color.set('#ffffff');
        mat.vertexColors = true;
        mat.name = 'sbs-tint';
        this.tints.set(tk, mat);
      }
    }
    const geo = bake(list, tint);
    const m = new THREE.Mesh(geo, mat);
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
    const n = this.frames++ < 30 ? w.length : Math.min(w.length, Math.max(60, Math.ceil(w.length / 4))); // seen within four frames
    let free = null;
    for (let i = 0; i < n; i++) {
      const e = w[this.cursor];
      this.cursor = (this.cursor + 1) % w.length;
      if (moved(e.node, e.snap)) (free ||= new Set()).add(e.root);
    }
    // The same for the materials whose colour was baked in: a level that recolours one, lights it up or
    // fades it gets every mesh that wore it back, with the material itself
    const ms = this.mats;
    if (ms.length) {
      const k = this.frames < 31 ? ms.length : Math.min(ms.length, 24);
      for (let i = 0; i < k; i++) {
        const e = ms[this.mcursor];
        this.mcursor = (this.mcursor + 1) % ms.length;
        if (!mchanged(e.mat, e.snap)) continue;
        for (const s of this.sources) if (s.mesh.material === e.mat && s.key[0] === 'T') (free ||= new Set()).add(s.root);
        e.gone = true;
      }
      if (free && ms.some((e) => e.gone)) {
        this.mats = ms.filter((e) => !e.gone);
        this.mcursor = 0;
      }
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
    for (const m of this.tints.values()) m.dispose();
    this.tints.clear();
    this.mats.length = 0;
    this.batches.clear();
    this.sources.length = 0;
    this.watch.length = 0;
  }
}
