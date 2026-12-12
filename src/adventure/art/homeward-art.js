// The look of chapter 5: the living room at night, the sunroom, the garden path at dawn and the fountain,
// at thimble size.
//
// Every stretch is one group of plain-coloured primitives, baked into a few vertex-coloured meshes when it
// is finished (colorBake), so a whole stretch costs a handful of draw calls. Repeats (rug tufts, fairy-light
// bulbs, grass) are one InstancedMesh each. Only the things that move or change are left as their own small
// meshes, and those are handed back to the level.

import * as THREE from 'three';
import { box, rbox, cyl, sph, tor, mat, colorBake, canvasTexture, roundRect, FONT, heartGeo, pattern, texMat } from '../../places/home/kit.js';
import { umat, mesh } from '../../util.js';
import { makeCat } from '../../places/home/cat.js';

export const C = {
  night: '#2b2550',
  dawn: '#f6c89a',
  floor: '#6a533f',
  board: '#7d6148',
  rug: '#8f6f8c',
  rugDeep: '#6f5370',
  tuft: '#a984a6',
  sofa: '#5f6f8e',
  sofaDeep: '#4b5872',
  quilt: '#6d7fa0',
  throw: '#c98a7a',
  throwDeep: '#a66e60',
  wall: '#3b3360',
  skirt: '#4a4170',
  wood: '#7a5536',
  darkWood: '#5d3f28',
  glass: '#9fd6e8',
  steel: '#aeb8c2',
  brass: '#d7a657',
  vinyl: '#211d2e',
  label: '#e8c37a',
  tv: '#8fd9e8',
  fairy: '#ffd98a',
  leaf: '#5d9a5a',
  leafDeep: '#457a46',
  pot: '#b4714f',
  clay: '#9c6346',
  stone: '#b9b2a6',
  stoneCool: '#a7a195',
  chalk: '#ffe9f2',
  grass: '#6f9f5c',
  water: '#8fc6d8',
  ivy: '#4f8a4a',
  cork: '#d9a96a',
  can: '#7fb4a8',
};

const at = (o, x, y, z) => (o.position.set(x, y, z), o);

const r = (seed) => {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
};

// ------------------------------------------------------------------ textures
let quiltTex = null;
export function quilted() {
  return (quiltTex ??= pattern(128, 128, '#6d7fa0', (x, w, h) => {
    x.strokeStyle = 'rgba(255,255,255,0.22)';
    x.lineWidth = 3;
    for (let i = 0; i <= 2; i++) {
      x.beginPath();
      x.moveTo(0, (i * h) / 2);
      x.lineTo(w, (i * h) / 2);
      x.moveTo((i * w) / 2, 0);
      x.lineTo((i * w) / 2, h);
      x.stroke();
    }
    x.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) x.beginPath(), x.arc((i + 0.5) * (w / 2), (j + 0.5) * (h / 2), 6, 0, 7), x.fill();
  }));
}

let knitTex = null;
export function knitted() {
  return (knitTex ??= pattern(96, 96, '#c98a7a', (x, w, h) => {
    x.strokeStyle = 'rgba(255,255,255,0.3)';
    x.lineWidth = 5;
    for (let i = -1; i < 7; i++) {
      x.beginPath();
      for (let k = 0; k <= h; k += 6) x.lineTo((i * w) / 6 + Math.sin(k * 0.22) * 7, k);
      x.stroke();
    }
  }));
}

export function labelTexture() {
  return canvasTexture(256, 256, (x, w, h) => {
    x.fillStyle = '#211d2e';
    x.fillRect(0, 0, w, h);
    const g = x.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    g.addColorStop(0, '#f0cd86');
    g.addColorStop(0.44, '#e8c37a');
    g.addColorStop(0.46, '#211d2e');
    g.addColorStop(1, '#2a2438');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    x.strokeStyle = 'rgba(255,255,255,0.07)';
    x.lineWidth = 2;
    for (let i = 0; i < 26; i++) x.beginPath(), x.arc(w / 2, h / 2, 60 + i * 2.6, 0, 7), x.stroke();
    x.fillStyle = '#5c4320';
    x.font = `700 20px ${FONT}`;
    x.textAlign = 'center';
    x.fillText('SIDE BY SIDE', w / 2, h / 2 - 6);
    x.font = `600 15px ${FONT}`;
    x.fillText('side one', w / 2, h / 2 + 16);
  });
}

