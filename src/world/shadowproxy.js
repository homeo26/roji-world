// One draw call for a place's static shadows.
//
// bakeStatic (src/util.js) leaves a place as one mesh per material, and every one of them that casts is drawn
// again in the shadow pass: 7 to 30 draw calls a place for a picture that has no materials in it. Here the
// casting ones hand their triangles (positions only) to one hidden mesh per place, the proxy, and stop
// casting themselves. The proxy is shown for the shadow pass alone:
//
//   three.js collects what the main pass draws, then draws the shadow map, then draws the main pass. The
//   switch (one triangle, never culled) is the first caster the shadow pass meets: just before it is drawn
//   it shows every proxy, and when the main pass draws it, it hides them again. The main pass's list was
//   made while they were hidden, so a proxy is never drawn to the screen.
//
// The shadow is the same picture: the same triangles, the same side, in the same map.
import * as THREE from 'three';

const proxies = [];
const MIN_EDGE = 0.045; // metres: one texel of a 2048 px shadow map over the 92 m shadow box
const MIN2 = MIN_EDGE * MIN_EDGE;
let dropped = 0;
let bytes = 0;
const proxyMat = { [THREE.FrontSide]: null, [THREE.BackSide]: null, [THREE.DoubleSide]: null };
const matFor = (side) => (proxyMat[side] ||= new THREE.MeshBasicMaterial({ colorWrite: false, side }));
// (module-level on purpose: a function made inside shadowProxy() would keep that call's big work arrays alive
// for as long as the proxy lives)
const noRaycast = () => {};
const edge2 = (arr, at, a, b) => (arr[at + a] - arr[at + b]) ** 2 + (arr[at + a + 1] - arr[at + b + 1]) ** 2 + (arr[at + a + 2] - arr[at + b + 2]) ** 2;
let shown = false;
const show = (on) => {
  if (shown === on) return;
  shown = on;
  for (let i = 0; i < proxies.length; i++) proxies[i].visible = on;
};

// Added to the scene once, before any place (src/world.js): children are drawn into the shadow map in order.
export function shadowSwitch() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); // (not "a part smaller than a fist": quality.js leaves it casting)
  g.userData.keepArrays = true;
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false }));
  m.name = 'shadow-switch';
  m.frustumCulled = false;
  m.castShadow = true;
  m.matrixAutoUpdate = false;
  m.onBeforeShadow = () => show(true);
  m.onBeforeRender = () => show(false);
  return m;
}

// Positions as 16-bit steps of the proxy's own box (under 1 mm in a 60 m place) with shared corners: a sixth
// of the bytes of the float triangles they came from. The page's copy goes once the graphics chip has it.
function letGo() {
  this.array = new this.array.constructor(0);
}
function pack(arr, len) {
  const box = new THREE.Box3();
  for (let i = 0; i < len; i += 3) box.expandByPoint(v.set(arr[i], arr[i + 1], arr[i + 2]));
  const centre = box.getCenter(new THREE.Vector3());
  const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5).max(v.set(1e-3, 1e-3, 1e-3));
  const n = len / 3;
  let size = 1;
  while (size < n * 2) size <<= 1;
  const table = new Int32Array(size).fill(-1);
  const pos = new Int16Array(n * 3);
  const index = new Uint32Array(n);
  let unique = 0;
  let used = 0;
  for (let i = 0; i < n; i++) {
    const x = Math.round(((arr[i * 3] - centre.x) / half.x) * 32767);
    const y = Math.round(((arr[i * 3 + 1] - centre.y) / half.y) * 32767);
    const z = Math.round(((arr[i * 3 + 2] - centre.z) / half.z) * 32767);
    let slot = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (size - 1);
    let j;
    for (;;) {
      j = table[slot];
      if (j < 0) {
        j = table[slot] = unique++;
        pos[j * 3] = x;
        pos[j * 3 + 1] = y;
        pos[j * 3 + 2] = z;
        break;
      }
      if (pos[j * 3] === x && pos[j * 3 + 1] === y && pos[j * 3 + 2] === z) break;
      slot = (slot + 1) & (size - 1);
    }
    index[used++] = j;
    // a triangle that the steps flattened to a line is left out
    if (i % 3 === 2) {
      const a = index[used - 3];
      const b = index[used - 2];
      if (a === b || b === j || a === j) used -= 3;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, unique * 3), 3, true));
  g.setIndex(new THREE.BufferAttribute(unique > 65535 ? index.slice(0, used) : Uint16Array.from(index.subarray(0, used)), 1));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.sqrt(3));
  g.userData.keepArrays = true; // (src/engine/texmem.js leaves it alone: it is packed and let go here)
  g.attributes.position.onUpload(letGo);
  g.index.onUpload(letGo);
  bytes += unique * 6 + used * (unique > 65535 ? 4 : 2);
  return { g, centre, half };
}

