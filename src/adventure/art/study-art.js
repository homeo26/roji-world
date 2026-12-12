// Chapter 3's set: the study at thimble size. Everything here is dressing or a thing the level moves;
// the colliders, the pieces and the rules are in ../levels/study.js. What stands still is merged by the
// level builder; what the level moves is returned from the function that made it, marked live.

import * as THREE from 'three';
import * as util from '../../util.js';
import * as K from '../../places/home/kit.js';

const { box, rbox, cyl, sph, tor, at, rot } = K;
const WOOD = '#c99562';
const WOOD_D = '#9a6b42';
const PLASTIC = '#3b4350';
const CREAM = '#f4efe6';
const PAPER = '#fff8ea';
const CORAL = '#ef6b5e';
const TEAL = '#4fa3a0';
const STEEL = '#aebbc6';
const FXA = 75.5; // the diploma's place along the wall shelf (the level's FX)

const grp = (...kids) => {
  const g = new THREE.Group();
  g.add(...kids);
  return g;
};
// A line of words on a plane, facing +z unless turned
export function label(L, text, w, h, x, y, z, { ry = 0, rx = 0, bg = PAPER, fg = '#4a3340', tw = 448, th = 140 } = {}) {
  const tex = L.textPlate(text, { w: tw, h: th, bg, fg });
  (L.textures = L.textures || []).push(tex);
  const m = util.mesh(new THREE.PlaneGeometry(w, h), L.own(util.umat('#ffffff', { map: tex, rough: 0.9 })), { cast: false });
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, 0);
  return m;
}

// Homama's code, as a tall texture that scrolls
export function codeTex(L) {
  const tex = util.canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#1d2433';
    c.fillRect(0, 0, w, h);
    const cols = ['#8fd694', '#ffd98a', '#9fd0ff', '#f58fb4', '#e6e9ef'];
    const r = util.rng(7);
    c.font = '600 20px ui-monospace, monospace';
    const words = ['const bugs = 0;', 'function wish() {', '  return closer;', '}', 'if (roji) hug();', 'while (true) care();', 'let tea = brew(2);', '// side by side', 'export default us;', 'await sunrise();', 'test("home", ok);', 'for (day of life)'];
    for (let i = 0; i < 20; i++) {
      const y = 22 + i * 25.6;
      c.fillStyle = '#56627a';
      c.fillText(String(i + 1).padStart(2, ' '), 10, y);
      c.fillStyle = cols[Math.floor(r() * cols.length)];
      c.fillText(words[i % words.length], 52 + (i % 4 === 2 ? 22 : 0), y);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return L.own(tex);
}

// The letter the screen types by itself; draw(n) shows its first n characters
export const LETTER = 'Dear you, I like our desks in one room. I like hearing you type while I read. Stay close. Always yours.';
export function letterScreen(L) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const x = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  L.own(tex);
  let shown = -1;
  const draw = (n) => {
    n = Math.min(LETTER.length, n);
    if (n === shown) return;
    shown = n;
    x.fillStyle = '#fff8ea';
    x.fillRect(0, 0, 512, 320);
    x.fillStyle = '#ef6b5e';
    x.fillRect(0, 0, 512, 34);
    x.fillStyle = '#ffffff';
    x.font = `600 20px ${util.FONT}`;
    x.fillText('untitled letter', 14, 24);
    x.fillStyle = '#4a3340';
    x.font = `600 30px ${util.FONT}`;
    const words = LETTER.slice(0, n).split(' ');
    let line = '';
    let y = 78;
    for (const w of words) {
      const t = line ? `${line} ${w}` : w;
      if (x.measureText(t).width > 470 && line) {
        x.fillText(line, 22, y);
        y += 40;
        line = w;
      } else line = t;
    }
    x.fillText(line + (n < LETTER.length ? '_' : ''), 22, y);
    tex.needsUpdate = true;
  };
  draw(0);
  const g = grp(at(rbox(9.6, 6.6, 0.4, PLASTIC, 0.2), 0, 3.3, 0));
  const face = util.mesh(new THREE.PlaneGeometry(9, 5.6), L.own(util.umat('#ffffff', { map: tex, emissive: '#ffffff', ei: 0.12, rough: 0.6 })), { cast: false });
  face.position.set(0, 3.4, 0.22);
  g.add(face, at(box(10.4, 0.3, 4, STEEL), 0, 0.15, 1.6));
  return { g, draw };
}