export function chalkTexture(which = 0) {
  return canvasTexture(256, 256, (x, w, h) => {
    x.fillStyle = '#b9b2a6';
    x.fillRect(0, 0, w, h);
    x.strokeStyle = '#ffe9f2';
    x.lineWidth = 7;
    x.lineCap = 'round';
    if (which === 0) {
      // two chalk people holding hands
      for (const s of [-1, 1]) {
        const cx = w / 2 + s * 46;
        x.beginPath();
        x.arc(cx, 82, 20, 0, 7);
        x.stroke();
        x.beginPath();
        x.moveTo(cx, 102);
        x.lineTo(cx, 164);
        x.moveTo(cx, 164);
        x.lineTo(cx - 22, 212);
        x.moveTo(cx, 164);
        x.lineTo(cx + 22, 212);
        x.moveTo(cx, 120);
        x.lineTo(cx + s * 40, 140);
        x.moveTo(cx, 120);
        x.lineTo(cx - s * 34, 130);
        x.stroke();
      }
    } else {
      x.beginPath();
      x.moveTo(w / 2, 190);
      x.bezierCurveTo(w / 2 + 110, 110, w / 2 + 50, 40, w / 2, 86);
      x.bezierCurveTo(w / 2 - 50, 40, w / 2 - 110, 110, w / 2, 190);
      x.stroke();
      x.font = `700 44px ${FONT}`;
      x.fillStyle = '#ffe9f2';
      x.textAlign = 'center';
      x.fillText('R + H', w / 2, 142);
    }
  });
}

function photoTexture() {
  return canvasTexture(128, 320, (x, w, h) => {
    x.fillStyle = '#fff6e4';
    x.fillRect(0, 0, w, h);
    const cols = ['#9ec9d8', '#e8b48f', '#c0d59a'];
    for (let i = 0; i < 3; i++) {
      x.fillStyle = cols[i];
      roundRect(x, 10, 12 + i * 102, w - 20, 88, 6);
      x.fill();
      x.fillStyle = 'rgba(70,50,40,0.55)';
      x.beginPath();
      x.arc(w / 2 - 18, 62 + i * 102, 15, 0, 7);
      x.arc(w / 2 + 18, 58 + i * 102, 17, 0, 7);
      x.fill();
    }
  });
}

// ------------------------------------------------------------------ the living room floor, rug and walls
export function buildRoom(L, { z0 = 6, z1 = -138 } = {}) {
  const g = new THREE.Group();
  const len = z0 - z1;
  const mid = (z0 + z1) / 2;
  g.add(at(box(40, 0.4, len, C.floor), 0, -0.2, mid));
  // boards
  const rnd = r(7);
  for (let i = -9; i <= 9; i++) g.add(at(box(1.9, 0.06, len - 1, i % 2 ? C.board : C.floor), i * 2.05, 0.01, mid + (rnd() - 0.5) * 2));
  // the rug: a field of tufts, one instanced mesh
  g.add(at(box(27, 0.18, 108, C.rug), 0, 0.08, -46));
  g.add(at(box(27.8, 0.1, 108.8, C.rugDeep), 0, 0.03, -46));
  // skirting and the walls, tall enough to hide nothing the camera needs (see: through them in physics)
  g.add(at(box(0.9, 7, len, C.skirt), -16.2, 3.5, mid));
  g.add(at(box(0.9, 7, len, C.skirt), 16.2, 3.5, mid));
  // no wall across the near end: the camera sits behind the two and must see past it
  g.add(at(box(33, 1.2, 0.9, C.skirt), 0, 0.6, z0 + 0.4));
  colorBake(g);

  const tuftGeo = new THREE.ConeGeometry(0.2, 1.1, 5);
  const tufts = new THREE.InstancedMesh(tuftGeo, mat(C.tuft, { rough: 0.95 }), 760);
  tufts.castShadow = false;
  tufts.receiveShadow = true;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const rn = r(21);
  for (let i = 0; i < 760; i++) {
    const x = (rn() - 0.5) * 26;
    const z = -46 + (rn() - 0.5) * 106;
    q.setFromAxisAngle(new THREE.Vector3(rn() - 0.5, 0, rn() - 0.5).normalize(), rn() * 0.4);
    s.setScalar(0.7 + rn() * 0.7);
    m.compose(new THREE.Vector3(x, 0.45, z), q, s);
    tufts.setMatrixAt(i, m);
  }
  g.add(tufts);
  return g;
}

