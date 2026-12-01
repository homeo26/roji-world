import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

// Geometry for clothes, hair and faces, all made in code.
// - surface(): any surface from a function, with normals worked out from the function itself, so seams
//   stay smooth (a lathe's front seam, a closed ring).
// - revolve(): a lathe from a profile, with an optional opening at the front (cardigans, vests), radial
//   waves (ruffles, gathers, pleats) and uv in metres for repeating prints.
// - strand(): a tapered lock of hair along a curve.

const P = new THREE.Vector3();
const Pu = new THREE.Vector3();
const Pv = new THREE.Vector3();
const N = new THREE.Vector3();

// f(u, v, out) writes the point for u, v in [0, 1]. uvf(u, v, point) -> [s, t] texture coordinates.
export function surface(f, segsU, segsV, uvf = (u, v) => [u, v]) {
  const cols = segsU + 1;
  const n = cols * (segsV + 1);
  const pos = new Float32Array(n * 3);
  const nor = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  const e = 1e-3;
  const normalAt = (u, v) => {
    const u0 = Math.max(0, u - e);
    const u1 = Math.min(1, u + e);
    const v0 = Math.max(0, v - e);
    const v1 = Math.min(1, v + e);
    f(u1, v, Pu);
    f(u0, v, P);
    Pu.sub(P);
    f(u, v1, Pv);
    f(u, v0, P);
    Pv.sub(P);
    return N.crossVectors(Pu, Pv);
  };
  for (let j = 0; j <= segsV; j++) {
    const v = j / segsV;
    for (let i = 0; i <= segsU; i++) {
      const u = i / segsU;
      const k = j * cols + i;
      f(u, v, P);
      pos[k * 3] = P.x;
      pos[k * 3 + 1] = P.y;
      pos[k * 3 + 2] = P.z;
      const [s, t] = uvf(u, v, P);
      uv[k * 2] = s;
      uv[k * 2 + 1] = t;
      let nn = normalAt(u, v);
      // Tips and poles: no width there, so borrow the normal from just beside
      if (nn.lengthSq() < 1e-14) nn = normalAt(u, v < 0.5 ? v + 0.02 : v - 0.02);
      if (nn.lengthSq() < 1e-14) nn = normalAt(u < 0.5 ? u + 0.02 : u - 0.02, v);
      nn.normalize();
      nor[k * 3] = nn.x;
      nor[k * 3 + 1] = nn.y;
      nor[k * 3 + 2] = nn.z;
    }
  }
  const idx = [];
  for (let j = 0; j < segsV; j++) {
    for (let i = 0; i < segsU; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const d = a + cols;
      const c = d + 1;
      idx.push(a, b, d, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// A profile [[r, y], ...] from bottom to top, as a smooth curve.
function profileCurve(points) {
  return new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y)));
}
const Q2 = new THREE.Vector2();

// A surface of revolution round the y axis; the front (+z) is at angle 0.
// opts: segs (round), steps (along), smooth (spline through the points, else straight lines),
// open(y) -> width of the opening at the front in radians, wave(a, s, y) -> radial offset (a: angle,
// s: 0 at the bottom of the profile .. 1 at the top), tile: print tile size in metres (uv in tiles),
// arc: [start, length] to make only part of the ring.
export function revolve(points, { segs = 28, steps = 0, smooth = true, open = null, wave = null, tile = 0, arc = null } = {}) {
  const curve = smooth ? profileCurve(points) : null;
  const n = steps || (smooth ? Math.max(8, points.length * 3) : points.length - 1);
  // Straight lines: v runs through the points evenly (one step per point pair at least)
  const at = (s) => {
    if (curve) return curve.getPoint(s, Q2);
    const x = s * (points.length - 1);
    const i = Math.min(points.length - 2, Math.floor(x));
    const k = x - i;
    return Q2.set(points[i][0] + (points[i + 1][0] - points[i][0]) * k, points[i][1] + (points[i + 1][1] - points[i][1]) * k);
  };
  let rMax = 0;
  for (const [r] of points) rMax = Math.max(rMax, r);
  const a0 = arc ? arc[0] : 0;
  const al = arc ? arc[1] : Math.PI * 2;
  const tilesRound = tile ? Math.max(1, Math.round((al * rMax) / tile)) : 1;
  const f = (u, s, out) => {
    const q = at(s);
    const y = q.y;
    let a;
    if (open) {
      const w = Math.min(Math.PI * 1.9, Math.max(0, open(y)));
      a = w / 2 + u * (Math.PI * 2 - w);
    } else a = a0 + u * al;
    const r = q.x + (wave ? wave(a, s, y) : 0);
    return out.set(r * Math.sin(a), y, r * Math.cos(a));
  };
  return surface(f, segs, n, (u, s, p) => (tile ? [u * tilesRound, p.y / tile] : [u, s]));
}

// A ring of fabric with a wavy lower edge (a ruffle or frill): radius rTop at yTop to rBot at yBot.
export function ruffle(rTop, yTop, rBot, yBot, { waves = 14, amp = 0.02, segs = 56, tile = 0 } = {}) {
  return revolve(
    [
      [rBot, yBot],
      [(rTop + rBot) / 2, (yTop + yBot) / 2],
      [rTop, yTop],
    ],
    { segs, steps: 6, tile, wave: (a, s) => amp * Math.sin(a * waves) * Math.pow(1 - s, 1.3) },
  );
}

// Knife pleats: a flared skirt whose radius zig-zags round, the folds getting deeper toward the hem.
export function pleats(points, { count = 16, depth = 0.018, segs = 64, tile = 0 } = {}) {
  const saw = (a) => {
    const x = (a / (Math.PI * 2)) * count;
    return x - Math.floor(x); // 0..1 within each pleat: a slow rise then a sharp fold
  };
  return revolve(points, { segs, steps: 8, smooth: false, tile, wave: (a, s) => depth * (saw(a) - 0.5) * (0.35 + 0.65 * (1 - s)) });
}

const T = new THREE.Vector3();
const O = new THREE.Vector3();
const B = new THREE.Vector3();
const C = new THREE.Vector3();

// A lock of hair along points (a smooth curve). Its wide side lies along the surface it grows from:
// "out" is the direction away from `center` (or the `out` vector), the width runs across it.
// width / thick: half sizes at the fullest; root: size at the root (0..1); tip: size at the tip (0 pointed,
// 1 blunt); belly: where it is fullest (0..1).
export function strand(points, { width = 0.05, thick = 0.022, root = 0.75, tip = 0.08, belly = 0.25, segs = 8, radial = 6, center = null, out = null, curl = 0 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const c0 = center || new THREE.Vector3();
  const size = (v) => {
    const grow = v < belly ? root + (1 - root) * Math.sin((v / belly) * Math.PI * 0.5) : 1;
    const shrink = v > belly ? 1 - (1 - tip) * Math.pow((v - belly) / (1 - belly), 1.6) : 1;
    return grow * shrink;
  };
  const f = (u, v, res) => {
    curve.getPointAt(v, C);
    curve.getTangentAt(v, T);
    if (out) O.copy(out);
    else O.copy(C).sub(c0);
    O.addScaledVector(T, -O.dot(T));
    if (O.lengthSq() < 1e-10) O.set(0, 0, 1);
    O.normalize();
    B.crossVectors(T, O).normalize();
    const k = size(v);
    const a = -u * Math.PI * 2;
    // A shallow crescent: the edges of a lock curl in toward the head a little
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    const w = width * k;
    const t = thick * k;
    return res.copy(C).addScaledVector(B, cs * w).addScaledVector(O, sn * t - cs * cs * t * 0.35 + curl * v * v * thick);
  };
  return surface(f, radial, segs, (u, v) => [u, 1 - v]);
}

// Points on a sphere of radius r round c: polar angle th from +y, azimuth az from +z toward +x.
export function onSphere(c, r, th, az, out = new THREE.Vector3()) {
  return out.set(c.x + r * Math.sin(th) * Math.sin(az), c.y + r * Math.cos(th), c.z + r * Math.sin(th) * Math.cos(az));
}

// A path over a sphere from (th0, az0) to (th1, az1), lifted off it by lift (most in the middle) and
// flicked at the end (flick > 0 out, < 0 in).
export function spherePath(c, r, th0, th1, az0, az1 = az0, { n = 5, lift = 0, flick = 0 } = {}) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const rr = r + lift * Math.sin(Math.PI * Math.min(1, k * 1.1)) + flick * k * k * k;
    pts.push(onSphere(c, rr, th0 + (th1 - th0) * k, az0 + (az1 - az0) * k));
  }
  return pts;
}

