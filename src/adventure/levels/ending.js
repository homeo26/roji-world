// The end of Side by Side: the fountain at sunrise, the garden bench, and the credits.
//
// Three places in one short level, walked in order: the fountain's rim, where they lay one keepsake per
// chapter along the stone and ask to remember instead of to be big; the garden bench at full size, dew on
// their shoes, Mishmish asleep with a bell on and the little silver house opened; and the credits walk,
// where the study's monitor rolls the names and the five places show the mark the two left in each.
//
// What is laid on the rim is read from the saved record, so the ending knows what was found: a keepsake
// that was found is its own object, one that was missed is an empty frame.

import * as THREE from 'three';
import '../art/homeward-tools.js';
import * as A from '../art/homeward-art.js';
import * as E from '../art/ending-art.js';
import { KINDS } from '../pieces.js';

const V = new THREE.Vector3();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const CHAPTERS = [
  ['garden', 'The Garden', 'A pressed flower from the bed we planted'],
  ['kitchen', 'The Kitchen', 'The weather in the fridge'],
  ['study', 'The Study', 'A keyboard that typed a love letter'],
  ['bedroom', 'The Bedroom', 'The gift the size of a house'],
  ['home', 'The Long Way Home', 'The cat with a bell on at last'],
];

KINDS.eworld = (L) => {
  const state = { laid: 0, wish: 0, reflect: 0, roll: 0, said: 0 };
  const zero = { ...state };
  return { id: 'eworld', kind: 'eworld', pos: new THREE.Vector3(0, -60, 0), state, reset: () => Object.assign(state, zero), update() {} };
};

