// A walking player for the prologue and chapter 1 of Side by Side: the test that measures how long they
// take. It is not loaded by the game. It plays the chapter the way a person alone would: it steers the
// stick toward a spot at walking speed, presses Jump, holds the tool button, presses Call, and waits for
// the partner. It never moves a character itself and never changes the speed of anything.
//
//   const W = await import('./src/adventure/art/garden-walk.js');
//   const run = W.start(window.__sbs.adv, { fast: true });   // fast: step the game's own update at 1/30 s
//   await run.next();                                         // -> { shot } at each picture, { done } at the end
//
// `fast` steps the chapter's update() in a loop instead of waiting for the screen, so a ten-minute chapter
// does not need ten minutes of a slow test machine. The clock that is reported is the chapter's own
// (adv.time), which counts the same seconds either way.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function start(adv, { fast = true, route = null, log = [] } = {}) {
  const L = adv.L;
  const bot = { ax: { x: 0, y: 0 }, held: new Set(), pressed: new Set() };
  const input = adv.ctx.input;
  const old = { axis: input.axis, held: input.held, pressed: input.pressed };
  input.axis = () => bot.ax;
  input.held = (n) => bot.held.has(n);
  input.pressed = (n) => bot.pressed.delete(n);
  let n = 0;
  let T = performance.now() / 1000;
  const frame = async () => {
    if (adv.done) throw new Error('done');
    if (fast) {
      T += 1 / 30;
      adv.update(1 / 30, T);
      if (++n % 240 === 0) await sleep(0);
    } else await new Promise((r) => requestAnimationFrame(r));
  };
  const me = () => adv.me;
  const mate = () => adv.mate;
  const stop = () => {
    bot.ax.x = bot.ax.y = 0;
  };
  const steer = (x, z, k = 1) => {
    const a = me();
    const dx = x - a.pos.x;
    const dz = z - a.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    bot.ax.x = (dx / d) * k;
    bot.ax.y = (-dz / d) * k;
    return d;
  };
  const marks = [];
  const fail = (what) => {
    const a = me();
    const m = mate();
    throw new Error(`${what} at ${adv.time.toFixed(1)}s, ${adv.playing} at ${a.pos.x.toFixed(1)},${a.y.toFixed(1)},${a.pos.z.toFixed(1)} speed ${(a.speed || 0).toFixed(2)} ground ${(a.ground || 0).toFixed(2)}; partner at ${m.pos.x.toFixed(1)},${m.y.toFixed(1)},${m.pos.z.toFixed(1)} job ${adv.follower?.job?.p?.id || '-'} called ${!!adv.called}`);
  };
  const B = {
    adv,
    L,
    me,
    mate,
    time: () => adv.time,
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
    // Walk to a spot. Respawns and knocks are part of play: it just keeps walking.
    async go(x, z, { r = 0.3, timeout = 25, run = false } = {}) {
      const end = adv.time + timeout;
      if (run) bot.held.add('run');
      let stuck = 0;
      let lx = 1e9;
      let lz = 0;
      for (;;) {
        const left = steer(x, z);
        if (left <= r) break;
        if (left < 0.9) steer(x, z, Math.max(0.3, left / 0.9)); // ease in, or a walker circles a close spot
        if (adv.time > end) fail(`could not walk to ${x},${z}`);
        await frame();
        const a = me();
        stuck = Math.hypot(a.pos.x - lx, a.pos.z - lz) < 0.004 && !(a.respawn > 0) ? stuck + 1 : 0;
        lx = a.pos.x;
        lz = a.pos.z;
        if (stuck > 20 && a.y <= a.ground + 0.02) {
          bot.pressed.add('jump'); // something low in the way: a person would hop it
          stuck = 0;
        }
      }
      bot.held.delete('run');
      stop();
    },
    // Jump to a spot: one press, a second at the top of the first if `double`
    async hop(x, z, { double = false, r = 0.45, timeout = 6, y = null } = {}) {
      const end = adv.time + timeout;
      for (let i = 0; i < 4; i++) {
        steer(x, z);
        await frame();
      }
      bot.pressed.add('jump');
      let second = !double;
      let air = 0;
      for (;;) {
        const a = me();
        const d = steer(x, z, 1);
        if (d < 0.25) stop();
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
      if (Math.hypot(me().pos.x - x, me().pos.z - z) > r + 0.6) return false;
      if (y !== null && me().y < y - 0.4) return false;
      return true;
    },
    // Try a jump until it lands where it should (a person misses now and then too)
    async hopTo(x, z, opt = {}, back = null) {
      const misses = [];
      for (let i = 0; i < 5; i++) {
        if (await B.hop(x, z, opt)) return true;
        misses.push(`${me().pos.x.toFixed(1)},${me().y.toFixed(1)},${me().pos.z.toFixed(1)}`);
        marks.push({ name: `miss ${x},${z}`, t: Math.round(adv.time * 10) / 10 });
        await B.wait(0.5);
        if (back) await back();
      }
      fail(`could not jump to ${x},${z} (landed ${misses.join(' ')})`);
    },
    // Thrown up by a springboard: steer for the ledge and use the second jump at the top
    async fly(x, z, y, timeout = 5) {
      const end = adv.time + timeout;
      let second = false;
      while (adv.time < end) {
        const a = me();
        steer(x, z);
        await frame();
        if (!second && a.y > a.ground + 0.5 && a.vy < 1) {
          bot.pressed.add('jump');
          second = true;
        }
        if (a.y >= y - 0.05 && a.y <= a.ground + 0.02) {
          stop();
          return true;
        }
      }
      stop();
      return false;
    },
    async face(x, z) {
      for (let i = 0; i < 40; i++) {
        const a = me();
        const want = Math.atan2(x - a.pos.x, z - a.pos.z);
        let d = want - a.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        if (Math.abs(d) < 0.25) break;
        steer(x, z, 0.11);
        await frame();
      }
      stop();
    },
    // Hold the tool on a piece until `done()`; a short human pause before, facing it first
    async use(p, done, timeout = 14, what = 'tool') {
      await B.face(p.pos.x, p.pos.z);
      await B.wait(0.35);
      bot.held.add('action');
      const end = adv.time + timeout;
      while (!done()) {
        if (adv.time > end) {
          bot.held.delete('action');
          const m = me();
          fail(`timeout: ${what} ${p.id} state ${JSON.stringify(p.state)} d ${Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z).toFixed(2)} dy ${(p.pos.y - m.y).toFixed(2)} yaw ${m.yaw.toFixed(2)} want ${Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z).toFixed(2)} tool ${m.tool?.id} holding ${m.holding}`);
        }
        // keep facing it, the way a person nudges the stick while a platform carries them past
        const m = me();
        const off = Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw;
        if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) > 0.6) steer(p.pos.x, p.pos.z, 0.11);
        else stop();
        await frame();
      }
      bot.held.delete('action');
      await B.wait(0.25);
    },
    press(name) {
      bot.pressed.add(name);
    },
    call(on) {
      if (!!adv.called !== !!on) adv.call();
    },
    swap() {
      adv.swap();
    },
    // Wait for the partner to be beside you (they walk, or hop over after a moment if they cannot)
    async together(timeout = 14, d = 3.2) {
      await B.until(() => Math.hypot(me().pos.x - mate().pos.x, me().pos.z - mate().pos.z) < d && Math.abs(me().y - mate().y) < 1.2 && !(mate().respawn > 0), timeout, 'partner never arrived');
    },
    look: (s = 1.4) => B.wait(s),
    // A person reads a sign (about three seconds) and hears a line out before acting on it
    read: () => B.wait(3),
    async listen() {
      stop();
      if (!adv.beatQueue.length) return;
      const end = adv.time + 12;
      while (adv.beatQueue.length && adv.time < end) await frame();
      await B.wait(2);
    },
    mark(name) {
      marks.push({ name, t: Math.round(adv.time * 10) / 10 });
    },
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
    const at = (a) => `${a.who} ${a.pos.x.toFixed(1)},${a.y.toFixed(1)},${a.pos.z.toFixed(1)}`;
    yield { done: true, finished: !!adv.done, time: adv.time, marks, err, keepsakes: L.collects.filter((c) => c.got).length, of: L.collects.length, where: adv.done ? '' : `${at(adv.actors[0])} ${at(adv.actors[1])} job ${adv.follower?.job?.p?.id || '-'}` };
  }
  return run();
}

