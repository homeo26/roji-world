// Side by Side: the engine. It runs one chapter at a time and knows nothing about any chapter's puzzles.
//
// What it does:
//   - puts the two characters in the level, each with the tool the chapter gave them
//   - moves them with the town's own walking, jumping and double jumping (src/engine/movement.js) against
//     the level's colliders (src/engine/physics.js), so the feel is the one the player already knows
//   - frames both in one camera that pulls back as they part
//   - the character you are not playing follows you and does their half of a puzzle, so one player on one
//     device can finish every chapter alone
//   - checkpoints, a quick cheerful respawn, collectibles, story beats and the chapter exit
//   - progress through ctx.save, which the game mirrors into the room's Firebase save while online
//   - online, each device drives its own character and the host drives the level's pieces
//
// A chapter is a module read through src/adventure/level.js. See LEVELS.md.

import * as THREE from 'three';
import * as util from '../util.js';
import { Level } from './level.js';
import { toolById, target } from './tools.js';
import { Follower } from './follower.js';
import { Splash } from '../feel/splash.js';
import { makeActor, stepWalker, stepVertical, tryJump, faceTo, syncKid, airOf } from '../engine/movement.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);
// One exact step of a critically damped spring: o[k] glides to `goal` at rate w, its speed is kept in o[vk].
// Whatever the goal does, what comes out has no kink in it, and the step is the same at any frame rate.
const glide = (o, k, vk, goal, w, dt) => {
  const e = Math.exp(-w * dt);
  const off = o[k] - goal;
  const g = (o[vk] + w * off) * dt;
  o[k] = goal + (off + g) * e;
  o[vk] = (o[vk] - w * g) * e;
};
// Being sent back, in seconds: the character sinks or pops where it happened, then the view travels to
// where they land. BACK_ALL is what it always was (0.45 s from the splash to control again): the chapters'
// set pieces and the partner are timed against it. With 0.62 s the walk of chapter 5 led by Homama ended
// with both of them on the soap dish and nobody at the tap (see _reports/water-report.md).
const BACK_SINK = 0.17;
const BACK_ALL = 0.45;
const BACK_SETTLE = 1.5; // after the landing the view widens to both again over this long
const OTHER = { roji: 'homama', homama: 'roji' };
const NAME = { roji: 'Roji', homama: 'Homama' };
const V = new THREE.Vector3();
const V2 = new THREE.Vector3();

export class Adventure {
  constructor(ctx, { save, onDone } = {}) {
    this.ctx = ctx;
    this.store = save || { get: () => null, set: () => {} };
    this.onDone = onDone || (() => {});
    this.actors = [];
    this.kids = {};
    this.playing = 'roji';
    // The camera's state (camStep): where it is and aims, the eased point it hangs from and what shapes the view
    this.cam = { x: 0, y: 8, z: 11, lx: 0, ly: 1, lz: 0, live: false, A: { x: 0, z: 0, f: 0, stood: 0, hid: 0 }, B: { x: 0, z: 0, f: 0, stood: 0, hid: 0 }, ax: 0, az: 0, px: 0, pz: 0,
      mx: 0, my: 0, mz: 0, gx: 0, gy: 0, gz: 0, vmx: 0, vmy: 0, vmz: 0, sep: 0, vsep: 0, far: 0, vfar: 0, pull: 0, pl: 0, vpl: 0, lift: 0, vlift: 0, rise: 0, vrise: 0, in: 0, vin: 0, wl: 0, wr: 0, wi: 0, fresh: true };
    this.say$ = null;
    this.keys = new Set();
    this.called = false;
    this.time = 0;
    this.drops = 0;
    this.far = 0; // the furthest flag reached: what a reload continues from
    this.camFar0 = ctx.camera.far; // the camera's own far edge: update() pulls it in to the fog's
    this.beatQueue = [];
    this.beatT = 0;
    this.started = false;
  }

  // ------------------------------------------------------------------ building
  async load(mod, { playing = 'roji', net = null } = {}) {
    const ctx = this.ctx;
    this.mod = mod;
    this.net = net;
    this.playing = playing;
    const L = (this.L = new Level(mod, ctx, this));
    this.splash = new Splash(ctx.scene); // the splash and the puff of being sent back
    // Two devices: each sends its own character back, and says where and how, so the other screen shows the splash too
    if (net && net.on && net.offs) net.offs.push(net.on.on('fell', (d) => this.sawFall(d)));
    L.net = net;
    L.owner = !net || net.owner;
    this.env = mod.sky ? ctx.env.outdoor(mod.sky) : ctx.env.outdoor({ shadow: 22 });
    // Two characters, always both in the scene: this is a story about the pair
    for (const who of ['roji', 'homama']) {
      const kid = ctx.makeKid(who);
      kid.root.scale.setScalar(1);
      ctx.scene.add(kid.root);
      this.kids[who] = kid;
      const s = (mod.spawn && mod.spawn[who]) || [who === 'roji' ? -1.1 : 1.1, 0, 0];
      const a = makeActor(who, kid, s[0], s[2], mod.facing ?? 0);
      a.y = a.ground = s[1] || 0;
      a.who = who;
      a.holding = false;
      a.toolOn = false;
      this.actors.push(a);
    }
    L.actors = this.actors;
    L.bodies = this.actors;
    mod.build(L);
    L.seal(); // scenery that shares a material becomes one mesh per stretch
    // The tools, one each. Each actor gets its own copy of the tool, so two chapters in a row never share
    // a spray pool or a swing angle.
    for (const a of this.actors) {
      const id = (mod.tools && mod.tools[a.who]) || null;
      if (!id) continue;
      const t = Object.create(toolById(id));
      t.model = t.build(L.pal);
      t.start?.(L);
      a.tool = t;
      a.kid.carry(t.model);
    }
    this.follower = new Follower(this);
    this.spawnPoint = L.checkpoints[0] || { at: [0, 0, 0], i: 0, name: '' };
    this.resume();
    this.markers();
    this.bubble(); // the style sheet, before the buttons are made
    this.hudSetup();
    return this;
  }

  // Put the pair at the last checkpoint this chapter reached (saved progress), or at the start
  resume() {
    const st = this.store.get() || {};
    const ch = (st.chapters || {})[this.mod.id] || {};
    this.far = Math.min(ch.cp || 0, this.L.checkpoints.length - 1);
    const cp = this.L.checkpoints[this.far] || this.spawnPoint;
    this.drops = 0;
    for (const [i, c] of this.L.collects.entries()) {
      c.got = !!(ch.drops || []).includes(i);
      c.mesh.visible = !c.got;
      if (c.got) this.drops++;
    }
    // The lines already said: by index, which is what is saved. An old record from before that was saved
    // falls back to "behind the flag, along -z".
    const said = Array.isArray(ch.beats) ? new Set(ch.beats) : null;
    for (const b of this.L.beats) b.done = said ? said.has(b.i) : (ch.cp || 0) > 0 && b.at[2] > (cp.at[2] || 0) + 1;
    this.at(cp);
    this.lastCp = cp;
    for (const c of this.L.checkpoints) {
      if (c.i > this.far || c.reached) continue;
      c.reached = true;
      c.ring.material = this.cpMat();
    }
    this.time = ch.time || 0;
    // Where the clock stood when this run began: a finished chapter played again counts its own minutes
    // on the result card, while the chapter screen keeps the time of every visit
    this.t0 = ch.done ? (ch.cp > 0 ? ch.t0 || 0 : this.time) : 0;
  }

