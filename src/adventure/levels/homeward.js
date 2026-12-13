// Chapter 5 of Side by Side: The Long Way Home.
//
// One journey in one direction, from the living room at night to the fountain at dawn: the glow stars up
// the sofa cliff and the tin lid across the cushion gap, the curtain rail, the record player's needle arm
// and its lit label, Mishmish in three rounds on the rug, the paperclip bridge over the coffee table's
// glass, the watering can that lifts a cork to the potting shelf, the moth that knocks the key off its
// nail and the cat flap, and the path at dawn on chalk and brass tacks to the fountain's ivy.
//
// Roji's penlight makes glow paint solid for five seconds (glow pieces), Homama's magnet brings loose
// metal to him and pulls him to heavy metal (metal pieces); both live in ../art/homeward-tools.js.
// Everything that changes is a number in a piece's state or in the `hworld` piece below, and what is
// shown is worked out from those numbers every frame, so the other device in a room sees the same house.

import * as THREE from 'three';
import '../art/homeward-tools.js';
import { KINDS } from '../pieces.js';
import * as A from '../art/homeward-art.js';
import * as S from '../art/homeward-sunroom.js';
import * as B from '../art/homeward-boat.js';
import * as P from '../art/homeward-path.js';

const V = new THREE.Vector3();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;

// the chapter's own numbers, as one piece, so the host sends them with the rest
KINDS.hworld = (L) => {
  const state = { spin: 0, arm: 0, armIn: 0, boat: 0, boatIn: 0, float: 0, float2: 0, float3: 0, chime: 0, brake: 0, mir: 0, leaf: 0, corkHome: 0, raft: 0, tow: 0, lure: 0, tug: 0, ball: 0, round: 0, groom: 0, tail: 0, wave: 0, waveOn: 0, tip: 0, cork: 0, bead: 0, moth: 0, mothX: 0, mothY: 0, mothZ: 0, key: 0, keyY: 0, lock: 0, flap: 0, dawn: 0, clk: 0, said: 0, said2: 0 };
  const zero = { ...state };
  // smooth: what moves steadily glides on the device the owner feeds six times a second (a boat, a lift and a tug that carry somebody)
  return { id: 'hworld', kind: 'hworld', pos: new THREE.Vector3(0, -60, 0), state, smooth: { spin: 0.5, arm: 0.3, boat: 0.15, leaf: 0.3, raft: 0.15, chime: 0.5, tip: 0.3, tug: 0.5 }, reset: () => Object.assign(state, zero), update() {} };
};

// the tin boat: where it is and what it carries; the level moves it and the engine carries its riders
let carriers = 0;
KINDS.hboat = () => {
  const p = { id: `hboat${carriers++ || ''}`, kind: 'hboat', pos: new THREE.Vector3(0, 7.8, -302), state: {}, carries: true, r: 2, dx: 0, dy: 0, dz: 0, col: null, reset() {}, update() {} };
  return p;
};

const NIGHT = new THREE.Color('#3c3568');
const DAWN = new THREE.Color('#f3b183');

