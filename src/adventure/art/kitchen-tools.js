// Chapter 2's two tools and the two piece kinds they act on.
//
// Roji's cold spray makes things stay: a `frost` piece is frozen for a while (12 seconds unless the level
// says otherwise), crackles for its last three, and cannot be frozen again for two seconds after it thaws.
// Homama's appliance remote makes things happen: a `machine` piece has a white signal ring on the floor
// and an arc that lights when he stands in it; one press runs that machine for one cycle.
//
// Both kinds keep the engine's piece shape ({ id, kind, pos, state, reset, update }) and both report
// `state.o` as 1 while they are frozen or running, which is what the engine's bot reads.

import * as THREE from 'three';
import * as util from '../../util.js';
import { TOOLS } from '../tools.js';
import { KINDS } from '../pieces.js';

const V = new THREE.Vector3();
const V2 = new THREE.Vector3();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// The nearest piece of the tool's kinds this actor can reach. A piece may widen or narrow the reach with
// its own useRange, and may refuse with can().
function target(L, actor, tool, cone = 0.2) {
  let best = null;
  let bestD = Infinity;
  for (const p of L.pieces) {
    if (!tool.kinds.includes(p.kind) || !p.tool) continue;
    if (p.state.o || p.state.c > 0) continue; // already frozen or running: aim past it
    const dx = p.pos.x - actor.pos.x;
    const dz = p.pos.z - actor.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > (p.useRange || tool.range) || Math.abs(p.pos.y - actor.y) > (p.useHigh || 3.5)) continue;
    if (cone > -1 && d > 0.9) {
      const ahead = (Math.sin(actor.yaw) * dx + Math.cos(actor.yaw) * dz) / d;
      if (ahead < cone) continue;
    }
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// A pool of soft dots for the mist, reused, so spraying allocates nothing per frame
function mistPool(color, n, size) {
  const g = new THREE.Group();
  const mat = util.umat(color, { transparent: true, opacity: 0.7 });
  const geo = new THREE.SphereGeometry(size, 6, 5);
  const list = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.visible = false;
    m.castShadow = m.receiveShadow = false;
    g.add(m);
    list.push({ m, life: 0, vx: 0, vy: 0, vz: 0 });
  }
  let next = 0;
  return {
    group: g,
    emit(from, dir, speed, spread) {
      const p = list[next];
      next = (next + 1) % n;
      p.life = 0.5;
      p.m.position.copy(from);
      p.vx = dir.x * speed + (Math.random() - 0.5) * spread;
      p.vy = dir.y * speed + (Math.random() - 0.5) * spread;
      p.vz = dir.z * speed + (Math.random() - 0.5) * spread;
    },
    update(dt) {
      for (const p of list) {
        if (p.life <= 0) {
          if (p.m.visible) p.m.visible = false;
          continue;
        }
        p.life -= dt;
        p.m.position.x += p.vx * dt;
        p.m.position.y += p.vy * dt;
        p.m.position.z += p.vz * dt;
        p.m.visible = true;
        p.m.scale.setScalar(0.6 + (0.5 - p.life) * 3.2);
      }
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

// ------------------------------------------------------------------ Roji: the cold spray
export const spray = {
  id: 'spray',
  name: 'Cold spray',
  hint: 'Spray it and it holds still for a while',
  range: 2.8,
  kinds: ['frost'],
  build() {
    const g = new THREE.Group();
    const can = util.mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.3, 12), util.mat('#8fd3ea', { rough: 0.4 }));
    const band = util.mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.09, 12), util.mat('#ffffff', { rough: 0.5 }));
    band.position.y = 0.02;
    const cap = util.mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.07, 10), util.mat('#f4f7fa', { rough: 0.5 }));
    cap.position.y = 0.185;
    const nozzle = util.mesh(new THREE.BoxGeometry(0.05, 0.035, 0.035), util.mat('#ef6b5e', { rough: 0.6 }));
    nozzle.position.set(0.05, 0.215, 0);
    g.add(can, band, cap, nozzle);
    return g;
  },
  start(L) {
    this.fx = mistPool('#e9f8ff', 20, 0.07);
    L.add(this.fx.group);
  },
  use(L, actor) {
    const p = target(L, actor, spray);
    return p ? p.freeze(L, actor) : false;
  },
  update(L, actor, dt, t, on) {
    this.fx?.update(dt);
    if (!on) return;
    actor.kid.handWorld(0, V);
    V.y += 0.16;
    V2.set(Math.sin(actor.yaw), 0.05, Math.cos(actor.yaw)).normalize();
    this.fx?.emit(V, V2, 5.5, 1.4);
  },
  dispose() {
    this.fx?.dispose();
  },
};

