import * as THREE from 'three';
import { mat, mesh } from '../util.js';
import { revolve, ruffle, pleats, tube, slab, heart, roundRectShape, tileUV, plain, surface, merge } from './geo.js';
import * as TX from './textures.js';

// Bodies and clothes for Kid (src/kid.js): legs, torso, arms and every outfit's details. The plain
// outfits (a look without look.style) are built piece for piece as they always were, so the people in
// town cost what they did. Details are built from primitives: lathes and open lathes (cardigans,
// vests), ruffles, pleats, tubes for piping and straps, small slabs for collars and pockets.
//
// Sleeves live on the arm pivots and move with the arms. Skirts hang from a pivot at the waist
// (kid.skirts): Kid.update flares and lifts them as the legs swing or sit, so legs never poke through,
// and long robes ride up to the knee when seated.

import { PROP } from './proportions.js';

const WHITE = '#fffaf4';
const GOLD = '#f4c24f';
const TILE = 0.09; // metres per print tile
const DS = THREE.DoubleSide;

export function shade(hex, k) {
  return '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
}

const texMats = new Map();
function texMat(tex, { rough = 0.75, side = THREE.FrontSide, flat = false } = {}) {
  const key = `${tex.uuid}|${rough}|${side}|${flat}`;
  if (!texMats.has(key)) texMats.set(key, new THREE.MeshStandardMaterial({ color: '#ffffff', map: tex, roughness: rough, side, flatShading: flat }));
  return texMats.get(key);
}

// The shape of the body under the clothes. The outfits' profiles are drawn as simple barrels; bodyK(y)
// is how much narrower or wider the body is at height y: a waist (more for a woman) and squarer shoulders
// (more for a man). It is set for the kid being built (buildBody) and applies to every torso profile,
// ring and detail placed with rAt, so clothes and their details keep fitting each other.
let bodyK = () => 1;
// The light build (everyone but the two players) adds fewer points to a profile
let bodyLite = false;
const hump = (y, a, b) => (y <= a || y >= b ? 0 : Math.sin((Math.PI * (y - a)) / (b - a)));
function bodyShape(girl) {
  // A toy's body: only a hint of a waist and of shoulders, and a soft round tummy (see PROP)
  const waist = (girl ? 0.1 : 0.05) * PROP.waist;
  const shoulders = (girl ? 0.015 : 0.045) * PROP.waist;
  const tummy = PROP.tummy;
  const wide = PROP.torso; // the whole trunk's width, so it can be balanced against the head and the limbs
  return (y) => wide * (1 - waist * hump(y, 0.37, 0.67) + shoulders * hump(y, 0.63, 0.79) + tummy * hump(y, 0.3, 0.62));
}
// A profile with the body's shape applied, with points added where the shape curves
function fitPts(points) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const [r, y] = points[i];
    if (i) {
      const [r0, y0] = points[i - 1];
      const n = r > 0 && r0 > 0 ? (bodyLite ? Math.min(1, Math.floor(Math.abs(y - y0) / 0.1)) : Math.min(4, Math.floor(Math.abs(y - y0) / 0.04))) : 0;
      for (let k = 1; k <= n; k++) {
        const f = k / (n + 1);
        const yy = y0 + (y - y0) * f;
        if (yy > 0.37 && yy < 0.79) out.push([(r0 + (r - r0) * f) * bodyK(yy), yy]);
      }
    }
    out.push([r * bodyK(y), y]);
  }
  return out;
}

// Radius of a profile [[r, y], ...] at height y, on the kid's body (see bodyK)
function rAt(points, y) {
  for (let i = 0; i < points.length - 1; i++) {
    const [r0, y0] = points[i];
    const [r1, y1] = points[i + 1];
    if ((y >= y0 && y <= y1) || (y <= y0 && y >= y1)) return (y1 === y0 ? r0 : r0 + ((r1 - r0) * (y - y0)) / (y1 - y0)) * bodyK(y);
  }
  return points[points.length - 1][0] * bodyK(y);
}

// Tops: straight sides, a shoulder line and a round neckline. TEE hangs loose over the waistband, TUCK
// goes into it, LONG is a jacket or a hoodie down over the hips.
const SHOULDERS = [[0.176, 0.715], [0.15, 0.75], [0.11, 0.773], [0.07, 0.782], [0, 0.784]];
const TEE = [[0.15, 0.385], [0.198, 0.393], [0.2, 0.45], [0.194, 0.6], ...SHOULDERS];
const TUCK = [[0, 0.32], [0.14, 0.32], [0.176, 0.43], [0.193, 0.6], ...SHOULDERS];
const LONG = [[0.15, 0.325], [0.206, 0.33], [0.21, 0.42], [0.197, 0.6], ...SHOULDERS];

// ------------------------------------------------------------------ leg sizes
// A thigh runs from the hip to the knee and a shin from the knee to the ankle. Grown-ups have long legs;
// a child keeps the short ones the game began with (LEG0). `extra` is the length added in all.
export const LEG0 = { T: 0.13, S: 0.115 };
// How much longer than a child's a grown-up's legs are is PROP.legExtra (src/looks/proportions.js)
export const HIP_Y = 0.33; // the hip joint, in the body's space
export const ANKLE_UP = 0.085; // the ankle above the ground when standing (the shoe is below it)
export function legSpec(extra = PROP.legExtra) {
  const ext = Math.max(0, extra);
  const T = LEG0.T + ext * 0.4;
  const S = LEG0.S + ext * 0.6;
  // Longer legs are a little fuller, so they stay toy legs and not stilts
  return { T, S, ext, len: T + S, girth: 1 + ext * 0.42 };
}
// A limb's radii [top, joint, bottom] made chubby: thicker all along, and wider toward the hand or the
// foot (flare 0 keeps the slim end, 1 makes it as thick as the top)
function chub(r, thick, flare) {
  const [t, j, b] = r;
  const b2 = b + (t - b) * flare;
  const j2 = j + ((t + b2) / 2 - j) * Math.min(1, flare);
  return [t * thick, j2 * thick, b2 * thick];
}
const legR = (r, g) => chub(r, g * PROP.legThick, PROP.legFlare);
const armR = (r) => chub(r, PROP.armThick, PROP.armFlare);
// How long a skirt is on these legs. hemOld: where its hem was on the short legs (a height in the body's
// space). A long robe keeps its hem at the same height off the ground; a short skirt ends at the knee.
function hemFor(leg, hemOld, long) {
  if (long) return hemOld - leg.ext;
  const knee = HIP_Y - leg.T + 0.035;
  return hemOld + (Math.min(hemOld, knee) - hemOld) * Math.min(1, leg.ext / 0.2);
}

export function buildBody(kid, L, F) {
  const B = kid.body;
  // What has to be made again when the legs change length (see Kid.sizeLegs): the legs, hems and skirts
  kid.refits = [];
  const outfit = L.outfit;
  const fab = (part, o = {}) => {
    const color = L[part] || '#ef5b6f';
    if (F.pattern !== 'none' && F.printOn === part) return texMat(TX.print(F.pattern, color, F.print), { rough: 0.75, side: o.side, flat: o.flat });
    return mat(color, { rough: 0.7, ...(o.side ? { side: o.side } : {}), ...(o.flat ? { flat: true } : {}) });
  };
  const c = {
    kid,
    B,
    L,
    F,
    outfit,
    skin: mat(L.skin, { rough: 0.6 }),
    top: fab('top'),
    bottom: fab('bottom'),
    fab,
    white: mat(WHITE, { rough: 0.7 }),
    shoe: mat(L.shoes, { rough: 0.4 }),
    trim: mat(F.trim, { rough: 0.6 }),
    gold: mat(GOLD, { rough: 0.3 }),
    add(m, parent = B) {
      parent.add(m);
      return m;
    },
    // A lathe in a fabric, on the kid's body shape; a printed fabric gets uv in tiles so the print keeps its size
    lathe(points, m, parent = B, o = {}) {
      const pts = fitPts(points);
      if (parent === B) c.shell.push(pts);
      const g = m.map || o.revolve ? revolve(pts, { segs: c.segs, smooth: false, tile: TILE, ...o }) : new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), c.segs);
      return c.add(mesh(g, m), parent);
    },
    ring(r, t, y, m, parent = B, segs = 32) {
      const o = mesh(new THREE.TorusGeometry(r * (parent === B ? bodyK(y) : 1), t, 8, kid.hi ? segs : Math.round(segs * 0.6)), m);
      o.rotation.x = Math.PI / 2;
      o.position.y = y;
      return c.add(o, parent);
    },
    // A skirt or robe hanging from the waist at y: profile points are relative to the waist. It is as
    // narrow as the body at the waist, and as long as the legs ask for (hem: its lowest point on the short
    // legs, relative to the waist). When the kid sits it rides up to the lap (seatY, worked out here).
    skirt(y, build, { long = false, hem = -0.2, rise = 0 } = {}) {
      const pivot = new THREE.Group();
      pivot.position.y = y;
      B.add(pivot);
      const fit = new THREE.Group();
      const k = bodyK(y + 0.01);
      pivot.add(fit);
      build(fit);
      const sk = { pivot, long, seatY: 1 };
      const refit = (leg) => {
        const len = (y - hemFor(leg, y + hem, long) - rise * Math.min(1, leg.ext / 0.2)) / -hem;
        fit.scale.set(k, len, k);
        sk.seatY = Math.min(1, (y - 0.29) / (-hem * len));
        sk.knee = !long && leg.ext > 0.1; // a knee-length skirt: the legs swing freely under it
      };
      refit(kid.leg);
      kid.refits.push(refit);
      kid.skirts.push(sk);
      return pivot;
    },
    // A lathe whose lower part is a skirt (a plain dress): below the waist it is as long as the legs ask for
    dressLathe(points, waist, m) {
      const hemOld = Math.min(...points.map((q) => q[1]));
      const geo = (leg) => {
        const len = (waist - hemFor(leg, hemOld, false)) / (waist - hemOld);
        const pts = fitPts(points.map(([r, y]) => [r, y < waist ? waist - (waist - y) * len : y]));
        return m.map ? revolve(pts, { segs: c.segs, smooth: false, tile: TILE }) : new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), c.segs);
      };
      c.shell.push(fitPts(points.filter((q) => q[1] >= waist)));
      const o = c.add(mesh(geo(kid.leg), m));
      kid.refits.push((leg) => {
        o.geometry.dispose();
        o.geometry = geo(leg);
      });
      return o;
    },
    // A ring on that skirt part, at the height y it had on the short legs
    hemRing(r, t, y, waist, hemOld, m) {
      const o = c.ring(r, t, y, m);
      const place = (leg) => (o.position.y = waist - ((waist - y) * (waist - hemFor(leg, hemOld, false))) / (waist - hemOld));
      place(kid.leg);
      kid.refits.push(place);
      return o;
    },
  };
  c.segs = kid.hi ? 28 : 20;
  // The profiles of what covers the chest (the top and any layer over it), for things worn on it
  c.shell = [];
  kid.chestR = (y) => {
    let r = 0.064;
    for (const pts of c.shell) {
      for (let i = 0; i < pts.length - 1; i++) {
        const [r0, y0] = pts[i];
        const [r1, y1] = pts[i + 1];
        if (y1 !== y0 && ((y >= y0 && y <= y1) || (y <= y0 && y >= y1))) r = Math.max(r, r0 + ((r1 - r0) * (y - y0)) / (y1 - y0));
      }
    }
    return r;
  };
  kid.skirts = [];
  kid.armRest = 0.18;
  kid.longSkirt = false;
  bodyK = bodyShape(F.girl);
  bodyLite = !kid.hi;
  const build = DESIGN_BUILD[F.design] || plainBody;
  build(c);
  // Legs of another length for this kid, on the body it has (the body's shape is set again for the work)
  const shape = bodyK;
  const lite = bodyLite;
  kid.refit = (leg) => {
    bodyK = shape;
    bodyLite = lite;
    kid.leg = leg;
    for (const f of kid.refits) f(leg);
    bodyK = () => 1;
    bodyLite = false;
  };
  bodyK = () => 1;
  bodyLite = false;
  return c;
}

