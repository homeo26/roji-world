// Chapter 5's two tools and the two piece kinds they act on.
//
// Roji's penlight: a `glow` piece is lit for five seconds from the moment the beam last rested on it.
// Glow paint is solid while lit and not there at all otherwise. A glow piece without a shape is a thing
// the beam is rested on (a nail for the moth, Mishmish's eyes).
// Homama's magnet: a `metal` piece is either loose (one press and it flies to where it is wanted, some
// need several presses) or fixed and heavy, an anchor, which pulls him to its perch instead.
//
// Both kinds keep the engine's piece shape ({ id, kind, pos, state, reset, update }); everything that
// changes is a number in `state`, so the host's piece sync carries it.

import * as THREE from 'three';
import * as util from '../../util.js';
import { TOOLS } from '../tools.js';
import { KINDS } from '../pieces.js';

const V = new THREE.Vector3();
const V2 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => k * k * (3 - 2 * k);

// ------------------------------------------------------------------ Roji: the penlight
export const penlight = {
  id: 'penlight',
  name: 'Penlight',
  hint: 'Shine it at glow paint: it is solid for five seconds',
  range: 9,
  kinds: ['glow'],
  build() {
    const g = new THREE.Group();
    const body = util.mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 10), util.mat('#f4f7fa', { rough: 0.4 }));
    const clip = util.mesh(new THREE.BoxGeometry(0.02, 0.16, 0.03), util.mat('#8fd3ea', { rough: 0.4 }));
    clip.position.set(0.04, 0.06, 0);
    const tip = util.mesh(new THREE.SphereGeometry(0.045, 8, 6), util.umat('#fffbe0', { emissive: '#fff2a8', ei: 1.4 }), { cast: false });
    tip.position.y = 0.19;
    g.add(body, clip, tip);
    return g;
  },
  start(L) {
    // the beam: one soft cone, shown while the button is down
    const geo = new THREE.ConeGeometry(0.55, 4.2, 14, 1, true);
    geo.translate(0, -2.1, 0);
    const mat = util.umat('#fff6b8', { emissive: '#fff2a8', ei: 1, transparent: true, opacity: 0.22, side: THREE.DoubleSide });
    mat.depthWrite = false;
    this.beam = util.mesh(geo, mat, { cast: false, receive: false });
    this.beam.visible = false;
    L.add(this.beam);
    L.live(this.beam);
    L.own(mat);
  },
  use(L, actor) {
    let did = false;
    const sx = Math.sin(actor.yaw);
    const cz = Math.cos(actor.yaw);
    for (const p of L.pieces) {
      if (p.kind !== 'glow' || !p.tool) continue;
      const dx = p.pos.x - actor.pos.x;
      const dz = p.pos.z - actor.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > p.useRange || Math.abs(p.pos.y - actor.y) > p.useHigh) continue;
      if (d > 1.4 && (sx * dx + cz * dz) / d < 0.2) continue; // the beam points where she faces
      if (p.light(L, actor)) did = true;
    }
    return did;
  },
  update(L, actor, dt, t, on) {
    const b = this.beam;
    if (!b) return;
    b.visible = !!on;
    if (!on) return;
    actor.kid.handWorld(0, V);
    b.position.copy(V);
    V2.set(-Math.sin(actor.yaw), 0.12, -Math.cos(actor.yaw)).normalize(); // the cone's tip is at the hand
    b.quaternion.setFromUnitVectors(UP, V2);
    b.material.opacity = 0.2 + Math.sin(t * 30) * 0.02;
  },
  dispose() {},
};

