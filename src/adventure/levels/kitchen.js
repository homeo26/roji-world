// Chapter 2 of Side by Side: The Kitchen and the Fridge.
//
// The cat flap let them in at floor level. From there: the tile floor and a latte spill crossed on a
// crumb raft, ice cubes welded into stairs up the counter, the stove's hot ring and the microwave's
// turntable up to the spice shelf, into the fridge over the German cake, the cookie jar's lid propped
// with honey as the way up the pecan cake, the shawarma bridge over the mansaf's broth, the door flap,
// and the latte river ridden on a slice of pecan cake down to the sink plug.
//
// Roji's cold spray makes things stay (frost pieces), Homama's remote makes machines run one cycle
// (machine pieces); both live in ../art/kitchen-tools.js. Everything that changes is a number in a
// piece's state or in the `world` piece below, and what is shown is worked out from those numbers every
// frame, so the other device in a room sees the same kitchen.

import * as THREE from 'three';
import '../art/kitchen-tools.js';
import { KINDS } from '../pieces.js';
import * as A from '../art/kitchen-art.js';

const V = new THREE.Vector3();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const chY = (x) => (2.6 * (x + 1)) / 10.5; // the ice channel's floor height along x
const SLOTS = [0.4, 3.3, 6.2]; // where three welded cubes make a staircase
const { END, RAPIDS, LADLES } = A;

// The chapter's own numbers, as one piece, so the host sends them with the rest
KINDS.kworld = (L) => {
  const state = { raft: 1, raftGo: 1, raftFrom: 1, raftWait: 0, peel: 0, prop: 0, bread: 0, flap: 0, wedge: 0, drawer: 0, tip: 0, ride: 0, sx: 61.8, sz: -60, sy: 0, air: 0, spin: 0, lad: 0, ladT: 0, said: 0 };
  const zero = { ...state };
  // smooth: the other device eases these numbers between the owner's sends, so the sled glides instead of stepping
  return { id: 'kworld', kind: 'kworld', pos: new THREE.Vector3(0, -50, 0), state, smooth: { sz: 2, sy: 1.5, sx: 1, raft: 0.5 }, reset: () => Object.assign(state, zero), update() {} };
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
    const spill = { x0: -14.6, x1: 11.6, z0: -30.8, z1: -15.2, below: 0.12 };
    zones.push(spill);
    L.checkpoint({ at: [0, 0, 2.2], name: 'The cat flap' });
    L.beat({ at: [0, 0, 0.5], r: 3.6, cam: [26, 4.2, -51.5], lines: [['roji', 'Our fridge has weather now. Actual weather.'], ['homama', "Cold cave, warm company. Let's go."]] });
    L.beat({ at: [0, 0, -11.5], r: 3.2, lines: [['roji', 'Spray on three. One, two, hold still.']] });
    L.sign({ at: [-3.2, 0, -12.6], text: 'Spray the crumb. Ring the fan. Change over at the cookie.' });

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
    L.sign({ at: [1.4, 0, -39.4], text: 'Ice from the fridge. Spray a cube to stop it.' });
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
    L.sign({ at: [-0.6, 3.2, -49.2], text: 'Ride the rice bowl up. Mind the steam.' });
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
    L.checkpoint({ at: [13, 5.4, -57.6], name: 'The cold cave' });
    zones.push({ x0: 14.1, x1: 17.9, z0: -62, z1: -50, below: 5.5 }); // the cake's soft cream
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
    L.sign({ at: [13.1, 5.4, -61.3], text: 'Soft cream. Stiffen a patch, then step.' });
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
    L.sign({ at: [20.4, 3.2, -52.6], text: 'The lid hops when the mixer runs. Freeze the honey then.' });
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
    L.sign({ at: [35.2, 3.2, -50], text: 'Toast makes a ramp. A cold wrap makes a bridge.' });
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
    L.sign({ at: [53.4, 3.2, -49.4], text: 'Stiff hinge, then a cube in the gap.' });
    zones.push({ x0: 12, x1: 76, z0: -45.8, z1: 0, below: 2 }); // off the front of the fridge or the long counter

    // ============================================================ 5. the long counter and the latte river
    const gal = A.buildGalley(L);
    solid(58.5, 74.1, END, -44, 3.2);
    solid(58.5, 74.1, END - 26, END, 0.6);
    solid(74.1, 74.8, END - 26, -44, undefined);
    solid(57.6, 58.3, END - 26, -62.8, undefined);
    solid(58.5, 74.1, END - 27, END - 25.6, undefined);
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
    L.sign({ at: [60.2, 3.2, -57.2], text: 'Shove the cake in together. Then freeze the foam, ring the vents.' });
    L.checkpoint({ at: [66, 0.6, END - 12.5], name: 'The sink' });
    L.exit({ at: [66, 0.6, END - 16], r: 3, needsBoth: true });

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

      // ---- falls and wades: back to the last flag, no harm done
      for (const a of L2.actors) {
        if (a.respawn > 0) continue;
        for (const z of zones) {
          if (a.pos.x < z.x0 || a.pos.x > z.x1 || a.pos.z < z.z0 || a.pos.z > z.z1 || a.y >= z.below || (z.skip && z.skip(a))) continue;
          L2.burst(V.set(a.pos.x, a.y + 0.3, a.pos.z), ['#c9996a', '#f3e3cc', '#ffffff'], 16);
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
      if ((far > 5 || lag > 7) && still && W.ride !== 2 && W.ride !== 3 && !(onRaft(lead) && W.raft !== W.raftGo)) {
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
      const riding = W.ride === 2;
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
