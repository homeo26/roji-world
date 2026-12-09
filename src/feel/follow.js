import { clamp, damp, dampAngle } from '../util.js';
import { stepWalker, RADIUS } from '../engine/movement.js';

// The partner keeping the player company on foot or on a scooter (not hand in hand: that is in main.js).
//
// The partner aims for a spot a step behind the leader and a step to one side. What makes it feel like
// company and not like a trailer:
// - the spot hangs off the way the leader is going, not the way they face, so it stays put when the
//   leader stops and turns to the camera;
// - the partner stays on whichever side they already are: when the leader turns right round, the partner
//   waits a moment and falls in behind instead of crossing the leader's path;
// - their speed is the leader's plus a share of the distance left, so they hold the spot at a walk and at
//   a run (they used to trail 2.3 m and 5.2 m) and ease into it when the leader stops;
// - when the leader comes straight at them they step aside, and they are never inside the leader;
// - where the spot beside the leader cannot be reached (a gate, a flight of steps) they tuck in behind.

const RES = { feet: 0 };
const AT = { x: 0, z: 0 }; // where the leader was at this piece of the frame

export function makeFollow() {
  const S = {
    yaw: null, // the way the leader last went
    side: 1, // 1 left of that way, -1 right
    gap: 0.8, // how far to the side right now (shrinks when tucked in behind)
    rest: false,
    blockT: 0,
    tuck: 0,
    tx: 0, // the spot, for the caller (the poof when stuck far away lands here)
    tz: 0,
    d: 0,
    reset() {
      S.yaw = null;
      S.rest = false;
      S.blockT = 0;
      S.tuck = 0;
    },
    // c: the partner's actor. lead: the leader's position, (lvx, lvz) their velocity, leadY the ground under them,
    // leadYaw their facing (only used before they have moved). back, sideGap: the spot. cap: the partner's
    // top speed. Returns the distance left to the spot.
    // The partner decides things (step aside, tuck in, rest) at set distances, so on a slow frame rate
    // the frame is walked in pieces of at most 1/55 s, with the leader put back along their way for the
    // earlier pieces: the partner then behaves the same at 30 frames a second as at 60.
    step(c, lead, lvx, lvz, leadY, leadYaw, physics, dt, back, sideGap, cap, accel, brake) {
      const n = Math.min(4, Math.ceil(dt * 55 - 1e-6)) || 1;
      const h = dt / n;
      let d = 0;
      for (let i = 1; i <= n; i++) {
        const behind = dt - i * h;
        AT.x = lead.x - lvx * behind;
        AT.z = lead.z - lvz * behind;
        d = S.piece(c, AT, lvx, lvz, leadY, leadYaw, physics, h, back, sideGap, cap, accel, brake);
      }
      return d;
    },
    piece(c, lead, lvx, lvz, leadY, leadYaw, physics, dt, back, sideGap, cap, accel, brake) {
      const ls = Math.hypot(lvx, lvz);
      if (S.yaw === null) S.yaw = leadYaw;
      if (ls > 0.6) S.yaw = dampAngle(S.yaw, Math.atan2(lvx, lvz), 8, dt);
      const fx = Math.sin(S.yaw);
      const fz = Math.cos(S.yaw);
      const lx = fz; // left of the way the leader goes
      const lz = -fx;
      const rx = c.pos.x - lead.x;
      const rz = c.pos.z - lead.z;
      if ((rx * lx + rz * lz) * S.side < -0.25) S.side = -S.side;

      // Single file where two abreast do not fit, or while one of them stands a step higher than the other
      // (the ground under them: a jump is not a step)
      if (Math.abs(c.ground - leadY) > 0.25) S.tuck = Math.max(S.tuck, 0.6);
      S.tuck = Math.max(0, S.tuck - dt);
      S.gap = damp(S.gap, S.tuck > 0 ? 0.1 : sideGap, 6, dt);

      let ox = -fx * back + lx * S.side * S.gap;
      const oz = -fz * back + lz * S.side * S.gap;
      // The camera looks north: a spot straight to the south of the leader is in front of them on the
      // screen and covers their legs. Move it out to the side the partner is on (not when in single file).
      if (S.tuck <= 0 && oz > 0.3 && Math.abs(ox) < 0.7) ox = rx >= 0 ? 0.7 : -0.7;
      S.tx = lead.x + ox;
      S.tz = lead.z + oz;
      let dx = S.tx - c.pos.x;
      let dz = S.tz - c.pos.z;
      const d = Math.hypot(dx, dz);
      S.d = d;
      // At the spot: stand still, and stay there until the spot has moved a real step (no shuffling)
      if (S.rest) {
        if (d > 0.45 || (ls > 0.5 && d > 0.2)) S.rest = false;
      } else if (d < 0.12 && ls < 0.3) S.rest = true;
      let v = clamp(ls + d * 2.5, 0, cap);
      if (!S.rest) v = Math.max(v, Math.min(1.2, cap));

      // The leader is coming this way: step off their line
      if (ls > 0.8) {
        const ux = lvx / ls;
        const uz = lvz / ls;
        const ahead = rx * ux + rz * uz;
        const lat = rx * uz - rz * ux;
        if (ahead > -0.2 && ahead < 0.9 + 0.12 * ls && Math.abs(lat) < 0.75) {
          const s = lat > 0.02 ? 1 : lat < -0.02 ? -1 : S.side;
          dx = uz * s + ux * 0.3;
          dz = -ux * s + uz * 0.3;
          v = Math.max(v, Math.min(cap, 4.6 + ls * 0.3));
          S.rest = false;
        }
      }

      // Pushing against something for a moment (the spot is behind a fence): come round behind the leader
      if (!S.rest && d > 0.7 && c.speed < 0.35 * v) S.blockT += dt;
      else S.blockT = Math.max(0, S.blockT - dt * 2);
      if (S.blockT > 0.3) {
        S.tuck = 1.5;
        S.blockT = 0;
      }

      stepWalker(c, physics, dx, dz, S.rest ? 0 : 1, v, accel, dt, RADIUS, brake);

      // Never inside the leader: the partner gives way, the leader is not slowed
      const sx = c.pos.x - lead.x;
      const sz = c.pos.z - lead.z;
      const sd = Math.hypot(sx, sz);
      if (sd < 0.62 && Math.abs(c.ground - leadY) < 0.6) {
        const k = (0.62 - sd) * (1 - Math.exp(-25 * dt));
        c.pos.x += (sd > 1e-3 ? sx / sd : lx * S.side) * k;
        c.pos.z += (sd > 1e-3 ? sz / sd : lz * S.side) * k;
        RES.feet = c.y;
        physics.resolve(c.pos, RADIUS, c.vel, RES);
      }
      return d;
    },
  };
  return S;
}