// The TV's standby glow and the fairy lights: the only light in the room, and the chapter's landmark
export function buildGlowLights(L) {
  const g = new THREE.Group();
  const tv = mesh(new THREE.PlaneGeometry(9, 5.4), umat(C.tv, { emissive: '#6fd0e8', ei: 0.9, transparent: true, opacity: 0.85 }), { cast: false, receive: false });
  tv.position.set(-13.4, 7.4, -22);
  tv.rotation.y = Math.PI / 2;
  g.add(tv);
  const frame = at(box(0.5, 6.6, 10.4, '#1d1a2c'), -13.8, 7.4, -22);
  g.add(frame);
  // a strand of bulbs along the wall, one instanced mesh
  const n = 90;
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 7, 5), umat(C.fairy, { emissive: '#ffbe4d', ei: 1.25 }), n);
  bulbs.castShadow = bulbs.receiveShadow = false;
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const z = 2 - i * 1.5;
    const x = 15.4 - Math.abs(Math.sin(i * 0.5)) * 1.4;
    m.makeTranslation(x, 9.4 + Math.sin(i * 0.5) * 0.8, z);
    bulbs.setMatrixAt(i, m);
  }
  g.add(bulbs);
  return { g, tv, bulbs };
}

// ------------------------------------------------------------------ the sofa cliff
export function buildSofa(L, { z0 = -15, z1 = -44, top = 5.8 } = {}) {
  const g = new THREE.Group();
  const qmat = texMat(quilted(), { rough: 0.9 });
  L.own(qmat);
  // the quilted front, a wall of cushion
  const face = mesh(new THREE.BoxGeometry(26, top, 1.2), qmat);
  face.position.set(0, top / 2, z0);
  g.add(face);
  const plain = new THREE.Group();
  plain.add(at(box(26, top, 10, C.sofaDeep), 0, top / 2, z0 - 5.4));
  // the seat cushions on top, with a gap between the second and the third
  for (const [i, cz] of [-22, -27.5, -36, -41].entries()) plain.add(at(rbox(24, 1.6, 5.2, i % 2 ? C.sofa : C.quilt, 0.6), 0, top + 0.3, cz));
  // the sofa back, behind them: its top is the way over to the record player
  plain.add(at(rbox(26, 1.7, 3.2, C.sofaDeep, 0.6), 0, top + 0.85, z1 - 1.2));
  plain.add(at(rbox(25, 0.5, 2.6, C.quilt, 0.2), 0, top + 1.75, z1 - 1.2));
  // arms
  for (const sx of [-1, 1]) plain.add(at(rbox(3.2, 3.4, 28, C.sofa, 1), sx * 12.6, top + 1.4, (z0 + z1) / 2 - 1));
  // the knitted throw hanging off the front like a waterfall
  const kmat = texMat(knitted(), { rough: 0.95 });
  L.own(kmat);
  const throwG = new THREE.Group();
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const w = 6.6 - Math.abs(t - 0.5) * 2.4;
    const fold = mesh(new THREE.BoxGeometry(w, 1.2, 0.9), kmat);
    fold.position.set(9.4 + Math.sin(t * 5) * 0.7, top - t * (top + 0.3) + 0.4, z0 + 1.2 + t * 6.4);
    fold.rotation.set(-0.78, Math.sin(t * 6) * 0.14, Math.sin(t * 4) * 0.1);
    throwG.add(fold);
  }
  g.add(plain, throwG);
  colorBake(plain);
  return g;
}

// one stitch of the quilted seam up the sofa: a small rounded ledge
export function seamStitch(w, y, z, x) {
  const g = new THREE.Group();
  g.add(at(rbox(w * 0.96, 0.5, 3.1, C.quilt, 0.16), x, y - 0.25, z));
  g.add(at(box(w * 0.8, 0.1, 2.6, '#8294b4'), x, y + 0.02, z));
  return g;
}
export function bakeSeam(g) {
  colorBake(g);
  return g;
}

// the tin biscuit lid: Homama's bridge across the cushion gap
export function makeLid() {
  const g = new THREE.Group();
  g.add(at(cyl(2.3, 2.3, 0.26, C.steel, 22), 0, 0, 0));
  g.add(at(tor(2.26, 0.14, '#cfd6db', undefined, Math.PI * 2, 6, 22), 0, 0.1, 0));
  g.add(at(cyl(1.5, 1.5, 0.05, '#e8c37a', 18), 0, 0.16, 0));
  colorBake(g, [], { single: true });
  return g;
}

// the curtain rail above the sofa, and its rings
export function buildRail(L, { y = 8.8, z = -45.5 } = {}) {
  const g = new THREE.Group();
  g.add(at(cyl(0.34, 0.34, 30, C.steel, 12), 0, y, z));
  g.children[0].rotation.z = Math.PI / 2;
  for (let i = -4; i <= 4; i++) g.add(at(tor(0.62, 0.1, C.steel, undefined, Math.PI * 2, 6, 14), i * 3.2, y + 0.4, z));
  for (const sx of [-1, 1]) g.add(at(sph(0.6, '#c9a05a'), sx * 15.2, y, z));
  // the curtain, a dark fall behind the rail
  g.add(at(box(30, 12, 0.5, '#3a3360'), 0, y - 6, z - 1.1));
  colorBake(g);
  return g;
}

