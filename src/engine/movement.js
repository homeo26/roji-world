import * as THREE from 'three';
import { dampAngle, clamp } from '../util.js';

// Kid movement shared by the town and the dev harness: walking, ledges, jump, double jump, swimming.
// An actor: { id, kid, pos (feet x/z), y (feet height), ground, vel, vy, yaw, speed, turn, jumps, flipT, mode }
// mode: 'walk' | 'swim'. ground: height of what the kid stands on (0, a ledge, or the water surface).

export const GRAVITY = 22;
export const RADIUS = 0.34;
const HANG_V = 1.7; // below this vertical speed near the top of a jump gravity eases off (a little hang time)
const HANG_G = 0.55;
const FALL_G = 1.3; // and the way down is a bit quicker than the way up
const MAX_FALL = 18;
const COYOTE = 0.12; // a jump still counts this long after walking off a ledge
const STEP_RATE = 26; // how quickly feet rise onto a small ledge (no snap)
const RES = { feet: 0 }; // the options for physics.resolve, reused (nothing new is made per frame)

export function makeActor(id, kid, x, z, yaw = 0) {
  const a = {
    id,
    kid,
    pos: new THREE.Vector3(x, 0, z),
    vel: new THREE.Vector3(),
    y: 0,
    ground: 0,
    vy: 0,
    yaw,
    speed: 0,
    turn: 0,
    idle: 0,
    stepSign: 1,
    jumps: 0,
    flipT: -1,
    mode: 'walk',
    surface: null, // ground kind under the feet: null | 'snow' | 'ice' | 'water'
  };
  kid.root.position.set(x, 0, z);
  kid.root.rotation.y = yaw;
  return a;
}

export const airOf = (a) => Math.max(0, a.y - a.ground);

// Horizontal step toward (dirX, dirZ) with an intent of 0..1. brake: how hard the walker stops when let go
// (13 for feet; less for wheels and hooves, which roll on a little).
// The eased velocity is integrated exactly over the frame (not "new velocity times dt"), so starting, stopping
// and turning cover the same ground at 30 frames a second as at 60.
// maxGain: the most speed gained in a second (wheels and hooves gather speed; feet have no limit). It only
// holds back speeding up: turning and slowing answer as fast as `accel` says.
export function stepWalker(a, physics, dirX, dirZ, intent, maxSpeed, accel, dt, radius = RADIUS, brake = 13, maxGain = Infinity) {
  const len = Math.hypot(dirX, dirZ) || 1;
  const k = Math.min(1, intent);
  const ice = a.surface === 'ice';
  const top = a.surface === 'snow' ? maxSpeed * 0.82 : a.mode === 'swim' ? maxSpeed * 0.5 : maxSpeed;
  // A little less steering in the air, so jumps keep their line
  const airK = a.y - a.ground > 0.05 && a.mode !== 'swim' ? 0.75 : 1;
  const v = a.vel;
  if (intent > 0.05) {
    const rate = (ice ? accel * 0.18 : accel) * airK;
    const e = Math.exp(-rate * dt);
    const tx = (dirX / len) * top * k;
    const tz = (dirZ / len) * top * k;
    const g = (1 - e) / rate;
    const nx = tx + (v.x - tx) * e;
    const nz = tz + (v.z - tz) * e;
    const s0 = Math.hypot(v.x, v.z);
    const s1 = Math.hypot(nx, nz);
    if (s1 > s0 + maxGain * dt) {
      // Held back to a steady gain in speed: the frame's ground is the average of the old and new velocity
      const k = (s0 + maxGain * dt) / s1;
      a.pos.x += (v.x + nx * k) * 0.5 * dt;
      a.pos.z += (v.z + nz * k) * 0.5 * dt;
      v.x = nx * k;
      v.z = nz * k;
    } else {
      a.pos.x += tx * dt + (v.x - tx) * g;
      a.pos.z += tz * dt + (v.z - tz) * g;
      v.x = nx;
      v.z = nz;
    }
  } else {
    // Letting go: the speed eases off and a small steady pull ends it, so the walker comes to rest in a
    // fraction of a second instead of creeping on (dv/dt = -rate v - pull, solved exactly)
    const rate = (ice ? 0.6 : brake) * airK;
    const pull = rate * 0.45;
    const s0 = Math.hypot(v.x, v.z);
    if (s0 > 1e-6) {
      const c = pull / rate;
      const tStop = Math.log(1 + s0 / c) / rate;
      const t = Math.min(dt, tStop);
      const e = Math.exp(-rate * t);
      const dist = ((s0 + c) * (1 - e)) / rate - c * t;
      const s1 = tStop <= dt ? 0 : (s0 + c) * e - c;
      a.pos.x += (v.x / s0) * dist;
      a.pos.z += (v.z / s0) * dist;
      v.x *= s1 / s0;
      v.z *= s1 / s0;
    } else v.x = v.z = 0;
  }
  RES.feet = a.y;
  physics.resolve(a.pos, radius, a.vel, RES);
  a.speed = Math.hypot(a.vel.x, a.vel.z);
}

