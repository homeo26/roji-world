// The shared pieces every Side by Side chapter is built from: pressure plates, levers, doors, moving and
// falling platforms, things to carry, throw and push, a seesaw, bounce pads, hazards, and the three
// garden pieces the two tools act on (sprouts, pinwheels, dandelion puffs).
//
// Every piece has the same shape, so the level format, the solo follower and the online sync can treat
// them all alike:
//   { id, kind, pos, state, reset(), update(L, dt, t), net()?, set(state)?, hit?(actor) }
// `state` holds plain numbers and booleans only: the host sends it as it is and the other device feeds it
// back through `set`, so nothing in a piece may depend on a frame that only one device ran.
//
// A piece never reads the input. It is driven by its `on` test (a function the level gives it) or by a
// tool, so a puzzle reads the same whether a second player or the follower solved it.

import * as THREE from 'three';
import * as util from '../util.js';
import { fuse } from './merge.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
const V = new THREE.Vector3(); // scratch, so nothing is allocated per frame

// Is somebody standing on this platform? (a ride with `needsRider` only moves when this says yes)
export function ridden(L, col, r = 1.5) {
  for (const a of L.bodies || L.actors) if (!(a.respawn > 0) && Math.abs(a.y - col.h) < 0.45 && Math.hypot(a.pos.x - col.x, a.pos.z - col.z) < r) return true;
  return false;
}

// Wood, leaf and metal looks shared by the pieces, made once per level (materials are cheap to share and
// sharing them keeps the draw calls down).
export function palette() {
  return {
    wood: util.mat('#b3844f', { rough: 0.9 }),
    darkWood: util.mat('#8a6239', { rough: 0.92 }),
    leaf: util.mat('#79c35e', { rough: 0.85 }),
    leafDeep: util.mat('#4f9a46', { rough: 0.88 }),
    stone: util.mat('#b9b2a6', { rough: 0.95 }),
    metal: util.mat('#9fb0bd', { rough: 0.45, metal: 0.5 }),
    hot: util.umat('#ef6b5e', { emissive: '#d13c2f', ei: 0.35 }),
    glow: util.umat('#ffd98a', { emissive: '#ffbe4d', ei: 0.7 }),
    petal: util.mat('#f58fb4', { rough: 0.8 }),
    pot: util.mat('#c9754f', { rough: 0.9 }),
  };
}

// ------------------------------------------------------------------ pressure plate
// Down while an actor, a carried thing or a pushed box rests on it. Weight lets a level ask for something
// heavier than a kid (a crate on the plate, so one of the two is free to walk on).
export function plate(L, { at = [0, 0, 0], r = 0.7, needs = 1, color = '#d8c9a8', label = null } = {}) {
  const g = new THREE.Group();
  g.position.set(at[0], at[1], at[2]);
  const ring = util.mesh(new THREE.CylinderGeometry(r, r * 1.06, 0.1, 20), util.mat(color, { rough: 0.9 }));
  ring.position.y = 0.05;
  const lamp = util.mesh(new THREE.TorusGeometry(r * 0.78, 0.045, 6, 22), L.pal.glow, { cast: false });
  lamp.rotation.x = Math.PI / 2;
  lamp.position.y = 0.11;
  g.add(ring, lamp);
  L.add(g);
  const col = L.physics.add({ type: 'circle', x: at[0], z: at[2], r, h: at[1] + 0.1 });
  const p = {
    id: L.nextId('plate'),
    kind: 'plate',
    pos: g.position,
    state: { down: 0 },
    label,
    r,
    needs,
    mesh: g,
    reset() {
      p.state.down = 0;
    },
    // What is resting on it: actors whose feet are on the pad, plus any loose thing sitting there
    weight(L2) {
      let w = 0;
      for (const a of L2.bodies || L2.actors) if (Math.abs(a.y - (at[1] + 0.1)) < 0.35 && (a.pos.x - at[0]) ** 2 + (a.pos.z - at[2]) ** 2 < r * r) w += a.w || 1;
      for (const o of L2.loose) if (!o.state.held && Math.abs(o.state.y - (at[1] + 0.1)) < 0.4 && (o.state.x - at[0]) ** 2 + (o.state.z - at[2]) ** 2 < r * r) w += o.weight || 1;
      return w;
    },
    update(L2, dt) {
      if (L2.owner) p.state.down = p.weight(L2) >= needs ? 1 : 0;
      const sink = p.state.down ? -0.055 : 0;
      ring.position.y = damp(ring.position.y - 0.05, sink, 16, dt) + 0.05;
      lamp.position.y = ring.position.y + 0.06;
      lamp.material = p.state.down ? L2.pal.glow : L2.pal.metal;
      col.h = at[1] + 0.1 + sink;
    },
  };
  return p;
}

