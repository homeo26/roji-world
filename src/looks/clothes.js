import * as THREE from 'three';
import { mat, mesh } from '../util.js';
import { revolve, ruffle, pleats, tube, slab, heart, roundRectShape, tileUV, plain } from './geo.js';
import * as TX from './textures.js';

// Bodies and clothes for Kid (src/kid.js): legs, torso, arms and every outfit's details. The plain
// outfits (a look without look.style) are built piece for piece as they always were, so the people in
// town cost what they did. Details are built from primitives: lathes and open lathes (cardigans,
// vests), ruffles, pleats, tubes for piping and straps, small slabs for collars and pockets.
//
// Sleeves live on the arm pivots and move with the arms. Skirts hang from a pivot at the waist
// (kid.skirts): Kid.update flares and lifts them as the legs swing or sit, so legs never poke through,
// and long robes ride up to the knee when seated.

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

// Linear radius of a profile [[r, y], ...] at height y
function rAt(points, y) {
  for (let i = 0; i < points.length - 1; i++) {
    const [r0, y0] = points[i];
    const [r1, y1] = points[i + 1];
    if ((y >= y0 && y <= y1) || (y <= y0 && y >= y1)) return y1 === y0 ? r0 : r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return points[points.length - 1][0];
}

const TEE = [[0, 0.3], [0.19, 0.3], [0.205, 0.42], [0.195, 0.6], [0.17, 0.72], [0.12, 0.77], [0, 0.78]];

export function buildBody(kid, L, F) {
  const B = kid.body;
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
    // A lathe in a fabric; a printed fabric gets uv in tiles so the print keeps its size
    lathe(points, m, parent = B, o = {}) {
      const g = m.map || o.revolve ? revolve(points, { segs: 28, smooth: false, tile: TILE, ...o }) : new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 28);
      return c.add(mesh(g, m), parent);
    },
    ring(r, t, y, m, parent = B, segs = 32) {
      const o = mesh(new THREE.TorusGeometry(r, t, 8, segs), m);
      o.rotation.x = Math.PI / 2;
      o.position.y = y;
      return c.add(o, parent);
    },
    // A skirt or robe hanging from the waist at y: profile points are relative to the waist
    skirt(y, build, { long = false, seatY = 1 } = {}) {
      const pivot = new THREE.Group();
      pivot.position.y = y;
      B.add(pivot);
      build(pivot);
      kid.skirts.push({ pivot, long, seatY });
      return pivot;
    },
  };
  kid.skirts = [];
  kid.armRest = 0.18;
  kid.longSkirt = false;
  const build = DESIGN_BUILD[F.design] || plainBody;
  build(c);
  return c;
}

