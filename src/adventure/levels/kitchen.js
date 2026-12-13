// Chapter 2 of Side by Side: The Kitchen and the Fridge.
//
// The cat flap let them in at floor level. From there: the tile floor and a latte spill crossed on a
// crumb raft, ice cubes welded into stairs up the counter, the stove's hot ring and the microwave's
// turntable up to the spice shelf, into the fridge over the German cake, the cookie jar's lid propped
// with honey as the way up the pecan cake, the shawarma bridge over the mansaf's broth, the door flap,
// and the latte river ridden on a slice of pecan cake down to the sink. Past the sink the counter goes on:
// the sink filled by the tap and frozen over at high tide, a pan lid lifted by steam for as long as the
// hot plate's thermostat is kept cold, the rice cooker's lid that throws them onto the
// dishwasher, a snowdrift made of its steam, a frosted tray ridden over the bread bin into a frying pan on
// the hob, an ice cube that skates off across the hot glass on its own steam, buns baked into a staircase up the oven, and a pane of caramel before the door to the study,
// which is a balloon's flight away: heat lifts it over the cereal box, cold drops it under the cupboard.
//
// Roji's cold spray makes things stay (frost pieces), Homama's remote makes machines run one cycle
// (machine pieces); both live in ../art/kitchen-tools.js. Everything that changes is a number in a
// piece's state or in the `world` piece below, and what is shown is worked out from those numbers every
// frame, so the other device in a room sees the same kitchen.

import * as THREE from 'three';
import '../art/kitchen-tools.js';
import { KINDS } from '../pieces.js';
import * as A from '../art/kitchen-art.js';
import * as B from '../art/kitchen-beyond.js';

const V = new THREE.Vector3();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const chY = (x) => (2.6 * (x + 1)) / 10.5; // the ice channel's floor height along x
const SLOTS = [0.4, 3.3, 6.2]; // where three welded cubes make a staircase
const { END, RAPIDS, LADLES } = A;
const { ZE, GATES } = B;
const [SX, SZ] = B.SPONGE;

// The chapter's own numbers, as one piece, so the host sends them with the rest
KINDS.kworld = (L) => {
  const state = { raft: 1, raftGo: 1, raftFrom: 1, raftWait: 0, peel: 0, prop: 0, bread: 0, flap: 0, wedge: 0, drawer: 0, tip: 0, ride: 0, sx: 61.8, sz: -60, sy: 0, air: 0, spin: 0, lad: 0, ladT: 0, said: 0, plug: 0, tide: 0, tapT: 0, snow: 0, snowTo: 0, crack: 0, bal: 0, bz: -318.3, by: 0, hot: 0, boil: 0, cgo: 0, cz: -284.2 };
  const zero = { ...state };
  // smooth: the other device eases these numbers between the owner's sends, so the sled glides instead of stepping
  return { id: 'kworld', kind: 'kworld', pos: new THREE.Vector3(0, -50, 0), state, smooth: { sz: 2, sy: 1.5, sx: 1, raft: 0.5, tide: 0.3, plug: 0.3, snow: 0.3, bz: 1, by: 0.8, boil: 0.3, cz: 1.5 }, reset: () => Object.assign(state, zero), update() {} };
};

