// The garden at thimble size: every model the prologue and chapter 1 of Side by Side are dressed with, and
// the few chapter-only pieces they need. Nothing here is a lone mesh: a `Dress` collects painted shapes and
// merges them into one geometry per 48 m of level, so a whole stretch of lawn is two draw calls (one for
// the picture, one for the shadow) however many blades stand in it.
//
// Shapes are the game's rounded toy shapes (squashed spheres, capsules, soft cones) with colour painted on
// the vertices, so one material covers all of it.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as util from '../../util.js';
import { waterGeo } from '../pieces.js';

const M4 = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler();
const P = new THREE.Vector3();
const S = new THREE.Vector3();
const CA = new THREE.Color();
const CB = new THREE.Color();
const CHUNK = globalThis.__sbsOldBand ? 48 : 16; // metres of dressing per mesh: small enough that the camera's far edge and the shadow's box leave most of them out (48 before; the switch is the draw-call test's "before")

// Any geometry, made mergeable (position, normal, uv, colour) and painted: one colour, or a gradient from
// its foot to its tip.
function paint(geo, color) {
  // Corners stay shared (it used to give every triangle three vertices of its own: three times the vertex
  // data and the vertex work for the same picture). A geometry without an index gets the plain one, so
  // everything put into one Dress merges.
  const g = globalThis.__sbsOldBand ? (geo.index ? geo.toNonIndexed() : geo) : geo.index ? geo.clone() : geo;
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  if (!g.index) {
    const idx = n > 65535 ? new Uint32Array(n) : new Uint16Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    g.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  const keepCol = color === null && g.attributes.color;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', ...(keepCol ? ['color'] : [])].includes(k)) g.deleteAttribute(k);
  if (keepCol) return g;
  const two = Array.isArray(color);
  CA.set(two ? color[0] : color);
  if (two) CB.set(color[1]);
  const col = new Float32Array(n * 3);
  let lo = 0;
  let span = 1;
  if (two) {
    g.computeBoundingBox();
    lo = g.boundingBox.min.y;
    span = Math.max(1e-4, g.boundingBox.max.y - lo);
  }
  const pos = g.attributes.position;
  for (let i = 0; i < n; i++) {
    const k = two ? (pos.getY(i) - lo) / span : 0;
    col[i * 3] = CA.r + (CB.r - CA.r) * k * (two ? 1 : 0);
    col[i * 3 + 1] = CA.g + (CB.g - CA.g) * k * (two ? 1 : 0);
    col[i * 3 + 2] = CA.b + (CB.b - CA.b) * k * (two ? 1 : 0);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

export class Dress {
  constructor(L) {
    this.L = L;
    this.buckets = new Map();
    if (L && !L.gardenPaint) {
      L.gardenPaint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
      keep(L, L.gardenPaint);
    }
    this.mat = L ? L.gardenPaint : null;
  }
  // p: [x, y, z]; r: [rx, ry, rz] or a yaw; s: a number or [sx, sy, sz]
  put(geo, color, p = [0, 0, 0], r = 0, s = 1) {
    const g = paint(geo, color);
    if (typeof r === 'number') E.set(0, r, 0);
    else E.set(r[0], r[1], r[2], 'YXZ');
    Q.setFromEuler(E);
    if (typeof s === 'number') S.set(s, s, s);
    else S.set(s[0], s[1], s[2]);
    g.applyMatrix4(M4.compose(P.set(p[0], p[1], p[2]), Q, S));
    const key = this.L ? Math.floor(-p[2] / CHUNK) : 0;
    if (!this.buckets.has(key)) this.buckets.set(key, []);
    this.buckets.get(key).push(g);
    return this;
  }
  // One geometry out of everything put so far (for a model that moves as one thing)
  merge() {
    const all = [];
    for (const list of this.buckets.values()) all.push(...list);
    this.buckets.clear();
    const g = mergeGeometries(all, false);
    for (const x of all) x.dispose();
    return g;
  }
  // Into the level: one mesh per stretch of 48 m
  flush() {
    for (const list of this.buckets.values()) {
      const g = mergeGeometries(list, false);
      for (const x of list) x.dispose();
      if (!g) continue;
      const m = new THREE.Mesh(g, this.mat);
      m.castShadow = m.receiveShadow = true;
      this.L.add(m);
      keep(this.L, g);
    }
    this.buckets.clear();
  }
}

// The level throws away whatever is on this list when it ends (Level.dispose calls .dispose() on each)
export function keep(L, ...things) {
  L.textures = L.textures || [];
  L.textures.push(...things);
  return things[0];
}

// ------------------------------------------------------------------ base shapes
const sph = (w = 12, h = 9) => new THREE.SphereGeometry(1, w, h);
const cyl = (a, b, h, n = 10) => new THREE.CylinderGeometry(a, b, h, n).translate(0, h / 2, 0);
const cap = (r, len, n = 10) => new THREE.CapsuleGeometry(r, len, 4, n);

// A blade of grass: a tapering ribbon that leans over at the tip
function bladeGeo(h, w, bend) {
  const g = new THREE.BoxGeometry(w, h, w * 0.24, 1, 4, 1).translate(0, h / 2, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = Math.max(0, p.getY(i) / h);
    const t = 1 - 0.92 * k ** 1.5;
    p.setXYZ(i, p.getX(i) * t, p.getY(i) - Math.abs(bend) * h * 0.22 * k * k, p.getZ(i) * t + bend * h * k * k);
  }
  g.computeVertexNormals();
  return g;
}

const GREENS = [
  ['#3f8f45', '#a8dc6c'],
  ['#4a9a4a', '#bfe57c'],
  ['#3a8a52', '#93d274'],
  ['#56a24a', '#cfe886'],
];

export function tuft(d, rnd, x, z, n = 5, tall = 5) {
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2;
    const h = tall * (0.55 + rnd() * 0.6);
    const rr = 0.25 + rnd() * 0.5;
    d.put(bladeGeo(h, 0.34 + rnd() * 0.22, 0.12 + rnd() * 0.3), GREENS[(rnd() * 4) | 0], [x + Math.cos(a) * rr, 0, z + Math.sin(a) * rr], a);
  }
}

export function clover(d, rnd, x, z, s = 1) {
  const yaw = rnd() * 6.3;
  const h = 0.25 + rnd() * 0.35;
  d.put(cyl(0.05, 0.06, h, 6), '#5aa552', [x, 0, z], 0, s);
  for (let i = 0; i < 3; i++) {
    const a = yaw + (i / 3) * Math.PI * 2;
    d.put(sph(10, 6), ['#58ad55', '#8fd06c'], [x + Math.cos(a) * 0.36 * s, h * s, z + Math.sin(a) * 0.36 * s], 0, [0.42 * s, 0.08 * s, 0.42 * s]);
  }
}

const STONES = ['#cfc6b8', '#bdb4a8', '#d9d0bf', '#b3aa9f', '#c8bba8'];
export function pebble(d, rnd, x, z, r = 0.6, h = 0.5, y = 0) {
  d.put(sph(12, 8), [STONES[(rnd() * 5) | 0], '#ece5d6'], [x, y + h * 0.42, z], rnd() * 6.3, [r, h * 0.6, r * (0.75 + rnd() * 0.4)]);
}

// A flower as tall as a tree: a stem, two leaves, a ring of petals round a button
export function flower(d, rnd, x, z, h = 6, petal = '#ffffff', heart = '#f6c648', n = 9) {
  const lean = (rnd() - 0.5) * 0.2;
  d.put(cyl(0.11, 0.17, h, 7), ['#4f9a46', '#79c35e'], [x, 0, z], [lean, 0, lean]);
  const top = [x + Math.sin(lean) * h, Math.cos(lean) * h, z + Math.sin(lean) * h];
  for (let i = 0; i < 2; i++) {
    const a = rnd() * 6.3;
    d.put(sph(8, 6), ['#4f9a46', '#8fd06c'], [x + Math.cos(a) * 0.7, h * (0.3 + i * 0.22), z + Math.sin(a) * 0.7], [0, -a, 0.5], [0.8, 0.1, 0.36]);
  }
  const tilt = 0.5 + rnd() * 0.4;
  const yaw = rnd() * 6.3;
  E.set(tilt, yaw, 0, 'YXZ');
  Q.setFromEuler(E);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    P.set(Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95).applyQuaternion(Q);
    d.put(sph(8, 5), petal, [top[0] + P.x, top[1] + P.y, top[2] + P.z], [tilt, yaw - a, 0], [0.62, 0.1, 0.3]);
  }
  d.put(sph(10, 7), [heart, '#ffe9a0'], top, [tilt, yaw, 0], [0.5, 0.26, 0.5]);
}

// A row of bricks with soft corners, running along x
export function bricks(d, rnd, x0, x1, z, y0, rows, deep = 1.4, bh = 0.8) {
  const bl = 2.2;
  for (let r = 0; r < rows; r++) {
    for (let x = x0 - (r % 2) * bl * 0.5; x < x1; x += bl) {
      const a = Math.max(x0, x);
      const b = Math.min(x1, x + bl);
      if (b - a < 0.3) continue;
      const c = ['#c9785a', '#d48a66', '#bd6c52', '#cf8060'][(rnd() * 4) | 0];
      d.put(new THREE.BoxGeometry(b - a - 0.07, bh - 0.07, deep), [c, '#e2a07c'], [(a + b) / 2, y0 + r * bh + bh / 2, z]);
    }
  }
  d.put(new THREE.BoxGeometry(x1 - x0, rows * bh - 0.1, deep - 0.16), '#e9dcc6', [(x0 + x1) / 2, y0 + (rows * bh) / 2, z]);
}

// A rope of anything along points: the hose, a root, a stalk
export function tube(d, pts, r, color, seg = 40, sides = 10) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  d.put(new THREE.TubeGeometry(curve, seg, r, sides, false), color, [0, 0, 0]);
  return curve;
}