// ------------------------------------------------------------------ lever
// `hold: true` is the lever one of the two has to stay on: it is on only while somebody is beside it with
// the action button down, which is exactly the job the follower takes when you call them.
export function lever(L, { at = [0, 0, 0], hold = false, color = '#c8d3db', label = 'Lever' } = {}) {
  const g = new THREE.Group();
  g.position.set(at[0], at[1], at[2]);
  const base = util.mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.22, 14), util.mat(color, { rough: 0.8 }));
  base.position.y = 0.11;
  const arm = util.mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.7, 10), L.pal.metal);
  arm.position.y = 0.35;
  const knob = util.mesh(new THREE.SphereGeometry(0.12, 12, 10), util.mat('#ef6b5e', { rough: 0.6 }));
  knob.position.y = 0.7;
  const pivot = new THREE.Group();
  pivot.position.y = 0.2;
  pivot.add(arm, knob);
  arm.position.y = 0.15;
  knob.position.y = 0.5;
  g.add(base, pivot);
  L.add(g);
  L.physics.add({ type: 'circle', x: at[0], z: at[2], r: 0.3, h: at[1] + 0.22 });
  const p = {
    id: L.nextId('lever'),
    kind: 'lever',
    pos: g.position,
    state: { on: 0 },
    label,
    hold,
    r: 1.15,
    useRange: 1.15,
    mesh: g,
    reset() {
      p.state.on = 0;
    },
    // The action button next to it, from either character. A holding lever reads the held button instead.
    act(actor, L2) {
      if (!L2.owner) return L2.net?.ask('lever', p.id);
      p.state.on = p.state.on ? 0 : 1;
      L2.ctx.sound?.ui('tick');
      return true;
    },
    update(L2, dt) {
      if (hold && L2.owner) {
        let held = 0;
        for (const a of L2.bodies || L2.actors) if (a.holding && (a.pos.x - at[0]) ** 2 + (a.pos.z - at[2]) ** 2 < p.r * p.r) held = 1;
        p.state.on = held;
      }
      pivot.rotation.x = damp(pivot.rotation.x, p.state.on ? -0.95 : 0.55, 13, dt);
      knob.material.color.set(p.state.on ? '#8fd694' : '#ef6b5e');
    },
  };
  return p;
}

// ------------------------------------------------------------------ door / gate
// `on(L)` says whether it should be open. It slides up out of the way, and its collider goes with it.
export function door(L, { at = [0, 0, 0], size = [2.2, 1.8, 0.3], on = () => false, color = '#8a6239', latch = false } = {}) {
  const g = new THREE.Group();
  g.position.set(at[0], at[1], at[2]);
  const slab = util.mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), util.mat(color, { rough: 0.9 }));
  slab.position.y = size[1] / 2;
  const bars = util.mesh(new THREE.BoxGeometry(size[0] * 0.9, 0.09, size[2] * 1.3), L.pal.metal);
  bars.position.y = size[1] * 0.65;
  g.add(slab, bars);
  L.add(g);
  const col = L.physics.add({ type: 'box', x: at[0], z: at[2], hw: size[0] / 2, hd: size[2] / 2, top: at[1] + size[1] });
  const p = {
    id: L.nextId('door'),
    kind: 'door',
    pos: g.position,
    // `latch: true`: once what opens it has been on, it stays open. The latch is `state.l`, so both devices
    // and a partner who arrives later all know (a `let` in the level would live on one device only).
    state: latch ? { k: 0, l: 0 } : { k: 0 },
    mesh: g,
    on,
    reset() {
      p.state.k = 0;
      if (latch) p.state.l = 0;
    },
    update(L2, dt) {
      if (L2.owner) {
        const want = on(L2) || (latch && !!p.state.l);
        if (latch && want) p.state.l = 1;
        p.state.k = clamp(p.state.k + (want ? 2.2 : -2.2) * dt, 0, 1);
      }
      g.position.y = at[1] + p.state.k * (size[1] + 0.1);
      // Out of the way once it is most of the way up: the pass through has to be clear before it looks open
      if (p.state.k > 0.8 && col.hw) {
        col.hw = 0;
        col.hd = 0;
        L2.physics.dirty = true;
      } else if (p.state.k <= 0.8 && !col.hw) {
        col.hw = size[0] / 2;
        col.hd = size[2] / 2;
        L2.physics.dirty = true;
      }
    },
  };
  return p;
}

// ------------------------------------------------------------------ moving platform
// Rides between waypoints. `drive(L)` returning 0..1 makes it a platform something else powers (a
// pinwheel the fan spins); without it the platform keeps going by itself, back and forth.
export function mover(L, { path = [[0, 1, 0], [4, 1, 0]], size = [1.6, 0.3, 1.6], speed = 1.1, drive = null, color = '#b3844f', loop = false, needsRider = false } = {}) {
  const mesh = util.mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), util.mat(color, { rough: 0.88 }));
  const trim = util.mesh(new THREE.BoxGeometry(size[0] * 1.04, 0.07, size[2] * 1.04), L.pal.leafDeep, { cast: false });
  trim.position.y = size[1] / 2;
  mesh.add(trim);
  L.add(mesh);
  const col = L.physics.add({ type: 'box', x: path[0][0], z: path[0][2], hw: size[0] / 2, hd: size[2] / 2, h: path[0][1] + size[1] / 2, platform: true });
  const legs = path.length - 1;
  const p = {
    id: L.nextId('mover'),
    kind: 'mover',
    pos: mesh.position,
    state: { p: 0, dir: 1 },
    smooth: { p: 0.3 }, // online, the other device glides to the owner's number instead of stepping
    col,
    mesh,
    size,
    carries: true,
    reset() {
      p.state.p = 0;
      p.state.dir = 1;
    },
    at(k) {
      const u = clamp(k, 0, 1) * legs;
      const i = Math.min(legs - 1, Math.floor(u));
      const f = u - i;
      const a = path[i];
      const b = path[i + 1];
      V.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
      return V;
    },
    // Somebody is standing on it
    ridden: (L2) => ridden(L2, col, Math.max(size[0], size[2]) / 2 + 0.35),
    update(L2, dt) {
      if (L2.owner && !(needsRider && !drive && !p.ridden(L2))) {
        // A ride that needs its rider does not leave without one, whoever is working it
        const k = drive ? (needsRider && !p.ridden(L2) ? 0 : drive(L2)) : 1;
        if (drive) p.state.p = clamp(p.state.p + (k > 0.05 ? k * speed : -speed * 0.35) * dt, 0, 1);
        else p.state.p += speed * dt * p.state.dir * 0.25;
        if (!drive && loop) {
          if (p.state.p >= 1) {
            p.state.p = loop ? 0 : 1;
            if (!loop) p.state.dir = -1;
          }
          if (p.state.p <= 0 && p.state.dir < 0) {
            p.state.p = 0;
            p.state.dir = 1;
          }
        }
      }
      const v = p.at(p.state.p);
      p.dx = v.x - mesh.position.x;
      p.dz = v.z - mesh.position.z;
      p.dy = v.y - mesh.position.y;
      mesh.position.copy(v);
      col.x = v.x;
      col.z = v.z;
      col.h = v.y + size[1] / 2;
      L2.physics.dirty = true;
    },
  };
  return p;
}

