// A walking player for chapter 3 of Side by Side: the test that measures how long the chapter takes.
// The game never loads this. It plays alone the way a person would: it pushes the stick toward a spot at
// walking speed, presses Jump, holds or taps the tool button, presses Call, reads the lines, looks at each
// new puzzle for a few seconds and waits for the partner. It never moves a character itself and never
// changes the speed of anything. The driver (start) is chapter 2's, unchanged but for the names.
//
//   const W = await import('./src/adventure/art/study-walk.js');
//   const run = W.start(window.__sbs.adv, { fast: true, route: W.study });   // or W.studyH, as Homama
//   await run.next();          // -> { shot, t } at each picture, { done, marks, ... } at the end

import { ROWS, NKEY, keyX, BEAT } from './study-art.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function start(adv, { fast = true, route = study } = {}) {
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
    throw new Error(`${what} at ${adv.time.toFixed(1)}s, ${adv.playing} at ${a.pos.x.toFixed(1)},${a.y.toFixed(1)},${a.pos.z.toFixed(1)}; partner at ${m.pos.x.toFixed(1)},${m.y.toFixed(1)},${m.pos.z.toFixed(1)} respawn ${m.respawn || 0} job ${adv.follower.job ? adv.follower.job.p.name || adv.follower.job.p.kind : '-'}`);
  };
  const B = {
    adv,
    L,
    me,
    mate,
    W: L.pieces.find((p) => p.kind === 'sworld').state,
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
    async go(x, z, { r = 0.3, timeout = 25, k = 1 } = {}) {
      const end = adv.time + timeout;
      let stuck = 0;
      let lx = 1e9;
      let lz = 0;
      while (steer(x, z, k) > r) {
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


const mod = (a, n) => ((a % n) + n) % n;

// The chapter played alone. `asH` plays Homama (the recorder) and lets Roji listen on call; otherwise Roji
// plays and Homama leaves his copies on call. `keeps` goes after the three keepsakes too.
async function* play(B, asH, keeps = true, from = 0) {
  const { W, adv, L } = B;
  const me = B.me;
  if (asH && adv.playing !== 'homama') adv.swap();
  if (!asH && adv.playing !== 'roji') adv.swap();
  const e = (name, i = 0) => L.pieces.filter((p) => p.kind === 'echo' && p.name === name)[i];
  const sp = (name) => L.pieces.find((p) => p.kind === 'spot' && p.name === name);
  const ride = L.pieces.filter((p) => p.kind === 'mover')[1];
  const G = L.ghost;
  const K = L.collects;
  const look = (s = 5) => B.wait(s); // a person looks at a new puzzle before touching it
  const read = async () => {
    for (let i = 0; i < 20 && !adv.beatQueue.length; i++) await B.frames(1);
    if (!adv.beatQueue.length) return;
    await B.until(() => !adv.beatQueue.length, 40, 'lines');
    await B.wait(2.3); // the last line is still up
  };
  const tap = async () => {
    B.hold(true);
    await B.frames(3);
    B.hold(false);
    await B.frames(3);
  };
  // the listening half: Roji pulses it herself; as Homama, stand by it and call
  const pulse = async (x, z, p, what) => {
    if (!asH) return B.use(x, z, () => p.state.o, 10, what);
    await B.face(x, z);
    B.call(true);
    await B.until(() => p.state.o, 25, `${what} (partner)`);
    B.call(false);
  };
  // the copy half: as Roji, call and wait for the copy; as Homama, stand on the pad, record a moment, play
  const copy = async (spt, what, back = null) => {
    if (!asH) {
      B.call(true);
      await B.until(() => G.at === spt && G.state.m === 2, 30, `${what} (partner)`);
      B.call(false);
      return;
    }
    await B.go(spt.pos.x, spt.pos.z, { r: 0.25 });
    if (G.state.m === 2) await tap(); // put the old copy away first
    await tap();
    await B.wait(1.6);
    await tap();
    await B.until(() => G.state.m === 2, 3, `${what}`);
    if (back) await B.go(back[0], back[1]);
  };
  const tryGo = async (x, z, ready, done, what) => {
    for (let i = 0; i < 8 && !done(); i++) {
      await B.until(ready, 30, what);
      try {
        await B.go(x, z, { timeout: 3.5 });
      } catch (e) {
        if (e.message === 'done') throw e;
      }
    }
    if (!done()) throw new Error(`never got through: ${what}`);
  };

  if (from <= 0) {
    B.mark('@0');
  // ---- 0. the rug, the dashed steps, the clip gate
  await B.wait(1);
  await B.go(0, 0.5);
  await read();
  await B.go(0, -1.5);
  await read();
  await look();
  yield 'rug';
  await B.go(0, -1.9);
  await pulse(0, -3.4, e('rug step', 0), 'first dashed step');
  await B.hopTo(0, -3.4, 1);
  await pulse(0, -5.1, e('rug step', 1), 'second dashed step');
  await B.hopTo(0, -5.1, 2);
  await B.hopTo(0, -6.9, 3);
  await read();
  await look(2.5);
  yield 'clip-gate';
  await copy(sp('clip'), 'clip gate pad', [0, -8.4]);
  B.mark('0 rug');
  }
  if (from <= 1) {
    B.mark('@1');
  await B.go(0, -11);

  // ---- 1. the dashed steps between the chairs
  await look();
  await copy(sp('wheel'), 'chair plate', [0, -13]);
  await B.until(() => W.chair === 0, 20, 'chair rolls in');
  yield 'chairs';
  await B.go(0, -14.2);
  for (let i = 0; i < 3; i++) {
    await pulse(0, -16 - i * 3, e('chair step', i), `chair step ${i + 1}`);
    await B.go(0, -16.4 - i * 3, { timeout: 6 });
    if (i === 1) yield 'chairs-mid';
  }
  await B.go(0, -26.4);
  await B.together(25);
  B.mark('1 chairs');
  }
  if (from <= 2) {
    B.mark('@2');

  // ---- 2. the drawer
  await B.go(0.4, -30.7);
  await look();
  await pulse(0.9, -31.8, e('latch'), 'latch');
  yield 'drawer-latch';
  await B.wait(1);
  await copy(sp('handle'), 'drawer handle', [0.6, -31]);
  await tryGo(0, -33.6, () => W.dr > 0.9, () => me().pos.z < -32.9, 'drawer front');
  yield 'drawer-in';
  await B.go(0, -33.8);
  await read();
  await look();
  if (asH) await tryGo(0, -33.4, () => true, () => B.mate().pos.z < -32.6, 'partner into the drawer').catch(() => 0);
  await copy(sp('clip2'), 'clip pad in the drawer', [0, -35]);
  await B.go(0, -35.2);
  await pulse(0, -37, e('pin bridge'), 'ruler over the pins');
  await B.go(0, -39.7, { timeout: 6 });
  yield 'drawer-pins';
  await look(3);
  for (let i = 0; i < 2; i++) {
    await pulse(0, -40.75 - i * 1.5, e('drawer step', i), `drawer step ${i + 1}`);
    await B.hopTo(0, -40.75 - i * 1.5, 4 + i);
  }
  await B.hopTo(0, -43.9, 6);
  await B.go(0, -46.4);
  B.mark('2 drawer');
  }
  if (from <= 3) {
    B.mark('@3');

  // ---- 3. his desk and the live cable
  await B.go(0, -51.4);
  await read();
  await look();
  yield 'his-desk';
  await look(3);
  await B.go(-5.4, -50.2);
  await B.go(0.9, -50.2, { k: 0.55, timeout: 12 });
  await B.until(() => W.plug, 5, 'plug goes in');
  yield 'plug';
  await B.wait(1);
  await copy(sp('rocker'), 'rocker', [0, -53.4]);
  await B.go(0, -54.4);
  if (!asH) await B.use(0, -55.4, () => e('hum').state.o, 8, 'listen to the cable');
  yield 'cable';
  await B.go(0, -60.3);
  await look(2.5);
  await pulse(0, -62.2, e('phone'), 'phone');
  await B.go(0, -63.8, { timeout: 5 });
  await B.go(2.4, -65.8);
  await B.until(() => W.pin, 5, 'pin plate');
  await B.go(-0.5, -66.6);
  await B.together(25);
  B.mark('3 cable');
  }
  if (from <= 4) {
    B.mark('@4');

  // ---- 4. the missing volume
  await look();
  yield 'her-desk';
  await B.go(-2, -67.1);
  await B.go(-2, -70.9, { k: 0.55, timeout: 12 });
  await B.until(() => W.book === 1, 6, 'book onto the ruler');
  yield 'book-on-ruler';
  if (asH) await copy(sp('ruler'), 'ruler end', null);
  await B.go(0, -73.8);
  await B.hopTo(0, -76.2, 7.1);
  await B.hopTo(0, -78.6, 8.2);
  if (!asH) await copy(sp('ruler'), 'ruler end');
  await B.until(() => W.book === 2, 40, 'book caught');
  yield 'book-caught';
  await B.wait(1.5);
  await B.hopTo(0, -81.2, 9.3);
  await B.hopTo(0, -83.8, 10.8, { double: true });
  await B.go(0, -85.9);
  B.mark('4 books');
  }
  if (from <= 5) {
    B.mark('@5');
  if (keeps) {
    await B.go(0.2, -87);
    await look(2.5);
    if (asH) {
      await copy(sp('cover'), 'cover', [0.2, -87.2]);
      await pulse(-0.9, -88, e('page'), 'page');
    } else {
      await copy(sp('cover'), 'cover');
      await pulse(-0.9, -88, e('page'), 'page');
    }
    await B.until(() => W.flower, 12, 'flower shows');
    await B.go(-0.9, -88, { r: 0.4 });
    await B.until(() => K[0].got, 5, 'flower');
    yield 'flower';
    await B.wait(2.6);
  }

  // ---- 5. between the monitors
  await B.go(0, -90.3);
  await read();
  await look();
  await copy(sp('monitor'), 'monitor plate', [0, -91.4]);
  yield 'monitors';
  await B.go(0, -92.2);
  await pulse(0, -94, e('span', 0), 'span 1');
  if (keeps && !asH) {
    await B.go(0, -94, { timeout: 5 });
    await B.use(-2.5, -94, () => e('side').state.o && e('side').state.t > 4.5, 6, 'side step');
    await B.go(-4.9, -94, { timeout: 6 });
    await B.until(() => K[1].got, 4, 'crane');
    yield 'crane';
    await B.wait(2.6);
    await B.use(-2.5, -94, () => e('side').state.o && e('side').state.t > 4.5, 6, 'side step back');
    await B.go(-2.4, -94, { timeout: 5 });
    await B.use(0, -94, () => e('span', 0).state.o && e('span', 0).state.t > 4.5, 6, 'span 1 again');
    await B.go(0, -94.3, { timeout: 5 });
  } else await B.go(0, -94.3, { timeout: 6 });
  for (let i = 1; i < 4; i++) {
    await pulse(0, -94 - i * 3, e('span', i), `span ${i + 1}`);
    await B.go(0, -94.4 - i * 3, { timeout: 6 });
    if (i === 2) yield 'span';
  }
  await B.go(0, -105.7);
  await B.together(25);
  B.mark('5 monitors');
  }
  if (from <= 6) {
    B.mark('@6');

  // ---- 6. the typing bridge
  await look();
  await pulse(0, -106.4, e('lock'), 'lift lock');
  await copy(sp('lever'), 'lift lever', [0, -106]);
  await B.go(0, -108.3);
  yield 'lift';
  await B.until(() => me().y < 6.2, 20, 'the lift comes down');
  await B.go(0, -111);
  await B.together(20);
  B.mark('5b lift');
  }
  if (from <= 7) {
    B.mark('@7');
  await B.go(-3, -116.5);
  await read();
  await look(4);
  yield 'keyboard';
  const m = (r, j) => mod(Math.floor(W.beat / BEAT) - j - r * 2, 5);
  const frac = () => W.beat / BEAT - Math.floor(W.beat / BEAT);
  const crest = (r) => ROWS[r].floor + 1.2;
  const key = async (r, j) => {
    const x = keyX(r, j);
    const z = ROWS[r].z;
    if (me().y > crest(r) - 0.25) {
      await B.until(() => (m(r, j) === 0 && frac() > 0.45) || me().y < crest(r) - 0.5, 14, `key ${r}.${j}`);
      if (me().y > crest(r) - 0.5) return B.go(x, z, { r: 0.3, timeout: 4 });
    }
    // down in the row: stand on the key that is about to come up and ride it
    await B.until(() => m(r, j) === 4 && frac() > 0.3 && !(r === 1 && W.tail > 0), 20, `key ${r}.${j} from below`);
    await B.go(x, z, { r: 0.35, timeout: 4 });
    await B.until(() => me().y > crest(r) - 0.2, 6, `lifted by key ${r}.${j}`);
  };
  const bounceTo = async (px, pz, tx, tz, h, what) => {
    for (let i = 0; i < 5; i++) {
      await B.go(px, pz, { r: 0.3, timeout: 6 });
      for (let f = 0; f < 70; f++) {
        if (me().y > h - 0.5) B.adv.ctx.input.axis().x = 0;
        const a = me();
        const d = Math.hypot(tx - a.pos.x, tz - a.pos.z) || 1;
        const ax = B.adv.ctx.input.axis();
        ax.x = d < 0.3 ? 0 : (tx - a.pos.x) / d;
        ax.y = d < 0.3 ? 0 : -(tz - a.pos.z) / d;
        await B.frames(1);
        if (Math.abs(a.y - h) < 0.1 && a.y <= a.ground + 0.02) return;
      }
      await B.wait(0.5);
    }
    throw new Error(`bounce: ${what}`);
  };
  await B.hopTo(-8.25, -117.6, 6.7);
  for (let r = 0; r < 4; r++) {
    for (let j = 0; j < NKEY; j++) {
      await key(r, j);
      if (j === 6) yield `row${r + 1}`;
      if (r === 1 && W.tail > 0) {
        yield 'tail';
        await B.until(() => W.tailDone, 8, 'tail passes');
      }
    }
    if (r < 3) await bounceTo(ROWS[r].dir * 10.4, ROWS[r].z, ROWS[r].dir * 10.2, ROWS[r + 1].z, ROWS[r + 1].floor, `space bar ${r + 1}`);
    B.mark(`6 row ${r + 1}`);
  }
  B.adv.ctx.input.axis().x = -1;
  await B.until(() => W.launch !== 0, 6, 'onto Enter');
  await B.wait(0.1);
  await B.until(() => W.launch > 1.4 || W.launch < 0, 6, 'Enter');
  yield 'enter';
  await B.until(() => W.launch < 0, 8, 'landing on the mug');
  B.mark('6 typing bridge');
  }
  if (from <= 8) {
    B.mark('@8');

  // ---- 7. the pen mug
  await read();
  await look();
  yield 'mug';
  if (keeps) {
    await B.go(5.4, -134.6);
    await copy(sp('tip'), 'pen tip', [5.2, -134.4]);
    await pulse(3.2, -133.6, e('hollow'), 'hollow pen');
    await B.until(() => W.pen, 12, 'pen tips');
    await B.go(6.2, -133, { r: 0.4 });
    await B.until(() => K[2].got, 5, 'memory stick');
    yield 'stick';
    await B.wait(2.6);
  }
  B.mark('7 mug');
  }
  if (from <= 9) {
    B.mark('@9');
  // the ruler railway
  await B.go(4.3, -137.7);
  await look();
  await copy(sp('crank'), 'crank', [4.3, -137.8]);
  await B.until(() => ride.state.p < 0.01, 20, 'the car is wound up');
  await B.go(4.2, -139.4);
  yield 'rail';
  await B.until(() => ride.state.p > 0.29, 20, 'the eraser sets off');
  yield 'speaker';
  await B.wait(1.5);
  await pulse(1.6, -143.6, e('speaker'), 'speaker');
  await B.until(() => ride.state.p > 0.675, 20, 'the eraser goes on');
  await B.wait(1.2);
  await B.until(() => !e('speaker').state.o, 8, 'the hush wears off');
  await pulse(1.6, -143.6, e('speaker'), 'speaker again');
  await B.until(() => ride.state.p > 0.99, 20, 'the eraser arrives');
  await B.go(0, -149.8);
  B.mark('7b railway');
  }
  if (from <= 10) {
    B.mark('@10');

  // ---- 8. the shelf: the alarm clock and the skeleton
  await B.go(0, -150.8);
  await look();
  yield 'shelf';
  await B.go(0, -152.8);
  await pulse(0, -155.4, e('clock'), 'alarm clock');
  await B.go(0, -157.4, { timeout: 5 });
  await look(3);
  yield 'valves';
  const hb = () => Math.floor(W.hb / 1.3) % 2;
  const fr = () => W.hb / 1.3 - Math.floor(W.hb / 1.3);
  await B.until(() => hb() === 0 && fr() < 0.3, 6, 'first valve');
  await B.go(0, -159.4, { timeout: 4 });
  await read();
  await B.until(() => hb() === 1 && fr() < 0.3, 6, 'second valve');
  await B.go(0, -161.4, { timeout: 4 });
  await look(3);
  await copy(sp('hand'), "the skeleton's hand", [0, -162.4]);
  await B.until(() => W.arm > 0.9, 12, 'arm comes down');
  yield 'skeleton';
  await B.go(0, -165.8);
  await look(2.5);
  await pulse(0, -167.55, e('wrist'), 'wrist');
  await B.go(0, -169.6, { timeout: 6 });
  await B.together(25);
  B.mark('8 shelf');
  }
  if (from <= 11) {
    B.mark('@11');

  // ---- 9. the lab coat and the diploma
  await B.go(0, -170.4);
  await look();
  await copy(sp('hem'), 'hem', [0, -172.4]);
  await B.go(0, -172.5);
  yield 'coat';
  for (let i = 0; i < 5; i++) {
    await pulse(0, -174.2 - i * 1.4, e('seam', i), `seam ${i + 1}`);
    await B.hopTo(0, -174.2 - i * 1.4, 9 + i);
    if (i === 2) yield 'coat-climb';
  }
  await B.hopTo(0, -181.6, 14);
  B.mark('9 coat');
  }
  if (from <= 12) {
    B.mark('@12');
  await B.go(3, -185.8);
  await B.go(6.6, -185.8);
  await look();
  yield 'wall-shelf';
  await copy(sp('fan switch'), 'fan switch', [9, -186]);
  await B.go(9.1, -186);
  for (let i = 0; i < 3; i++) {
    await pulse(11 + i * 3, -186, e('shelf step', i), `shelf step ${i + 1}`);
    await B.go(11.4 + i * 3, -186, { timeout: 6 });
    if (i === 1) yield 'fan';
  }
  await B.go(20.4, -186.4);
  await B.together(25);
  await look();
  const btn = sp('fan button');
  await copy(btn, 'fan button', [22, -186]);
  await B.go(22.1, -186);
  await pulse(24, -186, e('shelf step', 3), 'shelf step 4');
  await B.go(24.6, -186, { timeout: 6 });
  // the windy step: wait for the copy to land on the button again, then go
  await B.until(() => btn.state.o && btn.state.t > 2.2, 14, 'the fan stops for a moment');
  await pulse(27, -186, e('shelf step', 4), 'shelf step 5');
  await B.go(28.25, -186, { r: 0.2, timeout: 6 });
  yield 'fan2';
  await pulse(30, -186, e('shelf step', 5), 'shelf step 6');
  await B.go(33.2, -186.2, { timeout: 8 });
  await B.together(25);
  B.mark('9b wall shelf');
  }
  if (from <= 13) {
    B.mark('@13');
  // Mishmish's paw: ring the bell, then nook to nook between sweeps
  await look();
  yield 'paw-shelf';
  await copy(sp('bell'), 'bell', [34.4, -186.6]);
  await B.go(34.4, -186.6);
  for (let i = 0; i < 5; i++) {
    const x = 37 + i * 4;
    await B.until(() => W.pw >= 3.4 && W.pw < 4.2, 12, 'the paw goes by');
    await pulse(x, -187.5, e('nook', i), `nook ${i + 1}`);
    await B.go(x, -187.4, { r: 0.3, timeout: 5 });
    if (i === 2) yield 'nook';
    await B.until(() => W.pw < 1, 8, 'the paw comes');
    if (i === 2) yield 'paw';
  }
  await B.until(() => W.pw >= 3.4 && W.pw < 4.6, 12, 'the paw goes by');
  await B.go(56.6, -186.2, { timeout: 5 });
  B.mark('9c paw');
  }
  if (from <= 14) {
    B.mark('@14');
  // the tin car
  await look();
  await copy(sp('key'), 'wind-up key', [57, -185.2]);
  const car = L.pieces.filter((p) => p.kind === 'mover')[2];
  await B.until(() => car.state.p < 0.01, 20, 'the car is wound back');
  await B.go(58.8, -184.9);
  yield 'tin-car';
  await B.until(() => car.state.p > 0.99, 30, 'the car crosses');
  await B.go(73.6, -184.8);
  await B.together(25);
  B.mark('9d tin car');
  }
  if (from <= 15) {
    B.mark('@15');
  await read();
  yield 'diploma';
  await look();
  await copy(sp('stand'), 'frame stand', [75.5, -184.6]);
  await B.go(75.5, -184.6);
  await pulse(72.8, -185.2, e('pin', 0), 'left pin');
  await pulse(78.2, -185.2, e('pin', 1), 'right pin');
  await B.until(() => W.frame > 0.9, 12, 'frame swings');
  yield 'frame-open';
  B.mark('10 frame');
  }
  if (from <= 16) {
    B.mark('@16');
  await B.go(75.5, -187.3);
  await read();
  await B.until(() => adv.done, 40, 'both at the gap behind the diploma');
  }
}

export async function* study(B) {
  yield* play(B, false);
}
export async function* studyH(B) {
  yield* play(B, true, true);
}
// from a later stretch (0 to 16), for a walk on from a reloaded flag: W.from(7), W.from(7, true) as Homama
export const from = (n, h = false) => (B) => play(B, h, true, n);
