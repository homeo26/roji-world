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

const V = new THREE.Vector3();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;

// the chapter's own numbers, as one piece, so the host sends them with the rest
KINDS.hworld = (L) => {
  const state = { spin: 0, arm: 0, armIn: 0, ball: 0, round: 0, groom: 0, tail: 0, wave: 0, waveOn: 0, tip: 0, cork: 0, bead: 0, moth: 0, mothX: 0, mothY: 0, mothZ: 0, key: 0, keyY: 0, lock: 0, flap: 0, dawn: 0, said: 0, said2: 0 };
  const zero = { ...state };
  return { id: 'hworld', kind: 'hworld', pos: new THREE.Vector3(0, -60, 0), state, reset: () => Object.assign(state, zero), update() {} };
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
    L.sign({ at: [-4.6, 0.2, -4.6], text: 'Light makes glow paint solid. Metal comes to the magnet.' });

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
    const ballTo = [[13.6, 0.75, -86.2], [7.6, 4.0, -93.1]];
    const ballMetal = L.piece('metal', {
      at: [3.2, 0.7, -89],
      to: ballTo[0],
      mesh: ball,
      n: 2,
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
        if (p.state.n >= 2) {
          W.round = 1;
          W.ball = 1;
          L2.say('roji', 'He is off after the ball. Run!', 2300);
        }
      },
    });
    // round two: the same ball, hooked onto his collar ring between tail sweeps
    const collarMetal = L.piece('metal', {
      at: ballTo[0],
      to: ballTo[1],
      mesh: ball,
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
    L.checkpoint({ at: [-3, 0.2, -97.6], name: 'Past the first paw' });
    L.beat({ at: [0, 0.2, -99], r: 3.2, lines: [['homama', 'He is in the sunroom doorway. Of course he is.']] });
    // the doorway he plants himself in, and the tail that sweeps it like a boom
    L.dress(A.buildDoorway(L), [0, 0, -103.5]);
    solid(-17, -8.4, -104.4, -102.6, undefined, { top: 9 });
    solid(8.4, 17, -104.4, -102.6, undefined, { top: 9 });
    const tail = A.makePaw();
    tail.scale.set(1.3, 1, 2.6);
    L.add(L.live(tail));
    L.beat({ at: [0, 0.2, -108.6], r: 3.2, lines: [['roji', 'He flopped over. That is the dangerous one.']] });
    L.checkpoint({ at: [0, 0.2, -110], name: 'Through the doorway' });
    // round three: the pounce sends a wave down the rug and the two surf it
    const wave = L.mover({
      path: [
        [0, 0.55, -111.6],
        [0, 0.55, -126.4],
      ],
      size: [8.4, 0.7, 4.4],
      speed: 3.1,
      color: A.C.tuft,
      drive: (L2) => (W.round >= 2 && L2.actors.some((a) => Math.abs(a.y - 0.95) < 0.5 && Math.abs(a.pos.x) < 4.6 && Math.abs(a.pos.z - (-111.6 - (wave ? wave.state.p : 0) * 14.8)) < 2.6) ? 1 : 0),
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
    // up the near leg on two glow stars
    for (const [i, y] of [1.6, 3.2].entries()) L.piece('glow', { at: [-8.4, y, -130.4], size: 1.05, name: `leg star ${i + 1}`, range: 5 });
    solid(-10.4, -6.4, -131.4, -129.4, -40);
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
    solid(-16.7, -9.3, -172, -150, 3.4);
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

    // ============================================================ 4. the watering can and the cork
    const saucer = A.buildSaucer(L, { at: [9, 0.2, -176] });
    L.dress(saucer.g);
    L.live(saucer.water);
    const can = A.makeCan();
    can.g.position.set(9.4, 12.6, -183);
    L.add(L.live(can.g));
    // the high shelf the can stands on, and the potting shelf the cork lifts you to
    solid(3.4, 17, -190, -178, 12.6);
    solid(3.4, 17, -199, -176.4, 7.4); // the potting shelf itself
    L.beat({ at: [4, 0.2, -172.4], r: 3.4, lines: [['homama', 'Chapter one called. Tip the can, raise the cork.']] });
    L.piece('metal', {
      at: [9.4, 12.6, -181.6],
      name: 'watering can',
      label: 'Pull the handle',
      range: 5.4,
      high: 14,
      on: (p, L2) => {
        W.tip = 0.001;
        L2.say('homama', 'Pouring. Mind your shoes.', 2200);
      },
      reset: () => (W.tip = 0),
    });
    const cork = A.makeCork();
    cork.position.set(9, 1.1, -176);
    L.add(L.live(cork));
    const corkLift = L.mover({
      path: [
        [9, 1.1, -176],
        [9, 7.45, -176],
      ],
      size: [3, 0.5, 3],
      speed: 1.5,
      color: A.C.cork,
      drive: (L2) => {
        if (W.tip < 0.35) return 0;
        const riders = L2.actors.filter((a) => !(a.respawn > 0) && Math.hypot(a.pos.x - 9, a.pos.z + 176) < 2.1 && a.y > 0.8 && a.y < 8.4).length;
        return riders > 1 ? 0 : 1; // one at a time: two aboard and the cork sits in the water
      },
    });
    corkLift.mesh.visible = false; // the cork itself is the platform you see
    L.every((L2, dt) => {
      if (L2.owner && W.tip > 0 && W.tip < 1) W.tip = Math.min(1, W.tip + dt / 3.4);
      can.g.rotation.x = W.tip * 1.25;
      saucer.water.scale.setScalar(0.5 + W.tip * 0.5);
      cork.position.set(9, lerp(1.1, 7.45, corkLift.state.p) + 0.1, -176);
      cork.visible = true;
    });
    // the shelf's stripe: the only footing where the cork arrives, and the lever beyond it
    L.piece('glow', {
      at: [6.2, 7.5, -174.6],
      shape: 'slab',
      size: [3.2, 3],
      tint: 'green',
      name: 'shelf stripe',
      label: 'Light the shelf stripe',
      range: 4.4,
      want: () => host.me.y > 5.5 && host.me.pos.z > -180,
    });
    const bead = L.lever({ at: [10.6, 7.4, -180.4], label: 'Drop the bead chain' });
    const beadG = A.makeBeadChain();
    beadG.position.set(13.2, 7.4, -176.6);
    beadG.visible = false;
    L.add(L.live(beadG));
    L.piece('metal', {
      anchor: true,
      at: [13.2, 3.4, -176.6],
      perch: [13.2, 7.5, -176.6],
      latch: true,
      name: 'bead chain',
      label: 'Climb the chain',
      range: 4.4,
      high: 9,
      live: () => !!bead.state.on,
      want: () => !!bead.state.on,
      on: (p, L2) => once(64, 'homama', 'Bead chain. Up I go.', 2200),
    });
    L.checkpoint({ at: [7.4, 7.4, -180.4], name: 'The potting shelf' });

    // ============================================================ 5. the moth, the key and the cat flap
    const flap = A.buildFlap(L, { at: [0, 7.4, -200] });
    L.dress(flap.g);
    L.live(flap.flap);
    solid(-18, -4.2, -205, -199, undefined, { top: 15 }); // the wall, either side of the hole
    solid(4.2, 18, -205, -199, undefined, { top: 15 });
    solid(-4.2, 4.2, -201, -199, 7.4); // the inner lip of the hole: a step up, and a wall below
    L.zone({ x0: -4.2, x1: 4.2, z0: -205, z1: -201, below: 6.8 }); // the tunnel, while it is dark
    const flapCol = { type: 'box', x: 0, z: -200, hw: 4.2, hd: 1, top: 14.8 }; // the flap itself, shut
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
      perch: [4.4, 7.5, -197.4],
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
          if (key.position.y < 6.4) {
            W.key = 0; // it landed on the tiles; the moth can knock it off again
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
      else if (W.key === 1) key.position.y = Math.max(5.6, 11.3 - 11 * W.keyY * W.keyY);
      else key.position.set(lerp(key.position.x, 3.1, 0.12), lerp(key.position.y, 8.9, 0.12), lerp(key.position.z, -198.9, 0.12));
      key.rotation.z = W.key >= 2 ? lerp(key.rotation.z, W.lock * 1.6, 0.1) : key.rotation.z + (W.key === 1 ? dt * 6 : 0);
      flap.flap.rotation.x = -W.flap * 1.3;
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
    for (const [i, z] of [-221, -235].entries()) {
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
    L.beat({ at: [0, 1.1, -216], r: 3.2, lines: [['roji', 'Someone drew us on this stone. In chalk.']] });
    // the slick stretch: a snail trail over the stones, with brass tacks along the fence
    const slick = { x0: -8, x1: 8, z0: -268, z1: -246 };
    L.zone({ ...slick, below: 0.7 });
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
        range: 6.4,
        high: 7,
        want: () => host.me.pos.z > z - 7 && host.me.pos.z < z + 7,
        on: (p, L2) => once(256, 'homama', 'Tack to tack. Do not look down.', 2200),
      });
      solid(-10.4, -8.4, z - 1, z + 1, 5.7);
    }
    // the chalk above the trail: Roji's route over the same stretch
    for (const z of [-252, -259, -266]) {
      L.piece('glow', {
        at: [4.2, 1.5, z],
        shape: 'disc',
        size: 2.8,
        tint: 'chalk',
        name: 'chalk over the trail',
        label: 'Light the chalk',
        range: 6.2,
        want: () => host.me.pos.z > z - 6 && host.me.pos.z < z + 8,
      });
    }
    L.checkpoint({ at: [0, 1.1, -270.4], name: 'Past the snail trail' });
    // the last stone, the chalk heart, and the keepsake you stand on it to reach
    L.dress(A.makeStone(L, { r: 5 }), [0, 0, -275]);
    round(0, -275, 4.8, 1.1);
    L.piece('glow', {
      at: [0, 2.6, -276.6],
      shape: 'heart',
      size: 1.5,
      tint: 'chalk',
      name: 'chalk heart',
      label: 'Light the heart',
      range: 5,
      hold: 6,
    });
    const kHeart = L.collect({ at: [0, 3.9, -276.6], kind: 'keepsake', name: 'chalk heart' });
    A.keepsakeMesh(L, kHeart, 'heart');

    // ============================================================ the fountain, and the way up the ivy
    const fount = A.buildFountain(L, { at: [0, 0, -302], R: 22 });
    L.dress(fount.g);
    L.live(fount.water);
    round(0, -302, 23.4, 7.1, { see: true });
    L.steps({ from: [0, 1.1, -279], to: [0, 8.2, -283.4], wide: 5.4, color: A.C.ivy, n: 9 });
    solid(-6, 6, -286.4, -282.4, 8.9);
    L.beat({
      at: [0, 8.9, -284.4],
      r: 3.6,
      cam: [0, 15, -272],
      lines: [
        ['homama', 'The fountain. Where we asked for this.'],
        ['roji', 'I would ask again. Smaller print, maybe.'],
      ],
    });
    L.exit({ at: [0, 8.9, -285.6], r: 2.4, needsBoth: true, text: 'Together' });

    // ------------------------------------------------------------ the paws, the tail and the wave
    L.every((L2, dt, t) => {
      const groom = W.groom > 0;
      if (L2.owner && W.groom > 0) W.groom = dazzle.lit ? 1 : 0;
      // round one: three paws swiping across the rug, still while he grooms
      const on1 = W.round === 0;
      for (const [i, paw] of paws.entries()) {
        const live = (i < 2 && on1) || (i === 2 && W.round === 2);
        paw.visible = live;
        if (!live) continue;
        const ph2 = t * (groom ? 0 : 0.8) + i * 2.1;
        const x = Math.sin(ph2) * 9;
        const z = i === 2 ? -116 - Math.cos(ph2 * 0.7) * 6 : -89.4 - i * 5.4;
        // while he grooms, the paws lift away: that is what the three seconds are for
        paw.position.set(x, 1.6 + Math.abs(Math.cos(ph2)) * 1.2 + (groom ? 7 : 0), z);
        if (groom) continue;
        paw.rotation.y = Math.sin(ph2) * 0.5;
        // a paw sends you tumbling: it is a knock, never a loss
        for (const a of L2.actors) if (!(a.respawn > 0) && a.y < 2.6 && Math.hypot(a.pos.x - x, a.pos.z - z) < 2.9) L2.sendBack(a);
      }
      // round two: the tail sweeping the doorway like a boom
      const on2 = W.round === 1;
      tail.visible = on2;
      if (on2 && !groom) {
        W.tail = (W.tail + dt * (groom ? 0.18 : 0.62)) % (Math.PI * 2);
        const x = Math.sin(W.tail) * 10;
        tail.position.set(x, 1.4, -101);
        tail.rotation.y = Math.cos(W.tail) * 0.6;
        for (const a of L2.actors) if (!(a.respawn > 0) && a.y < 2.4 && Math.hypot(a.pos.x - x, a.pos.z + 101) < 2.6) L2.sendBack(a);
      }
      // Mishmish himself: sitting, then after the ball, flopped and asleep
      const cat = mish.cat;
      const want = W.round === 0 ? { sit: 1, look: Math.sin(t * 0.6) * 0.5, happy: groom ? 1 : 0 } : W.round === 1 ? { sit: 1, look: Math.sin(t) * 0.7, happy: groom ? 1 : 0 } : W.round === 2 ? { crouch: 1, happy: 1, look: 0.2 } : { nap: 1 };
      cat.update(dt, t, want);
      const cz = W.round === 0 ? -94 : W.round === 1 ? -104.6 : W.round === 2 ? -112 : -112;
      const cx = W.round === 0 ? 7 : W.round === 1 ? 0 : -6.5;
      cat.root.position.x += (cx - cat.root.position.x) * Math.min(1, dt * 1.2);
      cat.root.position.z += (cz - cat.root.position.z) * Math.min(1, dt * 1.2);
      cat.root.rotation.y = W.round === 0 ? 2.5 : W.round === 1 ? Math.PI : 1.2;
      if (W.ball >= 2) {
        ball.position.set(cat.root.position.x + Math.sin(cat.root.rotation.y) * 6.1, 4.2 + Math.sin(t * 7) * 0.12 * (W.round < 3 ? 1 : 0.3), cat.root.position.z + Math.cos(cat.root.rotation.y) * 6.1);
        ball.rotation.z = Math.sin(t * 6) * 0.3;
      }
      // the wave of rug: only there in round three
      if (wave.mesh) wave.mesh.visible = W.round >= 2 && W.round < 3;
      if (W.round === 2 && wave.state.p > 0.96 && L2.owner) {
        W.round = 3;
        L2.say('homama', 'He is asleep. Jingling.', 2200);
      }
      // the slick snail trail
      for (const a of L2.actors) a.surface = a.pos.z < slick.z1 + 1 && a.pos.z > slick.z0 - 1 && Math.abs(a.pos.x) < 8 && a.y < 2 ? 'ice' : null;
      // night into dawn, once they are through the flap
      const lead = host.me;
      const k = clamp((-lead.pos.z - 198) / 54, 0, 1);
      if (Math.abs(k - W.dawn) > 0.002) {
        W.dawn = k;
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
