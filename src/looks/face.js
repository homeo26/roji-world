import * as THREE from 'three';
import { mat, mesh } from '../util.js';
import { plain, merge, slab, heart, roundRectShape, tube, surface } from './geo.js';
import { EYE_DEFAULT, MOOD_MOUTH } from '../looks.js';

// Faces for Kid (src/kid.js): face shape, eyes, lashes, brows, cheeks, freckles, mouth, nose, glasses
// and grown-up facial hair. The defaults are the pieces kids always had, so a person in town costs the
// same as before. kid.eyes stay two groups (blinks and sleep squash them in y) and kid.mouth one mesh
// (emotes and other code scale it).

import { PROP } from './proportions.js';

function shade(hex, k) {
  return '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
}
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// The face being built: the player characters' round face narrows a little toward the chin (jaw), and
// everything drawn on the face follows it
let jawOn = false;
const jaw = (y) => (jawOn ? 1 - 0.075 * smooth(-0.06, -0.29, y) ** 2 : 1);

// Depth of the face surface at (x, y) from the head centre (the skull is a sphere scaled 1.02, 0.96, 0.98)
export function faceZ(x, y, R = 0.3) {
  return 0.98 * Math.sqrt(Math.max(0, R * R - (x / (1.02 * jaw(y))) ** 2 - (y / 0.96) ** 2));
}

// The skull and the ears. Oval and heart faces bend the sphere below the cheeks, where no feature sits;
// the player characters' round face gets soft cheeks and a gentle jaw instead of a perfect ball.
export function buildSkull(kid, F, skin, HC, R) {
  const H = kid.head;
  const hi = !!kid.hi;
  jawOn = hi && F.face === 'round';
  let g = new THREE.SphereGeometry(R, hi ? 32 : 28, hi ? 24 : 18);
  if (F.face !== 'round' || jawOn) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i);
      let y = p.getY(i);
      let z = p.getZ(i);
      const ny = y / R;
      const low = smooth(-0.25, -1, ny); // 0 above the cheeks, 1 at the chin
      const front = Math.max(0, z / R);
      if (F.face === 'round') {
        // The same curve as jaw() (y here is before the skull's 0.96 scale)
        x *= jaw(y * 0.96);
      } else if (F.face === 'oval') {
        x *= 0.985 - 0.06 * low * low;
        y -= 0.034 * low * low * (0.5 + 0.5 * front);
        z *= 1 - 0.02 * low;
      } else {
        const temple = smooth(-0.3, 0.2, ny) * (1 - smooth(0.4, 0.95, ny));
        x *= 1 + 0.035 * temple - 0.17 * low * low;
        y -= 0.022 * low * low * front * front;
        z *= 1 - 0.04 * low * low * (1 - front);
      }
      p.setXYZ(i, x, y, z);
    }
    g = plain(g, { weld: true });
  }
  const skull = mesh(g, skin);
  skull.position.copy(HC);
  skull.scale.set(1.02, 0.96, 0.98);
  H.add(skull);
  // Ears: a thin shell that stands out from the head a little, with the hollow drawn darker
  const inner = mat(shade(kid.look.skin || '#f8dccb', 0.84), { rough: 0.7 });
  for (const s of [1, -1]) {
    // (small and low, level with the eyes, so a short haircut does not leave them standing out bare)
    const ek = PROP.ear;
    const ear = mesh(new THREE.SphereGeometry(0.058 * ek, hi ? 12 : 8, hi ? 10 : 6), skin);
    ear.position.set(HC.x + (0.296 - 0.012 * (1 - ek)) * s, HC.y - 0.035 - PROP.faceDrop * 0.6, HC.z - 0.005);
    ear.scale.set(0.46, 1, 0.74);
    ear.rotation.y = 0.4 * s;
    H.add(ear);
    if (hi) {
      const hollow = mesh(new THREE.SphereGeometry(0.034 * ek, 8, 6), inner, { cast: false });
      hollow.position.set(HC.x + (0.314 - 0.026 * (1 - ek)) * s, HC.y - 0.037 - PROP.faceDrop * 0.6, HC.z + 0.006);
      hollow.scale.set(0.3, 1, 0.62);
      hollow.rotation.y = 0.4 * s;
      H.add(hollow);
    }
  }
}