export default {
  id: 'kitchen',
  finds: 'keepsakes',
  chapter: 2,
  title: 'The Kitchen and the Fridge',
  tagline: 'Side by Side, chapter 2',
  tools: { roji: 'spray', homama: 'remote' },
  spawn: { roji: [-1.1, 0, 2.2], homama: [1.1, 0, 2.2] },
  sky: { sky: '#f7e7d3', fog: [70, 240], sun: [-10, 22, 14], shadow: 28 },
  camera: { back: 11.5, height: 7.4 },

  build(L) {
    const ph = L.physics;
    const solid = (x0, x1, z0, z1, h) => ph.add({ type: 'box', x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: Math.abs(x1 - x0) / 2, hd: Math.abs(z1 - z0) / 2, h });
    const round = (x, z, r, h) => ph.add({ type: 'circle', x, z, r, h });
    const stepsX = (x0, x1, z0, z1, h0, h1, n) => {
      const out = [];
      const w = (x1 - x0) / n;
      for (let i = 0; i < n; i++) {
        const c = solid(x0 + i * w, x0 + (i + 1) * w, z0, z1, -40);
        c.hOn = h0 + ((h1 - h0) * (i + 1)) / (n + 1);
        out.push(c);
      }
      return out;
    };
    const stepsZ = (x0, x1, z0, z1, h0, h1, n) => {
      const out = [];
      const d = (z1 - z0) / n;
      for (let i = 0; i < n; i++) {
        const c = solid(x0, x1, z0 + i * d, z0 + (i + 1) * d, -40);
        c.hOn = h0 + ((h1 - h0) * (i + 1)) / (n + 1);
        out.push(c);
      }
      return out;
    };
    const setSteps = (list, on) => {
      for (const c of list) c.h = on ? c.hOn : -40;
    };
    // a wall that is only there some of the time (heat, steam, a shut flap)
    const gate = (c) => {
      c.on = false;
      return (want) => {
        if (want === c.on) return;
        c.on = want;
        if (want) ph.add(c);
        else ph.remove(c);
      };
    };
    const host = L.host;
    const W = L.piece('kworld').state;
    const solo = () => !(host.net && host.net.live);
    const near = (a, x, z, d) => Math.hypot(a.pos.x - x, a.pos.z - z) < d;
    const zones = []; // where a fall or a wade puts you back at the last flag
    // The same question for a spot nobody stands on yet (asked by the follower before it steps, if the
    // engine has the rule). A zone with a rule of its own (the hob, the cooker top) is asked about somebody
    // on foot at that spot, on their own device: the partner stops at the hot glass instead of walking on.
    const spot = { pos: { x: 0, z: 0 }, y: 0, ride: null, own: true };
    L.unsafe = (x, y, z) => {
      for (const q of zones) {
        if (!(x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 && y < q.below)) continue;
        if (!q.skip) return true;
        spot.pos.x = x;
        spot.pos.z = z;
        spot.y = y;
        if (!q.skip(spot)) return true;
      }
      return false;
    };
    const once = (bit, who, text) => {
      if (W.said & bit || !L.owner) return;
      W.said |= bit;
      L.say(who, text, 2300);
    };

    // ============================================================ 1. the floor and the latte spill
    const floor = A.buildFloor(L);
    solid(-15.2, -14.2, -46, 6, undefined);
    solid(11, 12, -46, 6, undefined);
    solid(-14.6, 11.6, 7.2, 8, undefined);
    const spill = { x0: -14.6, x1: 11.6, z0: -30.8, z1: -15.2, below: 0.12, wet: true }; // wet: going in is a splash
    zones.push(spill);
    L.checkpoint({ at: [0, 0, 2.2], name: 'The cat flap' });
    L.beat({ at: [0, 0, 0.5], r: 3.6, cam: [26, 4.2, -51.5], lines: [['roji', 'Our fridge has weather now. Actual weather.'], ['homama', "Cold cave, warm company. Let's go."]] });
    L.beat({ at: [0, 0, -11.5], r: 3.2, lines: [['roji', 'Spray on three. One, two, hold still.']] });
    L.sign({ at: [-3.2, 0, -12.6], text: 'Spray the crumb. Ring the fan.', full: 'Spray the crumb. Ring the fan. Change over at the cookie.' });

    const raft = A.makeRaft(L);
    const raftCol = solid(-1.8, 1.8, -24.8, -21.2, -40);
    const raftZ = () => -17 - 12 * W.raft;
    round(4.4, -23, 2.4, 0.25); // the cookie island, half-way over
    spill.skip = (a) => Math.hypot(a.pos.x - 4.4, a.pos.z + 23) < 2.7 || (deck.frozen && Math.abs(a.pos.x) < 2.5 && Math.abs(a.pos.z - raftCol.z) < 2.5); // on the cookie, or stepping on or off the deck
    const onRaft = (a) => Math.abs(a.pos.x) < 2.1 && Math.abs(a.pos.z - raftCol.z) < 2.1 && a.y < 0.8;
    const deck = L.piece('frost', {
      name: 'raft',
      at: [0, 0, -23],
      range: 3.6,
      track: () => V.set(0, 0, raftZ()),
      want: () => W.raft === W.raftGo && near(host.me, 0, raftZ(), 6),
      look(p, k, crackle, t) {
        raft.mesh.material = p.state.o ? raft.ice : raft.warm;
        raft.ice.emissiveIntensity = 0.25 + crackle * 0.6;
        raft.g.position.set(0, p.state.o ? 0 : -0.14 + Math.sin(t * 2.2) * 0.05, raftZ());
        raft.g.rotation.z = p.state.o ? 0 : Math.sin(t * 1.7) * 0.05;
      },
    });
    // Three rings run the one fan: near bank, the cookie half-way, far bank. A press brings the raft to
    // that ring's stop, or, if it is already there, sends it one leg on.
    const fanSpec = (side, x, z) => ({
      name: 'Extractor fan',
      at: [x, side === 0.5 ? 0.25 : 0, z],
      cycle: 4,
      to: [2.5, 13, -56],
      run() {
        if (Math.abs(W.raft - side) > 0.02) W.raftGo = side;
        else {
          W.raftGo = side === 0.5 ? (W.raftFrom < 0.5 ? 1 : 0) : 0.5;
          W.raftFrom = side;
        }
        W.raftWait = 2;
        if (side === 1 && !W.peel) W.peel = 0.01; // the draught lifts the sticky note's corner
        once(1, 'homama', 'The machines still listen to me. Good.');
      },
      want() {
        const lead = host.me;
        if (Math.abs(W.raft - W.raftGo) > 0.01) return false;
        if (side === 1 && !W.peel && near(lead, 8.2, -36, 3.4)) return true; // somebody is looking at the note
        const at = Math.abs(W.raft - side) < 0.02;
        // from the cookie only by somebody who is out there (nobody wades over to press it)
        if (side === 0.5 && !onRaft(host.mate) && Math.hypot(host.mate.pos.x - 4.4, host.mate.pos.z + 23) > 2.5) return false;
        if (onRaft(lead)) return at && deck.frozen && deck.state.t > 5.5; // enough frost left for the leg
        if (side === 0.5) return false;
        const here = side ? lead.pos.z < -27 : lead.pos.z > -19;
        return here && !at;
      },
    });
    const fanA = L.piece('machine', fanSpec(0, 2.9, -13.6));
    L.piece('machine', fanSpec(0.5, 3.5, -23));
    L.piece('machine', fanSpec(1, 2.9, -32.4));
    L.checkpoint({ at: [-2, 0, -33.6], name: 'The far bank' });
    // keepsake 2: the sticky note under the fridge door shelf
    const kNote = L.collect({ at: [8.6, -30, -36] });
    A.keepsakeMesh(L, kNote, 'note');

    // ============================================================ 2. ice stairs up the counter
    solid(-14.6, 12, -62, -44, 3.2); // the counter
    solid(12, 58.5, -62, -46, 3.2); // the fridge body, up to its shelf
    solid(-14.6, 58.5, -62.8, -62, undefined); // the back wall
    L.sign({ at: [1.4, 0, -39.4], text: 'Spray a cube to stop it', full: 'Ice from the fridge. Spray a cube to stop it.' });
    const cubeLook = {};
    const cubes = [];
    for (let i = 0; i < 5; i++) {
      const m = A.makeCube(L, cubeLook);
      const col = solid(0, 1.2, -43.85, -42.65, -40);
      const c = { m, col, p: null };
      c.p = L.piece('frost', {
        name: 'cube',
        quick: true,
        at: [9.6, 3, -43.25],
        range: 3.4,
        hold: 60,
        high: 4.2,
        live: (p) => p.state.m >= 1,
        can: (p) => p.state.m === 1,
        want(p) {
          if (p.state.m !== 1) return false;
          const slot = SLOTS.find((s) => !cubes.some((q) => q.p.state.o && Math.abs(q.p.state.x - s) < 0.9));
          return slot !== undefined && Math.abs(p.state.x - slot) < 0.45;
        },
        track: (L2, dt, p) => V.set(p.state.x, chY(p.state.x), -43.25),
        look(p) {
          const s = p.state;
          if (s.o) s.m = 2;
          else if (s.m === 2) s.m = 0; // thawed
          m.visible = s.m > 0;
          m.material = s.o ? cubeLook.hard : cubeLook.mat;
          m.position.set(s.x, chY(s.x) + 0.6, -43.25);
          col.x = s.x;
          col.h = s.o ? chY(s.x) + 1.1 : -40;
        },
      });
      Object.assign(c.p.state, { x: 9.6, m: 0 });
      const reset0 = c.p.reset;
      c.p.reset = () => (reset0(), Object.assign(c.p.state, { x: 9.6, m: 0 }));
      cubes.push(c);
    }
    L.piece('machine', {
      name: 'Ice dispenser',
      at: [4.6, 0, -39.6],
      cycle: 1.2,
      cool: 1.4,
      to: [10.6, 3.5, -43.6],
      run() {
        const c = cubes.find((q) => q.p.state.m === 0);
        if (c) Object.assign(c.p.state, { m: 1, x: 9.6 });
        L.ctx.sound?.ui('pop');
      },
      want: () => host.me.pos.z > -44 && host.me.y < 3 && !cubes.some((q) => q.p.state.m === 1) && cubes.filter((q) => q.p.state.o).length < 3,
    });
    L.checkpoint({ at: [7.2, 3.2, -46.6], name: 'The counter' });

    // ============================================================ 3. the hot ring, the turntable, the steam
    const kit = A.buildCounter(L);
    round(2.5, -47.2, 2.4, undefined); // the pot
    round(2.5, -56.6, 2.2, undefined); // the kettle
    solid(-12.6, -9.4, -50.1, -47.1, undefined); // the grinder
    solid(-14.6, -8.5, -62, -55.4, undefined); // the microwave
    solid(8.8, 11, -51.8, -48.8, undefined); // the mixer
    solid(8.9, 10.9, -57, -53.8, undefined); // the toaster
    solid(11.7, 12.3, -59, -46, undefined); // the fridge's left wall
    solid(-8.2, 3.6, -62, -58.9, 5.4); // the spice shelf, with a plank missing
    solid(9.4, 12.3, -62, -58.9, 5.4);
    round(5, -60.4, 0.72, 5.4); // two tall jars in the gap: their lids are the way across
    round(8, -60.4, 0.72, 5.4);
    zones.push({ x0: 3.6, x1: 9.4, z0: -62, z1: -58.7, below: 4.7 });
    L.beat({ at: [6.4, 3.2, -51.6], r: 2.6, lines: [['roji', 'Freeze first, step second. Never the other way.'], ['homama', 'Noted, doctor.']] });
    const heat = gate({ type: 'circle', x: 2.5, z: -52, r: 2.1 });
    L.piece('frost', {
      name: 'hot ring',
      at: [2.5, 3.2, -52],
      range: 3.6,
      hold: 8,
      want: () => near(host.me, 2.5, -52, 6),
      look(p, k, crackle) {
        heat(!p.state.o);
        kit.ringMesh.material = p.state.o ? kit.cold : kit.hot;
        kit.cold.emissiveIntensity = 0.3 + crackle * 0.6;
      },
    });
    let plat = null;
    const riders = () => L.actors.some((a) => Math.abs(a.y - plat.col.h) < 0.35 && Math.abs(a.pos.x - plat.col.x) < 1.3 && Math.abs(a.pos.z - plat.col.z) < 1.3);
    const micro = L.piece('machine', {
      name: 'Microwave',
      at: [-3.6, 3.2, -52.2],
      cycle: 6,
      to: [-8.5, 6, -57.8],
      want: () => plat.state.p < 0.05 && near(host.me, -7.4, -53.6, 2.2),
    });
    plat = L.mover({
      path: [[-7.4, 3.3, -53.6], [-7.2, 4.2, -56.2], [-5.4, 5.0, -57.6], [-3.6, 5.25, -57.8]],
      size: [2.3, 0.3, 2.3],
      speed: 0.3,
      drive: () => ((micro.running && micro.phase() > 0.35) || (plat.state.p > 0.5 && riders()) ? 1 : 0), // it hums first, so he can run aboard
    });
    plat.mesh.material = L.util.mat('#7fb8d6', { rough: 0.6 });
    plat.mesh.children[0].visible = false;
    plat.mesh.add(A.riceBowl());
    plat.mesh.children[1].position.y = 0.1;
    const steamWall = gate({ type: 'box', x: -3.3, z: -59.25, hw: 2.9, hd: 0.35 });
    L.piece('frost', {
      name: 'kettle vent',
      at: [-2.2, 5.4, -58.9],
      range: 3.4,
      want: () => host.me.y > 4.6 && near(host.me, -3.3, -58.6, 4.5),
      look(p, k, crackle, t) {
        steamWall(!p.state.o);
        kit.steam.visible = k < 0.6;
        kit.steam.scale.set(1, 1 + Math.sin(t * 5) * 0.15, 1);
        kit.cap.visible = k > 0.4;
      },
    });
    L.sign({ at: [-0.6, 3.2, -49.2], text: 'Ride the rice bowl up', full: 'Ride the rice bowl up. Mind the steam.' });
    L.checkpoint({ at: [1.5, 5.4, -60.4], name: 'The spice shelf' });
    // keepsake 3: two coffee beans in the grinder drawer, which only stays open on a frozen drip
    const kBeans = L.collect({ at: [-11, -30, -46.2] });
    A.keepsakeMesh(L, kBeans, 'beans');
    const cond = L.piece('frost', {
      name: 'drawer drip',
      at: [-9.5, 3.2, -46.6],
      hold: () => (W.drawer > 0.7 ? 12 : 2.5),
      want: () => W.drawer > 0.7 && near(host.me, -10.5, -46, 5),
      look(p, k) {
        kit.drip.scale.setScalar(1 + k * 0.8);
      },
    });

    // ============================================================ 4. the fridge
    const fr = A.buildFridge(L);
    solid(12.3, 18.5, -62, -50, 5.4); // the German cake
    setSteps(stepsX(18.5, 22.1, -61.1, -58.1, 5.4, 3.2, 8), true); // the foil slide
    L.checkpoint({ at: [13, 5.4, -59.4], name: 'The cold cave' }); // on the way across the cake (it stood two metres to the side, and a walk along the way never touched it)
    zones.push({ x0: 14.1, x1: 17.9, z0: -62, z1: -50, below: 5.5, wet: true }); // the cake's soft cream
    for (const [i, x] of [15.05, 16.95].entries()) {
      const col = round(x, -59.6, 1.0, -40);
      L.piece('frost', {
        name: 'cream',
        at: [x, 5.4, -59.6],
        want: () => near(host.me, x - 1.3, -59.6, 1.9),
        look(p, k, crackle) {
          fr.pads[i].material = p.state.o ? fr.creamIce : fr.creamMat;
          fr.pads[i].position.y = p.state.o ? 5.5 : 5.44;
          col.h = p.state.o ? 5.6 : -40;
        },
      });
    }
    L.sign({ at: [13.1, 5.4, -61.3], text: 'Stiffen the cream, then step', full: 'Soft cream. Stiffen a patch, then step.' });
    L.beat({ at: [13.3, 5.4, -59.6], r: 2.2, lines: [['roji', 'Is that your German cake from Tuesday?'], ['homama', 'It was ours. Mostly ours.']] });
    round(20.2, -55.5, 0.95, 3.7); // three stacks of cookies, each a little taller, up to the lid's rim
    round(21.4, -55.5, 0.95, 4.4);
    round(22.6, -55.5, 0.95, 5.1);
    round(25.5, -55.5, 2.25, 5.8); // the jar and its lid
    solid(27.9, 34, -62, -46, 8.4); // the pecan cake
    const lidRamp = stepsX(23.7, 27.9, -56.9, -54.1, 5.8, 8.4, 10);
    const mixer = L.piece('machine', {
      name: 'Mixer',
      at: [23.7, 3.2, -60],
      cycle: 3,
      to: [9.9, 6, -50.3],
      run: () => once(2, 'homama', 'I shake things professionally.'),
      want: () => !W.prop && host.me.y > 5.2 && near(host.me, 25.5, -55.5, 3),
    });
    const lidUp = () => mixer.running && mixer.phase() > 0.4 && mixer.phase() < 0.9;
    L.piece('frost', {
      name: 'honey',
      quick: true,
      at: [27.3, 5.8, -55.5],
      range: 4.2,
      hold: () => (lidUp() ? 1e9 : 2.5),
      want: () => lidUp() && !W.prop,
      look(p) {
        if (L.owner) {
          const was = W.prop;
          W.prop = p.state.o && p.state.t > 1e8 ? 1 : 0;
          if (W.prop && !was) once(4, 'roji', 'Lid propped. Honey is excellent cement.');
        }
        fr.honey.material = p.state.o ? fr.honeyIce : fr.honeyMat;
      },
    });
    L.sign({ at: [20.4, 3.2, -52.6], text: 'Mixer on? Freeze the honey.', full: 'The lid hops when the mixer runs. Freeze the honey then.' });
    L.checkpoint({ at: [30.6, 8.4, -52.5], name: 'The pecan cake' });
    // keepsake 1: the foil heart, up a frozen drip on the top of the cake
    const poleCol = round(31.2, -60.2, 0.8, -40);
    solid(31.9, 34.1, -61.5, -59.3, 11.2);
    L.piece('frost', {
      name: 'shelf drip',
      at: [31.2, 8.4, -60.2],
      want: () => near(host.me, 31.2, -60.2, 3.2),
      look(p, k) {
        fr.pole.scale.set(1, Math.max(0.12, k * 1.5), 1);
        fr.pole.position.y = 8.4 + Math.max(0.12, k * 1.5) / 2;
        poleCol.h = k > 0.9 ? 9.9 : -40;
      },
    });
    const kHeart = L.collect({ at: [33, 11.9, -60.4] });
    A.keepsakeMesh(L, kHeart, 'heart');
    // down the far side, and the mansaf
    solid(34.1, 35.7, -60.3, -56.9, 6.8);
    solid(35.5, 37.1, -60.3, -56.9, 5.2);
    solid(36.9, 38.5, -60.3, -56.9, 4.1);
    solid(38.7, 41.1, -61.5, -46.5, 3.9);
    solid(48.8, 50.4, -61.5, -46.5, 3.9);
    round(40.6, -54, 1.05, 5.8); // the lamb chunk
    zones.push({ x0: 41.1, x1: 48.8, z0: -61.6, z1: -46.4, below: 4.6 });
    L.beat({ at: [37.6, 3.2, -53.4], r: 2.8, lines: [['roji', 'That rice platter is the size of a lake.'], ['homama', "Don't say it. I am already hungry."]] });
    const breadRamp = stepsX(35.8, 39.9, -55.2, -52.8, 3.2, 5.8, 10);
    const toaster = L.piece('machine', {
      name: 'Toaster',
      at: [37.2, 3.2, -49.6],
      cycle: 1.6,
      to: [9.9, 6, -55.4],
      want: () => !W.bread && near(host.me, 37.6, -53, 6),
      end: () => (W.bread = 1),
    });
    const wrapCol = solid(41.4, 49.1, -55.2, -52.8, -40);
    L.piece('frost', {
      name: 'shawarma',
      at: [42.4, 5.8, -54],
      range: 3.6,
      want: () => host.me.y > 5 && near(host.me, 41, -54, 3.5),
      look(p, k, crackle) {
        fr.sag(1 - k);
        fr.wrap.material = p.state.o ? fr.wrapIce : fr.wrapMat;
        fr.wrapIce.emissiveIntensity = 0.35 + crackle * 0.6;
        wrapCol.h = p.state.o ? 5.8 : -40;
      },
    });
    L.sign({ at: [35.2, 3.2, -50], text: 'Toast ramp. Cold wrap bridge.', full: 'Toast makes a ramp. A cold wrap makes a bridge.' });
    round(51.6, -54, 2.95, 4.9); // the burger
    round(51.6, -54, 2.45, 5.8);
    solid(54.4, 55.8, -55.5, -52.5, 4.9);
    solid(55.6, 56.8, -55.3, -52.7, 4.0);
    L.checkpoint({ at: [51.6, 5.8, -54], name: 'Burger hill' });
    // the exit beat: the door flap, a rigid hinge and one last cube
    solid(57.9, 58.5, -62, -56, undefined);
    solid(57.9, 58.5, -52, -46, undefined);
    const flapWall = gate({ type: 'box', x: 58.2, z: -54, hw: 0.3, hd: 2 });
    const hinge = L.piece('frost', {
      name: 'flap hinge',
      at: [57, 3.2, -55.4],
      high: 5,
      want: () => !W.flap && near(host.me, 56, -53, 7),
      look(p, k) {
        fr.hinge.scale.setScalar(1 + k * 0.25);
        fr.hinge.material.emissive.set(p.state.o ? '#bfe9ff' : '#000000');
      },
    });
    const wedge = A.makeCube(L, cubeLook);
    L.piece('machine', {
      name: 'Ice chute',
      at: [55.2, 3.2, -50.2],
      cycle: 1.2,
      to: [57.4, 9.4, -54],
      want: () => !W.flap && hinge.frozen,
      run: () => (W.wedge = 0.01),
    });
    L.sign({ at: [53.4, 3.2, -49.4], text: 'Stiffen the hinge. Cube the gap.', full: 'Stiff hinge, then a cube in the gap.' });
    zones.push({ x0: 12, x1: 76, z0: -45.8, z1: 0, below: 2 }); // off the front of the fridge or the long counter

    // ============================================================ 5. the long counter and the latte river
    const gal = A.buildGalley(L);
    solid(58.5, 74.1, END, -44, 3.2);
    solid(58.5, 74.1, END - 26, END, 0.6);
    solid(74.1, 74.8, ZE - 1, -44, undefined);
    solid(57.6, 58.3, ZE - 1, -62.8, undefined);
    L.checkpoint({ at: [61.4, 3.2, -54], name: 'The long counter' });
    L.beat({ at: [61.4, 3.2, -54], r: 2.6, cam: [67.5, 4, -57], lines: [['homama', 'Mishmish. Do not. Mishmish!']] });
    const sledCol = solid(64.4, 67.6, -62.2, -57.8, 3.75);
    const sledTop = () => (W.ride >= 3 ? 1.2 : 3.75) + W.sy;
    const onSled = (a) => Math.abs(a.pos.x - W.sx) < 1.9 && Math.abs(a.pos.z - W.sz) < 2.5 && a.y > sledTop() - 0.7 && a.y < sledTop() + 2.5;
    const rapids = RAPIDS.map((z, i) =>
      L.piece('frost', {
        name: 'rapid',
        quick: true,
        at: [66, 3.3, z],
        range: 8,
        want: () => W.ride === 2 && W.sz - z < 9 && W.sz - z > 0,
        look(p) {
          const r = gal.rapids[i];
          r.m.geometry = p.state.o ? r.rampGeo : r.foamGeo;
          r.m.material = p.state.o ? r.rampMat : r.foamMat;
        },
      }),
    );
    const nextLadle = () => {
      for (let i = 0; i < LADLES.length; i++) if (!(W.lad & (1 << i))) return i;
      return -1;
    };
    const vents = L.piece('machine', {
      name: 'Splashback vents',
      at: [66, 3.75, -58.8],
      r: 0.95,
      cycle: 4,
      cool: 0.3,
      track: () => V.set(W.sx, sledTop(), W.sz + 1.2),
      want: () => W.ride === 2 && nextLadle() >= 0 && W.sz - LADLES[nextLadle()] < 9,
      run() {
        const i = nextLadle();
        if (i >= 0 && W.sz - LADLES[i] < 16) {
          W.lad |= 1 << i;
          W.ladT = 4;
        }
      },
    });
    Object.defineProperty(vents, 'to', { get: () => [70, 8, LADLES[Math.max(0, nextLadle())]] });
    L.sign({ at: [60.2, 3.2, -57.2], text: 'Push the cake in together', full: 'Shove the cake in together. Then freeze the foam, ring the vents.' });
    L.checkpoint({ at: [66, 0.6, END - 12.5], name: 'The sink' });
    // ============================================================ 6. the sink at high tide, and the drying rack
    const bey = B.buildBeyond(L);
    const pair = (a) => solo() || a.own; // whose movement this device may take over for a ride
    const far8 = { popped: false, board: 0, fizz: 0 };
    solid(58.5, 74.1, END - 27, END - 23.5, 3.3); // the sink's back rim
    solid(58.5, 74.1, ZE, END - 27, 3.2); // the counter beyond it
    solid(58.5, 74.1, ZE - 1, ZE, undefined);
    round(66, END - 24.6, 1, undefined); // the tap
    solid(67.6, 74.1, -242, -228.6, 5.6); // the drying rack
    round(59.9, -233.5, 1.15, 5.8); // an upturned glass
    const waterY = () => 0.6 + W.tide * 2.5;
    const spongeTop = () => Math.max(1.2, waterY() + 0.42);
    const spongeCol = solid(SX - 1.8, SX + 1.8, SZ - 1.4, SZ + 1.4, 1.2);
    const iceCol = solid(58.5, 74.1, END - 23.5, END - 0.3, -40);
    const onSponge = (a) => Math.abs(a.pos.x - SX) < 1.9 && Math.abs(a.pos.z - SZ) < 1.5 && a.y > spongeTop() - 0.3;
    const SP = [0, 0, SZ]; // where the sponge takes somebody back aboard
    const aboard = (a) => {
      a.pos.set(SX + (a.who === 'roji' ? -0.8 : 0.8), 0, SZ);
      a.y = a.ground = spongeTop();
      a.vy = 3.2;
      a.vel.set(0, 0, 0);
    };
    L.beat({ at: [66, 0.6, END - 12.5], r: 3, lines: [['roji', 'We are in the sink. Of course we are.'], ['homama', 'Then we go out the top. The tap still listens to me.']] });
    L.sign({ at: [69.6, 0.6, END - 19.4], text: 'Plug in. Tap on. Frost.', full: 'Plug in. Tap on, from the sponge. Still water takes the frost.' });
    const plugCol = solid(68.4, 71.2, END - 17.4, END - 14.6, 1.1); // square, so a shoulder pushes it and does not slip round
    const tap = L.piece('machine', {
      name: 'Tap',
      at: [SX + 0.6, 1.2, SZ],
      r: 0.95,
      cycle: 6,
      cool: 1,
      to: [66, 9, END - 20.5],
      track: () => V.set(SX + 0.6, spongeTop(), SZ),
      want: () => W.plug >= 1 && W.tide < 0.05 && !W.tapT && onSponge(host.me),
      run() {
        if (W.plug < 1) return L.say('roji', 'It runs straight out. The plug first.', 2200);
        W.tapT = 15;
        if (solo() && !onSponge(host.mate) && !(host.mate.respawn > 0)) aboard(host.mate);
        once(64, 'homama', 'High tide, by order of the remote.');
      },
    });
    const pond = L.piece('frost', {
      name: 'sink water',
      quick: true,
      at: [64.6, 3.1, SZ - 3.6],
      range: 6.5,
      high: 4,
      hold: 14,
      live: () => W.tide > 0.97 && !tap.running, // running water will not take the frost
      track: () => V.set(64.6, waterY(), SZ - 3.6),
      look(p, k, crackle) {
        bey.water.material = p.state.o ? bey.iceMat : bey.waterMat;
        bey.iceMat.emissiveIntensity = 0.3 + crackle * 0.5;
        if (p.state.o) once(128, 'roji', 'Still water. Now it is a floor.');
      },
    });
    L.checkpoint({ at: [62.5, 3.2, -230.4], name: 'The drying rack' });
    L.beat({ at: [62.5, 3.2, -230.4], r: 2.6, lines: [['homama', 'Plates as big as moons.'], ['roji', 'And I am the one who dries them. I notice things.']] });

    // ============================================================ 7. the rice cooker, the dishwasher, the tray
    // the hot plate: it switches itself off as soon as the milk is hot, unless its thermostat is kept cold;
    // then the steam goes on lifting the pan's lid, all the way up to the rice cooker
    const [LX, LZ] = B.PANLID;
    const lidCol = round(LX, LZ, 1.5, 3.95);
    const lidTop = () => 3.95 + W.boil * 2.9;
    const onPan = (a) => Math.hypot(a.pos.x - LX, a.pos.z - LZ) < 1.6 && a.y > lidTop() - 0.3 && a.y < lidTop() + 1.2;
    const plate = L.piece('machine', {
      name: 'Hot plate',
      at: [LX, 3.95, LZ],
      r: 0.95,
      cycle: 2.6,
      cool: 1,
      to: [64, 3.5, -239],
      track: () => V.set(LX, lidTop(), LZ),
      want: () => onPan(host.me) && W.boil < 0.03,
      run: () => once(2097152, 'homama', 'Milk on. It clicks off the second it is hot.'),
    });
    const stat = L.piece('frost', {
      name: 'thermostat',
      quick: true,
      at: [64, 3.4, -239.1],
      range: 4.5,
      high: 5.5,
      hold: 9,
      live: () => plate.running || W.boil > 0.03,
      want: () => plate.running,
      on(p, frozen) {
        if (frozen) once(4194304, 'roji', 'Not if it thinks it is still cold.');
      },
    });
    round(62.6, -246, 3, 6.8); // the rice cooker
    solid(58.5, 74.1, -266, -252, 9.2); // the dishwasher
    solid(67.5, 73.5, -266, -262, 11); // two cookbooks on it
    const onLid = (a) => Math.hypot(a.pos.x - 62.6, a.pos.z + 246) < 2.9 && a.y > 6.5 && a.y < 7.7;
    // a throw: the level carries them along an arc and sets them down
    const fling = (a, x1, y1, z1, dur, up, delay = 0) => {
      const x0 = a.pos.x;
      const y0 = a.y;
      const z0 = a.pos.z;
      let t = -delay;
      a.ride = (b, dt) => {
        t += dt;
        const k = clamp(t / dur, 0, 1);
        b.pos.x = x0 + (x1 - x0) * k;
        b.pos.z = z0 + (z1 - z0) * k;
        b.y = b.ground = y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * up;
        b.vy = 0;
        b.yaw = Math.atan2(x1 - x0, z1 - z0);
        if (k >= 1) b.ride = null;
      };
    };
    L.beat({ at: [62.6, 3.2, -236.6], r: 2.4, lines: [['roji', 'The rice cooker. I know what that lid does.'], ['homama', 'So do I. Hold my hand.']] });
    L.sign({ at: [66.4, 3.2, -239.4], text: 'Keep the thermostat cold', full: 'Hot plate on, from the pan lid. A cold thermostat never clicks off.' });
    L.sign({ at: [64.7, 6.8, -244.3], text: 'Stand on the lid. Press.', full: 'Stand on the cooker lid. Press.' });
    const cooker = L.piece('machine', {
      name: 'Rice cooker',
      at: [62.6, 6.8, -246],
      r: 1.3,
      cycle: 2.4,
      cool: 1.5,
      to: [62.6, 8.4, -249.6],
      want: () => onLid(host.me),
    });
    L.checkpoint({ at: [62.6, 9.2, -257.4], name: 'The dishwasher roof' });
    L.beat({ at: [62.6, 9.2, -257.4], r: 2.4, lines: [['roji', 'We flew. Rice cookers can do that?'], ['homama', 'Ours can. I read the manual.']] });
    L.sign({ at: [61.2, 9.2, -261.4], text: 'Steam and frost make snow', full: 'Steam and frost make snow. Three puffs make a drift.' });
    const dry = L.piece('machine', {
      name: 'Dishwasher',
      at: [65.6, 9.2, -259.6],
      cycle: 7,
      cool: 1,
      to: [70.5, 9.8, -256.6],
      want: () => W.snowTo < 1 && host.me.y > 8.8 && near(host.me, 67, -259, 8),
      run: () => once(256, 'homama', 'Drying cycle. Mind the steam.'),
    });
    const cloud = L.piece('frost', {
      name: 'steam',
      quick: true,
      at: [70.5, 9.8, -256.6],
      range: 5.5,
      hold: 0.7,
      cool: 0.9,
      live: () => dry.running && W.snowTo < 1,
      on(p, frozen) {
        if (!frozen || !L.owner) return;
        W.snowTo = Math.min(1, W.snowTo + 0.34);
        once(512, 'roji', 'It is snowing in the kitchen.');
      },
    });
    const drift = stepsZ(69, 72, -258, -262, 9.2, 11, 8);
    const trayP = L.piece('frost', {
      name: 'tray',
      at: [70.5, 11, -265.4],
      range: 4.2,
      hold: 12,
      want: () => W.snow >= 1 && host.me.y > 10.6 && near(host.me, 70.5, -264, 3.6),
      look(p, k, crackle) {
        bey.tray.material = p.state.o ? bey.trayIce : bey.steel;
        bey.trayIce.emissiveIntensity = 0.35 + crackle * 0.6;
      },
    });
    L.sign({ at: [68.4, 11, -262.6], text: 'Frost the tray. Slide together.', full: 'A frosted tray is a slide. Sit down together.' });
    // the slide: down the tray, off its lip, over the bread bin and into the frying pan
    const PAN = [66.3, -281.4];
    const slide = (a, delay = 0) => {
      const x0 = a.pos.x;
      const lx = PAN[0] + (a.who === 'roji' ? -0.7 : 0.7);
      let t = -delay;
      a.ride = (b, dt) => {
        t += dt;
        b.vy = 0;
        b.yaw = Math.PI;
        if (t < 0) return;
        if (t < 2) {
          const k = (t / 2) * (t / 2);
          b.pos.x = x0 + (70.5 - x0) * k;
          b.pos.z = -265.3 - 12.3 * k;
          b.y = b.ground = 11.05 - 3.9 * k;
        } else {
          const k = Math.min(1, (t - 2) / 1.1);
          b.pos.x = 70.5 + (lx - 70.5) * k;
          b.pos.z = -277.6 + (PAN[1] + 277.6) * k;
          b.y = b.ground = 7.15 + (4.2 - 7.15) * k + Math.sin(k * Math.PI) * 1.6;
          if (k >= 1) {
            b.ride = null;
            b.vy = 5; // the egg is springy
          }
        }
      };
    };
    // off the roof anywhere but down the slide, or onto the hot glass: back to the last flag
    round(66.3, -282, 3.1, 3.7); // the frying pan
    round(PAN[0], PAN[1], 1.9, 4.2); // and the fried egg in it
    const inPan = (a) => Math.hypot(a.pos.x - 66.3, a.pos.z + 282) < 3.3;
    L.checkpoint({ at: [PAN[0], 4.2, PAN[1]], name: 'The frying pan' });
    // Ice skates on a hot hob: the splash of water by the pan's lip is frozen into a cube, the two climb on,
    // and with the ring turned up under it the cube glides away over the glass on its own steam
    const skate = A.makeCube(L, cubeLook);
    skate.scale.set(2, 0.66, 2);
    const skateCol = solid(65.1, 67.5, -285.4, -283, -40);
    const onSkate = (a) => Math.abs(a.pos.x - 66.3) < 1.35 && Math.abs(a.pos.z - W.cz) < 1.35 && a.y > 4.3 && a.y < 6.2;
    const cubeP = L.piece('frost', {
      name: 'pan water',
      at: [66.3, 3.7, -284.2],
      range: 3.6,
      hold: 14,
      cool: 3,
      want: () => inPan(host.me) && !W.cgo,
      track: () => V.set(66.3, 3.7, W.cz),
      on(p, frozen) {
        if (frozen) once(8388608, 'roji', 'One ice cube, made to order.');
      },
      look(p, k) {
        skate.visible = k > 0.05;
        skate.material = cubeLook.hard;
        skate.position.set(66.3, 3.7 + 0.4 * Math.min(1, k * 1.5), W.cz);
        skateCol.z = W.cz;
        skateCol.h = p.state.o ? 4.5 : -40;
      },
    });
    const hob = L.piece('machine', {
      name: 'Hob',
      at: [66.3, 4.5, -284.2],
      r: 1.1,
      cycle: 3.4,
      cool: 1,
      to: [61.2, 3.6, -289.4],
      track: () => V.set(66.3, cubeP.frozen ? 4.5 : 3.7, W.cz),
      want: () => cubeP.frozen && !W.cgo && onSkate(host.me),
      run() {
        if (!cubeP.frozen) return L.say('homama', 'Ring on full. The water only hisses.', 2000);
        const n = L.actors.filter(onSkate).length;
        if (!(n === 2 || (solo() && onSkate(host.me)))) return L.say('homama', 'Both on the ice first.', 1800);
        if (!L.owner) return;
        W.cgo = 1;
        cubeP.state.t = Math.max(cubeP.state.t, 5); // it lasts the crossing
        if (solo() && !onSkate(host.mate) && !(host.mate.respawn > 0)) {
          host.mate.pos.set(66.3 + (host.me.pos.x > 66.3 ? -0.6 : 0.6), 0, W.cz);
          host.mate.y = 5;
          host.mate.vy = 0;
        }
        once(2048, 'homama', 'Ring on full. It skates on its own steam!');
      },
    });
    zones.push({ x0: 58.5, x1: 74.1, z0: -278, z1: -266.05, below: 8.6, skip: (a) => !!a.ride || !pair(a) });
    zones.push({ x0: 58.5, x1: 74.1, z0: -292, z1: -278, below: 6.5, skip: (a) => !!a.ride || !pair(a) || inPan(a) || (cubeP.frozen && Math.abs(a.pos.x - 66.3) < 1.5 && Math.abs(a.pos.z - W.cz) < 1.5) });
    L.sign({ at: [PAN[0] + 2.3, 3.7, PAN[1] + 1.5], text: 'Freeze the water. Skate across.', full: 'Ice skates on a hot hob. Freeze the water. Both on. Ring up.' });

    // ============================================================ 8. the oven: buns for stairs, a pane of caramel
    L.checkpoint({ at: [66.5, 3.2, -295.4], name: 'Past the hob' });
    L.beat({ at: [66.5, 3.2, -296.4], r: 2.6, lines: [['homama', 'Your cinnamon buns. Heat makes them rise.'], ['roji', 'And cold makes them stay. We are baking a staircase.']] });
    L.sign({ at: [62.6, 3.2, -298.2], text: 'Spray a bun to set it', full: 'Oven on: the buns rise. Spray one to set it where it is.' });
    solid(58.5, 74.1, -320, -308, 7.4); // the oven
    const LO = [0.55, 1.8, 3];
    const HI = [1.5, 2.6, 9];
    const oven = L.piece('machine', {
      name: 'Oven',
      at: [61.4, 3.2, -300.8],
      cycle: 7.5,
      cool: 0.8,
      to: [65, 5.6, -307.8],
      // the partner lights it when you stand at the tray, and only once the dough has sunk back
      want: () => host.me.y < 6.9 && near(host.me, 63.5, -302.5, 2.8) && bunPs.some((p) => !p.frozen) && bunPs.every((p) => p.frozen || p.state.h < 0.4),
      run: () => once(4096, 'homama', 'Oven on. Rise, little buns.'),
    });
    const bunCols = B.BUNS.map((z, i) => round(B.BUNX[i], z, 1.12, 4.15));
    const bunPs = B.BUNS.map((z, i) => {
      const p = L.piece('frost', {
        name: 'bun',
        quick: true,
        at: [B.BUNX[i], 3.8, z],
        range: 6.5,
        high: 5,
        hold: 26,
        ringY: 1.2,
        live: (q) => q.state.h > 0.5 && host.me.y < 6.9, // dough that has not risen is no step yet
        want: (q) => q.state.h >= LO[i] && q.state.h <= HI[i] && (i === 0 || bunPs[i - 1].frozen),
        track: (L2, dt, q) => V.set(B.BUNX[i], 3.5 + q.state.h, z),
        look(q) {
          const b = bey.buns[i];
          b.col.scale.y = q.state.h;
          b.cap.position.y = 3.5 + q.state.h;
          b.col.material = b.cap.material = q.state.o ? bey.set : bey.dough;
          bunCols[i].h = 3.85 + q.state.h;
        },
      });
      p.state.h = 0.3;
      const reset0 = p.reset;
      p.reset = () => (reset0(), (p.state.h = 0.3));
      p.smooth = { h: 0.6 };
      return p;
    });
    L.checkpoint({ at: [66, 7.4, -310.4], name: 'The oven roof' });
    L.beat({ at: [66, 7.4, -310.6], r: 2.4, lines: [['roji', 'Caramel. A whole window of it.'], ['homama', 'Do not eat the way out.']] });
    L.sign({ at: [69.6, 7.4, -311.6], text: 'Chill the caramel. Ring the timer.', full: 'Cold makes caramel brittle. Then ring the timer.' });
    solid(58.5, 64.05, -316.5, -313.5, undefined); // a bag of flour
    solid(68.35, 74.1, -316.5, -313.5, undefined); // a bag of sugar
    const paneWall = gate({ type: 'box', x: 66.2, z: -315, hw: 2.15, hd: 0.3 });
    const pane = L.piece('frost', {
      name: 'caramel',
      at: [66.2, 7.4, -314.2],
      range: 3.8,
      hold: 10,
      live: () => !W.crack,
      want: () => host.me.y > 7 && near(host.me, 66, -312, 5),
      look(p, k, crackle) {
        bey.pane.material = p.state.o ? bey.brittle : bey.amber;
        bey.brittle.emissiveIntensity = 0.35 + crackle * 0.6;
      },
    });
    L.piece('machine', {
      name: 'Kitchen timer',
      at: [62.6, 7.4, -311.2],
      cycle: 1.4,
      cool: 0.8,
      to: [59.9, 8.4, -311.6],
      want: () => !W.crack && pane.frozen,
      end() {
        if (W.crack || !L.owner) return;
        if (pane.frozen) {
          W.crack = 1;
          L.burst(V.set(66.2, 9, -315), ['#fbfdff', '#e59a3a', '#ffd98a'], 30);
          once(8192, 'homama', 'Ding. Dinner is served.');
        } else L.say('roji', 'It only hums. Cold first, then the bell.', 2200);
      },
    });

    // ============================================================ 9. the balloon to the last shelf
    solid(58.5, 74.1, ZE, -366, 7.4); // the chest of spice drawers
    zones.push({ x0: 58.5, x1: 74.1, z0: -366, z1: -320.05, below: 6.6, skip: (a) => !pair(a) });
    L.beat({ at: [66.2, 7.4, -316.6], r: 1.5, lines: [['roji', 'The balloon from your birthday. Still up.'], ['homama', 'Heat makes it swell, cold makes it shrink. I lift, you land.']] });
    L.sign({ at: [70.4, 7.4, -317.8], text: 'Both in. Hot lifts, cold lowers.', full: 'Both in the paper case. Hot air lifts it. Cold lets it down.' });
    const balCol = solid(64.5, 67.5, -319.6, -317, 7.6);
    const caseTop = () => 7.6 + W.by;
    const inCase = (a) => Math.abs(a.pos.x - 66) < 1.45 && Math.abs(a.pos.z - W.bz) < 1.25 && a.y > caseTop() - 0.3 && a.y < caseTop() + 1.6;
    // the gate ahead of the case, or null when the way is clear to the shelf
    const gateAhead = () => {
      for (const g of GATES) if (W.bz - 1.6 > g[0] + 0.4) return g;
      return null;
    };
    const vent = L.piece('machine', {
      name: 'Oven vent',
      at: [66, 7.6, -318.3],
      r: 1.6, // the whole case: he can press from wherever he stands in it
      cycle: 2.2,
      cool: 0.4,
      to: [66, 8, -320],
      track: () => V.set(66, caseTop(), W.bz),
      want() {
        const g = gateAhead();
        return W.bal === 1 && !!g && g[1] > 0 && W.by < g[2] + 0.2 && W.bz - 1.6 - g[0] < 6.5;
      },
      run: () => (W.hot = 2.2),
    });
    const chill = L.piece('frost', {
      name: 'balloon',
      quick: true,
      at: [66, 7.6, -318.3],
      range: 3,
      high: 6,
      hold: 1.3,
      cool: 0.5,
      ringY: 5.9,
      live: () => W.bal === 1,
      // the air round whoever holds the spray, so it works whichever way she faces in the case
      track() {
        const a = W.bal === 1 && L.actors.find((q) => q.tool && q.tool.id === 'spray');
        return a ? V.set(a.pos.x, caseTop(), a.pos.z) : V.set(66, caseTop(), W.bz);
      },
      want() {
        const g = gateAhead();
        return !!g && g[1] < 0 && W.by > g[2] - 0.05 && W.bz - 1.6 - g[0] < 6.5;
      },
    });
    L.checkpoint({ at: [66, 7.4, -371.2], name: 'The last shelf' });
    L.beat({ at: [66, 7.4, -371.2], r: 2.2, lines: [['roji', 'Look. The study. Your desk lamp is still on.'], ['homama', 'Then we turn it off together.']] });
    L.exit({ at: [66, 7.4, ZE + 3.6], r: 2.2, needsBoth: true });

    // the name tags by the food, the way a tidy fridge has them
    A.labels(L, [
      ['Spanish latte', -4.6, 0.55, -10.4, 1.1],
      ['Spanish latte', 61.6, 3.7, -49.4, 0.9],
      ['German cake', 15.4, 3.7, -49.3, 1.2],
      ['Candy', 21.4, 3.65, -47.6, 1],
      ['Cookies', 24.2, 3.7, -51.4, 1.1],
      ['Pecan cake', 30.9, 8.95, -46.7, 1.2],
      ['Mansaf', 44.8, 3.95, -46.3, 1.2],
      ['Shawarma', 41.2, 3.75, -50.6, 1],
      ['Burger', 51.8, 3.7, -49.8, 1.1],
    ]);

    // ============================================================ every frame
    const keeps = [
      [kHeart, 'heart', 'roji', 'A foil heart. Somebody folded this on purpose.'],
      [kNote, 'note', 'homama', 'My note. The cookies are still all yours.'],
      [kBeans, 'beans', 'roji', 'Two coffee beans, side by side. Like us.'],
    ];
    let far = 0;
    let wasFrozen = false;
    let crumbHit = -1;
    let need = 0;
    let lastBest = null;
    let lag = 0;
    let wait = 0;
    let helpT = 0;
    let board = 0;
    let stall = 0;
    L.every((L2, dt, t) => {
      const lead = host.me;
      const mate = host.mate;
      const own = L2.owner;

      // ---- the raft: one leg per pulse of the fan, carrying whoever stands on its frozen deck
      if (own) {
        if (W.raftWait > 0) {
          W.raftWait = Math.max(0, W.raftWait - dt);
          // alone, the partner hops aboard as it leaves rather than being left on the bank
          if (W.raftWait === 0 && solo() && onRaft(lead) && !onRaft(mate) && !(mate.respawn > 0)) {
            mate.pos.set(lead.pos.x > 0 ? -0.9 : 0.9, 0, raftCol.z + 0.6);
            mate.y = 0.9;
            mate.vy = 0;
          }
        } else if (W.raft !== W.raftGo) W.raft += clamp(W.raftGo - W.raft, -dt / 5.5, dt / 5.5);
      }
      // alone: when the deck thaws at the cookie, a partner still standing on it steps over to you
      if (wasFrozen && !deck.frozen && solo() && onRaft(mate) && !onRaft(lead) && !(mate.respawn > 0)) {
        mate.pos.set(5.2, 0, -22.2); // onto the cookie
        mate.y = mate.ground = 0.25;
        mate.vy = 0;
      }
      wasFrozen = deck.frozen;
      // ... and waits on the cookie with you until the deck is frozen again, instead of wading after you
      if (solo() && !deck.frozen && Math.abs(W.raft - 0.5) < 0.02 && Math.hypot(lead.pos.x - 4.4, lead.pos.z + 23) < 2.6) {
        const mx = mate.pos.x - 4.4;
        const mz = mate.pos.z + 23;
        const md = Math.hypot(mx, mz);
        if (md > 2 && md < 3.4 && !(mate.respawn > 0)) mate.pos.set(4.4 + (mx / md) * 2, 0, -23 + (mz / md) * 2);
      }
      const rz = raftZ();
      const dz = rz - raftCol.z;
      raftCol.z = rz;
      raftCol.h = deck.frozen ? 0.25 : -40;
      if (dz) for (const a of L2.actors) if (deck.frozen && a.y < 0.7 && Math.abs(a.pos.x) < 2 && Math.abs(a.pos.z - (rz - dz)) < 2) a.pos.z += dz;
      kit.fan.rotation.z += dt * (fanA.running || W.raft !== W.raftGo ? 14 : 0.6);
      // the note's corner, and the keepsake under it
      if (W.peel > 0 && W.peel < 1 && own) W.peel = Math.min(1, W.peel + dt * 1.5);
      floor.note.rotation.y = -0.75 * W.peel;
      kNote.at[1] = W.peel >= 1 ? 0.6 : -30;

      // ---- ice cubes slide down the channel and melt at its foot, or on a welded cube
      if (own) {
        for (const c of cubes) {
          const s = c.p.state;
          if (s.m !== 1) continue;
          s.x -= dt * 1.15;
          const hit = cubes.some((q) => q.p.state.o && q.p.state.x < s.x + 0.2 && s.x - q.p.state.x < 1.25);
          if (s.x < -1 || hit) {
            s.m = 0;
            L2.burst(V.set(s.x, chY(s.x) + 0.5, -43.25), ['#dff4fb', '#ffffff'], 10);
          }
        }
      }

      // ---- the grinder drawer springs open now and then; a frozen drip holds it
      if (own) {
        const open = cond.frozen && cond.state.t > 2.6 ? 1 : (t % 7) < 2.2 ? 1 : 0;
        W.drawer = clamp(W.drawer + (open ? dt * 3 : -dt * 3), 0, 1);
      }
      kit.drawer.position.z = -47.9 + W.drawer * 1.9;
      kBeans.at[1] = W.drawer > 0.8 ? 3.8 : -30;

      // ---- the jar lid: hops with the mixer, stays up as a ramp once the honey props it
      const hop = lidUp() ? 0.14 : mixer.running ? Math.sin(t * 40) * 0.01 : 0;
      fr.lid.rotation.z += ((W.prop ? 0.515 : hop) - fr.lid.rotation.z) * Math.min(1, dt * 10);
      setSteps(lidRamp, !!W.prop);
      // whoever is standing on the lid goes up with it
      if (W.prop) for (const a of L2.actors) for (const c of lidRamp) if (Math.abs(a.pos.x - c.x) <= c.hw && Math.abs(a.pos.z - c.z) <= c.hd && a.y > 5.5 && a.y < c.h - 0.2) a.y = a.ground = c.h;
      fr.honey.scale.set(1, W.prop ? 2.6 : 1, 1);
      fr.honey.position.y = W.prop ? 7.0 : 6.2;

      // ---- the bread slice: thrown by the toaster, it stays as the ramp to the wrap
      fr.bread.visible = toaster.running || W.bread > 0;
      if (toaster.running) {
        const k = toaster.phase();
        fr.bread.position.set(9.9 + (37.85 - 9.9) * k, 5.5 + (4.6 - 5.5) * k + Math.sin(k * Math.PI) * 7, -55.4 + 1.4 * k);
        fr.bread.rotation.set(0, 0, k * 6.28 * 2 + 0.565);
      } else if (W.bread) {
        fr.bread.position.set(37.85, 4.62, -54);
        fr.bread.rotation.set(0, 0, 0.565);
      }
      setSteps(breadRamp, !!W.bread);
      // whoever stood where the slice landed is carried up on it, not shoved aside
      if (W.bread) for (const a of L2.actors) for (const c of breadRamp) if (Math.abs(a.pos.x - c.x) <= c.hw && Math.abs(a.pos.z - c.z) <= c.hd && a.y > 3 && a.y < c.h - 0.2) a.y = a.ground = c.h;

      // ---- the flap: a cube from the chute wedges it only while the hinge is frozen stiff
      if (own && W.wedge > 0 && W.wedge < 1) {
        W.wedge = Math.min(1, W.wedge + dt * 1.4);
        if (W.wedge >= 1) {
          if (hinge.frozen) W.flap = 1;
          else {
            W.wedge = 0;
            L2.burst(V.set(57.3, 3.8, -54), ['#dff4fb', '#ffffff'], 16);
            L2.say('roji', 'The hinge has to be stiff first.', 2000);
          }
        }
      }
      flapWall(!W.flap);
      fr.flap.rotation.z += ((W.flap ? 1.25 : 0) - fr.flap.rotation.z) * Math.min(1, dt * 6);
      fr.flap.material.opacity = 1 - 0.56 * fr.flap.rotation.z;
      wedge.visible = W.wedge > 0;
      wedge.material = cubeLook.hard;
      wedge.position.set(57.4 + (W.flap ? 0.8 : 0), 9.4 - (9.4 - 3.75) * Math.min(1, W.wedge * 1.2), -54);

      // ---- the river ride
      // 0 the cup stands, 1 it has been knocked over, 2 riding, 3 over the edge and spinning, 4 at the plug
      if (own) {
        if (W.ride === 0 && (near(lead, 62, -53, 5) || near(mate, 62, -53, 5))) W.tip = Math.min(1, W.tip + dt * 0.8);
        if (W.ride === 0 && W.tip >= 1) W.ride = 1;
        if (W.ride === 1 && W.sx < 66) {
          // the two shove the slice into the river: it only moves with both shoulders behind it
          const leans = (a) => a.pos.x < W.sx - 1.5 && a.pos.x > W.sx - 3.4 && Math.abs(a.pos.z + 60) < 2.5 && a.y < 3.6 && Math.sin(a.yaw) > 0.5;
          const n = L2.actors.filter(leans).length;
          if (n === 2 || (solo() && leans(lead) && near(mate, lead.pos.x, lead.pos.z, 5))) W.sx = Math.min(66, W.sx + dt * 0.8);
        } else if (W.ride === 1) {
          const n = L2.actors.filter(onSled).length;
          board = n === 2 || (solo() && onSled(lead)) ? board + dt : 0;
          if (board > 0.9) {
            if (!onSled(mate)) {
              mate.pos.set(66 + (lead.pos.x > 66 ? -0.8 : 0.8), 0, W.sz + 0.8);
              mate.vy = 0;
              mate.y = sledTop() + 0.6;
            }
            W.ride = 2;
            once(8, 'roji', 'Hold on to me and lean left.');
          }
        }
        if (W.ride === 2) {
          let speed = 2.1;
          const front = W.sz - 2.3;
          if (W.air > 0) {
            W.air = Math.max(0, W.air - dt);
            W.sy = Math.sin((1 - W.air / 1.3) * Math.PI) * 1.7;
            speed = 5.2;
          } else {
            W.sy = 0;
            for (let i = 0; i < RAPIDS.length; i++) {
              const z = RAPIDS[i];
              if (front < z - 1 || front > z + 1.4) continue;
              if (rapids[i].frozen) W.air = 1.3;
              else speed = 0;
            }
            for (let i = 0; i < LADLES.length; i++) if (!(W.lad & (1 << i)) && front < LADLES[i] + 2.2 && front > LADLES[i] - 2) speed = 0;
          }
          if (front < RAPIDS[0] + 12) once(16, 'homama', 'Leaning. Ramp, please, any time now.');
          if (W.sz < LADLES[LADLES.length - 1] - 6) once(32, 'roji', 'We are the smallest sledders in the world.');
          stall = speed ? 0 : stall + dt;
          W.sz -= speed * dt;
          if (W.sz < END + 2.4) W.ride = 3;
        } else if (W.ride === 3) {
          W.spin += dt;
          W.sz = Math.max(END - 9.5, W.sz - dt * (W.spin < 1 ? 5 : 2.2));
          W.sy = W.spin < 0.9 ? Math.sin(Math.min(1, W.spin / 0.9) * Math.PI) * 0.8 + (1 - Math.min(1, W.spin / 0.9)) * 2.55 : 0;
          if (W.spin > 4.4) W.ride = 4;
        }
        if (W.ladT > 0) W.ladT = Math.max(0, W.ladT - dt);
      }
      gal.cup.rotation.z += ((Math.PI / 2 - 0.12) * Math.min(1, W.tip * 1.6) - gal.cup.rotation.z) * Math.min(1, dt * 5);
      if (lead.pos.x > 50 && lead.pos.z > -90) gal.cat.update(dt, t, { sit: 1, happy: W.tip > 0 && W.tip < 1 ? 1 : 0 });
      const top = sledTop();
      const sdz = W.sz - sledCol.z;
      sledCol.x = W.sx;
      sledCol.z = W.sz;
      sledCol.h = top;
      gal.sled.position.set(W.sx, top - 0.61, W.sz);
      gal.sled.rotation.y = W.ride === 3 ? Math.min(W.spin, 4.4) * 2.86 : 0;
      gal.sled.rotation.x = W.air > 0 ? Math.cos((1 - W.air / 1.3) * Math.PI) * -0.3 : 0;
      const nl = nextLadle();
      for (let i = 0; i < gal.ladles.length; i++) {
        const l = gal.ladles[i];
        const clear = W.lad & (1 << i);
        const live = clear && nl !== i && (W.ladT > 0 || W.sz < LADLES[i] + 3) && W.sz > LADLES[i] - 6;
        l.rotation.x += ((live ? 1.35 : Math.sin(t * 1.3 + i) * 0.06) - l.rotation.x) * Math.min(1, dt * 5);
      }
      // a crumb drops on the sled now and then: it only bumps whoever it lands on
      if (W.ride === 2) {
        const k = (t % 6.5) / 1.4;
        gal.crumb.visible = k < 1;
        if (k < 1) {
          const cx = 66 + Math.sin(Math.floor(t / 6.5) * 2.4) * 1.1;
          const cz = W.sz + Math.cos(Math.floor(t / 6.5) * 1.7) * 1.4;
          gal.crumb.position.set(cx, top + 0.25 + (1 - k) * (1 - k) * 9, cz);
          gal.crumb.rotation.x = t * 5;
          if (k > 0.93 && crumbHit !== Math.floor(t / 6.5)) {
            crumbHit = Math.floor(t / 6.5);
            L2.burst(V.set(cx, top + 0.3, cz), ['#d9a567', '#f3e3cc'], 10);
            for (const a of L2.actors) if (Math.hypot(a.pos.x - cx, a.pos.z - cz) < 0.8 && a.y < top + 0.3) a.vy = 4.5;
          }
        }
      } else gal.crumb.visible = false;
      if (W.ride === 2 || W.ride === 3) {
        for (const a of L2.actors) {
          if (a.respawn > 0) continue;
          // overboard puts you back on the sled: nobody leaves it until it stops
          a.pos.z = clamp(a.pos.z + sdz, W.sz - 1.9, W.sz + 1.9);
          a.pos.x = clamp(a.pos.x, 66 - 1.35, 66 + 1.35);
          if (a.y < top) {
            a.y = a.ground = top;
            if (a.vy < 0) a.vy = 0;
          }
        }
      }

      // ---- the sink: the plug shoved home, the tide, the sponge that floats, the water frozen into a floor
      if (own) {
        if (W.plug < 1) {
          const x = 69.8 - 3.8 * W.plug;
          const leans = (a) => a.pos.x > x + 1.2 && a.pos.x < x + 3.4 && Math.abs(a.pos.z - (END - 16)) < 2.3 && a.y < 1.2 && Math.sin(a.yaw) < -0.5;
          const n = L2.actors.filter(leans).length;
          if (n === 2 || (solo() && leans(lead) && near(mate, lead.pos.x, lead.pos.z, 6))) W.plug = Math.min(1, W.plug + dt / 4.6);
          if (W.plug >= 1) once(16384, 'roji', 'Plug in. Now the water has to stay.');
        }
        if (W.tapT > 0 && !pond.frozen) W.tapT = Math.max(0, W.tapT - dt);
        W.tide = clamp(W.tide + (W.tapT > 0 || pond.frozen ? dt / 5 : -dt / 6), 0, 1);
      }
      const px = 69.8 - 3.8 * W.plug;
      plugCol.x = px;
      plugCol.h = W.plug >= 1 ? 0.72 : 1.1;
      bey.plug.position.set(px, W.plug >= 1 ? 0.5 : 0.86, END - 16);
      const wy = waterY();
      const st = spongeTop();
      const rise = st - spongeCol.h;
      spongeCol.h = st;
      bey.sponge.position.set(SX, st - 0.46, SZ);
      bey.sponge.rotation.z = W.tide > 0.02 && !pond.frozen ? Math.sin(t * 1.6) * 0.03 : 0;
      bey.water.visible = W.tide > 0.01;
      bey.water.position.y = wy + (pond.frozen ? 0.05 : 0);
      bey.stream.visible = tap.running;
      bey.stream.scale.y = 9.1 - wy;
      iceCol.h = pond.frozen ? wy + 0.06 : -40;
      for (const a of L2.actors) {
        if (a.respawn > 0 || a.ride) continue;
        // whoever stands on the sponge goes up with it
        if (rise > 0 && Math.abs(a.pos.x - SX) < 1.9 && Math.abs(a.pos.z - SZ) < 1.5 && a.y < st && a.y > st - 0.8) a.y = a.ground = st;
        // the sponge is the lifeboat: nobody is left under the water
        if (pair(a) && !(a.respawn > 0) && W.tide > 0.02 && !pond.frozen && a.y < wy - 0.75 && a.pos.z < END - 0.3 && a.pos.z > END - 23.5 && a.pos.x > 58.5 && a.pos.x < 74.1) {
          // a splash where they went under, the view eases to the sponge, a hop onto it (the engine's moment)
          a.backHow = 'water';
          a.backTop = wy;
          SP[0] = SX + (a.who === 'roji' ? -0.8 : 0.8);
          SP[1] = spongeTop() + 0.05;
          host.sendBack(a, SP);
          once(32768, a.who === 'roji' ? 'homama' : 'roji', 'Back on the sponge. It floats, we do not.');
        }
      }

      // ---- the hot plate: the steam lifts the pan's lid while the plate is on, or thinks it should be
      if (own) {
        const on = stat.frozen && W.boil > 0.02;
        W.boil = clamp(W.boil + (on ? dt / 6.5 : plate.running && W.boil < 0.1 ? dt / 12 : plate.running ? 0 : -dt / 3.5), 0, 1);
      }
      const lt = lidTop();
      const lrise = lt - lidCol.h;
      lidCol.h = lt;
      bey.panLid.position.y = lt - 0.07 + (plate.running && !stat.frozen ? Math.sin(t * 30) * 0.03 : 0);
      bey.puff.visible = W.boil > 0.02;
      bey.puff.scale.set(1, Math.max(0.1, lt - 3.9), 1);
      if (lrise > 0) for (const a of L2.actors) if (!(a.respawn > 0) && !a.ride && Math.hypot(a.pos.x - LX, a.pos.z - LZ) < 1.6 && a.y < lt && a.y > lt - 0.8) a.y = a.ground = lt;

      // ---- the rice cooker's lid hums, then springs, and throws whoever stands on it onto the dishwasher
      const pk = cooker.running ? cooker.phase() : 0;
      if (pk > 0.42 && !far8.popped) {
        far8.popped = true;
        for (const a of L2.actors) {
          if (a.respawn > 0 || a.ride || !pair(a)) continue;
          const along = solo() && a === mate && onLid(lead) && near(mate, 62.6, -246, 16); // alone, the partner is taken by the hand
          if (onLid(a) || along) fling(a, 62.6 + (a.who === 'roji' ? -0.8 : 0.8), 9.2, -256.6, 1.35, 3.2, onLid(a) ? 0 : 0.25);
        }
        once(65536, 'roji', 'Up we go!');
      }
      if (!cooker.running) far8.popped = false;
      bey.lid.rotation.x += ((pk > 0.42 ? -1.15 : cooker.running ? Math.sin(t * 38) * 0.015 : 0) - bey.lid.rotation.x) * Math.min(1, dt * 14);

      // ---- steam frozen into snow, three puffs to a drift; a frosted tray is a slide
      if (own && W.snow < W.snowTo) W.snow = Math.min(W.snowTo, W.snow + dt / 1.2);
      const drifted = W.snow > 0.99;
      setSteps(drift, drifted);
      if (drifted) for (const a of L2.actors) for (const c of drift) if (Math.abs(a.pos.x - c.x) <= c.hw && Math.abs(a.pos.z - c.z) <= c.hd && a.y > 9 && a.y < c.h - 0.2) a.y = a.ground = c.h;
      bey.snow.visible = W.snow > 0.01;
      bey.snow.scale.setScalar(Math.max(0.05, W.snow));
      bey.steam.visible = dry.running && W.snowTo < 1;
      if (bey.steam.visible) bey.steam.scale.set(1, 0.8 + Math.sin(t * 5) * 0.25, 1);
      if (trayP.frozen) {
        for (const a of L2.actors) {
          if (a.respawn > 0 || a.ride || !pair(a)) continue;
          if (a.y < 10.7 || Math.abs(a.pos.x - 70.5) > 1.9 || a.pos.z > -265.15 || a.pos.z < -267.6) continue;
          slide(a);
          if (solo() && a === lead && !mate.ride && !(mate.respawn > 0)) {
            mate.pos.set(70.5, 0, -265.2);
            mate.y = 11.05;
            slide(mate, 0.45);
          }
          once(131072, 'homama', 'Best sledge ever!');
        }
      }
      // the ice cube's glide over the hob: it goes when the ring is turned up, and melts where it stops
      if (own) {
        if (W.cgo === 1) {
          W.cz = Math.max(-293.6, W.cz - dt * 3);
          if (W.cz <= -293.6) {
            W.cgo = 2;
            cubeP.thaw(L2);
          }
        } else if (!cubeP.frozen && (W.cgo || W.cz !== -284.2)) {
          W.cgo = 0;
          W.cz = -284.2;
        }
      }
      if (W.cgo === 1) {
        far8.fizz -= dt;
        if (far8.fizz < 0) {
          far8.fizz = 0.12;
          L2.burst(V.set(66.3, 3.5, W.cz + 1), ['#ffffff', '#dff4fb'], 5);
        }
        for (const a of L2.actors) {
          if (a.respawn > 0) continue;
          // nobody steps off the cube while it glides
          a.pos.z = clamp(a.pos.z, W.cz - 0.8, W.cz + 0.8);
          a.pos.x = clamp(a.pos.x, 66.3 - 0.8, 66.3 + 0.8);
          if (a.y < 4.5) {
            a.y = a.ground = 4.5;
            if (a.vy < 0) a.vy = 0;
          }
        }
      }

      // ---- the buns rise while the oven is on, sink when it is off, and will not rise under anybody's weight
      if (own) {
        for (let i = 0; i < bunPs.length; i++) {
          const q = bunPs[i];
          if (q.frozen) continue;
          const c = bunCols[i];
          const ridden = L2.actors.some((a) => Math.hypot(a.pos.x - c.x, a.pos.z - c.z) < 1.3 && a.y > c.h - 0.3 && a.y < c.h + 0.5);
          q.state.h = clamp(q.state.h + (ridden ? -1.5 : oven.running ? 0.555 : -0.8) * dt, 0.3, 3.35);
        }
      }
      bey.lamp.material.emissiveIntensity = oven.running ? 0.9 + Math.sin(t * 9) * 0.1 : 0;
      paneWall(!W.crack);
      bey.pane.visible = !W.crack;

      // ---- the balloon: both aboard and it leaves; hot air lifts it, cold air lets it down, a gate holds it
      if (own) {
        if (W.bal === 0) {
          const n = L2.actors.filter(inCase).length;
          far8.board = n === 2 || (solo() && inCase(lead)) ? far8.board + dt : 0;
          if (far8.board > 0.9 && W.crack) {
            if (!inCase(mate) && !(mate.respawn > 0)) {
              mate.pos.set(66 + (lead.pos.x > 66 ? -0.8 : 0.8), 0, W.bz + 0.2);
              mate.y = caseTop() + 0.5;
              mate.vy = 0;
            }
            W.bal = 1;
            once(262144, 'homama', 'Cast off. Mind your head, doctor.');
          }
        } else if (W.bal === 1) {
          if (W.hot > 0) W.hot = Math.max(0, W.hot - dt);
          W.by = clamp(W.by + (chill.frozen ? -2 : W.hot > 0 ? 1.7 : -0.3) * dt, 0, 5);
          const g = gateAhead();
          const gap = g ? W.bz - 1.6 - g[0] : 9;
          const held = g && gap < 2.2 && (g[1] > 0 ? W.by < g[2] : W.by > g[2]);
          if (held && g[1] < 0 && g !== GATES[GATES.length - 1]) once(524288, 'homama', 'Duck! Lower, lower.');
          if (!held) W.bz -= 1.15 * dt;
          if (W.bz < -368.6) {
            W.bal = 2;
            once(1048576, 'roji', 'Smoothest landing in the whole kitchen.');
          }
        } else W.by = Math.max(0, W.by - dt * 1.2);
      }
      const ctop = caseTop();
      const bdz = W.bz - balCol.z;
      balCol.z = W.bz;
      balCol.h = ctop;
      bey.basket.position.set(66, ctop - 0.2 + (W.bal === 1 ? Math.sin(t * 1.4) * 0.04 : 0), W.bz);
      const swell = 0.86 + W.by * 0.03 + (W.bal === 1 && W.hot > 0 ? 0.14 : chill.frozen ? -0.16 : 0);
      bey.balloon.scale.setScalar(bey.balloon.scale.x + (swell - bey.balloon.scale.x) * Math.min(1, dt * 6));
      bey.balloon.position.set(66, ctop + 4.1, W.bz);
      if (W.bal === 1) {
        for (const a of L2.actors) {
          if (a.respawn > 0) continue;
          // nobody leaves the case until it lands
          a.pos.z = clamp(a.pos.z + bdz, W.bz - 0.95, W.bz + 0.95);
          a.pos.x = clamp(a.pos.x, 66 - 1.15, 66 + 1.15);
          if (a.y < ctop) {
            a.y = a.ground = ctop;
            if (a.vy < 0) a.vy = 0;
          }
        }
      }

      // ---- falls and wades: back to the last flag, no harm done
      for (const a of L2.actors) {
        if (a.respawn > 0) continue;
        for (const z of zones) {
          if (a.pos.x < z.x0 || a.pos.x > z.x1 || a.pos.z < z.z0 || a.pos.z > z.z1 || a.y >= z.below || (z.skip && z.skip(a))) continue;
          if (z.wet) a.backHow = 'water'; // the latte, the cream: a splash; the rest is a drop or a pop
          L2.sendBack(a);
        }
      }

      // ---- keepsakes say a line and are saved under their own names
      for (const k of keeps) {
        if (!k[0].got || k.told) continue;
        k.told = true;
        if (t > 2) L2.say(k[2], k[3], 2600);
        try {
          L2.ctx.save?.(`sbs.keep.kitchen.${k[1]}`, 1);
        } catch (e) {
          /* the record of drops still has it */
        }
      }

      // ---- playing alone: the partner does their half, and is never left behind
      if (!solo() || mate.respawn > 0 || lead.respawn > 0) return;
      const fol = host.follower;
      if (fol && fol.job && fol.job.kind === 'tool' && fol.job.p.assist === false) fol.job = null; // that job is done
      // 1. left behind (a gate shut, a platform gone): a few seconds later the partner pops in beside you
      const apart = Math.hypot(lead.pos.x - mate.pos.x, lead.pos.z - mate.pos.z);
      far = apart > 13 || Math.abs(lead.y - mate.y) > 2.6 ? far + dt : 0;
      lag = (apart > 4.5 || Math.abs(lead.y - mate.y) > 1.4) && !(fol && fol.job) ? lag + dt : 0; // not far, but not getting there
      const still = lead.y <= lead.ground + 0.03;
      if ((far > 5 || lag > 7) && still && !lead.ride && !mate.ride && W.bal !== 1 && W.cgo !== 1 && W.ride !== 2 && W.ride !== 3 && !(onRaft(lead) && W.raft !== W.raftGo)) {
        far = lag = 0;
        const s = ph.support(lead.pos.x + 0.6, lead.pos.z, 0.2, lead.y + 0.2) > lead.y - 0.3 ? 0.6 : ph.support(lead.pos.x - 0.6, lead.pos.z, 0.2, lead.y + 0.2) > lead.y - 0.3 ? -0.6 : 0;
        mate.pos.set(lead.pos.x + s, 0, lead.pos.z + (s ? 0 : 0.5));
        mate.y = mate.ground = lead.y;
        mate.vy = 0;
        mate.vel.set(0, 0, 0);
        L2.burst(V.set(mate.pos.x, mate.y + 0.6, mate.pos.z), ['#ffd7e8', '#ffffff'], 16);
        L2.say(mate.who, mate.who === 'roji' ? 'Right behind you.' : 'Wait for me!', 1500);
      }
      // 2. you are waiting by something only their tool can do: they do it from where they stand
      wait = lead.speed < 0.6 ? wait + dt : 0;
      helpT -= dt;
      const riding = W.ride === 2 || W.bal === 1 || W.cgo === 1;
      if (helpT > 0) return;
      let best = null;
      let bd = 11;
      for (const p of L2.pieces) {
        if (!p.tool || !mate.tool || !mate.tool.kinds.includes(p.kind) || p.assist === false) continue;
        const d = Math.hypot(p.pos.x - mate.pos.x, p.pos.z - mate.pos.z);
        if (d < bd && Math.abs(p.pos.y - mate.y) < 4.5) {
          bd = d;
          best = p;
        }
      }
      // the follower walks over and does it when it can; this is for when it cannot get there
      need = best && best === lastBest && (host.called || wait > 1.6 || riding) ? need + dt : 0;
      lastBest = best;
      if (!best || need < (best.quick ? 0.05 : riding ? 0.5 : 4)) return;
      need = 0;
      mate.yaw = Math.atan2(best.pos.x - mate.pos.x, best.pos.z - mate.pos.z);
      const did = best.kind === 'frost' ? best.freeze(L2, mate) : best.pulse(L2, mate);
      if (did) {
        helpT = 0.8;
        mate.kid.emote?.('cheer');
      }
    });
  },
};
