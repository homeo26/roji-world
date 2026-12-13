// Chapter 3's two tools and the three piece kinds they act on.
//
// Roji's stethoscope sends a ring pulse about three body lengths wide. Every `echo` piece inside it
// answers: a dashed outline becomes a solid step for six seconds, a hidden thing lights and chimes, a
// buzzing thing goes quiet for four.
// Homama's ghost recorder records five seconds of him (one press), then a blue copy repeats them on a loop
// (second press, or the five seconds running out) until a third press. The copy is the `ghost` piece: it
// has weight, so it holds a `spot` (a plate, a rocker, a handle, a hem) and an engine plate, and nothing
// else. One ghost at a time.
//
// Every piece keeps the engine's shape ({ id, kind, pos, state, reset, update }). The ghost's whole state
// is plain numbers the owner decides (mode, clock, loop length, loop count and where the copy stands
// now), so the host's piece sync shows the same ghost on the other device.

import * as THREE from 'three';
import * as util from '../../util.js';
import { TOOLS } from '../tools.js';
import { KINDS } from '../pieces.js';
import { makeActor, syncKid } from '../../engine/movement.js';

const V = new THREE.Vector3();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BLUE = '#6fb6ff';
const TEAL = '#7fe0d0';
export const PULSE_R = 3.4; // about three body lengths
export const LOOP = 5; // seconds of him the recorder keeps

// Shared looks, made once per chapter and disposed with it (L.own)
function looks(L) {
  if (L.studyLooks) return L.studyLooks;
  const k = {
    dash: new THREE.LineDashedMaterial({ color: TEAL, dashSize: 0.22, gapSize: 0.16, transparent: true, opacity: 0.9 }),
    solid: util.umat(TEAL, { emissive: '#3fbfae', ei: 0.45, transparent: true, opacity: 0.82, rough: 0.5 }),
    fade: util.umat(TEAL, { emissive: '#3fbfae', ei: 0.3, transparent: true, opacity: 0.4, rough: 0.5 }),
    mark: util.umat('#fff1b8', { emissive: '#ffd257', ei: 1.1, transparent: true, opacity: 0.95 }),
    spot: util.umat('#3c6fa8', { emissive: BLUE, ei: 0.25, rough: 0.6 }),
    spotOn: util.umat('#9fd0ff', { emissive: BLUE, ei: 1.1, rough: 0.5 }),
    ghost: util.umat(BLUE, { emissive: '#2f7fe0', ei: 0.55, transparent: true, opacity: 0.5, rough: 0.6 }),
    ring: util.umat('#bfe2ff', { emissive: BLUE, ei: 1.2, transparent: true, opacity: 0.9 }),
    ringGeo: new THREE.TorusGeometry(1, 0.045, 6, 40),
    padGeo: new THREE.CylinderGeometry(1, 1.06, 0.09, 24),
    rimGeo: new THREE.TorusGeometry(0.82, 0.06, 6, 28),
    dispose() {
      for (const v of Object.values(k)) if (v && v !== k.dispose && v.dispose) v.dispose();
    },
  };
  L.own(k);
  L.studyLooks = k;
  return k;
}