// ------------------------------------------------------------------ the room and the floor
export function room(L) {
  const g = new THREE.Group();
  const floor = util.mesh(new THREE.PlaneGeometry(70, 240), util.mat('#b98a5e', { rough: 0.95 }), { cast: false });
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -0.02, -95);
  g.add(floor);
  // floorboards
  for (let i = 0; i < 24; i++) g.add(at(box(70, 0.02, 0.12, '#a37a50'), 0, 0, 14 - i * 9.3));
  // the wall on the left, with a skirting board
  g.add(at(box(0.6, 40, 240, '#f1e2cf'), -20, 20, -95), at(box(0.9, 1.6, 240, CREAM), -19.6, 0.8, -95));
  // the far wall, where the diploma hangs
  g.add(at(box(160, 40, 0.8, '#f1e2cf'), 35, 20, -188.8));
  // the rug
  const rug = at(rbox(15, 0.12, 13, '#d98b7a', 0.05), 0, 0.06, -1);
  g.add(rug);
  for (let i = 0; i < 5; i++) g.add(at(box(14.2, 0.02, 0.5, i % 2 ? '#fbe3c4' : '#b9604f'), 0, 0.13, 3.6 - i * 2.3));
  // a pencil, a paper ball and a clip on the floor
  const pencil = grp(rot(cyl(0.32, 0.32, 9, '#f4c24e', 8), 0, 0, Math.PI / 2), at(rot(cyl(0.02, 0.32, 0.9, '#e8c9a0', 8), 0, 0, -Math.PI / 2), 4.95, 0, 0), at(rot(cyl(0.33, 0.33, 0.7, '#f58fb4', 8), 0, 0, Math.PI / 2), -4.6, 0, 0));
  pencil.position.set(-5.5, 0.34, -2.5);
  pencil.rotation.y = 0.5;
  g.add(pencil);
  g.add(at(K.sm ? K.sm(new THREE.IcosahedronGeometry(1.1, 0), PAPER) : sph(1.1, PAPER, undefined, 6), 5.5, 1, -1.5));
  L.dress(g);
}

// A desk chair: the seat is a collider in the level; this is the cushion, the stem and the wheels
export function chair(color, back = -1) {
  const g = new THREE.Group();
  g.add(at(rbox(7.4, 0.9, 5.4, color, 0.35), 0, -0.45, 0));
  g.add(at(cyl(0.5, 0.5, 2.2, STEEL, 10), 0, -1.9, 0));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = at(rot(box(3.2, 0.3, 0.5, PLASTIC), 0, -a, 0), Math.cos(a) * 1.6, -2.7, Math.sin(a) * 1.6);
    const wheel = at(sph(0.42, '#2c323c', undefined, 8), Math.cos(a) * 3.1, -2.75, Math.sin(a) * 3.1);
    g.add(leg, wheel);
  }
  // the back rest, off to the side so it never stands between the camera and the two
  g.add(at(rbox(0.9, 6.5, 5, color, 0.35), back * 4.1, 3, 0), at(box(0.4, 1.4, 0.6, STEEL), back * 3.9, -0.2, 0));
  return g;
}

export function boxFile(L) {
  const g = grp(at(label(L, 'TAXES 2019', 4.2, 1.2, 0, 1.9, 1.52, { bg: PAPER }), 0, 1.9, 1.52));
  g.add(at(tor(0.5, 0.09, STEEL, undefined, Math.PI * 2, 6, 14), 0, 0.9, 1.56));
  return g;
}

// ------------------------------------------------------------------ the drawer
export function drawer(L) {
  const g = new THREE.Group();
  // what lives in a desk drawer
  const clip = (x, z, ry) => {
    const c = grp(at(rot(tor(0.7, 0.07, STEEL, { metal: 0.6, rough: 0.35 }, Math.PI, 6, 12), Math.PI / 2, 0, 0), 0, 0, -1), at(rot(tor(0.7, 0.07, STEEL, { metal: 0.6, rough: 0.35 }, Math.PI, 6, 12), -Math.PI / 2, 0, 0), 0, 0, 1));
    c.add(at(rot(cyl(0.07, 0.07, 2, STEEL, 6, { metal: 0.6, rough: 0.35 }), Math.PI / 2, 0, 0), 0.7, 0, 0), at(rot(cyl(0.07, 0.07, 2, STEEL, 6, { metal: 0.6, rough: 0.35 }), Math.PI / 2, 0, 0), -0.7, 0, 0));
    c.position.set(x, 3.08, z);
    c.rotation.y = ry;
    return c;
  };
  g.add(clip(-2.6, -34, 0.4), clip(2.7, -39.4, -0.5));
  const battery = (x, z, ry) => {
    const b = grp(rot(cyl(0.55, 0.55, 2.4, '#3a3f4a', 12), 0, 0, Math.PI / 2), at(rot(cyl(0.56, 0.56, 0.7, '#e2b23e', 12), 0, 0, Math.PI / 2), 0.9, 0, 0), at(rot(cyl(0.2, 0.2, 0.25, STEEL, 8), 0, 0, Math.PI / 2), 1.35, 0, 0));
    b.position.set(x, 3.55, z);
    b.rotation.y = ry;
    return b;
  };
  g.add(battery(-2.4, -39.2, 0.2), battery(2.6, -33.4, 1.3));
  g.add(at(rbox(1.8, 0.8, 1.1, '#f58fb4', 0.12), -2.9, 3.4, -36.4), at(rbox(1.8, 0.8, 0.5, '#6fa8dc', 0.1), -2.9, 3.4, -35.7));
  g.add(at(box(2.2, 0.7, 2.2, '#ffe27a'), 3, 3.35, -36.6), at(rot(tor(0.9, 0.35, '#e8d2a8', undefined, Math.PI * 2, 8, 16), Math.PI / 2, 0, 0), -2.7, 3.36, -32.9));
  // the pin tray, sunk into the drawer floor
  g.add(at(box(8.4, 0.2, 3, '#7a5a3c'), 0, 1.6, -37));
  for (let i = 0; i < 16; i++) {
    const x = -3.4 + (i % 8) * 0.95 + (i > 7 ? 0.4 : 0);
    const z = -37.7 + (i > 7 ? 1.3 : 0);
    g.add(at(cyl(0.02, 0.1, 0.9, STEEL, 6), x, 2.15, z), at(sph(0.26, i % 3 ? CORAL : '#ffd257', undefined, 8), x, 1.82, z));
  }
  // the binder clip that is the gate's frame
  g.add(at(box(0.5, 2.8, 0.7, '#2c323c'), -3.9, 4.4, -39.2), at(box(0.5, 2.8, 0.7, '#2c323c'), 3.9, 4.4, -39.2));
  g.add(label(L, 'things we might need', 5, 0.9, 0, 4.9, -42.97, { bg: '#ffe27a' }));
  L.dress(g);
  // the drawer's own front, which slides aside
  const front = grp(at(rbox(8.4, 2.6, 0.5, WOOD, 0.12), 0, 1.3, 0), at(rbox(3, 0.35, 0.5, STEEL, 0.12), -2, 1.5, 0.6), at(box(0.25, 0.3, 0.5, STEEL), -3.2, 1.5, 0.35), at(box(0.25, 0.3, 0.5, STEEL), -0.8, 1.5, 0.35));
  const latch = at(rbox(0.9, 0.5, 0.2, '#ffd257', 0.08), 0.9, 1.5, 0.3);
  front.add(latch);
  front.position.set(0, 3, -32.2);
  K.bake(front, [latch]);
  L.live(L.add(front));
  return { front, latch };
}

