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
// - The aim is the screen's own rate. Frames cannot come faster than the screen shows them, so the shortest
//   frame time that keeps coming back (the fastest fifth of the last 120 frames, within 6% of a known rate,
//   seen twice running) is the screen's: 60, 120, 144... The fastest one seen is the screen; until one is
//   seen, or when frames only ever come at 30, the aim is 60.
// - Slow is an average more than 10% over the aim's frame time (under 54.5 a second on a 60 Hz screen, under
//   109 on a 120 Hz one; it was a fixed 20 ms). Two slow windows in a row start a step down.
// - A screen faster than 60 Hz is chased with the steps nobody sees only (the resolution down to 85%, never
//   the shadow maps; down to 78% on a screen of two or more dots per CSS pixel), as long as the game still holds 60. If those do not reach the screen's rate, the level
//   goes back and the rate it does hold becomes the plateau: 120 only where the device can truly do it.
// - Every step down must pay: the frames must get at least 7% shorter. If they do not, a bigger step is
//   tried (1, 2, 3 levels, then the bottom). If nothing pays, the frame rate is not ours to change: the
//   level goes back to where it was and that frame time becomes the plateau to hold. Then one of two:
//   every frame is the same length and the script takes under 40% of it: a cap (Low Power Mode's 30, a
//   browser holding 60 on a 120 Hz screen). Nothing is tried again while the frames stay there. Otherwise
//   the processor is the limit: lighter frames are asked for (q.light) and stepping down waits (30 s,
//   doubling to 10 min). Either way frames a quarter longer than the plateau are slow again.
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
const P60 = 1000 / 60;
const SLOW_K = 1.1; // slow: an average frame this much longer than the aim's
const GOOD_K = 1.045; // room: within this of the aim
const SOFT = 0.85; // a screen faster than 60 Hz is chased down to this share of the resolution only
const SOFT_DENSE = 0.78; // where a screen dot is half a CSS pixel or less (1.56 of 2 with multisampling: crops in the frame report)
const RATES = [240, 165, 144, 120, 100, 90, 75, 60, 50, 30]; // screens (and caps) a frame time is matched to
const RING = 120;
const BUSY = 0.4; // the script's share of a frame from which the processor counts as the limit
const SETTLE = 700; // after a change of level, before frames count again
const UP_WAIT = 10000;
const UP_WAIT_MAX = 120000;
const DOWN_HOLD = 60000; // (30 s until the camera pass: a try that did not pay is not worth repeating that soon)
const DOWN_HOLD_MAX = 600000;
const PAYS = 0.93;
const PROBE = [1, 3]; // levels below where a try started: one step, then four; if neither pays the resolution is not the limit
// (it was 1, 3, 6, then the bottom: on a laptop held under its screen's rate by its processor that was four changes of
// sharpness in eight seconds, down to quarter-size shadow maps and back, for nothing)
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
  let softTop = 0; // the last level nobody sees: the full shadow maps, at least 85% of the resolution
  for (let i = 0; i <= top; i++) if (ladder[i].s === 1 && ladder[i].pr >= base * (base >= 2 ? SOFT_DENSE : SOFT) - 1e-6) softTop = i;
  const lights = new WeakMap(); // light -> { ox, oy, sx, sy }: the size its game gave it, and the size we set
  const trace = []; // [seconds, level, average frame ms, what happened]: the last 80 changes
  // unit: test tools only. Frame times are divided by it, so a software renderer many times slower than a
  // phone can show the governor at work.
  // hz: the screen's rate (0 until seen); pace: the rate frames come at now; quick: frames are coming faster
  // than 100 a second (src/main.js then redraws the shadow map every other frame: still 60 times a second)
  const q = { light, level: 0, mode: 'watch', avg: 0, fps: 0, plateau: 0, upWait: UP_WAIT, unit: 1, ladder, trace, off: off || pin != null, hz: 0, pace: 0, quick: false, cap: false, script: 0, summary: null };
  const ring = new Float32Array(RING); // the last frame times
  const sorted = new Float32Array(RING);
  let ri = 0;
  let rn = 0;
  let p20 = 0; // the frame time the fastest fifth of them reach
  let cand = 0;
  let candN = 0;
  let spentSum = 0; // script time reported by the game for the frames of this window
  let spentN = 0;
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
    spentSum = spentN = 0;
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
  // The screen's rate, from the frame times themselves (see the rules above)
  const detect = () => {
    sorted.set(ring);
    sorted.sort();
    p20 = sorted[Math.floor(RING * 0.2)];
    let r = 0;
    for (const hz of RATES) {
      if (Math.abs(p20 - 1000 / hz) < 60 / hz) {
        r = hz;
        break;
      }
    }
    if (!r || r !== cand) {
      cand = r;
      candN = r ? 1 : 0;
      return;
    }
    if (++candN < 2) return;
    q.pace = r;
    if (r > q.hz) {
      q.hz = r;
      note(r >= 48 ? `screen ${r} Hz` : `frames at ${r}`);
    }
  };
  // The frame time to hold: the screen's own, or 60 a second while frames have only ever come at 30 (a slow
  // device and a capped one look the same until a step down is tried)
  q.aim = () => (q.hz >= 48 ? 1000 / q.hz : P60);
  const judge = (avg, span, now) => {
    if (q.light && !light) {
      lightGood = avg < LIGHT_OFF ? lightGood + span : 0;
      if (lightGood >= 30000) lighten(false, 'processor has room: full frames');
    }
    const aim = q.aim();
    const slowLine = Math.max(aim * SLOW_K, q.plateau * 1.25);
    const goodLine = Math.max(aim * GOOD_K, q.plateau * 1.1);
    // every frame the same length, and the script a small part of it: the browser holds the rate, not the game
    const busy = !q.script || q.script >= avg * BUSY;
    const capped = !busy && p20 >= avg * 0.93;
    if (q.plateau && avg < q.plateau * 0.8) {
      q.plateau = 0; // the cap is gone
      q.cap = false;
      // (the wait before the next try stays as it is: a frame rate that wanders, 70 to 100 on a 120 Hz
      // screen, lifts and sets this "cap" every minute, and each time used to start a new round of changes)
      note('cap lifted');
    }
    // What does not reach the aim becomes the plateau to hold
    const hold = (back, why) => {
      q.plateau = avg;
      q.cap = capped;
      downHoldUntil = now + downHold;
      downHold = Math.min(DOWN_HOLD_MAX, downHold * 2);
      watch();
      if (back == null || !setLevel(back, why)) note(why);
    };
    if (q.mode === 'probe') {
      if (avg <= slowLine) {
        // Fast enough now: because of the step, or by chance? Frames that hover at the line (55 a second
        // on a 60 Hz screen) cross it both ways on their own, and each lucky window used to keep a lower
        // level for good: five minutes of that ended at the bottom. A step is kept only if it paid.
        if (avg < probe.before * PAYS) {
          note('holds');
          return watch();
        }
        return hold(probe.from, 'no gain: back, hold');
      }
      if (avg < probe.before * PAYS) {
        // It paid but is not enough yet: keep it and go on from here
        probe.from = q.level;
        probe.before = avg;
        probe.tries = 0;
      } else probe.tries++;
      const soft = probe.limit < top;
      if (probe.tries >= PROBE.length || (q.level >= probe.limit && probe.tries > 0)) {
        hold(probe.from, soft ? `holds ${Math.round(1000 / avg)} of ${q.hz}: back` : capped ? 'a cap, not ours to beat: back, hold' : 'lowering does not pay: back, hold');
        if (!soft && !capped) lighten(true, 'the processor is the limit: lighter frames');
        return;
      }
      if (q.level >= probe.limit) {
        if (soft) return hold(null, `holds ${Math.round(1000 / avg)} of ${q.hz}`); // every unseen step paid; the rest would show
        note('bottom'); // every step paid and it is still slow: the lowest level is the best this device does
        lighten(true, 'still slow at the bottom: lighter frames');
        return watch();
      }
      setLevel(Math.min(probe.limit, probe.from + PROBE.slice(0, probe.tries + 1).reduce((a, b) => a + b, 0)), probe.tries ? 'try lower' : 'down');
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
      // (a cap is not tried again while the frames stay on it: they are only slow here once they are a
      // quarter longer than the plateau)
      if (++slowWindows >= 2 && q.level < top && (q.cap || now >= downHoldUntil)) {
        // still at 60 or better, only the faster screen is missed: the unseen steps and no more
        const limit = avg <= P60 * SLOW_K && aim < P60 ? softTop : top;
        if (q.level >= limit) return hold(null, `holds ${Math.round(1000 / avg)} of ${q.hz}`);
        probe = { from: q.level, before: avg, tries: 0, limit };
        q.mode = 'probe';
        // (on a screen faster than 60 Hz that still gets 60, the only levels to try are the ones nobody
        // sees: go to the last of them at once and judge once, two changes instead of three)
        setLevel(limit < top ? limit : q.level + 1, 'slow: down');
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
    q.quick = usual < 10;
    if (d > 0 && d < HITCH && !document.hidden) {
      ring[ri] = d;
      ri = (ri + 1) % RING;
      if (rn < RING) rn++;
      else if (ri % 60 === 0) detect();
    }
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
    q.script = spentN ? spentSum / spentN : 0;
    clear(now);
    judge(q.avg, span, now);
  };
  // Nothing is judged for ms: a new place, a resize, a tab coming back
  q.rest = (ms = 2500) => {
    restUntil = Math.max(restUntil, last + ms);
  };
  // The game's own script time for the frame just drawn (src/main.js), in ms
  let sFrames = 0; // for the ?perf readout: since it was last written
  let sSum = 0;
  q.spent = (ms) => {
    ms /= q.unit;
    spentSum += ms;
    spentN++;
    sSum += ms;
    sFrames++;
    if (perf) {
      tenScript += ms;
      tenScriptN++;
    }
  };
  q.set = (l, what = 'set') => setLevel(l, what);
  q.state = () => ({ level: q.level, light: q.light, top, softTop, mode: q.mode, avg: +q.avg.toFixed(2), pr: +renderer.getPixelRatio().toFixed(3), shadow: ladder[q.level].s, plateau: +q.plateau.toFixed(1), cap: q.cap, hz: q.hz, pace: q.pace, aim: +q.aim().toFixed(2), script: +q.script.toFixed(2), upWait: q.upWait, hold: Math.max(0, Math.round(downHoldUntil - last)), off: q.off });

  // ?perf: a small readout in the corner, twice a second
  let el = null;
  let lastRuns = '';
  let pf = 0;
  let pt = 0;
  let worst = 0;
  // the ten-second summary: every frame of ten seconds of play (a frame over 5 s is a hidden tab)
  let tenAt = 0;
  let tenN = 0;
  let tenSum = 0;
  let tenWorst = 0;
  let tenLong = 0; // frames that took the time of two or more
  let tenScript = 0;
  let tenScriptN = 0;
  let tenLine = 'last 10 s: counting';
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
    if (!tenAt) tenAt = now;
    if (d > 0 && d < 5000) {
      tenN++;
      tenSum += d;
      if (d > tenWorst) tenWorst = d;
      if (d > q.aim() * 1.7) tenLong++;
    }
    if (now - tenAt >= 10000 && tenN) {
      const avg = tenSum / tenN;
      q.summary = { fps: +(1000 / avg).toFixed(1), avg: +avg.toFixed(1), worst: Math.round(tenWorst), long: tenLong, frames: tenN, script: tenScriptN ? +(tenScript / tenScriptN).toFixed(1) : 0, level: q.level };
      tenLine = `last 10 s: ${q.summary.fps} fps  average ${q.summary.avg} ms  worst ${q.summary.worst} ms\n${tenLong} long of ${tenN} frames  script ${q.summary.script} ms`;
      tenAt = now;
      tenN = tenSum = tenWorst = tenLong = tenScript = tenScriptN = 0;
    }
    if (now - pt < 500) return;
    const r = (info || renderer.info).render;
    const c = renderer.domElement;
    const run = window.__boot?.run;
    const mine = run ? `lean ${run.lean | 0}${run.n ? `  ${run.n} errors, first: ${run.ev[0]?.[2] || ''}` : ''}\n` : '';
    const script = sFrames ? (sSum / sFrames).toFixed(1) : '?';
    el.textContent = `${lastRuns}${mine}${Math.round((pf * 1000) / (now - pt))} fps  worst ${Math.round(worst)} ms  script ${script} ms\nscreen ${q.hz >= 48 ? q.hz + ' Hz' : q.hz ? '? (frames at ' + q.hz + ')' : '?'}  level ${q.level}/${top}${q.off ? ' fixed' : ''} ${q.mode}${q.light ? ' light' : ''}${q.plateau ? (q.cap ? ' cap ' : ' holds ') + Math.round(1000 / q.plateau) : ''}\n${c.width}x${c.height}  shadow x${ladder[q.level].s}\n${r.calls} draws  ${Math.round(r.triangles / 1000)}k tris\n${tenLine}`;
    sFrames = sSum = 0;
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