// ------------------------------------------------------------------ falling platform
// Holds for `hold` seconds once somebody steps on, drops, and comes back. Nobody dies: the fall only
// costs the player the crossing, and anybody who rode it down lands in the hazard below or on the ground.
export function faller(L, { at = [0, 1.2, 0], size = [1.3, 0.25, 1.3], hold = 0.9, back = 2.6, color = '#c0a271' } = {}) {
  const mesh = util.mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), util.mat(color, { rough: 0.9 }));
  mesh.position.set(at[0], at[1], at[2]);
  L.add(mesh);
  const col = L.physics.add({ type: 'box', x: at[0], z: at[2], hw: size[0] / 2, hd: size[2] / 2, h: at[1] + size[1] / 2, platform: true });
  const p = {
    id: L.nextId('faller'),
    kind: 'faller',
    pos: mesh.position,
    state: { t: 0, f: 0 },
    col,
    mesh,
    size,
    carries: true,
    reset() {
      p.state.t = 0;
      p.state.f = 0;
    },
    update(L2, dt) {
      if (L2.owner) {
        let on = false;
        for (const a of L2.bodies || L2.actors) if (Math.abs(a.y - col.h) < 0.3 && Math.abs(a.pos.x - at[0]) < size[0] / 2 + 0.3 && Math.abs(a.pos.z - at[2]) < size[2] / 2 + 0.3) on = true;
        if (p.state.f) {
          p.state.t += dt;
          if (p.state.t > back) {
            p.state.f = 0;
            p.state.t = 0;
          }
        } else if (on) {
          p.state.t += dt;
          if (p.state.t > hold) {
            p.state.f = 1;
            p.state.t = 0;
          }
        } else p.state.t = Math.max(0, p.state.t - dt * 0.7);
      }
      const shake = p.state.f ? 0 : Math.min(1, p.state.t / hold) ** 3 * 0.05;
      const drop = p.state.f ? Math.min(7, p.state.t * p.state.t * 11) : 0;
      mesh.position.set(at[0] + Math.sin(p.state.t * 60) * shake, at[1] - drop, at[2]);
      mesh.visible = drop < 6.5;
      const gone = p.state.f;
      col.h = gone ? -40 : at[1] + size[1] / 2;
      p.dx = 0;
      p.dz = 0;
    },
  };
  return p;
}

// ------------------------------------------------------------------ carryable
// An acorn, a pebble, a seed: picked up with the action button, carried in the hands, thrown forward.
// Its position is the piece's state, so the other device sees it fly and land in the same place.
export function carryable(L, { at = [0, 0.3, 0], r = 0.26, color = '#9d6b3f', weight = 1, kind = 'acorn' } = {}) {
  const g = new THREE.Group();
  let mesh;
  if (kind === 'acorn') {
    mesh = util.mesh(new THREE.SphereGeometry(r, 14, 12), util.mat(color, { rough: 0.8 }));
    mesh.scale.y = 1.25;
    const cap = util.mesh(new THREE.SphereGeometry(r * 1.02, 14, 8, 0, Math.PI * 2, 0, 1.1), util.mat('#6f4a2b', { rough: 0.9 }));
    cap.position.y = r * 0.5;
    g.add(mesh, cap);
  } else {
    mesh = util.mesh(new THREE.BoxGeometry(r * 1.8, r * 1.8, r * 1.8), util.mat(color, { rough: 0.9 }));
    g.add(mesh);
  }
  g.position.set(at[0], at[1], at[2]);
  L.add(g);
  const col = L.physics.add({ type: 'circle', x: at[0], z: at[2], r: r * 0.9, h: at[1] + r });
  const p = {
    id: L.nextId('carry'),
    kind: 'carryable',
    pos: g.position,
    state: { x: at[0], y: at[1], z: at[2], vx: 0, vy: 0, vz: 0, held: 0 }, // held: 0 none, 1 roji, 2 homama
    loose: true,
    weight,
    r,
    useRange: 1.1,
    mesh: g,
    label: 'Pick up',
    reset() {
      Object.assign(p.state, { x: at[0], y: at[1], z: at[2], vx: 0, vy: 0, vz: 0, held: 0 });
    },
    holder(L2) {
      return p.state.held ? L2.actors[p.state.held - 1] : null;
    },
    // Action beside it picks it up; action again throws it the way the carrier faces.
    act(actor, L2) {
      const n = L2.actors.indexOf(actor) + 1;
      if (!L2.owner) return L2.net?.ask('carry', p.id, n);
      if (p.state.held === n) {
        p.state.held = 0;
        const s = 5.4;
        p.state.vx = Math.sin(actor.yaw) * s;
        p.state.vz = Math.cos(actor.yaw) * s;
        p.state.vy = 3.4;
        L2.ctx.sound?.ui('pop');
      } else if (!p.state.held) {
        p.state.held = n;
        L2.ctx.sound?.ui('tick');
      }
      return true;
    },
    update(L2, dt) {
      const s = p.state;
      const holder = p.holder(L2);
      if (holder) {
        // In the hands: sit a little in front of the chest, so the big mitten hands read as holding it
        s.x = holder.pos.x + Math.sin(holder.yaw) * 0.34;
        s.z = holder.pos.z + Math.cos(holder.yaw) * 0.34;
        s.y = holder.y + 0.62;
        s.vx = s.vy = s.vz = 0;
      } else if (L2.owner) {
        s.vy -= 20 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        col.h = -40; // not its own floor: with its collider in the way it climbed for ever
        const floor = L2.physics.support(s.x, s.z, r * 0.6, s.y, 0) + r;
        if (s.y <= floor) {
          s.y = floor;
          if (s.vy < -2.5) L2.ctx.sound?.ui('tick');
          s.vy = 0;
          s.vx *= 0.5;
          s.vz *= 0.5;
          if (Math.hypot(s.vx, s.vz) < 0.2) s.vx = s.vz = 0;
        }
        if (s.y < -6) p.reset(); // fell off the level: back where it started, nothing lost
      }
      g.position.set(s.x, s.y, s.z);
      g.rotation.y += (Math.abs(s.vx) + Math.abs(s.vz)) * dt;
      col.x = s.x;
      col.z = s.z;
      col.h = s.held ? -40 : s.y + r * 0.6;
      L2.physics.dirty = true;
    },
  };
  return p;
}

