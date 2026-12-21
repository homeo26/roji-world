// The football's physics, stepped at a fixed 120 Hz so a kick flies the same at any frame rate.
// In the air: gravity, air drag and the Magnus push of spin (curl and backspin). On the grass: it slides
// until it rolls, then slows by rolling resistance and stops. Bounces lose energy and trade speed for
// spin. It bounces off the posts, the crossbar and the boards; the net catches it and lets it drop.
import * as THREE from 'three';
import { A } from '../../places/football/stadium.js';

export const R = 0.24; // ball radius
export const G = 14; // gravity on the ball
export const STEP = 1 / 120;
const DRAG = 0.01; // quadratic air drag, per metre
const MAGNUS = 0.022; // sideways push per (rad/s x m/s)
const SPIN_AIR = 0.25; // spin lost per second in the air
const E_GROUND = 0.6; // bounce on grass
const MU_BOUNCE = 0.5;
const MU = 0.42; // grass friction while the ball slides
export const ROLL = 1.9; // rolling resistance: m/s per second
export const ROLL_V = 0.16; // and per m/s of speed
const E_POST = 0.72;
const PR = 0.065; // post and bar radius
const NET_IN = 0.55; // how far into the ball the net gives (in radii)
const { L, GW, GH, GD, GDT, BX, BZ } = A;
const BH = 0.62; // the boards' height: a ball higher than this flies out of play
const BANK = 0.45; // the banked strip at the foot of the boards, metres wide
const BANK_G = 6.5; // and how hard it rolls a ball back in at the board itself, m/s/s
const C = (GD - GDT) / GH; // back net: depth = GD - C * height
const CN = Math.hypot(1, C);

const V = () => new THREE.Vector3();
const FRAME = [];
for (const s of [-1, 1]) {
  FRAME.push({ s, a: new THREE.Vector3(s * L, 0, -GW), b: new THREE.Vector3(s * L, GH, -GW), part: 'post' });
  FRAME.push({ s, a: new THREE.Vector3(s * L, 0, GW), b: new THREE.Vector3(s * L, GH, GW), part: 'post' });
  FRAME.push({ s, a: new THREE.Vector3(s * L, GH, -GW), b: new THREE.Vector3(s * L, GH, GW), part: 'bar' });
}
const seg = V();
const near = V();
const dq = new THREE.Quaternion();
const ax = V();

export class Ball {
  constructor() {
    this.p = new THREE.Vector3(0, R, 0);
    this.v = V();
    this.w = V(); // spin, rad/s (world axes)
    this.q = new THREE.Quaternion(); // how it has rolled, for the mesh
    this.inGoal = 0; // -1 or 1: went in through the mouth of that goal
    this.out = null; // { x, z, end } once it flew over the boards (end: over an end line)
  }

  set(p, v, w) {
    this.p.copy(p);
    this.v.copy(v);
    this.w.copy(w);
    if (this.p.y < R) this.p.y = R;
    this.out = null;
    return this;
  }

  copy(o) {
    this.p.copy(o.p);
    this.v.copy(o.v);
    this.w.copy(o.w);
    this.inGoal = o.inGoal;
    this.out = o.out;
    return this;
  }

  // Spin of a ball rolling with velocity v (no slip at the contact point)
  static rolling(v, out = V()) {
    return out.set(v.z / R, 0, -v.x / R);
  }

  get grounded() {
    return this.p.y <= R + 1e-3 && this.v.y <= 0.01;
  }

