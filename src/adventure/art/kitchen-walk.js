// A walking player for chapter 2 of Side by Side: the test that measures how long the chapter takes.
// The game never loads this. It plays alone the way a person would: it pushes the stick toward a spot at
// walking speed, presses Jump, holds the tool button, presses Call, reads the lines and waits for the
// partner. It never moves a character itself and never changes the speed of anything.
//
//   const W = await import('./src/adventure/art/kitchen-walk.js');
//   const run = W.start(window.__sbs.adv, { fast: true, route: W.kitchen });   // or W.kitchenH, as Homama
//   await run.next();          // -> { shot, t } at each picture, { done, marks, ... } at the end
//
// `fast` steps the chapter's own update() at 1/30 s in a loop instead of waiting for the screen, because
// the test machine draws a few frames a second. The clock reported is the chapter's own (adv.time).

import { END } from './kitchen-art.js';
import { ZE, SPONGE } from './kitchen-beyond.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function start(adv, { fast = true, route = kitchen } = {}) {
  const L = adv.L;
  const bot = { ax: { x: 0, y: 0 }, held: new Set(), pressed: new Set() };
  const input = adv.ctx.input;
  const old = { axis: input.axis, held: input.held, pressed: input.pressed };
  input.axis = () => bot.ax;
  input.held = (n) => bot.held.has(n);
  input.pressed = (n) => bot.pressed.delete(n);
  const marks = [];
  let n = 0;
  let T = performance.now() / 1000;
  let fell = 0;
  let last = '';
  const frame = async () => {
    if (adv.done) throw new Error('done');
    // a note of every time the player is put back at a flag, and where they were just before
    const a0 = adv.me;
    if (a0.respawn > 0 && !fell) marks.push({ name: `fell ${last}`, t: Math.round(adv.time * 10) / 10 });
    fell = a0.respawn > 0 ? 1 : 0;
    if (!fell) last = `${a0.pos.x.toFixed(1)},${a0.y.toFixed(2)},${a0.pos.z.toFixed(1)}`;
    if (fast) {
      T += 1 / 30;
      adv.update(1 / 30, T);
      if (++n % 240 === 0) await sleep(0);
    } else await new Promise((r) => requestAnimationFrame(r));
  };
  const me = () => adv.me;
  const mate = () => adv.mate;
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
    const m = mate();
    throw new Error(`${what} at ${adv.time.toFixed(1)}s, ${adv.playing} at ${a.pos.x.toFixed(1)},${a.y.toFixed(1)},${a.pos.z.toFixed(1)}; partner at ${m.pos.x.toFixed(1)},${m.y.toFixed(1)},${m.pos.z.toFixed(1)} respawn ${m.respawn || 0} job ${adv.follower.job ? adv.follower.job.p.name || adv.follower.job.p.kind : '-'}; raft ${B.W.raft.toFixed(2)} to ${B.W.raftGo} from ${B.W.raftFrom} deck ${JSON.stringify(B.named('raft').state)}`);
  };
  const B = {
    adv,
    L,
    me,
    mate,
    W: L.pieces.find((p) => p.kind === 'kworld').state,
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
    // Walk to a spot; a small thing in the way is hopped, as a person would
    async go(x, z, { r = 0.3, timeout = 25 } = {}) {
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
        if (stuck > 20 && a.y <= a.ground + 0.02) {
          bot.pressed.add('jump');
          stuck = 0;
        }
      }
      stop();
    },
    // Jump to a spot: one press, and a second at the top of the first if `double`
    async hop(x, z, { double = false, timeout = 6 } = {}) {
      const end = adv.time + timeout;
      for (let i = 0; i < 5; i++) {
        steer(x, z, 0.4);
        await frame();
      }
      bot.pressed.add('jump');
      let second = !double;
      let air = 0;
      for (;;) {
        const a = me();
        if (steer(x, z, 1) < 0.2) stop();
        await frame();
        air += 1 / 30;
        if (!second && a.vy < 0.8 && air > 0.2) {
          bot.pressed.add('jump');
          second = true;
        }
        if (air > 0.3 && a.y <= a.ground + 0.02) break;
        if (adv.time > end) fail(`hop to ${x},${z} never landed`);
      }
      stop();
    },
    // Jump until you are standing at height h near the spot (a person misses now and then too)
    async hopTo(x, z, h, opt = {}) {
      for (let i = 0; i < 6; i++) {
        await B.hop(x, z, opt);
        if (Math.abs(me().y - h) < 0.2 && Math.hypot(me().pos.x - x, me().pos.z - z) < 1.6) return;
        marks.push({ name: `miss ${x},${z}`, t: Math.round(adv.time * 10) / 10 });
        await B.wait(0.6);
      }
      fail(`could not jump to ${x},${z} at ${h}`);
    },
    async face(x, z) {
      for (let i = 0; i < 50; i++) {
        const a = me();
        let d = Math.atan2(x - a.pos.x, z - a.pos.z) - a.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        if (Math.abs(d) < 0.2) break;
        steer(x, z, 0.1);
        await frame();
      }
      stop();
    },
    // Hold the tool button until done(); face the thing first, with a short human pause
    async use(x, z, done, timeout = 14, what = 'tool') {
      await B.face(x, z);
      await B.wait(0.3);
      bot.held.add('action');
      const end = adv.time + timeout;
      while (!done()) {
        if (adv.time > end) {
          bot.held.delete('action');
          fail(`timeout: ${what}`);
        }
        await frame();
      }
      bot.held.delete('action');
      await B.wait(0.2);
    },
    hold: (on) => (on ? bot.held.add('action') : bot.held.delete('action')),
    async frames(n) {
      for (let i = 0; i < n; i++) await frame();
    },
    call(on) {
      if (!!adv.called !== !!on) adv.call();
    },
    async together(timeout = 16, d = 3.6) {
      await B.until(() => Math.hypot(me().pos.x - mate().pos.x, me().pos.z - mate().pos.z) < d && Math.abs(me().y - mate().y) < 1.3 && !(mate().respawn > 0), timeout, 'partner never arrived');
    },
    mark: (name) => marks.push({ name, t: Math.round(adv.time * 10) / 10 }),
  };
  async function* run() {
    let err = null;
    try {
      for await (const shot of route(B)) yield { shot, t: adv.time };
    } catch (e) {
      if (e.message !== 'done') err = e.message;
    }
    stop();
    Object.assign(input, old);
    yield { done: true, finished: !!adv.done, time: Math.round(adv.time), marks, err, keepsakes: L.collects.filter((c) => c.got).length, of: L.collects.length };
  }
  return run();
}

