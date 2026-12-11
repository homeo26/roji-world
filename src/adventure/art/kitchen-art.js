// The look of chapter 2: the kitchen floor, the counter, the fridge and the long counter, at thimble size.
//
// Every stretch is one group of plain-coloured primitives that is baked into a few vertex-coloured meshes
// when it is finished (colorBake), so a whole stretch costs a handful of draw calls. Only the things that
// move or change state are left as their own small meshes, and those are returned to the level.

import * as THREE from 'three';
import { box, rbox, cyl, sph, tor, mat, colorBake, mergeGeometries, canvasTexture, roundRect, FONT, heartGeo } from '../../places/home/kit.js';
import { umat, mesh } from '../../util.js';
import { makeCat } from '../../places/home/cat.js';
import { drawLatte, drawCake, drawLayerCake, drawShawarma, drawMansaf, drawBurger } from '../../interiors/yumyum/kit.js';

export const C = {
  tile: '#f3e7d3',
  tile2: '#ecdcc2',
  grout: '#c9b294',
  wall: '#f6dcc6',
  board: '#fbf4e8',
  cab: '#e3c9a3',
  cabDoor: '#eedbba',
  stone: '#f8f1e6',
  steel: '#cfd6db',
  fridge: '#eef4f7',
  cold: '#d6ecf8',
  coldDeep: '#b9dcf0',
  latte: '#c9996a',
  milk: '#f3e3cc',
  ice: '#dff4fb',
  choc: '#6b4230',
  chocDeep: '#4d2e22',
  coconut: '#e8cf9a',
  sponge: '#e0a95f',
  caramel: '#b8702f',
  pecan: '#8a5632',
  cookie: '#d9a567',
  chip: '#5a3524',
  rice: '#fbf6ea',
  broth: '#f1dc9a',
  lamb: '#a8683f',
  bun: '#e2a95c',
  bunTop: '#c98a3e',
  patty: '#6e4630',
  lettuce: '#8fcf6a',
  tomato: '#e8584b',
  cheese: '#f6c445',
  wrap: '#edd3a0',
  foil: '#d8dee6',
  honey: '#eaa52e',
  wood: '#b3844f',
  mint: '#bfe0dc',
  pink: '#f3a6b5',
  red: '#d9634f',
  yellow: '#f2c14e',
};

// the long counter: where it ends, and where the rapids and the ladles are along it
export const END = -200;
export const RAPIDS = [-72, -96, -118, -140, -162, -184];
export const LADLES = [-84, -107, -129, -151, -173];

const put = (g, m, x, y, z, rx = 0, ry = 0, rz = 0) => {
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
};
const ell = (g, r, c, x, y, z, sx, sy, sz, o) => {
  const m = put(g, sph(r, c, o), x, y, z);
  m.scale.set(sx, sy, sz);
  return m;
};
// A seeded scatter, so the crumbs are in the same place on both devices
function rnd(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647), (s & 0xffff) / 0xffff);
}

// One group per stretch; bake() turns it into a few meshes
export function makeSet(L) {
  const g = new THREE.Group();
  L.add(g);
  return g;
}
export function bake(g) {
  colorBake(g);
  return g;
}

function track(L, thing) {
  L.textures = L.textures || [];
  L.textures.push(thing); // the level disposes these when it ends
  return thing;
}

// ------------------------------------------------------------------ textures
export function wallTiles(L, w, h, x, y, z, ry = 0, color = '#cfe8e4', line = '#eef7f5', rep = 2, glow = 0) {
  const tex = track(
    L,
    canvasTexture(128, 128, (c) => {
      c.fillStyle = line;
      c.fillRect(0, 0, 128, 128);
      c.fillStyle = color;
      roundRect(c, 4, 4, 120, 120, 10);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,.35)';
      roundRect(c, 10, 10, 108, 26, 8);
      c.fill();
    }),
  );
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(w / rep, h / rep);
  const geo = track(L, new THREE.PlaneGeometry(w, h));
  const m = mesh(geo, track(L, umat('#ffffff', { map: tex, rough: 0.5 })), { cast: false });
  if (glow) {
    // a wall that faces away from the sun still reads as tiles
    m.material.emissive.set('#ffffff');
    m.material.emissiveMap = tex;
    m.material.emissiveIntensity = glow;
  }
  m.position.set(x, y, z);
  m.rotation.y = ry;
  L.add(m);
  return m;
}

const LABELS = ['Spanish latte', 'German cake', 'Cookies', 'Pecan cake', 'Candy', 'Mansaf', 'Shawarma', 'Burger'];
// The name tags by each food, the way a tidy fridge has them: one canvas, one merged mesh, one draw call
export function labels(L, list) {
  const tex = track(
    L,
    canvasTexture(1024, 512, (c) => {
      for (const [i, name] of LABELS.entries()) {
        const x = (i % 2) * 512;
        const y = Math.floor(i / 2) * 128;
        c.fillStyle = '#fff8ea';
        roundRect(c, x + 8, y + 8, 496, 112, 26);
        c.fill();
        c.lineWidth = 8;
        c.strokeStyle = ['#c9996a', '#6b4230', '#d9a567', '#b8702f', '#f3a6b5', '#e2b84f', '#d9634f', '#8fcf6a'][i];
        c.stroke();
        try {
          const cx = x + 70;
          const cy = y + 64;
          if (i === 0) drawLatte(c, cx, cy, 44);
          else if (i === 1) drawLayerCake(c, cx, cy, 44, { sponge: '#6b4230', cream: '#e8cf9a', top: '#4d2e22', nut: '#8a5632' });
          else if (i === 3) drawCake(c, cx, cy, 44);
          else if (i === 5) drawMansaf(c, cx, cy, 44);
          else if (i === 6) drawShawarma(c, cx, cy, 44);
          else if (i === 7) drawBurger(c, cx, y + 104, 78, ['cheese', 'lettuce']);
          else {
            c.fillStyle = i === 2 ? '#d9a567' : '#f3a6b5';
            c.beginPath();
            c.arc(cx, cy, 30, 0, 7);
            c.fill();
            c.fillStyle = i === 2 ? '#5a3524' : '#ffffff';
            for (let k = 0; k < 5; k++) {
              c.beginPath();
              c.arc(cx + Math.cos(k * 1.3) * 15, cy + Math.sin(k * 1.3) * 15, 5, 0, 7);
              c.fill();
            }
          }
        } catch (e) {
          /* a label without its picture still reads */
        }
        c.fillStyle = '#4a3340';
        c.font = `700 52px ${FONT}`;
        c.textAlign = 'left';
        c.textBaseline = 'middle';
        c.fillText(name, x + 128, y + 68);
      }
    }),
  );
  const geos = [];
  for (const [name, x, y, z, s = 1, ry = 0] of list) {
    const i = LABELS.indexOf(name);
    const g = new THREE.PlaneGeometry(3.2 * s, 0.8 * s);
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % 2) + uv.getX(k)) / 2, 1 - (Math.floor(i / 2) + 1 - uv.getY(k)) / 4);
    g.rotateX(-0.25);
    g.rotateY(ry);
    g.translate(x, y, z);
    geos.push(g);
  }
  const m = mesh(track(L, mergeGeometries(geos, false)), track(L, umat('#ffffff', { map: tex, rough: 0.7 })), { cast: false, receive: false });
  m.material.alphaTest = 0.5; // the tag's rounded corners
  L.add(m);
  return m;
}

