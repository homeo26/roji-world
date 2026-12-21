// The computer players. Field players spread out, run into space, pass, dribble past and shoot; they
// press the ball carrier and cover the other attacker. Keepers stand between the ball and the goal,
// read shots from the real ball physics and dive after a reaction time, then catch, parry or spill.
// g: the match (players, ball, sgn, field, keeperOf, level, rand, and the kicks: shoot, pass, tackle).
import { A } from '../../places/football/stadium.js';
import { R, simulate } from './ball.js';

const { L, W, GW, GH, BX, BZ } = A;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hyp = Math.hypot;

// ---------------------------------------------------------------- reading the play
function nearestOpp(g, team, x, z) {
  let best = null;
  let bd = Infinity;
  for (const o of g.players) {
    if (o.team === team || o.role !== 'field') continue;
    const d = hyp(o.p.x - x, o.p.z - z);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return [best, bd];
}
const openness = (g, team, x, z) => Math.min(6, nearestOpp(g, team, x, z)[1]);

// How close an opponent gets to the line from a to b
function laneGap(g, team, ax, az, bx, bz) {
  let gap = 9;
  const dx = bx - ax;
  const dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  for (const o of g.players) {
    if (o.team === team) continue;
    const t = clamp(((o.p.x - ax) * dx + (o.p.z - az) * dz) / l2, 0, 1);
    gap = Math.min(gap, hyp(o.p.x - (ax + dx * t), o.p.z - (az + dz * t)));
  }
  return gap;
}

// The earliest place on the ball's path that pl can get to in time
export function intercept(g, pl) {
  const path = g.ballPath();
  const spd = pl.top * 1.05;
  for (const q of path) {
    if (q.y > 1.1) continue;
    const d = Math.max(0, hyp(q.x - pl.p.x, q.z - pl.p.z) - 0.45);
    if (d / spd + 0.1 <= q.t) return q;
  }
  const e = path[path.length - 1];
  return e || { x: g.ball.p.x, z: g.ball.p.z, t: 3 };
}

function go(pl, x, z, spd, sprint = false) {
  pl.go.x = clamp(x, -BX + 0.8, BX - 0.8); // (as near the boards as a player can stand: football.js bounds)
  pl.go.z = clamp(z, -BZ + 0.8, BZ - 0.8);
  pl.go.spd = spd;
  pl.go.sprint = sprint;
}

// ---------------------------------------------------------------- field players
export function fieldThink(g, pl) {
  const b = g.ball;
  const c = b.ctrl;
  const lvl = g.level(pl.team);
  pl.think = 0.13 + g.rand() * 0.1 - lvl * 0.006;
  if (c === pl) return onBall(g, pl, lvl);
  if (b.held) return shape(g, pl, b.held.team === pl.team);
  if (c && c.team === pl.team) return support(g, pl, c);
  if (c && c.team !== pl.team) return defend(g, pl, c, lvl);
  loose(g, pl);
}

function onBall(g, pl, lvl) {
  const s = g.sgn(pl.team);
  const gx = s * L;
  const goalD = hyp(gx - pl.p.x, pl.p.z);
  const [opp, od] = nearestOpp(g, pl.team, pl.p.x, pl.p.z);
  const ahead = opp && (opp.p.x - pl.p.x) * s > -0.3;
  const pressed = opp && od < 1.6 && ahead;
  const mates = g.field(pl.team).filter((q) => q !== pl);
  // a teammate calls for it
  const caller = mates.find((m) => m.callFor > 0);
  if (caller && pl.own > 0.08) return g.pass(pl, caller, laneGap(g, pl.team, pl.p.x, pl.p.z, caller.p.x, caller.p.z) < 0.7);
  // shoot when close with a view of goal
  const view = Math.abs(pl.p.z) < goalD * 0.95 + 0.8;
  if (view && goalD < 9.5 + lvl * 0.3 && pl.own > 0.25) {
    const chance = (goalD < 5 ? 0.85 : goalD < 8 ? 0.45 : 0.22) + (pressed ? 0.3 : 0);
    if (g.rand() < chance) return aiShot(g, pl, goalD, lvl);
  }
  // pass to an open teammate further on, or out of trouble
  let best = null;
  let bs = -9;
  for (const m of mates) {
    const gap = laneGap(g, pl.team, pl.p.x, pl.p.z, m.p.x, m.p.z);
    const sc = openness(g, pl.team, m.p.x, m.p.z) * 0.6 + (m.p.x - pl.p.x) * s * 0.25 - (gap < 0.8 ? 2.5 : 0) + (m.human ? 0.4 : 0);
    if (sc > bs) {
      bs = sc;
      best = m;
    }
  }
  if (best && pl.own > 0.3) {
    const fwd = (best.p.x - pl.p.x) * s;
    if ((pressed && bs > 0.9) || (bs > 1.9 && fwd > 1.5 && g.rand() < 0.3 + lvl * 0.02)) return g.pass(pl, best, laneGap(g, pl.team, pl.p.x, pl.p.z, best.p.x, best.p.z) < 0.8);
  }
  if (pl.own > 3.2 && goalD < 14) return aiShot(g, pl, goalD, lvl);
  // dribble: the way to goal with the most room, curving in from the wings
  let bd = 0;
  let bv = -Infinity;
  const base = Math.atan2(-pl.p.z, gx - pl.p.x);
  for (let i = -4; i <= 4; i++) {
    const a = base + i * 0.36;
    const px = pl.p.x + Math.cos(a) * 2.2;
    const pz = pl.p.z + Math.sin(a) * 2.2;
    let v = (goalD - hyp(gx - px, pz)) * 0.9 - Math.abs(i) * 0.05;
    for (const o of g.players) if (o.team !== pl.team && o.role === 'field') v -= Math.max(0, 2.4 - hyp(o.p.x - px, o.p.z - pz)) * 1.2;
    v -= Math.max(0, Math.abs(pz) - (W - 1.6)) * 1.4 + Math.max(0, s * px - (L - 1.2)) * 1.5;
    if (v > bv) {
      bv = v;
      bd = a;
    }
  }
  const room = !opp || od > 3 || !ahead;
  go(pl, pl.p.x + Math.cos(bd) * 3, pl.p.z + Math.sin(bd) * 3, pl.top * 0.92, room && goalD > 6 && g.rand() < 0.6);
}

function aiShot(g, pl, goalD, lvl) {
  const s = g.sgn(pl.team);
  const kp = g.keeperOf(1 - pl.team);
  // the corner away from the keeper, now and then the near one
  const side = kp && Math.abs(kp.p.z) > 0.25 ? -Math.sign(kp.p.z) : g.rand() < 0.5 ? -1 : 1;
  const zt = side * (GW - 0.35 - g.rand() * 0.5) * (g.rand() < 0.15 ? -1 : 1);
  const dx = s * L - pl.p.x;
  const dz = zt - pl.p.z;
  const d = hyp(dx, dz) || 1;
  const k = goalD < 5.5 ? 0.18 + g.rand() * 0.22 : 0.5 + g.rand() * 0.26;
  const err = { yaw: (g.rand() - 0.5) * (0.13 - lvl * 0.009), h: (g.rand() - 0.5) * 0.5 };
  g.shoot(pl, { x: dx / d, z: dz / d }, k, err);
}

function support(g, pl, c) {
  const s = g.sgn(pl.team);
  pl.planT -= 1;
  if (pl.planT > 0 && pl.plan) return go(pl, pl.plan.x, pl.plan.z, pl.top * 0.85, pl.plan.sprint);
  pl.planT = 3;
  let best = null;
  let bv = -Infinity;
  for (const fx of [2.5, 4.5, 6.5]) {
    for (const fz of [-5, -3, 3, 5]) {
      const x = clamp(c.p.x + s * fx, -L + 1.5, L - 1.5);
      const z = clamp(c.p.z + fz, -W + 1, W - 1);
      let v = openness(g, pl.team, x, z) * 0.7 + s * (x - c.p.x) * 0.12 - (laneGap(g, pl.team, c.p.x, c.p.z, x, z) < 0.8 ? 2 : 0) - hyp(x - pl.p.x, z - pl.p.z) * 0.12;
      if (Math.abs(z) > W - 1.6) v -= 0.6;
      if (s * x > L - 1.2) v -= 1;
      if (v > bv) {
        bv = v;
        best = { x, z };
      }
    }
  }
  pl.plan = { ...best, sprint: hyp(best.x - pl.p.x, best.z - pl.p.z) > 4 };
  go(pl, best.x, best.z, pl.top * 0.85, pl.plan.sprint);
}

function defend(g, pl, c, lvl) {
  const s = g.sgn(pl.team);
  const own = -s * L;
  const team = g.field(pl.team);
  let presser = team[0];
  let pd = Infinity;
  for (const q of team) {
    const d = hyp(q.p.x - c.p.x, q.p.z - c.p.z) - (q.human ? 0.8 : 0);
    if (d < pd) {
      pd = d;
      presser = q;
    }
  }
  if (presser === pl || team.length === 1 || presser.human) {
    if (presser !== pl && presser.human) return cover(g, pl, c, own);
    // goal side of the carrier, then tackle when the ball is off their foot
    const gx = own - c.p.x;
    const gz = -c.p.z;
    const gl = hyp(gx, gz) || 1;
    const d = hyp(c.p.x - pl.p.x, c.p.z - pl.p.z);
    // close in goal side of the ball, then tackle (only a tackle wins a ball someone dribbles)
    const close = d < 2.2;
    const tx = close ? g.ball.p.x + (gx / gl) * 0.55 : c.p.x + (gx / gl) * 0.9;
    const tz = close ? g.ball.p.z + (gz / gl) * 0.55 : c.p.z + (gz / gl) * 0.9;
    go(pl, tx, tz, pl.top, d > 3);
    const bd = hyp(g.ball.p.x - pl.p.x, g.ball.p.z - pl.p.z);
    const loose = hyp(g.ball.p.x - c.p.x, g.ball.p.z - c.p.z) > 1.05; // (a dribbled ball runs up to 0.85 m ahead of the feet)
    if (bd < 1.35 && pl.tackleCd <= 0 && g.rand() < (loose ? 0.45 : 0.08) + lvl * 0.025 - (c.human ? 0.03 : 0)) g.tackle(pl, g.ball.p.x - pl.p.x, g.ball.p.z - pl.p.z);
    return;
  }
  cover(g, pl, c, own);
}

function cover(g, pl, c, own) {
  // mark the other attacker goal side, or stand between the ball and the goal
  const other = g.field(c.team).find((q) => q !== c);
  if (other) {
    const gx = own - other.p.x;
    const gz = -other.p.z;
    const gl = hyp(gx, gz) || 1;
    return go(pl, other.p.x + (gx / gl) * 1.6, other.p.z + (gz / gl) * 1.6, pl.top * 0.95);
  }
  go(pl, c.p.x + (own - c.p.x) * 0.45, c.p.z * 0.5, pl.top * 0.9);
}

function loose(g, pl) {
  const team = g.field(pl.team);
  let first = null;
  let ft = Infinity;
  for (const q of team) {
    const t = intercept(g, q).t - (q.human ? 0.25 : 0);
    if (t < ft) {
      ft = t;
      first = q;
    }
  }
  if (first === pl || team.length === 1) {
    const q = intercept(g, pl);
    return go(pl, q.x, q.z, pl.top, true);
  }
  // who gets there first decides whether to support or cover
  let them = Infinity;
  for (const o of g.field(1 - pl.team)) them = Math.min(them, intercept(g, o).t);
  const s = g.sgn(pl.team);
  if (ft <= them) go(pl, clamp(g.ball.p.x + s * 4, -L + 2, L - 2), g.ball.p.z > 0 ? g.ball.p.z - 4 : g.ball.p.z + 4, pl.top * 0.85);
  else go(pl, g.ball.p.x + (-s * L - g.ball.p.x) * 0.45, g.ball.p.z * 0.5, pl.top * 0.9);
}

function shape(g, pl, ours) {
  const s = g.sgn(pl.team);
  const i = g.field(pl.team).indexOf(pl);
  const z = i === 0 ? -3.5 : 3.5;
  go(pl, ours ? s * 4 : -s * 5, z, pl.top * 0.75);
}

// ---------------------------------------------------------------- keepers
const DIVE_T = 0.42;
export function keeperStep(g, kp, h) {
  const s = g.sgn(kp.team);
  const goalX = -s * L;
  const b = g.ball;
  const lvl = g.level(kp.team);
  kp.cd -= h;
  if (b.held === kp) {
    kp.go.x = kp.p.x;
    kp.go.z = kp.p.z;
    kp.go.spd = 0;
    if (kp.dive) {
      kp.dive.t = Math.max(kp.dive.t, DIVE_T) + h;
      if (kp.dive.t > 1.35) kp.dive = null;
      return;
    }
    kp.holdBall += h;
    if (kp.holdBall > 1.15) distribute(g, kp);
    return;
  }
  if (kp.dive) {
    const d = kp.dive;
    d.t += h;
    if (d.t < DIVE_T) kp.p.z += d.dir * d.v * (1 - d.t / 0.55) * h;
    kp.p.z = clamp(kp.p.z, -GW - 0.6, GW + 0.6);
    kp.go.spd = 0;
    if (d.t > 1.35) kp.dive = null;
    return;
  }
  // a shot coming: read it after a reaction time, then dive or step across
  kp.scan -= h;
  if (kp.scan <= 0) {
    kp.scan = 0.03;
    const toward = s * b.v.x < -2.5 && !b.ctrl;
    if (toward && !kp.plan) {
      const px = kp.p.x;
      let hit = null;
      simulate(b.p, b.v, b.w, 1.8, (q, t) => {
        if ((q.p.x - px) * s <= 0) {
          hit = { z: q.p.z, y: q.p.y, t };
          return true;
        }
        return false;
      });
      if (hit && Math.abs(hit.z) < GW + 0.7 && hit.y < GH + 0.5) {
        const err = (g.rand() - 0.5) * 2 * Math.max(0.06, 0.3 - lvl * 0.025);
        kp.plan = { z: hit.z + err, y: hit.y, at: g.time + Math.max(0.12, 0.27 - lvl * 0.014 + g.rand() * 0.1), t: g.time + hit.t };
      }
    } else if (!toward) kp.plan = null;
  }
  if (kp.plan && g.time >= kp.plan.at) {
    const pz = kp.plan.z;
    const y = kp.plan.y;
    const need = pz - kp.p.z;
    kp.plan = null;
    if (Math.abs(need) > 0.5 || y > 1.55) {
      kp.dive = { dir: Math.sign(need) || 1, t: 0, v: 2.6 + lvl * 0.1, y: clamp(y, 0.25, 1.7) };
      g.sound('dive');
      return;
    }
    kp.go.x = kp.p.x;
    kp.go.z = pz;
    kp.go.spd = kp.top;
    kp.set = 0.6;
    return;
  }
  if (kp.set > 0) {
    kp.set -= h;
    return;
  }
  // stand between the ball and the goal, come out for a loose ball in the box
  const bx = b.p.x - goalX;
  const far = Math.abs(bx);
  let tx = goalX + s * clamp(0.45 + (12 - far) * 0.06, 0.45, 1.3);
  let tz = clamp(b.p.z * (far < 6 ? 0.55 : 0.4), -(GW - 0.35), GW - 0.35);
  const inBox = far < 3.6 && Math.abs(b.p.z) < 4.2 && b.p.y < 1.2;
  const bs = hyp(b.v.x, b.v.z);
  if (inBox && !b.ctrl && bs < 6) {
    let them = Infinity;
    for (const o of g.players) if (o.team !== kp.team && o.role === 'field') them = Math.min(them, hyp(o.p.x - b.p.x, o.p.z - b.p.z));
    if (hyp(kp.p.x - b.p.x, kp.p.z - b.p.z) < them + 0.4) {
      tx = b.p.x;
      tz = b.p.z;
    }
  } else if (b.ctrl && b.ctrl.team !== kp.team && far < 7) {
    // narrow the angle as an attacker runs in
    tx = goalX + s * clamp(1.6 - far * 0.12, 0.6, 1.6);
  }
  kp.go.x = tx;
  kp.go.z = tz;
  kp.go.spd = kp.top;
}

function distribute(g, kp) {
  kp.holdBall = 0;
  let best = null;
  let bo = -1;
  for (const q of g.field(kp.team)) {
    const o = openness(g, kp.team, q.p.x, q.p.z) - (q.human ? 0 : 0.3);
    if (o > bo) {
      bo = o;
      best = q;
    }
  }
  if (best) g.pass(kp, best, bo < 2.2, true);
}

// The ball meets the keeper's hands or body: catch, parry, spill or (now and then) slip through.
// Returns true when the keeper dealt with it.
export function keeperContact(g, kp) {
  const b = g.ball;
  if (kp.cd > 0 || b.held || b.ctrl === kp) return false;
  const s = g.sgn(kp.team);
  const goalX = -s * L;
  if (Math.abs(kp.p.x - goalX) > 4.5) return false;
  const d = kp.dive;
  let ax;
  let ay;
  let az;
  let bx;
  let by;
  let bz;
  let rad;
  let hand = 0;
  if (d) {
    const e = clamp(d.t / 0.28, 0, 1) * (d.t < 1.05 ? 1 : 0);
    const yb = 0.35 + (d.y - 0.35) * 0.55 * e;
    ax = kp.p.x;
    ay = yb;
    az = kp.p.z - d.dir * 0.4;
    bx = kp.p.x;
    by = 0.35 + (d.y - 0.35) * e;
    bz = kp.p.z + d.dir * (0.2 + 0.35 * e);
    rad = 0.2;
  } else {
    ax = bx = kp.p.x;
    az = bz = kp.p.z;
    ay = 0.15 + kp.y;
    by = 1.45 + kp.y;
    rad = 0.32;
  }
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const l2 = dx * dx + dy * dy + dz * dz || 1;
  const t = clamp(((b.p.x - ax) * dx + (b.p.y - ay) * dy + (b.p.z - az) * dz) / l2, 0, 1);
  const dist = hyp(b.p.x - (ax + dx * t), b.p.y - (ay + dy * t), b.p.z - (az + dz * t));
  if (dist > R + rad) return false;
  if (d) hand = t; // 1: at the fingertips
  const sp = b.v.length();
  const lvl = g.level(kp.team);
  const wasShot = b.shot && sp > 6;
  kp.cd = 0.45;
  let catchP = clamp(1.25 - sp / 16, 0.12, 0.95) + lvl * 0.02;
  if (d) catchP *= 0.75 - hand * 0.35;
  if (b.p.y > 1.6) catchP *= 0.6;
  const r = g.rand();
  if (r < catchP) {
    g.keeperCatch(kp, wasShot);
    return true;
  }
  if (d && hand > 0.8 && sp > 11 && g.rand() < 0.42) {
    // only a fingertip: it still goes on
    b.v.multiplyScalar(0.78);
    b.v.z += -d.dir * 0.8;
    b.last = kp;
    g.say('fingertip', kp);
    return true;
  }
  if (r < catchP + (1 - catchP) * 0.62) {
    // parried away, wide or over
    const side = d ? d.dir : Math.sign(b.p.z) || 1;
    b.v.set(s * (2.2 + g.rand() * 2.5), 2.2 + g.rand() * 2.6, side * (2 + g.rand() * 3));
    b.w.set(0, 0, 0);
    b.last = kp;
    b.shot = false;
    g.keeperSave(kp, 'parry', wasShot);
    return true;
  }
  // spilled: it drops loose in front of the goal
  b.v.set(s * (0.8 + g.rand() * 1.8), 0.8 + g.rand() * 1.4, (g.rand() - 0.5) * 2.4);
  b.w.set(0, 0, 0);
  b.last = kp;
  b.shot = false;
  g.keeperSave(kp, 'spill', wasShot);
  return true;
}
