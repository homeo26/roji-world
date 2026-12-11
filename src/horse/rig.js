import { buildHorse, FORE, HIND, SOLE } from './model.js';
import { sitRider, mountRider } from './rider.js';

// How the horse moves. One update a frame: it picks the gait from the speed (walk, trot, canter,
// gallop), keeps each hoof planted on the ground while it bears weight, solves the leg joints to reach
// it, and moves the spine, neck, head, ears and tail to match. Nothing is allocated per frame.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const sstep = (a, b, x) => {
  const k = clamp((x - a) / (b - a), 0, 1);
  return k * k * (3 - 2 * k);
};
const damp = (a, b, r, dt) => a + (b - a) * (1 - Math.exp(-r * dt));
const frac = (x) => x - Math.floor(x);
// 0 outside [a, b], 1 inside, with soft edges of width e (all in the same unit as u)
const pulse = (u, a, b, e) => sstep(a, a + e, u) * (1 - sstep(b - e, b, u));

// A leg is three bones that fold together (elbow with knee, stifle with hock, as in a real horse), so
// one number, the fold f, sets its length. The table gives the length and direction for each f.
function chain(J, a1p, a2p, a1n, a2n, fmin) {
  const N = 32;
  const D = new Float32Array(N);
  const A = new Float32Array(N);
  const u = [1, 2, 3].map((i) => [J[i][0] - J[i - 1][0], J[i][1] - J[i - 1][1]]);
  let i0 = 0;
  for (let i = 0; i < N; i++) {
    const f = fmin + ((1 - fmin) * i) / (N - 1);
    const r1 = (f > 0 ? a1p : a1n) * f;
    const r2 = (f > 0 ? a2p : a2n) * f;
    let y = u[0][0];
    let z = u[0][1];
    let c = Math.cos(r1);
    let s = Math.sin(r1);
    y += u[1][0] * c - u[1][1] * s;
    z += u[1][0] * s + u[1][1] * c;
    c = Math.cos(r1 + r2);
    s = Math.sin(r1 + r2);
    y += u[2][0] * c - u[2][1] * s;
    z += u[2][0] * s + u[2][1] * c;
    D[i] = Math.hypot(y, z);
    A[i] = Math.atan2(z, -y); // from straight down, towards the front
    if (D[i] > D[i0]) i0 = i;
  }
  return { N, D, A, i0, fmin, a1p, a2p, a1n, a2n };
}
// In front the forearm swings forward and the cannon folds back under it; behind, the gaskin swings
// back and the cannon forward. Negative f straightens the leg past its standing pose.
const FT = chain(FORE, -1.3, 2.2, -1.0, 0, -0.6);
const HT = chain(HIND, 1.0, -1.5, 1.0, -1.5, -0.4);

// Reach the fetlock to (ty, tz), given from the leg's top joint in its parent bone's frame.
// par: the parent's pitch; psi: the hoof's pitch against the ground.
function solve(T, b, ty, tz, par, psi) {
  const d = Math.hypot(ty, tz);
  const { D, A, N } = T;
  let i = T.i0;
  let k = 0;
  if (d < D[i]) {
    while (i < N - 2 && D[i + 1] > d) i++;
    k = clamp((D[i] - d) / (D[i] - D[i + 1] || 1), 0, 1);
  }
  const f = T.fmin + ((1 - T.fmin) * (i + k)) / (N - 1);
  const r0 = A[i] + (A[i + 1] - A[i]) * k - Math.atan2(tz, -ty);
  const r1 = (f > 0 ? T.a1p : T.a1n) * f;
  const r2 = (f > 0 ? T.a2p : T.a2n) * f;
  b[0].rotation.x = r0;
  b[1].rotation.x = r1;
  b[2].rotation.x = r2;
  b[3].rotation.x = psi - par - r0 - r1 - r2;
}

// Per gait: share of the stride a hoof is down, how far it travels on the ground, lift in front and
// behind, how much the body sinks, and when each hoof lands in the stride (FL, FR, HL, HR).
const GAITS = [
  [0.62, 0.52, 0.09, 0.07, 0.03, 0.25, 0.75, 0, 0.5], // walk: four beats
  [0.42, 0.54, 0.15, 0.12, 0.042, 0.5, 1.0, 0, 0.5], // trot: diagonal pairs
  [0.34, 0.62, 0.2, 0.14, 0.056, 0.3, 0.6, 0, 0.3], // canter: three beats
  [0.24, 0.74, 0.26, 0.17, 0.065, 0.42, 0.54, 0, 0.12], // gallop: four beats and a moment in the air
];
const G = new Float32Array(9);

