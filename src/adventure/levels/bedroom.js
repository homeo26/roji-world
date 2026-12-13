// Chapter 4 of Side by Side: The Bedroom and the Wardrobe.
//
// From the foot of the bed: quilt folds pressed flat and a seam crossed on a line, the wide valley on a
// folded bridge and a zip, the pillow trampoline up to the headboard shelf, a ribbon bookmark folded into
// stairs and a long zip from the bed knob down to the wardrobe step; the door opened with a hairbrush on
// a line; the shirt forest and the hanger monorail to the jumper shelf; the laundry basket, where a sock
// bundle rolls at them three times; the empty crib and its star mobile; and Roji's pillow, hauled up off
// the gift that is always hidden under it.
//
// Roji's bandage line makes zips, trampolines and ties (`tapeline` pieces); Homama's folding iron presses
// creases (`crease` pieces); both live in ../art/bedroom-tools.js. Everything that changes is a number in
// a piece's state or in the `bworld` piece below, and what is shown is worked out from those numbers every
// frame, so the other device in a room sees the same bedroom.

import * as THREE from 'three';
import { flings } from '../art/bedroom-tools.js';
import { KINDS } from '../pieces.js';
import * as A from '../art/bedroom-art.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const Q = 4; // the quilt's top
const S = 10; // the headboard shelf
const F = 1; // the wardrobe's floor
const CH = 6; // the toy chest's lid, where the basket lets out
const P = 12; // the bed again, at Roji's pillow
const IB = 7; // the ironing board
const TS = 15; // the toy shelf
const VT = 10; // Roji's dressing table
const CS = 5; // the chair's seat
const RK = 8; // the drying rack
const WS = 16; // the window seat
const TOP = -186; // where the sock bundle waits
export const floorY = (z) => 2 + clamp((-146 - z) / 40, 0, 1) * 4; // the basket's liner, up the slope
const TAU = Math.PI * 2;

// The chapter's own numbers, as one piece, so the host sends them with the rest
KINDS.bworld = () => {
  const state = { push: 0, brush: 0, door: 0, car: 0, carWait: 0, round: 0, ph: 0, bz: TOP, bx: 0, by: 0, bt: 0, paw: 0, drawer: 1, mob: 0, haul: 0, said: 0 };
  const zero = { ...state };
  return { id: 'bworld', kind: 'bworld', pos: new THREE.Vector3(0, -50, 0), state, reset: () => Object.assign(state, zero), update() {} };
};