// ------------------------------------------------------------------ Homama: the appliance remote
export const remote = {
  id: 'remote',
  name: 'Appliance remote',
  hint: 'Stand in a white ring and press: that machine runs once',
  range: 1.5,
  kinds: ['machine'],
  build() {
    const g = new THREE.Group();
    const body = util.mesh(new THREE.BoxGeometry(0.13, 0.3, 0.05), util.mat('#f4efe6', { rough: 0.6 }));
    const key = util.mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 12), util.mat('#ef6b5e', { rough: 0.5 }));
    key.rotation.x = Math.PI / 2;
    key.position.set(0, 0.06, 0.03);
    const eye = util.mesh(new THREE.SphereGeometry(0.022, 8, 6), util.umat('#ffffff', { emissive: '#bfe9ff', ei: 0.9 }), { cast: false });
    eye.position.set(0, 0.155, 0);
    g.add(body, key, eye);
    this.eye = eye;
    return g;
  },
  use(L, actor) {
    const p = target(L, actor, remote, -2); // nearest ring wins, whichever way he faces
    return p ? p.pulse(L, actor) : false;
  },
  update(L, actor, dt, t, on) {
    if (this.model) this.model.rotation.x = on ? -0.5 : 0;
  },
  dispose() {},
};

// ------------------------------------------------------------------ frost: what the cold spray acts on
// spec: at, hold (seconds frozen), cool (seconds before it can be frozen again), keep (stays frozen until
// reset), range, look(piece, k, crackle, t) to show it, on(piece, frozen) when it changes,
// track(L, dt) -> Vector3 for a thing that moves, live() -> false while it is not in play.
const timerGeo = new THREE.TorusGeometry(0.5, 0.06, 6, 24);
const timerMat = util.umat('#e9f8ff', { emissive: '#bfe9ff', ei: 0.9 });
export function frost(L, spec = {}) {
  const at = spec.at || [0, 0, 0];
  const pos = new THREE.Vector3(at[0], at[1], at[2]);
  const hold = spec.hold ?? 12;
  // how long the frost has left, as a ring that shrinks over the thing and blinks for its last three seconds
  const timer = util.mesh(timerGeo, timerMat, { cast: false, receive: false });
  timer.rotation.x = Math.PI / 2;
  timer.visible = false;
  L.add(timer);
  let total = 12;
  const p = {
    id: L.nextId('frost'),
    kind: 'frost',
    name: spec.name || '',
    pos,
    state: { o: 0, t: 0, c: 0, k: 0 },
    useRange: spec.range || 2.8,
    useHigh: spec.high || 3.5,
    label: spec.label || 'Spray it',
    quick: !!spec.quick, // a moment that will not wait for the partner to walk over
    hold,
    get tool() {
      return !spec.live || spec.live(p) ? 'spray' : null;
    },
    get assist() {
      if (p.state.o || p.state.c > 0) return false;
      return spec.want ? !!spec.want(p) : true;
    },
    get frozen() {
      return p.state.o >= 1;
    },
    reset() {
      const was = p.state.o;
      Object.assign(p.state, { o: 0, t: 0, c: 0, k: 0 });
      if (was) spec.on?.(p, false, L);
    },
    freeze(L2, actor) {
      if (p.state.o || p.state.c > 0) return false;
      if (spec.can && !spec.can(p, actor)) return false;
      p.state.o = 1;
      p.state.t = spec.keep ? 1e9 : typeof hold === 'function' ? hold(p) : hold;
      total = p.state.t;
      L2.burst(V.copy(pos).setY(pos.y + 0.4), ['#e9f8ff', '#ffffff', '#bfe9ff'], 14);
      L2.ctx.sound?.ui('good');
      spec.on?.(p, true, L2);
      return true;
    },
    thaw(L2) {
      if (!p.state.o) return;
      p.state.o = 0;
      p.state.t = 0;
      p.state.c = spec.cool ?? 2;
      spec.on?.(p, false, L2);
    },
    update(L2, dt, t) {
      const s = p.state;
      if (L2.owner) {
        if (s.o && s.t < 1e8) {
          s.t -= dt;
          if (s.t <= 0) p.thaw(L2);
        }
        if (s.c > 0) s.c = Math.max(0, s.c - dt);
      }
      if (spec.track) pos.copy(spec.track(L2, dt, p));
      s.k = clamp(s.k + (s.o ? dt * 5 : -dt * 3), 0, 1);
      // the last three seconds crackle: the look gets a flicker to show the frost going
      const crackle = s.o && s.t < 3 ? 0.5 + 0.5 * Math.sin(t * 22) : 0;
      timer.visible = !!s.o && s.t < 1e8 && (s.t >= 3 || crackle > 0.3);
      if (timer.visible) {
        timer.position.set(pos.x, pos.y + (spec.ringY ?? 1.7), pos.z);
        timer.scale.setScalar(0.5 + 1.3 * Math.min(1, s.t / Math.min(total, 12)));
      }
      spec.look?.(p, s.k, crackle, t, dt);
    },
  };
  return p;
}

