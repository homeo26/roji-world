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

  if (resume) {
    await B.wait(1.5);
    yield 'resumed';
  }
  if (!resume) {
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
  await B.go(cx(0.4) - 0.2, -41.4);
  await B.hopTo(cx(0.4), -43.25, chY(cx(0.4)) + 1.1, { double: true });
  await B.hopTo(cx(3.3), -43.25, chY(cx(3.3)) + 1.1, { double: true });
  await B.hopTo(cx(6.2), -43.25, chY(cx(6.2)) + 1.1, { double: true });
  await B.hop(6.6, -45.4);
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
    await B.until(() => W.drawer > 0.85, 10, 'the drawer opening');
    await B.use(-9.5, -46.6, () => cond.frozen, 4, 'freeze the drawer drip');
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
  } // (everything above is skipped when the walk resumes from the pecan cake's flag)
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
  await B.go(61.4, -54);
  await B.together(18);

  // ---- the set piece: the latte river
  B.mark('7 latte river ride');
  await B.wait(4.5); // Mishmish, the glass going over, the line
  yield 'cup';
  await B.wait(3); // the sign
  await B.go(59.4, -60);
  for (let i = 0; i < 600 && W.sx < 66; i++) {
    steerTo(B, 64, -60); // shoulder to the slice, pushing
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
  B.mark('8 the plug');
  await B.wait(1.5);
  await B.go(66, END - 12.6);
  await B.go(66, END - 15.6);
  await B.until(() => adv.done, 20, 'both on the plug');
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
