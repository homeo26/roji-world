// The models of chapter 4, The Bedroom and the Wardrobe: quilt, pillows, headboard shelf, wardrobe and
// shirts, laundry basket and sock bundle, crib and star mobile, the gift and the nightstand. Primitives
// only, the game's warm palette, canvas-drawn cloth. Nothing here has a collider: the level file owns those.

import * as THREE from 'three';
import * as util from '../../util.js';
import { pillowGeo, starGeo } from '../../places/home/kit.js';
import { fuse } from '../merge.js';

export const M = (c, o) => (typeof c === 'string' ? util.mat(c, o || { rough: 0.9 }) : c);
const mk = (geo, c, x = 0, y = 0, z = 0, o) => {
  if (!o) {
    // small things cast no shadow: theirs are specks, and each is a draw call in the shadow pass
    geo.computeBoundingSphere();
    o = { cast: geo.boundingSphere.radius >= 1.3 };
  }
  const m = util.mesh(geo, M(c), o);
  m.position.set(x, y, z);
  return m;
};
export const box = (w, h, d, c, x, y, z, o) => mk(new THREE.BoxGeometry(w, h, d), c, x, y, z, o);
export const cyl = (rt, rb, h, c, x, y, z, seg = 12) => mk(new THREE.CylinderGeometry(rt, rb, h, seg), c, x, y, z);
export const ball = (r, c, x, y, z, seg = 12) => mk(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7)), c, x, y, z);
const STEEL = util.mat('#dfe5ea', { rough: 0.3, metal: 0.5 });
const grp = (...kids) => {
  const g = new THREE.Group();
  g.add(...kids);
  return g;
};

// Materials made for one run of the chapter (not the game's shared ones): the level disposes them
export const owned = [];
const own = (m) => (owned.push(m), m);

export const C = {
  wood: '#c79a6b',
  woodDark: '#9a6f48',
  woodPale: '#e3c39a',
  cream: '#fff3e2',
  white: '#ffffff',
  pink: '#f6b6c4',
  rose: '#ef8fa5',
  red: '#ef6b5e',
  mint: '#bfe3cf',
  sky: '#a9d5ea',
  butter: '#f8e2a0',
  lilac: '#cdb8ea',
  navy: '#3d4a78',
  lint: '#d9d5cf',
  fur: '#f0a04b',
};
const SHIRTS = [C.sky, C.pink, C.butter, C.white, C.lilac];

// ------------------------------------------------------------------ cloth textures
function tex(L, size, draw, rx = 1, ry = 1) {
  const t = util.canvasTexture(size, size, draw);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  L.own(t);
  return t;
}
export function materials(L) {
  const quilt = tex(L, 256, (x, W) => {
    const cols = ['#f9c9d3', '#fbe3b4', '#cfe6d2', '#f7b4c2', '#fdf1dc', '#c9dff0', '#f4a9b8', '#fde8c4'];
    const n = 4;
    const s = W / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        x.fillStyle = cols[(i * 3 + j * 5) % cols.length];
        x.fillRect(i * s, j * s, s, s);
        x.strokeStyle = 'rgba(255,255,255,0.9)';
        x.setLineDash([6, 6]);
        x.lineWidth = 2;
        x.strokeRect(i * s + 5, j * s + 5, s - 10, s - 10);
        x.setLineDash([]);
        x.fillStyle = 'rgba(255,255,255,0.55)';
        x.beginPath();
        x.arc(i * s + s / 2, j * s + s / 2, 5, 0, 7);
        x.fill();
      }
  });
  const weave = tex(L, 128, (x, W) => {
    x.fillStyle = '#c99a5e';
    x.fillRect(0, 0, W, W);
    const s = W / 8;
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) {
        x.fillStyle = (i + j) % 2 ? '#e0b77a' : C.wood;
        if ((i + j) % 2) x.fillRect(i * s + 1, j * s + 3, s - 2, s - 6);
        else x.fillRect(i * s + 3, j * s + 1, s - 6, s - 2);
      }
  });
  const wrap = tex(L, 128, (x, W) => {
    x.fillStyle = '#f7b4c2';
    x.fillRect(0, 0, W, W);
    x.fillStyle = '#ffffff';
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      x.beginPath();
      x.arc(i * 32 + (j % 2 ? 24 : 8), j * 32 + 16, 5, 0, 7);
      x.fill();
    }
  });
  const m = {
    quilt: L.own(util.umat('#ffffff', { map: quilt, rough: 0.95 })),
    weave: L.own(util.umat('#ffffff', { map: weave, rough: 0.95 })),
    wrap: L.own(util.umat('#ffffff', { map: wrap, rough: 0.8 })),
  };
  return m;
}
// A box whose cloth pattern keeps its size whatever the box's size
function clothBox(w, h, d, mat, per = 5) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const big = Math.max(w, d) / per;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / per), uv.getY(i) * (i >= 8 && i < 16 ? d / per : big));
  return util.mesh(g, mat);
}