// ------------------------------------------------------------------ machine: what the remote runs
// spec: at (the ring), r, cycle (seconds it runs), cool (seconds before the next press), to (where the
// machine is, for the arc), run(L, piece) when a cycle starts, end(L, piece) when it stops,
// track(L, dt) -> Vector3 for a ring that rides on something.
const ringGeo = new THREE.TorusGeometry(1, 0.07, 6, 28);
const arcGeo = new THREE.CylinderGeometry(0.035, 0.035, 1, 5, 1, true);
export function machine(L, spec = {}) {
  const at = spec.at || [0, 0, 0];
  const r = spec.r || 1.05;
  const pos = new THREE.Vector3(at[0], at[1], at[2]);
  const mat = util.umat('#ffffff', { emissive: '#ffffff', ei: 0.35, transparent: true, opacity: 0.85 });
  (L.textures = L.textures || []).push(mat); // the level disposes these when it ends
  const ring = util.mesh(ringGeo, mat, { cast: false, receive: false });
  ring.rotation.x = Math.PI / 2;
  ring.scale.setScalar(r);
  const arc = util.mesh(arcGeo, mat, { cast: false, receive: false });
  arc.visible = false;
  L.add(ring);
  L.add(arc);
  const to = spec.to || [at[0], at[1] + 4, at[2] - 3];
  const p = {
    id: L.nextId('machine'),
    kind: 'machine',
    name: spec.name || 'Machine',
    pos,
    state: { o: 0, t: 0, c: 0, n: 0 },
    useRange: r + 0.25,
    useHigh: 1.6,
    tool: 'remote',
    label: spec.label || 'Press here',
    ring,
    arc,
    to,
    get assist() {
      if (p.state.o || p.state.c > 0) return false;
      return spec.want ? !!spec.want(p) : true;
    },
    get running() {
      return p.state.o >= 1;
    },
    // 0..1 through the cycle while it runs, 0 otherwise
    phase: () => (p.state.o ? 1 - p.state.t / (spec.cycle || 3) : 0),
    reset() {
      Object.assign(p.state, { o: 0, t: 0, c: 0, n: 0 });
    },
    pulse(L2, actor) {
      if (p.state.o || p.state.c > 0) return false;
      if (spec.can && !spec.can(p, actor)) return false;
      p.state.o = 1;
      p.state.t = spec.cycle || 3;
      p.state.n++;
      L2.ctx.sound?.ui('coin');
      spec.run?.(L2, p, actor);
      return true;
    },
    update(L2, dt, t) {
      const s = p.state;
      if (L2.owner && s.o) {
        s.t -= dt;
        if (s.t <= 0) {
          s.o = 0;
          s.c = spec.cool ?? 0.6;
          spec.end?.(L2, p);
        }
      } else if (L2.owner && s.c > 0) s.c = Math.max(0, s.c - dt);
      if (spec.track) pos.copy(spec.track(L2, dt, p));
      ring.position.set(pos.x, pos.y + 0.06, pos.z);
      // The arc lights when he stands in the ring: a thin beam from the ring toward the machine
      let inRing = false;
      for (const a of L2.actors) if (a.tool?.id === 'remote' && Math.abs(a.y - pos.y) < 1.2 && Math.hypot(a.pos.x - pos.x, a.pos.z - pos.z) < r + 0.25) inRing = true;
      const lit = inRing || s.o;
      mat.emissiveIntensity = s.o ? 1.4 : inRing ? 0.9 + Math.sin(t * 6) * 0.2 : 0.3;
      ring.scale.setScalar(r * (s.o ? 1.08 + Math.sin(t * 18) * 0.03 : 1));
      arc.visible = !!lit && !spec.noArc;
      if (arc.visible) {
        V.set(to[0] - pos.x, to[1] - pos.y, to[2] - pos.z);
        const len = Math.min(V.length(), 7);
        V.normalize();
        arc.position.set(pos.x + V.x * len * 0.5, pos.y + 0.1 + V.y * len * 0.5, pos.z + V.z * len * 0.5);
        arc.scale.set(1, len, 1);
        arc.quaternion.setFromUnitVectors(V2.set(0, 1, 0), V);
      }
    },
    dispose() {
      mat.dispose();
    },
  };
  return p;
}

// The one registration this chapter needs: its tools and its piece kinds join the engine's tables when
// the chapter module is loaded, so no shared file has to list them.
TOOLS.spray = spray;
TOOLS.remote = remote;
KINDS.frost = frost;
KINDS.machine = machine;