// ------------------------------------------------------------------ the record player
export function buildRecord(L, { cx = 0, cz = -62, deck = 7.6, R = 7.4 } = {}) {
  const g = new THREE.Group();
  const plinth = new THREE.Group();
  plinth.add(at(rbox(24, deck, 26, '#2e2742', 0.8), cx, deck / 2, cz));
  plinth.add(at(box(25.4, 0.5, 27.4, '#3b3360'), cx, deck + 0.1, cz));
  // the walkway rim round the platter, and the plinth's feet
  plinth.add(at(cyl(R + 0.5, R + 0.5, 0.5, '#241f36', 30), cx, deck + 0.2, cz));
  colorBake(plinth);
  g.add(plinth);

  // the platter: a turning disc with a glow-printed label, the black lake
  const disc = new THREE.Group();
  const vinyl = mesh(new THREE.CylinderGeometry(R, R, 0.3, 36), umat(C.vinyl, { rough: 0.35 }), { cast: false });
  const ltex = labelTexture();
  L.own(ltex);
  const lab = mesh(new THREE.CylinderGeometry(2.5, 2.5, 0.34, 24), texMat(ltex, { rough: 0.6 }), { cast: false });
  const spindle = cyl(0.22, 0.22, 1.2, C.steel, 8);
  spindle.position.y = 0.6;
  disc.add(vinyl, lab, spindle);
  disc.position.set(cx, deck + 0.1, cz);
  g.add(disc);

  // the needle arm: pivots at the back right corner, swings in over the disc when it is weighted
  const arm = new THREE.Group();
  const tube = at(cyl(0.3, 0.3, 11, C.steel, 10), 0, 0, -5.5);
  tube.rotation.x = Math.PI / 2;
  arm.add(tube);
  arm.add(at(cyl(1.1, 1.3, 1.1, '#3b3360', 14), 0, -0.2, 0.4));
  const head = at(box(1.5, 0.7, 2.2, '#c9a05a'), 0, -0.2, -10.6);
  arm.add(head);
  arm.add(at(box(0.16, 0.9, 0.16, C.steel), 0, -0.8, -11.4));
  colorBake(arm, [], { single: true });
  arm.position.set(cx + R + 1.2, deck + 2.4, cz + R - 0.6);
  g.add(arm);
  return { g, disc, arm, label: lab };
}

// ------------------------------------------------------------------ Mishmish, at thimble scale
export function buildCat(L, { at: a = [0, 0, -84], scale = 14, facing = 0 } = {}) {
  const cat = makeCat();
  cat.root.scale.setScalar(scale);
  cat.root.position.set(a[0], a[1], a[2]);
  cat.root.rotation.y = facing;
  L.add(cat.root);
  L.live(cat.root);
  // the collar, with the ring the jingle ball clips onto
  const collar = new THREE.Group();
  collar.add(at(tor(0.3, 0.07, '#e2504a', undefined, Math.PI * 2, 6, 18), 0, 0.5, 0.3));
  collar.children[0].rotation.x = 1.25;
  const ring = at(tor(0.09, 0.028, '#f2c14e', undefined, Math.PI * 2, 5, 12), 0, 0.33, 0.47);
  collar.add(ring);
  collar.scale.setScalar(1);
  cat.root.add(collar);
  return { cat, collar, ring };
}

export function makeBall() {
  const g = new THREE.Group();
  g.add(sph(0.62, '#f2c14e'));
  for (let i = 0; i < 3; i++) {
    const slot = at(box(0.1, 0.26, 0.62, '#b8862c'), Math.sin(i * 2) * 0.3, 0.42, Math.cos(i * 2) * 0.3);
    g.add(slot);
  }
  g.add(at(tor(0.14, 0.04, '#e2504a', undefined, Math.PI * 2, 5, 12), 0, 0.66, 0));
  colorBake(g, [], { single: true });
  return g;
}

// a paw: one of these sweeps the rug in round one and bats in round three
export function makePaw() {
  const g = new THREE.Group();
  g.add(at(sph(1.9, '#e9913f'), 0, 0, 0));
  for (let i = 0; i < 4; i++) g.add(at(sph(0.72, '#f2a95c'), -1.5 + i, -0.5, -1.7));
  for (let i = 0; i < 4; i++) g.add(at(cyl(0.12, 0.2, 0.7, '#f7e6c8', 6), -1.5 + i, -0.7, -2.5));
  g.add(at(cyl(2, 2, 5, '#e9913f', 12), 0, 0.6, 2.6));
  g.children[g.children.length - 1].rotation.x = Math.PI / 2;
  colorBake(g, [], { single: true });
  return g;
}

