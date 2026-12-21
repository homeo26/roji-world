// How a kick leaves the foot: shots (low side-foot with curl, driven, lofted), ground and lofted passes,
// chips with backspin and tackle pokes. Each returns the ball's new velocity and spin; where a target
// matters (a goal corner, a teammate) the flight is simulated with the real physics and corrected, so
// the curl and the drag are part of the aim rather than a surprise.
import * as THREE from 'three';
import { A } from '../../places/football/stadium.js';
import { R, G, simulate, rollDistance, Ball } from './ball.js';

const { L, GW } = A;
export const LOW_END = 0.45; // the power bar: low side-foot up to here,
export const HIGH_START = 0.8; // driven up to here, lofted above
export const zoneOf = (k) => (k < LOW_END ? 'low' : k < HIGH_START ? 'drive' : 'high');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const V = () => new THREE.Vector3();
const tv = V();
const tw = V();

// left of a heading (x, z), looking down from above
const leftOf = (x, z) => [z, -x];

function spinFor(kind, dx, dz, amt) {
  // topspin turns like rolling forward; backspin the other way; sidespin about the vertical
  if (kind === 'top') return new THREE.Vector3(dz * amt, 0, -dx * amt);
  if (kind === 'back') return new THREE.Vector3(-dz * amt, 0, dx * amt);
  return new THREE.Vector3(0, amt, 0);
}

// Fly a trial kick and say where it is when it has gone `dist` along the heading (dx, dz)
function probe(p, v, w, dx, dz, dist) {
  let out = null;
  simulate(p, v, w, 3, (b, t) => {
    const along = (b.p.x - p.x) * dx + (b.p.z - p.z) * dz;
    if (along >= dist) {
      out = { x: b.p.x, y: b.p.y, z: b.p.z, t };
      return true;
    }
    return false;
  });
  return out;
}

// A shot. p: the ball, aim: unit heading { x, z }, k: power 0..1, s: the goal it attacks (+1 at x = +L).
// err: { yaw, h } aiming mistakes (radians, metres) for the computer.
export function shotKick(p, aim, k, s, { err = null } = {}) {
  const zone = zoneOf(k);
  let ax = aim.x;
  let az = aim.z;
  if (err?.yaw) {
    const c = Math.cos(err.yaw);
    const sn = Math.sin(err.yaw);
    [ax, az] = [ax * c - az * sn, ax * sn + az * c];
  }
  const speed = zone === 'low' ? 9.5 + 5 * (k / LOW_END) : zone === 'drive' ? 12.5 + 8.5 * ((k - LOW_END) / (HIGH_START - LOW_END)) : 15 + 4 * ((k - HIGH_START) / (1 - HIGH_START));
  // toward the goal: where the line from the ball crosses the goal line
  const t = ax * s > 0.15 ? (s * L - p.x) / ax : -1;
  const zt = t > 0 ? p.z + az * t : 0;
  const atGoal = t > 0.4 && t < 32 && Math.abs(zt) < GW + 3;
  let curl = 0;
  if (zone === 'low') curl = (Math.abs(zt) > 0.6 && atGoal ? Math.sign(zt * s) : 1) * (6 + 4 * (k / LOW_END));
  // (the top of the power bar, aimed at the goal, is the hardest driven shot; aimed anywhere else it is a
  // lofted ball with backspin: a clearance or a ball over the top)
  const driven = zone === 'drive' || (zone === 'high' && atGoal);
  const spinKind = zone === 'low' ? 'side' : driven ? 'top' : 'back';
  const spinAmt = zone === 'low' ? curl : driven ? 3 : 6 + 4 * ((k - HIGH_START) / (1 - HIGH_START));
  let vy = zone === 'low' ? 0.5 + 0.9 * (k / LOW_END) : driven ? 2.2 : 5;
  let yaw = 0;
  // the height it crosses the goal line at
  // (the ball's centre: under the bar's 1.45 m with the ball's 0.24 m and a margin. It used to climb to 1.3 m
  // at the top of a driven shot, which hit the bar, and to 3.5 m at full power, which cleared it: holding
  // the button for the hardest shot, the natural thing to do, missed every time.)
  const want = zone === 'low' ? null : (zone === 'drive' ? 0.45 + 0.4 * ((k - LOW_END) / (HIGH_START - LOW_END)) : 0.85 + 0.05 * ((k - HIGH_START) / (1 - HIGH_START))) + (err?.h || 0);
  if (atGoal && want !== null) vy = clamp((want - R + 0.5 * G * (t / speed) ** 2) / (t / speed), 0.3, 10);
  const fly = (yy, vvy) => {
    const c = Math.cos(yy);
    const sn = Math.sin(yy);
    const dx = ax * c - az * sn;
    const dz = ax * sn + az * c;
    tv.set(dx * speed, vvy, dz * speed);
    tw.copy(spinFor(spinKind, dx, dz, spinAmt));
    return [dx, dz];
  };
  if (atGoal) {
    // correct the heading for the curl (and the height for drag and spin) so it arrives where aimed
    const [lx, lz] = leftOf(ax, az);
    for (let i = 0; i < 4; i++) {
      fly(yaw, vy);
      const hit = probe(p, tv, tw, ax, az, t);
      if (!hit) break;
      const lat = (hit.x - (p.x + ax * t)) * lx + (hit.z - (p.z + az * t)) * lz;
      yaw += lat / t;
      if (want !== null && hit.t > 0.05) vy = clamp(vy - (hit.y - want) / hit.t, 0.3, 10);
    }
  }
  fly(yaw, vy);
  return { v: tv.clone(), w: tw.clone(), zone, speed };
}

