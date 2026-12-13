import * as THREE from 'three';
// The quality governor: keeps the game smooth on a device nobody measured. It watches real frame times
// while playing and moves along a ladder of picture levels: first the drawing resolution in small steps,
// then the shadow maps. Level 0 is the picture as designed, and a device with room never leaves it.
//
// Rules (times in ms):
// - Frames are judged in windows of 1.5 s (the longest frame of a window is left out). A frame over 250 ms
//   that is also three times the usual frame is a hitch (loading, a tab coming back): the window is dropped
//   and nothing is judged for 1.5 s. Nothing
//   is judged while the tab is hidden, while no 3D picture is drawn, or in the first seconds of a new place.
// - Slow is an average over 20 ms (under 50 a second). Two slow windows in a row start a step down.
// - Every step down must pay: the frames must get at least 7% shorter. If they do not, a bigger step is
//   tried (1, 2, 3 levels, then the bottom). If nothing pays, the frame rate is not ours to change (Low
//   Power Mode holds an iPhone at 30, or the processor is the limit): the level goes back to where it was,
//   that frame time becomes the plateau to hold, and stepping down waits (30 s, doubling to 10 min) unless
//   frames get a quarter longer than the plateau.
// - A step up is tried after 10 s of good windows. If the frames turn slow within 3 s, it steps back and
//   the wait doubles (up to 2 min), so it cannot flap. A step up that holds, or a new place, sets the wait
//   back to 10 s.
// - The level the governor has stayed at for 6 s is remembered on this device (a key no room syncs) for the next visit.
const KEY = 'rojidev-quality';
// [resolution scale, shadow map scale]: the resolution in steps of about 15% of the pixels
const STEPS = [
  [1, 1],
  [0.92, 1],
  [0.85, 1],
  [0.78, 1],
  [0.72, 1],
  [0.72, 0.5],
  [0.65, 0.5],
  [0.58, 0.5],
  [0.5, 0.5],
  [0.5, 0.25],
];
const WINDOW = 1500;
const HITCH = 250;
const SLOW = 20;
const GOOD = 18.5;
const SETTLE = 700; // after a change of level, before frames count again
const UP_WAIT = 10000;
const UP_WAIT_MAX = 120000;
const DOWN_HOLD = 30000;
const DOWN_HOLD_MAX = 600000;
const PAYS = 0.93;
const PROBE = [1, 2, 3, 99];
const MIN_SHADOW = 256;
const LIGHT_OFF = 11; // ms a frame: under this for 30 s, the processor's lever goes off