// ------------------------------------------------------------------ the coffee table
export function buildTable(L, { cz = -126, top = 4.9 } = {}) {
  const g = new THREE.Group();
  const legs = new THREE.Group();
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      legs.add(at(cyl(0.6, 0.75, top, C.darkWood, 10), sx * 9.4, top / 2, cz + sz * 7));
      legs.add(at(box(1.8, 0.5, 1.8, C.wood), sx * 9.4, 0.25, cz + sz * 7));
    }
  legs.add(at(box(20.6, 0.5, 1.2, C.wood), 0, top - 1.4, cz + 7));
  colorBake(legs);
  g.add(legs);
  const glass = mesh(new THREE.BoxGeometry(22, 0.4, 16), umat(C.glass, { rough: 0.12, transparent: true, opacity: 0.4 }), { cast: false });
  glass.position.set(0, top + 0.2, cz);
  g.add(glass);
  const rim = new THREE.Group();
  for (const sz of [-1, 1]) rim.add(at(box(22.4, 0.7, 0.7, C.wood), 0, top + 0.1, cz + sz * 8.1));
  for (const sx of [-1, 1]) rim.add(at(box(0.7, 0.7, 16.4, C.wood), sx * 11.2, top + 0.1, cz));
  colorBake(rim);
  g.add(rim);
  return { g, glass };
}

export function makeClip() {
  const g = new THREE.Group();
  const steel = mat(C.steel, { rough: 0.3, metal: 0.6 });
  for (const [i, k] of [0.9, 0.62].entries()) {
    const o = tor(k, 0.1, steel, undefined, Math.PI * 1.5, 5, 14);
    o.rotation.x = Math.PI / 2;
    o.position.set(0, 0, i * 0.3);
    g.add(o);
  }
  g.add(at(box(0.16, 0.16, 1.7, steel), 0.78, 0, 0.3));
  colorBake(g, [], { single: true });
  return g;
}

export function makeDish() {
  const g = new THREE.Group();
  g.add(at(cyl(2.2, 1.7, 0.7, '#dfe7ea', 20), 0, 0.35, 0));
  g.add(at(cyl(1.9, 1.9, 0.1, '#cdd8dd', 18), 0, 0.68, 0));
  colorBake(g, [], { single: true });
  return g;
}

// the children's drawpad propped against the table leg, with one glow-paint stripe
export function buildDrawpad(L, { at: a = [0, 0, 0], turn = 0 } = {}) {
  const g = new THREE.Group();
  g.add(at(box(6.4, 0.5, 9, '#f6efe0'), 0, 0.25, 0));
  g.add(at(box(6.8, 0.3, 0.8, '#e2504a'), 0, 0.4, 4.3));
  colorBake(g, [], { single: true });
  g.position.set(a[0], a[1], a[2]);
  g.rotation.y = turn;
  return g;
}

// the doorway Mishmish plants himself in, in round two
export function buildDoorway(L) {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    g.add(at(box(2.2, 18, 1.8, '#5a4a74'), sx * 9.5, 9, 0));
    g.add(at(box(1.4, 18, 1.2, '#6b5a88'), sx * 8.6, 9, 0.5));
  }
  g.add(at(box(21.2, 2.2, 1.8, '#5a4a74'), 0, 17, 0));
  g.add(at(box(20, 0.9, 1.2, '#6b5a88'), 0, 15.6, 0.5));
  colorBake(g);
  return g;
}

// the bead chain the lever drops from the potting shelf
export function makeBeadChain() {
  const g = new THREE.Group();
  for (let i = 0; i < 22; i++) g.add(at(sph(0.26, i % 2 ? '#cdd8dd' : '#aeb8c2'), Math.sin(i * 0.7) * 0.1, -i * 0.5, 0));
  colorBake(g, [], { single: true, cast: false });
  return g;
}