const piece = (L, kind, i) => L.pieces.filter((p) => p.kind === kind)[i];
const byId = (L, id) => L.pieces.find((p) => p.id === id);

// ------------------------------------------------------------------ chapter 1, played as Roji
export async function* garden(B, H = false) {
  const { L, adv } = B;
  // As Homama (H): she works her own fan and calls Roji to water, the other way round from the walk as Roji
  const hisJob = async (done, timeout = 25, what = 'Roji never did his half') => {
    B.call(true);
    await B.until(done, timeout, what);
    B.call(false);
  };
  const pinAt = (x, z) => L.pieces.filter((p) => p.kind === 'pinwheel').sort((p, q) => Math.hypot(p.pos.x - x, p.pos.z - z) - Math.hypot(q.pos.x - x, q.pos.z - z))[0];
  // his half: Roji waters it himself; Homama calls him to it
  const water = async (p, done = () => p.state.g >= 1, timeout = 14, what = 'tool') => (adv.playing === 'roji' ? B.use(p, done, timeout, what) : hisJob(done, 25, `Roji never watered ${p.id}`));
  // her half: Homama fans it herself; Roji calls her to it
  const fan = async (p, done, timeout = 25, what = 'her fan', stay = false, keepCalling = false) => {
    if (adv.playing === 'homama') {
      // walk into her fan's reach of it first, as she would
      const reach = Math.min(9, p.useRange || 9) * 0.8;
      const m = B.me();
      const d = Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z);
      if (d > reach && !stay) await B.go(p.pos.x + ((m.pos.x - p.pos.x) / d) * reach, p.pos.z + ((m.pos.z - p.pos.z) / d) * reach, { r: 0.4, timeout: 12 });
      return B.use(p, done, timeout, what);
    }
    B.call(true);
    await B.until(done, timeout, what);
    if (!keepCalling) B.call(false); // keepCalling: she has to go on fanning while he crosses
  };
  // A stretch where he has to be the one on the ride: alone as Homama you swap to him for it, and back
  // once the two are together again. Each one is noted, so the report can say where a swap was needed.
  const be = async (who, why = '') => {
    if (!H || adv.playing === who) return;
    if (who === 'homama') await B.together(25);
    B.swap();
    if (who === 'roji') B.mark(`swap: ${why}`);
    await B.wait(0.8);
  };
  const sprouts = L.pieces.filter((p) => p.kind === 'sprout');
  const [t0, s0, s1, s2, m1, m2, l1, l2, l3, lt, roof, fill, soak, film, lettuce, lettuce2, bloom, ivy, ivy2] = sprouts;
  const byLabel = (t) => L.pieces.find((p) => p.label === t);
  const blow = byLabel('Blow the water aside');
  const G = L.pieces.find((p) => p.id === 'gball').state;
  const boat = piece(L, 'mover', 0);
  const raft = piece(L, 'mover', 2);
  const pan = piece(L, 'mover', 3);
  const lift = piece(L, 'mover', 4);
  const snail = piece(L, 'mover', 5);
  const seed = piece(L, 'mover', 6);
  const acorn = piece(L, 'carryable', 0);
  const plates = L.pieces.filter((p) => p.kind === 'plate');
  const heavy = plates[1];
  const [lily, tulip] = L.pieces.filter((p) => p.kind === 'bounce');
  const [gate0, gate4, gate5, flap] = L.pieces.filter((p) => p.kind === 'door');
  const grown = (p) => () => p.state.g >= 1;
  // start at the stretch the saved flag is in (a reload continues from a flag)
  // Each block below is the walk from one flag to the next, and block k runs when the saved flag is k or earlier.
  const F = adv.far || 0;

  // stretch 1
  if (F <= 0) {
  B.mark('lawn');
  await B.listen();
  yield 'lawn-start';
  await B.go(0, -0.6);
  await B.read();
  await water(t0);
  await B.hopTo(0, -2.5, { y: 0.9 });
  await B.hopTo(0, -4.3, { y: 1.8, r: 1 });
  await B.go(1, -6.8, { timeout: 8 });
  await B.listen();
  await B.read();
  if (H) await B.go(-0.6, -6.6);
  await fan(pinAt(-2.4, -7.9), () => gate0.state.k > 0.9, 20, 'the first gate never opened');
  yield 'lawn-gate';
  await B.go(4, -6.4);
  await B.go(7.4, -5.6);
  await B.hopTo(8.2, -6.2);
  await B.hopTo(9.6, -7.4);
  yield 'lawn-button';
  await B.go(7, -6.2);
  await B.go(1.2, -8.2);
  }
  if (F <= 1) { // from flag 1
  await B.go(1.2, -11.6);
  await B.listen();
  await B.read();
  yield 'lawn-pool';
  await be('roji', 'the dew pool: he rides the leaf');
  await B.go(0, -15.7);
  await B.hopTo(0, -17.4);
  B.call(true);
  await B.until(() => boat.state.p > 0.4, 20, 'the leaf never left the bank');
  await B.use(s0, grown(s0));
  await B.until(() => boat.state.p > 0.97, 20, 'the leaf never got across');
  await B.go(0.55, -22.5, { r: 0.2 });
  yield 'lawn-boat';
  await B.use(s1, grown(s1));
  B.call(false);
  await B.hopTo(0.9, -24.2);
  await B.go(0.65, -24.7, { r: 0.15 });
  await B.use(s2, grown(s2));
  await B.hopTo(-0.4, -26.6);
  await B.go(-0.4, -27.0, { r: 0.2 });
  await B.read();
  await B.use(lily, () => lily.state.o >= 1);
  for (let i = 0; i < 5; i++) {
    await B.go(-0.4, -28.2, { r: 0.3, timeout: 8 });
    if (await B.fly(-0.4, -31.2, 1.0)) break;
    if (i === 4) throw new Error('the lily never threw me up the bank');
  }
  await B.go(0, -31.6);
  await B.look(1);
  await B.together(20);
  await be('homama');
  yield 'lawn-across';
  }

  // stretch 2
  if (F <= 2) {
  B.mark('flower bed');
  await be('roji', 'the wet soil: he grows the leaves between the stones');
  await B.go(0.9, -32.8);
  await B.hopTo(0.9, -34.3, { y: 0.5 });
  await B.hopTo(0.9, -36.3, { y: 0.4 });
  await B.use(m1, grown(m1));
  await B.hopTo(-0.1, -38.1, { y: 0.5 });
  await B.hopTo(0.9, -39.5, { y: 0.4 });
  await B.use(m2, grown(m2));
  await B.hopTo(0.0, -40.9, { y: 0.5 });
  await B.hopTo(0.2, -42.6, { r: 1.2 });
  await B.go(0.3, -43.2, { timeout: 8 });
  await B.look(1);
  await B.together(20);
  await be('homama');
  yield 'bed-wet';
  await B.hopTo(0.3, -44.0, { y: 0.5 }, async () => B.go(0.3, -43.2, { timeout: 8 }));
  await B.hopTo(0.2, -46, { double: true, y: 1.5 }, async () => {
    await B.go(0.3, -43.2, { timeout: 8 });
    await B.hopTo(0.3, -44.0, { y: 0.5 });
  });
  }
  if (F <= 3) { // from flag 3
  await B.go(0, -49.4);
  await B.listen();
  yield 'bed-start';
  await B.go(-6, -56);
  await B.read();
  await B.go(-9.3, -57.9);
  await water(l1);
  await B.hopTo(-9.6, -59.9);
  await B.go(-9.75, -60.4, { r: 0.15 });
  await water(l2);
  await B.hopTo(-10.3, -62.5, { double: true });
  await B.go(-10.1, -63.0, { r: 0.15 });
  await water(l3);
  await B.hopTo(-9.2, -65.0, { double: true });
  await B.look(1);
  await B.until(() => B.mate().ground > 2.8 && !(B.mate().respawn > 0), 20, 'the partner never came up the leaves');
  yield 'bed-leaves';
  const climb = async () => {
    if (B.me().y > 3.6) return;
    await B.go(-12.3, -67);
    await B.go(-12.4, -60);
    await B.go(-11, -57.5);
    await B.go(-9.3, -57.9);
    await B.hopTo(-9.6, -59.9, { y: 2.2 });
    await B.hopTo(-10.3, -62.5, { double: true, y: 3.0 });
    await B.hopTo(-9.2, -65.0, { double: true, y: 3.8 });
  };
  // the leaf lift: he stands on it, she fans the pinwheel at the foot of the daisy
  const up = L.pieces.filter((p) => p.kind === 'mover')[1];
  if (H) {
    // As Homama the lift is not needed: called, he grows the fourth leaf where the lift waits, and it is
    // tall enough to jump from onto the flower head. (The lift is the way up when he is the one played.)
    await water(lt);
    await B.hopTo(-5.4, -66.5, { double: true, y: 4.6, r: 1.0 }, climb);
    yield 'bed-puff';
    await B.hopTo(-5.1, -64.2, { double: true, y: 5.7, r: 1.3 }, async () => {
      await climb();
      await B.hopTo(-5.4, -66.5, { double: true, y: 4.6, r: 1.0 });
    });
    await B.go(-4.8, -62);
    await B.listen();
    yield 'bed-top';
    await B.look(1);
    await B.together(16);
  } else {
  await B.hopTo(-5.4, -66.5, { y: 3.6, r: 1.0 }, climb);
  B.call(true);
  await B.until(() => up.state.p > 0.97, 40, 'the leaf lift never reached the flower head');
  yield 'bed-puff';
  B.call(false);
  await B.go(-3.0, -62.4, { r: 0.6, timeout: 8 });
  B.call(false);
  await B.go(-4.8, -62);
  await B.listen();
  yield 'bed-top';
  await B.go(-5.0, -64.3);
  await water(lt);
  await B.look(1);
  await B.together(16);
  }
  await B.go(-2.6, -63.6, { r: 0.5 });
  await B.go(1, -67, { timeout: 12 });
  }
  if (F <= 4) { // from flag 4
  await B.go(3, -73);
  await B.look(1);
  await B.go(0, -79.4);
  await B.listen();
  await B.read();
  await water(tulip, () => tulip.state.o >= 1);
  yield 'bed-tulip';
  for (let i = 0; i < 5; i++) {
    await B.go(0, -80.3);
    await B.go(0, -81.5, { r: 0.25 });
    if (await B.fly(0, -85.3, 3.2)) break;
    if (i === 4) throw new Error('never got over the tall border');
  }
  await B.go(-1, -91.6, { timeout: 12 });
  await B.look(1);
  await B.together(20);
  }

  // stretch 3
  if (F <= 5) {
  B.mark('leaking tap');
  await B.listen();
  yield 'tap-start';
  await B.go(-4.5, -93.4);
  await B.until(() => adv.time % 2.8 < 0.3, 6, 'drop');
  await B.go(-4.4, -98, { run: true });
  await B.go(2, -97.6);
  await B.until(() => (adv.time + 1.4) % 2.8 < 0.3, 6, 'the second drop');
  await B.go(6.4, -99, { run: true });
  await B.go(2, -101.4);
  await B.listen();
  await B.read();
  await B.go(2, -103.6);
  await B.hopTo(2, -105.6);
  await B.face(2, -112);
  if (H) await fan(byLabel('Blow the raft'), () => raft.state.p > 0.97, 30, 'she could not blow her own raft across', true);
  else {
    B.call(true);
    await B.until(() => raft.state.p > 0.97, 30, 'the raft never crossed');
  }
  yield 'tap-raft';
  await B.hopTo(2, -112.9, { r: 1.2 });
  B.call(false);
  await B.go(-5.4, -114.4, { r: 0.25 });
  yield 'tap-kink';
  await B.until(() => B.mate().pos.z < -112.6 && !(B.mate().respawn > 0), 20, 'the partner never crossed the dry stream');
  await B.go(0, -119.4);
  await B.look(1);
  await B.together(20);
  await be('homama');
  }

  // stretch 4: the split hose, the ball in the jar, the sponge
  if (F <= 6) {
  B.mark('hose and sponge');
  await B.go(0, -122.6);
  await B.listen();
  await B.read();
  yield 'hose-start';
  await be('roji', 'the split hose: he runs through while she blows');
  B.call(true);
  await B.until(() => blow.state.s > 0.8, 20, 'she never blew the water aside');
  await B.wait(0.5);
  yield 'hose-aside';
  await B.go(0, -129.6, { run: true });
  B.call(false);
  await B.go(1.0, -132.3);
  await B.listen();
  await water(roof);
  yield 'hose-roof';
  }
  if (F <= 7) { // from flag 7
  await B.go(0, -133.4);
  await B.look(1);
  await B.together(20);
  await be('homama');
  await B.go(0, -134.8);
  await B.listen();
  await B.go(-2.6, -135.3);
  await B.read();
  await water(fill);
  yield 'ball-jar';
  await fan(byLabel('Blow the ball along'), () => G.p > 0.5, 25, 'the ball never rolled');
  yield 'ball-cane';
  await fan(byLabel('Blow the ball along'), () => G.k >= 1, 25, 'the ball never knocked the label over');
  await B.wait(1.2);
  yield 'ball-bridge';
  await B.go(0, -139.4);
  await B.hopTo(0, -141.4, { y: 0.4, r: 0.8 });
  await B.go(0, -147.6, { timeout: 12 });
  }
  if (F <= 8) { // from flag 8
  await B.go(0, -148.8);
  await B.look(1);
  await B.together(20);
  await B.go(0, -152.2);
  await B.listen();
  await B.read();
  yield 'sponge-start';
  await fan(byLabel('Fan the sponge dry'), () => pan.state.p < 0.03, 25, 'the leaf never came down');
  yield 'sponge-dry';
  await B.go(-2.9, -154.2);
  await B.hopTo(-3.4, -156.1, { y: 0.3, r: 0.8 });
  await B.go(-3.7, -156.1, { r: 0.2, timeout: 6 });
  await water(soak, () => pan.state.p > 0.985, 20, 'soak');
  yield 'sponge-up';
  if (H) await B.face(-3.7, -158); // turn before stepping off the leaf: a walker turns in an arc, and the leaf is a metre wide
  await B.go(-3.6, -158, { timeout: 8 });
  await B.listen();
  // the partner: if she has stepped on the leaf below, he soaks the sponge again from the bricks
  const beside = () => Math.hypot(B.me().pos.x - B.mate().pos.x, B.me().pos.z - B.mate().pos.z) < 3.2 && Math.abs(B.me().y - B.mate().y) < 1.2;
  for (let i = 0; i < 14 && !beside(); i++) { // she dries it, steps on, and he soaks it again: half a minute at most
    await B.wait(2.5);
    if (beside() || !pan.ridden(L)) continue;
    await B.go(-4.5, -157.7, { r: 0.25, timeout: 6 });
    const until = adv.time + 7; // a person holds the can on it for a while, whatever she is doing down there
    await water(soak, () => pan.state.p > 0.985 || adv.time > until, 20, 'soak from the bricks');
    await B.wait(1.5);
  }
  await B.together(20);
  yield 'sponge-top';
  }
  if (F <= 9) { // from flag 9
  B.mark('bubbles');
  await B.face(2.9, -158.0); // the brick top is 1.6 m deep: turn first, a walker turns in an arc
  await B.go(2.9, -158.0, { timeout: 8 });
  await B.read();
  await B.go(0.7, -158.0, { r: 0.25, timeout: 8 });
  await water(film);
  yield 'bubble-wand';
  const bub = L.pieces.find((p) => p.id === 'gbub').state;
  const cross = async () => {
    await B.go(0, -158.45, { r: 0.2, timeout: 10 });
    await fan(byLabel('Blow bubbles'), () => bub.a > 1.5 && bub.a < 7.6 && bub.c > 0 && bub.c < 7.9, 25, 'the bubbles never came', false, true);
    if (!(await B.hop(0, -161.3, { y: 2.5 }))) return false;
    if (!(await B.hop(0.9, -163.7, { y: 1.95 }))) return false;
    if (!(await B.hop(0, -166.1, { y: 1.5 }))) return false;
    await B.hop(0, -168.5, { r: 1.2 });
    return B.me().pos.z < -167.6 && B.me().y < 0.5;
  };
  for (let i = 0; i < 6; i++) {
    if (await cross()) break;
    B.call(false);
    await B.wait(1.5); // fell in: back on the bricks, try again
    if (i === 5) throw new Error('never got down the bubbles');
  }
  B.call(false);
  yield 'bubble-down';
  await B.go(0, -170.4);
  await B.listen();
  await B.look(1);
  await B.together(20);
  }

  // stretch 5
  if (F <= 10) {
  B.mark('vegetable patch');
  await B.go(0, -177.6);
  await B.listen();
  await B.read();
  await B.go(-4.6, -178.2);
  await B.hopTo(-6.1, -178.4, { y: 0.3 });
  if (H) await fan(pinAt(-3.2, -177.4), () => lift.state.p > 0.97, 25, 'she could not fan herself up on the leaf lift', true);
  else {
    B.call(true);
    await B.until(() => lift.state.p > 0.97, 25, 'the leaf lift never rose');
  }
  yield 'veg-lift';
  await B.go(-8.0, -179.2, { r: 0.3, timeout: 6 });
  B.press('action');
  await B.wait(0.4);
  if (!acorn.state.held) throw new Error(`did not pick the acorn up: acorn at ${acorn.state.x.toFixed(1)},${acorn.state.y.toFixed(1)},${acorn.state.z.toFixed(1)}, roji at ${B.me().pos.x.toFixed(1)},${B.me().y.toFixed(1)},${B.me().pos.z.toFixed(1)}`);
  B.call(false);
  await B.go(-5.6, -179.4, { timeout: 8 });
  for (let i = 0; i < 6 && !heavy.state.down; i++) {
    if (!acorn.state.held) {
      // dropped short or long: walk to it and pick it up again
      await B.go(acorn.state.x - 0.5, acorn.state.z, { r: 0.45, timeout: 12 });
      await B.face(acorn.state.x, acorn.state.z);
      B.press('action');
      await B.wait(0.4);
    }
    await B.go(1.4, -179.6, { r: 0.25, timeout: 12 });
    await B.face(3.6, -179.6);
    await B.wait(0.4);
    B.press('action');
    await B.wait(1.6);
  }
  await B.until(() => gate4.state.k > 0.9, 6, 'the acorn never opened the radish gate');
  await be('homama');
  yield 'veg-acorn';
  await B.go(0, -181.6);
  await B.go(0.4, -186.4);
  await B.listen();
  yield 'veg-start';
  }
  if (F <= 11) { // from flag 11
  await B.go(0.6, -189);
  await B.go(0.4, -191.6);
  await B.listen();
  await B.read();
  await B.go(6.3, -189.0);
  await water(lettuce);
  yield 'veg-snail';
  await fan(byLabel('Wake the snail'), () => snail.state.p > 0.45, 40, 'the snail never left the gap');
  await B.go(6.6, -193.6);
  await B.listen();
  await B.go(9.2, -191.4, { r: 0.6, timeout: 12 });
  await water(lettuce2);
  await fan(byLabel('Wake the snail'), () => snail.state.p > 0.85, 40, 'the snail never reached the second leaf', false, true);
  yield 'veg-trail';
  await B.go(0.3, -192.4, { timeout: 15 });
  yield 'veg-gap';
  await B.go(0, -200);
  B.call(false);
  await B.go(0, -202);
  await B.look(1);
  await B.together(20);
  }

  // stretch 6
  if (F <= 12) {
  await B.go(0, -207.6);
  await B.listen();
  await B.read();
  if (H) {
    // she spins the windmill and calls: he runs through and stands on the pad beyond, and she follows
    const hold = byLabel('Hold the gate');
    B.call(true);
    await fan(pinAt(-3.2, -209.2), () => hold.state.down, 25, 'Roji never held the gate from the far side');
    yield 'veg-gate';
    await B.go(0, -213.6);
    B.call(false);
  } else {
  B.call(true);
  await B.until(() => gate5.state.k > 0.9, 20, 'the garden gate never opened');
  yield 'veg-gate';
  await B.go(0, -213.6);
  await B.go(2.4, -215.2, { r: 0.25 });
  B.call(false);
  await B.until(() => B.mate().pos.z < -213.2 && !(B.mate().respawn > 0), 20, 'the partner never came through the garden gate');
  }
  }
  if (F <= 13) { // from flag 13
  B.mark('fountain');
  await B.go(0, -222);
  await B.listen();
  await B.read();
  yield 'fountain-start';
  await B.go(-3.6, -224.9);
  await water(bloom);
  await fan(byLabel('Blow the seed loose'), () => seed.state.p > 0.01, 25, 'the seed never came loose');
  yield 'fountain-seed';
  await B.go(1.7, -227.6);
  await B.hopTo(1.6, -229.4);
  await B.hopTo(0.6, -231.2, { r: 1.2 });
  await B.until(() => seed.state.p >= 1 / 9 - 0.002, 12, 'the seed never reached the stone');
  await B.go(0, -233.3);
  await B.face(0, -236);
  let tries = 0;
  while (seed.state.p < 0.13) {
    await B.wait(3);
    if (seed.state.p >= 0.13 || ++tries > 3) break;
    // the partner did not step on: play them aboard, as somebody alone would
    B.swap();
    await B.go(0.2, -232.2);
    B.swap();
  }
  await B.until(() => seed.state.p > 0.35, 40, 'the ride never started');
  yield 'ride-1';
  await B.until(() => seed.state.p > 0.58, 40, 'ride');
  yield 'ride-2';
  await B.until(() => seed.state.p > 0.8, 40, 'ride');
  yield 'ride-3';
  await B.until(() => seed.state.p >= 0.999, 40, 'ride');
  await B.go(2.3, -284.2, { r: 0.6 });
  await B.go(4.3, -285.7, { r: 0.5 });
  await B.go(5.9, -287.5, { r: 0.5 });
  await B.go(6.6, -289.5, { r: 0.5 });
  await B.go(6.1, -291.6, { r: 0.5 });
  await B.go(0, -292.8, { timeout: 15 });
  await B.look(1);
  await B.together(20);
  yield 'fountain-over';
  }

  // stretch 7
  if (F <= 14) {
  B.mark('doorstep');
  const petals = async () => {
    await B.go(-0.5, -294.3);
    await B.until(() => L.pieces.filter((p) => p.kind === 'faller').every((p) => !p.state.f && p.state.t < 0.05), 8, 'petals');
    if (!(await B.hop(-0.5, -295.9, { y: 0.5 }))) return false;
    if (!(await B.hop(-1.7, -297.9, { y: 0.5 }))) return false;
    if (!(await B.hop(-1.2, -300.0, { y: 0.5 }))) return false;
    await B.hop(-1.6, -302.2, { r: 1.2 });
    return B.me().pos.z < -301.2;
  };
  for (let i = 0; i < 6; i++) {
    if (await petals()) break;
    await B.wait(1.2); // fell in: back at the flag, try again
    if (i === 5) throw new Error('never crossed the petals');
  }
  yield 'step-petals';
  await B.go(-2, -302);
  await water(ivy);
  await B.hopTo(-2, -303.8, { double: true, y: 1.2 });
  await B.go(-1.6, -303.95, { r: 0.15 });
  await water(ivy2);
  await B.hopTo(0.4, -304.6, { double: true, y: 2.3 });
  await B.hopTo(0.4, -307.4, { double: true, y: 3.4, r: 1.2 });
  }
  if (F <= 15) { // from flag 15
  await B.go(0, -309);
  await B.listen();
  await B.together(16);
  yield 'step-start';
  await B.go(9, -318);
  await B.go(12.4, -322.5);
  await B.go(12.2, -326.4, { r: 0.5 });
  await B.go(9, -318);
  await B.go(0, -314.6);
  await B.read();
  await B.go(-7, -318);
  await B.go(-5, -324.6, { r: 0.25 });
  B.call(true);
  yield 'step-mat';
  for (let i = 0; i < 400 && flap.state.k < 0.9; i++) {
    // patted off the corner: step back on, like anybody would
    if (Math.hypot(B.me().pos.x + 5, B.me().pos.z + 324.6) > 0.5) await B.go(-5, -324.6, { r: 0.25, timeout: 8 });
    else await B.wait(0.2);
  }
  await B.until(() => flap.state.k > 0.9, 2, 'the flap never opened');
  B.call(false);
  await B.go(-6, -321.4);
  await B.go(-1.2, -322.2);
  await B.go(0, -323.6);
  yield 'step-flap';
  await B.go(0, -325.4);
  await B.listen();
  yield 'step-kitchen';
  await B.go(0, -327.1, { timeout: 12 });
  await B.wait(6);
  }
}