// ------------------------------------------------------------------ Homama's desk and the cable
export function hisDesk(L) {
  const g = new THREE.Group();
  // mouse, mug, notes
  const mouse = at(sph(1.5, CREAM, undefined, 14), -4.6, 6.3, -50);
  mouse.scale.set(0.8, 0.45, 1.25);
  g.add(mouse, at(box(0.12, 0.05, 1, '#c9d3dc'), -4.6, 6.98, -50.6));
  g.add(at(cyl(1.5, 1.3, 2.8, '#7fb7c9', 16), 5.4, 7.4, -48.6), at(cyl(1.32, 1.32, 0.1, '#c8935f', 16), 5.4, 8.7, -48.6), at(rot(tor(0.8, 0.2, '#7fb7c9', undefined, Math.PI * 2, 8, 14), 0, Math.PI / 2, 0), 5.4, 7.4, -46.9));
  g.add(at(box(2.4, 0.06, 2.4, '#ffe27a'), -1.5, 6.04, -47.6), at(box(2.4, 0.06, 2.4, '#f58fb4'), -3.6, 6.05, -52.4));
  // the power strip
  g.add(at(rbox(3, 0.7, 4.6, CREAM, 0.15), 4.4, 6.35, -52), at(box(0.9, 0.1, 0.9, '#d9d2c5'), 4.9, 6.72, -50.6), at(box(0.9, 0.1, 0.9, '#d9d2c5'), 4.9, 6.72, -53.2));
  // three cables over the gap, bound with ties
  for (const [x, c] of [[-0.62, '#3b4350'], [0, '#e9e4d8'], [0.62, '#5d6b82']]) g.add(at(rot(cyl(0.42, 0.42, 12, c, 10), Math.PI / 2, 0, 0), x, 5.62, -59));
  for (const z of [-55, -60.6, -63.2]) g.add(at(box(2.3, 0.5, 0.25, '#2c323c'), 0, 5.8, z));
  g.add(at(rot(cyl(0.42, 0.42, 3.4, '#e9e4d8', 10), 0, 0, Math.PI / 2), 2.6, 5.62, -53.4));
  L.dress(g);
  const rocker = at(rbox(1.3, 0.3, 0.9, CORAL, 0.08), 4.9, 6.78, -51.9);
  L.live(L.add(rocker));
  // the plug that has to go in before the switch means anything
  const plug = grp(at(rbox(1.5, 1.1, 1.2, CREAM, 0.15), 0, 0.55, 0), at(box(0.7, 0.14, 0.2, STEEL), 1, 0.55, -0.3), at(box(0.7, 0.14, 0.2, STEEL), 1, 0.55, 0.3), at(rot(cyl(0.22, 0.22, 2.6, '#e9e4d8', 8), 0, 0, Math.PI / 2), -2, 0.3, 0));
  plug.position.set(-3.6, 6, -50.2);
  L.live(L.add(K.bake(plug)));
  // the sparks on the live stretch: four small stars the level shows and hides
  const sparkMat = L.own(util.umat('#fff1b8', { emissive: '#ffd257', ei: 1.6 }));
  const sparks = [];
  for (let i = 0; i < 5; i++) {
    const s = util.mesh(new THREE.OctahedronGeometry(0.2), sparkMat, { cast: false });
    s.position.set(-0.6 + (i % 3) * 0.6, 6.3, -56 - i * 1.05);
    L.live(L.add(s));
    sparks.push(s);
  }
  const phone = grp(at(rbox(4.6, 0.25, 1.9, '#2c323c', 0.1), 0, 0.125, 0), at(box(4, 0.02, 1.5, '#9fd0ff', { emissive: '#6fb6ff', ei: 0.5 }), 0, 0.262, 0));
  phone.position.set(0, 6, -62.2);
  L.live(L.add(K.bake(phone)));
  return { rocker, sparks, phone, plug };
}