// ------------------------------------------------------------------ legs and arms
// kind: 'skin' bare legs, 'shorts' bare legs with shorts, 'long' trouser legs in m
// Knees and elbows: each leg and arm is two parts, the lower one on a joint group (kid.knees, kid.elbows),
// so a limb can bend. A piece that runs across the joint is made as two, each ending in a round cap on the
// joint, so the limb stays whole when it bends. Everything else that sits below the joint (cuffs, socks,
// feet, hands, a watch) moves onto the joint once the kid is built (settleLimbs).
export const ELBOW_Y = -0.14; // below the shoulder
function joint(pivot, y) {
  const j = new THREE.Group();
  j.position.y = y;
  pivot.add(j);
  return j;
}
// A limb segment: a capsule from yTop to yBot (its outer ends) that tapers from rTop to rBot, with an
// optional fuller middle (a calf, a forearm). A lathe, so code that thins out far-away people can rebuild it.
function taper(rTop, rBot, yTop, yBot, radial = 10, belly = 0) {
  const pts = [];
  const c0 = yBot + rBot;
  const c1 = yTop - rTop;
  for (let i = 0; i <= 3; i++) {
    const a = (-Math.PI / 2) * (1 - i / 3);
    pts.push(new THREE.Vector2(Math.max(1e-4, rBot * Math.cos(a)), c0 + rBot * Math.sin(a)));
  }
  if (belly && c1 > c0) pts.push(new THREE.Vector2(Math.max(rTop, rBot) * (1 + belly), c0 + (c1 - c0) * 0.62));
  for (let i = 0; i <= 3; i++) {
    const a = (Math.PI / 2) * (i / 3);
    pts.push(new THREE.Vector2(Math.max(1e-4, rTop * Math.cos(a)), Math.max(c0, c1) + rTop * Math.sin(a)));
  }
  return new THREE.LatheGeometry(pts, radial);
}
// A limb whose outer ends are at top and bottom (in the limb's space), in two at the joint j: each part
// ends in a round cap on the joint, so the limb stays whole when it bends. r: radius at the top, the joint
// and the bottom ([top, joint, bottom]) or one number.
// lite: two plain capsules, each one radius (the people in a crowd are thinned out by rebuilding their
// capsules with fewer faces, which keeps them as cheap as they were).
function splitCapsule(pivot, j, r, top, bottom, m, { radial = 10, tile = null, rLow = null, belly = 0, lite = false } = {}) {
  const [rT, rJ, rB] = Array.isArray(r) ? r : [r, r, rLow ?? r];
  const J = j.position.y;
  if (lite) {
    const rU = (rT + rJ) / 2;
    const rL = (rJ + rB) / 2;
    const upLen = Math.max(0, top - rU - J);
    const lowLen = Math.max(0, J - bottom - rL);
    const up = new THREE.CapsuleGeometry(rU, upLen, 4, radial);
    const lo = new THREE.CapsuleGeometry(rL, lowLen, 4, radial);
    if (tile) {
      tileUV(up, tile[0], (tile[1] * (upLen + 2 * rU)) / (top - bottom));
      tileUV(lo, tile[0], (tile[1] * (lowLen + 2 * rL)) / (top - bottom));
    }
    const a = mesh(up, m);
    a.position.y = (top - rU + J) / 2;
    pivot.add(a);
    const b = mesh(lo, m);
    b.position.y = -lowLen / 2;
    j.add(b);
    return [a, b];
  }
  const up = taper(rT, rJ, top, J - rJ, radial);
  const lo = taper(rJ, rB, rJ, bottom - J, radial, belly);
  if (tile) {
    tileUV(up, tile[0], (tile[1] * (top - J + rJ)) / (top - bottom));
    tileUV(lo, tile[0], (tile[1] * (J + rJ - bottom)) / (top - bottom));
  }
  const a = mesh(up, m);
  pivot.add(a);
  const b = mesh(lo, m);
  j.add(b);
  return [a, b];
}
// A thin box from top to bottom at (x, z), in two at the joint j
function splitBox(pivot, j, w, d, top, bottom, x, z, m) {
  const J = j.position.y;
  const a = mesh(new THREE.BoxGeometry(w, top - J, d), m, { cast: false });
  a.position.set(x, (top + J) / 2, z);
  pivot.add(a);
  const b = mesh(new THREE.BoxGeometry(w, J - bottom, d), m, { cast: false });
  b.position.set(x, (bottom - J) / 2, z);
  j.add(b);
}
// Once the kid is dressed: what sits below a joint moves onto it
export function settleLimbs(kid) {
  const pairs = [...kid.legs.map((l, i) => [l, kid.knees?.[i]]), ...kid.arms.map((a, i) => [a, kid.elbows?.[i]])];
  for (const [limb, j] of pairs) if (j) settleLimb(limb, j);
}
function settleLimb(limb, j, skip = null) {
  const J = j.position.y;
  for (const o of [...limb.children]) {
    if (o === j || skip?.has(o)) continue;
    let y = o.position.y;
    if (o.geometry) {
      o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox;
      y += ((b.min.y + b.max.y) / 2) * o.scale.y;
    }
    if (y >= J - 0.005) continue;
    o.position.y -= J;
    j.add(o);
  }
}

// The ankle: at the end of the shin; the shoe hangs on it, so a foot can stay flat on the ground while
// the leg swings (kid.ankles)
const SOLE_Y = -0.074; // the ground, below the ankle

// The outline of a sole seen from above: wider at the ball of the foot, narrower at the heel
function soleGeo(k = 1) {
  const sh = new THREE.Shape();
  const n = 14;
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const x = (0.054 + 0.008 * Math.cos(t)) * Math.sin(t) * k;
    const z = 0.03 + 0.092 * Math.cos(t) * k;
    if (i) sh.lineTo(x, -z);
    else sh.moveTo(x, -z);
  }
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, SOLE_Y, 0);
  return g;
}

// A shoe on the ankle a: a sole, a toe box and a heel, with a strap (girls' dress shoes) or laces and a
// toe bumper (trainers). The player characters get the small details.
function shoe(c, a, side, kind, oy = 0) {
  const first = a.children.length;
  shoeParts(c, a, side, kind, oy);
  // Big toy shoes: every piece grows about the spot under the ankle on the ground, so the sole stays
  // on the floor and the foot plants where it did
  const k = PROP.foot;
  const gy = oy + SOLE_Y;
  for (const o of a.children.slice(first)) {
    o.position.set(o.position.x * k, gy + (o.position.y - gy) * k, o.position.z * k);
    o.scale.multiplyScalar(k);
  }
}
function shoeParts(c, a, side, kind, oy) {
  const hi = c.kid.hi;
  const seg = hi ? [12, 8] : [10, 7];
  const light = new THREE.Color(c.L.shoes).getHSL({}).l > 0.7;
  const jane = kind === 'jane';
  const soleM = jane ? mat(shade(c.L.shoes, 0.55), { rough: 0.5 }) : mat(light ? '#d9d2c7' : WHITE, { rough: 0.6 });
  if (!hi) {
    // The light build: a rounded upper on a sole (two simple pieces)
    const sole = mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.022, 10), soleM);
    sole.scale.set(1, 1, 1.58);
    sole.position.set(0, oy + SOLE_Y + 0.011, 0.03);
    const upper = mesh(new THREE.SphereGeometry(0.057, 10, 7), c.shoe);
    upper.scale.set(0.98, jane ? 0.62 : 0.78, 1.5);
    upper.position.set(0, oy - 0.044, 0.028);
    a.add(sole, upper);
    return;
  }
  a.add(mesh(soleGeo(), soleM));
  const toe = mesh(new THREE.SphereGeometry(0.056, seg[0], seg[1]), c.shoe);
  toe.scale.set(1, jane ? 0.56 : 0.64, 1.16);
  toe.position.set(0, -0.05, 0.052);
  const heel = mesh(new THREE.SphereGeometry(0.054, seg[0], seg[1]), c.shoe);
  heel.scale.set(0.98, jane ? 0.7 : 0.98, 1.02);
  heel.position.set(0, jane ? -0.04 : -0.032, -0.006);
  a.add(toe, heel);
  if (jane) {
    // A strap over the instep with a little button on the outside
    const strap = mesh(new THREE.TorusGeometry(0.048, 0.0085, 5, hi ? 12 : 8, Math.PI), c.shoe);
    strap.position.set(0, -0.034, 0.022);
    strap.scale.set(1, 0.72, 1);
    a.add(strap);
    if (hi) {
      const btn = mesh(new THREE.SphereGeometry(0.0095, 8, 6), c.gold, { cast: false });
      btn.position.set(0.047 * side, -0.03, 0.022);
      a.add(btn);
    }
  } else {
    // The padded collar round the ankle, a rubber bumper over the toes and laces
    const collar = mesh(new THREE.TorusGeometry(0.043, 0.013, 5, hi ? 10 : 8), mat(shade(c.L.shoes, light ? 0.86 : 1.25), { rough: 0.6 }));
    collar.rotation.x = Math.PI / 2 - 0.12;
    collar.position.set(0, 0.012, -0.004);
    a.add(collar);
    const cap = mesh(new THREE.SphereGeometry(0.036, 8, 6), soleM);
    cap.scale.set(1.36, 0.62, 0.9);
    cap.position.set(0, -0.052, 0.094);
    a.add(cap);
    if (hi) {
      const laceM = mat(light ? '#b9b2a8' : WHITE, { rough: 0.6 });
      for (let i = 0; i < 3; i++) {
        const l = mesh(new THREE.CapsuleGeometry(0.0055, 0.04 - i * 0.004, 2, 5), laceM, { cast: false });
        l.rotation.z = Math.PI / 2;
        l.position.set(0, -0.012 - i * 0.004, 0.036 + i * 0.022);
        l.rotation.y = i % 2 ? 0.25 : -0.25;
        a.add(l);
      }
    }
  }
}