// ------------------------------------------------------------------ pushable box
// Walking into it slides it. Light enough for one, so a chapter asks for two by making the lane need two
// boxes at once, or by putting it on a slope the fan has to help with.
export function pushable(L, { at = [0, 0, 0], size = [0.9, 0.9, 0.9], color = '#caa36d', weight = 2 } = {}) {
  const mesh = util.mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), util.mat(color, { rough: 0.92 }));
  const band = util.mesh(new THREE.BoxGeometry(size[0] * 1.02, size[1] * 0.14, size[2] * 1.02), L.pal.darkWood, { cast: false });
  mesh.add(band);
  L.add(mesh);
  const col = L.physics.add({ type: 'box', x: at[0], z: at[2], hw: size[0] / 2, hd: size[2] / 2, h: at[1] + size[1], platform: true });
  const p = {
    id: L.nextId('push'),
    kind: 'pushable',
    pos: mesh.position,
    state: { x: at[0], y: at[1], z: at[2], held: 0 },
    loose: true,
    weight,
    size,
    carries: true,
    useRange: 2.4,
    col,
    mesh,
    reset() {
      Object.assign(p.state, { x: at[0], y: at[1], z: at[2] });
    },
    update(L2, dt) {
      const s = p.state;
      if (L2.owner) {
        // Pushed by whoever leans into it, and by the fan's wind if a tool is blowing this way
        for (const a of L2.actors) {
          if (a.speed < 0.6 || Math.abs(a.y - s.y) > size[1] * 0.9) continue;
          const dx = s.x - a.pos.x;
          const dz = s.z - a.pos.z;
          const d = Math.hypot(dx, dz);
          if (d > size[0] / 2 + 0.52 || d < 1e-3) continue;
          const push = Math.max(0, (Math.sin(a.yaw) * dx + Math.cos(a.yaw) * dz) / d);
          const step = (push * a.speed * dt * 2.1) / weight;
          s.x += (dx / d) * step;
          s.z += (dz / d) * step;
        }
        if (p.wind) {
          s.x += p.wind.x * dt;
          s.z += p.wind.z * dt;
          p.wind = null;
        }
        s.y = L2.physics.support(s.x, s.z, size[0] * 0.4, s.y + 0.1, 0);
      }
      mesh.position.set(s.x, s.y + size[1] / 2, s.z);
      col.x = s.x;
      col.z = s.z;
      col.h = s.y + size[1];
      L2.physics.dirty = true;
    },
  };
  return p;
}

