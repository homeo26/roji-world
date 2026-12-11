import * as THREE from 'three';

// The horse's shape: one skinned mesh over a skeleton of named bones (one draw call, one more in the
// shadow pass). Faces +Z, +X is the horse's left, the hooves stand on y = 0. Everything a caller can
// pick (coat, mane, markings, tack) is painted into the vertex colours.

// Leg joints in the side view, [y, z] at rest: shoulder, elbow, knee, fetlock in front;
// hip, stifle, hock, fetlock behind (the hock bends the opposite way to the knee).
export const FORE = [[1.02, 0.44], [0.8, 0.31], [0.45, 0.385], [0.15, 0.39]];
export const HIND = [[1.04, -0.44], [0.8, -0.3], [0.47, -0.55], [0.15, -0.5]];
export const FORE_X = 0.17;
export const HIND_X = 0.18;
// From the fetlock joint to the middle of the hoof's sole, [y, z]
export const SOLE = [-0.15, 0.04];
// Where the rider's root goes (root frame, at rest): a kid's hips are a third of a metre above its root,
// so this puts its seat in the dip of the saddle
export const SEAT = [0, 1.18, -0.05];

// name, parent, bind position. Positions are in the root frame, except the head's children (head frame).
const BONES = [
  ['body', null, 0, 1.0, 0],
  ['belly', 'body', 0, 0.95, 0],
  ['chest', 'body', 0, 1.05, 0.12],
  ['hind', 'body', 0, 1.12, -0.22],
  ['neck', 'chest', 0, 1.15, 0.42],
  ['neck2', 'neck', 0, 1.42, 0.6],
  ['head', 'neck2', 0, 1.68, 0.78],
  ['jaw', 'head', 0, -0.06, -0.04],
  ['earL', 'head', 0.085, 0.15, -0.07],
  ['earR', 'head', -0.085, 0.15, -0.07],
  ['tail', 'hind', 0, 1.14, -0.7],
  ['tail2', 'tail', 0, 0.92, -0.81],
  ['tail3', 'tail2', 0, 0.62, -0.86],
];
for (const [side, sx] of [['L', 1], ['R', -1]]) {
  FORE.forEach(([y, z], i) => BONES.push([`f${side}${i}`, i ? `f${side}${i - 1}` : 'chest', FORE_X * sx, y, z]));
  HIND.forEach(([y, z], i) => BONES.push([`h${side}${i}`, i ? `h${side}${i - 1}` : 'hind', HIND_X * sx, y, z]));
}
const BI = Object.fromEntries(BONES.map((b, i) => [b[0], i]));

// The barrel's cross-sections from the rump to the chest: z, centre height, half width, half depth
const BODY = [
  [-0.75, 1.03, 0.004, 0.004],
  [-0.725, 1.03, 0.14, 0.15],
  [-0.67, 1.02, 0.235, 0.255],
  [-0.58, 1.005, 0.31, 0.33],
  [-0.45, 0.985, 0.345, 0.37],
  [-0.27, 0.965, 0.34, 0.348],
  [-0.08, 0.95, 0.352, 0.35],
  [0.12, 0.95, 0.35, 0.368],
  [0.3, 0.972, 0.335, 0.385],
  [0.44, 0.99, 0.3, 0.365],
  [0.55, 1.0, 0.235, 0.3],
  [0.62, 1.0, 0.15, 0.2],
  [0.655, 1.0, 0.004, 0.004],
];
function bodyAt(z) {
  let i = 1;
  while (i < BODY.length - 1 && BODY[i][0] < z) i++;
  const a = BODY[i - 1];
  const b = BODY[i];
  const k = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0])));
  return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];
}