// ------------------------------------------------------------------ Roji's desk: the books
const SPINES = [
  ['ANATOMY', '#5c8fc9'],
  ['CARDIOLOGY', '#d4685c'],
  ['PEDIATRICS', '#6bb38a'],
  ['THE BIG ATLAS', '#8a6fb5'],
];
export function books(L) {
  const g = new THREE.Group();
  // pages along the side of each volume and a title on the spine that faces the two
  const tops = [7.1, 8.2, 9.3, 10.8];
  const z0 = [-75, -77.5, -80, -82.5];
  for (let i = 0; i < 4; i++) {
    if (i === 2) continue; // the missing volume
    const h = tops[i] - 6;
    g.add(at(box(0.08, h - 0.3, 2.3, PAPER), 3.02, 6 + h / 2, z0[i] - 1.25), at(box(0.08, h - 0.3, 2.3, PAPER), -3.02, 6 + h / 2, z0[i] - 1.25));
    g.add(label(L, SPINES[i][0], 5.2, 0.8, 0, tops[i] - 0.55, z0[i] + 0.02, { bg: SPINES[i][1], fg: '#ffffff' }));
  }
  g.add(label(L, 'MEDICINE, VOL. 9', 5.2, 0.8, 0, 10.2, -84.98, { bg: '#c9884f', fg: '#ffffff' }));
  // her stethoscope lying on the desk, as big as a garden hose
  const st = new THREE.Group();
  st.add(at(rot(tor(1.6, 0.16, '#3b4a63', undefined, Math.PI * 1.2, 6, 20), Math.PI / 2, 0, 0.4), 0, 0, 0), at(rot(cyl(0.16, 0.16, 4, '#3b4a63', 8), Math.PI / 2, 0, 0.5), 2.2, 0, 1.6));
  st.add(at(cyl(0.9, 1, 0.4, STEEL, 16, { metal: 0.6, rough: 0.35 }), 3.2, 0.1, 3.4), at(cyl(0.75, 0.75, 0.1, CREAM, 16), 3.2, 0.35, 3.4));
  st.position.set(-5.6, 6.2, -71.5);
  g.add(st);
  // a pen as the ruler's pivot, and a prescription pad
  g.add(at(rot(cyl(0.38, 0.38, 3.2, '#4f7fc4', 10), Math.PI / 2, 0, 0), 0.2, 6.38, -72), at(box(3, 0.3, 3.6, PAPER), 5.6, 6.15, -68), at(box(3, 0.12, 0.5, '#6bb38a'), 5.6, 6.36, -66.5));
  L.dress(g);
  // the ruler that tips, and the volume that flies
  const ruler = grp(at(rbox(5.6, 0.16, 1.5, '#ffd257', 0.05), 0, 0, 0));
  for (let i = 0; i < 11; i++) ruler.add(at(box(0.05, 0.02, i % 5 === 0 ? 0.9 : 0.5, '#7a5a3c'), -2.5 + i * 0.5, 0.09, 0.3));
  ruler.position.set(0.2, 6.85, -72);
  L.live(L.add(K.bake(ruler)));
  const book = grp(at(rbox(2.3, 1.1, 2.3, '#6bb38a', 0.1), 0, 0.55, 0), at(box(2.1, 0.9, 0.06, PAPER), 0, 0.55, -1.16));
  book.add(label(L, 'VOL. 3', 2, 0.7, 0, 0.55, 1.17, { bg: '#6bb38a', fg: '#ffffff', tw: 256, th: 100 }));
  L.live(L.add(K.bake(book)));
  // the anatomy book and its cover
  const ana = grp(at(rbox(3.6, 0.5, 2.6, PAPER, 0.06), 0, 0.25, 0));
  const cover = grp(at(rbox(3.7, 0.12, 2.7, '#5c8fc9', 0.05), 1.85, 0, 0));
  cover.position.set(-1.85, 0.56, 0);
  const page = util.mesh(new THREE.PlaneGeometry(1.5, 2), L.own(util.umat('#fff1b8', { emissive: '#ffd257', ei: 0.0, rough: 0.8 })), { cast: false });
  page.rotation.x = -Math.PI / 2;
  page.position.set(0.7, 0.515, 0);
  ana.add(cover, page);
  ana.position.set(-1.6, 10.8, -88);
  L.live(L.add(ana));
  return { ruler, book, cover, page };
}

// ------------------------------------------------------------------ the monitors
export function monitors(L, tex) {
  const g = new THREE.Group();
  // monitor one, seen from behind and above: its top edge is the walkway
  g.add(at(rbox(10.4, 4.6, 0.5, PLASTIC, 0.2), 0, 8.4, -92.2), at(cyl(0.8, 1.1, 2.2, PLASTIC, 12), 0, 7.1, -91.2));
  // monitor two faces the two as they cross: a wall of his code
  g.add(at(rbox(10.6, 8, 0.6, PLASTIC, 0.25), 0, 6.7, -104.9));
  // the webcam ledge
  g.add(at(rbox(2.2, 0.5, 2.2, PLASTIC, 0.15), -5, 10.52, -94), at(rot(cyl(0.5, 0.5, 0.3, '#1d2433', 12), Math.PI / 2, 0, 0), -5, 10.2, -92.85));
  L.dress(g);
  const mat = L.own(util.umat('#ffffff', { map: tex, emissive: '#ffffff', ei: 0.18, rough: 0.5 }));
  const screen = util.mesh(new THREE.PlaneGeometry(9.8, 7.2), mat, { cast: false });
  screen.position.set(0, 6.8, -104.58);
  L.live(L.add(screen));
  return { screen };
}