// ------------------------------------------------------------------ the sunroom
export function buildSunroom(L, { z0 = -138, z1 = -196 } = {}) {
  const g = new THREE.Group();
  const mid = (z0 + z1) / 2;
  g.add(at(box(34, 0.5, z0 - z1, '#8a7b64'), 0, -0.25, mid));
  // tiles
  const rnd = r(11);
  for (let i = -4; i <= 4; i++) for (let j = 0; j < 9; j++) g.add(at(box(3.4, 0.08, 5.6, j % 2 === i % 2 ? '#a3937a' : '#8d7f68'), i * 3.6, 0.03, z0 - 3.2 - j * 6.2 + rnd() * 0.1));
  // the window wall on the left, the house wall on the right
  g.add(at(box(0.8, 10, z0 - z1, '#4a4170'), -17.4, 5, mid));
  g.add(at(box(0.8, 14, z0 - z1, C.wall), 17.4, 7, mid));
  // the window seat: a long low bench with a cushion, the toy stash underneath
  g.add(at(rbox(7.4, 3.4, 22, C.wood, 0.4), -13, 1.7, -161));
  g.add(at(rbox(7, 1.1, 21, '#c2a0b8', 0.5), -13, 3.9, -161));
  g.add(at(box(7.4, 1.5, 22, '#3a3023'), -13, 0.8, -161.4));
  colorBake(g);
  // three plants in pots, with stakes
  const plants = new THREE.Group();
  for (const [i, pz] of [-154, -163.4, -186].entries()) {
    const px = i === 2 ? -12.6 : 12.4;
    plants.add(at(cyl(3.4, 2.6, 4.2 + i, C.pot, 16), px, (4.2 + i) / 2, pz));
    plants.add(at(cyl(3.5, 3.5, 0.5, C.clay, 16), px, 4.3 + i, pz));
    const h = 4.4 + i;
    for (let k = 0; k < 7; k++) {
      const a = k * 1.1 + i;
      const leaf = at(sph(1.5 + (k % 3) * 0.4, k % 2 ? C.leaf : C.leafDeep), px + Math.sin(a) * 2.6, h + 2 + (k % 4) * 1.5, pz + Math.cos(a) * 2.6);
      leaf.scale.set(1, 0.45, 1.5);
      leaf.rotation.y = a;
      plants.add(leaf);
    }
    plants.add(at(cyl(0.22, 0.22, 11 + i * 2, '#8a7a5a', 7), px - 1.6, 5 + (11 + i * 2) / 2, pz));
  }
  colorBake(plants);
  g.add(plants);
  return g;
}

export function makeCan() {
  const g = new THREE.Group();
  g.add(at(cyl(2.4, 2.1, 4.4, C.can, 18), 0, 2.2, 0));
  g.add(at(cyl(2.5, 2.5, 0.3, '#6aa39a', 18), 0, 4.4, 0));
  const spout = at(cyl(0.7, 1.1, 6.4, C.can, 12), 0, 3.2, -4.4);
  spout.rotation.x = 0.9;
  g.add(spout);
  g.add(at(cyl(0.6, 0.6, 1.4, '#6aa39a', 10), 0, 5.4, -6.6));
  const handle = at(tor(1.5, 0.28, C.steel, undefined, Math.PI, 6, 14), 0, 4.4, 1.2);
  handle.rotation.y = Math.PI / 2;
  g.add(handle);
  colorBake(g, [], { single: true });
  return { g, handle };
}

export function makeCork() {
  const g = new THREE.Group();
  g.add(at(cyl(1.5, 1.5, 1.5, C.cork, 16), 0, 0.75, 0));
  g.add(at(cyl(1.6, 1.6, 0.2, '#c0914f', 16), 0, 1.5, 0));
  colorBake(g, [], { single: true });
  return g;
}

export function buildSaucer(L, { at: a = [0, 0, 0] } = {}) {
  const g = new THREE.Group();
  g.add(at(cyl(5.5, 4.6, 1.1, '#cdd8dd', 24), 0, 0.55, 0));
  colorBake(g, [], { single: true });
  const water = mesh(new THREE.CylinderGeometry(5, 5, 0.3, 24), umat(C.water, { rough: 0.15, transparent: true, opacity: 0.75 }), { cast: false });
  water.position.y = 0.6;
  g.add(water);
  g.position.set(a[0], a[1], a[2]);
  return { g, water };
}

// the cat flap and its tunnel, at the far end of the sunroom
export function buildFlap(L, { at: a = [0, 0, -196] } = {}) {
  const g = new THREE.Group();
  const wall = new THREE.Group();
  wall.add(at(box(34, 16, 1.4, '#6b5a44'), 0, 8, 0));
  wall.add(at(box(9.4, 0.8, 2.4, '#53462f'), 0, 0.4, 0));
  // the frame round the hole
  for (const sx of [-1, 1]) wall.add(at(box(0.9, 7.4, 2.6, '#c9a05a'), sx * 4.1, 3.7, 0));
  wall.add(at(box(9.2, 0.9, 2.6, '#c9a05a'), 0, 7.4, 0));
  colorBake(wall);
  g.add(wall);
  const flap = new THREE.Group();
  const panelM = at(box(7.4, 6.6, 0.4, '#e4dccb'), 0, -3.3, 0);
  flap.add(panelM);
  flap.add(at(box(7.6, 0.5, 0.6, '#c9a05a'), 0, -6.5, 0));
  colorBake(flap, [], { single: true });
  flap.position.set(0, 7, -0.9);
  g.add(flap);
  // the lock plate and the nail across the drop, on the sunroom side
  const lock = new THREE.Group();
  lock.add(at(box(1.6, 2.2, 0.4, C.brass), 3.1, 3.2, 1.1));
  colorBake(lock, [], { single: true });
  g.add(lock);
  g.position.set(a[0], a[1], a[2]);
  return { g, flap };
}