// ------------------------------------------------------------------ the bed
export function quiltBlock(mat, x0, x1, z0, z1, top, deep = 2.4) {
  const m = clothBox(x1 - x0, deep, Math.abs(z1 - z0), mat);
  m.position.set((x0 + x1) / 2, top - deep / 2, (z0 + z1) / 2);
  return m;
}
// A fold of quilt lying across the bed: a half barrel. Scale its y to press it flat.
export function ridge(mat, wide, r, deep) {
  const g = new THREE.CylinderGeometry(r, r, wide, 14, 1, false, 0, Math.PI);
  g.rotateZ(Math.PI / 2);
  g.scale(1, 1, deep / (2 * r));
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.2, uv.getY(i) * (wide / 5));
  return grp(util.mesh(g, mat));
}
// A flap of quilt hinged along its near edge: stands up, or lies flat as a bridge toward -z
export function flap(mat, wide, len) {
  const g = new THREE.Group();
  const m = clothBox(wide, 0.34, len, mat, 4);
  m.position.set(0, -0.17, -len / 2);
  g.add(m);
  return g;
}
export function button(color = C.red) {
  const g = grp(cyl(0.34, 0.34, 0.12, color, 0, 0.06, 0, 14), cyl(0.07, 0.07, 1.25, C.cream, 0, 0.62, 0, 6), ball(0.14, color, 0, 1.3, 0, 8));
  return g;
}
export function peg(color = C.red) {
  return grp(cyl(0.06, 0.08, 0.5, C.woodPale, 0, 0.25, 0, 6), ball(0.13, color, 0, 0.55, 0, 8));
}
export function hook() {
  const t = mk(new THREE.TorusGeometry(0.2, 0.05, 6, 12, Math.PI * 1.4), STEEL);
  return grp(t);
}
export function safetyPin(h = 2.2) {
  const steel = STEEL;
  return grp(cyl(0.07, 0.07, h, steel, -0.25, h / 2, 0, 6), cyl(0.07, 0.07, h, steel, 0.25, h / 2, 0, 6), ball(0.22, C.red, 0, h + 0.05, 0, 8), mk(new THREE.TorusGeometry(0.25, 0.07, 6, 10, Math.PI), steel, 0, 0.1, 0));
}
export function pillow(w, h, d, color = C.white) {
  return grp(mk(pillowGeo(w, h * 2, d, 18), color, 0, 0, 0));
}
export function earring() {
  return grp(ball(0.2, C.white, 0, 0, 0, 10), mk(new THREE.TorusGeometry(0.16, 0.03, 6, 12), '#e9c46a', 0, 0.3, 0));
}
export function headboard(x0, x1, z0, z1, top) {
  const g = new THREE.Group();
  const w = x1 - x0;
  g.add(box(w, top, z0 - z1, C.woodPale, (x0 + x1) / 2, top / 2, (z0 + z1) / 2));
  g.add(box(w + 0.6, 0.5, z0 - z1 + 0.5, C.wood, (x0 + x1) / 2, top - 0.25, (z0 + z1) / 2));
  for (let x = x0 + 2; x < x1 - 1; x += 3.4) g.add(ball(0.32, C.woodDark, x, top - 2.2, z0 + 0.05, 8));
  g.add(box(w + 1, 9, 0.8, C.wood, (x0 + x1) / 2, top + 4.5, z1 - 0.4));
  return g;
}
export function clock() {
  const g = new THREE.Group();
  const body = cyl(1.7, 1.7, 0.9, C.mint, 0, 1.9, 0, 20);
  body.rotation.x = Math.PI / 2;
  const face = cyl(1.4, 1.4, 0.92, C.cream, 0, 1.9, 0.02, 20);
  face.rotation.x = Math.PI / 2;
  g.add(body, face, box(0.1, 1, 0.06, C.navy, 0, 2.3, 0.5), box(0.7, 0.1, 0.06, C.navy, 0.3, 1.9, 0.5), ball(0.4, C.red, -1.1, 3.6, 0), ball(0.4, C.red, 1.1, 3.6, 0), cyl(0.12, 0.12, 0.6, C.woodDark, -1, 0.3, 0), cyl(0.12, 0.12, 0.6, C.woodDark, 1, 0.3, 0));
  return g;
}
export function books(w, h, d) {
  const cols = [C.sky, C.rose, C.butter];
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    g.add(box(w - i * 0.3, h / 3 - 0.04, d - 0.1 - i * 0.2, cols[i], (i - 1) * 0.12, (h / 3) * (i + 0.5), 0));
    g.add(box(w - i * 0.3 - 0.3, h / 3 - 0.3, d + 0.02 - i * 0.2, C.cream, (i - 1) * 0.12 + 0.2, (h / 3) * (i + 0.5), 0));
  }
  return g;
}
export function knob(h) {
  return grp(cyl(0.9, 1.1, h - 1.2, C.wood, 0, (h - 1.2) / 2, 0, 14), ball(1.75, C.woodDark, 0, h - 1.72, 0, 16), cyl(1.3, 1.3, 0.08, C.wood, 0, h - 0.03, 0, 16));
}
// A strip of cloth that reads as stairs when unfolded: n boards in one instanced mesh (one draw call).
// put(i, x, y, z, sx, sy, sz) places a board, done() sends them to the GPU.
const DUMMY = new THREE.Object3D();
export function stair(n, color) {
  const g = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), util.mat(color, { rough: 0.95 }), n);
  g.castShadow = g.receiveShadow = true;
  g.userData.live = true;
  return {
    g,
    put(i, x, y, z, sx, sy, sz) {
      DUMMY.position.set(x, y, z);
      DUMMY.scale.set(sx, sy, sz);
      DUMMY.updateMatrix();
      g.setMatrixAt(i, DUMMY.matrix);
    },
    done() {
      g.instanceMatrix.needsUpdate = true;
      if (g.computeBoundingSphere) g.computeBoundingSphere();
      else g.frustumCulled = false;
    },
  };
}

