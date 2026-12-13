// Chapter 4's two tools and the two piece kinds they act on.
//
// Roji's bandage line is a roll of medical tape: pressed near a marked peg it shoots a line to that peg's
// partner (a `tapeline` piece). A line is one of three things, said by the level: a zip line anybody at
// its near end rides to its far end, a trampoline between two low pegs, or a tie that holds two things
// together. Two zips or trampolines stay up at once; a third takes the oldest down.
// Homama's folding iron presses a glowing `crease`: the cloth folds one step into its next authored shape
// and the level shows that shape from the crease's number.
//
// Both kinds keep the engine's piece shape ({ id, kind, pos, state, reset, update }); everything shown is
// worked out from the numbers in `state`, so the other device in a room sees the same cloth and tape.

import * as THREE from 'three';
import * as util from '../../util.js';
import { TOOLS } from '../tools.js';
import { KINDS } from '../pieces.js';

const V = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const HANG = 1.2; // how far under a line a rider's feet are
const drives = (L, a) => a.own || !(L.host.net && L.host.net.live); // this device moves that character

// The nearest piece of the tool's kinds this actor can reach
function target(L, actor, tool) {
  let best = null;
  let bestD = Infinity;
  for (const p of L.pieces) {
    if (!tool.kinds.includes(p.kind) || !p.tool) continue;
    const d = Math.hypot(p.pos.x - actor.pos.x, p.pos.z - actor.pos.z);
    // 0.3 over the reach: the partner stops a hand's width inside it, and a floor plan is not exact
    if (d > Math.min(tool.range, p.useRange || tool.range) + 0.3 || Math.abs(p.pos.y - actor.y) > (p.useHigh || 3.6)) continue;
    if (p.ready && !p.ready(actor)) continue;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// ------------------------------------------------------------------ Roji: the bandage line
export const tape = {
  id: 'tape',
  name: 'Bandage line',
  hint: 'Press near a peg: a line shoots to the next one',
  line: 'Line out!',
  range: 6,
  kinds: ['tapeline'],
  build() {
    const g = new THREE.Group();
    const roll = util.mesh(new THREE.TorusGeometry(0.1, 0.055, 8, 16), util.mat('#fff6ee', { rough: 0.7 }));
    roll.rotation.y = Math.PI / 2;
    const core = util.mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.11, 10), util.mat('#ef6b5e', { rough: 0.6 }));
    core.rotation.z = Math.PI / 2;
    const tail = util.mesh(new THREE.BoxGeometry(0.1, 0.012, 0.16), util.mat('#fff6ee', { rough: 0.7 }));
    tail.position.set(0, 0.15, 0.08);
    g.add(roll, core, tail);
    return g;
  },
  use(L, actor) {
    // A press that toggles is decided on one device. When the other player's device owns the pieces, their
    // press has already changed them there and the new state is on its way: playing the press again here,
    // a moment later, would toggle it a second time on this screen.
    if (!L.owner && !L.moves(actor)) return false;
    const p = target(L, actor, tape);
    return p ? p.shoot(L, actor) : false;
  },
  update() {},
  dispose() {},
};

// ------------------------------------------------------------------ Homama: the folding iron
export const iron = {
  id: 'iron',
  name: 'Folding iron',
  hint: 'Press a glowing crease: the cloth folds',
  line: 'Folding!',
  range: 6, // a crease's own useRange (2.6) is what counts; the far ones are for a partner on call
  kinds: ['crease'],
  build() {
    const g = new THREE.Group();
    const sole = util.mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.035, 3), util.mat('#dfe6ea', { rough: 0.3, metal: 0.4 }));
    sole.scale.set(1, 1, 1.5);
    const body = util.mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.08, 3), util.mat('#7fc8d8', { rough: 0.5 }));
    body.scale.set(1, 1, 1.4);
    body.position.y = 0.055;
    const grip = util.mesh(new THREE.TorusGeometry(0.06, 0.02, 6, 12, Math.PI), util.mat('#ef6b5e', { rough: 0.6 }));
    grip.rotation.y = Math.PI / 2;
    grip.position.y = 0.09;
    g.add(sole, body, grip);
    return g;
  },
  use(L, actor) {
    // A press that toggles is decided on one device. When the other player's device owns the pieces, their
    // press has already changed them there and the new state is on its way: playing the press again here,
    // a moment later, would toggle it a second time on this screen.
    if (!L.owner && !L.moves(actor)) return false;
    const p = target(L, actor, iron);
    // one press is one fold: the button has to come up before the same crease moves again
    if (!p || actor.ironed === p) return false;
    if (!p.press(L, actor)) return false;
    actor.ironed = p;
    return true;
  },
  update(L, actor, dt, t, on) {
    if (!on) actor.ironed = null;
    if (this.model) this.model.rotation.x = on ? 0.9 : 0;
  },
  dispose() {},
};

