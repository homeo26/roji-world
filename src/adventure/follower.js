// The character you are not playing, on one device. Side by Side has to be finishable alone, so the
// follower is not scenery: it walks with you, and it does the half of a puzzle only its own tool or its
// own weight can do.
//
// It takes a job when you call it (the Call button, or C), and also by itself when you plainly need it:
// you are standing near a job it can do and you have stopped moving. So a player who never presses Call
// still gets through every puzzle, and a player who does gets the partner at once.

import { stepWalker, stepVertical, tryJump, faceTo } from '../engine/movement.js';

// A piece a tool has nothing more to give: grown, blown all the way, open. A piece may say so itself (done()).
const toolDone = (p) => (p.done ? p.done() : (p.kind === 'sprout' && p.state.g >= 1) || (p.kind === 'puff' && p.state.p >= 0.98) || (p.kind === 'bounce' && !!p.state.o));
const NEAR = 1.65; // how close it walks when it is only following
const REACH = 11; // how far away it will go to take a job

const DROP = 3; // metres: a fall deeper than this ahead is an edge, not a step down

export class Follower {
  constructor(host) {
    this.host = host;
    this.job = null;
    this.idle = 0;
    this.stuck = 0;
    this.lastX = 0;
    this.lastZ = 0;
    this.blocked = 0; // seconds it has been walking into something
    this.away = 0; // seconds it has been left behind
    this.saidAt = -100;
    this.falls = 0; // how often it has just been sent back to a flag: twice in a row means it cannot follow
    this.fellSeen = 0;
    this.wait = 0; // seconds the player has stood still on safe ground while it could not follow
    this.jobStuck = 0; // seconds it has been walking at a job and getting nowhere
    this.lost = 0; // seconds it has been on its way to a job it cannot get to
    this.board = 0; // seconds the player has been on a ride for two without it
    this.under = 0; // seconds the player has stood still above it, out of reach
    this.leap = 0; // jumping a gap: 2 while the second jump is still to come
  }

  // The player pressed Call: answer at once, with the job if there is one
  // Is there nothing left to do at this job? (A lit star, a grown sprout: the engine asks before it hands
  // an old job back to the partner.)
  finished(j) {
    return !j || !j.p || j.p.assist === false || (j.kind === 'tool' && toolDone(j.p));
  }

  // Can its tool act on this piece from the height it stands at? A piece that says how far up or down a
  // tool works on it (`useHigh`: glow paint) is no job from a storey too low: walking under it lights nothing.
  inHeight(p, a) {
    return p.useHigh == null || Math.abs((p.pos.y || 0) - a.y) <= p.useHigh;
  }

  // A job the engine may hand back after a second press: not done, not one it has just given up on, and
  // still one its tool can do from where it stands
  keeps(j) {
    return !this.finished(j) && this.host.L.pieces.includes(j.p) && !(j.p.avoid > this.host.time) && (j.kind !== 'tool' || this.inHeight(j.p, this.host.mate));
  }

  called() {
    const host = this.host;
    const a = host.mate;
    // A pinwheel it is already turning is never finished, so it is not among the jobs to choose from:
    // a Call keeps the partner on it instead of sending it to the nearest other job
    const j = this.job;
    if (!(j && j.kind === 'tool' && j.p.kind === 'pinwheel' && j.p.assist !== false)) this.job = this.choose(a, true);
    this.speak(a, this.job ? this.lineFor(a, this.job) : 'Coming!');
  }

  lineFor(a, job) {
    if (job.kind === 'tool') return a.tool.line || 'I have got this one.';
    if (job.kind === 'hold') return 'I will hold it.';
    return job.p.kind === 'seesaw' ? 'I will take the other end.' : 'I will stand on it.';
  }

  speak(a, text) {
    const now = this.host.time;
    if (now - this.saidAt < 3) return;
    this.saidAt = now;
    this.host.say(a.who, text, 1500);
  }