// ------------------------------------------------------------------ legs and arms
// kind: 'skin' bare legs, 'shorts' bare legs with shorts, 'long' trouser legs in m
// Knees and elbows: each leg and arm is two parts, the lower one on a joint group (kid.knees, kid.elbows),
// so a limb can bend. A piece that runs across the joint is made as two, each ending in a round cap on the
// joint, so the limb stays whole when it bends. Everything else that sits below the joint (cuffs, socks,
// feet, hands, a watch) moves onto the joint once the kid is built (settleLimbs).
export const KNEE_Y = -0.13; // below the hip
export const ELBOW_Y = -0.14; // below the shoulder
function joint(pivot, y) {
  const j = new THREE.Group();
  j.position.y = y;
  pivot.add(j);
  return j;
}
// A capsule whose outer ends are at top and bottom (in the limb's space), in two at the joint j
function splitCapsule(pivot, j, r, top, bottom, m, { radial = 10, tile = null, rLow = r } = {}) {
  const J = j.position.y;
  const upLen = Math.max(0, top - r - J);
  const lowLen = Math.max(0, J - bottom - rLow);
  const up = new THREE.CapsuleGeometry(r, upLen, 4, radial);
  const lo = new THREE.CapsuleGeometry(rLow, lowLen, 4, radial);
  if (tile) {
    tileUV(up, tile[0], (tile[1] * (upLen + 2 * r)) / (top - bottom));
    tileUV(lo, tile[0], (tile[1] * (lowLen + 2 * rLow)) / (top - bottom));
  }
  const a = mesh(up, m);
  a.position.y = (top - r + J) / 2;
  pivot.add(a);
  const b = mesh(lo, m);
  b.position.y = -lowLen / 2;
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
  for (const [limb, j] of pairs) {
    if (!j) continue;
    const J = j.position.y;
    for (const o of [...limb.children]) {
      if (o === j) continue;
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
}

function legs(c, { kind, m = c.bottom, cuff = null, stripe = null }) {
  const kid = c.kid;
  kid.legs = [];
  kid.knees = [];
  for (const side of [1, -1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.1 * side, 0.33, 0);
    const knee = joint(pivot, KNEE_Y);
    kid.knees.push(knee);
    if (kind === 'long') {
      splitCapsule(pivot, knee, 0.062, 0.032, -0.252, m, { tile: m.map ? [4, 3] : null });
      if (cuff) {
        const t = mesh(new THREE.TorusGeometry(0.064, 0.016, 6, 18), cuff);
        t.rotation.x = Math.PI / 2;
        t.position.y = -0.19;
        pivot.add(t);
      }
      if (stripe) for (const dz of [-0.013, 0.013]) splitBox(pivot, knee, 0.008, 0.009, 0.015, -0.195, 0.062 * side, dz, stripe);
    } else {
      splitCapsule(pivot, knee, 0.052, 0.012, -0.212, c.skin);
      if (kind === 'shorts') {
        const s = mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.12, 12), m);
        s.position.y = -0.03;
        pivot.add(s);
        if (cuff) {
          const t = mesh(new THREE.TorusGeometry(0.079, 0.011, 6, 18), cuff);
          t.rotation.x = Math.PI / 2;
          t.position.y = -0.088;
          pivot.add(t);
        }
      }
    }
    const sock = mesh(new THREE.CylinderGeometry(0.058, 0.056, 0.08, 12), c.white);
    sock.position.y = -0.2;
    const foot = mesh(new THREE.SphereGeometry(0.075, 14, 10), c.shoe);
    foot.scale.set(1, 0.72, 1.45);
    foot.position.set(0, -0.265, 0.03);
    pivot.add(sock, foot);
    c.B.add(pivot);
    kid.legs.push(pivot);
  }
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
  kid.arms = [];
  kid.elbows = [];
  kid.sleeve = sleeve;
  for (const side of [1, -1]) {
    const pivot = new THREE.Group();
    pivot.position.set(0.19 * side, 0.69, 0);
    pivot.rotation.z = kid.armRest * side;
    const elbow = joint(pivot, ELBOW_Y);
    kid.elbows.push(elbow);
    let skinArm = true;
    if (sleeve === 'puffPlain') {
      const s = mesh(new THREE.SphereGeometry(0.085, 14, 10), m);
      s.scale.set(1, 0.9, 1);
      pivot.add(s);
    } else if (sleeve === 'hoodiePlain') {
      splitCapsule(pivot, elbow, 0.055, 0.005, -0.285, m);
      skinArm = false;
    } else if (sleeve === 'tee' || sleeve === 'short') {
      const g = new THREE.CylinderGeometry(0.07, 0.065, 0.12, 12);
      if (m.map) tileUV(g, 4, 1.4);
      const s = mesh(g, m);
      s.position.y = -0.04;
      pivot.add(s);
      if (cuff) {
        const t = mesh(new THREE.TorusGeometry(0.066, 0.011, 6, 16), cuff);
        t.rotation.x = Math.PI / 2;
        t.position.y = -0.098;
        pivot.add(t);
      }
    } else if (sleeve === 'puff') {
      const s = mesh(puffGeo(0.09), m);
      s.scale.set(1, 0.86, 1);
      s.position.y = -0.03;
      pivot.add(s);
      const t = mesh(new THREE.TorusGeometry(0.066, 0.013, 6, 18), cuff || m);
      t.rotation.x = Math.PI / 2;
      t.position.y = -0.098;
      pivot.add(t);
    } else if (sleeve === 'long') {
      splitCapsule(pivot, elbow, 0.056, 0.031, -0.231, m, { radial: 12, tile: m.map ? [4, 3] : null });
      const t = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 14), cuff || m);
      t.position.y = -0.2;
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
    }
    if (stripe && (sleeve === 'long' || sleeve === 'hoodiePlain')) for (const dz of [-0.013, 0.013]) splitBox(pivot, elbow, 0.008, 0.009, 0, -0.2, 0.057 * side, dz, stripe);
    if (skinArm) splitCapsule(pivot, elbow, 0.047, -0.018, -0.282, c.skin);
    extra?.(pivot, side);
    const hand = mesh(new THREE.SphereGeometry(0.058, 12, 10), c.skin);
    hand.position.y = -0.28;
    pivot.add(hand);
    c.B.add(pivot);
    kid.arms.push(pivot);
  }
}

