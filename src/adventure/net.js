// Side by Side online: two players in the game's own room, one character each.
//
// Who decides what:
//   - each device is the authority for its own character, and sends where it is about twelve times a
//     second (ctx.online.share); the other device draws it about 120 ms behind, blended, the same way the
//     coaster and the parade draw the other player
//   - one device is the authority for the level's pieces (the "owner"): the session's host while both are
//     here, and whoever is left when the other is not. It sends the state of the pieces that changed, and
//     the other device feeds them straight into the pieces, so what opens, grows and moves is the same on
//     both screens
//   - the device that does not own the pieces asks the owner to flip a lever or pick up an acorn
//
// Arriving late, reloading, leaving and coming back. The room starts a new session whenever somebody
// opens the game again, and the one who stayed is restarted into it. So the state of a chapter cannot
// live in a session: it lives in the copy that has been running longest.
//   - each copy says `hi` with how long its run of the chapter has been going
//   - the older copy answers with `sync` (the flag reached, what was found, the lines already said, the
//     clock, where the newcomer's character stands) and with every piece, forced (`pcsf`), whoever owns them
//   - the copy that stayed carries its run across the restart (keep() and the carry below), so "older"
//     survives the room swapping who is host
// The moment the partner is not here, `live` goes false and the engine hands their character to the
// follower, so the chapter can still be finished alone.

import { Follow } from '../arena/coop/kit.js';

const R2 = (v) => Math.round(v * 100) / 100;
const PIECES_EVERY = 0.16; // seconds between two piece updates
const MAX_PIECES = 6; // per message, so one message stays well inside the 760-character limit
const CARRY_MS = 180000; // a run carried across a restart is good for this long

// What a copy that is being restarted keeps of its run: see keep() and Net.start
let CARRY = null;

// Called when a running chapter is taken down while in a room (src/arena/sidebyside.js)
export function keep(adv, net) {
  if (!adv || !adv.L || adv.done || !net) return;
  const pcs = {};
  for (const p of adv.L.pieces) pcs[p.id] = { ...p.state };
  const pos = {};
  for (const a of adv.actors) pos[a.who] = [R2(a.pos.x), R2(a.y), R2(a.pos.z), R2(a.yaw)];
  CARRY = { ch: adv.mod.id, at: Date.now(), age: net.age(), pcs, pos, ...adv.syncState() };
}

export class Net {
  constructor(ctx, host) {
    this.ctx = ctx;
    this.host = host;
    this.on = ctx.online;
    this.mine = this.on.me;
    this.follow = new Follow({ delay: 120, angles: ['w'] });
    this.offs = [];
    this.t = 0;
    this.shareT = 0;
    this.sent = new Map(); // piece id -> the state last sent, so only changes go out
    this.ids = new Map();
    this.age0 = 0;
    this.born = performance.now();
    this.pushing = false; // sending every piece, forced, to a copy younger than this one
    this.guard = 0; // seconds left in which this copy does not take the owner's pieces (it has a carried run to hand over)
    this.wasLive = false;
    this.heard = false;
    this.hiT = 0;
    this.hiN = 0;
    this.log = []; // the last few things that happened, for the two-page test
  }

  get live() {
    return !!this.on.inRoom && this.on.partnerHere;
  }
  get owner() {
    return !this.on.inRoom || this.on.isHost || !this.on.partnerHere;
  }
  age() {
    return this.age0 + (performance.now() - this.born) / 1000;
  }
  note(s) {
    this.log.push(`${this.age().toFixed(1)} ${s}`);
    if (this.log.length > 30) this.log.shift();
  }

  start(L) {
    this.L = L;
    const host = this.host;
    for (const p of L.pieces) this.ids.set(p.id, p);
    // A run carried across a restart: put it back before anything is sent
    const c = CARRY;
    CARRY = null;
    if (c && c.ch === host.mod.id && Date.now() - c.at < CARRY_MS) {
      this.age0 = c.age;
      for (const [id, st] of Object.entries(c.pcs)) {
        const p = this.ids.get(id);
        if (p) Object.assign(p.state, st);
      }
      host.applySync(c);
      for (const a of host.actors) {
        const at = c.pos[a.who];
        if (at) host.place(a, at);
      }
      this.guard = 20;
      this.note('carried run restored');
    }
    const feed = (d) => {
      for (const [id, st] of Object.entries(d)) {
        const p = this.ids.get(id);
        if (p) Object.assign(p.state, st);
      }
    };
    // The owner's piece states
    this.offs.push(this.on.on('pcs', (d) => !this.owner && !this.pushing && this.guard <= 0 && d && feed(d)));
    // Every piece from the copy that has been running longest: taken whoever owns the pieces
    this.offs.push(
      this.on.on('pcsf', (d) => {
        if (!d || this.pushing) return;
        feed(d);
        for (const id of Object.keys(d)) this.sent.delete(id);
      }),
    );
    // The other copy asking the owner to flip a lever or take an acorn
    this.offs.push(
      this.on.on('ask', (d) => {
        if (!this.owner || !d) return;
        const p = this.ids.get(d.id);
        if (!p || !p.act) return;
        const a = host.actors[(d.n || 1) - 1] || host.actors[0];
        p.act(a, L);
      }),
    );
    // Collectibles and checkpoints: both sides keep the same picture of what was found
    this.offs.push(
      this.on.on('drop', (i) => {
        const c2 = L.collects[i];
        if (!c2 || c2.got) return;
        c2.got = true;
        c2.mesh.visible = false;
        host.drops++;
        host.refreshScore();
      }),
    );
    this.offs.push(
      this.on.on('cp', (i) => {
        const c2 = L.checkpoints[i];
        if (c2) host.reachCp(c2, true);
      }),
    );
    // Who has been here longest hands the chapter to the other
    this.offs.push(
      this.on.on('hi', (d) => {
        if (!d || d.c !== host.mod.id) return;
        const mine = this.age();
        this.heard = true;
        this.heardAt = performance.now();
        const older = mine > d.a + 0.5 || (Math.abs(mine - d.a) <= 0.5 && this.on.isHost);
        this.note(`hi from ${d.a} (mine ${mine.toFixed(1)}) ${older ? 'I hand over' : 'I take'}`);
        if (older && !this.pushing && performance.now() - (this.gaveAt || -1e9) > 4000) this.handOver();
        else if (!older) this.guard = 0;
      }),
    );
    this.offs.push(
      this.on.on('sync', (d) => {
        if (!d) return;
        this.note(`sync cp ${d.cp} drops ${(d.d || []).length} age ${d.g}`);
        host.applySync(d);
        const a = host.actorOf(this.mine);
        if (a && Array.isArray(d.p)) host.place(a, d.p);
        const m = host.actorOf(this.on.partner);
        if (m && Array.isArray(d.q)) host.place(m, d.q);
        if (Number.isFinite(d.g)) this.age0 += d.g - this.age();
        this.guard = 0;
      }),
    );
    // The copy that handed over was not listening to the owner meanwhile: it asks for the pieces again
    this.offs.push(this.on.on('want', () => this.sent.clear()));
    return this;
  }

