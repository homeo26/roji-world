// The level builder a Side by Side chapter is written against. A chapter module never touches the engine:
// it gets one of these (always called `L`) and declares its set, its colliders, its pieces, its
// checkpoints, its collectibles, its story beats and its exit. See LEVELS.md for the whole format and a
// worked example.
//
// Everything a chapter adds goes under one group, and every collider into one Physics, so the engine can
// take a level down and put the next one up without a trace.

import * as THREE from 'three';
import * as util from '../util.js';
import { Physics } from '../engine/physics.js';
import * as P from './pieces.js';
import { Merger } from './merge.js';
import { makeActor, syncKid } from '../engine/movement.js';

const V = new THREE.Vector3();

export class Level {
  // mod: the chapter module. ctx: the arena host's context. host: the engine (for burst, say, sendBack)
  constructor(mod, ctx, host) {
    this.mod = mod;
    this.ctx = ctx;
    this.host = host;
    this.THREE = THREE;
    this.util = util;
    this.pal = P.palette();
    this.group = new THREE.Group();
    this.physics = new Physics([]);
    // Every collider gets a number in build order, the same on both devices, so a player standing on a
    // moving one can be drawn on the other screen's copy of it (net.js)
    const add = this.physics.add.bind(this.physics);
    let sid = 0;
    this.overs = []; // colliders with an underside (`from`): see viewFor
    this.physics.add = (c) => {
      if (c && c.sid === undefined) c.sid = sid++;
      if (c && Number.isFinite(c.from) && !this.overs.includes(c)) this.overs.push(c);
      return add(c);
    };
    this.pieces = [];
    this.loose = []; // the pieces that move about on their own (carried and pushed things)
    this.checkpoints = [];
    this.collects = [];
    this.beats = [];
    this.exits = [];
    this.zones = [];
    this.owned = [];
    this.actors = [];
    this.extras = []; // actor-like things a chapter added with L.body(): a recorded ghost, a weight
    this.bodies = this.actors; // the two and the extras: what plates, held levers, seesaws and falling platforms count
    this.ids = new Map();
    this.owner = true; // this device drives the pieces (offline always; online the host)
    this.net = null;
    this.tick = [];
    this.merger = new Merger(this.group); // merges what stands still, once the chapter is built (merge.js)
    ctx.scene.add(this.group);
  }

  // Piece ids have to be the same on both devices, so they are counted in build order, not random
  nextId(prefix) {
    const n = (this.ids.get(prefix) || 0) + 1;
    this.ids.set(prefix, n);
    return `${prefix}${n}`;
  }

  add(obj) {
    this.group.add(obj);
    return obj;
  }

  // Scenery: something that stands still for the whole chapter. Everything added to a level is treated
  // as scenery unless it is a piece or is marked live, and scenery that shares a material is drawn as one
  // mesh per stretch (merge.js). `dress` is `add` with a place, named for what it promises.
  dress(obj, at) {
    if (at) obj.position.set(at[0], at[1], at[2]);
    return this.add(obj);
  }

  // Something the chapter itself moves, turns, hides or recolours later: keep it out of the merging. A
  // level that forgets is still right (what moves is noticed and taken back out), this only saves the look.
  live(obj) {
    return this.merger.live(obj);
  }

  // Called by the engine when build() has returned
  seal() {
    if (this.mod.merge !== false && !globalThis.__sbsNoMerge) this.merger.seal(); // __sbsNoMerge: the draw-call test's "before"
    return this.merger.stats;
  }

  // ------------------------------------------------------------------ the set
  // A flat patch of ground. Everything in a chapter stands on one of these.
  ground({ at = [0, 0, 0], size = [40, 40], color = '#86c06a' } = {}) {
    const m = util.mesh(new THREE.PlaneGeometry(size[0], size[1], 1, 1), util.mat(color, { rough: 0.95 }), { cast: false });
    m.rotation.x = -Math.PI / 2;
    m.position.set(at[0], at[1], at[2]);
    this.add(m);
    return m;
  }