// ---- geometry builder: tubes of rings, ellipsoids and any three.js geometry, each vertex tied to bones
class Builder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.si = [];
    this.sw = [];
    this.idx = [];
    this.n = 0;
    this.c = new THREE.Color();
  }
  vert(x, y, z, nx, ny, nz, col, w) {
    this.pos.push(x, y, z);
    this.nor.push(nx, ny, nz);
    this.c.set(col);
    this.col.push(this.c.r, this.c.g, this.c.b);
    // w: a bone name, or [name, weight, name, weight, ...]
    if (typeof w === 'string') {
      this.si.push(BI[w], 0, 0, 0);
      this.sw.push(1, 0, 0, 0);
    } else {
      let sum = 0;
      for (let i = 1; i < w.length; i += 2) sum += w[i];
      for (let i = 0; i < 4; i++) {
        this.si.push(i * 2 < w.length ? BI[w[i * 2]] : 0);
        this.sw.push(i * 2 < w.length ? w[i * 2 + 1] / sum : 0);
      }
    }
    return this.n++;
  }
  // rings: [{ p: [x, y, z], rx, ry, col, w }]; the ring's first axis is `side` (X unless given), the
  // second is tangent x side. m: a matrix the whole tube goes through (the head's own frame).
  tube(rings, seg = 10, { m = null, side = null, a0 = 0, a1 = Math.PI * 2 } = {}) {
    const n = rings.length;
    const closed = a1 - a0 > 6.2;
    const cols = closed ? seg : seg + 1;
    const P = [];
    const T = new THREE.Vector3();
    const X = new THREE.Vector3();
    const N = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = rings[Math.max(0, i - 1)].p;
      const b = rings[Math.min(n - 1, i + 1)].p;
      T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (side) X.fromArray(side);
      else X.set(1, 0, 0);
      N.crossVectors(T, X).normalize();
      X.crossVectors(N, T).normalize();
      const r = rings[i];
      for (let j = 0; j < cols; j++) {
        const th = a0 + ((a1 - a0) * j) / seg;
        v.fromArray(r.p).addScaledVector(X, Math.cos(th) * r.rx).addScaledVector(N, Math.sin(th) * r.ry);
        if (m) v.applyMatrix4(m);
        P.push(v.x, v.y, v.z);
      }
    }
    const I = [];
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < seg; j++) {
        const j2 = closed ? (j + 1) % seg : j + 1;
        const a = i * cols + j;
        const b = i * cols + j2;
        const c = (i + 1) * cols + j;
        const d = (i + 1) * cols + j2;
        I.push(a, b, c, b, d, c);
      }
    }
    // Smooth normals for the tube on its own (its rings share their vertices, so there is no seam)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    const Nn = g.attributes.normal.array;
    const base = this.n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < cols; j++) {
        const k = (i * cols + j) * 3;
        this.vert(P[k], P[k + 1], P[k + 2], Nn[k], Nn[k + 1], Nn[k + 2], rings[i].col, rings[i].w);
      }
    }
    for (const i of I) this.idx.push(base + i);
    g.dispose();
  }
  // Any geometry, placed by a matrix
  geo(g, m, col, w) {
    const p = g.attributes.position;
    const nn = g.attributes.normal;
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const v = new THREE.Vector3();
    const base = this.n;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      const x = v.x;
      const y = v.y;
      const z = v.z;
      v.fromBufferAttribute(nn, i).applyMatrix3(nm).normalize();
      this.vert(x, y, z, v.x, v.y, v.z, col, w);
    }
    const ix = g.index.array;
    for (let i = 0; i < ix.length; i++) this.idx.push(base + ix[i]);
    g.dispose();
  }
  // An ellipsoid: centre, half sizes, optional turn (euler) and outer matrix
  blob(c, r, col, w, { seg = 8, rot = null, m = null } = {}) {
    const M = new THREE.Matrix4().compose(new THREE.Vector3(...c), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]))), new THREE.Vector3(...r));
    if (m) M.premultiply(m);
    this.geo(new THREE.SphereGeometry(1, seg, Math.max(4, Math.round(seg * 0.7))), M, col, w);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.idx);
    return g;
  }
}

