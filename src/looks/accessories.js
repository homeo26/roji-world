import * as THREE from 'three';
import { mat, mesh } from '../util.js';
import { revolve, tube, slab, heart, roundRectShape, tileUV } from './geo.js';
import { ribbonBow, shade } from './clothes.js';
import * as TX from './textures.js';

// Accessories for Kid (src/kid.js), each only when the look turns it on (look.acc, see looks.js).
// Everything worn on the head sits in one group just above it, kid.bow: places hide kid.bow under their
// own hats and helmets (it was the ribbon bow alone before, and still is for a look without accessories).
// A cap or a sun hat hides the hair that would poke through it (the hair's crown zone, see hair.js).

const Z = new THREE.Vector3(0, 0, 1);
const Y = new THREE.Vector3(0, 1, 0);
const DS = THREE.DoubleSide;
const LIFT = 0.2; // the head group sits this far above the head centre (code hiding hats looks for that)
export function buildAccessories(kid, L, F, HC) {
  const A = F.acc;
  const H = kid.head;
  const B = kid.body;
  // How far out the clothes are at height y (clothes.js works it out for what the kid wears)
  const rTee = (y) => kid.chestR(y);
  const group = new THREE.Group();
  group.position.set(HC.x, HC.y + LIFT, HC.z);
  // Place a head piece by its position relative to the head centre
  const onHead = (o, x = 0, y = 0, z = 0) => {
    o.position.set(x, y - LIFT, z);
    group.add(o);
    return o;
  };
  const hat = A.sunhat || A.cap;
  // Hair that would poke through: the crown under either hat, the fringe's top under a cap as well
  if (hat) for (const o of H.children) if (o.userData.crown || (A.cap && o.userData.fringe)) o.visible = false;

  if (A.bow && !hat) {
    const bow = makeBow(A.bow);
    bow.position.sub(HC).y -= LIFT;
    group.add(bow);
  }
  if (A.headband) {
    const m = mat(A.headband, { rough: 0.5 });
    const g = new THREE.Group();
    const band = mesh(new THREE.TorusGeometry(0.352, 0.019, 6, 36, Math.PI), m);
    band.scale.set(1.03, 1, 1.4);
    g.add(band);
    const bow = ribbonBow(shade(A.headband, 0.92), 0.08);
    const p = new THREE.Vector3(Math.cos(1.15) * 0.368, Math.sin(1.15) * 0.368, 0);
    bow.position.copy(p);
    bow.quaternion.setFromUnitVectors(Z, p.clone().normalize());
    bow.rotateZ(Math.PI / 2 - 1.15);
    g.add(bow);
    g.rotation.x = -0.3;
    onHead(g, 0, -0.012, -0.01);
  }
  if (A.flower) {
    const g = new THREE.Group();
    const petal = new THREE.SphereGeometry(0.03, 10, 8);
    const pm = mat(A.flower, { rough: 0.55 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const p = mesh(petal, pm);
      p.scale.set(1, 0.62, 0.36);
      p.position.set(Math.cos(a) * 0.028, Math.sin(a) * 0.028, 0);
      p.rotation.z = a;
      g.add(p);
    }
    const mid = mesh(new THREE.SphereGeometry(0.018, 10, 8), mat(new THREE.Color(A.flower).getHSL({}).l > 0.75 ? '#ffb347' : '#ffe27a', { rough: 0.5 }));
    mid.scale.z = 0.6;
    mid.position.z = 0.008;
    g.add(mid);
    const n = new THREE.Vector3(0.8, 0.45, 0.3).normalize();
    g.quaternion.setFromUnitVectors(Z, n);
    const p = n.clone().multiplyScalar(0.372);
    onHead(g, p.x, p.y, p.z);
  }
  if (A.sunhat) {
    const straw = TX.straw(A.sunhat);
    // A little glow of its own, so the brim's underside is not lost in shade
    const sm = new THREE.MeshStandardMaterial({ color: '#ffffff', map: straw, roughness: 0.9, side: DS, emissive: new THREE.Color(A.sunhat).multiplyScalar(0.22) });
    const g = new THREE.Group();
    const crown = mesh(new THREE.SphereGeometry(0.352, 28, 12, 0, Math.PI * 2, 0, 1.18), sm);
    crown.scale.set(1.03, 0.92, 1.03);
    g.add(crown);
    const brim = mesh(tileUV(revolve([[0.58, 0.085], [0.47, 0.112], [0.33, 0.125]], { segs: 36, steps: 6 }), 10, 2), sm);
    g.add(brim);
    const band = mesh(new THREE.TorusGeometry(0.338, 0.024, 6, 36), mat(L.accent || '#ff7fa3', { rough: 0.55 }));
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.148;
    band.scale.z = 1.4;
    g.add(band);
    const bow = ribbonBow(L.accent || '#ff7fa3', 0.09);
    bow.position.set(0.25, 0.17, 0.24);
    bow.rotation.y = 0.8;
    g.add(bow);
    g.rotation.x = -0.14;
    onHead(g, 0, 0.03, -0.005);
    pressHair(kid, group, g, crown.scale.clone().multiplyScalar(0.352), 0.352 * 0.92 * Math.cos(1.18));
  }
  if (A.cap) {
    const cm = mat(A.cap, { rough: 0.6 });
    const g = new THREE.Group();
    const crown = mesh(new THREE.SphereGeometry(0.352, 28, 12, 0, Math.PI * 2, 0, 1.24), mat(A.cap, { rough: 0.6, side: DS }));
    crown.scale.set(1.03, 0.96, 1.05);
    g.add(crown);
    const button = mesh(new THREE.SphereGeometry(0.03, 10, 6), mat(shade(A.cap, 0.85), { rough: 0.6 }));
    button.scale.y = 0.5;
    button.position.y = 0.338;
    g.add(button);
    // Seams from the button down
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const pts = [];
      for (let k = 0; k <= 5; k++) {
        const th = 0.08 + (k / 5) * 1.1;
        pts.push(new THREE.Vector3(Math.sin(th) * Math.sin(a) * 0.365, Math.cos(th) * 0.341, Math.sin(th) * Math.cos(a) * 0.372));
      }
      g.add(mesh(tube(pts, 0.004, { segs: 10, radial: 3 }), mat(shade(A.cap, 0.8), { rough: 0.6 }), { cast: false }));
    }
    // The brim: a half disc, bent down at its sides
    const s = new THREE.Shape();
    s.moveTo(-0.24, 0);
    s.bezierCurveTo(-0.22, 0.2, 0.22, 0.2, 0.24, 0);
    s.lineTo(-0.24, 0);
    const bg = slab(s, 0.014, 0.004, 14);
    const p = bg.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + p.getX(i) * p.getX(i) * 1.1);
    bg.computeVertexNormals();
    const brim = mesh(bg, cm);
    brim.rotation.x = Math.PI / 2 + 0.16;
    brim.position.set(0, 0.1, 0.27);
    g.add(brim);
    const logo = mesh(slab(heart(0.06), 0.006, 0.002, 6), mat(L.accent || '#ffd166', { rough: 0.6 }), { cast: false });
    logo.position.set(0, 0.2, 0.3);
    logo.rotation.x = -0.6;
    g.add(logo);
    g.rotation.x = -0.1;
    onHead(g, 0, 0.012, 0);
    pressHair(kid, group, g, crown.scale.clone().multiplyScalar(0.352), 0.352 * 0.96 * Math.cos(1.24));
  }
  if (A.headphones) {
    const hm = mat(A.headphones, { rough: 0.45 });
    const soft = mat('#3b2b3f', { rough: 0.8 });
    const g = new THREE.Group();
    const band = mesh(new THREE.TorusGeometry(0.37, 0.022, 8, 32, Math.PI), hm);
    band.scale.set(0.94, 1.04, 1.4);
    g.add(band);
    for (const s of [1, -1]) {
      const cup = mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.06, 18), hm);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(0.34 * s, -0.03, 0);
      const pad = mesh(new THREE.TorusGeometry(0.058, 0.022, 6, 16), soft);
      pad.rotation.y = Math.PI / 2;
      pad.position.set(0.31 * s, -0.03, 0);
      const dot = mesh(new THREE.CircleGeometry(0.03, 14), mat(L.accent || '#ffd166', { rough: 0.5 }), { cast: false });
      dot.rotation.y = (Math.PI / 2) * s;
      dot.position.set(0.371 * s, -0.03, 0);
      g.add(cup, pad, dot);
    }
    g.rotation.x = -0.1;
    onHead(g, 0, 0, 0);
  }
  if (group.children.length) {
    H.add(group);
    kid.bow = group;
  } else kid.bow = null;

  if (A.necklace) {
    const nm = mat(A.necklace, { rough: 0.25 });
    const pts = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const y = 0.79 - 0.058 * Math.pow((Math.cos(a) + 1) / 2, 1.5);
      const r = rTee(y) + 0.009;
      pts.push(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r));
    }
    B.add(mesh(tube(pts, 0.0055, { segs: 48, radial: 4, closed: true }), nm, { cast: false }));
    const h = mesh(slab(heart(0.045), 0.01, 0.003, 8), nm, { cast: false });
    h.position.set(0, 0.714, rTee(0.714) + 0.014);
    h.rotation.x = -0.5;
    B.add(h);
  }
  if (A.scarf) {
    const tex = TX.scarfStripes(A.scarf);
    const sm = new THREE.MeshStandardMaterial({ color: '#ffffff', map: tex, roughness: 0.9 });
    const ring = mesh(tileUV(new THREE.TorusGeometry(0.128, 0.042, 8, 28), 8, 1), sm);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.79;
    ring.scale.z = 0.8;
    B.add(ring);
    for (const [x, len, tilt] of [[0.07, 0.2, -0.32], [0.015, 0.14, -0.38]]) {
      const end = mesh(tileUV(slab(roundRectShape(0.07, len, 0.02), 0.024, 0.006, 4), 12, 12), sm);
      end.position.set(x, 0.75 - len / 2, rTee(0.75 - len / 2) + 0.03);
      end.rotation.set(tilt, 0.25, x > 0.05 ? -0.08 : 0.1);
      B.add(end);
    }
  }
  if (A.bunnybag || A.backpack) bag(kid, L, A);
  if (A.badge) {
    const lm = mat(A.badge, { rough: 0.6 });
    // Round the back of the neck, over the shoulders and down the chest to the card
    const onChest = (x, y) => new THREE.Vector3(x, y, Math.sqrt(Math.max(0.0004, (rTee(y) + 0.009) ** 2 - x * x)));
    const pts = [new THREE.Vector3(0.09, 0.798, -0.03), onChest(0.1, 0.762), onChest(0.054, 0.662), onChest(0, 0.605), onChest(-0.054, 0.662), onChest(-0.1, 0.762), new THREE.Vector3(-0.09, 0.798, -0.03), new THREE.Vector3(-0.045, 0.802, -0.08), new THREE.Vector3(0.045, 0.802, -0.08)];
    B.add(mesh(tube(pts, 0.0075, { segs: 40, radial: 4, closed: true }), lm, { cast: false }));
    const card = mesh(slab(roundRectShape(0.072, 0.096, 0.012), 0.008, 0.002, 4), mat('#ffffff', { rough: 0.5 }), { cast: false });
    card.position.set(0, 0.548, rTee(0.548) + 0.012);
    card.rotation.x = -0.06;
    B.add(card);
    const stripe = mesh(new THREE.BoxGeometry(0.072, 0.022, 0.004), lm, { cast: false });
    stripe.position.set(0, 0.585, rTee(0.585) + 0.019);
    B.add(stripe);
    const photo = mesh(new THREE.BoxGeometry(0.024, 0.028, 0.004), mat(L.skin || '#f8dccb', { rough: 0.6 }), { cast: false });
    photo.position.set(-0.016, 0.54, rTee(0.54) + 0.019);
    B.add(photo);
    for (const dy of [0.008, -0.006]) {
      const line = mesh(new THREE.BoxGeometry(0.026, 0.005, 0.004), mat('#6f5f73', { rough: 0.6 }), { cast: false });
      line.position.set(0.017, 0.54 + dy, rTee(0.54) + 0.019);
      B.add(line);
    }
  }
  if (A.watch) {
    const arm = kid.arms[0];
    const long = kid.sleeve === 'long' || kid.sleeve === 'bell' || kid.sleeve === 'hoodiePlain';
    // Round the arm just above the big hand
    const r = (kid.wristR ?? (long ? 0.054 : 0.041)) + 0.002;
    const y = long ? -0.186 : -0.196;
    const wm = mat(A.watch, { rough: 0.5 });
    const band = mesh(new THREE.TorusGeometry(r, 0.011, 6, 12), wm, { cast: false });
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    const n = new THREE.Vector3(0.75, 0, 0.66).normalize();
    const face = mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.01, 14), mat('#ffffff', { rough: 0.3 }), { cast: false });
    face.quaternion.setFromUnitVectors(Y, n);
    face.position.copy(n).multiplyScalar(r + 0.006).setY(y);
    const rim = mesh(new THREE.TorusGeometry(0.023, 0.005, 4, 14), mat(shade(A.watch, 0.8), { rough: 0.4 }), { cast: false });
    rim.quaternion.setFromUnitVectors(Z, n);
    rim.position.copy(face.position);
    arm.add(band, face, rim);
  }
}