export function makeKey() {
  const g = new THREE.Group();
  const brass = mat(C.brass, { rough: 0.35, metal: 0.6 });
  g.add(at(tor(0.72, 0.17, brass, undefined, Math.PI * 2, 6, 16), 0, 0, 0));
  g.add(at(box(0.3, 0.3, 3, brass), 0, 0, -2.2));
  g.add(at(box(0.3, 1, 0.5, brass), 0, -0.35, -3.2));
  g.add(at(box(0.3, 0.7, 0.4, brass), 0, -0.2, -2.3));
  colorBake(g, [], { single: true });
  return g;
}

// the lamp on the window seat, with the moth that circles it
export function buildLamp(L, { at: a = [0, 0, 0] } = {}) {
  const g = new THREE.Group();
  g.add(at(cyl(2.4, 3, 0.6, '#9a7b52', 16), 0, 0.3, 0));
  g.add(at(cyl(0.5, 0.5, 7, '#b5915f', 10), 0, 3.8, 0));
  colorBake(g, [], { single: true });
  const shade = mesh(new THREE.CylinderGeometry(3.6, 5, 4.4, 18, 1, true), umat('#ffe6b0', { emissive: '#ffcf70', ei: 0.5, transparent: true, opacity: 0.9, side: THREE.DoubleSide }), { cast: false });
  shade.position.y = 9.4;
  g.add(shade);
  const bulb = mesh(new THREE.SphereGeometry(1.1, 10, 8), umat('#fff3c4', { emissive: '#ffe08a', ei: 1.3 }), { cast: false });
  bulb.position.y = 8.6;
  g.add(bulb);
  g.position.set(a[0], a[1], a[2]);
  return { g, bulb };
}

export function makeMoth() {
  const g = new THREE.Group();
  const body = at(sph(0.3, '#cdbba0'), 0, 0, 0);
  body.scale.set(1, 0.8, 1.7);
  g.add(body);
  const wings = [];
  for (const sx of [-1, 1]) {
    const w = mesh(new THREE.PlaneGeometry(1.5, 1.1), umat('#efe3cc', { rough: 0.9, transparent: true, opacity: 0.92, side: THREE.DoubleSide }), { cast: false });
    w.position.set(sx * 0.75, 0.1, 0);
    w.rotation.x = -Math.PI / 2;
    g.add(w);
    wings.push(w);
  }
  return { g, wings };
}

// ------------------------------------------------------------------ the garden path at dawn
export function buildPath(L, { z0 = -198, z1 = -268 } = {}) {
  const g = new THREE.Group();
  const mid = (z0 + z1) / 2;
  g.add(at(box(60, 0.6, z0 - z1, '#4e6b43'), 0, -0.3, mid));
  colorBake(g);
  // grass, one instanced mesh
  const blades = new THREE.InstancedMesh(new THREE.ConeGeometry(0.26, 2.6, 4), mat(C.grass, { rough: 0.9 }), 900);
  blades.castShadow = false;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const rn = r(5);
  let k = 0;
  while (k < 900) {
    const x = (rn() - 0.5) * 56;
    const z = mid + (rn() - 0.5) * (z0 - z1 - 2);
    if (Math.abs(x) < 7.5) continue; // the path itself stays clear
    q.setFromAxisAngle(new THREE.Vector3(rn() - 0.5, 0, rn() - 0.5).normalize(), rn() * 0.35);
    s.set(1, 0.6 + rn() * 1.5, 1);
    m.compose(new THREE.Vector3(x, 1.2, z), q, s);
    blades.setMatrixAt(k++, m);
  }
  g.add(blades);
  // the fence with its brass tacks, down the left of the path
  const fence = new THREE.Group();
  for (let z = z0 - 2; z > z1; z -= 9) {
    fence.add(at(box(1.1, 13, 1.1, C.darkWood), -11.5, 6.5, z));
  }
  for (const y of [4.5, 9]) fence.add(at(box(0.7, 1.6, z0 - z1, C.wood), -11.5, y, mid));
  colorBake(fence);
  g.add(fence);
  return g;
}

