// Side by Side, prologue: The Wish. Two to three minutes. Their own garden at dusk, at their own size: the
// path, the fountain, the watering can and the fan left out on the grass. They wish to be closer than ever,
// the water goes silver, and they shrink where they stand. Then the same corner of the garden at the
// height of a thimble, and four short lessons on the way to the can and the fan: jump, jump again in the
// air, call your partner, and be your partner for a moment.
//
// The level runs toward -z (away from the camera). The garden at full size sits at z 3 to -15; the same
// corner at thimble size starts at z -60, so the wish does not rebuild anything: it moves the two.

import * as THREE from 'three';
import * as util from '../../util.js';
import * as A from '../art/garden-art.js';

const Z = -60;
const PATH = [[-2, Z + 5], [-2, Z + 2], [-3, Z - 6], [0, Z - 12], [0, Z - 26], [0, Z - 33], [0, Z - 47], [0, Z - 56], [-3, Z - 62], [0, Z - 68], [0, Z - 86]];
const pathX = (z) => {
  for (let i = 1; i < PATH.length; i++) {
    const a = PATH[i - 1];
    const b = PATH[i];
    if (z <= a[1] && z >= b[1]) return a[0] + ((b[0] - a[0]) * (a[1] - z)) / Math.max(1e-6, a[1] - b[1]);
  }
  return 0;
};
const hides = (x, z) => {
  for (let zz = z - 11; zz <= z + 1.5; zz += 1.5) if (Math.abs(x - pathX(zz)) < 3) return true;
  return false;
};