// ------------------------------------------------------------------ drawing on the face
// Eyes, brows and mouths are thin shapes laid on the curve of the skull, so nothing stands out from the
// face seen from the side. Each is its own plain mesh (Kid.batch merges them per eye); layers sit a
// little over a millimetre apart.
function faceGeo(pos, idx, ox, oy, oz) {
  const n = pos.length / 3;
  const nor = new Float32Array(pos.length);
  for (let i = 0; i < n; i++) {
    // The skull's own normal: out from the head centre
    const x = pos[i * 3] + ox;
    const y = pos[i * 3 + 1] + oy;
    const z = pos[i * 3 + 2] + oz;
    const l = Math.hypot(x, y, z) || 1;
    nor[i * 3] = x / l;
    nor[i * 3 + 1] = y / l;
    nor[i * 3 + 2] = z / l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  g.setIndex(idx);
  return g;
}
// A filled shape: rings of points from the centre (mx, my) out to outline(a) -> [x, y] (a round the shape).
// o: the origin of the mesh, from the head centre ({ x, y, z }); tf turns the shape's (x, y) (a tilt).
function facePatch(o, outline, lift, { mx = 0, my = 0, segs = 14, rings = 2, tf = null } = {}) {
  const pos = [];
  const idx = [];
  const put = (x, y) => {
    if (tf) [x, y] = tf(x, y);
    pos.push(x, y, faceZ(o.x + x, o.y + y) + lift - o.z);
  };
  put(mx, my);
  for (let k = 1; k <= rings; k++) {
    for (let j = 0; j < segs; j++) {
      const [x, y] = outline((j / segs) * Math.PI * 2);
      put(mx + (x - mx) * (k / rings), my + (y - my) * (k / rings));
    }
  }
  for (let j = 0; j < segs; j++) {
    const j1 = (j + 1) % segs;
    idx.push(0, 1 + j, 1 + j1);
    for (let k = 1; k < rings; k++) {
      const a = 1 + (k - 1) * segs;
      const b = a + segs;
      idx.push(a + j, b + j, b + j1, a + j, b + j1, a + j1);
    }
  }
  return faceGeo(pos, idx, o.x, o.y, o.z);
}
// A band between two edges: rows [xTop, yTop, xBot, yBot] from one end to the other
function faceRibbon(o, rows, lift, tf = null) {
  const pos = [];
  const idx = [];
  // The band must face out of the head whichever way it runs
  const flip = rows[rows.length - 1][0] < rows[0][0];
  for (const [x0, y0, x1, y1] of rows) {
    for (let [x, y] of [[x0, y0], [x1, y1]]) {
      if (tf) [x, y] = tf(x, y);
      pos.push(x, y, faceZ(o.x + x, o.y + y) + lift - o.z);
    }
  }
  for (let i = 0; i < rows.length - 1; i++) {
    const a = i * 2;
    if (flip) idx.push(a, a + 3, a + 1, a, a + 2, a + 3);
    else idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
  }
  return faceGeo(pos, idx, o.x, o.y, o.z);
}
// A stroke along curve(t) -> [x, y] for t from -1 to 1, half(t) wide each side
function faceStroke(o, curve, half, lift, n = 10, tf = null) {
  const rows = [];
  for (let i = 0; i <= n; i++) {
    const t = -1 + (2 * i) / n;
    const [x, y] = curve(t);
    const [xa, ya] = curve(Math.max(-1, t - 0.02));
    const [xb, yb] = curve(Math.min(1, t + 0.02));
    const l = Math.hypot(xb - xa, yb - ya) || 1;
    // Across the stroke, always toward the top of the face, so both rows keep their side
    let nx = -(yb - ya) / l;
    let ny = (xb - xa) / l;
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    const h = half(t);
    rows.push([x + nx * h, y + ny * h, x - nx * h, y - ny * h]);
  }
  return faceRibbon(o, rows, lift, tf);
}

// Each eye shape's outline: half width a, half height above (bt) and below (bb) the middle, how pointed
// the corners are (p: 0.5 an ellipse, 1 a lens), a tilt, and how big the iris is
const EYES = {
  classic: { a: 0.049, bt: 0.062, bb: 0.062, p: 0.5, iris: 0.82 },
  sparkle: { a: 0.054, bt: 0.069, bb: 0.069, p: 0.5, iris: 0.86 },
  almond: { a: 0.06, bt: 0.043, bb: 0.04, p: 0.72, tilt: 0.2, iris: 0.92 },
  sleepy: { a: 0.052, bt: 0.022, bb: 0.052, p: 0.5, iris: 0.86 },
  dot: { a: 0.029, bt: 0.032, bb: 0.032, p: 0.5, iris: 0.7 },
};
// Eyelids per mood: the lid's edge crosses the eye's middle at c (share of the eye's half height) and
// slopes by k (half heights per half width, + rising toward the outside); rim: a dark line along the edge
const LIDS = { sad: { c: 0.32, k: -0.5, rim: true }, angry: { c: 0.2, k: 0.62, rim: true }, calm: { c: 0.42, k: 0, rim: true }, shy: { c: 0.55, k: -0.15, rim: false } };
// Eyebrows per mood: extra tilt (+ lowers the inner end) and height
const BROWS = { happy: [-0.1, 0.008], sad: [-0.45, 0.006], angry: [0.55, -0.012], surprised: [-0.12, 0.024], shy: [-0.25, 0.004], calm: [0, -0.003] };
// Eyebrow styles: half length, thickness at the inner end and at the tail, arch, tilt, height
const BROW_STYLE = { soft: [0.03, 0.0062, 0.003, 0.006, 0.14, 0], arched: [0.035, 0.0058, 0.0022, 0.015, 0.1, 0.002], straight: [0.034, 0.006, 0.0036, 0.0015, 0.03, -0.004], thick: [0.034, 0.0098, 0.0045, 0.006, 0.1, 0.002] };

const WHITE_EYE = '#fbf7f2';
const PUPIL = '#120b08';
const LASH = '#2a1911';
// The smile: a round arc (half width, depth, where its ends sit, and how far round the circle it runs)
const SMILE = { w: 0.037, depth: 0.023, top: 0.012, th: 1.2 };
const L0 = 0.0022; // the lowest layer's height over the skin
const LS = 0.0012; // between layers

// One eye, open: a dark glossy bead with a crescent of the eye colour low in it, two highlights and the
// upper lash line, then the eyelid a mood needs. o: the eye's centre from the head centre. Returns nothing; adds to g.
function openEye(g, o, side, E, S, F, look, mood, mats) {
  const a = E.a * S * PROP.eyeNarrow;
  const bt = E.bt * S;
  // A slightly flatter lower edge, as the cheek lifts it in a smile: a warm look instead of a stare
  const bb = E.bb * S * (1 - PROP.eyeSmile);
  const tilt = (E.tilt || 0) * side;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  const tf = tilt ? (x, y) => [x * ct - y * st, x * st + y * ct] : null;
  const edgeY = (x, b) => b * Math.pow(Math.max(0, 1 - (x / a) ** 2), E.p);
  const outline = (k = 1) => (th) => {
    const sn = Math.sin(th);
    return [a * k * Math.cos(th), (sn >= 0 ? bt : bb) * k * Math.sign(sn) * Math.pow(Math.abs(sn), 2 * E.p)];
  };
  // The light build draws each eye in three pieces (the dark bead with the lash line, the colour and the
  // highlight), so a person who is not batched costs few draw calls
  const lite = !F.hi;
  const groups = new Map();
  const add = (geo, m) => {
    if (!lite) return void g.add(mesh(geo, m, { cast: false }));
    if (!groups.has(m)) groups.set(m, []);
    groups.get(m).push({ geometry: geo });
  };
  const dot = E === EYES.dot;
  const segs = F.hi ? 18 : 10;
  const ell = (rx, ry, cx = 0, cy = 0) => (th) => [cx + rx * Math.cos(th), cy + ry * Math.sin(th)];
  // Keep a layer inside the outline (a heavy lid cuts its top off)
  const clip = (f) => (th) => {
    const [x, y] = f(th);
    const xx = Math.max(-a * 0.97, Math.min(a * 0.97, x));
    return [xx, Math.max(-edgeY(xx, bb) * 0.97, Math.min(edgeY(xx, bt) * 0.97, y))];
  };
  // The whole eye is one glossy bead in a deep shade of its own colour (no white, no outline and no
  // separate pupil): a warm chocolate for brown eyes. A black bead with a ring of iris round a black
  // pupil read as a stare.
  const dark = mats.deep;
  // Lines over the eye (lashes, a lid's edge): the light build draws them with the bead, in one piece
  const line = lite ? mats.deep : mats.dark;
  add(facePatch(o, outline(), L0, { segs, rings: 2, tf }), dark);
  if (dot) {
    if (mats.colored) add(facePatch(o, ell(a * 0.62, bt * 0.62, 0, -bt * 0.06), L0 + LS, { segs: 10, rings: 1, tf }), mats.iris);
  } else {
    // The colour lightens toward the bottom of the eye, where light pools in a real one: a crescent of
    // the chosen colour along the lower edge, and for the two players a softer band above it. The light
    // colour fills the eye inside a hair of rim, and the deep colour is laid back over all but the
    // bottom; that cover is wider than the eye, so no ring of colour runs up the sides.
    const t = PROP.eyeColor * bb; // how tall the crescent is at its middle
    if (t > 0) {
      const low = -bb * 0.965;
      const ry = (bt + bb) * 0.75;
      // Everything above h (measured at the middle of the eye) in material m
      const cover = (h, m, layer) => {
        const cy = low + h + ry;
        add(facePatch(o, clip(ell(a * 1.25, ry, 0, cy)), L0 + LS * layer, { my: Math.min(cy, bt * 0.4), segs: lite ? segs : segs * 2, rings: 1, tf }), m);
      };
      add(facePatch(o, outline(0.965), L0 + LS, { segs, rings: 1, tf }), mats.iris);
      // A paler pool of light at the very bottom (the players only, and only when asked for)
      if (!lite && PROP.eyeGlow > 0) add(facePatch(o, clip(ell(a * 0.5, t * 0.55, 0, low + t * 0.5)), L0 + LS * 1.5, { my: low + t * 0.5, segs: 12, rings: 1, tf }), mats.glow);
      if (!lite && PROP.eyeBand > 0) cover(t, mats.mid, 2);
      cover(lite || !(PROP.eyeBand > 0) ? t : t * (1 + PROP.eyeBand), dark, 3);
    }
  }
  // Highlights, on the same side in both eyes (one light): a big one high in the eye and a small one
  // low on the other side
  const big = E === EYES.sparkle ? 1.18 : 1;
  const hr = (dot ? 0.3 : PROP.eyeShine) * a * big;
  const hx = -a * 0.3;
  const hy = dot ? bt * 0.3 : Math.min(bt * 0.44, bt - hr * 0.95);
  add(facePatch(o, clip(ell(hr, hr * 1.12, hx, hy)), L0 + LS * 4, { mx: hx, my: hy, segs: lite ? 6 : 10, rings: 1, tf }), lite ? mats.white : mats.shine);
  if (!dot && F.hi) {
    const h2 = hr * PROP.eyeShine2;
    if (h2 > 0) add(facePatch(o, clip(ell(h2, h2, a * 0.36, -bb * 0.32)), L0 + LS * 4, { mx: a * 0.36, my: -bb * 0.32, segs: 6, rings: 1, tf }), mats.shine);
    // Sparkle eyes get a third glint
    if (E === EYES.sparkle && h2 > 0) add(facePatch(o, clip(ell(h2 * 0.55, h2 * 0.55, a * 0.5, bt * 0.12)), L0 + LS * 4, { mx: a * 0.5, my: bt * 0.12, segs: 6, rings: 1, tf }), mats.shine);
  }
  // The upper lash line from the inner corner to the outer one, thicker with lashes, with a wing past the
  // outer corner
  const lid = LIDS[mood];
  const lash = (F.lashes ? 0.0052 : 0.003) * PROP.lash;
  if (!dot || F.lashes) {
    const top = (t) => {
      const x = a * 1.02 * t * side;
      return [x, edgeY(x / 1.02, bt) * 1.02 + lash * 0.3];
    };
    if (!lid) add(faceStroke(o, top, (t) => lash * (0.55 + 0.45 * (0.5 + 0.5 * t)) * (1 - 0.6 * Math.max(0, Math.abs(t) - 0.85) / 0.15), L0 + LS * 5, F.hi ? 12 : 8, tf), line);
    if (F.lashes && (E !== EYES.classic || look.lashes === true)) {
      for (let k = 0; k < 2; k++) {
        const x0 = a * (0.93 - k * 0.2) * side;
        const y0 = edgeY(x0, bt) + lash * 0.3;
        const dx = (0.014 + k * 0.004) * side;
        const dy = 0.008 + k * 0.008;
        add(faceStroke(o, (t) => [x0 + dx * (t + 1) * 0.5, y0 + dy * (t + 1) * 0.5 - 0.003 * (1 - t * t)], (t) => 0.0026 * (1 - 0.45 * (t + 1)), L0 + LS * 5, 3, tf), line);
      }
    }
  }
  // A mood's eyelid over the top of the eye, in the skin colour, with a dark edge
  if (lid && !dot) {
    const edge = (x) => bt * (lid.c + lid.k * side * (x / a));
    const rows = [];
    const rim = [];
    const n = 12;
    for (let i = 0; i <= n; i++) {
      const x = a * 1.04 * (-1 + (2 * i) / n) * side;
      const xi = Math.max(-a * 0.999, Math.min(a * 0.999, x));
      const up = edgeY(xi, bt) * 1.06 + 0.002;
      const e = Math.max(-edgeY(xi, bb), Math.min(up, edge(x)));
      rows.push([x, up, x, e]);
      rim.push([x, e]);
    }
    add(faceRibbon(o, rows, L0 + LS * 5.5, tf), mats.skin);
    const at = (t) => {
      const f = ((t + 1) / 2) * n;
      const i = Math.min(n - 1, Math.floor(f));
      const k = f - i;
      return [rim[i][0] + (rim[i + 1][0] - rim[i][0]) * k, rim[i][1] + (rim[i + 1][1] - rim[i][1]) * k];
    };
    add(faceStroke(o, at, () => (lid.rim ? Math.max(lash, 0.0036) : 0.0022), L0 + LS * 6.5, n, tf), line);
  }
  for (const [m, list] of groups) {
    g.add(mesh(list.length > 1 ? merge(list) : list[0].geometry, m, { cast: false }));
    if (list.length > 1) for (const it of list) it.geometry.dispose();
  }
}

// A closed eye as one curved stroke: up > 0 a smiling arc, up < 0 a resting, shut eye
function arcEye(o, side, a, b, up, thick, n = 10) {
  return faceStroke(o, (t) => [a * t * side, up > 0 ? b * (up * (1 - t * t) - 0.12) : b * (up * (1 - t * t) - 0.1)], (t) => thick * (1 - 0.5 * t * t), L0 + LS * 5, n);
}

let vcMouth = null;

export function buildFeatures(kid, L, F, HC, R) {
  const H = kid.head;
  const girl = F.girl;
  const hi = !!kid.hi;
  // Lash lines and closed eyes: a warm dark brown, not black
  const eyeMat = mat(LASH, { rough: 0.35 });
  const colored = F.eyeColor !== EYE_DEFAULT;
  // The default eye colour is nearly black: its iris is drawn as a deep brown, so the pupil still reads
  const irisHex = colored ? F.eyeColor : '#5a3524';
  const lightHex = '#' + new THREE.Color(irisHex).lerp(new THREE.Color(PUPIL), PROP.eyeColorDim).getHexString();
  const deepHex = '#' + new THREE.Color(irisHex).lerp(new THREE.Color(PUPIL), PROP.eyeDeep).getHexString();
  const mats = {
    colored,
    white: mat(WHITE_EYE, { rough: 0.35 }),
    // The colour inside the dark bead is that colour deepened toward the bead, so it glows softly instead
    // of reading as a second shape
    iris: mat(lightHex, { rough: 0.3 }),
    // The eye's body: its colour deepened most of the way to black, so brown eyes are a warm chocolate
    deep: mat(deepHex, { rough: 0.3 }),
    // The band between the two
    mid: mat('#' + new THREE.Color(lightHex).lerp(new THREE.Color(deepHex), 0.52).getHexString(), { rough: 0.3 }),
    glow: mat('#' + new THREE.Color(irisHex).lerp(new THREE.Color('#ffd9a8'), 0.4).getHexString(), { rough: 0.3 }),
    pupil: mat(PUPIL, { rough: 0.3 }),
    shine: mat('#ffffff', { rough: 0.15 }),
    dark: eyeMat,
    skin: mat(L.skin || '#f8dccb', { rough: 0.6 }),
  };
  const shape = EYES[F.eyes] || F.eyes === 'happy' ? F.eyes : 'classic';
  const mood = F.mood || 'smile';
  // Eye size (wider still when surprised), drawn into each eye
  const S = ({ small: 0.8, normal: 1, big: 1.2 }[F.eyeSize] || 1) * (mood === 'surprised' ? 1.1 : 1) * PROP.eye;
  // The eyes sit low and wide on the face; the nose, the mouth, the cheeks and the freckles move down with them
  const drop = PROP.faceDrop;
  const FE = { hi, lashes: F.lashes };
  kid.eyes = [];
  // What a blink, a sleep or a kiss shows instead of each open eye, and the smiling arcs of a happy
  // moment (Kid.update swaps them in; see Kid.setEyes)
  kid.eyeShut = [];
  kid.eyeJoy = [];
  for (const side of [1, -1]) {
    const o = { x: PROP.eyeX * side, y: PROP.eyeY, z: 0 };
    const eye = new THREE.Group();
    eye.position.set(HC.x + o.x, HC.y + o.y, HC.z);
    const g = new THREE.Group();
    eye.add(g);
    // Happy closes both eyes into smiling arcs; a wink closes the kid's left eye
    const eyeShape = mood === 'happy' || (mood === 'wink' && side === 1) ? 'happy' : shape;
    const E = EYES[eyeShape] || EYES.classic;
    const lashW = F.lashes ? 0.0066 : 0.0052;
    if (eyeShape === 'happy') {
      g.add(mesh(arcEye(o, side, E.a * S * 1.05, E.bt * S, 0.5, lashW + 0.001, hi ? 12 : 8), eyeMat, { cast: false }));
      kid.eyeShut.push(null);
      kid.eyeJoy.push(null);
    } else {
      openEye(g, o, side, E, S, FE, L, mood, mats);
      for (const [list, up] of [[kid.eyeShut, -0.42], [kid.eyeJoy, 0.5]]) {
        const m = mesh(arcEye(o, side, E.a * S * 1.05, Math.max(E.bt, 0.04) * S, up, lashW, hi ? 10 : 6), eyeMat, { cast: false });
        m.visible = false;
        m.userData.eyeState = true;
        // How flat the eye was when this stroke was last drawn (see Kid.setEyes)
        m.userData.drawn = 1;
        m.onBeforeRender = () => (m.userData.drawn = eye.scale.y);
        eye.add(m);
        list.push(m);
      }
    }
    H.add(eye);
    kid.eyes.push(eye);
    // Eyebrows in the hair colour: a tapered stroke with an arch
    // (sad, angry and surprised faces need eyebrows to read, so they get soft ones)
    const browStyle = F.brows === 'none' && (mood === 'sad' || mood === 'angry' || mood === 'surprised') ? 'soft' : F.brows;
    if (browStyle !== 'none') {
      const bm = mat(L.hair || '#2a1a13', { rough: 0.6 });
      const [mt, my] = BROWS[mood] || [0, 0];
      const [len, t0, t1, arch, tilt, dy] = BROW_STYLE[browStyle] || BROW_STYLE.soft;
      // A brow rides just over the top of its eye, whatever the eye's size and height
      const bo = { x: PROP.eyeX * side, y: PROP.eyeY + Math.max(E.bt, 0.05) * S + PROP.browGap + my + dy, z: 0 };
      bo.z = faceZ(bo.x, bo.y);
      const slope = tilt + mt + PROP.browKind;
      const curve = (t) => [len * t * side, arch * (1 - t * t) + slope * len * t];
      const brow = mesh(faceStroke(bo, curve, (t) => PROP.browBold * (t0 + (t1 - t0) * (t + 1) * 0.5) * (1 - 0.5 * Math.max(0, Math.abs(t) - 0.8) / 0.2), 0.0025, hi ? 8 : 5), bm, { cast: false });
      brow.position.set(HC.x + bo.x, HC.y + bo.y, HC.z + bo.z);
      H.add(brow);
    }
    // Blush
    const blush = mood === 'shy' ? 'shy' : F.blush === 'off' && mood === 'happy' ? 'soft' : F.blush;
    if (blush !== 'off') {
      const cheek = new THREE.Mesh(
        new THREE.CircleGeometry(0.045 * PROP.cheek, 18),
        new THREE.MeshBasicMaterial({ color: '#ff8fa0', transparent: true, opacity: { soft: 0.35, rosy: 0.55, shy: 0.75 }[blush], depthWrite: false }),
      );
      const cx = 0.175 + drop * 0.45;
      const cy = -0.095 - drop * 1.25;
      const cp = new THREE.Vector3(cx * side, cy, 0).add(HC);
      cp.z = HC.z + Math.sqrt(R * R - cx * cx - cy * cy) + 0.004;
      cheek.position.copy(cp);
      cheek.lookAt(cp.clone().sub(HC).multiplyScalar(3).add(HC));
      H.add(cheek);
    }
  }

  // Freckles: tiny dots over the nose and the tops of the cheeks, one see-through mesh like the cheeks
  if (F.freckles !== 'off') {
    const spots = [[0.15, -0.065], [0.122, -0.08], [0.168, -0.09], [0.135, -0.1]];
    if (F.freckles === 'lots') spots.push([0.185, -0.07], [0.105, -0.064], [0.152, -0.115], [0.04, -0.05], [0.2, -0.1]);
    const dot = new THREE.CircleGeometry(0.0072, 8);
    const list = [];
    for (const [x0, y0] of spots) {
      const y = y0 - drop;
      for (const s of [1, -1]) {
        const x = x0 * s;
        const p = new THREE.Vector3(HC.x + x, HC.y + y, HC.z + faceZ(x, y) + 0.004);
        const o = new THREE.Object3D();
        o.position.copy(p);
        o.lookAt(p.clone().sub(HC).multiplyScalar(3).add(HC));
        o.scale.setScalar(0.8 + ((x0 * 97) % 0.4));
        o.updateMatrix();
        list.push({ geometry: dot, matrix: o.matrix.clone() });
      }
    }
    const fr = new THREE.Mesh(merge(list), new THREE.MeshBasicMaterial({ color: shade(L.skin || '#f8dccb', 0.55), transparent: true, opacity: 0.6, depthWrite: false }));
    dot.dispose();
    H.add(fr);
  }

  // Mouth (one mesh, so emotes can scale it)
  kid.mouth = makeMouth({ ...F, mouth: MOOD_MOUTH[mood] || F.mouth }, HC);
  H.add(kid.mouth);

  // Nose
  const nm = mat(shade(L.skin, 0.95), { rough: 0.6 });
  let nose;
  // (the nose keeps its depth in the skin as it moves down the curve of the face)
  const ny = (y) => HC.y + y - drop * 0.8;
  const nz = (y, z) => HC.z + z + faceZ(0, y - drop * 0.8) - faceZ(0, y);
  if (F.nose === 'round') {
    nose = mesh(new THREE.SphereGeometry(0.025, 12, 8), nm, { cast: false });
    nose.scale.set(1.25, 0.85, 0.75);
    nose.position.set(HC.x, ny(-0.062), nz(-0.062, 0.29));
  } else if (F.nose === 'tiny') {
    nose = mesh(new THREE.SphereGeometry(0.011, 8, 6), nm, { cast: false });
    nose.position.set(HC.x, ny(-0.056), nz(-0.056, 0.293));
  } else if (F.nose === 'pointy') {
    nose = mesh(new THREE.ConeGeometry(0.016, 0.036, 10), nm, { cast: false });
    nose.rotation.x = Math.PI / 2 + 0.45;
    nose.position.set(HC.x, ny(-0.054), nz(-0.054, 0.296));
  } else {
    nose = mesh(new THREE.SphereGeometry(0.018, 8, 6), nm, { cast: false });
    nose.position.set(HC.x, ny(-0.055), nz(-0.055, 0.298));
  }
  H.add(nose);

  // Grown-ups: a moustache and a beard (look.mustache / look.beard: true or a colour)
  const facial = L.beard || L.mustache;
  if (facial) {
    const fm = mat(typeof facial === 'string' ? facial : L.hair, { rough: 0.8 });
    const tache = mesh(new THREE.CapsuleGeometry(0.026, 0.1, 4, 8), fm, { cast: false });
    tache.rotation.z = Math.PI / 2;
    tache.position.set(HC.x, HC.y - 0.078 - drop, HC.z + 0.288 + faceZ(0, -0.078 - drop) - faceZ(0, -0.078));
    tache.scale.set(1, 1, 0.7);
    H.add(tache);
    for (const s of [1, -1]) {
      const end = mesh(new THREE.SphereGeometry(0.024, 8, 6), fm, { cast: false });
      end.position.set(HC.x + 0.068 * s, HC.y - 0.094 - drop, HC.z + 0.272 + faceZ(0.068, -0.094 - drop) - faceZ(0.068, -0.094));
      H.add(end);
    }
    if (L.beard) {
      const beard = mesh(new THREE.SphereGeometry(R * 1.01, 24, 12, Math.PI * 0.12, Math.PI * 0.76, Math.PI * 0.6, Math.PI * 0.3), fm, { cast: false });
      beard.position.copy(HC);
      beard.material.side = THREE.DoubleSide;
      H.add(beard);
      kid.mouth.position.z += 0.012;
    }
  }

  if (F.glasses !== 'none') H.add(makeGlasses(F, HC));
}

const EYE = EYE_DEFAULT;

// Mouths drawn as one curved stroke: [half width, curve(t) for t from -1 to 1, thickness, height]
const BANDS = {
  line: [0.024, (t) => 0.004 * t * t, 0.0085, 0], // calm: nearly straight, the corners just up
  frown: [0.03, (t) => 0.013 * (1 - t * t), 0.0095, -0.014], // sad
  grumpy: [0.027, (t) => 0.007 * (1 - t * t) - 0.003 * t * t, 0.0115, -0.008], // angry: flat and tight
  shy: [0.017, (t) => -0.006 * (1 - t * t), 0.0085, 0.002], // a small, shy smile
};
function band(a, curve, w, dy) {
  const s = new THREE.Shape();
  const n = 14;
  const half = (t) => (w / 2) * (0.55 + 0.45 * Math.sqrt(Math.max(0, 1 - t * t)));
  for (let i = 0; i <= n; i++) {
    const t = -1 + (2 * i) / n;
    if (i) s.lineTo(a * t, dy + curve(t) + half(t));
    else s.moveTo(a * t, dy + curve(t) + half(t));
  }
  for (let i = n; i >= 0; i--) {
    const t = -1 + (2 * i) / n;
    s.lineTo(a * t, dy + curve(t) - half(t));
  }
  return s;
}

// The mouth styles. A flat shape is laid onto the curve of the face.
function makeMouth(F, HC) {
  const lips = F.lips;
  const cy = -0.105 - PROP.faceDrop;
  if (F.mouth === 'smile' || F.mouth === 'smirk' || F.mouth === 'cat') {
    // One stroke lying on the face: a smile, a smirk up to one side, or a kitty mouth of two little bows
    const o = { x: F.mouth === 'smirk' ? 0.004 : 0, y: cy + 0.004, z: 0 };
    o.z = faceZ(o.x, o.y) + 0.003;
    const curve =
      F.mouth === 'cat'
        ? (t) => [0.034 * t, 0.006 - 0.012 * (1 - (2 * Math.abs(t) - 1) ** 2)]
        : F.mouth === 'smirk'
          ? (t) => [0.03 * t, -0.006 * (1 - t * t) + 0.0075 * (t + 1) * (t + 1) - 0.006]
          : (t) => [(SMILE.w * Math.sin(SMILE.th * t)) / Math.sin(SMILE.th), SMILE.top - (SMILE.depth * (Math.cos(SMILE.th * t) - Math.cos(SMILE.th))) / (1 - Math.cos(SMILE.th))];
    const m = mesh(faceStroke(o, curve, (t) => 0.006 * PROP.mouthBold * (1 - (F.mouth === 'smile' ? 0.28 : 0.45) * t * t), 0.003, F.mouth === 'cat' ? 16 : 12), mat(lips, { rough: 0.5 }), { cast: false });
    m.position.set(HC.x + o.x, HC.y + o.y, HC.z + o.z);
    return m;
  }
  // Shapes: a big open grin (mouth, tongue and teeth in one mesh, coloured per vertex) or a little o
  const z0 = faceZ(0, cy) + 0.003;
  const layer = (shape, color, lift) => {
    const g = new THREE.ShapeGeometry(shape, 14);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, faceZ(p.getX(i), cy + p.getY(i)) + 0.003 - z0 + lift);
    g.computeVertexNormals();
    const c = new THREE.Color(color);
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  const parts = [];
  if (F.mouth === 'grin') {
    const s = new THREE.Shape();
    s.moveTo(-0.042, 0.006);
    s.quadraticCurveTo(0, 0.014, 0.042, 0.006);
    s.bezierCurveTo(0.04, -0.034, -0.04, -0.034, -0.042, 0.006);
    parts.push(layer(s, shade(lips, 0.62), 0));
    const t = new THREE.Shape();
    t.absellipse(0, -0.016, 0.02, 0.009, 0, Math.PI * 2, false);
    parts.push(layer(t, '#ff8f9a', 0.0008));
    const teeth = new THREE.Shape();
    teeth.moveTo(-0.03, 0.006);
    teeth.quadraticCurveTo(0, 0.012, 0.03, 0.006);
    teeth.lineTo(0.026, -0.002);
    teeth.quadraticCurveTo(0, 0.002, -0.026, -0.002);
    teeth.lineTo(-0.03, 0.006);
    parts.push(layer(teeth, '#ffffff', 0.0008));
  } else if (BANDS[F.mouth]) {
    parts.push(layer(band(...BANDS[F.mouth]), lips, 0));
  } else {
    // A little o, or a bigger one when surprised
    const k = F.mouth === 'o' ? 1.35 : 1;
    const ky = F.mouth === 'o' ? 1.15 : 1;
    const o = new THREE.Shape();
    o.absellipse(0, -0.004 * k, 0.016 * k, 0.014 * k * ky, 0, Math.PI * 2, false);
    parts.push(layer(o, shade(lips, 0.7), 0));
    const inner = new THREE.Shape();
    inner.absellipse(0, -0.006 * k, 0.009 * k, 0.007 * k * ky, 0, Math.PI * 2, false);
    parts.push(layer(inner, shade(lips, 0.4), 0.0008));
  }
  const g = merge(parts.map((geometry) => ({ geometry })));
  // merge() keeps position, normal and uv; put the colours back
  let off = 0;
  const col = new Float32Array(g.attributes.position.count * 3);
  for (const p of parts) {
    const n = p.attributes.position.count;
    // ShapeGeometry is indexed; merge() made it non-indexed, so read the colours through the index
    const src = p.attributes.color;
    const idx = p.index;
    const count = idx ? idx.count : n;
    for (let i = 0; i < count; i++) {
      const v = idx ? idx.getX(i) : i;
      col.set([src.getX(v), src.getY(v), src.getZ(v)], (off + i) * 3);
    }
    off += count;
    p.dispose();
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  vcMouth ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
  const m = new THREE.Mesh(g, vcMouth);
  m.position.set(HC.x, HC.y + cy, HC.z + z0);
  return m;
}

// Glasses: two rims (a ring shape with a hole), a bridge and arms back to the ears. Heart ones are
// sunglasses with tinted lenses.
function rimShape(kind, side) {
  const s = new THREE.Shape();
  const pts = [];
  if (kind === 'round') {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push([Math.cos(a) * 0.062, Math.sin(a) * 0.058]);
    }
  } else if (kind === 'square') {
    const r = roundRectShape(0.13, 0.102, 0.024).getPoints(6);
    for (const p of r) pts.push([p.x, p.y]);
  } else if (kind === 'cateye') {
    const c = new THREE.Shape();
    c.moveTo(-0.058, 0.012);
    c.bezierCurveTo(-0.05, 0.05, 0.03, 0.05, 0.074, 0.058);
    c.bezierCurveTo(0.07, 0.01, 0.06, -0.045, 0.0, -0.046);
    c.bezierCurveTo(-0.05, -0.046, -0.064, -0.02, -0.058, 0.012);
    for (const p of c.getPoints(10)) pts.push([p.x * side, p.y]);
  } else {
    for (const p of heart(0.118).getPoints(40)) pts.push([p.x, p.y]);
  }
  // Keep the winding the same for both sides
  if (side < 0 && kind === 'cateye') pts.reverse();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const hole = new THREE.Path();
  const k = 0.8;
  [...pts].reverse().forEach(([x, y], i) => {
    const hx = cx + (x - cx) * k;
    const hy = cy + (y - cy) * k;
    if (i) hole.lineTo(hx, hy);
    else hole.moveTo(hx, hy);
  });
  return { outer: s, hole, pts, cx, cy, k };
}

function makeGlasses(F, HC) {
  const g = new THREE.Group();
  // Over the eyes wherever they sit, and wide enough for the bigger ones
  g.position.set(HC.x, HC.y + PROP.eyeY + 0.03, HC.z);
  g.scale.setScalar(Math.min(1.18, 0.92 + 0.28 * PROP.eye));
  const frame = mat(F.glassesColor, { rough: 0.35 });
  const sun = F.glasses === 'heart';
  const lens = sun ? mat('#7a2c4a', { rough: 0.12 }) : null;
  for (const side of [1, -1]) {
    const { outer, hole, pts, cx, cy, k } = rimShape(F.glasses, side);
    outer.holes.push(hole);
    const rim = mesh(slab(outer, 0.01, 0.003, 8), frame, { cast: false });
    rim.position.set((PROP.eyeX / g.scale.x) * side, 0, 0.302);
    rim.rotation.y = 0.16 * side;
    g.add(rim);
    if (lens) {
      const ls = new THREE.Shape();
      pts.forEach(([x, y], i) => {
        const hx = cx + (x - cx) * (k + 0.03);
        const hy = cy + (y - cy) * (k + 0.03);
        if (i) ls.lineTo(hx, hy);
        else ls.moveTo(hx, hy);
      });
      const l = mesh(new THREE.ShapeGeometry(ls), lens, { cast: false });
      l.position.set((PROP.eyeX / g.scale.x) * side, 0, 0.3);
      l.rotation.y = 0.16 * side;
      g.add(l);
    }
    const arm = mesh(tube([new THREE.Vector3(0.17 * side, 0.006, 0.288), new THREE.Vector3(0.27 * side, 0.004, 0.17), new THREE.Vector3(0.308 * side, -0.004, 0.02)], 0.007, { segs: 10, radial: 5 }), frame, { cast: false });
    g.add(arm);
  }
  const bridge = mesh(tube([new THREE.Vector3(-0.05, 0.01, 0.304), new THREE.Vector3(0, 0.02, 0.314), new THREE.Vector3(0.05, 0.01, 0.304)], 0.0075, { segs: 8, radial: 5 }), frame, { cast: false });
  g.add(bridge);
  g.userData.glasses = true;
  return g;
}