export function plank(d, x, y, z, w, h, dp, color = '#b98a58', yaw = 0) {
  d.put(new THREE.BoxGeometry(w, h, dp), [color, '#d9b07a'], [x, y + h / 2, z], yaw);
}

export function carrot(d, rnd, x, z, s = 1) {
  d.put(sph(10, 7), ['#e8823a', '#f6a04e'], [x, 0.15 * s, z], 0, [0.6 * s, 0.5 * s, 0.6 * s]);
  for (let i = 0; i < 5; i++) {
    const a = rnd() * 6.3;
    d.put(bladeGeo((2.2 + rnd() * 1.6) * s, 0.5 * s, 0.25), ['#3f9a4c', '#86d070'], [x + Math.cos(a) * 0.15, 0.4 * s, z + Math.sin(a) * 0.15], a);
  }
}

export function lettuce(d, rnd, x, z, s = 1, y = 0) {
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.3 + rnd();
    const rr = i ? 0.75 * s : 0;
    d.put(sph(9, 6), ['#6dbb52', '#d3f08e'], [x + Math.cos(a) * rr, y + (i ? 0.5 : 0.8) * s, z + Math.sin(a) * rr], [0.5, -a, 0], [0.85 * s, 0.6 * s, 0.5 * s]);
  }
}