export function makeStone(L, { r: rad = 4.2, chalk = null, h = 1.1 } = {}) {
  const g = new THREE.Group();
  const col = chalk === null ? C.stone : '#c6bfb2';
  const s = cyl(rad, rad * 0.94, h, col, 14);
  s.position.y = h / 2;
  g.add(s);
  colorBake(g, [], { single: true });
  return g;
}

export function makeTack() {
  const g = new THREE.Group();
  g.add(at(cyl(0.9, 0.9, 0.3, C.brass, 12), 0, 0, 0));
  g.add(at(cyl(0.18, 0.05, 1.2, C.brass, 6), 0, -0.6, 0));
  colorBake(g, [], { single: true });
  g.rotation.x = Math.PI / 2;
  return g;
}

export function makeSnail() {
  const g = new THREE.Group();
  g.add(at(sph(1.5, '#e8d9b8'), 0, 0.9, 0));
  const shell = at(tor(1.5, 0.85, '#b5793f', undefined, Math.PI * 2, 8, 18), 0, 1.7, -0.3);
  shell.rotation.y = Math.PI / 2;
  g.add(shell);
  for (const sx of [-1, 1]) g.add(at(cyl(0.1, 0.1, 1.5, '#e8d9b8', 6), sx * 0.4, 2.4, 1.3));
  colorBake(g, [], { single: true });
  return g;
}

// ------------------------------------------------------------------ the fountain
export function buildFountain(L, { at: a = [0, 0, -274], R = 22 } = {}) {
  const g = new THREE.Group();
  const stone = new THREE.Group();
  stone.add(at(cyl(R, R + 1.4, 7, C.stone, 36), 0, 3.5, 0));
  stone.add(at(cyl(R - 2.6, R - 2.6, 1.4, C.stoneCool, 32), 0, 6.6, 0));
  // the rim, a ring of blocks you walk along
  for (let i = 0; i < 28; i++) {
    const a2 = (i / 28) * Math.PI * 2;
    const b = at(box(4.8, 1.3, 2.8, i % 2 ? C.stone : C.stoneCool), Math.sin(a2) * (R - 1), 7.6, Math.cos(a2) * (R - 1));
    b.rotation.y = a2;
    stone.add(b);
  }
  // the centre column
  stone.add(at(cyl(2.4, 3.4, 9, C.stoneCool, 18), 0, 11, 0));
  stone.add(at(cyl(6, 4, 1.2, C.stone, 20), 0, 15.4, 0));
  colorBake(stone);
  g.add(stone);
  const water = mesh(new THREE.CylinderGeometry(R - 2.8, R - 2.8, 0.5, 32), umat(C.water, { rough: 0.08, metal: 0.25, transparent: true, opacity: 0.72 }), { cast: false });
  water.position.y = 7.1;
  g.add(water);
  // the ivy up the outside, the way they climb
  const ivy = new THREE.Group();
  const rn = r(3);
  for (let i = 0; i < 46; i++) {
    const t = i / 46;
    const leaf = at(sph(0.9 + rn() * 0.6, i % 2 ? C.ivy : C.leaf), Math.sin(t * 7) * 2.6, 0.6 + t * 7.6, 1.2 + Math.cos(t * 7) * 0.8);
    leaf.scale.set(1, 0.4, 1.2);
    ivy.add(leaf);
  }
  colorBake(ivy);
  ivy.position.set(0, 0, R - 0.4);
  g.add(ivy);
  g.position.set(a[0], a[1], a[2]);
  return { g, water };
}

// ------------------------------------------------------------------ keepsakes
export function keepsakeMesh(L, c, kind) {
  const m = c.mesh;
  if (kind === 'photo') {
    const t = photoTexture();
    L.own(t);
    m.geometry = new THREE.BoxGeometry(0.42, 0.06, 1.1);
    m.material = texMat(t, { rough: 0.6, emissive: '#fff0c8', ei: 0.3 });
    L.own(m.material);
  } else if (kind === 'cap') {
    m.geometry = new THREE.CylinderGeometry(0.42, 0.46, 0.18, 18);
    m.material = umat('#e2504a', { rough: 0.4, metal: 0.4, emissive: '#b53c38', ei: 0.35 });
    L.own(m.material);
  } else {
    m.geometry = heartGeo(0.42, 0.1);
    m.material = umat(C.chalk, { emissive: '#ffc4dc', ei: 0.9 });
    m.rotation.x = -Math.PI / 2;
    L.own(m.material);
  }
  return m;
}