// Hair (and a headscarf) under a hat's crown is pressed in just inside it, so no lock pokes through the
// crown and no surface flickers against it; below the crown's edge it fades out, so the hair under the
// brim keeps its shape. group: the accessories group on the head, hat: the hat inside it, R: the crown's
// radii, edge: the height of the crown's lower edge in the hat's own space.
const PV = new THREE.Vector3();
function pressHair(kid, group, hat, R, edge) {
  group.updateMatrix();
  hat.updateMatrix();
  const toHead = new THREE.Matrix4().multiplyMatrices(group.matrix, hat.matrix);
  const fromHead = toHead.clone().invert();
  const K = 0.955; // how far inside the crown the hair ends up
  for (const m of kid.hairPieces || []) {
    const rel = new THREE.Matrix4();
    for (let o = m; o && o !== kid.head; o = o.parent) {
      o.updateMatrix();
      rel.premultiply(o.matrix);
    }
    const toHat = new THREE.Matrix4().multiplyMatrices(fromHead, rel);
    const back = toHat.clone().invert();
    const g = m.geometry.clone();
    const p = g.attributes.position;
    let moved = false;
    for (let i = 0; i < p.count; i++) {
      PV.fromBufferAttribute(p, i).applyMatrix4(toHat);
      const x = (PV.y - (edge - 0.05)) / 0.05;
      if (x <= 0) continue;
      const t = x >= 1 ? 1 : x * x * (3 - 2 * x);
      const d = Math.hypot(PV.x / R.x, PV.y / R.y, PV.z / R.z);
      if (d <= K) continue;
      PV.multiplyScalar(1 + (K / d - 1) * t).applyMatrix4(back);
      p.setXYZ(i, PV.x, PV.y, PV.z);
      moved = true;
    }
    if (!moved) {
      g.dispose();
      continue;
    }
    g.computeBoundingSphere();
    m.geometry = g;
  }
}

