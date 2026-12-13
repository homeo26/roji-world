// Chapter 3 of Side by Side: The Study.
//
// Two desks, two jobs, one room. From the rug under the desks: dashed steps up a box file, a clip gate, the
// dashed steps between the two chairs, the drawer and what is in it, the live cable over to Roji's desk,
// the missing volume of her book stack, the bridge between his monitors, the keyboard that types by
// itself (the set piece), the pen mug, the alarm clock and the skeleton on her shelf, and her lab coat up
// to the diploma, behind which is the way to the bedroom.
//
// Roji's stethoscope pulse makes what is dashed solid for six seconds and makes hidden things answer;
// Homama's recorder leaves a blue copy of him that has weight (../art/study-tools.js). Everything that
// changes is a number in a piece's state or in the `sworld` piece, and what is shown is worked out from
// those numbers every frame, so the other device in a room sees the same study.

import * as THREE from 'three';
import '../art/study-tools.js';
import { KINDS } from '../pieces.js';
import * as A from '../art/study-art.js';
import { colorBake, bake } from '../../places/home/kit.js';

const V = new THREE.Vector3();
const M4 = new THREE.Matrix4();
const KEY_FRONT = new THREE.Color('#ffd257');
const KEY_UP = new THREE.Color('#fff6e4');
const KEY_DOWN = new THREE.Color('#a9b3c4');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mod = (a, n) => ((a % n) + n) % n;
const { ROWS, NKEY, keyX, BEAT } = A;
const MUG = [5, 12, -135];
const SLOT = [0, 9.3, -81.25];
const FX = 75.5; // where the diploma hangs along the wall shelf

// The chapter's own numbers, as one piece, so the host sends them with the rest
KINDS.sworld = () => {
  const state = { brake: 0, chair: 1, latch: 0, dr: 0, g0: 0, g2: 0, pin: 0, zap: 0, frame: 0, hb: 0, pw: 0, plug: 0, px: -3.6, book: 0, bz: -68.5, fly: 0, flips: 0, kn: 0, flower: 0, pen: 0, go: 0, beat: 0, tail: 0, tailDone: 0, launch: 0, arm: 0, said: 0 };
  const zero = { ...state };
  return { id: 'sworld', kind: 'sworld', pos: new THREE.Vector3(0, -50, 0), state, smooth: { beat: 0.5, hb: 0.5, pw: 0.5, tail: 0.5, chair: 0.2, dr: 0.3, g2: 0.3, frame: 0.2, arm: 0.2, px: 0.5, bz: 0.5 }, reset: () => Object.assign(state, zero), update() {} };
};

