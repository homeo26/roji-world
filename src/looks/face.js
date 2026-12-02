import * as THREE from 'three';
import { mat, mesh } from '../util.js';
import { plain, merge, slab, heart, roundRectShape, tube, surface } from './geo.js';
import { EYE_DEFAULT, MOOD_MOUTH } from '../looks.js';

// Faces for Kid (src/kid.js): face shape, eyes, lashes, brows, cheeks, freckles, mouth, nose, glasses
// and grown-up facial hair. The defaults are the pieces kids always had, so a person in town costs the
// same as before. kid.eyes stay two groups (blinks and sleep squash them in y) and kid.mouth one mesh
// (emotes and other code scale it).

function shade(hex, k) {
  return '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
}
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Depth of the face surface at (x, y) from the head centre (the skull is a sphere scaled 1.02, 0.96, 0.98)
export function faceZ(x, y, R = 0.3) {
  return 0.98 * Math.sqrt(Math.max(0, R * R - (x / 1.02) ** 2 - (y / 0.96) ** 2));
}

// The skull and the ears. Oval and heart faces bend the sphere below the cheeks, where no feature sits.
export function buildSkull(kid, F, skin, HC, R) {
  const H = kid.head;
  let g = new THREE.SphereGeometry(R, 32, 24);
  if (F.face !== 'round') {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i);
      let y = p.getY(i);
      let z = p.getZ(i);
      const ny = y / R;
      const low = smooth(-0.25, -1, ny); // 0 above the cheeks, 1 at the chin
      const front = Math.max(0, z / R);
      if (F.face === 'oval') {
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
  for (const s of [1, -1]) {
    const ear = mesh(new THREE.SphereGeometry(0.06, 10, 8), skin);
    ear.position.set(HC.x + 0.29 * s, HC.y - 0.03, HC.z);
    ear.scale.set(0.6, 1, 0.8);
    H.add(ear);
  }
}

// Each open eye's outline, as a share of the eye sphere's radius (x, y)
const RING = { classic: [0.82, 1.12], sparkle: [0.92, 1.24], almond: [1.08, 0.8], dot: [0.6, 0.66] };
// Eyelids per mood: the lid's edge crosses the eye's middle at c (share of the eye's half height) and
// slopes by k (half heights per half width, + rising toward the outside); rim: a dark line along the edge
const LIDS = { sad: { c: 0.32, k: -0.5, rim: true }, angry: { c: 0.2, k: 0.62, rim: true }, calm: { c: 0.42, k: 0, rim: true }, shy: { c: 0.55, k: -0.15, rim: false } };
// Eyebrows per mood: extra tilt (+ lowers the inner end) and height
const BROWS = { happy: [-0.1, 0.008], sad: [-0.45, 0.006], angry: [0.55, -0.012], surprised: [-0.12, 0.024], shy: [-0.25, 0.004], calm: [0, -0.003] };

// The eyelid a mood needs, over the top of one open eye (inside the eye's group, so it blinks with it):
// skin coloured, for sad, angry, calm and shy. side: +1 for the kid's left eye (its outside is +x).
function eyeLids(parent, eyeShape, side, mood, eyeMat, skinMat) {
  const ring = RING[eyeShape];
  const lid = LIDS[mood];
  if (!ring || !lid) return;
  const rx = 0.052 * ring[0] * 1.06;
  const ry = 0.052 * ring[1] * 1.06;
  const rz = 0.052 * 0.47; // the eye is a flat lens 0.45 deep
  const top = (x) => ry * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2));
  const zAt = (x, y) => rz * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2 - (y / ry) ** 2)) + 0.0015;
  // edge(x): where the lid ends; it covers the eye from there up
  const edge = (x) => ry * (lid.c + lid.k * side * (x / rx));
  const clampY = (x) => Math.min(top(x), Math.max(-top(x), edge(x)));
  const geo = surface(
    (u, v, out) => {
      const x = rx * (2 * u - 1) * 0.999;
      const e = clampY(x);
      const y = e + (top(x) - e) * v;
      return out.set(x, y, zAt(x, y));
    },
    18,
    6,
  );
  parent.add(mesh(geo, skinMat, { cast: false }));
  if (lid.rim) {
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const x = rx * (-0.96 + (1.92 * i) / 12);
      const y = clampY(x);
      if (y < top(x) - 1e-4) pts.push(new THREE.Vector3(x, y, zAt(x, y) + 0.001));
    }
    if (pts.length > 2) parent.add(mesh(tube(pts, 0.0058, { segs: 18, radial: 4 }), eyeMat, { cast: false }));
  }
}