  // One fixed step. ev(kind, strength, extra) hears bounces, posts, the bar, boards and the net.
  step(h = STEP, ev = null) {
    const { p, v, w } = this;
    if (this.grounded) {
      p.y = R;
      v.y = 0;
      // slide toward rolling, then rolling resistance
      const sx = v.x + R * w.z;
      const sz = v.z - R * w.x;
      const s = Math.hypot(sx, sz);
      if (s > 1e-4) {
        const d = Math.min(MU * G * h, s / 2.5);
        const dx = (-sx / s) * d;
        const dz = (-sz / s) * d;
        v.x += dx;
        v.z += dz;
        w.x += (-1.5 * dz) / R;
        w.z += (1.5 * dx) / R;
      }
      // the foot of the boards is banked: a ball rolling slowly along them, or lying in a corner, comes
      // away from them (it used to lie flush against them, where nobody could get a foot behind it)
      const ez = Math.abs(p.z) - (BZ - 0.06 - R - BANK);
      const ex = Math.abs(p.x) - (BX - 0.06 - R - BANK);
      if (ez > 0) v.z -= Math.sign(p.z) * BANK_G * Math.min(1, ez / BANK) * h;
      if (ex > 0 && Math.abs(p.z) > GW) v.x -= Math.sign(p.x) * BANK_G * Math.min(1, ex / BANK) * h;
      // and outside a goal's side netting, where no field player can stand (they are kept off the goal):
      // a ball lying against the net rolls away from it into the pocket beside the goal
      const en = BANK - (Math.abs(p.z) - GW - R);
      if (Math.abs(p.x) > L && en > 0 && en <= BANK + 0.05) v.z += Math.sign(p.z) * BANK_G * Math.min(1, en / BANK) * h;
      const sp = Math.hypot(v.x, v.z);
      if (sp > 0) {
        const dec = (ROLL + ROLL_V * sp) * h;
        const k = sp > dec ? (sp - dec) / sp : 0;
        v.x *= k;
        v.z *= k;
        w.x *= k;
        w.z *= k;
      } else {
        w.x = w.z = 0;
      }
      w.y *= Math.exp(-2.5 * h);
    } else {
      const sp = v.length();
      // gravity, drag and the Magnus push (w x v)
      const mx = MAGNUS * (w.y * v.z - w.z * v.y);
      const my = MAGNUS * (w.z * v.x - w.x * v.z);
      const mz = MAGNUS * (w.x * v.y - w.y * v.x);
      v.x += (mx - DRAG * sp * v.x) * h;
      v.y += (my - DRAG * sp * v.y - G) * h;
      v.z += (mz - DRAG * sp * v.z) * h;
      w.multiplyScalar(Math.exp(-SPIN_AIR * h));
    }
    const px = p.x;
    p.addScaledVector(v, h);
    // the grass
    if (p.y < R) {
      p.y = R;
      if (v.y < -1.0) {
        const jn = (1 + E_GROUND) * -v.y;
        v.y = -v.y * E_GROUND;
        const sx = v.x + R * w.z;
        const sz = v.z - R * w.x;
        const s = Math.hypot(sx, sz);
        if (s > 1e-4) {
          const d = Math.min(MU_BOUNCE * jn, s / 2.5);
          const dx = (-sx / s) * d;
          const dz = (-sz / s) * d;
          v.x += dx;
          v.z += dz;
          w.x += (-1.5 * dz) / R;
          w.z += (1.5 * dx) / R;
        }
        w.y *= 0.7;
        ev?.('bounce', Math.min(1, jn / 12));
      } else v.y = 0;
    }
    this.collide(px, ev);
    // the mesh rolls with the spin
    const wl = w.length();
    if (wl > 1e-4) {
      dq.setFromAxisAngle(ax.copy(w).divideScalar(wl), wl * h);
      this.q.premultiply(dq);
    }
  }