// ------------------------------------------------------------------ tapeline: what the bandage line makes
// spec: a, b (the two pegs, [x, y, z] at line height), mode 'zip' | 'tramp' | 'tie', speed (zip),
// power(p) and push(p) -> [vx, vz] (tramp), keep (never taken down by a third line), hop (the player may
// jump off mid-ride), range, want(p), can(p, actor), on(p, up, L), name.
const tubeGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 6, 1, true);
const tubeMat = util.umat('#fff3e6', { rough: 0.8, emissive: '#ffd9c2', ei: 0.25 });
const D = new THREE.Vector3();
export function tapeline(L, spec = {}) {
  const a = new THREE.Vector3(...spec.a);
  const b = new THREE.Vector3(...spec.b);
  const mode = spec.mode || 'zip';
  const len = a.distanceTo(b);
  const tube = util.mesh(tubeGeo, tubeMat, { cast: false, receive: false });
  tube.visible = false;
  L.add(tube);
  const dir = b.clone().sub(a).normalize();
  let wait = 0; // seconds a shot on this screen has waited for the owning device's answer
  tube.quaternion.setFromUnitVectors(UP, dir);
  const p = {
    id: L.nextId('tape'),
    kind: 'tapeline',
    name: spec.name || '',
    mode,
    a,
    b,
    pos: a.clone().setY(a.y - (spec.foot ?? HANG)),
    state: { o: 0, k: 0, n: 0, c: 0 }, // c: the device that owns the pieces has strung it too
    useRange: spec.range || 3.2,
    useHigh: spec.high || 3.6,
    label: spec.label || 'Shoot a line',
    quick: true, // the partner shoots from where she stands
    offset: new THREE.Vector3(), // a level may carry a strung line along (the hanger monorail)
    hidden: false,
    get tool() {
      return p.state.o ? null : 'tape';
    },
    get assist() {
      if (p.state.o) return false;
      if (spec.can && !spec.can(p, null)) return false;
      return spec.want ? !!spec.want(p) : true;
    },
    ready: (actor) => !p.state.o && (!spec.can || spec.can(p, actor)),
    done: () => !!p.state.o,
    botDone: () => !!p.state.o,
    reset() {
      const was = p.state.o;
      Object.assign(p.state, { o: 0, k: 0, n: 0, c: 0 });
      if (was) spec.on?.(p, false, L);
    },
    shoot(L2) {
      if (p.state.o) return false;
      p.state.o = 1;
      p.state.k = 0;
      // The other player's shot is decided again on the device that owns the pieces, from where it sees
      // them a moment later. Until that device says so (c), the line is only a shot on this screen: it
      // carries nobody, and it comes down again if the answer does not come (wait, in update).
      p.state.c = L2.owner ? 1 : 0;
      wait = 0;
      if (!spec.keep) {
        // two lines at once: a third takes the oldest down
        let top = 0;
        const up = [];
        for (const q of L2.pieces) {
          if (q.kind !== 'tapeline' || !q.state.n) continue;
          top = Math.max(top, q.state.n);
          up.push(q);
        }
        p.state.n = top + 1;
        if (up.length >= 2) {
          up.sort((x, y) => x.state.n - y.state.n);
          if (!L2.actors.some((r) => r.zip && r.zip.p === up[0])) up[0].drop(L2);
        }
      }
      L2.burst(V.copy(a), ['#fff3e6', '#ffffff', '#ffd7e8'], 10);
      L2.ctx.sound?.ui('good');
      spec.on?.(p, true, L2);
      return true;
    },
    drop(L2) {
      if (!p.state.o) return;
      Object.assign(p.state, { o: 0, k: 0, n: 0, c: 0 });
      spec.on?.(p, false, L2);
    },
    update(L2, dt, t) {
      const s = p.state;
      if (s.o && !s.c && !L2.owner) {
        wait += dt;
        if (wait > 1.6) p.drop(L2); // the owner never strung it: down here too, so it can be shot again
      } else wait = 0;
      s.k = s.o ? Math.min(1, s.k + dt * 3.2) : 0;
      tube.visible = s.k > 0 && !p.hidden;
      if (tube.visible) {
        const l = Math.max(0.01, len * s.k);
        tube.scale.set(1, l, 1);
        tube.position.copy(a).add(p.offset).addScaledVector(dir, l / 2);
        if (mode === 'tramp') tube.position.y += Math.sin(t * 9) * 0.02 * (p.twang > 0 ? 3 : 0);
      }
      p.twang = Math.max(0, (p.twang || 0) - dt);
      for (const r of L2.actors) {
        if (r.zipCool > 0) r.zipCool -= dt;
        if (r.zip && r.zip.p === p) {
          // somebody is on this line: carry them along it, feet hanging under
          if (!s.o || r.respawn > 0) {
            r.zip = null;
            continue;
          }
          if (spec.hop && r === L2.host.me && r.vy > 3) {
            r.zip = null; // jumped off on purpose
            r.zipCool = 1.5;
            continue;
          }
          r.zip.u = Math.min(1, r.zip.u + ((spec.speed || 5) * dt) / len);
          const u = r.zip.u;
          r.pos.x = a.x + (b.x - a.x) * u;
          r.pos.z = a.z + (b.z - a.z) * u;
          r.y = r.ground = a.y + (b.y - a.y) * u - HANG - Math.sin(u * Math.PI) * Math.min(0.5, len * 0.03);
          r.vy = 0;
          r.jumps = 1;
          r.vel.set(0, 0, 0);
          r.yaw = Math.atan2(dir.x, dir.z);
          if (u >= 1) {
            r.zip = null;
            r.zipCool = 1.2;
            const out = spec.out ?? 0.7;
            r.pos.x += dir.x * out;
            r.pos.z += dir.z * out;
          }
          continue;
        }
        if (!s.o || !s.c || s.k < 1 || r.respawn > 0 || r.zip || !drives(L2, r)) continue;
        if (mode === 'zip') {
          if (r.zipCool > 0) continue;
          if (Math.hypot(r.pos.x - a.x, r.pos.z - a.z) < 1.05 && Math.abs(r.y - (a.y - HANG)) < 0.9) {
            r.zip = { p, u: 0 };
            L2.ctx.sound?.ui('tick');
          }
        } else if (mode === 'tramp') {
          // the nearest point of the line, on the floor plan
          D.set(b.x - a.x, 0, b.z - a.z);
          const l2 = D.lengthSq() || 1;
          const u = clamp(((r.pos.x - a.x) * D.x + (r.pos.z - a.z) * D.z) / l2, 0, 1);
          const y = a.y + (b.y - a.y) * u;
          if (Math.hypot(r.pos.x - (a.x + D.x * u), r.pos.z - (a.z + D.z * u)) > 0.6) continue;
          if (r.y > y + 0.2 || r.y < y - 0.85 || r.vy > 0.5) continue;
          r.y = Math.max(r.y, y - 0.2);
          r.vy = spec.power ? spec.power(p) : 11;
          r.jumps = 1;
          const push = spec.push ? spec.push(p) : null;
          r.fling = push ? { x: push[0], z: push[1] } : null;
          p.twang = 0.5;
          L2.ctx.sound?.ui('pop');
        }
      }
    },
  };
  return p;
}