export function noteTex(L) {
  return track(
    L,
    canvasTexture(256, 256, (c) => {
      c.fillStyle = '#ffe680';
      c.fillRect(0, 0, 256, 256);
      c.fillStyle = 'rgba(0,0,0,.06)';
      c.fillRect(0, 0, 256, 34);
      c.fillStyle = '#4a3340';
      c.font = `600 40px ${FONT}`;
      c.textAlign = 'center';
      for (const [i, t] of ['The cookies', 'are all', 'yours'].entries()) c.fillText(t, 128, 96 + i * 50);
    }),
  );
}

// ------------------------------------------------------------------ small shared shapes
function crumbs(g, seed, n, x0, x1, z0, z1, y, color = C.sponge, size = 0.3) {
  const r = rnd(seed);
  for (let i = 0; i < n; i++) {
    const s = size * (0.6 + r());
    const m = put(g, rbox(s, s * 0.7, s * 0.9, color, s * 0.25), x0 + (x1 - x0) * r(), y + s * 0.3, z0 + (z1 - z0) * r(), 0, r() * 3, 0);
    m.castShadow = false;
  }
}
function pecan(g, x, y, z, ry = 0, s = 1) {
  const m = ell(g, 0.5 * s, C.pecan, x, y, z, 1.5, 0.45, 0.8);
  m.rotation.y = ry;
  const ridge = ell(g, 0.5 * s, '#734526', x, y + 0.06 * s, z, 1.35, 0.42, 0.25);
  ridge.rotation.y = ry;
}
function candy(g, x, y, z, color, ry = 0, s = 1) {
  const b = ell(g, 0.5 * s, color, x, y + 0.4 * s, z, 1.3, 0.8, 0.8);
  b.rotation.y = ry;
  for (const k of [-1, 1]) {
    const c = put(g, cyl(0.4 * s, 0.06 * s, 0.6 * s, color, 8), x + Math.cos(ry) * k * 0.95 * s, y + 0.4 * s, z - Math.sin(ry) * k * 0.95 * s, 0, ry, (k * Math.PI) / 2);
    c.castShadow = false;
  }
}
function cookie(g, x, y, z, r = 1, seed = 3) {
  put(g, cyl(r, r * 0.94, 0.5, C.cookie, 18), x, y - 0.25, z);
  const q = rnd(seed);
  for (let i = 0; i < 6; i++) {
    const a = q() * 6.28;
    const d = q() * r * 0.7;
    const c = ell(g, 0.16, C.chip, x + Math.cos(a) * d, y, z + Math.sin(a) * d, 1, 0.5, 1);
    c.castShadow = false;
  }
}

// ------------------------------------------------------------------ stretch 1 and 2: the floor
export function buildFloor(L) {
  const g = makeSet(L);
  // grout under everything, tiles as low slabs with canyons between them
  put(g, box(27, 0.1, 52, C.grout), -1.5, -0.3, -20.5).castShadow = false;
  const r = rnd(7);
  for (let ix = 0; ix < 5; ix++) {
    for (const z of [2.5, -2.5, -7.5, -12.5, -33.5, -38.5, -43.5]) {
      const t = put(g, rbox(5.1, 0.3, 4.6, r() > 0.5 ? C.tile : C.tile2, 0.12), -13.75 + ix * 5.5, -0.15, z);
      t.castShadow = false;
    }
  }
  // the latte spill: a pool with pale swirls of milk in it
  put(g, box(26.2, 0.1, 16.6, C.latte, { rough: 0.3 }), -1.5, -0.1, -23).castShadow = false;
  for (const [x, z, s] of [[-5, -19, 2.2], [3, -22, 3], [-2, -27, 2.6], [7, -28, 1.8], [6, -17.5, 1.5], [-8, -25, 1.6]]) {
    const m = put(g, tor(s, 0.16, C.milk, { rough: 0.3 }, 4.6), x, -0.05, z, Math.PI / 2, 0, r() * 6);
    m.castShadow = false;
  }
  cookie(g, 4.4, 0.25, -23, 2.4, 77); // a cookie afloat mid-spill: the raft's half-way stop
  // the knocked takeaway cup the spill came from
  const cup = new THREE.Group();
  cup.add(cyl(1.7, 1.3, 4.6, '#fbf3e4', 20));
  put(cup, cyl(1.62, 1.42, 1.6, '#b98558', 20), 0, 0.1, 0);
  put(cup, cyl(1.72, 1.72, 0.12, '#8a6239', 20), 0, 2.3, 0);
  put(cup, cyl(1.4, 1.4, 0.1, C.latte, 20, { rough: 0.3 }), 0, 2.22, 0);
  put(g, cup, -8.3, 1.45, -9.4, -Math.PI / 2, 0, 0.5);
  put(g, cyl(1.85, 1.85, 0.2, '#ffffff', 20), -4.6, 0.12, -6.5).castShadow = false; // its lid, rolled off
  put(g, box(2.2, 0.06, 6, C.latte, { rough: 0.3 }), -7.2, 0.02, -13, 0, -0.25, 0).castShadow = false;
  // skirting boards and the kitchen wall on the left, the doormat they came in over
  put(g, box(0.6, 1.5, 49.5, C.board), -14.3, 0.75, -19.2);
  put(g, box(0.3, 22, 68, C.wall), -14.75, 11, -28.5);
  put(g, box(0.6, 1.5, 26, C.board), 11.4, 0.75, -7.5);
  put(g, rbox(8, 0.16, 3.4, '#c9754f', 0.07), 0, 0.08, 5.6);
  for (let i = -3; i <= 3; i++) put(g, box(0.5, 0.17, 3.2, '#e9b384'), i * 1.05, 0.09, 5.6).castShadow = false;
  crumbs(g, 11, 14, -9, 9, -13, 4, 0);
  crumbs(g, 12, 8, -9, 9, -43, -32, 0, C.cookie);
  // the fridge door, standing open on the right: its shelves, bottles and jars
  put(g, box(1.2, 19, 26, C.fridge), 11.6, 10.3, -33);
  put(g, box(0.3, 18, 25.4, '#dfeaf0'), 10.95, 10.3, -33);
  for (const y of [3.4, 8.6, 13.6]) {
    put(g, box(1.5, 0.25, 25, '#ffffff'), 10.1, y, -33);
    put(g, box(0.12, 1, 25, '#cfe6f3'), 9.4, y + 0.6, -33).castShadow = false;
  }
  const bottle = (x, y, z, c, cap, h = 3.2, rr = 0.55) => {
    put(g, cyl(rr, rr, h, c, 12), x, y + h / 2, z);
    put(g, cyl(rr * 0.4, rr * 0.8, 0.7, c, 10), x, y + h + 0.35, z);
    put(g, cyl(rr * 0.45, rr * 0.45, 0.3, cap, 10), x, y + h + 0.8, z);
  };
  bottle(10.1, 3.5, -24, '#e8584b', '#ffffff');
  bottle(10.1, 3.5, -27, '#f6f1e7', '#5aa7d8', 3.6, 0.6);
  bottle(10.1, 3.5, -40, '#f2a03d', '#ffffff', 2.8);
  bottle(10.1, 8.7, -26, '#8fcf6a', '#f2c14e', 3);
  bottle(10.1, 8.7, -37, '#f6c445', '#d9634f', 2.6, 0.6);
  put(g, rbox(1.1, 1.8, 2.4, '#f3a6b5', 0.3), 10.1, 9.7, -31.5);
  // the counter's cabinet face, with doors and knobs, and the stone top
  put(g, box(26.4, 3, 18, C.cab), -1.2, 1.5, -53);
  put(g, box(26.2, 0.4, 0.2, '#8a6239'), -1, 0.2, -43.85).castShadow = false;
  for (let i = 0; i < 5; i++) {
    put(g, rbox(4.6, 2.2, 0.2, C.cabDoor, 0.09), -11.3 + i * 5.1, 1.7, -43.9).castShadow = false;
    put(g, sph(0.2, '#d8a84a', { metal: 0.5, rough: 0.4 }), -9.5 + i * 5.1, 1.9, -43.72).castShadow = false;
  }
  put(g, rbox(27, 0.3, 18.6, C.stone, 0.1), -1.2, 3.05, -53);
  // the fridge's lower front, with the ice dispenser and the channel that runs from it to the counter foot
  put(g, box(46, 3, 16, '#e6eef3'), 35, 1.5, -54);
  put(g, rbox(26, 0.3, 0.35, '#c4cfd7', 0.1), 36, 2.1, -45.8).castShadow = false;
  put(g, rbox(2.6, 2.2, 1.4, '#3f4a55', 0.2), 11.3, 3.6, -44.6);
  put(g, rbox(2.9, 0.5, 1.7, '#dfe8ee', 0.15), 11.3, 4.9, -44.6);
  put(g, cyl(0.35, 0.5, 0.7, C.steel, 10), 10.6, 3.5, -43.6);
  const ang = Math.atan2(2.6, 10.5);
  put(g, box(12.4, 0.12, 1.5, C.steel, { rough: 0.4 }), 4.4, 1.28, -43.25, 0, 0, ang);
  put(g, box(12.4, 0.35, 0.1, '#b9c4cc', { rough: 0.4 }), 4.4, 1.45, -42.5, 0, 0, ang).castShadow = false;
  bake(g);
  // a sticky note under the door shelf, in Homama's handwriting (keepsake 2 sits under its corner)
  const note = mesh(new THREE.PlaneGeometry(2.4, 2.4), umat('#ffffff', { map: noteTex(L), rough: 0.9, side: THREE.DoubleSide }), { cast: false });
  note.geometry.translate(1.2, 0, 0);
  note.rotation.x = -Math.PI / 2;
  note.position.set(7.2, 0.03, -36);
  L.add(note);
  track(L, note.geometry);
  track(L, note.material);
  return { note };
}