// ------------------------------------------------------------------ the wardrobe
export function shirt(i = 0, hang = 4.2) {
  const c = SHIRTS[i % SHIRTS.length];
  const g = new THREE.Group();
  g.add(box(3, hang, 0.3, c, 0, -hang / 2 - 0.5, 0));
  const sl = Math.max(2.6, hang * 0.42);
  const l = box(1, sl, 0.28, c, -1.75 - sl * 0.1, -sl / 2 - 0.6, 0);
  l.rotation.z = -0.2;
  const r = box(1, sl, 0.28, c, 1.75 + sl * 0.1, -sl / 2 - 0.6, 0);
  r.rotation.z = 0.2;
  g.add(l, r, box(1.1, 0.4, 0.34, C.white, 0, -0.5, 0));
  g.add(hanger());
  return g;
}
export function hanger() {
  const steel = STEEL;
  const bar = box(3.3, 0.12, 0.12, C.woodPale, 0, -0.4, 0);
  const hookM = mk(new THREE.TorusGeometry(0.22, 0.05, 6, 12, Math.PI * 1.5), steel, 0, 0.12, 0);
  const h = grp(bar, hookM, cyl(0.05, 0.05, 0.4, steel, 0, -0.2, 0, 6));
  fuse(h);
  return h;
}
export function wardrobe(z0, z1, half, top) {
  const g = new THREE.Group();
  const len = z0 - z1;
  const zc = (z0 + z1) / 2;
  g.add(box(0.8, top, len, C.wood, -half - 0.4, top / 2, zc), box(0.8, top, len, C.wood, half + 0.4, top / 2, zc));
  for (let z = z0 - 3; z > z1; z -= 6) g.add(box(0.1, top - 2, 3.4, C.woodPale, -half + 0.06, top / 2, z), box(0.1, top - 2, 3.4, C.woodPale, half - 0.06, top / 2, z));
  for (const x of [-6.5, 0, 6.5]) {
    const rail = cyl(0.22, 0.22, len, STEEL, x, top - 2, zc, 10);
    rail.rotation.x = Math.PI / 2;
    g.add(rail);
  }
  g.add(box(half * 2 + 1.6, 1, 1.2, C.woodDark, 0, top + 0.5, z0 - 0.2));
  return g;
}
export function doorLeaf(w, h, side) {
  const g = new THREE.Group();
  g.add(box(w, h, 0.5, C.wood, (side * w) / 2, h / 2, 0), box(w - 1.6, h - 2, 0.56, C.woodPale, (side * w) / 2, h / 2, 0));
  g.userData.live = true;
  return g;
}
export function handle() {
  const brass = util.mat('#e9c46a', { rough: 0.35, metal: 0.5 });
  const g = grp(cyl(0.3, 0.3, 0.5, brass, 0, 0, 0.2, 10), box(1.8, 0.36, 0.36, brass, -0.7, 0, 0.5));
  g.children[0].rotation.x = Math.PI / 2;
  g.userData.live = true;
  return g;
}
export function hairbrush() {
  const g = new THREE.Group();
  g.add(box(1.5, 0.5, 3, C.rose, 0, 0.25, 0), box(0.7, 0.4, 2.6, C.rose, 0, 0.22, 2.7));
  for (let i = -2; i <= 2; i++) for (let j = -4; j <= 4; j += 2) g.add(cyl(0.05, 0.05, 0.5, C.cream, i * 0.28, 0.7, j * 0.3, 5));
  fuse(g);
  g.userData.live = true;
  return g;
}
export function shoeBox(w, h, d, color = C.butter) {
  return grp(box(w, h - 0.5, d, color, 0, (h - 0.5) / 2, 0), box(w + 0.3, 0.5, d + 0.3, C.cream, 0, h - 0.25, 0), box(2.4, 0.9, 0.06, C.white, 0, h * 0.5, d / 2 + 0.02));
}
export function hatBox(w, h, d) {
  const g = grp(box(w, h - 0.6, d, C.lilac, 0, (h - 0.6) / 2, 0), box(w + 0.3, 0.6, d + 0.3, C.lilac, 0, h - 0.3, 0));
  for (let x = -w / 2 + 1; x < w / 2; x += 2) g.add(box(0.5, h - 0.6, 0.06, C.cream, x, (h - 0.6) / 2, d / 2 + 0.02));
  return g;
}
export function boot() {
  return grp(box(1.6, 0.9, 3.2, C.woodDark, 0, 0.45, 0), box(1.5, 2.2, 1.5, C.woodDark, 0, 1.6, -0.8), box(1.7, 0.2, 3.3, C.woodDark, 0, 0.1, 0));
}
export function trouser(drop = 6) {
  // hangs from a hanger by a long strap; `sack(k)` gathers the leg into a weighted sack
  const g = new THREE.Group();
  const leg = box(1.2, 4.6, 0.5, C.navy, 0, -2.3 - drop, 0);
  const bag = ball(1, C.navy, 0, -3.4 - drop, 0, 10);
  bag.scale.set(0.01, 0.01, 0.01);
  g.add(leg, bag, box(0.4, drop, 0.3, C.navy, 0, -drop / 2 - 0.3, 0), hanger());
  g.userData.live = true;
  return {
    g,
    sack(k) {
      leg.scale.y = 1 - k * 0.45;
      leg.position.y = -drop - 2.3 * (1 - k * 0.45);
      const s = Math.max(0.01, k);
      bag.scale.set(s, s * 0.9, s);
      bag.position.y = -drop - 2.6 + (1 - k) * 0.5;
    },
  };
}
// A short coat on a long strap, low enough that the camera looks over it; its pocket is a place to stand
export function coat(drop = 5.6) {
  const g = new THREE.Group();
  g.add(box(4.4, 5, 0.6, C.wood, 0, -6.55 - drop, 0), box(3, 1.9, 0.3, C.woodDark, 0.1, -7.4 - drop, 1.75), box(3, 0.16, 1.7, C.woodDark, 0.1, -8.4 - drop, 0.9), box(1.3, 0.5, 0.7, C.cream, 0, -4.2 - drop, 0), box(0.16, 3.6 + drop, 0.16, C.woodDark, 0, -(3.6 + drop) / 2 - 0.4, 0), hanger());
  return g;
}
export function ticket() {
  return grp(box(0.7, 0.4, 0.04, C.butter, 0, 0, 0), box(0.5, 0.06, 0.05, C.red, 0, 0.08, 0), box(0.3, 0.05, 0.05, C.navy, -0.08, -0.06, 0));
}