  collide(px, ev) {
    const { p, v, w } = this;
    // boards round the pitch; a ball over them is out of play and flies on
    if (this.out) {
      for (const s of [-1, 1]) this.net(s, px, ev);
      return;
    }
    const high = p.y > (Math.abs(p.z) < GW + 0.6 ? 0.47 : BH + R * 0.5);
    const zl = BZ - 0.06 - R;
    const xl = BX - 0.06 - R;
    if (high && (Math.abs(p.z) > zl + R || Math.abs(p.x) > xl + R)) {
      this.out = { x: p.x, z: p.z, end: Math.abs(p.x) > xl + R };
      return;
    }
    if (Math.abs(p.z) > zl && !high) {
      const sz = Math.sign(p.z);
      p.z = sz * zl;
      if (v.z * sz > 0) {
        ev?.('board', Math.min(1, Math.abs(v.z) / 10));
        v.z = -v.z * 0.55;
        v.x *= 0.85;
        w.multiplyScalar(0.6);
      }
    }
    if (Math.abs(p.x) > xl && !high) {
      const sx = Math.sign(p.x);
      p.x = sx * xl;
      if (v.x * sx > 0) {
        ev?.('board', Math.min(1, Math.abs(v.x) / 10));
        v.x = -v.x * 0.55;
        v.z *= 0.85;
        w.multiplyScalar(0.6);
      }
    }
    // posts and crossbars: capsules
    for (const f of FRAME) {
      if (Math.abs(p.x - f.a.x) > R + PR + 0.05) continue;
      seg.subVectors(f.b, f.a);
      const t = Math.max(0, Math.min(1, near.subVectors(p, f.a).dot(seg) / seg.lengthSq()));
      near.copy(f.a).addScaledVector(seg, t);
      const dx = p.x - near.x;
      const dy = p.y - near.y;
      const dz = p.z - near.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < R + PR && d > 1e-6) {
        const nx = dx / d;
        const ny = dy / d;
        const nz = dz / d;
        p.set(near.x + nx * (R + PR), Math.max(R, near.y + ny * (R + PR)), near.z + nz * (R + PR));
        const vn = v.x * nx + v.y * ny + v.z * nz;
        if (vn < 0) {
          const k = (1 + E_POST) * vn;
          v.x -= k * nx;
          v.y -= k * ny;
          v.z -= k * nz;
          w.multiplyScalar(0.5);
          ev?.(f.part, Math.min(1, -vn / 12), f.s);
        }
      }
    }
    // the nets of both goals
    for (const s of [-1, 1]) this.net(s, px, ev);
  }

  net(s, px, ev) {
    const { p, v } = this;
    const u = s * p.x - L; // depth behind this goal line
    const pu = s * px - L;
    if (u < -R - 0.3 && this.inGoal !== s) return;
    const y = p.y;
    const back = (yy) => GD - C * Math.max(0, Math.min(GH, yy));
    if (this.inGoal !== s && pu <= 0 && u > 0 && Math.abs(p.z) < GW && y < GH) this.inGoal = s;
    if (this.inGoal === s) {
      if (u < -R) {
        this.inGoal = 0;
        return;
      }
      if (u < 0) return; // still in the mouth
      let hit = 0;
      const zl = GW - R * NET_IN;
      if (Math.abs(p.z) > zl) {
        const sz = Math.sign(p.z);
        p.z = sz * zl;
        if (v.z * sz > 0) {
          hit = Math.max(hit, Math.abs(v.z));
          v.z = -v.z * 0.08;
          v.x *= 0.7;
          v.y *= 0.8;
        }
      }
      const yl = GH - R * NET_IN;
      if (p.y > yl) {
        p.y = yl;
        if (v.y > 0) {
          hit = Math.max(hit, v.y);
          v.y = -v.y * 0.1;
          v.x *= 0.7;
          v.z *= 0.7;
        }
      }
      // the sloping back of the net
      const sig = (s * p.x - L + C * p.y - GD) / CN + R * NET_IN;
      if (sig > 0) {
        const nu = 1 / CN;
        const ny = C / CN;
        p.x -= s * nu * sig;
        p.y = Math.max(R, p.y - ny * sig);
        const vn = v.x * s * nu + v.y * ny;
        if (vn > 0) {
          hit = Math.max(hit, vn);
          v.x -= 1.08 * vn * s * nu;
          v.y -= 1.08 * vn * ny;
          v.x *= 0.65;
          v.z *= 0.65;
        }
      }
      if (hit > 1.2) ev?.('net', Math.min(1, hit / 14), s);
      return;
    }
    // from outside: the netting is soft but solid
    if (u <= 0 || u > GD + R) return;
    if (Math.abs(p.z) >= GW && Math.abs(p.z) < GW + R && y < GH + R * 0.3 && u < back(y)) {
      const sz = Math.sign(p.z);
      p.z = sz * (GW + R);
      if (v.z * sz < 0) {
        v.z = -v.z * 0.2;
        v.x *= 0.8;
        ev?.('side', Math.min(1, Math.abs(v.z) / 4), s);
      }
      return;
    }
    if (Math.abs(p.z) >= GW) return;
    if (u <= GDT && y >= GH && y < GH + R) {
      p.y = GH + R;
      if (v.y < 0) v.y = -v.y * 0.25;
      v.x *= 0.85;
      v.z *= 0.85;
      return;
    }
    // behind the back of the net there is no room before the fence: out it goes round the side
    const sig = (u + C * y - GD) / CN; // > 0 outside the back
    if (sig >= -R * 0.2 && y < 0.6 && u > GDT * 0.5) {
      const sz = Math.sign(p.z) || 1;
      p.z = sz * (GW + R + 0.02);
      if (v.z * sz < 0) v.z = -v.z * 0.3;
      v.z += sz * 0.6;
    } else if (sig >= 0 && sig < R && y < GH + R) {
      // landing on the sloping back from outside: it rolls off
      const push = R - sig;
      p.x += (s * push) / CN;
      p.y += (C * push) / CN;
      const vn = (v.x * s + v.y * C) / CN;
      if (vn < 0) {
        v.x -= (1.2 * vn * s) / CN;
        v.y -= (1.2 * vn * C) / CN;
      }
    }
  }
}

// Where a ball goes from a state, without anyone touching it. Calls visit(ball, t) after each step;
// stops when visit returns true or after maxT seconds. Uses one scratch ball.
const scratch = new Ball();
export function simulate(p, v, w, maxT, visit) {
  scratch.set(p, v, w);
  scratch.inGoal = 0;
  scratch.q.identity();
  const n = Math.ceil(maxT / STEP);
  for (let i = 1; i <= n; i++) {
    scratch.step(STEP, null);
    if (visit(scratch, i * STEP)) return scratch;
  }
  return scratch;
}

// Ground distance a ball rolling at v0 covers until it slows to v1
export function rollDistance(v0, v1 = 0) {
  const f = (v) => v / ROLL_V - (ROLL / (ROLL_V * ROLL_V)) * Math.log(ROLL + ROLL_V * v);
  return Math.max(0, f(v0) - f(v1));
}
