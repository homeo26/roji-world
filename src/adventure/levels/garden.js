// Side by Side, chapter 1: The Garden. Their own garden at a thimble's height, from the lawn to the cat
// flap. Roji carries the watering can (sprouts grow into leaves to stand on, buds open, thirsty things
// perk up); Homama carries the hand fan (pinwheels and sails turn, dandelion down flies, sleepers wake).
//
// Six stretches, running toward -z (away from the camera):
//   1 the lawn          a forest of grass; the dew pool: she fans the pinwheel that pulls a leaf out over
//                       the water, he rides it and grows the leaves that make the crossing
//   2 the flower bed    a tulip opened into a springboard, then the daisy: he grows its leaves into steps,
//                       she blows him to the flower on a puff of down, he grows the last leaf for her
//   3 the leaking tap   drops to dodge; she blows the bottle-cap raft across the stream with him on it,
//                       he stands on the kink in the hose and the stream stops for her
//   4 the vegetables    a snail asleep in the only gap: she wakes it with a breeze, he wets the lettuce
//   5 the fountain      he waters the dandelion clock, she blows its seed loose, and the two ride it over
//                       the fountain basin (the set piece)
//   6 the doorstep      a leaf up the step, two ends of the doormat pressed at once, Mishmish's paw in
//                       the middle, and the cat flap into the kitchen
//
// Everything painted is merged by garden-art.js, so a stretch of lawn costs two draw calls.

import * as THREE from 'three';
import * as util from '../../util.js';
import * as A from '../art/garden-art.js';

// The middle of the way through, [x, z], for laying the soil path and keeping tall grass out of the view
const PATH = [
  [0, 4], [0, -2.6], [0, -5.6], [1.2, -9.6], [1.2, -12], [0, -15.5], [0, -28.5], [0, -31], [3, -38], [0, -44], [0, -50], [-6, -56], [-9.6, -59.9],
  [3, -70], [0, -81.8], [0, -88], [-4.5, -96.4], [2, -103], [2, -112.5], [-3, -115], [0, -118], [0, -128], [0, -136], [0, -141],
  [0, -146], [0, -156], [0, -166], [0, -177], [2.3, -228.2], [6.4, -233.5], [0, -237], [-1, -238], [-2, -246], [-2, -247.6], [0, -253], [0, -272],
];
const pathX = (z) => {
  for (let i = 1; i < PATH.length; i++) {
    const a = PATH[i - 1];
    const b = PATH[i];
    if (z <= a[1] && z >= b[1]) return a[0] + ((b[0] - a[0]) * (a[1] - z)) / Math.max(1e-6, a[1] - b[1]);
  }
  return 0;
};
// Tall things must not stand between the camera and the two, which looks down the level from 10 m behind
const hides = (x, z) => {
  for (let zz = z - 11; zz <= z + 1.5; zz += 1.5) if (Math.abs(x - pathX(zz)) < 3) return true;
  return false;
};