// ------------------------------------------------------------------ Roji: the stethoscope
export const steth = {
  id: 'steth',
  name: 'Stethoscope',
  hint: 'Pulse: dashed things turn solid for a moment, hidden things answer',
  line: 'Listening.',
  range: PULSE_R,
  kinds: ['echo'],
  build() {
    const g = new THREE.Group();
    const tube = util.mat('#3b4a63', { rough: 0.6 });
    const bell = util.mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.05, 14), util.mat('#c9d3dc', { rough: 0.35, metal: 0.6 }));
    bell.rotation.x = Math.PI / 2;
    bell.position.set(0, 0.02, 0.1);
    const face = util.mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 14), util.mat('#f4f7fa', { rough: 0.4 }));
    face.rotation.x = Math.PI / 2;
    face.position.set(0, 0.02, 0.135);
    const stem = util.mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.26, 6), tube);
    stem.position.set(0, 0.13, 0.06);
    stem.rotation.x = 0.3;
    const yoke = util.mesh(new THREE.TorusGeometry(0.09, 0.02, 6, 12, Math.PI), tube);
    yoke.position.set(0, 0.3, 0.02);
    g.add(bell, face, stem, yoke);
    return g;
  },
  start(L) {
    const k = looks(L);
    this.cool = 0;
    this.rings = [];
    for (let i = 0; i < 2; i++) {
      const m = util.mesh(k.ringGeo, k.ring, { cast: false, receive: false });
      m.rotation.x = Math.PI / 2;
      m.visible = false;
      L.live(L.add(m));
      this.rings.push({ m, t: 1 });
    }
    this.next = 0;
  },
  // One pulse a second while the button is down. Everything that can hear it inside the ring answers.
  use(L, actor, dt) {
    this.cool = (this.cool || 0) - dt;
    if (this.cool > 0) return false;
    this.cool = 1;
    let heard = false;
    for (const p of L.pieces) {
      if (p.kind !== 'echo' || !p.tool) continue;
      if (Math.hypot(p.pos.x - actor.pos.x, p.pos.z - actor.pos.z) > PULSE_R + 0.3 + (p.reach || 0) || Math.abs(p.pos.y - actor.y) > (p.useHigh || 2.6)) continue;
      if (p.hear(L, actor)) heard = true;
    }
    const r = this.rings && this.rings[this.next];
    if (r) {
      this.next = (this.next + 1) % this.rings.length;
      r.t = 0;
      r.m.position.set(actor.pos.x, actor.y + 0.12, actor.pos.z);
    }
    L.ctx.sound?.ui(heard ? 'good' : 'tick');
    return true;
  },
  update(L, actor, dt, t, on) {
    if (!on) this.cool = Math.max(0, (this.cool || 0) - dt);
    for (const r of this.rings || []) {
      if (r.t >= 1) {
        if (r.m.visible) r.m.visible = false;
        continue;
      }
      r.t = Math.min(1, r.t + dt * 1.7);
      r.m.visible = true;
      r.m.scale.setScalar(0.3 + PULSE_R * r.t);
    }
    if (this.model) this.model.rotation.x = on ? -0.6 : 0;
  },
  dispose() {},
};

// ------------------------------------------------------------------ Homama: the ghost recorder
export const rec = {
  id: 'rec',
  name: 'Ghost recorder',
  hint: 'Press: record five seconds of you. Press again: a blue copy repeats them. Press again: gone',
  line: 'Say hello to the other me.',
  range: 1.2,
  kinds: ['spot'],
  build() {
    const g = new THREE.Group();
    const cap = util.mesh(new THREE.BoxGeometry(0.2, 0.1, 0.2), util.mat('#39424f', { rough: 0.5 }));
    const top = util.mesh(new THREE.BoxGeometry(0.15, 0.03, 0.15), util.umat('#9fd0ff', { emissive: BLUE, ei: 0.9 }), { cast: false });
    top.position.y = 0.06;
    const stem = util.mesh(new THREE.BoxGeometry(0.07, 0.07, 0.07), util.mat('#c9d3dc', { rough: 0.4 }));
    stem.position.y = -0.08;
    g.add(cap, top, stem);
    return g;
  },
  start(L) {
    this.down = false;
  },
  use(L, actor) {
    const g = L.ghost;
    if (!g) return false;
    // A press that toggles is decided on one device. When the other player's device owns the pieces, their
    // press has already changed them there and the new state is on its way: playing the press again here,
    // a moment later, would toggle it a second time on this screen.
    if (!L.owner && !L.moves(actor)) return false;
    // in a room both are people; alone, the one you are not playing is the partner on call
    const human = (L.host.net && L.host.net.live) || actor === L.host.me;
    if (!human) {
      // The partner on call: it leaves a copy on the nearest spot that wants one
      let best = null;
      let bd = 1e9;
      for (const p of L.pieces) {
        if (p.kind !== 'spot' || p.assist === false) continue;
        const d = Math.hypot(p.pos.x - actor.pos.x, p.pos.z - actor.pos.z);
        if (d < (p.useRange || 1.2) + 0.3 && Math.abs(p.pos.y - actor.y) < 1.4 && d < bd) {
          bd = d;
          best = p;
        }
      }
      if (!best || g.at === best) return false;
      g.leave(L, actor, best);
      return true;
    }
    if (this.down) return false; // one press, one step
    this.down = true;
    if (g.state.m === 0) g.start(L, actor);
    else if (g.state.m === 1) g.play(L);
    else g.stop(L);
    return true;
  },
  update(L, actor, dt, t, on) {
    if (!on) this.down = false;
    if (this.model) this.model.rotation.x = on ? -0.5 : 0;
  },
  dispose() {},
};