function legs(c, opts) {
  const kid = c.kid;
  kid.legs = [];
  kid.knees = [];
  kid.ankles = [];
  for (const side of [1, -1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.1 * side, HIP_Y, 0);
    c.B.add(pivot);
    kid.legs.push(pivot);
    legParts(c, opts, pivot, side, kid.leg);
  }
  // Legs of another length on the same hips (a child, see Kid.sizeLegs): the kid's own leg pieces are made
  // again; anything a place hung on a leg stays
  kid.refits.push((leg) => {
    kid.knees = [];
    kid.ankles = [];
    kid.legs.forEach((pivot, i) => {
      for (const o of [...pivot.children]) {
        if (!o.userData.own) continue;
        o.traverse((q) => q.geometry?.dispose());
        pivot.remove(o);
      }
      legParts(c, opts, pivot, i ? -1 : 1, leg);
    });
  });
}

// One leg's pieces on its hip pivot: the thigh, the knee joint with the shin, the ankle and the shoe
function legParts(c, { kind, m = c.bottom, cuff = null, stripe = null }, pivot, side, leg) {
  const kid = c.kid;
  const hi = kid.hi;
  const rad = hi ? 12 : 8;
  const { T, S, girth: g } = leg;
  const foot = -(T + S); // the ankle, in the leg's space
  const jane = c.F.girl && (c.outfit === 'dress' || c.outfit === 'skirt');
  const theirs = new Set(pivot.children); // what a place hung on this leg (when the legs are made again)
  const knee = joint(pivot, -T);
  kid.knees.push(knee);
  // The two players' feet turn at the ankle; everyone else's shoes stay fixed to the lower leg, as they
  // always were, so a person in town costs no more to draw
  const oy = hi ? 0 : -S;
  const ankle = hi ? joint(knee, -S) : knee;
  if (hi) kid.ankles.push(ankle);
  if (kind === 'long') {
    // Trouser legs: fuller at the thigh, narrowing to the hem that sits on the shoe
    const r = legR([0.071, 0.062, 0.055], g);
    splitCapsule(pivot, knee, r, 0.036, foot - 0.011, m, { radial: rad, tile: m.map ? [4, 3 * (leg.len / 0.245)] : null, lite: !hi });
    if (cuff) {
      const t = mesh(new THREE.TorusGeometry(r[2] + 0.002, 0.014, 6, hi ? 14 : 10), cuff);
      t.rotation.x = Math.PI / 2;
      t.position.y = foot + 0.035;
      pivot.add(t);
    }
    if (stripe) for (const dz of [-0.013, 0.013]) splitBox(pivot, knee, 0.008, 0.009, 0.015, foot + 0.05, (Math.min(r[0], r[1], r[2]) + 0.002) * side, dz, stripe);
  } else {
    // Bare legs: a thigh, a knee, a calf and a slim ankle
    const r = legR([0.058, 0.05, 0.04], g);
    splitCapsule(pivot, knee, r, 0.02, foot - 0.005, c.skin, { radial: rad, belly: 0.03, lite: !hi });
    if (kind === 'shorts') {
      // Shorts legs: rounded over the hip, a little wider at the hem, closed underneath round the leg.
      // On long legs they end above the knee.
      const len = 1 + ((T - LEG0.T) * 0.6) / 0.104;
      const pts = (hi ? [[0.05, -0.098], [0.08, -0.104], [0.084, -0.096], [0.082, -0.03], [0.078, 0.02], [0.06, 0.055], [0, 0.07]] : [[0.05, -0.098], [0.083, -0.102], [0.081, -0.01], [0.056, 0.055], [0, 0.07]]).map(([r, y]) => new THREE.Vector2(Math.max(1e-4, r * (y < 0.04 ? g : 1)), y < 0 ? y * len : y));
      const sg = new THREE.LatheGeometry(pts, hi ? 14 : 10);
      if (m.map) tileUV(sg, 4, 1.6 * len);
      pivot.add(mesh(sg, m));
      if (cuff) {
        const t = mesh(new THREE.TorusGeometry(0.083 * g, 0.01, 6, hi ? 18 : 10), cuff);
        t.rotation.x = Math.PI / 2;
        t.position.y = -0.096 * len;
        pivot.add(t);
      }
    }
    // A short sock with a folded top
    const sock = mesh(new THREE.CylinderGeometry(r[2] + 0.006, r[2] + 0.004, 0.06, hi ? 12 : 8), c.white);
    sock.position.y = oy + 0.036;
    ankle.add(sock);
    if (hi) {
      const fold = mesh(new THREE.TorusGeometry(r[2] + 0.005, 0.009, 5, 12), c.white);
      fold.rotation.x = Math.PI / 2;
      fold.position.y = 0.062;
      ankle.add(fold);
    }
  }
  shoe(c, ankle, side, jane ? 'jane' : 'trainer', oy);
  // What hangs below the knee moves onto it (a cuff, a stripe), and the leg's own pieces are marked
  settleLimb(pivot, knee, theirs);
  for (const o of pivot.children) if (!theirs.has(o)) o.traverse((q) => (q.userData.own = true));
}

// A hand at the end of an arm: a flat palm, four fingers and a thumb. It is far bigger than a real hand,
// so it still reads when the whole character is 70 px tall, and its fingers are short and chubby. They hang
// relaxed, as a resting hand does: each curls in toward the palm, a little at the knuckle and more at the
// middle joint, and they fan slightly. At rest the palm faces the body; Kid.update turns the forearm to
// show it (a wave, a high five). PROP.hand sizes it about the spot a held thing sits on (0.28 down the arm).
const HAND_Y = -0.284;
// Each finger, as shares of the hand's size: where its knuckle sits across the palm (z, + toward the thumb)
// and how low on it (y), its length and its thickness
const FINGERS = [
  { z: 0.0405, y: -0.022, len: 0.92, r: 1 }, // index
  { z: 0.0135, y: -0.026, len: 1, r: 1 }, // middle
  { z: -0.0135, y: -0.025, len: 0.94, r: 0.97 }, // ring
  { z: -0.0385, y: -0.02, len: 0.76, r: 0.88 }, // little
];
const _hd = new THREE.Vector3();
const _he = new THREE.Euler();
// One hand as a single piece about its own middle (so it never costs a draw call more than the mitten
// did). detail 2, for the
// two players: two joints a finger and a thumb in two parts. detail 1, for everyone else: one part each.
function handGeo(K, side, detail) {
  const q = new THREE.Quaternion();
  const list = [];
  const put = (geometry, pos, rot, scale = [1, 1, 1]) => list.push({ geometry, matrix: new THREE.Matrix4().compose(new THREE.Vector3(...pos), q.setFromEuler(_he.set(...rot)).clone(), new THREE.Vector3(...scale)) });
  // A finger joint: a capsule from `start` along the way `rx` (fan, forward for the thumb) and `rz` (curl)
  // point it; returns where it ends, which is where the next joint starts
  const joint = (start, rx, rz, len, r) => {
    _hd.set(0, -1, 0).applyEuler(_he.set(rx, 0, rz));
    put(new THREE.CapsuleGeometry(r, len, detail > 1 ? 2 : 1, detail > 1 ? 6 : 4), [start[0] + (_hd.x * len) / 2, start[1] + (_hd.y * len) / 2, start[2] + (_hd.z * len) / 2], [rx, 0, rz]);
    return [start[0] + _hd.x * len, start[1] + _hd.y * len, start[2] + _hd.z * len];
  };
  put(new THREE.SphereGeometry(0.058 * K, detail > 1 ? 12 : 8, detail > 1 ? 8 : 6), [0, 0.012 * K, 0.002], [0, 0, 0], [0.68, 0.98, 1]);
  for (const f of FINGERS) {
    const fan = -0.07 * (f.z / 0.0405); // the index leans toward the thumb, the little finger away
    const curl = f.len < 0.8 ? 0.28 : 0.2;
    const at = [-0.003 * K * side, f.y * K, f.z * K];
    if (detail > 1) {
      const mid = joint(at, fan, -curl * side, 0.031 * K * f.len, 0.0152 * K * f.r);
      joint(mid, fan * 1.2, -(curl + 0.5) * side, 0.025 * K * f.len, 0.0138 * K * f.r);
    } else joint(at, fan, -(curl + 0.2) * side, 0.053 * K * f.len, 0.0146 * K * f.r);
  }
  // The thumb comes off the front of the palm, forward and down
  const base = [-0.004 * K * side, 0.02 * K, 0.034 * K];
  if (detail > 1) {
    const mid = joint(base, -0.85, -0.12 * side, 0.03 * K, 0.019 * K);
    joint(mid, -0.45, -0.32 * side, 0.024 * K, 0.0172 * K);
  } else joint(base, -0.7, -0.2 * side, 0.05 * K, 0.0185 * K);
  const g = merge(list);
  for (const it of list) it.geometry.dispose();
  return g;
}
function hand(c, pivot, side) {
  // The piece sits at the hand's middle (games find a kid's hand there, to hide it or to keep it out of a
  // bake), and settleLimbs moves it onto the forearm
  const m = mesh(handGeo(PROP.hand, side, c.kid.hi ? 2 : 1), c.skin);
  m.position.y = HAND_Y;
  m.userData.hand = true;
  pivot.add(m);
}