export default {
  id: 'home',
  chapter: 5,
  title: 'The Long Way Home',
  tagline: 'Side by Side, chapter 5',
  finds: 'keepsakes',
  tools: { roji: 'penlight', homama: 'magnet' },
  spawn: { roji: [-1.4, 0.2, 2.4], homama: [1.4, 0.2, 2.4] },
  sky: { sky: '#3c3568', fog: [80, 270], sun: [-14, 26, 16], shadow: 30, intensity: 1 },
  camera: { back: 11, height: 7.2 },

  build(L) {
    const ph = L.physics;
    const host = L.host;
    const W = L.piece('hworld').state;
    const solid = (x0, x1, z0, z1, h, extra) => ph.add({ type: 'box', x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: Math.abs(x1 - x0) / 2, hd: Math.abs(z1 - z0) / 2, h, ...extra });
    const round = (x, z, r, h, extra) => ph.add({ type: 'circle', x, z, r, h, ...extra });
    const near = (a, x, z, d) => Math.hypot(a.pos.x - x, a.pos.z - z) < d;
    const onTop = (a, c, pad = 0.4) => Math.abs(a.y - c.h) < 0.45 && Math.abs(a.pos.x - c.x) < (c.hw || c.r) + pad && Math.abs(a.pos.z - c.z) < (c.hd || c.r) + pad;
    const once = (bit, who, text, ms) => {
      if (W.said & bit || !L.owner) return;
      W.said |= bit;
      L.say(who, text, ms || 2400);
    };

    // ============================================================ the room, the lights, the rug
    L.dress(A.buildRoom(L, { z0: 8, z1: -140 }));
    const lights = A.buildGlowLights(L);
    L.dress(lights.g);
    L.live(lights.tv);
    solid(-17, -15.6, -140, 8, undefined); // the two side walls, which the camera looks over
    solid(15.6, 17, -140, 8, undefined);
    solid(-17, 17, 7.4, 8.8, undefined);
    L.checkpoint({ at: [0, 0.2, 2.4], name: 'The rug at night' });
    L.beat({
      at: [0, 0, 0.4],
      r: 3.8,
      cam: [-9, 9, -19],
      lines: [
        ['homama', 'The house at night is enormous and beautiful.'],
        ['roji', 'And one orange problem is awake.'],
      ],
    });
    L.sign({ at: [-4.6, 0.2, -4.6], text: 'Light sets paint. Magnet pulls metal.', full: 'Light makes glow paint solid. Metal comes to the magnet.' });

    // a first glow star flat on the rug and a first paperclip, so both buttons are tried on level ground
    L.beat({ at: [0, 0, -5.8], r: 3.2, lines: [['roji', 'Light makes the painted things real. Watch.']] });
    L.piece('glow', { at: [-2.6, 0.9, -9.4], size: 1.1, name: 'rug star', label: 'Shine on the star' });
    solid(-3.7, -1.5, -10.5, -8.3, 0.5); // the little rise the star sits on, so it reads as a step
    const clip0 = A.makeClip();
    clip0.scale.setScalar(1.5);
    L.add(L.live(clip0));
    const step0 = solid(1.4, 4.4, -11.4, -8.4, -40);
    L.piece('metal', {
      at: [3.4, 0.4, -6.2],
      to: [2.9, 0.7, -9.9],
      mesh: clip0,
      name: 'first paperclip',
      label: 'Pull the paperclip',
      on: () => {
        step0.h = 0.9;
        once(1, 'homama', 'Metal comes when I ask. Usually politely.');
      },
      reset: () => (step0.h = -40),
    });

    // ============================================================ 1. the glow stars up the sofa cliff
    L.dress(A.buildSofa(L, { z0: -15, z1: -44, top: 5.8 }));
    solid(-13, 13, -15.9, -14.1, 5.8); // the quilted face: a wall from below, the cushion edge on top
    const gapZ = [-24.4, -28.6];
    solid(-13, 13, gapZ[0], -16, 5.8); // the first seat cushion
    solid(-13, 13, -36.4, gapZ[1], 5.8); // the second, over the gap
    solid(-13, 13, -44, -36.4, 6.3); // the third, a step higher
    L.zone({ x0: -13, x1: 13, z0: gapZ[1], z1: gapZ[0], below: 5.2 }); // the cushion gap
    // the climb: five stars up the quilted side, each solid for five seconds
    // The quilted seam up the cliff: a run of stitches you can walk, with three stitches missing. A
    // missing one is glow paint: lit, it is a step; dark, the climb stops there.
    const SEAM = { x0: -12.4, x1: 6.2, y0: 0.45, y1: 5.8, n: 20, z: -13.1 };
    const seamStep = (i) => [SEAM.x0 + ((SEAM.x1 - SEAM.x0) * (i + 0.5)) / SEAM.n, SEAM.y0 + ((SEAM.y1 - SEAM.y0) * (i + 1)) / SEAM.n, SEAM.z];
    const GATES = [5, 11, 17];
    const seamG = new THREE.Group();
    for (let i = 0; i < SEAM.n; i++) {
      const [x, y] = seamStep(i);
      const w = (SEAM.x1 - SEAM.x0) / SEAM.n;
      if (GATES.includes(i)) continue;
      solid(x - w / 2, x + w / 2, SEAM.z - 1.6, SEAM.z + 1.6, y);
      seamG.add(A.seamStitch(w, y, SEAM.z, x));
    }
    A.bakeSeam(seamG);
    L.dress(seamG);
    for (const [k, i] of GATES.entries()) {
      const [x, y, z] = seamStep(i);
      L.piece('glow', { at: [x, y, z], shape: 'slab', size: [(SEAM.x1 - SEAM.x0) / SEAM.n, 3.2], grip: 0.44, hold: 9, name: `star ${k + 1}`, label: 'Shine on the star', range: 5.6, high: 4.2 });
    }
    // the off-route branch to the photo strip: a glow star onto the raised cushion at the far left
    L.piece('glow', { at: [-8.4, 6.1, -19.8], shape: 'slab', size: [2.6, 3.2], grip: 0.8, hold: 9, name: 'side star', range: 5.6, high: 4.2 });
    solid(-13, -9.6, -21.8, -17.8, 6.4); // the raised cushion, with the photo strip behind it
    const kPhoto = L.collect({ at: [-11.2, 6.9, -19.8], kind: 'keepsake', name: 'photo strip' });
    A.keepsakeMesh(L, kPhoto, 'photo');
    L.beat({ at: [0, 5.8, -18.6], r: 3.4, lines: [['homama', 'Up in your light. I can see every stitch.']] });
    L.checkpoint({ at: [0, 5.8, -20.4], name: 'The cushion top' });

    // the tin biscuit lid: pulled across the cushion gap, where it is the only bridge
    const lid = A.makeLid();
    lid.position.set(6.4, 5.95, -22.2);
    L.add(L.live(lid));
    const lidCol = round(6.4, -22.2, 2.1, -40);
    L.piece('metal', {
      at: [6.4, 5.9, -22.2],
      to: [0, 5.95, -26.5],
      mesh: lid,
      arc: 0.2,
      fly: 0.9,
      name: 'tin lid',
      label: 'Pull the lid over',
      range: 4.6,
      on: (p, L2) => {
        lidCol.x = 0;
        lidCol.z = -26.5;
        lidCol.h = 5.95;
        lidCol.r = 2.3;
        L2.say('homama', 'Biscuit tin. Now a bridge.', 2200);
      },
      reset: () => {
        lidCol.x = 6.4;
        lidCol.z = -22.2;
        lidCol.h = -40;
      },
    });
    L.checkpoint({ at: [0, 5.8, -32.4], name: 'Over the gap' });

    // the curtain rail: he is pulled to it, she walks up three lit stitches on the sofa back
    L.dress(A.buildRail(L, { y: 9.2, z: -47.8 }));
    const railCol = solid(-11, -5, -48.8, -46.8, 9.2, { see: true });
    solid(-13, 13, -46.4, -43.6, 7.5); // the top of the sofa back
    solid(-3.4, 3.4, -49.2, -46.3, 7.55); // where the sofa back meets the record player's corner
    for (const [i, y] of [6.6, 6.9, 7.2].entries()) L.piece('glow', { at: [-8, y, -42.4 - i], shape: 'slab', size: [2.6, 1.1], grip: 0.5, hold: 9, name: `back star ${i + 1}`, range: 5, high: 3 });
    L.piece('metal', {
      anchor: true,
      at: [-8, 9.2, -47.8],
      perch: [-8, 9.25, -47.8],
      name: 'curtain rail',
      label: 'Pull yourself to the rail',
      range: 5.4,
      high: 9,
      want: () => host.me.pos.z < -40 && host.me.y > 5,
      on: (p, L2) => once(2, 'homama', 'Steel. It pulls me instead. Fair enough.'),
    });
    L.beat({ at: [-8, 7.5, -45.4], r: 3.4, lines: [['roji', 'The record player is a black lake down there.']] });

    // ============================================================ 2. the record player
    const REC = { cx: 0, cz: -62, deck: 7.6, R: 7.4 };
    const rec = A.buildRecord(L, REC);
    L.dress(rec.g);
    L.live(rec.disc);
    L.live(rec.arm);
    // the plinth top, with a square hole where the platter turns
    solid(-12, 12, -54.6, -49, REC.deck);
    solid(-12, 12, -75, -69.4, REC.deck);
    solid(-12, -7.6, -69.4, -54.6, REC.deck);
    solid(7.6, 12, -69.4, -54.6, REC.deck);
    L.zone({ x0: -7.6, x1: 7.6, z0: -69.4, z1: -54.6, below: 7.4 }); // the record itself: a hole, unless it is lit
    L.checkpoint({ at: [-9.8, 7.6, -52.2], name: 'The record deck' });
    L.beat({
      at: [-4, 7.6, -52.4],
      r: 3.4,
      lines: [
        ['roji', 'Hang on the arm. I will light the middle.'],
        ['homama', 'A record ride. We never did this before.'],
      ],
    });

    // the needle arm: weighted, it swings in over the disc and settles in the groove
    const armRest = [5.6, 9, -50.6];
    const armIn = [4.3, 9, -57.2];
    const armAt = () => [lerp(armRest[0], armIn[0], W.arm), lerp(armRest[1], armIn[1], W.arm), lerp(armRest[2], armIn[2], W.arm)];
    const armCol = round(armRest[0], armRest[2], 1.5, armRest[1]);
    const arm = L.piece('metal', {
      anchor: true,
      at: armRest,
      perch: () => armAt(),
      name: 'needle arm',
      label: 'Pull yourself onto the arm',
      range: 4.4,
      high: 5,
      track: () => V.set(...armAt()),
      latch: true,
      want: () => !W.armIn && host.me.y > 6,
      on: (p, L2) => {
        W.armIn = 1; // his weight swings it in, and it settles in the groove
        once(4096, 'homama', 'It swings in. Light the label!', 2400);
      },
    });
    arm.carries = true;
    arm.col = armCol;
    arm.r = 1.5;
    L.every((L2, dt) => {
      const a = armAt();
      const want = W.armIn || L2.actors.some((x) => !(x.respawn > 0) && Math.abs(x.y - armCol.h) < 0.5 && Math.hypot(x.pos.x - a[0], x.pos.z - a[2]) < 1.8) ? 1 : 0;
      if (L2.owner) {
        W.arm = clamp(W.arm + (want ? dt / 2.6 : -dt / 3.4), 0, 1);
        if (W.arm >= 1) W.armIn = 1; // once it is in the groove it stays there
        W.spin = (W.spin + dt * (W.armIn ? 0.34 : 0.17)) % (Math.PI * 2);
      }
      const a2 = armAt();
      arm.dx = a2[0] - armCol.x;
      arm.dy = a2[1] - armCol.h;
      arm.dz = a2[2] - armCol.z;
      armCol.x = a2[0];
      armCol.z = a2[2];
      armCol.h = a2[1];
      rec.arm.rotation.y = lerp(-0.42, 0.72, W.arm);
      rec.arm.position.y = REC.deck + 2.4;
      rec.disc.rotation.y = W.spin;
    });

    // the two glow-printed labels on the disc, at its rim: lit, each is solid and carries a rider round
    for (const side of [0, 1]) {
      L.piece('glow', {
        at: [0, REC.deck + 0.25, REC.cz],
        shape: 'slab',
        size: [5, 5],
        tint: 'gold',
        hold: 7,
        name: 'record label',
        label: 'Light the label',
        range: 5,
        carries: true,
        quick: true,
        track: () => {
          const a = W.spin + side * Math.PI;
          return V.set(REC.cx + Math.sin(a) * 6.1, REC.deck + 0.25, REC.cz + Math.cos(a) * 6.1);
        },
        want: (p) => {
          // only worth lighting when somebody is on it or about to step onto it from the arm
          const a = armAt();
          const onIt = L.actors.some((x) => Math.abs(x.y - p.pos.y) < 0.6 && Math.hypot(x.pos.x - p.pos.x, x.pos.z - p.pos.z) < 2.4);
          return onIt || (W.arm > 0.8 && Math.hypot(p.pos.x - a[0], p.pos.z - a[2]) < 3.2);
        },
        on: (p, lit, L2) => {
          if (lit) once(4, 'roji', 'Label lit. Step on and hold still.', 2200);
        },
      });
    }
    L.checkpoint({ at: [0, 7.6, -71.6], name: 'The far rim' });
    L.beat({ at: [0, 7.6, -72.6], r: 3.2, lines: [['homama', 'Side one, and we rode it.']] });

    // down the coiled cable to the rug
    L.steps({ from: [0, 7.6, -75.4], to: [0, 0.2, -82.4], wide: 5.4, color: '#4a4170', n: 11 });

    // ============================================================ set piece: Mishmish, three rounds
    const mish = A.buildCat(L, { at: [7, 0.2, -94], scale: 13, facing: 2.5 });
    const ball = A.makeBall();
    ball.scale.setScalar(2.1);
    L.add(L.live(ball));
    const paws = [];
    for (let i = 0; i < 3; i++) {
      const paw = A.makePaw();
      paw.visible = false;
      L.add(L.live(paw));
      paws.push(paw);
    }
    L.checkpoint({ at: [0, 0.2, -84.6], name: 'The rug, and the cat' });
    L.beat({
      at: [0, 0.2, -86],
      r: 3.6,
      cam: [7, 7, -94],
      lines: [
        ['roji', 'He thinks we are toys.'],
        ['homama', 'We are. Very clever toys.'],
        ['roji', 'Beam in his eyes. Three seconds. Go.'],
      ],
    });
    // the dazzle: the beam in his eyes buys three seconds of grooming. He is never hurt by it.
    const dazzle = L.piece('glow', {
      at: [7, 4.6, -94],
      shape: null,
      hold: 3,
      name: 'Mishmish',
      label: 'Beam in his eyes',
      range: 15,
      high: 10,
      quick: true,
      live: () => W.round < 3,
      track: () => V.set(mish.cat.root.position.x, 4.6, mish.cat.root.position.z),
      on: (p, lit, L2) => {
        if (lit) {
          W.groom = 1;
          once(8, 'roji', 'Sorry, Mishmish. Grooming time.', 2000);
        }
      },
    });
    // the jingle ball: three pulls take it towards the sofa in round one, two clips it to his collar in two
    // The ball is drawn from the two pieces' numbers in the hook at the end, and each piece stays where
    // its pull is made from, so the one with the magnet never has to chase it under a paw.
    const ballAt = [3.2, 0.7, -89];
    const ballTo = [[2.5, 0.75, -97.2], [0, 4.2, -110.7]];
    const ballK = [0, 0];
    const ballMetal = L.piece('metal', {
      at: ballAt,
      look: (p, k) => (ballK[0] = k),
      n: 3,
      fly: 0.75,
      arc: 0.9,
      quick: true,
      name: 'jingle ball',
      label: 'Drag the ball',
      range: 5.4,
      live: () => W.round === 0,
      want: () => W.round === 0, // he stays on the ball between pulls instead of wandering back
      can: () => dazzle.lit,
      on: (p, L2) => {
        if (p.state.n >= 3) {
          W.round = 1;
          W.ball = 1;
          L2.say('roji', 'He is off after the ball. Run!', 2300);
        }
      },
    });
    // round two: the same ball, hooked onto his collar ring between tail sweeps
    const collarMetal = L.piece('metal', {
      at: ballTo[0],
      look: (p, k) => (ballK[1] = k),
      n: 2,
      fly: 0.8,
      arc: 1.6,
      quick: true,
      name: 'collar ring',
      label: 'Hook the ball on his collar',
      range: 6.2,
      high: 5,
      live: () => W.round === 1,
      want: () => W.round === 1,
      can: () => dazzle.lit,
      on: (p, L2) => {
        if (p.state.n >= 2) {
          W.round = 2;
          W.ball = 2;
          L2.say('homama', 'Ball on the collar. Now we hear him coming.', 2600);
        }
      },
    });
    // Round two, second half: the ball is on his collar and he still will not leave the doorway. No cat
    // can leave a dot of light on the floor alone: she puts it down four times and he pounces after it.
    const LURE = [[-2.6, -106], [-4.6, -108.4], [-2.4, -110.2], [-5.6, -110.6], [-7.6, -108.6], [-8.5, -110]];
    let lureAt = -9;
    const catAt = () => (W.round === 0 ? [7, -94] : W.round === 1 || W.lure === 0 ? [0, -104.6] : LURE[Math.min(LURE.length, W.lure) - 1]);
    for (const [k, [x, z]] of LURE.entries()) {
      const dot = L.piece('glow', {
        at: [x, 0.3, z],
        shape: 'disc',
        size: 0.8,
        tint: 'gold',
        solid: false,
        hold: 1.2,
        quick: true,
        name: `light dot ${k + 1}`,
        label: 'Put the light on the floor',
        range: 13.5,
        high: 3,
        live: () => W.round === 2 && W.lure === k && host.time - lureAt > 1.6 && Math.hypot(mish.cat.root.position.x - catAt()[0], mish.cat.root.position.z - catAt()[1]) < 1.4,
        on: (p, lit, L2) => {
          if (!lit || W.lure !== k) return;
          W.lure = k + 1;
          lureAt = host.time; // he pins the dot under both paws before he looks for the next one
          if (k === 0) once(2097152, 'roji', 'No cat can leave a light on the floor alone.', 2400);
          if (k === LURE.length - 1) L2.say('homama', 'Out of the doorway, jingling all the way.', 2400);
        },
      });
      dot.botDone = () => true;
    }
    L.checkpoint({ at: [-3, 0.2, -97.6], name: 'Past the first paw' });
    L.beat({ at: [0, 0.2, -99], r: 3.2, lines: [['homama', 'He is in the sunroom doorway. Of course he is.']] });
    // the doorway he plants himself in, and the tail that sweeps it like a boom
    L.dress(A.buildDoorway(L), [0, 0, -103.5]);
    solid(-17, -8.4, -104.4, -102.6, undefined, { top: 9 });
    solid(8.4, 17, -104.4, -102.6, undefined, { top: 9 });
    const tail = A.makePaw();
    tail.scale.set(1.3, 1, 2.6);
    L.add(L.live(tail));
    L.beat({ at: [0, 0.2, -106.8], r: 3.2, lines: [['roji', 'He flopped over. That is the dangerous one.']] });
    L.checkpoint({ at: [0, 0.2, -107.6], name: 'Through the doorway' });
    // round three: the pounce sends a wave down the rug and the two surf it
    const wave = L.mover({
      path: [
        [0, 0.55, -111.6],
        [0, 0.55, -126.4],
      ],
      size: [8.4, 0.7, 4.4],
      speed: 0.14, // of the whole ride per second: seven seconds of surf
      color: A.C.tuft,
      // It runs only under somebody standing on it (a jump beside it does not send it off), and for
      // somebody playing alone it waits for them: the partner cannot ride away without the player.
      drive: (L2) => {
        if (W.round < 2 || W.lure < LURE.length || !wave) return 0;
        const on = (a) => !(a.respawn > 0) && Math.abs(a.y - wave.col.h) < 0.15 && Math.abs(a.pos.x - wave.col.x) < 4.4 && Math.abs(a.pos.z - wave.col.z) < 2.4;
        const solo = !(host.net && host.net.live);
        return (solo ? on(host.me) : L2.actors.some(on)) ? 1 : 0;
      },
    });
    L.beat({
      at: [0, 0.2, -126.8],
      r: 3.4,
      lines: [
        ['homama', 'Asleep mid-swipe. With a bell on.'],
        ['roji', 'Good night, Mishmish.'],
      ],
    });
    L.checkpoint({ at: [0, 0.2, -128.4], name: 'The table foot' });

    // ============================================================ 3. the paperclip bridge
    const TAB = { cz: -138, top: 4.9 };
    const tab = A.buildTable(L, TAB);
    L.dress(tab.g);
    solid(-11, 11, -133.2, -130.2, TAB.top); // the near pane
    solid(-11, 11, -145.8, -140.6, TAB.top); // the far pane
    L.zone({ x0: -11.4, x1: 11.4, z0: -140.6, z1: -133.2, below: 3 });
    // up to the table top on the school ruler leaning against it: two of its marks are glow paint, and
    // unlit they are two missing steps
    const RUL = { z: -128.9, wide: 2.6, color: '#e9c98a' };
    L.steps({ from: [-1.2, 0.2, RUL.z], to: [-4.2, 1.6, RUL.z], wide: RUL.wide, color: RUL.color, n: 6 });
    L.steps({ from: [-5.4, 1.85, RUL.z], to: [-7.4, 3.1, RUL.z], wide: RUL.wide, color: RUL.color, n: 5 });
    L.steps({ from: [-8.6, 3.35, RUL.z], to: [-11, 4.9, RUL.z], wide: RUL.wide, color: RUL.color, n: 6 });
    for (const [i, [x, y]] of [[-4.8, 1.85], [-8, 3.35]].entries()) L.piece('glow', { at: [x, y, RUL.z], shape: 'slab', size: [1.2, RUL.wide], hold: 7, name: `ruler mark ${i + 1}`, label: 'Light the mark', range: 5, high: 3 });
    L.dress(A.makeDish(), [7.2, 4.95, -131.6]);
    const clips = [];
    for (let i = 0; i < 3; i++) {
      const c = A.makeClip();
      c.scale.setScalar(1.9);
      c.visible = false;
      L.add(L.live(c));
      clips.push(c);
    }
    const linkCols = [solid(-2.2, 2.2, -136.4, -133.4, -40), solid(-2.2, 2.2, -139, -136.4, -40), solid(-2.2, 2.2, -140.8, -139, -40)];
    const pillar = L.piece('glow', {
      at: [0, 4.6, -137.7],
      shape: 'slab',
      size: [2.6, 2.6],
      tint: 'blue',
      solid: false,
      name: 'drawpad stripe',
      label: 'Light the stripe below',
      range: 6.4,
      high: 6,
      want: () => host.me.y > 4 && host.me.pos.z > -141,
      on: (p, lit) => {
        if (lit) once(16, 'roji', 'Stripe up. The chain is level now.', 2300);
      },
    });
    L.dress(A.buildDrawpad(L, { at: [0, 0.2, -137.7], turn: 0.2 }));
    L.piece('metal', {
      at: [7.2, 4.95, -131.6],
      to: [0, 4.9, -137.4],
      n: 3,
      fly: 0.7,
      name: 'paperclips',
      label: 'Throw a paperclip across',
      range: 4.6,
      on: (p, L2) => {
        const n = p.state.n;
        for (let i = 0; i < 3; i++) {
          clips[i].visible = i < n;
          clips[i].position.set(0, i === 1 ? 4.2 : 4.85, -134.9 - i * 2.2);
          clips[i].rotation.y = 1.57;
        }
        linkCols[0].h = n >= 1 ? 4.85 : -40;
        linkCols[2].h = n >= 2 ? 4.85 : -40;
        if (n >= 3) once(32, 'homama', 'Three clips, one chain. It sags in the middle.', 2600);
      },
      reset: () => {
        for (const c of clips) c.visible = false;
        for (const c of linkCols) c.h = -40;
      },
    });
    L.every(() => {
      linkCols[1].h = pillar.lit && linkCols[0].h > 0 && linkCols[2].h > 0 ? 4.85 : -40;
      clips[1].position.y = pillar.lit ? 4.85 : 4.2;
    });
    L.checkpoint({ at: [0, 4.9, -143.4], name: 'Over the glass' });
    // down a stack of magazines into the sunroom
    L.steps({ from: [0, 4.9, -146.2], to: [0, 0.2, -151.4], wide: 6, color: '#8a6e9c', n: 7 });

    // ============================================================ the sunroom
    L.dress(A.buildSunroom(L, { z0: -148, z1: -210 }));
    solid(-18.2, -17, -210, -148, undefined);
    solid(17, 18.2, -210, -148, undefined);
    solid(-17, 17, -199, -148, 0.2); // the tiled floor
    L.checkpoint({ at: [0, 0.2, -153.6], name: 'The sunroom' });
    L.beat({ at: [0, 0.2, -155.4], r: 3.4, lines: [['roji', 'The plants are a jungle from down here.']] });
    // the window seat and the toy stash underneath: the bottle cap
    solid(-16.7, -9.3, -172, -150, 4.45);
    const kCap = L.collect({ at: [-9.2, 0.8, -161], kind: 'keepsake', name: 'bottle cap', hidden: true });
    A.keepsakeMesh(L, kCap, 'cap');
    const stash = new THREE.Group();
    stash.add(A.makeSnail());
    stash.position.set(-12.4, 0.3, -163.4);
    L.dress(stash);
    L.piece('metal', {
      at: [-12.6, 0.7, -161],
      to: [-9.2, 0.8, -161],
      mesh: kCap.mesh,
      name: 'bottle cap',
      label: 'Pull it out of the stash',
      range: 4.2,
      on: (p, L2) => {
        kCap.hidden = false;
        kCap.mesh.visible = true;
        L2.say('homama', 'His stash. And our first picnic.', 2400);
      },
      reset: () => {
        kCap.hidden = true;
        kCap.mesh.visible = false;
      },
    });
    const lamp = A.buildLamp(L, { at: [-13, 4.45, -168] });
    L.dress(lamp.g);
    L.live(lamp.bulb);
    const moth = A.makeMoth();
    L.add(L.live(moth.g));

    // ============================================================ the solar daisy and the missing cork
    // The saucer is empty: the cork is up on the window seat with a corkscrew in it. The windowsill daisy
    // lifts its leaf while light is on its panel: she keeps it lit (from the leaf itself, or from the floor
    // while he rides), and up at the cushion his magnet pulls the corkscrew, cork and all.
    const DZ = { x: -5.4, z: -169.5, lx: -7.8, low: 0.3, high: 4.55 };
    const daisy = S.makeDaisy();
    L.own(daisy.panelMat);
    daisy.g.position.set(DZ.x, 0.2, DZ.z);
    L.add(L.live(daisy.g));
    L.add(L.live(daisy.leaf));
    round(DZ.x, DZ.z, 1.0, 2.0);
    const leafP = L.piece('hboat');
    leafP.r = 1.4;
    leafP.col = round(DZ.lx, DZ.z, 1.4, DZ.low);
    const onLeaf = (a) => !(a.respawn > 0) && Math.abs(a.y - leafP.col.h) < 0.4 && Math.hypot(a.pos.x - DZ.lx, a.pos.z - DZ.z) < 1.7;
    const eyelet = L.piece('metal', {
      anchor: true,
      at: [DZ.lx, DZ.low, DZ.z],
      perch: () => [DZ.lx, leafP.col.h + 0.02, DZ.z],
      track: () => V.set(DZ.lx, leafP.col.h, DZ.z),
      name: 'daisy leaf',
      label: 'Pull yourself onto the leaf',
      range: 6,
      high: 6,
      live: () => !W.corkHome,
      want: () => !W.corkHome && onLeaf(host.me) && !onLeaf(host.mate), // she is riding it up: he comes after her by its brass eyelet
    });
    const sun = L.piece('glow', {
      at: [DZ.x, 1.6, DZ.z + 1.2],
      shape: null,
      hold: 1.2,
      quick: true,
      name: 'solar daisy',
      label: 'Keep the light on the daisy',
      range: 8,
      high: 4,
      live: () => !W.corkHome,
      want: () => L.actors.some(onLeaf),
      on: (p, lit) => {
        if (lit) once(524288, 'roji', 'It wags when the light is on it. Going up!', 2300);
      },
    });
    const corkFly = S.makeCorkscrew();
    L.add(L.live(corkFly));
    const screw = L.piece('metal', {
      at: [-11.2, 5.1, DZ.z],
      to: [7, 1.4, -172.6],
      mesh: corkFly,
      arc: 4.2,
      fly: 1.7,
      quick: true,
      bot: true,
      name: 'corkscrew',
      label: 'Pull the corkscrew',
      range: 5,
      high: 2.2,
      live: () => !W.corkHome,
      can: (p, a) => a.y > 3.6,
      want: () => W.leaf > 0.9,
      on: (p, L2) => {
        W.corkHome = 1;
        L2.say('homama', 'Out it comes, and off it goes. Cork in the saucer.', 2600);
      },
      reset: () => (W.corkHome = W.leaf = 0),
    });
    L.beat({
      at: [-2.6, 0.2, -166.4],
      r: 2.8,
      lines: [
        ['roji', 'The saucer is empty. Somebody took the cork.'],
        ['homama', 'Up on the window seat, corkscrew and all. I see it.'],
      ],
    });
    L.every((L2, dt, t) => {
      sun.avoid = screw.avoid = eyelet.avoid = 0;
      if (L2.owner) W.leaf = clamp(W.leaf + (sun.lit ? dt / 4.2 : -dt / (L2.actors.some(onLeaf) ? 14 : 5)), 0, 1);
      const h = lerp(DZ.low, DZ.high, W.leaf);
      leafP.dy = h - leafP.col.h;
      leafP.col.h = h;
      leafP.pos.set(DZ.lx, h, DZ.z);
      daisy.leaf.position.set(DZ.lx, h, DZ.z);
      daisy.head.rotation.z = sun.lit ? Math.sin(t * 7) * 0.35 : 0;
      daisy.panelMat.emissiveIntensity = sun.lit ? 0.9 : 0;
      corkFly.visible = !W.corkHome;
    });

    // ============================================================ 4. the watering can and the cork
    const CORK = { x: 7, z: -172.6 };
    const saucer = A.buildSaucer(L, { at: [CORK.x, 0.2, CORK.z] });
    L.dress(saucer.g);
    L.live(saucer.water);
    const can = A.makeCan();
    can.g.position.set(6.6, 12.6, -181);
    L.add(L.live(can.g));
    // the potting bench the cork lifts you to, and the cupboard on it that the can stands on
    L.dress(S.buildBench());
    solid(3.4, 17, -188, -176.4, 7.4);
    solid(10, 17, -199, -195.4, 7.4); // the far bank stops short of the door: the last gap is his to bridge
    L.zone({ x0: 4.6, x1: 10, z0: -199, z1: -195.4, below: 6.9 }).wet = true; // wet: going in is a splash on the water
    L.zone({ x0: 3.4, x1: 17, z0: -195.4, z1: -188, below: 7 }).wet = true; // the potting sink between them
    solid(4, 10, -186, -179.5, 12.6);
    L.beat({ at: [3.4, 0.2, -170.8], r: 2.4, lines: [['homama', 'Chapter one called. Tip the can, raise the cork.']] });
    L.piece('metal', {
      at: [6.4, 12.6, -178.2],
      name: 'watering can',
      label: 'Pull the handle',
      quick: true,
      range: 9,
      live: () => !W.tip, // once it is pouring there is nothing left to pull
      high: 14,
      on: (p, L2) => {
        W.tip = 0.001;
        L2.say('homama', 'Pouring. Mind your shoes.', 2200);
      },
      reset: () => (W.tip = 0),
    });
    const cork = A.makeCork();
    cork.position.set(CORK.x, 1.1, CORK.z);
    L.add(L.live(cork));
    const corkLift = L.mover({
      path: [
        [CORK.x, 1.1, CORK.z],
        [CORK.x, 7.45, CORK.z],
      ],
      size: [3, 0.5, 3],
      speed: 0.2, // of the whole lift per second: five seconds up
      color: A.C.cork,
      drive: (L2) => {
        if (W.tip < 0.35 || !W.corkHome) return 0;
        const top = corkLift && corkLift.col ? corkLift.col.h : 1.35;
        const riders = L2.actors.filter((a) => !(a.respawn > 0) && Math.abs(a.pos.x - CORK.x) < 1.7 && Math.abs(a.pos.z - CORK.z) < 1.7 && a.y > top - 0.2 && a.y < top + 1.2).length;
        return riders ? 1 : 0; // it floats up under whoever stands on it, and sinks back when they step off
      },
    });
    corkLift.mesh.visible = false; // the cork itself is the platform you see
    L.every((L2, dt) => {
      if (L2.owner && W.tip > 0 && W.tip < 1) W.tip = Math.min(1, W.tip + dt / 3.4);
      can.g.rotation.x = W.tip * 1.25;
      saucer.water.scale.setScalar(0.5 + W.tip * 0.5);
      cork.position.set(CORK.x, lerp(1.1, 7.45, corkLift.state.p) + 0.1, CORK.z);
      cork.visible = !!W.corkHome;
      if (!W.corkHome) corkLift.col.h = -40; // no cork in the saucer yet
    });
    // the bench's stripe: the only footing between the cork at the top of its lift and the bench
    L.piece('glow', {
      at: [CORK.x, 7.5, -175.2],
      shape: 'slab',
      size: [3.2, 2.8],
      hold: 7,
      tint: 'green',
      name: 'shelf stripe',
      label: 'Light the shelf stripe',
      range: 4.4,
      want: () => host.me.y > 5.5 && host.me.pos.z > -180,
    });
    const bead = L.lever({ at: [14.5, 7.4, -181.5], label: 'Drop the bead chain' });
    const beadG = A.makeBeadChain();
    beadG.position.set(15.6, 7.4, -176.2);
    beadG.visible = false;
    L.add(L.live(beadG));
    L.piece('metal', {
      anchor: true,
      at: [15.6, 3.4, -176],
      perch: [15.6, 7.5, -177.4],
      latch: true,
      name: 'bead chain',
      label: 'Climb the chain',
      range: 4.4,
      high: 9,
      live: () => !!bead.state.on,
      want: () => !!bead.state.on,
      on: (p, L2) => once(64, 'homama', 'Bead chain. Up I go.', 2200),
    });
    L.checkpoint({ at: [13, 7.4, -178.6], name: 'The potting shelf' });

    // ============================================================ the wind chimes across the bench
    // Two brass tubes swing across the only way along the bench. His magnet holds them against the wall
    // from this side; from the far side her light on the glow bead on their string makes it solid and it
    // jams. So each holds them for the other.
    const CH = { z: -183, y: 9.3, rest: [11.7, 15.3], aside: [16.5, 15.7] };
    L.dress(S.buildChimeBar(), [0, 0, CH.z]);
    const tubes = [S.makeChime(), S.makeChime()];
    for (const tb of tubes) L.add(L.live(tb));
    L.beat({
      at: [13, 7.4, -180.2],
      r: 1.9,
      lines: [
        ['roji', 'Wind chimes, swinging right across the bench.'],
        ['homama', 'Brass. I can hold them to the wall. You go.'],
      ],
    });
    const chimeMetal = L.piece('metal', {
      at: [13.5, CH.y, CH.z],
      n: 9999,
      fly: 0.2,
      cool: 0.2,
      quick: true,
      bot: true,
      name: 'wind chimes',
      label: 'Hold the chimes to the wall',
      range: 6,
      high: 4,
      can: (p, a) => a.pos.z > CH.z + 1.8,
      want: () => host.me.y > 7 && host.me.pos.z > CH.z - 3.4 && host.me.pos.z < -177,
      start: () => {
        W.brake = 1;
        once(65536, 'homama', 'Held. Run under them!', 2000);
      },
    });
    const gbead = L.piece('glow', {
      at: [16.4, CH.y + 0.9, CH.z - 0.5],
      size: 0.55,
      solid: false,
      hold: 5,
      name: 'glow bead',
      label: 'Light the bead: it jams the chimes',
      range: 7.5,
      high: 4,
      // from the far side; for somebody playing alone as Homama, his partner lights it from where she stands
      can: (p, a) => a.pos.z < CH.z - 1.8 || (a !== host.me && !(host.net && host.net.live)),
      want: () => host.me.y > 7 && host.me.pos.z > CH.z - 1 && host.me.pos.z < -177,
      on: (p, lit) => {
        if (lit) once(131072, 'roji', 'Glow bead lit, and stuck fast. Your turn.', 2200);
      },
    });
    gbead.botDone = () => true;
    L.every((L2, dt, t) => {
      chimeMetal.avoid = 0;
      const held = W.brake > 0 || gbead.lit;
      if (L2.owner) {
        W.brake = Math.max(0, W.brake - dt);
        W.chime = clamp(W.chime + (held ? dt / 0.5 : -dt / 0.9), 0, 1);
      }
      const solo = !(host.net && host.net.live);
      const ct = W.clk; // the shared clock: both devices see the tubes in the same place
      for (const [i, tb] of tubes.entries()) {
        const sw = CH.rest[i] + Math.sin(ct * 1.7) * 1.5 * (i ? -1 : 1);
        const x = lerp(sw, CH.aside[i], W.chime);
        tb.position.set(x, CH.y, CH.z);
        tb.rotation.z = (1 - W.chime) * Math.cos(ct * 1.7) * 0.28 * (i ? -1 : 1);
        if (W.chime > 0.7) continue;
        for (const a of L2.actors) {
          if (!L2.moves(a) || a.respawn > 0 || a.y < 7 || a.y > 10 || (solo && a !== host.me)) continue; // each device judges its own character; the partner of somebody playing alone ducks under
          if (Math.abs(a.pos.z - CH.z) < 1.5 && Math.abs(a.pos.x - x) < 1.5) L2.sendBack(a);
        }
      }
    });

    // back from the sink's edge: after a reload the two face the camera, the partner's place is a step
    // "behind" that (toward the sink), and from -186.8 he stepped into the water and popped back every
    // second. Not nearer the chimes than this either, or holding them is still his job (want, above)
    L.checkpoint({ at: [12.4, 7.4, -186.2], name: 'Past the chimes' });

    // ============================================================ the potting sink
    // Water from bank to bank. His magnet takes him over to the brass tap; from there it reels in the
    // tin soap dish with her on it, and only while he keeps pulling.
    const SK = { from: [6.4, -189.3], to: [12.4, -194.1], y: 7.3 };
    const dish = S.makeSoapDish();
    L.add(L.live(dish));
    const raft = L.piece('hboat');
    raft.r = 1.3;
    raft.col = round(SK.from[0], SK.from[1], 1.3, SK.y);
    const onRaft = (a) => !(a.respawn > 0) && Math.abs(a.y - SK.y) < 0.4 && Math.hypot(a.pos.x - raft.col.x, a.pos.z - raft.col.z) < 1.6;
    const across = (a) => a.pos.z < -195 && a.y > 7;
    L.beat({
      at: [13, 7.4, -187.2],
      r: 1.5,
      lines: [
        ['roji', 'The potting sink. That is a lake.'],
        ['homama', 'Brass tap over there, tin soap dish over here. Hop on.'],
      ],
    });
    L.piece('metal', {
      anchor: true,
      at: [11.6, 9.6, -193.6], // the end of its spout, out over the water
      perch: [11.6, 7.5, -196.4],
      quick: true,
      name: 'brass tap',
      label: 'Pull yourself to the tap',
      range: 11,
      high: 4,
      live: () => !across(host.actorOf('homama')),
      want: () => host.me.pos.z < -185.6 && host.me.pos.z > -195 && host.me.y > 7,
    });
    const towMetal = L.piece('metal', {
      at: [SK.from[0], SK.y, SK.from[1]],
      n: 9999,
      fly: 0.2,
      cool: 0.2,
      quick: true,
      bot: true,
      name: 'soap dish',
      label: 'Reel the soap dish in',
      range: 11,
      high: 3,
      track: () => V.set(raft.col.x, SK.y, raft.col.z),
      live: () => W.raft < 0.99,
      can: (p, a) => across(a),
      // Playing alone, the partner who has pulled himself over to the tap stays there with the dish on his
      // magnet until she is on it. Without this he had nothing to do across the water, walked back into it
      // after the player, was put back at the flag, crossed again, and so on every second and a half for as
      // long as the player stood on this bench.
      patient: true,
      want: () => L.actors.some(onRaft) || (!(host.net && host.net.live) && across(host.mate) && !across(host.me) && host.me.y > 7 && host.me.pos.z < -185.6),
      start: () => {
        W.tow = 1;
        if (L.actors.some(onRaft)) once(1048576, 'homama', 'Reeling you in. Sit still!', 2200);
      },
    });
    L.every((L2, dt, t) => {
      towMetal.avoid = 0;
      const solo = !(host.net && host.net.live);
      const any = L2.actors.some(onRaft);
      if (L2.owner) {
        W.tow = Math.max(0, W.tow - dt);
        if (W.tow > 0 && any) W.raft = Math.min(1, W.raft + dt / 13);
        else if (!any && !L2.actors.every(across) && W.raft > 0) W.raft = Math.max(0, W.raft - dt / 3); // back for whoever is left
      }
      const x = lerp(SK.from[0], SK.to[0], W.raft);
      const z = lerp(SK.from[1], SK.to[1], W.raft);
      raft.dx = x - raft.col.x;
      raft.dz = z - raft.col.z;
      raft.col.x = x;
      raft.col.z = z;
      raft.pos.set(x, SK.y, z);
      dish.position.set(x, SK.y + Math.sin(t * 2.3) * 0.03, z);
      dish.rotation.y = W.raft * 2.2;
      // playing alone as the one with the magnet: she hops onto the dish when he starts to reel
      const m = host.mate;
      if (solo && W.tow > 0 && W.raft < 0.05 && m && !across(m) && !onRaft(m) && !(m.respawn > 0) && across(host.me)) {
        m.pos.set(raft.col.x, 0, raft.col.z);
        m.y = m.ground = SK.y;
        m.vy = 0;
        m.vel.set(0, 0, 0);
      }
    });

    // ============================================================ the gap to the doormat
    // The bench ends five metres short of the door. His magnet takes him to the boot scraper, and then it
    // takes her too: her penlight is steel, and where it goes she goes.
    const onStep = (a) => a.pos.x < 4.9 && a.pos.z < -196.2 && a.pos.z > -201.2 && Math.abs(a.y - 7.4) < 0.5;
    const atEdge = (a) => a.pos.x > 9.8 && a.pos.x < 13.2 && a.pos.z < -195.2 && Math.abs(a.y - 7.4) < 0.5 && !(a.respawn > 0);
    L.dress(S.makeScraper(), [3.9, 7.4, -197.2]);
    L.beat({ at: [11.4, 7.4, -197], r: 1.6, lines: [['roji', 'And the bench stops here. Of course it does.']] });
    L.piece('metal', {
      anchor: true,
      at: [3.9, 8.4, -197.2],
      perch: [3.2, 7.5, -197.8],
      quick: true,
      name: 'boot scraper',
      label: 'Pull yourself to the boot scraper',
      range: 9,
      high: 4,
      live: () => !onStep(host.actorOf('homama')),
      want: () => atEdge(host.me),
    });
    const tugFrom = [0, 0, 0];
    let tugging = false;
    const tugMetal = L.piece('metal', {
      at: [10.6, 7.9, -197.2],
      n: 9999,
      fly: 0.3,
      cool: 1.2,
      quick: true,
      bot: true,
      name: 'her penlight',
      label: 'Pull her over by her penlight',
      range: 9.5,
      high: 3,
      track: () => {
        const r = host.actorOf('roji');
        return V.set(r.pos.x, r.y + 0.5, r.pos.z);
      },
      live: () => atEdge(host.actorOf('roji')) && !W.tug,
      can: (p, a) => onStep(a) && atEdge(host.actorOf('roji')),
      want: () => onStep(host.actorOf('homama')) && atEdge(host.actorOf('roji')),
      start: (p, L2) => {
        W.tug = 0.001;
        L2.say('homama', 'Your penlight is steel. Hold on tight!', 2300);
      },
    });
    L.every((L2, dt) => {
      tugMetal.avoid = 0;
      if (!(W.tug > 0)) {
        tugging = false;
        return;
      }
      const r = host.actorOf('roji');
      if (!tugging) {
        tugging = true;
        tugFrom[0] = r.pos.x;
        tugFrom[1] = r.y;
        tugFrom[2] = r.pos.z;
      }
      if (L2.owner) W.tug = Math.min(1, W.tug + dt / 0.8);
      const k = W.tug * W.tug * (3 - 2 * W.tug);
      if (L2.moves(r)) {
        // her own device carries her (the other one draws her from what it sends)
        r.pos.x = lerp(tugFrom[0], 2.2, k);
        r.pos.z = lerp(tugFrom[2], -198.4, k);
        r.y = r.ground = lerp(tugFrom[1], 7.4, k) + Math.sin(k * Math.PI) * 1.3;
        r.vy = 0;
        r.vel.set(0, 0, 0);
      }
      if (W.tug >= 1 && L2.owner) {
        W.tug = 0;
        L2.burst(V.set(2.2, 8, -198.4), ['#ffd0cc', '#ffffff'], 10);
        once(4194304, 'roji', 'That is one way to travel.', 2200);
      }
    });

    // ============================================================ 5. the moth, the key and the cat flap
    const flap = S.buildGlassDoor();
    L.own(flap.glassMat);
    L.dress(flap.g);
    L.live(flap.flap);
    solid(-18, -4.2, -205, -199, undefined, { see: true }); // the glass door either side of the flap: the camera looks through it
    solid(4.2, 18, -205, -199, undefined, { see: true });
    solid(-4.6, 4.6, -201, -196.5, 7.4); // the doormat step up to the flap, level with the bench
    L.zone({ x0: -4.2, x1: 4.2, z0: -205, z1: -201, below: 6.8 }); // the tunnel, while it is dark
    const flapCol = { type: 'box', x: 0, z: -200, hw: 4.2, hd: 1, see: true }; // the flap itself, shut
    ph.add(flapCol);
    let flapShut = true;
    const nail = L.piece('glow', {
      at: [-1.4, 11.8, -198.6],
      shape: null,
      name: 'the nail',
      label: 'Rest the beam on the nail',
      range: 8.5,
      high: 8,
      hold: 5,
      quick: true,
      live: () => !W.key,
      on: (p, lit, L2) => {
        if (lit) {
          W.moth = 1;
          once(128, 'roji', 'Moth, follow my light. Good moth.', 2400);
        }
      },
    });
    const key = A.makeKey();
    key.position.set(-1.4, 11.3, -198.8);
    L.add(L.live(key));
    const keyMetal = L.piece('metal', {
      at: [-1.4, 9, -198.8],
      name: 'brass key',
      label: 'Catch it',
      range: 6.5,
      high: 9,
      quick: true,
      fly: 0.5,
      bot: true,
      live: () => W.key > 0 && W.key < 2,
      can: () => W.key === 1,
      track: () => V.set(key.position.x, Math.max(7.6, key.position.y - 1.6), key.position.z),
      on: (p, L2) => {
        W.key = 2;
        W.lock = 0.001;
        L2.say('homama', 'Key caught. Opening the flap.', 2400);
      },
      reset: () => {
        W.key = 0;
        W.lock = 0;
        W.moth = 0;
      },
    });
    const lockAnchor = L.piece('metal', {
      anchor: true,
      at: [3.1, 8.9, -198.9],
      perch: [3.4, 7.5, -197.6],
      latch: true,
      name: 'key in the lock',
      label: 'Hang on the key and turn it',
      range: 4.4,
      high: 6,
      live: () => W.key >= 2 && !W.flap,
      want: () => W.key >= 2 && !W.flap,
      on: (p, L2) => {
        W.flap = 0.001;
        L2.say('roji', 'That is the latch. Light the tunnel.', 2400);
      },
    });
    // the stripe inside the tunnel: without it there is no floor through the wall
    L.piece('glow', {
      at: [0, 7.5, -203],
      shape: 'slab',
      size: [6.4, 4.2],
      tint: 'green',
      name: 'tunnel stripe',
      label: 'Light the tunnel',
      range: 5.4,
      hold: 6,
      live: () => W.flap > 0.6,
      want: () => W.flap > 0.6,
    });
    L.every((L2, dt) => {
      if (L2.owner) {
        if (W.moth && W.key === 0) {
          W.moth = Math.min(2, W.moth + dt / 1.4);
          if (W.moth >= 2) W.key = 1;
        }
        if (W.key === 1) {
          W.keyY += dt;
          if (W.keyY > 1.6) {
            W.key = 0; // it landed on the doormat; the moth can knock it off again
            W.keyY = 0;
            W.moth = 0;
          }
        }
        if (W.lock > 0 && W.lock < 1) W.lock = Math.min(1, W.lock + dt / 1.4);
        if (W.flap > 0 && W.flap < 1) W.flap = Math.min(1, W.flap + dt / 1.2);
      }
      // the moth: circles the lamp, and goes to the beam when it rests on the nail
      const t2 = L2.host.time;
      const toNail = nail.lit ? 1 : 0;
      const home = [-13, 10.2, -168];
      const tgt = toNail ? [-1.4, 11.9, -198.3] : home;
      const sp = 3.6 * dt;
      moth.g.position.x += (tgt[0] + Math.sin(t2 * 2.4) * (toNail ? 0.8 : 3.4) - moth.g.position.x) * clamp(sp, 0, 1);
      moth.g.position.y += (tgt[1] + Math.sin(t2 * 3.1) * 0.5 - moth.g.position.y) * clamp(sp, 0, 1);
      moth.g.position.z += (tgt[2] + Math.cos(t2 * 2.4) * (toNail ? 0.8 : 3.4) - moth.g.position.z) * clamp(sp, 0, 1);
      for (const [i, w] of moth.wings.entries()) w.rotation.y = Math.sin(t2 * 26 + i * Math.PI) * 0.9;
      // the key: on its nail, falling, caught, then in the lock
      if (W.key === 0) key.position.set(-1.4, 11.3 - (W.moth > 0 ? Math.sin(W.moth * 9) * 0.1 : 0), -198.8);
      else if (W.key === 1) key.position.y = Math.max(7.7, 11.3 - 2.2 * W.keyY * W.keyY); // it spins down on its ribbon, slow enough to catch
      else key.position.set(lerp(key.position.x, 3.1, 0.12), lerp(key.position.y, 8.9, 0.12), lerp(key.position.z, -198.9, 0.12));
      key.rotation.z = W.key >= 2 ? lerp(key.rotation.z, W.lock * 1.6, 0.1) : key.rotation.z + (W.key === 1 ? dt * 6 : 0);
      flap.flap.rotation.x = W.flap * 1.3; // it swings out into the garden, away from the camera
      beadG.visible = !!bead.state.on;
      if (flapShut && W.flap > 0.6) {
        ph.remove(flapCol);
        flapShut = false;
      } else if (!flapShut && W.flap <= 0.6) {
        ph.add(flapCol);
        flapShut = true;
      }
    });
    solid(-6.5, 6.5, -207.4, -205, 7.4); // the doorstep outside
    L.beat({ at: [0, 7.4, -206], r: 3, lines: [['roji', 'Dawn on the path. Almost home.']] });
    L.checkpoint({ at: [0, 7.4, -206.4], name: 'The doorstep' });

    // ============================================================ 6. the path at dawn
    L.dress(A.buildPath(L, { z0: -204, z1: -292 }));
    L.steps({ from: [0, 7.4, -207.6], to: [0, 1.1, -211.6], wide: 6.4, color: A.C.stone, n: 9 });
    const stones = [-214, -228, -242];
    for (const z of stones) {
      L.dress(A.makeStone(L, { r: 4.6 }), [0, 0, z]);
      round(0, z, 4.4, 1.1);
    }
    // the chalk drawing between the stones: solid for five seconds each
    for (const [i, z] of [-221].entries()) {
      L.piece('glow', {
        at: [0, 1.1, z],
        shape: 'disc',
        size: 3.4,
        tint: 'chalk',
        name: 'chalk drawing',
        label: 'Light the chalk',
        range: 6.2,
        want: () => host.me.pos.z > z - 6 && host.me.pos.z < z + 9,
      });
    }
    L.checkpoint({ at: [0, 1.1, -228], name: 'The chalk stones' });

    // ============================================================ the garden mirror
    // The dew lies over the path like a pond, and the chalk under it is too deep for her little light.
    // The bird mirror on its stake throws a wide one: his magnet turns it by its brass rim, her beam on
    // the glass lights whatever it faces. Round by the upturned flowerpot, in two turns.
    const dew = P.makeDew();
    L.own(dew.mat);
    L.add(L.live(dew.mesh));
    L.zone({ x0: -30, x1: 30, z0: -246, z1: -218.8, below: 0.7 }).wet = true; // the dew: a splash at its surface
    L.zones[L.zones.length - 1].top = 0.43;
    const mir = P.makeMirror();
    L.own(mir.glassMat);
    mir.g.position.set(0, 0, -235);
    L.add(L.live(mir.g));
    round(0, -235, 1.5, 6, { see: true });
    L.dress(P.makePot(), [-7, 0, -235]);
    round(-7, -235, 2.5, 1.6);
    const onPot = (a) => !(a.respawn > 0) && Math.abs(a.y - 1.6) < 0.5 && Math.hypot(a.pos.x + 7, a.pos.z + 235) < 2.9;
    const under = [[-4.4, -231.4], [-4.4, -238.6]].map(([x, z], i) => {
      const g2 = L.piece('glow', { at: [x, 1.35, z], shape: 'disc', size: 2.8, tint: 'chalk', hold: 3, name: `chalk under the dew ${i + 1}`, label: 'Too deep: bounce the light off the mirror', range: 0.01 });
      g2.botDone = () => true;
      return g2;
    });
    const decoy = L.piece('glow', { at: [5.6, 0.75, -232.6], shape: 'star', size: 1.5, tint: 'gold', solid: false, hold: 3, name: 'chalk cat', label: 'Too deep: bounce the light off the mirror', range: 0.01 });
    decoy.botDone = () => true;
    const mirMetal = L.piece('metal', {
      at: [0, 4.2, -235],
      n: 3,
      fly: 0.9,
      cool: 0.6,
      quick: true,
      bot: true,
      name: 'garden mirror',
      label: 'Turn the mirror',
      range: 9,
      high: 5,
      can: (p) => p.state.n === 0 || (p.state.n === 1 && W.said & 8388608) || L.actors.some(onPot),
      want: (p) => host.me.pos.z < -224 && host.me.pos.z > -240 && (p.state.n === 0 || (p.state.n === 1 && !!(W.said & 8388608)) || L.actors.some(onPot)),
      on: (p, L2) => {
        W.mir = p.state.n;
        L2.say('homama', p.state.n === 1 ? 'Brass rim. Round it comes. Shine on it!' : p.state.n === 2 ? 'Another turn, then. Try it now.' : 'One more turn. Now the far side.', 2400);
      },
      reset: () => (W.mir = 0),
    });
    const mirGlow = L.piece('glow', {
      at: [0, 4.2, -235],
      shape: null,
      hold: 4,
      quick: true,
      name: 'mirror glass',
      label: 'Shine on the mirror',
      range: 10,
      high: 5,
      live: () => W.mir >= 1,
      want: () => W.mir >= 1 && host.me.pos.z < -224 && host.me.pos.z > -240,
      on: (p, lit) => {
        if (lit && W.mir === 1) once(8388608, 'roji', 'That lit a chalk star for Mishmish. Wrong way!', 2400);
        if (lit && W.mir >= 2) once(262144, 'roji', 'It throws my light right across the dew!', 2400);
      },
    });
    L.beat({
      at: [0, 1.1, -229.6],
      r: 2.6,
      lines: [
        ['roji', 'The chalk is under the dew. Too deep for my light.'],
        ['homama', 'A bird mirror, on a stake. Brass rim. Leave it to me.'],
      ],
    });
    const MIR_YAW = [0, 2.1, -2.2, -0.9]; // facing the house, then the chalk star, the near chalk, the far chalk
    let mirYaw = 0;
    L.every((L2, dt) => {
      mirMetal.avoid = mirGlow.avoid = 0;
      const k = clamp(W.mir + (mirMetal.state.f > 0 ? mirMetal.state.f : 0), 0, 3);
      const i = Math.min(2, Math.floor(k));
      mirYaw = lerp(MIR_YAW[i], MIR_YAW[i + 1], clamp(k - i, 0, 1));
      mir.head.rotation.y = mirYaw;
      mir.glassMat.emissiveIntensity = mirGlow.lit ? 0.9 : 0;
      const tgt = W.mir >= 2 ? under[Math.min(1, W.mir - 2)] : W.mir === 1 ? decoy : null;
      if (L2.owner && tgt && mirGlow.lit) {
        tgt.state.o = 1;
        tgt.state.t = Math.max(tgt.state.t, 2.6);
      }
    });
    L.beat({ at: [0, 1.1, -216], r: 3.2, lines: [['roji', 'Someone drew us on this stone. In chalk.']] });
    // the slick stretch: a snail trail over the stones, with brass tacks along the fence
    const slick = { x0: -8, x1: 8, z0: -266.6, z1: -246 };
    Object.assign(L.zone({ ...slick, x0: -30, x1: 30, below: 0.7 }), { wet: true, top: 0.43 }); // no way round through the wet grass either (the dew lies over it all)
    for (const z of [-249, -256, -263]) {
      L.dress(A.makeStone(L, { r: 4.2 }), [0, 0, z]);
      round(0, z, 4, 1.1, { slick: true });
      L.dress(A.makeSnail(), [2.6, 1.1, z + 1.4]);
    }
    for (const [i, z] of [-248, -254.5, -261, -267].entries()) {
      const tk = A.makeTack();
      tk.position.set(-11, 5.6, z);
      L.dress(tk);
      L.piece('metal', {
        anchor: true,
        at: [-11, 5.6, z],
        perch: [-9.4, 5.7, z],
        name: `brass tack ${i + 1}`,
        label: 'Swing to the tack',
        // From one perch to the next tack is 6.7 m and from the first stone to the first tack about 7.5: at
        // 6.4 only the last tack could be reached, so his own way over the trail did not exist
        range: i ? 7.6 : 9,
        can: (p, a) => a.pos.z > z + (i ? 1 : -3), // onward only: with the button held he would swing back to the tack behind
        high: 7,
        want: () => host.me.pos.z > z - 7 && host.me.pos.z < z + 7,
        on: (p, L2) => once(256, 'homama', 'Tack to tack. Do not look down.', 2200),
      });
      solid(-10.4, -8.4, z - 1, z + 1, 5.7);
    }
    // the chalk above the trail: Roji's route over the same stretch
    for (const z of [-252, -259, -266]) {
      L.piece('glow', {
        at: [4.2, 1.3, z],
        shape: 'disc',
        size: 3.3,
        hold: 6,
        tint: 'chalk',
        name: 'chalk over the trail',
        label: 'Light the chalk',
        range: 6.2,
        want: () => host.me.pos.z > z - 6 && host.me.pos.z < z + 8,
      });
    }
    L.dress(A.makeStone(L, { r: 3.6 }), [0, 0, -269.8]); // dry stone again, joined to the last one
    round(0, -269.8, 3.4, 1.1);
    L.checkpoint({ at: [-2.6, 1.1, -269.4], name: 'Past the snail trail' });
    // the last stone, the chalk heart, and the keepsake you stand on it to reach
    L.dress(A.makeStone(L, { r: 5 }), [0, 0, -275]);
    round(0, -275, 4.8, 1.1);
    L.piece('glow', {
      at: [-3, 2.0, -275.6],
      shape: 'heart',
      size: 1.5,
      tint: 'chalk',
      name: 'chalk heart',
      label: 'Light the heart',
      range: 5,
      hold: 6,
    });
    const kHeart = L.collect({ at: [-3, 3.2, -275.6], kind: 'keepsake', name: 'chalk heart' });
    A.keepsakeMesh(L, kHeart, 'heart');

    // ============================================================ the fountain, and the way up the ivy
    const fount = A.buildFountain(L, { at: [0, 0, -302], R: 22 });
    L.dress(fount.g);
    L.live(fount.water);
    round(0, -302, 23.4, 7.1, { see: true });
    // The ivy up the basin wall: leaves small enough to walk up, with two missing that are chalk leaves
    // somebody drew on the stone. Her light makes them steps; his magnet takes him to the brass spout.
    const IVY = { wide: 3.2, color: A.C.ivy };
    L.steps({ from: [0, 1.1, -268.4], to: [0, 3.14, -271.4], wide: IVY.wide, color: IVY.color, n: 8 });
    L.steps({ from: [0, 3.4, -272.5], to: [0, 5.44, -275.5], wide: IVY.wide, color: IVY.color, n: 8 });
    L.steps({ from: [0, 5.7, -276.6], to: [0, 6.72, -277.9], wide: IVY.wide, color: IVY.color, n: 4 });
    L.steps({ from: [0, 6.98, -278.8], to: [0, 8.25, -279.9], wide: IVY.wide, color: IVY.color, n: 5 });
    for (const [i, [y, z]] of [[3.4, -271.95], [5.7, -276.05], [6.98, -278.35]].entries()) L.piece('glow', { at: [0, y, z], shape: 'slab', size: [IVY.wide, i === 2 ? 0.9 : 1.1], tint: 'chalk', hold: 8, name: `chalk leaf ${i + 1}`, label: 'Light the chalk leaf', range: 5, high: 3 });
    const spout = A.makeTack();
    spout.scale.setScalar(1.6);
    L.dress(spout, [4.6, 8.9, -280.5]);
    L.piece('metal', {
      anchor: true,
      at: [4.6, 8.9, -280.5],
      perch: [4.6, 8.3, -281],
      name: 'brass spout',
      label: 'Pull yourself to the rim',
      range: 8,
      high: 9,
      want: () => host.me.y > 3 && host.me.pos.z < -271,
      on: (p, L2) => once(16384, 'homama', 'Brass spout. I will be up first.', 2200),
    });
    // Alone: a partner left at the foot of the ivy (the chalk leaves went out behind the player, and only
    // her light makes them) is brought up to the rim after four seconds. The engine's own rescue does not
    // reach up a wall, and alone as Homama the boat cannot leave without her light on its motor.
    let foot = 0;
    L.every((L2, dt) => {
      if (host.net && host.net.live) return;
      const lead = host.me;
      const m = host.mate;
      const up = lead.y > 7.3 && lead.pos.z < -279.2 && lead.pos.z > -300; // on the rim or the boat
      const left = m && !(m.respawn > 0) && m.y < 6.4 && m.pos.z > -279.3 && m.pos.z < -262;
      foot = up && left ? foot + dt : 0;
      if (foot <= 4) return;
      foot = 0;
      L2.burst(V.set(m.pos.x, m.y + 0.6, m.pos.z), ['#ffd7e8', '#ffffff'], 12);
      m.pos.set(1.6, 0, -280.6);
      m.y = m.ground = 8.25;
      m.vy = 3.2;
      m.jumps = 1;
      m.vel.set(0, 0, 0);
      L2.say(m.who, 'Wait for me!', 1500);
      L2.ctx.sound?.ui('pop');
    });
    // the rim: where the ivy arrives, and round to the right where the two stop and look
    solid(-3, 6.4, -282.6, -279.3, 8.25);
    L.checkpoint({ at: [2.4, 8.25, -280.9], name: 'The rim' });
    L.beat({
      at: [0.6, 8.25, -281],
      r: 3,
      cam: [6, 9, -296],
      lines: [
        ['homama', 'The fountain. Where we asked for this.'],
        ['roji', 'I would ask again. Smaller print, maybe.'],
      ],
    });

    // ============================================================ the tin boat: out to the middle
    // A tin tug is moored at the plinth. His magnet reels it in to the rim; her light on its solar panel
    // runs the motor, and only while the light is on it; a tin can floats in the lane until he pulls it.
    L.zone({ x0: -19, x1: 19, z0: -321, z1: -283.1, below: 7.6 }).wet = true;
    L.zones[L.zones.length - 1].top = 7.36; // the water: a splash, and back to the rim
    L.dress(B.buildPlinth(), [0, 0, -302]);
    round(0, -302, 5.8, 8);
    solid(-7.05, -5.4, -303.4, -302.1, 8); // the gangplank over the moored boat's deck (art/homeward-boat.js)
    round(0, -302, 3.3, 17, { see: true }); // the fountain's column
    const ROUTE = [[-8.2, -303], [-9.6, -309], [-3, -314.2], [6, -313], [12.4, -306], [12.8, -296], [8, -288.6], [0, -284.9]]; // from the plinth (0) round the column to the rim (1)
    const legs = ROUTE.slice(1).map((q, i) => Math.hypot(q[0] - ROUTE[i][0], q[1] - ROUTE[i][1]));
    const routeLen = legs.reduce((a, b2) => a + b2, 0);
    const BP = [0, 0, 0]; // x, z, heading: filled by boatAt, so nothing is made per frame
    const boatAt = (q) => {
      let d = clamp(q, 0, 1) * routeLen;
      let i = 0;
      while (i < legs.length - 1 && d > legs[i]) d -= legs[i++];
      const k = d / legs[i];
      BP[0] = lerp(ROUTE[i][0], ROUTE[i + 1][0], k);
      BP[1] = lerp(ROUTE[i][1], ROUTE[i + 1][1], k);
      BP[2] = Math.atan2(ROUTE[i][0] - ROUTE[i + 1][0], ROUTE[i][1] - ROUTE[i + 1][1]); // it points at the plinth
      return BP;
    };
    const DECK = 7.8;
    const boat = B.makeBoat();
    L.own(boat.panelMat);
    boat.g.position.set(ROUTE[0][0], DECK, ROUTE[0][1]);
    L.add(L.live(boat.g));
    const carrier = L.piece('hboat');
    carrier.col = round(ROUTE[0][0], ROUTE[0][1], 2, DECK);
    const aboard = (a) => !(a.respawn > 0) && Math.abs(a.y - DECK) < 0.4 && Math.hypot(a.pos.x - carrier.col.x, a.pos.z - carrier.col.z) < 2.3;
    let reel = 0;
    const reelMetal = L.piece('metal', {
      at: [0, 8.1, -284.6],
      n: 4,
      fly: 1.9,
      cool: 0.5,
      bot: true,
      name: 'tin boat',
      label: 'Reel the boat in',
      range: 6.5,
      high: 3,
      live: () => !W.boatIn,
      want: () => !W.boatIn && host.me.pos.z < -279,
      look: (p, k) => (reel = k),
      on: (p, L2) => {
        if (p.state.n < 4) return;
        W.boatIn = 1;
        W.boat = 1;
        L2.say('homama', 'A tin tug, with a solar motor. Your department.', 2600);
      },
      reset: () => {
        W.boatIn = 0;
        W.boat = 0;
        W.float = W.float2 = W.float3 = 0;
      },
    });
    const motor = L.piece('glow', {
      at: [0, DECK + 0.6, -284.9],
      shape: null,
      hold: 1.2,
      quick: true,
      name: 'solar motor',
      label: 'Keep the light on the motor',
      range: 20,
      high: 4,
      live: () => W.boatIn >= 1 && W.boat > 0.02,
      want: () => aboard(host.me),
      track: () => V.set(carrier.col.x, DECK + 0.6, carrier.col.z),
      on: (p, lit) => {
        if (lit) once(32768, 'roji', 'Light on the panel. Off we putter.', 2300);
      },
    });
    // two tin cans float in the lane; the boat stops at each until his magnet pulls it aside
    const FLOATS = [0.74, 0.47, 0.2].map((q, i) => {
      const key = ['float', 'float2', 'float3'][i];
      const mesh = B.makeFloat();
      L.add(L.live(mesh));
      const at3 = [boatAt(q - 0.07)[0], 7.5, BP[1]];
      const piece = L.piece('metal', {
        at: at3,
        quick: true,
        bot: true,
        fly: 0.8,
        name: `tin can ${i + 1}`,
        label: 'Pull the tin can aside',
        range: 8,
        high: 3,
        live: () => W.boatIn >= 1 && !W[key],
        want: () => W.boat < q + 0.14,
        on: (p, L2) => {
          W[key] = 1;
          if (!i) L2.say('homama', 'Tin can in the lane. That one is mine.', 2400);
        },
      });
      return { q, key, mesh, at3, piece, out: [Math.sign(at3[0]) * 3.6, i === 1 ? -2.4 : 2.4] };
    });
    L.every((L2, dt, t) => {
      motor.avoid = reelMetal.avoid = 0; // these jobs are kept until they are done
      for (const f of FLOATS) f.piece.avoid = 0;
      const solo = !(host.net && host.net.live);
      if (L2.owner) {
        if (!W.boatIn) W.boat = clamp(reel / 4, 0, 1);
        else {
          const any = L2.actors.some(aboard);
          const blocked = FLOATS.some((f) => !W[f.key] && W.boat <= f.q + 0.02 && W.boat > f.q - 0.1);
          if (any && W.boat <= 0.03 && W.boat > 0) W.boat = Math.max(0, W.boat - dt * 0.022); // the last metre it glides in by itself: the motor's light goes out at 0.02, and it must not stop a jump short of the plinth
          else if (motor.lit && any && !blocked) W.boat = Math.max(0, W.boat - dt * 0.022); // three quarters of a minute, round the column
          else if (!motor.lit && (!any || W.boat > 0.02) && W.boat < 1) W.boat = Math.min(1, W.boat + dt * (any ? 0.008 : 0.09)); // it drifts back, slowly under a rider
        }
      }
      const b2 = boatAt(W.boat);
      carrier.dx = b2[0] - carrier.col.x;
      carrier.dz = b2[1] - carrier.col.z;
      carrier.col.x = b2[0];
      carrier.col.z = b2[1];
      carrier.pos.set(b2[0], DECK, b2[1]);
      boat.g.position.set(b2[0], DECK + Math.sin(t * 2.1) * 0.03, b2[1]);
      boat.g.rotation.y = b2[2] + Math.PI;
      boat.panelMat.emissiveIntensity = motor.lit ? 0.9 : 0;
      if (motor.lit) boat.prop.rotation.z += dt * 18;
      for (const f of FLOATS) f.mesh.position.set(f.at3[0] + (W[f.key] ? f.out[0] : 0), 7.45 + Math.sin(t * 1.7 + f.q * 9) * 0.05, f.at3[2] + (W[f.key] ? f.out[1] : 0));
      // Somebody playing alone never leaves the partner on the bank: he hops aboard as the boat casts off
      if (solo && W.boatIn && aboard(host.me) && W.boat < 0.97 && W.boat > 0.03) {
        const m = host.mate;
        if (m && !aboard(m) && !(m.respawn > 0)) {
          m.pos.set(carrier.col.x + 0.9, 0, carrier.col.z + 0.6);
          m.y = m.ground = DECK;
          m.vy = 0;
          m.vel.set(0, 0, 0);
          L2.burst(V.set(m.pos.x, DECK + 0.6, m.pos.z), ['#ffffff', '#ffd98a'], 10);
        }
      }
    });
    L.beat({
      at: [-4.6, 8, -303],
      r: 2.6,
      lines: [
        ['roji', 'There it is. Our coin, right where it landed.'],
        ['homama', 'Same wish. I would not change a word.'],
      ],
    });
    L.exit({ at: [0, 8, -297.7], r: 1.7, needsBoth: true, text: 'Together' });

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

    // ------------------------------------------------------------ the paws, the tail and the wave
    let resumed = false;
    let dawnK = -1;
    L.every((L2, dt, t) => {
      // Coming back to a flag past a round (a reload, or the chapter screen): that round is over
      if (!resumed && L2.owner) {
        resumed = true;
        const far = host.far | 0;
        const r = far >= 8 ? 3 : far >= 7 ? 2 : far >= 6 ? 1 : 0;
        if (W.round < r) {
          W.round = r;
          W.ball = r >= 2 ? 2 : 1;
        }
        if (far >= 7) W.lure = LURE.length;
        if (far >= 11) W.corkHome = W.tip = 1; // up on the bench: the cork was fetched and the can tipped
        if (far >= 13 && !W.flap) {
          W.key = 2; // out on the doorstep: the flap behind them stays open
          W.lock = W.flap = 1;
        }
      }
      // The partner never gives up on the ball: it only moves while the beam is on him
      ballMetal.avoid = collarMetal.avoid = 0;
      // Nobody slips past him: a round is finished, not dodged. A paw scoops you back to the flag.
      const lured = W.lure >= LURE.length;
      const line = W.round === 0 ? -96.4 : W.round === 1 || (W.round === 2 && !lured) ? -103.2 : 0;
      for (const a of L2.actors) {
        if (!L2.moves(a) || a.respawn > 0 || a.y > 2.6) continue;
        const led = a !== host.me && !(host.net && host.net.live); // the partner of somebody playing alone trots beside the wave
        const scoop = (line && !(led && W.round === 2) && a.pos.z < line && a.pos.z > -128) || (W.round === 2 && lured && !led && a.y < 0.7 && a.pos.z < -114.6 && a.pos.z > -127.4);
        if (!scoop) continue;
        L2.sendBack(a);
        if (a === host.me) once(8192, 'roji', W.round === 2 ? 'Ride the rug, not the floor!' : 'Scooped. Dazzle him first, then the ball.', 2400);
      }
      const groom = W.groom > 0;
      if (L2.owner && W.groom > 0) W.groom = dazzle.lit ? 1 : 0;
      // round one: three paws swiping across the rug, still while he grooms
      // one clock for what swings and sweeps: the owner's is the one that counts, the other device runs on between its messages
      W.clk = (W.clk + dt) % (Math.PI * 20);
      const on1 = W.round === 0;
      for (const [i, paw] of paws.entries()) {
        const live = (i < 2 && on1) || (i === 2 && W.round === 2 && lured);
        paw.visible = live;
        if (!live) continue;
        if (i === 2) {
          // round three: he bats at the rug behind the wave, which is what sends it on its way
          paw.position.set(Math.sin(t * 1.3) * 3, 1.5 + Math.abs(Math.cos(t * 2.6)) * 1.4, -107.6 - wave.state.p * 14.8);
          paw.rotation.y = Math.sin(t * 1.3) * 0.4;
          continue;
        }
        const ph2 = (groom ? 0 : W.clk * 0.8) + i * 2.1; // the shared clock: a paw is in the same place on both screens
        const x = Math.sin(ph2) * 9;
        const z = i === 2 ? -116 - Math.cos(ph2 * 0.7) * 6 : -89.4 - i * 5.4;
        // while he grooms, the paws lift away: that is what the three seconds are for
        paw.position.set(x, 1.6 + Math.abs(Math.cos(ph2)) * 1.2 + (groom ? 7 : 0), z);
        if (groom) continue;
        paw.rotation.y = Math.sin(ph2) * 0.5;
        // a paw sends you tumbling: it is a knock, never a loss
        for (const a of L2.actors) if (L2.moves(a) && !(a.respawn > 0) && a.y < 2.6 && Math.hypot(a.pos.x - x, a.pos.z - z) < 2.9) L2.sendBack(a);
      }
      // round two: the tail sweeping the doorway like a boom
      const on2 = W.round === 1;
      tail.visible = on2;
      if (on2 && !groom) {
        W.tail = (W.tail + dt * (groom ? 0.18 : 0.62)) % (Math.PI * 2);
        const x = Math.sin(W.tail) * 10;
        tail.position.set(x, 1.4, -101);
        tail.rotation.y = Math.cos(W.tail) * 0.6;
        for (const a of L2.actors) if (L2.moves(a) && !(a.respawn > 0) && a.y < 2.4 && Math.hypot(a.pos.x - x, a.pos.z + 101) < 2.6) L2.sendBack(a);
      }
      // Mishmish himself: sitting, then after the ball, flopped and asleep
      const cat = mish.cat;
      const want = W.round === 0 ? { sit: 1, look: Math.sin(t * 0.6) * 0.5, happy: groom ? 1 : 0 } : W.round === 1 ? { sit: 1, look: Math.sin(t) * 0.7, happy: groom ? 1 : 0 } : W.round === 2 ? { crouch: 1, happy: 1, look: lured ? 0.2 : Math.sin(t * 3) * 0.4 } : { nap: 1 };
      cat.update(dt, t, want);
      const [cx, cz] = catAt();
      cat.root.position.x += (cx - cat.root.position.x) * Math.min(1, dt * (W.round === 2 ? 2.4 : 1.2));
      cat.root.position.z += (cz - cat.root.position.z) * Math.min(1, dt * (W.round === 2 ? 2.4 : 1.2));
      cat.root.rotation.y = W.round === 0 ? 2.5 : W.round === 1 || W.lure === 0 ? Math.PI : W.round === 2 && !lured ? -2.2 : 1.2;
      if (W.ball < 2) {
        const r1 = W.round >= 1 ? 1 : 0;
        const from = r1 ? ballTo[0] : ballAt;
        const to = ballTo[r1];
        const q = clamp(ballK[r1] / (r1 ? 2 : 3), 0, 1);
        ball.position.set(lerp(from[0], to[0], q), lerp(from[1], to[1], q) + Math.sin((ballK[r1] % 1) * Math.PI) * (r1 ? 1.6 : 0.9), lerp(from[2], to[2], q));
        ball.rotation.z += dt * (ballK[r1] % 1 > 0 ? 9 : 0);
      } else {
        ball.position.set(cat.root.position.x + Math.sin(cat.root.rotation.y) * 6.1, 4.2 + Math.sin(t * 7) * 0.12 * (W.round < 3 ? 1 : 0.3), cat.root.position.z + Math.cos(cat.root.rotation.y) * 6.1);
        ball.rotation.z = Math.sin(t * 6) * 0.3;
      }
      // the wave of rug: only there in round three, and back at its start soon after it is left empty
      if (wave.mesh) wave.mesh.visible = W.round >= 2 && W.round < 3 && lured;
      if (L2.owner && W.round === 2 && wave.state.p > 0 && !L2.actors.some((a) => Math.abs(a.y - wave.col.h) < 0.6 && Math.abs(a.pos.z - wave.col.z) < 2.6 && Math.abs(a.pos.x) < 4.6)) wave.state.p = Math.max(0, wave.state.p - dt * 0.45);
      if (W.round === 2 && wave.state.p > 0.96 && L2.owner) {
        W.round = 3;
        L2.say('homama', 'He is asleep. Jingling.', 2200);
      }
      // the slick snail trail
      for (const a of L2.actors) a.surface = a.pos.z < slick.z1 + 1 && a.pos.z > slick.z0 - 1 && Math.abs(a.pos.x) < 8 && a.y < 2 ? 'ice' : null;
      // night into dawn, once they are through the flap
      const lead = host.me;
      const k = clamp((-lead.pos.z - 198) / 54, 0, 1);
      if (Math.abs(k - dawnK) > 0.002) {
        dawnK = k; // each device's own sky, from where its own player is (it used to be shared, and the two fought over it)
        const col = NIGHT.clone().lerp(DAWN, k);
        const sc = L2.ctx.scene;
        sc.background = col;
        if (sc.fog) sc.fog.color.copy(col);
        const env = L2.host.env;
        if (env) {
          env.hemi.intensity = lerp(1.35, 1.5, k);
          env.sun.intensity = lerp(2.2, 2.6, k);
          env.hemi.color.set(k > 0.5 ? '#fff2e0' : '#cfd4ff');
        }
        lights.tv.material.opacity = 0.85 * (1 - k);
        lights.bulbs.material.emissiveIntensity = lerp(1.25, 0.2, k);
      }
    });
  },

  update() {},
};