export function radish(d, rnd, x, z, s = 1) {
  d.put(sph(10, 8), ['#f7f0ea', '#e2557a'], [x, 0.3 * s, z], 0, [0.75 * s, 0.7 * s, 0.75 * s]);
  for (let i = 0; i < 3; i++) d.put(sph(8, 5), ['#4f9a46', '#93d274'], [x + (i - 1) * 0.5 * s, 1.5 * s, z + (rnd() - 0.5) * 0.4], [0, rnd() * 3, 0.9 * (i - 1)], [0.3 * s, 0.9 * s, 0.12 * s]);
}

// The snail, facing +x. About 2.4 long; the shell top is what the two can stand on.
export function snailGeo() {
  const d = new Dress(null);
  d.put(cap(0.42, 1.9, 10).rotateZ(Math.PI / 2), ['#e8c39a', '#f6dfc0'], [0.1, 0.36, 0], 0, [1, 0.8, 1]);
  d.put(sph(14, 10), ['#c9824f', '#f0b878'], [-0.25, 1.15, 0], 0, [1.0, 0.95, 0.62]);
  d.put(new THREE.TorusGeometry(0.62, 0.1, 6, 18), '#a8663a', [-0.25, 1.15, 0.6], 0, [1, 1, 0.5]);
  d.put(new THREE.TorusGeometry(0.3, 0.09, 6, 14), '#a8663a', [-0.2, 1.15, 0.63], 0, [1, 1, 0.5]);
  d.put(new THREE.TorusGeometry(0.62, 0.1, 6, 18), '#a8663a', [-0.25, 1.15, -0.6], 0, [1, 1, 0.5]);
  for (const s of [-1, 1]) {
    d.put(cyl(0.05, 0.07, 0.7, 6), '#e8c39a', [1.0, 0.6, s * 0.2], [0, 0, -0.35]);
    d.put(sph(8, 6), '#fffaf2', [1.25, 1.28, s * 0.2], 0, 0.15);
    d.put(sph(6, 5), '#3b2b3f', [1.36, 1.3, s * 0.2], 0, 0.07);
  }
  d.put(new THREE.TorusGeometry(0.16, 0.035, 5, 10, Math.PI), '#b8718f', [1.36, 0.42, 0], [0, Math.PI / 2, Math.PI], 1);
  return d.merge();
}