export default {
  id: 'study',
  chapter: 3,
  title: 'The Study',
  tagline: 'Side by Side, chapter 3',
  finds: 'keepsakes',
  tools: { roji: 'steth', homama: 'rec' },
  spawn: { roji: [-1.1, 0, 2.6], homama: [1.1, 0, 2.6] },
  sky: { sky: '#f3e6d6', fog: [80, 260], sun: [-12, 24, 16], shadow: 28 },
  camera: { back: 11, height: 7.2 },

  build(L) {
    const ph = L.physics;
    const host = L.host;
    const W = L.piece('sworld').state;
    L.piece('ghost');
    const solo = () => !(host.net && host.net.live);
    const lead = () => host.me;
    const slab = (x0, x1, z0, z1, top, color, thick = 0.5, cap = null) => L.slab({ at: [(x0 + x1) / 2, top - thick, (z0 + z1) / 2], size: [x1 - x0, thick, Math.abs(z1 - z0)], color, top: cap });
    const block = (x0, x1, z0, z1, top, color, cap = null) => slab(x0, x1, z0, z1, top, color, top, cap);
    // a collider that is only there some of the time
    const gate = (c) => {
      c.on = false;
      return (want) => {
        if (!!want === c.on) return;
        c.on = !!want;
        if (want) ph.add(c);
        else ph.remove(c);
      };
    };
    const wallGate = (x0, x1, z, top) => gate({ type: 'box', x: (x0 + x1) / 2, z, hw: (x1 - x0) / 2, hd: 0.3, top });
    const once = (bit, who, text) => {
      if (W.said & bit || !L.owner) return;
      W.said |= bit;
      L.say(who, text, 2400);
    };
    const inZ = (a, z0, z1) => a.pos.z < z0 && a.pos.z > z1;
    const near = (a, x, z, d) => Math.hypot(a.pos.x - x, a.pos.z - z) < d;
    // a slab of gate that lifts out of the way: its look only, the collider is a wallGate
    const lift = (x, y, z, w, h, color) => {
      const g = new THREE.Group();
      const m = L.util.mesh(new THREE.BoxGeometry(w, h, 0.4), L.util.mat(color, { rough: 0.8 }));
      m.position.y = h / 2;
      const bar = L.util.mesh(new THREE.BoxGeometry(w * 0.9, 0.14, 0.52), L.pal.metal);
      bar.position.y = h * 0.6;
      g.add(m, bar);
      g.position.set(x, y, z);
      L.live(L.add(bake(g)));
      return g;
    };

    A.room(L);
    const code = A.codeTex(L);

    // ============================================================ 0. the rug, the box file and the clip gate
    L.checkpoint({ at: [0, 0, 1.4], name: 'The rug' });
    L.beat({ at: [0, 0, 0.4], r: 2.4, lines: [['homama', 'My desk from down here is a whole country.'], ['roji', 'Mine too. My books are mountains now.']] });
    L.beat({ at: [0, 0, -1.7], r: 2, lines: [['roji', 'Listen. Hollow things answer back.'], ['homama', 'You listen. I will be in two places.']] });
    L.sign({ at: [3.4, 0, -1.6], text: 'She listens. Dashes turn solid.', full: 'Dashed things turn solid when she listens', facing: -0.3 });
    L.piece('echo', { name: 'rug step', at: [0, 1, -3.4], size: [3.2, 0.3, 1.6] });
    L.piece('echo', { name: 'rug step', at: [0, 2, -5.1], size: [3.2, 0.3, 1.7] });
    block(-3.6, 3.6, -6, -9.4, 3, '#c8553d', '#d9705a');
    L.dress(A.boxFile(L), [0, 0, -6]);
    L.sign({ at: [-2.6, 3, -7], text: 'Blue pad: he leaves a copy', full: 'He leaves a copy on a blue pad', facing: 0.3 });
    const s0 = L.piece('spot', { name: 'clip', at: [2.2, 3, -7.9], want: () => !W.g0 && inZ(lead(), -5.6, -9.6) });
    L.beat({ at: [0, 3, -7.2], r: 1.9, lines: [['homama', 'Say hello to the other me.'], ['roji', 'Two of you. I can work with that.']] });
    const gate0 = wallGate(-3.7, 3.7, -9.6, 5.6);
    const lift0 = lift(0, 3, -9.6, 7.2, 2.4, '#2c323c');

    // ============================================================ 1. the dashed steps between the chairs
    block(-3.7, 3.7, -9.8, -14.5, 3, '#4fa3a0', '#5db3b0');
    L.dress(A.chair('#4fa3a0', -1), [0, 3, -12.15]);
    L.checkpoint({ at: [0, 3, -11], name: 'The first chair' });
    const p1 = L.piece('spot', { name: 'wheel', at: [2.3, 3, -12.6], want: () => !W.brake && inZ(lead(), -9.7, -24) });
    for (let i = 0; i < 3; i++) L.piece('echo', { name: 'chair step', at: [0, 3, -16 - i * 3], size: [2.6, 0.3, 3] });
    const chairB = L.live(L.add(A.chair('#e88a6a', 1)));
    const chairCap = L.util.mesh(new THREE.BoxGeometry(7.4, 0.12, 5.5), L.util.mat('#f0a084', { rough: 0.9 }), { cast: false });
    chairCap.position.y = 0.02;
    chairB.add(chairCap);
    bake(chairB);
    const chairCol = gate({ type: 'box', x: 0, z: -26.25, hw: 3.7, hd: 2.75, h: 3 });

    // ============================================================ 2. the drawer
    block(-4.2, 4.2, -29, -32.5, 3, '#c99562', '#f4efe6'); // the lower drawer, full of paper, as the doorstep
    L.checkpoint({ at: [0, 3, -27], name: 'The second chair' });
    const D = A.drawer(L);
    const latch = L.piece('echo', { name: 'latch', at: [0.9, 3, -31.8], keep: true, lampY: 2.4, label: 'Something is hidden in the panel', on: (p, on) => on && (W.latch = 1), want: () => !W.latch });
    const handle = L.piece('spot', { name: 'handle', at: [-2, 3, -31], spring: 2.4, want: () => W.latch && lead().pos.z > -32.6 });
    const drawerGate = wallGate(-4.2, 4.2, -32.3, 5.6);
    block(-4.2, 4.2, -32.5, -35.5, 3, '#b98558');
    block(-4.2, 4.2, -35.5, -38.5, 1.7, '#7a5a3c');
    block(-4.2, 4.2, -38.5, -43, 3, '#b98558');
    L.wall({ at: [-4.5, 2, -38.5], size: [0.6, 3.2, 13], color: '#c99562' });
    L.wall({ at: [4.5, 2, -38.5], size: [0.6, 3.2, 13], color: '#c99562' });
    L.zone({ x0: -4.2, x1: 4.2, z0: -35.5, z1: -38.5, below: 2.6 });
    L.checkpoint({ at: [0, 3, -33.6], name: 'Inside the drawer' });
    L.beat({ at: [0, 3, -34], r: 1.3, lines: [['homama', 'Our junk drawer is a whole warehouse.'], ['roji', 'Half of this junk is yours.']] });
    L.piece('echo', { name: 'pin bridge', at: [0, 3, -37], size: [2.4, 0.3, 3] });
    const s2 = L.piece('spot', { name: 'clip2', at: [2.7, 3, -34.3], want: () => inZ(lead(), -32.6, -39.4) });
    const gate2 = wallGate(-4.2, 4.2, -39.2, 5.2);
    const lift2 = lift(0, 3, -39.2, 7.4, 2.2, '#2c323c');
    for (let i = 0; i < 2; i++) L.piece('echo', { name: 'drawer step', at: [0, 4 + i, -40.75 - i * 1.5], size: [3.4, 0.3, 1.5] });

    // ============================================================ 3. his desk and the live cable
    block(-8, 8, -43, -54, 6, '#c99562', '#d8a877');
    L.checkpoint({ at: [0, 6, -46.6], name: "Homama's desk" });
    const H = A.hisDesk(L);
    L.beat({ at: [0, 6, -51.6], r: 2.2, lines: [['roji', 'That cable hums. Hold the switch, please.'], ['homama', 'Holding. Walk. Do not admire the sparks.']] });
    const rocker = L.piece('spot', { name: 'rocker', at: [2.2, 6, -52], want: () => W.plug && !W.pin && inZ(lead(), -47, -64) });
    L.sign({ at: [-5.6, 6, -48.4], text: 'Push the plug in first', facing: 0.4 });
    slab(-1.05, 1.05, -54, -64, 6, '#4a5263', 0.5);
    const hum = L.piece('echo', { name: 'hum', at: [0, 6, -55.2], reach: 1, hold: 6, lampY: 1.6, label: 'Which one is live?', want: () => !W.pin && !rocker.state.o && inZ(lead(), -52, -56) });
    const hush = L.piece('echo', { name: 'phone', at: [0, 6, -61.2], hold: 4, lampY: 1.5, label: 'It buzzes. Quiet it', want: () => inZ(lead(), -58, -63.4) });
    const phoneGate = wallGate(-1.05, 1.05, -61.4, 7.4);
    ph.add({ type: 'box', x: 0, z: -62.2, hw: 2.3, hd: 0.95, h: 6.25 });
    block(-12, 12, -64, -140, 6, '#d2a878', '#e0b98c');
    const pin = L.plate({ at: [2.4, 6, -65.8], r: 0.8, color: '#ef6b5e', label: 'Pin the switch' });
    L.checkpoint({ at: [-0.5, 6, -66.4], name: "Roji's desk" });

    // ============================================================ 4. the missing volume
    const B = A.books(L);
    const kick = L.piece('spot', { name: 'ruler', at: [2.6, 6, -72], spring: 1.2, label: 'Jump on the high end', want: () => W.book === 1 });
    block(-3, 3, -75, -77.5, 7.1, '#5c8fc9');
    block(-3, 3, -77.5, -80, 8.2, '#d4685c');
    block(-3, 3, -82.5, -85, 10.8, '#8a6fb5');
    block(-5, 5, -85, -90, 10.8, '#c9884f', '#fff8ea');
    const slotCol = gate({ type: 'box', x: 0, z: SLOT[2], hw: 3, hd: 1.25, h: SLOT[1] });
    L.sign({ at: [-4.2, 6, -70.2], text: 'Book onto the low end', full: 'Push the book onto the low end', facing: 0.5 });
    L.checkpoint({ at: [0, 10.8, -85.9], name: 'The top of the books' });
    const anaWant = () => !W.flower && near(lead(), -1, -88, 4.2) && lead().y > 10;
    const page = L.piece('echo', { name: 'page', at: [-0.9, 10.8, -88], hold: 8, mesh: B.page, label: 'One page glows', want: anaWant });
    const cover = L.piece('spot', { name: 'cover', at: [1.5, 10.8, -88.6], label: 'Hold the cover open', want: anaWant });
    const kFlower = L.collect({ at: [-0.9, 11.7, -88], kind: 'keepsake', mesh: A.flower(), name: 'A pressed flower', hidden: true });

    // ============================================================ 5. between the monitors
    slab(-5, 5, -90, -92.5, 10.8, '#3b4350', 0.4);
    const M = A.monitors(L, code);
    L.beat({ at: [0, 10.8, -90.4], r: 2, lines: [['roji', 'Your code says bugs equal zero.'], ['homama', 'That code is aspirational.']] });
    const mon = L.piece('spot', { name: 'monitor', at: [2.9, 10.8, -91.2], want: () => inZ(lead(), -89.4, -104.4) });
    const span = () => !!mon.state.o;
    for (let i = 0; i < 4; i++) L.piece('echo', { name: 'span', at: [0, 10.8, -94 - i * 3], size: [2.4, 0.3, 3], show: span, cond: span });
    L.piece('echo', { name: 'side', at: [-2.5, 10.8, -94], size: [2.6, 0.3, 2.2], show: span, cond: span, want: () => false });
    slab(-6.1, -3.8, -92.9, -95.1, 10.8, '#3b4350', 0.3);
    const kCrane = L.collect({ at: [-5, 11.5, -94], kind: 'keepsake', mesh: A.crane(), name: 'A paper crane' });
    slab(-5, 5, -104.5, -107, 10.8, '#3b4350', 0.4);
    L.zone({ z0: -92.6, z1: -104.4, below: 9.6 });
    L.checkpoint({ at: [0, 10.8, -105.7], name: 'The second monitor' });

    // ============================================================ 6. the typing bridge (the set piece)
    // the way down is the monitor arm's lift: its lock is hidden (she listens), its lever wants a weight (his copy)
    const lock = L.piece('echo', { name: 'lock', at: [0, 10.8, -106.4], keep: true, lampY: 1.4, label: 'The lift is locked somewhere', want: () => inZ(lead(), -104.6, -107.2) });
    const lever = L.piece('spot', { name: 'lever', at: [-2.9, 10.8, -105.7], label: 'Hold the lever', want: () => lock.state.o && inZ(lead(), -104.6, -110) && lead().y > 10 });
    let aboard2 = 0;
    const lift5 = L.mover({ path: [[0, 10.65, -108.35], [0, 5.85, -108.35]], size: [2.6, 0.3, 2.6], speed: 0.09, color: '#5d6b82', drive: () => (lock.state.o && lever.state.o && aboard2 > 1 ? 1 : 0) });
    const onLift = (a) => !(a.respawn > 0) && Math.abs(a.y - lift5.col.h) < 0.45 && Math.abs(a.pos.x) < 1.45 && Math.abs(a.pos.z + 108.35) < 1.45;
    for (const [x0, x1] of [[-5, -1.3], [1.3, 5]]) ph.add({ type: 'box', x: (x0 + x1) / 2, z: -107.05, hw: (x1 - x0) / 2, hd: 0.1, top: 11.3, see: true });
    for (const x of [-5.05, 5.05]) ph.add({ type: 'box', x, z: -105.75, hw: 0.1, hd: 1.3, top: 11.3, see: true });
    const liftGate = gate({ type: 'box', x: 0, z: -107.05, hw: 1.3, hd: 0.1, top: 11.3, see: true });
    const rim = new THREE.Group();
    for (const [x, z, w, d] of [[-3.15, -107, 3.7, 0.2], [3.15, -107, 3.7, 0.2], [-5, -105.75, 0.2, 2.5], [5, -105.75, 0.2, 2.5]]) {
      const m = L.util.mesh(new THREE.BoxGeometry(w, 0.35, d), L.util.mat('#2c323c', { rough: 0.8 }));
      m.position.set(x, 10.97, z);
      rim.add(m);
    }
    for (const x of [-1.5, 1.5]) {
      const m = L.util.mesh(new THREE.BoxGeometry(0.3, 5.2, 0.3), L.util.mat('#9fb0bd', { rough: 0.5 }));
      m.position.set(x, 8.4, -109.8);
      rim.add(m);
    }
    L.dress(rim);
    L.checkpoint({ at: [-3, 6, -116.4], name: 'The keyboard' });
    L.beat({ at: [-3, 6, -116.6], r: 3.4, lines: [['homama', 'The keyboard is typing without us.'], ['roji', 'Then we dance on the beat. Four, three.']], after: () => (W.go = 1) });
    block(-10.7, 10.7, -116.95, -118.25, 6.7, '#d9d2c5');
    const KB = A.keyboard(L);
    L.sign({ at: [-5.4, 6, -115.6], text: 'Step on the lit key', full: 'Step onto the key that lights, on the beat', facing: 0.2 });
    const keyCols = [];
    const keyH = new Float32Array(ROWS.length * NKEY);
    for (const [r, row] of ROWS.entries()) {
      block(-11.8, 11.8, row.z + 1.3, row.z - 1.3, row.floor, r % 2 ? '#cfc7b8' : '#d9d2c5');
      for (let j = 0; j < NKEY; j++) {
        keyCols.push(ph.add({ type: 'box', x: keyX(r, j), z: row.z, hw: 0.72, hd: 1.05, h: row.floor + 0.05 }));
        keyH[r * NKEY + j] = row.floor + 0.05;
      }
    }
    // the three space bars, each a bounce up to the next row, and Enter at the end of the last
    for (let r = 0; r < 3; r++) {
      const x = ROWS[r].dir * 10.4;
      block(x - 0.9, x + 0.9, ROWS[r].z + 1.1, ROWS[r].z - 1.1, ROWS[r].floor + 1, '#f4efe6');
      L.bounce({ at: [x, ROWS[r].floor + 1, ROWS[r].z], power: 10.4, r: 0.85, color: '#ffd257' });
      L.checkpoint({ at: [ROWS[r].dir * 10.1, ROWS[r + 1].floor, ROWS[r + 1].z], name: ['The second row', 'The third row', 'The last row'][r], r: 1.3 });
    }
    block(-11.6, -9.6, ROWS[3].z + 1.1, ROWS[3].z - 1.1, 14.9, '#ef6b5e', '#f58a7e');
    block(-11.8, 0, -129.1, -134, 13.7, '#8a6fb5', '#fff8ea'); // the fat book the screen stands on
    block(0, 11.8, -129.1, -131.5, 15.3, '#6bb38a', '#fff8ea'); // and a taller one behind the last row
    const letter = A.letterScreen(L);
    letter.g.position.set(-5.5, 13.7, -132.2);
    bake(letter.g);
    L.live(L.add(letter.g));
    const tail = A.tail(L);

    // ============================================================ 7. the pen mug
    ph.add({ type: 'circle', x: MUG[0], z: MUG[2], r: 3.3, h: 12 });
    const MG = A.mug(L, MUG[0], MUG[2]);
    L.checkpoint({ at: [MUG[0], 12, MUG[2] + 0.6], name: 'The pen mug' });
    L.beat({ at: [MUG[0], 12, MUG[2] + 0.6], r: 2.4, lines: [['roji', 'We landed in my pen mug.'], ['homama', 'Best landing of my career.']] });
    const atMug = () => lead().y > 11.5 && near(lead(), MUG[0], MUG[2], 4.4);
    const onMug = () => !W.pen && atMug();
    const hollow = L.piece('echo', { name: 'hollow', at: [MUG[0] - 1.8, 12, MUG[2] + 1.4], hold: 8, lampY: 5.4, label: 'One pen is hollow', want: onMug });
    const tip = L.piece('spot', { name: 'tip', at: [MUG[0] + 2, 12, MUG[2] - 0.4], label: 'Lean on the pen', want: onMug });
    const kStick = L.collect({ at: [MUG[0] + 1.2, 12.7, MUG[2] + 2], kind: 'keepsake', mesh: A.stick(), name: 'A memory stick', hidden: true });
    // the ruler railway down to her shelf: the eraser runs while the crank is held, and stops for the speaker
    const crank = L.piece('spot', { name: 'crank', at: [MUG[0] - 1.5, 12, MUG[2] - 1.9], label: 'Hold the crank', want: () => atMug() && lead().pos.z < MUG[2] - 0.6 });
    const speaker = L.piece('echo', { name: 'speaker', at: [1.6, 10, -143.6], hold: 5, high: 3.4, reach: 1.5, lampY: 2.2, label: 'Hush the speaker', want: () => ride.state.p > 0.2 && ride.state.p < 0.9 && aboard > 0 });
    let aboard = 0;
    let wait7 = 0;
    let empty7 = 0;
    const riding = (a) => !(a.respawn > 0) && Math.abs(a.y - ride.col.h) < 0.45 && Math.abs(a.pos.x - ride.col.x) < 1.45 && Math.abs(a.pos.z - ride.col.z) < 1.45;
    const shaken = () => ((ride.state.p > 0.3 && ride.state.p < 0.48) || (ride.state.p > 0.68 && ride.state.p < 0.84)) && !speaker.state.o; // the bass comes round twice
    const ride = L.mover({ path: [[4.2, 11.85, -139.5], [0, 7.85, -147.7]], size: [2.6, 0.3, 2.6], speed: 0.055, color: '#f58fb4', drive: () => (crank.state.o && aboard > 1.2 ? (shaken() ? 0.055 : 1) : aboard > 0 || empty7 < 1.5 ? 0.051 : 0) });
    L.sign({ at: [MUG[0] + 0.6, 12, MUG[2] - 2.6], text: 'The crank winds the car up', facing: 0.3 });
    ride.state.p = 1; // the car waits at the shelf end until the crank winds it up
    L.zone({ z0: -129, z1: -149, below: 7.4 });

    // ============================================================ 8. the anatomy shelf: the clock and the skeleton
    block(-6, 6, -149, -164, 8, '#f4efe6', '#fff8ea');
    L.checkpoint({ at: [0, 8, -150.6], name: "Roji's shelf" });
    const S = A.shelf(L);
    L.beat({ at: [0, 8, -158.6], r: 1.8, lines: [['roji', 'Hear it? My heart model keeps the beat.'], ['homama', 'Mine does too, next to you.']] });
    const clock = L.piece('echo', { name: 'clock', at: [0, 8, -153.4], hold: 4, lampY: 5.2, label: 'Quiet the alarm', want: () => inZ(lead(), -149.5, -156.4) });
    const clockGate = wallGate(-6, 6, -155.4, 12.4);
    // the heart model's two valves: flaps across the shelf that open on the beat, one after the other
    const valves = [-158.3, -160.5].map((z) => ({ z, gate: wallGate(-6, 6, z, 11), flap: lift(0, 8, z, 12, 1.5, '#e8808a') }));
    const hand = L.piece('spot', { name: 'hand', at: [2, 8, -162.3], label: 'Pull his hand down', want: () => inZ(lead(), -157, -168.6) });
    const armCol = gate({ type: 'box', x: 0, z: -165.3, hw: 0.95, hd: 1.35, h: 8 });
    L.piece('echo', { name: 'wrist', at: [0, 8, -167.55], size: [1.9, 0.3, 1.95], cond: () => W.arm > 0.85, show: () => W.arm > 0.85 });

    // ============================================================ 9. the lab coat and the diploma
    block(-6, 6, -168.5, -188.4, 8, '#f4efe6', '#fff8ea');
    L.checkpoint({ at: [0, 8, -170], name: 'Under the lab coat' });
    const CT = A.coat(L);
    const hem = L.piece('spot', { name: 'hem', at: [-2.9, 8, -172.3], label: 'Pin the hem', want: () => lead().pos.z < -168.6 && lead().y < 13.8 });
    const pinned = () => !!hem.state.o;
    for (let i = 0; i < 5; i++) L.piece('echo', { name: 'seam', at: [0, 9 + i, -174.2 - i * 1.4], size: [3.2, 0.3, 1.4], cond: pinned, want: pinned });
    block(-5, 5, -180.5, -188.4, 14, '#c99562', '#d8a877');
    // the wall shelf, sideways along the wall: the desk fan blows the middle step clear unless its switch is held
    block(5, 9.5, -183.4, -188.4, 14, '#c99562', '#d8a877');
    L.checkpoint({ at: [6.6, 14, -185.8], name: 'The wall shelf' });
    const onShelf = () => lead().y > 13.5 && lead().pos.x > 4.5;
    const fanSw = L.piece('spot', { name: 'fan switch', at: [8.3, 14, -184.5], label: 'Hold the fan switch', want: () => onShelf() && lead().pos.x < 18.6 });
    for (let i = 0; i < 3; i++) L.piece('echo', { name: 'shelf step', at: [11 + i * 3, 14, -186], size: [3, 0.3, 2.6], want: () => onShelf() });
    const FAN = A.fan(L, 14);
    // an island with the second fan's switch: a spring button, so his copy only stops it two seconds in five
    block(18.5, 22.5, -183.4, -188.4, 14, '#c99562', '#d8a877');
    L.checkpoint({ at: [20.4, 14, -186.6], name: 'The island on the shelf', r: 1.3 });
    const fanSw2 = L.piece('spot', { name: 'fan button', at: [20.5, 14, -184.4], spring: 2.6, label: 'A spring button: it will not stay down', want: () => onShelf() && lead().pos.x > 18.4 && lead().pos.x < 31.6 });
    for (let i = 0; i < 3; i++) L.piece('echo', { name: 'shelf step', at: [24 + i * 3, 14, -186], size: [3, 0.3, 2.6], want: () => onShelf() });
    const FAN2 = A.fan(L, 27);
    // Mishmish's stretch of the shelf: her paw sweeps it, slower while the bell rings (his copy), and a
    // dashed nook pulsed solid is the only shelter. Nobody is hurt: the paw only carries you back.
    block(31.5, 57.5, -183.4, -188.4, 14, '#c99562', '#d8a877');
    L.checkpoint({ at: [33.2, 14, -186.4], name: "Mishmish's shelf", r: 1.3 });
    const inPaw = () => onShelf() && lead().pos.x > 31.4 && lead().pos.x < 56;
    const bell = L.piece('spot', { name: 'bell', at: [33.3, 14, -184.4], label: 'Ring the bell: she watches it', want: inPaw });
    const NOOKS = [37, 41, 45, 49, 53];
    const PAW = A.paw(L, NOOKS);
    const nooks = NOOKS.map((x, i) => L.piece('echo', { name: 'nook', at: [x, 14, -187.5], hold: 8, reach: 1, lampY: 2.6, label: 'A hollow nook: shelter', want: () => inPaw() && lead().pos.x > x - 5.5 && lead().pos.x < x - 0.5, look: (p, k) => (PAW.roofs[i].visible = k > 0.05) }));
    const sheltered = (a) => {
      for (let i = 0; i < NOOKS.length; i++) if (nooks[i].state.o && Math.abs(a.pos.x - NOOKS[i]) < 1.15 && a.pos.z < -186.4) return true;
      return false;
    };
    // a step in from the shelf's back edge: after a reload the partner's place is a step "behind" the player
    // (toward that edge), and from -187 he walked off it
    L.checkpoint({ at: [56.5, 14, -186.2], name: 'Past the paw', r: 1.2 });
    // the tin car: wound up by the crank, it crosses to the diploma's end of the shelf
    const crank2 = L.piece('spot', { name: 'key', at: [56.4, 14, -184.4], label: 'Hold the wind-up key', want: () => onShelf() && lead().pos.x > 55 && lead().pos.x < 60 });
    const car = L.mover({ path: [[58.8, 13.85, -184.9], [70.2, 13.85, -184.9]], size: [2.6, 0.3, 2.6], speed: 0.07, color: '#d84a55', drive: () => (crank2.state.o && car.aboard > 1.2 ? 1 : car.aboard > 0 || car.empty < 1.5 ? 0.051 : 0) });
    const onCar = (a) => !(a.respawn > 0) && Math.abs(a.y - car.col.h) < 0.45 && Math.abs(a.pos.x - car.col.x) < 1.45 && Math.abs(a.pos.z - car.col.z) < 1.45;
    car.aboard = 0;
    car.wait = 0;
    car.state.p = 1;
    L.checkpoint({ at: [74.8, 14, -184.5], name: 'The end of the shelf', r: 1.3 });
    block(71.5, 80, -183.4, -188.4, 14, '#c99562', '#d8a877');
    L.beat({ at: [FX - 2, 14, -185], r: 1.6, lines: [['roji', 'My diploma is the way out. Fitting.']] });
    // the frame is the door: two hidden pins (she listens for them) and a stand that wants a weight (his copy)
    const pinWant = () => lead().y > 13.5 && lead().pos.x > 71.4;
    const pinL = L.piece('echo', { name: 'pin', at: [FX - 2.7, 14, -185.2], keep: true, lampY: 2.2, label: 'A pin holds the frame', want: pinWant });
    const pinR = L.piece('echo', { name: 'pin', at: [FX + 2.7, 14, -185.2], keep: true, lampY: 2.2, label: 'A pin holds the frame', want: pinWant });
    const stand = L.piece('spot', { name: 'stand', at: [FX - 2.6, 14, -184.3], label: 'Lean on the stand', want: () => W.frame < 1 && pinWant() });
    const frameGate = wallGate(71.5, 80, -186, 18.4);
    L.beat({ at: [FX, 14, -187.2], r: 1.4, lines: [['homama', 'After you, doctor.'], ['roji', 'Side by side, engineer.']] });
    const way = L.exit({ at: [FX, 14, -187.3], r: 1.1, needsBoth: true });

    // Each device ends the chapter when it sees both of them on the pad, and the other player is drawn a
    // moment behind. Whoever only brushed the pad's edge ended it on their own screen and walked on, and the
    // other screen never saw them on it. So once it has ended here, this device's own character stays on
    // the pad, where the other device sees it.
    L.every((L2) => {
      if (!host.done) return;
      const e = L2.exits[0];
      for (const a of L2.actors) {
        if (!L2.moves(a) || a.respawn > 0) continue;
        const dx = a.pos.x - e.at[0];
        const dz = a.pos.z - e.at[2];
        const d = Math.hypot(dx, dz);
        const keep = Math.max(0.3, e.r - 0.6);
        if (d > keep) {
          a.pos.x = e.at[0] + (dx / d) * keep;
          a.pos.z = e.at[2] + (dz / d) * keep;
        }
        a.vel.set(0, 0, 0);
      }
    });

    // falls: off a chair or out of the drawer's lane, and anywhere past the drawer
    L.zone({ z0: -9.9, z1: -45, below: 1.4 });
    L.zone({ z0: -45, z1: -400, below: 4.6 });

    // Everything that stands still and is one plain colour is baked into a few vertex-coloured meshes per
    // 30 m of the room, so a view costs a handful of draw calls however many shapes are in it
    {
      const liveSet = L.merger.liveSet;
      const bb = new THREE.Box3();
      const chunks = new Map();
      for (const o of [...L.group.children]) {
        if (liveSet.has(o) || o.userData.live || o.isLine) continue;
        bb.setFromObject(o);
        const key = Math.floor(-(bb.min.z + bb.max.z) / 2 / 30);
        if (!chunks.has(key)) chunks.set(key, L.add(new THREE.Group()));
        chunks.get(key).add(o);
      }
      for (const g of chunks.values()) {
        const skip = [];
        g.traverse((o) => (liveSet.has(o) || o.userData.live) && skip.push(o));
        colorBake(g, skip, { single: true });
      }
    }

    // What moves is never merged, and a room this long has a hundred such things in front of the camera.
    // The ones more than 70 m from the two are put on a layer the camera does not draw (their own
    // `visible` is left to the pieces that own it), checked a few times a second.
    const farList = [];
    const listFar = () => {
      const add = (o) => {
        let x = o.position.x;
        let z = o.position.z;
        let r = 0;
        if (!x && !z && o.geometry) {
          if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
          x = o.geometry.boundingSphere.center.x;
          z = o.geometry.boundingSphere.center.z;
          r = o.geometry.boundingSphere.radius;
        } else if (!x && !z) return;
        farList.push({ o, x, z, r, fixed: !!r, far: false });
      };
      for (const o of L.group.children) if (L.merger.liveSet.has(o) || o.userData.live) add(o);
      for (const c of L.checkpoints) add(c.mesh);
    };
    const cull = (me) => {
      for (const f of farList) {
        const dx = (f.fixed ? f.x : f.o.position.x) - me.pos.x;
        const dz = (f.fixed ? f.z : f.o.position.z) - me.pos.z;
        const far = dx * dx + dz * dz > (70 + f.r) * (70 + f.r);
        if (far === f.far) continue;
        f.far = far;
        f.o.traverse((c) => (c.layers.mask = far ? 2 : 1));
      }
    };

    // ------------------------------------------------------------------ the rules, every frame
    const keeps = [[kCrane, 'crane', 'roji', 'A crane, folded from my old shift schedule.'], [kStick, 'stick', 'homama', 'My memory stick. I looked for that all year.'], [kFlower, 'flower', 'roji', 'You pressed a flower in my anatomy book.']];
    let knKick = 0;
    let lag = 0;
    let frames = 0;
    let fly = 0; // this device's own clock of Enter's throw
    const enter = { x: -10.6, z: ROWS[3].z };
    const from = [new THREE.Vector3(), new THREE.Vector3()];
    // small helpers made once, so the rules below allocate nothing per frame
    const fans = [[fanSw, 14, 1.6, FAN], [fanSw2, 27, 1.1, FAN2]];
    const onEnter = (a) => a.y > 14.8 && Math.abs(a.pos.x - enter.x) < 1.1 && Math.abs(a.pos.z - enter.z) < 1.2;
    const underTail = (a) => a.y > 8.6 && a.y < 11 && Math.abs(a.pos.z - ROWS[1].z) < 1.3 && a.pos.x < 3;
    const pastClip = (a) => a.pos.z < -10.2 && a.y > 2.5;
    L.every((L2, dt, t) => {
      const me = lead();
      const mate = host.mate;
      const own = L2.owner;
      frames++;
      if (frames === 1) listFar(); // after the level is sealed, so the merged batches are in the list too
      if (frames % 10 === 1) cull(me);
      // A reload continues from a flag: what was solved before that flag is solved, so nobody starts on a
      // chair that has rolled away or behind a gate that has shut
      if (frames === 1 && own) {
        const z = me.pos.z;
        if (z < -10) W.g0 = 1;
        if (z < -24) W.brake = 1, (W.chair = 0);
        if (z < -32.6) W.latch = 1;
        if (z < -60) W.plug = W.pin = 1, (W.px = 2);
        if (z < -84) W.book = 2;
        if (z < -117) W.go = 1;
        if (z < -130) W.launch = -1, (W.tailDone = 1);
      }
      if (own) {
        // 0. the clip gate: open while the pad is held, and for good once they are both past it
        if (!W.g0 && L2.actors.every(pastClip)) W.g0 = 1;
        // 1. the second chair rolls away unless the plate holds its wheel; landing on it sets the brake
        const held = p1.state.o || W.brake;
        W.chair = clamp(W.chair + (held ? -dt * 0.22 : dt * 0.6), 0, 1);
        if (!W.brake && W.chair === 0) for (const a of L2.actors) if (a.pos.z < -24.2 && a.pos.z > -29 && Math.abs(a.y - 3) < 0.3) W.brake = 1;
        // 2. the drawer front gives while the handle is pulled, once the latch is found
        W.dr = clamp(W.dr + (W.latch && handle.state.o ? dt * 3 : -dt * 2.2), 0, 1);
        W.g2 = clamp(W.g2 + (s2.state.o ? dt * 3 : -dt * 2.5), 0, 1);
        // 3. the cable: live unless the rocker is held or pinned
        if (pin.state.down && !W.pin) {
          W.pin = 1;
          pin.assist = false;
          L2.ctx.sound?.ui('good');
        }
        if (!W.plug) {
          for (const a of L2.actors) if (Math.abs(a.pos.z + 50.2) < 1.1 && a.pos.x > W.px - 1.9 && a.pos.x < W.px - 0.5 && Math.abs(a.y - 6) < 0.6) W.px += dt * 2.2;
          if (W.px >= 2) {
            W.px = 2;
            W.plug = 1;
            L2.ctx.sound?.ui('good');
            L2.burst(V.set(2.8, 6.8, -50.2), ['#ffd257', '#ffffff'], 14);
          }
        }
        const live = !((rocker.state.o && W.plug) || W.pin);
        W.zap = Math.max(0, W.zap - dt);
        if (live) for (const a of L2.actors) if (!(a.respawn > 0) && a.pos.z < -55.6 && a.pos.z > -60 && Math.abs(a.pos.x) < 1.3 && a.y < 6.9 && a.y > 5.5) {
          W.zap = 1.2;
          L2.sendBack(a);
        }
        // 4. the book: pushed along to the ruler, flipped by the high end, caught at the gap
        if (W.book === 0) {
          for (const a of L2.actors) if (Math.abs(a.pos.x + 2) < 1.2 && a.pos.z > W.bz + 0.5 && a.pos.z < W.bz + 1.9 && Math.abs(a.y - 6) < 0.6) W.bz -= dt * 2.4;
          if (W.bz <= -72) {
            W.bz = -72;
            W.book = 1;
            L2.ctx.sound?.ui('tick');
          }
        }
        if (kick.state.n !== knKick) {
          knKick = kick.state.n;
          W.kn++;
          if (W.book === 1 && W.fly <= 0) W.fly = 1.8;
        }
        if (W.fly > 0) {
          W.fly -= dt;
          if (W.fly <= 0) {
            W.fly = 0;
            const caught = L2.actors.some((a) => a.y > 7.9 && near(a, SLOT[0], SLOT[2], 2.9));
            if (caught || W.flips >= 2) {
              W.book = 2;
              L2.burst(V.set(SLOT[0], SLOT[1] + 0.5, SLOT[2]), ['#8fd694', '#ffffff', '#ffd257'], 20);
              L2.ctx.sound?.ui('good');
              once(1, 'roji', 'Book up! Nice jumping, both of you.');
            } else W.flips++;
          }
        }
        // 5. keepsakes that need both of them
        if (!W.flower && page.state.o && cover.state.o) W.flower = 1;
        if (!W.pen && hollow.state.o && tip.state.o) W.pen = 1;
        // 6. the keyboard: the clock runs once the two have seen it, the tail comes once, Enter throws them
        if (!W.go && me.pos.z < -117.6 && me.pos.z > -131) W.go = 1;
        if (W.go) W.beat += dt;
        if (!W.tailDone && !W.tail && L2.actors.some(underTail)) {
          W.tail = 5;
          once(4, 'homama', 'Mishmish. Tail. Stay low!');
        }
        if (W.tail > 0) {
          W.tail = Math.max(0, W.tail - dt);
          if (!W.tail) W.tailDone = 1;
        }
        if (near(me, 10.4, ROWS[0].z, 1.6) && me.y > 7) once(2, 'homama', 'Space bar! Bounce now!');
        if (!W.launch) {
          const on = onEnter;
          if (solo() ? on(me) : L2.actors.every(on)) {
            W.launch = 0.001;
            L2.ctx.sound?.ui('coin');
          }
        } else if (W.launch > 0) {
          W.launch += dt;
          if (W.launch >= 3.2) {
            W.launch = -1;
            L2.burst(V.set(MUG[0], 12.5, MUG[2] + 0.6), ['#ffd257', '#ffffff', '#f58fb4'], 24);
          }
        }
        aboard2 = L2.actors.some(onLift) ? aboard2 + dt : 0;
        if (W.frame < 1) W.frame = clamp(W.frame + (pinL.state.o && pinR.state.o && stand.state.o ? dt * 0.3 : -dt * 0.3), 0, 1);
        W.hb += dt;
        // 8. the skeleton's arm comes down across the gap while his hand is held
        W.arm = clamp(W.arm + (hand.state.o ? dt * 0.4 : -dt * 0.8), 0, 1);
        // 7. the railway: it leaves once somebody has been aboard a moment, and comes back for whoever missed it
        const any = L2.actors.some(riding);
        // playing alone, the partner rides beside you: it would otherwise step back off a car this small
        aboard = any ? aboard + dt : 0;
        if (solo() && riding(me) && !(mate.respawn > 0)) {
          wait7 += dt;
          if (wait7 > 1 && (!riding(mate) || ride.state.p > 0.02)) {
            mate.pos.set(ride.col.x + (me.pos.x > ride.col.x ? -0.8 : 0.8), 0, ride.col.z + 0.35);
            mate.y = mate.ground = ride.col.h;
            mate.vy = 0;
            mate.vel.set(0, 0, 0);
          }
        } else wait7 = 0;
        // the tin car on the shelf, by the same rules
        const anyCar = onCar(L2.actors[0]) || onCar(L2.actors[1]);
        car.aboard = anyCar ? car.aboard + dt : 0;
        car.empty = anyCar ? 0 : (car.empty || 0) + dt; // a hop off the deck is not leaving it
        if (car.empty > 1.5 && crank2.state.o) car.state.p = Math.max(0, car.state.p - dt * 0.125);
        if (solo() && onCar(me) && !(mate.respawn > 0)) {
          car.wait += dt;
          if (car.wait > 1 && (!onCar(mate) || car.state.p > 0.02)) {
            mate.pos.set(car.col.x - 0.2, 0, car.col.z + (me.pos.z > car.col.z ? -0.8 : 0.8));
            mate.y = mate.ground = car.col.h;
            mate.vy = 0;
            mate.vel.set(0, 0, 0);
          }
        } else car.wait = 0;
        // Mishmish's paw: every 4.2 seconds, or every 6.2 while the bell keeps her busy; it carries back
        // whoever it meets outside a solid nook (playing alone, only the one you are playing)
        W.pw += dt;
        if (W.pw >= (bell.state.o ? 6.2 : 4.2)) W.pw = 0;
        if (any && ride.state.p < 0.1 && crank.state.o && aboard > 1.2) once(32, 'homama', 'A ruler for a railway. Hold on.');
        if (any && shaken()) once(64, 'roji', 'That speaker shakes the rail. Hush.');
        empty7 = any ? 0 : empty7 + dt;
        if (empty7 > 1.5 && crank.state.o) ride.state.p = Math.max(0, ride.state.p - dt * 0.125); // the crank winds the empty car up to the mug

        // playing alone: a partner left a storey below is brought up, so nobody waits at the foot of a key
        const busy = host.follower.job && host.follower.job.kind === 'tool';
        const apart = me.y - mate.y > 1.5 || (!busy && Math.hypot(me.pos.x - mate.pos.x, me.pos.z - mate.pos.z) > 8);
        if (!solo() || W.launch > 0 || me.respawn > 0) lag = 0;
        else if (!(mate.respawn > 0)) {
          lag = apart ? lag + dt : Math.max(0, lag - dt * 2);
          if (lag > 3.2 && me.y <= me.ground + 0.02) {
            lag = 0;
            host.follower.catchUp(mate, me);
          }
        }
      }

      // ---- what moves a character. Each device moves its own (alone, both), so these run on every device,
      // from the numbers, and only for the characters this device moves (L.moves)
      if (W.launch > 0 && !fly) {
        fly = 0.001;
        for (let i = 0; i < 2; i++) {
          const a = L2.actors[i];
          onEnter(a) ? from[i].set(a.pos.x, a.y, a.pos.z) : from[i].set(enter.x + 0.4, 14.9, enter.z + 0.3);
        }
      }
      if (fly > 0) {
        fly = own && W.launch > 0 ? W.launch : fly + dt;
        const u = clamp((fly - 0.6) / 2.6, 0, 1);
        for (let i = 0; i < 2; i++) {
          const a = L2.actors[i];
          if (a.respawn > 0 || !L2.moves(a)) continue;
          const f = from[i];
          const tx = MUG[0] + (i ? 0.7 : -0.7);
          const tz = MUG[2] + 0.6;
          a.pos.set(f.x + (tx - f.x) * u, 0, f.z + (tz - f.z) * u);
          a.y = f.y + (12 - f.y) * u + Math.sin(u * Math.PI) * 5 - (u === 0 ? Math.min(0.25, fly * 0.5) : 0);
          a.ground = u > 0 && u < 1 ? a.y - 1 : a.y;
          a.vy = 0;
          a.vel.set(0, 0, 0);
          a.yaw = Math.PI;
        }
        if (u >= 1) fly = -1;
      } else if (fly < 0 && W.launch <= 0) fly = 0;
      for (const f of fans) if (!f[0].state.o) for (const a of L2.actors) if (L2.moves(a) && Math.abs(a.pos.x - f[1]) < f[2] && a.pos.z < -184.2 && a.y > 13.6 && a.y < 17) a.pos.z += dt * 6.5;
      if (W.pw < 3.4) {
        const px = 57 - (W.pw / 3.4) * 23;
        for (const a of L2.actors) {
          // her reach stops short of the flag past her: a reload or a fall puts them at 55.6 and 57.4 there, and at
          // 55.6 she used to carry whoever stood on the left all the way back to the bell
          if ((solo() && a !== me) || a.respawn > 0 || a.y < 13.5 || a.pos.x < 35 || a.pos.x > 54.9 || a.pos.z > -183) continue;
          if (Math.abs(a.pos.x - px) < 1.3 && !sheltered(a)) {
            if (L2.moves(a)) {
              a.pos.x = Math.max(34.2, px - 1.3);
              a.vel.set(0, 0, 0);
            }
            once(256, 'roji', 'Mishmish! That tickles. Back we go.');
          }
        }
      }

      // ---- what is shown, from the numbers
      gate0(!(s0.state.o || W.g0));
      lift0.position.y = 3 + (s0.state.k > W.g0 ? s0.state.k : W.g0) * 2.5;
      chairB.position.set(0, 3, -26.25 - W.chair * 7);
      chairCol(W.chair < 0.02);
      drawerGate(W.dr < 0.5);
      D.front.position.y = 3 - W.dr * 2.75;
      D.latch.visible = !!W.latch;
      gate2(W.g2 < 0.5);
      liftGate(lift5.state.p > 0.06);
      lift2.position.y = 3 + W.g2 * 2.4;
      const live = !((rocker.state.o && W.plug) || W.pin);
      H.plug.position.x = W.px;
      H.rocker.rotation.z = live ? 0.25 : -0.25;
      const showSparks = live && (hum.state.o || W.zap > 0);
      for (let i = 0; i < H.sparks.length; i++) {
        const s = H.sparks[i];
        s.visible = showSparks && Math.sin(t * 17 + i * 2.1) > -0.3;
        s.rotation.y = t * 5 + i;
      }
      phoneGate(!hush.state.o);
      H.phone.position.x = hush.state.o ? 0 : Math.sin(t * 46) * 0.07;
      H.phone.rotation.y = hush.state.o ? 0 : Math.sin(t * 39) * 0.03;
      // the book and the ruler
      const tilt = W.fly > 0 ? 0.24 : -0.24;
      B.ruler.rotation.z += (tilt - B.ruler.rotation.z) * Math.min(1, dt * 14);
      slotCol(W.book === 2);
      if (W.book === 0) B.book.position.set(-2, 6, W.bz);
      else if (W.book === 2) B.book.position.set(SLOT[0], SLOT[1] - 1.1, SLOT[2]);
      else if (W.fly > 0) {
        const u = 1 - W.fly / 1.8;
        B.book.position.set(-2 + (SLOT[0] + 2) * u, 7 + (SLOT[1] - 1.1 - 7) * u + Math.sin(u * Math.PI) * 3.4, -72 + (SLOT[2] + 72) * u);
        B.book.rotation.x = u * Math.PI * 2;
      } else B.book.position.set(-2.1, 7.0, -72);
      if (W.fly <= 0) B.book.rotation.x = 0;
      B.book.scale.set(W.book === 2 ? 2.55 : 1, 1, W.book === 2 ? 1.06 : 1);
      B.cover.rotation.z = cover.state.k * 1.9;
      B.page.material.emissiveIntensity = page.state.k * 1.2;
      if (kFlower.hidden && W.flower) kFlower.hidden = false, (kFlower.mesh.visible = true);
      // the screens
      code.offset.y = t * 0.03;
      letter.draw(Math.floor(W.beat * 1.5));
      // the keys: where each one is in the beat, eased, and the collider under it
      const step = Math.floor(W.beat / BEAT);
      for (let r = 0; r < ROWS.length; r++) {
        const row = ROWS[r];
        for (let j = 0; j < NKEY; j++) {
          const i = r * NKEY + j;
          const m = mod(step - j - r * 2, 5);
          const up = W.go && m < 2 && !(r === 1 && W.tail > 0);
          const want = row.floor + (up ? 1.2 : 0.05);
          const d = want - keyH[i];
          keyH[i] += clamp(d, -dt * 3.2, dt * 3.2);
          keyCols[i].h = keyH[i];
          M4.makeTranslation(keyX(r, j), keyH[i] - 0.65, row.z);
          KB.keys.setMatrixAt(i, M4);
          KB.keys.setColorAt(i, up ? (m === 0 ? KEY_FRONT : KEY_UP) : KEY_DOWN);
        }
      }
      KB.keys.instanceMatrix.needsUpdate = true;
      if (KB.keys.instanceColor) KB.keys.instanceColor.needsUpdate = true;
      tail.visible = W.tail > 0;
      if (tail.visible) tail.position.set(-9, 11.9 + Math.sin(t * 3) * 0.2, -116.5 - (1 - W.tail / 5) * 13);
      // the mug, the shelf, the coat
      MG.speaker.position.y = 6 + (speaker.state.o ? 0 : Math.abs(Math.sin(t * 24)) * 0.1);
      MG.pen.rotation.z += ((W.pen ? -1.15 : tip.state.k * -0.12) - MG.pen.rotation.z) * Math.min(1, dt * 5);
      if (kStick.hidden && W.pen) kStick.hidden = false, (kStick.mesh.visible = true);
      clockGate(!clock.state.o);
      S.clock.rotation.z = clock.state.o ? 0 : Math.sin(t * 40) * 0.05;
      S.waves.visible = !clock.state.o;
      if (S.waves.visible) S.waves.scale.setScalar(1 + Math.sin(t * 9) * 0.05);
      S.clock.position.y = 8 + (clock.state.o ? 0 : Math.abs(Math.sin(t * 20)) * 0.12);
      const hbeat = Math.floor(W.hb / 1.3);
      S.heart.scale.setScalar(1 + Math.max(0, 1 - (W.hb / 1.3 - hbeat) * 3) * 0.16);
      for (let i = 0; i < 2; i++) {
        const v = valves[i];
        const open = hbeat % 2 === i;
        v.gate(!open);
        v.flap.position.y += ((open ? 6.3 : 8) - v.flap.position.y) * Math.min(1, dt * 12); // open is down, into the shelf
      }
      S.arm.rotation.x = (1 - W.arm) * 1.25;
      armCol(W.arm > 0.85);
      frameGate(W.frame < 0.9);
      way.assist = W.frame >= 0.9; // nobody is asked to stand at the gap until the frame is open
      CT.frame.rotation.y = -W.frame * 1.35;
      PAW.paw.visible = W.pw < 3.4;
      if (PAW.paw.visible) PAW.paw.position.set(57 - (W.pw / 3.4) * 23, 15.1 + Math.sin(t * 9) * 0.15, -185.6);
      for (const f of fans) {
        const F = f[3];
        F.blades.rotation.z += dt * (f[0].state.o ? 1.2 : 16);
        F.wind.visible = !f[0].state.o;
        if (F.wind.visible) for (let i = 0; i < F.wind.children.length; i++) F.wind.children[i].position.z = 1 + ((t * 5 + i * 1.3) % 4.5);
      }
      CT.coat.rotation.z = Math.sin(t * 1.7) * 0.11 * (1 - hem.state.k);
      // each keepsake says one line, and is saved under its own name
      for (const k of keeps) {
        if (!k[0].got || k[4]) continue;
        k[4] = true;
        if (own && frames > 3) L2.say(k[2], k[3], 2600);
        L2.ctx.save?.(`sbs.keep.study.${k[1]}`, 1);
      }
    });
  },
};
