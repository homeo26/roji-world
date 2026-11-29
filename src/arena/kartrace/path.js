import * as THREE from 'three';

// Small path helpers for the Kart Race: rounded control polygons and open side paths (the shortcuts),
// with the same at(s, d) / yaw(s) / project(x, z) shape as the closed loop in places/karting/track.js.

// Round the corners of a closed control polygon (Chaikin), so no bend is too tight.
export function smooth(pts, n) {
  for (let k = 0; k < n; k++) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    pts = out;
  }
  return pts;
}

// An open path through points [[x, z], ...] sampled every ~0.5 m. d > 0 is the driver's left.
export function makePath(points, step = 0.5) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const L = curve.getLength();
  const N = Math.max(8, Math.ceil(L / step));
  const ds = L / N;
  const raw = curve.getSpacedPoints(N);
  const n = N + 1;
  const px = new Float32Array(n);
  const pz = new Float32Array(n);
  const tx = new Float32Array(n);
  const tz = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    px[i] = raw[i].x;
    pz[i] = raw[i].z;
  }
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const dx = px[b] - px[a];
    const dz = pz[b] - pz[a];
    const l = Math.hypot(dx, dz) || 1;
    tx[i] = dx / l;
    tz[i] = dz / l;
  }
  const idx = (s) => {
    const u = Math.min(N - 1e-6, Math.max(0, s / ds));
    const i = Math.floor(u);
    return [i, Math.min(n - 1, i + 1), u - i];
  };
  const P = {
    L,
    N: n,
    ds,
    px,
    pz,
    mod: (s) => Math.min(L, Math.max(0, s)),
    at(s, d = 0, out = new THREE.Vector3()) {
      const [i, j, f] = idx(s);
      const ux = tx[i] + (tx[j] - tx[i]) * f;
      const uz = tz[i] + (tz[j] - tz[i]) * f;
      const l = Math.hypot(ux, uz) || 1;
      return out.set(px[i] + (px[j] - px[i]) * f + (uz / l) * d, 0, pz[i] + (pz[j] - pz[i]) * f - (ux / l) * d);
    },
    yaw(s) {
      const [i, j, f] = idx(s);
      return Math.atan2(tx[i] + (tx[j] - tx[i]) * f, tz[i] + (tz[j] - tz[i]) * f);
    },
    project(x, z) {
      let best = Infinity;
      let bi = 0;
      for (let i = 0; i < n; i++) {
        const dx = x - px[i];
        const dz = z - pz[i];
        const q = dx * dx + dz * dz;
        if (q < best) {
          best = q;
          bi = i;
        }
      }
      const dx = x - px[bi];
      const dz = z - pz[bi];
      const s = Math.min(L, Math.max(0, bi * ds + dx * tx[bi] + dz * tz[bi]));
      return { s, d: dx * tz[bi] - dz * tx[bi], u: s / L };
    },
  };
  return P;
}

// Shortest signed difference a - b on a loop of length L
export function wrap(a, b, L) {
  let d = a - b;
  while (d > L / 2) d -= L;
  while (d < -L / 2) d += L;
  return d;
}

// The straightest stretch near p (metres from the start), for pads, rows and ramps
export function straightest(T, S, p, span = 14, look = [-6, 8]) {
  let best = p;
  let bb = Infinity;
  for (let k = -span; k <= span; k += 2) {
    let b = 0;
    for (let o = look[0]; o <= look[1]; o += 2) b += Math.abs(T.bend(S(p + k + o)));
    if (b < bb) {
      bb = b;
      best = p + k;
    }
  }
  return best;
}