// Merge geometries placed by matrices (or meshes) into one, keeping position, normal and uv.
export function merge(list) {
  const geos = list.map(({ geometry, matrix }) => {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (matrix) g.applyMatrix4(matrix);
    return g;
  });
  const out = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return out;
}

// Copy a geometry as a plain BufferGeometry (so code that rebuilds spheres and capsules by their
// parameters, such as freezeKid, keeps this one as it is), smooth over its seams.
export function plain(g, { weld = false } = {}) {
  let out = g;
  if (weld) {
    const p = new THREE.BufferGeometry();
    p.setAttribute('position', g.attributes.position.clone());
    if (g.index) p.setIndex(g.index.clone());
    out = mergeVertices(p, 1e-5);
    out.computeVertexNormals();
    out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
    p.dispose();
  } else out = new THREE.BufferGeometry().copy(g);
  if (out !== g) g.dispose();
  return out;
}

// Scale a geometry's uv (repeat a print a number of times round and along).
export function tileUV(g, su, sv) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  uv.needsUpdate = true;
  return g;
}

// A flat shape (THREE.Shape) given a little thickness and rounded edges, centred on its own depth.
export function slab(shape, depth = 0.012, bevel = 0.004, curveSegments = 10) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments });
  g.translate(0, 0, -depth / 2);
  return g;
}

// Rounded rectangle shape centred on 0, 0.
export function roundRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// Heart shape about `size` tall, centred.
export function heart(size = 1) {
  const s = new THREE.Shape();
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    const px = (x / 34) * size;
    const py = ((y + 2.5) / 30) * size;
    if (i === 0) s.moveTo(px, py);
    else s.lineTo(px, py);
  }
  return s;
}

// A tube along points (piping, straps, strings).
export function tube(points, r = 0.012, { segs = 0, radial = 6, closed = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
  return new THREE.TubeGeometry(curve, segs || Math.max(6, points.length * 4), r, radial, closed);
}
