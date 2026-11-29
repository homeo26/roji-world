// The last few seconds of play, kept for the slow-motion replay after a goal. Each device records what
// it shows (30 frames a second) and plays it back on its own.
import * as THREE from 'three';

const KEEP = 3.2; // seconds
const qa = new THREE.Quaternion();
const qb = new THREE.Quaternion();

export class Recorder {
  constructor() {
    this.frames = [];
    this.acc = 0;
  }

  clear() {
    this.frames.length = 0;
  }

  // t: match time (seconds). ball: { p, q }, players: [{ p, y, yaw, v, kickT, dive }]
  record(dt, t, ball, players) {
    this.acc += dt;
    if (this.acc < 1 / 30 && this.frames.length) return;
    this.acc = 0;
    const f = {
      t,
      b: [ball.p.x, ball.p.y, ball.p.z, ball.q.x, ball.q.y, ball.q.z, ball.q.w],
      p: players.map((p) => [p.p.x, p.y, p.p.z, p.yaw, Math.hypot(p.v.x, p.v.z), p.kickT, p.dive ? p.dive.dir : 0, p.dive ? p.dive.t : 0, p.dash > 0 ? 1 : 0]),
    };
    this.frames.push(f);
    while (this.frames.length && t - this.frames[0].t > KEEP) this.frames.shift();
  }

  // The recorded moment around match time t: { b, p } interpolated, or null
  at(t) {
    const F = this.frames;
    if (!F.length) return null;
    if (t <= F[0].t) return F[0];
    for (let i = F.length - 1; i >= 0; i--) {
      if (F[i].t <= t) {
        const a = F[i];
        const b = F[i + 1];
        if (!b) return a;
        const k = (t - a.t) / Math.max(1e-4, b.t - a.t);
        const L = (x, y) => x + (y - x) * k;
        qa.set(a.b[3], a.b[4], a.b[5], a.b[6]);
        qb.set(b.b[3], b.b[4], b.b[5], b.b[6]);
        qa.slerp(qb, k);
        return {
          b: [L(a.b[0], b.b[0]), L(a.b[1], b.b[1]), L(a.b[2], b.b[2]), qa.x, qa.y, qa.z, qa.w],
          p: a.p.map((pa, j) => {
            const pb = b.p[j] || pa;
            const dy = Math.atan2(Math.sin(pb[3] - pa[3]), Math.cos(pb[3] - pa[3]));
            return [L(pa[0], pb[0]), L(pa[1], pb[1]), L(pa[2], pb[2]), pa[3] + dy * k, L(pa[4], pb[4]), pb[5] >= 0 && pa[5] >= 0 ? L(pa[5], pb[5]) : pb[5], pb[6] || pa[6], L(pa[7], pb[7]), pb[8]];
          }),
        };
      }
    }
    return F[0];
  }

  get first() {
    return this.frames[0]?.t ?? 0;
  }

  get last() {
    return this.frames[this.frames.length - 1]?.t ?? 0;
  }
}