// The raft: a cake crumb that sprays into a frozen deck. One mesh, two materials to swap between.
export function makeRaft(L) {
  const g = new THREE.Group();
  g.add(rbox(3.6, 0.5, 3.6, C.sponge, 0.2));
  const r = rnd(5);
  for (let i = 0; i < 9; i++) put(g, rbox(0.7, 0.4, 0.6, i % 2 ? C.caramel : C.sponge, 0.12), (r() - 0.5) * 3, 0.2, (r() - 0.5) * 3, 0, r() * 3, 0);
  const warm = colorBake(g, [], { single: true })[0];
  const ice = track(L, umat(C.ice, { rough: 0.25, emissive: '#bfe9ff', ei: 0.25 }));
  L.add(g);
  return { g, mesh: warm, warm: warm.material, ice };
}

// ------------------------------------------------------------------ stretch 3: the counter and the stove
export function buildCounter(L) {
  const g = makeSet(L);
  // hob glass, pan supports, a second burner for show
  put(g, rbox(10, 0.1, 11, '#3b3f4a', 0.04, { rough: 0.3 }), 2.5, 3.25, -52).castShadow = false;
  for (let i = 0; i < 4; i++) put(g, box(0.25, 0.18, 2.2, '#22252c'), 2.5 + Math.cos((i * Math.PI) / 2) * 1.2, 3.38, -52 + Math.sin((i * Math.PI) / 2) * 1.2, 0, -(i * Math.PI) / 2 + Math.PI / 2, 0).castShadow = false;
  // the big red pot at the front, and the yellow kettle at the back with its spout over the shelf edge
  put(g, cyl(2.4, 2.3, 3.4, C.red, 24), 2.5, 4.9, -47.2);
  put(g, cyl(2.5, 2.5, 0.2, '#c2523f', 24), 2.5, 6.7, -47.2);
  put(g, sph(0.4, '#3b3f4a'), 2.5, 7.0, -47.2);
  for (const k of [-1, 1]) put(g, rbox(0.9, 0.3, 1.2, '#3b3f4a', 0.1), 2.5 + k * 2.7, 6.0, -47.2);
  put(g, cyl(1.7, 2.2, 2.6, C.yellow, 22), 2.5, 4.5, -56.6);
  ell(g, 1.7, C.yellow, 2.5, 5.8, -56.6, 1, 0.75, 1);
  put(g, sph(0.35, '#3b3f4a'), 2.5, 7.15, -56.6);
  put(g, tor(1.2, 0.16, '#3b3f4a', {}, Math.PI), 2.5, 6.6, -56.6, 0, Math.PI / 2, 0);
  put(g, cyl(0.28, 0.45, 3.6, C.yellow, 10), 0.1, 5.5, -57.9, 0, -0.5, 1.25);
  // the microwave, door open, and its glass turntable
  put(g, rbox(5.4, 5.2, 6.4, '#dfe6ea', 0.3), -11.2, 5.8, -58.6);
  put(g, rbox(0.3, 4, 4.4, '#2e3440', 0.1), -8.45, 5.9, -57.8).castShadow = false;
  put(g, rbox(0.3, 4.8, 5, '#cfd6db', 0.12), -7.4, 5.9, -54.2, 0, 1.15, 0);
  put(g, rbox(0.34, 1.4, 1.2, '#3b3f4a', 0.1), -8.44, 4.2, -61.1).castShadow = false;
  put(g, cyl(2.6, 2.6, 0.1, '#cfe6f3', 24, { rough: 0.3 }), -6.8, 3.26, -55.4).castShadow = false;
  // the spice shelf on the splashback, its brackets and its jars
  put(g, rbox(11.9, 0.3, 3.2, C.wood, 0.08), -2.3, 5.25, -60.45); // a plank is missing: two tall jars fill the gap
  put(g, rbox(3.1, 0.3, 3.2, C.wood, 0.08), 10.9, 5.25, -60.45);
  for (const [x, c] of [[5, '#d9634f'], [8, '#f2c14e']]) {
    put(g, cyl(0.68, 0.68, 2, c, 16), x, 4.2, -60.4);
    put(g, cyl(0.74, 0.74, 0.2, '#fbf3e4', 16), x, 5.3, -60.4);
  }
  for (const x of [-6, 2, 10]) put(g, box(0.3, 1.2, 2.4, '#8a6239'), x, 4.55, -60.7).castShadow = false;
  const spices = ['#d9634f', '#f2c14e', '#8fcf6a', '#b8702f', '#e8584b', '#f6f1e7', '#6b4230', '#f2a03d', '#9a6fb0'];
  for (const [i, c] of spices.entries()) {
    const x = -6.8 + i * 2.05;
    if (x > 3 && x < 9.8) continue;
    put(g, cyl(0.5, 0.5, 1.2, c, 12), x, 6.0, -61.5);
    put(g, cyl(0.54, 0.54, 0.3, '#fbf3e4', 12), x, 6.75, -61.5).castShadow = false;
  }
  // the extractor hood over the hob
  put(g, rbox(10, 2.2, 5.4, C.steel, 0.2, { rough: 0.4 }), 2.5, 13, -59.4);
  put(g, box(3, 6, 3, C.steel, { rough: 0.4 }), 2.5, 17, -60.5);
  // the coffee grinder in the far corner
  put(g, rbox(3.2, 2.2, 3, '#8a6239', 0.2), -11, 4.6, -48.6);
  put(g, rbox(3.2, 0.5, 3, '#734c2a', 0.1), -11, 3.45, -48.6);
  put(g, cyl(1.1, 1.4, 1.2, C.steel, 16, { rough: 0.4 }), -11, 6.3, -48.6);
  put(g, cyl(0.1, 0.1, 1.8, '#3b3f4a', 6), -10.2, 7.1, -48.6, 0, 0, 1.2).castShadow = false;
  put(g, sph(0.25, C.red), -9.4, 7.45, -48.6).castShadow = false;
  // the stand mixer and the toaster by the fridge wall
  put(g, rbox(2.2, 0.5, 3, C.pink, 0.2), 9.9, 3.45, -50.3);
  put(g, rbox(0.9, 2.4, 0.9, C.pink, 0.25), 9.9, 4.8, -51.3);
  put(g, rbox(1.3, 1.1, 3, C.pink, 0.4), 9.9, 6.3, -50.4);
  put(g, cyl(1, 0.6, 1.2, C.steel, 16, { rough: 0.35 }), 9.9, 4.3, -49.6);
  put(g, cyl(0.08, 0.08, 1.2, '#9aa5ad', 6), 9.9, 5.2, -49.6).castShadow = false;
  put(g, rbox(2, 1.9, 3.2, C.mint, 0.35), 9.9, 4.15, -55.4);
  for (const k of [-0.45, 0.45]) put(g, box(0.3, 0.06, 2.4, '#3b3f4a'), 9.9 + k, 5.12, -55.4).castShadow = false;
  put(g, rbox(0.3, 0.3, 0.3, '#3b3f4a', 0.08), 9.9, 4.6, -53.7).castShadow = false;
  // the fridge's left wall, with the gap the spice shelf runs through
  crumbs(g, 21, 10, -12, 0, -52, -45, 3.2, C.cookie, 0.25);
  bake(g);
  wallTiles(L, 26.8, 17, -1.3, 11.7, -61.95, 0, '#cfe8e4', '#f4fbfa', 2.4); // the splashback
  // the gas ring: flame colours when hot, frost when sprayed
  const hot = track(L, umat('#ff9a4d', { emissive: '#ff6a2a', ei: 0.9 }));
  const cold = track(L, umat(C.ice, { emissive: '#bfe9ff', ei: 0.3, rough: 0.3 }));
  const ring = new THREE.Group();
  ring.add(put(new THREE.Group(), tor(1.9, 0.22, hot, {}, Math.PI * 2, 6, 28), 0, 0, 0, Math.PI / 2));
  ring.add(put(new THREE.Group(), tor(1.15, 0.2, hot, {}, Math.PI * 2, 6, 22), 0, 0, 0, Math.PI / 2));
  const ringMesh = colorBakeKeep(ring, hot);
  ringMesh.position.set(2.5, 3.45, -52);
  ringMesh.castShadow = false;
  L.add(ringMesh);
  // the fan in the hood
  const fan = new THREE.Group();
  for (let i = 0; i < 4; i++) put(fan, box(1.7, 0.5, 0.08, '#8e9aa3'), Math.cos((i * Math.PI) / 2) * 0.9, Math.sin((i * Math.PI) / 2) * 0.9, 0, 0, 0, (i * Math.PI) / 2);
  fan.add(cyl(0.35, 0.35, 0.2, '#6c7780', 10).rotateX(Math.PI / 2));
  colorBake(fan, [], { single: true, cast: false });
  fan.position.set(2.5, 13, -56.6);
  L.add(fan);
  // the kettle's steam, as a few soft puffs along the shelf edge
  const steamMat = track(L, umat('#ffffff', { transparent: true, opacity: 0.55 }));
  const sg = [];
  for (let i = 0; i < 7; i++) sg.push(new THREE.SphereGeometry(0.45 + (i % 3) * 0.12, 8, 6).translate(-0.9 * i, Math.sin(i * 1.7) * 0.25 + 0.5, Math.cos(i * 2.1) * 0.2));
  const steam = mesh(track(L, mergeGeometries(sg, false)), steamMat, { cast: false, receive: false });
  steam.position.set(-0.6, 5.5, -59.25);
  L.add(steam);
  const cap = mesh(track(L, new THREE.SphereGeometry(0.5, 10, 8)), cold, { cast: false });
  cap.position.set(-1.6, 5.9, -58.8);
  L.add(cap);
  // the grinder's drawer with the two beans in it
  const drawer = new THREE.Group();
  drawer.add(put(new THREE.Group(), rbox(2.6, 0.1, 2, '#9d6b3f', 0.04), 0, 0.05, 0));
  put(drawer, rbox(2.6, 0.45, 0.14, '#734c2a', 0.05), 0, 0.22, 0.95);
  put(drawer, sph(0.14, '#d8a84a'), 0, 0.3, 1.06);
  for (const k of [-1, 1]) put(drawer, box(0.1, 0.35, 2, '#8a6239'), k * 1.25, 0.2, 0);
  colorBake(drawer, [], { single: true, cast: false });
  drawer.position.set(-11, 3.22, -47.9);
  L.add(drawer);
  const drip = mesh(track(L, new THREE.SphereGeometry(0.22, 10, 8)), track(L, umat('#bfe9ff', { transparent: true, opacity: 0.8, rough: 0.2 })), { cast: false });
  drip.position.set(-9.5, 3.5, -46.9);
  L.add(drip);
  return { ringMesh, hot, cold, fan, steam, cap, drawer, drip };
}
// Merge a little group into one mesh that keeps the given material (for things that swap materials)
function colorBakeKeep(group, material) {
  group.updateMatrixWorld(true);
  const gs = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const n of Object.keys(geo.attributes)) if (n !== 'position' && n !== 'normal') geo.deleteAttribute(n);
    geo.applyMatrix4(o.matrixWorld);
    gs.push(geo);
  });
  return mesh(mergeGeometries(gs, false), material);
}