const chY = (x) => (2.6 * (x + 1)) / 10.5;

// The chapter played alone. `asH` plays Homama (the remote) and lets Roji help; otherwise Roji plays and
// Homama helps. `keeps` goes after the three keepsakes too (Roji's run does).
async function* play(B, asH, resume = false) {
  const { W, adv } = B;
  const me = B.me;
  if (asH && adv.playing !== 'homama') adv.swap();
  if (!asH && adv.playing !== 'roji') adv.swap();
  const deck = B.named('raft');
  const ring = B.named('hot ring');
  const vent = B.named('kettle vent');
  const honey = B.named('honey');
  const wrap = B.named('shawarma');
  const hinge = B.named('flap hinge');
  const micro = B.named('Microwave');
  const mixer = B.named('Mixer');
  const cubes = B.L.pieces.filter((p) => p.name === 'cube');
  const rapids = B.L.pieces.filter((p) => p.name === 'rapid');
  const plat = B.L.pieces.find((p) => p.kind === 'mover');
  const lidUp = () => mixer.running && mixer.phase() > 0.4 && mixer.phase() < 0.9;
  // press my own tool once, standing where I am (Homama in a ring)
  const press = async (p, what) => {
    await B.wait(0.4);
    await B.until(() => !p.state.c, 6, `${what} cooling`);
    B.hold(true);
    await B.until(() => p.running, 3, `${what} did not run`);
    B.hold(false);
  };

  // Each block is the walk from one flag to the next: block k runs when the saved flag is k or earlier
  // (a reload continues from a flag). The far end of the counter and the oven are functions of their own.
  const F = Math.max(adv.far || 0, resume ? 5 : 0);
  if (F >= 8) {
    yield* beyond(B, asH);
    return;
  }
  if (F > 0) {
    await B.wait(1.5);
    yield 'resumed';
  }
  if (F <= 0) {
  // ---- 1. the floor and the latte spill
  B.mark('1 floor and spill');
  await B.wait(2.4);
  yield 'fridge-shot'; // the camera is on the fridge while the first two lines play
  await B.wait(3.2);
  yield 'start';
  await B.go(-1, -5);
  await B.wait(1);
  await B.go(0, -11.5);
  await B.wait(3); // "Spray on three", the sign
  await B.wait(4); // working out the raft and the ring
  B.call(true);
  if (asH) {
    await B.go(2.9, -13.6);
    await press(B.named('Extractor fan', 0), 'fan');
    await B.until(() => W.raft < 0.02, 16, 'raft to the near bank');
    await B.until(() => deck.frozen, 14, 'Roji freezing the raft');
    yield 'raft-frozen';
    await press(B.named('Extractor fan', 0), 'fan');
    await B.go(0.9, -14.7, { r: 0.4 });
    await B.go(0.6, -16.8, { r: 0.5 });
  } else {
    await B.go(1.2, -13.9);
    await B.until(() => W.raft < 0.02, 20, 'Homama calling the raft');
    await B.wait(0.6);
    await B.use(0, -17, () => deck.frozen, 8, 'freeze the raft');
    yield 'raft-frozen';
    await B.go(0, -16.8, { r: 0.5 });
  }
  // half-way: change over at the cookie. The frost will not last a second leg, so wait it out there.
  await B.until(() => Math.abs(W.raft - 0.5) < 0.02, 16, 'raft to the cookie');
  await B.go(asH ? 3.5 : 2.7, -23, { r: 0.3 });
  yield 'cookie';
  await B.wait(2); // working out why the deck is flickering
  for (let k = 0; k < 4 && Math.abs(W.raft - 0.5) < 0.02; k++) {
    if (asH) {
      await B.until(() => deck.frozen && deck.state.t > 9, 40, 'Roji freezing the raft again');
      await press(B.named('Extractor fan', 1), 'fan at the cookie');
      await B.go(0.5, -23, { r: 0.5, timeout: 5 });
    } else {
      await B.until(() => !deck.frozen && !deck.state.c, 16, 'the deck thawing');
      await B.use(0, -23, () => deck.frozen, 8, 'freeze the raft again');
      await B.go(0.5, -23, { r: 0.5, timeout: 5 });
      // if the partner is not there to ring the fan in time, step back onto the cookie before it thaws
      await B.until(() => Math.abs(W.raft - 0.5) > 0.02 || !deck.frozen || deck.state.t < 3.4, 14, 'the fan at the cookie');
      if (Math.abs(W.raft - 0.5) < 0.02) await B.go(2.7, -23, { r: 0.3 });
    }
  }
  await B.until(() => W.raft > 0.98, 20, 'crossing');
  await B.go(-1.5, -32.4);
  yield 'raft-across';
  }
  if (F <= 1) { // from flag 1
  await B.go(-2, -33.6);
  await B.together(18);
  if (!asH) {
    // keepsake 2: the note's corner lifts when the fan runs from the far ring
    await B.go(7.2, -35.2);
    await B.wait(2.5);
    await B.until(() => W.peel >= 1, 14, 'the note peeling');
    await B.go(8.6, -36, { r: 0.4 });
    await B.wait(1.5);
  }
  if (asH) {
    // keepsake 2 as Homama: her own press at the far bank's ring starts the draught that lifts the note
    await B.go(7.2, -35.2);
    await B.wait(2.5);
    const far = B.L.pieces.filter((p) => p.name === 'Extractor fan').sort((p, q) => p.pos.z - q.pos.z)[0];
    await B.go(far.pos.x, far.pos.z, { r: 0.4 });
    await press(far, 'fan at the far ring');
    await B.until(() => W.peel >= 1, 14, 'the note peeling');
    await B.go(8.6, -36, { r: 0.4 });
    await B.wait(1.5);
    await B.go(-2, -33.6);
  }

  // ---- 2. ice stairs
  B.mark('2 ice stairs');
  await B.go(3, -40.4);
  await B.wait(3); // read the sign, look up at the counter
  await B.wait(5); // working out the cubes
  yield 'ice-start';
  const slots = [0.4, 3.3, 6.2];
  for (const [i, s] of slots.entries()) {
    const welded = () => cubes.some((c) => c.state.o && Math.abs(c.state.x - s) < 1);
    if (asH) {
      await B.go(4.6, -39.6);
      for (let k = 0; k < 4 && !welded(); k++) {
        await press(B.named('Ice dispenser'), 'ice');
        await B.until(() => welded() || !cubes.some((c) => c.state.m === 1), 12, 'cube sliding');
      }
      if (!welded()) throw new Error(`Roji never welded slot ${i}`);
    } else {
      await B.go(s + 0.4, -41.3);
      await B.face(s, -43.25);
      for (let k = 0; k < 5 && !welded(); k++) {
        await B.until(() => cubes.some((c) => c.state.m === 1 && c.state.x - s < 0.5 && c.state.x - s > -0.2), 16, 'a cube reaching the slot');
        B.hold(true);
        await B.wait(0.35);
        B.hold(false);
      }
      if (!welded()) throw new Error(`could not weld slot ${i}`);
    }
    await B.wait(0.8);
  }
  yield 'ice-stairs';
  const cx = (s) => cubes.find((c) => c.state.o && Math.abs(c.state.x - s) < 1).state.x;
  // Knocked off the stairs to the floor (a Swap pressed in the air spends the second jump): a person walks
  // back to the first cube and climbs again
  for (let again = 0; ; again++) {
    try {
      await B.go(cx(0.4) - 0.2, -41.4);
      await B.hopTo(cx(0.4), -43.25, chY(cx(0.4)) + 1.1, { double: true });
      await B.hopTo(cx(3.3), -43.25, chY(cx(3.3)) + 1.1, { double: true });
      await B.hopTo(cx(6.2), -43.25, chY(cx(6.2)) + 1.1, { double: true });
      await B.hop(6.6, -45.4);
      break;
    } catch (e) {
      if (again >= 2) throw e;
      B.mark('ice stairs again');
    }
  }
  }
  if (F <= 2) { // from flag 2
  await B.go(7.2, -46.6);
  yield 'counter';
  await B.together(18);

  // ---- 3. the stove, the turntable, the steam
  B.mark('3 stove and spice shelf');
  await B.go(6.4, -51.6);
  await B.wait(5); // two lines
  await B.wait(3); // the glowing ring
  await B.go(5.3, -52);
  if (asH) await B.until(() => ring.frozen, 12, 'Roji cooling the ring');
  else await B.use(2.5, -52, () => ring.frozen, 8, 'cool the ring');
  await B.go(-0.6, -52, { timeout: 7 });
  yield 'ring-cool';
  if (!asH) {
    // keepsake 3: the beans in the grinder drawer
    await B.go(-8.4, -45.6);
    await B.wait(1.5);
    const cond = B.named('drawer drip');
    await B.face(-9.5, -46.6);
    // The drawer is open for two seconds in seven, and the frost only holds it if it lands while it is open:
    // a moment late and it shuts again. A person tries again at the next opening; so does the walker.
    for (let k = 0; k < 4; k++) {
      await B.until(() => W.drawer > 0.85, 10, 'the drawer opening');
      await B.use(-9.5, -46.6, () => cond.frozen, 4, 'freeze the drawer drip');
      if (cond.state.t > 2.6 && W.drawer > 0.7) break;
      B.mark('miss the grinder drawer');
      await B.until(() => !cond.frozen && W.drawer < 0.3, 14, 'the drip thawing');
    }
    await B.go(-11, -46.1, { r: 0.4 });
    await B.wait(1.2);
    yield 'beans';
    await B.go(-8, -46.6);
  }
  if (asH) {
    // keepsake 3 as Homama: she waits by the drawer and he freezes the drip that holds it open
    await B.go(-8.4, -45.6);
    await B.wait(1.5);
    const cond = B.named('drawer drip');
    await B.until(() => W.drawer > 0.85 && cond.frozen, 20, 'Roji freezing the drawer drip');
    await B.go(-11, -46.1, { r: 0.4 });
    await B.wait(1.2);
    yield 'beans';
    await B.go(-8, -46.6);
  }
  await B.wait(6); // look at the microwave, read the sign, work it out
  if (asH) {
    await B.go(-3.6, -52.2);
    await press(micro, 'microwave');
    await B.go(-7.2, -53.7, { r: 0.5, timeout: 5 });
  } else {
    await B.go(-7.2, -53.7, { r: 0.4 });
  }
  await B.until(() => plat.state.p > 0.98 && me().y > 5.2, 22, 'riding the rice bowl up');
  yield 'turntable-top';
  if (asH) await B.until(() => vent.frozen, 12, 'Roji shutting the vent');
  else await B.use(-2.2, -58.9, () => vent.frozen, 8, 'shut the vent');
  await B.go(-3.4, -60.4, { timeout: 6 });
  }
  if (F <= 3) { // from flag 3
  await B.go(1.5, -60.4);
  yield 'spice-shelf';
  await B.together(18);

  // ---- 4. the fridge
  B.mark('4 fridge: cakes and the jar');
  await B.go(3.2, -60.4);
  await B.wait(2); // the missing plank
  await B.hopTo(5, -60.4, 5.4);
  await B.hopTo(8, -60.4, 5.4, { double: true });
  await B.hopTo(10, -60.4, 5.4);
  await B.go(11, -60.4);
  }
  if (F <= 4) { // from flag 4
  await B.go(13.4, -59.7);
  await B.wait(5.5); // two lines, a look at the cave
  yield 'german-cake';
  await B.wait(4); // the sign, the soft cream
  const creams = B.L.pieces.filter((p) => p.name === 'cream');
  for (const [i, x] of [15.05, 16.95].entries()) {
    await B.go(x - 1.5, -59.6, { r: 0.25 });
    if (asH) await B.until(() => creams[i].frozen, 14, 'Roji stiffening the cream');
    else await B.use(x, -59.6, () => creams[i].frozen, 6, 'stiffen the cream');
  }
  await B.go(16.9, -59.6);
  await B.go(18.3, -59.6, { timeout: 5 });
  yield 'cream';
  await B.go(22.8, -59.6);
  await B.wait(3); // the sign, the jar
  await B.wait(5); // working out the lid
  if (asH) {
    await B.go(23.7, -60);
    for (let k = 0; k < 4 && !W.prop; k++) {
      await press(mixer, 'mixer');
      await B.until(() => !mixer.running, 6, 'mixer cycle');
    }
    if (!W.prop) throw new Error('Roji never set the honey');
    yield 'lid-propped';
    await B.go(19, -58);
  }
  await B.go(18.9, -55.5);
  await B.hopTo(20.2, -55.5, 3.7);
  await B.hopTo(21.4, -55.5, 4.4);
  await B.hopTo(22.6, -55.5, 5.1);
  await B.hop(24.3, -55.5);
  await B.until(() => me().y > 5.7, 4, 'getting onto the lid');
  await B.go(25.2, -55.5, { r: 0.4 });
  if (!asH) {
    await B.face(27.3, -55.5);
    for (let k = 0; k < 5 && !W.prop; k++) {
      await B.until(lidUp, 12, 'the lid hopping');
      B.hold(true);
      await B.wait(0.3);
      B.hold(false);
      await B.wait(0.5);
    }
    if (!W.prop) throw new Error('could not set the honey');
    yield 'lid-propped';
  }
  await B.wait(2.4); // the line
  await B.go(27.4, -55.5);
  await B.go(29.6, -55.2);
  await B.go(30.6, -52.5);
  yield 'pecan-top';
  await B.together(18);
  if (!asH) {
    // keepsake 1: the foil heart, up a frozen drip
    const drip = B.named('shelf drip');
    await B.go(31.2, -58.2);
    await B.use(31.2, -60.2, () => drip.frozen && drip.state.k > 0.95, 6, 'freeze the drip');
    await B.hopTo(31.2, -60.1, 9.9, { double: true });
    await B.hopTo(33, -60.4, 11.2, { double: true });
    await B.wait(1.6);
    yield 'heart';
    await B.go(31.4, -57.6);
  }
  if (asH) {
    // keepsake 1 as Homama: he freezes the drip, she climbs it
    const drip = B.named('shelf drip');
    await B.go(31.2, -58.2);
    await B.until(() => drip.frozen && drip.state.k > 0.95, 16, 'Roji freezing the shelf drip');
    await B.hopTo(31.2, -60.1, 9.9, { double: true });
    await B.hopTo(33, -60.4, 11.2, { double: true });
    await B.wait(1.6);
    yield 'heart';
    await B.go(31.4, -57.6);
  }
  }
  if (F <= 5) { // from flag 5
  B.mark('5 mansaf and the shawarma bridge');
  await B.go(33.6, -58.6);
  await B.go(35, -58.6);
  await B.go(36.4, -58.6);
  await B.go(37.7, -58.2);
  await B.go(37.6, -56);
  await B.go(37.6, -53.6);
  await B.wait(5.5); // two lines, the lake
  await B.wait(5); // working out the toaster and the wrap
  yield 'mansaf';
  if (asH) {
    await B.go(37.2, -49.6);
    await press(B.named('Toaster'), 'toaster');
  }
  await B.until(() => W.bread, 14, 'the toast landing');
  await B.wait(1);
  await B.go(35.4, -54);
  await B.go(40.5, -54, { timeout: 8 });
  yield 'lamb';
  if (asH) await B.until(() => wrap.frozen, 12, 'Roji stiffening the wrap');
  else await B.use(42.4, -54, () => wrap.frozen, 8, 'stiffen the wrap');
  await B.go(49.6, -54, { timeout: 7 });
  }
  if (F <= 6) { // from flag 6
  await B.go(51.6, -54);
  yield 'burger';
  await B.together(18);
  await B.wait(1.5);
  B.mark('6 the door flap');
  await B.go(54.9, -54);
  await B.go(56.2, -54);
  await B.go(56.6, -53);
  await B.wait(2.5); // the sign
  await B.wait(4); // working out the hinge and the chute
  if (asH) {
    await B.go(55.2, -50.2);
    for (let k = 0; k < 4 && !W.flap; k++) {
      await B.until(() => hinge.frozen, 14, 'Roji freezing the hinge');
      await press(B.named('Ice chute'), 'chute');
      await B.wait(1.6);
    }
  } else {
    await B.go(56, -54.4);
    for (let k = 0; k < 4 && !W.flap; k++) {
      await B.use(57, -55.4, () => hinge.frozen, 15, 'freeze the hinge');
      await B.wait(3);
    }
  }
  if (!W.flap) throw new Error('the flap never opened');
  yield 'flap';
  await B.go(57, -54);
  await B.go(60, -54);
  }
  if (F <= 7) { // from flag 7
  await B.go(61.4, -54);
  await B.together(18);

  // ---- the set piece: the latte river
  B.mark('7 latte river ride');
  await B.wait(4.5); // Mishmish, the glass going over, the line
  yield 'cup';
  await B.wait(3); // the sign
  await B.go(59.4, asH ? -61 : -59.4);
  for (let i = 0; i < 600 && W.sx < 66; i++) {
    steerTo(B, 64.6, asH ? -61 : -59.4); // shoulder to the slice, pushing, side by side (two walkers aiming at one spot turned each other away from it)
    await B.frames(1);
  }
  if (W.sx < 66) throw new Error('the slice never reached the river');
  yield 'pushed';
  await B.go(63.6, -59.4);
  await B.hopTo(65.6, -60, 3.75);
  await B.until(() => W.ride === 2, 6, 'the sled leaving');
  let shots = 0;
  while (W.ride === 2) {
    if (asH) {
      steerTo(B, 66, W.sz + 1.2);
      const v = B.named('Splashback vents');
      B.hold(v.assist !== false && !v.state.c);
    } else {
      steerTo(B, 66, W.sz - 1.5);
      const r = rapids.find((p) => !p.frozen && W.sz - p.pos.z > 0 && W.sz - p.pos.z < 8.5);
      B.hold(!!r && Math.abs(Math.atan2(Math.sin(me().yaw - Math.PI), Math.cos(me().yaw - Math.PI))) < 0.5);
    }
    await B.frames(3);
    if (shots < 3 && W.sz < [-70, -110, -160][shots]) {
      shots++;
      B.hold(false);
      yield `ride-${shots}`;
    }
  }
  B.hold(false);
  await B.until(() => W.ride === 4, 10, 'the spin across the sink');
  yield 'sink';
  }
  yield* beyond(B, asH);
}