export default {
  id: 'garden',
  chapter: 1,
  title: 'The Garden',
  tagline: 'Side by Side, chapter 1',
  tools: { roji: 'can', homama: 'fan' },
  spawn: { roji: [-1.1, 0, 2.2], homama: [1.1, 0, 2.2] },
  sky: { sky: '#bfe7f0', fog: [46, 150], sun: [-10, 20, 13], shadow: 30 },
  camera: { back: 9.6, height: 6.6 },

  build(L) {
    const rnd = util.rng(1107);
    const d = new A.Dress(L);
    const phys = L.physics;
    const solid = (x, z, r, h) => phys.add(h === undefined ? { type: 'circle', x, z, r } : { type: 'circle', x, z, r, h });
    const box = (x, z, hw, hd, h) => phys.add(h === undefined ? { type: 'box', x, z, hw, hd } : { type: 'box', x, z, hw, hd, h });
    // A stone to stand on: the picture and the collider together
    const stone = (x, z, r, h, y = 0) => {
      const half = Math.max(0.5 * (h - y), 0.35);
      const hh = half / 0.6;
      A.pebble(d, rnd, x, z, r * 1.25, hh, h + 0.07 - half - hh * 0.42);
      solid(x, z, r, h);
    };
    const leafPad = (x, y, z, r, stalkFrom = null) => {
      d.put(new THREE.SphereGeometry(1, 14, 6), ['#4f9a46', '#a3dc78'], [x, y - 0.1, z], rnd() * 6, [r * 1.15, 0.13, r * 0.95]);
      if (stalkFrom) A.tube(d, [stalkFrom, [(stalkFrom[0] + x) / 2, (stalkFrom[1] + y) / 2 - 0.3, (stalkFrom[2] + z) / 2], [x, y - 0.15, z]], 0.1, '#4f9a46', 8, 6);
    };

    // ---------------------------------------------------------------- the ground, the way, the edges
    const lawn = A.soilTex(L, '#7dbb62', ['#6aa953', '#8fcb70', '#74b25a']);
    const soil = A.soilTex(L, '#a17a55');
    const loam = A.soilTex(L, '#7a5a42', ['#6b4d37', '#8a6950', '#5f432f']);
    const stoneT = A.soilTex(L, '#d6cdbd', ['#c9bfae', '#e2dacb', '#bfb5a4']);
    A.patch(L, lawn, { at: [0, 0, -136], size: [110, 300], rep: 7, y: 0 });
    for (let i = 1; i < PATH.length; i++) {
      const a = PATH[i - 1];
      const b = PATH[i];
      if (b[1] < -44 && b[1] > -86) continue; // the flower bed has its own soil
      if (b[1] < -178 && b[1] > -230) continue; // the fountain
      const n = Math.max(1, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / 2.4));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        d.put(new THREE.CylinderGeometry(1, 1, 0.05, 14), ['#a17a55', '#b58d66'], [a[0] + (b[0] - a[0]) * t + (rnd() - 0.5) * 0.5, 0.0, a[1] + (b[1] - a[1]) * t], rnd() * 3, [2.3 + rnd() * 0.5, 1, 2 + rnd() * 0.5]);
      }
    }
    box(-15, -136, 1.6, 150);
    box(15, -136, 1.6, 150);
    box(0, 7.5, 16, 1);
    // The lawn as a forest: tufts as tall as trees wherever they do not hide the two, clover and stones below
    const keepOut = (x, z) => (z < -14.5 && z > -29.5 && Math.abs(x) < 12.4) || (z < -44 && z > -87) || (z < -103.5 && z > -112.5) || Math.hypot(x, z + 206) < 22.6 || (z < -172 && z > -180 && Math.abs(x) < 4) || (z < -226 && z > -237.5 && x > -0.5 && x < 9.5) || z < -247;
    for (let z = 6; z > -250; z -= 1.15) {
      for (let k = 0; k < 2; k++) {
        const x = (rnd() - 0.5) * 30;
        const far = Math.abs(x - pathX(z));
        if (keepOut(x, z) || far < 1.9) continue;
        if (!hides(x, z) && rnd() < 0.8) A.tuft(d, rnd, x, z, 4 + ((rnd() * 3) | 0), 4.6 + rnd() * 3.2);
        else if (rnd() < 0.5) A.clover(d, rnd, x, z, 0.8 + rnd() * 0.9);
        else if (rnd() < 0.5) A.pebble(d, rnd, x, z, 0.3 + rnd() * 0.5, 0.3 + rnd() * 0.4);
        else A.tuft(d, rnd, x, z, 3, 0.9);
      }
      // the far edges are always thick
      A.tuft(d, rnd, -13.5 - rnd() * 3, z, 3, 6 + rnd() * 3);
      A.tuft(d, rnd, 13.5 + rnd() * 3, z, 3, 6 + rnd() * 3);
    }
    for (const [x, z, c] of [[-9, -4, '#ffffff'], [10, -10, '#f7c6d9'], [-11, -34, '#ffe08a'], [11, -38, '#ffffff'], [-10, -92, '#f7c6d9'], [11, -122, '#ffffff'], [-11, -160, '#ffe08a'], [10, -168, '#ffffff'], [-10, -240, '#f7c6d9']])
      A.flower(d, rnd, x, z, 6.5 + rnd() * 2, c);

    A.regroup(L);
    // A ride does not leave empty: the leaf, the down and the raft only move with somebody standing on them,
    // so a partner who starts fanning early cannot send the ride off without you
    const ridden = (p, r = 1.5) => {
      if (!p || !p.col) return true; // asked before the piece finished being built
      for (const a of L.actors) if (Math.abs(a.y - p.col.h) < 0.45 && Math.hypot(a.pos.x - p.col.x, a.pos.z - p.col.z) < r) return true;
      return false;
    };

    // ================================================================ 1: the lawn and the dew pool
    L.checkpoint({ at: [0, 0, 2.2], name: 'The lawn' });
    L.beat({ at: [0, 0, 1.4], r: 3, lines: [['roji', 'Our lawn. It is a forest from down here.'], ['homama', 'Your can, my fan. Stay close.']] });
    // two lessons before anything is asked of the pair: his tool, then hers
    A.tube(d, [[-16, 0.7, -4.8], [-7, 1.0, -4.1], [0, 0.95, -4.4], [7, 1.0, -4.1], [16, 0.7, -4.7]], 0.95, ['#8a6239', '#b89468'], 30, 10);
    box(0, -4.3, 15, 0.7, 1.9);
    L.sprout({ at: [0, 0, -2.5], grow: 0.95, r: 1.0, seconds: 2.6 });
    L.sign({ at: [2.8, 0, -1.6], text: 'A root in the way. His can grows a leaf to climb.', facing: -0.4 });
    for (const y of [0.6, 1.5]) {
      A.tube(d, [[-15, y, -9.6], [-8, y + 0.1, -9.7], [-0.5, y, -9.6]], 0.2, ['#9d6b3f', '#c9a070'], 10, 6);
      A.tube(d, [[2.9, y, -9.6], [9, y + 0.1, -9.7], [15, y, -9.6]], 0.2, ['#9d6b3f', '#c9a070'], 10, 6);
    }
    for (const x of [-12, -8, -4, -0.5, 2.9, 6.5, 10, 13.5]) d.put(new THREE.CylinderGeometry(0.22, 0.26, 2.2, 7).translate(0, 1.1, 0), ['#8a6239', '#c9a070'], [x, 0, -9.6]);
    box(-7.9, -9.6, 7.5, 0.3);
    box(8.9, -9.6, 6.1, 0.3);
    const w0 = L.pinwheel({ at: [-2.4, 1.4, -7.9], r: 0.7, facing: 0.3 });
    L.door({ at: [1.2, 0, -9.6], size: [3.3, 2.1, 0.35], latch: true, on: () => w0.spin() > 0.85, color: '#b98a58' });
    L.sign({ at: [4.2, 0, -7.4], text: 'A gate on a pinwheel. Her fan turns it. Call her over.', facing: -0.5 });
    L.beat({ at: [1, 0, -6.6], r: 2.2, lines: [['roji', 'A gate. And a pinwheel I cannot turn.'], ['homama', 'That one is mine. Call me.']] });
    // a keepsake behind the grass, up on a stone
    stone(9.6, -7.4, 1.1, 0.9);
    stone(8.2, -6.2, 0.7, 0.45);
    A.keepsake(L, L.collect({ at: [9.6, 1.6, -7.4] }), 'button');

    L.checkpoint({ at: [1.2, 0, -11.6], name: 'The dew pool' });
    L.beat({ at: [1.2, 0, -12], r: 2.6, lines: [['homama', 'One drop of dew, and it is a pond.'], ['roji', 'Fan that pinwheel. I will ride the leaf out.']] });
    A.water(L, { at: [0, 0, -22], size: [24, 13] });
    for (const s of [-1, 1]) {
      box(s * 11.2, -22, 2.6, 7.2);
      for (let i = 0; i < 9; i++) A.tuft(d, rnd, s * (9.6 + rnd() * 3), -16 - i * 1.5, 5, 6);
      for (let i = 0; i < 4; i++) A.pebble(d, rnd, s * (8.9 + rnd()), -16.5 - i * 3.4, 0.8, 1.1);
    }
    const w1 = L.pinwheel({ at: [-3.2, 1.5, -14.3], r: 0.8, facing: 0.5 });
    const boat = L.mover({ path: [[0, 0.42, -17.3], [0.5, 0.42, -21.6]], size: [2.1, 0.3, 2.5], speed: 0.22, drive: () => (ridden(boat) ? w1.spin() : 0) });
    A.skin(L, boat, A.leafGeo(1.15), { y: 0.12 });
    L.sprout({ at: [-0.9, 0, -20.6], grow: 0.9, r: 1.0, seconds: 2.8 });
    L.sprout({ at: [0.9, 0, -24.2], grow: 1.2, r: 1.1, seconds: 2.8 });
    L.sprout({ at: [-0.4, 0, -26.6], grow: 1.5, r: 1.1, seconds: 2.8 });
    L.sign({ at: [3.4, 0, -13.6], text: 'She fans the pinwheel. He rides the leaf and waters.', facing: -0.5 });
    // the far bank is a step too tall: a closed lily he opens into a springboard
    d.put(new THREE.BoxGeometry(27, 1.0, 5), ['#8fc473', '#b4de8d'], [0, 0.5, -30.6]);
    box(0, -30.6, 13.5, 2.5, 1.0);
    L.bounce({ at: [-0.4, 0, -28.2], r: 1.0, power: 8.5, open: false, color: '#f3a7c4' });
    L.sign({ at: [3, 0, -27.4], text: 'A closed lily. Water opens it, and it throws you up the bank.', facing: -0.5 });
    L.checkpoint({ at: [0, 1.0, -31.6], name: 'Across the dew' });
    L.beat({ at: [0, 1.0, -31.6], r: 2.4, lines: [['roji', 'Leaf by leaf.'], ['homama', 'You grew us a road.']] });

    // wet soil between the dew and the bricks: a stone, a leaf, a stone, a leaf
    A.water(L, { at: [0, 0, -38.2], size: [27, 8.0], round: false, color: '#7fd2e8' });
    stone(0.9, -34.3, 0.85, 0.6);
    stone(0.9, -36.3, 0.85, 0.5);
    L.sprout({ at: [-0.1, 0, -38.1], grow: 0.6, r: 1.0, seconds: 2.8 });
    stone(0.9, -39.5, 0.85, 0.5);
    L.sprout({ at: [0.0, 0, -40.9], grow: 0.6, r: 1.0, seconds: 2.8 });

    // ================================================================ 2: the flower bed and the daisy
    // The brick border, the raised bed behind it, and the taller border at its far end
    A.bricks(d, rnd, -13.5, 13.5, -46, 0, 2, 1.6);
    box(0, -46, 13.5, 0.8, 1.6);
    d.put(new THREE.BoxGeometry(3.2, 0.6, 1.8), ['#c9785a', '#e2a07c'], [0.3, 0.3, -44.0], 0.06);
    box(0.3, -44.0, 1.6, 0.9, 0.6);
    box(0, -65.6, 13.5, 18.8, 1.2);
    A.patch(L, loam, { at: [0, 0, -65.6], size: [27, 37.6], rep: 5, y: 1.21 });
    A.bricks(d, rnd, -13.5, 13.5, -85.2, 0, 4, 1.6);
    box(0, -85.2, 13.5, 0.8, 3.2);
    L.checkpoint({ at: [0, 1.2, -49.4], name: 'The flower bed' });
    L.beat({ at: [0, 1.2, -49.6], r: 2.6, lines: [['homama', 'I planted that daisy in March.'], ['roji', 'It is a tower now. Shall we climb it?']] });
    // flowers as trees round the bed, low leaves between
    for (const [x, z, c, h] of [[-9, -52, '#f7c6d9', 7], [9, -54, '#ffe08a', 8], [-11.5, -73, '#ffffff', 9], [10, -70, '#f7c6d9', 7.5], [-8, -78, '#ffe08a', 8], [8, -80, '#ffffff', 7]]) {
      d.put(new THREE.CylinderGeometry(0.14, 0.2, h, 7).translate(0, h / 2, 0), ['#4f9a46', '#79c35e'], [x, 1.2, z]);
      // a tulip cup: three fat petals
      for (let i = 0; i < 3; i++) d.put(new THREE.SphereGeometry(1, 10, 8), [c, '#ffffff'], [x + Math.cos(i * 2.1) * 0.5, 1.2 + h + 0.7, z + Math.sin(i * 2.1) * 0.5], [0, -i * 2.1, 0.25], [0.75, 1.25, 0.5]);
      for (let i = 0; i < 2; i++) d.put(new THREE.SphereGeometry(1, 8, 6), ['#4f9a46', '#8fd06c'], [x + (i ? 0.9 : -0.9), 1.2 + 1.6, z], [0, 0, i ? -1.1 : 1.1], [0.5, 1.9, 0.14]);
    }
    for (let i = 0; i < 26; i++) {
      const x = (rnd() - 0.5) * 25;
      const z = -48 - rnd() * 35;
      if (Math.hypot(x + 6, z + 62) < 8) continue;
      if (Math.abs(x - pathX(z)) < 2) continue;
      d.put(new THREE.SphereGeometry(1, 8, 5), ['#58ad55', '#9ad873'], [x, 1.3, z], rnd() * 6, [0.9 + rnd(), 0.12, 0.5 + rnd() * 0.4]);
    }
    // The daisy: a stem, a wide flower to stand on, leaves that are sprouts
    const DZ = -62;
    const DX = -5;
    const HEAD = 5.9;
    d.put(new THREE.CylinderGeometry(0.5, 0.62, HEAD - 1.2, 10).translate(0, (HEAD - 1.2) / 2, 0), ['#4f9a46', '#8fd06c'], [DX, 1.2, DZ]);
    d.put(new THREE.SphereGeometry(1, 20, 8), ['#e9b532', '#ffe08a'], [DX, HEAD - 0.42, DZ], 0, [2.3, 0.42, 2.3]);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      d.put(new THREE.SphereGeometry(1, 10, 6), ['#f4efe6', '#ffffff'], [DX + Math.cos(a) * 3.1, HEAD - 0.2, DZ + Math.sin(a) * 3.1], [0, -a, -0.06], [1.25, 0.13, 0.55]);
    }
    solid(DX, DZ, 2.9, HEAD);
    L.sprout({ at: [-9.6, 1.2, -59.9], grow: 1.0, r: 1.1, seconds: 2.8 });
    L.sprout({ at: [-10.3, 1.2, -62.5], grow: 1.8, r: 1.1, seconds: 2.8 });
    L.sprout({ at: [-9.2, 1.2, -65.0], grow: 2.6, r: 1.1, seconds: 2.8 });
    // her pinwheel stands on the ground at the foot of the daisy, where she can reach it from below, and
    // drives a leaf up to the flower head with him on it
    const w2 = L.pinwheel({ at: [-2.4, 1.9, -58.6], r: 0.85, facing: 0.6 });
    const up = L.mover({ path: [[-5.4, 3.75, -66.5], [-3.4, 5.2, -65.2], [-2.6, 6.05, -62.6]], size: [2.0, 0.3, 2.0], speed: 0.16, drive: () => (ridden(up) ? w2.spin() : 0) });
    A.skin(L, up, A.leafGeo(1.1), { y: 0.12 });
    leafPad(-5.4, 3.6, -66.5, 1.0, [-4.9, 2.9, DZ - 0.4]);
    L.sprout({ at: [-5.4, 3.6, -66.5], grow: 1.2, r: 1.05, seconds: 2.8 });
    L.sign({ at: [-2.6, 1.2, -56.6], text: 'Water the leaves and climb. He rides the leaf, she fans the pinwheel below.', facing: -0.5 });
    A.keepsake(L, L.collect({ at: [DX + 0.2, HEAD + 0.8, DZ] }), 'marble');
    L.beat({ at: [DX, HEAD, DZ], r: 2.6, lines: [['roji', 'I can see the whole garden.'], ['homama', 'And the fountain. That is the way home.']] });
    // down the far side, then the tulip that throws them over the tall border
    L.checkpoint({ at: [3, 1.2, -73], name: 'Under the daisy' });
    L.bounce({ at: [0, 1.2, -81.6], r: 1.0, power: 11.5, open: false, color: '#ef6b5e' });
    L.sign({ at: [3.2, 1.2, -79.6], text: 'A tulip bud. Water wakes it.', facing: -0.5 });
    L.beat({ at: [0, 1.2, -78.4], r: 2.4, lines: [['homama', 'That wall was ankle high this morning.'], ['roji', 'Tulips open for water. Watch.']] });

    // ================================================================ 3: the leaking tap and the hose
    L.checkpoint({ at: [-1, 0, -91.6], name: 'The leaky tap' });
    L.beat({ at: [-1, 0, -91.6], r: 2.6, lines: [['homama', 'The tap we never fixed.'], ['roji', 'It is a waterfall now. Mind the drops.']] });
    A.tap(d, -9.4, -99.6, 1.05);
    solid(-9.4, -99.6, 0.8);
    stone(-12.2, -96.6, 1.7, 1.5);
    stone(-7.4, -96.2, 1.5, 1.4);
    stone(-1.4, -96.6, 1.6, 1.5);
    stone(1.6, -97.2, 1.3, 1.2);
    stone(4.4, -96.4, 1.7, 1.6);
    stone(8.0, -96.8, 1.9, 1.5);
    stone(11.6, -96.4, 1.9, 1.4);
    // the hose: from the tap, round the left of the stream, to a kink and a nozzle on the far bank
    A.tube(d, [[-9.4, 0.55, -100.6], [-11.6, 0.55, -104], [-11.8, 0.9, -108], [-11.2, 0.55, -113], [-8.6, 0.55, -116.4], [-5.6, 0.75, -116.2], [-4.6, 0.55, -114.6], [-3.4, 0.5, -113.4]], 0.55, ['#3f9a62', '#7fd08e'], 48, 10);
    d.put(new THREE.CylinderGeometry(0.42, 0.62, 1.3, 10).rotateX(Math.PI / 2), ['#c79a3e', '#f0cf7a'], [-3.0, 0.52, -112.9], 0.35);
    box(-11.9, -108, 1.3, 4.4);
    for (let i = 0; i < 7; i++) solid(-11 + i * 0.9, -116.3 + (i > 5 ? 0.8 : 0), 0.55, 1.05);
    // drops from the tap land in the gap between the stones
    const drop = util.mesh(new THREE.SphereGeometry(0.36, 10, 8), L.gardenWater || util.umat('#8fdcf0', { transparent: true, opacity: 0.85 }), { cast: false });
    const ring = util.mesh(new THREE.RingGeometry(0.55, 0.75, 20), util.umat('#ffffff', { transparent: true, opacity: 0.5 }), { cast: false, receive: false });
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(-4.4, 0.07, -96.4);
    L.add(drop);
    L.add(ring);
    A.keep(L, drop.geometry, ring.geometry, ring.material);
    A.tube(d, [[-9.4, 9.4, -98.6], [-7.4, 9.9, -97.6], [-4.4, 9.2, -96.4]], 0.16, ['#8f989c', '#c3ccd0'], 8, 6);
    const drop2 = drop.clone();
    const ring2 = ring.clone();
    ring2.material = ring.material;
    ring2.position.set(6.4, 0.07, -96.6);
    L.add(drop2);
    L.add(ring2);
    d.put(new THREE.BoxGeometry(13, 0.5, 1.1), ['#b9b0a2', '#ded6c6'], [8, 11.4, -97.4]);
    d.put(new THREE.CylinderGeometry(0.3, 0.3, 2.2, 8).translate(0, 1.1, 0), ['#8f989c', '#c3ccd0'], [6.4, 9.1, -96.9]);
    let hit2 = 0;
    let hit = 0;
    L.every((L2, dt, t) => {
      const k = (L2.host.time % 2.8) / 2.8; // falls for the last third of every 2.8 s
      const f = Math.max(0, (k - 0.66) / 0.34);
      drop.visible = k > 0.5;
      drop.position.set(-4.4, k < 0.66 ? 9 - (k - 0.5) * 1.2 : 8.8 - f * f * 8.6, -96.4);
      drop.scale.set(1, 1.25 + f * 0.6, 1);
      ring.scale.setScalar(0.6 + k * 0.9);
      ring.material.opacity = 0.15 + k * 0.5;
      if (f > 0.86 && hit <= 0) {
        hit = 0.5;
        L2.burst(ring.position, ['#bfeaf7', '#ffffff'], 14);
        if (L2.owner) for (const a of L2.actors) if (Math.hypot(a.pos.x + 4.4, a.pos.z + 96.4) < 1.15 && a.y < 1.2) L2.sendBack(a);
      }
      hit -= dt;
      const k2 = ((L2.host.time + 1.4) % 2.8) / 2.8;
      const f2 = Math.max(0, (k2 - 0.66) / 0.34);
      drop2.visible = k2 > 0.5;
      drop2.position.set(6.4, k2 < 0.66 ? 9 - (k2 - 0.5) * 1.2 : 8.8 - f2 * f2 * 8.6, -96.6);
      drop2.scale.set(1, 1.25 + f2 * 0.6, 1);
      ring2.scale.setScalar(0.6 + k2 * 0.9);
      if (f2 > 0.86 && hit2 <= 0) {
        hit2 = 0.5;
        L2.burst(ring2.position, ['#bfeaf7', '#ffffff'], 14);
        if (L2.owner) for (const a of L2.actors) if (Math.hypot(a.pos.x - 6.4, a.pos.z + 96.6) < 1.15 && a.y < 1.2) L2.sendBack(a);
      }
      hit2 -= dt;
    });
    // the stream the nozzle feeds, the raft, and the kink that stops it
    const kink = L.plate({ at: [-5.4, 0, -114.4], r: 0.95, label: 'Stand on the hose' });
    A.water(L, { at: [0, 0, -108], size: [27, 8], round: false, dry: () => kink.state.down });
    d.put(new THREE.BoxGeometry(27, 0.1, 8.6), ['#8c6a4c', '#a88462'], [0, -0.03, -108]);
    const raft = L.mover({ path: [[2, 0.5, -105.6], [2, 0.5, -110.4]], size: [2.3, 0.34, 2.3], speed: 0.18, drive: () => (ridden(raft) ? sail.spin() : 0) });
    A.skin(L, raft, A.raftGeo(), { y: 0.0 });
    const sail = A.breeze(L, { pos: raft.mesh.position, useRange: 8.6, decay: 0.5, label: 'Blow the raft' });
    L.sign({ at: [5, 0, -101.6], text: 'She blows the raft. He rides. Then he stands on the hose.', facing: -0.5 });
    L.beat({ at: [2, 0, -101.4], r: 2.6, lines: [['roji', 'A bottle cap. That will float.'], ['homama', 'Hop on. I will be the wind.']] });
    L.beat({ at: [-5.4, 0, -114.4], r: 1.3, lines: [['roji', 'I am standing on the hose. The stream stopped!'], ['homama', 'Stay there. I am coming over.']] });
    L.checkpoint({ at: [0, 0, -119.4], name: 'Over the stream' });

    // ================================================================ 4: the vegetable patch and the snail
    L.beat({ at: [0.4, 0, -130.4], r: 2.4, lines: [['homama', 'Your carrots. They are redwoods.'], ['roji', 'I told you they needed more room.']] });
    for (let i = 0; i < 4; i++) A.carrot(d, rnd, -5 - i * 1.6 - rnd(), -130 - i * 1.2, 1.3 + rnd() * 0.5);
    for (let i = 0; i < 4; i++) A.carrot(d, rnd, 6 + i * 1.8, -131 - rnd() * 1.5, 1.2 + rnd() * 0.5);
    // a row of radishes shoulder to shoulder, and a gate in it that opens for something heavy: the acorn
    for (let x = -13.6; x < 14; x += 3.4) if (Math.abs(x) > 2) A.radish(d, rnd, x, -127.6 + rnd() * 0.4, 1.7);
    box(-8.5, -127.5, 6.8, 1.2);
    box(8.5, -127.5, 6.8, 1.2);
    stone(-8.6, -123.4, 1.5, 3.0);
    const w4 = L.pinwheel({ at: [-3.2, 1.5, -121.4], r: 0.8, facing: 0.4 });
    const lift = L.mover({ path: [[-6.1, 0.2, -122.4], [-6.1, 2.9, -122.4]], size: [1.9, 0.3, 1.9], speed: 0.22, drive: () => (ridden(lift, 1.4) ? w4.spin() : 0) });
    A.skin(L, lift, A.leafGeo(0.9), { y: 0.12 });
    const acorn = L.carryable({ at: [-8.6, 3.32, -123.4], r: 0.32, weight: 2, kind: 'acorn' });
    // the stock acorn finds its own collider under itself and climbs it; take that collider away while it looks
    const acornCol = phys.colliders[phys.colliders.length - 1];
    const acornUpdate = acorn.update;
    acorn.update = (L2, dt, t) => {
      acornCol.h = -40;
      acornUpdate(L2, dt, t);
    };
    const heavy = L.plate({ at: [3.6, 0, -123.6], r: 1.15, needs: 2, label: 'Heavy pad' });
    L.door({ at: [0, 0, -127.5], size: [3.5, 2.3, 0.5], on: () => heavy.state.down, color: '#c9a070' });
    L.sign({ at: [5.6, 0, -121.2], text: 'This pad wants something heavy. Carry it, then throw it on.', facing: -0.6 });
    L.beat({ at: [0, 0, -121.6], r: 2.2, lines: [['roji', 'An acorn, up on that stone.'], ['homama', 'Stand on the leaf. I will fan you up to it.']] });
    for (let i = 0; i < 5; i++) A.carrot(d, rnd, 6 + rnd() * 5, -147 - i * 2.4, 1.3 + rnd() * 0.5);
    for (let i = 0; i < 4; i++) A.lettuce(d, rnd, -7.5 - rnd() * 3, -146 - i * 3.6, 1.2 + rnd() * 0.5);
    A.trowel(d, -8.6, -130.4, 0.5, 1);
    solid(-8.6, -130.4, 1.4);
    // the only gap: between the flowerpot and the plank edging
    d.put(new THREE.CylinderGeometry(5.2, 4.2, 6.5, 22).translate(0, 3.25, 0), ['#c9754f', '#e8a27c'], [-6.8, 0, -141.2]);
    d.put(new THREE.TorusGeometry(5.2, 0.42, 8, 26).rotateX(Math.PI / 2), '#d98a62', [-6.8, 6.5, -141.2]);
    solid(-6.8, -141.2, 5.1);
    box(-13, -141.2, 2, 1);
    A.plank(d, 7.6, 0, -141.2, 12, 3.2, 0.9, '#b98a58');
    A.plank(d, 2.0, 0, -141.2, 0.7, 3.9, 1.1, '#a97a4c');
    box(7.6, -141.2, 6, 0.55);
    const wilt = new THREE.Mesh(A.keep(L, (() => { const g = new A.Dress(null); A.lettuce(g, rnd, 0, 0, 1.25); return g.merge(); })()), L.gardenPaint);
    wilt.position.set(7.6, 0, -134.2);
    wilt.castShadow = true;
    L.add(wilt);
    const lettuce = A.thirsty(L, { pos: wilt.position, seconds: 3.5, label: 'Wet the lettuce', show: (k) => wilt.scale.set(0.8 + 0.2 * k, 0.4 + 0.6 * k, 0.8 + 0.2 * k) });
    const wilt2 = new THREE.Mesh(A.keep(L, (() => { const g = new A.Dress(null); A.lettuce(g, rnd, 0, 0, 1.1); return g.merge(); })()), L.gardenPaint);
    wilt2.position.set(10.2, 0, -135.8);
    wilt2.castShadow = true;
    L.add(wilt2);
    const lettuce2 = A.thirsty(L, { pos: wilt2.position, seconds: 3.5, label: 'Wet the next one', show: (k) => wilt2.scale.set(0.8 + 0.2 * k, 0.4 + 0.6 * k, 0.8 + 0.2 * k) });
    const snail = L.mover({ path: [[0.1, 1.3, -141.2], [4.6, 1.3, -138.6], [8.8, 1.3, -136.2]], size: [3.3, 2.6, 2.3], speed: 0.085, drive: () => ((snail.state.p < 0.5 ? lettuce.state.g >= 1 : lettuce2.state.g >= 1) ? wake.spin() : 0) });
    A.skin(L, snail, A.snailGeo(), { y: -1.3, s: 1.55 });
    const wake = A.breeze(L, { pos: snail.mesh.position, useRange: 5.5, decay: 0.3, label: 'Wake the snail' });
    L.sign({ at: [-2.6, 0, -134.6], text: 'Do not push a snail. Wake it gently, and lay it a trail of wet leaves.', facing: 0.4 });
    L.checkpoint({ at: [0.6, 0, -133], name: 'The vegetable patch' });
    L.beat({ at: [0.4, 0, -136], r: 2.4, lines: [['homama', 'A snail, fast asleep in the only gap.'], ['roji', 'Wake it gently. I will wet the lettuce for it.']] });
    L.beat({ at: [6.6, 0, -137.8], r: 2.2, lines: [['roji', 'It stopped halfway. It wants another wet leaf.'], ['homama', 'Then we lay it a trail. Fan when it is ready.']] });
    L.checkpoint({ at: [0, 0, -146], name: 'Past the snail' });
    L.beat({ at: [0, 0, -145.6], r: 2.2, lines: [['homama', 'Lunch is that way, friend.'], ['roji', 'Nobody pushed anybody. I like us.']] });

    // the garden gate: her windmill lifts it, his weight on the pad beyond holds it for her
    A.plank(d, -8.5, 0, -156, 13.6, 2.2, 0.7);
    A.plank(d, 8.5, 0, -156, 13.6, 2.2, 0.7);
    for (const x of [-1.9, 1.9]) A.plank(d, x, 0, -156, 0.6, 2.9, 0.9, '#a97a4c');
    box(-8.5, -156, 6.8, 0.4);
    box(8.5, -156, 6.8, 0.4);
    const w5 = L.pinwheel({ at: [-3.2, 1.5, -153.2], r: 0.8, facing: 0.4 });
    const hold = L.plate({ at: [2.4, 0, -159.2], r: 0.9, label: 'Hold the gate' });
    L.door({ at: [0, 0, -156], size: [3.3, 2.2, 0.4], on: () => w5.spin() > 0.5 || hold.state.down, color: '#c9a070' });
    L.sign({ at: [3.6, 0, -152.4], text: 'The windmill lifts the gate. The pad beyond holds it up.', facing: -0.5 });
    L.beat({ at: [0, 0, -151.6], r: 2.4, lines: [['homama', 'Our garden gate. I can spin that windmill.'], ['roji', 'I will run through and hold it from the far side.']] });

    // ================================================================ 5: the dandelion and the fountain
    const FZ = -206;
    const R = 20;
    const WALL = 3.2;
    A.fountain(d, 0, FZ, R, WALL);
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      solid(Math.cos(a) * R * 0.98, FZ + Math.sin(a) * R * 0.98, 1.7, WALL);
    }
    solid(0, FZ, R * 0.17);
    const pool = A.water(L, { at: [0, 2.4, FZ], size: [R * 1.84, R * 1.84] });
    L.checkpoint({ at: [0, 0, -166], name: 'The dandelion' });
    L.beat({ at: [0, 0, -165], r: 3, lines: [['roji', 'The fountain. It was knee high when we wished.'], ['homama', 'Now it is a lake in a cliff. We need to fly.']] });
    // the dandelion clock: closed until watered, and its big seed comes loose when fanned
    d.put(new THREE.CylinderGeometry(0.22, 0.34, 7.2, 8).translate(0, 3.6, 0), ['#6aa84f', '#b6d98a'], [-4.2, 0, -171]);
    solid(-4.2, -171, 0.45);
    const clock = new THREE.Mesh(A.keep(L, (() => { const g = new A.Dress(null); A.dandelion(g, 0, 0, 0.001); return g.merge(); })()), L.gardenPaint);
    clock.position.set(-4.2, 7.2, -171);
    clock.castShadow = true;
    L.add(clock);
    const root = new THREE.Vector3(-4.2, 0, -171);
    const bloom = A.thirsty(L, { pos: root, seconds: 3.5, label: 'Water the dandelion', show: (k) => clock.scale.setScalar(0.3 + 0.7 * k) });
    const loose = A.breeze(L, { pos: new THREE.Vector3(-3.4, 0, -170.2), useRange: 4.5, decay: 0.2, label: 'Blow the seed loose', rate: 0.6 });
    // the launch stone and the seed they ride
    stone(1.6, -173.4, 1.2, 0.5);
    stone(0, -176.6, 2.6, 1.0);
    const WAY = [[-4.2, 8.2, -171], [0, 1.05, -176.6], [-1, 4.6, -182], [-3.5, 6.2, -188], [-7.5, 5.4, -196], [-9.5, 3.9, -205], [-8, 4.6, -213], [-4, 5.6, -220], [0, 4.6, -224.6], [0, 3.4, -226.2]];
    const seed = L.mover({ path: WAY, size: [2.9, 0.3, 2.9], speed: 0.0001, drive: () => 0 });
    A.skin(L, seed, A.seedGeo(), { y: 0.15 });
    const DOCK = 1 / (WAY.length - 1);
    const ride = { p: 0, freed: false, said: 0 };
    const aboard = (a) => Math.abs(a.y - seed.col.h) < 0.45 && Math.hypot(a.pos.x - seed.col.x, a.pos.z - seed.col.z) < 1.7;
    const RIDE_LINES = [
      [0.16, 'homama', 'Hold my hand. Do not look down.'],
      [0.3, 'roji', 'I am looking down. It is beautiful.'],
      [0.48, 'roji', 'Is that our goldfish? It is a whale.'],
      [0.64, 'homama', 'The fountain that started all this.'],
      [0.8, 'roji', 'It looks proud of itself.'],
      [0.93, 'homama', 'Next wish, I am reading the small print.'],
    ];
    L.every((L2, dt) => {
      if (L2.owner) {
        // A device that becomes the owner mid-ride (the host left, or a partner joined and took over) picks
        // the ride up where the seed is, instead of starting it again from the stem
        if (seed.state.p > ride.p + 0.01) {
          ride.p = seed.state.p;
          ride.freed = true;
        }
        if (!ride.freed && bloom.state.g >= 1 && loose.spin() > 0.9) {
          ride.freed = true;
          L2.burst(clock.position, ['#ffffff', '#fdfbf4', '#ffd98a'], 40);
          L2.ctx.sound?.ui('good');
          L2.say('homama', 'There it goes. Catch it at the stone!', 2400);
        }
        const both = L2.actors.every(aboard);
        if (!ride.freed) ride.p = 0;
        else if (ride.p < DOCK) ride.p = Math.min(DOCK, ride.p + (dt / 4.5) * DOCK);
        else if (ride.p >= 1) ride.p = 1;
        else if (both) ride.p = Math.min(1, ride.p + (dt / 72) * (1 - DOCK));
        else if (ride.p > DOCK) ride.p = Math.max(DOCK, ride.p - (dt / 9) * (1 - DOCK));
        seed.state.p = ride.p;
      }
      const k = (seed.state.p - DOCK) / (1 - DOCK);
      while (ride.said < RIDE_LINES.length && k > RIDE_LINES[ride.said][0]) {
        const l = RIDE_LINES[ride.said++];
        L2.say(l[1], l[2], 2600);
      }
      if (k <= 0) ride.said = 0;
    });
    L.sign({ at: [3.6, 0, -168.6], text: 'Water the dandelion. Blow its seed loose. Then both climb on.', facing: -0.5 });
    // a goldfish the size of a whale, going round under the water, and the fountain's spray
    const fish = new THREE.Mesh(
      A.keep(L, (() => {
        const g = new A.Dress(null);
        g.put(new THREE.SphereGeometry(1, 14, 10), ['#f08a2e', '#ffc268'], [0, 0, 0], 0, [3.2, 1.1, 1.2]);
        g.put(new THREE.SphereGeometry(1, 10, 6), ['#f6a04e', '#ffd9a0'], [-3.6, 0, 0], 0, [1.4, 1.2, 0.2]);
        g.put(new THREE.SphereGeometry(1, 8, 6), '#fffaf2', [2.4, 0.35, 0.75], 0, 0.3);
        return g.merge();
      })()),
      L.gardenPaint,
    );
    L.add(fish);
    const spray = new THREE.Mesh(A.keep(L, new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)), L.gardenWater);
    spray.position.set(0, WALL * 3.3, FZ);
    L.add(spray);
    L.every((L2, dt, t) => {
      const a = t * 0.22;
      fish.position.set(Math.cos(a) * 11, 2.05, FZ + Math.sin(a) * 11);
      fish.rotation.y = -a - Math.PI / 2;
      spray.scale.set(3.2 + Math.sin(t * 2.2) * 0.3, 2.0 + Math.sin(t * 3.1) * 0.25, 3.2 + Math.cos(t * 2.2) * 0.3);
    });
    // down the far side: a stair of stones from the rim to the path
    // (off to the right, so the stones never stand between the camera and the two)
    for (const [x, z, h] of [[2.3, -228.2, 2.6], [4.3, -229.7, 2.08], [5.9, -231.5, 1.56], [6.6, -233.5, 1.04], [6.1, -235.5, 0.52]]) stone(x, z, 1.5, h);
    L.checkpoint({ at: [0, 0, -237], name: 'Over the fountain' });
    L.beat({ at: [0, 0, -236.4], r: 2.6, lines: [['roji', 'We flew. On a weed.'], ['homama', 'I am never pulling one up again.']] });

    // the fountain's overflow before the step: petals that float, and sink a moment after you land on them
    A.water(L, { at: [0, 0, -242], size: [27, 6.4], round: false });
    for (const [x, z] of [[-0.5, -239.9], [-1.7, -241.9], [-1.2, -244.0]]) {
      const f = L.faller({ at: [x, 0.45, z], size: [1.6, 0.25, 1.6], hold: 1.0, back: 2.4 });
      f.mesh.material = L.gardenPaint;
      f.mesh.geometry = A.keep(L, (() => { const g = new A.Dress(null); g.put(new THREE.SphereGeometry(1, 12, 6), ['#f7c6d9', '#ffffff'], [0, 0, 0], 0.4, [0.95, 0.14, 0.8]); return g.merge(); })());
    }

    // ================================================================ 6: the doorstep and the cat flap
    const STEP = 3.4;
    box(0, -270, 13.5, 20, STEP);
    d.put(new THREE.BoxGeometry(27, STEP, 24), ['#b9b0a2', '#e3dbcc'], [0, STEP / 2 - 0.02, -262]);
    A.patch(L, stoneT, { at: [0, 0, -262], size: [27, 24], rep: 6, y: STEP + 0.01 });
    L.sprout({ at: [-2, 0, -247.8], grow: 1.2, r: 1.15, seconds: 2.8 });
    L.sprout({ at: [0.4, 0, -248.6], grow: 2.3, r: 1.15, seconds: 2.8 });
    for (let i = 0; i < 5; i++) d.put(new THREE.SphereGeometry(1, 8, 5), ['#3f8f45', '#8fd06c'], [-3.4 + rnd() * 3, 0.5 + i * 0.62, -249.9], [1.3, rnd(), rnd() * 6], [0.5, 0.08, 0.4]);
    A.tube(d, [[-3.6, 0, -249.6], [-2.6, 1.4, -249.9], [-2.9, 3.2, -249.95]], 0.07, '#4f9a46', 8, 5);
    L.checkpoint({ at: [0, STEP, -253], name: 'The doorstep' });
    L.beat({ at: [0, STEP, -253.4], r: 2.6, lines: [['roji', 'Our own front step. It used to be one step.'], ['homama', 'And that is the cat flap. Mind the paw.'], ['roji', 'One mat corner each, then. Go wide.']] });
    // the wall of the house, the door, the mat
    for (const s of [-1, 1]) d.put(new THREE.BoxGeometry(22, 40, 1), ['#f1dcc0', '#fff1dc'], [s * 19, 20, -274.6]);
    for (const s of [-1, 1]) d.put(new THREE.BoxGeometry(5.4, 34, 0.8), ['#9d6b3f', '#c28b55'], [s * 5.3, STEP + 17, -273.6]);
    d.put(new THREE.BoxGeometry(5.2, 29, 0.8), ['#a87446', '#c28b55'], [0, STEP + 19.5, -273.6]);
    for (const s of [-1, 1]) d.put(new THREE.BoxGeometry(0.5, 30, 0.3), '#8a5c34', [s * 5.4, STEP + 15, -273.1]);
    d.put(new THREE.BoxGeometry(6.6, 0.7, 0.6), ['#c9c0b0', '#eee6d6'], [0, STEP + 5.25, -273.1]);
    for (const s of [-1, 1]) d.put(new THREE.BoxGeometry(0.7, 5.6, 0.6), ['#c9c0b0', '#eee6d6'], [s * 2.95, STEP + 2.8, -273.1]);
    box(-8.3, -273.4, 5.7, 0.9);
    box(8.3, -273.4, 5.7, 0.9);
    const matTex = A.keep(L, util.canvasTexture(256, 256, (c, w, h) => {
      c.fillStyle = '#b5874f';
      c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) {
        c.fillStyle = y % 16 ? '#a87a44' : '#c4965c';
        c.fillRect(0, y, w, 4);
      }
      c.strokeStyle = '#7d5630';
      c.lineWidth = 10;
      c.strokeRect(10, 10, w - 20, h - 20);
      c.fillStyle = '#6d4928';
      c.font = `700 64px ${util.FONT}`;
      c.textAlign = 'center';
      c.fillText('HOME', w / 2, h / 2 + 22);
    }));
    const mat = util.mesh(A.keep(L, new THREE.PlaneGeometry(15, 11)), A.keep(L, new THREE.MeshStandardMaterial({ map: matTex, roughness: 1 })), { cast: false });
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(0, STEP + 0.03, -263.4);
    L.add(mat);
    const padL = L.plate({ at: [-5, STEP, -268.6], r: 1.0, label: 'Mat corner' });
    const padR = L.plate({ at: [5, STEP, -268.6], r: 1.0, label: 'Mat corner' });
    // latch: the door stays open once opened, and says so in its state, so the other device knows too
    const flap = L.door({ at: [0, STEP, -272.8], size: [5.2, 4.9, 0.4], latch: true, on: () => !!padL.state.down && !!padR.state.down, color: '#d9b07a' });
    L.sign({ at: [0, STEP, -257.2], text: 'One on each end of the mat, both at once. Cross wide of the paw.' });
    // a flowerpot at the end of the step, and Mishmish's bell behind it
    d.put(new THREE.CylinderGeometry(2.6, 2, 4.4, 18).translate(0, 2.2, 0), ['#c9754f', '#e8a27c'], [9.6, STEP, -268]);
    solid(9.6, -268, 2.5);
    A.flower(d, rnd, 9.6, -268, 9, '#f7c6d9');
    A.keepsake(L, L.collect({ at: [12.2, STEP + 0.8, -270.6] }), 'bell');
    // Mishmish: a paw that pats about on the mat until the two press both corners, then lifts the flap
    const paw = new THREE.Mesh(A.keep(L, A.pawGeo()), L.gardenPaint);
    paw.castShadow = true;
    paw.scale.setScalar(1.5);
    L.add(paw);
    let booped = 0;
    let said = false;
    L.every((L2, dt, t) => {
      const T = L2.host.time % 6.4;
      const open = !!flap.state.l;
      const out = open ? 0 : T < 0.6 ? T / 0.6 : T < 1.9 ? 1 : T < 2.4 ? 1 - (T - 1.9) / 0.5 : 0;
      const sx = Math.sin((T - 0.2) * 2.4) * 2.3 * out; // it can only reach the lane in front of the flap
      if (open && !said) {
        said = true;
        L2.ctx.sound?.ui('good');
        L2.say('homama', 'It is lifting! Thank you, Mishmish.', 2200);
      }
      paw.visible = out > 0.02;
      paw.position.set(sx, STEP + 0.1, -278.2 + out * 7.4);
      paw.rotation.set(0.12, sx * 0.05, 0);
      booped -= dt;
      if (out < 0.5) return;
      for (const a of L2.actors) {
        if (Math.abs(a.pos.x - sx) > 2 || a.pos.z > -265.4 || a.pos.z < -272.5 || a.y < STEP - 0.2) continue;
        a.pos.z += 8 * dt;
        a.pos.x += Math.sign(a.pos.x - sx || 1) * 3 * dt;
        if (booped <= 0) {
          booped = 5;
          L2.ctx.sound?.ui('pop');
          L2.say(a.who === 'roji' ? 'roji' : 'homama', a.who === 'roji' ? 'Mishmish! We are not toys.' : 'Soft paws, Mishmish. Soft paws.', 2000);
        }
      }
    });
    // through the flap: the kitchen floor, tiles like fields, and the light of the next chapter
    const tiles = A.keep(L, util.canvasTexture(128, 128, (c, w, h) => {
      c.fillStyle = '#f3e7d3';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#e2a07c';
      c.fillRect(0, 0, w / 2, h / 2);
      c.fillRect(w / 2, h / 2, w / 2, h / 2);
      c.strokeStyle = '#cdbfa8';
      c.lineWidth = 3;
      c.strokeRect(0, 0, w / 2, h / 2);
      c.strokeRect(w / 2, h / 2, w / 2, h / 2);
    }));
    tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
    A.patch(L, tiles, { at: [0, 0, -281], size: [16, 14], rep: 6, y: STEP + 0.02 });
    const glow = util.mesh(A.keep(L, new THREE.PlaneGeometry(16, 12)), A.keep(L, util.umat('#fff1c9', { emissive: '#ffd98a', ei: 0.9 })), { cast: false, receive: false });
    glow.position.set(0, STEP + 6, -287.6);
    L.add(glow);
    L.beat({ at: [0, STEP, -269.4], r: 2.2, cam: [0, STEP + 0.9, -270.6], lines: [['homama', 'Tiles like fields. And I can hear the fridge.'], ['roji', 'Then the kitchen is next. After you, Mishmish.']] });
    L.exit({ at: [0, STEP, -271.1], r: 2.4, needsBoth: true });

    d.flush();
    A.lean(L);
  },
};