// ------------------------------------------------------------------ echo: what the pulse acts on
// spec: at, size [w, h, d] of a step whose top is at[1] (omit for a thing that only lights), hold
// (seconds), keep (stays), cond() -> a step is only solid while this is true too, show() -> false hides
// it, want() for the partner, on(piece, heard, L), look(piece, k, t), mesh (your own thing to light).
export function echo(L, spec = {}) {
  const k = looks(L);
  const at = spec.at || [0, 0, 0];
  const pos = new THREE.Vector3(at[0], at[1], at[2]);
  const hold = spec.hold ?? 6;
  let outline = null;
  let body = null;
  let col = null;
  let lamp = null;
  if (spec.size) {
    const [w, h, d] = spec.size;
    const geo = new THREE.BoxGeometry(w, h, d);
    const edges = new THREE.EdgesGeometry(geo);
    outline = new THREE.LineSegments(edges, k.dash);
    outline.computeLineDistances();
    outline.position.set(at[0], at[1] - h / 2, at[2]);
    body = util.mesh(geo, k.solid, { cast: false });
    body.position.copy(outline.position);
    body.visible = false;
    L.add(outline);
    L.add(body);
    col = L.physics.add({ type: 'box', x: at[0], z: at[2], hw: w / 2, hd: d / 2, h: -40, see: true });
  } else if (!spec.mesh) {
    lamp = util.mesh(new THREE.OctahedronGeometry(0.22), k.mark, { cast: false });
    lamp.position.set(at[0], at[1] + (spec.lampY ?? 1.2), at[2]);
    lamp.visible = false;
    L.add(lamp);
  }
  const p = {
    id: L.nextId('echo'),
    kind: 'echo',
    name: spec.name || '',
    pos,
    state: { o: 0, t: 0, k: 0 },
    useRange: PULSE_R + (spec.reach || 0),
    reach: spec.reach || 0,
    useHigh: spec.high || 2.6,
    quick: true, // the partner pulses from where it stands: the ring is wide
    label: spec.label || 'Pulse here',
    col,
    get tool() {
      return !spec.show || spec.show(p) ? 'steth' : null;
    },
    get assist() {
      if (p.state.o) return false;
      return spec.want ? !!spec.want(p) : true;
    },
    done: () => !!p.state.o,
    fades: () => (p.state.o && p.state.t < 1e8 ? p.state.t : Infinity), // seconds this step stays solid (the partner asks)
    get solid() {
      return p.state.o >= 1 && (!spec.cond || !!spec.cond(p));
    },
    reset() {
      const was = p.state.o;
      Object.assign(p.state, { o: 0, t: 0, k: 0 });
      if (was) spec.on?.(p, false, L);
    },
    hear(L2) {
      const was = p.state.o;
      p.state.o = 1;
      p.state.t = spec.keep ? 1e9 : hold;
      if (!was) {
        L2.burst(V.copy(pos).setY(pos.y + 0.3), [TEAL, '#ffffff', '#fff1b8'], 10);
        spec.on?.(p, true, L2);
      }
      return true;
    },
    update(L2, dt, t) {
      const s = p.state;
      if (L2.owner && s.o && s.t < 1e8) {
        s.t -= dt;
        if (s.t <= 0) {
          s.o = 0;
          spec.on?.(p, false, L2);
        }
      }
      s.k = clamp(s.k + (s.o ? dt * 6 : -dt * 4), 0, 1);
      const shown = !spec.show || !!spec.show(p);
      const solid = p.solid;
      if (col) col.h = solid ? at[1] : -40;
      if (outline) {
        outline.visible = shown && !solid;
        // its last two seconds blink, so the six seconds are read off the step itself
        const late = s.o && s.t < 2;
        body.visible = shown && solid && (!late || Math.sin(t * 20) > -0.4);
        body.material = late ? k.fade : k.solid;
      }
      if (lamp) {
        lamp.visible = shown && s.k > 0.02;
        lamp.rotation.y = t * 2;
        lamp.scale.setScalar(0.6 + s.k * 0.6 + Math.sin(t * 6) * 0.06);
      }
      spec.look?.(p, s.k, t, dt);
    },
  };
  return p;
}