// ------------------------------------------------------------------ the laundry basket and the bundle
export function basket(mats, half, z0, z1, y0, y1, wallTop) {
  const g = new THREE.Group();
  const len = z0 - z1;
  const zc = (z0 + z1) / 2;
  const side = (x) => {
    const m = clothBox(1, wallTop, len, mats.weave, 2.2);
    m.position.set(x, wallTop / 2, zc);
    return m;
  };
  g.add(side(-half - 0.5), side(half + 0.5));
  const back = clothBox(half * 2 + 2, wallTop, 1, mats.weave, 2.2);
  back.position.set(0, wallTop / 2, z0 + 0.5);
  g.add(back);
  // the liner: flat, then up the slope, then flat again at the top
  const zs0 = -146;
  const zs1 = -186;
  const run = Math.hypot(zs0 - zs1, y1 - y0);
  const liner = box(half * 2, 0.2, run, C.cream, 0, (y0 + y1) / 2 - 0.02, (zs0 + zs1) / 2);
  liner.rotation.x = -Math.atan2(y1 - y0, zs0 - zs1);
  g.add(liner, box(half * 2, y0, len, C.woodPale, 0, y0 / 2 - 0.01, zc), box(half * 2, y1, zs1 - z1, C.cream, 0, y1 / 2 - 0.01, (zs1 + z1) / 2));
  return g;
}
export function sock(c = C.sky) {
  const s = grp(box(0.5, 1.3, 0.45, c, 0, 0.65, 0), box(0.5, 0.45, 1, c, 0, 0.22, 0.4), box(0.56, 0.24, 0.51, c, 0, 1.2, 0));
  fuse(s);
  return s;
}
export function bundle() {
  const g = new THREE.Group();
  const cols = [C.lint, C.lint, C.sky, C.rose, C.lint, C.sky, C.rose];
  g.add(ball(1.5, C.lint, 0, 0, 0, 14));
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const b = i * 1.3;
    const m = ball(0.6 + (i % 3) * 0.14, cols[i % cols.length], Math.sin(a) * Math.cos(b) * 1.15, Math.sin(b) * 1.15, Math.cos(a) * Math.cos(b) * 1.15, 8);
    g.add(m);
  }
  for (let i = 0; i < 6; i++) {
    const s = sock(cols[2 + (i % 2)]);
    const a = i * 1.05;
    s.position.set(Math.sin(a) * 1.5, Math.cos(a * 1.7) * 0.9, Math.cos(a) * 1.5);
    s.rotation.set(a, a * 2, a * 3);
    g.add(s);
  }
  fuse(g);
  g.userData.live = true;
  return g;
}
export function pile(w) {
  const g = new THREE.Group();
  const cols = [C.sky, C.rose, C.butter];
  for (let i = 0; i < 9; i++) g.add(ball(1.3, cols[i % 3], -w / 2 + 0.8 + (i * (w - 1.6)) / 8, 0.7 + (i % 3) * 0.7, (i % 2) * 0.6 - 0.3, 8));
  fuse(g);
  g.userData.live = true;
  return g;
}
export function dresser() {
  const g = new THREE.Group();
  g.add(box(7, 12, 6, C.woodPale, 0, 6, 0));
  for (const y of [2.4, 5.6]) g.add(box(0.2, 2.6, 5.2, C.wood, -3.55, y, 0), ball(0.3, C.woodDark, -3.75, y, 0, 8));
  return g;
}
export function drawer() {
  const g = grp(box(3.2, 0.3, 5.2, C.wood, 0, 0, 0), box(0.3, 2.6, 5.2, C.wood, -1.6, 1.2, 0), box(3, 2.2, 0.2, C.wood, 0, 1.1, 2.5), box(3, 2.2, 0.2, C.wood, 0, 1.1, -2.5), ball(0.3, C.woodDark, -1.85, 1.2, 0, 8));
  fuse(g);
  g.userData.live = true;
  return g;
}
export function mishmish() {
  const g = new THREE.Group();
  const head = ball(2.4, C.fur, 0, 0, 0, 16);
  head.scale.set(1.15, 0.95, 0.9);
  const earL = mk(new THREE.ConeGeometry(0.8, 1.4, 4), C.fur, -1.5, 2.1, 0);
  const earR = mk(new THREE.ConeGeometry(0.8, 1.4, 4), C.fur, 1.5, 2.1, 0);
  const eye = (x) => grp(ball(0.42, C.white, x, 0.4, 1.95, 10), ball(0.22, C.navy, x + 0.06, 0.4, 2.3, 8));
  g.add(head, earL, earR, eye(-0.9), eye(0.9), ball(0.2, C.rose, 0, -0.25, 2.25, 8), ball(0.75, C.cream, -0.5, -0.7, 1.75, 10), ball(0.75, C.cream, 0.5, -0.7, 1.75, 10));
  fuse(g);
  const paw = grp(ball(0.9, C.cream, 0, 0, 0, 10), cyl(0.65, 0.75, 3, C.fur, 0, 0, -1.8, 10));
  paw.children[1].rotation.x = Math.PI / 2;
  fuse(paw);
  g.userData.live = true;
  paw.userData.live = true;
  return { g, paw };
}