// The rice bowl that rides the microwave turntable (dressed onto the engine's moving platform)
export function riceBowl() {
  const g = new THREE.Group();
  g.add(cyl(1.25, 0.9, 0.34, '#7fb8d6', 18));
  ell(g, 1.1, C.rice, 0, 0.12, 0, 1, 0.22, 1);
  colorBake(g, [], { single: true });
  return g;
}

// ------------------------------------------------------------------ stretch 4: the fridge
export function buildFridge(L) {
  const g = makeSet(L);
  const r = rnd(31);
  // the shell: glass shelf, ribbed back wall, right wall with the flap gap, frost along the top
  put(g, box(46, 0.2, 16, '#e4f3fb', { rough: 0.3 }), 35, 3.1, -54).castShadow = false;
  for (let i = 0; i < 12; i++) put(g, box(0.25, 16, 0.2, C.coldDeep), 13.5 + i * 4, 11.5, -61.65).castShadow = false;
  for (let i = 0; i < 16; i++) {
    const ic = put(g, cyl(0.02, 0.28 + r() * 0.2, 0.9 + r() * 1.2, C.ice, 6, { rough: 0.3 }), 14 + i * 2.8 + r(), 17.6, -61.4, Math.PI, 0, 0);
    ic.castShadow = false;
  }
  // German cake: three chocolate layers, coconut and pecan frosting between and on top, cherries
  for (const [y, h, c] of [[3.2, 0.6, C.choc], [3.8, 0.25, C.coconut], [4.05, 0.55, C.chocDeep], [4.6, 0.25, C.coconut], [4.85, 0.45, C.choc]]) put(g, rbox(6.2, h, 12, c, 0.1), 15.4, y + h / 2, -56);
  put(g, rbox(6.3, 0.14, 12.1, C.coconut, 0.06), 15.4, 5.33, -56).castShadow = false;
  for (let i = 0; i < 5; i++) pecan(g, 12.8 + r() * 0.9, 5.48, -57 + r() * 6, r() * 3, 0.5);
  put(g, box(3.8, 0.1, 11.9, '#fff6e4', { rough: 0.3 }), 16, 5.4, -56).castShadow = false; // the soft cream nobody can stand on
  for (const [x, z] of [[13.2, -51.2], [18.2, -51.4], [13.1, -55]]) {
    put(g, sph(0.42, '#c8324a', { rough: 0.3 }), x, 5.75, z);
    put(g, cyl(0.03, 0.03, 0.6, '#5f8a3a', 5), x + 0.1, 6.3, z, 0, 0, -0.3).castShadow = false;
  }
  // candy: a foil wrapper as the slide down, and wrapped sweets about the shelf
  put(g, box(4.2, 0.08, 3, C.foil, { rough: 0.3, metal: 0.4 }), 20.3, 4.3, -59.6, 0, 0, -0.56);
  for (const k of [-1, 1]) put(g, box(4.2, 0.3, 0.1, '#f3a6b5', { rough: 0.3 }), 20.3, 4.42, -59.6 + k * 1.5, 0, 0, -0.56).castShadow = false;
  candy(g, 20.6, 3.2, -49, '#f3a6b5', 0.5, 1.1);
  candy(g, 26.6, 3.2, -60.6, '#8fd3ea', -0.4, 1.2);
  candy(g, 19.6, 3.2, -60, '#f6c445', 1.2, 0.9);
  candy(g, 37.4, 3.2, -47.4, '#b79be0', 0.2, 1);
  candy(g, 56.2, 3.2, -59, '#f3a6b5', 0.9, 1);
  // cookies: the jar's contents, and three outside as the way up to the lid
  for (let i = 0; i < 4; i++) cookie(g, 25.5 + (r() - 0.5) * 0.6, 3.75 + i * 0.5, -55.5 + (r() - 0.5) * 0.6, 1.7, 40 + i);
  put(g, cyl(2.25, 2.25, 0.25, '#d9634f', 24), 25.5, 5.6, -55.5).castShadow = false; // the rubber seal
  for (const [i, x] of [20.2, 21.4, 22.6].entries()) for (let k = 0; k <= i * 2 + 1; k++) cookie(g, x + (k % 2) * 0.08, 3.2 + (0.5 + i * 0.7) * ((k + 1) / (i * 2 + 2)), -55.5 + (k % 3) * 0.06, 0.95, 50 + i * 7 + k);
  // pecan cake: a crumb-ledged cliff with a caramel top and pecans all over it
  put(g, box(6.1, 5, 16, C.sponge), 30.95, 5.7, -54);
  put(g, rbox(6.3, 0.3, 16.1, C.caramel, 0.1, { rough: 0.4 }), 30.95, 8.27, -54);
  for (let i = 0; i < 7; i++) put(g, rbox(0.5, 0.5 + r() * 1.2, 1 + r(), C.caramel, 0.2, { rough: 0.4 }), 27.8, 7.6 - r() * 0.5, -47.5 - i * 2.1).castShadow = false;
  for (let i = 0; i < 10; i++) pecan(g, 28.9 + r() * 4.2, 8.5, -60 + r() * 12.5, r() * 3, 0.8);
  for (let i = 0; i < 8; i++) put(g, rbox(0.5, 0.35, 0.9, '#c98d47', 0.1), 27.75, 3.9 + r() * 3.4, -47 - r() * 14).castShadow = false;
  put(g, rbox(2.2, 0.5, 2.2, C.sponge, 0.2), 33, 10.95, -60.4); // the crumb nook the heart is on
  put(g, box(2.2, 2.6, 0.6, C.sponge), 33, 9.6, -61.4);
  // crumb ledges down the far side
  for (const [x, h] of [[34.9, 6.8], [36.3, 5.2], [37.7, 4.1]]) put(g, rbox(1.6, h - 3.2, 3.4, x > 36 ? '#d69d55' : C.sponge, 0.2), x, 3.2 + (h - 3.2) / 2, -58.6);
  // mansaf: a platter of rice with a broth lake, lamb, almonds and parsley
  put(g, rbox(12.6, 0.3, 15.6, '#dfe6ea', 0.14, { rough: 0.4, metal: 0.4 }), 44.6, 3.32, -54);
  put(g, box(8.2, 0.1, 14.6, C.broth, { rough: 0.3 }), 45, 3.56, -54).castShadow = false;
  for (const [x, w] of [[39.9, 2.4], [49.6, 1.6]]) {
    put(g, rbox(w, 0.5, 15, C.rice, 0.22), x, 3.65, -54);
    for (let i = 0; i < 9; i++) ell(g, 0.6, C.rice, x + (r() - 0.5) * w * 0.7, 3.85, -47.5 - i * 1.6 + r(), 1.2, 0.35, 1).castShadow = false;
  }
  for (const [x, z, s] of [[43.5, -49.5, 1], [46.8, -58.5, 1.2], [44.2, -59.6, 0.8], [47.2, -50.3, 0.9]]) put(g, rbox(1.5 * s, 0.8 * s, 1.2 * s, C.lamb, 0.3), x, 3.8, z, 0, r() * 3, 0);
  for (let i = 0; i < 12; i++) {
    const m = ell(g, 0.16, i % 3 ? '#f0d9a8' : '#6fae4e', 41.6 + r() * 6.8, 3.65, -60.5 + r() * 13, 1.6, 0.5, 0.8);
    m.rotation.y = r() * 3;
    m.castShadow = false;
  }
  put(g, cyl(0.95, 1.1, 2.3, C.lamb, 12), 40.6, 4.65, -54); // the lamb chunk the wrap's near end rests on
  // burger hill: bun, patty, cheese, lettuce, tomato, sesame
  put(g, cyl(2.9, 2.7, 0.7, C.bun, 22), 51.6, 3.55, -54);
  put(g, cyl(3.05, 3.05, 0.25, C.lettuce, 14), 51.6, 4.0, -54).castShadow = false;
  put(g, cyl(2.8, 2.8, 0.55, C.patty, 22), 51.6, 4.4, -54);
  put(g, box(4.6, 0.12, 4.6, C.cheese), 51.6, 4.74, -54, 0, 0.78, 0).castShadow = false;
  put(g, cyl(2.5, 2.5, 0.25, C.tomato, 20), 51.6, 4.92, -54).castShadow = false;
  ell(g, 2.9, C.bunTop, 51.6, 5.0, -54, 1, 0.32, 1);
  for (let i = 0; i < 14; i++) {
    const a = r() * 6.28;
    const d = r() * 2;
    const s = ell(g, 0.1, '#fff3d6', 51.6 + Math.cos(a) * d, 5.9 - d * d * 0.07, -54 + Math.sin(a) * d, 1.6, 0.6, 0.9);
    s.rotation.y = a;
    s.castShadow = false;
  }
  put(g, rbox(1.3, 1.7, 3, C.bun, 0.3), 55.1, 4.05, -54);
  put(g, rbox(1.2, 0.8, 2.6, C.bun, 0.3), 56.2, 3.6, -54);
  crumbs(g, 61, 10, 19, 27, -60, -47, 3.2, C.cookie, 0.25);
  crumbs(g, 62, 8, 50, 57, -60, -47, 3.2, C.bunTop, 0.22);
  // the ice chute over the flap
  put(g, rbox(1.4, 1.4, 1.6, '#3f4a55', 0.2), 57.4, 9.4, -54);
  bake(g);

  // two patches of cream that stiffen under the spray
  const creamMat = track(L, umat('#fff0d2', { rough: 0.35 }));
  const creamIce = track(L, umat(C.ice, { rough: 0.2, emissive: '#bfe9ff', ei: 0.3 }));
  const padGeo = track(L, new THREE.CylinderGeometry(1, 1.05, 0.2, 20));
  const pads = [15.05, 16.95].map((x) => {
    const m = mesh(padGeo, creamMat, { cast: false });
    m.position.set(x, 5.48, -59.6);
    L.add(m);
    return m;
  });
  // the back wall glows a little, and the light bar: the fridge is a blue-lit cave
  const shell = [
    [46, 17, 0.4, 35, 11.5, -61.9],
    [0.6, 16, 13, 12, 11.2, -52.5],
    [0.6, 11, 3.2, 12, 13.7, -60.5],
    [0.6, 17, 6, 58.2, 11.7, -59],
    [0.6, 17, 6, 58.2, 11.7, -49],
    [0.6, 12.6, 4, 58.2, 13.9, -54],
  ].map(([w, h, d, x, y, z]) => new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  const back = mesh(track(L, mergeGeometries(shell, false)), track(L, umat(C.cold, { emissive: '#8fcdf2', ei: 0.42 })), { cast: false });
  L.add(back);
  const bar = mesh(track(L, new THREE.BoxGeometry(40, 0.5, 0.4)), track(L, umat('#eafaff', { emissive: '#bfe9ff', ei: 1.1 })), { cast: false, receive: false });
  bar.position.set(35, 18.6, -61.5);
  L.add(bar);
  // the jar: glass, and its lid (which tilts up from its front rim when it is propped)
  const glass = track(L, umat('#dff4fb', { transparent: true, opacity: 0.32, rough: 0.1 }));
  const jar = mesh(track(L, new THREE.CylinderGeometry(2.2, 2.2, 2.3, 24, 1, true)), glass, { cast: false, receive: false });
  jar.position.set(25.5, 4.35, -55.5);
  L.add(jar);
  const lid = new THREE.Group();
  put(lid, cyl(2.3, 2.3, 0.22, '#cfe6f3', 24, { rough: 0.3 }), 2.2, 0.11, 0);
  put(lid, sph(0.45, '#cfe6f3', { rough: 0.3 }), 2.2, 0.5, 0);
  colorBake(lid, [], { single: true });
  lid.position.set(23.3, 5.6, -55.5);
  L.add(lid);
  const honeyMat = track(L, umat(C.honey, { rough: 0.25, emissive: '#b8702f', ei: 0.2 }));
  const honeyIce = track(L, umat('#fff0c8', { rough: 0.3, emissive: '#bfe9ff', ei: 0.25 }));
  const honey = mesh(track(L, new THREE.ConeGeometry(0.5, 1, 10)), honeyMat, { cast: false });
  honey.position.set(27.3, 6.2, -55.5);
  L.add(honey);
  // the drip on the top shelf that freezes into a pole
  const pole = mesh(track(L, new THREE.CylinderGeometry(0.7, 0.8, 1, 12)), track(L, umat(C.ice, { rough: 0.2, emissive: '#bfe9ff', ei: 0.25, transparent: true, opacity: 0.85 })), { cast: false });
  pole.position.set(31.2, 8.4, -60.2);
  L.add(pole);
  // the shawarma: a wrap that sags, with foil round one end
  const wg = new THREE.CylinderGeometry(0.95, 0.95, 8, 14, 20).rotateZ(Math.PI / 2).scale(1, 0.5, 1.25);
  const wcol = new Float32Array(wg.attributes.position.count * 3);
  const cw = new THREE.Color();
  for (let i = 0; i < wg.attributes.position.count; i++) {
    const x = wg.attributes.position.getX(i);
    cw.set(x > 2.6 ? C.foil : Math.abs(((x + 4) % 1.6) - 0.8) < 0.14 ? '#c9a064' : C.wrap);
    wcol.set([cw.r, cw.g, cw.b], i * 3);
  }
  wg.setAttribute('color', new THREE.BufferAttribute(wcol, 3));
  const wrapMat = track(L, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  const wrapIce = track(L, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, emissive: new THREE.Color('#bfe9ff'), emissiveIntensity: 0.35 }));
  const wrap = mesh(track(L, wg), wrapMat);
  wrap.position.set(45, 5.33, -54);
  L.add(wrap);
  const base = wg.attributes.position.array.slice();
  let last = -1;
  const sag = (k) => {
    if (Math.abs(k - last) < 0.004) return;
    last = k;
    const p = wg.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, base[i * 3 + 1] - k * 2.1 * Math.sin(((base[i * 3] + 4) / 8) * Math.PI));
    p.needsUpdate = true;
  };
  // the bread slice the toaster throws
  const bread = new THREE.Group();
  bread.add(rbox(4.8, 0.4, 2.4, '#f3d9a4', 0.15));
  put(bread, rbox(4.9, 0.42, 0.2, '#c98a3e', 0.08), 0, 0, 1.2);
  put(bread, rbox(4.9, 0.42, 0.2, '#c98a3e', 0.08), 0, 0, -1.2);
  colorBake(bread, [], { single: true });
  bread.visible = false;
  L.add(bread);
  // the door flap and its hinge
  // (its own material: it goes see-through as it lifts, so it never hides the two)
  const flap = mesh(track(L, new THREE.BoxGeometry(0.3, 4.2, 3.9).translate(0, -2.1, 0)), track(L, umat('#9aa9b5', { rough: 0.6, transparent: true, opacity: 1 })), { cast: false });
  flap.position.set(58.2, 7.5, -54);
  L.add(flap);
  const hinge = mesh(track(L, new THREE.CylinderGeometry(0.3, 0.3, 4, 10).rotateX(Math.PI / 2)), track(L, umat('#6c7780', { rough: 0.4 })), { cast: false });
  hinge.position.set(57.9, 7.5, -54);
  L.add(hinge);
  return { pads, creamMat, creamIce, lid, honey, honeyMat, honeyIce, pole, wrap, wrapMat, wrapIce, sag, bread, flap, hinge };
}