// ------------------------------------------------------------------ Homama: the magnet
export const magnet = {
  id: 'magnet',
  name: 'Magnet',
  hint: 'Loose metal flies where it is wanted. Heavy metal pulls you to it',
  range: 9,
  kinds: ['metal'],
  build() {
    const g = new THREE.Group();
    const arc = util.mesh(new THREE.TorusGeometry(0.11, 0.04, 8, 14, Math.PI), util.mat('#e2504a', { rough: 0.5 }));
    arc.position.y = 0.1;
    const tipGeo = new THREE.BoxGeometry(0.085, 0.07, 0.085);
    const steel = util.mat('#dfe5ea', { rough: 0.3, metal: 0.6 });
    const a = util.mesh(tipGeo, steel);
    a.position.set(-0.11, 0.07, 0);
    const b = util.mesh(tipGeo, steel);
    b.position.set(0.11, 0.07, 0);
    arc.rotation.z = 0;
    g.add(arc, a, b);
    g.rotation.z = Math.PI; // the open end points away from the hand
    g.position.y = 0.24;
    const w = new THREE.Group();
    w.add(g);
    return w;
  },
  use(L, actor) {
    let best = null;
    let bestD = Infinity;
    for (const p of L.pieces) {
      if (p.kind !== 'metal' || !p.tool || p.state.c > 0 || p.state.f > 0) continue;
      if (actor.aim && actor.aim.kind === 'metal' && p !== actor.aim) continue; // the partner pulls what it came for
      const d = Math.hypot(p.pos.x - actor.pos.x, p.pos.z - actor.pos.z);
      if (d > p.useRange || Math.abs(p.pos.y - actor.y) > p.useHigh) continue;
      if (p.ready && !p.ready(actor)) continue; // nearer metal that cannot be pulled from here does not steal the pull
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best ? best.pull(L, actor) : false;
  },
  update(L, actor, dt, t, on) {
    if (this.model) this.model.rotation.x = on ? -0.7 : 0;
  },
  dispose() {},
};

// ------------------------------------------------------------------ glow: what the penlight lights
// spec: at (its top is at[1]), shape ('star' | 'disc' | 'slab' | 'heart' | null), size ([w, d] or r), tint
// ('green' | 'chalk' | 'gold'), hold (seconds, 5), keep (stays lit), range, high, solid (false: no collider),
// live(p) -> false while it is not in play, want(p), on(p, lit, L), track(L, dt, p) -> Vector3.
const TINT = { green: ['#c8f7a6', '#9cf070'], chalk: ['#ffe9f2', '#ffc4dc'], gold: ['#ffe9a8', '#ffcf5a'], blue: ['#cfeaff', '#8fd0ff'] };
function glowMats(L, tint) {
  const all = (L.glowMats = L.glowMats || {});
  if (all[tint]) return all[tint];
  const [c, e] = TINT[tint] || TINT.green;
  const m = {
    off: util.umat(c, { transparent: true, opacity: 0.2, emissive: e, ei: 0.25 }),
    on: util.umat(c, { emissive: e, ei: 1.15 }),
    low: util.umat(c, { emissive: e, ei: 0.55 }),
  };
  m.off.depthWrite = false;
  L.own(m.off);
  L.own(m.on);
  L.own(m.low);
  return (all[tint] = m);
}
function glowGeo(shape, size) {
  if (shape === 'star' || shape === 'heart') {
    const s = new THREE.Shape();
    const R = size || 0.8;
    if (shape === 'star') {
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? R * 0.52 : R;
        const a = (i / 10) * Math.PI * 2;
        if (i) s.lineTo(Math.sin(a) * r, Math.cos(a) * r);
        else s.moveTo(Math.sin(a) * r, Math.cos(a) * r);
      }
    } else {
      s.moveTo(0, -R * 0.9);
      s.bezierCurveTo(R * 1.5, R * 0.1, R * 0.7, R * 1.1, 0, R * 0.35);
      s.bezierCurveTo(-R * 0.7, R * 1.1, -R * 1.5, R * 0.1, 0, -R * 0.9);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: false, curveSegments: 6 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -0.22, 0);
    return g;
  }
  if (shape === 'disc') return new THREE.CylinderGeometry(size, size, 0.2, 22).translate(0, -0.1, 0);
  return new THREE.BoxGeometry(size[0], 0.2, size[1]).translate(0, -0.1, 0);
}
export function glow(L, spec = {}) {
  const at = spec.at || [0, 0, 0];
  const pos = new THREE.Vector3(at[0], at[1], at[2]);
  const hold = spec.hold ?? 5;
  const shape = spec.shape === undefined ? 'star' : spec.shape;
  const size = spec.size || (shape === 'slab' ? [1.6, 1.6] : 0.85);
  const mats = glowMats(L, spec.tint || 'green');
  let mesh = null;
  let col = null;
  if (shape) {
    mesh = util.mesh(glowGeo(shape, size), mats.off, { cast: false });
    mesh.position.copy(pos);
    if (spec.turn) mesh.rotation.y = spec.turn;
    L.add(mesh);
    if (spec.solid !== false) {
      // `grip` is how much of the shape you can stand on, when it is smaller than the shape itself
      const hw = spec.grip || (Array.isArray(size) ? size[0] / 2 : size * 0.8);
      const hd = spec.grip || (Array.isArray(size) ? size[1] / 2 : size * 0.8);
      col = L.physics.add(shape === 'disc' ? { type: 'circle', x: at[0], z: at[2], r: spec.grip || size, h: -40, see: true } : { type: 'box', x: at[0], z: at[2], hw, hd, h: -40, see: true });
    }
  }
  const p = {
    id: L.nextId('glow'),
    kind: 'glow',
    name: spec.name || '',
    pos,
    state: { o: 0, t: 0 },
    // out of play (not live yet, or finished) it has no reach, so the button shows no prompt for it
    get useRange() {
      return p.tool ? spec.range || 4.4 : 0.001;
    },
    useHigh: spec.high || 3.6,
    label: spec.label || 'Shine here',
    quick: !!spec.quick,
    mesh,
    col,
    carries: !!spec.carries,
    size: Array.isArray(size) ? [size[0], 0.2, size[1]] : null,
    r: Array.isArray(size) ? null : size,
    dx: 0,
    dy: 0,
    dz: 0,
    get tool() {
      return !spec.live || spec.live(p) ? 'penlight' : null;
    },
    get assist() {
      if (p.state.o && p.state.t > 1.6) return false;
      return spec.want ? !!spec.want(p) : true;
    },
    get lit() {
      return p.state.o >= 1;
    },
    done: () => p.state.o >= 1 && p.state.t > 1.6,
    fades: () => (p.state.o && p.state.t < 1e8 ? p.state.t : Infinity), // seconds this paint stays solid (the partner asks)
    reset() {
      const was = p.state.o;
      p.state.o = 0;
      p.state.t = 0;
      if (was) spec.on?.(p, false, L);
    },
    light(L2, actor) {
      const s = p.state;
      if (spec.can && !spec.can(p, actor)) return false;
      const fresh = !s.o;
      const did = fresh || s.t < hold - 0.4;
      s.o = 1;
      s.t = spec.keep ? 1e9 : hold;
      if (fresh) {
        L2.burst(V.copy(pos).setY(pos.y + 0.3), ['#fff6b8', '#ffffff'], 8);
        spec.on?.(p, true, L2, actor);
      }
      return did;
    },
    update(L2, dt, t) {
      const s = p.state;
      if (L2.owner && s.o && s.t < 1e8) {
        s.t -= dt;
        if (s.t <= 0) {
          s.o = 0;
          s.t = 0;
          spec.on?.(p, false, L2);
        }
      }
      if (spec.track) {
        V2.copy(pos);
        pos.copy(spec.track(L2, dt, p));
        // anybody standing on a lit piece that moves rides with it (the engine reads dx/dz/dy)
        p.dx = pos.x - V2.x;
        p.dy = pos.y - V2.y;
        p.dz = pos.z - V2.z;
        if (mesh) mesh.position.copy(pos);
        if (col) {
          col.x = pos.x;
          col.z = pos.z;
        }
      }
      const inPlay = !spec.live || spec.live(p);
      if (mesh) {
        mesh.visible = inPlay;
        // the glow fades as the five seconds run out and flickers for the last one and a bit
        const flick = s.o && s.t < 1.3 && Math.sin(t * 26) > 0;
        const want = !s.o || flick ? mats.off : s.t < 2.6 ? mats.low : mats.on;
        if (mesh.material !== want) mesh.material = want;
      }
      if (col) col.h = s.o && inPlay ? pos.y : -40;
      spec.look?.(p, s.o, t, dt);
    },
  };
  return p;
}