export function createQuality(renderer, { base = 1, pin = null, off = false, perf = false, info = null, start = 0, light = false } = {}) {
  // The lowest resolution: one drawing pixel per CSS pixel on a dense screen, three quarters of it otherwise
  const floor = base >= 1.5 ? 1 : base * 0.75;
  const ladder = [];
  for (const [r, s] of STEPS) {
    const pr = Math.max(floor, base * r);
    const last = ladder[ladder.length - 1];
    if (!last || last.pr !== pr || last.s !== s) ladder.push({ pr, s });
  }
  const top = ladder.length - 1;
  const lights = new WeakMap(); // light -> { ox, oy, sx, sy }: the size its game gave it, and the size we set
  const trace = []; // [seconds, level, average frame ms, what happened]: the last 80 changes
  // unit: test tools only. Frame times are divided by it, so a software renderer many times slower than a
  // phone can show the governor at work.
  const q = { light, level: 0, mode: 'watch', avg: 0, fps: 0, plateau: 0, upWait: UP_WAIT, unit: 1, ladder, trace, off: off || pin != null };
  let scene = null;
  let scanned = null; // the scene whose lights carry the current level
  let scanAt = 0;
  let touched = false; // a shadow map was ever scaled
  let last = 0;
  let restUntil = 0;
  let w0 = 0;
  let sum = 0;
  let n = 0;
  let longest = 0;
  let slowWindows = 0;
  let goodFor = 0;
  let downHold = DOWN_HOLD;
  let downHoldUntil = 0;
  let probe = null; // { from, before, tries }
  let trial = null; // { from, windows }
  let saved = -1;
  let levelAt = 0; // when the level last changed
  let born = 0;
  let usual = 16.7; // the running frame time, which a single long frame barely moves

  const note = (what) => {
    trace.push([Math.round((last - born) / 100) / 10, q.level, Math.round(q.avg * 10) / 10, what]);
    if (trace.length > 80) trace.shift();
  };
  const fit = (o) => {
    if (!o.isLight || !o.castShadow || !o.shadow) return;
    const s = ladder[q.level].s;
    const m = o.shadow.mapSize;
    let L = lights.get(o);
    if (!L) {
      if (s === 1) return;
      lights.set(o, (L = { ox: m.x, oy: m.y, sx: m.x, sy: m.y }));
    } else if (m.x !== L.sx || m.y !== L.sy) {
      L.ox = m.x; // its game set a new size
      L.oy = m.y;
    }
    L.sx = Math.max(Math.min(MIN_SHADOW, L.ox), Math.round(L.ox * s));
    L.sy = Math.max(Math.min(MIN_SHADOW, L.oy), Math.round(L.oy * s));
    if (m.x !== L.sx || m.y !== L.sy) m.set(L.sx, L.sy); // three.js resizes the map on the next draw
  };
  const fitLights = () => {
    scanned = scene;
    scanAt = last;
    if (!scene || (!touched && ladder[q.level].s === 1)) return;
    touched = true;
    scene.traverse(fit);
  };
  const clear = (now) => {
    w0 = now;
    sum = n = longest = 0;
  };
  const setLevel = (l, what) => {
    l = Math.max(0, Math.min(top, l));
    if (l === q.level) return false;
    const pr = ladder[l].pr;
    q.level = l;
    levelAt = last;
    if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);
    fitLights();
    restUntil = Math.max(restUntil, last + SETTLE);
    clear(last);
    note(what);
    return true;
  };
  const save = () => {
    if (saved === q.level) return;
    saved = q.level;
    try {
      localStorage.setItem(KEY, JSON.stringify({ v: 1, base, l: q.level, w: q.upWait }));
    } catch {
      /* storage full or blocked: start from the top next time */
    }
  };
  const watch = () => {
    q.mode = 'watch';
    probe = trial = null;
    slowWindows = 0;
    goodFor = 0;
  };

  // The processor's lever. Resolution and shadow-map size only help when drawing pixels is the limit. When
  // lowering them does not shorten the frames (or the lowest level is still slow), the script and the draw
  // calls are: q.light then asks the game for lighter frames (src/main.js: the shadow map redrawn every other
  // frame, places the players are not in moved every other frame). It goes off again after 30 s of frames
  // with plenty of room, so it cannot flap with the saving it makes itself. ?light keeps it on.
  let lightGood = 0;
  const lighten = (on, what) => {
    if (q.light === on || light) return;
    q.light = on;
    lightGood = 0;
    note(what);
  };
  const judge = (avg, span, now) => {
    if (q.light && !light) {
      lightGood = avg < LIGHT_OFF ? lightGood + span : 0;
      if (lightGood >= 30000) lighten(false, 'processor has room: full frames');
    }
    const slowLine = Math.max(SLOW, q.plateau * 1.25);
    const goodLine = Math.max(GOOD, q.plateau * 1.1);
    if (q.plateau && avg < q.plateau * 0.8) {
      q.plateau = 0; // the cap is gone
      downHold = DOWN_HOLD;
      downHoldUntil = 0;
      note('cap lifted');
    }
    if (q.mode === 'probe') {
      if (avg <= slowLine) {
        note('holds');
        return watch();
      }
      if (avg < probe.before * PAYS) {
        // It paid but is not enough yet: keep it and go on from here
        probe.from = q.level;
        probe.before = avg;
        probe.tries = 0;
      } else probe.tries++;
      if (probe.tries >= PROBE.length || (q.level >= top && probe.tries > 0)) {
        const back = probe.from;
        q.plateau = avg;
        downHoldUntil = now + downHold;
        downHold = Math.min(DOWN_HOLD_MAX, downHold * 2);
        watch();
        if (!setLevel(back, 'lowering does not pay: back, hold')) note('hold');
        lighten(true, 'the processor is the limit: lighter frames');
        return;
      }
      if (q.level >= top) {
        note('bottom'); // every step paid and it is still slow: the lowest level is the best this device does
        lighten(true, 'still slow at the bottom: lighter frames');
        return watch();
      }
      setLevel(probe.from + PROBE.slice(0, probe.tries + 1).reduce((a, b) => a + b, 0), probe.tries ? 'try lower' : 'down');
      return;
    }
    if (q.mode === 'trial') {
      if (avg > slowLine) {
        q.upWait = Math.min(UP_WAIT_MAX, q.upWait * 2);
        const back = trial.from;
        watch();
        setLevel(back, 'no room: back down');
        return;
      }
      if (++trial.windows >= 2) {
        q.upWait = UP_WAIT;
        note('up holds');
        watch();
      }
      return;
    }
    if (now - levelAt >= 6000) save();
    if (avg > slowLine) {
      goodFor = 0;
      if (++slowWindows >= 2 && q.level < top && now >= downHoldUntil) {
        probe = { from: q.level, before: avg, tries: 0 };
        q.mode = 'probe';
        setLevel(q.level + 1, 'slow: down');
      }
      return;
    }
    slowWindows = 0;
    goodFor = avg <= goodLine ? goodFor + span : 0;
    if (q.level > 0 && goodFor >= q.upWait) {
      trial = { from: q.level, windows: 0 };
      q.mode = 'trial';
      setLevel(q.level - 1, 'room: up');
    }
  };

  // Once per frame while playing, before the picture is drawn. s: the scene about to be drawn, or null when
  // no 3D picture is drawn this frame (a 2D minigame owns the screen).
  q.frame = (now, s) => {
    const d = (now - last) / q.unit;
    last = now;
    if (!born) born = now;
    if (s !== scene) {
      scene = s;
      q.upWait = UP_WAIT;
      q.rest(2500); // a new place: its first seconds upload and compile
    }
    if (s && (scanned !== s || (touched && now - scanAt > WINDOW))) fitLights(); // lights a level adds later are found within a window
    if (perf) show(now, d);
    const hitch = d > HITCH && d > usual * 3;
    usual += (Math.min(d, usual * 4) - usual) * 0.1;
    if (q.off || !s || document.hidden || hitch) {
      if (hitch) restUntil = Math.max(restUntil, now + WINDOW);
      return clear(now);
    }
    if (now < restUntil) return clear(now);
    sum += d;
    n++;
    if (d > longest) longest = d;
    const span = now - w0;
    if (span < WINDOW || n < 5) return;
    q.avg = (sum - longest) / (n - 1);
    q.fps = 1000 / q.avg;
    clear(now);
    judge(q.avg, span, now);
  };
  // Nothing is judged for ms: a new place, a resize, a tab coming back
  q.rest = (ms = 2500) => {
    restUntil = Math.max(restUntil, last + ms);
  };
  q.set = (l, what = 'set') => setLevel(l, what);
  q.state = () => ({ level: q.level, light: q.light, top, mode: q.mode, avg: +q.avg.toFixed(2), pr: +renderer.getPixelRatio().toFixed(3), shadow: ladder[q.level].s, plateau: +q.plateau.toFixed(1), upWait: q.upWait, hold: Math.max(0, Math.round(downHoldUntil - last)), off: q.off });

  // ?perf: a small readout in the corner, twice a second
  let el = null;
  let lastRuns = '';
  let pf = 0;
  let pt = 0;
  let worst = 0;
  const show = (now, d) => {
    if (!el) {
      el = document.createElement('div');
      el.id = 'perf';
      document.body.appendChild(el);
      pt = now;
      // What the last runs on this device saw (the boot script in index.html keeps it): first in the readout
      document.getElementById('perf-last')?.remove();
      const B = window.__boot;
      if (B?.last) lastRuns = `${B.last()}\n`;
      el.style.whiteSpace = 'pre-wrap';
      el.style.maxWidth = '72vw';
    }
    pf++;
    if (d > worst && d < 5000) worst = d;
    if (now - pt < 500) return;
    const r = (info || renderer.info).render;
    const c = renderer.domElement;
    const run = window.__boot?.run;
    const mine = run ? `lean ${run.lean | 0}${run.n ? `  ${run.n} errors, first: ${run.ev[0]?.[2] || ''}` : ''}\n` : '';
    el.textContent = `${lastRuns}${mine}${Math.round((pf * 1000) / (now - pt))} fps  worst ${Math.round(worst)} ms\nlevel ${q.level}/${top}${q.off ? ' fixed' : ''} ${q.mode}${q.light ? ' light' : ''}${q.plateau ? ' cap ' + Math.round(1000 / q.plateau) : ''}\n${c.width}x${c.height}  shadow x${ladder[q.level].s}\n${r.calls} draws  ${Math.round(r.triangles / 1000)}k tris`;
    pf = 0;
    pt = now;
    worst = 0;
  };

  // Start where this device ended last time (it climbs back up if there is room now)
  if (pin != null) setLevel(pin | 0, 'pinned');
  else if (!off) {
    let known = false; // this device has been here before, at this base resolution
    try {
      const v = JSON.parse(localStorage.getItem(KEY));
      known = !!v && v.v === 1 && v.base === base;
      if (v && v.v === 1 && v.base === base && v.l > 0 && v.l <= top) {
        q.upWait = Math.max(UP_WAIT, Math.min(UP_WAIT_MAX, (v.w | 0) / 2));
        setLevel(v.l | 0, 'remembered');
        saved = q.level;
      }
    } catch {
      /* no storage, or an old value */
    }
    // start: where a device with nothing remembered begins (it climbs from there when it has room)
    if (!known && start > 0) setLevel(Math.min(top, start), 'start');
  }
  return q;
}

// Phones: a part smaller than a fist (a hand, an eye, a button) stops casting its own shadow. On a 1024 px
// shadow map over 40 m it is a few texels inside the shadow of the body or the thing it sits on, and each one
// is a draw call in the shadow pass: 22 of the home view's 171. Called now and then for whatever is new; a
// mesh still growing in (scale under a half) is looked at again later.
const judged = new WeakSet();
const scaleOf = new THREE.Vector3();
export function thinShadows(root, radius = 0.15) {
  let n = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.castShadow || o.isInstancedMesh || o.isSkinnedMesh || judged.has(o) || !o.geometry) return;
    const g = o.geometry;
    if (!g.boundingSphere) {
      if (!g.attributes.position?.array?.length) return void judged.add(o);
      g.computeBoundingSphere();
    }
    scaleOf.setFromMatrixScale(o.matrixWorld);
    const k = Math.max(scaleOf.x, scaleOf.y, scaleOf.z);
    if (k < 0.5) return;
    judged.add(o);
    if (g.boundingSphere.radius * k < radius) {
      o.castShadow = false;
      n++;
    }
  });
  return n;
}