// Gathered puff: a ball with soft pleats running down it
function puffGeo(r) {
  const g = new THREE.SphereGeometry(r, 20, 12);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 1 + 0.07 * Math.sin(Math.atan2(z, x) * 9) * (1 - Math.abs(y / r));
    p.setXYZ(i, x * k, y, z * k);
  }
  return plain(g, { weld: true });
}

// sleeve: 'puffPlain' | 'tee' | 'hoodiePlain' (the plain outfits' sleeves), 'none', 'puff', 'short',
// 'long', 'bell'. extra(pivot, side) adds details on the arm.
function arms(c, { sleeve, m = c.top, cuff = null, stripe = null, extra = null }) {
  const kid = c.kid;
  const hi = kid.hi;
  const rad = hi ? 12 : 8;
  kid.arms = [];
  kid.elbows = [];
  kid.sleeve = sleeve;
  for (const side of [1, -1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.19 * side, 0.69, 0);
    pivot.rotation.z = kid.armRest * side;
    const elbow = joint(pivot, ELBOW_Y);
    // The sleeve and the bare arm, chubby and wide at the wrist; cuffs follow the sleeve's end
    const rHood = armR([0.064, 0.056, 0.05]);
    const rLong = armR([0.063, 0.054, 0.048]);
    const rSkin = armR([0.052, 0.043, 0.034]);
    kid.elbows.push(elbow);
    let skinArm = true;
    let skinTop = -0.018;
    if (sleeve === 'puffPlain') {
      const s = mesh(new THREE.SphereGeometry(0.082, 14, 10), m);
      s.scale.set(1, 0.86, 1);
      s.position.y = -0.008;
      pivot.add(s);
    } else if (sleeve === 'hoodiePlain') {
      splitCapsule(pivot, elbow, rHood, 0.045, -0.262, m, { radial: rad, lite: !hi });
      const t = mesh(new THREE.CylinderGeometry(rHood[2] + 0.003, rHood[2] + 0.001, 0.036, hi ? 14 : 8), mat(shade(c.L.top, 0.88), { rough: 0.8 }));
      t.position.y = -0.244;
      pivot.add(t);
      skinArm = false;
    } else if (sleeve === 'tee' || sleeve === 'short') {
      // A short sleeve: round over the shoulder, a little wider at the hem and closed underneath round the arm
      const pts = (hi ? [[0.046, -0.098], [0.064, -0.106], [0.069, -0.098], [0.07, -0.04], [0.067, 0.004], [0.057, 0.038], [0.035, 0.06], [0, 0.068]] : [[0.046, -0.098], [0.068, -0.104], [0.069, -0.01], [0.048, 0.048], [0, 0.068]]).map(([r, y]) => new THREE.Vector2(Math.max(1e-4, r), y));
      const g = new THREE.LatheGeometry(pts, hi ? 14 : 10);
      if (m.map) tileUV(g, 4, 1.4);
      pivot.add(mesh(g, m));
      if (cuff) {
        const t = mesh(new THREE.TorusGeometry(0.068, 0.0095, 6, hi ? 16 : 10), cuff);
        t.rotation.x = Math.PI / 2;
        t.position.y = -0.1;
        pivot.add(t);
      }
    } else if (sleeve === 'puff') {
      const s = mesh(puffGeo(0.09), m);
      s.scale.set(1, 0.86, 1);
      s.position.y = -0.03;
      pivot.add(s);
      const t = mesh(new THREE.TorusGeometry(0.062, 0.013, 6, 18), cuff || m);
      t.rotation.x = Math.PI / 2;
      t.position.y = -0.098;
      pivot.add(t);
    } else if (sleeve === 'long') {
      splitCapsule(pivot, elbow, rLong, 0.045, -0.24, m, { radial: rad, tile: m.map ? [4, 3] : null, lite: !hi });
      const t = mesh(new THREE.CylinderGeometry(rLong[2] + 0.003, rLong[2] + 0.002, 0.04, hi ? 14 : 8), cuff || m);
      t.position.y = -0.226;
      pivot.add(t);
      skinArm = false;
    } else if (sleeve === 'bell') {
      // The bell sleeve in two at the elbow, with a round cap of the same cloth over the joint
      pivot.add(mesh(revolve([[0.063, -0.15], [0.058, -0.05], [0.062, 0.03]], { segs: 18, tile: TILE }), c.fab('top', { side: DS })));
      elbow.add(mesh(revolve([[0.074, -0.115], [0.07, -0.06], [0.064, 0.0], [0.061, 0.02]], { segs: 18, tile: TILE }), c.fab('top', { side: DS })));
      elbow.add(mesh(new THREE.SphereGeometry(0.06, 14, 10), c.fab('top')));
      const cap = mesh(new THREE.SphereGeometry(0.066, 14, 10), c.fab('top'));
      cap.scale.set(1, 0.85, 1);
      pivot.add(cap);
      if (cuff) pivot.add(mesh(tileUV(revolve([[0.077, -0.258], [0.074, -0.215]], { segs: 18, smooth: false }), 8, 1), cuff, { cast: false }));
      skinArm = false;
    } else if (sleeve === 'none') skinTop = 0.046;
    if (stripe && (sleeve === 'long' || sleeve === 'hoodiePlain')) for (const dz of [-0.013, 0.013]) splitBox(pivot, elbow, 0.008, 0.009, 0, -0.2, (rLong[1] + 0.002) * side, dz, stripe);
    // The arm itself: short and chubby, as wide at the wrist as at the shoulder
    // (under a long sleeve the big hand covers the wrist, so there is none to draw)
    if (skinArm) splitCapsule(pivot, elbow, rSkin, skinTop, -0.262, c.skin, { radial: rad, lite: !hi });
    // How thick the arm is just above the hand, for what is worn there (a watch)
    kid.wristR = skinArm ? rSkin[2] : sleeve === 'hoodiePlain' ? rHood[2] : sleeve === 'bell' ? 0.072 : rLong[2];
    extra?.(pivot, side);
    hand(c, pivot, side);
    c.B.add(pivot);
    kid.arms.push(pivot);
  }
}

// The seat of trousers or shorts: round underneath between the legs, a waistband on top
const HIPS = [[0.001, 0.272], [0.09, 0.277], [0.152, 0.298], [0.182, 0.34], [0.19, 0.4], [0.19, 0.444], [0.176, 0.448]];
function hips(c, m, { tile = null } = {}) {
  const pts = fitPts(c.kid.hi ? HIPS : [HIPS[0], HIPS[2], HIPS[4], HIPS[5], HIPS[6]]);
  c.shell.push(pts);
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), c.segs);
  if (tile) tileUV(g, tile[0], tile[1]);
  return c.add(mesh(g, m));
}
// A thin ribbed band round a neckline, a little lower at the front
function neckband(c, m, r = 0.1, t = 0.011, y = 0.779) {
  const o = mesh(new THREE.TorusGeometry(r, t, 6, c.kid.hi ? 24 : 14), m);
  o.rotation.x = Math.PI / 2 + 0.1;
  o.position.set(0, y, 0.004);
  return c.add(o);
}

// ------------------------------------------------------------------ the plain outfits
function plainBody(c) {
  const { B, kid, outfit, top, bottom, white, L } = c;
  const longLegs = outfit === 'tee-pants' || outfit === 'overalls' || outfit === 'hoodie';
  legs(c, { kind: longLegs ? 'long' : outfit === 'tee-shorts' ? 'shorts' : 'skin' });
  const shadeTop = (k) => mat(shade(L.top, k), { rough: 0.6 });
  if (outfit === 'dress') {
    kid.torso = c.dressLathe([[0, 0.29], [0.3, 0.29], [0.335, 0.31], [0.315, 0.36], [0.25, 0.5], [0.19, 0.62], [0.165, 0.72], [0.12, 0.76], [0, 0.77]], 0.5, top);
    c.hemRing(0.318, 0.022, 0.305, 0.5, 0.29, white);
    c.ring(0.205, 0.022, 0.6, shadeTop(0.82));
  } else if (outfit === 'skirt') {
    kid.torso = c.lathe([[0, 0.46], [0.19, 0.46], [0.2, 0.56], [0.17, 0.72], [0.12, 0.77], [0, 0.78]], top);
    c.dressLathe([[0, 0.3], [0.29, 0.3], [0.31, 0.33], [0.2, 0.5], [0, 0.5]], 0.5, bottom);
    c.hemRing(0.3, 0.02, 0.315, 0.5, 0.3, white);
  } else {
    kid.torso = c.lathe(outfit === 'hoodie' ? LONG.map(([r, y]) => [r * (y < 0.75 ? 1.08 : 1), y]) : outfit === 'overalls' ? TUCK : TEE, top);
    hips(c, bottom);
    if (outfit === 'overalls') {
      // The bib, the straps and their buttons sit on the body as it is at their height
      const rb = rAt(TUCK, 0.61) + 0.007;
      const bib = mesh(new THREE.BoxGeometry(0.21, 0.2, 0.06), bottom);
      bib.position.set(0, 0.52, rb - 0.03);
      B.add(bib);
      straps(c, bottom);
      for (const s of [1, -1]) {
        const btn = mesh(new THREE.SphereGeometry(0.022, 8, 6), mat('#f4c24f', { metal: 0.6, rough: 0.3 }));
        btn.position.set(0.085 * s, 0.6, rb + 0.006);
        B.add(btn);
      }
    } else if (outfit === 'hoodie') {
      const hood = mesh(new THREE.TorusGeometry(0.12, 0.052, 8, 16), top);
      hood.position.set(0, 0.765, -0.085);
      hood.rotation.x = -1.1;
      const pocket = mesh(new THREE.BoxGeometry(0.22, 0.1, 0.04), mat(shade(L.top, 0.85)));
      pocket.position.set(0, 0.44, 0.19);
      B.add(hood, pocket);
      for (const s of [1, -1]) {
        const str = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 4), white);
        str.position.set(0.04 * s, 0.68, 0.16);
        B.add(str);
      }
    } else {
      neckband(c, mat(shade(L.top, 0.8)));
    }
  }
  if (outfit === 'dress' || outfit === 'skirt') {
    for (const s of [1, -1]) {
      const cl = mesh(new THREE.SphereGeometry(0.075, 14, 10), white);
      cl.scale.set(1.1, 0.38, 0.8);
      cl.position.set(0.06 * s, 0.755, 0.08);
      cl.rotation.z = -0.3 * s;
      B.add(cl);
    }
  }
  arms(c, { sleeve: outfit === 'dress' || outfit === 'skirt' ? 'puffPlain' : outfit === 'hoodie' ? 'hoodiePlain' : 'tee' });
}