// ------------------------------------------------------------------ the crib and the mobile
export function crib(half, z0, z1, floor, top) {
  const g = new THREE.Group();
  const white = M(C.white);
  const zc = (z0 + z1) / 2;
  const len = z0 - z1;
  // the near rail the blanket hangs over is the level's own; these are the bars, the far rail and the posts
  for (let x = -half; x <= half + 0.01; x += 1.15) {
    g.add(cyl(0.16, 0.16, top - floor, white, x, (top + floor) / 2, z0, 8), cyl(0.16, 0.16, top - floor + 1.5, white, x, (top + floor) / 2 + 0.75, z1, 8));
  }
  for (let z = z0 - 1.15; z > z1; z -= 1.15) g.add(cyl(0.16, 0.16, top - floor, white, -half, (top + floor) / 2, z, 8), cyl(0.16, 0.16, top - floor, white, half, (top + floor) / 2, z, 8));
  g.add(box(half * 2 + 0.8, 0.7, 0.8, white, 0, top + 1.5 + 0.35, z1), box(0.8, 0.7, len, white, -half, top - 0.35, zc), box(0.8, 0.7, len, white, half, top - 0.35, zc));
  for (const x of [-half, half]) for (const z of [z0, z1]) g.add(cyl(0.45, 0.45, top + 2.4, white, x, (top + 2.4) / 2, z, 10), ball(0.6, white, x, top + 2.6, z, 10));
  // the mattress, a small pillow and a folded blanket: made, and waiting
  g.add(box(half * 2 - 0.4, 1.2, len - 0.4, C.cream, 0, floor + 3 - 0.6, zc), box(half * 2 - 0.3, 0.3, len - 0.3, C.butter, 0, floor + 3.02, zc));
  const pl = mk(pillowGeo(4.4, 1.2, 2.8, 14), C.white, 0, floor + 3.45, z1 + 2.6);
  g.add(pl, box(4, 0.5, 3, C.mint, -3, floor + 3.4, z0 - 3.2), box(4, 0.3, 3, C.cream, -3, floor + 3.8, z0 - 3.2));
  return g;
}
export function rail(w, top, floor) {
  const white = M(C.white);
  return grp(box(w, 0.7, 1.8, white, 0, top - 0.35, 0), box(w, top - floor - 0.7, 0.3, C.cream, 0, (top - 0.7 + floor) / 2, 0));
}
export function mobile(arm = 5, drop = 3.5) {
  const hub = grp(cyl(2.3, 2.3, 0.4, C.cream, 0, -0.2, 0, 20), cyl(0.12, 0.12, 14, C.cream, 0, 7, 0, 6), cyl(2.36, 2.36, 0.14, C.butter, 0, -0.34, 0, 20));
  const rotor = new THREE.Group();
  const cols = [C.butter, C.rose, C.sky, C.butter, C.rose];
  const sg = starGeo(0.9, 0.42, 0.3);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const armM = box(0.14, 0.14, arm, C.cream, (Math.sin(a) * arm) / 2, -0.6, (Math.cos(a) * arm) / 2);
    armM.rotation.y = a;
    const s = mk(sg, cols[i], Math.sin(a) * arm, -drop, Math.cos(a) * arm);
    s.rotation.y = a;
    rotor.add(armM, cyl(0.03, 0.03, drop - 1.2, C.white, Math.sin(a) * arm, -drop / 2 - 0.1, Math.cos(a) * arm, 4), s);
  }
  fuse(rotor);
  rotor.userData.live = true;
  return { hub, rotor };
}
export function bootee() {
  return grp(box(0.5, 0.4, 0.75, C.mint, 0, 0, 0.1), box(0.45, 0.6, 0.45, C.mint, 0, 0.35, -0.1), box(0.5, 0.14, 0.5, C.white, 0, 0.66, -0.1), ball(0.1, C.white, 0, 0.3, 0.45, 6));
}