// ------------------------------------------------------------------ seesaw
// A plank on a pivot. It tips toward the heavier end, so one of the two stands on the low end to lift the
// other. The colliders under it are columns, so the plank is a run of them, each at the height of the
// plank above it; there are enough of them that the steepest tilt still steps up less than STEP_UP, which
// is to say the plank walks as a slope and not as a staircase. Whoever stands on it rides it up and down.
export function seesaw(L, { at = [0, 0.5, 0], len = 4.4, wide = 1.2, color = '#b3844f', maxTilt = 0, ratio = false, low = null } = {}) {
  // `low: 'left' | 'right'` rests that end on the ground when nobody is on the plank, so there is a way
  // onto it, and tilts just far enough for an end to touch the ground. `ratio: true` tilts by how the two
  // ends' weights compare instead of by their difference, so one against one, one of them nearer the
  // middle, already swings it most of the way.
  const rest = low === 'left' ? 1 : low === 'right' ? -1 : 0;
  if (!maxTilt) maxTilt = low ? Math.min(0.6, Math.atan((at[1] + 0.09) / (len / 2))) : 0.42;
  const g = new THREE.Group();
  g.position.set(at[0], at[1], at[2]);
  const post = util.mesh(new THREE.CylinderGeometry(0.2, 0.3, at[1], 12), L.pal.stone);
  post.position.y = -at[1] / 2;
  const plank = util.mesh(new THREE.BoxGeometry(len, 0.22, wide), util.mat(color, { rough: 0.9 }));
  const tilt = new THREE.Group();
  tilt.add(plank);
  g.add(post, tilt);
  L.add(g);
  // One column per 0.25 m of plank: at the steepest tilt the step from one to the next is about 0.11 m,
  // well under the 0.28 m a kid steps onto without jumping.
  const N = Math.max(6, Math.ceil(len / 0.25));
  const cols = [];
  for (let i = 0; i < N; i++) cols.push(L.physics.add({ type: 'box', x: 0, z: at[2], hw: len / (N * 2) + 0.01, hd: wide / 2, h: at[1], platform: true }));
  const p = {
    id: L.nextId('seesaw'),
    kind: 'seesaw',
    pos: g.position,
    state: { a: 0 },
    smooth: { a: 1 },
    mesh: g,
    carries: true,
    size: [len, 0.22, wide],
    // The engine carries anybody standing on a piece by its `col` and its dx/dy/dz; for a plank that is
    // wherever the rider stands on it.
    col: { x: at[0], z: at[2], h: at[1] },
    dx: 0,
    dy: 0,
    dz: 0,
    reset() {
      p.state.a = 0;
    },
    // Height of the plank at a distance d along it (metres from the pivot, signed)
    heightAt(d) {
      return at[1] + Math.tan(p.state.a) * d + 0.11;
    },
    update(L2, dt) {
      if (L2.owner) {
        let torque = 0;
        let gross = 0;
        for (const a of L2.bodies || L2.actors) {
          const d = (a.pos.x - at[0]) * Math.cos(0) + 0;
          if (Math.abs(a.pos.z - at[2]) > wide / 2 + 0.4 || Math.abs(d) > len / 2 + 0.3) continue;
          if (Math.abs(a.y - p.heightAt(d)) > 0.4) continue;
          torque += d;
          gross += Math.abs(d);
        }
        for (const o of L2.loose) {
          if (o.state.held) continue;
          const d = o.state.x - at[0];
          if (Math.abs(o.state.z - at[2]) > wide / 2 + 0.4 || Math.abs(d) > len / 2 + 0.3) continue;
          if (Math.abs(o.state.y - p.heightAt(d)) > 0.6) continue;
          torque += d * (o.weight || 1);
          gross += Math.abs(d) * (o.weight || 1);
        }
        // The heavy end goes down, so the other end carries somebody up
        const want = gross < 0.05 ? rest * maxTilt : ratio ? clamp((-torque / gross) * 2.4, -1, 1) * maxTilt : clamp(-torque * 0.16, -maxTilt, maxTilt);
        p.state.a = damp(p.state.a, want, 4.5, dt);
      }
      tilt.rotation.z = -p.state.a;
      // Up or down with the plank, rather than left in the air or dropped for a frame
      p.dy = 0;
      for (const a of L2.actors) {
        const d = a.pos.x - at[0];
        if (Math.abs(a.pos.z - at[2]) > wide / 2 + 0.3 || Math.abs(d) > len / 2 + 0.2) continue;
        const h = p.heightAt(d);
        if (Math.abs(a.y - h) > 0.45) continue;
        p.col.x = a.pos.x;
        p.col.z = a.pos.z;
        p.col.h = h;
        p.dy = Math.max(0, h - a.y);
        if (h < a.y) a.y = Math.max(h, a.y - Math.max(0.02, (a.y - h) * 0.4));
      }
      for (let i = 0; i < N; i++) {
        const d = -len / 2 + (len / N) * (i + 0.5);
        cols[i].x = at[0] + d;
        cols[i].h = p.heightAt(d);
      }
      L2.physics.dirty = true;
    },
  };
  return p;
}

// ------------------------------------------------------------------ bounce pad
// A flower or a mushroom cap that throws a kid up. `needs` is a piece that has to be open first (a
// flower the watering can opens), so the pad is dead until the other character has done their part.
export function bounce(L, { at = [0, 0, 0], r = 0.75, power = 12, color = '#f58fb4', open = true } = {}) {
  const g = new THREE.Group();
  g.position.set(at[0], at[1], at[2]);
  const cup = util.mesh(new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), util.mat(color, { rough: 0.75 }));
  cup.scale.y = 0.55;
  const stem = util.mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.5, 8), L.pal.leafDeep);
  stem.position.y = -0.25;
  const heart = util.mesh(new THREE.SphereGeometry(r * 0.35, 12, 8), L.pal.glow, { cast: false });
  heart.scale.y = 0.5;
  g.add(cup, stem, heart);
  L.add(g);
  const p = {
    id: L.nextId('bounce'),
    kind: 'bounce',
    pos: g.position,
    state: { o: open ? 1 : 0, k: 0 },
    r,
    useRange: 2.6,
    tool: open ? null : 'can',
    label: 'Open it',
    mesh: g,
    reset() {
      p.state.o = open ? 1 : 0;
      p.state.k = 0;
    },
    // Watered or fanned: opens the pad
    wake(L2) {
      if (p.state.o >= 1) return false;
      p.state.o = 1;
      L2.burst(g.position, ['#ffd7e8', '#ffffff', color]);
      L2.ctx.sound?.ui('good');
      return true;
    },
    update(L2, dt) {
      p.state.k = Math.max(0, p.state.k - dt * 3);
      const o = p.state.o;
      g.scale.setScalar(0.35 + o * 0.65);
      g.visible = true;
      cup.scale.y = 0.55 - p.state.k * 0.3;
      heart.material = o ? L2.pal.glow : L2.pal.metal;
      if (!o) return;
      for (const a of L2.actors) {
        if (a.vy > 0.5 || Math.abs(a.y - at[1] - 0.2) > 0.45) continue;
        if ((a.pos.x - at[0]) ** 2 + (a.pos.z - at[2]) ** 2 > r * r) continue;
        a.vy = power;
        a.jumps = 1;
        a.y = at[1] + 0.3;
        p.state.k = 1;
        L2.ctx.sound?.jump?.();
        L2.burst(g.position, ['#ffffff', color]);
      }
    },
  };
  return p;
}