// ------------------------------------------------------------------ spot: what a body (or its ghost) holds
// spec: at, r, spring (seconds it gives for each time weight arrives; 0 = held while the weight is
// there), want() for the partner, on(piece, held, L), look(piece, k, t).
export function spot(L, spec = {}) {
  const k = looks(L);
  const at = spec.at || [0, 0, 0];
  const r = spec.r || 0.8;
  const pos = new THREE.Vector3(at[0], at[1], at[2]);
  const g = new THREE.Group();
  g.position.copy(pos);
  const pad = util.mesh(k.padGeo, k.spot, { cast: false });
  pad.scale.set(r, 1, r);
  pad.position.y = 0.045;
  const rim = util.mesh(k.rimGeo, k.spotOn, { cast: false });
  rim.rotation.x = Math.PI / 2;
  rim.scale.setScalar(r);
  rim.position.y = 0.1;
  g.add(pad, rim);
  L.add(g);
  L.physics.add({ type: 'circle', x: at[0], z: at[2], r, h: at[1] + 0.09 });
  let seam = -1;
  const p = {
    id: L.nextId('spot'),
    kind: 'spot',
    name: spec.name || '',
    pos,
    r,
    state: { o: 0, w: 0, t: 0, n: 0, k: 0 },
    useRange: 1.1,
    useHigh: 1.4,
    tool: 'rec',
    label: spec.label || 'Leave a ghost here',
    get assist() {
      const gh = L.ghost;
      if (gh && gh.at === p && gh.state.m > 0) return false;
      return spec.want ? !!spec.want(p) : true;
    },
    done: () => !!(L.ghost && L.ghost.at === p && L.ghost.state.m === 2),
    botDone: () => !!p.state.o,
    reset() {
      Object.assign(p.state, { o: 0, w: 0, t: 0, n: 0, k: 0 });
      seam = -1;
    },
    update(L2, dt, t) {
      const s = p.state;
      if (!L2.owner) {
        // the other device knows which spot the copy holds too (the owner sets it below)
        const gh = L2.ghost;
        if (gh) {
          const here = gh.state.m === 2 && Math.abs(gh.state.y - (at[1] + 0.09)) < 0.6 && (gh.state.x - at[0]) ** 2 + (gh.state.z - at[2]) ** 2 < r * r;
          if (here) gh.at = p;
          else if (gh.at === p) gh.at = null;
        }
      }
      if (L2.owner) {
        let w = 0;
        for (const a of L2.actors) if (!(a.respawn > 0) && Math.abs(a.y - (at[1] + 0.09)) < 0.5 && (a.pos.x - at[0]) ** 2 + (a.pos.z - at[2]) ** 2 < r * r) w = 1;
        const gh = L2.ghost;
        let ghostOn = false;
        if (gh && gh.state.m === 2 && Math.abs(gh.state.y - (at[1] + 0.09)) < 0.6 && (gh.state.x - at[0]) ** 2 + (gh.state.z - at[2]) ** 2 < r * r) {
          ghostOn = true;
          w = 1;
          if (gh.at !== p) gh.at = p; // a recorded loop that ends up here is this spot's ghost
        }
        let arrived = w && !s.w;
        if (ghostOn && gh.state.n !== seam) {
          if (seam >= 0) arrived = true; // each time round the loop the copy lands on it again
          seam = gh.state.n;
        }
        if (!ghostOn) seam = -1;
        s.w = w;
        if (spec.spring) {
          if (arrived) {
            s.t = spec.spring;
            s.n++;
          }
          s.t = w ? Math.max(0, s.t - dt) : 0;
          s.o = w && s.t > 0 ? 1 : 0;
        } else {
          if (arrived) s.n++;
          s.o = w;
        }
      }
      const was = s.k;
      s.k = clamp(s.k + (s.o ? dt * 7 : -dt * 5), 0, 1);
      if ((was < 0.5) !== (s.k < 0.5)) spec.on?.(p, s.k >= 0.5, L2);
      pad.material = s.o ? k.spotOn : k.spot;
      pad.position.y = 0.045 - s.k * 0.03;
      rim.scale.setScalar(r * (1 + (s.o ? 0 : Math.sin(t * 3) * 0.04)));
      spec.look?.(p, s.k, t, dt);
    },
  };
  return p;
}