  hi() {
    this.on.send('hi', { c: this.host.mod.id, a: R2(this.age()) });
  }

  // Give the whole chapter, as it stands here, to the other copy
  handOver() {
    const host = this.host;
    const them = host.actorOf(this.on.partner);
    const me = host.actorOf(this.mine);
    const at = (a) => [R2(a.pos.x), R2(a.y), R2(a.pos.z), R2(a.yaw)];
    // Where their character stood before their own copy began to move it (the follower left it there)
    this.on.send('sync', { ...host.syncState(), g: R2(this.age()), p: this.left || (them ? at(them) : null), q: me ? at(me) : null });
    this.left = null;
    this.sent.clear();
    this.gaveAt = performance.now();
    this.pushing = true;
    this.guard = 0;
    this.t = PIECES_EVERY;
  }

  tell(type, data) {
    this.on.send(type, data);
  }

  // A request to act on a piece the other copy owns
  ask(kind, id, n = 1) {
    this.on.send('ask', { id, n });
    return true;
  }

  // Once a frame: send our own character, and the pieces that changed (the owner, or a copy handing over)
  push(dt) {
    const host = this.host;
    const live = this.live;
    if (live && !this.wasLive) {
      this.follow = new Follow({ delay: 120, angles: ['w'] }); // nothing stale from before they left
      this.heard = performance.now() - (this.heardAt || -1e9) < 5000;
      this.hiT = 0;
      this.hiN = 0;
      this.note('partner here');
      if (host.playing !== this.mine) host.become(this.mine);
    } else if (!live && this.wasLive) {
      this.pushing = false;
      this.note('partner gone');
      host.partnerLeft?.();
    }
    this.wasLive = live;
    if (!live) {
      const m = host.actorOf(this.on.partner);
      if (m) {
        const l = (this.left ||= [0, 0, 0, 0]);
        l[0] = R2(m.pos.x);
        l[1] = R2(m.y);
        l[2] = R2(m.pos.z);
        l[3] = R2(m.yaw);
      }
    }
    // Say hi until the other copy has said it too (its game may still have been loading the first time)
    if (live && (!this.heard || this.hiN < 1) && this.hiN < 6 && (this.hiT -= dt) <= 0) {
      this.hiT = 2;
      this.hiN++;
      this.hi();
    }
    if (this.guard > 0 && live) this.guard -= dt;
    const a = host.actorOf(this.mine);
    if (!a) return;
    this.t += dt;
    // Our own character, about twelve times a second (the room writes no faster than that anyway)
    if ((this.shareT -= dt) <= 0) {
      this.shareT = 0.08;
      this.on.share({ x: R2(a.pos.x), y: R2(a.y), z: R2(a.pos.z), w: R2(a.yaw), s: R2(a.speed), t: a.toolOn ? 1 : 0, h: a.holding ? 1 : 0, at: this.on.now() });
    }
    if (!live || (!this.owner && !this.pushing) || this.t < PIECES_EVERY) return;
    this.t = 0;
    const out = {};
    let n = 0;
    for (const p of this.L.pieces) {
      const now = JSON.stringify(p.state);
      if (this.sent.get(p.id) === now) continue;
      const small = {};
      for (const [k, v] of Object.entries(p.state)) small[k] = typeof v === 'number' ? R2(v) : v;
      out[p.id] = small;
      this.sent.set(p.id, now);
      if (++n >= MAX_PIECES) break;
    }
    if (n) this.on.send(this.pushing ? 'pcsf' : 'pcs', out);
    else if (this.pushing) {
      this.pushing = false;
      this.note('handed over');
      if (!this.owner) this.on.send('want', null);
    }
  }

  // Draw the other player's character from what their device sent, a little behind, blended
  apply(a, dt) {
    const s = this.on.partnerState;
    if (s && Number.isFinite(s.at)) this.follow.push(s);
    const v = this.follow.sample(this.on.now());
    if (!v) return this.host.useTool(a, dt, false);
    a.pos.x = v.x;
    a.pos.z = v.z;
    a.y = v.y;
    a.ground = v.y;
    a.yaw = v.w;
    a.speed = v.s || 0;
    a.holding = !!v.h;
    this.host.useTool(a, dt, !!v.t);
  }

  stop() {
    for (const f of this.offs) f();
    this.offs.length = 0;
  }
}
