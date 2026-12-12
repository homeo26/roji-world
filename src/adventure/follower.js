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
  }

  // The player pressed Call: answer at once, with the job if there is one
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
    host.ctx.fx?.burst(a.kid.root.position, ['#ffd7e8', '#ffffff'], 12);
    const bx = lead.pos.x - Math.sin(lead.yaw) * 0.9;
    const bz = lead.pos.z - Math.cos(lead.yaw) * 0.9;
    const ok = Math.abs(host.L.physics.support(bx, bz, 0.3, lead.y + 0.3, 0) - lead.y) < 0.3;
    a.pos.set(ok ? bx : lead.pos.x, 0, ok ? bz : lead.pos.z);
    a.y = a.ground = lead.y;
    a.vy = 3.2;
    a.jumps = 1;
    a.vel.set(0, 0, 0);
    a.yaw = lead.yaw;
    host.ctx.fx?.burst(a.pos.clone().setY(a.y + 0.6), ['#ffffff', '#ffd98a'], 12);
    host.ctx.sound?.ui('pop');
    this.blocked = this.away = 0;
    this.speak(a, 'Wait for me!');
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
        if (!done) want = { p, kind: 'tool', range: p.quick ? reach : reach * 0.9, reach };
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
    return byCall ? list[0] : list.find((j) => Math.hypot(j.p.pos.x - lead.pos.x, j.p.pos.z - lead.pos.z) < 6.5) || null;
  }

  drive(a, dt) {
    const host = this.host;
    const L = host.L;
    const lead = host.me;
    // On a line or a rail of the level's own: the level moves it, the follower keeps its hands off
    if (a.ride) {
      a.ride(a, dt);
      a.holding = false;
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
      this.lost = want > 0 && (lead.y - a.y > 1.5 || (this.job.kind !== 'tool' && far0 > 8)) ? this.lost + dt : 0;
      if (this.lost > 3.2 && safe) {
        this.job = null;
        this.lost = 0;
        return this.catchUp(a, lead);
      }
    } else {
      // Following: a step behind the player, and it stops rather than shoving them about
      tx = lead.pos.x - Math.sin(lead.yaw) * NEAR;
      tz = lead.pos.z - Math.cos(lead.yaw) * NEAR;
      const d = Math.hypot(tx - a.pos.x, tz - a.pos.z);
      want = d < 0.45 ? 0 : Math.min(1, d / 2.2);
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
      } else this.board = 0;
    }

    const dx = tx - a.pos.x;
    const dz = tz - a.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.1) faceTo(a, dt, Math.atan2(dx, dz), 10, 7);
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
    this.blocked = !this.job && want > 0.2 && moved < 0.012 ? this.blocked + dt : Math.max(0, this.blocked - dt * 0.5);
    this.away = !this.job && (far > 6.5 || Math.abs(lead.y - a.y) > 2.6) ? this.away + dt : 0;
    if (carried) this.blocked = this.away = 0; // never while the player is being carried
    if ((this.blocked > 2 || this.away > 5) && safe && (far > 2.2 || Math.abs(lead.y - a.y) > 2.6)) return this.catchUp(a, lead); // also one left straight below
    // Walking at a job and getting nowhere for three seconds (a gap, a ledge): let it go, try something else
    this.jobStuck = this.job && want > 0.2 && moved < 0.012 ? this.jobStuck + dt : 0;
    if (this.jobStuck > 3) {
      this.job.p.avoid = host.time + 8;
      this.job = null;
      this.jobStuck = 0;
    }
    const ahead = L.physics.support(a.pos.x + Math.sin(a.yaw) * 0.8, a.pos.z + Math.cos(a.yaw) * 0.8, 0.3, a.y + 2.4, 0);
    const climb = ahead > a.y + 0.3 && ahead < a.y + 2.4;
    const chase = !this.job && lead.y > a.y + 0.6 && dist < 3.5;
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
    host.useTool(a, dt, tool);
    // Standing on a plate or holding a lever is a job it keeps until the plate or lever no longer needs it
    if (this.job && (this.job.kind === 'stand' || this.job.kind === 'hold') && !host.called && this.idle === 0 && Math.hypot(lead.pos.x - a.pos.x, lead.pos.z - a.pos.z) > 9) this.job = null;
  }
}