  // Left behind or shut out (a door that closed, a ledge it cannot climb): it pops up beside the player
  // rather than staying lost. It never does this while it has a job, so it cannot skip its half of a puzzle.
  catchUp(a, lead) {
    const host = this.host;
    const bx = lead.pos.x - Math.sin(lead.yaw) * 0.9;
    const bz = lead.pos.z - Math.cos(lead.yaw) * 0.9;
    const ok = Math.abs(host.L.physics.support(bx, bz, 0.3, lead.y + 0.3, 0) - lead.y) < 0.3;
    // At once, as the set pieces count on (a raft that is leaving, a job across the water), but never unseen:
    // a puff where it stood and a puff where it lands, with a hop
    host.splash.puff(a.pos.x, a.y + 0.05, a.pos.z, 0.8);
    a.pos.set(ok ? bx : lead.pos.x, 0, ok ? bz : lead.pos.z);
    a.y = a.ground = lead.y;
    a.vy = 3.2;
    a.jumps = 1;
    a.vel.set(0, 0, 0);
    a.yaw = lead.yaw;
    host.splash.puff(a.pos.x, a.y + 0.05, a.pos.z, 0.9);
    host.ctx.sound?.ui('pop');
    this.blocked = this.away = 0;
    this.speak(a, 'Wait for me!');
  }

  // Would a step of s metres along (hx, hz) put it somewhere that sends it back, or over a drop too deep
  // to walk off? Asked of every piece with `covers` and of the chapter's own `L.unsafe`.
  bad(a, hx, hz, s, drop = true) {
    return this.badAt(a.pos.x + hx * s, a.pos.z + hz * s, a.y, drop);
  }