  // A box you can stand on: a step, a flagstone, a planter wall, a table top. `h` is the top's height.
  slab({ at = [0, 0, 0], size = [2, 0.4, 2], color = '#b9b2a6', solid = true, rough = 0.92, top = null } = {}) {
    const m = util.mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), util.mat(color, { rough }));
    m.position.set(at[0], at[1] + size[1] / 2, at[2]);
    this.add(m);
    if (top) {
      const t = util.mesh(new THREE.BoxGeometry(size[0] * 1.02, 0.06, size[2] * 1.02), util.mat(top, { rough: 0.9 }), { cast: false });
      t.position.y = size[1] / 2;
      m.add(t);
    }
    if (solid) this.physics.add({ type: 'box', x: at[0], z: at[2], hw: size[0] / 2, hd: size[2] / 2, h: at[1] + size[1] });
    return m;
  }

  // A wall nobody can climb (no `h`, so it is solid all the way up)
  wall({ at = [0, 0, 0], size = [4, 2, 0.4], color = '#a6998a' } = {}) {
    const m = util.mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), util.mat(color, { rough: 0.93 }));
    m.position.set(at[0], at[1] + size[1] / 2, at[2]);
    this.add(m);
    // `top` is only for the camera: how tall the wall looks, so it can look over it
    this.physics.add({ type: 'box', x: at[0], z: at[2], hw: size[0] / 2, hd: size[2] / 2, top: at[1] + size[1] });
    return m;
  }

  // A run of thin slabs reading as a ramp, in any direction: along x, along z or diagonal. Column
  // colliders cannot slope, so a slope is steps small enough to walk up (STEP_UP is 0.28 m), and the
  // number of them is worked out from the climb unless you ask for one.
  steps({ from = [0, 0, 0], to = [0, 1.5, 4], n = 0, wide = 2.4, color = '#b9b2a6' } = {}) {
    const out = [];
    const run = Math.hypot(to[0] - from[0], to[2] - from[2]);
    const rise = to[1] - from[1];
    const steps = n || Math.max(2, Math.ceil(Math.abs(rise) / 0.24));
    const dx = (to[0] - from[0]) / steps;
    const dz = (to[2] - from[2]) / steps;
    const alongZ = Math.abs(to[2] - from[2]) >= Math.abs(to[0] - from[0]);
    const diag = Math.min(Math.abs(to[2] - from[2]), Math.abs(to[0] - from[0])) > run * 0.25;
    for (let i = 0; i < steps; i++) {
      const h = from[1] + rise * ((i + 1) / steps);
      // A diagonal run is square treads wide enough to overlap their neighbours; a straight one keeps its width
      const size = diag
        ? [Math.max(wide * 0.5, Math.abs(dx) + 0.4), h, Math.max(wide * 0.5, Math.abs(dz) + 0.4)]
        : [alongZ ? wide : Math.abs(dx) + 0.02, h, alongZ ? Math.abs(dz) + 0.02 : wide];
      out.push(this.slab({ at: [from[0] + dx * (i + 0.5), 0, from[2] + dz * (i + 0.5)], size, color }));
    }
    return out;
  }

  // A decorative thing with no collider (a flower, a pebble, a blade of grass)
  prop(mesh, at) {
    if (at) mesh.position.set(at[0], at[1], at[2]);
    this.add(mesh);
    return mesh;
  }

  // ------------------------------------------------------------------ the pieces
  // Every piece goes through here, so the engine has one list to update, reset and sync.
  piece(kind, spec = {}) {
    const make = P.KINDS[kind];
    if (!make) throw new Error(`unknown piece ${kind}`);
    const before = this.group.children.length;
    const p = make(this, spec);
    for (let i = before; i < this.group.children.length; i++) this.merger.live(this.group.children[i]); // a piece is never scenery
    if (spec.key) p.id = spec.key; // a level may name a piece, to hook others to it
    if (spec.model) this.skin(p, spec.model, spec.modelAt); // the chapter's own look for a stock piece
    this.pieces.push(p);
    if (p.loose) this.loose.push(p);
    return p;
  }

  plate(s) {
    return this.piece('plate', s);
  }
  lever(s) {
    return this.piece('lever', s);
  }
  door(s) {
    return this.piece('door', s);
  }
  mover(s) {
    return this.piece('mover', s);
  }
  faller(s) {
    return this.piece('faller', s);
  }
  carryable(s) {
    return this.piece('carryable', s);
  }
  pushable(s) {
    return this.piece('pushable', s);
  }
  seesaw(s) {
    return this.piece('seesaw', s);
  }
  bounce(s) {
    return this.piece('bounce', s);
  }
  hazard(s) {
    return this.piece('hazard', s);
  }
  sprout(s) {
    return this.piece('sprout', s);
  }
  pinwheel(s) {
    return this.piece('pinwheel', s);
  }
  puff(s) {
    return this.piece('puff', s);
  }

  // ------------------------------------------------------------------ progress in the level
  // Reaching one saves the chapter's place. The first is where the level starts.
  checkpoint({ at = [0, 0, 0], name = '', r = 1.6 } = {}) {
    const g = new THREE.Group();
    g.position.set(at[0], at[1], at[2]);
    const ring = util.mesh(new THREE.TorusGeometry(0.75, 0.06, 6, 24), util.umat('#ffd98a', { emissive: '#ffbe4d', ei: 0.5 }), { cast: false });
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.06;
    const post = util.mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.9, 8), this.pal.darkWood);
    post.position.set(0, 0.45, 0);
    const flag = util.mesh(new THREE.BoxGeometry(0.5, 0.3, 0.03), util.mat('#ef6b5e', { rough: 0.7 }));
    flag.position.set(0.26, 0.78, 0);
    g.add(ring, post, flag);
    this.add(g);
    this.merger.live(ring); // it turns and changes colour; the post and the flag are scenery
    const c = { i: this.checkpoints.length, at: [at[0], at[1], at[2]], name, r, mesh: g, flag, ring, reached: false };
    this.checkpoints.push(c);
    return c;
  }

  // A dewdrop to find. Collected ones are saved per chapter, so a replay knows what is still out there.
  // `mesh` is a chapter's own object instead of a dewdrop (a thimble, a button, a photograph); `name` is
  // what it is called in a line; `hidden: true` means it is not there to be touched until the chapter sets
  // `c.hidden = false` (behind a panel, inside a box).
  collect({ at = [0, 0, 0], kind = 'drop', mesh = null, name = '', hidden = false } = {}) {
    const m = mesh || util.mesh(new THREE.OctahedronGeometry(0.26), util.umat('#9fe3f5', { emissive: '#56c4e8', ei: 0.75, transparent: true, opacity: 0.92 }), { cast: false });
    m.position.set(at[0], at[1], at[2]);
    this.add(m);
    this.merger.live(m);
    const c = { i: this.collects.length, mesh: m, at, kind, name, hidden, got: false };
    m.visible = !hidden;
    this.collects.push(c);
    return c;
  }

  // Falling in here puts you back at the last flag (water, a drop, a hot plate). `below` makes it a
  // height rather than a floor plan.
  zone({ x0 = -1e9, x1 = 1e9, z0 = -1e9, z1 = 1e9, below } = {}) {
    const z = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), below };
    this.zones.push(z);
    return z;
  }

  // A collider is a column from the ground up, so a platform high over open space is a pillar to anybody
  // underneath. Give the collider `from` (the height of its underside) when you add it and it is only
  // there for somebody whose head has reached it: they walk beneath it, and stand on it from above.
  // The engine calls this before it moves each character, and with null afterwards (for the pieces and
  // the camera the platform is where it is). Keep `h` as the top; move it by setting `c.h` and `c.from`.
  viewFor(a) {
    for (const c of this.overs) {
      if (a === null) {
        if (c.h$ !== undefined) c.h = c.h$;
        c.h$ = undefined;
        continue;
      }
      if (c.h$ === undefined) c.h$ = c.h;
      c.h = a.y + 1 >= c.from ? c.h$ : -40;
    }
  }

  // A character-like figure of the chapter's own (a recorded ghost, an echo): one of the two kids' models,
  // moved by the level. `material` paints it in one material. It counts as somebody for plates, held
  // levers, seesaws and rides (L.body) unless `body: false`, and it goes when the chapter does.
  //   const g = L.figure('homama', { material });  g.show(x, y, z, yaw, speed, dt, t);  g.holding = true;  g.hide();
  figure(who, { material = null, body = true } = {}) {
    const kid = this.ctx.makeKid(who);
    kid.root.scale.setScalar(1);
    if (material) kid.root.traverse((o) => o.isMesh && (o.material = material));
    kid.root.visible = false;
    this.ctx.scene.add(kid.root);
    const a = makeActor(who, kid, 0, 0, 0);
    a.who = who;
    a.figure = true;
    a.holding = false;
    a.w = 1;
    a.show = (x, y, z, yaw = a.yaw, speed = 0, dt = 1 / 60, t = this.host.time) => {
      a.pos.set(x, 0, z);
      a.y = a.ground = y;
      a.yaw = yaw;
      a.speed = speed;
      kid.root.visible = true;
      if (body && !this.extras.includes(a)) this.body(a);
      syncKid(a, dt, t);
    };
    a.hide = () => {
      kid.root.visible = false;
      this.unbody(a);
    };
    this.own({
      dispose: () => {
        this.unbody(a);
        kid.root.removeFromParent();
        kid.dispose?.();
      },
    });
    return a;
  }

  // Give a stock piece a look of the chapter's own: its meshes stop drawing and `model` (any Object3D)
  // rides on it instead. Also what `model:` in a piece's spec does. `at` is [x, y, z] inside the piece.
  skin(piece, model, at = null) {
    const root = piece.mesh;
    if (!root || !model) return null;
    const hide = (this.hideMat ||= this.own(new THREE.MeshBasicMaterial({ visible: false })));
    root.traverse((o) => {
      if (o.isMesh) o.material = hide;
    });
    if (at) model.position.set(at[0], at[1], at[2]);
    root.add(model);
    piece.model = model;
    return model;
  }

  // Water: wading in puts you back at the last flag. A disc when `round`, else a rectangle; `dry(L)`
  // drains it; `below` is how deep counts (default: 0.3 above the surface, so a leaf 0.4 up is safe).
  water({ at = [0, 0, 0], size = [6, 6], round = true, dry = null, below = null, color = '#7fd2e8' } = {}) {
    return this.piece('hazard', { at, size, kind: 'water', round, dry, color, below: below === null ? at[1] + 0.3 : below });
  }

  // An actor-like thing of the chapter's own that the stock pieces should count as somebody: a recorded
  // ghost, a wind-up toy, a weight. Plates, held levers, seesaws, falling platforms and rides that need a
  // rider all count it. It needs `pos` (a Vector3) and `y`; `holding` true makes it hold a lever.
  // Returns the body; `L.unbody(b)` takes it out again.
  body(b) {
    if (!b || !b.pos) return b;
    if (!Number.isFinite(b.y)) b.y = b.pos.y || 0;
    this.extras.push(b);
    this.bodies = this.actors.concat(this.extras);
    return b;
  }
  unbody(b) {
    const i = this.extras.indexOf(b);
    if (i >= 0) this.extras.splice(i, 1);
    this.bodies = this.extras.length ? this.actors.concat(this.extras) : this.actors;
  }

  // A few plain numbers of the chapter's own that both devices must agree on (how far a ride has gone,
  // which doors a story step opened, a recorded ghost's clock). Write them only when `L.owner` is true;
  // the other device is sent them like any piece's state, and a partner who joins late or reloads gets
  // them too. Keep them numbers (or short strings), and few.
  // `smooth: { key: step }` names the numbers that move steadily (a ride's distance): the other device
  // glides to them instead of stepping, unless the change is bigger than `step`.
  shared(key, init = {}, { smooth = null } = {}) {
    const state = { ...init };
    const zero = { ...init };
    const p = { id: key, kind: 'shared', pos: new THREE.Vector3(0, -60, 0), state, smooth, reset: () => Object.assign(state, zero), update() {} };
    this.pieces.push(p);
    return state;
  }

  // Anything of the chapter's own with a dispose(): a geometry, a material, a texture, a pool. It goes
  // when the chapter does.
  own(thing) {
    if (thing) this.owned.push(thing);
    return thing;
  }

  // A short exchange that plays once, when either of the two walks in. `lines` is [[who, text], ...].
  // `cam` pulls the camera to a point for the length of the beat, so a chapter can show what just opened.
  beat({ at = [0, 0, 0], r = 2.6, lines = [], cam = null, who = null, after = null, key = null } = {}) {
    const b = { i: this.beats.length, at, r, lines, cam, who, after, key: key || `beat${this.beats.length}`, done: false };
    this.beats.push(b);
    return b;
  }

  // Where the chapter ends. Both have to be there, which is the last thing the chapter asks of them.
  exit({ at = [0, 0, 0], r = 2.2, needsBoth = true, text = 'Together' } = {}) {
    const g = new THREE.Group();
    g.position.set(at[0], at[1], at[2]);
    const arch = util.mesh(new THREE.TorusGeometry(1.5, 0.14, 8, 22, Math.PI), util.mat('#c58cc0', { rough: 0.7 }));
    arch.position.y = 0.1;
    const pad = util.mesh(new THREE.CircleGeometry(r, 24), util.umat('#ffe3b0', { emissive: '#ffc96b', ei: 0.4 }), { cast: false });
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.03;
    g.add(arch, pad);
    this.add(g);
    this.merger.live(pad);
    // `kind` and `pos` so the follower treats standing on it as a job: an exit that needs both of them
    // cannot wait for a partner who stops 1.65 m behind the player.
    const e = { id: this.nextId('exit'), at, r, needsBoth, text, mesh: g, pad, kind: 'exit', pos: g.position, state: {}, assist: needsBoth, update() {}, reset() {} };
    this.exits.push(e);
    if (needsBoth) this.pieces.push(e);
    return e;
  }

  // A hint board: what to do here, in the world rather than in the HUD
  sign({ at = [0, 0, 0], text = '', facing = 0 } = {}) {
    const g = new THREE.Group();
    g.position.set(at[0], at[1], at[2]);
    g.rotation.y = facing;
    const post = util.mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.8, 8), this.pal.darkWood);
    post.position.y = 0.4;
    const board = util.mesh(new THREE.BoxGeometry(1.5, 0.52, 0.06), this.pal.wood);
    board.position.y = 0.95;
    const tex = this.textPlate(text);
    const face = util.mesh(new THREE.PlaneGeometry(1.4, 0.44), util.umat('#ffffff', { map: tex, flat: true }), { cast: false, receive: false });
    face.position.set(0, 0.95, 0.04);
    g.add(post, board, face);
    this.add(g);
    this.textures = this.textures || [];
    this.textures.push(tex);
    return g;
  }

  // A line of words drawn on a canvas, the way every texture in this game is made
  textPlate(text, { w = 448, h = 140, bg = '#fff6e4', fg = '#4a3340' } = {}) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = bg;
    x.fillRect(0, 0, w, h);
    x.fillStyle = fg;
    x.font = `600 ${Math.round(h * 0.3)}px ${util.FONT}`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    const words = String(text).split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const t = line ? `${line} ${word}` : word;
      if (x.measureText(t).width > w * 0.9 && line) {
        lines.push(line);
        line = word;
      } else line = t;
    }
    if (line) lines.push(line);
    const lh = h * 0.34;
    for (const [i, l] of lines.entries()) x.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * lh);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  // ------------------------------------------------------------------ what a chapter can ask the engine for
  burst(pos, colors, n = 22) {
    this.ctx.fx?.burst(V.copy(pos), colors, n);
  }
  // A line from the level. Online, a line the owner's device says is shown on the other device too, so a
  // line said inside `if (L.owner)` is not lost on the guest.
  say(who, text, ms) {
    // A rule that runs on both devices says its line on both, and the owner's copy of it is sent over as
    // well: on the other screen the same line came up twice, up to two seconds apart (the seed ride's
    // lines, a keepsake's). In a room, a line that is already up is not said again.
    if (this.net && this.net.live && this.net.lineUp(who, text)) return;
    this.host.say(who, text, ms);
    if (this.owner && this.net && this.net.live) this.net.tell('say', [who, String(text).slice(0, 200), ms || 0]);
  }
  // Does this device move that character? Alone: both (the one you play and the partner on call). In a
  // room: only your own; the other is drawn from what their device sends. A rule that pushes, throws or
  // carries a character must run on the device that moves it: outside `if (L.owner)`, for the actors this
  // answers true for, worked out from numbers in a piece's state (which both devices have).
  moves(actor) {
    const net = this.host.net;
    return !(net && net.live) || actor.who === net.mine;
  }

  sendBack(actor) {
    const was = actor.respawn > 0;
    this.host.sendBack(actor);
    // Online, a rule on the owner's device caught the other player's character (a live cable inside
    // `if (L.owner)`): their own device moves them, so it is told once, and sends them back itself
    const net = this.host.net;
    if (!was && this.owner && net && net.live && actor.who === net.on.partner) net.tell('back', 1);
  }
  grew(piece) {
    this.host.grew?.(piece);
  }
  // A plain per-frame hook a chapter can add without owning the loop
  every(fn) {
    this.tick.push(fn);
  }
  // The piece a chapter named with `key`
  byKey(key) {
    return this.pieces.find((p) => p.id === key) || null;
  }

  dispose() {
    // every texture freed here, to look at again in a moment (see the end of this method)
    const dead = new Set();
    const drop = (t) => {
      t.dispose();
      dead.add(t);
    };
    for (const t of this.textures || []) drop(t);
    for (const o of this.owned) {
      o.dispose?.();
      if (o && o.isTexture) dead.add(o);
    }
    this.merger.dispose();
    // A level owns its geometry; materials are the game's shared ones. The host frees the textures of what is
    // still in the scene, and this group is about to leave it, so free the ones on its materials here (a
    // shared one is simply uploaded again the next time it is drawn).
    this.group.traverse((o) => {
      o.geometry?.dispose?.();
      if (o.isLight) o.dispose?.(); // a level's own lamp: frees its shadow map
      o.skeleton?.dispose?.();
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of ms) {
        if (typeof m !== 'object') continue;
        for (const v of Object.values(m)) if (v?.isTexture) drop(v);
        for (const u of Object.values(m.uniforms || {})) if (u?.value?.isTexture) drop(u.value);
      }
    });
    let scene = this.group;
    while (scene.parent) scene = scene.parent;
    this.group.removeFromParent();
    // The renderer draws every shadow with one depth material of its own, and that material's `map`
    // uniform keeps the last texture a shadow caster had (it is set when a caster has a map and never
    // cleared when the next one has none). When that last texture was one of this chapter's, the first
    // shadow pass after the chapter ends uploads it again, freed or not, and nothing would ever free it a
    // second time: one texture more alive after every visit. So a moment later, and once again, free any
    // of them that nothing in the scene uses. Freeing one that was not brought back does nothing.
    if (dead.size && scene !== this.group) {
      const again = () => {
        const used = new Set();
        scene.traverse((o) => {
          const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
          for (const m of ms) {
            if (!m || typeof m !== 'object') continue;
            for (const v of Object.values(m)) if (v?.isTexture) used.add(v);
            for (const u of Object.values(m.uniforms || {})) if (u?.value?.isTexture) used.add(u.value);
          }
        });
        for (const t of dead) if (!used.has(t)) t.dispose();
      };
      setTimeout(again, 1200);
      setTimeout(() => {
        again();
        dead.clear();
      }, 5000);
    }
    this.pieces.length = 0;
    this.physics.colliders.length = 0;
  }
}
