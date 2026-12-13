// A walking player for the ending of Side by Side: the test that walks it alone, as either of them.
// The game never loads this. It pushes the stick toward a spot at walking speed, reads the lines, and
// waits for the partner; it never moves a character itself and changes no speed.
//
//   const W = await import('./src/adventure/art/ending-walk.js');
//   const run = W.start(window.__sbs.adv, { fast: true, route: W.ending });   // or W.endingH, as Homama
//   await run.next();          // -> { shot } at each picture, { done, marks } at the end

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function start(adv, { fast = true, route = ending } = {}) {
  const bot = { ax: { x: 0, y: 0 }, held: new Set(), pressed: new Set() };
  const input = adv.ctx.input;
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
  const stop = () => (bot.ax.x = bot.ax.y = 0);
  const B = {
    adv,
    marks,
    async wait(s) {
      stop();
      const end = adv.time + s;
      while (adv.time < end) await frame();
    },
    async until(fn, timeout = 20, what = 'until') {
      const end = adv.time + timeout;
      while (!fn()) {
        if (adv.time > end) throw new Error(`timeout: ${what} at ${adv.time.toFixed(1)}s, ${adv.playing} at ${adv.me.pos.x.toFixed(1)},${adv.me.y.toFixed(1)},${adv.me.pos.z.toFixed(1)}; partner at ${adv.mate.pos.x.toFixed(1)},${adv.mate.y.toFixed(1)},${adv.mate.pos.z.toFixed(1)}`);
        await frame();
      }
    },
    async go(x, z, { r = 0.35, timeout = 25 } = {}) {
      const end = adv.time + timeout;
      for (;;) {
        const a = adv.me;
        const dx = x - a.pos.x;
        const dz = z - a.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        if (d <= r) break;
        bot.ax.x = dx / d;
        bot.ax.y = -dz / d;
        if (adv.time > end) throw new Error(`could not walk to ${x},${z} at ${adv.time.toFixed(1)}s, ${adv.playing} at ${a.pos.x.toFixed(1)},${a.y.toFixed(1)},${a.pos.z.toFixed(1)}`);
        await frame();
      }
      stop();
    },
    async read() {
      for (let i = 0; i < 3; i++) await frame();
      await B.until(() => !adv.beatQueue.length && !(adv.beatLeft > 0), 30, 'lines');
      await B.wait(2.2);
    },
    swap: () => bot.pressed.add('swap'),
    mark: (name) => marks.push({ name, t: Math.round(adv.time * 10) / 10 }),
  };
  async function* run() {
    try {
      yield* route(B);
    } catch (e) {
      if (e.message !== 'done') {
        yield { done: true, error: e.message, marks };
        return;
      }
    }
    yield { done: true, marks, finished: !!adv.done };
  }
  return run();
}

async function* play(B, asH) {
  const { adv } = B;
  const W = adv.L.pieces.find((p) => p.kind === 'eworld').state;
  const ring = (a, R = 20.6) => [Math.sin(a) * R, -16 + Math.cos(a) * R];
  if (asH) {
    adv.swap();
    await B.wait(0.5);
  }
  await B.read(); // the water has us full size
  yield 'rim';
  // the five stones, left to right, a look at each
  for (let i = 0; i < 5; i++) {
    const a = -0.75 + i * 0.37;
    // along the middle of the rim, then onto the stone (a step, not a jump)
    if (i === 0) for (const b of [-0.2, -0.42]) await B.go(...ring(b, 21), { r: 0.6 });
    await B.go(...ring(a - 0.185, 21), { r: 0.6 });
    await B.go(...ring(a, 19.6));
    await B.until(() => W.laid & (1 << i), 6, `stone ${i} laid`);
    await B.wait(3);
    if (i === 2) yield 'stones';
  }
  await B.until(() => W.wish > 0, 6, 'the wish');
  await B.wait(3.2);
  yield 'wish';
  // round the rim to the ivy at the back
  for (let a = 0.95; a < Math.PI; a += 0.22) await B.go(...ring(a, 21), { r: 0.8 });
  await B.go(0, -37.2, { r: 0.5 });
  yield 'ivy';
  await B.go(0, -45);
  await B.go(0, -50);
  B.mark('1 the rim');
  await B.go(0, -56);
  await B.read();
  yield 'bench';
  await B.wait(3);
  // round the end of the bench to the little silver house
  await B.go(-6.8, -58.6);
  await B.go(-6.8, -65.2);
  await B.go(-2.2, -65.4);
  await B.read();
  yield 'locket';
  B.mark('2 the bench');
  await B.go(0, -70);
  await B.go(0, -79);
  await B.read();
  yield 'monitor';
  // the five marks and the five cards, a look at each
  for (let i = 0; i < 5; i++) {
    await B.go(i % 2 ? 2.6 : -2.6, -92 - i * 10 + 2.5, { r: 0.6 });
    await B.wait(3.4);
    if (i === 1 || i === 3) yield `mark-${i}`;
  }
  await B.go(0, -138.5);
  await B.read();
  yield 'last-line';
  B.mark('3 the credits');
  await B.go(0, -143, { r: 0.5 });
  await B.until(() => adv.done, 30, 'both at the end');
}

export async function* ending(B) {
  yield* play(B, false);
}
export async function* endingH(B) {
  yield* play(B, true);
}