  at(cp) {
    for (const [i, a] of this.actors.entries()) {
      // Online, the other player's device may have moved them here a moment ago and they have walked on:
      // they are not pulled back to the flag on this screen
      if (this.net?.there(a, cp.at[0], cp.at[2])) continue;
      a.pos.set(cp.at[0] + (i ? 0.9 : -0.9), 0, cp.at[2] + (i ? 0.3 : -0.3));
      a.y = a.ground = cp.at[1] || 0;
      // At a flag past the start the two face up the level (-z), or the way the flag says (`at[3]`), so
      // "a step behind the player" is the way they came and not over the edge ahead
      if (cp.i > 0) a.yaw = Number.isFinite(cp.at[3]) ? cp.at[3] : Math.PI;
      a.vel.set(0, 0, 0);
      a.vy = 0;
      a.jumps = 0;
      this.net?.placed(a);
    }
    this.camSnap = true;
  }

  // A soft glow over every piece the played character's tool can act on, and over the partner's jobs, so
  // nobody has to guess where a tool is meant to be used. They are all one instanced mesh: a chapter with
  // forty of them costs one draw call, not forty.
  markers() {
    const L = this.L;
    // `'tool' in p` and not `p.tool`: a piece may be pooled and get its tool later (a getter), and it
    // still wants a marker the day it does.
    const list = L.pieces.filter((p) => 'tool' in p || p.kind === 'plate' || p.kind === 'lever' || p.kind === 'carryable');
    this.marks = list.map((p) => ({ p, on: 0 }));
    this.markGeo = new THREE.TorusGeometry(0.42, 0.045, 6, 18);
    this.markMat = util.umat('#ffe3b0', { emissive: '#ffc96b', ei: 0.7, transparent: true, opacity: 0.8 });
    const m = new THREE.InstancedMesh(this.markGeo, this.markMat, Math.max(1, list.length));
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.castShadow = m.receiveShadow = false;
    m.frustumCulled = false;
    m.count = 0;
    m.userData.live = true;
    L.add(m);
    this.markMesh = m;
    this.markHold = new THREE.Object3D();
  }

  hudSetup() {
    const ctx = this.ctx;
    ctx.hud.title(this.mod.title, this.mod.tagline || '');
    this.refreshButtons();
    this.refreshScore();
    this.onKey = (e) => {
      const k = (e.key || '').toLowerCase();
      if (k === 'tab' || k === 'q') {
        e.preventDefault();
        this.swap();
      } else if (k === 'c') this.call();
    };
    window.addEventListener('keydown', this.onKey);
  }

  // The touch buttons say what they do: the tool's own verb, Call, Swap. In a room with the partner here
  // there is nobody to swap to, so Swap goes.
  refreshButtons() {
    const live = !!(this.net && this.net.live);
    const tool = this.actorOf(live ? this.net.mine : this.playing).tool;
    const extra = [{ id: 'call', label: 'Call' }];
    if (!live) extra.push({ id: 'swap', label: 'Swap' });
    this.ctx.hud.buttons({ action: tool ? tool.verb || 'Use' : this.L.pieces.some((p) => p.act) ? 'Use' : null, jump: 'Jump', extra });
    this.btnLive = live;
    this.actBtn = null;
    this.prompt$ = null;
    this.hintBase();
  }

  hintBase() {
    const other = NAME[OTHER[this.playing]];
    const live = !!(this.net && this.net.live);
    const tool = this.me.tool;
    const verb = tool ? tool.verb || 'Use' : 'Use';
    // No tool yet (the prologue): the bar does not name a button that is not there
    const key = tool ? `, E to ${verb.toLowerCase()}` : '';
    const red = tool ? `${verb} with the red button. ` : '';
    if (live) this.ctx.hud.hint(`You are ${NAME[this.net.mine]}. WASD to walk, Space to jump${key}, C to call ${other}`, tool ? `You are ${NAME[this.net.mine]}. ${verb} with the red button` : `You are ${NAME[this.net.mine]}. Call shows ${other} where you are`);
    else this.ctx.hud.hint(`WASD to walk, Space to jump${key}, C to call ${other}, Tab to swap`, `${red}Call brings ${other}, Swap makes you ${other}`);
  }

  // What the action button would do right now, said where the player is looking: beside a lever "Pull",
  // in reach of a sprout "Water it". Checked a few times a second, and the line only changes when it does.
  promptStep(dt) {
    if ((this.promptT = (this.promptT || 0) - dt) > 0) return;
    this.promptT = 0.15;
    const a = this.net && this.net.live ? this.actorOf(this.net.mine) : this.me;
    if (this.btnLive !== !!(this.net && this.net.live)) this.refreshButtons();
    let p = null;
    let bestD = Infinity;
    for (const q of this.L.pieces) {
      if (!q.act) continue;
      const d = Math.hypot(q.pos.x - a.pos.x, q.pos.z - a.pos.z);
      if (d > (q.useRange || 1.1) || Math.abs(q.pos.y - a.y) > 1.6 || d >= bestD) continue;
      bestD = d;
      p = q;
    }
    if (!p && a.tool) p = target(this.L, a, a.tool);
    if (p === this.prompt$) return;
    this.prompt$ = p;
    const btn = (this.actBtn ||= document.querySelector('#arena .a-btns [data-b="action"]'));
    if (btn && !btn.isConnected) this.actBtn = null;
    btn?.classList.toggle('sbs-ready', !!p);
    if (!p) return this.hintBase();
    const what = p.label || (a.tool ? a.tool.verb : 'Use');
    this.ctx.hud.hint(`E: ${what}`, `${what}: the red button`);
  }

  refreshScore() {
    const total = this.L.collects.length;
    const name = this.findName;
    this.ctx.hud.score(total ? `${name[0].toUpperCase()}${name.slice(1)} ${this.drops} / ${total}` : '');
  }

  actorOf(who) {
    return this.actors.find((a) => a.who === who);
  }
  get me() {
    return this.actorOf(this.playing);
  }
  get mate() {
    return this.actorOf(OTHER[this.playing]);
  }

  // Playing alone: take over the other character. Online this is off (each device has its own).
  swap() {
    if (this.net && this.net.live) return;
    // Swapped away and straight back (a thumb on the wrong button, in the air or on a ride): the partner
    // goes on with what it was doing, and stays called if it was. A real swap still lets the job go.
    const f = this.follower;
    // Not when a tool was used in between: Swap, light the star yourself, Swap back is a real swap, and
    // the partner starts afresh beside you instead of going back to a job from before
    const back = this.swapWas && this.time - this.swapWas.t < 2.5 && this.swapWas.used === (this.me.presses || 0) ? this.swapWas : null;
    this.swapWas = back ? null : { t: this.time, job: f.job, called: this.called, used: this.mate.presses || 0 };
    this.playing = OTHER[this.playing];
    for (const a of this.actors) a.aim = null; // what the partner's tool was meant for (follower.js): not the player's
    this.called = back ? back.called : false;
    f.job = back && back.job && f.keeps(back.job) ? back.job : null; // the one who had a job is the one being played now
    if (f.job) f.job.t = 0;
    f.under = f.blocked = f.away = f.stuck = 0;
    // The one just let go of takes no job by itself until the window for a Swap back has passed: in two
    // frames as the partner he pulled himself off the boat to the brass spout, and the boat never left
    // (swapped back: the partner of before picks its work up again at once, as if nothing had happened)
    f.idle = back ? 2 : -1.4;
    this.refreshButtons();
    this.ctx.sound?.ui('pop');
    this.ctx.hud.message(`<span style="font-size:.5em">You are</span> ${NAME[this.playing]}`, 900);
  }