// ------------------------------------------------------------------ shared details
// A ribbon bow of two puffy loops, a knot and two tails, facing +z, about `size` wide
export function ribbonBow(color, size = 0.12) {
  const k = size / 0.12;
  const ribbon = mat(color, { rough: 0.5 });
  const fold = mat(shade(color, 0.82), { rough: 0.5 });
  const g = new THREE.Group();
  const loop = new THREE.SphereGeometry(0.05 * k, 14, 10);
  const tailG = new THREE.CapsuleGeometry(0.014 * k, 0.05 * k, 3, 8);
  for (const s of [1, -1]) {
    const l = mesh(loop, ribbon);
    l.scale.set(1.35, 0.95, 0.5);
    l.position.set(0.056 * k * s, 0.008 * k, 0);
    l.rotation.z = 0.32 * s;
    const inner = mesh(loop, fold, { cast: false });
    inner.scale.set(0.62, 0.42, 0.3);
    inner.position.set(0.05 * k * s, 0.008 * k, 0.016 * k);
    inner.rotation.z = 0.32 * s;
    const t = mesh(tailG, ribbon);
    t.position.set(0.022 * k * s, -0.05 * k, 0.002);
    t.rotation.z = 0.42 * s;
    t.scale.set(1.25, 1, 0.55);
    g.add(l, inner, t);
  }
  const knot = mesh(new THREE.SphereGeometry(0.026 * k, 12, 8), fold);
  knot.scale.set(0.95, 1.1, 0.78);
  knot.position.z = 0.008 * k;
  g.add(knot);
  return g;
}

// Small round buttons down the front of a profile, at heights ys
function buttons(c, points, ys, m, r = 0.012, dz = 0.004, parent = c.B) {
  for (const y of ys) {
    const b = mesh(new THREE.SphereGeometry(r, 8, 6), m, { cast: false });
    b.scale.set(1, 1, 0.6);
    b.position.set(0, y, rAt(points, y) + dz);
    parent.add(b);
  }
}

// A flat band along points on the body, w wide and t thick, facing out from the body's axis
function strapGeo(points, w, t) {
  const curve = new THREE.CatmullRomCurve3(points);
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const O = new THREE.Vector3();
  const S = new THREE.Vector3();
  return surface(
    (u, v, out) => {
      curve.getPointAt(v, P);
      curve.getTangentAt(v, T);
      O.set(P.x, 0, P.z).normalize();
      S.crossVectors(T, O).normalize();
      const a = u * Math.PI * 2;
      return out.copy(P).addScaledVector(S, Math.cos(a) * w * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.15 + v)))).addScaledVector(O, Math.sin(a) * t);
    },
    6,
    Math.max(4, points.length * 2),
  );
}

// A collar flap lying on the chest slope: a rounded wedge (polo, shirt) or a round lobe (Peter Pan)
function collar(c, m, kind = 'point') {
  for (const s of [1, -1]) {
    // Each side drawn as its own shape (a mirrored scale would turn the faces inside out once merged)
    const pts = kind === 'round' ? [[0, 0], [0.075, 0], [0.08, -0.03], [0.062, -0.054], [0.03, -0.058], [0.006, -0.045], [-0.002, -0.02]] : [[0, 0], [0.068, 0.002], [0.05, -0.024], [0.03, -0.046], [0.016, -0.062], [0.006, -0.04], [0, -0.016]];
    const sh = new THREE.Shape();
    const list = s > 0 ? pts : pts.map(([x, y]) => [-x, y]).reverse();
    list.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
    const f = mesh(slab(sh, 0.008, 0.003, 8), m);
    f.position.set(0.01 * s, 0.774, 0.124);
    f.rotation.set(-0.8, 0.3 * s, 0.05 * s);
    c.B.add(f);
  }
  c.ring(0.118, 0.014, 0.77, m);
}

// Dungaree straps: up from the bib, over the shoulders and down the back (crossing there or not), lying on
// the body all the way
function straps(c, m, cross = false) {
  const R = (y) => rAt(TUCK, y) + 0.011;
  const on = (x, y, back) => new THREE.Vector3(x, y, (back ? -1 : 1) * Math.sqrt(Math.max(0.0004, R(y) ** 2 - x * x)));
  const hi = c.kid.hi;
  for (const s of [1, -1]) {
    const pts = [on(0.085 * s, 0.56, false), on(0.09 * s, 0.66, false), on(0.092 * s, 0.722, false), new THREE.Vector3(0.094 * s, 0.776, 0.078), new THREE.Vector3(0.094 * s, 0.793, 0), new THREE.Vector3(0.088 * s, 0.776, -0.078), on(0.078 * s, 0.722, true), on((cross ? 0.01 : 0.072) * s, 0.62, true), on((cross ? -0.07 : 0.066) * s, 0.47, true)];
    c.add(mesh(tube(pts, 0.016, { segs: hi ? 26 : 12, radial: hi ? 6 : 4 }), m));
  }
  return on;
}

// A patch on the torso front (a bib, a pocket): a slice of a lathe a little outside the profile
function patch(c, points, arcHalf, m, parent = c.B, grow = 0.006) {
  const pts = (parent === c.B ? fitPts(points) : points).map(([r, y]) => [r + grow, y]);
  return c.add(mesh(revolve(pts, { segs: 14, smooth: false, arc: [-arcHalf, arcHalf * 2], tile: TILE }), m), parent);
}

// The hood of a hoodie, bunched on the upper back, with its lining
function hood(c, lining) {
  const outer = mesh(new THREE.SphereGeometry(0.16, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), c.fab('top', { side: DS }));
  outer.position.set(0, 0.735, -0.168);
  outer.rotation.x = -1.9;
  outer.scale.set(1.15, 0.8, 0.85);
  const inner = mesh(new THREE.SphereGeometry(0.148, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(lining, { rough: 0.75, side: DS }));
  inner.position.set(0, 0.74, -0.162);
  inner.rotation.x = -1.9;
  inner.scale.set(1.1, 0.74, 0.8);
  c.B.add(outer, inner);
}

// Drawstrings with tips, hanging from the neckline
function drawstrings(c, m, y = 0.715, z = 0.165) {
  for (const s of [1, -1]) {
    const str = mesh(tube([new THREE.Vector3(0.038 * s, y + 0.035, z - 0.02), new THREE.Vector3(0.042 * s, y - 0.02, z + 0.012), new THREE.Vector3(0.046 * s, y - 0.1, z + 0.02)], 0.0065, { segs: 8, radial: 5 }), m, { cast: false });
    const tip = mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.026, 6), m, { cast: false });
    tip.position.set(0.046 * s, y - 0.11, z + 0.021);
    c.B.add(str, tip);
  }
}