// ------------------------------------------------------------------ hazard
// The surface of water that sends you back, one unit across (the mesh is scaled to sx by sz metres). It
// must not look like a puddle to walk through: a line of white foam along the bank, pale shallows, and a
// middle that is plainly deep. All in vertex colours, so the rim costs no draw call.
export function waterGeo(round, sx, sz, color = '#7fd2e8', deep = '#5aa0d0') {
  const small = Math.min(sx, sz);
  const inset = [0, Math.min(0.2, small * 0.1), Math.min(0.24, small * 0.12), Math.min(1.1, small * 0.42)]; // metres in from the bank
  const base = new THREE.Color(color);
  const cols = [new THREE.Color('#ffffff'), new THREE.Color('#ffffff'), base.clone().lerp(new THREE.Color('#ffffff'), 0.25), base.clone().multiply(new THREE.Color(deep))]; // deep: what the middle is darkened by ('#ffffff' leaves it)
  const pos = [];
  const col = [];
  const idx = [];
  const n = round ? 40 : 4;
  // rings of n points, from the bank inward, then one point in the middle
  for (let r = 0; r < inset.length; r++) {
    for (let i = 0; i < n; i++) {
      if (round) {
        const a = (i / n) * Math.PI * 2;
        const k = 0.5 - inset[r] / sx;
        pos.push(Math.cos(a) * k, Math.sin(a) * k, 0);
      } else {
        const x = 0.5 - inset[r] / sx;
        const y = 0.5 - inset[r] / sz;
        pos.push(i === 0 || i === 3 ? -x : x, i < 2 ? -y : y, 0);
      }
      col.push(cols[r].r, cols[r].g, cols[r].b);
    }
  }
  const mid = pos.length / 3;
  pos.push(0, 0, 0);
  col.push(cols[3].r, cols[3].g, cols[3].b);
  for (let r = 0; r < inset.length - 1; r++) {
    for (let i = 0; i < n; i++) {
      const a = r * n + i;
      const b = r * n + ((i + 1) % n);
      idx.push(a, b, a + n, b, b + n, a + n);
    }
  }
  const last = (inset.length - 1) * n;
  for (let i = 0; i < n; i++) idx.push(last + i, last + ((i + 1) % n), mid);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// A thorn patch, a puddle, a crawling beetle: touching it puts you back at the last checkpoint, cheerfully.
// There is no fail state and no lives; a hazard only costs a few seconds.
export function hazard(L, { at = [0, 0, 0], size = [2, 2], kind = 'thorn', path = null, speed = 1.4, round = false, dry = null, below = null, mesh = null, color = '#7fd2e8', wet = kind === 'water', top = null } = {}) {
  // `wet`: it is water (yours to draw when kind is 'none'), so going in is a splash at height `top`.
  // kind 'water' is a pool (a disc when `round`, else a rectangle); kind 'none' has no look of its own
  // (`mesh` is yours). `round` tests a circle of diameter size[0] instead of a box, `dry(L)` switches the
  // hazard off while it returns true, and `below` only catches feet under that height (wading, not crossing).
  const g = new THREE.Group();
  g.position.set(at[0], at[1], at[2]);
  if (kind === 'thorn') {
    const patch = util.mesh(new THREE.CircleGeometry(Math.max(size[0], size[1]) / 2, 20), util.mat('#6c4a5c', { rough: 0.95 }), { cast: false });
    patch.rotation.x = -Math.PI / 2;
    patch.position.y = 0.02;
    g.add(patch);
    for (let i = 0; i < 9; i++) {
      const sp = util.mesh(new THREE.ConeGeometry(0.1, 0.5, 6), util.mat('#8f5f74', { rough: 0.85 }));
      const a = (i / 9) * Math.PI * 2;
      sp.position.set(Math.cos(a) * size[0] * 0.3, 0.25, Math.sin(a) * size[1] * 0.3);
      g.add(sp);
    }
    fuse(g); // nine thorns, one mesh
  } else if (kind === 'water') {
    // a foam line along the bank and a deep middle (waterGeo): it reads as water to stay out of
    const pool = util.mesh(waterGeo(round, size[0], round ? size[0] : size[1], color), new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.18, transparent: true, opacity: 0.86 }), { cast: false });
    pool.rotation.x = -Math.PI / 2;
    pool.scale.set(size[0], round ? size[0] : size[1], 1);
    pool.position.y = 0.05;
    g.add(pool);
  } else if (kind === 'none') {
    if (mesh) g.add(mesh);
  } else {
    const body = util.mesh(new THREE.SphereGeometry(0.4, 14, 10), util.mat('#7e5aa8', { rough: 0.6 }));
    body.scale.set(1.2, 0.8, 1);
    const eye = util.mesh(new THREE.SphereGeometry(0.1, 8, 8), util.umat('#fff8f0'));
    eye.position.set(0.2, 0.2, 0.3);
    g.add(body, eye);
    g.position.y = at[1] + 0.4;
  }
  L.add(g);
  const p = {
    id: L.nextId('hazard'),
    kind: 'hazard',
    pos: g.position,
    state: { p: 0, dir: 1 },
    mesh: g,
    size,
    reset() {
      p.state.p = 0;
      p.state.dir = 1;
    },
    // Water: the engine asks where the splash goes (a piece that is `wet`, and whether (x, z) is in it)
    wet,
    top,
    wetAt(x, y, z) {
      if (dry && dry(L)) return false;
      if (round) return Math.hypot(x - g.position.x, z - g.position.z) <= size[0] / 2 + 0.1;
      return Math.abs(x - g.position.x) <= size[0] / 2 + 0.1 && Math.abs(z - g.position.z) <= size[1] / 2 + 0.1;
    },
    // Would somebody standing at (x, z) with their feet at y be sent back? The follower asks before it steps.
    covers(x, y, z) {
      if (path || (dry && dry(L))) return false;
      if (below !== null ? y > below : Math.abs(y - g.position.y) > 1) return false;
      if (round) return Math.hypot(x - g.position.x, z - g.position.z) <= size[0] / 2;
      return Math.abs(x - g.position.x) <= size[0] / 2 && Math.abs(z - g.position.z) <= size[1] / 2;
    },
    update(L2, dt) {
      if (path) {
        if (L2.owner) {
          p.state.p += speed * dt * 0.2 * p.state.dir;
          if (p.state.p > 1) {
            p.state.p = 1;
            p.state.dir = -1;
          }
          if (p.state.p < 0) {
            p.state.p = 0;
            p.state.dir = 1;
          }
        }
        const a = path[0];
        const b = path[1];
        g.position.set(a[0] + (b[0] - a[0]) * p.state.p, (a[1] + (b[1] - a[1]) * p.state.p) + 0.4, a[2] + (b[2] - a[2]) * p.state.p);
        g.rotation.y = Math.atan2(b[0] - a[0], b[2] - a[2]) + (p.state.dir < 0 ? Math.PI : 0);
      }
      const off = dry ? !!dry(L2) : false;
      if (dry) g.visible = !off;
      if (off) return;
      for (const a of L2.actors) {
        if (below !== null ? a.y > below : Math.abs(a.y - g.position.y) > 1) continue;
        if (round) {
          if (Math.hypot(a.pos.x - g.position.x, a.pos.z - g.position.z) > size[0] / 2) continue;
        } else if (Math.abs(a.pos.x - g.position.x) > size[0] / 2 || Math.abs(a.pos.z - g.position.z) > size[1] / 2) continue;
        L2.sendBack(a);
      }
    },
  };
  return p;
}