  call() {
    this.called = !this.called;
    this.ctx.sound?.ui(this.called ? 'tick' : 'pop');
    if (!(this.net && this.net.live)) {
      // On and straight off again, or off and straight on (pressed by mistake): the partner goes back to
      // what it was doing, which may be just following
      const f = this.follower;
      const was = this.callWas && this.time - this.callWas.t < 2.5 ? this.callWas : null;
      // (never a job that is done: Call pressed again a moment after a star lit asks for the next star)
      const kept = was && was.job && f.keeps(was.job) ? was.job : null;
      this.callWas = { t: this.time, job: f.job };
      if (this.called) {
        if (kept) f.job = kept;
        else f.called();
      } else if (was) f.job = kept;
    }
    // Online there is nobody to send: the other player hears it and sees who called
    if (this.net && this.net.live && this.time - (this.calledAt || -9) > 1.5) {
      this.calledAt = this.time;
      this.net.tell('call', 1);
      this.say(this.playing, 'Over here!', 1200);
    }
  }

  // ------------------------------------------------------------------ story beats
  say(who, text, ms = 2200) {
    const el = this.bubble();
    el.innerHTML = `<b>${NAME[who] || ''}</b>${String(text).replace(/[<>]/g, '')}`;
    el.classList.add('on');
    clearTimeout(this.sayT);
    this.sayT = setTimeout(() => el.classList.remove('on'), ms);
  }

  bubble() {
    if (this.say$) return this.say$;
    const el = document.createElement('div');
    el.id = 'sbs-say';
    el.innerHTML = '';
    document.body.appendChild(el);
    const css = document.createElement('style');
    css.id = 'sbs-css';
    css.textContent = `
#sbs-say { position: fixed; left: 50%; bottom: 16%; transform: translate(-50%, 12px); z-index: 45; max-width: min(620px, 86vw); background: rgba(255,250,244,.96); color: #3b2b3f; border-radius: 18px; padding: 10px 16px; font-family: var(--font, 'Fredoka', system-ui, sans-serif); font-size: .96rem; line-height: 1.3; box-shadow: 0 10px 28px rgba(60,30,40,.22); opacity: 0; transition: opacity .18s, transform .22s cubic-bezier(.2,1.3,.4,1); pointer-events: none; }
#sbs-say.on { opacity: 1; transform: translate(-50%, 0); }
#sbs-say b { display: block; font-size: .78rem; color: #b8718f; }
body.touch #sbs-say { bottom: 23%; font-size: .86rem; padding: 8px 13px; }
@media (max-height: 460px) { #sbs-say { bottom: 27%; } }
#arena .a-btn.sbs-ready { animation: sbs-ready 0.9s ease-in-out infinite; box-shadow: 0 0 0 5px rgba(255,227,176,.85), 0 6px 18px rgba(60,30,40,.2); }
@keyframes sbs-ready { 50% { transform: scale(1.07); } }
#arena .a-btn[data-b="call"], #arena .a-btn[data-b="swap"] { width: 68px; height: 68px; font-size: .84rem; }`;
    document.head.appendChild(css);
    this.say$ = el;
    this.css$ = css;
    return el;
  }

  // Walk into a beat: its lines play one after another, and the camera may hold on a point while they do
  runBeat(b) {
    if (b.done) return;
    b.done = true;
    // The beat still playing has something to do when it ends (the wish that shrinks the two): it happens
    // now, not never. Online the other player can be seconds ahead and walk into the next beat on this
    // screen first; the prologue then left this device's own character full size at the fountain for good.
    if (this.beatAfter) {
      const after = this.beatAfter;
      this.beatAfter = null;
      after(this.L);
    }
    this.beatQueue = b.lines.map(([who, text]) => ({ who, text }));
    this.beatT = 0;
    this.beatCam = b.cam || null;
    this.beatAfter = b.after || null;
    this.beatLeft = b.cam ? b.lines.length * 2.1 + 0.6 : 0;
    // Saved as said the moment it starts: a reload a few seconds later does not say the lines again
    if (this.follower) this.persist();
  }

  beatStep(dt) {
    if (this.beatLeft > 0) this.beatLeft -= dt;
    if (!this.beatQueue.length) {
      if (this.beatAfter && this.beatLeft <= 0) {
        this.beatAfter(this.L);
        this.beatAfter = null;
      }
      if (this.beatLeft <= 0) this.beatCam = null;
      return;
    }
    this.beatT -= dt;
    if (this.beatT > 0) return;
    const line = this.beatQueue.shift();
    this.say(line.who, line.text, 2100);
    this.beatT = 2.1;
    const k = this.kids[line.who];
    if (k && k.pose === 'stand') k.emote(line.text.endsWith('?') ? 'wave' : 'cheer');
  }

  // ------------------------------------------------------------------ checkpoints and respawn
  // Sent back to the last flag (water, a drop, a thorn, a paw), or with `to` = [x, y, z] moved somewhere
  // else (the partner catching up). Always the same small moment, for both characters and on both
  // devices: a splash or a puff where it happened while the character sinks or pops, the view travels to
  // where they land (backView), and they land with a hop, already steerable. The level need not say what
  // it was: water is found from where they stand (a piece or a zone marked `wet`); `a.backHow` ('water', 'fall', 'pop') and `a.backTop` override.
  sendBack(a, to = null) {
    if (a.respawn > 0) return;
    a.respawn = BACK_ALL;
    a.ride = null; // whatever was carrying them has let go
    if (!to) a.fell = (a.fell || 0) + 1; // the follower counts these: twice in a row means it cannot make that crossing
    const b = (a.bk ||= { how: '', x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0, hx: 0, hy: 0, hz: 0, yaw: 0, settle: 0, ow: 0, ox: 0, oy: 0, oz: 0 });
    b.settle = 0;
    const top = a.backTop ?? this.wetTop(a); // a.backTop: the level says where the surface is
    a.backTop = null;
    b.how = a.backHow || (top != null ? 'water' : a.vy < -5 ? 'fall' : 'pop');
    a.backHow = null;
    b.x0 = a.pos.x;
    b.y0 = a.y;
    b.z0 = a.pos.z;
    b.yaw = a.yaw; // they land facing the way they faced (the partner takes its place from it)
    const cp = this.lastCp;
    b.x1 = to ? to[0] : cp.at[0] + (a.who === 'roji' ? -0.8 : 0.8);
    b.y1 = to ? to[1] : cp.at[1] || 0;
    b.z1 = to ? to[2] : cp.at[2];
    a.vel.set(0, 0, 0);
    a.speed = 0;
    if (this.net && this.net.live && a.who === this.net.mine) {
      const f = (this.fellMsg ||= [0, 0, 0, 0]);
      f[0] = b.how === 'water' ? 1 : 0;
      f[1] = Math.round(b.x0 * 10) / 10;
      f[2] = Math.round((b.how === 'water' ? top ?? b.y0 : b.y0) * 10) / 10;
      f[3] = Math.round(b.z0 * 10) / 10;
      this.net.tell('fell', f);
    }
    if (b.how === 'water') {
      this.splash.wet(b.x0, top ?? b.y0, b.z0);
      this.ctx.sound?.ui('swoosh');
    } else {
      if (b.how === 'pop') this.splash.puff(b.x0, b.y0 + 0.05, b.z0, 0.8);
      this.ctx.sound?.ui('pop');
    }
  }