// Past the sink: the three stretches at the far end of the counter
const LO = [0.55, 1.8, 3];
const HI = [1.5, 2.6, 9];
async function pressOnce(B, p, what) {
  await B.wait(0.4);
  await B.until(() => !p.state.c, 6, `${what} cooling`);
  B.hold(true);
  await B.until(() => p.running, 3, `${what} did not run`);
  B.hold(false);
}
async function* beyond(B, asH) {
  const { W, adv } = B;
  const me = B.me;
  const tap = B.named('Tap');
  const pond = B.named('sink water');
  const cooker = B.named('Rice cooker');
  const dry = B.named('Dishwasher');
  const trayP = B.named('tray');
  const hob = B.named('Hob');
  const [SX, SZ] = SPONGE;

  const F = adv.far || 0;
  if (F >= 12) {
    yield* ovenOn(B, asH);
    return;
  }
  if (F <= 8) {
  // ---- 8. the sink at high tide
  B.mark('8 the sink at high tide');
  await B.wait(1.5);
  await B.go(66, END - 12.6);
  await B.wait(5); // two lines
  await B.go(68.2, END - 18.4);
  await B.wait(2.5); // the sign
  await B.wait(4); // working out the plug, the tap and the sponge
  await B.go(72.4, END - 19);
  await B.go(72.6, END - 16);
  for (let i = 0; i < 900 && W.plug < 1; i++) {
    steerTo(B, 62, END - 16); // shoulder to the plug
    await B.frames(1);
  }
  if (W.plug < 1) throw new Error(`the plug never went in: ${W.plug.toFixed(2)} me ${me().pos.x.toFixed(1)},${me().y.toFixed(2)},${me().pos.z.toFixed(1)} yaw ${me().yaw.toFixed(2)} mate ${B.mate().pos.x.toFixed(1)},${B.mate().pos.z.toFixed(1)} owner ${B.L.owner}`);
  yield 'plug';
  await B.wait(2.4); // a line
  await B.go(64.8, SZ);
  // With two players the other one may have run the tap already: the sponge is on its way up, and the
  // sink puts anybody left in the water aboard. Standing on it at any height is aboard.
  try {
    await B.hopTo(SX + (asH ? 0.6 : -0.9), SZ, 1.2);
  } catch (e) {
    if (!(Math.abs(me().pos.x - SX) < 1.9 && Math.abs(me().pos.z - SZ) < 1.5 && me().y > 1.1)) throw e;
  }
  if (asH) {
    await B.go(SX + 0.6, SZ, { r: 0.25 });
    await pressOnce(B, tap, 'tap');
  } else await B.until(() => tap.running || W.tide > 0.2, 16, 'Homama running the tap');
  await B.wait(2.5);
  yield 'tap';
  await B.until(() => W.tide > 0.97 && !tap.running, 12, 'the sink filling');
  await B.wait(1.2);
  yield 'tide';
  if (asH) await B.until(() => pond.frozen, 9, 'Roji freezing the water');
  else await B.use(64.6, SZ - 3.6, () => pond.frozen, 7, 'freeze the water');
  yield 'ice';
  await B.go(63.4, SZ - 4);
  await B.go(62.4, END - 22.6);
  await B.go(62.4, END - 25.4);
  }
  if (F <= 9) { // from flag 9
  await B.go(62.5, -230.4);
  yield 'rack';
  await B.together(18);
  await B.wait(5); // two lines

  // ---- 9. the rice cooker, the dishwasher roof, the tray
  B.mark('9 rice cooker, dishwasher roof, tray slide');
  await B.go(62.6, -236.4);
  await B.wait(5); // two lines
  await B.wait(2.5); // the sign
  await B.wait(4); // working out the hot plate and its dial
  const plate = B.named('Hot plate');
  const stat = B.named('thermostat');
  await B.go(62.6, -238.6);
  for (let k = 0; k < 4 && W.boil < 0.99; k++) {
    await B.hopTo(62.6, -241.2, 3.95);
    if (asH) {
      await pressOnce(B, plate, 'hot plate');
      await B.until(() => stat.frozen || !plate.running, 5, 'Roji chilling the thermostat');
    } else {
      await B.until(() => plate.running || W.boil > 0.03, 16, 'Homama switching the hot plate on');
      await B.use(64, -239.1, () => stat.frozen || !plate.running, 5, 'chill the thermostat');
    }
    await B.until(() => W.boil > 0.99 || (!stat.frozen && !plate.running), 12, 'the pan lid rising');
    if (W.boil < 0.99) await B.until(() => W.boil < 0.03 && me().y < 4.2, 8, 'the pan lid settling');
  }
  if (W.boil < 0.99) throw new Error('the pan lid never reached the cooker');
  yield 'panlid';
  await B.go(62.6, -244.2, { timeout: 6 });
  await B.go(62.6, -245.4);
  yield 'lid';
  await B.wait(3); // looking at the lid and its ring
  if (asH) {
    await B.go(62.6, -246, { r: 0.3 });
    await pressOnce(B, cooker, 'rice cooker');
  } else await B.until(() => cooker.running || me().ride || me().y > 9, 16, 'Homama pressing the lid');
  await B.until(() => !me().ride && me().y > 9 && me().pos.z < -255, 8, 'the throw');
  }
  if (F <= 10) { // from flag 10
  yield 'roof';
  await B.together(16);
  await B.wait(5); // two lines
  await B.go(62.6, -259.4);
  await B.wait(2.5); // the sign
  await B.wait(4); // working out the vent
  if (asH) {
    await B.go(65.6, -259.6);
    for (let k = 0; k < 3 && W.snowTo < 1; k++) {
      await pressOnce(B, dry, 'dishwasher');
      await B.until(() => !dry.running || W.snowTo >= 1, 10, 'the drying cycle');
    }
  } else {
    await B.go(67.4, -258.2);
    for (let k = 0; k < 3 && W.snowTo < 1; k++) {
      await B.until(() => dry.running, 16, 'Homama running the dishwasher');
      await B.face(70.5, -256.6);
      B.hold(true);
      await B.until(() => !dry.running || W.snowTo >= 1, 10, 'the drying cycle');
      B.hold(false);
    }
  }
  if (W.snowTo < 1) throw new Error('the snow never drifted');
  await B.until(() => W.snow > 0.99, 5, 'the drift settling');
  yield 'snow';
  await B.wait(1.5);
  await B.go(70.5, -257.4);
  await B.go(70.5, -262.6, { timeout: 8 });
  await B.go(70.5, -263.6);
  await B.wait(2.5); // the sign
  yield 'books';
  if (asH) await B.until(() => trayP.frozen, 14, 'Roji frosting the tray');
  else await B.use(70.5, -265.4, () => trayP.frozen, 7, 'frost the tray');
  for (let i = 0; i < 300 && !me().ride; i++) {
    steerTo(B, 70.5, -267.4);
    await B.frames(1);
  }
  if (!me().ride) throw new Error('the slide never started');
  await B.frames(40);
  yield 'slide';
  await B.until(() => !me().ride, 6, 'the slide');
  await B.wait(1.5);
  yield 'pan';

  }
  if (F <= 11) { // from flag 11
  // ---- 10. the frying pan and the hob
  B.mark('10 the frying pan and the hob');
  await B.together(16);
  await B.wait(2.5); // the sign
  await B.wait(3.5); // looking at the glass, the rings and the splash of water
  const cubeP = B.named('pan water');
  for (let k = 0; k < 4 && me().pos.z > -292.4; k++) {
    await B.go(66.3 + (asH ? 0.6 : -0.6), -282.5);
    if (asH) await B.until(() => cubeP.frozen, 16, 'Roji freezing the water');
    else await B.use(66.3, -284.2, () => cubeP.frozen, 8, 'freeze the water in the pan');
    await B.wait(0.8);
    await B.hopTo(66.3 + (asH ? 0.45 : -0.45), -284.2, 4.5);
    yield 'cube';
    if (asH) await pressOnce(B, hob, 'hob');
    await B.until(() => W.cgo === 1 || !cubeP.frozen, 16, 'the ring going up');
    if (W.cgo === 1) await B.until(() => W.cgo !== 1, 6, 'the glide');
    await B.wait(0.8);
  }
  if (me().pos.z > -292.4) throw new Error('the ice cube never crossed the hob');
  await B.go(66.5, -295.4);
  yield 'hob';
  await B.together(18);
  }

  yield* ovenOn(B, asH);
}
// from the flag past the hob to the study door
async function* ovenOn(B, asH) {
  const { W, adv } = B;
  const me = B.me;
  const oven = B.named('Oven');
  const pane = B.named('caramel');
  const bell = B.named('Kitchen timer');
  const buns = B.L.pieces.filter((p) => p.name === 'bun');
  const F = adv.far || 0;
  if (F <= 12) {
  // ---- 11. the oven: buns for stairs, a pane of caramel
  B.mark('11 the oven: buns and caramel');
  await B.go(66.5, -296.6);
  await B.wait(5); // two lines
  await B.go(65, -298.6);
  await B.wait(2.5); // the sign
  await B.wait(5); // working out the buns
  const all = () => buns.every((p) => p.frozen);
  if (asH) {
    await B.go(61.4, -300.8);
    await B.wait(1.8);
    for (let k = 0; k < 4 && !all(); k++) {
      await B.until(() => buns.every((p) => p.frozen || p.state.h < 0.4), 9, 'the dough sinking back');
      await pressOnce(B, oven, 'oven');
      await B.until(() => !oven.running || all(), 10, 'the oven');
      if (!all()) await B.wait(1);
    }
  } else {
    await B.go(63.6, -302.6);
    await B.face(66, -303);
    for (let k = 0; k < 4 && !all(); k++) {
      await B.until(() => oven.running && buns.some((p) => !p.frozen && p.state.h < 0.6), 24, 'Homama lighting the oven');
      while (oven.running && !all()) {
        const i = buns.findIndex((p) => !p.frozen);
        const h = buns[i].state.h;
        B.hold(h >= LO[i] + 0.12 && h <= HI[i]);
        await B.frames(1);
      }
      B.hold(false);
    }
  }
  if (!all()) throw new Error(`the buns never set: ${buns.map((p) => `${p.state.o}/${p.state.h.toFixed(2)}/${p.state.t.toFixed(0)}/${!!p.tool}`).join(' ')} me ${me().pos.x.toFixed(1)},${me().y.toFixed(1)},${me().pos.z.toFixed(1)} yaw ${me().yaw.toFixed(2)}`);
  yield 'buns';
  await B.wait(1);
  const top = (i) => 3.85 + buns[i].state.h;
  await B.go(63, -301.5);
  await B.hopTo(64.7, -301.5, top(0), { double: true });
  await B.hopTo(66, -304, top(1), { double: true });
  await B.hopTo(67.3, -306.5, top(2), { double: true });
  yield 'climb';
  await B.hopTo(67.2, -309.4, 7.4, { double: true });
  }
  if (F <= 13) { // from flag 13
  await B.go(66, -310.4);
  yield 'ovenroof';
  await B.together(18);
  await B.wait(5); // two lines
  await B.go(68.2, -311.2);
  await B.wait(2.5); // the sign
  await B.wait(3.5); // looking at the pane and the timer
  if (asH) {
    await B.go(62.6, -311.2);
    for (let k = 0; k < 4 && !W.crack; k++) {
      await B.until(() => pane.frozen, 14, 'Roji chilling the caramel');
      await pressOnce(B, bell, 'timer');
      await B.wait(2);
    }
  } else {
    await B.go(66.2, -312.3);
    for (let k = 0; k < 4 && !W.crack; k++) {
      await B.use(66.2, -314.2, () => pane.frozen, 15, 'chill the caramel');
      await B.until(() => W.crack || !pane.frozen, 14, 'the timer');
    }
  }
  if (!W.crack) throw new Error('the caramel never broke');
  yield 'caramel';
  await B.wait(2.4); // a line

  // ---- 12. the balloon to the last shelf
  B.mark('12 the balloon');
  await B.go(66.2, -316.7);
  await B.wait(5); // two lines
  await B.wait(2.5); // the sign
  await B.wait(3); // looking at the case and the way ahead
  await B.go(66 + (asH ? 0.9 : -0.7), -318.2);
  yield 'case';
  await B.until(() => W.bal === 1, 8, 'the balloon leaving');
  const vent = B.named('Oven vent');
  const chill = B.named('balloon');
  let seen = 0;
  while (W.bal === 1) {
    if (asH) {
      steerTo(B, 66.9, W.bz + 0.3);
      B.hold(vent.assist !== false && !vent.state.c && !vent.state.o);
    } else {
      steerTo(B, 65.3, W.bz);
      B.hold(chill.assist !== false);
    }
    await B.frames(3);
    if (seen < 4 && W.bz < [-325, -333.5, -342, -357][seen]) {
      seen++;
      B.hold(false);
      yield `flight-${seen}`;
    }
    if (adv.time > 900) throw new Error('the balloon never landed');
  }
  B.hold(false);
  yield 'landed';
  await B.wait(2.4); // a line
  }
  if (F <= 14) { // from flag 14
  await B.go(66, -371);
  await B.wait(5); // two lines
  await B.go(66, ZE + 3.8);
  await B.until(() => adv.done, 20, 'both at the study door');
  }
}
// one frame's worth of stick toward a spot on the sled (the ride moves under them)
function steerTo(B, x, z) {
  const a = B.me();
  const d = Math.hypot(x - a.pos.x, z - a.pos.z);
  // face down the river when in place
  const ax = B.adv.ctx.input.axis();
  if (d < 0.35) {
    ax.x = 0;
    ax.y = 0.1;
  } else {
    ax.x = (x - a.pos.x) / d;
    ax.y = -(z - a.pos.z) / d;
  }
}

export async function* kitchen(B) {
  yield* play(B, false);
}
export async function* kitchenH(B) {
  yield* play(B, true);
}
// after a reload at the pecan cake's flag (run.mjs ... walk 5): the rest of the chapter from there
export async function* kitchenResume(B) {
  yield* play(B, false, true);
}
// from a reload at the sink's flag (run.mjs ... walk 8): only the far end of the counter
export async function* kitchenNew(B) {
  if (B.adv.playing !== 'roji') B.adv.swap();
  yield* beyond(B, false);
}
export async function* kitchenNewH(B) {
  if (B.adv.playing !== 'homama') B.adv.swap();
  yield* beyond(B, true);
}
// from a reload at the flag past the hob (run.mjs ... walk 12)
export async function* kitchenOven(B) {
  if (B.adv.playing !== 'roji') B.adv.swap();
  yield* ovenOn(B, false);
}