// A bottle cap with a leaf for a sail: the raft the fan blows across the stream
export function raftGeo() {
  const d = new Dress(null);
  d.put(cyl(1.25, 1.1, 0.34, 18), ['#d95b4a', '#f08a6e'], [0, -0.17, 0]);
  d.put(new THREE.TorusGeometry(1.2, 0.09, 6, 22).rotateX(Math.PI / 2), '#f6b9a4', [0, 0.17, 0]);
  d.put(cyl(0.05, 0.06, 2.3, 6), '#8a6239', [0, 0.1, -0.85]);
  d.put(sph(10, 8), ['#58ad55', '#b6e88c'], [0, 1.55, -0.85], [0, 0, 0.1], [0.95, 0.85, 0.1]);
  return d.merge();
}

// A leaf that floats: the boat the pinwheel pulls out over the dew
export function leafGeo(r = 1.1) {
  const d = new Dress(null);
  d.put(sph(14, 6), ['#4f9a46', '#9ad873'], [0, -0.05, 0], 0, [r, 0.16, r * 1.25]);
  d.put(cap(0.05, r * 1.9, 6).rotateX(Math.PI / 2), '#3f8f45', [0, 0.1, 0]);
  return d.merge();
}

// The dandelion seed the two ride: a saddle to stand on under a wide parasol of down
export function seedGeo() {
  const d = new Dress(null);
  d.put(sph(14, 8), ['#b98a58', '#e0bd8a'], [0, -0.2, 0], 0, [1.5, 0.3, 1.5]);
  d.put(cyl(0.05, 0.07, 3.6, 6), '#f2ead8', [0, 0, 0]);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    d.put(cyl(0.02, 0.035, 2.4, 4), '#fdfbf4', [0, 3.5, 0], [0, -a, -1.12]);
    d.put(sph(6, 5), '#ffffff', [Math.cos(a) * 2.15, 4.55, Math.sin(a) * 2.15], 0, 0.2);
  }
  d.put(sph(8, 6), '#fdfbf4', [0, 3.6, 0], 0, 0.22);
  return d.merge();
}

// The dandelion clock itself, tall as a tower, with a hole in its head where the big seed came out
export function dandelion(d, x, z, h = 7) {
  d.put(cyl(0.2, 0.3, h, 8), ['#6aa84f', '#b6d98a'], [x, 0, z]);
  d.put(sph(10, 8), '#e9e2cf', [x, h, z], 0, 0.5);
  for (let i = 0; i < 44; i++) {
    const a = i * 2.39996;
    const yy = 1 - (i / 43) * 1.7;
    const rr = Math.sqrt(Math.max(0, 1 - yy * yy));
    const dir = [Math.cos(a) * rr, yy, Math.sin(a) * rr];
    d.put(cyl(0.02, 0.03, 1.5, 4), '#fdfbf4', [x + dir[0] * 0.4, h + dir[1] * 0.4, z + dir[2] * 0.4], [Math.acos(Math.max(-1, Math.min(1, yy))), Math.atan2(dir[0], dir[2]), 0]);
    d.put(sph(6, 4), '#ffffff', [x + dir[0] * 1.95, h + dir[1] * 1.95, z + dir[2] * 1.95], 0, [0.26, 0.1, 0.26]);
  }
}

// The fountain. `r` is the basin's outer radius; at thimble size it is a lake inside a cliff.
export function fountain(d, x, z, r, wall, y0 = 0) {
  const rim = new THREE.LatheGeometry(
    [
      [r * 0.9, 0],
      [r, 0],
      [r * 1.02, wall * 0.75],
      [r * 1.06, wall * 0.86],
      [r * 1.06, wall],
      [r * 0.93, wall],
      [r * 0.9, wall * 0.8],
    ].map((p) => new THREE.Vector2(p[0], p[1])),
    40,
  );
  d.put(rim, ['#b9b0a2', '#e8e0d0'], [x, y0, z]);
  const col = new THREE.LatheGeometry(
    [
      [r * 0.16, 0],
      [r * 0.12, wall * 0.9],
      [r * 0.09, wall * 2.1],
      [r * 0.3, wall * 2.5],
      [r * 0.36, wall * 2.7],
      [r * 0.05, wall * 2.7],
      [r * 0.04, wall * 3.3],
      [r * 0.09, wall * 3.45],
      [0.001, wall * 3.5],
    ].map((p) => new THREE.Vector2(p[0], p[1])),
    24,
  );
  d.put(col, ['#b9b0a2', '#f1ead9'], [x, y0, z]);
}