// Anybody a trampoline threw keeps drifting the way it threw them until they are on the way down: the
// landing is theirs to steer. One hook per level.
export function flings(L) {
  L.every((L2, dt) => {
    for (const r of L2.actors) {
      if (!r.fling) continue;
      if (r.respawn > 0 || r.vy < -2 || (r.vy <= 0 && r.y <= r.ground + 0.02)) {
        r.fling = null;
        continue;
      }
      r.pos.x += r.fling.x * dt;
      r.pos.z += r.fling.z * dt;
    }
  });
}

// ------------------------------------------------------------------ crease: what the folding iron presses
// spec: at, n (how many shapes, 2 by default), speed, hold (seconds before it springs back) and stay(p)
// (true: do not spring back), look(p, k, t), on(p, s, L), want(p), can(p, actor), range, name.
const glowGeo = new THREE.BoxGeometry(1.3, 0.05, 0.14);
const glowMat = util.umat('#ffe9a8', { emissive: '#ffc65a', ei: 0.9 });
// a fold that springs back says how long it has left: a ring over the crease that closes as the seconds go
const timerGeo = new THREE.TorusGeometry(0.55, 0.07, 6, 28);
const timerMat = new THREE.MeshBasicMaterial({ color: '#ffb637', transparent: true, opacity: 0.9, depthTest: false });
export function crease(L, spec = {}) {
  const at = spec.at || [0, 0, 0];
  const pos = new THREE.Vector3(at[0], at[1], at[2]);
  const n = spec.n || 2;
  const glow = util.mesh(glowGeo, glowMat, { cast: false, receive: false });
  glow.position.set(at[0], at[1] + 0.06, at[2]);
  glow.rotation.y = spec.turn || 0;
  L.add(glow);
  let timer = null;
  if (spec.hold) {
    timer = util.mesh(timerGeo, timerMat, { cast: false, receive: false });
    timer.rotation.x = Math.PI / 2;
    timer.position.set(at[0], at[1] + 1.5, at[2]);
    timer.renderOrder = 5;
    timer.visible = false;
    L.live(L.add(timer));
  }
  const p = {
    id: L.nextId('crease'),
    kind: 'crease',
    name: spec.name || '',
    pos,
    state: { o: 0, s: 0, k: 0, t: 0 },
    useRange: spec.range || 2.6,
    useHigh: spec.high || 3.6,
    label: spec.label || 'Fold it',
    quick: !!spec.quick,
    tool: 'iron',
    get assist() {
      if (Math.abs(p.state.k - p.state.s) > 0.02) return false; // still moving
      return spec.want ? !!spec.want(p) : p.state.s === 0;
    },
    ready: (actor) => !spec.can || spec.can(p, actor),
    done: () => (spec.want ? !spec.want(p) : p.state.s > 0),
    botDone: () => p.state.k >= 0.97,
    get k() {
      return p.state.k;
    },
    reset() {
      const was = p.state.s;
      Object.assign(p.state, { o: 0, s: 0, k: 0, t: 0 });
      if (was) spec.on?.(p, 0, L);
    },
    press(L2) {
      const s = p.state;
      if (Math.abs(s.k - s.s) > 0.25) return false; // mid-fold
      s.s = (s.s + 1) % n;
      s.t = s.s && spec.hold ? spec.hold : 0;
      L2.burst(V.copy(pos).setY(pos.y + 0.3), ['#ffffff', '#fff3d6', '#dff3f7'], 10);
      L2.ctx.sound?.ui('good');
      spec.on?.(p, s.s, L2);
      return true;
    },
    update(L2, dt, t) {
      const s = p.state;
      if (s.t > 0 && L2.owner) {
        if (spec.stay && spec.stay(p)) s.t = 0;
        else {
          s.t -= dt;
          if (s.t <= 0) {
            s.s = 0; // it springs back
            spec.on?.(p, 0, L2);
          }
        }
      }
      const sp = (spec.speed || 1.6) * dt;
      s.k = s.k < s.s ? Math.min(s.s, s.k + sp) : Math.max(s.s, s.k - sp);
      s.o = s.s > 0 && s.k >= s.s - 0.03 ? 1 : 0;
      if (timer) {
        // the owner counts `t` down and sends it; the last second blinks
        const left = s.s > 0 && s.t > 0 ? s.t / spec.hold : 0;
        timer.visible = left > 0 && (s.t > 1 || Math.sin(t * 22) > -0.3);
        if (left > 0) timer.scale.setScalar(0.35 + 0.65 * left);
      }
      glow.material = glowMat;
      glow.scale.x = 0.85 + Math.sin(t * 4 + at[0]) * 0.12;
      spec.look?.(p, s.k, t);
    },
  };
  return p;
}

export function disposeTools() {
  // module-level geometry and materials are shared by every run of the chapter; nothing to free per level
}

// The one registration this chapter needs: its tools and its piece kinds join the engine's tables when
// the chapter module is loaded, so no shared file has to list them.
TOOLS.tape = tape;
TOOLS.iron = iron;
KINDS.tapeline = tapeline;
KINDS.crease = crease;