// ------------------------------------------------------------------ the keyboard
export const ROWS = [
  { z: -120, floor: 6.2, dir: 1 },
  { z: -122.6, floor: 8.7, dir: -1 },
  { z: -125.2, floor: 11.2, dir: 1 },
  { z: -127.8, floor: 13.7, dir: -1 },
];
export const NKEY = 12;
export const BEAT = 1.3; // seconds a key stays the front of the crest before the next one takes over
export const keyX = (row, j) => (ROWS[row].dir > 0 ? -8.25 + j * 1.5 : 8.25 - j * 1.5);
export function keyboard(L) {
  const g = new THREE.Group();
  // the case, a row of fixed keys along the front, and the caps on the two space bars
  g.add(at(rbox(23.4, 0.5, 2.2, '#d9d2c5', 0.1), 0, 5.95, -117.6));
  for (let i = 0; i < 14; i++) g.add(at(rbox(1.3, 0.5, 1.3, i % 5 === 0 ? CORAL : CREAM, 0.12), -9.75 + i * 1.5, 6.45, -117.6));
  for (const [x, y, z] of [[10.4, 7.4, -120], [-10.4, 9.9, -122.6], [10.4, 12.4, -125.2]]) g.add(label(L, 'SPACE', 1.6, 0.6, x, y - 0.5, z + 1.12, { bg: CREAM, tw: 256, th: 100 }));
  g.add(label(L, 'ENTER', 1.9, 0.7, -10.6, 14.4, -127.8 + 1.12, { bg: CORAL, fg: '#ffffff', tw: 256, th: 100 }));
  // the legends: along the fixed row at the front, and on the riser under each row that moves
  const legend = (text, y, z, rx) => {
    const tex = L.own(util.canvasTexture(1024, 64, (c, w, h) => {
      c.fillStyle = '#e9e2d4';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#6b6257';
      c.font = `600 44px ${util.FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (let k = 0; k < text.length; k++) c.fillText(text[k], ((1.5 + k * 1.5) / 19.5) * w, h / 2 + 2);
    }));
    const m = util.mesh(new THREE.PlaneGeometry(19.5, 1), L.own(util.umat('#ffffff', { map: tex, rough: 0.9 })), { cast: false });
    m.position.set(0, y, z);
    m.rotation.x = rx;
    return m;
  };
  g.add(legend('1234567890-=', 6.72, -117.6, -Math.PI / 2));
  g.add(legend('ASDFGHJKL;:"', 8.2, ROWS[1].z + 1.31, 0), legend('ZXCVBNM,./?!', 10.7, ROWS[2].z + 1.31, 0), legend('QWERTYUIOP[]', 13.2, ROWS[3].z + 1.31, 0));
  L.dress(g);
  // the thirty keys that move: one instanced mesh, its colours telling the beat
  const geo = new THREE.BoxGeometry(1.36, 1.3, 2.05);
  const mat = L.own(util.umat('#ffffff', { rough: 0.6 }));
  const keys = new THREE.InstancedMesh(geo, mat, ROWS.length * NKEY);
  keys.castShadow = true;
  keys.receiveShadow = true;
  keys.frustumCulled = false;
  L.live(L.add(keys));
  return { keys };
}

// Mishmish's tail: all of the cat that fits on a desk at this size
export function tail(L) {
  const g = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const s = sph(1.25 - i * 0.07, i % 2 ? '#f0a04b' : '#e88c35', undefined, 10);
    s.position.set(i * 1.9, Math.sin(i * 0.6) * 0.5, 0);
    s.scale.set(1.25, 1, 1);
    g.add(s);
  }
  g.add(at(sph(0.8, '#fff3df', undefined, 10), 17, 0.2, 0));
  K.bake(g);
  g.visible = false;
  L.live(L.add(g));
  return g;
}

// ------------------------------------------------------------------ the pen mug
export function mug(L, cx, cz) {
  const g = new THREE.Group();
  g.add(at(cyl(3.5, 3.3, 5.9, '#f0d9a8', 24), cx, 9, cz), at(rot(tor(1.6, 0.4, '#f0d9a8', undefined, Math.PI * 2, 8, 16), 0, Math.PI / 2, 0), cx + 3.9, 9, cz));
  g.add(at(cyl(3.3, 3.3, 0.12, '#5b4a3c', 24), cx, 11.95, cz));
  g.add(label(L, 'best doctor', 3.4, 0.9, cx, 9.6, cz + 3.45, { bg: '#f0d9a8', fg: CORAL }));
  // pens and pencils standing in it
  const pens = [[-2.2, -1.4, 5.5, '#4f7fc4'], [2.3, -1.6, 6.5, CORAL], [-1.2, -2.6, 7.4, '#f4c24e'], [0.9, -2.7, 5, '#6bb38a'], [2.9, 0.4, 4.4, '#8a6fb5'], [-2.9, 0.6, 6, '#f4c24e']];
  for (const [x, z, h, c] of pens) g.add(at(cyl(0.34, 0.34, h, c, 8), cx + x, 12 + h / 2, cz + z), at(cyl(0.03, 0.34, 0.8, '#e8c9a0', 8), cx + x, 12.4 + h, cz + z));
  // the ruler that slopes down to the shelf: a railway, with an eraser for a car (the level's mover)
  const rail = grp(at(box(1.5, 0.14, 12.6, '#ffd257'), 0, 0, 0));
  for (let i = 0; i < 24; i++) rail.add(at(box(i % 5 === 0 ? 0.9 : 0.5, 0.02, 0.05, '#7a5a3c'), 0.3, 0.08, -6 + i * 0.52));
  rail.position.set(cx - 2.9, 9.6, cz - 8.6);
  rail.rotation.set(-Math.atan2(4, 8.2), Math.atan2(4.2, 8.2), 0, 'YXZ');
  g.add(rail);
  // the desk speaker that shakes the rail
  L.dress(g);
  const speaker = grp(at(rbox(3.2, 5.2, 3, '#39424f', 0.25), 0, 2.6, 0), at(rot(cyl(1.1, 1.1, 0.2, '#1d2433', 18), Math.PI / 2, 0, 0), 0, 3.4, 1.5), at(rot(cyl(0.5, 0.5, 0.2, '#1d2433', 14), Math.PI / 2, 0, 0), 0, 1.3, 1.5), at(rot(cyl(0.45, 0.45, 0.22, '#9fb0bd', 12), Math.PI / 2, 0, 0), 0, 3.4, 1.52));
  speaker.position.set(cx - 7.4, 6, cz - 8.8);
  speaker.rotation.y = 0.5;
  L.live(L.add(K.bake(speaker)));
  const pen = grp(at(cyl(0.4, 0.4, 5, TEAL, 8), 0, 2.5, 0), at(cyl(0.42, 0.42, 0.9, CREAM, 8), 0, 4.6, 0));
  pen.position.set(cx - 1.8, 12, cz + 1.4);
  L.live(L.add(K.bake(pen)));
  return { pen, speaker };
}

// ------------------------------------------------------------------ the anatomy shelf
export function shelf(L) {
  const g = new THREE.Group();
  // a jar of cotton, a pill organiser and a reflex hammer
  g.add(at(cyl(1.4, 1.4, 2.6, '#dfeef2', 14, { transparent: true, opacity: 0.6 }), -4.2, 9.3, -151.5), at(cyl(1.45, 1.45, 0.3, STEEL, 14), -4.2, 10.7, -151.5));
  for (let i = 0; i < 4; i++) g.add(at(rbox(1.1, 0.7, 1.4, ['#f58fb4', '#ffd257', '#8fd694', '#9fd0ff'][i], 0.1), 3 + (i % 2) * 1.2, 8.35, -151 - Math.floor(i / 2) * 1.5));
  g.add(at(rot(cyl(0.18, 0.18, 5, STEEL, 8), 0, 0, Math.PI / 2), -3, 8.2, -166), at(rot(cyl(0.7, 0.7, 0.5, CORAL, 3), 0, 0, Math.PI / 2), -0.4, 8.5, -166));
  L.dress(g);
  // the alarm clock
  const clock = grp(at(rot(cyl(2, 2, 1.1, CORAL, 20), Math.PI / 2, 0, 0), 0, 2.2, 0), at(rot(cyl(1.7, 1.7, 0.1, PAPER, 20), Math.PI / 2, 0, 0), 0, 2.2, 0.56));
  clock.add(at(sph(0.7, STEEL, { metal: 0.5, rough: 0.4 }, 10), -1.3, 4.2, 0), at(sph(0.7, STEEL, { metal: 0.5, rough: 0.4 }, 10), 1.3, 4.2, 0), at(box(0.12, 1.2, 0.05, '#4a3340'), 0, 2.7, 0.63), at(rot(box(0.12, 0.9, 0.05, '#4a3340'), 0, 0, 1.2), 0.4, 2.35, 0.63));
  clock.add(at(box(0.3, 0.6, 0.6, CORAL), -1.2, 0.3, 0), at(box(0.3, 0.6, 0.6, CORAL), 1.2, 0.3, 0));
  clock.position.set(-3.7, 8, -155.4);
  clock.rotation.y = 0.35;
  L.live(L.add(K.bake(clock)));
  // its ringing, drawn: three arcs across the shelf that are the wall while it rings
  const ringMat = L.own(util.umat('#ffd257', { emissive: '#ffb830', ei: 1.1, transparent: true, opacity: 0.75 }));
  const waves = new THREE.Group();
  for (const r of [3.2, 5.6, 8]) waves.add(util.mesh(new THREE.TorusGeometry(r, 0.09, 6, 30, Math.PI), ringMat, { cast: false, receive: false }));
  waves.position.set(-3.7, 8.1, -155.4);
  L.live(L.add(waves));
  // the heart model on its stand
  const heart = grp(util.mesh(K.heartGeo(2.6, 1.1), util.mat('#d84a55', { rough: 0.55 })));
  heart.add(at(cyl(0.25, 0.25, 0.9, '#9fd0ff', 8), -0.5, 1.5, 0), at(cyl(0.25, 0.25, 0.9, '#f58fb4', 8), 0.5, 1.5, 0));
  heart.position.set(-3.6, 10.1, -159.5);
  L.live(L.add(K.bake(heart)));
  L.dress(grp(at(cyl(0.2, 0.2, 1.2, STEEL, 8), -3.6, 8.6, -159.5), at(cyl(1.1, 1.3, 0.3, WOOD_D, 14), -3.6, 8.15, -159.5)));
  // the skeleton: he stands by the gap and his long arm is the way over
  const bone = '#f3ecdf';
  const sk = new THREE.Group();
  sk.add(at(sph(0.8, bone, undefined, 12), 0, 6.3, 0), at(box(0.5, 0.3, 0.2, '#4a3340'), 0, 6.15, 0.72), at(cyl(0.14, 0.14, 2.6, bone, 6), 0, 4.2, 0));
  for (let i = 0; i < 4; i++) sk.add(at(rot(tor(0.75 - i * 0.07, 0.07, bone, undefined, Math.PI * 2, 5, 14), Math.PI / 2, 0, 0), 0, 5 - i * 0.42, 0));
  sk.add(at(box(1.3, 0.35, 0.5, bone), 0, 2.9, 0), at(cyl(0.12, 0.12, 2.8, bone, 6), -0.4, 1.4, 0), at(cyl(0.12, 0.12, 2.8, bone, 6), 0.4, 1.4, 0), at(box(1.6, 0.2, 1.4, WOOD_D), 0, 0.1, 0));
  // the near arm hangs down to the spot
  sk.add(at(rot(cyl(0.11, 0.11, 2.6, bone, 6), 0, 0, 0.5), -1.5, 4.3, 0));
  sk.position.set(3.6, 8, -162);
  L.dress(sk);
  const arm = grp(at(rbox(1.9, 0.3, 4.9, bone, 0.14), 0, -0.15, -2.45), at(sph(0.5, bone, undefined, 8), 0, -0.1, -4.9), at(sph(0.5, bone, undefined, 8), 0, -0.1, 0));
  arm.position.set(0, 8, -163.8);
  L.live(L.add(K.bake(arm)));
  return { clock, heart, arm, waves };
}

// ------------------------------------------------------------------ the lab coat and the diploma
export function coat(L) {
  const g = new THREE.Group();
  // the chair back the coat hangs on, and the wall shelf above with the frame
  g.add(at(rbox(7.6, 0.5, 0.5, STEEL, 0.2), 0, 14.25, -180.3)); // the rail the coat hangs from
  // the diploma, leaning, with the gap behind it glowing like a bedroom lamp
  const frame = grp(at(rbox(6, 4.4, 0.3, '#c9a24f', 0.1), 0, 0, 0), at(box(5.2, 3.6, 0.05, PAPER), 0, 0, 0.17));
  frame.add(label(L, 'Doctor of Medicine: Roji', 4.6, 1.3, 0, 0.4, 0.21, { bg: PAPER }), at(sph(0.35, CORAL, undefined, 10), 1.6, -1.1, 0.25));
  for (const c of frame.children) c.position.x += 3;
  frame.position.set(FXA - 3, 16.25, -187.8);
  L.live(L.add(K.bake(frame)));
  const gap = util.canvasTexture(256, 256, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#ffe6b8');
    gr.addColorStop(1, '#f7b6c8');
    c.fillStyle = gr;
    c.fillRect(0, 0, w, h);
    const cols = ['#f58fb4', '#9fd0ff', '#ffd257', '#8fd694', '#c9a0e8'];
    for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) {
      c.fillStyle = cols[(i + j * 2) % 5];
      c.fillRect(i * 52, 170 + j * 44, 50, 42);
    }
  });
  L.own(gap);
  const glow = util.mesh(new THREE.PlaneGeometry(4.6, 4.4), L.own(util.umat('#ffffff', { map: gap, emissive: '#ffffff', ei: 0.35 })), { cast: false });
  glow.position.set(FXA, 16.2, -188.35);
  g.add(glow, at(rbox(5.2, 0.4, 0.5, WOOD, 0.1), FXA, 18.6, -188.3), at(box(0.4, 4.6, 0.5, WOOD), FXA - 2.5, 16.3, -188.3), at(box(0.4, 4.6, 0.5, WOOD), FXA + 2.5, 16.3, -188.3));
  // what else lives on a wall shelf: a small cactus and a photo of the fountain
  g.add(at(cyl(0.7, 0.55, 1, '#c9754f', 12), 79, 14.5, -187.2), at(sph(0.75, '#6bb38a', undefined, 10), 79, 15.6, -187.2), at(rbox(2.2, 1.8, 0.2, WOOD_D, 0.08), 6.4, 15, -188.1), at(box(1.8, 1.4, 0.05, '#bfe7f0'), 6.4, 15, -187.98));
  L.dress(g);
  // the coat itself: it sways until somebody pins the hem
  const c = new THREE.Group();
  c.add(at(rbox(6.4, 5.2, 0.5, '#ffffff', 0.25), 0, -2.6, 0), at(rot(rbox(1.5, 4.4, 0.5, '#ffffff', 0.25), 0, 0, 0.16), -3.8, -2.3, 0), at(rot(rbox(1.5, 4.4, 0.5, '#ffffff', 0.25), 0, 0, -0.16), 3.8, -2.3, 0));
  c.add(at(rot(box(1.6, 0.9, 0.2, '#f4f7fa'), 0, 0, 0.5), -0.8, -0.3, 0.3), at(rot(box(1.6, 0.9, 0.2, '#f4f7fa'), 0, 0, -0.5), 0.8, -0.3, 0.3), at(box(1.5, 1.2, 0.1, '#eef3f6'), 1.7, -3.4, 0.3));
  for (let i = 0; i < 3; i++) c.add(at(sph(0.16, '#9fb0bd', undefined, 8), 0, -1.4 - i * 1.1, 0.3));
  c.add(label(L, 'Dr. Roji', 1.3, 0.45, -1.7, -1.4, 0.31, { bg: '#ffffff', fg: '#3b4a63', tw: 256, th: 90 }));
  c.position.set(0, 14.3, -180.22);
  c.scale.y = 1.2;
  L.live(L.add(K.bake(c)));
  return { coat: c, frame };
}

// ------------------------------------------------------------------ the three keepsakes
export function crane() {
  const g = grp(at(rot(cyl(0.02, 0.42, 0.5, PAPER, 4), 0, 0.78, Math.PI / 2), 0, 0, 0));
  g.add(at(rot(box(0.7, 0.02, 0.36, '#ffe9ec'), 0, 0, 0.5), 0, 0.2, 0.2), at(rot(box(0.7, 0.02, 0.36, '#ffe9ec'), 0, 0, -0.5), 0, 0.2, -0.2), at(rot(cyl(0.01, 0.06, 0.4, CORAL, 4), 0, 0, -0.9), 0.4, 0.22, 0));
  return g;
}
export function stick() {
  return grp(at(rbox(0.3, 0.14, 0.7, '#6fb6ff', 0.04), 0, 0, 0), at(box(0.22, 0.09, 0.26, STEEL), 0, 0, 0.46));
}
export function flower() {
  const g = grp(at(sph(0.12, '#ffd257', undefined, 8), 0, 0, 0));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const p = at(sph(0.17, '#f58fb4', undefined, 8), Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0);
    p.scale.z = 0.3;
    g.add(p);
  }
  g.add(at(cyl(0.02, 0.02, 0.5, '#6bb38a', 5), 0, -0.38, 0));
  return g;
}

// The desk fan on the wall shelf, and the wind it throws across the middle step
export function fan(L, x = 14) {
  const g = grp(at(cyl(0.9, 1.1, 0.4, PLASTIC, 14), 0, 0.2, 0), at(cyl(0.16, 0.16, 1.6, STEEL, 8), 0, 1.1, 0), at(rot(tor(1.5, 0.08, STEEL, undefined, Math.PI * 2, 6, 24), 0, 0, 0), 0, 2.2, 0.35), at(rot(cyl(0.35, 0.35, 0.5, PLASTIC, 10), Math.PI / 2, 0, 0), 0, 2.2, 0.1));
  g.position.set(x, 14, -187.9);
  L.dress(g);
  const blades = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const b = at(box(1.3, 0.45, 0.05, '#9fd0ff'), 0.7, 0, 0);
    const h = grp(b);
    h.rotation.z = (i / 3) * Math.PI * 2;
    blades.add(h);
  }
  blades.position.set(x, 16.2, -187.5);
  L.live(L.add(K.bake(blades)));
  const wind = new THREE.Group();
  const mat = L.own(util.umat('#ffffff', { transparent: true, opacity: 0.55 }));
  for (let i = 0; i < 4; i++) {
    const m = util.mesh(new THREE.BoxGeometry(0.06, 0.06, 1.2), mat, { cast: false, receive: false });
    m.position.set(-1 + i * 0.7, -0.6 + (i % 2) * 0.9, 1);
    wind.add(m);
  }
  wind.position.set(x, 15.6, -187.6);
  L.live(L.add(wind));
  return { blades, wind };
}

// Mishmish's stretch of the wall shelf: book ends that make nooks along the wall, a roof of light over
// each (shown while the nook is pulsed solid), a bell, and her paw
export function paw(L, xs) {
  const g = new THREE.Group();
  const cols = ['#5c8fc9', '#d4685c', '#6bb38a', '#8a6fb5', '#c9884f'];
  for (const [i, x] of xs.entries()) {
    g.add(at(rbox(0.5, 2.6, 1.9, cols[i % 5], 0.08), x - 1.4, 15.3, -187.4), at(rbox(0.5, 2.6, 1.9, cols[(i + 2) % 5], 0.08), x + 1.4, 15.3, -187.4));
    g.add(at(box(2.3, 0.08, 1.9, '#e9e2d4'), x, 14.05, -187.4));
  }
  // the bell on its hook, and a ball of wool at the far end
  g.add(at(sph(0.5, '#ffd257', { metal: 0.5, rough: 0.4 }, 10), 33.3, 15.9, -187.6), at(cyl(0.05, 0.05, 1.4, STEEL, 6), 33.3, 16.9, -187.6), at(sph(0.9, '#f58fb4', undefined, 10), 56.6, 14.9, -187.4));
  L.dress(g);
  const mat = L.own(util.umat('#7fe0d0', { emissive: '#3fbfae', ei: 0.5, transparent: true, opacity: 0.6 }));
  const roofs = xs.map((x) => {
    const m = util.mesh(new THREE.BoxGeometry(2.3, 0.14, 1.9), mat, { cast: false });
    m.position.set(x, 16.7, -187.4);
    m.visible = false;
    return L.live(L.add(m));
  });
  const p = grp(at(sph(1.5, '#f0a04b', undefined, 12), 0, 0, 0), at(sph(0.62, '#fff3df', undefined, 8), -1.1, -0.2, 0.8), at(sph(0.62, '#fff3df', undefined, 8), -1.3, -0.2, 0), at(sph(0.62, '#fff3df', undefined, 8), -1.1, -0.2, -0.8), at(rot(cyl(1.15, 1.25, 14, '#e88c35', 10), 0, 0, Math.PI / 2), 7.6, 0.3, 0));
  K.bake(p);
  p.visible = false;
  L.live(L.add(p));
  return { paw: p, roofs };
}