// A tap on a pipe, with a round handle: it stands by the house wall and leaks
export function tap(d, x, z, s = 1) {
  d.put(cyl(0.5 * s, 0.5 * s, 9 * s, 10), ['#8f989c', '#c3ccd0'], [x, 0, z]);
  d.put(cap(0.55 * s, 2.6 * s, 10).rotateX(Math.PI / 2), ['#c79a3e', '#f0cf7a'], [x, 8.6 * s, z + 1.2 * s]);
  d.put(cyl(0.42 * s, 0.5 * s, 1.5 * s, 10), ['#c79a3e', '#f0cf7a'], [x, 6.9 * s, z + 2.6 * s]);
  d.put(cyl(0.16 * s, 0.16 * s, 1.2 * s, 6), '#c79a3e', [x, 9.1 * s, z + 0.4 * s]);
  d.put(new THREE.TorusGeometry(0.9 * s, 0.17 * s, 6, 16).rotateX(Math.PI / 2), '#e2557a', [x, 10.4 * s, z + 0.4 * s]);
  d.put(new THREE.BoxGeometry(1.8 * s, 0.2 * s, 0.24 * s), '#e2557a', [x, 10.4 * s, z + 0.4 * s]);
  d.put(new THREE.BoxGeometry(0.24 * s, 0.2 * s, 1.8 * s), '#e2557a', [x, 10.4 * s, z + 0.4 * s]);
}

// A trowel stuck in the bed, blade down, leaning: the handle is a tower, the blade a ramp
export function trowel(d, x, z, yaw = 0, s = 1) {
  const g = new Dress(null);
  g.put(new THREE.BoxGeometry(2.6 * s, 0.14 * s, 5.2 * s), ['#aeb9c0', '#e4ebef'], [0, 0, 0]);
  g.put(cyl(0.2 * s, 0.26 * s, 1.6 * s, 8).rotateX(-Math.PI / 2), '#8f989c', [0, 0.15 * s, -2.5 * s]);
  g.put(cap(0.42 * s, 3.2 * s, 10).rotateX(Math.PI / 2), ['#d95b4a', '#f39a7c'], [0, 0.2 * s, -5.6 * s]);
  const m = g.merge();
  m.rotateX(-0.42);
  d.put(m, null, [x, 1.1 * s, z], yaw);
}

// Mishmish's paw and forearm, reaching along +z out of the flap. Orange fur, a white mitten, pink beans.
export function pawGeo() {
  const d = new Dress(null);
  d.put(cap(0.95, 5, 12).rotateX(Math.PI / 2), ['#e9963f', '#f7b866'], [0, 1, -2.2]);
  d.put(sph(14, 10), ['#fff4e2', '#ffffff'], [0, 0.95, 0.9], 0, [1.25, 0.95, 1.35]);
  for (let i = 0; i < 4; i++) d.put(sph(8, 6), '#ffffff', [-0.9 + i * 0.6, 0.7, 1.95], 0, [0.36, 0.42, 0.45]);
  for (let i = 0; i < 4; i++) d.put(sph(6, 5), '#f4a3b5', [-0.9 + i * 0.6, 0.32, 2.1], 0, [0.2, 0.1, 0.22]);
  for (let i = 0; i < 3; i++) d.put(new THREE.TorusGeometry(0.97, 0.07, 5, 14), '#d67f2c', [0, 1, -1 - i * 1.4]);
  return d.merge();
}

// The watering can and the hand fan at the size they really are
export function bigCan(d, x, z, s = 1, yaw = 0) {
  const g = new Dress(null);
  g.put(cyl(1.5, 1.7, 2.8, 18), ['#6fb3c0', '#a9dbe3'], [0, 0, 0]);
  g.put(new THREE.TorusGeometry(1.52, 0.1, 6, 20).rotateX(Math.PI / 2), '#5a9eab', [0, 2.8, 0]);
  g.put(cyl(0.22, 0.42, 3.2, 8), ['#6fb3c0', '#a9dbe3'], [1.3, 0.9, 0], [0, 0, -0.95]);
  g.put(cyl(0.6, 0.24, 0.5, 10), '#5a9eab', [3.85, 2.75, 0], [0, 0, -0.95]);
  g.put(new THREE.TorusGeometry(1.1, 0.16, 6, 16, Math.PI * 1.2), '#5a9eab', [-1.5, 1.7, 0], [0, 0, 2.2]);
  d.put(g.merge(), null, [x, 0, z], yaw, s);
}