// ------------------------------------------------------------------ ghost: the blue copy
// state.m: 0 nothing, 1 recording, 2 looping. t is the clock inside the recording or the loop, len the
// loop's length, n how many times it has gone round, x/y/z/yaw/sp/air where the copy stands now, and
// held is 0 only while it has weight (the engine's plates read x, y, z and held from a loose thing).
const STRIDE = 6;
const RATE = 20;
export function ghost(L) {
  const k = looks(L);
  const kid = L.ctx.makeKid('homama');
  // one flat blue for the whole copy; the small parts (eyes, mouth, buttons) are left out: it is an echo of
  // him, and each of them would be a draw call of its own
  kid.root.traverse((o) => {
    if (!o.isMesh) return;
    o.material = k.ghost;
    o.castShadow = false;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    if (o.geometry.boundingSphere.radius < 0.075) o.visible = false;
  });
  kid.root.visible = false;
  L.ctx.scene.add(kid.root); // beside the two characters, not under the level: the rig's geometry is the game's
  const actor = makeActor('ghost', kid, 0, 0);
  const buf = new Float32Array((LOOP * RATE + 2) * STRIDE);
  let count = 0;
  let acc = 0;
  let who = null; // the actor being recorded
  let cap = LOOP;
  let shown = null; // who the recording ring hangs over
  const ring = util.mesh(k.ringGeo, k.ring, { cast: false, receive: false });
  ring.rotation.x = Math.PI / 2;
  ring.visible = false;
  L.live(L.add(ring));
  const zero = { m: 0, t: 0, len: 0, n: 0, x: 0, y: -50, z: 0, yaw: 0, sp: 0, air: 0, held: 9 };
  const sample = (a) => {
    if (count >= LOOP * RATE + 1) return;
    const i = count++ * STRIDE;
    buf[i] = a.pos.x;
    buf[i + 1] = a.y;
    buf[i + 2] = a.pos.z;
    buf[i + 3] = a.yaw;
    buf[i + 4] = a.speed || 0;
    buf[i + 5] = Math.max(0, a.y - a.ground);
  };
  const p = {
    id: 'ghost',
    kind: 'ghost',
    loose: true,
    weight: 1,
    pos: new THREE.Vector3(0, -50, 0),
    state: { ...zero },
    at: null, // the spot it is holding, if any
    reset() {
      Object.assign(p.state, zero);
      p.at = null;
      who = null;
    },
    // First press: start recording this actor
    start(L2, a) {
      Object.assign(p.state, zero, { m: 1 });
      p.at = null;
      who = a;
      shown = a;
      cap = LOOP;
      count = 0;
      acc = 0;
      sample(a);
      L2.ctx.sound?.ui('tick');
    },
    // Second press, or the five seconds running out: the copy starts its loop
    play(L2) {
      if (p.state.m !== 1) return;
      if (who) sample(who);
      p.state.m = 2;
      p.state.len = Math.max(0.6, Math.min(cap, p.state.t));
      p.state.t = 0;
      p.state.n = 0;
      who = null;
      L2.ctx.sound?.ui('coin');
      L2.burst(V.set(buf[0], buf[1] + 0.6, buf[2]), [BLUE, '#ffffff'], 12);
    },
    // Third press: gone
    stop(L2) {
      if (p.state.m === 2) L2.burst(V.set(p.state.x, p.state.y + 0.6, p.state.z), [BLUE, '#ffffff'], 10);
      Object.assign(p.state, zero);
      p.at = null;
      who = null;
      L2.ctx.sound?.ui('pop');
    },
    // The partner on call: a copy standing on a spot, after a short recording
    leave(L2, a, sp) {
      Object.assign(p.state, zero, { m: 1 });
      p.at = sp;
      who = null;
      shown = a;
      cap = LOOP; // he stands there the five seconds the recorder keeps
      count = 0;
      const yaw = a.yaw;
      for (let i = 0; i < 2; i++) {
        const j = count++ * STRIDE;
        buf[j] = sp.pos.x;
        buf[j + 1] = sp.pos.y + 0.09;
        buf[j + 2] = sp.pos.z;
        buf[j + 3] = yaw;
        buf[j + 4] = 0;
        buf[j + 5] = 0;
      }
    },
    update(L2, dt, t) {
      const s = p.state;
      if (L2.owner) {
        if (s.m === 1) {
          s.t += dt;
          if (who) {
            acc += dt;
            while (acc >= 1 / RATE) {
              acc -= 1 / RATE;
              sample(who);
            }
          }
          if (s.t >= cap) {
            p.play(L2);
            if (!who && p.at) s.len = LOOP; // the partner's copy goes round every five seconds too
          }
        } else if (s.m === 2) {
          s.t += dt;
          if (s.t >= s.len) {
            s.t -= s.len;
            s.n++;
          }
          const f = clamp((s.t / s.len) * (count - 1), 0, count - 1);
          const i0 = Math.min(count - 1, Math.floor(f));
          const i1 = Math.min(count - 1, i0 + 1);
          const u = f - i0;
          const a = i0 * STRIDE;
          const b = i1 * STRIDE;
          s.x = buf[a] + (buf[b] - buf[a]) * u;
          s.y = buf[a + 1] + (buf[b + 1] - buf[a + 1]) * u;
          s.z = buf[a + 2] + (buf[b + 2] - buf[a + 2]) * u;
          s.yaw = buf[a + 3];
          s.sp = buf[a + 4];
          s.air = buf[a + 5];
        }
        s.held = s.m === 2 ? 0 : 9;
      }
      // What is shown is worked out from the numbers, so the other device draws the same copy
      const on = s.m === 2;
      kid.root.visible = on;
      if (on) {
        actor.pos.set(s.x, 0, s.z);
        actor.y = s.y;
        actor.ground = s.y - s.air;
        actor.yaw = s.yaw;
        actor.speed = s.sp;
        syncKid(actor, dt, t);
        p.pos.set(s.x, s.y, s.z);
      } else p.pos.set(0, -50, 0);
      // The ring: over his head it shrinks as the five seconds are used up; over the copy it is the loop
      const rec = s.m === 1 && shown;
      ring.visible = !!rec || on;
      if (rec) {
        ring.position.set(shown.pos.x, shown.y + 2.25, shown.pos.z);
        ring.scale.setScalar(0.18 + 0.5 * (1 - s.t / cap));
      } else if (on) {
        ring.position.set(s.x, s.y + 2.2, s.z);
        ring.scale.setScalar(0.18 + 0.4 * (1 - s.t / s.len));
      }
    },
  };
  L.own({
    dispose() {
      kid.root.removeFromParent();
    },
  });
  L.ghost = p;
  return p;
}

TOOLS.steth = steth;
TOOLS.rec = rec;
KINDS.echo = echo;
KINDS.spot = spot;
KINDS.ghost = ghost;