// A backpack: a bunny for Roji, a boxy one with a front pocket for Homama. Straps over the shoulders.
function bag(kid, L, A) {
  // Over long hair the whole bag sits further back (kid.bagOverHair), with the straps reaching forward
  const out = kid.bagOverHair || 0;
  const B = new THREE.Group();
  B.position.z = -out;
  kid.body.add(B);
  const color = A.bunnybag || A.backpack;
  const m = mat(color, { rough: 0.7 });
  const dark = mat(shade(color, 0.82), { rough: 0.7 });
  if (A.bunnybag) {
    const body = mesh(new THREE.SphereGeometry(0.13, 18, 14), m);
    body.scale.set(1, 1.1, 0.6);
    body.position.set(0, 0.55, -0.272);
    B.add(body);
    const inner = mat('#ffd1dc', { rough: 0.7 });
    for (const s of [1, -1]) {
      const ear = mesh(new THREE.CapsuleGeometry(0.03, 0.1, 4, 10), m);
      ear.position.set(0.05 * s, 0.72, -0.27);
      ear.rotation.z = -0.25 * s;
      ear.scale.z = 0.6;
      const ein = mesh(new THREE.CapsuleGeometry(0.016, 0.07, 3, 8), inner, { cast: false });
      ein.position.set(0.05 * s - 0.002 * s, 0.722, -0.288);
      ein.rotation.z = -0.25 * s;
      ein.scale.z = 0.5;
      const eye = mesh(new THREE.SphereGeometry(0.012, 8, 6), mat('#1d130f', { rough: 0.2 }), { cast: false });
      eye.position.set(0.04 * s, 0.575, -0.348);
      B.add(ear, ein, eye);
    }
    const nose = mesh(new THREE.SphereGeometry(0.014, 8, 6), mat('#ff8fa0', { rough: 0.5 }), { cast: false });
    nose.position.set(0, 0.55, -0.351);
    const tail = mesh(new THREE.SphereGeometry(0.03, 10, 8), mat('#ffffff', { rough: 0.9 }));
    tail.position.set(0, 0.44, -0.33);
    B.add(nose, tail);
  } else {
    const body = mesh(slab(roundRectShape(0.24, 0.28, 0.05), 0.1, 0.02, 6), m);
    body.position.set(0, 0.56, -0.27);
    B.add(body);
    const pocket = mesh(slab(roundRectShape(0.17, 0.11, 0.03), 0.03, 0.01, 4), dark);
    pocket.position.set(0, 0.5, -0.335);
    B.add(pocket);
    const zip = mesh(tube([new THREE.Vector3(-0.07, 0.545, -0.35), new THREE.Vector3(0, 0.548, -0.352), new THREE.Vector3(0.07, 0.545, -0.35)], 0.004, { segs: 6, radial: 3 }), mat('#3b2b3f', { rough: 0.5 }), { cast: false });
    const charm = mesh(slab(heart(0.03), 0.006, 0.002, 6), mat(L.accent || '#ffd166', { rough: 0.5 }), { cast: false });
    charm.position.set(0.05, 0.52, -0.356);
    charm.rotation.y = Math.PI;
    B.add(zip, charm);
  }
  for (const s of [1, -1]) {
    const pts = [[0.075, 0.66, -0.21], [0.11, 0.792, -0.04], [0.126, 0.735, 0.132], [0.14, 0.62, 0.168], [0.168, 0.55, 0.1]].map(([x, y, z], i) => new THREE.Vector3(x * s, y, z + (i === 0 ? 0 : i === 1 ? out * 0.75 : out)));
    B.add(mesh(tube(pts, 0.013, { segs: 16, radial: 5 }), dark));
  }
}