export function bigFan(d, x, z, s = 1, yaw = 0) {
  const g = new Dress(null);
  for (let i = 0; i < 9; i++) {
    const a = (i - 4) * 0.22;
    g.put(new THREE.BoxGeometry(0.55, 3.6, 0.06).translate(0, 1.8, 0), i % 2 ? '#f3d9a8' : '#efb6c8', [0, 0, 0], [0, 0, a]);
  }
  g.put(cyl(0.1, 0.14, 1.2, 6), '#9d6b3f', [0, -1, 0]);
  const m = g.merge();
  m.rotateX(-Math.PI / 2 + 0.12);
  d.put(m, null, [x, 0.25 * s, z], yaw, s);
}

// ------------------------------------------------------------------ textures (canvas, like every texture here)
export function soilTex(L, base = '#9b7653', speck = ['#8a6746', '#b08a63', '#7d5c3e']) {
  const t = util.canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    const rnd = util.rng(7);
    for (let i = 0; i < 420; i++) {
      c.fillStyle = speck[i % speck.length];
      c.globalAlpha = 0.35 + rnd() * 0.4;
      c.beginPath();
      c.ellipse(rnd() * w, rnd() * h, 2 + rnd() * 7, 2 + rnd() * 5, rnd() * 3, 0, 6.3);
      c.fill();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return keep(L, t);
}

// A flat patch with a tiled texture: the soil, the lawn's thatch, the stone of the step
export function patch(L, tex, { at, size, rep = 4, color = '#ffffff', y = 0.01, round = false }) {
  const g = round ? new THREE.CircleGeometry(size[0] / 2, 40) : new THREE.PlaneGeometry(size[0], size[1]);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * size[0]) / rep, (uv.getY(i) * (round ? size[0] : size[1])) / rep);
  const mat = L.gardenMats?.get(tex.uuid + color) || keep(L, new THREE.MeshStandardMaterial({ map: tex, color, roughness: 0.95 }));
  (L.gardenMats = L.gardenMats || new Map()).set(tex.uuid + color, mat);
  const m = new THREE.Mesh(g, mat);
  m.rotation.x = -Math.PI / 2;
  if (round) m.scale.y = size[1] / size[0];
  m.position.set(at[0], y, at[2]);
  m.receiveShadow = true;
  L.add(m);
  keep(L, g);
  return m;
}

// ------------------------------------------------------------------ chapter-only pieces
const HIDE = new THREE.MeshBasicMaterial({ visible: false });

// Give one of the engine's pieces a model of its own: its stock meshes stop drawing and `geo` shows instead
export function skin(L, piece, geo, { y = 0, yaw = 0, s = 1 } = {}) {
  const root = piece.mesh;
  root.traverse((o) => {
    if (o.isMesh) o.material = HIDE;
  });
  const m = new THREE.Mesh(geo, L.gardenPaint);
  m.castShadow = m.receiveShadow = true;
  m.position.y = y;
  m.rotation.y = yaw;
  m.scale.setScalar(s);
  root.add(m);
  keep(L, geo);
  return m;
}

// Water: a pool that sends whoever wades in back to the last flag, unless `dry(L)` says it has drained.
// It sits a little under the ground it is drawn on, so a leaf or a cap 0.4 m up is safe to stand on.
export function water(L, { at = [0, 0, 0], size = [6, 6], dry = null, round = true, color = '#7fd2e8' } = {}) {
  const geo = keep(L, waterGeo(round, size[0], size[1], color));
  const mat = L.gardenWater || (L.gardenWater = keep(L, new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.18, transparent: true, opacity: 0.86 })));
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.scale.set(size[0], size[1], 1);
  m.position.set(at[0], at[1] + 0.06, at[2]);
  m.receiveShadow = true;
  L.add(m);
  const p = {
    id: L.nextId('water'),
    kind: 'hazard',
    pos: m.position,
    state: { d: 0 },
    mesh: m,
    size,
    reset() {
      p.state.d = 0;
    },
    // Water: the engine asks where the splash goes
    wet: true,
    wetAt(x, y, z) {
      if (p.state.d > 0.6) return false;
      const dx = (x - at[0]) / (size[0] / 2);
      const dz = (z - at[2]) / (size[1] / 2);
      return round ? dx * dx + dz * dz < 1 : Math.abs(dx) < 1 && Math.abs(dz) < 1;
    },
    // Would somebody standing at (x, z) with their feet at y be sent back? (asked by the follower, if the
    // engine has the rule: see _reports/engine-requests.md, soloA)
    covers(x, y, z) {
      if (p.state.d > 0.6 || y > at[1] + 0.3) return false;
      const dx = (x - at[0]) / (size[0] / 2 - 0.25);
      const dz = (z - at[2]) / (size[1] / 2 - 0.25);
      return round ? dx * dx + dz * dz < 1 : Math.abs(dx) < 1 && Math.abs(dz) < 1;
    },
    update(L2, dt, t) {
      if (L2.owner) p.state.d = Math.max(0, Math.min(1, p.state.d + (dry && dry(L2) ? 1.4 : -0.8) * dt));
      const k = 1 - p.state.d;
      m.visible = k > 0.03;
      m.scale.set(size[0] * (0.25 + 0.75 * k), size[1] * (0.25 + 0.75 * k), 1);
      m.position.y = at[1] + 0.06 + Math.sin(t * 1.3 + at[0]) * 0.012;
      if (p.state.d > 0.6) return;
      for (const a of L2.actors) {
        if (a.respawn > 0 || a.y > at[1] + 0.3) continue;
        const dx = (a.pos.x - at[0]) / (size[0] / 2 - 0.25);
        const dz = (a.pos.z - at[2]) / (size[1] / 2 - 0.25);
        if (round ? dx * dx + dz * dz < 1 : Math.abs(dx) < 1 && Math.abs(dz) < 1) L2.sendBack(a);
      }
    },
  };
  L.pieces.push(p);
  return p;
}