// Gravity, landing on ledges and floating in water. water: { y, depth } under the kid, or null.
// Returns 'land' on a landing, else null.
export function stepVertical(a, physics, dt, water = null, radius = RADIUS) {
  const ledge = physics.support(a.pos.x, a.pos.z, radius, a.y, water ? water.y - water.depth : 0);
  let ground = ledge;
  const swim = water && water.depth > 0.55 && ledge <= water.y + 0.05;
  if (water && ledge <= water.y + 0.05) ground = swim ? water.y : Math.max(ledge, water.y - water.depth);
  a.mode = swim ? 'swim' : 'walk';
  a.ground = ground;
  let landed = null;
  if (a.y > ground + 1e-3 || a.vy > 0) {
    // Gravity changes on the way (full on the way up, eased near the top, stronger on the way down). The
    // frame is cut where it changes and each piece is exact, so the height and the time in the air do not
    // depend on the frame rate. The hang is for jumps only: stepping off a ledge drops straight away.
    let rem = dt;
    for (let i = 0; i < 4 && rem > 1e-7; i++) {
      let f = FALL_G;
      let edge = -Infinity; // the vertical speed at which this piece ends
      if (swim && a.y < ground + 0.3) f = 0.35;
      else if (a.jumps > 0 && a.vy > HANG_V) {
        f = 1;
        edge = HANG_V;
      } else if (a.jumps > 0 && a.vy > -HANG_V) {
        f = HANG_G;
        edge = -HANG_V;
      } else if (a.vy > 0) {
        f = 1;
        edge = 0;
      }
      const g = GRAVITY * f;
      const tEdge = (a.vy - edge) / g;
      const h = Math.min(rem, tEdge);
      a.y += a.vy * h - 0.5 * g * h * h;
      a.vy = h === tEdge ? edge : Math.max(a.vy - g * h, -MAX_FALL);
      rem -= h;
      if (a.y <= ground) break;
    }
    a.airT = (a.airT || 0) + dt;
    if (a.y <= ground) {
      if (a.vy < -4.2) landed = 'land'; // stepping off a kerb is not a landing
      a.y = ground;
      a.vy = 0;
      a.jumps = 0;
      a.airT = 0;
      // A flip that is still going finishes quickly on the ground (syncKid) instead of snapping upright
    }
  } else {
    // Small ledges: the body rises onto them over a few frames (stepLag, drawn by syncKid) instead of
    // snapping, while the feet used for collisions are already on top. The water surface holds them up.
    const rise = ground - a.y;
    if (rise > 0.01 && rise < 0.45) a.stepLag = Math.min(0.45, (a.stepLag || 0) + rise);
    a.y = ground;
    a.vy = 0;
    a.jumps = 0;
    a.airT = 0;
  }
  if (a.stepLag) a.stepLag = a.stepLag < 0.005 ? 0 : a.stepLag * Math.exp(-STEP_RATE * dt);
  if (a.flipT >= 0) a.flipT += dt;
  return landed;
}

// Jump, or a second jump with a flip while in the air. Returns 'jump' | 'double' | null.
export function tryJump(a, { power = 7.4, allowDouble = true } = {}) {
  const air = airOf(a);
  if (a.mode === 'swim') {
    if (air > 0.05) return null;
    a.vy = 4.2;
    a.jumps = 1;
    return 'jump';
  }
  // On the ground, or just walked off a ledge (coyote time)
  if ((air < 0.03 && a.vy <= 0.01) || (a.jumps === 0 && a.vy <= 0 && (a.airT || 0) < COYOTE)) {
    a.vy = power;
    a.jumps = 1;
    a.airT = 0;
    return 'jump';
  }
  // The second jump; falling off a ledge without jumping still leaves this one
  if (allowDouble && a.jumps <= 1) {
    a.vy = power * 0.92;
    a.jumps = 2;
    a.flipT = 0;
    return 'double';
  }
  return null;
}

// maxRate (radians a second) keeps a turn about an arc: without it the first frame of a turn right round
// swings the body 30 degrees at once.
export function faceTo(a, dt, targetYaw, rate = 12, maxRate = Infinity) {
  const prev = a.yaw;
  a.yaw = dampAngle(a.yaw, targetYaw, rate, dt);
  let turn = a.yaw - prev;
  if (turn > Math.PI) turn -= Math.PI * 2;
  if (turn < -Math.PI) turn += Math.PI * 2;
  const cap = maxRate * dt;
  if (Math.abs(turn) > cap) {
    turn = Math.sign(turn) * cap;
    a.yaw = prev + turn;
  }
  a.turn = turn / Math.max(dt, 1e-3);
}

// Push the actor's state onto its Kid (call once per frame for walking actors).
export function syncKid(a, dt, t) {
  const k = a.kid;
  const air = airOf(a);
  // a.hopping: a short hop into or out of a seat is moving the body (main.js); only the pose follows here
  if (!a.hopping && (k.pose === 'stand' || k.pose === 'swim' || k.pose === 'scoot')) {
    if (k.pose !== 'scoot') k.pose = a.mode === 'swim' ? 'swim' : k.pose === 'swim' ? 'stand' : k.pose;
    k.root.position.set(a.pos.x, a.y - (a.stepLag || 0), a.pos.z);
    k.root.rotation.set(0, a.yaw, 0);
  }
  if (a.flipT >= 0) a.flipT += dt * (air < 0.02 ? 5 : 0);
  k.flip = a.flipT >= 0 ? clamp(a.flipT / 0.5, 0, 1) : 0;
  if (k.flip >= 1) {
    a.flipT = -1;
    k.flip = 0;
  }
  k.update(dt, t, !a.hopping && (k.pose === 'stand' || k.pose === 'swim' || k.pose === 'scoot') ? a.speed : 0, air, a.turn || 0);
}