// ------------------------------------------------------------------ sprout (the watering can's target)
// Watered, it grows into a leaf the two can stand on. A chain of sprouts makes a bridge or a staircase.
export function sprout(L, { at = [0, 0, 0], grow = 1.6, r = 0.95, lean = 0, seconds = 1.1 } = {}) {
  const g = new THREE.Group();
  g.position.set(at[0], at[1], at[2]);
  const stem = util.mesh(new THREE.CylinderGeometry(0.1, 0.16, 1, 9), L.pal.leafDeep);
  stem.position.y = 0.5;
  const pad = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const leaf = util.mesh(new THREE.SphereGeometry(r * 0.62, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), L.pal.leaf);
    leaf.scale.set(1, 0.22, 1.25);
    leaf.rotation.y = (i / 3) * Math.PI * 2;
    leaf.position.set(Math.sin((i / 3) * Math.PI * 2) * r * 0.4, 0, Math.cos((i / 3) * Math.PI * 2) * r * 0.4);
    pad.add(leaf);
  }
  fuse(pad);
  const bud = util.mesh(new THREE.SphereGeometry(0.2, 12, 10), L.pal.leaf);
  g.add(stem, pad, bud);
  L.add(g);
  const col = L.physics.add({ type: 'circle', x: at[0], z: at[2], r: r * 0.85, h: -40, platform: true });
  const p = {
    id: L.nextId('sprout'),
    kind: 'sprout',
    pos: g.position,
    state: { g: 0 },
    r: r,
    useRange: 2.4,
    tool: 'can',
    mesh: g,
    label: 'Water it',
    carries: false,
    top: () => at[1] + grow * p.state.g,
    reset() {
      p.state.g = 0;
    },
    // What the watering can does to it. Returns true when it did something, so the tool can play its sound.
    water(L2, dt) {
      if (p.state.g >= 1) return false;
      p.state.g = clamp(p.state.g + dt / seconds, 0, 1);
      if (p.state.g >= 1) {
        L2.burst(g.position.clone().setY(p.top()), ['#b6e8a0', '#ffffff', '#79c35e']);
        L2.ctx.sound?.ui('good');
        L2.grew(p);
      }
      return true;
    },
    update(L2, dt) {
      const k = p.state.g;
      const h = grow * k;
      stem.scale.y = Math.max(0.001, h);
      stem.position.y = h / 2;
      pad.position.y = h;
      pad.scale.setScalar(k < 0.1 ? 0.001 : k);
      pad.rotation.z = lean * k;
      bud.position.y = h + 0.1;
      bud.visible = k < 0.08;
      g.visible = true;
      col.h = k > 0.92 ? at[1] + h : -40;
      if (k > 0.92) L2.physics.dirty = true;
    },
  };
  return p;
}