// Something the fan stirs that is not a pinwheel: a sail, a sleeping snail, a dandelion clock. It reads
// to the engine as a pinwheel (so the ring, the follower and the bot all know it), and `spin()` is 0..1.
export function breeze(L, { pos, useRange = 6, decay = 0.5, label = 'Fan it', rate = 1.5 } = {}) {
  const p = {
    id: L.nextId('breeze'),
    kind: 'pinwheel',
    pos,
    state: { s: 0, a: 0 },
    r: 0.6,
    useRange,
    tool: 'fan',
    label,
    reset() {
      p.state.s = 0;
    },
    blow(L2, dt, k = 1) {
      p.state.s = Math.min(1, p.state.s + dt * rate * k);
      return true;
    },
    spin: () => p.state.s,
    update(L2, dt) {
      if (L2.owner) p.state.s = Math.max(0, p.state.s - decay * dt);
    },
  };
  L.pieces.push(p);
  return p;
}

// Something the can soaks that is not a sprout: a bud that opens, a patch of lettuce that perks up. It
// reads to the engine as a sprout; `show(k)` draws it at 0..1.
export function thirsty(L, { pos, seconds = 2.5, useRange = 2.6, label = 'Water it', show = null } = {}) {
  const p = {
    id: L.nextId('thirsty'),
    kind: 'sprout',
    pos,
    state: { g: 0 },
    r: 0.8,
    useRange,
    tool: 'can',
    label,
    top: () => pos.y,
    reset() {
      p.state.g = 0;
    },
    water(L2, dt) {
      if (p.state.g >= 1) return false;
      p.state.g = Math.min(1, p.state.g + dt / seconds);
      if (p.state.g >= 1) {
        L2.burst(pos, ['#b6e8a0', '#ffffff', '#8ad7ef']);
        L2.ctx.sound?.ui('good');
        L2.grew(p);
      }
      return true;
    },
    update() {
      show?.(p.state.g);
    },
  };
  L.pieces.push(p);
  return p;
}