  badAt(x, z, y, drop = true) {
    const L = this.host.L;
    const g = L.physics.support(x, z, 0.1, y + 1.3, 0);
    // the few pieces that can answer, listed again only when the level's pieces change
    if (this.hazN !== L.pieces.length) {
      this.hazN = L.pieces.length;
      this.haz = L.pieces.filter((p) => typeof p.covers === 'function');
    }
    for (let i = 0; i < this.haz.length; i++) if (this.haz[i].covers(x, g, z)) return true;
    if (L.unsafe && L.unsafe(x, g, z)) return true; // a chapter's own drops and pools
    if (this.fading(x, z, g)) return true; // a step that is about to go out
    // the level's own zones (water, a gap, a hot plate): standing there sends it back, unless something
    // solid carries it over (`below`: a lit star, a bridge)
    const zs = L.zones;
    for (let i = 0; i < zs.length; i++) {
      const q = zs[i];
      if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 && (q.below === undefined || g < q.below)) return true;
    }
    return drop && g < y - DROP; // a drop it would not walk off: it stops at the edge and is brought over
  }

  // Is the ground at (x, z), height y, a step that is only solid for a few seconds and has under a second
  // and a half left (glow paint, an echo step: a piece with `fades()` and a collider)? It does not walk
  // onto one, and it does not stay on one behind a player who has stopped just past it.
  fading(x, z, y) {
    const L = this.host.L;
    if (this.fadeN !== L.pieces.length) {
      this.fadeN = L.pieces.length;
      this.fade = L.pieces.filter((p) => typeof p.fades === 'function' && p.col);
    }
    for (let i = 0; i < this.fade.length; i++) {
      const p = this.fade[i];
      const c = p.col;
      if (Math.abs(c.h - y) > 0.3) continue;
      if (c.r !== undefined ? Math.hypot(x - c.x, z - c.z) > c.r : Math.abs(x - c.x) > c.hw || Math.abs(z - c.z) > c.hd) continue;
      if (p.fades() < 1.5) return true;
    }
    return false;
  }

  // Everything this character could usefully do now, nearest first
  jobs(a, byCall = false) {
    const L = this.host.L;
    const out = [];
    for (const p of L.pieces) {
      if (p.assist === false) continue;
      if (p.onCall && !byCall) continue; // this one only when the player presses Call
      let want = null;
      if (p.avoid > this.host.time) continue; // it tried this one and got nowhere: something else first
      if (p.tool && a.tool && p.tool === a.tool.id && a.tool.kinds.includes(p.kind)) {
        // Its own tool only: the fan can reach a flower too, but a closed flower is the watering can's job
        const done = toolDone(p) || (p.kind === 'pinwheel' && p.state.s > 0.85);
        // It stands almost at the edge of the tool's reach, so it never walks out over a thorn bed after a puff
        // `quick: true` on a piece means it is only open for a moment: it is used from where the partner
        // stands, as far as the tool reaches, instead of walking up to it first
        const reach = Math.min(a.tool.range, p.useRange || a.tool.range);
        // (a piece its tool cannot be used on from anywhere it can stand, `range: 0.01`: chalk under the
        // dew that only the mirror lights, is no job: it walked into the dew after it, six times)
        if (!done && reach > 0.3 && this.inHeight(p, a)) want = { p, kind: 'tool', range: p.quick ? reach : reach * 0.9, reach };
      } else if (p.kind === 'plate' && !p.state.down) want = { p, kind: 'stand', range: p.r * 0.45 };
      else if (p.kind === 'lever' && p.hold && !p.state.on) want = { p, kind: 'hold', range: 0.75 };
      else if (p.kind === 'exit') want = { p, kind: 'stand', range: p.r * 0.5 };
      else if (p.kind === 'seesaw') {
        // Its own weight on the far end of the plank, which is the whole point of a seesaw
        const lead = this.host.me;
        const side = lead.pos.x - p.pos.x;
        if (Math.abs(side) < 0.8 || Math.abs(lead.pos.z - p.pos.z) > 1.4) continue;
        want = { p, kind: 'stand', range: 0.6, spot: [p.pos.x - Math.sign(side) * 1.7, p.pos.z] };
      }
      if (!want) continue;
      want.d = Math.hypot((want.spot ? want.spot[0] : p.pos.x) - a.pos.x, (want.spot ? want.spot[1] : p.pos.z) - a.pos.z);
      if (want.d > REACH) continue;
      out.push(want);
    }
    out.sort((x, y) => x.d - y.d);
    return out;
  }

  // Pick a job: the one the player is standing beside, else the nearest
  choose(a, byCall = false) {
    const host = this.host;
    const list = this.jobs(a, byCall);
    if (!list.length) return null;
    const lead = host.me;
    const byLead = list.filter((j) => Math.hypot(j.p.pos.x - lead.pos.x, j.p.pos.z - lead.pos.z) < 4.5);
    // Called: the player is standing where they need help, so the job nearest to them, not to the partner
    if (byCall && byLead.length > 1) byLead.sort((x, y) => Math.hypot(x.p.pos.x - lead.pos.x, x.p.pos.z - lead.pos.z) - Math.hypot(y.p.pos.x - lead.pos.x, y.p.pos.z - lead.pos.z));
    if (byLead[0]) return byLead[0];
    // Not called: only what is near enough to the player to be meant (the same 7 m at which it lets a job go)
    // Called with nothing beside the player: the nearest job to the partner. One far from the player and
    // on another storey only if its tool reaches it from where it stands (the can on the cupboard, by his
    // magnet); it does not walk off to it (a star two floors down and behind them: it left the sofa top
    // to light it, and was no use up there)
    const near = (j) => Math.hypot(j.p.pos.x - lead.pos.x, j.p.pos.z - lead.pos.z) < 6.5;
    return list.find((j) => near(j) || (byCall && (Math.abs((j.p.pos.y || 0) - lead.y) < 3 || (j.kind === 'tool' && j.d < j.range)))) || null;
  }

  drive(a, dt) {
    const host = this.host;
    const L = host.L;
    const lead = host.me;
    // On a line or a rail of the level's own: the level moves it, the follower keeps its hands off
    if (a.ride) {
      a.ride(a, dt);
      a.holding = false;
      a.aim = null;
      return host.useTool(a, dt, false);
    }
    // Sent back to a flag twice in a row (a crossing it cannot time, a hazard in the lane): it will not
    // make it on foot. When the player stops on safe ground, it hops over to them, job or no job.
    if ((a.fell || 0) !== this.fellSeen) {
      this.fellSeen = a.fell || 0;
      this.falls += 1;
    }
    this.falls = Math.max(0, this.falls - dt / 16); // two falls within about eight seconds
    // The player is on a ride: the partner is working the thing that carries them, or will come after
    const carried = !!host.carrierOf(lead) || !!lead.ride;
    const safe = !carried && lead.y <= lead.ground + 0.02 && !(lead.respawn > 0);
    const gap = Math.hypot(lead.pos.x - a.pos.x, lead.pos.z - a.pos.z);
    this.wait = this.falls >= 1.5 && safe && lead.speed < 0.6 && gap > 2.5 ? this.wait + dt : 0;
    if (this.wait > 1.2) {
      this.job = null;
      this.falls = this.wait = 0;
      return this.catchUp(a, lead);
    }
    // Still useful? A finished job is dropped at once, so it never stands watering a grown sprout
    if (this.job) {
      const j = this.job;
      const gone = !L.pieces.includes(j.p);
      // A tool job that has not finished in eight seconds is not going to (out of reach, wrong side): drop
      // it and leave that piece alone for a while. A pinwheel is never finished, it is kept turning.
      j.t = (j.t || 0) + dt;
      if (j.p.assist === false) this.job = null; // the piece says it does not want help now
      const tired = j.kind === 'tool' && j.p.kind !== 'pinwheel' && !j.p.patient && j.t > 8; // `patient: true`: a job that waits on the other tool
      if (tired) j.p.avoid = host.time + 10;
      if (gone || tired || (j.kind === 'tool' && toolDone(j.p))) this.job = null;
    }
    // When does it go and help? You called, or you are waiting beside something it can do.
    this.idle = lead.speed < 0.6 ? this.idle + dt : 0;
    if (!this.job && (host.called || this.idle > 1.1)) {
      this.job = this.choose(a, host.called);
      if (this.job) this.speak(a, this.lineFor(a, this.job));
    }
    if (this.job && !host.called && Math.hypot(lead.pos.x - this.job.p.pos.x, lead.pos.z - this.job.p.pos.z) > 7) this.job = null;

    let tx;
    let tz;
    let want = 1;
    let hold = false;
    let tool = false;
    if (this.job) {
      const p = this.job.p;
      tx = this.job.spot ? this.job.spot[0] : p.pos.x;
      tz = this.job.spot ? this.job.spot[1] : p.pos.z;
      const d = Math.hypot(tx - a.pos.x, tz - a.pos.z);
      // In reach: never past what the tool itself reaches (a tool that checks its own range exactly)
      const near = this.job.kind === 'tool' ? Math.min(this.job.range + 0.15, this.job.reach - 0.1) : this.job.range + 0.15;
      if (d < near) {
        want = 0;
        if (this.job.kind === 'hold') hold = true;
        if (this.job.kind === 'tool') tool = true;
      } else if (this.job.kind === 'tool' && d < near * 1.6) want = 0.35;
      // On its way to a job it cannot get to (a pad a storey up, an exit past a ledge) while the player
      // stands above it or far off: after a few seconds it gives the job up and comes to the player
      const far0 = Math.hypot(lead.pos.x - a.pos.x, lead.pos.z - a.pos.z);
      // ... and the same when it stands under a tool job that is a storey above it, where its tool does
      // nothing (the bubble wand on the bricks, from the ground beside them): it counted as "in reach"
      // and it stood there for good while the player waited up top
      // Only for a piece that says so (`below`: how far under it a tool still works). Most tools reach up:
      // the penlight lights a star two storeys overhead, and giving that job up left the player stuck.
      const below = this.job.kind === 'tool' && ((p.below != null && (p.pos.y || 0) - a.y > p.below) || !this.inHeight(p, a));
      this.lost = (want > 0 || below) && (lead.y - a.y > 1.5 || (this.job.kind !== 'tool' && far0 > 8)) ? this.lost + dt : 0;
      if (this.lost > 3.2 && safe) {
        this.job = null;
        this.lost = 0;
        return this.catchUp(a, lead);
      }
    } else {
      // Following: a step behind the player, and it stops rather than shoving them about
      tx = lead.pos.x - Math.sin(lead.yaw) * NEAR;
      tz = lead.pos.z - Math.cos(lead.yaw) * NEAR;
      // Not if that step is water or over an edge (the player turned round beside a pool, or was put at
      // a flag facing the camera): then at one side of them, or the other, or where it already stands
      if (this.badAt(tx, tz, lead.y)) {
        const sx = Math.cos(lead.yaw) * NEAR;
        const sz = -Math.sin(lead.yaw) * NEAR;
        if (!this.badAt(lead.pos.x + sx, lead.pos.z + sz, lead.y)) {
          tx = lead.pos.x + sx;
          tz = lead.pos.z + sz;
        } else if (!this.badAt(lead.pos.x - sx, lead.pos.z - sz, lead.y)) {
          tx = lead.pos.x - sx;
          tz = lead.pos.z - sz;
        } else if (gap < 2.4) {
          tx = a.pos.x;
          tz = a.pos.z;
        } else {
          tx = lead.pos.x;
          tz = lead.pos.z;
        }
      }
      // The step under it is about to go out and the player stands on something that is not: off it, to them
      const off = safe && this.fading(a.pos.x, a.pos.z, a.y) && !this.badAt(lead.pos.x, lead.pos.z, lead.y);
      if (off) {
        tx = lead.pos.x;
        tz = lead.pos.z;
      }
      const d = Math.hypot(tx - a.pos.x, tz - a.pos.z);
      want = off ? 1 : d < 0.45 ? 0 : Math.min(1, d / 2.2);
      if (Math.hypot(lead.pos.x - a.pos.x, lead.pos.z - a.pos.z) > 7) want = 1; // left far behind: hurry
      // The player is on a ride that says `together: true` (a small car, a tray): the partner's place is
      // on it too, beside the player, and it hops aboard rather than being left on the platform
      const car = host.carrierOf(lead);
      if (car && car.together) {
        const ox = lead.pos.x - car.col.x;
        const oz = lead.pos.z - car.col.z;
        const off = Math.hypot(ox, oz) > 0.3;
        tx = off ? car.col.x - ox * 0.7 : car.col.x + 0.55;
        tz = off ? car.col.z - oz * 0.7 : car.col.z;
        const dd = Math.hypot(tx - a.pos.x, tz - a.pos.z);
        want = dd < 0.3 ? 0 : Math.min(1, dd / 1.2);
        this.board = host.carrierOf(a) === car ? 0 : this.board + dt;
        if (this.board > 0.8) {
          this.board = 0;
          host.ctx.fx?.burst(a.kid.root.position, ['#ffd7e8', '#ffffff'], 10);
          a.pos.set(tx, 0, tz);
          a.y = a.ground = car.col.h;
          a.vy = 0;
          a.vel.set(0, 0, 0);
          this.speak(a, 'Room for two.');
        }
      } else {
        this.board = 0;
        // Both on the same thing that carries them (a raft, a leaf, a seed): its follow spot stays on it.
        // A step behind the player was a step off the edge whenever the player turned round up there.
        if (car && host.carrierOf(a) === car) {
          const half = Math.max(0.2, (car.size ? Math.min(car.size[0], car.size[2]) / 2 : car.r || 0.8) - 0.45);
          tx = Math.max(car.col.x - half, Math.min(car.col.x + half, tx));
          tz = Math.max(car.col.z - half, Math.min(car.col.z + half, tz));
          const dd = Math.hypot(tx - a.pos.x, tz - a.pos.z);
          want = dd < 0.45 ? 0 : Math.min(1, dd / 2.2);
        }
      }
    }

    // Water, thorns or a drop that would send it back, straight ahead: it does not walk in (it used to,
    // twice, before hopping over). It jumps what a jump clears, and stops at the edge of what it does not,
    // where the "blocked" rule below brings it over once the player stands safe on the far side.
    let edge = false;
    let brink = false; // something bad within a few steps ahead: no jumping up after the player from here
    if (this.leap > 0 && a.y > a.ground + 0.02) {
      want = 1; // in the air over it: keep going
      if (this.leap === 2 && a.vy < 0.8) {
        tryJump(a, { power: 7.2 });
        this.leap = 1;
      }
    } else if (a.y > a.ground + 0.02) {
      // In the air and not over a gap it chose to jump (dropped at a flag, a hop up after the player, a
      // ride that let go): it does not steer out over water it is not already above
      this.leap = 0;
      const d1 = Math.hypot(tx - a.pos.x, tz - a.pos.z);
      if (want > 0 && d1 > 0.3) {
        const hx = (tx - a.pos.x) / d1;
        const hz = (tz - a.pos.z) / d1;
        if (!this.bad(a, hx, hz, 0, false) && (this.bad(a, hx, hz, 0.45, false) || this.bad(a, hx, hz, 0.9, false))) want = 0;
      }
    } else {
      this.leap = 0;
      const d0 = Math.hypot(tx - a.pos.x, tz - a.pos.z);
      if (want > 0.2 && d0 > 0.3 && a.y <= a.ground + 0.02 && !(a.respawn > 0)) {
        const hx = (tx - a.pos.x) / d0;
        const hz = (tz - a.pos.z) / d0;
        // how far ahead the first bad step is. It looks as far as it needs to stop from this speed, and at
        // least 1.3 m on, so there is room for a run-up
        const brake = 0.35 + (a.speed * a.speed) / 26;
        let near = 0;
        if (!this.bad(a, hx, hz, 0)) for (let s1 = 0.3; s1 <= Math.min(Math.max(1.3, brake + 0.3), d0) && !near; s1 += 0.2) if (this.bad(a, hx, hz, s1)) near = s1;
        // a jump up after the player carries about 2.6 m: not from where that would come down in it
        for (let s3 = 0.3; s3 <= Math.min(3, d0 + 1.5) && !brink; s3 += 0.3) if (this.bad(a, hx, hz, s3, false)) brink = true;
        if (near) {
          let land = 0;
          for (let s2 = near + 0.4; s2 <= near + 3.4 && s2 <= d0 + 0.6 && !land; s2 += 0.2) if (!this.bad(a, hx, hz, s2) && !this.bad(a, hx, hz, s2 + 0.3)) land = s2;
          const off = Math.atan2(hx, hz) - a.yaw;
          const aligned = Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.4;
          if (land && aligned && (a.speed > 3.1 || land - near <= 1.7)) {
            // It will make it: at a run, or a short gap from where it stands. Both jumps, always: a
            // stone in a stream has a side to clear as well as a gap
            want = 1;
            if (near <= 0.55) {
              this.leap = 2;
              tryJump(a, { power: 7.2 });
            }
          } else if (near <= brake) {
            // Not lined up, too slow for a long gap, or nothing to land on: it stops before the edge.
            // Standing there counts as blocked, and it is brought over once the player is safe
            want = 0;
            edge = aligned || !land;
          } else if (land) want = 1; // a run-up
        }
      }
    }
    const dx = tx - a.pos.x;
    const dz = tz - a.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.1) faceTo(a, dt, Math.atan2(dx, dz), 10, 7);
    // It walks the way it faces and turns in an arc: turning round on a narrow step swung it off the side.
    // When the step it is about to take (not the one towards where it is going) is water, a gap or an
    // edge, it turns on the spot first.
    if (want > 0 && this.leap === 0 && dist > 0.1 && a.y <= a.ground + 0.02 && !(a.respawn > 0)) {
      const fx = Math.sin(a.yaw);
      const fz = Math.cos(a.yaw);
      if ((fx * dx + fz * dz) / dist < 0.92 && !this.bad(a, fx, fz, 0)) {
        const reach = 0.65 + (a.speed * a.speed) / 26;
        for (let s4 = 0.3; s4 <= reach; s4 += 0.3) {
          if (this.bad(a, fx, fz, s4)) {
            want = 0;
            break;
          }
        }
      }
    }
    const run = want > 0.9 && dist > 3.2;
    stepWalker(a, L.physics, Math.sin(a.yaw), Math.cos(a.yaw), want, run ? 5.2 : 3.7, 13, dt);

    // Jumping: when the way up is higher than a step, when the player is above, or when it has stopped
    // getting anywhere (something in the way). It has the same double jump the player has.
    const moved = Math.hypot(a.pos.x - this.lastX, a.pos.z - this.lastZ);
    this.lastX = a.pos.x;
    this.lastZ = a.pos.z;
    this.stuck = want > 0.2 && moved < 0.012 ? this.stuck + dt : 0;
    // Following and not getting there: walking into something for two seconds, or left well behind for five
    const far = Math.hypot(lead.pos.x - a.pos.x, lead.pos.z - a.pos.z);
    this.blocked = !this.job && (want > 0.2 || edge) && moved < 0.012 ? this.blocked + dt : Math.max(0, this.blocked - dt * 0.5);
    this.away = !this.job && (far > 6.5 || Math.abs(lead.y - a.y) > 2.6) ? this.away + dt : 0;
    if (carried) this.blocked = this.away = 0; // never while the player is being carried
    // The player stands still on something above that it has not got up to in a few seconds (a lifted
    // leaf, a ledge past a gap): it comes up beside them, as it does when it is left behind
    this.under = !this.job && safe && lead.speed < 0.6 && lead.y - a.y > 0.9 && far < 7 ? this.under + dt : 0;
    if (this.under > 3.5 && !carried) {
      this.under = 0;
      // Not when there is work for its tool from where it stands: some stretches want it down there (her
      // penlight lights the stars he climbs). Lifted beside him it could do nothing, and he was stuck.
      if (!this.choose(a, true)) return this.catchUp(a, lead);
    }
    if ((this.blocked > 2 || this.away > 5) && safe && (far > 2.2 || Math.abs(lead.y - a.y) > 2.6)) return this.catchUp(a, lead); // also one left straight below
    // Walking at a job and getting nowhere for three seconds (a gap, a ledge): let it go, try something else
    this.jobStuck = this.job && (want > 0.2 || edge) && moved < 0.012 ? this.jobStuck + dt : 0;
    if (this.jobStuck > 3) {
      this.job.p.avoid = host.time + 8;
      this.job = null;
      this.jobStuck = 0;
    }
    const ahead = L.physics.support(a.pos.x + Math.sin(a.yaw) * 0.8, a.pos.z + Math.cos(a.yaw) * 0.8, 0.3, a.y + 2.4, 0);
    const climb = ahead > a.y + 0.3 && ahead < a.y + 2.4;
    const chase = !this.job && !brink && lead.y > a.y + 0.6 && dist < 3.5 && want > 0.05;
    if ((climb || chase || this.stuck > 0.35) && a.y <= a.ground + 0.02) {
      tryJump(a, { power: 7.2 });
      this.stuck = 0;
    } else if (this.stuck > 0.9 && a.jumps === 1) {
      tryJump(a, { power: 7.2 }); // the second jump, for the taller leaf pads
      this.stuck = 0;
    }
    stepVertical(a, L.physics, dt);

    a.holding = hold;
    if (this.job && this.job.kind === 'tool') {
      // Face what it is about to use, so the spray and the wind come off the right side
      const p = this.job.p;
      faceTo(a, dt, Math.atan2(p.pos.x - a.pos.x, p.pos.z - a.pos.z), 11, 8);
    }
    // What its tool is meant for: a tool that takes "the nearest thing" (his magnet) takes this and nothing
    // else (`actor.aim`). With the soap dish cooling down between pulls, the magnet took the boot scraper
    // of the next stretch instead and flew him off the bench.
    a.aim = tool ? this.job.p : null;
    host.useTool(a, dt, tool);
    // Standing on a plate or holding a lever is a job it keeps until the plate or lever no longer needs it
    if (this.job && (this.job.kind === 'stand' || this.job.kind === 'hold') && !host.called && this.idle === 0 && Math.hypot(lead.pos.x - a.pos.x, lead.pos.z - a.pos.z) > 9) this.job = null;
  }
}