// Offsets of the two leg roots from the body bone, [y, z], and of each leg's top joint from its root
const CHEST = [0.05, 0.12];
const HINDQ = [0.12, -0.22];
const J_FORE = [FORE[0][0] - 1.05, FORE[0][1] - 0.12];
const J_HIND = [HIND[0][0] - 1.12, HIND[0][1] + 0.22];
const HOME = [FORE[3][1] + SOLE[1], FORE[3][1] + SOLE[1], HIND[3][1] + SOLE[1], HIND[3][1] + SOLE[1]];

// opts: see buildHorse, plus { seed, graze }
export function makeHorse(opts = {}) {
  const m = buildHorse(opts);
  const B = m.bones;
  const legB = [
    [B.fL0, B.fL1, B.fL2, B.fL3],
    [B.fR0, B.fR1, B.fR2, B.fR3],
    [B.hL0, B.hL1, B.hL2, B.hL3],
    [B.hR0, B.hR1, B.hR2, B.hR3],
  ];
  const hz = Float32Array.from(HOME); // each sole's place along the body, root frame
  const hy = new Float32Array(4); // its height
  const sw = new Uint8Array(4); // 0 planted, 1 swinging with the stride, 2 a step on its own clock
  const z0 = Float32Array.from(HOME);
  const st = new Float32Array(4);
  const psi = new Float32Array(4);
  const seed = opts.seed ?? 0;
  const full = !opts.headOnly;
  const H = {
    ...m,
    legs: [B.fL0, B.fR0, B.hL0, B.hR0],
    neck: B.neck,
    head: B.head,
    ears: [B.earL, B.earR],
    tail: B.tail,
    phase: 0,
    gait: 0,
    t: seed * 3.1,
    riderY: 0,
    riderLean: 0,
    beat: 0, // counts hoof falls (for the sound)
    graze: !!opts.graze,
    hz,
    hy,
    sw,
  };
  let mv = 0;
  let still = 0;
  let turnS = 0;
  let airS = 0;
  let lean = 0;
  let leanV = 0;
  let earTurn = 0;
  let seen = true;
  let unseen = 0;
  let lastT = null;
  let lastX = 0;
  let lastZ = 0;
  m.mesh.onBeforeRender = () => {
    seen = true;
  };

  // The rider gets on or off on this side (+1 left, -1 right): the horse takes the weight and turns an ear
  H.nudge = (side) => {
    leanV += side * 0.55;
    earTurn = side * 1.2;
  };

  // dt seconds; speed in m/s along the nose (negative backs up);
  // o: { turn: -1..1 (to the left is positive), air: in the air, vy: its upward speed, gather: 0..1 before a jump, calm: false to stop idle fidgets }
  H.update = (dt, speed = 0, o = null) => {
    dt = Math.min(dt, 0.1);
    const a = Math.abs(speed);
    const moving = a > 0.08;
    const sg = speed < 0 ? -1 : 1;
    H.t += dt;
    const t = H.t;
    // gait: 0 walk, 1 trot, 2 canter, 3 gallop, blended through the changes
    const g = sstep(1.7, 2.6, a) + sstep(4.3, 5.4, a) + sstep(6.6, 8, a);
    H.gait = g;
    const gi = Math.min(2, Math.floor(g));
    const gk = g - gi;
    for (let i = 0; i < 9; i++) G[i] = lerp(GAITS[gi][i], GAITS[gi + 1][i], gk);
    const beta = a > 8 ? Math.max(0.17, (G[0] * 8) / a) : G[0];
    const travel = G[1];
    if (moving) H.phase += (a * dt * beta) / travel;
    still = moving ? 0 : still + dt;
    mv = damp(mv, moving ? 1 : 0, 8, dt);
    // Out of sight, only the stride's clock runs
    if (!seen && unseen++ > 2) {
      for (let i = 0; i < 4; i++) {
        sw[i] = 0;
        hz[i] = HOME[i];
        hy[i] = 0;
      }
      return;
    }
    if (seen) unseen = 0;
    seen = false;
    const ph = H.phase;
    const wW = clamp(1 - g, 0, 1) * Math.min(1, a / 0.6);
    const wT = clamp(1 - Math.abs(g - 1), 0, 1);
    const wC = clamp(g - 1, 0, 1);
    const wG = clamp(g - 2, 0, 1);
    const air = o?.air ? 1 : 0;
    airS = damp(airS, air, air ? 18 : 12, dt);
    const gather = o?.gather || 0;
    const calm = !o || o.calm !== false;
    const idleK = calm ? sstep(0.8, 2.2, still) : 0;

    // ---- body: sinks a little with speed, bobs with the beat, rocks at the canter and gallop
    const bob = mv * (-wT * 0.014 * Math.cos(2 * TAU * (ph - 0.21)) + wC * (0.03 + 0.02 * wG) * Math.sin(TAU * (ph - 0.63)));
    const by = -G[4] * mv + bob * (1 - airS) - gather * 0.07;
    const tb = mv * wC * (0.05 + 0.03 * wG) * Math.sin(TAU * (ph - 0.3)) * (1 - airS) - gather * 0.1;
    const tc = mv * wC * 0.03 * Math.sin(TAU * (ph - 0.3));
    // the hindquarters tuck under before the hind hooves land and stretch as they push off
    const th = -mv * wC * (0.08 + 0.07 * wG) * Math.cos(TAU * (ph - 0.92)) * (1 - airS) - airS * 0.16 - gather * 0.12;
    // rest a hind hoof now and then
    const restN = Math.floor((t + seed * 3) / 14);
    const restK = full ? pulse(frac((t + seed * 3) / 14), 0.3, 0.8, 0.07) * idleK : 0;
    const restLeg = 2 + (restN & 1);
    // the horse takes the rider's weight: a damped lean
    leanV += (-lean * 60 - leanV * 9) * dt;
    lean += leanV * dt;
    earTurn = damp(earTurn, 0, 1.6, dt);
    B.body.position.y = 1.0 + by;
    B.body.rotation.x = tb;
    B.body.rotation.z = lean * 0.12 + (restLeg === 2 ? 1 : -1) * restK * 0.012;
    B.chest.rotation.x = tc;
    B.hind.rotation.x = th;
    B.hind.rotation.z = (restLeg === 2 ? -1 : 1) * restK * 0.035;
    const br = 1 + Math.sin(t * (1.7 + mv * 3) + seed) * (0.012 + mv * 0.006);
    B.belly.scale.set(br, br, 1);
    turnS = damp(turnS, clamp(o?.turn || 0, -1, 1), 5, dt);
    B.chest.rotation.y = turnS * 0.07;
    B.hind.rotation.y = -turnS * 0.07;

    // ---- hooves
    if (full) {
      const cb = Math.cos(tb);
      const sb = Math.sin(tb);
      let busy = sw[0] === 2 || sw[1] === 2 || sw[2] === 2 || sw[3] === 2;
      const q = clamp((o?.vy || 0) / 4, -1, 1); // 1 rising, -1 falling
      for (let i = 0; i < 4; i++) {
        const fore = i < 2;
        const lift = fore ? G[2] : G[3];
        const land = HOME[i] + (moving ? sg * travel * 0.5 : 0);
        const lp = frac(ph - G[5 + i]);
        let s = 0;
        if (airS > 0.5) {
          // over a fence the hooves come down again under the body
          sw[i] = 0;
          hz[i] = damp(hz[i], HOME[i] + (fore ? 0.12 : 0.05), 10, dt);
        } else if (sw[i] === 2) {
          st[i] += dt / 0.24;
          s = Math.min(1, st[i]);
          hz[i] = lerp(z0[i], moving ? HOME[i] + sg * travel * 0.3 : HOME[i], s * s * (3 - 2 * s));
          if (s >= 1) sw[i] = 0;
        } else if (sw[i] === 1) {
          if (!moving) {
            sw[i] = 2;
            st[i] = (lp - beta) / (1 - beta);
            busy = true;
          } else if (lp < beta) {
            sw[i] = 0;
            hz[i] = land - speed * dt * 0.5;
            H.beat++;
          } else {
            s = (lp - beta) / (1 - beta);
            hz[i] = lerp(z0[i], land, s * s * (3 - 2 * s));
          }
        } else {
          hz[i] -= speed * dt;
          const off = (HOME[i] - hz[i]) * sg;
          if (moving && lp >= beta) {
            sw[i] = 1;
            z0[i] = hz[i];
          } else if (moving ? off > travel * 0.5 + 0.1 || off < -travel * 0.5 - 0.12 : !busy && still > 0.12 && Math.abs(off) > 0.05) {
            sw[i] = 2;
            st[i] = 0;
            z0[i] = hz[i];
            busy = true;
          }
        }
        const up = sw[i] ? (sw[i] === 2 ? Math.max(0.05, lift * 0.6) : lift) * Math.sin(Math.PI * s) : 0;
        hy[i] = sw[i] ? damp(hy[i], up, 45, dt) : damp(hy[i], 0, 60, dt);
        // the hoof tips toe-down as it leaves the ground and levels out before it lands
        const pk = 0.55 + 0.15 * g;
        const pt = sw[i] ? (s < 0.55 ? 0.9 * Math.sin((Math.PI * s) / 0.55) : -0.2 * Math.sin((Math.PI * (s - 0.55)) / 0.45)) * pk : 0;
        psi[i] = damp(psi[i], pt, 30, dt);
        // the fetlock's target on the ground, seen from the leg's top joint in its parent's frame
        const root = fore ? CHEST : HINDQ;
        const J = fore ? J_FORE : J_HIND;
        const tp = fore ? tc : th;
        const ct = Math.cos(tp);
        const sn = Math.sin(tp);
        const ly = root[0] + J[0] * ct - J[1] * sn;
        const lz = root[1] + J[0] * sn + J[1] * ct;
        const jy = 1.0 + by + ly * cb - lz * sb;
        const jz = ly * sb + lz * cb;
        let fy = hy[i] - SOLE[0];
        let fz = hz[i] - SOLE[1];
        let ps = psi[i];
        if (i === restLeg && restK > 0) {
          fy += restK * 0.05;
          fz += restK * 0.035;
          ps += restK * 0.75;
        }
        const ry = fy - jy;
        const rz = fz - jz;
        const par = tb + tp;
        const cp = Math.cos(par);
        const sp = Math.sin(par);
        let ty = ry * cp + rz * sp;
        let tz = -ry * sp + rz * cp;
        if (airS > 0.001 || gather > 0) {
          // in the air: the forelegs fold up tight and reach out to land; the hind legs trail from the
          // push, tuck over the fence, then come under to land
          let ay;
          let az;
          if (fore) {
            const tuck = sstep(-0.95, -0.15, q);
            ay = lerp(-0.84, -0.4, tuck);
            az = lerp(0.3, 0.2, tuck);
          } else {
            const trail = sstep(0.1, 0.9, q);
            const reach = sstep(-0.35, -1, q);
            ay = lerp(lerp(-0.52, -0.86, trail), -0.8, reach);
            az = lerp(lerp(0.02, -0.36, trail), 0.16, reach);
          }
          ty = lerp(ty, ay, airS);
          tz = lerp(tz, az, airS);
          ps = lerp(ps, fore ? 0.5 : 0.3, airS);
          if (!fore && gather > 0) tz += gather * 0.1; // hind hooves well under before the push
        }
        solve(fore ? FT : HT, legB[i], ty, tz, par, ps);
      }
    }

    // ---- neck and head: nod at the walk, reach out and down with speed, bend into a turn
    const stretch = mv * (0.06 * wT + (0.2 + 0.18 * wG) * wC) + airS * 0.28 - gather * 0.12;
    const nod = mv * (wW * 0.07 * Math.cos(2 * TAU * (ph - 0.3)) + wC * 0.07 * Math.sin(TAU * (ph - 0.35))) * (1 - airS);
    const look = Math.sin(t * 0.31 + seed) * 0.12 * idleK;
    // a nibble at the ground now and then, and a shake of the head
    const grazeK = H.graze ? pulse(frac((t + seed * 5) / 23), 0.55, 0.78, 0.045) * idleK : 0;
    const shake = pulse(frac((t + seed * 7) / 19), 0.4, 0.44, 0.012) * idleK;
    const sh = Math.sin(t * 24) * shake;
    B.neck.rotation.set(stretch + nod + grazeK * 1.15, turnS * 0.22 + look, 0);
    B.neck2.rotation.set(stretch * 0.3 + nod * 0.5 + grazeK * 0.4, turnS * 0.2 + look * 0.6, sh * 0.1);
    B.head.rotation.set(0.55 - stretch * 0.9 - nod * 0.8 + grazeK * 0.3, turnS * 0.1, sh * 0.16);
    B.jaw.rotation.x = grazeK * (0.1 + 0.08 * Math.sin(t * 9));
    // ears: forward when calm, back at the gallop, a flick now and then, one turned to the rider
    const flick = Math.max(0, Math.sin(t * 0.9 + seed * 3)) ** 12;
    const flick2 = Math.max(0, Math.sin(t * 0.7 + seed * 5)) ** 12;
    B.earL.rotation.set(-0.4 * wG * mv - flick * 0.5, Math.sin(t * 0.6 + seed) * 0.35 * idleK + Math.max(0, earTurn) * 0.7, sh * 0.5);
    B.earR.rotation.set(-0.4 * wG * mv - flick2 * 0.5, Math.sin(t * 0.47 + seed * 2.1) * 0.35 * idleK + Math.min(0, earTurn) * 0.7, sh * 0.5);
    // tail: hangs and swishes; streams out behind at speed
    const fly = Math.min(1, a / 9);
    const swish = 0.1 + 0.25 * pulse(frac((t + seed) / 9), 0.2, 0.45, 0.05) * idleK;
    B.tail.rotation.set(0.1 + fly * 0.55 + mv * 0.06 * Math.sin(TAU * ph) + airS * 0.3, 0, Math.sin(t * 1.7 + seed) * swish);
    B.tail2.rotation.set(fly * 0.3, 0, Math.sin(t * 1.7 + seed - 0.9) * swish * 1.4);
    B.tail3.rotation.set(fly * 0.22, 0, Math.sin(t * 1.7 + seed - 1.8) * swish * 1.8);

    // ---- what the rider does with it: sits the walk, rises to the trot, goes forward at the gallop and over a fence
    H.riderY = mv * (wT * 0.05 * (0.5 - 0.5 * Math.cos(TAU * (ph - 0.21))) + wC * 0.035) + airS * 0.05;
    H.riderLean = mv * (0.08 * wT + (0.16 + 0.14 * wG) * wC) + airS * 0.18 + gather * 0.1;
  };

  // Seat a kid that is already a child of H.seat with pose 'ride': from now on the horse finishes its
  // pose every frame (legs round the saddle, hands on the reins, following the gait), until the kid's
  // pose changes.
  const seated = (kd) => (kd.pose === 'ride' ? sitRider(kd, H, turnS) : (kd.poseFn = null));
  H.sit = (kid) => {
    kid.poseFn = seated;
  };
  // Getting on (k 0 to 1) or off (1 to 0). side: +1 from the horse's left, -1 from its right;
  // from: { x, y, z } where the kid stands, in the seat's frame.
  H.getOn = (kid, k, side, from) => mountRider(kid, H, k, side, from);

  // The old call: animate(dt, speed)
  H.animate = (dt, speed) => H.update(dt, speed);

  // For a horse someone else moves about (led on a rope, wandering): works out the speed from how far
  // the root went since the last call. t: seconds.
  H.auto = (t, o = null) => {
    const e = m.root.matrixWorld.elements;
    const x = e[12];
    const z = e[14];
    if (lastT === null || t - lastT > 0.5 || t < lastT) {
      lastT = t;
      lastX = x;
      lastZ = z;
      H.update(0.016, 0, o);
      return;
    }
    const dt = t - lastT;
    if (dt <= 0) return;
    // along the nose: the root's +Z axis in the world
    const fx = e[8];
    const fz = e[10];
    const fl = Math.hypot(fx, fz) || 1;
    const v = ((x - lastX) * fx + (z - lastZ) * fz) / fl / dt;
    lastT = t;
    lastX = x;
    lastZ = z;
    H.update(dt, Math.abs(v) < 0.05 ? 0 : clamp(v, -3, 12), o);
  };
  return H;
}