export default {
  id: 'ending',
  chapter: 6,
  title: 'The Fountain at Sunrise',
  tagline: 'Side by Side, the ending',
  finds: 'keepsakes',
  tools: { roji: 'penlight', homama: 'magnet' },
  spawn: { roji: [-1.6, 8.9, 5.4], homama: [1.6, 8.9, 5.4] },
  sky: { sky: '#f7c79a', fog: [90, 300], sun: [-26, 10, 24], shadow: 26, intensity: 1.05 },
  camera: { back: 10.5, height: 7 },

  build(L) {
    const ph = L.physics;
    const host = L.host;
    const W = L.piece('eworld').state;
    const solid = (x0, x1, z0, z1, h, extra) => ph.add({ type: 'box', x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: Math.abs(x1 - x0) / 2, hd: Math.abs(z1 - z0) / 2, h, ...extra });
    const round = (x, z, r, h, extra) => ph.add({ type: 'circle', x, z, r, h, ...extra });

    // what the two found across the whole story, from the saved record
    const rec = L.ctx.load?.('progress', null) || {};
    const found = {};
    let total = 0;
    let shown = 0;
    let seen = 0; // seconds this visit has run: nothing sparkles for what was laid before a reload
    for (const [id] of CHAPTERS) {
      const ch = (rec.chapters || {})[id] || {};
      found[id] = (ch.drops || []).length;
      total += found[id];
    }

    // ============================================================ the fountain rim at sunrise
    const fount = A.buildFountain(L, { at: [0, 0, -16], R: 22 });
    L.dress(fount.g);
    L.live(fount.water);
    round(0, -16, 23.4, 7.1, { see: true });
    // the rim: a ring you walk, as one circle of colliders the width of the stone (19.6 to 22.4 from the
    // middle). Fewer, bigger circles left notches a walker dropped through between two of them
    for (let i = 0; i < 80; i++) {
      const a = (i / 80) * Math.PI * 2;
      round(Math.sin(a) * 21, -16 + Math.cos(a) * 21, 1.6, 8.9);
    }
    // the water is water: whoever steps in is back on the rim, not wading across the fountain
    L.hazard({ at: [0, 7.1, -16], size: [39, 39], kind: 'none', round: true, below: 7.9, wet: true });
    // off the front of the fountain there is no garden to land on: back to the flag instead of standing on the sky
    L.hazard({ at: [0, 0, 6], size: [140, 56], kind: 'none', below: 6 });
    L.checkpoint({ at: [0, 8.9, 5.4], name: 'The fountain rim' });
    L.beat({
      at: [0, 8.9, 3],
      r: 4,
      cam: [0, 16, 10],
      lines: [
        ['roji', 'Look down. The water has us full size.'],
        ['homama', 'Holding hands. Like the chalk drawing.'],
        ['roji', 'The wish was granted exactly. Word for word.'],
        ['homama', 'A fountain has no imagination.'],
      ],
      after: (L2) => (W.reflect = 1),
    });
    // the reflection: the two of them full size on the water, for as long as the beat lasts
    const refl = E.buildReflection(L);
    refl.position.set(0, 7.2, -16);
    L.add(L.live(refl));

    // five low stones round the rim, one per chapter: step on one and that keepsake is laid. A stone is a
    // step you walk onto (lower than a jump), solid, with its plate on top
    const pads = [];
    for (const [i, [id, place, line]] of CHAPTERS.entries()) {
      const a = -0.75 + i * 0.37;
      const x = Math.sin(a) * 19.2;
      const z = -16 + Math.cos(a) * 19.2;
      const ped = E.buildPedestal(L, found[id], i);
      ped.position.set(x, 8.9, z);
      L.dress(ped);
      solid(x - 1.7, x + 1.7, z - 1.7, z + 1.7, 8.9 + E.STONE);
      const plate = L.plate({ at: [x, 8.9 + E.STONE, z], r: 1.3, needs: 1 });
      pads.push({ plate, i, id, place, line, ped, x, z });
    }
    L.sign({ at: [-3.9, 8.9, 3.7], text: 'Lay one keepsake on each stone', facing: Math.PI }); // on the rim, between two stones

    // ============================================================ the garden bench, full size
    L.ground({ at: [0, 0.02, -60], size: [90, 80], color: '#86c06a' });
    solid(-44, 44, -98, -24, 0);
    L.dress(E.buildGarden(L), [0, 0, -58]);
    const bench = E.buildBench(L);
    bench.position.set(0, 0, -62);
    L.dress(bench);
    solid(-5.5, 5.5, -63.4, -60.6, 1.5);
    const mish = A.buildCat(L, { at: [4.6, 1.5, -62.6], scale: 1.5, facing: -1.2 });
    const ball = A.makeBall();
    ball.scale.setScalar(0.28);
    L.add(L.live(ball));
    // the way off the rim and down to the bench: the ivy, and the grass path
    L.steps({ from: [0, 8.9, -36.4], to: [0, 0.1, -44], wide: 6, color: A.C.ivy, n: 11 });
    L.checkpoint({ at: [0, 0.1, -50], name: 'The garden bench' });
    L.beat({
      at: [0, 0.1, -57],
      r: 4.2,
      cam: [6, 5, -52],
      lines: [
        ['roji', 'Dew on my shoes. That was a lake an hour ago.'],
        ['homama', 'He has a bell on. I can hear him breathing.'],
      ],
    });
    const locket = E.buildLocket(L);
    locket.position.set(-1.4, 1.75, -61.4);
    L.add(L.live(locket));
    L.beat({
      at: [-1.4, 1.5, -64.6],
      r: 3.4,
      cam: [-1.4, 3.2, -58.6],
      lines: [
        ['roji', 'The square thing. It is thumbnail size again.'],
        ['homama', 'I was waiting for the right morning.'],
        ['roji', 'This one will do.'],
      ],
      after: () => (W.wish = 2),
    });

    // ============================================================ the credits walk
    const mon = E.buildMonitor(L, { total });
    mon.g.position.set(-9, 0, -84);
    L.dress(mon.g);
    L.live(mon.screen);
    solid(-44, 44, -148, -98, 0);
    L.ground({ at: [0, 0.02, -124], size: [90, 56], color: '#8ac46e' });
    L.checkpoint({ at: [0, 0.1, -76], name: 'The credits' });
    L.beat({ at: [0, 0.1, -80], r: 3.8, lines: [['homama', 'The monitor has been on all night.'], ['roji', 'Read it to me while we walk.']] });
    // the five places, each holding the mark the two left in it
    const marks = [
      ['The kitchen', 'A melted ring where the ice stairs stood'],
      ['The study', 'The drawer open an inch'],
      ['The bathroom shelf', 'A towel folded into stairs nobody remembers folding'],
      ['The bedroom', 'Two matching socks on the quilt'],
      ['The path', 'A chalk heart that is still there'],
    ];
    for (const [i, [place, what]] of marks.entries()) {
      const z = -92 - i * 10;
      const x = i % 2 ? 7.5 : -7.5;
      L.dress(E.buildMark(L, i), [x, 0.1, z]);
      L.sign({ at: [x * 0.52, 0.1, z], text: place, full: what, facing: i % 2 ? 0.6 : -0.6 });
    }
    // what was found slides in as a card, what was missed as an empty frame
    for (const [i, [id, place, line]] of CHAPTERS.entries()) {
      const z = -96 - i * 10;
      L.dress(E.buildCard(L, place, found[id] ? line : '', found[id], 3), [i % 2 ? -7.8 : 7.8, 2.4, z]);
    }
    L.beat({
      at: [0, 0.1, -140],
      r: 4,
      cam: [0, 8, -130],
      lines: [
        ['roji', `${total} of 15 keepsakes, and one morning like this.`],
        ['homama', 'Side by side. That is the whole story.'],
      ],
    });
    L.exit({ at: [0, 0.1, -143], r: 2.6, needsBoth: true, text: 'The end' });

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

    // ------------------------------------------------------------ the frame
    L.every((L2, dt, t) => {
      seen += dt;
      // a pedestal keeps what was laid on it, and says its line once
      for (const p of pads) {
        const bit = 1 << p.i;
        // the owner lays it and says the line (which reaches the other device); each device shows its own sparks once
        if (L2.owner && p.plate.state.down && !(W.laid & bit)) {
          W.laid |= bit;
          L2.say(p.i % 2 ? 'homama' : 'roji', found[p.id] ? p.line : `${p.place}. We will come back for that one.`, 2600);
        }
        if (W.laid & bit && !(shown & bit)) {
          shown |= bit;
          if (seen > 1) L2.burst(V.set(p.x, 9.6, p.z), ['#ffe9a8', '#ffffff', '#ffd7e8'], 16); // not for what was laid before a reload
        }
        E.showPedestal(p.ped, !!(W.laid & bit), t);
      }
      const all = W.laid >= 31;
      if (all && !W.wish && L2.owner) {
        W.wish = 1;
        L2.say('roji', 'Not bigger. Just let us remember this.', 3000);
      }
      // the reflection fades up while they stand on the rim and look down
      const want = W.reflect && !W.wish ? 1 : 0;
      refl.visible = refl.scale.x > 0.02;
      const k = clamp(refl.scale.x + (want ? dt * 0.8 : -dt * 1.4), 0.001, 1);
      refl.scale.set(k, 1, k);
      for (const m of refl.children) if (m.material) m.material.opacity = 0.5 * k;
      // Mishmish on the bench arm, asleep, jingling whenever he breathes
      mish.cat.update(dt, t, { nap: 1 });
      ball.position.set(mish.cat.root.position.x + 0.42, 1.74 + Math.sin(t * 1.6) * 0.012, mish.cat.root.position.z + 0.5);
      ball.rotation.z = Math.sin(t * 1.6) * 0.12;
      locket.rotation.y = t * 0.8;
      locket.position.y = 1.75 + Math.sin(t * 1.4) * 0.05;
      // the credits roll on the monitor
      W.roll = (W.roll + dt * 0.035) % 1;
      mon.scroll(W.roll);
    });
  },

  update() {},
};
