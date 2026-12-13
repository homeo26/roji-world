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
const R4 = (v) => Math.round(v * 10000) / 10000; // a piece's numbers: a ride 60 m long moves 6 mm a step, not 60 cm
const MSG_ROOM = 620; // characters of pieces in one message (the room refuses a message over 760)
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
    this.gliding = new Set(); // pieces on their way to a number the owner sent
    this.cols = new Map(); // platform colliders by their build number, for riders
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
    // What the owner sent goes into the pieces. A number a piece calls `smooth` (how far along a ride is,
    // how far a plank has tipped) is not jumped to: it is an aim the piece glides to, so a platform fed
    // six times a second still moves every frame on this screen. A big step (a reset) is taken at once.
    const feed = (d, forced = false) => {
      for (const [id, st] of Object.entries(d)) {
        const p = this.ids.get(id);
        if (!p) continue;
        const sm = !forced && p.smooth;
        (this.fed ||= new Map()).set(id, st); // what the owner last said, to notice what this copy changed on its own
        if (!sm) {
          Object.assign(p.state, st);
          if (p.aim) p.aim = null;
          continue;
        }
        for (const k in st) {
          const v = st[k];
          if (typeof v === 'number' && sm[k] !== undefined && Math.abs(v - p.state[k]) < sm[k]) {
            (p.aim ||= {})[k] = v;
            this.gliding.add(p);
          } else {
            p.state[k] = v;
            if (p.aim) delete p.aim[k];
          }
        }
      }
    };
    // The owner's piece states
    this.offs.push(this.on.on('pcs', (d) => !this.owner && !this.pushing && this.guard <= 0 && d && feed(d)));
    // Every piece from the copy that has been running longest: taken whoever owns the pieces
    this.offs.push(
      this.on.on('pcsf', (d) => {
        if (!d || this.pushing) return;
        feed(d, true);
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
    // One play clock for the two: a device that dropped frames (its clock only counts a twentieth of a
    // second for a long frame) falls behind, and then a rule keyed on the clock (the tap's drops, a beat)
    // is at another moment on each screen and the two result cards show different times. The later clock
    // wins; a clock never goes back.
    this.offs.push(
      this.on.on('clk', (t) => {
        if (Number.isFinite(t) && t > host.time + 0.25 && t - host.time < 900) host.time = t + 0.1;
      }),
    );
    // The other device saw the two reach the end: this one ends too, with the same time on its card
    this.offs.push(
      this.on.on('fin', (t) => {
        if (host.done) return;
        // their time, also when this clock is a moment ahead: the two cards say the same minutes and seconds
        if (Number.isFinite(t) && (Math.abs(t - host.time) < 3 || (t > host.time && t - host.time < 900))) host.time = t;
        host.finishChapter(true);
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
    // A rule on the other device caught this device's own character (a live cable, a paw): back to the flag
    this.offs.push(
      this.on.on('back', () => {
        const a = host.actorOf(this.mine);
        // not twice for one fall: this device may have sent them back itself a moment ago
        if (a && host.time - (this.backAt ?? -9) > 1.2) host.sendBack(a);
      }),
    );
    // A line the owner's level said, and the other player pressing Call
    this.offs.push(this.on.on('say', (d) => Array.isArray(d) && typeof d[1] === 'string' && !this.lineUp(d[0], d[1]) && host.say(d[0], d[1], d[2] || undefined)));
    this.offs.push(
      this.on.on('call', () => {
        host.say(this.on.partner, 'Over here!', 1600);
        this.ctx.sound?.ui('tick');
      }),
    );
    // The copy that handed over was not listening to the owner meanwhile: it asks for the pieces again
    // ... or for a few of them by name: the ones its own tool has just been used on (see push)
    this.offs.push(
      this.on.on('want', (d) => {
        if (Array.isArray(d)) for (const id of d) this.sent.delete(id);
        else this.sent.clear();
      }),
    );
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
    // The pieces gliding to what the owner sent; the day this copy owns them itself, they stay where they are
    if (this.gliding.size) {
      const k = 1 - Math.exp(-dt * 16);
      for (const p of this.gliding) {
        let left = 0;
        if (!this.owner && p.aim) {
          for (const key in p.aim) {
            const d = p.aim[key] - p.state[key];
            if (Math.abs(d) < 1e-4) p.state[key] = p.aim[key];
            else {
              p.state[key] += d * k;
              left++;
            }
          }
        } else p.aim = null;
        if (!left) this.gliding.delete(p);
      }
    }
    if (live && (this.clkT = (this.clkT || 0) - dt) <= 0) {
      this.clkT = 2;
      this.tell('clk', R2(host.time));
    }
    const a = host.actorOf(this.mine);
    if (!a) return;
    if (a.respawn > 0) this.backAt = host.time;
    this.t += dt;
    // Our own character, about twelve times a second (the room writes no faster than that anyway)
    if ((this.shareT -= dt) <= 0) {
      this.shareT = 0.08;
      // Standing on something that moves (a raft, a sled, a seed in the wind): say which, and where on it.
      // The other screen then draws this character on its own copy of that platform, so nobody is seen
      // trailing behind their ride by the delay of the room.
      const c = this.rideOf(a);
      const s = (this.out ||= { x: 0, y: 0, z: 0, w: 0, s: 0, t: 0, h: 0, n: '', m: '', c: '', rx: 0, ry: 0, rz: 0, at: 0 });
      s.x = R2(a.pos.x);
      s.y = R2(a.y);
      s.z = R2(a.pos.z);
      s.w = R2(a.yaw);
      s.s = R2(a.speed);
      s.t = a.toolOn ? 1 : 0;
      s.h = a.holding ? 1 : 0;
      s.n = `p${a.presses || 0}`; // how often the tool button has gone down (a word, so it is not blended)
      // ... and where the last press was made (a word too, written again only when there is a new press)
      if (this.pressN !== (a.presses || 0)) {
        this.pressN = a.presses || 0;
        const q = a.pressAt;
        this.pressWord = q ? `m${R2(q[0])},${R2(q[1])},${R2(q[2])},${R2(q[3])}` : '';
      }
      s.m = this.pressWord || '';
      s.c = c ? `c${c.sid}` : '';
      s.rx = c ? R2(a.pos.x - c.x) : 0;
      s.ry = c ? R2(a.y - c.h) : 0;
      s.rz = c ? R2(a.pos.z - c.z) : 0;
      s.at = this.on.now();
      this.on.share({ ...s });
    }
    // This copy does not own the pieces, but its own tool changes them here at once (so the spray feels
    // instant) and on the owner a moment later, from what the owner sees of this character. The two can
    // disagree (the edge of the tool's reach, a respawn in between), and the owner only sends what
    // changes. So while the tool is on, and once more after it stops, ask the owner for the truth about
    // the pieces in reach.
    if (live && !this.owner && !this.pushing) {
      this.askAround(a, 'askMine', dt);
      // The partner's tool is played here from where this screen draws them, a moment behind and a little
      // off: a pulse at the edge of its ring can light a step on this copy that the owner's never lit, and
      // the owner, whose step did not change, would never say so. Ask about those pieces as well.
      const m = host.actorOf(this.on.partner);
      if (m) this.askAround(m, 'askTheirs', dt);
    }
    if (!live || (!this.owner && !this.pushing) || this.t < PIECES_EVERY) return;
    this.t = 0;
    const out = {};
    let n = 0;
    let room = MSG_ROOM;
    const ps = this.L.pieces;
    // Every second and a half a few pieces are sent again whether they changed or not, in turn, so
    // anything the other copy got wrong on its own is put right within a quarter of a minute
    if (!this.pushing && (this.beatT = (this.beatT || 0) + PIECES_EVERY) > 1.5) {
      this.beatT = 0;
      for (let i = 0; i < 4 && ps.length; i++) this.sent.delete(ps[(this.beatI = ((this.beatI || 0) + 1) % ps.length)].id);
    }
    // In turn, from where the last message stopped: a chapter with many things moving at once must not
    // starve the pieces at the end of its list
    const from = this.scanI || 0;
    for (let j = 0; j < ps.length; j++) {
      const p = ps[(from + j) % ps.length];
      const now = JSON.stringify(p.state);
      if (this.sent.get(p.id) === now) continue;
      const small = {};
      for (const [k, v] of Object.entries(p.state)) small[k] = typeof v === 'number' ? R4(v) : v;
      // One message stays inside what the room takes: a piece that does not fit goes in the next one
      const size = JSON.stringify(small).length + p.id.length + 4;
      if (n && size > room) continue;
      room -= size;
      out[p.id] = small;
      this.sent.set(p.id, now);
      if (++n >= MAX_PIECES) {
        this.scanI = (from + j + 1) % ps.length;
        break;
      }
    }
    if (n < MAX_PIECES) this.scanI = 0;
    if (n) this.on.send(this.pushing ? 'pcsf' : 'pcs', out);
    // A hand-over is over once every piece has gone once. A chapter with a clock among its pieces always
    // has something new to send, and waiting for a quiet moment kept it handing over for good (no beat).
    if (this.pushing && (!n || this.sent.size >= ps.length)) {
      this.pushing = false;
      this.note('handed over');
      if (!this.owner) this.on.send('want', null);
    }
  }

  // While a character's tool is on (every second), and once half a second after it stops, ask the owner
  // for the truth about the pieces in its reach
  askAround(a, key, dt) {
    const q = (this[key] ||= { was: false, t: 0 });
    if (a.toolOn) {
      q.was = true;
      q.t += dt;
    } else if (q.was) {
      q.was = false;
      q.t = 0.5; // half a second after letting go, when the owner has seen the end of it
    }
    if (!((a.toolOn && q.t > 1) || (!a.toolOn && q.t > 0 && (q.t += dt) > 1))) return;
    q.t = 0;
    const reach = ((a.tool && a.tool.range) || 3) + 2.5;
    const ids = [];
    for (const p of this.L.pieces) {
      if (!('tool' in p) || ids.length >= 12) continue;
      const r = Math.min(reach, (p.useRange || reach) + 2.5);
      // in reach of where they stand, or of where they last pressed: a line that carried them off the
      // moment they shot it is asked about too
      const q = a.pressAt;
      if (Math.hypot(p.pos.x - a.pos.x, p.pos.z - a.pos.z) < r || (q && Math.hypot(p.pos.x - q[0], p.pos.z - q[2]) < r)) ids.push(p.id);
    }
    // ... and about any piece this copy has changed on its own since the owner last spoke of it (a toggle
    // played twice, a recorded ghost): not the numbers that glide, and not more than a few at a time
    if (this.fed) {
      for (const [id, st] of this.fed) {
        if (ids.length >= 16) break;
        const p = this.ids.get(id);
        if (!p || ids.includes(id)) continue;
        for (const k in st) {
          if (p.smooth && p.smooth[k] !== undefined) continue;
          const v = st[k];
          const w = p.state[k];
          if (typeof v === 'number' && typeof w === 'number' ? Math.abs(v - w) > 0.05 : v !== w) {
            ids.push(id);
            break;
          }
        }
      }
    }
    if (ids.length) this.on.send('want', ids);
  }

  // A rule of the level has just stood the other player's character somewhere (the wish that shrinks the
  // two, a throw that lands them, a flag after a reload). Their own device does the same a moment earlier
  // or later, so what it sends still says the old place for a moment: without this they are seen popping
  // back there and out again. Keep them where the rule put them until their device says so too.
  // Has this line just been said here (by this device's own copy of the rule, or by the owner's)? Marks it.
  lineUp(who, text) {
    const said = (this.lines ||= new Map());
    const key = `${who}|${text}`;
    const now = this.host.time;
    const was = said.get(key);
    if (was !== undefined && now - was < 8 && now >= was) return true;
    said.set(key, now);
    if (said.size > 60) said.delete(said.keys().next().value);
    return false;
  }

  there(a, x, z) {
    return this.live && a.who !== this.mine && !!this.follow?.latest && Math.hypot(a.pos.x - x, a.pos.z - z) < 6;
  }

  placed(a) {
    if (!this.live || a.who === this.mine) return;
    const h = (this.held ||= { x: 0, y: 0, z: 0, until: 0 });
    h.x = a.pos.x;
    h.y = a.y;
    h.z = a.pos.z;
    h.until = performance.now() + 3500;
  }

  // Draw the other player's character from what their device sent, a little behind, blended
  apply(a, dt) {
    const s = this.on.partnerState;
    if (s && Number.isFinite(s.at)) this.follow.push(s);
    let v = this.follow.sample(this.on.now());
    if (!v) return this.host.useTool(a, dt, false);
    // Sent back to a flag, or moved by a rule of the level: their newest report is far from the one being
    // blended toward it. Nobody walks five metres in a tenth of a second, so they are not drawn sweeping
    // across the level between the two places: they are at the new one at once.
    const new1 = this.follow.latest;
    if (new1 && new1 !== v && !v.c && !new1.c && Math.hypot(new1.x - v.x, new1.z - v.z) > 5) v = new1;
    let c = v.c ? this.colOf(v.c) : null;
    // This screen's copy of what they stand on is not where theirs is (a lid that has not come up here
    // yet, a bridge still parked out of the way): they are drawn where they say they are, not on it
    if (c && (Math.abs(c.h + v.ry - v.y) > 2.5 || Math.hypot(c.x + v.rx - v.x, c.z + v.rz - v.z) > 8)) c = null;
    const h = this.held;
    if (h && h.until > 0) {
      if (performance.now() > h.until || Math.hypot(v.x - h.x, v.z - h.z) < 6) h.until = 0;
    }
    if (h && h.until > 0) {
      // still reported at the old place: they stay where the level put them
      a.pos.x = h.x;
      a.pos.z = h.z;
      a.y = h.y;
    } else if (c) {
      // on a platform: where they stand on it, on this screen's copy of it
      a.pos.x = c.x + v.rx;
      a.pos.z = c.z + v.rz;
      a.y = c.h + v.ry;
    } else {
      a.pos.x = v.x;
      a.pos.z = v.z;
      a.y = v.y;
    }
    a.ground = a.y;
    a.yaw = v.w;
    a.speed = v.s || 0;
    a.holding = !!v.h;
    // Every press of their tool button happens here too, also a tap so short it fell between two messages
    const on = !!v.t;
    const n = typeof v.n === 'string' ? +v.n.slice(1) : NaN;
    if (Number.isFinite(n)) {
      if (this.seenN === undefined || n < this.seenN) this.seenN = n;
      let missed = Math.min(4, n - this.seenN) - (on && !a.toolOn ? 1 : 0); // this frame's own press counts for one
      const fresh = n > this.seenN;
      this.seenN = n;
      // A new press is played from where their device says it was made. This screen draws them a little
      // late, and a busy device much later: by then they have left the peg on the line they just shot, and
      // a press replayed from where they are drawn found nothing in reach (the line was strung on their
      // screen only, and the two could not go on).
      let back = null;
      if (fresh && typeof v.m === 'string' && v.m.length > 1) {
        const m = v.m.slice(1).split(',').map(Number);
        if (m.length === 4 && m.every(Number.isFinite) && Math.hypot(m[0] - a.pos.x, m[2] - a.pos.z) + Math.abs(m[1] - a.y) > 0.25 && Math.hypot(m[0] - a.pos.x, m[2] - a.pos.z) < 60) {
          back = [a.pos.x, a.y, a.pos.z, a.yaw];
          a.pos.x = m[0];
          a.y = a.ground = m[1];
          a.pos.z = m[2];
          a.yaw = m[3];
        }
      }
      while (missed-- > 0) {
        a.toolOn = false;
        this.host.useTool(a, 0, true);
      }
      if (back) {
        // this frame's own press too, from the same place; the button then stays as they hold it
        if (on && !a.toolOn) this.host.useTool(a, 0, true);
        a.pos.x = back[0];
        a.y = a.ground = back[1];
        a.pos.z = back[2];
        a.yaw = back[3];
      }
    }
    this.host.useTool(a, dt, on);
  }

  // The moving platform this character is standing on (or jumping about over), if any. Every collider has
  // a number from the order the level was built in (Level stamps it), which is the same on both devices.
  rideOf(a) {
    const now = this.host.time;
    let best = null;
    for (const c of this.L.physics.colliders) {
      if (c.sid === undefined || !Number.isFinite(c.h)) continue;
      // has it moved lately?
      if (c.px$ !== c.x || c.pz$ !== c.z || c.ph$ !== c.h) {
        if (c.px$ !== undefined) c.mv$ = now;
        c.px$ = c.x;
        c.pz$ = c.z;
        c.ph$ = c.h;
      }
      if (!(now - c.mv$ < 1.5)) continue;
      if (a.y < c.h - 0.4 || a.y > c.h + 2.6) continue;
      const inside = c.type === 'circle' ? Math.hypot(a.pos.x - c.x, a.pos.z - c.z) < c.r + 0.3 : Math.abs(a.pos.x - c.x) < c.hw + 0.3 && Math.abs(a.pos.z - c.z) < c.hd + 0.3;
      if (inside && (!best || c.h > best.h)) best = c;
    }
    return best;
  }
  colOf(id) {
    let c = this.cols.get(id);
    if (c === undefined) {
      c = this.L.physics.colliders.find((x) => `c${x.sid}` === id) || null;
      if (c) this.cols.set(id, c);
    }
    return c;
  }

  stop() {
    for (const f of this.offs) f();
    this.offs.length = 0;
  }
}
