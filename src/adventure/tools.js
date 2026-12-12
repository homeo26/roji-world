// The tools the two characters carry in Side by Side. Each chapter gives Roji one and Homama another, and
// a puzzle is built so that neither tool is enough on its own.
//
// A tool is one object with this shape, and nothing else (about forty lines is a whole tool):
//   {
//     id,                      a short name, saved and sent as it is
//     name, hint,              what the HUD calls it and the one line that says what it does
//     range,                   how far it reaches, in metres
//     kinds: ['sprout'],       the piece kinds it can act on (markers and the follower read this)
//     build(pal) -> Object3D,  what it looks like in the hand (made from primitives, like everything else)
//     use(L, actor, dt) -> bool,   held each frame while the action button is down; true when it did
//                                  something, so the engine plays the sound and tells the other device
//     update(L, actor, dt, t, on),  every frame, for the spray, the wind and the idle wobble
//   }
//
// Adding a tool is a module that exports one of these and a line in TOOLS at the foot of this file. The
// engine does the rest: it hangs the model in the hand, points the action button at `use`, draws the
// markers over every piece the tool can act on, tells the follower what to look for, and mirrors the use
// to the other player's device.

import * as THREE from 'three';
import * as util from '../util.js';

const V = new THREE.Vector3();
const V2 = new THREE.Vector3();

// The piece in front of the actor this tool can act on: nearest within range, inside a wide cone ahead.
export function target(L, actor, tool) {
  let best = null;
  let bestD = Infinity;
  for (const p of L.pieces) {
    if (!tool.kinds.includes(p.kind)) continue;
    if (p.state.g >= 1 && p.kind === 'sprout') continue; // already grown
    if ('tool' in p && !p.tool) continue; // a piece that says it takes no tool now (not live yet, or finished)
    const dx = p.pos.x - actor.pos.x;
    const dz = p.pos.z - actor.pos.z;
    const d = Math.hypot(dx, dz);
    const reach = Math.min(tool.range, p.useRange || tool.range);
    if (d > reach || Math.abs(p.pos.y - actor.y) > 3.5) continue;
    const ahead = (Math.sin(actor.yaw) * dx + Math.cos(actor.yaw) * dz) / (d || 1);
    if (ahead < 0.25) continue; // behind them: turning to face it is part of using a tool
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// A little pool of particles a tool reuses, so spraying and fanning allocate nothing per frame
function sprayPool(color, n, size) {
  const g = new THREE.Group();
  const mat = util.umat(color, { transparent: true, opacity: 0.85 });
  const geo = new THREE.SphereGeometry(size, 6, 5);
  const list = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.visible = false;
    m.castShadow = false;
    m.receiveShadow = false;
    g.add(m);
    list.push({ m, life: 0, vx: 0, vy: 0, vz: 0 });
  }
  return {
    group: g,
    // Throw one from `from` along `dir`, with a little spread
    emit(from, dir, speed, spread) {
      const p = list.find((x) => x.life <= 0);
      if (!p) return;
      p.life = 0.55;
      p.m.position.copy(from);
      p.vx = dir.x * speed + (Math.random() - 0.5) * spread;
      p.vy = dir.y * speed + (Math.random() - 0.5) * spread + 0.6;
      p.vz = dir.z * speed + (Math.random() - 0.5) * spread;
    },
    update(dt, gravity) {
      for (const p of list) {
        if (p.life <= 0) {
          if (p.m.visible) p.m.visible = false;
          continue;
        }
        p.life -= dt;
        p.vy -= gravity * dt;
        p.m.position.x += p.vx * dt;
        p.m.position.y += p.vy * dt;
        p.m.position.z += p.vz * dt;
        p.m.visible = true;
        p.m.scale.setScalar(Math.max(0.15, p.life / 0.55));
      }
    },
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}

// ------------------------------------------------------------------ Roji: the watering can
export const can = {
  id: 'can',
  name: 'Watering can',
  hint: 'Water a sprout to grow it',
  verb: 'Water', // the action button's label, and the prompt beside a piece it can act on
  line: 'I will water it.', // what the partner says when they take this job
  range: 2.6,
  kinds: ['sprout', 'bounce'],
  build(pal) {
    const g = new THREE.Group();
    const body = util.mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.3, 14), util.mat('#8fc5cf', { rough: 0.5 }));
    const spout = util.mesh(new THREE.CylinderGeometry(0.035, 0.06, 0.34, 9), util.mat('#7bb4bf', { rough: 0.5 }));
    spout.position.set(0.17, 0.08, 0);
    spout.rotation.z = -0.9;
    const handle = util.mesh(new THREE.TorusGeometry(0.1, 0.028, 6, 14), util.mat('#6ba3ae', { rough: 0.5 }));
    handle.position.set(-0.13, 0.12, 0);
    handle.rotation.y = Math.PI / 2;
    g.add(body, spout, handle);
    g.scale.setScalar(0.9);
    return g;
  },
  start(L) {
    this.fx = sprayPool('#8ad7ef', 18, 0.05);
    L.add(this.fx.group);
  },
  use(L, actor, dt) {
    const p = target(L, actor, can);
    if (!p) return false;
    if (p.kind === 'sprout') return p.water(L, dt);
    if (p.kind === 'bounce') return p.wake(L);
    return false;
  },
  update(L, actor, dt, t, on) {
    this.fx?.update(dt, 9);
    if (!on) return;
    // The stream leaves the spout, so it reads as watering and not as a glow round the hands
    actor.kid.handWorld(0, V);
    V.y += 0.12;
    V2.set(Math.sin(actor.yaw), -0.25, Math.cos(actor.yaw)).normalize();
    this.fx?.emit(V, V2, 2.6, 0.5);
  },
  dispose() {
    this.fx?.dispose();
  },
};