  // The other device's word: their character went into water (d[0] = 1) or popped, at (d[1], d[2], d[3]).
  // Only what is seen: their character is drawn from what their device sends (it sinks there, and lands at
  // the flag with a puff: see the frame, `net.apply`).
  sawFall(d) {
    if (!Array.isArray(d) || d.length < 4 || !d.every(Number.isFinite)) return;
    if (d[0]) this.splash.wet(d[1], d[2], d[3]);
    else this.splash.puff(d[1], d[2] + 0.05, d[3], 0.8);
  }

  // The surface of the water this character stands in, or null: a hazard piece or a zone marked `wet`
  wetTop(a) {
    const L = this.L;
    const x = a.pos.x;
    const z = a.pos.z;
    for (let i = 0; i < L.pieces.length; i++) {
      const p = L.pieces[i];
      if (p.wet && p.wetAt(x, a.y, z)) return p.top ?? p.pos.y;
    }
    for (let i = 0; i < L.zones.length; i++) {
      const k = L.zones[i];
      if (k.wet && x >= k.x0 && x <= k.x1 && z >= k.z0 && z <= k.z1) return k.top ?? (k.below !== undefined ? k.below - 0.35 : a.y);
    }
    return null;
  }

  // One frame of somebody being sent back
  backStep(a, dt) {
    const b = a.bk;
    a.respawn -= dt;
    if (a.respawn <= 0) {
      a.respawn = 0;
      b.settle = BACK_SETTLE;
      a.pos.set(b.x1, 0, b.z1);
      a.y = b.y1;
      a.yaw = b.yaw;
      a.vy = 4.6; // back with a little hop, and theirs to steer from this frame on
      a.jumps = 1;
      a.vel.set(0, 0, 0);
      a.kid.root.visible = true;
      this.splash.puff(b.x1, b.y1 + 0.05, b.z1, 0.9);
      this.ctx.sound?.ui('pop');
      if (a.kid.pose === 'stand') a.kid.emote?.('cheer');
      return;
    }
    const el = BACK_ALL - a.respawn;
    if (el < BACK_SINK) {
      const u = el / BACK_SINK;
      if (b.how === 'water') a.y = b.y0 - 1.1 * u * u; // under they go
      else if (b.how === 'fall') {
        a.vy -= 20 * dt;
        a.y += a.vy * dt; // still falling
      } else {
        a.y = b.y0 + 0.4 * Math.sin(u * Math.PI * 0.5); // a small startled hop and a twirl
        a.yaw += dt * 16;
      }
    } else if (a.kid.root.visible) {
      a.kid.root.visible = false;
      if (b.how !== 'water') this.splash.puff(a.pos.x, a.y + 0.3, a.pos.z);
    }
  }