// The ribbon bow on the top left of the hair (as before): two puffy loops that flare up from a round
// knot, and two short tails, sitting on the hair surface (the cap has a radius of 0.33), facing out.
function makeBow(col) {
  const HC = new THREE.Vector3(0, 0.29, 0);
  const ribbon = mat(col, { rough: 0.5 });
  const fold = mat(shade(col, 0.82), { rough: 0.5 });
  const bow = new THREE.Group();
  // (few faces: the bow is small on screen, and its pieces are flat ovals)
  const loopGeo = new THREE.SphereGeometry(0.05, 12, 8);
  const innerGeo = new THREE.SphereGeometry(0.05, 8, 6);
  const tailGeo = new THREE.CapsuleGeometry(0.014, 0.05, 2, 6);
  for (const side of [1, -1]) {
    const loop = mesh(loopGeo, ribbon);
    loop.scale.set(1.35, 0.95, 0.5);
    loop.position.set(0.056 * side, 0.008, 0);
    loop.rotation.z = 0.32 * side;
    const inner = mesh(innerGeo, fold, { cast: false });
    inner.scale.set(0.62, 0.42, 0.3);
    inner.position.set(0.05 * side, 0.008, 0.016);
    inner.rotation.z = 0.32 * side;
    const tail = mesh(tailGeo, ribbon);
    tail.position.set(0.022 * side, -0.05, 0.002);
    tail.rotation.z = 0.42 * side;
    tail.scale.set(1.25, 1, 0.55);
    bow.add(loop, inner, tail);
  }
  const knot = mesh(new THREE.SphereGeometry(0.026, 8, 6), fold);
  knot.scale.set(0.95, 1.1, 0.78);
  knot.position.z = 0.008;
  bow.add(knot);
  // The bow's shadow falls inside the head's, so it skips the shadow pass; it is a little bigger than it
  // was, so it still reads as Roji's bow from the town camera
  bow.traverse((o) => o.isMesh && (o.castShadow = false));
  bow.scale.setScalar(1.2);
  const n = new THREE.Vector3(-0.54, 0.73, 0.41).normalize();
  bow.position.copy(HC).addScaledVector(n, 0.352);
  bow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  bow.rotateZ(-0.5);
  return bow;
}