// ------------------------------------------------------------------ Homama: the hand fan
export const fan = {
  id: 'fan',
  name: 'Hand fan',
  hint: 'Fan a pinwheel, a puff or a light box',
  verb: 'Fan',
  line: 'I will fan it.',
  range: 9, // each piece caps this with its own useRange; a dandelion puff can be pushed from the bank
  kinds: ['pinwheel', 'puff', 'pushable', 'bounce'],
  build(pal) {
    const g = new THREE.Group();
    const grip = util.mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.22, 8), util.mat('#9d6b3f', { rough: 0.85 }));
    grip.position.y = -0.1;
    for (let i = 0; i < 5; i++) {
      const leaf = util.mesh(new THREE.BoxGeometry(0.09, 0.3, 0.02), util.mat(i % 2 ? '#f3d9a8' : '#efb6c8', { rough: 0.8 }));
      leaf.position.set((i - 2) * 0.055, 0.12, 0);
      leaf.rotation.z = (i - 2) * 0.17;
      g.add(leaf);
    }
    g.add(grip);
    g.scale.setScalar(0.95);
    return g;
  },
  start(L) {
    this.fx = sprayPool('#e8f6ff', 16, 0.06);
    L.add(this.fx.group);
    this.swing = 0;
  },
  use(L, actor, dt) {
    const p = target(L, actor, fan);
    if (!p) return false;
    if (p.kind === 'pinwheel' || p.kind === 'puff') return p.blow(L, dt);
    if (p.kind === 'bounce') return p.wake(L);
    if (p.kind === 'pushable') {
      // Wind nudges a light box, so the fan can move something the hands cannot reach
      const dx = p.state.x - actor.pos.x;
      const dz = p.state.z - actor.pos.z;
      const d = Math.hypot(dx, dz) || 1;
      p.wind = { x: (dx / d) * 1.4, z: (dz / d) * 1.4 };
      return true;
    }
    return false;
  },
  update(L, actor, dt, t, on) {
    this.fx?.update(dt, 1.2);
    this.swing = on ? (this.swing || 0) + dt * 16 : 0;
    if (actor.tool?.model) actor.tool.model.rotation.z = Math.sin(this.swing) * (on ? 0.7 : 0);
    if (!on) return;
    actor.kid.handWorld(0, V);
    V2.set(Math.sin(actor.yaw), 0.08, Math.cos(actor.yaw)).normalize();
    this.fx?.emit(V, V2, 5.2, 0.9);
  },
  dispose() {
    this.fx?.dispose();
  },
};

// Every tool a chapter can hand out. A new tool is one entry here.
export const TOOLS = { can, fan };
export const toolById = (id) => TOOLS[id] || null;