// Toy legs: thicker than life from the elbow and stifle down
const chunky = (r, i) => (i < 3 || r.rx < 0.02 ? r : { ...r, rx: r.rx * 1.2, ry: r.ry * 1.2 });
const mix = (a, b, k) => (k <= 0 ? a : k >= 1 ? b : [a, 1 - k, b, k]);
const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();

function skeleton() {
  const bones = {};
  const world = {};
  // a toy's head: a little bigger than life
  const headM = new THREE.Matrix4().makeRotationX(0.55).scale(new THREE.Vector3(1.13, 1.13, 1.13)).setPosition(0, 1.68, 0.78);
  for (const [name, parent, x, y, z] of BONES) {
    const b = new THREE.Bone();
    b.name = name;
    const w = new THREE.Matrix4();
    if (name === 'head') w.copy(headM);
    else if (parent === 'head') w.makeTranslation(x, y, z).premultiply(headM);
    else w.makeTranslation(x, y, z);
    world[name] = w;
    const local = parent ? new THREE.Matrix4().copy(world[parent]).invert().multiply(w) : w;
    local.decompose(b.position, b.quaternion, b.scale);
    b.rotation.setFromQuaternion(b.quaternion);
    if (parent) bones[parent].add(b);
    bones[name] = b;
  }
  return { bones, headM, list: BONES.map((b) => bones[b[0]]) };
}