// ------------------------------------------------------------------ the gift and the way out
export function gift(mats, w, h, d) {
  const g = new THREE.Group();
  const b = util.mesh(new THREE.BoxGeometry(w, h, d), mats.wrap);
  b.position.y = h / 2;
  g.add(b, box(w + 0.06, h + 0.04, 0.7, C.red, 0, h / 2, 0), box(0.7, h + 0.04, d + 0.06, C.red, 0, h / 2, 0));
  for (const s of [-1, 1]) {
    const loop = mk(new THREE.TorusGeometry(0.75, 0.22, 8, 14), C.red, s * 0.8, h + 0.6, 0);
    loop.rotation.set(Math.PI / 2, 0, s * 0.5);
    loop.scale.set(1, 1, 0.5);
    g.add(loop);
  }
  g.add(ball(0.4, C.red, 0, h + 0.35, 0, 8));
  return g;
}
export function nightstand(w, h, d) {
  const g = grp(box(w, h, d, C.wood, 0, h / 2, 0), box(w + 0.5, 0.5, d + 0.5, C.woodDark, 0, h - 0.25, 0));
  // a lamp at the back
  g.add(cyl(1, 1.3, 0.5, C.cream, w / 2 - 1.8, h + 0.25, -d / 2 + 1.8, 14), cyl(0.2, 0.2, 3.4, C.cream, w / 2 - 1.8, h + 2, -d / 2 + 1.8, 8), cyl(1.3, 2.1, 2.4, C.butter, w / 2 - 1.8, h + 4.6, -d / 2 + 1.8, 16));
  return g;
}
// The bedroom door ajar: the dark of the living room, a lamp left on, and a small moon
export function doorway() {
  const g = new THREE.Group();
  g.add(box(9, 22, 0.6, '#2c3358', 0, 11, 0, { cast: false }), box(1, 23, 1, C.cream, -5, 11.5, 0), box(1, 23, 1, C.cream, 5, 11.5, 0), box(11, 1, 1, C.cream, 0, 23, 0));
  const lamp = util.mesh(new THREE.CircleGeometry(1.6, 16), own(util.umat('#ffd98a', { emissive: '#ffc65a', ei: 0.9 })), { cast: false, receive: false });
  lamp.position.set(-1.6, 6, 0.34);
  const moon = util.mesh(new THREE.CircleGeometry(0.9, 16), own(util.umat('#fff6d8', { emissive: '#fff0b8', ei: 0.9 })), { cast: false, receive: false });
  moon.position.set(2.2, 16, 0.34);
  g.add(lamp, moon);
  return g;
}
export function ribbonArch() {
  const a = mk(new THREE.TorusGeometry(1.7, 0.22, 8, 18, Math.PI), C.red, 0, 0, 0);
  a.scale.z = 2.2;
  return grp(a);
}
// A soft glow ring on the floor: where a line's hanging end is hauled
export function haulRing() {
  const m = util.mesh(new THREE.TorusGeometry(1.2, 0.08, 6, 24), own(util.umat('#fff3e6', { emissive: '#ffd9c2', ei: 0.7 })), { cast: false, receive: false });
  m.rotation.x = Math.PI / 2;
  return m;
}

