import * as THREE from 'three';
import { mat, mesh } from '../util.js';
import { strand, spherePath, onSphere, merge, revolve, tube } from './geo.js';
import { buildHijab } from './hijab.js';

// Hairstyles for Kid (src/kid.js): a cap and a back piece as before, with locks of hair on top (bangs,
// side locks, the nape, tails) that taper to soft points, so the hair reads as clumps of strands. The
// strand texture and its shine come from the hair material (kid.js).
//
// The locks merge into one mesh per zone, placed at a height that code hiding hair under hats and
// helmets already understands (pieces whose centre is over 0.1 above the head centre hide under a
// helmet, see addHelmet in src/places/karting/kart.js):
//   crown:  sticks up (buns, puffs, a quiff, spikes); hidden by helmets and by a cap or sun hat
//   fringe: the forehead and the top; hidden by helmets
//   low:    round the face and the nape; never hidden
const ANCHOR = { crown: new THREE.Vector3(0, 0.25, 0), fringe: new THREE.Vector3(0, 0.15, 0), low: new THREE.Vector3(0, -0.12, 0) };
const Q = new THREE.Quaternion();
const S = new THREE.Vector3();
const V = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);

// Deterministic jitter per hairstyle, so a kid looks the same every time
function rand(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

export function buildHair(kid, style, hair, accent, HC, look) {
  const H = kid.head;
  const zones = { crown: [], fringe: [], low: [] };
  const r = rand(style.length * 977 + 13);
  const put = (zone, geometry, matrix = null) => zones[zone].push({ geometry, matrix });
  const add = (m) => {
    H.add(m);
    return m;
  };
  const sph = (rad, th, az) => onSphere(HC, rad, th, az);
  // A lock growing out of the head: its root starts a little inside, so its open end never shows
  const lock = (zone, points, o = {}) => {
    points[0] = points[0].clone().sub(HC).multiplyScalar(0.95).add(HC);
    put(zone, strand(points, { center: HC, ...o }));
  };
  // A ball of hair (a bun, a curl) placed by position and scale
  const ball = (zone, rad, pos, scale = [1, 1, 1], rot = null, seg = [14, 10]) => {
    const g = new THREE.SphereGeometry(rad, seg[0], seg[1]);
    Q.identity();
    if (rot) Q.setFromEuler(new THREE.Euler(...rot));
    put(zone, g, new THREE.Matrix4().compose(pos, Q.clone(), S.set(...scale).clone()));
  };
  // Scale a path round the head centre (to follow a back piece that is wider than round)
  const scaled = (pts, sx = 1, sy = 1, sz = 1) => pts.map((p) => p.sub(HC).multiply(V.set(sx, sy, sz)).add(HC));

  const cap = (len = 1.12, rad = 0.33) => {
    const m = add(mesh(new THREE.SphereGeometry(rad, 32, 16, 0, Math.PI * 2, 0, len), hair));
    m.position.copy(HC);
    m.material.side = THREE.DoubleSide;
    return m;
  };
  const back = (start = 0.85, len = 1.42, win = 1.55, sx = 1.04, rad = 0.335) => {
    const m = add(mesh(new THREE.SphereGeometry(rad, 32, 18, Math.PI / 2 + win / 2, Math.PI * 2 - win, start, len), hair));
    m.position.copy(HC);
    m.scale.set(sx, 1, 1.02);
    return m;
  };
  // Locks across the forehead, from azimuth a0 to a1 (0 is the front, + the kid's left)
  const bangs = ({ n = 7, a0 = -0.85, a1 = 0.85, th0 = 0.5, th1 = 1.26, side = 0.06, w = 0.064, t = 0.026, lift = 0.016, flick = 0.004, tip = 0.32, sweep = 0, jitter = 0.03, alt = 0.04, inward = 0.1 } = {}) => {
    for (let i = 0; i < n; i++) {
      const k = n === 1 ? 0.5 : i / (n - 1);
      const a = a0 + (a1 - a0) * k;
      const end = th1 + side * Math.abs(a) + (i % 2 ? alt : -alt * 0.5) + (r() - 0.5) * jitter;
      lock('fringe', spherePath(HC, 0.322, th0, end, a, a + sweep - a * inward, { lift, flick }), { width: w, thick: t, tip, root: 0.85, belly: 0.4 });
    }
  };
  // A lock framing the face in front of the ear, down to th1
  const sideLocks = ({ az = 1.02, th0 = 0.8, th1 = 1.85, w = 0.054, t = 0.022, drop = 0, tip = 0.25, extra = 0 } = {}) => {
    for (const s of [1, -1]) {
      const pts = spherePath(HC, 0.324, th0, th1, az * s, (az + 0.08) * s, { lift: 0.008, flick: 0.004 });
      if (drop) {
        const last = pts[pts.length - 1];
        pts.push(last.clone().add(V.set(0.012 * s, -drop * 0.5, -0.01)), last.clone().add(V.set(0.02 * s, -drop, -0.02)));
      }
      lock('low', pts, { width: w, thick: t, tip });
      for (let e = 0; e < extra; e++) {
        const a2 = (az + 0.3 + e * 0.28) * s;
        lock('low', spherePath(HC, 0.326, th0 + 0.15, th1 - 0.05 + e * 0.04, a2, a2 + 0.06 * s, { lift: 0.008 }), { width: w * 0.95, thick: t, tip });
      }
    }
  };
  // Short pointed clumps round the back hem, from az (each side of the back) between th0 and th1
  const nape = ({ n = 10, spread = 1.35, th0 = 0.86, th1 = 2.1, rad = 0.338, w = 0.062, t = 0.02, flick = -0.006, sx = 1.04, sz = 1.02, zone = 'low' } = {}) => {
    for (let i = 0; i < n; i++) {
      const a = Math.PI - spread + (2 * spread * i) / (n - 1);
      const end = th1 + (r() - 0.5) * 0.12;
      lock(zone, scaled(spherePath(HC, rad, th0, end, a, a + (r() - 0.5) * 0.1, { lift: 0.006, flick }), sx, 1, sz), { width: w, thick: t, tip: 0.3, belly: 0.4 });
    }
  };
  // A swinging piece of hair: its parts are built in head space and moved into the pivot's space
  const swing = (pos, base, soft = false, side = 0, extra = []) => {
    const pivot = new THREE.Group();
    pivot.position.copy(pos);
    // Over a hood or a backpack, hair down the back hangs a little further out
    if (!side && kid.backPush && pos.y <= HC.y) {
      pivot.position.z -= kid.backPush;
      base = [base[0], base[1] + kid.backPush * 2.5];
    }
    add(pivot);
    const list = [];
    const toPivot = new THREE.Matrix4().makeTranslation(-pos.x, -pos.y, -pos.z);
    const piece = (geometry, matrix = null) => list.push({ geometry, matrix: matrix ? toPivot.clone().multiply(matrix) : toPivot.clone() });
    kid.tails.push({ pivot, side, base, soft });
    return {
      pivot,
      piece,
      lock: (pts, o) => piece(strand(pts, o)),
      done() {
        if (list.length) {
          const m = mesh(merge(list), hair);
          pivot.add(m);
          for (const it of list) it.geometry.dispose();
        }
        // A hair tie sits where the tail begins, which does not move when the tail swings: it goes on the
        // head, so it draws with the head's pieces and not as one more piece for each tail
        for (const e of extra) {
          e.position.add(pivot.position);
          add(e);
        }
      },
    };
  };
  // A soft hair tie wrapped round a tail where it starts, facing along dir
  const scrunchie = (pos, dir, rad = 0.042) => {
    const t = mesh(new THREE.TorusGeometry(rad, 0.019, 6, 12), accent);
    t.position.copy(pos);
    t.quaternion.setFromUnitVectors(Z, dir.clone().normalize());
    return t;
  };
  // A tail of twisted locks round a centre line (pivot space), thinning to a tip
  const tail = (sw, line, { n = 4, rad = 0.04, w = 0.05, t = 0.034, twist = 1.4, tip = 0.05 } = {}) => {
    const curve = new THREE.CatmullRomCurve3(line);
    for (let k = 0; k < n; k++) {
      const pts = [];
      const ph = (k / n) * Math.PI * 2;
      for (let i = 0; i <= 6; i++) {
        const v = i / 6;
        const c = curve.getPointAt(v);
        const a = ph + v * twist;
        const rr = rad * (1 - v * 0.7);
        pts.push(c.add(V.set(Math.cos(a) * rr, 0, Math.sin(a) * rr)));
      }
      const out = new THREE.Vector3(Math.cos(ph + twist * 0.4), 0, Math.sin(ph + twist * 0.4));
      sw.lock(pts, { width: w, thick: t, tip, out, root: 0.7 });
    }
  };

  // Locks wound round a bun (a ball of hair at c of radius rad)
  const woundBun = (c, rad, n = 3, zone = 'crown') => {
    for (let k = 0; k < n; k++) {
      const tilt = k * (3.15 / n) + 0.3;
      const pts = [];
      for (let i = 0; i <= 7; i++) {
        const a = (i / 7) * Math.PI * 1.5 + k;
        pts.push(new THREE.Vector3(Math.cos(a) * rad, Math.sin(a) * rad * 0.35, Math.sin(a) * rad).applyAxisAngle(new THREE.Vector3(1, 0, 0), tilt).add(c));
      }
      put(zone, strand(pts, { center: c, width: rad * 0.45, thick: 0.016, tip: 0.2, root: 0.6 }));
    }
  };
  // A hair tie round the base of a bun or a knot, facing along dir; it hides with that part under a hat
  const tieRing = (pos, dir, rad, material, zone = 'crown') => {
    const t = add(mesh(new THREE.TorusGeometry(rad, 0.02, 8, 16), material));
    t.position.copy(pos);
    t.quaternion.setFromUnitVectors(Z, dir.clone().normalize());
    t.userData[zone] = true;
    return t;
  };

  switch (style) {
    case 'bald': {
      // Grown-ups only: a bald crown with a horseshoe of short hair round the back and sides
      const ring = add(mesh(new THREE.TorusGeometry(0.27, 0.05, 8, 24, Math.PI * 1.25), hair));
      ring.position.set(HC.x, HC.y + 0.01, HC.z - 0.01);
      ring.rotation.set(Math.PI / 2 - 0.12, 0, Math.PI * 0.875);
      ring.scale.set(1.12, 1.1, 1);
      return;
    }
    case 'pigtails': {
      cap();
      back();
      bangs();
      sideLocks({ th1: 1.78 });
      nape({ n: 7, spread: 1.1, th1: 2.05 });
      for (const s of [1, -1]) {
        const pos = new THREE.Vector3(HC.x + 0.27 * s, HC.y - 0.02, HC.z - 0.1);
        const tie = scrunchie(new THREE.Vector3(0.006 * s, -0.008, 0), V.set(0.62 * s, -0.78, 0).clone(), 0.04);
        const sw = swing(pos, [0.15 * s, 0.2], false, s, [tie]);
        // A full tail like before (a soft ellipsoid with a round tip), wrapped in twisted locks
        sw.piece(new THREE.SphereGeometry(0.11, 12, 8), new THREE.Matrix4().compose(V.set(0.05 * s, -0.15, -0.02).clone().add(pos), Q.setFromEuler(new THREE.Euler(0, 0, 0.35 * s)).clone(), S.set(0.78, 1.42, 0.78).clone()));
        sw.piece(new THREE.SphereGeometry(0.06, 8, 6), new THREE.Matrix4().makeTranslation(0.1 * s + pos.x, -0.29 + pos.y, -0.02 + pos.z));
        tail(sw, [new THREE.Vector3(0.012 * s, -0.03, 0), new THREE.Vector3(0.065 * s, -0.11, 0), new THREE.Vector3(0.095 * s, -0.21, -0.01), new THREE.Vector3(0.1 * s, -0.3, 0), new THREE.Vector3(0.085 * s, -0.36, 0.02)].map((p) => p.add(pos)), { n: 4, rad: 0.07, w: 0.05, t: 0.03, twist: 1.1, tip: 0.2 });
        sw.done();
      }
      break;
    }
    case 'ponytail': {
      cap();
      back(0.85, 1.35);
      bangs({ n: 6, a0: -0.75, a1: 0.8, sweep: 0.12, th1: 1.24 });
      sideLocks({ th1: 1.7, w: 0.04 });
      // Gathered back toward the tie
      for (let i = 0; i < 6; i++) {
        const a = Math.PI - 1.1 + (2.2 * i) / 5;
        lock('fringe', [sph(0.326, 1.05, a), sph(0.334, 0.9, a + (Math.PI - a) * 0.4), new THREE.Vector3(HC.x + (a - Math.PI) * 0.04, HC.y + 0.15, HC.z - 0.29)], { width: 0.06, thick: 0.016, tip: 0.5, root: 1 });
      }
      const pos = new THREE.Vector3(HC.x, HC.y + 0.16, HC.z - 0.3);
      const tie = scrunchie(new THREE.Vector3(0, -0.005, -0.012), new THREE.Vector3(0, 0.45, -1), 0.045);
      const sw = swing(pos, [0, 0.35], false, 0, [tie]);
      sw.piece(new THREE.SphereGeometry(0.1, 14, 10), new THREE.Matrix4().compose(V.set(0, -0.2, -0.06).clone().add(pos), Q.identity().clone(), S.set(0.8, 1.75, 0.8).clone()));
      tail(sw, [new THREE.Vector3(0, -0.01, -0.02), new THREE.Vector3(0, -0.06, -0.09), new THREE.Vector3(0, -0.18, -0.105), new THREE.Vector3(0, -0.31, -0.075), new THREE.Vector3(0.01, -0.41, -0.02)].map((p) => p.add(pos)), { n: 5, rad: 0.05, w: 0.055, t: 0.034, twist: 1.1 });
      sw.done();
      break;
    }
    case 'bob': {
      cap();
      const b = back(0.85, 1.72, 1.6, 1.1);
      b.scale.z = 1.06;
      bangs({ n: 9, a0: -0.92, a1: 0.92, tip: 0.5, w: 0.05, side: 0.02, th1: 1.28 });
      // The hem curls in under the jaw
      for (let i = 0; i < 13; i++) {
        const a = 0.92 + ((Math.PI * 2 - 1.84) * i) / 12;
        lock('low', scaled(spherePath(HC, 0.336, 1.3, 2.34 + (r() - 0.5) * 0.08, a, a, { lift: 0.008, flick: -0.016, n: 6 }), 1.1, 1, 1.06), { width: 0.064, thick: 0.02, tip: 0.35 });
      }
      break;
    }
    case 'long': {
      cap();
      back(0.85, 1.55, 1.55, 1.06);
      bangs({ n: 5, a0: -0.66, a1: 0.66, th1: 1.25 });
      sideLocks({ th1: 2.05, drop: 0.16, w: 0.052, extra: 1 });
      const pos = new THREE.Vector3(HC.x, HC.y - 0.08, HC.z - 0.16);
      const sw = swing(pos, [0, 0.08], true);
      longHair(sw, { n: 9, len: 0.46, wave: 0, pos });
      sw.done();
      break;
    }
    case 'wavy': {
      cap();
      back(0.85, 1.55, 1.55, 1.06);
      // Swept to one side from a part on the left
      for (let i = 0; i < 6; i++) {
        const a = 0.55 - i * 0.26;
        lock('fringe', spherePath(HC, 0.318, 0.45 + i * 0.03, 1.2 + Math.abs(a) * 0.1 + i * 0.02, 0.62, a - 0.2, { lift: 0.018, flick: 0.006 }), { width: 0.058, thick: 0.022, tip: 0.08 });
      }
      sideLocks({ th1: 2.0, drop: 0.2, w: 0.054, extra: 1 });
      const pos = new THREE.Vector3(HC.x, HC.y - 0.08, HC.z - 0.16);
      const sw = swing(pos, [0, 0.08], true);
      longHair(sw, { n: 11, len: 0.5, wave: 0.028, pos });
      sw.done();
      break;
    }
    case 'buns': {
      cap();
      back(0.85, 1.3);
      bangs();
      sideLocks({ th1: 1.75, w: 0.042 });
      nape({ n: 7, spread: 1.1, th1: 2.0 });
      for (const s of [1, -1]) {
        const c = new THREE.Vector3(HC.x + 0.17 * s, HC.y + 0.27, HC.z - 0.04);
        ball('crown', 0.112, c);
        // Locks wound round the bun
        for (let k = 0; k < 3; k++) {
          const tilt = k * 1.05 + 0.3;
          const pts = [];
          for (let i = 0; i <= 7; i++) {
            const a = (i / 7) * Math.PI * 1.5 + k;
            const p = new THREE.Vector3(Math.cos(a) * 0.112, Math.sin(a) * 0.112 * 0.35, Math.sin(a) * 0.112).applyAxisAngle(new THREE.Vector3(1, 0, 0), tilt);
            pts.push(p.add(c));
          }
          put('crown', strand(pts, { center: c, width: 0.05, thick: 0.016, tip: 0.2, root: 0.6 }));
        }
        const t = add(mesh(new THREE.TorusGeometry(0.07, 0.022, 8, 16), accent));
        t.position.set(HC.x + 0.15 * s, HC.y + 0.2, HC.z - 0.02);
        t.quaternion.setFromUnitVectors(Z, V.set(0.5 * s, 0.86, -0.1).normalize());
      }
      break;
    }
    case 'braid': {
      cap();
      back(0.85, 1.4);
      bangs({ n: 6, a0: -0.8, a1: 0.7, sweep: -0.2, th1: 1.25 });
      sideLocks({ th1: 1.8, w: 0.045 });
      for (let i = 0; i < 6; i++) {
        const a = Math.PI - 1.3 + (2.6 * i) / 5;
        lock('low', [sph(0.336, 1.25, a), sph(0.343, 1.75, a + (Math.PI - a) * 0.5), new THREE.Vector3(HC.x + (a - Math.PI) * 0.03, HC.y - 0.12, HC.z - 0.3)], { width: 0.062, thick: 0.017, tip: 0.5, root: 1 });
      }
      const pos = new THREE.Vector3(HC.x, HC.y - 0.12, HC.z - 0.28);
      const sw = swing(pos, [0, 0.2], false);
      const seg = new THREE.SphereGeometry(1, 12, 9);
      for (let k = 0; k < 8; k++) {
        const size = 0.064 - k * 0.0035;
        const p = new THREE.Vector3((k % 2 ? 0.014 : -0.014) * (1 - k * 0.06), -0.025 - k * 0.052, -0.008 * k).add(pos);
        sw.piece(seg, new THREE.Matrix4().compose(p, Q.setFromEuler(new THREE.Euler(0.15, 0, (k % 2 ? 0.62 : -0.62))).clone(), S.set(size * 1.05, size * 0.72, size * 0.8).clone()));
      }
      // A tuft below the tie
      const end = new THREE.Vector3(0, -0.44, -0.07).add(pos);
      for (let k = -1; k <= 1; k++) sw.lock([end.clone(), end.clone().add(V.set(k * 0.02, -0.05, -0.005)), end.clone().add(V.set(k * 0.04, -0.1, 0.004))], { width: 0.03, thick: 0.016, tip: 0.05, out: new THREE.Vector3(k * 0.5, 0, -1).normalize() });
      const tie = scrunchie(new THREE.Vector3(0, -0.43, -0.068), new THREE.Vector3(0, 1, 0.1), 0.034);
      sw.done();
      sw.pivot.add(tie);
      seg.dispose();
      break;
    }
    case 'puffs': {
      cap(1.18);
      back(0.8, 1.15, 1.85, 1.04);
      // Curls along the hairline and the nape
      for (let i = 0; i < 15; i++) {
        const a = -1.25 + (2.5 * i) / 14;
        ball('fringe', 0.052 + r() * 0.012, sph(0.318, 1.08 + Math.abs(a) * 0.12, a), [1, 0.9, 0.8], null, [8, 6]);
      }
      for (let i = 0; i < 12; i++) {
        const a = Math.PI - 1.5 + (3 * i) / 11;
        ball('low', 0.056 + r() * 0.012, sph(0.33, 1.95 + r() * 0.12, a), [1, 1, 1], null, [8, 6]);
      }
      for (const s of [1, -1]) {
        const c = new THREE.Vector3(HC.x + 0.2 * s, HC.y + 0.25, HC.z - 0.05);
        ball('crown', 0.125, c, [1, 0.95, 1], null, [16, 12]);
        for (let k = 0; k < 14; k++) {
          const th = Math.acos(1 - 2 * ((k + 0.5) / 14));
          const ph = k * 2.4;
          const n = new THREE.Vector3(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph));
          if (n.dot(V.set(-s, -0.6, 0).normalize()) > 0.55) continue; // not into the head
          ball('crown', 0.058 + r() * 0.016, c.clone().addScaledVector(n, 0.11), [1, 1, 1], null, [9, 7]);
        }
        const t = add(mesh(new THREE.TorusGeometry(0.075, 0.022, 8, 16), accent));
        t.position.set(HC.x + 0.15 * s, HC.y + 0.17, HC.z - 0.03);
        t.quaternion.setFromUnitVectors(Z, V.set(0.55 * s, 0.84, 0).normalize());
      }
      break;
    }
    case 'highbun': {
      cap();
      back(0.85, 1.3);
      bangs({ n: 7, th1: 1.22 });
      sideLocks({ th1: 1.7, w: 0.042 });
      // Swept up from the nape and the sides to a bun on top
      const c = new THREE.Vector3(HC.x, HC.y + 0.37, HC.z - 0.09);
      for (let i = 0; i < 8; i++) {
        const a = Math.PI - 1.45 + (2.9 * i) / 7;
        lock('fringe', [sph(0.336, 1.72, a), sph(0.342, 1.2, a), sph(0.338, 0.62, a + (Math.PI - a) * 0.3), new THREE.Vector3(HC.x, HC.y + 0.31, HC.z - 0.09)], { width: 0.062, thick: 0.016, tip: 0.5, root: 1 });
      }
      ball('crown', 0.13, c, [1, 0.82, 1]);
      woundBun(c, 0.13, 3);
      tieRing(new THREE.Vector3(HC.x, HC.y + 0.3, HC.z - 0.085), V.set(0, 1, -0.25), 0.075, accent);
      break;
    }
    case 'sidepony': {
      cap();
      back(0.85, 1.35);
      bangs({ n: 6, a0: -0.8, a1: 0.75, sweep: 0.28, th1: 1.24 });
      lock('low', spherePath(HC, 0.324, 0.8, 1.8, -1.02, -1.1, { lift: 0.008, flick: 0.004 }), { width: 0.05, thick: 0.022, tip: 0.25 });
      nape({ n: 6, spread: 1.0, th1: 1.9 });
      // Gathered low behind her left ear, then over the shoulder
      const pos = new THREE.Vector3(HC.x + 0.25, HC.y - 0.05, HC.z - 0.17);
      for (let i = 0; i < 7; i++) {
        const a = 0.95 + (2.6 * i) / 6;
        lock('low', [sph(0.326, 0.95, a), sph(0.338, 1.45, a + (2.2 - a) * 0.5), pos.clone().add(V.set(-0.01, 0.01, 0.01))], { width: 0.058, thick: 0.016, tip: 0.5, root: 1 });
      }
      const tie = scrunchie(new THREE.Vector3(0.004, -0.004, 0.004), new THREE.Vector3(0.45, -0.85, 0.2), 0.042);
      const sw = swing(pos, [0.12, 0.22], false, 1, [tie]);
      sw.piece(new THREE.SphereGeometry(0.1, 14, 10), new THREE.Matrix4().compose(V.set(0.04, -0.17, 0.03).clone().add(pos), Q.setFromEuler(new THREE.Euler(0.15, 0, 0.25)).clone(), S.set(0.75, 1.6, 0.75).clone()));
      tail(sw, [new THREE.Vector3(0.01, -0.02, 0), new THREE.Vector3(0.05, -0.1, 0.02), new THREE.Vector3(0.07, -0.2, 0.045), new THREE.Vector3(0.065, -0.3, 0.065), new THREE.Vector3(0.045, -0.38, 0.075)].map((p) => p.add(pos)), { n: 5, rad: 0.05, w: 0.054, t: 0.032, twist: 1.2 });
      sw.done();
      break;
    }
    case 'twinbraids': {
      cap();
      back(0.85, 1.4);
      // Parted in the middle
      bangs({ n: 4, a0: 0.14, a1: 0.85, sweep: 0.22, th1: 1.22 });
      bangs({ n: 4, a0: -0.85, a1: -0.14, sweep: -0.22, th1: 1.22 });
      sideLocks({ th1: 1.7, w: 0.04 });
      nape({ n: 5, spread: 0.7, th1: 1.9 });
      const seg = new THREE.SphereGeometry(1, 12, 9);
      for (const s of [1, -1]) {
        const pos = new THREE.Vector3(HC.x + 0.2 * s, HC.y - 0.12, HC.z - 0.25);
        // The hair of each side gathered into its braid
        for (let i = 0; i < 4; i++) {
          const a = (0.95 + i * 0.55) * s;
          lock('low', [sph(0.334, 1.15, a), sph(0.342, 1.6, (a + 2.6 * s) / 2), pos.clone().add(V.set(-0.01 * s, 0.015, 0.01))], { width: 0.06, thick: 0.017, tip: 0.5, root: 1 });
        }
        const sw = swing(pos, [0.1 * s, 0.18], false, s);
        for (let k = 0; k < 7; k++) {
          const size = 0.055 - k * 0.003;
          const p = new THREE.Vector3(((k % 2 ? 0.012 : -0.012) + 0.006 * k) * s, -0.025 - k * 0.047, -0.008 * k).add(pos);
          sw.piece(seg, new THREE.Matrix4().compose(p, Q.setFromEuler(new THREE.Euler(0.15, 0, k % 2 ? 0.62 : -0.62)).clone(), S.set(size * 1.05, size * 0.72, size * 0.8).clone()));
        }
        const end = new THREE.Vector3(0.045 * s, -0.37, -0.06).add(pos);
        for (let k = -1; k <= 1; k++) sw.lock([end.clone(), end.clone().add(V.set(k * 0.016, -0.045, -0.004)), end.clone().add(V.set(k * 0.032, -0.085, 0.004))], { width: 0.026, thick: 0.014, tip: 0.05, out: new THREE.Vector3(k * 0.5, 0, -1).normalize() });
        const tie = scrunchie(new THREE.Vector3(0.045 * s, -0.36, -0.058), new THREE.Vector3(0, 1, 0.1), 0.03);
        sw.done();
        sw.pivot.add(tie);
      }
      seg.dispose();
      break;
    }
    case 'pixie': {
      cap(1.2);
      back(0.8, 1.25, 1.95, 1.03);
      // A short fringe swept to one side, with soft points
      for (let i = 0; i < 6; i++) {
        lock('fringe', spherePath(HC, 0.322, 0.38 + i * 0.06, 1.15 + i * 0.022, 0.55 - i * 0.1, -0.2 - i * 0.16, { lift: 0.024, flick: 0.012 }), { width: 0.066, thick: 0.026, tip: 0.2 });
      }
      // A little volume on top, wisps in front of the ears and a short nape
      for (let i = 0; i < 6; i++) {
        const a = Math.PI * 0.5 + (Math.PI * i) / 5;
        lock('fringe', spherePath(HC, 0.322, 0.22, 0.62, a, a + 0.35, { lift: 0.026, flick: 0.016 }), { width: 0.062, thick: 0.024, tip: 0.12 });
      }
      sideLocks({ az: 1.25, th0: 1.05, th1: 1.66, w: 0.046, t: 0.018, tip: 0.15 });
      nape({ n: 9, spread: 1.4, th1: 1.8, flick: 0.012, w: 0.058 });
      break;
    }
    case 'halfup': {
      cap();
      back(0.85, 1.55, 1.55, 1.06);
      bangs({ n: 5, a0: -0.7, a1: 0.7, th1: 1.24, sweep: 0.1 });
      sideLocks({ th1: 2.0, drop: 0.14, w: 0.05 });
      // The top half gathered back into a little bun, the rest down her back
      const c = new THREE.Vector3(HC.x, HC.y + 0.21, HC.z - 0.33);
      for (let i = 0; i < 6; i++) {
        const a = Math.PI - 1.0 + (2.0 * i) / 5;
        lock('fringe', [sph(0.326, 1.0, a), sph(0.336, 0.8, a + (Math.PI - a) * 0.5), new THREE.Vector3(HC.x + (a - Math.PI) * 0.03, HC.y + 0.2, HC.z - 0.3)], { width: 0.058, thick: 0.016, tip: 0.5, root: 1 });
      }
      ball('fringe', 0.078, c, [1, 0.9, 0.85]);
      woundBun(c, 0.078, 2, 'fringe');
      tieRing(new THREE.Vector3(HC.x, HC.y + 0.205, HC.z - 0.29), V.set(0, 0.25, -1), 0.05, accent, 'fringe');
      const pos = new THREE.Vector3(HC.x, HC.y - 0.08, HC.z - 0.16);
      const sw = swing(pos, [0, 0.08], true);
      longHair(sw, { n: 9, len: 0.44, wave: 0.012, pos });
      sw.done();
      break;
    }
    case 'hijab':
      // A headscarf in the accent colour (src/looks/hijab.js)
      buildHijab(kid, look, HC, add);
      return;
    // ------------------------------------------------------------ boys
    case 'curly': {
      cap(1.15);
      back(0.8, 1.05, 1.95, 1.04);
      for (let i = 0; i < 30; i++) {
        const th = 0.22 + (i % 4) * 0.26 + (r() - 0.5) * 0.08;
        const ph = (i / 30) * Math.PI * 2 * 3.1;
        if (th > 0.9 && Math.cos(ph) > 0.4) continue;
        const p = sph(0.33, th, ph);
        const zone = p.y - HC.y > 0.24 ? 'crown' : p.y - HC.y > 0.1 ? 'fringe' : 'low';
        ball(zone, 0.075 + r() * 0.022, p, [1, 0.92, 1], null, [9, 7]);
      }
      for (let i = 0; i < 9; i++) {
        const a = -0.8 + (1.6 * i) / 8;
        ball('fringe', 0.05 + r() * 0.012, sph(0.315, 1.08 + Math.abs(a) * 0.15, a), [1, 0.85, 0.75], null, [9, 7]);
      }
      nape({ n: 8, spread: 1.4, th1: 1.95, w: 0.05 });
      break;
    }
    case 'spiky': {
      cap(1.15);
      back(0.8, 1.05, 1.95, 1.03);
      for (let i = 0; i < 15; i++) {
        const th = 0.12 + (i % 3) * 0.3 + (r() - 0.5) * 0.06;
        const ph = (i / 15) * Math.PI * 2 + (r() - 0.5) * 0.3;
        const n = new THREE.Vector3(Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph));
        const bend = n.clone().add(V.set(0, 0.5, -0.35)).normalize();
        const p0 = HC.clone().addScaledVector(n, 0.27);
        const p1 = HC.clone().addScaledVector(n.clone().lerp(bend, 0.4).normalize(), 0.37);
        const p2 = HC.clone().addScaledVector(bend, 0.45 + r() * 0.04);
        const zone = p1.y - HC.y > 0.2 ? 'crown' : 'fringe';
        put(zone, strand([p0, p1, p2], { out: V.set(-n.z, 0, n.x).normalize().clone(), width: 0.06, thick: 0.034, tip: 0, belly: 0.2, root: 1 }));
      }
      // Front spikes over the forehead
      for (const a of [-0.45, -0.1, 0.25, 0.55]) lock('fringe', spherePath(HC, 0.318, 0.6, 1.17, a, a * 1.1, { lift: 0.012, flick: 0.03 }), { width: 0.06, thick: 0.024, tip: 0 });
      nape({ n: 7, spread: 1.3, th1: 1.85 });
      break;
    }
    case 'sidepart': {
      cap(1.18);
      back(0.8, 1.05, 1.95, 1.03);
      // Swept from a part on the left across the forehead
      for (let i = 0; i < 6; i++) {
        lock('fringe', spherePath(HC, 0.32, 0.42 + i * 0.05, 1.12 + i * 0.025, 0.6 - i * 0.05, -0.35 - i * 0.18, { lift: 0.03 - i * 0.003, flick: 0.006 }), { width: 0.064, thick: 0.026, tip: 0.1 });
      }
      sideLocks({ az: 1.32, th0: 1.1, th1: 1.62, w: 0.04, t: 0.016 });
      nape({ n: 8, spread: 1.35, th1: 1.85 });
      break;
    }
    case 'buzz': {
      cap(1.24, 0.316);
      back(0.8, 1.0, 1.95, 1.0, 0.318);
      break;
    }
    case 'quiff': {
      cap(1.2);
      back(0.8, 1.05, 1.95, 1.03);
      for (let i = 0; i < 7; i++) {
        const a = -0.5 + (1.0 * i) / 6;
        const pts = [sph(0.312, 1.16, a), sph(0.358, 0.96, a * 0.95), sph(0.385, 0.7, a * 0.85), sph(0.37, 0.42, a * 0.7), sph(0.34, 0.18, a * 0.5)];
        lock('crown', pts, { width: 0.074, thick: 0.032, tip: 0.35, root: 0.9, belly: 0.35 });
      }
      sideLocks({ az: 1.32, th0: 1.1, th1: 1.6, w: 0.04, t: 0.016 });
      nape({ n: 8, spread: 1.35, th1: 1.85 });
      break;
    }
    case 'messy': {
      cap(1.18);
      back(0.8, 1.05, 1.95, 1.03);
      for (let i = 0; i < 18; i++) {
        const a = r() * Math.PI * 2;
        const th0 = 0.15 + r() * 0.75;
        const pts = spherePath(HC, 0.322, th0, th0 + 0.3 + r() * 0.25, a, a + (r() - 0.5) * 0.8, { lift: 0.02, flick: 0.02 + r() * 0.02 });
        lock(pts[2].y - HC.y > 0.24 ? 'crown' : 'fringe', pts, { width: 0.058, thick: 0.026, tip: 0.05, segs: 6, radial: 5 });
      }
      bangs({ n: 5, a0: -0.6, a1: 0.6, th1: 1.18, jitter: 0.16, flick: 0.018, sweep: 0.2 });
      nape({ n: 7, spread: 1.3, th1: 1.85, flick: 0.01 });
      break;
    }
    case 'fringe': {
      cap(1.15);
      back(0.8, 1.25, 1.75, 1.04);
      bangs({ n: 9, a0: -1.0, a1: 1.0, th0: 0.5, th1: 1.3, tip: 0.6, side: 0.02, w: 0.052 });
      sideLocks({ az: 1.28, th0: 1.0, th1: 1.85, w: 0.05, extra: 1 });
      nape({ n: 9, spread: 1.3, th1: 2.05, w: 0.058 });
      break;
    }
    case 'undercut': {
      // Close sides, a longer top swept back and to one side
      cap(1.24, 0.316);
      back(0.8, 1.2, 1.95, 1.0, 0.318);
      for (let i = 0; i < 8; i++) {
        const a = -0.6 + (1.2 * i) / 7;
        const pts = [sph(0.318, 1.12, a), sph(0.352, 0.9, a + 0.08), sph(0.362, 0.6, a + 0.18), sph(0.35, 0.32, a + 0.28), sph(0.332, 0.12, a + 0.35)];
        lock('fringe', pts, { width: 0.07, thick: 0.03, tip: 0.35, root: 0.9, belly: 0.35 });
      }
      nape({ n: 8, spread: 1.35, th1: 1.72, rad: 0.322, w: 0.05, t: 0.014 });
      break;
    }
    case 'slickback': {
      // A high hairline, everything combed from the forehead straight back over the top
      cap(1.02);
      back(0.8, 1.15, 1.95, 1.03);
      for (let i = 0; i < 9; i++) {
        const a = -0.75 + (1.5 * i) / 8;
        const b = Math.PI - a * 0.8;
        const pts = [sph(0.316, 1.0, a), sph(0.338, 0.7, a), sph(0.344, 0.34, a * 0.8), sph(0.344, 0.36, b), sph(0.338, 0.85, b), sph(0.332, 1.3, b)];
        lock('fringe', pts, { width: 0.07, thick: 0.02, tip: 0.4, root: 0.9, belly: 0.3 });
      }
      sideLocks({ az: 1.36, th0: 1.12, th1: 1.55, w: 0.038, t: 0.016 });
      nape({ n: 8, spread: 1.3, th1: 1.8, flick: -0.01 });
      break;
    }
    case 'bowl': {
      // A round cut with a blunt fringe all the way round
      cap(1.32);
      back(0.8, 1.2, 1.8, 1.06);
      bangs({ n: 11, a0: -1.25, a1: 1.25, th0: 0.45, th1: 1.22, side: 0, tip: 0.75, w: 0.06, jitter: 0.01, alt: 0, inward: 0, lift: 0.02 });
      sideLocks({ az: 1.4, th0: 0.9, th1: 1.55, w: 0.07, t: 0.024, tip: 0.7 });
      nape({ n: 12, spread: 1.6, th0: 0.9, th1: 1.72, w: 0.07, t: 0.02, flick: 0 });
      break;
    }
    case 'topknot': {
      cap(1.22, 0.318);
      back(0.8, 1.2, 1.95, 1.01, 0.32);
      // Swept up from all round into a small knot on top
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        lock('fringe', [sph(0.322, 1.15, a), sph(0.336, 0.8, a), sph(0.338, 0.45, a), new THREE.Vector3(HC.x, HC.y + 0.31, HC.z - 0.06)], { width: 0.07, thick: 0.018, tip: 0.6, root: 1 });
      }
      const c = new THREE.Vector3(HC.x, HC.y + 0.38, HC.z - 0.07);
      ball('crown', 0.085, c, [1.05, 0.85, 1]);
      woundBun(c, 0.085, 2);
      tieRing(new THREE.Vector3(HC.x, HC.y + 0.315, HC.z - 0.065), V.set(0, 1, -0.2), 0.05, mat(shade(look?.hair || '#2a1a13', 0.55), { rough: 0.6 }));
      break;
    }
    case 'afro': {
      cap(1.2);
      back(0.8, 1.15, 1.9, 1.05);
      // A big round cloud of curls, clear of the face
      const C0 = new THREE.Vector3(HC.x, HC.y + 0.13, HC.z - 0.12);
      ball('fringe', 0.29, C0, [1.08, 0.95, 0.95], null, [16, 12]);
      for (let k = 0; k < 42; k++) {
        const th = Math.acos(1 - 2 * ((k + 0.5) / 42));
        const ph = k * 2.39996;
        const n = new THREE.Vector3(Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph));
        if (n.y < -0.35 || (n.z > 0.45 && n.y < 0.5)) continue; // not under the chin or over the face
        const p = C0.clone().addScaledVector(n, 0.3);
        const zone = p.y - HC.y > 0.24 ? 'crown' : p.y - HC.y > 0.1 ? 'fringe' : 'low';
        ball(zone, 0.075 + r() * 0.025, p, [1, 0.92, 1], null, [9, 7]);
      }
      // Small curls along the hairline, so it is soft rather than a straight edge
      for (let i = 0; i < 11; i++) {
        const a = -1.1 + (2.2 * i) / 10;
        ball('fringe', 0.05 + r() * 0.014, sph(0.316, 1.1 + Math.abs(a) * 0.14, a), [1, 0.85, 0.75], null, [9, 7]);
      }
      break;
    }
    default: {
      // short: a textured crop. Close at the sides and the nape with the ears showing, the top combed up
      // and across in layers of pointed locks, so the hairline is broken, never one straight edge
      cap(1.06, 0.322);
      // Close hair round the sides and the back: down to the top of the ears, lower at the nape
      for (const [th0, len, win, sw, sh] of [[0.8, 0.6, 2.5, 22, 6], [1.25, 0.52, 4.3, 10, 5]]) {
        const m = add(mesh(new THREE.SphereGeometry(0.323, sw, sh, Math.PI / 2 + win / 2, Math.PI * 2 - win, th0, len), hair));
        m.position.copy(HC);
      }
      // The front, lifted off the forehead and swept toward the kid's left
      for (let i = 0; i < 8; i++) {
        const a = -0.78 + (1.56 * i) / 7;
        const up = 0.03 + 0.016 * Math.sin(i * 1.9) + (i > 3 ? 0.006 : 0);
        const pts = [sph(0.316, 1.06 - Math.abs(a) * 0.1, a), sph(0.336 + up * 0.6, 0.92, a + 0.05), sph(0.342 + up, 0.7, a + 0.13), sph(0.336 + up * 0.7, 0.46, a + 0.2), sph(0.328, 0.24, a + 0.24)];
        lock('fringe', pts, { width: 0.062, thick: 0.028, tip: 0.3, root: 0.9, belly: 0.3, segs: 6 });
      }
      // Short tips breaking the hairline and the top
      for (let i = 0; i < 7; i++) {
        const a = -0.62 + (1.24 * i) / 6 + (r() - 0.5) * 0.1;
        lock('fringe', spherePath(HC, 0.33, 0.86, 1.1 + (i % 2) * 0.05, a + 0.1, a - 0.04, { lift: 0.022, flick: 0.012 }), { width: 0.04, thick: 0.02, tip: 0.05, root: 0.8, segs: 4, radial: 4 });
      }
      // The crown, combed back and round from the parting
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + 0.3;
        lock('fringe', spherePath(HC, 0.326, 0.16 + r() * 0.06, 0.98 + r() * 0.12, a, a + 0.34, { lift: 0.014, flick: 0.006 }), { width: 0.07, thick: 0.022, tip: 0.2, root: 0.9, segs: 5, radial: 5 });
      }
      // Sideburns to a soft point in front of the ears, short locks over the temples and a tapered nape
      const few = { segs: 4, radial: 4 };
      for (const sd of [1, -1]) {
        lock('low', spherePath(HC, 0.324, 0.95, 1.42, 1.16 * sd, 1.24 * sd, { lift: 0.006, flick: 0.003 }), { width: 0.04, thick: 0.012, tip: 0.1, ...few });
        for (let k = 0; k < 2; k++) lock('low', spherePath(HC, 0.3245, 0.95, 1.5 - k * 0.06, (1.34 + k * 0.2) * sd, (1.28 + k * 0.2) * sd, { lift: 0.002 }), { width: 0.05, thick: 0.012, tip: 0.15, root: 1, ...few });
        for (let k = 0; k < 3; k++) lock('low', spherePath(HC, 0.3245, 1.0, 1.52 + k * 0.1 + (r() - 0.5) * 0.05, (1.95 + k * 0.22) * sd, (1.98 + k * 0.24) * sd, { lift: 0.002 }), { width: 0.056, thick: 0.012, tip: 0.2, root: 1, ...few });
      }
      for (let i = 0; i < 8; i++) {
        const a = Math.PI - 0.98 + (1.96 * i) / 7;
        lock('low', spherePath(HC, 0.3245, 1.0, 1.9 + (r() - 0.5) * 0.12, a, a + (r() - 0.5) * 0.1, { lift: 0.004, flick: -0.006 }), { width: 0.058, thick: 0.012, tip: 0.3, belly: 0.4, ...few });
      }
    }
  }

  // Merge each zone into one mesh at its anchor
  for (const [zone, list] of Object.entries(zones)) {
    if (!list.length) continue;
    const a = HC.clone().add(ANCHOR[zone]);
    for (const it of list) it.matrix = new THREE.Matrix4().makeTranslation(-a.x, -a.y, -a.z).multiply(it.matrix || new THREE.Matrix4());
    const m = add(mesh(merge(list), hair));
    m.position.copy(a);
    if (zone === 'crown') m.userData.crown = true;
    if (zone === 'fringe') m.userData.fringe = true;
    for (const it of list) it.geometry.dispose();
  }

  // Long straight or wavy hair down the back, inside the pivot
  function longHair(sw, { n, len, wave, pos }) {
    for (let i = 0; i < n; i++) {
      const a = Math.PI - 1.25 + (2.5 * i) / (n - 1);
      const ph = r() * Math.PI * 2;
      const p0 = sph(0.32, 1.3, a).sub(HC).multiply(V.set(1.06, 1, 1.02)).add(HC);
      const p1 = sph(0.348, 1.85, a).sub(HC).multiply(V.set(1.06, 1, 1.02)).add(HC);
      const outH = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      const pts = [p0, p1];
      const L = len * (0.92 + r() * 0.12) * (1 - Math.abs(Math.cos(a)) * 0.0);
      for (let k = 1; k <= 4; k++) {
        const v = k / 4;
        const w = wave ? Math.sin(v * Math.PI * 2.6 + ph) * wave : 0;
        pts.push(p1.clone().add(V.set(0, -L * v, 0)).addScaledVector(outH, 0.02 * v + w + (k === 4 && wave ? 0.02 : 0)));
      }
      sw.lock(pts, { width: 0.064, thick: 0.024, tip: 0.3, out: outH, belly: 0.3 });
    }
    // A sheet behind the locks so no gaps show between them
    sw.piece(new THREE.SphereGeometry(0.3, 18, 12), new THREE.Matrix4().compose(V.set(0, -0.27, -0.05).clone().add(pos), Q.identity().clone(), S.set(1.0, 1.45, 0.4).clone()));
  }
}

function shade(hex, k) {
  return '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
}