export default {
  id: 'bedroom',
  chapter: 4,
  title: 'The Bedroom and the Wardrobe',
  tagline: 'Side by Side, chapter 4',
  finds: 'keepsakes',
  tools: { roji: 'tape', homama: 'iron' },
  spawn: { roji: [-1.1, Q, 3.4], homama: [1.1, Q, 3.4] },
  sky: { sky: '#f6e6d6', fog: [45, 105], sun: [-10, 24, 14], shadow: 28 }, // a warm haze: the far end of the room is out of sight
  camera: { back: 11.5, height: 7.4 },

  build(L) {
    const ph = L.physics;
    const host = L.host;
    const mats = A.materials(L);
    const W = L.piece('bworld').state;
    flings(L);
    const solid = (x0, x1, z0, z1, h) => ph.add({ type: 'box', x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: Math.abs(x1 - x0) / 2, hd: Math.abs(z1 - z0) / 2, h });
    const round = (x, z, r, h) => ph.add({ type: 'circle', x, z, r, h });
    const drives = (a) => a.own || !(host.net && host.net.live);
    const near = (a, x, z, d) => Math.hypot(a.pos.x - x, a.pos.z - z) < d;
    const once = (bit, who, text) => {
      if (W.said & bit || !L.owner) return;
      W.said |= bit;
      L.say(who, text, 2300);
    };
    const looks = []; // per-frame shows that are not a piece's own look

    // a line: the piece, and a button, a peg or nothing standing at each end
    const line = (spec, endA = 'button', endB = 'button') => {
      const p = L.piece('tapeline', spec);
      const put = (kind, at) => {
        if (kind === 'button') L.dress(A.button(), [at[0], at[1] - 1.3, at[2]]);
        else if (kind === 'peg') L.dress(A.peg(), [at[0], at[1] - 0.55, at[2]]);
        else if (kind === 'hook') L.dress(A.hook(), at);
      };
      put(endA, spec.a);
      put(endB, spec.b);
      return p;
    };
    // a fold of cloth across the way: pressed, it lies flat enough to walk over
    const foldWall = (x0, x1, z0, z1, base, up, cr, alongZ = false, mat = mats.quilt) => {
      const col = solid(x0, x1, z0, z1, base + up);
      const wide = alongZ ? Math.abs(z0 - z1) : x1 - x0;
      const deep = alongZ ? x1 - x0 : Math.abs(z0 - z1);
      const g = L.live(A.ridge(mat, wide, up, deep));
      g.position.set((x0 + x1) / 2, base, (z0 + z1) / 2);
      if (alongZ) g.rotation.y = Math.PI / 2;
      L.add(g);
      return L.piece('crease', {
        ...cr,
        look(p, k) {
          col.h = base + lerp(up, 0.2, k);
          g.scale.y = lerp(1, 0.06, k);
        },
      });
    };
    // a strip of cloth that folds into stairs (one instanced mesh; boards and colliders move only when k does)
    const foldStairs = (from, to, wide, n, color, cr, drive = null) => {
      const alongX = Math.abs(to[0] - from[0]) > Math.abs(to[2] - from[2]);
      const st = A.stair(n, color);
      L.add(st.g);
      L.own(st.g);
      const cols = [];
      const dx = (to[0] - from[0]) / n;
      const dz = (to[2] - from[2]) / n;
      const run = Math.abs(alongX ? dx : dz);
      for (let i = 0; i < n; i++) {
        const cx = from[0] + dx * (i + 0.5);
        const cz = from[2] + dz * (i + 0.5);
        const c = alongX ? solid(cx - run / 2, cx + run / 2, cz - wide / 2, cz + wide / 2, from[1]) : solid(cx - wide / 2, cx + wide / 2, cz - run / 2, cz + run / 2, from[1]);
        c.hOn = from[1] + ((to[1] - from[1]) * (i + 1)) / n;
        cols.push(c);
      }
      let last = -1;
      const set = (k) => {
        if (k === last) return;
        last = k;
        for (const [i, c] of cols.entries()) {
          c.h = lerp(from[1], c.hOn, k);
          st.put(i, c.x, (c.h + from[1] - 0.3) / 2, c.z, alongX ? run + 0.02 : wide, c.h - from[1] + 0.3, alongX ? wide : run + 0.02);
        }
        st.done();
      };
      set(0);
      if (drive) {
        looks.push(() => set(drive()));
        return null;
      }
      return L.piece('crease', { ...cr, look: (p, k) => set(k) });
    };

    // ============================================================ the room
    L.ground({ at: [4, 0, -125], size: [110, 320], color: '#d9b48c' });
    L.dress(A.box(22, 0.2, 60, '#e9a9b4', 0, 0.1, -20, { cast: false })); // the rug the bed stands on

    // ============================================================ 1. the foot of the bed: one fold, one line
    L.dress(A.box(18, 1.4, 52, '#e2909f', 0, 0.7, -20)); // the quilt, deep in its folds
    L.dress(A.quiltBlock(mats.quilt, -9, 9, 6, -8, Q));
    solid(-9, 9, -8, 6, Q);
    L.dress(A.box(19, 5.4, 1, A.C.wood, 0, 2.7, 6.5)); // the footboard
    solid(-9.5, 9.5, 6, 7, undefined);
    L.zone({ x0: -30, x1: 30, z0: -46, z1: 9, below: 2.6 });
    L.zone({ below: 0.6 }); // the bedroom floor, anywhere: back to the flag
    L.checkpoint({ at: [0, Q, 3.4], name: 'The foot of the bed' });
    L.beat({ at: [0, Q, 2.6], r: 3.2, cam: [0, 6, -30], lines: [['roji', 'The quilt is a mountain range. Pick a valley.'], ['homama', 'I fold laundry. Finally a useful superpower.']] });
    L.sign({ at: [-3.4, Q, 0.2], text: 'Iron a crease. Shoot a line.', full: 'He irons a glowing crease. She shoots a line from a button.' });
    const f1 = foldWall(-9, 9, -2.6, -4.6, Q, 3.4, { name: 'f1', at: [2.4, Q, -1.2] });
    L.beat({ at: [5.6, Q, -6.2], r: 2.4, lines: [['roji', 'Tape holds everything. Ask any doctor.']] });
    line({ name: 't1', a: [7.4, Q + 1.3, -6.4], b: [13.6, CS + 1.4, -9], speed: 3.6 });

    // ============================================================ 1b. the chair where clothes wait
    L.dress(A.chair(13, 23, -6, -18, CS));
    solid(13, 23, -18, -6, CS);
    L.checkpoint({ at: [17, CS, -9.4], name: 'The chair' });
    L.beat({ at: [17, CS, -9.6], r: 2.4, lines: [['homama', 'The chair. Where clothes go to wait.'], ['roji', "Yesterday's jeans. Last week's jumper."]] });
    foldWall(13, 23, -11.4, -13.2, CS, 3.4, { name: 'f40', at: [19.4, CS, -10.4] }, false, A.M(A.C.navy));
    solid(13, 14.6, -18, -13.2, CS + 3.4);
    foldStairs([18.2, CS, -15.6], [14.6, CS + 3.4, -15.6], 2.4, 15, A.C.rose, { name: 'f41', at: [19.3, CS, -16.3], turn: Math.PI / 2 });
    line({ name: 't40', a: [13.8, CS + 4.7, -16.6], b: [4.2, Q + 1.4, -17.2], range: 2.6, speed: 3.8 }, 'button', 'button');

    // ============================================================ 2. the quilt ridges
    L.dress(A.quiltBlock(mats.quilt, -9, 9, -14.6, -20, Q));
    solid(-9, 9, -20, -14.6, Q);
    L.checkpoint({ at: [0, Q, -16.6], name: 'The first ridge' });
    L.beat({ at: [0, Q, -18.2], r: 2, lines: [['homama', 'Crease here, ramp there. Walk safely.']] });
    // the fold that lies flat as a bridge, halfway over
    const bridge = L.live(A.flap(mats.quilt, 3.2, 6.2));
    bridge.position.set(0, Q, -20);
    const tipButton = A.button();
    tipButton.position.set(0, 0, -5.4);
    bridge.add(tipButton);
    L.add(bridge);
    const bridgeCol = solid(-1.6, 1.6, -26.2, -20, -40);
    const f2 = L.piece('crease', {
      name: 'f2',
      at: [2.6, Q, -18.8],
      look(p, k) {
        bridge.rotation.x = (1 - k) * 1.45;
        bridgeCol.h = k >= 0.95 ? Q : -40;
      },
    });
    line({ name: 't2', a: [0, Q + 1.3, -25.4], b: [0, Q + 1.5, -33], range: 2.4, speed: 4.6, can: () => f2.k >= 0.95 }, null, null);
    L.dress(A.safetyPin(1.6), [0, Q, -33.2]);
    // keepsake 1: the pearl earring, in a pocket of the fold only the iron opens
    foldWall(-6.2, -5.2, -14.6, -20, Q, 3.4, { name: 'f3', at: [-4.2, Q, -17.3], turn: Math.PI / 2, want: () => false }, true);
    const kEar = L.collect({ at: [-7.7, Q + 0.7, -17.3], kind: 'keepsake', mesh: A.earring(), name: 'earring' });

    // ============================================================ 3. the pillow hills and the trampoline
    L.dress(A.quiltBlock(mats.quilt, -9, 9, -32, -46, Q));
    solid(-9, 9, -46, -32, Q);
    L.checkpoint({ at: [0, Q, -35], name: 'The far ridge' });
    L.beat({ at: [0, Q, -37], r: 2.4, lines: [['roji', 'Bounce on three. Aim for the shelf.'], ['homama', 'Aiming. Mostly aiming.']] });
    L.dress(A.pillow(7.6, 2, 7), [-5.2, Q, -42]);
    const tiltPillow = L.live(A.pillow(7.6, 2, 7));
    tiltPillow.position.set(5.2, Q, -42);
    L.add(tiltPillow);
    for (const s of [-1, 1]) {
      solid(s * 1.8, s * 8.6, -45.2, -38.8, Q + 1);
      solid(s * 2.8, s * 7.6, -44.2, -39.8, Q + 1.7);
    }
    const tilt = L.piece('crease', {
      name: 'tilt',
      at: [2.4, Q, -37.9],
      want: () => !!tramp.state.o && tilt.state.s === 0,
      look(p, k) {
        tiltPillow.rotation.set(-k * 0.2, 0, k * 0.14);
      },
    });
    const tramp = line({ name: 't3', mode: 'tramp', a: [0, Q + 0.55, -40.2], b: [0, Q + 0.55, -43.4], foot: 0.55, range: 3, power: () => (tilt.k > 0.9 ? 18.5 : 10.5), push: () => (tilt.k > 0.9 ? [0, -5.5] : null) }, 'peg', 'peg');

    // ============================================================ 4. the headboard shelf and the bed knob
    L.dress(A.headboard(-10, 20, -46, -53.4, S));
    solid(-10, 20, -53.4, -46, S);
    solid(-10.5, 20.5, -54.4, -53.4, undefined);
    L.checkpoint({ at: [0, S, -48.8], name: 'The headboard shelf' });
    L.dress(A.clock(), [-5.6, S, -50.4]);
    round(-5.6, -50.4, 1.8, undefined);
    foldStairs([2.4, S, -49], [6, S + 3.4, -49], 2.6, 14, A.C.red, { name: 'f5', at: [1.3, S, -49], turn: Math.PI / 2 });
    L.dress(A.books(4, 3.4, 7), [8, S, -49.7]);
    solid(6, 10, -53.4, -46, S + 3.4);
    line({ name: 't4', a: [9.4, S + 4.7, -49], b: [15, S + 4.3, -49], out: 0.9, speed: 4.6 }, 'button', 'hook');
    L.dress(A.knob(3), [16.4, S, -49]);
    round(16.4, -49, 1.75, S + 3);
    L.beat({ at: [16.4, S + 3, -49], r: 1.5, cam: [2, 6, -88], lines: [['roji', 'Next stop, the wardrobe. Hold tight.']] });
    line({ name: 't5', a: [17.3, S + 4.3, -49.5], b: [27, IB + 1.4, -55.4], range: 2.6, speed: 4.2 }, 'hook', 'button');

    // ============================================================ 4b. the ironing board
    L.dress(A.ironingBoard(22, 32, -54, -79, IB));
    solid(22, 32, -79, -54, IB);
    L.checkpoint({ at: [27, IB, -57.6], name: 'The ironing board' });
    L.beat({ at: [27, IB, -58], r: 2.4, lines: [['homama', 'The ironing board. My kingdom.'], ['roji', 'Your kingdom is very wrinkled.']] });
    foldWall(22, 32, -61.4, -63.4, IB, 3.4, { name: 'f20', at: [29, IB, -60.2] }, false, A.M(A.C.white));
    L.dress(A.towels(2.4, 3.6, 5), [23.2, IB, -65.5]);
    solid(22, 24.4, -68, -63.4, IB + 3.6);
    L.dress(A.starch(), [31, IB, -72]);
    round(31, -72, 1.05, undefined);
    solid(22, 24, -78, -68, undefined);
    foldStairs([28, IB, -65.6], [24.4, IB + 3.6, -65.6], 2.4, 15, A.C.white, { name: 'f21', at: [29, IB, -66.2], turn: Math.PI / 2 });
    L.dress(A.bigIron(6, 5, 10), [27, IB, -73]);
    solid(24, 30, -78, -68, IB + 5);
    line({ name: 't20', a: [23.2, IB + 4.9, -67], b: [26.4, IB + 6.3, -70.2], range: 2.6, speed: 3.6 }, 'button', 'hook');
    L.beat({ at: [27, IB + 5, -72], r: 2, lines: [['roji', 'Do not press the steam button.'], ['homama', 'I would never. Probably.']] });
    line({ name: 't21', a: [24.6, IB + 6.3, -75.5], b: [19.4, RK + 1.4, -72.6], range: 2.6, speed: 3.6 }, 'button', 'button');

    // ============================================================ 4c. the drying rack
    L.dress(A.rack(13, 21, -70, -88, RK));
    solid(13, 21, -75, -70, RK);
    solid(13, 21, -86, -80, RK);
    solid(13, 21, -88, -86, RK + 3.4);
    L.checkpoint({ at: [17, RK, -72.2], name: 'The drying rack' });
    L.beat({ at: [17, RK, -72.4], r: 2.4, lines: [['roji', 'Everything up here smells of lemons.'], ['homama', 'That is the good detergent. You are welcome.']] });
    const hung = L.live(A.flap(A.M(A.C.white), 3, 5.2));
    hung.position.set(17, RK, -75);
    L.add(hung);
    const hungCol = solid(15.5, 18.5, -80.2, -75, -40);
    L.piece('crease', {
      name: 'f42',
      at: [19.6, RK, -73.8],
      look(p, k) {
        hung.rotation.x = -(1 - k) * 1.5;
        hungCol.h = k >= 0.95 ? RK : -40;
      },
    });
    line({ name: 't41', mode: 'tramp', a: [15.5, RK + 0.55, -83], b: [18.5, RK + 0.55, -83], foot: 0.55, range: 3, power: () => 13.2, push: () => [0, -3.4] }, 'peg', 'peg');
    line({ name: 't42', a: [14.2, RK + 4.7, -87], b: [2.5, F + 1.4, -79], range: 2.6, speed: 4.2 }, 'button', 'button');

    // ============================================================ 5. the wardrobe door
    L.slab({ at: [0, 0, -105], size: [20, 1, 62], color: A.C.wood });
    L.checkpoint({ at: [2.5, F, -79.6], name: 'The wardrobe step' });
    L.beat({ at: [2.5, F, -80], r: 2.6, lines: [['roji', 'That brush weighs more than our house.']] });
    L.dress(A.wardrobe(-90, -136, 10, 23));
    solid(-10.8, -10, -136, -90, undefined);
    solid(10, 10.8, -136, -90, undefined);
    const leafL = A.doorLeaf(10, 22, 1);
    leafL.position.set(-10, F, -90);
    const leafR = A.doorLeaf(10, 22, -1);
    leafR.position.set(10, F, -90);
    const knobH = A.handle();
    knobH.position.set(-8.6, 7.5, 0.3);
    leafR.add(knobH);
    L.add(leafL);
    L.add(leafR);
    const doorCol = solid(-10, 10, -90.6, -89.8, undefined);
    L.dress(A.shoeBox(5, 3.4, 6), [6.5, F, -83]);
    solid(4, 9, -86, -80, F + 3.4);
    const brush = A.hairbrush();
    L.add(brush);
    const towel = foldStairs([0.4, F, -83], [4, F + 3.4, -83], 2.6, 14, A.C.sky, { name: 'f6', at: [-0.8, F, -83], turn: Math.PI / 2 });
    const tie = line({ name: 't6', mode: 'tie', keep: true, a: [5.2, F + 1.3, -79], b: [1.4, 8.5, -89.4], range: 3.2, want: () => !W.push }, 'button', null);

    // ============================================================ 6. the shirt forest and the hanger monorail
    for (let i = 0, z = -93; z > -128; z -= 3.3, i++) {
      L.dress(A.shirt(i, 16.5), [-6.5, 20.6, z]);
      L.dress(A.shirt(i + 3, 16.5), [6.5, 20.6, z - 1.6]);
    }
    L.beat({ at: [0, F, -93], r: 3, cam: [0, 9, -112], lines: [['roji', 'A whole forest of your shirts.'], ['homama', 'You wore that one at the airport.']] });
    L.dress(A.shoeBox(12, 3.4, 10), [0, F, -105]);
    solid(-6, 6, -110, -100, F + 3.4);
    foldStairs([0, F, -96.4], [0, F + 3.4, -100], 2.4, 14, A.C.sky, { name: 'f7', at: [2.2, F, -95.6] });
    L.checkpoint({ at: [0, F + 3.4, -102.5], name: 'The shirt forest' });
    L.dress(A.boot(), [3.6, F + 3.4, -105.5]);
    line({ name: 't7', mode: 'tramp', a: [-1.5, F + 3.95, -107.2], b: [1.5, F + 3.95, -107.2], foot: 0.55, range: 3, power: () => 14.5, push: () => [0, -4.6] }, 'peg', 'peg');
    L.dress(A.hatBox(12, 7.4, 7.4), [0, F, -114.3]);
    solid(-6, 6, -118, -110.6, 8.4);
    // the trouser leg he folds into a sack, the two hangers she ties, and the ride to the jumper shelf
    const leg = A.trouser();
    L.add(leg.g);
    const hanger2 = L.live(A.hanger());
    L.add(hanger2);
    const strap = L.live(A.box(0.5, 10.2, 0.2, A.C.rose, 0, -5.5, 0));
    hanger2.add(strap);
    const sack = L.piece('crease', { name: 'f8', at: [-2, 8.4, -113.4], look: (p, k) => leg.sack(k) });
    const span = line({ name: 't8', mode: 'tie', keep: true, a: [0, 9.9, -115], b: [0, 9.9, -117.4], range: 3 }, null, null);
    const CAR0 = -116.4;
    const CARLEN = 13.3;
    L.slab({ at: [0, F, -132.5], size: [20, 7.4, 7], color: A.C.cream });
    L.dress(A.box(5, 1.2, 4, A.C.rose, -6.5, 9, -133), [-6.5, 9, -133]);
    L.dress(A.box(5, 1.2, 4, A.C.sky, 6.5, 9, -133), [6.5, 9, -133]);
    L.checkpoint({ at: [0, 8.4, -130.8], name: 'The jumper shelf' });
    foldWall(-10, 10, -132.6, -134.2, 8.4, 3.4, { name: 'f13', at: [2.4, 8.4, -131.6] }, false, A.M(A.C.rose));
    // keepsake 2: the ticket stub in the coat pocket, for whoever steps off mid-slide
    L.dress(A.coat(), [3, 20.6, -123.6]);
    solid(1.6, 4.6, -123.6, -121.8, 6.6);
    const kTicket = L.collect({ at: [3.1, 7.3, -122.7], kind: 'keepsake', mesh: A.ticket(), name: 'ticket' });

    // ============================================================ 7. the laundry basket and the sock bundle
    line({ name: 't9', a: [0, 9.7, -135.2], b: [0, floorY(-147) + 1.3, -147], range: 2.6, speed: 4 }, 'button', 'button');
    L.dress(A.basket(mats, 4.2, -142, -191, 2, CH, 8.6));
    solid(-5.2, -4.2, -191, -142, undefined);
    solid(4.2, 5.2, -191, -142, undefined);
    solid(-5.2, 5.2, -142, -141, undefined);
    solid(-4.2, 4.2, -146, -142, 2);
    for (let i = 0; i < 20; i++) solid(-4.2, 4.2, -148 - 2 * i, -146 - 2 * i, 2 + (i + 1) * 0.2);
    solid(-4.2, 4.2, -191, -186, CH);
    L.checkpoint({ at: [0, floorY(-148.6), -148.6], name: 'The laundry basket' });
    L.beat({ at: [0, floorY(-149.4), -149.4], r: 2.4, cam: [0, 8, -180], lines: [['homama', 'Sock avalanche. Line, please, right now.']] });
    const ball = A.bundle();
    L.add(ball);
    const heap = A.pile(8);
    heap.position.set(0, CH, -189.6);
    L.add(heap);
    const heapCol = solid(-4.2, 4.2, -190.4, -188.8, undefined);
    const trip1 = line({ name: 't10', mode: 'tie', keep: true, a: [-3.6, floorY(-158) + 0.5, -158], b: [3.6, floorY(-158) + 0.5, -158], foot: 0.5, range: 3.6, want: () => W.round === 1 }, 'peg', 'peg');
    const ramp1 = L.live(A.flap(A.M(A.C.cream), 6, 2.6));
    ramp1.position.set(0, floorY(-166) + 0.36, -166);
    L.add(ramp1);
    const liner = L.piece('crease', { name: 'f9', at: [2.6, floorY(-164.6), -164.6], range: 6, quick: true, want: () => W.round === 2 && liner.state.s === 0, look: (p, k) => (ramp1.rotation.x = k * 0.5) });
    const trip2 = line({ name: 't11', mode: 'tie', keep: true, a: [-3.6, floorY(-176) + 0.5, -176], b: [3.6, floorY(-176) + 0.5, -176], foot: 0.5, range: 3.6, want: () => W.round === 3 }, 'peg', 'peg');
    const ramp2 = L.live(A.flap(A.M(A.C.cream), 6, 2.6));
    ramp2.position.set(0, floorY(-172.4) + 0.36, -172.4);
    L.add(ramp2);
    const endRamp = L.piece('crease', { name: 'f10', at: [2.6, floorY(-171), -171], range: 6, quick: true, want: () => W.round === 3 && endRamp.state.s === 0, look: (p, k) => (ramp2.rotation.x = k * 0.5) });
    L.dress(A.dresser(), [10.4, 0, -173]);
    const drawer = A.drawer();
    L.add(drawer);
    const cat = A.mishmish();
    cat.g.position.set(-9.4, 10.2, -156);
    cat.g.rotation.y = Math.PI / 2 - 0.3;
    L.add(cat.g);
    L.add(cat.paw);
    const socks = [];
    for (let i = 0; i < 6; i++) {
      const s = L.live(A.sock(i === 4 || i === 5 ? A.C.rose : [A.C.sky, A.C.butter, A.C.mint, A.C.lilac][i % 4]));
      s.visible = false;
      L.add(s);
      socks.push(s);
    }

    // ============================================================ 8. the crib and the star mobile
    L.slab({ at: [0, 0, -198.25], size: [18, CH, 14.5], color: A.C.woodPale });
    L.checkpoint({ at: [0, CH, -193.6], name: 'Out of the basket' });
    L.dress(A.rail(17, 13, CH), [0, 0, -206.4]);
    solid(-8.5, 8.5, -207.3, -205.5, 13);
    foldStairs([0, CH, -197.8], [0, 13, -205.5], 2.8, 29, A.C.mint, { name: 'f11', at: [2.6, CH, -197.2] });
    // a row of storybooks stands across the lid: the way round is over Roji's dressing table
    L.dress(A.storybooks(18, 5.4), [0, CH, -195.6]);
    solid(-9, 9, -196.2, -195, undefined);
    line({ name: 't30', a: [7.6, CH + 1.3, -193.2], b: [13.2, VT + 1.4, -190.4], range: 2.6, speed: 3.6 }, 'button', 'button');
    L.slab({ at: [18, 0, -196], size: [12, VT, 20], color: A.C.woodPale });
    L.checkpoint({ at: [16, VT, -189.4], name: 'The dressing table' });
    L.beat({ at: [16, VT, -189.6], r: 2.6, lines: [['roji', 'My dressing table. Do not judge the mess.'], ['homama', 'I see four hair ties and a spoon.']] });
    L.dress(A.vanity(), [18, VT, -196]);
    round(13.6, -200.5, 0.9, undefined);
    round(14.4, -203.4, 1.1, undefined);
    foldWall(12, 24, -192.6, -194.4, VT, 3.4, { name: 'f30', at: [19.4, VT, -191.4] }, false, A.M(A.C.lilac));
    solid(17, 24, -204, -198, VT + 3.4);
    line({ name: 't31', mode: 'tramp', a: [18.6, VT + 0.55, -196.4], b: [21.6, VT + 0.55, -196.4], foot: 0.55, range: 3, power: () => 13.2, push: () => [0, -4.4] }, 'peg', 'peg');
    L.beat({ at: [20.4, VT + 3.4, -200.6], r: 1.8, lines: [['homama', 'One earring in the box. Where is its twin?'], ['roji', 'Somewhere in the quilt. Probably.']] });
    line({ name: 't32', a: [18.2, VT + 4.7, -202.4], b: [4, CH + 1.4, -199.2], range: 2.6, speed: 4.2 }, 'button', 'button');
    L.checkpoint({ at: [0, 13, -206.4], name: 'The crib rail', r: 1.3 });
    L.dress(A.crib(8, -207.3, -225, CH, 13));
    solid(-8, 8, -225, -207.3, 9);
    solid(-9, -8, -225.6, -207.3, undefined);
    solid(8, 9, -225.6, -207.3, undefined);
    solid(-9, 9, -226, -225, undefined);
    const mob = A.mobile(5, 3.5);
    L.dress(mob.hub, [0, 19, -214]);
    mob.rotor.position.set(0, 19, -214);
    L.add(mob.rotor);
    round(0, -214, 2.3, 19);
    const starNear = () => {
      for (let i = 0; i < 5; i++) {
        let d = (W.mob + (i * TAU) / 5) % TAU;
        if (d > Math.PI) d -= TAU;
        if (Math.abs(d) < 0.38) return true;
      }
      return false;
    };
    // the bot keeps off this one: it only strings while a star of the turning mobile is near, and the bot's
    // eight tries do not wait for the mobile (it passed or failed with how busy the test machine was)
    line({ name: 't12', a: [0, 14.3, -206.4], b: [0, 20.25, -212.4], range: 2.6, speed: 4, can: starNear }, 'button', 'hook').botSkip = true;
    L.checkpoint({ at: [0, 19, -214], name: 'The star mobile', r: 1.5 });
    L.beat({ at: [0, 19, -214], r: 2.2, cam: [0, 9.5, -218], lines: [['roji', 'The little bed is still waiting.'], ['homama', 'A girl, I think. You say a boy.'], ['roji', 'We will find out. No rush at all.']] });
    // keepsake 3: a knitted bootee on the hub
    const kBootee = L.collect({ at: [1.3, 19.6, -215.2], kind: 'keepsake', mesh: A.bootee(), name: 'bootee' });
    line({ name: 't13', a: [0, 20.3, -215.8], b: [13.6, WS + 1.4, -212], range: 2.4, speed: 3.8 }, 'button', 'button');

    // ============================================================ 8a. the window seat
    L.slab({ at: [16, 0, -220], size: [6, WS, 24], color: A.C.white });
    L.dress(A.windowEnd(16, WS, -232.4));
    L.checkpoint({ at: [16, WS, -212.4], name: 'The window seat' });
    L.beat({ at: [16, WS, -212.6], r: 2.2, lines: [['roji', 'The window. It is getting dark out.'], ['homama', 'And the curtain needs ironing. Obviously.']] });
    foldWall(13, 19, -215, -216.8, WS, 3.4, { name: 'f50', at: [17.4, WS, -213.8] }, false, A.M(A.C.lilac));
    line({ name: 't50', mode: 'tramp', a: [14.5, WS + 0.55, -218.6], b: [17.5, WS + 0.55, -218.6], foot: 0.55, range: 3, power: () => 13, push: () => [0, -4.2] }, 'peg', 'peg');
    L.dress(A.cactusRow(6, 3.2), [16, WS, -221]);
    solid(13, 19, -221.6, -220.4, WS + 3.2);
    // a seat cushion he presses up like a loaf: whoever stands on it goes up with it
    const puff = L.live(A.box(4, 1, 3.4, A.C.butter, 16, WS, -227.3));
    L.add(puff);
    const puffCol = solid(14, 18, -229, -225.6, WS);
    L.piece('crease', {
      name: 'f51',
      at: [16, WS, -227.3],
      speed: 0.5,
      // the partner only presses it up under somebody, and lets it down for somebody left below
      want(p) {
        const on = (a) => a.pos.x > 14 && a.pos.x < 18 && a.pos.z > -229 && a.pos.z < -225.6 && !(a.respawn > 0);
        if (p.state.s === 0) return L.actors.some((a) => on(a) && a.y < WS + 0.5);
        return !L.actors.some((a) => a.y > WS + 3) && L.actors.some((a) => a.y < WS + 1 && a.pos.z > -225.6 && a.pos.z < -222 && Math.abs(a.pos.x - 16) < 3);
      },
      look(p, k) {
        puffCol.h = WS + 3.4 * k;
        puff.scale.y = 0.4 + 3.4 * k;
        puff.position.y = WS + (0.4 + 3.4 * k) / 2 - 0.4;
      },
    });
    L.dress(A.radio(6, 3.4, 3), [16, WS, -230.5]);
    solid(13, 19, -232, -229, WS + 3.4);
    line({ name: 't51', a: [15, WS + 4.7, -230.6], b: [-18, TS + 1.4, -226], range: 2.6, speed: 4.4 }, 'button', 'button');

    // ============================================================ 8b. the toy shelf
    L.slab({ at: [-18, 0, -235], size: [12, TS, 22], color: A.C.white });
    L.checkpoint({ at: [-18, TS, -228.2], name: 'The toy shelf' });
    L.beat({ at: [-18, TS, -228.4], r: 2.4, lines: [['roji', 'Toys. All still in their boxes.'], ['homama', 'Somebody will open them. Loudly.']] });
    L.dress(A.toyBlocks(12, 3.4, 3), [-18, TS, -234.5]);
    solid(-24, -12, -236, -233, TS + 3.4);
    foldStairs([-18, TS, -229.4], [-18, TS + 3.4, -233], 2.6, 14, A.C.butter, { name: 'f22', at: [-15.6, TS, -229.4] });
    line({ name: 't22', mode: 'tramp', a: [-19.5, TS + 3.95, -235], b: [-16.5, TS + 3.95, -235], foot: 0.55, range: 3, power: () => 13.2, push: () => [0, -6.8] }, 'peg', 'peg');
    L.dress(A.ringTower(6), [-18, TS, -241.6]);
    round(-18, -241.6, 2.6, TS + 6);
    L.dress(A.toyBox(), [-21.6, TS, -244]);
    line({ name: 't23', a: [-17, TS + 7.3, -241.8], b: [0, P + 1.4, -231], range: 2.6, speed: 4.2 }, 'button', 'button');

    // ============================================================ 9. under Roji's pillow
    L.dress(A.quiltBlock(mats.quilt, -9, 9, -241, -258.4, P, 12));
    solid(-9, 9, -258.4, -241, P);
    L.dress(A.headboard(-10, 9, -258.4, -260, P + 6));
    solid(-10, 9, -260, -258.4, undefined);
    L.dress(A.quiltBlock(mats.quilt, -9, 9, -229, -241, P, 12));
    solid(-9, 9, -241, -229, P);
    L.checkpoint({ at: [0, P, -232.6], name: 'The pillow hills' });
    L.beat({ at: [0, P, -233], r: 2.4, lines: [['homama', 'My pillow. I know every lump.'], ['roji', 'Then lead the way over it.']] });
    L.dress(A.pillow(8.6, 3.4, 5.4), [-2, P, -237.1]);
    solid(-6, 2, -239.6, -234.6, P + 3.4);
    foldStairs([5.6, P, -237], [2, P + 3.4, -237], 2.4, 14, A.C.white, { name: 'f43', at: [6.6, P, -235.6], turn: Math.PI / 2 });
    // the cushion row is bounced over; once both are past it, it settles low, so it does not fill the
    // bottom of the screen at Roji's pillow (the camera sits just this side of it)
    const cushRow = A.cushions(18, 6.4);
    cushRow.position.set(0, P, -240.3);
    L.add(L.live(cushRow));
    const cushCol = solid(-9, 9, -241, -239.6, P + 6.4);
    let cushK = 0;
    let boardT = 0; // seconds somebody has sat on the hanger car before it leaves (the owner's clock)
    line({ name: 't43', mode: 'tramp', a: [-3.5, P + 3.95, -236.4], b: [-0.5, P + 3.95, -236.4], foot: 0.55, range: 3, power: () => 13.5, push: () => [0, -4.5] }, 'peg', 'peg');
    L.checkpoint({ at: [0, P, -245], name: "Roji's pillow" });
    L.dress(A.gift(mats, 3.6, 2.5, 3.6), [2.4, P, -254.4]);
    const bigPillow = new THREE.Group();
    const bigMesh = A.pillow(12, 1.9, 7.6, '#fde3ea');
    bigMesh.position.set(6, 1.7, 0);
    bigPillow.add(bigMesh);
    bigPillow.position.set(-7, P, -254.3);
    L.add(L.live(bigPillow));
    solid(-7, 5, -258.4, -250.4, undefined);
    // The other player's shot is decided again on the device that owns the pieces, a moment after they saw
    // the case tight: a shot that lands just as it springs back still counts there, and holds it again.
    let caseUp = 9;
    const caseFold = L.piece('crease', { name: 'f12', at: [-2.5, P, -249.2], hold: 3.2, speed: 2.4, stay: () => !!haulLine.state.o, want: () => !haulLine.state.o && caseFold.state.s === 0 });
    const haulLine = line({ name: 't14', mode: 'tie', keep: true, a: [4.2, P + 0.55, -249.6], b: [8.4, P + 5.4, -251.6], foot: 0.55, range: 3.2, can: () => caseFold.k > 0.6 || (L.owner && caseUp < 0.8) }, 'peg', null);
    L.dress(A.cyl(0.4, 0.5, 5.6, A.C.wood, 8.4, P + 2.8, -251.9, 10));
    L.dress(A.ball(0.75, A.C.woodDark, 8.4, P + 5.9, -251.9));
    round(8.4, -251.9, 0.55, undefined);
    const ring = L.live(A.haulRing());
    ring.position.set(6.2, P + 0.08, -248.4);
    L.add(ring);
    L.dress(A.nightstand(7, P + 3.2, 10.4), [12.5, 0, -248.8]);
    solid(9, 16, -254, -243.6, P + 3.2);
    foldStairs([5.4, P, -245.4], [9, P + 3.2, -245.4], 2, 14, A.C.red, null, () => clamp(W.haul, 0, 1));
    L.dress(A.ribbonArch(), [9.4, P + 3.2, -245.4]).rotation.y = Math.PI / 2;
    L.dress(A.doorway(), [12.5, 0, -262]);
    L.beat({ at: [11, P + 3.2, -246.6], r: 1.8, cam: [12.5, 14, -262], lines: [['homama', 'Night already. The long way home, then.']] });
    L.exit({ at: [12.6, P + 3.2, -249.4], r: 2.2 });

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

    for (const m of A.owned.splice(0)) L.own(m);

    // ============================================================ what moves
    let first = true;
    let under = 0;
    let cullT = 0;
    const kept = [
      [kEar, 'roji', 'My pearl earring. Lost since spring.'],
      [kTicket, 'homama', 'Our first trip. I kept the stub.'],
      [kBootee, 'roji', 'A bootee. We bought it very early.'],
    ];
    L.every((L2, dt, t) => {
      const acts = L2.actors;
      const own = L2.owner;
      // ---- keepsakes say a line when found
      for (const k of kept) {
        if (k[0].got && !k[3]) {
          k[3] = true;
          if (!first) L2.say(k[1], k[2], 2600);
        }
      }
      first = false;
      for (const f of looks) f();

      // ---- scenery past the haze is not drawn: the room is 270 m long at this size, and the fog ends at 105
      cullT -= dt;
      if (cullT <= 0) {
        cullT = 0.3;
        const z0 = host.me.pos.z;
        for (const o of L2.group.children) {
          if (o.name !== 'sbs-batch') continue;
          if (o.userData.cz === undefined) {
            if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
            o.userData.cz = o.geometry.boundingSphere.center.z;
            o.userData.cr = o.geometry.boundingSphere.radius;
          }
          o.visible = z0 - (o.userData.cz + o.userData.cr) < 112 && o.userData.cz - o.userData.cr - z0 < 60;
        }
      }

      // ---- a partner left straight below (under a tower, a hub, a lift) is brought up: the engine's own
      // rescue wants him 2.2 m away on the floor plan, and under a tower he never is
      if (!(host.net && host.net.live)) {
        const lead = host.me;
        const m = host.mate;
        const job = host.follower.job;
        const below = m && (!job || job.kind === 'tool') && !(m.respawn > 0) && !lead.zip && !lead.car && lead.y <= lead.ground + 0.02 && lead.y - m.y > 2.6 && near(m, lead.pos.x, lead.pos.z, 2.4);
        under = below ? under + dt : 0;
        if (under > 4) {
          under = 0;
          L2.burst(V.set(m.pos.x, m.y + 0.6, m.pos.z), ['#ffd7e8', '#ffffff'], 12);
          m.pos.set(lead.pos.x - Math.sin(lead.yaw) * 0.5, 0, lead.pos.z - Math.cos(lead.yaw) * 0.5);
          m.y = m.ground = lead.y;
          m.vy = 3.2;
          m.jumps = 1;
          m.vel.set(0, 0, 0);
          L2.say(m.who, 'Wait for me!', 1500);
          L2.ctx.sound?.ui('pop');
        }
      }

      // ---- the wardrobe door: the brush on its line is the weight
      if (own) {
        const up = acts.some((a) => a.y > F + 3.2 && near(a, 6.4, -83, 1.7));
        if (up && !W.push) {
          if (tie.state.o) {
            W.push = 1;
            once(2, 'homama', 'Push now. Door opening.');
          } else once(1, 'roji', 'Tie it to the handle first.');
        }
        if (W.push) {
          W.brush = Math.min(1, W.brush + dt * 0.9);
          if (W.brush > 0.6) W.door = Math.min(1, W.door + dt * 0.6);
        }
      }
      const bk = W.brush;
      brush.position.set(6.5, F + 3.4 - 3.4 * clamp((bk - 0.35) / 0.5, 0, 1) ** 2, -83.4 - 4.4 * Math.min(1, bk * 1.4));
      brush.rotation.x = -clamp((bk - 0.3) / 0.4, 0, 1) * 0.5 * (bk < 0.85 ? 1 : 0);
      leafL.rotation.y = -W.door * 1.75;
      leafR.rotation.y = W.door * 1.75;
      knobH.rotation.z = -Math.min(1, bk * 2) * 0.7;
      tie.hidden = bk > 0.5;
      if (W.door >= 1 && doorCol.h !== -40) doorCol.h = -40;
      else if (W.door < 1 && doorCol.h === -40) doorCol.h = undefined;

      // ---- the hanger monorail
      const loaded = sack.k > 0.95 && !!span.state.o;
      const cz = CAR0 - CARLEN * W.car;
      let riders = 0;
      for (const a of acts) {
        if (a.carCool > 0) a.carCool -= dt;
        if (a.car) {
          if (a.respawn > 0 || !loaded) a.car = 0;
          else if (a === host.me && a.vy > 3) {
            a.car = 0; // stepped off on purpose: the coat pocket is just there
            a.carCool = 1.5;
          } else if (W.car >= 0.995) {
            a.car = 0;
            a.carCool = 1.5;
            a.pos.z = CAR0 - CARLEN - 0.9;
          } else {
            a.pos.set(a.who === 'roji' ? 0.5 : -0.5, 0, cz);
            a.y = 8.72;
            a.ground = 8.2;
            a.vy = 0;
            a.jumps = 1;
            a.vel.set(0, 0, 0);
            a.yaw = Math.PI;
            riders++;
          }
        } else if (loaded && drives(a) && !(a.carCool > 0) && !(a.respawn > 0) && W.car < 0.03 && Math.abs(a.pos.x) < 1.5 && a.pos.z < -115.2 && a.pos.z > -117.8 && Math.abs(a.y - 8.4) < 0.5) a.car = 1;
        else if (!drives(a) && Math.abs(a.pos.z - cz) < 0.8 && Math.abs(a.pos.x) < 1 && Math.abs(a.y - 8.72) < 0.25) riders++; // the other device's rider, also one sitting on it before it leaves
      }
      if (own) {
        // it waits a moment for the second one to step on before it leaves (two players walk on half a
        // second apart, and whoever missed it sat on the next car, which never went)
        boardT = riders && loaded ? boardT + dt : 0;
        if (riders && loaded && (W.car > 0 || boardT > 1.2)) {
          W.car = Math.min(1, W.car + (dt * 1.9) / CARLEN);
          W.carWait = 1.2;
        } else if (W.car > 0) {
          W.carWait -= dt;
          if (W.carWait <= 0) W.car = Math.max(0, W.car - (dt * 5) / CARLEN);
        }
      }
      const off = loaded ? -CARLEN * W.car : 0;
      leg.g.position.set(0, 20.6, -115 + off);
      hanger2.position.set(0, 20.6, -117.4 + off);
      span.offset.set(0, 0, off);

      // ---- the sock bundle: three rolls down the basket
      const anyIn = (z) => acts.some((a) => a.pos.z < z && a.pos.z > -192 && Math.abs(a.pos.x) < 4.4 && !(a.respawn > 0));
      if (own) {
        if (W.round === 0 && anyIn(-147.5)) W.round = 1;
        const r = W.round;
        if (r >= 1 && r <= 3) {
          const trig = [-150, -161, -169.5][r - 1];
          if (W.ph === 0) {
            W.bz = TOP;
            W.bx = W.by = 0;
            W.bt -= dt;
            if (W.bt <= 0 && anyIn(trig)) {
              W.ph = 1;
              W.bt = 1.8;
            }
          } else if (W.ph === 1) {
            W.bt -= dt; // it rocks first, so they can see it coming
            if (W.bt <= 0) W.ph = 2;
          } else if (W.ph === 2) {
            W.bz += [2.5, 2.5, 3.4][r - 1] * dt;
            const hit = r === 1 ? trip1.state.o && W.bz >= -159.6 : r === 2 ? liner.k > 0.9 && W.bz >= -168.4 : trip2.state.o && endRamp.k > 0.9 && W.bz >= -174.6;
            if (hit) {
              W.ph = 3;
              W.bt = 0;
              if (r === 1) once(4, 'roji', 'Tripped it. One layer of socks down.');
              if (r === 2) once(8, 'homama', 'Over our heads. Mishmish, no!');
            } else if (W.bz > -151.5) {
              W.ph = 0; // through and gone: it will come again
              W.bt = 2.5;
              L2.burst(V.set(0, floorY(W.bz) + 1.5, W.bz), ['#ffffff', '#d9d5cf'], 16);
            }
          } else if (W.ph === 3) {
            W.bt += dt;
            if (r === 1) {
              // the line twangs it back up the slope
              const u = Math.min(1, W.bt / 2.8);
              W.bz = lerp(-159.6, TOP, u);
              W.by = Math.sin(u * Math.PI) * 4.5;
              if (u >= 1) Object.assign(W, { round: 2, ph: 0, bt: 1.5, by: 0 });
            } else if (r === 2) {
              // up the folded liner, over their heads, and Mishmish bats it back to the top
              const u = W.bt / 2.2;
              if (u < 1) {
                W.bz = lerp(-168.4, -153.5, u);
                W.by = Math.sin(u * Math.PI) * 8;
              } else {
                const v = Math.min(1, (W.bt - 2.2) / 2.6);
                W.paw = Math.sin(Math.min(1, v * 3) * Math.PI);
                W.bz = lerp(-153.5, TOP, v);
                W.by = Math.sin(v * Math.PI) * 9;
                if (v >= 1) Object.assign(W, { round: 3, ph: 0, bt: 1.5, by: 0, paw: 0 });
              }
            } else {
              // over the line, off the end ramp and into the sock drawer
              const u = Math.min(1, W.bt / 1.9);
              W.bz = lerp(-174.6, -173, u);
              W.bx = lerp(0, 5.6, u);
              W.by = Math.sin(u * Math.PI) * 5 + u * (9.6 - floorY(-173) - 1.6);
              if (u >= 1) {
                Object.assign(W, { round: 4, ph: 0 });
                L2.burst(V.set(5.6, 10.5, -173), ['#ffffff', '#f6b6c4', '#a9d5ea'], 26);
                L2.ctx.sound?.ui('good');
                once(16, 'roji', 'Two matching socks. In this house, a miracle.');
              }
            }
          }
        }
        if (W.round === 4) W.drawer = Math.max(0, W.drawer - dt * 1.4);
        W.mob = (W.mob + dt * 0.42) % TAU;
        // ---- the pillow: both on the line's end, hauling
        if (haulLine.state.o && W.haul < 1) {
          const both = acts.every((a) => near(a, 6.2, -248.4, 2.7) && !(a.respawn > 0));
          W.haul = both ? Math.min(1, W.haul + dt / 4.5) : Math.max(0, W.haul - dt * 0.15);
          if (W.haul >= 1) once(32, 'roji', 'You hid a gift the size of a garage.');
        }
      }
      // being caught by the bundle is a soft tumble back to the flag
      if (W.round >= 1 && W.round <= 3 && W.ph === 2) {
        for (const a of acts) if (drives(a) && Math.abs(a.pos.z - W.bz) < 1.7 && Math.abs(a.pos.x - W.bx) < 2.1 && a.y < floorY(W.bz) + 3) L2.sendBack(a);
      }
      const rolling = W.round >= 1 && W.round <= 3;
      ball.visible = W.round < 4;
      const shrink = W.round >= 2 ? 0.88 : 1;
      ball.scale.setScalar(shrink);
      ball.position.set(W.bx + (W.ph === 1 ? Math.sin(t * 22) * 0.12 : 0), floorY(W.bz) + 1.6 * shrink + W.by, W.bz);
      if (rolling && W.ph >= 2) ball.rotation.x += dt * 2.2;
      heap.scale.y = W.round >= 4 ? Math.max(0.12, heap.scale.y - dt * 1.2) : 1;
      if (W.round >= 4 && heapCol.h !== -40) heapCol.h = -40;
      else if (W.round < 4 && heapCol.h === -40) heapCol.h = undefined;
      drawer.position.set(8.4 - W.drawer * 2.9, 8.8, -173);
      cat.g.position.y = 10.2 + Math.sin(t * 0.8) * 0.15;
      cat.paw.position.set(-6.2 + W.paw * 4.6, floorY(-153.5) + 2.2 + W.paw * 2.5, -153.5);
      cat.paw.rotation.y = Math.PI / 2;
      cat.paw.visible = W.paw > 0.02;
      // the socks it sheds at the first line, and the matching pair at the end
      for (const [i, s] of socks.entries()) {
        if (i < 4) {
          s.visible = W.round >= 2;
          s.position.set(-3 + i * 2, floorY(-157 + (i % 2)) + 0.05, -157 + (i % 2) * 1.4);
          s.rotation.set(Math.PI / 2, i * 1.3, 0);
        } else {
          s.visible = W.round >= 4;
          s.position.set(i === 4 ? -0.7 : 0.7, CH + 0.4 + heap.scale.y * 1.2, -189.2);
          s.rotation.set(0, i === 4 ? 0.4 : -0.4, 0);
        }
      }

      // ---- the crib: a new mattress throws you back up, and the mobile turns
      mob.rotor.rotation.y = W.mob;
      for (const a of acts) {
        if (!drives(a) || a.respawn > 0 || a.vy > 0 || a.y > 9.06) continue;
        if (Math.abs(a.pos.x) > 8 || a.pos.z > -207.3 || a.pos.z < -225) continue;
        if (Math.hypot(a.pos.x, a.pos.z + 214) < 2.7) continue; // under the hub
        a.vy = 15.5;
        a.jumps = 1;
        a.fling = a.pos.z < -208.6 ? { x: 0, z: 3.2 } : null;
        L2.ctx.sound?.ui('pop');
      }

      // ---- the cushion row settles once both are past it (worked out on each device from where the two are)
      const past = acts.every((a) => a.pos.z < -241.8 && !(a.respawn > 0));
      if (cushK !== (past ? 1 : 0)) {
        cushK = past ? Math.min(1, cushK + dt * 1.6) : Math.max(0, cushK - dt * 2.4);
        cushRow.scale.y = 1 - 0.85 * cushK;
        cushCol.h = P + 6.4 * (1 - 0.85 * cushK);
      }
      // ---- Roji's pillow
      caseUp = caseFold.k > 0.6 ? 0 : caseUp + dt;
      if (L2.owner && haulLine.state.o && caseFold.state.s === 0) caseFold.state.s = 1; // strung in the margin: the case is tight again and stays
      bigPillow.rotation.z = caseFold.k * 0.035 + W.haul * 0.3;
      ring.visible = !!haulLine.state.o && W.haul < 1;
      ring.scale.setScalar(1 + Math.sin(t * 5) * 0.06);
    });
    const V = new THREE.Vector3();
    void f1;
    void towel;
  },
};