// ------------------------------------------------------------------ the ironing board and the toy shelf
export function ironingBoard(x0, x1, z0, z1, top) {
  const g = new THREE.Group();
  const w = x1 - x0;
  const len = z0 - z1;
  const xc = (x0 + x1) / 2;
  const zc = (z0 + z1) / 2;
  const steel = STEEL;
  g.add(box(w, 0.5, len, C.sky, xc, top - 0.25, zc), box(w + 0.4, 0.3, len + 0.4, C.white, xc, top - 0.6, zc));
  const nose = cyl(w / 2, w / 2, 0.5, C.sky, xc, top - 0.25, z0, 20);
  g.add(nose);
  for (const s of [-1, 1]) {
    const leg = cyl(0.3, 0.3, top * 1.5, steel, xc, top / 2 - 0.4, zc, 8);
    leg.rotation.x = s * 0.85;
    g.add(leg);
  }
  // a shirt laid out to be pressed
  g.add(box(6.4, 0.1, 9, C.white, xc, top + 0.05, z0 - 6.5, { cast: false }));
  for (const s of [-1, 1]) {
    const sl = box(1.8, 0.1, 6, C.white, xc + s * 3.6, top + 0.05, z0 - 5.6, { cast: false });
    sl.rotation.y = s * 0.3;
    g.add(sl);
  }
  for (let i = 0; i < 4; i++) g.add(cyl(0.22, 0.22, 0.08, C.sky, xc, top + 0.14, z0 - 3.2 - i * 1.6, 10));
  return g;
}
export function towels(w, h, d) {
  const cols = [C.butter, C.rose, C.mint, C.cream];
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) g.add(box(w - (i % 2) * 0.16, h / 4 - 0.05, d - (i % 2) * 0.2, cols[i], 0, (h / 4) * (i + 0.5), 0));
  return g;
}
export function starch() {
  return grp(cyl(1, 1, 4.2, C.white, 0, 2.1, 0, 14), cyl(1.02, 1.02, 1.2, C.sky, 0, 2, 0, 14), cyl(0.5, 0.7, 0.6, C.white, 0, 4.5, 0, 10), box(0.4, 0.3, 0.5, C.red, 0, 4.9, 0.2));
}
export function bigIron(w, h, d) {
  const g = new THREE.Group();
  const steel = STEEL;
  g.add(box(w + 0.3, 0.5, d + 0.3, steel, 0, 0.25, 0), box(w, h - 2, d, '#7fc8d8', 0, 0.5 + (h - 2) / 2, 0));
  g.add(box(w - 0.4, 0.5, d - 0.4, '#5fb0c2', 0, h - 0.25, 0), box(1, 1, 1, '#5fb0c2', 0, h - 1, d / 2 - 1.4), box(1, 1, 1, '#5fb0c2', 0, h - 1, -d / 2 + 1.4));
  g.add(cyl(0.7, 0.7, 0.3, C.red, 1.6, h + 0.15, 1.2, 12), cyl(0.9, 0.9, 0.2, C.cream, -1.4, h + 0.1, -2.6, 14));
  const cord = cyl(0.16, 0.16, 6, C.woodDark, 0, 1.4, d / 2 + 2.4, 6);
  cord.rotation.x = 1.1;
  g.add(cord);
  return g;
}
export function toyBlocks(w, h, d) {
  const cols = [C.sky, C.rose, C.butter, C.mint];
  const g = new THREE.Group();
  const n = 4;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w / n) * (i + 0.5);
    g.add(box(w / n - 0.08, h, d, cols[i], x, h / 2, 0), box(w / n - 0.9, h - 0.9, 0.06, C.cream, x, h / 2, d / 2 + 0.02), ball(0.55, cols[(i + 2) % 4], x, h / 2, d / 2 + 0.05, 8));
  }
  return g;
}
export function ringTower(h) {
  const cols = [C.red, C.butter, C.mint, C.sky, C.lilac];
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const r = 2.9 - i * 0.3;
    const t = mk(new THREE.TorusGeometry(r - 0.55, 0.58, 8, 18), cols[i], 0, 0.6 + i * ((h - 1) / 5), 0);
    t.rotation.x = Math.PI / 2;
    g.add(t);
  }
  g.add(cyl(0.6, 0.9, h, C.woodPale, 0, h / 2, 0, 10), cyl(2.6, 2.6, 0.3, C.cream, 0, h - 0.15, 0, 18));
  return g;
}
export function toyBox() {
  return grp(box(3.4, 4.4, 2.4, C.lilac, 0, 2.2, 0), box(2.4, 2.6, 0.06, C.sky, 0, 2.6, 1.22), ball(0.8, C.butter, 0, 2.4, 0.9, 10), ball(0.5, C.butter, 0, 3.4, 0.9, 10));
}
export function storybooks(w, h) {
  const cols = [C.sky, C.rose, C.butter, C.mint, C.lilac, C.red, C.cream];
  const g = new THREE.Group();
  let x = -w / 2;
  for (let i = 0; x < w / 2 - 0.4; i++) {
    const t = 1.3 + (i % 3) * 0.45;
    const hh = h - (i % 4) * 0.5;
    g.add(box(t - 0.06, hh, 1.1, cols[i % cols.length], x + t / 2, hh / 2, 0), box(t - 0.5, 0.5, 0.04, C.white, x + t / 2, hh * 0.7, 0.56));
    x += t;
  }
  return g;
}
// What stands on the dressing table: a jewellery box with its lid up, perfume bottles, a hand mirror, hair ties
export function vanity() {
  const g = new THREE.Group();
  const brass = util.mat('#e9c46a', { rough: 0.35, metal: 0.5 });
  g.add(box(7, 3.4, 6, C.rose, 2.5, 1.7, -5), box(7.2, 0.3, 6.2, C.rose, 2.5, 3.25, -5), box(1, 0.5, 0.2, brass, 2.5, 2, -1.95));
  const lid = box(7, 0.4, 5.6, C.rose, 2.5, 5.9, -8.2);
  lid.rotation.x = 1.25;
  g.add(lid, ball(0.42, C.white, 4.4, 3.75, -6.4, 10), mk(new THREE.TorusGeometry(0.34, 0.07, 6, 12), brass, 4.4, 3.5, -5.6));
  g.add(cyl(0.9, 0.9, 2.2, C.sky, -4.4, 1.1, -4.5, 12), cyl(0.3, 0.4, 0.8, brass, -4.4, 2.6, -4.5, 8), cyl(1.1, 0.8, 1.6, C.pink, -3.6, 0.8, -7.4, 12), ball(0.5, brass, -3.6, 2, -7.4, 8));
  const mirror = cyl(2, 2, 0.16, C.sky, -2.6, 0.1, 5.4, 20);
  g.add(mirror, mk(new THREE.TorusGeometry(2, 0.16, 6, 24), brass, -2.6, 0.12, 5.4), box(0.7, 0.2, 2.6, brass, -2.6, 0.1, 8.4));
  g.children[g.children.length - 2].rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const tie = mk(new THREE.TorusGeometry(0.5, 0.1, 6, 14), [C.red, C.sky, C.butter, C.mint][i], 3.6 + (i % 2) * 1.3, 0.1, 6 + i * 0.8);
    tie.rotation.x = Math.PI / 2;
    g.add(tie);
  }
  g.add(box(0.3, 0.1, 2.2, STEEL, 1, 0.06, 7.6), ball(0.36, STEEL, 1, 0.1, 8.9, 8));
  return g;
}