  // The camera is aimed at the two characters. While one is on the way back it is aimed at where they
  // are headed instead, eased from the splash to the landing, so the view travels and never cuts. When it
  // is this device's own character, the other one counts for the camera as nearly beside the landing
  // until a moment after it, so the landing is seen close and in the middle and not at the edge of a wide
  // view of two far apart; then the view widens to both again. Only what the camera is told changes:
  // on = true before the camera's step, false after it (everybody's real place is put back).
  backView(on, dt = 0) {
    const lead = this.net && this.net.live ? this.actorOf(this.net.mine) : this.me;
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i];
      const b = a.bk;
      if (!b) continue;
      const back = a.respawn > 0;
      if (!back && !(b.settle > 0)) continue;
      const o = this.actors[1 - i];
      if (!on) {
        if (back) {
          a.pos.x = b.hx;
          a.y = b.hy;
          a.pos.z = b.hz;
        }
        if (b.ow) {
          o.pos.x = b.ox;
          o.y = b.oy;
          o.pos.z = b.oz;
          b.ow = 0;
        }
        continue;
      }
      let w = 0;
      if (back) {
        // the view sets off while they sink and is there a little before they are, so they land in view
        const t0 = BACK_SINK * 0.35;
        const u = clamp((BACK_ALL - a.respawn - t0) / (BACK_ALL * 0.82 - t0), 0, 1);
        const s = u * u * (3 - 2 * u);
        const e = 1 - (1 - s) * (1 - s);
        b.hx = a.pos.x;
        b.hy = a.y;
        b.hz = a.pos.z;
        a.pos.x = b.x0 + (b.x1 - b.x0) * e;
        a.y = b.y0 + (b.y1 - b.y0) * e;
        a.pos.z = b.z0 + (b.z1 - b.z0) * e;
        w = e;
      } else {
        b.settle -= dt;
        const s = clamp(b.settle / BACK_SETTLE, 0, 1);
        w = s * s * (3 - 2 * s);
      }
      if (a !== lead || !o || o.respawn > 0 || w <= 0) continue;
      const k = w * 0.8;
      b.ow = 1;
      b.ox = o.pos.x;
      b.oy = o.y;
      b.oz = o.pos.z;
      o.pos.x += (a.pos.x + (o.pos.x > a.pos.x ? 1.4 : -1.4) - o.pos.x) * k;
      o.y += (a.y - o.y) * k;
      o.pos.z += (a.pos.z - o.pos.z) * k;
    }
  }

  reachCp(c, heard = false) {
    if (c.reached) return;
    c.reached = true;
    this.lastCp = c; // where a respawn puts them: the flag they touched last
    this.far = Math.max(this.far, c.i); // where a reload continues from: the furthest they got
    c.ring.material = this.cpMat();
    if (!heard) this.net?.tell('cp', c.i);
    this.ctx.sound?.ui('good');
    this.ctx.fx?.burst(V.set(c.at[0], c.at[1] + 0.6, c.at[2]), ['#ffd98a', '#ffffff', '#b6e8a0'], 26);
    if (c.name) this.ctx.hud.message(`<span style="font-size:.42em">${c.name}</span>`, 1300);
    this.persist();
  }

  cpMat() {
    return (this.cpMat$ ||= util.umat('#b6e8a0', { emissive: '#6ac46a', ei: 0.8 }));
  }

  // ------------------------------------------------------------------ handing a run to another copy
  // What a copy needs, besides the pieces, to stand where this one stands: the flag reached, what was
  // found, the lines already said and the clock. Used online (net.js) and across a restart.
  syncState() {
    return { cp: this.far, d: this.L.collects.filter((c) => c.got).map((c) => c.i), b: this.L.beats.filter((b) => b.done).map((b) => b.i), t: Math.round(this.time) };
  }

  applySync(d) {
    const L = this.L;
    const n = d.cp | 0;
    for (const c of L.checkpoints) {
      if (c.i > n || c.reached) continue;
      c.reached = true;
      c.ring.material = this.cpMat();
    }
    if (n >= this.far && L.checkpoints[n]) {
      this.far = n;
      this.lastCp = L.checkpoints[n];
    }
    for (const i of d.d || []) {
      const c = L.collects[i];
      if (!c || c.got) continue;
      c.got = true;
      c.mesh.visible = false;
      this.drops++;
    }
    for (const i of d.b || []) if (L.beats[i]) L.beats[i].done = true;
    if (d.t > this.time) this.time = d.t;
    this.refreshScore();
  }

  // Stand a character somewhere, at rest
  place(a, at) {
    a.pos.set(at[0], 0, at[2]);
    a.y = a.ground = at[1] || 0;
    if (Number.isFinite(at[3])) a.yaw = at[3];
    a.vel.set(0, 0, 0);
    a.vy = 0;
    a.jumps = 0;
    a.respawn = 0;
    this.net?.placed(a);
    this.camSnap = true;
  }

  // The piece carrying this character just now (a raft, a leaf, a seed in the wind), or null
  carrierOf(a) {
    for (const p of this.L.pieces) {
      if (!p.carries || !p.col) continue;
      const r = (p.size ? Math.max(p.size[0], p.size[2]) / 2 : p.r || 0.8) + 0.25;
      if (Math.abs(a.y - p.col.h) < 0.35 && Math.abs(a.pos.x - p.col.x) < r && Math.abs(a.pos.z - p.col.z) < r) return p;
    }
    return null;
  }

  // Online: this device plays the character the room gave it
  become(who) {
    this.playing = who;
    this.called = false;
    this.refreshButtons();
  }

  grew() {
    this.ctx.sound?.ui('coin');
  }

  // ------------------------------------------------------------------ saved progress
  // One record for the whole adventure, saved through ctx.save, so it lands in localStorage offline and in
  // the room's Firebase save while playing online (src/online/save.js mirrors every roji- progress key).
  persist(extra = {}) {
    if (this.done) return; // a finished chapter's record is written once, by finishChapter: playing it again starts at the start
    const st = this.store.get() || {};
    const chapters = { ...(st.chapters || {}) };
    // What is in storage may be ahead of this copy (the same progress open in a second tab, the other
    // device's part merged in by the room's save): nothing found and no flag reached is ever taken back
    const was = chapters[this.mod.id] || {};
    const join = (a, b) => [...new Set([...(Array.isArray(a) ? a : []), ...b])].sort((x, y) => x - y);
    const got = join(was.drops, this.L.collects.filter((c) => c.got).map((c) => c.i));
    const cp = Math.max(this.far, was.cp | 0);
    const now = Date.now();
    chapters[this.mod.id] = { ...was, cp, fl: cp ? [cp] : [], beats: join(was.beats, this.L.beats.filter((b) => b.done).map((b) => b.i)), drops: got, time: Math.max(Math.round(this.time), cp > this.far ? was.time | 0 : 0), t0: Math.round(this.t0 || 0), at: now, ...this.totals(), ...extra };
    this.store.set({ ...st, chapters, last: this.mod.id, at: now });
  }

  // What the chapter screen needs to say "2 of 3 keepsakes, flag 3 of 5" without loading the chapter
  totals() {
    return { of: this.L.collects.length, cps: this.L.checkpoints.length, what: this.findName };
  }
  get findName() {
    return this.mod.finds || (this.L.collects.some((c) => c.kind !== 'drop') ? 'keepsakes' : 'dewdrops');
  }

  finishChapter(heard = false) {
    if (this.done) return;
    this.done = true;
    if (!heard && this.net && this.net.live) this.net.tell('fin', Math.round(this.time * 100) / 100);
    const st = this.store.get() || {};
    const doneList = new Set(st.done || []);
    doneList.add(this.mod.id);
    const chapters = { ...(st.chapters || {}) };
    const was = (chapters[this.mod.id] || {}).drops; // what a second tab or the other device found stays found
    const got = [...new Set([...(Array.isArray(was) ? was : []), ...this.L.collects.filter((c) => c.got).map((c) => c.i)])].sort((a, b) => a - b);
    const now = Date.now();
    chapters[this.mod.id] = { cp: 0, fl: [], drops: got, time: Math.round(this.time), done: true, at: now, ...this.totals() };
    this.store.set({ ...st, chapters, done: [...doneList], last: this.mod.id, at: now });
    this.onDone({ id: this.mod.id, drops: this.drops, total: this.L.collects.length, time: Math.max(0, this.time - (this.t0 || 0)) });
  }

  // ------------------------------------------------------------------ the frame
  update(dt, t) {
    const L = this.L;
    dt = Math.min(dt, 1 / 20); // a slow frame must not let anybody through a wall
    this.time += dt;
    L.owner = !this.net || this.net.owner;
    const ctx = this.ctx;
    this.touch = document.body.classList.contains('touch');
    if (ctx.input.pressed('swap')) this.swap();
    if (ctx.input.pressed('call')) this.call();

    // Who this device drives: online its own character, offline the one you are playing
    const mine = this.me;
    for (const a of this.actors) {
      const own = this.net && this.net.live ? a.who === this.net.mine : a === mine;
      a.own = own;
      if (a.respawn > 0) {
        this.backStep(a, dt);
        if (a.respawn > 0) continue;
      }
      a.kid.root.visible = true;
      L.viewFor(a); // a platform with an underside is not there for somebody walking beneath it
      if (own) this.drive(a, dt);
      else if (!this.net || !this.net.live) this.follower.drive(a, dt);
      else {
        const ox = a.pos.x;
        const oz = a.pos.z;
        this.net.apply(a, dt);
        // the other player's character was sent back on their device: here it lands with a puff, not unseen
        if (Math.abs(a.pos.x - ox) + Math.abs(a.pos.z - oz) > 5) this.splash.puff(a.pos.x, a.y + 0.05, a.pos.z, 0.9);
      }
    }

    L.viewFor(null);
    // The level's pieces: the owner runs them, the other device is fed their state by the net layer
    L.physics.tick(dt);
    for (const p of L.pieces) p.update(L, dt, t);
    for (const fn of L.tick) fn(L, dt, t);
    this.mod.update?.(L, dt, t);
    L.merger.step();
    // Anybody standing on a platform that moved goes with it
    for (const a of this.actors) {
      if (a.respawn > 0) continue;
      for (const p of L.pieces) {
        if (!p.carries || !p.col || Math.abs(a.y - p.col.h) > 0.3) continue;
        const r = (p.size ? Math.max(p.size[0], p.size[2]) / 2 : p.r || 0.8) + 0.25;
        if (Math.abs(a.pos.x - p.col.x) > r || Math.abs(a.pos.z - p.col.z) > r) continue;
        a.pos.x += p.dx || 0;
        a.pos.z += p.dz || 0;
        if ((p.dy || 0) > 0) a.y += p.dy;
      }
      // Off the edge of the world or into the water: back to the checkpoint. Online each device decides
      // that for its own character only: the other one is drawn from what their device sends, and a
      // moment's disagreement about where they stand must not pop them away on this screen.
      if (this.net && this.net.live && !a.own) continue;
      if (a.y < -8) this.sendBack(a);
      for (const z of this.L.zones) {
        if (a.pos.x < z.x0 || a.pos.x > z.x1 || a.pos.z < z.z0 || a.pos.z > z.z1) continue;
        if (z.below !== undefined ? a.y < z.below : true) this.sendBack(a);
      }
    }

    this.pickups(dt);
    this.beatStep(dt);
    this.marksStep(t);
    this.promptStep(dt);
    this.splash.update(dt);
    this.backView(true, dt);
    this.camStep(dt);
    this.backView(false);
    // Past the far edge of the fog everything is exactly the colour of the sky behind it, so the camera
    // need not look further: whole stretches of the level ahead drop out of the frame's work
    const sc = ctx.scene;
    const far = !globalThis.__sbsFarAll && sc.fog?.isFog && sc.background?.isColor && sc.background.equals(sc.fog.color) ? Math.min(this.camFar0, sc.fog.far + 1) : this.camFar0;
    if (ctx.camera.far !== far) {
      ctx.camera.far = far;
      ctx.camera.updateProjectionMatrix();
    }
    for (const a of this.actors) syncKid(a, dt, t);
    if (this.save$ === undefined) this.save$ = 0;
    this.save$ += dt;
    if (this.save$ > 10) {
      this.save$ = 0;
      this.persist();
    }
  }

  // One character's own movement: the town's walker, jump and double jump, plus the tool
  drive(a, dt) {
    const ctx = this.ctx;
    // On a line, a monorail, a slide: the level moves this character itself (actor.ride = (a, dt) => ...)
    // until it sets actor.ride back to null. The tool still works.
    if (a.ride) {
      a.ride(a, dt);
      a.holding = ctx.input.held('action') || !!this.testHold;
      return this.useTool(a, dt, a.holding);
    }
    const ax = ctx.input.axis();
    const run = ctx.input.held('run');
    const intent = Math.min(1, Math.hypot(ax.x, ax.y));
    if (intent > 0.08) {
      // The stick is read in camera space, so "up" is always away from the player
      faceTo(a, dt, Math.atan2(ax.x, -ax.y), 13, 9);
    }
    stepWalker(a, this.L.physics, Math.sin(a.yaw), Math.cos(a.yaw), intent, run ? 5.4 : 3.9, 14, dt);
    if (ctx.input.pressed('jump')) {
      const kind = tryJump(a, { power: 7.2 });
      if (kind) ctx.sound?.jump?.();
    }
    stepVertical(a, this.L.physics, dt);
    a.holding = ctx.input.held('action') || !!this.testHold; // testHold: the two-page test holds the button
    this.useTool(a, dt, a.holding);
    if (ctx.input.pressed('action')) this.actNear(a);
  }

  // Action beside a lever, an acorn or a box does that instead of the tool, so one button is enough
  actNear(a) {
    let best = null;
    let bestD = Infinity;
    for (const p of this.L.pieces) {
      if (!p.act) continue;
      const d = Math.hypot(p.pos.x - a.pos.x, p.pos.z - a.pos.z);
      if (d > (p.useRange || 1.1) || Math.abs(p.pos.y - a.y) > 1.6) continue;
      if (p.kind === 'carryable' && p.state.held && p.state.held !== this.actors.indexOf(a) + 1) continue;
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) best.act(a, this.L);
    return !!best;
  }

  useTool(a, dt, on) {
    if (!a.tool) return;
    // The frame the button goes down is a press: `tool.press(L, actor)` if the tool has one, and `use` is
    // told so in its fourth argument. Presses are counted, so the other device replays every one of them.
    const pressed = !!on && !a.toolOn;
    if (pressed) {
      a.presses = (a.presses || 0) + 1;
      // where it was pressed: the other device replays a press it missed from here, not from where it
      // draws this character by the time the news arrives (net.js)
      const at = (a.pressAt ||= [0, 0, 0, 0]);
      at[0] = a.pos.x;
      at[1] = a.y;
      at[2] = a.pos.z;
      at[3] = a.yaw;
      a.tool.press?.(this.L, a);
    }
    const did = on && a.tool.use(this.L, a, dt, pressed);
    a.tool.update(this.L, a, dt, this.time, on);
    a.toolOn = !!on;
    if (did && !a.toolSfx) {
      a.toolSfx = 0.5;
      this.ctx.sound?.ui('tick');
    }
    a.toolSfx = Math.max(0, (a.toolSfx || 0) - dt);
    // In the hands: the tool when nothing else is, and the pose says "holding something"
    const carrying = this.L.loose.some((p) => p.state.held === this.actors.indexOf(a) + 1);
    a.kid.hands = carrying || a.tool ? 'carry' : null;
    if (a.tool.model) a.tool.model.visible = !carrying;
  }

  pickups(dt) {
    for (const c of this.L.collects) {
      if (c.got) continue;
      c.mesh.rotation.y += dt * 2.2;
      c.mesh.position.y = c.at[1] + Math.sin(this.time * 2 + c.i) * 0.08;
      for (const a of this.actors) {
        if (Math.hypot(a.pos.x - c.at[0], a.pos.z - c.at[2]) > 0.85 || Math.abs(a.y + 0.5 - c.mesh.position.y) > 1.1) continue;
        c.got = true;
        c.mesh.visible = false;
        this.drops++;
        this.refreshScore();
        this.ctx.sound?.ui('coin');
        this.ctx.fx?.burst(c.mesh.position, ['#9fe3f5', '#ffffff'], 20);
        this.net?.tell('drop', c.i);
        this.persist();
        break;
      }
    }
    for (const c of this.L.checkpoints) {
      c.ring.rotation.z = this.time * 0.8;
      for (const a of this.actors) if (Math.hypot(a.pos.x - c.at[0], a.pos.z - c.at[2]) < c.r && Math.abs(a.y - c.at[1]) < 1.4) this.reachCp(c);
    }
    for (const b of this.L.beats) {
      if (b.done) continue;
      for (const a of this.actors) {
        if (b.who && a.who !== b.who) continue;
        if (Math.hypot(a.pos.x - b.at[0], a.pos.z - b.at[2]) < b.r && Math.abs(a.y - b.at[1]) < 2.4) {
          this.runBeat(b);
          break;
        }
      }
    }
    for (const e of this.L.exits) {
      const near = this.actors.filter((a) => Math.hypot(a.pos.x - e.at[0], a.pos.z - e.at[2]) < e.r && Math.abs(a.y - e.at[1]) < 1.6).length;
      const want = e.needsBoth ? 2 : 1;
      e.pad.material.opacity = 0.55 + 0.45 * (near / want);
      if (near >= want) this.finishChapter();
    }
  }

  marksStep(t) {
    const mine = this.net && this.net.live ? this.actorOf(this.net.mine) : this.me;
    const hold = this.markHold;
    const mesh = this.markMesh;
    let n = 0;
    for (const mk of this.marks) {
      const p = mk.p;
      // A marker shows while the piece still has something to give, and brightens when somebody can reach it
      const noTool = 'tool' in p && !p.tool; // a pooled piece that has no tool yet
      const doneP = noTool || p.assist === false || (p.kind === 'sprout' && p.state.g >= 1) || (p.kind === 'plate' && p.state.down) || (p.kind === 'lever' && p.state.on) || (p.kind === 'bounce' && p.state.o);
      const d = Math.hypot(p.pos.x - mine.pos.x, p.pos.z - mine.pos.z);
      if (doneP || d > 18) continue; // a ring far up the level tells nobody anything
      const near = d < (p.useRange || 1.6) + 0.4;
      hold.position.set(p.pos.x, p.pos.y + (p.kind === 'plate' ? 0.16 : 0.1), p.pos.z);
      hold.rotation.set(Math.PI / 2, 0, t * (near ? 1.6 : 0.5));
      hold.scale.setScalar((near ? 1.15 : 0.9) + Math.sin(t * 3 + p.pos.x) * 0.05);
      hold.updateMatrix();
      mesh.setMatrixAt(n++, hold.matrix);
    }
    mesh.count = n;
    if (n) mesh.instanceMatrix.needsUpdate = true;
  }

  // ------------------------------------------------------------------ the camera
  // One camera for the pair. It sits behind the middle of them and pulls back as they part. Three more
  // rules keep it honest:
  //   - sight: if something stands between it and one of the two, it climbs until it looks over the top
  //     (colliders are columns, so this is arithmetic, not a ray cast). What it cannot look over shows the
  //     hidden one as a soft ring drawn through it.
  //   - frame: both are kept inside the picture, and on a phone clear of the stick and the buttons; when
  //     one drifts out, it pulls back a little more.
  //   - it is never inside a collider itself.
  // All of it is eased: the picture never moves by a rule from one frame to the next.
  // How steeply the camera must look down for its line to this character to clear what stands between
  // (`foot`: the height they count as standing at; the camera passes their footing, so a hop or a fall
  // does not change what is in the way)
  sightSlope(a, cx, cz, foot = a.y) {
    const px = a.pos.x;
    const pz = a.pos.z;
    const chest = foot + 0.9;
    let dx = cx - px;
    let dz = cz - pz;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) return 0;
    dx /= len;
    dz /= len;
    let need = 0;
    const list = this.L.physics.colliders;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c.see) continue; // a level may mark a collider the camera should look straight through
      const top = c.top ?? c.h ?? chest + 2.2; // a wall with no height: about as tall as a door
      if (top < chest + 0.1) continue;
      let d0;
      if (c.type === 'circle') {
        const ox = c.x - px;
        const oz = c.z - pz;
        const along = ox * dx + oz * dz;
        if (along < 0 || along > len + c.r) continue;
        const off2 = ox * ox + oz * oz - along * along;
        if (off2 > c.r * c.r) continue;
        d0 = along - Math.sqrt(c.r * c.r - off2);
      } else {
        let t0 = -1e9;
        let t1 = 1e9;
        if (Math.abs(dx) < 1e-5) {
          if (Math.abs(px - c.x) > c.hw) continue;
        } else {
          const u = (c.x - c.hw - px) / dx;
          const v = (c.x + c.hw - px) / dx;
          t0 = Math.max(t0, Math.min(u, v));
          t1 = Math.min(t1, Math.max(u, v));
        }
        if (Math.abs(dz) < 1e-5) {
          if (Math.abs(pz - c.z) > c.hd) continue;
        } else {
          const u = (c.z - c.hd - pz) / dz;
          const v = (c.z + c.hd - pz) / dz;
          t0 = Math.max(t0, Math.min(u, v));
          t1 = Math.min(t1, Math.max(u, v));
        }
        if (t1 < t0 || t1 < 0 || t0 > len) continue;
        d0 = t0;
      }
      if (d0 < 0.05) continue; // standing on it or in its footprint
      const s = (Math.min(top, chest + 6) - chest + 0.3) / Math.max(d0, 0.2);
      if (s > need) need = s;
    }
    return need;
  }

  // The rings that show a hidden character through whatever hides them
  halos() {
    if (this.halo) return this.halo;
    this.haloGeo = new THREE.RingGeometry(0.34, 0.46, 24);
    this.halo = this.actors.map((a) => {
      const mat = new THREE.MeshBasicMaterial({ color: a.who === 'roji' ? '#ff9fc4' : '#8fc6f2', transparent: true, opacity: 0, depthTest: false, depthWrite: false });
      const m = new THREE.Mesh(this.haloGeo, mat);
      m.renderOrder = 999;
      m.visible = false;
      m.frustumCulled = false;
      this.L.add(m);
      return m;
    });
    return this.halo;
  }

  camStep(dt) {
    const a = this.actors[0];
    const b = this.actors[1];
    const cam = this.ctx.camera;
    const lead = this.net && this.net.live ? this.actorOf(this.net.mine) : this.me;
    const c = this.cam;
    const view = this.mod.camera || {};
    // Where each of the two counts as standing. Somebody on their way back to a flag keeps the height they
    // were last seen at until they land there, and a hop does not count: the footing is the height they last stood
    // at, followed down a fall (2.5 m at most, not into the pit) and up only past a high bounce.
    for (let i = 0; i < 2; i++) {
      const p = this.actors[i];
      const k = i ? c.B : c.A;
      k.x = p.pos.x;
      k.z = p.pos.z;
      if (p.respawn > 0 && c.live) continue; // (their height waits for the landing; where they are may travel meanwhile)
      if (!c.live || p.y <= p.ground + 0.02) k.f = k.stood = p.y;
      else k.f = Math.max(k.stood - 2.5, Math.min(k.f, p.y), p.y - 2.4);
    }
    const A = c.A;
    const B = c.B;
    const L1 = lead === a ? A : B;
    // A little room ahead of the one who leads: the view leans the way they walk, and takes its time
    const run = lead.respawn > 0 ? 0 : Math.hypot(lead.vel.x, lead.vel.z);
    // (0.65 s of their walk, 2.8 m at most: the spring trails by 0.29 s of it and the partner behind holds
    // the view back a little, so at a steady walk they sit about a metre behind the middle, with the wider
    // half of the picture in front of them)
    const lk = run > 2.8 / 0.65 ? 2.8 / run : 0.65;
    c.ax = damp(c.ax, lead.respawn > 0 ? 0 : lead.vel.x * lk, 2.4, dt);
    c.az = damp(c.az, lead.respawn > 0 ? 0 : lead.vel.z * lk, 2.4, dt);
    let gx = (A.x + B.x) / 2 * 0.45 + L1.x * 0.55 + c.ax;
    let gz = (A.z + B.z) / 2 * 0.45 + L1.z * 0.55 + c.az;
    let gy = (A.f + B.f) * 0.5;
    const sep = Math.hypot(A.x - B.x, A.z - B.z);
    // A beat may hold the camera on what just happened: it leans toward that point without letting go of
    // the two, who can still walk
    let far = 0;
    if (this.beatCam) {
      const p = this.beatCam;
      const d = Math.hypot(p[0] - gx, p[2] - gz);
      const k = d < 14 ? 0.5 : 0.25;
      gx += (p[0] - gx) * k;
      gz += (p[2] - gz) * k;
      gy += (p[1] - gy) * k;
      far = d * k;
    }
    // A cut only where there is nothing to glide from: the first frame, or the two set down far away
    const cut = !c.live || (this.camSnap && Math.hypot(gx - c.mx, gy - c.my, gz - c.mz) > 30);
    this.camSnap = false;
    if (cut) {
      c.live = true;
      c.mx = c.gx = gx;
      c.my = c.gy = gy;
      c.mz = c.gz = gz;
      c.sep = sep;
      c.far = far;
      c.pull = c.pl = 0;
      c.vmx = c.vmy = c.vmz = c.vsep = c.vfar = c.vpl = c.vlift = c.vrise = c.vin = 0;
      c.fresh = true; // the sight lift and the collider rule start where they are worked out below
    }
    // The point the camera hangs from follows the two on a critically damped spring, each frame solved
    // exactly, toward where its goal was in the middle of the frame: the same walk draws the same path at
    // 30, 60 and 120 frames a second, and a goal that jumps (a swap, a flag, the partner set down beside
    // the player) is glided to, never copied. Everything that shapes the view is eased the same way.
    // (The goal itself travels at 12 m/s at most, 9 up and down, or half as fast again as the one who leads
    // is carried: a flag far behind or a beat's point is panned to, not whipped to.)
    const sp = Math.max(12, Math.min(40, (Math.hypot(L1.x - c.px, L1.z - c.pz) / Math.max(dt, 1e-4)) * 1.5)) * dt;
    c.px = L1.x;
    c.pz = L1.z;
    const hx = gx - c.gx;
    const hz = gz - c.gz;
    const hd = Math.hypot(hx, hz);
    const hk = hd > sp ? sp / hd : 1;
    const sx = c.gx + hx * hk;
    const sz = c.gz + hz * hk;
    const sy = c.gy + clamp(gy - c.gy, -9 * dt, 9 * dt);
    glide(c, 'mx', 'vmx', (c.gx + sx) / 2, 7, dt);
    glide(c, 'my', 'vmy', (c.gy + sy) / 2, 4.5, dt);
    glide(c, 'mz', 'vmz', (c.gz + sz) / 2, 7, dt);
    c.gx = sx;
    c.gy = sy;
    c.gz = sz;
    glide(c, 'sep', 'vsep', sep, 2.6, dt); // the partner stopping and starting does not make the view breathe
    glide(c, 'far', 'vfar', far, 3, dt);
    glide(c, 'pl', 'vpl', c.pull, 3, dt);
    let back = (view.back ?? 9.5) + c.sep * 0.42 + c.pl + c.far * 0.9;
    let high = (view.height ?? 6.4) + c.sep * 0.2 + c.pl * 0.66 + c.far * 0.55;
    // Sight: climb until the line to each of them clears what is in the way
    const CAP = 2.3; // about 66 degrees: steeper than this stops reading as a side view
    const base = high / back;
    // Only for what stays in the way: the one who leads hidden for a third of a second, the other for a
    // full second. Walking past a trunk, a hop, a fall or the partner cutting behind a post does not swing
    // the view; the ring shows them meanwhile.
    const sa = this.sightSlope(a, c.mx, c.mz + back, A.f);
    const sb = this.sightSlope(b, c.mx, c.mz + back, B.f);
    const na = a.respawn > 0 ? 0 : Math.min(CAP, sa) - base;
    const nb = b.respawn > 0 ? 0 : Math.min(CAP, sb) - base;
    A.hid = na > 0.02 ? A.hid + dt : 0;
    B.hid = nb > 0.02 ? B.hid + dt : 0;
    const want = Math.max(0, A.hid > (lead === a ? 0.33 : 1) ? na : 0, B.hid > (lead === b ? 0.33 : 1) ? nb : 0);
    // (what the sight asks for comes and goes in steps as things pass the line: it is eased twice)
    if (c.fresh) c.lift = c.wl = Math.max(0, na, nb);
    else {
      c.wl = damp(c.wl, want, 6, dt);
      glide(c, 'lift', 'vlift', c.wl, c.wl > c.lift ? 2.6 : 1.5, dt);
    }
    // (applied at any size: it used to start at a threshold, which moved the camera 10 cm in one frame)
    const dist = Math.hypot(back, high);
    const ang = Math.atan(base + c.lift);
    back = dist * Math.cos(ang);
    high = dist * Math.sin(ang);
    // On a phone the pair sits a little higher in the picture, clear of the thumbs
    c.lx = c.mx;
    c.ly = c.my + (this.touch ? 0.1 : 0.9);
    c.lz = c.mz;
    // Never inside a collider: over its top when it has one within reach, else toward the pair until it
    // is out. How far over and how far in are worked out for where the camera would hang, and eased:
    // the camera is never moved by the rule from one frame to the next (it used to be, there and back).
    // A wall with no height is as tall as a door, as it is for the line of sight.
    let px = c.mx;
    let py = c.my + high;
    let pz = c.mz + back;
    let inK = 1;
    const list = this.L.physics.colliders;
    const door = c.my + 3.1;
    for (let n = 0; n < 6; n++) {
      let hit = null;
      for (let i = 0; i < list.length; i++) {
        const k = list[i];
        const top = k.top ?? k.h ?? door;
        if (top < py - 0.5) continue;
        const inside = k.type === 'circle' ? Math.hypot(px - k.x, pz - k.z) < k.r + 0.5 : Math.abs(px - k.x) < k.hw + 0.5 && Math.abs(pz - k.z) < k.hd + 0.5;
        if (inside) {
          hit = k;
          break;
        }
      }
      if (!hit) break;
      const top = hit.top ?? hit.h ?? door;
      if (top < py + 8) py = top + 0.9;
      else {
        px += (c.lx - px) * 0.15;
        pz += (c.lz - pz) * 0.15;
        inK *= 0.85;
      }
    }
    const rise = py - (c.my + high);
    if (c.fresh) {
      c.fresh = false;
      c.rise = c.wr = rise;
      c.in = c.wi = 1 - inK;
    } else {
      c.wr = damp(c.wr, rise, 8, dt);
      c.wi = damp(c.wi, 1 - inK, 8, dt);
      glide(c, 'rise', 'vrise', c.wr, c.wr > c.rise ? 3.5 : 1.8, dt);
      glide(c, 'in', 'vin', c.wi, c.wi > c.in ? 6 : 1.8, dt);
    }
    c.x = c.mx;
    c.y = c.my + high + c.rise;
    c.z = c.mz + back;
    if (c.in > 0) {
      c.x += (c.lx - c.x) * c.in;
      c.z += (c.lz - c.z) * c.in;
    }
    cam.position.set(c.x, c.y, c.z);
    cam.lookAt(c.lx, c.ly, c.lz);
    this.env?.follow?.(V.set(c.lx, c.ly, c.lz));
    // Frame: where each of them lands in the picture decides whether to pull back. Between "out" and
    // "snug" lies a band where the pull-back holds, on every edge (the thumbs' corners too), so it settles
    // instead of hunting.
    cam.updateMatrixWorld();
    let out = false;
    let snug = true;
    const halo = this.halos();
    for (let i = 0; i < 2; i++) {
      const p = this.actors[i];
      const k = i ? B : A;
      V.set(k.x, (p.respawn > 0 ? k.f : p.y) + 0.8, k.z).project(cam);
      const ax = Math.abs(V.x);
      const floor = this.touch ? (ax > 0.42 ? -0.12 : -0.66) : -0.8;
      const floorSnug = this.touch ? (ax > 0.34 ? 0.04 : -0.5) : -0.64;
      if (ax > 0.86 || V.y > 0.82 || V.y < floor || V.z > 1) out = true;
      if (ax > 0.7 || V.y > 0.66 || V.y < floorSnug) snug = false;
      // Hidden behind something the camera could not look over: a ring through it
      const hid = (i ? sb : sa) > CAP + 0.2 && !(p.respawn > 0);
      const h = halo[i];
      h.material.opacity = damp(h.material.opacity, hid ? 0.9 : 0, 8, dt);
      h.visible = h.material.opacity > 0.03;
      if (h.visible) {
        h.position.set(p.pos.x, p.y + 0.8, p.pos.z);
        h.quaternion.copy(cam.quaternion);
      }
    }
    c.pull = clamp(c.pull + (out ? dt * 7 : snug ? -dt * 1.6 : 0), 0, 16);
  }

  dispose() {
    window.removeEventListener('keydown', this.onKey);
    clearTimeout(this.sayT);
    this.say$?.remove();
    this.css$?.remove();
    this.mod.dispose?.(this.L);
    for (const a of this.actors) a.tool?.dispose?.();
    this.cpMat$?.dispose();
    this.splash?.dispose();
    this.haloGeo?.dispose();
    for (const h of this.halo || []) h.material.dispose();
    this.markGeo?.dispose();
    this.markMat?.dispose();
    this.L?.dispose();
  }
}