// ------------------------------------------------------------------ pinwheel (the hand fan's target)
// Spun by the fan. Its spin, 0..1, drives whatever the level hooks to it: a platform, a lift, a gate.
export function pinwheel(L, { at = [0, 1, 0], r = 0.65, color = '#f0b24a', decay = 0.45, facing = 0 } = {}) {
  const g = new THREE.Group();
  g.position.set(at[0], at[1], at[2]);
  g.rotation.y = facing;
  const post = util.mesh(new THREE.CylinderGeometry(0.07, 0.1, at[1], 9), L.pal.darkWood);
  post.position.y = -at[1] / 2;
  const hub = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const v = util.mesh(new THREE.BoxGeometry(r, r * 0.5, 0.05), util.mat(i % 2 ? color : '#f4e2b8', { rough: 0.7 }));
    v.position.set(Math.cos((i / 5) * Math.PI * 2) * r * 0.55, Math.sin((i / 5) * Math.PI * 2) * r * 0.55, 0);
    v.rotation.z = (i / 5) * Math.PI * 2;
    hub.add(v);
  }
  const cap = util.mesh(new THREE.SphereGeometry(0.12, 12, 10), L.pal.metal);
  hub.add(cap);
  fuse(hub);
  g.add(post, hub);
  L.add(g);
  const p = {
    id: L.nextId('wheel'),
    kind: 'pinwheel',
    pos: g.position,
    state: { s: 0, a: 0 },
    r,
    useRange: 3.4,
    tool: 'fan',
    mesh: g,
    label: 'Fan it',
    reset() {
      p.state.s = 0;
      p.state.a = 0;
    },
    // What the fan does to it
    blow(L2, dt, strength = 1) {
      p.state.s = clamp(p.state.s + dt * 1.5 * strength, 0, 1);
      return true;
    },
    spin: () => p.state.s,
    update(L2, dt) {
      if (L2.owner) p.state.s = clamp(p.state.s - decay * dt, 0, 1);
      p.state.a += p.state.s * 9 * dt;
      hub.rotation.z = p.state.a;
    },
  };
  return p;
}

// ------------------------------------------------------------------ dandelion puff (the fan's ride)
// Fanned, it lifts and drifts along its path with whoever is standing on it. The two have to take turns:
// one fans, the other rides, then the rider fans from the far side.
export function puff(L, { path = [[0, 0.6, 0], [0, 3, 8]], r = 0.85, speed = 0.42, fall = 0.1, needsRider = false } = {}) {
  const g = new THREE.Group();
  const stalk = util.mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.5, 8), L.pal.leafDeep);
  stalk.position.y = -0.3;
  const ball = util.mesh(new THREE.SphereGeometry(r * 0.72, 14, 12), util.umat('#fdfbf4', { rough: 0.95 }));
  const seeds = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const s = util.mesh(new THREE.ConeGeometry(0.06, 0.26, 5), util.mat('#f2ead8', { rough: 0.9 }), { cast: false });
    const a = (i / 14) * Math.PI * 2;
    const y = Math.sin(i * 1.7) * 0.4;
    s.position.set(Math.cos(a) * r * 0.75, y * r, Math.sin(a) * r * 0.75);
    s.lookAt(0, 0, 0);
    seeds.add(s);
  }
  fuse(seeds);
  g.add(stalk, ball, seeds);
  L.add(g);
  const col = L.physics.add({ type: 'circle', x: path[0][0], z: path[0][2], r: r * 0.8, h: path[0][1], platform: true });
  const legs = path.length - 1;
  const p = {
    id: L.nextId('puff'),
    kind: 'puff',
    pos: g.position,
    state: { p: 0 },
    smooth: { p: 0.3 },
    r,
    useRange: 9, // it is blown along from the bank, not walked up to: the rider is standing on it
    tool: 'fan',
    mesh: g,
    label: 'Blow it along',
    carries: true,
    col,
    reset() {
      p.state.p = 0;
    },
    ridden: (L2) => ridden(L2, col, r + 0.6),
    blow(L2, dt, strength = 1) {
      if (needsRider && !p.ridden(L2)) return false; // it waits for whoever is going to ride it
      p.state.p = clamp(p.state.p + dt * speed * strength, 0, 1);
      return true;
    },
    at(k) {
      const u = clamp(k, 0, 1) * legs;
      const i = Math.min(legs - 1, Math.floor(u));
      const f = u - i;
      const a = path[i];
      const b = path[i + 1];
      V.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
      return V;
    },
    update(L2, dt, t) {
      if (L2.owner && fall) p.state.p = clamp(p.state.p - fall * dt, 0, 1);
      const v = p.at(p.state.p);
      p.dx = v.x - g.position.x;
      p.dz = v.z - g.position.z;
      g.position.copy(v);
      g.position.y += Math.sin(t * 1.6) * 0.05;
      g.rotation.y = t * 0.3;
      seeds.rotation.y = -t * 0.5;
      col.x = v.x;
      col.z = v.z;
      col.h = g.position.y + r * 0.1;
      L2.physics.dirty = true;
    },
  };
  return p;
}

export const KINDS = { plate, lever, door, mover, faller, carryable, pushable, seesaw, bounce, hazard, sprout, pinwheel, puff };