// Everything under `group` that is not in `dynamic` is static: bakeStatic merges it wherever it can. Its
// merged meshes are frozen (their matrices are never worked out again), and every static mesh that casts
// hands its triangles to the group's shadow proxy. Returns how many meshes stopped casting.
const rel = new THREE.Matrix4();
const inv = new THREE.Matrix4();
const v = new THREE.Vector3();
export function shadowProxy(group, dynamic = []) {
  const skip = new Set(dynamic);
  const buckets = new Map();
  group.updateMatrixWorld(true);
  inv.copy(group.matrixWorld).invert();
  // A place's own colour bake (colorBake(g, dynamic) in its kit) merges all that stands still into a few
  // meshes directly under the group, and the place lists them as dynamic only so that bakeStatic leaves them
  // alone. Those are static too, and the place says so: userData.still.
  const still = (o) => o.userData.still === true && o.isMesh && o.parent === group;
  const walk = (o) => {
    if ((skip.has(o) && !still(o)) || !o.visible) return;
    for (const c of o.children) walk(c);
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || o === group || o.userData.shadowProxy) return;
    const g = o.geometry;
    if ((g?.userData.baked || skip.has(o)) && o.parent === group) {
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    }
    const m = o.material;
    if (!o.castShadow || !g || Array.isArray(m) || m.transparent || !m.visible || o.customDepthMaterial || m.alphaTest > 0 || m.alphaMap || m.displacementMap) return;
    if (g.morphAttributes.position || !g.attributes.position?.array?.length || (g.index && !g.index.array?.length)) return;
    if (g.attributes.position.isInterleavedBufferAttribute) return;
    const side = m.shadowSide ?? m.side;
    if (!buckets.has(side)) buckets.set(side, []);
    buckets.get(side).push(o);
  };
  walk(group);
  let n = 0;
  for (const [side, list] of buckets) {
    if (list.length < 2) continue;
    let count = 0;
    for (const o of list) count += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
    const arr = new Float32Array(count * 3);
    let at = 0;
    for (const o of list) {
      const p = o.geometry.attributes.position;
      const ix = o.geometry.index;
      rel.multiplyMatrices(inv, o.matrixWorld);
      const k = ix ? ix.count : p.count;
      for (let i = 0; i + 2 < k; i += 3) {
        for (let c = 0; c < 3; c++) {
          v.fromBufferAttribute(p, ix ? ix.getX(i + c) : i + c).applyMatrix4(rel);
          arr[at + c * 3] = v.x;
          arr[at + c * 3 + 1] = v.y;
          arr[at + c * 3 + 2] = v.z;
        }
        // A triangle with no edge as long as MIN_EDGE (a bevel, the cap of a thin rod, a bead) is under one
        // texel of the shadow map and adds nothing to it: left out
        if (edge2(arr, at, 0, 3) >= MIN2 || edge2(arr, at, 3, 6) >= MIN2 || edge2(arr, at, 6, 0) >= MIN2) at += 9;
        else dropped++;
      }
      o.castShadow = false;
      n++;
    }
    const { g, centre, half } = pack(arr, at);
    const proxy = new THREE.Mesh(g, matFor(side));
    proxy.name = 'shadow-proxy';
    proxy.userData.shadowProxy = true;
    proxy.userData.sources = list; // (for tests: a source that moves must be in the place's `dynamic` list)
    proxy.castShadow = true;
    proxy.visible = shown;
    proxy.raycast = noRaycast;
    proxy.position.copy(centre);
    proxy.scale.copy(half);
    proxy.updateMatrix();
    proxy.matrixAutoUpdate = false;
    group.add(proxy);
    proxies.push(proxy);
  }
  return n;
}

// A mesh that is drawn into the shadow map only, in place of one that stops casting (the trees' canopies
// cast as an 80-triangle ball, drawn as a 180-triangle one): shown and hidden by the switch like a proxy.
export function shadowOnly(mesh) {
  mesh.userData.shadowProxy = true;
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.visible = shown;
  mesh.raycast = noRaycast;
  proxies.push(mesh);
  return mesh;
}

// A place that is taken down (an interior let go): its proxies leave the list.
export function dropShadowProxies(group) {
  for (let i = proxies.length - 1; i >= 0; i--) {
    let p = proxies[i];
    let inside = false;
    for (let a = p; a; a = a.parent) if (a === group) inside = true;
    if (inside) proxies.splice(i, 1);
  }
}

export const shadowProxies = proxies;
export const shadowProxyStats = () => ({ proxies: proxies.length, dropped, bytes });