// ------------------------------------------------------------------ girls
const DESIGN_BUILD = {
  sundress(c) {
    const { kid, top, trim, skin, L } = c;
    legs(c, { kind: 'skin' });
    kid.armRest = 0.26;
    const bodice = [[0, 0.5], [0.19, 0.5], [0.2, 0.56], [0.193, 0.64], [0.178, 0.705], [0, 0.712]];
    kid.torso = c.lathe(bodice, top);
    c.lathe([[0.17, 0.7], [0.168, 0.72], [0.13, 0.755], [0.08, 0.772], [0, 0.778]], skin);
    c.ring(0.178, 0.011, 0.705, trim);
    // Thin straps lying over the shoulders, front to back
    const shoulders = [[0.17, 0.7], [0.168, 0.72], [0.13, 0.755], [0.08, 0.772], [0, 0.778]];
    const yAtR = (r) => {
      if (r >= shoulders[0][0]) return shoulders[0][1];
      for (let i = 0; i < shoulders.length - 1; i++) {
        const [r0, y0] = shoulders[i];
        const [r1, y1] = shoulders[i + 1];
        if (r <= r0 && r >= r1) return y0 + ((y1 - y0) * (r0 - r)) / (r0 - r1);
      }
      return 0.778;
    };
    for (const s of [1, -1]) {
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const z = 0.15 - (0.3 * i) / 8;
        const x = 0.092 * s;
        const r = Math.hypot(x, z);
        pts.push(new THREE.Vector3(x * 1.03, yAtR(r) + 0.009, z * 1.04));
      }
      c.add(mesh(tube(pts, 0.011, { segs: 24, radial: 5 }), trim));
    }
    // Ribbon belt with a bow
    c.ring(0.194, 0.02, 0.508, trim);
    const bow = ribbonBow(c.F.trim, 0.11);
    bow.position.set(0.07, 0.505, 0.19);
    bow.rotation.y = 0.36;
    c.B.add(bow);
    c.skirt(0.5, (p) => {
      const pts = [[0.33, -0.2], [0.3, -0.16], [0.255, -0.11], [0.218, -0.06], [0.198, -0.02], [0.186, 0.012]];
      p.add(mesh(revolve(pts, { segs: 32, tile: TILE }), c.fab('top', { side: DS })));
      const r = mesh(ruffle(0.322, -0.185, 0.362, -0.255, { waves: 16, amp: 0.016 }), mat(c.F.trim, { rough: 0.65, side: DS }));
      p.add(r);
    }, { hem: -0.255 });
    arms(c, { sleeve: 'none' });
  },

  puff(c) {
    const { kid, top, trim, L } = c;
    legs(c, { kind: 'skin' });
    kid.armRest = 0.26;
    const bodice = [[0, 0.5], [0.19, 0.5], [0.2, 0.56], [0.194, 0.62], [0.172, 0.72], [0.12, 0.77], [0, 0.78]];
    kid.torso = c.lathe(bodice, top);
    c.ring(0.193, 0.014, 0.506, mat(shade(L.top, 0.82), { rough: 0.6 }));
    collar(c, trim, 'round');
    buttons(c, bodice, [0.695, 0.645, 0.595], trim, 0.013, 0.003);
    c.skirt(0.5, (p) => {
      const pts = [[0.335, -0.2], [0.31, -0.16], [0.265, -0.11], [0.225, -0.06], [0.2, -0.02], [0.186, 0.012]];
      p.add(mesh(revolve(pts, { segs: 40, tile: TILE, wave: (a, s) => 0.006 * Math.sin(a * 18) * (1 - s) }), c.fab('top', { side: DS })));
      const hem = mesh(new THREE.TorusGeometry(0.336, 0.014, 6, 40), trim);
      hem.rotation.x = Math.PI / 2;
      hem.position.y = -0.197;
      p.add(hem);
    }, { hem: -0.2 });
    arms(c, { sleeve: 'puff', cuff: trim });
  },

  cardigan(c) {
    const { kid, trim, L } = c;
    legs(c, { kind: 'skin' });
    kid.armRest = 0.22;
    const blouse = [[0, 0.44], [0.19, 0.44], [0.2, 0.5], [0.195, 0.6], [0.17, 0.72], [0.12, 0.77], [0, 0.78]];
    c.lathe(blouse, trim);
    const knitM = texMat(TX.knit(L.top), { rough: 0.85, side: DS });
    const cg = [[0.213, 0.43], [0.213, 0.47], [0.21, 0.52], [0.203, 0.6], [0.181, 0.712], [0.138, 0.762]];
    const open = (y) => (y > 0.585 ? (y - 0.585) * 7.2 : 0);
    c.shell.push(fitPts(cg));
    // The cardigan is the piece that breathes; the blouse under it is one of the fixed pieces
    kid.torso = c.add(mesh(revolve(fitPts(cg), { segs: 36, smooth: false, steps: 12, open, tile: TILE }), knitM));
    const rib = mat(shade(L.top, 0.86), { rough: 0.8 });
    c.ring(0.215, 0.016, 0.44, rib);
    // Button bands up the V and down the front
    for (const s of [1, -1]) {
      const pts = [];
      for (let y = 0.44; y <= 0.765; y += 0.04) {
        const a = Math.min(Math.PI * 0.95, open(y) / 2) * s;
        const r = rAt(cg, y) + 0.004;
        pts.push(new THREE.Vector3(r * Math.sin(a) + 0.008 * s, y, r * Math.cos(a)));
      }
      c.add(mesh(tube(pts, 0.009, { segs: 20, radial: 5 }), rib));
    }
    buttons(c, cg, [0.555, 0.51, 0.465], c.white, 0.012, 0.012);
    // The blouse's little round collar in the V
    for (const s of [1, -1]) {
      const cl = mesh(new THREE.SphereGeometry(0.06, 12, 8), trim);
      cl.scale.set(1.1, 0.36, 0.8);
      cl.position.set(0.05 * s, 0.758, 0.09);
      cl.rotation.z = -0.3 * s;
      c.B.add(cl);
    }
    c.skirt(0.455, (p) => {
      const pts = [[0.31, -0.165], [0.255, -0.09], [0.217, -0.025], [0.214, 0.0]];
      p.add(mesh(pleats(pts, { count: 18, depth: 0.02, tile: TILE }), c.fab('bottom', { side: DS, flat: true })));
    }, { hem: -0.165, rise: 0.05 });
    // The waistband sits on the body, not on the swinging skirt, so it draws with the body's pieces
    c.ring(0.214, 0.015, 0.455, mat(shade(L.bottom, 0.85), { rough: 0.7 }));
    arms(c, { sleeve: 'long', m: texMat(knitM.map, { rough: 0.85 }), cuff: rib });
  },

  abaya(c) {
    const { kid, top, L, F } = c;
    legs(c, { kind: 'long', m: top });
    kid.armRest = 0.3;
    kid.longSkirt = true;
    const body = [[0, 0.45], [0.205, 0.45], [0.207, 0.52], [0.197, 0.6], [0.172, 0.72], [0.122, 0.77], [0, 0.78]];
    kid.torso = c.lathe(body, top);
    const emb = texMat(TX.embroidery(L.top, F.trim), { rough: 0.6, side: DS });
    // Embroidered band down the front
    const strip = (pts, parent) => {
      const g = revolve(pts.map(([r, y]) => [r + 0.004, y]), { segs: 4, smooth: false, arc: [-0.1, 0.2] });
      // The pattern runs along the band: swap uv so it repeats down its length
      const uv = g.attributes.uv;
      const len = Math.abs(pts[pts.length - 1][1] - pts[0][1]);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * len * 12, uv.getX(i));
      c.add(mesh(g, emb, { cast: false }), parent);
    };
    strip(body.slice(1, 6), c.B);
    c.ring(0.124, 0.012, 0.77, mat(F.trim, { rough: 0.5 }));
    const skirtPts = [[0.3, -0.37], [0.285, -0.3], [0.262, -0.2], [0.236, -0.1], [0.214, -0.03], [0.2, 0.012]];
    c.skirt(
      0.45,
      (p) => {
        p.add(mesh(revolve(skirtPts, { segs: 36, tile: TILE }), c.fab('top', { side: DS })));
        p.add(mesh(tileUV(revolve([[0.304, -0.372], [0.297, -0.315]], { segs: 36, smooth: false }), 24, 1), emb, { cast: false }));
        strip(skirtPts, p);
      },
      { long: true, hem: -0.372 },
    );
    arms(c, { sleeve: 'bell', cuff: emb });
  },

  heart(c) {
    const { kid, top, bottom, trim, L } = c;
    const roll = mat(shade(L.bottom, 0.86), { rough: 0.7 });
    legs(c, { kind: 'long', cuff: roll });
    kid.torso = c.lathe(TUCK, top);
    hips(c, bottom);
    // A bib that follows the curve of the chest, with a heart pocket
    const bm = bottom.map ? bottom : mat(L.bottom, { rough: 0.7, side: DS });
    patch(c, [[0.205, 0.43], [0.203, 0.5], [0.198, 0.58], [0.19, 0.635]], 0.6, bm, c.B, 0.008);
    const hp = mesh(slab(heart(0.085), 0.012, 0.004), trim);
    hp.position.set(0, 0.535, rAt(TUCK, 0.535) + 0.022);
    hp.rotation.x = -0.05;
    c.B.add(hp);
    // Straps over the shoulders, crossing at the back
    const on = straps(c, bottom.map ? bottom : mat(L.bottom, { rough: 0.7 }), true);
    for (const s of [1, -1]) {
      const btn = mesh(new THREE.SphereGeometry(0.02, 10, 8), c.gold, { cast: false });
      btn.scale.set(1, 1, 0.55);
      btn.position.copy(on(0.085 * s, 0.6, false)).z += 0.014;
      c.B.add(btn);
      const side = mesh(new THREE.SphereGeometry(0.016, 8, 6), c.gold, { cast: false });
      side.position.set(rAt(HIPS, 0.415) * s, 0.415, 0.03);
      c.B.add(side);
    }
    arms(c, { sleeve: 'short', cuff: mat(shade(L.top, 0.86), { rough: 0.7 }) });
  },

  hoodiedress(c) {
    const { kid, top, trim, L } = c;
    legs(c, { kind: 'skin' });
    kid.armRest = 0.24;
    const body = [[0, 0.47], [0.2, 0.47], [0.212, 0.54], [0.205, 0.62], [0.178, 0.72], [0.125, 0.77], [0, 0.78]];
    kid.torso = c.lathe(body, top);
    hood(c, c.F.trim);
    patch(c, [[0.212, 0.5], [0.212, 0.54], [0.207, 0.6]], 0.5, mat(shade(L.top, 0.9), { rough: 0.7 }), c.B, 0.006);
    drawstrings(c, trim, 0.715, 0.172);
    c.skirt(0.47, (p) => {
      p.add(mesh(revolve([[0.29, -0.17], [0.268, -0.12], [0.235, -0.06], [0.21, -0.012], [0.196, 0.014]], { segs: 32, tile: TILE }), c.fab('top', { side: DS })));
      p.add(mesh(revolve([[0.294, -0.188], [0.29, -0.152]], { segs: 32, smooth: false }), mat(c.F.trim, { rough: 0.8, side: DS })));
    }, { hem: -0.188, rise: 0.04 });
    arms(c, { sleeve: 'long', cuff: trim });
  },

  // ---------------------------------------------------------------- boys
  polo(c) {
    const { kid, top, bottom, trim, outfit, L } = c;
    legs(c, { kind: outfit === 'tee-pants' ? 'long' : 'shorts' });
    kid.torso = c.lathe(TEE, top);
    hips(c, bottom);
    collar(c, trim, 'point');
    const placket = mesh(new THREE.BoxGeometry(0.032, 0.085, 0.008), mat(shade(L.top, 0.9), { rough: 0.7 }), { cast: false });
    placket.position.set(0, 0.705, 0.168);
    placket.rotation.x = -0.35;
    c.B.add(placket);
    for (const y of [0.728, 0.692]) {
      const b = mesh(new THREE.SphereGeometry(0.0105, 8, 6), trim, { cast: false });
      b.scale.set(1, 1, 0.6);
      b.position.set(0, y, 0.173 + (0.728 - y) * 0.35);
      c.B.add(b);
    }
    // A little embroidered heart on the chest
    const logo = mesh(slab(heart(0.034), 0.006, 0.002, 6), mat(L.accent || '#ff7fa3', { rough: 0.6 }), { cast: false });
    logo.position.set(0.085, 0.652, 0.172);
    logo.rotation.set(-0.12, 0.45, 0);
    c.B.add(logo);
    arms(c, { sleeve: 'short', cuff: trim });
  },

  cosy(c) {
    const { kid, top, bottom, trim, L } = c;
    legs(c, { kind: 'long' });
    const body = LONG.map(([r, y]) => [r * (y < 0.75 ? 1.08 : 1), y]);
    kid.torso = c.lathe(body, top);
    hips(c, bottom);
    c.add(mesh(revolve(fitPts([[0.215, 0.322], [0.229, 0.327], [0.232, 0.372]]), { segs: 32, smooth: false }), trim));
    hood(c, c.F.trim);
    patch(c, [[0.22, 0.38], [0.221, 0.44], [0.216, 0.5]], 0.62, mat(shade(L.top, 0.9), { rough: 0.7 }), c.B, 0.006);
    drawstrings(c, trim, 0.718, 0.168);
    arms(c, { sleeve: 'long', cuff: trim });
  },

  vest(c) {
    const { kid, top, bottom, trim, outfit, L } = c;
    legs(c, { kind: outfit === 'tee-pants' ? 'long' : 'shorts' });
    kid.torso = c.lathe(TUCK, top);
    hips(c, bottom);
    collar(c, mat(shade(L.top, 0.97), { rough: 0.6 }), 'point');
    const vm = mat(c.F.trim, { rough: 0.65, side: DS });
    const vg = [[0.214, 0.36], [0.214, 0.42], [0.209, 0.52], [0.201, 0.6], [0.18, 0.7], [0.15, 0.745]];
    const open = (y) => (y > 0.54 ? (y - 0.54) * 6.4 : 0);
    c.shell.push(fitPts(vg));
    c.add(mesh(revolve(fitPts(vg), { segs: 36, smooth: false, steps: 12, open }), vm));
    for (const y of [0.5, 0.455, 0.41]) {
      const b = mesh(new THREE.SphereGeometry(0.0115, 8, 6), c.gold, { cast: false });
      b.scale.set(1, 1, 0.6);
      b.position.set(0.012, y, rAt(vg, y) + 0.003);
      c.B.add(b);
    }
    for (const s of [1, -1]) {
      const welt = mesh(new THREE.BoxGeometry(0.06, 0.011, 0.008), mat(shade(c.F.trim, 0.7), { rough: 0.7 }), { cast: false });
      welt.position.set(0.11 * s, 0.46, 0.183);
      welt.rotation.y = 0.55 * s;
      c.B.add(welt);
    }
    const bt = ribbonBow(L.accent || '#ffd166', 0.075);
    bt.position.set(0, 0.756, 0.128);
    bt.rotation.x = -0.5;
    c.B.add(bt);
    arms(c, { sleeve: 'long', cuff: mat(shade(L.top, 0.92), { rough: 0.6 }) });
  },

  thobe(c) {
    const { kid, top, trim, L } = c;
    legs(c, { kind: 'long' });
    kid.armRest = 0.22;
    kid.longSkirt = true;
    const body = [[0, 0.42], [0.2, 0.42], [0.206, 0.48], [0.196, 0.6], [0.172, 0.72], [0.122, 0.77], [0, 0.78]];
    kid.torso = c.lathe(body, top);
    const soft = mat(shade(L.top, 0.95), { rough: 0.7 });
    const col = mesh(new THREE.CylinderGeometry(0.074, 0.079, 0.042, 20, 1, true), mat(shade(L.top, 0.96), { rough: 0.7, side: DS }));
    col.position.y = 0.786;
    c.B.add(col);
    const placket = mesh(new THREE.BoxGeometry(0.034, 0.17, 0.008), soft, { cast: false });
    placket.position.set(0, 0.69, 0.18);
    placket.rotation.x = -0.2;
    c.B.add(placket);
    for (const y of [0.748, 0.702, 0.656]) {
      const b = mesh(new THREE.SphereGeometry(0.011, 8, 6), trim, { cast: false });
      b.scale.set(1, 1, 0.6);
      b.position.set(0, y, 0.186 - (y - 0.69) * 0.2 + (y > 0.73 ? -0.012 : 0));
      c.B.add(b);
    }
    const pocket = mesh(new THREE.BoxGeometry(0.07, 0.06, 0.006), soft, { cast: false });
    pocket.position.set(0.09, 0.615, 0.177);
    pocket.rotation.y = 0.46;
    c.B.add(pocket);
    c.skirt(
      0.42,
      (p) => {
        p.add(mesh(revolve([[0.262, -0.34], [0.252, -0.26], [0.236, -0.16], [0.218, -0.07], [0.205, -0.012], [0.196, 0.014]], { segs: 32, tile: TILE }), c.fab('top', { side: DS })));
      },
      { long: true, hem: -0.34 },
    );
    arms(c, { sleeve: 'long', cuff: soft });
  },

  jeans(c) {
    const { kid, top, trim, L } = c;
    const dm = texMat(TX.denim(L.bottom), { rough: 0.85 });
    legs(c, { kind: 'long', m: dm, cuff: mat(shade(L.bottom, 1.22), { rough: 0.85 }) });
    kid.torso = c.lathe(TUCK, top);
    hips(c, dm, { tile: [6, 1.4] });
    neckband(c, mat(shade(L.top, 0.8), { rough: 0.7 }));
    // A belt through the loops, a buckle, back pockets and the stitching of the front pockets
    const hr = (y) => rAt(HIPS, y);
    const belt = c.ring(0.19, 0.013, 0.428, trim);
    belt.scale.z = 1.7;
    const buckle = mesh(new THREE.BoxGeometry(0.046, 0.04, 0.01), c.gold, { cast: false });
    buckle.position.set(0, 0.428, hr(0.428) + 0.014);
    c.B.add(buckle);
    for (const a of [-2.3, -0.7, 0.7, 2.3]) {
      const lp = mesh(new THREE.BoxGeometry(0.014, 0.046, 0.008), dm, { cast: false });
      lp.position.set(Math.sin(a) * (hr(0.428) + 0.014), 0.428, Math.cos(a) * (hr(0.428) + 0.014));
      lp.rotation.y = a;
      c.B.add(lp);
    }
    for (const s of [1, -1]) {
      const bp = mesh(tileUV(slab(roundRectShape(0.066, 0.062, 0.012), 0.006, 0.002, 4), 11, 11), dm, { cast: false });
      const a = Math.PI - 0.45 * s;
      bp.position.set(Math.sin(a) * (hr(0.36) + 0.002), 0.36, Math.cos(a) * (hr(0.36) + 0.002));
      bp.rotation.y = a;
      c.B.add(bp);
      const on = (a2, y) => new THREE.Vector3(Math.sin(a2 * s) * (hr(y) + 0.003), y, Math.cos(a2 * s) * (hr(y) + 0.003));
      const stitch = mesh(tube([on(0.28, 0.41), on(0.62, 0.385), on(0.98, 0.345)], 0.0035, { segs: 8, radial: 4 }), mat('#e7b54a', { rough: 0.6 }), { cast: false });
      c.B.add(stitch);
    }
    arms(c, { sleeve: 'short' });
  },

  tracksuit(c) {
    const { kid, top, bottom, trim, L } = c;
    legs(c, { kind: 'long', stripe: trim });
    const body = LONG.map(([r, y]) => [r * (y < 0.75 ? 1.04 : 1), y]);
    kid.torso = c.lathe(body, top);
    hips(c, bottom);
    const rib = mat(shade(L.top, 0.85), { rough: 0.8 });
    c.add(mesh(revolve(fitPts([[0.208, 0.322], [0.221, 0.327], [0.224, 0.368]]), { segs: 32, smooth: false }), rib));
    const col = mesh(new THREE.CylinderGeometry(0.083, 0.092, 0.05, 20, 1, true), mat(shade(L.top, 0.92), { rough: 0.7, side: DS }));
    col.position.y = 0.778;
    c.B.add(col);
    const zpts = [0.34, 0.42, 0.52, 0.62, 0.7, 0.755].map((y) => new THREE.Vector3(0, y, rAt(body, y) + 0.004));
    c.add(mesh(tube(zpts, 0.0055, { segs: 16, radial: 4 }), trim));
    const pull = mesh(new THREE.BoxGeometry(0.014, 0.03, 0.008), c.gold, { cast: false });
    pull.position.set(0, 0.725, rAt(body, 0.725) + 0.012);
    c.B.add(pull);
    arms(c, { sleeve: 'long', cuff: rib, stripe: trim });
  },
};
// ---------------------------------------------------------------- who they are
// Roji is a doctor: a white coat, open over her dress, with a stethoscope round her neck
DESIGN_BUILD.doctor = (c) => {
  const { kid, top, trim, L } = c;
  legs(c, { kind: 'skin' });
  kid.armRest = 0.24;
  const coat = mat('#fbfaf7', { rough: 0.75, side: DS });
  const coatIn = mat('#fbfaf7', { rough: 0.75 });
  const seam = mat('#dfdcd4', { rough: 0.8 });
  const bodice = [[0, 0.5], [0.19, 0.5], [0.2, 0.56], [0.194, 0.62], [0.172, 0.72], [0.12, 0.77], [0, 0.78]];
  kid.torso = c.lathe(bodice, top);
  neckband(c, mat(shade(L.top, 0.85), { rough: 0.7 }), 0.104, 0.009, 0.777);
  // The coat: open down the front, wider at the neck, so the dress shows
  const cg = [[0.214, 0.47], [0.214, 0.52], [0.206, 0.6], [0.186, 0.712], [0.142, 0.764]];
  const open = (y) => 0.62 + (y > 0.6 ? (y - 0.6) * 7 : 0);
  c.shell.push(fitPts(cg));
  c.add(mesh(revolve(fitPts(cg), { segs: c.segs + 8, smooth: false, steps: 10, open }), coat));
  // Lapels folded back along the neck opening, and the edges of the opening
  for (const s of [1, -1]) {
    const pts = [];
    for (let y = 0.6; y <= 0.765; y += 0.033) {
      const a = (open(y) / 2 + 0.11) * s;
      const r = rAt(cg, y) + 0.007;
      pts.push(new THREE.Vector3(r * Math.sin(a), y, r * Math.cos(a)));
    }
    c.add(mesh(strapGeo(pts, 0.026, 0.006), coatIn));
    const edge = [];
    for (let y = 0.47; y <= 0.61; y += 0.035) {
      const a = (open(y) / 2) * s;
      const r = rAt(cg, y) + 0.003;
      edge.push(new THREE.Vector3(r * Math.sin(a), y, r * Math.cos(a)));
    }
    c.add(mesh(tube(edge, 0.006, { segs: 8, radial: 4 }), seam, { cast: false }));
  }
  // A chest pocket with two pens, on her left
  c.add(mesh(revolve(fitPts([[0.212, 0.585], [0.209, 0.615], [0.205, 0.648]]).map(([r, y]) => [r + 0.005, y]), { segs: 5, smooth: false, arc: [0.5, 0.36] }), seam, { cast: false }));
  [['#3f7bf0', 0.6], ['#e5484d', 0.7]].forEach(([col, a]) => {
    const pen = mesh(new THREE.CapsuleGeometry(0.006, 0.03, 2, 5), mat(col, { rough: 0.4 }), { cast: false });
    const r = rAt(cg, 0.655) + 0.008;
    pen.position.set(r * Math.sin(a), 0.656, r * Math.cos(a));
    c.B.add(pen);
  });
  c.skirt(0.5, (p) => {
    // The dress, and over it the coat down to the knee with two pockets
    p.add(mesh(revolve([[0.285, -0.19], [0.262, -0.14], [0.232, -0.08], [0.205, -0.02], [0.188, 0.012]], { segs: 32, tile: TILE }), c.fab('top', { side: DS })));
    const sk = [[0.305, -0.255], [0.292, -0.19], [0.262, -0.1], [0.234, -0.03], [0.222, 0.0]];
    p.add(mesh(revolve(sk, { segs: c.segs + 8, steps: 8, open: () => 0.62 }), coat));
    for (const s of [1, -1]) p.add(mesh(revolve([[0.279, -0.165], [0.268, -0.125], [0.254, -0.085]].map(([r, y]) => [r + 0.005, y]), { segs: 5, smooth: false, arc: [s > 0 ? 0.55 : -0.95, 0.4] }), seam, { cast: false }));
    p.add(mesh(revolve([[0.307, -0.262], [0.306, -0.25]], { segs: c.segs + 8, smooth: false, open: () => 0.62 }), mat('#dfdcd4', { rough: 0.8, side: DS }), { cast: false }));
  }, { hem: -0.262, rise: -0.05 });
  // The stethoscope: the tube lies round the back of the neck, the chest piece hangs on one side and
  // the ear pieces on the other
  const steel = mat('#d5dae2', { rough: 0.3 });
  const zc = (y, x) => Math.sqrt(Math.max(0.0004, (rAt(cg, y) + 0.016) ** 2 - x * x));
  const line = [[0.075, 0.56], [0.082, 0.66], [0.088, 0.74]].map(([x, y]) => new THREE.Vector3(x, y, zc(y, x)));
  line.push(new THREE.Vector3(0.098, 0.792, 0.03), new THREE.Vector3(0.07, 0.798, -0.062), new THREE.Vector3(0, 0.795, -0.092), new THREE.Vector3(-0.07, 0.798, -0.062), new THREE.Vector3(-0.098, 0.792, 0.03));
  for (const [x, y] of [[-0.088, 0.74], [-0.082, 0.67], [-0.078, 0.62]]) line.push(new THREE.Vector3(x, y, zc(y, x)));
  c.add(mesh(tube(line, 0.0085, { segs: kid.hi ? 40 : 22, radial: 5 }), trim));
  const disc = mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 14), steel);
  disc.rotation.x = Math.PI / 2;
  disc.position.set(0.075, 0.548, zc(0.548, 0.075) + 0.004);
  const rim = mesh(new THREE.TorusGeometry(0.026, 0.005, 5, 14), trim, { cast: false });
  rim.position.copy(disc.position);
  c.B.add(disc, rim);
  for (const s of [1, -1]) {
    const x = -0.078 + 0.022 * s;
    const fork = [new THREE.Vector3(-0.078, 0.622, zc(0.622, 0.078)), new THREE.Vector3(x, 0.59, zc(0.59, Math.abs(x)) + 0.002), new THREE.Vector3(x - 0.004 * s, 0.56, zc(0.56, Math.abs(x)) + 0.002)];
    c.add(mesh(tube(fork, 0.0055, { segs: 6, radial: 4 }), steel, { cast: false }));
    const tip = mesh(new THREE.SphereGeometry(0.0095, 8, 6), trim, { cast: false });
    tip.position.copy(fork[2]);
    c.B.add(tip);
  }
  arms(c, { sleeve: 'long', m: coatIn, cuff: seam });
};