// ------------------------------------------------------------------ the prologue, played as Roji (and as Homama for her pad)
export async function* prologue(B, H = false) {
  const { L, adv } = B;
  const swap = () => !H && B.swap(); // as Homama she climbs to her pad herself: no swap
  const Z = -60;
  const [gate1, gate2, gate3] = L.pieces.filter((p) => p.kind === 'door');
  const F = adv.far || 0; // the saved flag: block k is the walk from flag k to the next
  if (F <= 0) {
  B.mark('home garden');
  await B.wait(0.5);
  await B.listen();
  await B.read();
  yield 'home-start';
  await B.go(0, -3.4);
  await B.listen();
  await B.go(0, -7.6);
  yield 'home-wish';
  await B.until(() => B.me().pos.z < -40, 30, 'the wish never shrank them');
  }
  if (F <= 1) {
  B.mark('a thumb tall');
  await B.wait(0.6);
  yield 'thumb-start';
  await B.listen();
  await B.go(-3, Z - 6);
  await B.go(0, Z - 10.8);
  await B.read();
  await B.go(0, Z - 12.9, { r: 0.2 });
  await B.hopTo(0, Z - 16.2, { r: 1.2 });
  yield 'thumb-trickle';
  await B.go(0, Z - 19);
  await B.read();
  await B.go(1.5, Z - 20.4);
  await B.hopTo(2.4, Z - 22, { double: true, y: 1.6, r: 1 });
  yield 'thumb-root';
  await B.go(3, Z - 22, { r: 0.4, timeout: 5 });
  }
  if (F <= 2) {
  await B.go(0, Z - 25.6, { timeout: 8 });
  await B.look(1);
  await B.together(20);
  await B.go(0, Z - 29);
  await B.listen();
  await B.read();
  B.call(true);
  await B.until(() => gate1.state.k > 0.9, 20, 'the first gate never opened');
  B.call(false);
  yield 'thumb-call';
  await B.go(0.3, Z - 34.6);
  await B.hopTo(0.3, Z - 37.2, { y: 0.4 });
  await B.hopTo(0.2, Z - 39.9, { r: 1.2 });
  await B.go(0, Z - 40.6);
  await B.listen();
  await B.read();
  await B.together(25, 3);
  swap();
  await B.wait(0.8);
  await B.go(0, Z - 40.2, { timeout: 20 });
  await B.go(2.4, Z - 40.2);
  await B.hopTo(4.4, Z - 41.6, { double: true, y: 1.7 }, async () => B.go(2.4, Z - 40.2));
  await B.until(() => gate2.state.k > 0.9, 6, 'her pad never opened the second gate');
  yield 'thumb-swap';
  await B.hopTo(7.3, Z - 43.0, { double: true, y: 2.5 }, async () => {
    await B.go(2.4, Z - 40.2);
    await B.hopTo(4.4, Z - 41.6, { double: true, y: 1.7 });
  });
  await B.go(2.4, Z - 41.4, { r: 1.5, timeout: 10 });
  await B.go(0, Z - 42.4, { timeout: 10 });
  await B.go(0, Z - 46, { timeout: 12 });
  swap();
  await B.wait(0.6);
  }
  if (F <= 3) {
  await B.go(0, Z - 47.4);
  await B.look(1);
  await B.together(20);
  await B.go(0, Z - 48.6);
  await B.listen();
  await B.read();
  await B.go(0, Z - 49.4);
  await B.go(-4.6, Z - 49.8, { r: 0.25 });
  B.call(true);
  await B.until(() => gate3.state.k > 0.9, 25, 'the two pads never opened the third gate');
  B.call(false);
  yield 'thumb-pads';
  await B.go(0, Z - 50.4, { timeout: 12 });
  await B.go(0, Z - 53, { timeout: 12 });
  // the plank: stand on the near end, call her onto it, and ride the far end up to the ledge
  await B.go(0, Z - 54);
  await B.listen();
  await B.read();
  await B.go(0, Z - 54);
  await B.listen();
  await B.read();
  await B.go(-3.8, Z - 55.6);
  await B.hopTo(-4.6, Z - 56.2, { y: 1.0 });
  await B.hopTo(-5.9, Z - 57.0, { y: 1.9 });
  yield 'thumb-stones';
  await B.hopTo(-7.4, Z - 57.6, { double: true, y: 3.3, r: 1.4 }, async () => {
    await B.go(-3.8, Z - 55.6, { timeout: 10 });
    await B.hopTo(-4.6, Z - 56.2, { y: 1.0 });
    await B.hopTo(-5.9, Z - 57.0, { y: 1.9 });
  });
  yield 'thumb-ledge';
  await B.go(-7.4, Z - 59.0, { r: 1.5, timeout: 8 });
  await B.wait(0.8);
  const leaves = async () => {
    await B.go(-1.4, Z - 62.2);
    await B.until(() => L.pieces.filter((p) => p.kind === 'faller').every((p) => !p.state.f && p.state.t < 0.05), 8, 'leaves');
    if (!(await B.hop(-1.4, Z - 63.9, { y: 0.4 }))) return false;
    if (!(await B.hop(-3.2, Z - 65.9, { y: 0.4 }))) return false;
    if (!(await B.hop(-2.0, Z - 68.0, { y: 0.4 }))) return false;
    await B.hop(-1.2, Z - 70.0, { r: 1.4 });
    return B.me().pos.z < Z - 69.2;
  };
  for (let i = 0; i < 6; i++) {
    if (await leaves()) break;
    await B.wait(1.2);
    if (i === 5) throw new Error('never crossed the tipping leaves');
  }
  yield 'thumb-leaves';
  }
  if (F <= 4) {
  await B.go(0, Z - 70.4);
  await B.listen();
  await B.together(20);
  await B.go(0, Z - 77.6);
  await B.listen();
  yield 'thumb-tools';
  await B.go(0, Z - 85.4, { timeout: 12 });
  await B.wait(6);
  }
}

// the prologue played as Homama from the first step: start it with her as the played one
export async function* prologueH(B) {
  if (B.adv.playing !== 'homama') B.adv.swap();
  yield* prologue(B, true);
}

// chapter 1 played as Homama from the first step
export async function* gardenH(B) {
  if (B.adv.playing !== 'homama') B.adv.swap();
  yield* garden(B, true);
}