// A ground pass that arrives at `to` ({ x, z }) still rolling at about vEnd
export function groundPass(p, to, vEnd = 4) {
  const dx = to.x - p.x;
  const dz = to.z - p.z;
  const d = Math.hypot(dx, dz) || 1;
  let lo = vEnd;
  let hi = 17;
  for (let i = 0; i < 18; i++) {
    const m = (lo + hi) / 2;
    if (rollDistance(m, vEnd) < d) lo = m;
    else hi = m;
  }
  const sp = clamp(hi, 3, 16);
  const v = new THREE.Vector3((dx / d) * sp, 0, (dz / d) * sp);
  return { v, w: Ball.rolling(v), speed: sp };
}

// A lofted ball with backspin that first lands at `to` after about `T` seconds
export function loftKick(p, to, T = 1, spin = 9) {
  const dx = to.x - p.x;
  const dz = to.z - p.z;
  const d = Math.hypot(dx, dz) || 1;
  const hx = dx / d;
  const hz = dz / d;
  let vh = d / T;
  let vy = 0.5 * G * T;
  const w = spinFor('back', hx, hz, spin);
  for (let i = 0; i < 4; i++) {
    tv.set(hx * vh, vy, hz * vh);
    let land = null;
    simulate(p, tv, w, 3, (b, t) => {
      if (t > 0.1 && b.p.y <= R + 0.001) {
        land = { d: (b.p.x - p.x) * hx + (b.p.z - p.z) * hz, t };
        return true;
      }
      return false;
    });
    if (!land) break;
    vh *= d / Math.max(0.5, land.d);
    vy *= clamp(T / land.t, 0.8, 1.25);
  }
  return { v: new THREE.Vector3(hx * vh, vy, hz * vh), w, speed: Math.hypot(vh, vy) };
}

// A chip over the keeper: lands just over the goal line along the aim
export function chipKick(p, aim, s) {
  const t = aim.x * s > 0.15 ? (s * L - p.x) / aim.x : 9;
  const d = clamp(t, 3, 20) + 0.35;
  const to = { x: p.x + aim.x * d, z: p.z + aim.z * d };
  return loftKick(p, to, clamp(d / 8.5, 0.75, 1.45), 13);
}

// A tackle's poke: the ball squirts away from the tackler's foot
export function pokeKick(dir, toBall, rnd = Math.random) {
  const dx = dir.x * 0.65 + toBall.x * 0.35;
  const dz = dir.z * 0.65 + toBall.z * 0.35;
  const l = Math.hypot(dx, dz) || 1;
  const sp = 4.2 + rnd() * 2.2;
  const v = new THREE.Vector3((dx / l) * sp, 0.4 + rnd() * 0.9, (dz / l) * sp);
  return { v, w: Ball.rolling(v).multiplyScalar(0.6) };
}

// The trajectory of a kick for the aiming dots: points every `every` steps until it stops or crosses
// a goal line. Returns [{ x, y, z }].
export function trajectory(p, v, w, maxT = 1.6, every = 6, out = []) {
  out.length = 0;
  let i = 0;
  simulate(p, v, w, maxT, (b) => {
    if (++i % every === 0) out.push({ x: b.p.x, y: b.p.y, z: b.p.z });
    return Math.abs(b.p.x) > L + 0.3 || (b.v.lengthSq() < 0.05 && b.grounded);
  });
  return out;
}