// ------------------------------------------------------------------ metal: what the magnet acts on
// Loose (default) - spec: at, to (where it flies), n (presses needed, 1), fly (seconds), cool, mesh (moved
// from `at` to `to` by itself), look(p, k, t) (k = presses done plus the flight under way), on(p, L, actor)
// as each one lands, can(p, actor), want(p), live(p), range, high, bot (the engine's bot takes it as done:
// for a piece that only answers in the middle of a puzzle).
// Anchor - spec.anchor: true, perch: [x, y, z] or () => [x, y, z] (where he ends up; the level puts
// something to stand on there), latch (stays done once somebody arrived), on(p, L, actor) on arrival.
const pullGeo = new THREE.TorusGeometry(0.42, 0.05, 6, 20);
export function metal(L, spec = {}) {
  const at = spec.at || [0, 0, 0];
  const pos = new THREE.Vector3(at[0], at[1], at[2]);
  const anchor = !!spec.anchor;
  const need = spec.n || 1;
  const fly = spec.fly || 0.6;
  const perch = () => (typeof spec.perch === 'function' ? spec.perch() : spec.perch || at);
  let seen = 0; // how many of the owner's pulls this device has acted on (see update)
  let quiet = null;
  const flights = [
    { on: false, t: 0, x: 0, y: 0, z: 0 },
    { on: false, t: 0, x: 0, y: 0, z: 0 },
  ];
  let ring = null;
  if (anchor) {
    const all = (L.pullMat = L.pullMat || L.own(util.umat('#ffd0cc', { emissive: '#ff7a70', ei: 0.9, transparent: true, opacity: 0.85 })));
    ring = util.mesh(pullGeo, all, { cast: false, receive: false });
    L.add(ring);
  }
  const p = {
    id: L.nextId('metal'),
    kind: 'metal',
    name: spec.name || '',
    pos,
    state: { o: 0, n: 0, f: 0, c: 0 },
    get useRange() {
      return p.tool ? spec.range || 3.6 : 0.001;
    },
    useHigh: spec.high || (anchor ? 6 : 3.4),
    label: spec.label || (anchor ? 'Pull yourself up' : 'Pull it'),
    quick: !!spec.quick,
    anchor,
    need,
    get tool() {
      if (spec.live && !spec.live(p)) return null;
      if (!anchor && p.state.n >= need) return null;
      if (anchor && spec.latch && p.state.o) return null;
      return 'magnet';
    },
    get assist() {
      if (p.state.c > 0 || p.state.f > 0) return false;
      return spec.want ? !!spec.want(p) : !anchor;
    },
    ready: (actor) => !spec.can || !!spec.can(p, actor),
    done: () => (anchor ? p.state.o >= 1 : p.state.n >= need),
    reset() {
      Object.assign(p.state, { o: 0, n: 0, f: 0, c: 0 });
      for (const f of flights) f.on = false;
      seen = 0;
      spec.reset?.(p, L);
    },
    pull(L2, actor) {
      const s = p.state;
      if (s.c > 0 || s.f > 0) return false;
      if (spec.can && !spec.can(p, actor)) return false;
      if (anchor) {
        const f = flights[Math.max(0, L2.actors.indexOf(actor))];
        f.on = true;
        f.t = 0;
        f.x = actor.pos.x;
        f.y = actor.y;
        f.z = actor.pos.z;
      } else {
        if (s.n >= need) return false;
        s.f = 0.001;
      }
      s.c = spec.cool ?? 0.6;
      L2.ctx.sound?.ui('coin');
      spec.start?.(p, L2, actor);
      return true;
    },
    update(L2, dt, t) {
      const s = p.state;
      if (L2.owner && s.c > 0) s.c = Math.max(0, s.c - dt);
      if (spec.track) pos.copy(spec.track(L2, dt, p));
      if (anchor) {
        const at2 = perch();
        let there = false;
        for (let i = 0; i < 2; i++) {
          const f = flights[i];
          const a = L2.actors[i];
          if (!a) continue;
          if (f.on) {
            f.t = Math.min(1, f.t + dt / 0.55);
            const k = ease(f.t);
            a.pos.x = f.x + (at2[0] - f.x) * k;
            a.pos.z = f.z + (at2[2] - f.z) * k;
            a.y = f.y + (at2[1] - f.y) * k + Math.sin(k * Math.PI) * 0.7;
            a.vy = 0;
            a.vel.set(0, 0, 0);
            a.jumps = 1;
            if (f.t >= 1) {
              f.on = false;
              a.y = a.ground = at2[1];
              L2.burst(V.set(at2[0], at2[1] + 0.5, at2[2]), ['#ffd0cc', '#ffffff'], 10);
              if (spec.latch) s.o = 1;
              spec.on?.(p, L2, a);
            }
          }
          if (!(a.respawn > 0) && Math.hypot(a.pos.x - at2[0], a.pos.z - at2[2]) < 1 && Math.abs(a.y - at2[1]) < 0.7) there = true;
        }
        if (!spec.latch && L2.owner) s.o = there ? 1 : 0;
        ring.visible = !!p.tool;
        if (ring.visible) {
          ring.position.copy(pos);
          ring.rotation.y = t * 1.4;
          ring.scale.setScalar(1 + Math.sin(t * 4) * 0.12);
        }
        spec.look?.(p, s.o, t, dt);
        return;
      }
      if (s.f > 0 && L2.owner) {
        s.f += dt / fly;
        if (s.f >= 1) {
          s.f = 0;
          s.n++;
          s.o = s.n >= need ? 1 : (s.n / need) * 0.9;
          L2.ctx.sound?.ui('good');
          spec.on?.(p, L2);
        }
      }
      // The other device: the owner's count has arrived. Do here what `on` does (a clip, a lid or a cap
      // turns into a step that is solid), or the step exists on the owner's device only.
      if (!L2.owner) {
        // (its line was said by the owner and has already come over: not a second time here)
        quiet ||= Object.assign(Object.create(L2), { say() {} });
        while (seen < s.n) {
          seen++;
          spec.on?.(p, quiet);
        }
        if (s.n < seen) {
          seen = s.n;
          if (s.n === 0) spec.reset?.(p, L2);
        }
      } else seen = s.n;
      const k = s.n + (s.f > 0 ? ease(clamp(s.f, 0, 1)) : 0);
      if (spec.mesh && spec.to) {
        const q = clamp(k / need, 0, 1);
        spec.mesh.position.set(at[0] + (spec.to[0] - at[0]) * q, at[1] + (spec.to[1] - at[1]) * q + (s.f > 0 ? Math.sin(s.f * Math.PI) * (spec.arc ?? 0.6) : 0), at[2] + (spec.to[2] - at[2]) * q);
        if (!spec.track) pos.set(spec.mesh.position.x, at[1], spec.mesh.position.z);
      }
      spec.look?.(p, k, t, dt);
    },
  };
  if (spec.bot) p.botDone = () => true;
  return p;
}

// The one registration this chapter needs: its tools and its piece kinds join the engine's tables when
// the chapter module is loaded, so no shared file has to list them.
TOOLS.penlight = penlight;
TOOLS.magnet = magnet;
KINDS.glow = glow;
KINDS.metal = metal;