export default {
  id: 'prologue',
  chapter: 0,
  title: 'The Wish',
  tagline: 'Side by Side, prologue',
  tools: {}, // they find the watering can and the fan at the end of this chapter
  spawn: { roji: [-1.2, 0, 2.4], homama: [1.2, 0, 2.4] },
  sky: { sky: '#f2c4a8', fog: [40, 150], sun: [-9, 16, 14], shadow: 28, intensity: 0.95 },
  camera: { back: 9.2, height: 6.2 },

  build(L) {
    const rnd = util.rng(2203);
    const d = new A.Dress(L);
    const phys = L.physics;
    const solid = (x, z, r, h) => phys.add(h === undefined ? { type: 'circle', x, z, r } : { type: 'circle', x, z, r, h });
    const box = (x, z, hw, hd, h) => phys.add(h === undefined ? { type: 'box', x, z, hw, hd } : { type: 'box', x, z, hw, hd, h });
    const stone = (x, z, r, h) => {
      const half = Math.max(0.5 * h, 0.35);
      const hh = half / 0.6;
      A.pebble(d, rnd, x, z, r * 1.25, hh, h + 0.07 - half - hh * 0.42);
      solid(x, z, r, h);
    };
    const lawn = A.soilTex(L, '#7dbb62', ['#6aa953', '#8fcb70', '#74b25a']);
    A.regroup(L, ['Right behind you.', 'Wait for me!', 'Here I am.']);

    // ================================================================ their own size: the garden at dusk
    A.patch(L, lawn, { at: [0, 0, -5], size: [44, 30], rep: 3, y: 0 });
    for (let i = 0; i < 6; i++) d.put(new THREE.CylinderGeometry(1, 1, 0.08, 14), ['#cfc6b8', '#e6dfcd'], [(i % 2 ? 0.25 : -0.25), 0.02, 1.6 - i * 1.75], rnd() * 3, [1.05, 1, 0.75]);
    // the fountain they wish at: a low rim to stand by, a bowl of water, a column
    A.fountain(d, 0, -11.5, 2.5, 0.75);
    solid(0, -11.5, 2.7, 0.75);
    solid(0, -11.5, 0.5);
    const pond = util.mesh(A.keep(L, new THREE.CircleGeometry(2.3, 28)), A.keep(L, new THREE.MeshStandardMaterial({ color: '#7fd2e8', roughness: 0.15, transparent: true, opacity: 0.85, emissive: '#cfe9ff', emissiveIntensity: 0 })), { cast: false });
    pond.rotation.x = -Math.PI / 2;
    pond.position.set(0, 0.6, -11.5);
    L.add(pond);
    // the lawn, the flowers along the fence, the things left out on the grass
    for (let i = 0; i < 90; i++) {
      const x = (rnd() - 0.5) * 20;
      const z = 4 - rnd() * 18;
      if (Math.abs(x) < 1.5 || Math.hypot(x, z + 11.5) < 3.4) continue;
      A.tuft(d, rnd, x, z, 3, 0.5);
    }
    for (let i = 0; i < 12; i++) {
      const x = (i % 2 ? 1 : -1) * (7.2 + rnd() * 1.2);
      const z = 2.5 - i * 1.45;
      const h = 0.8 + rnd() * 0.6;
      d.put(new THREE.CylinderGeometry(0.03, 0.04, h, 5).translate(0, h / 2, 0), '#4f9a46', [x, 0, z]);
      d.put(new THREE.SphereGeometry(1, 8, 6), [['#ffffff', '#f7c6d9', '#ffe08a'][i % 3], '#ffffff'], [x, h, z], 0, [0.2, 0.09, 0.2]);
      d.put(new THREE.SphereGeometry(1, 6, 5), '#f6c648', [x, h + 0.04, z], 0, 0.08);
    }
    A.bigCan(d, -3.9, -9.6, 0.26, 0.7);
    A.bigFan(d, -3.0, -8.2, 0.26, 0.9);
    A.tap(d, 6.9, -14.2, 0.26);
    A.tube(d, [[6.9, 0.07, -13.9], [6.2, 0.07, -12.4], [7.1, 0.07, -11.2], [6.0, 0.07, -10.2], [6.8, 0.07, -9.2]], 0.07, ['#3f9a62', '#7fd08e'], 24, 6);
    for (let x = -9.5; x <= 9.5; x += 1.02) A.plank(d, x, 0, -15.6, 0.9, 2.1 + ((x * 7) % 1) * 0.15, 0.12, '#c9a070');
    for (const s of [-1, 1]) for (let z = 4; z > -15; z -= 1.02) A.plank(d, s * 9.6, 0, z, 0.12, 2.1, 0.9, '#c9a070');
    box(-9.6, -5, 0.4, 11);
    box(9.6, -5, 0.4, 11);
    box(0, -15.6, 10, 0.4);
    box(0, 5.4, 10, 0.4);
    L.checkpoint({ at: [0, 0, 1.2], name: 'Home garden' });
    L.sign({ at: [-2.8, 0, -1.2], text: 'To the fountain, you two', full: 'Walk to the fountain, the two of you.', facing: 0.5 });
    L.beat({ at: [0, 0, 0.4], r: 3, lines: [['roji', 'One more wish before bed?'], ['homama', 'The fountain is listening.']] });
    L.beat({ at: [0, 0, -3.6], r: 1.8, lines: [['homama', 'I came home and you were deep in a build.'], ['roji', 'I baked at midnight and you were asleep.'], ['homama', 'Same house. Never the same room.']] });
    // The wish: the water turns silver, and they shrink where they stand
    // The moment is the owner's and is shared (`W.s`), so in a room both devices shrink the two and move
    // them together; the three seconds themselves are a clock of each device's own, started when it sees it.
    const W = L.shared('wish', { s: 0 });
    let started = false;
    let shrink = 0;
    let silver = 0;
    L.beat({
      at: [0, 0, -8.2],
      r: 2.2,
      cam: [0, 0.6, -9.7],
      lines: [['roji', 'I wish we were closer than ever.'], ['homama', 'Closer than ever. Both of us.'], ['roji', 'The water is going all silver...']],
      after(L2) {
        if (L2.owner) W.s = 1;
      },
    });
    L.every((L2, dt) => {
      const h = L2.host;
      if (h.beatCam && !shrink) silver = Math.min(1, silver + dt * 0.18);
      pond.material.emissiveIntensity = silver * 1.4;
      // not for a device that joins or reloads with the two already past the fountain
      if (W.s > 0 && !started) {
        started = true;
        if (!(h.far > 0) && L2.actors.some((a) => a.pos.z > -30)) {
          shrink = 3;
          L2.burst(new THREE.Vector3(0, 1.4, -11.5), ['#ffffff', '#cde9ff', '#ffd98a'], 60);
          L2.ctx.sound?.ui('win');
        }
      }
      if (shrink <= 0) return;
      shrink -= dt;
      const k = Math.max(0.1, shrink / 3);
      for (const a of L2.actors) {
        a.kid.root.scale.setScalar(k);
        a.vel.set(0, 0, 0);
      }
      if (shrink > 0) return;
      shrink = 0;
      for (const a of L2.actors) a.kid.root.scale.setScalar(1);
      h.at(L2.checkpoints[1]);
      L2.burst(new THREE.Vector3(-2, 1, Z + 2), ['#ffffff', '#cde9ff', '#ffd98a'], 40);
    });

    // ================================================================ a thimble tall: the same corner
    A.patch(L, lawn, { at: [0, 0, Z - 44], size: [90, 112], rep: 7, y: 0 });
    for (let i = 1; i < PATH.length; i++) {
      const a = PATH[i - 1];
      const b = PATH[i];
      const n = Math.max(1, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / 2.4));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        d.put(new THREE.CylinderGeometry(1, 1, 0.05, 14), ['#a17a55', '#b58d66'], [a[0] + (b[0] - a[0]) * t + (rnd() - 0.5) * 0.5, 0, a[1] + (b[1] - a[1]) * t], rnd() * 3, [2.3 + rnd() * 0.5, 1, 2 + rnd() * 0.5]);
      }
    }
    box(-15, Z - 44, 1.6, 54);
    box(15, Z - 44, 1.6, 54);
    box(0, Z + 6.5, 16, 1);
    box(0, Z - 92, 16, 1);
    // the fountain they were standing at, now a cliff on their right
    A.fountain(d, 31, Z - 4, 20, 3.2);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI - 0.7 + (i / 8) * 1.4;
      solid(31 + Math.cos(a) * 19.6, Z - 4 + Math.sin(a) * 19.6, 2, 3.2);
    }
    const keepOut = (x, z) => Math.hypot(x - 31, z - (Z - 4)) < 22.5 || (z < Z - 13 && z > Z - 15.6) || (z < Z - 15.6 && z > Z - 19.6 && Math.abs(x) < 4) || (Math.abs(x) < 9 && z < Z - 75) || (z < Z - 53 && z > Z - 66 && Math.abs(x) < 9);
    for (let z = Z + 6; z > Z - 90; z -= 1.15) {
      for (let k = 0; k < 2; k++) {
        const x = (rnd() - 0.5) * 30;
        if (keepOut(x, z) || Math.abs(x - pathX(z)) < 1.9) continue;
        if (!hides(x, z) && rnd() < 0.8) A.tuft(d, rnd, x, z, 4 + ((rnd() * 3) | 0), 4.6 + rnd() * 3.2);
        else if (rnd() < 0.5) A.clover(d, rnd, x, z, 0.8 + rnd() * 0.9);
        else if (rnd() < 0.5) A.pebble(d, rnd, x, z, 0.3 + rnd() * 0.5, 0.3 + rnd() * 0.4);
        else A.tuft(d, rnd, x, z, 3, 0.9);
      }
      A.tuft(d, rnd, -13.5 - rnd() * 3, z, 3, 6 + rnd() * 3);
      if (!keepOut(14.5, z)) A.tuft(d, rnd, 13.5 + rnd() * 3, z, 3, 6 + rnd() * 3);
    }
    A.flower(d, rnd, -10, Z - 8, 7, '#ffffff');
    A.flower(d, rnd, 10, Z - 30, 8, '#f7c6d9');
    A.flower(d, rnd, -11, Z - 40, 7.5, '#ffe08a');
    L.checkpoint({ at: [-2, 0, Z + 2], name: 'A thumb tall' });
    L.beat({ at: [-2, 0, Z + 1.6], r: 3, lines: [['homama', 'Roji... everything got so big.'], ['roji', 'No. We got small. Closer than ever, it said.'], ['homama', 'Then we walk home. It is only the garden.']] });

    // 1: jump. A trickle from the fountain crosses the way; then a wider one with a stone in the middle.
    A.water(L, { at: [0, 0, Z - 14.3], size: [27, 1.9], round: false });
    A.water(L, { at: [0, 0, Z - 37.2], size: [27, 4.2], round: false });
    stone(0.3, Z - 37.2, 0.9, 0.45);
    L.sign({ at: [2.8, 0, Z - 10.6], text: 'Jump the trickle', full: 'A trickle of water. Jump it.', facing: -0.5 });

    // 2: jump again in the air. A root too tall for one jump, and a wider trickle with two stones in it.
    A.tube(d, [[-16, 0.6, Z - 22.4], [-7, 0.9, Z - 21.8], [0, 0.85, Z - 22], [7, 0.9, Z - 21.8], [16, 0.6, Z - 22.3]], 0.86, ['#8a6239', '#b89468'], 30, 10);
    box(0, Z - 22, 15, 0.65, 1.7);
    L.sign({ at: [-2.8, 0, Z - 19.2], text: 'Jump again in the air', full: 'Too tall for one jump. Jump again in the air.', facing: 0.4 });
    A.keepsake(L, L.collect({ at: [3, 2.5, Z - 22] }), 'button');
    L.checkpoint({ at: [0, 0, Z - 25.6], name: 'Over the root' });

    // 3: call. A gate that lifts when the pad is pressed, and stays up.
    const fence = (z, gapX) => {
      for (const y of [0.6, 1.5]) {
        A.tube(d, [[-15, y, z], [-8, y + 0.1, z - 0.1], [gapX - 1.7, y, z]], 0.2, ['#9d6b3f', '#c9a070'], 10, 6);
        A.tube(d, [[gapX + 1.7, y, z], [9, y + 0.1, z - 0.1], [15, y, z]], 0.2, ['#9d6b3f', '#c9a070'], 10, 6);
      }
      for (const x of [-12, -8, -4.5, gapX - 1.7, gapX + 1.7, 5.5, 9, 12.5]) d.put(new THREE.CylinderGeometry(0.22, 0.26, 2.2, 7).translate(0, 1.1, 0), ['#8a6239', '#c9a070'], [x, 0, z]);
      box((gapX - 1.7 - 15.4) / 2, z, (gapX - 1.7 + 15.4) / 2, 0.3);
      box((gapX + 1.7 + 15.4) / 2, z, (15.4 - gapX - 1.7) / 2, 0.3);
    };
    fence(Z - 33, 0);
    const pad = L.plate({ at: [-4.6, 0, Z - 30.4], r: 0.9, label: 'Pad' });
    const gate1 = L.door({ at: [0, 0, Z - 33], size: [3.3, 2.1, 0.35], latch: true, on: () => !!pad.state.down, color: '#b98a58' });
    L.sign({ at: [3.2, 0, Z - 30], text: 'Call your partner onto the pad', full: 'The pad lifts the gate. Call your partner onto it.', facing: -0.5 });
    L.beat({ at: [0, 0, Z - 29], r: 2.4, lines: [['roji', 'A pad and a gate. One of us stands, one of us walks.'], ['homama', 'Call me, and I will stand.']] });

    // 4: swap. Her pad is up on a stone the follower cannot climb, so you have to be her.
    fence(Z - 44, 0);
    stone(4.4, Z - 41.6, 1.4, 1.75);
    stone(7.3, Z - 43.0, 1.2, 2.6);
    const hers = L.plate({ at: [4.4, 1.75, Z - 41.6], r: 0.9, color: '#f3a7c4', label: 'Pad up the stone' });
    hers.assist = false; // up a stone the partner will not climb: one of you has to go up there
    L.door({ at: [0, 0, Z - 44], size: [3.3, 2.1, 0.35], latch: true, on: () => !!hers.state.down, color: '#e7a0b8' });
    // A phone has no Tab key: there the button is called Swap. When Homama is the one being played she
    // climbs it herself, and in a room nobody can swap at all, so the sign and the two lines say what is true.
    const swapKey = document.body.classList.contains('touch') ? 'Swap' : 'Tab';
    const inRoom = !!L.host.net;
    L.sign({ at: [-2.6, 0, Z - 40.4], text: 'One of you has to climb', full: inRoom ? 'That pad is up a stone. Calling will not do. One of you has to climb.' : `That pad is up a stone. Calling will not do. ${swapKey} swaps who you are.`, facing: 0.4 });
    const asRoji = [['roji', 'That pad is up on a stone. Calling will not get you up there.'], ['homama', `Then press ${swapKey} and be me. I am the better climber.`]];
    const asHomama = [['roji', 'That pad is up on a stone. I cannot get up there.'], ['homama', `Then I will climb it. And ${swapKey} makes you me, any time.`]];
    const together = [['roji', 'That pad is up on a stone.'], ['homama', 'Leave it to me. I am the better climber.']];
    const swapBeat = L.beat({ at: [0, 0, Z - 40.6], r: 2.2, lines: inRoom ? together : asRoji });
    L.every(() => {
      if (swapBeat.done) return;
      const h = L.host;
      // with the partner here on their own device there is no Swap: the two lines say so (duo, wave 5)
      swapBeat.lines = h.net && h.net.live ? together : h.me && h.me.who === 'homama' ? asHomama : asRoji;
    });
    A.keepsake(L, L.collect({ at: [7.3, 3.4, Z - 43.0] }), 'marble');
    L.checkpoint({ at: [0, 0, Z - 47.4], name: 'Through both gates' });

    // 5: side by side. Two pads, one each, both at once.
    fence(Z - 52.4, 0);
    const left = L.plate({ at: [-4.6, 0, Z - 49.8], r: 0.9, label: 'One each' });
    const right = L.plate({ at: [4.6, 0, Z - 49.8], r: 0.9, label: 'One each' });
    const gate3 = L.door({ at: [0, 0, Z - 52.4], size: [3.3, 2.1, 0.35], latch: true, on: () => !!left.state.down && !!right.state.down, color: '#b98a58' });
    // A gate that is up for good no longer needs anybody on its pad: with Call left on, the partner used to
    // stand on the first pad for ever while the player walked on.
    L.every(() => {
      pad.assist = !gate1.state.l;
      left.assist = right.assist = !gate3.state.l;
    });
    L.sign({ at: [0, 0, Z - 50.6], text: 'Two pads. One each.', full: 'Two pads. One each, both at once.' });
    L.beat({ at: [0, 0, Z - 48.6], r: 2.2, lines: [['homama', 'Two pads this time.'], ['roji', 'One each. On three.']] });

    // 6: patience. A stone stair up to a ledge, with the last step a double jump, and a keepsake on top.
    stone(-7.4, Z - 57.6, 2.2, 3.4);
    stone(-4.6, Z - 56.2, 1.5, 1.1);
    stone(-5.9, Z - 57.0, 1.3, 2.0);
    A.keepsake(L, L.collect({ at: [-7.4, 4.3, Z - 57.6] }), 'bell');
    L.sign({ at: [2.4, 0, Z - 54.4], text: 'Something shines up there', full: 'Something is shining up on that stone.', facing: -0.5 });
    L.beat({ at: [0, 0, Z - 54], r: 2.2, lines: [['roji', 'Something is shining up there.'], ['homama', 'Two small steps and one big jump. Go on.']] });

    // 7: the sinking leaves. Three leaves across the last of the trickle: they tip a moment after you land.
    A.water(L, { at: [0, 0, Z - 66, ], size: [27, 6.2], round: false });
    for (const [x, z] of [[-1.4, Z - 63.9], [-3.2, Z - 65.9], [-2.0, Z - 68.0]]) {
      const f = L.faller({ at: [x, 0.45, z], size: [1.7, 0.25, 1.7], hold: 1.1, back: 2.4 });
      f.mesh.material = L.gardenPaint;
      f.mesh.geometry = A.keep(L, (() => {
        const g = new A.Dress(null);
        g.put(new THREE.SphereGeometry(1, 14, 6), ['#4f9a46', '#a3dc78'], [0, 0, 0], 0.4, [1.05, 0.16, 0.85]);
        return g.merge();
      })());
    }
    L.sign({ at: [1.8, 0, Z - 61.8], text: 'Tippy leaves. Keep moving.', full: 'The leaves tip. Keep going, do not stand still.', facing: -0.4 });
    L.checkpoint({ at: [0, 0, Z - 70.4], name: 'Over the leaves' });
    L.beat({ at: [0, 0, Z - 70], r: 2.2, lines: [['homama', 'They tip the moment you stand still.'], ['roji', 'Then we do not stand still.']] });

    // the watering can and the fan, as big as buildings, and two small ones left out on a leaf
    A.bigCan(d, -6.2, Z - 82.4, 1.5, 0.5);
    solid(-6.2, Z - 82.4, 2.5);
    A.bigFan(d, 6.4, Z - 83.4, 1.5, -0.5);
    d.put(new THREE.SphereGeometry(1, 16, 6), ['#4f9a46', '#a3dc78'], [0, 0.02, Z - 80.4], 0.3, [2.4, 0.1, 1.7]);
    A.bigCan(d, -0.7, Z - 80.4, 0.17, 0.6);
    A.bigFan(d, 0.8, Z - 80.2, 0.16, -0.4);
    L.beat({
      at: [0, 0, Z - 77.6],
      r: 2.6,
      cam: [0, 0.6, Z - 79.6],
      lines: [['roji', 'My watering can. It is a water tower.'], ['homama', 'And two small ones on a leaf. The fountain packed for us.'], ['roji', 'A can for me, a fan for you.'], ['homama', 'Side by side, then. All the way home.']],
    });
    L.exit({ at: [0, 0, Z - 85.4], r: 2.7, needsBoth: true });

    d.flush();
    A.lean(L);
  },
};
