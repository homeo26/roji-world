import * as THREE from 'three';
import { mat, mesh } from '../util.js';
import { surface, tube } from './geo.js';

// The headscarf (hairstyle 'hijab'), in the accent colour, built as soft fabric rather than a shell:
// - a hood round the head with an oval opening for the face from the forehead to under the chin, a little
//   volume at the back where the hair is tied underneath, and a folded edge round the face;
// - a soft fold down each side, and a pearl pin below the face;
// - a cape on the body over the shoulders and chest, a little longer at the back, with soft folds at the
//   hem, and the scarf's end down the front. The cape is on the body, so it stays put while the
//   head turns; its top wraps in under the chin and inside the hood.
// add(o) puts a piece on the head (marked as hair by kid.js, so a hat presses it in under its crown).

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const V2 = new THREE.Vector2();
const curve = (pts) => new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y)));

// Hood profile [r, y] round the head centre, from where it falls over the drape at the neck to the crown
const HOOD = curve([[0.318, -0.385], [0.296, -0.31], [0.322, -0.18], [0.35, -0.03], [0.344, 0.1], [0.3, 0.21], [0.205, 0.3], [0.09, 0.352], [0, 0.368]]);
// Cape profile [r, y] on the body, from under the chin to the hem
const CAPE = curve([[0.2, 0.805], [0.25, 0.775], [0.292, 0.738], [0.316, 0.69], [0.327, 0.635], [0.331, 0.585]]);

// The point at height y on a profile that rises steadily (bisection on the curve parameter)
function radiusAt(c, y) {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 18; i++) {
    const m = (lo + hi) / 2;
    if (c.getPoint(m, V2).y < y) lo = m;
    else hi = m;
  }
  return Math.max(0, c.getPoint(lo, V2).x);
}

export function buildHijab(kid, look, HC, add) {
  const col = look.accent || '#b9668e';
  const fab = mat(col, { rough: 0.85, side: THREE.DoubleSide });
  const fold = mat('#' + new THREE.Color(col).multiplyScalar(0.84).getHexString(), { rough: 0.85 });
  // The face opening: an oval from the forehead to the chin, widest at the cheeks (radians round)
  const top = 0.13;
  const bot = look.face === 'oval' ? -0.29 : -0.27;
  const yc = (top + bot) / 2;
  const h = (top - bot) / 2;
  const open = (y) => (Math.abs(y - yc) < h ? 1.74 * Math.sqrt(1 - ((y - yc) / h) ** 2) : 0);
  const hoodR = (a, y) =>
    radiusAt(HOOD, y) +
    0.024 * Math.exp(-(wrap(a - Math.PI) ** 2) / 0.45) * Math.exp(-((y - 0.12) ** 2) / 0.008) - // hair tied at the back
    0.06 * smooth(-0.12, -0.3, y) * (1 - smooth(-0.3, -0.385, y)) * Math.max(0, Math.cos(a)) ** 2 + // in under the chin
    0.008 * Math.sin(a * 9) * smooth(-0.2, -0.385, y); // soft ripples where it falls over the drape
  const at = (a, y, lift = 0) => {
    const r = hoodR(a, y) + lift;
    return new THREE.Vector3(HC.x + r * Math.sin(a), HC.y + y, HC.z + r * Math.cos(a));
  };

  const hood = surface(
    (u, v, out) => {
      const y = HOOD.getPoint(v, V2).y;
      const w = open(y);
      const a = w / 2 + u * (Math.PI * 2 - w);
      const r = hoodR(a, y);
      return out.set(r * Math.sin(a), y, r * Math.cos(a));
    },
    48,
    30,
  );
  add(mesh(hood, fab)).position.copy(HC);

  // The folded edge round the face
  const edge = [];
  for (let i = 0; i < 40; i++) {
    const t = (i / 40) * Math.PI * 2;
    const y = yc + h * 0.985 * Math.cos(t);
    edge.push(at((Math.sign(Math.sin(t)) * open(y)) / 2, y, 0.004));
  }
  add(mesh(tube(edge, 0.017, { segs: 80, radial: 6, closed: true }), fold));
  // A soft fold from the back of the head down each side
  for (const s of [1, -1]) {
    for (const [a0, a1] of [[0.6, 1.45]]) {
      const pts = [];
      for (let k = 0; k <= 6; k++) {
        const v = k / 6;
        pts.push(at(Math.PI + s * (a0 + (a1 - a0) * v), 0.12 - 0.4 * v, 0.003));
      }
      add(mesh(tube(pts, 0.0045, { segs: 20, radial: 4 }), fold, { cast: false }));
    }
  }
  // A pearl pin below the face, on the kid's right
  const pin = add(mesh(new THREE.SphereGeometry(0.019, 10, 8), mat('#fffaf4', { rough: 0.3 }), { cast: false }));
  pin.position.copy(at(-0.5, bot - 0.035, 0.01));

  // The drape over the shoulders and chest: folds deepen toward the hem, which falls lower at the front
  // and the back than over the shoulders
  const capeAt = (a, v, lift = 0) => {
    const q = CAPE.getPoint(Math.min(1, v), V2);
    const hem = smooth(0.5, 1, v);
    const r = q.x + 0.012 * Math.sin(a * 11) * v ** 1.5 + lift;
    const y = q.y - (0.07 * Math.abs(Math.cos(a)) + 0.02 * ((1 - Math.cos(a)) / 2)) * hem + 0.008 * Math.sin(a * 11 + 0.6) * hem;
    return [r, y];
  };
  const cape = surface(
    (u, v, out) => {
      const a = u * Math.PI * 2;
      const [r, y] = capeAt(a, v);
      return out.set(r * Math.sin(a), y, r * Math.cos(a));
    },
    64,
    14,
  );
  const cm = mesh(cape, fab);
  kid.body.add(cm);
  kid.hijabDrape = cm;
}