// One ice cube (the pool is small, so each is its own little mesh with a shared look)
let cubeGeo = null;
export function makeCube(L, shared) {
  if (!shared.mat) {
    shared.mat = track(L, umat(C.ice, { transparent: true, opacity: 0.8, rough: 0.15, emissive: '#bfe9ff', ei: 0.2 }));
    shared.hard = track(L, umat('#f4fcff', { transparent: true, opacity: 0.95, rough: 0.2, emissive: '#bfe9ff', ei: 0.4 }));
    cubeGeo = track(L, new THREE.BoxGeometry(1.2, 1.1, 1.2));
  }
  const m = mesh(cubeGeo, shared.mat, { cast: false });
  m.visible = false;
  L.add(m);
  return m;
}

// ------------------------------------------------------------------ stretch 5: the long counter and the sink
export function buildGalley(L) {
  const out = { ladles: [], rapids: [] };
  for (let part = 0; part < 5; part++) {
    const g = makeSet(L);
    const z0 = -44 - part * 36;
    const len = Math.min(36, z0 - END);
    const zc = z0 - len / 2;
    put(g, box(15.8, 3.2, len, C.cab), 66.2, 1.6, zc).castShadow = false;
    put(g, box(15.9, 0.2, len, C.stone), 66.2, 3.1, zc).castShadow = false;
    put(g, box(0.5, 20, len, C.wall), 74.4, 10, zc).castShadow = false;
    if (part > 0) put(g, box(0.5, 20, len, C.wall), 58.05, 10, zc).castShadow = false;
    put(g, box(5.2, 0.1, len, C.latte, { rough: 0.3 }), 66, 3.24, zc).castShadow = false;
    const r = rnd(70 + part);
    for (let i = 0; i < 7; i++) put(g, tor(0.8 + r(), 0.1, C.milk, { rough: 0.3 }, 4), 64.4 + r() * 3.2, 3.3, z0 - r() * len, Math.PI / 2, 0, r() * 6).castShadow = false;
    crumbs(g, 80 + part, 12, 59, 63, z0 - len, z0, 3.2, C.cookie, 0.3);
    crumbs(g, 90 + part, 12, 69, 73.6, z0 - len, z0, 3.2, C.sponge, 0.3);
    // things a counter has on it: a jar of spoons, a sugar bowl, a bread board
    if (part === 0) {
      put(g, cyl(1.6, 1.4, 3.6, C.mint, 16), 71.6, 5, -66);
      for (let i = 0; i < 3; i++) put(g, cyl(0.12, 0.12, 4, '#b3844f', 6), 71.2 + i * 0.4, 7.4, -66, 0.15 * (i - 1), 0, 0.12 * (i - 1));
      put(g, rbox(3.2, 0.3, 6, '#b3844f', 0.1), 60.8, 3.35, -70);
    } else if (part === 1) {
      put(g, cyl(1.5, 1.2, 1.8, '#ffffff', 16), 61, 4.1, -96);
      ell(g, 1.4, '#fbf6ea', 61, 5, -96, 1, 0.4, 1);
      put(g, cyl(1.3, 1.3, 2.6, C.yellow, 16), 71.8, 4.5, -104);
    } else if (part === 2) {
      put(g, rbox(3, 2.2, 2, C.pink, 0.4), 60.8, 4.3, -128);
      put(g, cyl(1.2, 1.2, 3, '#8fcf6a', 14), 71.8, 4.7, -138);
    } else if (part === 3) {
      put(g, cyl(2, 1.4, 1.4, '#f2a03d', 16), 61.2, 3.9, -166);
      for (const [x, z, c] of [[60.6, -166.4, '#e8584b'], [61.8, -165.6, '#f6c445'], [61.3, -167, '#8fcf6a']]) put(g, sph(0.8, c), x, 5, z);
      put(g, rbox(2.4, 3, 2.4, C.mint, 0.4), 71.6, 4.7, -176);
    }
    // the splashback vents, one per ladle, and the arm each ladle hangs from
    for (const z of LADLES) {
      if (z > z0 || z <= z0 - len) continue;
      put(g, rbox(0.3, 1.6, 2.6, '#9aa9b5', 0.1), 74.1, 7, z);
      for (let i = 0; i < 4; i++) put(g, box(0.34, 0.14, 2.3, '#6c7780'), 74.05, 6.5 + i * 0.34, z).castShadow = false;
      put(g, cyl(0.12, 0.12, 8.2, '#8e9aa3', 6), 70, 9.2, z, 0, 0, Math.PI / 2);
    }
    bake(g);
  }
  wallTiles(L, -44 - END, 9, 74.1, 8, (-44 + END) / 2, -Math.PI / 2, '#cfe8e4', '#f4fbfa', 3);
  wallTiles(L, -62 - END, 9, 58.35, 8, (-62 + END) / 2, Math.PI / 2, '#f3dcc8', '#fbf1e6', 3, 0.45);
  // the ladles
  for (const z of LADLES) {
    const l = new THREE.Group();
    put(l, cyl(0.14, 0.14, 4.4, '#b9c4cc', 6, { rough: 0.35 }), 0, -2.2, 0);
    const bowl = put(l, sph(1.15, '#cfd6db', { rough: 0.35 }), 0, -4.9, 0);
    bowl.scale.set(1, 0.7, 1);
    colorBake(l, [], { single: true });
    l.position.set(66, 9.2, z);
    L.add(l);
    out.ladles.push(l);
  }
  // the rapids: churned foam that the spray sets into a ramp
  const foamMat = track(L, umat('#fff6e6', { rough: 0.4 }));
  const rampMat = track(L, umat(C.ice, { rough: 0.2, emissive: '#bfe9ff', ei: 0.3 }));
  const fg = [];
  const r = rnd(99);
  for (let i = 0; i < 9; i++) fg.push(new THREE.SphereGeometry(0.35 + r() * 0.3, 8, 6).translate((r() - 0.5) * 4.6, 0.1, (r() - 0.5) * 1.4));
  const foamGeo = track(L, mergeGeometries(fg, false));
  const rampGeo = track(L, new THREE.BoxGeometry(5, 0.3, 3).rotateX(0.28).translate(0, 0.35, 0));
  for (const z of RAPIDS) {
    const m = mesh(foamGeo, foamMat, { cast: false });
    m.position.set(66, 3.3, z);
    L.add(m);
    out.rapids.push({ m, foamGeo, rampGeo, foamMat, rampMat });
  }
  // the sink: steel basin, tap, plug, the latte falling in, and the study door glowing beyond
  const s = makeSet(L);
  put(s, box(15.8, 0.6, 26, C.steel, { rough: 0.35 }), 66.2, 0.3, -163).castShadow = false;
  put(s, box(15.8, 12, 0.6, C.wall), 66.2, 6, -176.2).castShadow = false;
  put(s, box(0.5, 20, 26, C.wall), 74.4, 10, -163).castShadow = false;
  put(s, box(0.5, 20, 26, C.wall), 58.05, 10, -163).castShadow = false;
  put(s, box(5, 2.7, 0.3, C.latte, { rough: 0.3 }), 66, 1.9, -150.2).castShadow = false;
  put(s, cyl(1.5, 1.5, 0.3, '#3b3f4a', 20), 66, 0.75, -166);
  put(s, tor(0.5, 0.1, '#8e9aa3', {}), 66, 1.1, -166);
  put(s, cyl(0.7, 0.9, 6, C.steel, 12, { rough: 0.3 }), 66, 6.2, -174.5);
  put(s, tor(2.2, 0.55, C.steel, { rough: 0.3 }, Math.PI), 66, 9.2, -172.3, 0, Math.PI / 2, 0);
  for (const k of [-1, 1]) put(s, cyl(0.6, 0.6, 1, k < 0 ? '#5aa7d8' : C.red, 10), 66 + k * 3, 3.9, -174.8);
  put(s, box(15.8, 0.6, 3, C.stone), 66.2, 3.0, -175);
  put(s, box(6.6, 8.6, 0.2, '#8a6239'), 70, 8.3, -175.8).castShadow = false; // the door to the study, ajar
  put(s, cyl(0.2, 0.2, 2.4, '#4a3340', 6), 71.2, 6.4, -175.4).castShadow = false; // a desk lamp's outline in it
  put(s, cyl(0.4, 1.1, 1, '#4a3340', 10), 71.2, 8, -175.4).castShadow = false;
  put(s, box(4.4, 0.3, 0.3, '#4a3340'), 70, 5.2, -175.4).castShadow = false;
  s.position.z = END + 150; // the sink was drawn for a counter ending at -150
  bake(s);
  const glow = mesh(track(L, new THREE.PlaneGeometry(5.8, 7.8)), track(L, umat('#ffe9b8', { emissive: '#ffcf7a', ei: 0.9 })), { cast: false, receive: false });
  glow.position.set(70, 8.3, -175.65 + END + 150);
  L.add(glow);
  // the knocked glass the river comes from
  const cup = new THREE.Group();
  put(cup, cyl(2.6, 2, 6.4, '#eaf6fb', 20, { rough: 0.2 }), 0, 3.2, 0);
  put(cup, cyl(2.3, 1.9, 3, C.latte, 20), 0, 1.7, 0);
  put(cup, cyl(2.45, 2.3, 1, C.milk, 20), 0, 3.7, 0);
  colorBake(cup, [], { single: true });
  cup.position.set(69.8, 3.2, -51.6);
  L.add(cup);
  // Mishmish herself, sitting by the glass she knocked over: as big as a house from down here
  const cat = makeCat();
  cat.root.scale.setScalar(13);
  cat.root.position.set(71.4, 3.2, -63.5);
  cat.root.rotation.y = -1.75;
  cat.root.traverse((o) => {
    if (o.isMesh && o.material && o.material.map) track(L, o.material.map);
  });
  L.add(cat.root);
  // the sled: a slice of pecan cake
  const sled = new THREE.Group();
  sled.add(rbox(3.4, 0.9, 4.6, C.sponge, 0.2));
  put(sled, rbox(3.5, 0.22, 4.7, C.caramel, 0.08, { rough: 0.4 }), 0, 0.5, 0);
  put(sled, rbox(3.42, 0.25, 4.62, '#fff3dc', 0.05), 0, -0.1, 0);
  for (const [x, z, a] of [[-1.2, -1.7, 0.4], [1.2, -1.6, -0.5], [-1.25, 1.7, 1], [1.2, 1.8, 2]]) pecan(sled, x, 0.68, z, a, 0.45);
  colorBake(sled, [], { single: true });
  L.add(sled);
  // one crumb that keeps falling on the sled: the ride's only hazard
  const crumb = rbox(0.7, 0.5, 0.6, C.cookie, 0.15);
  crumb.visible = false;
  L.add(crumb);
  return { ...out, cup, sled, cat, crumb };
}

// What a keepsake looks like in place of the engine's dewdrop
export function keepsakeMesh(L, c, kind) {
  const m = c.mesh;
  if (kind === 'heart') {
    m.geometry = track(L, heartGeo(0.5, 0.08));
    m.material = track(L, umat('#f06a8a', { metal: 0.6, rough: 0.25, emissive: '#c8324a', ei: 0.35 }));
  } else if (kind === 'beans') {
    const a = new THREE.SphereGeometry(0.2, 10, 8).scale(1, 0.7, 1.5).translate(-0.2, 0, 0);
    const b = new THREE.SphereGeometry(0.2, 10, 8).scale(1, 0.7, 1.5).translate(0.2, 0, 0);
    m.geometry = track(L, mergeGeometries([a, b], false));
    m.material = track(L, umat('#6b4230', { rough: 0.5, emissive: '#3a2218', ei: 0.3 }));
  } else {
    m.geometry = track(L, new THREE.BoxGeometry(0.5, 0.5, 0.04));
    m.material = track(L, umat('#ffe680', { emissive: '#f2c14e', ei: 0.4 }));
  }
}