// Playing alone, the partner is never left behind: if they cannot get to you (a pool, a wall, a climb the
// follower cannot read), they hop to your side with a puff of down once you have stood still on safe
// ground for a moment. With a second player on the other device this does nothing.
export function regroup(L, lines = ['Right behind you.', 'Wait for me!', 'Here I am.']) {
  // The follower's own "is this job finished" test does not know about an opened flower, so it stands over
  // one for ever. Mark every finished piece as no job at all.
  L.every((L2) => {
    for (const p of L2.pieces) if (p.kind === 'bounce' && p.state.o >= 1) p.assist = false;
    const job = L2.host?.follower?.job;
    // an opened flower is finished, and the follower's own test does not say so: drop that one job only
    if (job && job.p.kind === 'bounce' && job.p.state.o >= 1) L2.host.follower.job = null;
  });
  let far = 0;
  let n = 0;
  let falls = 0; // how often the partner has just been sent back: twice in a row means they cannot follow
  let was = false;
  L.every((L2, dt) => {
    const h = L2.host;
    if (!h || (h.net && h.net.live)) return (far = 0);
    const me = h.me;
    const mate = h.mate;
    if (!me || !mate || me.respawn > 0) return (far = 0);
    const down = mate.respawn > 0;
    if (down && !was) falls += 1;
    was = down;
    falls = Math.max(0, falls - dt / 8);
    // Not while you are being carried (they are working the thing that carries you), and not while they
    // are busy on your own level; a partner left far below or above always comes
    // not while either of them is standing on something that carries: the other one is working it
    for (const p of L2.pieces) {
      if (!p.carries || !p.col) continue;
      const r = (p.r || 1.6) + 0.5;
      for (const a of [me, mate]) if (Math.abs(a.y - p.col.h) < 0.35 && Math.hypot(a.pos.x - p.col.x, a.pos.z - p.col.z) < r) return (far = 0);
    }
    if (falls < 1.5 && (h.called || h.follower?.job) && Math.abs(me.y - mate.ground) <= 1.5) return (far = 0);
    const d = Math.hypot(me.pos.x - mate.pos.x, me.pos.z - mate.pos.z);
    const apart = d > 9 || Math.abs(me.y - mate.ground) > 1.5 || (falls >= 1.5 && d > 2.5);
    const still = me.speed < 0.6 && me.y <= me.ground + 0.03;
    far = apart && still ? far + dt : apart ? far : 0;
    if (far < (falls >= 1.5 ? 1.2 : 3.2) || mate.respawn > 0) return;
    far = 0;
    falls = 0;
    L2.burst(mate.kid.root.position, ['#ffffff', '#fdfbf4'], 14);
    mate.pos.set(me.pos.x - Math.sin(me.yaw) * 0.5, 0, me.pos.z - Math.cos(me.yaw) * 0.5);
    mate.y = me.y + 0.5;
    mate.vy = 0;
    mate.vel.set(0, 0, 0);
    L2.burst(mate.pos.clone().setY(me.y + 0.6), ['#ffffff', '#ffd98a'], 14);
    if (h.follower) h.follower.job = null;
    L2.say(mate.who, lines[n++ % lines.length], 1500);
  });
}

// The engine's own pieces are built a mesh per leaf and per vane. Once a level is built, this merges the
// parts of each that never move against each other, which is most of what a view of pieces costs.
export function lean(L) {
  // and when the level ends, every geometry under it goes (Level.dispose only knows about its textures)
  keep(L, {
    dispose() {
      L.group.traverse((o) => o.geometry && o.geometry.dispose());
    },
  });
  for (const p of L.pieces) {
    const part = p.mesh && p.mesh.children ? p.mesh.children[p.kind === 'puff' ? 2 : 1] : null;
    if (!part || part.isMesh || !['sprout', 'pinwheel', 'puff'].includes(p.kind)) continue;
    util.bakeStatic(part, [], mergeGeometries);
    part.traverse((o) => o.isMesh && keep(L, o.geometry));
  }
}

// A keepsake in place of the stock dewdrop: the same pickup, a model of its own
export function keepsake(L, c, kind) {
  const d = new Dress(null);
  if (kind === 'button') {
    d.put(cyl(0.34, 0.34, 0.09, 16).rotateX(Math.PI / 2), ['#e2557a', '#f58fb4'], [0, 0, 0]);
    d.put(new THREE.TorusGeometry(0.3, 0.05, 6, 16), '#c93f66', [0, 0, 0.05]);
    for (const [x, y] of [[-0.09, 0.09], [0.09, 0.09], [-0.09, -0.09], [0.09, -0.09]]) d.put(sph(6, 5), '#7a2740', [x, y, 0.08], 0, 0.045);
  } else if (kind === 'marble') {
    d.put(sph(14, 10), ['#3f7fd0', '#9fe3f5'], [0, 0, 0], 0, 0.3);
    d.put(new THREE.TorusGeometry(0.2, 0.05, 5, 12), '#ffffff', [0, 0, 0], [0.6, 0.4, 0]);
  } else {
    d.put(sph(14, 10), ['#e0a82e', '#ffe08a'], [0, 0, 0], 0, 0.3);
    d.put(new THREE.TorusGeometry(0.1, 0.035, 5, 10), '#c98f1e', [0, 0.33, 0]);
    d.put(new THREE.BoxGeometry(0.34, 0.05, 0.05), '#7a5a12', [0, -0.16, 0.26]);
  }
  c.mesh.geometry = keep(L, d.merge());
  c.mesh.material = keep(L, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, emissive: '#553311', emissiveIntensity: 0.35 }));
  c.kind = kind;
  return c;
}
