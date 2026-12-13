// A walking player for chapter 4 of Side by Side: the test that measures how long the chapter takes.
// The game never loads this. It plays alone the way a person would: it pushes the stick toward a spot at
// walking speed, presses Jump, holds the tool button, presses Call and Swap, reads the lines, looks at each
// new puzzle for a few seconds and waits for the partner. It never moves a character itself and never
// changes the speed of anything. (The player itself is chapter 2's, with this chapter's route.)
//
//   const W = await import('./src/adventure/art/bedroom-walk.js');
//   const run = W.start(window.__sbs.adv, { fast: true, route: W.bedroom });
//   await run.next();          // -> { shot, t } at each picture, { done, marks, ... } at the end

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function start(adv, { fast = true, route = bedroom } = {}) {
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
    throw new Error(`${what} at ${adv.time.toFixed(1)}s, ${adv.playing} at ${a.pos.x.toFixed(1)},${a.y.toFixed(1)},${a.pos.z.toFixed(1)}; partner at ${m.pos.x.toFixed(1)},${m.y.toFixed(1)},${m.pos.z.toFixed(1)} job ${adv.follower.job ? adv.follower.job.p.name || adv.follower.job.p.kind : '-'} t ${adv.follower.job ? (adv.follower.job.t || 0).toFixed(1) : ''} jobs ${adv.follower.jobs(m).map((j) => j.p.name || j.p.kind).join(',')} called ${adv.called} near ${JSON.stringify(L.pieces.filter((p) => p.kind === 'crease' && Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z) < 9).map((p) => [p.name, p.assist, p.state.s, p.state.k, p.avoid ? Math.round(p.avoid - adv.time) : 0]))} round ${B.W.round} ph ${B.W.ph}`);
  };
  const B = {
    adv,
    L,
    me,
    mate,
    W: L.pieces.find((p) => p.kind === 'bworld').state,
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
        if (me().zip || me().car) break; // a line took you on the way: the route's next step deals with it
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
    axis: (x, y) => ((bot.ax.x = x), (bot.ax.y = y)),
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

const IRON = 12;

export async function* bedroom(B, from = 0, asH = false) {
  const { adv, L, W } = B;
  const N = B.named;
  const me = B.me;
  const read = async () => {
    await B.frames(3);
    await B.until(() => !adv.beatQueue.length && !(adv.beatLeft > 0), 20, 'lines');
    await B.wait(2.2); // the last line stays up; a person reads it
  };
  const look = (s = 4) => B.wait(s + 1); // three to six seconds at each new thing, as a person looks
  const H = () => adv.playing === 'homama';
  // his crease: playing him, walk up and press it; playing her, call him to it
  const fold = async (name, x, z, timeout = 25) => {
    const p = N(name);
    await B.go(x, z, { r: 0.9 });
    if (H()) {
      if (Math.hypot(p.pos.x - me().pos.x, p.pos.z - me().pos.z) > 2.2) await B.go(p.pos.x, p.pos.z, { r: 1.6 });
      await B.use(p.pos.x, p.pos.z, () => p.k > 0.95, 12, `fold ${name}`);
      return;
    }
    B.call(true);
    await B.until(() => p.k > 0.95, timeout, `partner folding ${name}`);
    B.call(false);
    await B.wait(0.6);
  };
  // her line: playing her, face the peg and shoot; playing him, call her to it. Then onto it, if it is a ride
  // Shoot a line and see it stay: in a room the device that owns the pieces decides, and a shot it did not
  // count comes down again on this screen after a moment. A player shoots again; so does the walk.
  const string = async (p, timeout, what) => {
    for (let i = 0; i < 6; i++) {
      await B.use(p.a.x, p.a.z, () => !!p.state.o, timeout, what);
      const end = adv.time + 4;
      while (p.state.o && !p.state.c && adv.time < end) await B.wait(0.1);
      if (p.state.o && p.state.c) return;
    }
    throw new Error(`${what}: the line never stayed`);
  };
  const shoot = async (name, x, z) => {
    const p = N(name);
    const gone = () => !!me().zip || Math.hypot(p.b.x - me().pos.x, p.b.z - me().pos.z) < Math.hypot(p.a.x - me().pos.x, p.a.z - me().pos.z);
    if (p.mode === 'zip' && p.state.o && gone()) return; // the partner strung it and it has taken you already
    if (H()) {
      if (Math.hypot(p.pos.x - me().pos.x, p.pos.z - me().pos.z) > 2.4) await B.go(p.pos.x, p.pos.z, { r: 1.8 });
      B.call(true);
      await B.until(() => !!p.state.o, 45, `partner's line ${name}`);
      B.call(false);
      await B.wait(0.6);
    } else await string(p, 25, `line ${name}`);
    // onto the line's near end; it takes you as soon as you are close
    // (standing close enough, the line has taken you already: do not walk back to it)
    if (x !== undefined && !gone()) await walk(x, z, () => gone() || Math.hypot(x - me().pos.x, z - me().pos.z) < 0.35, 12);
  };
  const rode = async (test, timeout = 20) => {
    let was = null;
    await B.until(() => {
      const a = me();
      const now = `${a.zip ? a.zip.p.name + ' o' + a.zip.p.state.o : 'off'}`;
      if (globalThis.__dbg && now !== was) B.mark(`dbg ride ${now} at ${a.pos.x.toFixed(1)},${a.y.toFixed(1)},${a.pos.z.toFixed(1)} vy ${a.vy.toFixed(1)} cool ${(a.zipCool || 0).toFixed(1)} mate ${B.mate().zip ? 'riding' : 'not'}`);
      was = now;
      return !a.zip && test(a);
    }, timeout, 'ride');
  };
  // walk at a spot until something happens (a trampoline takes you, a ride starts)
  const walk = async (x, z, done, timeout = 8) => {
    const end = adv.time + timeout;
    while (!done() && adv.time < end) {
      const a = me();
      const d = Math.hypot(x - a.pos.x, z - a.pos.z) || 1;
      B.axis((x - a.pos.x) / d, -(z - a.pos.z) / d);
      await B.frames(1);
    }
    B.axis(0, 0);
    return done();
  };
  const bounceTo = async (lx, lz, tx, tz, h, tries = 5) => {
    for (let i = 0; i < tries; i++) {
      await walk(lx, lz, () => me().vy > 6, 8);
      const ok = await walk(tx, tz, () => me().y <= me().ground + 0.02 && me().vy <= 0, 6);
      if (ok && Math.abs(me().y - h) < 0.3) return;
      await B.wait(0.5);
    }
    throw new Error(`could not bounce up to ${h} at ${adv.time.toFixed(1)}s: at ${me().pos.x.toFixed(1)},${me().y.toFixed(1)},${me().pos.z.toFixed(1)} vy ${me().vy.toFixed(1)} line ${JSON.stringify(L.pieces.filter((p) => p.mode === 'tramp').map((p) => p.state.o))}`);
  };

  if (asH) {
    adv.swap(); // the Swap button: play him
    await B.wait(1);
  }
  if (from <= 0) {
    B.mark('@0');
  // ---- 1. the foot of the bed
  await read();
  await look(3);
  yield 'start';
  await fold('f1', 1.4, 0.2);
  await B.go(5.6, -6.2);
  await read();
  await look(2);
  await B.go(6.6, -6.2);
  await shoot('t1', 7.35, -6.4);
  yield 'zip1';
  await rode((a) => a.pos.x > 13.9);
  B.mark('1 foothills');
  }
  if (from <= 0) {
    B.mark('@0');
  // ---- 1b. the chair
  await B.go(17, -9.6);
  await read();
  await B.together(25);
  await look(3);
  yield 'chair';
  await fold('f40', 18.6, -9.8);
  await B.go(19, -14.6);
  await look(3);
  await fold('f41', 19, -15.4);
  await B.go(18, -15.6);
  await B.go(14.3, -15.6, { timeout: 30 });
  await B.go(13.8, -16);
  await shoot('t40', 13.85, -16.55);
  await rode((a) => a.pos.x < 4);
  await B.together(25);
  B.mark('1b the chair');
  }
  if (from <= 1) {
    B.mark('@1');
  // ---- 2. the quilt ridges, and the earring in the fold
  await B.go(0, -16.6);
  await B.go(0, -18.2);
  await read();
  await look(4);
  const swapped = !H();
  if (swapped) {
    adv.swap(); // only the iron opens the pocket: play him for a moment
    await B.wait(1);
  }
  await B.go(-3.6, -17.3);
  await B.use(-4.2, -17.3, () => N('f3').k > 0.95, 12, 'pocket fold');
  yield 'pocket';
  await B.go(-7.7, -17.3, { r: 0.4 });
  await B.wait(2.8);
  await B.go(-3, -17.3);
  if (swapped) {
    adv.swap();
    await B.wait(1);
  }
  await fold('f2', 1.2, -18.4);
  yield 'bridge';
  await B.go(0, -20.6);
  await B.go(0, -24.4);
  await shoot('t2', 0, -25.3);
  await rode((a) => a.pos.z < -33.3);
  await B.together(25);
  await B.go(0, -35);
  B.mark('2 ridges');
  }
  if (from <= 2) {
    B.mark('@2');
  // ---- 3. the pillow trampoline
  await B.go(0, -37);
  await read();
  await look(4);
  yield 'pillows';
  await B.go(0, -39);
  await shoot('t3');
  await walk(0, -41, () => me().vy > 6, 6); // a flat bounce first: not high enough, as anybody would find out
  await walk(0.4, -38.6, () => me().y <= me().ground + 0.02 && me().vy <= 0, 6);
  await B.go(0.6, -38.4);
  await look(2);
  await fold('tilt', 0.8, -38.2);
  await bounceTo(0, -41, 0, -49.5, 10);
  yield 'shelf';
  await B.go(0, -48.8);
  await B.together(30);
  B.mark('3 pillow trampoline');
  }
  if (from <= 3) {
    B.mark('@3');
  // ---- 4. the headboard shelf, the books and the bed knob
  await look(3);
  await fold('f5', 0.4, -49);
  await B.go(2.3, -49);
  await B.go(6.6, -49, { timeout: 30 });
  yield 'books';
  await B.go(8.4, -49);
  await shoot('t4', 9.3, -49);
  await rode((a) => a.pos.x > 15.6);
  await read();
  await look(3);
  yield 'knob';
  await shoot('t5', 17.25, -49.5);
  await rode((a) => a.pos.z < -55.6);
  B.mark('4 shelf and bed knob');
  }
  if (from <= 4) {
    B.mark('@4');
  // ---- 4b. the ironing board
  await B.go(27, -57.8);
  await read();
  await B.together(30);
  await look(3);
  yield 'board';
  await fold('f20', 28.2, -59.6);
  await B.go(28.4, -64.6);
  await look(3);
  await fold('f21', 28.6, -65.2);
  await B.go(27.8, -65.6);
  await B.go(24, -65.6, { timeout: 30 });
  await B.go(23.2, -66);
  await shoot('t20', 23.2, -66.9);
  await rode((a) => a.y > IRON - 0.1 && a.pos.z < -70.3);
  yield 'iron';
  await B.go(27, -72);
  await read();
  await B.together(30);
  await B.go(25.2, -75);
  await shoot('t21', 24.65, -75.45);
  await rode((a) => a.pos.x < 19.2);
  B.mark('4b ironing board');

  // ---- 4c. the drying rack
  await B.go(17, -72.4);
  await read();
  await B.together(30);
  await look(3);
  yield 'rack';
  await fold('f42', 18.6, -73.4);
  await B.go(17, -74.6);
  await B.go(17, -81, { timeout: 20 });
  await B.together(20);
  await B.go(15, -81.6);
  await shoot('t41');
  await look(2);
  await bounceTo(17, -83, 17, -87, 11.4);
  yield 'topbar';
  await B.go(14.6, -87);
  await shoot('t42', 14.25, -87);
  await rode((a) => a.pos.x < 2.3);
  yield 'wardrobe-step';
  await B.go(2.5, -79.6);
  await read();
  await B.together(30);
  B.mark('4c drying rack');
  }
  if (from <= 5) {
    B.mark('@5');
  // ---- 5. the wardrobe door
  await look(4);
  await B.go(4.6, -78);
  await shoot('t6');
  await fold('f6', 0.2, -81.4);
  await B.go(0.2, -83);
  await B.go(4.4, -83, { timeout: 30 });
  yield 'brush';
  await B.go(6.2, -83, { r: 0.7 });
  await B.until(() => W.door >= 1, 15, 'door');
  yield 'door-open';
  await B.wait(1.5);
  await B.go(2, -87);
  await B.go(0, -91.4);
  B.mark('5 wardrobe door');
  }
  if (from <= 6) {
    B.mark('@6');
  // ---- 6. the shirt forest and the hanger monorail
  await B.go(0, -93);
  await read();
  await look(3);
  yield 'forest';
  await fold('f7', 1.5, -95.2);
  await B.go(0, -96);
  await B.go(0, -100.8, { timeout: 30 });
  await B.go(0, -102.5);
  await B.go(-1.5, -105.2);
  await shoot('t7');
  await look(2);
  await bounceTo(0, -107.2, 0, -113.4, 8.4);
  yield 'hatbox';
  await B.together(30);
  await look(4);
  await fold('f8', -0.8, -112.8);
  await B.go(0, -113.4);
  await shoot('t8');
  // first ride: step off into the coat pocket for the ticket stub
  await B.go(0.5, -116.4, { r: 0.45 });
  await B.until(() => !!me().car, 8, 'monorail start');
  yield 'monorail';
  await B.until(() => me().pos.z < -120.4, 12, 'monorail');
  await B.hop(3.1, -122.8);
  yield 'pocket2';
  await B.wait(2.8);
  // down, round the hat box, up the sleeve and the trampoline again
  await B.go(3.1, -119.8);
  await B.go(8, -119.4);
  await B.go(8, -98);
  await B.go(0, -95.8);
  await B.go(0, -100.8, { timeout: 30 });
  await B.go(0, -104.6);
  await bounceTo(0, -107.2, 0, -113.4, 8.4);
  await B.until(() => W.car < 0.02, 20, 'monorail back');
  await B.go(0.5, -116.4, { r: 0.45 });
  await B.until(() => !!me().car, 8, 'monorail start');
  await B.until(() => !me().car && me().pos.z < -129.5, 20, 'monorail end');
  yield 'jumper-shelf';
  await B.go(0, -130.8);
  await B.together(30);
  B.mark('6 shirt forest and monorail');
  }
  if (from <= 7) {
    B.mark('@7');
  // ---- 7. the laundry basket: the sock bundle, three times
  await look(3);
  await fold('f13', 1.4, -131);
  await B.go(0, -134.3);
  await shoot('t9', 0, -135.1);
  await rode((a) => a.pos.z < -147.4);
  await B.go(0, -148.8);
  await read();
  yield 'basket';
  await B.go(-2.8, -155.6);
  await shoot('t10');
  await B.until(() => W.ph >= 2, 12, 'roll 1');
  yield 'roll1';
  await B.until(() => W.round === 2, 40, 'round 1');
  await B.wait(1.5);
  await B.go(-3.3, -162.6);
  if (H()) await fold('f9', 2.8, -163.2);
  else {
    B.call(true);
    await B.until(() => N('f9').k > 0.9, 15, 'partner folding the liner');
    B.call(false);
  }
  await B.until(() => W.ph === 3, 40, 'roll 2');
  yield 'roll2';
  await B.until(() => W.round === 3, 40, 'round 2');
  await B.wait(1.5);
  await B.go(-3.3, -173.3);
  await shoot('t11');
  if (H()) await fold('f10', 2.8, -170.4);
  else {
    B.call(true);
    await B.until(() => N('f10').k > 0.9, 15, 'partner folding the end ramp');
    B.call(false);
  }
  await B.until(() => W.round === 4 || W.ph === 3, 60, 'roll 3');
  yield 'roll3';
  await B.until(() => W.round === 4, 20, 'round 3');
  await B.wait(3);
  yield 'drawer';
  await B.go(0, -184);
  await B.go(0, -193.6);
  B.mark('7 sock bundle');
  }
  if (from <= 8) {
    B.mark('@8');
  // ---- 8. the crib and the star mobile
  await B.together(30);
  await look(4);
  yield 'chest';
  await B.go(6.8, -193);
  await shoot('t30', 7.55, -193.2);
  await rode((a) => a.pos.x > 13.4);
  await B.go(16, -189.6);
  await read();
  await B.together(30);
  await look(3);
  yield 'table';
  await fold('f30', 18.6, -190.8);
  await B.go(19.4, -195);
  await look(3);
  await B.go(18.2, -195);
  await shoot('t31');
  await bounceTo(20, -196.4, 20.4, -200.4, 13.4);
  yield 'jewels';
  await read();
  await B.together(30);
  await B.go(18.6, -201.6);
  await shoot('t32', 18.25, -202.35);
  await rode((a) => a.pos.x < 3.8);
  B.mark('7b dressing table');
  await B.together(30);
  await look(4);
  yield 'crib';
  await fold('f11', 1.6, -197, 30);
  await B.go(0, -197.4);
  await B.go(0, -206.3, { timeout: 45 });
  yield 'rail';
  await look(3);
  await shoot('t12', 0, -206.4); // the button only takes when a star swings past
  await rode((a) => a.y > 18.6);
  await read();
  yield 'mobile';
  await B.go(1.3, -215.1, { r: 0.4 });
  await B.wait(2.8);
  await B.together(30);
  await shoot('t13', 0, -215.75);
  await rode((a) => a.pos.x > 13.9);
  B.mark('8 crib and mobile');

  // ---- 8a. the window seat
  await B.go(16, -212.6);
  await read();
  await B.together(30);
  await look(3);
  yield 'window';
  await fold('f50', 16.8, -213.2);
  await B.go(15, -217.4);
  await shoot('t50');
  await look(2);
  await bounceTo(16, -218.6, 16, -223.6, 16);
  await B.together(30);
  await look(3);
  await B.go(16, -226.4);
  if (H()) await B.use(16, -227.3, () => N('f51').k > 0.95, 12, 'cushion');
  else {
    B.call(true);
    await B.until(() => N('f51').k > 0.95, 25, 'partner puffing the cushion');
    B.call(false);
  }
  await B.until(() => me().y > 19.2, 8, 'lift');
  yield 'lift';
  await B.go(15.6, -230);
  await shoot('t51', 15.05, -230.55);
  await rode((a) => a.pos.x < -17.4);
  B.mark('8a window seat');
  }
  if (from <= 9) {
    B.mark('@9');
  // ---- 8b. the toy shelf
  await B.go(-18, -228.3);
  await read();
  await B.together(30);
  await look(3);
  yield 'toys';
  await fold('f22', -16.8, -228.6);
  await B.go(-18, -229);
  await B.go(-18, -233.6, { timeout: 30 });
  await B.go(-19.2, -233.6);
  await shoot('t22');
  await look(2);
  await bounceTo(-18, -235, -18, -241.4, 21);
  yield 'rings';
  await B.together(30);
  await look(2);
  await shoot('t23', -17.05, -241.8);
  await rode((a) => a.pos.x > -0.6);
  B.mark('8b toy shelf');

  // ---- 8c. the pillow hills
  await B.go(0, -233);
  await read();
  await B.together(30);
  await look(3);
  yield 'hill';
  await fold('f43', 6, -236.2);
  await B.go(5.4, -237);
  await B.go(1.6, -237, { timeout: 30 });
  await B.go(-2, -235.4);
  await shoot('t43');
  await look(2);
  await bounceTo(-2, -236.4, 0, -244.6, 12);
  B.mark('8c pillow hills');
  }
  if (from <= 10) {
    B.mark('@10');
  // ---- 9. under Roji's pillow
  await B.go(0, -245);
  await B.together(30);
  await look(4);
  yield 'pillow';
  if (H()) {
    // he tightens the case; she has three seconds to line the corner
    B.call(true);
    await B.go(-1.6, -248.2);
    for (let i = 0; i < 6 && !N('t14').state.o; i++) {
      await B.use(-2.5, -249.2, () => N('f12').state.s === 1, 10, 'pillowcase');
      await B.until(() => !!N('t14').state.o || N('f12').state.s === 0, 12, 'pillow line');
      await B.wait(0.4);
    }
    B.call(false);
    if (!N('t14').state.o) throw new Error('the partner never lined the pillow corner');
  } else {
    await B.go(3.4, -248.5);
    B.call(true);
    await string(N('t14'), 30, 'pillow line');
    B.call(false);
  }
  await B.go(6.2, -248.4);
  yield 'haul';
  await B.until(() => W.haul >= 1, 40, 'haul');
  await B.wait(2.6);
  yield 'gift';
  await look(3);
  await B.go(5.6, -245.4);
  await B.go(9.4, -245.4, { timeout: 30 });
  await B.go(11, -246.6);
  await read();
  yield 'nightstand';
  B.mark('9 under the pillow');
  await B.go(12.6, -249.4);
  await B.until(() => adv.done, 30, 'exit');
  }
}

// start at a later stretch (with the saved checkpoint that goes with it): for working on one stretch
export const from = (n, h = false) => (B) => bedroom(B, n, h);
export const bedroomH = from(0, true);
export const s7 = from(7);
export const s8 = from(8);
export const s9 = from(9);
export const s10 = from(10);
export const s11 = from(11);
export const h8 = from(8, true);
export const h9 = from(9, true);
export const s4 = from(4);
export const s6 = from(6);