// ------------------------------------------------------------------ the plain outfits (as before)
function plainBody(c) {
  const { B, kid, outfit, top, bottom, white, L } = c;
  const longLegs = outfit === 'tee-pants' || outfit === 'overalls' || outfit === 'hoodie';
  legs(c, { kind: longLegs ? 'long' : outfit === 'tee-shorts' ? 'shorts' : 'skin' });
  const shadeTop = (k) => mat(shade(L.top, k), { rough: 0.6 });
  if (outfit === 'dress') {
    kid.torso = c.lathe([[0, 0.29], [0.3, 0.29], [0.335, 0.31], [0.315, 0.36], [0.25, 0.5], [0.19, 0.62], [0.165, 0.72], [0.12, 0.76], [0, 0.77]], top);
    c.ring(0.318, 0.022, 0.305, white);
    c.ring(0.205, 0.022, 0.6, shadeTop(0.82));
  } else if (outfit === 'skirt') {
    kid.torso = c.lathe([[0, 0.46], [0.19, 0.46], [0.2, 0.56], [0.17, 0.72], [0.12, 0.77], [0, 0.78]], top);
    c.lathe([[0, 0.3], [0.29, 0.3], [0.31, 0.33], [0.2, 0.5], [0, 0.5]], bottom);
    c.ring(0.3, 0.02, 0.315, white);
  } else {
    const wide = outfit === 'hoodie' ? 1.08 : 1;
    kid.torso = c.lathe([[0, 0.3], [0.19 * wide, 0.3], [0.205 * wide, 0.42], [0.195 * wide, 0.6], [0.17 * wide, 0.72], [0.12, 0.77], [0, 0.78]], top);
    const hips = mesh(new THREE.CylinderGeometry(0.208, 0.2, 0.16, 28), bottom);
    hips.position.y = 0.36;
    B.add(hips);
    if (outfit === 'overalls') {
      const bib = mesh(new THREE.BoxGeometry(0.24, 0.2, 0.06), bottom);
      bib.position.set(0, 0.52, 0.17);
      B.add(bib);
      for (const s of [1, -1]) {
        const strap = mesh(new THREE.BoxGeometry(0.05, 0.3, 0.04), bottom);
        strap.position.set(0.09 * s, 0.6, 0.15);
        strap.rotation.x = -0.25;
        const back = strap.clone();
        back.position.z = -0.17;
        back.rotation.x = 0.25;
        const btn = mesh(new THREE.SphereGeometry(0.022, 8, 6), mat('#f4c24f', { metal: 0.6, rough: 0.3 }));
        btn.position.set(0.09 * s, 0.6, 0.205);
        B.add(strap, back, btn);
      }
    } else if (outfit === 'hoodie') {
      const hood = mesh(new THREE.TorusGeometry(0.13, 0.06, 8, 16), top);
      hood.position.set(0, 0.76, -0.1);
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
      c.ring(0.13, 0.02, 0.765, mat(shade(L.top, 0.8)));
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

// A patch on the torso front (a bib, a pocket): a slice of a lathe a little outside the profile
function patch(c, points, arcHalf, m, parent = c.B, grow = 0.006) {
  const pts = points.map(([r, y]) => [r + grow, y]);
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
    });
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
    });
    arms(c, { sleeve: 'puff', cuff: trim });
  },

  cardigan(c) {
    const { kid, trim, L } = c;
    legs(c, { kind: 'skin' });
    kid.armRest = 0.22;
    const blouse = [[0, 0.44], [0.19, 0.44], [0.2, 0.5], [0.195, 0.6], [0.17, 0.72], [0.12, 0.77], [0, 0.78]];
    kid.torso = c.lathe(blouse, trim);
    const knitM = texMat(TX.knit(L.top), { rough: 0.85, side: DS });
    const cg = [[0.213, 0.43], [0.213, 0.47], [0.21, 0.52], [0.203, 0.6], [0.181, 0.712], [0.138, 0.762]];
    const open = (y) => (y > 0.585 ? (y - 0.585) * 7.2 : 0);
    c.add(mesh(revolve(cg, { segs: 36, smooth: false, steps: 12, open, tile: TILE }), knitM));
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
      const band = mesh(new THREE.TorusGeometry(0.214, 0.015, 6, 36), mat(shade(L.bottom, 0.85), { rough: 0.7 }));
      band.rotation.x = Math.PI / 2;
      p.add(band);
    });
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
      { long: true, seatY: 0.43 },
    );
    arms(c, { sleeve: 'bell', cuff: emb });
  },

  heart(c) {
    const { kid, top, bottom, trim, L } = c;
    const roll = mat(shade(L.bottom, 0.86), { rough: 0.7 });
    legs(c, { kind: 'long', cuff: roll });
    kid.torso = c.lathe(TEE, top);
    const hips = mesh(new THREE.CylinderGeometry(0.208, 0.2, 0.16, 28), bottom);
    hips.position.y = 0.36;
    c.B.add(hips);
    // A bib that follows the curve of the chest, with a heart pocket
    const bm = bottom.map ? bottom : mat(L.bottom, { rough: 0.7, side: DS });
    patch(c, [[0.205, 0.43], [0.203, 0.5], [0.198, 0.58], [0.19, 0.635]], 0.6, bm, c.B, 0.008);
    const hp = mesh(slab(heart(0.085), 0.012, 0.004), trim);
    hp.position.set(0, 0.535, 0.212);
    hp.rotation.x = -0.05;
    c.B.add(hp);
    // Straps over the shoulders, crossing at the back
    for (const s of [1, -1]) {
      const pts = [[0.1, 0.625, 0.2], [0.106, 0.72, 0.164], [0.1, 0.792, 0.02], [0.07, 0.742, -0.152], [-0.02, 0.6, -0.218], [-0.08, 0.47, -0.214]].map(([x, y, z]) => new THREE.Vector3(x * s, y, z));
      c.add(mesh(tube(pts, 0.017, { segs: 26, radial: 6 }), bottom.map ? bottom : mat(L.bottom, { rough: 0.7 })));
      const btn = mesh(new THREE.SphereGeometry(0.02, 10, 8), c.gold, { cast: false });
      btn.scale.set(1, 1, 0.55);
      btn.position.set(0.1 * s, 0.622, 0.214);
      c.B.add(btn);
      const side = mesh(new THREE.SphereGeometry(0.016, 8, 6), c.gold, { cast: false });
      side.position.set(0.205 * s, 0.415, 0.03);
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
    });
    arms(c, { sleeve: 'long', cuff: trim });
  },

  // ---------------------------------------------------------------- boys
  polo(c) {
    const { kid, top, bottom, trim, outfit, L } = c;
    legs(c, { kind: outfit === 'tee-pants' ? 'long' : 'shorts' });
    kid.torso = c.lathe(TEE, top);
    const hips = mesh(new THREE.CylinderGeometry(0.208, 0.2, 0.16, 28), bottom);
    hips.position.y = 0.36;
    c.B.add(hips);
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
    const body = TEE.map(([r, y]) => [r * (y < 0.75 ? 1.08 : 1), y]);
    kid.torso = c.lathe(body, top);
    const hips = mesh(new THREE.CylinderGeometry(0.208, 0.2, 0.16, 28), bottom);
    hips.position.y = 0.36;
    c.B.add(hips);
    c.add(mesh(revolve([[0.212, 0.3], [0.221, 0.36]], { segs: 32, smooth: false }), trim));
    hood(c, c.F.trim);
    patch(c, [[0.22, 0.38], [0.221, 0.44], [0.216, 0.5]], 0.62, mat(shade(L.top, 0.9), { rough: 0.7 }), c.B, 0.006);
    drawstrings(c, trim, 0.718, 0.168);
    arms(c, { sleeve: 'long', cuff: trim });
  },

  vest(c) {
    const { kid, top, bottom, trim, outfit, L } = c;
    legs(c, { kind: outfit === 'tee-pants' ? 'long' : 'shorts' });
    kid.torso = c.lathe(TEE, top);
    const hips = mesh(new THREE.CylinderGeometry(0.208, 0.2, 0.16, 28), bottom);
    hips.position.y = 0.36;
    c.B.add(hips);
    collar(c, mat(shade(L.top, 0.97), { rough: 0.6 }), 'point');
    const vm = mat(c.F.trim, { rough: 0.65, side: DS });
    const vg = [[0.214, 0.36], [0.214, 0.42], [0.209, 0.52], [0.201, 0.6], [0.18, 0.7], [0.15, 0.745]];
    const open = (y) => (y > 0.54 ? (y - 0.54) * 6.4 : 0);
    c.add(mesh(revolve(vg, { segs: 36, smooth: false, steps: 12, open }), vm));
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
      { long: true, seatY: 0.38 },
    );
    arms(c, { sleeve: 'long', cuff: soft });
  },

  jeans(c) {
    const { kid, top, trim, L } = c;
    const dm = texMat(TX.denim(L.bottom), { rough: 0.85 });
    legs(c, { kind: 'long', m: dm, cuff: mat(shade(L.bottom, 1.22), { rough: 0.85 }) });
    kid.torso = c.lathe(TEE, top);
    const hg = new THREE.CylinderGeometry(0.208, 0.2, 0.16, 28);
    tileUV(hg, 6, 1.4);
    const hips = mesh(hg, dm);
    hips.position.y = 0.36;
    c.B.add(hips);
    const belt = c.ring(0.209, 0.018, 0.426, trim);
    belt.scale.z = 1.25;
    const buckle = mesh(new THREE.BoxGeometry(0.05, 0.042, 0.012), c.gold, { cast: false });
    buckle.position.set(0, 0.426, 0.226);
    c.B.add(buckle);
    for (const a of [-2.3, -0.7, 0.7, 2.3]) {
      const lp = mesh(new THREE.BoxGeometry(0.014, 0.048, 0.01), dm, { cast: false });
      lp.position.set(Math.sin(a) * 0.222, 0.424, Math.cos(a) * 0.222);
      lp.rotation.y = a;
      c.B.add(lp);
    }
    for (const s of [1, -1]) {
      const bp = mesh(tileUV(slab(roundRectShape(0.07, 0.066, 0.012), 0.006, 0.002, 4), 11, 11), dm, { cast: false });
      bp.position.set(0.085 * s, 0.355, -0.206);
      bp.rotation.y = Math.PI - 0.4 * s;
      c.B.add(bp);
      const stitch = mesh(tube([new THREE.Vector3(0.06 * s, 0.415, 0.2), new THREE.Vector3(0.12 * s, 0.39, 0.165), new THREE.Vector3(0.17 * s, 0.345, 0.115)], 0.004, { segs: 8, radial: 4 }), mat('#e7b54a', { rough: 0.6 }), { cast: false });
      c.B.add(stitch);
    }
    arms(c, { sleeve: 'short' });
  },

  tracksuit(c) {
    const { kid, top, bottom, trim, L } = c;
    legs(c, { kind: 'long', stripe: trim });
    const body = TEE.map(([r, y]) => [r * (y < 0.76 ? 1.04 : 1), y]);
    kid.torso = c.lathe(body, top);
    const hips = mesh(new THREE.CylinderGeometry(0.208, 0.2, 0.16, 28), bottom);
    hips.position.y = 0.36;
    c.B.add(hips);
    const rib = mat(shade(L.top, 0.85), { rough: 0.8 });
    c.add(mesh(revolve([[0.21, 0.3], [0.216, 0.345]], { segs: 32, smooth: false }), rib));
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
// The thobe is a silhouette of its own, drawn with its details even without a style
DESIGN_BUILD['tee-shorts'] = plainBody;
DESIGN_BUILD['tee-pants'] = plainBody;