// How each eye shape sits: half width and half height of the eye, where the lashes go
const EYES = {
  classic: { top: 0.037, lash: 0.045 },
  sparkle: { top: 0.046, lash: 0.05 },
  almond: { top: 0.03, lash: 0.05 },
  sleepy: { top: 0.016, lash: 0.046 },
  dot: { top: 0.026, lash: 0.034 },
  happy: { top: 0.03, lash: 0.04 },
};

let vcMouth = null;

export function buildFeatures(kid, L, F, HC, R) {
  const H = kid.head;
  const girl = F.girl;
  const eyeMat = mat(EYE, { rough: 0.2 });
  const shineMat = mat('#ffffff', { rough: 0.1, emissive: '#ffffff', ei: 0.6 });
  const colored = F.eyeColor !== EYE_DEFAULT;
  const irisMat = mat(colored ? F.eyeColor : '#5b3a2b', { rough: 0.25 });
  const ringMat = colored ? mat(shade(F.eyeColor, 0.32), { rough: 0.2 }) : eyeMat;
  const shape = EYES[F.eyes] ? F.eyes : 'classic';
  const mood = F.mood || 'smile';
  // Eye size (wider still when surprised). The eye's parts scale inside each eye, so blinks still squash it.
  const S = ({ small: 0.8, normal: 1, big: 1.26 }[F.eyeSize] || 1) * (mood === 'surprised' ? 1.1 : 1);
  const skinMat = mat(L.skin || '#f8dccb', { rough: 0.6 });
  const lid = LIDS[mood];
  const eyeGeo = new THREE.SphereGeometry(0.052, 16, 12);
  const shineGeo = new THREE.SphereGeometry(0.016, 8, 6);
  const piece = (parent, geo, m, pos, scale, rot) => {
    const o = mesh(geo, m, { cast: false });
    if (pos) o.position.set(...pos);
    if (scale) o.scale.set(...scale);
    if (rot) o.rotation.set(...rot);
    parent.add(o);
    return o;
  };
  kid.eyes = [];
  for (const side of [1, -1]) {
    const eye = new THREE.Group();
    eye.position.set(HC.x + 0.108 * side, HC.y - 0.025, HC.z + 0.262);
    const g = new THREE.Group();
    g.scale.set(S, S, 1);
    eye.add(g);
    // Happy closes both eyes into smiling arcs; a wink closes the kid's left eye
    const eyeShape = mood === 'happy' || (mood === 'wink' && side === 1) ? 'happy' : shape;
    const Es = EYES[eyeShape];
    if (eyeShape === 'classic') {
      piece(g, eyeGeo, ringMat, null, [0.82, 1.12, 0.45]);
      if (colored) {
        piece(g, eyeGeo, irisMat, [0, -0.008, 0.004], [0.58, 0.74, 0.42]);
        piece(g, eyeGeo, eyeMat, [0, -0.004, 0.009], [0.3, 0.4, 0.36]);
      }
      piece(g, shineGeo, shineMat, [0.014 * side, 0.024, 0.02]);
    } else if (eyeShape === 'sparkle') {
      piece(g, eyeGeo, ringMat, null, [0.92, 1.24, 0.45]);
      piece(g, eyeGeo, irisMat, [0, -0.014, 0.004], [0.66, 0.78, 0.42]);
      piece(g, eyeGeo, colored ? eyeMat : ringMat, [0, -0.006, 0.009], [0.36, 0.46, 0.36]);
      piece(g, shineGeo, shineMat, [0.016 * side, 0.026, 0.021], [1.2, 1.2, 1]);
      piece(g, shineGeo, shineMat, [-0.014 * side, -0.024, 0.02], [0.55, 0.55, 1]);
    } else if (eyeShape === 'almond') {
      const t = new THREE.Group();
      t.rotation.z = 0.2 * side;
      g.add(t);
      piece(t, eyeGeo, ringMat, null, [1.08, 0.8, 0.45]);
      if (colored) piece(t, eyeGeo, irisMat, [0, -0.004, 0.004], [0.62, 0.56, 0.42]);
      piece(t, new THREE.CapsuleGeometry(0.0085, 0.07, 2, 6), eyeMat, [0, 0.03, 0.012], null, [0, 0, Math.PI / 2]);
      piece(t, shineGeo, shineMat, [0.016 * side, 0.016, 0.02], [0.85, 0.85, 1]);
    } else if (eyeShape === 'sleepy') {
      piece(g, new THREE.SphereGeometry(0.052, 16, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), ringMat, [0, 0.004, 0], [0.92, 0.92, 0.45]);
      if (colored) piece(g, new THREE.SphereGeometry(0.052, 14, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), irisMat, [0, 0.002, 0.004], [0.6, 0.55, 0.42]);
      piece(g, new THREE.CapsuleGeometry(0.0095, 0.078, 2, 6), eyeMat, [0, 0.008, 0.008], null, [0, 0, Math.PI / 2 + 0.08 * side]);
      piece(g, shineGeo, shineMat, [0.013 * side, -0.006, 0.02], [0.7, 0.7, 1]);
    } else if (eyeShape === 'dot') {
      piece(g, eyeGeo, ringMat, null, [0.6, 0.66, 0.42]);
      if (colored) piece(g, eyeGeo, irisMat, [0, -0.004, 0.004], [0.4, 0.42, 0.4]);
      piece(g, shineGeo, shineMat, [0.01 * side, 0.013, 0.017], [0.65, 0.65, 1]);
    } else {
      // happy: closed, smiling arcs
      piece(g, new THREE.TorusGeometry(0.032, 0.0085, 6, 16, Math.PI), colored ? ringMat : eyeMat, [0, -0.006, 0.014], [1, 0.9, 1]);
    }
    eyeLids(eyeShape === 'almond' ? g.children[0] : g, eyeShape, side, mood, eyeMat, skinMat);
    eye.lookAt(HC.x + 0.108 * side * 3, HC.y - 0.025, HC.z + 3);
    H.add(eye);
    kid.eyes.push(eye);
    // With an eyelid down, the lashes sit on the lid's edge
    const lidded = !!(lid && RING[eyeShape]);
    const lashY = lidded ? lid.c * 0.052 * RING[eyeShape][1] * 1.06 + 0.005 : Es.top;
    if (F.lashes) {
      const lash = mesh(new THREE.TorusGeometry(Es.lash, 0.008, 4, 10, Math.PI * 0.9), eyeMat, { cast: false });
      lash.position.set(HC.x + 0.108 * side, HC.y - 0.025 + lashY * S, HC.z + 0.268);
      lash.rotation.set(-0.2, 0.35 * side, 0.15 + Math.PI * 0.05 + (eyeShape === 'almond' ? 0.12 * side : 0) + (lidded ? Math.atan(lid.k * 0.7) * side : 0));
      lash.scale.set(S, S * (eyeShape === 'happy' || eyeShape === 'sleepy' ? 0.7 : lidded ? 0.55 : 1), S);
      H.add(lash);
      // Two little flicks at the outer corner
      if (eyeShape !== 'classic' || F.lashes === true && L.lashes === true) {
        for (let k = 0; k < 2; k++) {
          const f = mesh(new THREE.CapsuleGeometry(0.0055, 0.018, 2, 4), eyeMat, { cast: false });
          f.position.set(HC.x + (0.108 + Es.lash * 0.92 * S) * side, HC.y - 0.025 + (lashY * 0.55 + k * 0.012) * S, HC.z + 0.262 - k * 0.006);
          f.rotation.z = (-0.9 - k * 0.35) * side;
          H.add(f);
        }
      }
    }
    // Eyebrows in the hair colour
    // (sad, angry and surprised faces need eyebrows to read, so they get soft ones)
    const browStyle = F.brows === 'none' && (mood === 'sad' || mood === 'angry' || mood === 'surprised') ? 'soft' : F.brows;
    if (browStyle !== 'none') {
      const bm = mat(L.hair || '#2a1a13', { rough: 0.5 });
      const [mt, my] = BROWS[mood] || [0, 0];
      const y = HC.y + 0.06 + (shape === 'sparkle' ? 0.01 : 0) + (S - 1) * 0.058 + my;
      const x = 0.11 * side;
      let brow;
      if (browStyle === 'arched') {
        brow = mesh(new THREE.TorusGeometry(0.042, 0.0095, 4, 12, 1.5), bm, { cast: false });
        brow.rotation.z = Math.PI / 2 - 0.75 + (0.12 + mt) * side;
        brow.position.set(HC.x + x, y - 0.03, HC.z + faceZ(x, 0.035) + 0.008);
      } else {
        const [rad, len, tilt, dy] = { soft: [0.012, 0.05, 0.15, 0], straight: [0.012, 0.064, 0.02, -0.004], thick: [0.018, 0.056, 0.1, 0.002] }[browStyle];
        brow = mesh(new THREE.CapsuleGeometry(rad, len, 2, 6), bm, { cast: false });
        brow.rotation.z = Math.PI / 2 + (tilt + mt) * side;
        brow.position.set(HC.x + x, y + dy, HC.z + 0.272);
      }
      brow.rotation.y = 0.32 * side;
      H.add(brow);
    }
    // Blush
    const blush = mood === 'shy' ? 'shy' : F.blush === 'off' && mood === 'happy' ? 'soft' : F.blush;
    if (blush !== 'off') {
      const cheek = new THREE.Mesh(
        new THREE.CircleGeometry(0.045, 18),
        new THREE.MeshBasicMaterial({ color: '#ff8fa0', transparent: true, opacity: { soft: 0.35, rosy: 0.55, shy: 0.75 }[blush], depthWrite: false }),
      );
      const cp = new THREE.Vector3(0.175 * side, -0.095, 0).add(HC);
      cp.z = HC.z + Math.sqrt(R * R - 0.175 * 0.175 - 0.095 * 0.095) + 0.004;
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
    for (const [x0, y] of spots) {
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
  if (F.nose === 'round') {
    nose = mesh(new THREE.SphereGeometry(0.025, 12, 8), nm, { cast: false });
    nose.scale.set(1.25, 0.85, 0.75);
    nose.position.set(HC.x, HC.y - 0.062, HC.z + 0.29);
  } else if (F.nose === 'tiny') {
    nose = mesh(new THREE.SphereGeometry(0.011, 8, 6), nm, { cast: false });
    nose.position.set(HC.x, HC.y - 0.056, HC.z + 0.293);
  } else if (F.nose === 'pointy') {
    nose = mesh(new THREE.ConeGeometry(0.016, 0.036, 10), nm, { cast: false });
    nose.rotation.x = Math.PI / 2 + 0.45;
    nose.position.set(HC.x, HC.y - 0.054, HC.z + 0.296);
  } else {
    nose = mesh(new THREE.SphereGeometry(0.018, 8, 6), nm, { cast: false });
    nose.position.set(HC.x, HC.y - 0.055, HC.z + 0.298);
  }
  H.add(nose);

  // Grown-ups: a moustache and a beard (look.mustache / look.beard: true or a colour)
  const facial = L.beard || L.mustache;
  if (facial) {
    const fm = mat(typeof facial === 'string' ? facial : L.hair, { rough: 0.8 });
    const tache = mesh(new THREE.CapsuleGeometry(0.026, 0.1, 4, 8), fm, { cast: false });
    tache.rotation.z = Math.PI / 2;
    tache.position.set(HC.x, HC.y - 0.078, HC.z + 0.288);
    tache.scale.set(1, 1, 0.7);
    H.add(tache);
    for (const s of [1, -1]) {
      const end = mesh(new THREE.SphereGeometry(0.024, 8, 6), fm, { cast: false });
      end.position.set(HC.x + 0.068 * s, HC.y - 0.094, HC.z + 0.272);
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
  const cy = -0.105;
  if (F.mouth === 'smile' || F.mouth === 'smirk' || F.mouth === 'cat') {
    let g;
    if (F.mouth === 'cat') {
      const a = new THREE.TorusGeometry(0.017, 0.0085, 6, 12, Math.PI);
      const list = [-1, 1].map((s) => ({ geometry: a, matrix: new THREE.Matrix4().makeTranslation(0.017 * s, 0, 0) }));
      g = merge(list);
      a.dispose();
    } else if (F.mouth === 'smirk') g = plain(new THREE.TorusGeometry(0.031, 0.0095, 6, 14, Math.PI * 0.72));
    else g = new THREE.TorusGeometry(0.036, 0.01, 6, 14, Math.PI);
    const m = mesh(g, mat(lips, { rough: 0.5 }), { cast: false });
    m.rotation.set(-0.25, 0, F.mouth === 'smirk' ? Math.PI + 0.55 : Math.PI);
    m.position.set(HC.x + (F.mouth === 'smirk' ? 0.006 : 0), HC.y + cy + (F.mouth === 'cat' ? 0.006 : 0), HC.z + 0.278);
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
  g.position.set(HC.x, HC.y - 0.02, HC.z);
  const frame = mat(F.glassesColor, { rough: 0.35 });
  const sun = F.glasses === 'heart';
  const lens = sun ? mat('#7a2c4a', { rough: 0.12 }) : null;
  for (const side of [1, -1]) {
    const { outer, hole, pts, cx, cy, k } = rimShape(F.glasses, side);
    outer.holes.push(hole);
    const rim = mesh(slab(outer, 0.01, 0.003, 8), frame, { cast: false });
    rim.position.set(0.108 * side, 0, 0.302);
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
      l.position.set(0.108 * side, 0, 0.3);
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