// opts: { coat, mane, muzzle, hoof, blaze, socks, lashes, spots, tack: 'saddle' | null, saddle, pad, headOnly }
export function buildHorse(opts = {}) {
  const { coat = '#b06a32', mane = '#4a2a17', muzzle = '#f3dfc8', hoof = '#4a2a17', blaze = true, socks = false, lashes = false, spots = null, tack = 'saddle', saddle = '#c0392b', pad = '#fff3df', headOnly = false } = opts;
  const B = new Builder();
  const { bones, headM, list } = skeleton();
  const leather = '#6b3a22';
  const eyeC = '#2a1a14';

  if (!headOnly) {
    // barrel: hindquarters, loin, ribs (they breathe), chest
    B.tube(
      BODY.map(([z, cy, rx, ry]) => {
        let w;
        if (z < -0.36) w = 'hind';
        else if (z < -0.12) w = mix('hind', 'body', (z + 0.36) / 0.24);
        else if (z < 0.14) w = ['body', 0.55, 'belly', 0.45];
        else if (z < 0.32) w = mix('body', 'chest', (z - 0.14) / 0.18);
        else w = 'chest';
        return { p: [0, cy, z], rx, ry, col: coat, w };
      }),
      14,
    );
    if (spots) {
      for (const [x, y, z, r] of [[0.3, 1.07, -0.3, 0.13], [-0.31, 1.0, -0.05, 0.11], [0.33, 0.93, 0.18, 0.09], [-0.28, 1.12, -0.44, 0.1], [0.1, 1.29, 0.0, 0.1]]) {
        B.blob([x, y, z], Math.abs(x) < 0.2 ? [r, r * 0.3, r] : [r * 0.3, r, r], spots, z < -0.2 ? 'hind' : 'body');
      }
    }
    // legs: muscle at the top that blends into the body, then forearm or gaskin, cannon, pastern and hoof
    const sock = socks ? '#fff6ea' : coat;
    for (const [side, sx] of [['L', 1], ['R', -1]]) {
      const f = (i) => `f${side}${i}`;
      const h = (i) => `h${side}${i}`;
      const fx = FORE_X * sx;
      const hx = HIND_X * sx;
      B.tube(
        [
          { p: [fx * 0.6, 1.13, 0.4], rx: 0.03, ry: 0.05, col: coat, w: 'chest' },
          { p: [fx * 0.8, 1.06, 0.42], rx: 0.09, ry: 0.12, col: coat, w: ['chest', 0.7, f(0), 0.3] },
          { p: [fx * 0.95, 0.94, 0.39], rx: 0.105, ry: 0.135, col: coat, w: ['chest', 0.35, f(0), 0.65] },
          { p: [fx, 0.84, 0.345], rx: 0.1, ry: 0.125, col: coat, w: [f(0), 0.7, f(1), 0.3] },
          { p: [fx, 0.76, 0.325], rx: 0.088, ry: 0.105, col: coat, w: [f(0), 0.3, f(1), 0.7] },
          { p: [fx, 0.62, 0.35], rx: 0.076, ry: 0.086, col: coat, w: f(1) },
          { p: [fx, 0.5, 0.378], rx: 0.068, ry: 0.076, col: coat, w: [f(1), 0.75, f(2), 0.25] },
          { p: [fx, 0.45, 0.39], rx: 0.07, ry: 0.076, col: coat, w: [f(1), 0.5, f(2), 0.5] },
          { p: [fx, 0.4, 0.388], rx: 0.064, ry: 0.066, col: sock, w: [f(1), 0.2, f(2), 0.8] },
          { p: [fx, 0.28, 0.388], rx: 0.054, ry: 0.056, col: sock, w: f(2) },
          { p: [fx, 0.18, 0.39], rx: 0.06, ry: 0.064, col: sock, w: [f(2), 0.6, f(3), 0.4] },
          { p: [fx, 0.12, 0.4], rx: 0.056, ry: 0.06, col: sock, w: [f(2), 0.2, f(3), 0.8] },
          { p: [fx, 0.085, 0.412], rx: 0.062, ry: 0.066, col: sock, w: f(3) },
          { p: [fx, 0.08, 0.414], rx: 0.07, ry: 0.076, col: hoof, w: f(3) },
          { p: [fx, 0.0, 0.43], rx: 0.086, ry: 0.092, col: hoof, w: f(3) },
          { p: [fx, 0.0, 0.43], rx: 0.01, ry: 0.01, col: hoof, w: f(3) },
        ].map(chunky),
        8,
      );
      B.tube(
        [
          { p: [hx * 0.6, 1.18, -0.45], rx: 0.03, ry: 0.05, col: coat, w: 'hind' },
          { p: [hx * 0.9, 1.1, -0.45], rx: 0.12, ry: 0.19, col: coat, w: ['hind', 0.7, h(0), 0.3] },
          { p: [hx, 0.96, -0.4], rx: 0.135, ry: 0.185, col: coat, w: ['hind', 0.35, h(0), 0.65] },
          { p: [hx, 0.85, -0.335], rx: 0.115, ry: 0.145, col: coat, w: [h(0), 0.7, h(1), 0.3] },
          { p: [hx, 0.77, -0.325], rx: 0.098, ry: 0.118, col: coat, w: [h(0), 0.3, h(1), 0.7] },
          { p: [hx, 0.64, -0.42], rx: 0.082, ry: 0.094, col: coat, w: h(1) },
          { p: [hx, 0.52, -0.515], rx: 0.068, ry: 0.078, col: coat, w: [h(1), 0.75, h(2), 0.25] },
          { p: [hx, 0.47, -0.548], rx: 0.066, ry: 0.078, col: coat, w: [h(1), 0.5, h(2), 0.5] },
          { p: [hx, 0.41, -0.54], rx: 0.06, ry: 0.066, col: sock, w: [h(1), 0.2, h(2), 0.8] },
          { p: [hx, 0.29, -0.52], rx: 0.054, ry: 0.057, col: sock, w: h(2) },
          { p: [hx, 0.18, -0.502], rx: 0.06, ry: 0.064, col: sock, w: [h(2), 0.6, h(3), 0.4] },
          { p: [hx, 0.12, -0.49], rx: 0.056, ry: 0.06, col: sock, w: [h(2), 0.2, h(3), 0.8] },
          { p: [hx, 0.085, -0.478], rx: 0.062, ry: 0.066, col: sock, w: h(3) },
          { p: [hx, 0.08, -0.476], rx: 0.07, ry: 0.076, col: hoof, w: h(3) },
          { p: [hx, 0.0, -0.46], rx: 0.086, ry: 0.092, col: hoof, w: h(3) },
          { p: [hx, 0.0, -0.46], rx: 0.01, ry: 0.01, col: hoof, w: h(3) },
        ].map(chunky),
        8,
      );
    }
    // tail: the dock, then hair that falls in a plume
    B.tube(
      [
        [1.17, -0.68, 0.035, 'hind'],
        [1.15, -0.73, 0.055, 'tail'],
        [1.08, -0.8, 0.075, 'tail'],
        [0.94, -0.845, 0.098, mix('tail', 'tail2', 0.5)],
        [0.78, -0.87, 0.105, 'tail2'],
        [0.62, -0.88, 0.098, mix('tail2', 'tail3', 0.5)],
        [0.46, -0.878, 0.075, 'tail3'],
        [0.34, -0.87, 0.04, 'tail3'],
        [0.29, -0.865, 0.008, 'tail3'],
      ].map(([y, z, r, w]) => ({ p: [0, y, z], rx: r * 0.9, ry: r, col: mane, w })),
      8,
    );
  }

  // neck: deep where it leaves the shoulders, a crest along the top
  const NECK = [
    [0.98, 0.47, 0.2, 0.25, 'chest'],
    [1.12, 0.5, 0.185, 0.24, mix('chest', 'neck', 0.6)],
    [1.26, 0.545, 0.16, 0.205, 'neck'],
    [1.4, 0.6, 0.142, 0.18, mix('neck', 'neck2', 0.5)],
    [1.54, 0.655, 0.13, 0.16, 'neck2'],
    [1.66, 0.705, 0.122, 0.148, mix('neck2', 'head', 0.5)],
    [1.74, 0.735, 0.1, 0.12, 'head'],
  ];
  B.tube(NECK.map(([y, z, rx, ry, w]) => ({ p: [0, y, z], rx, ry, col: coat, w })).slice(headOnly ? 1 : 0), 10);
  // mane: a ridge on the crest and locks that fall to the right
  const crest = NECK.slice(1).map(([y, z, , ry, w]) => ({ p: [0, y + ry * 0.42 + 0.02, z - ry * 0.86], rx: 0.05, ry: 0.07, col: mane, w }));
  crest.unshift({ ...crest[0], p: [0, crest[0].p[1] - 0.08, crest[0].p[2] - 0.02], rx: 0.01, ry: 0.01 });
  crest.push({ ...crest[crest.length - 1], p: [0, 1.83, 0.7], rx: 0.02, ry: 0.02 });
  B.tube(crest, 6);
  NECK.slice(1, 6).forEach(([y, z, rx, ry, w], i) => {
    B.blob([-rx * 0.62, y + ry * 0.2, z - ry * 0.62], [0.035, 0.13 - i * 0.008, 0.075], mane, w, { seg: 6, rot: [0.5, 0, 0.42] });
  });

  // head, in its own frame: +Z runs down the face to the muzzle
  const face = (z) => (z > 0.31 ? muzzle : coat);
  B.tube(
    [
      [-0.17, 0.02, 0.03, 0.03],
      [-0.13, 0.02, 0.115, 0.125],
      [-0.03, 0.012, 0.16, 0.172],
      [0.08, 0.0, 0.15, 0.158],
      [0.2, -0.018, 0.122, 0.126],
      [0.3, -0.04, 0.112, 0.108],
      [0.37, -0.05, 0.116, 0.105],
      [0.43, -0.058, 0.1, 0.09],
      [0.468, -0.062, 0.06, 0.055],
      [0.478, -0.064, 0.003, 0.003],
    ].map(([z, cy, rx, ry]) => ({ p: [0, cy, z], rx, ry, col: face(z), w: 'head' })),
    12,
    { m: headM },
  );
  // lower jaw
  B.tube(
    [
      [-0.03, -0.1, 0.02, 0.02],
      [0.0, -0.12, 0.1, 0.06],
      [0.14, -0.125, 0.085, 0.05],
      [0.3, -0.13, 0.075, 0.04],
      [0.4, -0.128, 0.065, 0.035],
      [0.445, -0.12, 0.01, 0.01],
    ].map(([z, cy, rx, ry]) => ({ p: [0, cy, z], rx, ry, col: face(z + 0.02), w: z < 0.01 ? 'head' : 'jaw' })),
    8,
    { m: headM },
  );
  const hm = { m: headM };
  if (blaze) B.blob([0, 0.128, 0.17], [0.042, 0.03, 0.2], '#fff6ea', 'head', { ...hm, rot: [0.12, 0, 0] });
  for (const s of [1, -1]) {
    const ear = s > 0 ? 'earL' : 'earR';
    B.blob([0.149 * s, 0.05, 0.06], [0.03, 0.044, 0.044], eyeC, 'head', hm);
    B.blob([0.172 * s, 0.07, 0.078], [0.009, 0.012, 0.012], '#ffffff', 'head', { ...hm, seg: 5 });
    if (lashes) B.blob([0.168 * s, 0.098, 0.07], [0.012, 0.01, 0.05], eyeC, 'head', { ...hm, seg: 5, rot: [0, 0, -0.5 * s] });
    B.blob([0.06 * s, -0.035, 0.456], [0.022, 0.026, 0.016], shade(muzzle, 0.45), 'head', { ...hm, seg: 6 });
    // ears: a cone that opens to the front, on its own bone
    B.tube(
      [
        { p: [0.085 * s, 0.12, -0.07], rx: 0.05, ry: 0.04, col: coat, w: mix('head', ear, 0.4) },
        { p: [0.095 * s, 0.2, -0.075], rx: 0.048, ry: 0.036, col: coat, w: ear },
        { p: [0.108 * s, 0.29, -0.08], rx: 0.026, ry: 0.02, col: coat, w: ear },
        { p: [0.114 * s, 0.335, -0.082], rx: 0.004, ry: 0.004, col: coat, w: ear },
      ],
      6,
      hm,
    );
    B.blob([0.1 * s, 0.215, -0.048], [0.026, 0.07, 0.012], shade(muzzle, 0.82), ear, { ...hm, seg: 5 });
  }
  // forelock between the ears
  B.blob([0, 0.175, 0.0], [0.085, 0.05, 0.11], mane, 'head', hm);
  B.blob([0.02, 0.15, 0.1], [0.05, 0.03, 0.09], mane, 'head', hm);

  let saddleRange = null;
  if (tack === 'saddle' && !headOnly) {
    // saddle pad and flaps follow the barrel's curve; the girth goes all the way round
    // (their rings sit on the barrel's own 14 steps round, so they never cut into it)
    const STEP = (Math.PI * 2) / 14;
    const shell = (z0, z1, j0, j1, k, col, n = 5, w = 'body') => {
      const rings = [];
      for (let i = 0; i <= n; i++) {
        const z = z0 + ((z1 - z0) * i) / n;
        const [cy, rx, ry] = bodyAt(z);
        rings.push({ p: [0, cy, z], rx: rx * k, ry: ry * k, col, w });
      }
      B.tube(rings, j1 - j0, { a0: j0 * STEP, a1: j1 * STEP });
    };
    shell(-0.32, 0.3, 1, 6, 1.035, pad);
    shell(0.1, 0.17, 0, 14, 1.03, leather, 1, ['body', 0.55, 'belly', 0.45]);
    const s0 = B.n;
    shell(-0.12, 0.15, 0, 2, 1.07, shade(saddle, 0.85), 3);
    shell(-0.12, 0.15, 5, 7, 1.07, shade(saddle, 0.85), 3);
    const s1 = B.n;
    // the seat: pommel in front, a dip to sit in, cantle behind
    B.tube(
      [
        [-0.3, 1.36, 0.004, 0.004],
        [-0.28, 1.385, 0.17, 0.06],
        [-0.2, 1.365, 0.215, 0.06],
        [-0.04, 1.345, 0.2, 0.055],
        [0.1, 1.35, 0.17, 0.055],
        [0.2, 1.375, 0.12, 0.07],
        [0.245, 1.385, 0.004, 0.004],
      ].map(([z, cy, rx, ry]) => ({ p: [0, cy, z], rx, ry, col: saddle, w: 'body' })),
      10,
    );
    saddleRange = [s0, s1, B.n];
    const box = new THREE.Matrix4();
    for (const s of [1, -1]) {
      // stirrup leather and iron: short, the rider's legs are
      B.geo(new THREE.BoxGeometry(0.014, 0.17, 0.045), box.makeRotationZ(0.5 * s).setPosition(0.235 * s, 1.275, -0.07), leather, 'body');
      B.geo(new THREE.TorusGeometry(0.06, 0.013, 5, 12), box.makeRotationY(0.2 * s).setPosition(0.275 * s, 1.165, -0.07), '#cfd3d6', 'body');
      // bridle cheek strap, bit ring and a rein to the rider's hands (it stretches between head and body)
      B.geo(new THREE.BoxGeometry(0.012, 0.03, 0.3), new THREE.Matrix4().makeRotationY(-0.13 * s).setPosition(0.136 * s, -0.03, 0.13).premultiply(headM), leather, 'head');
      B.geo(new THREE.TorusGeometry(0.028, 0.008, 4, 10), new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0.118 * s, -0.085, 0.3).premultiply(headM), '#cfd3d6', 'head');
      const bit = new THREE.Vector3(0.122 * s, -0.085, 0.3).applyMatrix4(headM);
      const hand = [0.1 * s, 1.52, 0.26];
      const rein = [];
      for (let i = 0; i <= 5; i++) {
        const k = i / 5;
        rein.push({ p: [bit.x + (hand[0] - bit.x) * k, bit.y + (hand[1] - bit.y) * k - Math.sin(k * Math.PI) * 0.07, bit.z + (hand[2] - bit.z) * k], rx: 0.011, ry: 0.011, col: leather, w: k < 0.01 ? 'head' : ['head', (1 - k) ** 1.5, 'body', 1 - (1 - k) ** 1.5] });
      }
      B.tube(rein, 4, { side: [0, 1, 0] });
    }
    // noseband and the strap behind the ears
    B.geo(new THREE.TorusGeometry(0.118, 0.011, 5, 16), new THREE.Matrix4().makeScale(1, 0.95, 1).setPosition(0, -0.04, 0.275).premultiply(headM), leather, 'head');
    B.geo(new THREE.TorusGeometry(0.168, 0.011, 5, 16), new THREE.Matrix4().makeRotationX(0.3).setPosition(0, 0.0, -0.06).premultiply(headM), leather, 'head');
  }

  const geometry = B.build();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66 });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const root = new THREE.Group();
  root.add(bones.body, mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(list));
  // The pose never leaves this ball, so the culling test need not follow the bones
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0.1), 1.9);
  mesh.boundingSphere = geometry.boundingSphere.clone();
  geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-1.2, -0.3, -1.6), new THREE.Vector3(1.2, 2.6, 1.8));
  mesh.boundingBox = geometry.boundingBox.clone();
  const seat = new THREE.Group();
  seat.position.set(SEAT[0], SEAT[1] - 1.0, SEAT[2]);
  bones.body.add(seat);

  // Recolour the saddle (the race gives each rider their own)
  const setSaddle = (col) => {
    if (!saddleRange) return;
    const c = new THREE.Color(col);
    const flap = c.clone().multiplyScalar(0.85);
    const a = geometry.attributes.color;
    for (let i = saddleRange[0]; i < saddleRange[2]; i++) {
      const u = i < saddleRange[1] ? flap : c;
      a.setXYZ(i, u.r, u.g, u.b);
    }
    a.needsUpdate = true;
  };
  return { root, mesh, bones, seat, setSaddle, tris: geometry.index.count / 3 };
}
