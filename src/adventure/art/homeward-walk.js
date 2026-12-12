// A walking player for chapter 5 of Side by Side: the test that measures how long the chapter takes.
// The game never loads this. It plays alone as Roji the way a person would: it pushes the stick toward a
// spot at walking speed, presses Jump, holds the penlight on what it wants lit, presses Call so Homama
// does his half, reads the lines and waits. It never moves a character itself and changes no speed.
//
//   const W = await import('./src/adventure/art/homeward-walk.js');
//   const run = W.start(window.__sbs.adv, { fast: true, from: 0 });   // from: which stretch to start at
//   await run.next();        // -> { shot, t } at each picture, { done, marks, ... } at the end
//
// `fast` steps the chapter's own update() at 1/30 s in a loop instead of waiting for the screen, because
// the test machine draws a few frames a second. The clock reported is the chapter's own (adv.time).

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function start(adv, { fast = true, from = 0, to = 99 } = {}) {
  const L = adv.L;
  const bot = { ax: { x: 0, y: 0 }, held: new Set(), pressed: new Set() };
  const input = adv.ctx.input;
  input.axis = () => bot.ax;
  input.held = (n) => bot.held.has(n);
  input.pressed = (n) => bot.pressed.delete(n);
  const marks = [];
  let n = 0;
  let T = performance.now() / 1000;
  let fell = 0;
  const frame = async () => {
    if (adv.done) throw new Error('done');
    const a0 = adv.me;
    if (a0.respawn > 0 && !fell) marks.push({ fell: `${a0.pos.x.toFixed(1)},${a0.y.toFixed(1)},${a0.pos.z.toFixed(1)}`, t: Math.round(adv.time * 10) / 10 });
    fell = a0.respawn > 0 ? 1 : 0;
    if (fast) {
      T += 1 / 30;
      adv.update(1 / 30, T);
      if (++n % 240 === 0) await sleep(0);
    } else await new Promise((r) => requestAnimationFrame(r));
  };
  const me = () => adv.me;
  const stop = () => (bot.ax.x = bot.ax.y = 0);
  const steer = (x, z, k = 1) => {
    const a = me();
    const dx = x - a.pos.x;
    const dz = z - a.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    bot.ax.x = (dx / d) * k;
    bot.ax.y = (-dz / d) * k;
    return d;
  };
  const fail = (what) => {
    const a = me();
    const m = adv.mate;
    throw new Error(`${what} at ${adv.time.toFixed(1)}s; ${adv.playing} at ${a.pos.x.toFixed(1)},${a.y.toFixed(1)},${a.pos.z.toFixed(1)}; partner at ${m.pos.x.toFixed(1)},${m.y.toFixed(1)},${m.pos.z.toFixed(1)}`);
  };
  const B = {
    adv,
    L,
    me,
    W: L.pieces.find((p) => p.kind === 'hworld').state,
    named: (name, i = 0) => L.pieces.filter((p) => p.name === name)[i],
    async wait(s) {
      stop();
      const end = adv.time + s;
      while (adv.time < end) await frame();
    },
    async until(fn, timeout = 20, what = 'until') {
      const end = adv.time + timeout;
      while (!fn()) {
        if (adv.time > end) fail(`timeout: ${what}`);
        await frame();
      }
    },
    // walk to a spot at walking speed; a small ledge in the way is hopped, as a person would
    async go(x, z, { r = 0.45, timeout = 30 } = {}) {
      const end = adv.time + timeout;
      let stuck = 0;
      let lx = 1e9;
      let lz = 0;
      while (steer(x, z) > r) {
        if (adv.time > end) fail(`could not walk to ${x},${z}`);
        await frame();
        const a = me();
        stuck = Math.hypot(a.pos.x - lx, a.pos.z - lz) < 0.004 && !(a.respawn > 0) ? stuck + 1 : 0;
        lx = a.pos.x;
        lz = a.pos.z;
        if (stuck > 8) {
          bot.pressed.add('jump');
          stuck = 0;
        }
      }
      stop();
    },
    // jump up onto something: steer at it and jump, with the second jump if it is still above
    async climb(x, y, z, { timeout = 18, r = 1.1 } = {}) {
      const end = adv.time + timeout;
      let tries = 0;
      for (;;) {
        const a = me();
        const d = steer(x, z);
        if (a.y >= y - 0.2 && d < r + 0.5) break;
        if (adv.time > end) fail(`could not climb to ${x},${y},${z} (at y ${a.y.toFixed(2)})`);
        if (a.y <= a.ground + 0.02 && d < 3.4) {
          bot.pressed.add('jump');
          tries++;
        } else if (a.vy < 1.2 && a.y < y - 0.4 && a.jumps === 1) bot.pressed.add('jump');
        await frame();
      }
      stop();
      return tries;
    },
    // hold the penlight on something: face it and hold the button
    async beam(pos, s = 0.6, { walkTo = null } = {}) {
      if (walkTo) await B.go(walkTo[0], walkTo[1]);
      const end = adv.time + s;
      while (adv.time < end) {
        const a = me();
        steer(pos[0], pos[2], 0.001); // face it without walking into it
        bot.ax.x *= 0.001;
        bot.ax.y *= 0.001;
        const dx = pos[0] - a.pos.x;
        const dz = pos[2] - a.pos.z;
        a.yaw = Math.atan2(dx, dz);
        bot.held.add('action');
        await frame();
      }
      bot.held.delete('action');
      stop();
    },
    // light a glow piece by name and leave it lit
    async light(name, s = 0.5, i = 0) {
      const p = B.named(name, i);
      if (!p) fail(`no piece called ${name}`);
      await B.beam([p.pos.x, p.pos.y, p.pos.z], s);
      if (!p.state.o) fail(`${name} did not light`);
      return p;
    },
    // press Call and wait for Homama to do his half, holding the beam if the job needs light
    async callMate(fn, { timeout = 26, beam = null, what = 'the partner' } = {}) {
      const end = adv.time + timeout;
      let next = 0;
      while (!fn()) {
        if (adv.time > end) fail(`${what} never happened`);
        if (adv.time > next) {
          bot.pressed.add('call');
          next = adv.time + 1.2;
        }
        if (beam) {
          const b = typeof beam === 'function' ? beam() : beam;
          const a = me();
          a.yaw = Math.atan2(b[0] - a.pos.x, b[2] - a.pos.z);
          bot.held.add('action');
        }
        stop();
        await frame();
      }
      bot.held.delete('action');
      stop();
    },
    // keep walking toward something that moves, holding the beam on it
    async follow(fn, { until, timeout = 30, beam = false, r = 0.5 } = {}) {
      const end = adv.time + timeout;
      while (!until()) {
        if (adv.time > end) fail('followed too long');
        const t2 = fn();
        const a = me();
        const d = Math.hypot(t2[0] - a.pos.x, t2[2] - a.pos.z);
        if (d > r) steer(t2[0], t2[2], Math.min(1, d / 1.5));
        else stop();
        if (beam) {
          a.yaw = Math.atan2(t2[0] - a.pos.x, t2[2] - a.pos.z);
          bot.held.add('action');
        }
        await frame();
      }
      bot.held.delete('action');
      stop();
    },
    async act() {
      bot.pressed.add('action');
      await frame();
      await B.wait(0.3);
    },
    look: (s = 3.4) => B.wait(s), // a person looking at a new puzzle before trying it
    read: (s = 2.6) => B.wait(s), // a line being read
  };

  // ---------------------------------------------------------------- the route, stretch by stretch
  const STRETCH = [
    [
      'The rug at night',
      async () => {
        await B.read(5.2); // the two opening lines
        await B.go(-1.2, -5.4);
        await B.read(2.6);
        await B.look(3);
        await B.light('rug star', 0.6);
        await B.climb(-2.6, 0.9, -9.4);
        await B.go(1.2, -7.4);
        await B.callMate(() => B.named('first paperclip').state.n >= 1, { what: 'the first paperclip' });
        await B.climb(2.9, 0.9, -9.9);
        await B.go(-6, -10.6);
      },
    ],
    [
      'The glow stars up the sofa',
      async () => {
        await B.look(3.6);
        const seam = (i) => [-12.4 + (18.6 * (i + 0.5)) / 20, 0.45 + (5.35 * (i + 1)) / 20, -13.1];
        await B.go(-12.4, -11.6);
        await B.climb(seam(0)[0], seam(0)[1], -13.1, { r: 1.6 });
        for (const [k, i] of [5, 11, 17].entries()) {
          const before = seam(i - 1);
          await B.go(before[0], -13.1, { r: 0.9, timeout: 20 });
          if (k === 0) await B.look(3);
          await B.light(`star ${k + 1}`, 0.5);
          const at2 = seam(i);
          await B.go(at2[0] + 1.2, -13.1, { r: 1.2, timeout: 16 });
        }
        await B.go(6.2, -14.2, { r: 1, timeout: 18 });
        await B.go(4, -17.4, { r: 1.2, timeout: 16 });
        // the branch to the photo strip: a star onto the raised cushion at the far left
        await B.look(2.6);
        await B.go(-6.6, -19.8, { r: 1.2, timeout: 22 });
        await B.light('side star', 0.5);
        await B.go(-8.4, -19.8, { r: 0.8, timeout: 14 });
        await B.go(-11.2, -19.8, { r: 0.8, timeout: 14 });
        await B.until(() => adv.drops >= 1, 6, 'the photo strip');
        await B.read(2.4);
        await B.go(-6, -20.4, { timeout: 18 });

        await B.go(0, -20.4);
        await B.read(2.6);
      },
    ],
    [
      'The tin lid over the gap',
      async () => {
        await B.look(3.4);
        await B.go(4.4, -22.2);
        await B.callMate(() => B.named('tin lid').state.n >= 1, { what: 'the tin lid' });
        await B.read(2.2);
        await B.go(0, -24.8);
        await B.go(0, -26.5);
        await B.go(0, -30);
        await B.go(0, -32.4);
      },
    ],
    [
      'The curtain rail',
      async () => {
        await B.go(-6, -34.6);
        await B.go(-8, -38.4, { timeout: 20 });
        await B.look(3);
        for (const [i, z] of [-42.4, -43.4, -44.4].entries()) {
          await B.go(-8, z + 1.4, { r: 0.8, timeout: 16 });
          await B.light(`back star ${i + 1}`, 0.5);
          await B.go(-8, z, { r: 0.7, timeout: 14 });
        }
        await B.go(-8, -45.4, { r: 0.9, timeout: 14 });
        await B.read(2.6);
        await B.callMate(() => Math.abs(adv.mate.y - 9.25) < 0.8 || adv.mate.pos.z < -46, { what: 'Homama on the rail', timeout: 24 });
        await B.go(-1, -45.4, { r: 0.9, timeout: 16 });
        await B.go(0, -48.4, { r: 0.9, timeout: 16 });
        await B.go(-9.8, -52.2, { timeout: 20 });
      },
    ],
    [
      'The record player',
      async () => {
        await B.look(4);
        await B.read(5);
        await B.go(-4, -52.4);
        await B.go(4.4, -52.6);
        await B.callMate(() => B.W.armIn >= 1, { what: 'the needle arm swinging in', timeout: 30 });
        await B.read(2.4);
        // wait for a label to come round to the front rim, light it and ride to the far side
        const lab = () => {
          const ps = L.pieces.filter((p) => p.name === 'record label');
          return ps[0].pos.z > ps[1].pos.z ? ps[0] : ps[1];
        };
        await B.go(0, -54.1, { r: 0.5 });
        await B.until(() => lab().pos.z > -56.6 && Math.abs(lab().pos.x) < 2.2, 30, 'a label at the near rim');
        const p = lab();
        await B.beam([p.pos.x, p.pos.y, p.pos.z], 0.35);
        await B.follow(() => [p.pos.x, p.pos.y, p.pos.z], { until: () => me().pos.z < -64.5, timeout: 40, beam: true, r: 0.4 });
        await B.until(() => me().pos.z < -66 || p.pos.z < -66, 20, 'the far side');
        await B.go(0, -70);
        await B.go(0, -71.6);
        await B.read(2.4);
      },
    ],
    [
      'Mishmish, round one',
      async () => {
        await B.go(0, -76);
        await B.go(0, -82.4);
        await B.go(0, -84.6);
        await B.read(6.4);
        await B.go(0, -85.6, { r: 0.6 });
        await B.look(3.4);
        const cat = [7, 4.6, -94];
        await B.callMate(() => B.W.round >= 1, { beam: cat, timeout: 60, what: 'the ball dragged away' });
        await B.read(2.4);
        await B.go(-3, -92);
        await B.go(-3, -97.6);
      },
    ],
    [
      'Mishmish, round two',
      async () => {
        await B.read(2.4);
        await B.look(3);
        await B.go(-2, -100.4);
        await B.callMate(() => B.W.round >= 2, { beam: [0, 4.6, -104.6], timeout: 40, what: 'the ball on his collar' });
        await B.read(2.6);
        // cross the doorway between sweeps of the tail
        await B.until(() => Math.abs(Math.sin(B.W.tail) * 10) > 6, 14, 'the tail out of the way');
        await B.go(0, -106.4, { timeout: 14 });
        await B.go(0, -110);
      },
    ],
    [
      'Mishmish, round three: the wave',
      async () => {
        await B.read(2.4);
        await B.look(3);
        await B.climb(0, 0.95, -111.6, { timeout: 12, r: 2 });
        await B.until(() => me().pos.z < -124 || B.W.round >= 3, 30, 'the wave to the end of the rug');
        await B.go(0, -126.8);
        await B.read(5);
        await B.go(0, -128.4);
      },
    ],
    [
      'The paperclip bridge',
      async () => {
        await B.look(3.6);
        await B.light('leg star 1', 0.5);
        await B.climb(-8.4, 1.6, -130.4);
        await B.light('leg star 2', 0.5);
        await B.climb(-8.4, 3.2, -130.4);
        await B.climb(-8.4, 4.9, -131.8);
        await B.go(4.4, -131.6);
        await B.callMate(() => B.named('paperclips').state.n >= 3, { what: 'three paperclips', timeout: 34 });
        await B.read(2.6);
        await B.look(3);
        await B.go(0, -132.6);
        await B.light('drawpad stripe', 0.5);
        await B.go(0, -136, { timeout: 12 });
        await B.go(0, -141, { timeout: 12 });
        await B.go(0, -143.4);
      },
    ],
    [
      'The sunroom and the toy stash',
      async () => {
        await B.go(0, -146);
        await B.go(0, -151.4);
        await B.go(0, -153.6);
        await B.read(2.6);
        await B.look(3);
        await B.go(-8, -161);
        await B.callMate(() => B.named('bottle cap').state.n >= 1, { what: 'the bottle cap', timeout: 26 });
        await B.go(-9.2, -161, { r: 0.6 });
        await B.until(() => adv.drops >= 2, 8, 'the bottle cap found');
        await B.read(2.4);
        await B.go(-4, -170);
        await B.go(4, -172.4);
        await B.read(2.6);
      },
    ],
    [
      'The watering can and the cork',
      async () => {
        await B.look(4);
        await B.go(6.6, -176.6);
        await B.callMate(() => B.W.tip > 0.4, { what: 'the can tipping', timeout: 26 });
        await B.read(2.2);
        await B.go(9, -176, { r: 0.7 });
        await B.until(() => me().y > 6.6, 26, 'the cork lift');
        await B.beam([6.2, 7.5, -174.6], 0.6);
        await B.climb(6.2, 7.5, -174.6, { timeout: 10, r: 1.6 });
        await B.go(8.6, -177.4);
        await B.go(10.6, -180.4, { r: 0.7 });
        await B.act();
        await B.until(() => !!B.named('bead chain', 0).state.on || !!L.pieces.find((p) => p.kind === 'lever').state.on, 6, 'the lever');
        await B.callMate(() => Math.abs(adv.mate.y - 7.5) < 0.9, { what: 'Homama up the bead chain', timeout: 26 });
        await B.read(2.2);
        await B.go(7.4, -180.4);
      },
    ],
    [
      'The moth, the key and the cat flap',
      async () => {
        await B.look(4);
        await B.go(4.6, -190);
        await B.go(4.6, -194.4);
        await B.beam([-1.4, 11.8, -198.6], 2.6);
        await B.until(() => B.W.key >= 1, 10, 'the moth knocking the key off');
        await B.read(2.4);
        await B.callMate(() => B.W.key >= 2, { what: 'the key caught', timeout: 20 });
        await B.read(2.4);
        await B.callMate(() => B.W.flap > 0.5, { what: 'the key turned in the lock', timeout: 26 });
        await B.read(2.4);
        await B.go(2.6, -197.6);
        await B.climb(0, 7.4, -200.2, { timeout: 10, r: 1.6 });
        await B.light('tunnel stripe', 0.6);
        await B.go(0, -203, { timeout: 12 });
        await B.go(0, -206, { timeout: 12 });
        await B.read(2.4);
        await B.go(0, -206.4);
      },
    ],
    [
      'The path at dawn',
      async () => {
        await B.look(3.4);
        await B.go(0, -211.6, { timeout: 16 });
        await B.go(0, -214);
        await B.read(2.4);
        await B.light('chalk drawing', 0.5, 0);
        await B.go(0, -221, { timeout: 12 });
        await B.go(0, -228);
      },
    ],
    [
      'The snail trail and the brass tacks',
      async () => {
        await B.look(3.4);
        await B.light('chalk drawing', 0.5, 1);
        await B.go(0, -235, { timeout: 12 });
        await B.go(0, -242);
        await B.look(3);
        for (const [i, z] of [-252, -259, -266].entries()) {
          await B.light('chalk over the trail', 0.5, i);
          await B.go(4.2, z, { timeout: 14, r: 0.7 });
        }
        await B.go(0, -270.4, { timeout: 14 });
      },
    ],
    [
      'The chalk heart and the fountain',
      async () => {
        await B.look(3.2);
        await B.light('chalk heart', 0.6);
        await B.climb(0, 2.6, -276.6, { timeout: 12, r: 1.4 });
        await B.until(() => adv.drops >= 3, 8, 'the chalk heart keepsake');
        await B.read(2.4);
        await B.go(0, -279, { timeout: 12 });
        await B.climb(0, 8.2, -283.4, { timeout: 20, r: 2.2 });
        await B.go(0, -284.4);
        await B.read(5.2);
        await B.callMate(() => adv.done, { what: 'the exit with both of them on it', timeout: 26 });
      },
    ],
  ];

  async function* run() {
    for (const [i, [name, fn]] of STRETCH.entries()) {
      if (i < from || i > to) continue;
      const t0 = adv.time;
      try {
        await fn();
      } catch (e) {
        yield { done: true, error: `${name}: ${e.message}`, t: adv.time, marks, drops: adv.drops, cp: adv.lastCp?.i };
        return;
      }
      yield { shot: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, t: adv.time, took: Math.round((adv.time - t0) * 10) / 10, drops: adv.drops, cp: adv.lastCp?.i };
    }
    yield { done: true, t: adv.time, marks, drops: adv.drops, finished: !!adv.done };
  }
  return run();
}