// Homama is a software engineer: an open zip hoodie over a T-shirt, jeans, a work badge on a lanyard and
// headphones round his neck
DESIGN_BUILD.engineer = (c) => {
  const { kid, trim, L, F } = c;
  const dm = texMat(TX.denim(L.bottom), { rough: 0.85 });
  legs(c, { kind: 'long', m: dm, cuff: mat(shade(L.bottom, 1.22), { rough: 0.85 }) });
  kid.torso = c.lathe(TUCK, trim);
  hips(c, dm, { tile: [6, 1.4] });
  neckband(c, mat(shade(F.trim, 0.86), { rough: 0.7 }), 0.1, 0.01);
  // The hoodie, unzipped: the T-shirt shows down the front
  const hm = mat(L.top, { rough: 0.8, side: DS });
  const rib = mat(shade(L.top, 0.84), { rough: 0.85 });
  const hg = [[0.224, 0.325], [0.228, 0.42], [0.214, 0.6], [0.192, 0.712], [0.15, 0.762]];
  const open = (y) => 0.56 + (y > 0.62 ? (y - 0.62) * 5.5 : 0);
  c.shell.push(fitPts(hg));
  c.add(mesh(revolve(fitPts(hg), { segs: c.segs + 8, smooth: false, steps: 10, open }), hm));
  c.add(mesh(revolve(fitPts([[0.222, 0.318], [0.231, 0.322], [0.233, 0.362]]), { segs: c.segs + 8, smooth: false, open: () => 0.56 }), mat(shade(L.top, 0.84), { rough: 0.85, side: DS })));
  // The zip: a line of teeth down each edge and the pull at the bottom
  const steel = mat('#cfd4dc', { rough: 0.35 });
  for (const s of [1, -1]) {
    const pts = [];
    for (let y = 0.33; y <= 0.765; y += 0.048) {
      const a = (open(y) / 2) * s;
      const r = rAt(hg, y) + 0.003;
      pts.push(new THREE.Vector3(r * Math.sin(a), y, r * Math.cos(a)));
    }
    c.add(mesh(tube(pts, 0.0055, { segs: 14, radial: 4 }), steel, { cast: false }));
    // A slanted pocket each side
    const a0 = 0.62 * s;
    const pk = [0.385, 0.42, 0.46].map((y, i) => new THREE.Vector3((rAt(hg, y) + 0.004) * Math.sin(a0 + 0.12 * i * s), y, (rAt(hg, y) + 0.004) * Math.cos(a0 + 0.12 * i * s)));
    c.add(mesh(tube(pk, 0.0065, { segs: 6, radial: 4 }), rib, { cast: false }));
  }
  const pull = mesh(new THREE.BoxGeometry(0.012, 0.028, 0.008), steel, { cast: false });
  const pa = open(0.345) / 2;
  pull.position.set((rAt(hg, 0.345) + 0.009) * Math.sin(pa), 0.345, (rAt(hg, 0.345) + 0.009) * Math.cos(pa));
  c.B.add(pull);
  hood(c, shade(L.top, 0.8));
  // The lanyard and the badge (not when he already wears the work badge)
  if (!F.acc.badge) {
    const lm = mat('#2c3e66', { rough: 0.6 });
    const zf = (y, x) => Math.sqrt(Math.max(0.0004, (rAt(TUCK, y) + 0.006) ** 2 - x * x));
    for (const s of [1, -1]) {
      const pts = [new THREE.Vector3(0.082 * s, 0.776, 0.058), new THREE.Vector3(0.062 * s, 0.7, zf(0.7, 0.062)), new THREE.Vector3(0.03 * s, 0.62, zf(0.62, 0.03)), new THREE.Vector3(0.004 * s, 0.56, zf(0.56, 0.004))];
      c.add(mesh(tube(pts, 0.0055, { segs: 10, radial: 4 }), lm, { cast: false }));
    }
    const z = zf(0.515, 0) + 0.004;
    const card = mesh(slab(roundRectShape(0.062, 0.082, 0.008), 0.005, 0.002, 3), c.white, { cast: false });
    card.position.set(0, 0.515, z);
    const stripe = mesh(new THREE.BoxGeometry(0.058, 0.016, 0.003), mat('#3fbf7f', { rough: 0.5 }), { cast: false });
    stripe.position.set(0, 0.542, z + 0.004);
    const photo = mesh(new THREE.BoxGeometry(0.026, 0.03, 0.003), mat(L.skin, { rough: 0.6 }), { cast: false });
    photo.position.set(-0.012, 0.508, z + 0.004);
    c.B.add(card, stripe, photo);
    for (const dy of [0.012, 0.0]) {
      const ln = mesh(new THREE.BoxGeometry(0.02, 0.004, 0.003), lm, { cast: false });
      ln.position.set(0.015, 0.502 + dy, z + 0.004);
      c.B.add(ln);
    }
  }
  // Headphones resting round the neck (not when he wears them on his ears)
  if (!F.acc.headphones) {
    const pm = mat(L.accent || '#ffd166', { rough: 0.45 });
    const dark = mat('#2b2530', { rough: 0.6 });
    const bandH = mesh(new THREE.TorusGeometry(0.098, 0.012, 6, kid.hi ? 18 : 10, Math.PI * 1.2), dark);
    bandH.rotation.set(Math.PI / 2 + 0.25, 0, 0);
    bandH.rotation.order = 'YXZ';
    bandH.rotation.z = Math.PI * 0.9;
    bandH.position.set(0, 0.79, -0.012);
    c.B.add(bandH);
    for (const s of [1, -1]) {
      const cup = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, kid.hi ? 14 : 9), pm);
      cup.position.set(0.092 * s, 0.755, 0.085);
      cup.rotation.set(Math.PI / 2 - 0.5, 0, -0.5 * s);
      const pad = mesh(new THREE.TorusGeometry(0.033, 0.011, 5, kid.hi ? 12 : 8), dark, { cast: false });
      pad.position.copy(cup.position).add(new THREE.Vector3(0.006 * s, 0.006, 0.014));
      pad.rotation.set(-0.5, 0, 0);
      pad.rotation.z = -0.5 * s;
      c.B.add(cup, pad);
    }
  }
  arms(c, { sleeve: 'long', m: mat(L.top, { rough: 0.8 }), cuff: rib });
};

// The thobe is a silhouette of its own, drawn with its details even without a style
DESIGN_BUILD['tee-shorts'] = plainBody;
DESIGN_BUILD['tee-pants'] = plainBody;