// ------------------------------------------------------------------ the chair, the drying rack, the cushions
export function chair(x0, x1, z0, z1, top) {
  const g = new THREE.Group();
  const w = x1 - x0;
  const len = z0 - z1;
  const xc = (x0 + x1) / 2;
  const zc = (z0 + z1) / 2;
  g.add(box(w, 0.8, len, C.wood, xc, top - 1, zc), box(w - 0.4, 0.6, len - 0.4, C.mint, xc, top - 0.3, zc));
  for (const x of [x0 + 0.6, x1 - 0.6]) for (const z of [z0 - 0.6, z1 + 0.6]) g.add(cyl(0.5, 0.4, top - 1, C.woodDark, x, (top - 1) / 2, z, 8));
  g.add(box(0.9, 11, len, C.wood, x1 + 0.45, top + 5.5, zc), box(0.5, 7, len - 2, C.mint, x1 - 0.1, top + 5, zc));
  // the arm, and what is draped over the back
  g.add(box(1.6, 0.6, len * 0.4, C.wood, x0 + 0.8, top + 3.1, z1 + len * 0.2), cyl(0.3, 0.3, 3, C.woodDark, x0 + 0.8, top + 1.5, z1 + 0.6, 8), cyl(0.3, 0.3, 3, C.woodDark, x0 + 0.8, top + 1.5, z1 + len * 0.4 - 0.4, 8));
  g.add(box(1.3, 6, 5, C.pink, x1 + 0.5, top + 8.4, zc + 2), box(1.4, 4, 3.4, C.sky, x1 + 0.5, top + 9.4, zc - 3));
  return g;
}
export function rack(x0, x1, z0, z1, top) {
  const g = new THREE.Group();
  const steel = STEEL;
  const w = x1 - x0;
  const xc = (x0 + x1) / 2;
  for (let z = z0; z >= z1 - 0.01; z -= 1.5) {
    const bar = cyl(0.14, 0.14, w + 1.4, steel, xc, top - 0.2, z, 6);
    bar.rotation.z = Math.PI / 2;
    g.add(bar);
  }
  for (const x of [x0 - 0.6, x1 + 0.6]) {
    const side = cyl(0.2, 0.2, z0 - z1 + 0.6, steel, x, top - 0.2, (z0 + z1) / 2, 6);
    side.rotation.x = Math.PI / 2;
    g.add(side);
    for (const s of [-1, 1]) {
      const leg = cyl(0.2, 0.2, top * 1.25, steel, x, top / 2 - 0.3, (z0 + z1) / 2, 6);
      leg.rotation.x = s * 0.62;
      g.add(leg);
    }
  }
  // a towel over the near bars, a sheet over the far ones, and the top bar with its socks
  g.add(box(w, 0.18, 5, C.mint, xc, top - 0.09, z0 - 2.5), box(w, 0.18, 6, C.butter, xc, top - 0.09, z1 + 5));
  g.add(box(w + 0.6, 0.5, 2, C.woodPale, xc, top + 3.15, z1 + 1), box(0.4, 3.4, 0.4, steel, x0 + 0.2, top + 1.7, z1 + 1), box(0.4, 3.4, 0.4, steel, x1 - 0.2, top + 1.7, z1 + 1));
  for (let i = 0; i < 4; i++) {
    const s = sock([C.sky, C.rose, C.lilac, C.red][i]);
    s.position.set(x0 + 1.4 + i * 1.8, top + 1.3, z1 + 2.1);
    g.add(s);
  }
  return g;
}
export function cushions(w, h) {
  const cols = [C.butter, C.sky, C.rose];
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) g.add(mk(pillowGeo(w / 3 - 0.1, h, 2.6, 14), cols[i], -w / 3 + (i * w) / 3, h / 2, 0));
  return g;
}

// ------------------------------------------------------------------ the window seat
// The window at the seat's far end: dusk outside, a curtain either side
export function windowEnd(x, y, z) {
  const g = new THREE.Group();
  g.add(box(9, 6, 0.2, '#f4b59a', x, y + 3, z, { cast: false }), box(9, 9, 0.2, '#7f8cc0', x, y + 10.5, z, { cast: false }));
  g.add(box(10, 0.6, 0.6, C.cream, x, y + 15.2, z + 0.2), box(0.5, 15, 0.5, C.cream, x, y + 7.5, z + 0.2), box(10, 0.5, 0.5, C.cream, x, y + 7.2, z + 0.2));
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) g.add(cyl(0.7, 0.9, 17, i % 2 ? C.lilac : C.lilac, x + s * (5.2 + i * 1.1), y + 7.5, z + 0.6 + (i % 2) * 0.4, 8));
  g.add(cyl(0.2, 0.2, 16, C.woodDark, x, y + 16.2, z + 0.8, 8));
  g.children[g.children.length - 1].rotation.z = Math.PI / 2;
  return g;
}
export function cactusRow(w, h) {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const x = -w / 2 + (w / 4) * (i + 0.5);
    g.add(cyl(0.68, 0.5, 1.2, '#d98a5f', x, 0.6, 0, 10), ball(0.62, '#8fc79a', x, 1.7, 0, 10), ball(0.5, '#8fc79a', x, h - 0.6, 0, 10), cyl(0.42, 0.5, h - 2.2, '#8fc79a', x, (h + 0.9) / 2, 0, 8), ball(0.16, C.rose, x, h - 0.05, 0, 6));
  }
  return g;
}
export function radio(w, h, d) {
  const g = grp(box(w, h, d, C.woodPale, 0, h / 2, 0), box(w - 0.6, h - 1.4, 0.1, C.cream, 0, h / 2 - 0.2, d / 2 + 0.03), cyl(0.9, 0.9, 0.2, C.woodDark, -1.4, h / 2 - 0.2, d / 2 + 0.1, 14), cyl(0.5, 0.5, 0.2, C.red, 1.6, h / 2 + 0.3, d / 2 + 0.1, 12), cyl(0.5, 0.5, 0.2, C.mint, 1.6, h / 2 - 0.9, d / 2 + 0.1, 12));
  for (const i of [2, 3, 4]) g.children[i].rotation.x = Math.PI / 2;
  return g;
}
