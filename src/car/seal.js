import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, umat, mesh, canvasTexture, roundRect, FONT } from '../util.js';

// Roji and Homama's saloon: a toy version of a 2025 BYD Seal 05 DM-i in metallic blue. Faces local +Z,
// the driver sits on +X, like the classic car in ../car.js, and it fills in the same fields of `car`.
//
// The real car is 4.78 m long and 1.52 m tall. This one is 3.7 m long and 1.87 m tall, because two
// characters with 0.66 m heads sit side by side under its roof. What is kept is what names the car: the low
// nose with slim lamps joined by a light strip over a dark trapezoid grille, the three-box outline with a
// fast rear window and a short boot with a lip, the light bar across the tail, and multi-spoke wheels.
//
// The body and the glasshouse are two skins over cross-sections (a rounded box outline at each station
// along the car), so the whole shell is a few hundred triangles. Every other part is a plain piece added
// to car.body: the game merges those into a few meshes (colorBake and bakeStatic in main.js).

const DEG = Math.PI / 180;
const sup = (c, n) => Math.sign(c) * Math.abs(c) ** (2 / n);

// Stations of the lower body for the standard length: [z, half width, bottom, top]. opt.nose and opt.tail
// stretch the bonnet and the boot (the candidates in the report); the cabin between them never changes.
const SCREEN_Z = 0.85; // foot of the windscreen
const REAR_Z = -1.55; // foot of the rear window
const BODY = [
  [-1.85, 0.6, 0.42, 0.97],
  [-1.8, 0.8, 0.3, 1.08],
  [-1.7, 0.88, 0.25, 1.065],
  [REAR_Z, 0.91, 0.24, 1.03],
  [-0.8, 0.92, 0.24, 1.03],
  [0, 0.92, 0.24, 1.03],
  [SCREEN_Z, 0.91, 0.24, 1.02],
  [1.25, 0.89, 0.24, 0.96],
  [1.55, 0.86, 0.25, 0.88],
  [1.73, 0.8, 0.27, 0.8],
  [1.82, 0.68, 0.32, 0.73],
  [1.85, 0.5, 0.4, 0.67],
];
// Stations of the glasshouse: [z, half width, height above its foot]
const GLASS_Y = 0.94;
const ROOF_R = -0.8; // where the roof ends and the rear window starts
const ROOF_F = 0.24;
const CANOPY = [
  [REAR_Z, 0.8, 0.02],
  [-1.36, 0.83, 0.27],
  [-1.17, 0.85, 0.52],
  [-0.98, 0.86, 0.74],
  [ROOF_R, 0.86, 0.89],
  [-0.3, 0.86, 0.93],
  [ROOF_F, 0.86, 0.915],
  [0.4, 0.86, 0.77],
  [0.55, 0.85, 0.54],
  [0.7, 0.84, 0.28],
  [SCREEN_Z, 0.82, 0.02],
];
const ROOF_A = 52 * DEG; // the roof starts this far round the outline from the side

// A point on a skin: stations st, a place z along the car and an angle a round the outline
function sample(st, z) {
  let i = 0;
  while (i < st.length - 2 && z > st[i + 1][0]) i++;
  const k = THREE.MathUtils.clamp((z - st[i][0]) / (st[i + 1][0] - st[i][0]), 0, 1);
  return st[i].map((v, c) => v + (st[i + 1][c] - v) * k);
}
const bodyAt = (st, z, a, out = new THREE.Vector3()) => {
  const [, w, y0, y1] = sample(st, z);
  return out.set(w * sup(Math.cos(a), Math.sin(a) < 0 ? 6 : 4), (y0 + y1) / 2 + ((y1 - y0) / 2) * sup(Math.sin(a), 4), z);
};
const canopyAt = (st, z, a, out = new THREE.Vector3()) => {
  const [, w, h] = sample(st, z);
  return out.set(w * sup(Math.cos(a), 5), GLASS_Y + h * sup(Math.sin(a), 5), z);
};
const normalAt = (at, st, z, a, out = new THREE.Vector3()) => {
  const e = 0.01;
  const dz = at(st, z + e, a).sub(at(st, z - e, a));
  const da = at(st, z, a + e).sub(at(st, z, a - e));
  return out.crossVectors(da, dz).normalize();
};

// A grid of points as one smooth skin. wrap: the outline closes on itself. skip(i, j): leave a hole.
function skinGeo(rows, cols, point, { wrap = false, skip = null, caps = false } = {}) {
  const pos = [];
  const uv = [];
  const idx = [];
  const p = new THREE.Vector3();
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      point(i, j, p);
      pos.push(p.x, p.y, p.z);
      uv.push((j / cols) * 5.6, p.z);
    }
  const nj = wrap ? cols : cols - 1;
  for (let i = 0; i < rows - 1; i++)
    for (let j = 0; j < nj; j++) {
      if (skip?.(i, j)) continue;
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + ((j + 1) % cols);
      const d = i * cols + ((j + 1) % cols);
      idx.push(a, d, b, b, d, c);
    }
  if (caps)
    for (const [i, flip] of [[0, true], [rows - 1, false]]) {
      const c = pos.length / 3;
      let x = 0;
      let y = 0;
      for (let j = 0; j < cols; j++) {
        x += pos[(i * cols + j) * 3] / cols;
        y += pos[(i * cols + j) * 3 + 1] / cols;
      }
      pos.push(x, y, pos[i * cols * 3 + 2]);
      uv.push(0, 0);
      for (let j = 0; j < cols; j++) idx.push(c, i * cols + (flip ? (j + 1) % cols : j), i * cols + (flip ? j : (j + 1) % cols));
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// A strip (or, with several rows, a patch) lying on a skin, lifted `off` above it: pillars, roof rails,
// door lines and trim. path: [[z, a], ...] along the strip; hw: half its width in metres.
function stripGeo(at, st, path, hw, off = 0.012) {
  const pos = [];
  const nor = [];
  const uv = [];
  const P = path.map(([z, a]) => at(st, z, a).clone());
  const N = path.map(([z, a]) => normalAt(at, st, z, a).clone());
  const t = new THREE.Vector3();
  const s = new THREE.Vector3();
  const L = [];
  const R = [];
  for (let k = 0; k < P.length; k++) {
    t.subVectors(P[Math.min(k + 1, P.length - 1)], P[Math.max(k - 1, 0)]).normalize();
    s.crossVectors(t, N[k]).normalize().multiplyScalar(hw);
    const c = P[k].clone().addScaledVector(N[k], off);
    L.push(c.clone().add(s));
    R.push(c.clone().sub(s));
  }
  const tri = (a, na, b, nb, c, nc) => {
    for (const [v, n] of [[a, na], [b, nb], [c, nc]]) {
      pos.push(v.x, v.y, v.z);
      nor.push(n.x, n.y, n.z);
      uv.push(v.x, v.z);
    }
  };
  for (let k = 0; k < P.length - 1; k++) {
    // s = t x N, so L, next L, R runs anticlockwise seen from outside
    tri(L[k], N[k], L[k + 1], N[k + 1], R[k], N[k]);
    tri(R[k], N[k], L[k + 1], N[k + 1], R[k + 1], N[k + 1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
// A path from (z0, a0) to (z1, a1). ease > 1: the angle climbs early, so a pillar keeps to the edge of the glass
const line = (z0, a0, z1, a1, n = 6, ease = 1) => Array.from({ length: n + 1 }, (_, k) => [z0 + ((z1 - z0) * k) / n, a0 + (a1 - a0) * (1 - (1 - k / n) ** ease)]);

// Fine light and dark specks under the paint colour: the flake of a metallic paint, seen up close
const flakeTex = () => {
  const tex = canvasTexture(64, 64, (c, w, h) => {
    c.fillStyle = '#f0f0f0';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const v = (i * 7919) % 997;
      c.fillStyle = v % 3 ? `rgba(255,255,255,${0.35 + (v % 5) * 0.1})` : 'rgba(150,160,190,0.5)';
      c.fillRect((i * 37 + v) % w, (i * 61 + v * 3) % h, 1, 1);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
};

// One canvas for the number plates (top) and the letters in the light bar (bottom)
const signTex = () =>
  canvasTexture(256, 160, (c) => {
    c.fillStyle = '#ffffff';
    roundRect(c, 4, 4, 248, 88, 18);
    c.fill();
    c.fillStyle = '#26324a';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 53px ${FONT}`;
    c.fillText('R + H', 128, 51);
    c.fillStyle = '#e5484d';
    c.fillRect(0, 96, 256, 64);
    c.fillStyle = '#fff3f0';
    c.font = `700 50px ${FONT}`;
    c.fillText('B Y D', 128, 131);
  });
// A plane showing rows v0..v1 (0 at the top of the canvas) of the sign canvas
const signGeo = (w, h, v0, v1) => {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) > 0.5 ? 1 - v0 : 1 - v1);
  return g;
};

export function buildSeal(car, color, opt = {}) {
  const nose = opt.nose || 0; // metres added to the bonnet
  const tail = opt.tail || 0; // metres added to the boot
  const seatY = 0.34;
  const seatZ = -0.2;
  const body = car.body;
  const st = BODY.map(([z, ...r]) => [z > SCREEN_Z ? SCREEN_Z + (z - SCREEN_Z) * (1 + nose) : z < REAR_Z ? REAR_Z + (z - REAR_Z) * (1 + tail / 0.3) : z, ...r]);
  const noseZ = st[st.length - 1][0];
  const tailZ = st[0][0];
  const axF = noseZ - 0.72;
  const axR = tailZ + 0.74;

  const paint = umat(color, { rough: 0.28, metal: 0.55, map: flakeTex() });
  paint.envMapIntensity = 2.4; // the scene's sky reflection is dim (0.3): this is what makes the metal read as metal
  car.paint = paint;
  const dark = mat('#262b36', { rough: 0.6 });
  const seat = mat('#ece2d2', { rough: 0.6 });
  const silver = mat('#dfe5ec', { rough: 0.6 });
  const chrome = mat('#e6ebf2', { rough: 0.2, metal: 0.8 });
  const red = mat('#e5484d', { emissive: '#e5484d', ei: 0.5 });
  car.headMat = umat('#fff8d6', { emissive: '#ffe9a8', ei: 0.6, rough: 0.2 });

  const add = (geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = true) => {
    const o = mesh(geo, m, { cast });
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    body.add(o);
    return o;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const rbox = (w, h, d, r, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01));

  // ---- the shell: the lower body with an opening for the cabin, and the glasshouse over it
  const N = 16;
  const hole = (i, j) => st[i][0] >= REAR_Z - 0.001 && st[i + 1][0] <= SCREEN_Z + 0.001 && j >= 2 && j < 6;
  add(skinGeo(st.length, N, (i, j, p) => bodyAt(st, st[i][0], (j / N) * Math.PI * 2, p), { wrap: true, skip: hole, caps: true }), paint);
  const M = 12;
  const glass = new THREE.Mesh(
    skinGeo(CANOPY.length, M + 1, (i, j, p) => canopyAt(CANOPY, CANOPY[i][0], (j / M) * Math.PI, p)),
    new THREE.MeshStandardMaterial({ color: '#cfeaff', transparent: true, opacity: 0.3, roughness: 0.05, depthWrite: false, envMapIntensity: 2.5 }),
  );
  body.add(glass);
  // Pillars, roof rails and the roof's front and back edges, in the paint, lying on the glass
  const cp = (path, hw, m = paint, off = 0.012) => add(stripGeo(canopyAt, CANOPY, path, hw, off), m);
  for (const s of [0, 1]) {
    const A = (a) => (s ? Math.PI - a : a);
    // The front and rear pillars are round bars along the edge of the glass, so they show from every side
    for (const path of [line(SCREEN_Z - 0.02, A(4 * DEG), ROOF_F, A(ROOF_A), 6, 1.7), line(REAR_Z + 0.02, A(4 * DEG), ROOF_R, A(ROOF_A), 6, 1.7)])
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path.map(([z, a]) => canopyAt(CANOPY, z, a).clone())), 7, 0.042, 5), paint);
    cp(line(ROOF_R - 0.03, A(ROOF_A), ROOF_F + 0.03, A(ROOF_A), 4), 0.045);
    cp(line(-0.7, A(1 * DEG), -0.7, A(ROOF_A - 3 * DEG), 5), 0.04, dark, 0.014); // the middle pillar is gloss black on the real car
    cp(line(REAR_Z + 0.1, A(2.5 * DEG), SCREEN_Z - 0.1, A(2.5 * DEG), 8), 0.014, chrome, 0.016); // a bright line under the side windows
  }
  // The roof between the rails is glass (the real car's is steel): from the game's camera, 12 m up, a
  // steel roof hides the two of them from every side but the front
  cp(line(ROOF_F, ROOF_A, ROOF_F, Math.PI - ROOF_A, 8), 0.05);
  cp(line(ROOF_R, ROOF_A, ROOF_R, Math.PI - ROOF_A, 8), 0.05);
  add(rbox(0.05, 0.08, 0.18, 0.02, 1), dark, 0, GLASS_Y + 0.92, ROOF_R + 0.02, -0.25); // the aerial fin
  // Door lines and flush handles on the side, and the arches over the wheels
  const bp = (path, hw, m, off = 0.004, cast = false) => (add(stripGeo(bodyAt, st, path, hw, off), m).castShadow = cast);
  for (const s of [0, 1]) {
    const A = (a) => (s ? Math.PI - a : a);
    for (const z of [0.56, -0.7]) bp(line(z, A(-40 * DEG), z, A(40 * DEG), 6), 0.007, dark);
    bp(line(-1.02, A(8 * DEG), -1.02, A(40 * DEG), 4), 0.007, dark);
    for (const z of [-0.1, -1.0]) bp(line(z, A(27 * DEG), z + 0.17, A(27 * DEG), 1), 0.016, chrome, 0.007);
    // The crease that rises from the front wheel to the tail lamp
    bp(line(axF - 0.3, A(8 * DEG), tailZ + 0.12, A(31 * DEG), 8), 0.011, mat('#7fb0ff', { rough: 0.4 }), 0.004);
  }
  const arch = new THREE.TorusGeometry(0.4, 0.05, 5, 12, Math.PI);
  const liner = new THREE.CylinderGeometry(0.385, 0.385, 0.03, 16);
  for (const s of [1, -1])
    for (const z of [axF, axR]) {
      add(arch, paint, 0.885 * s, 0.34, z, 0, Math.PI / 2).scale.z = 1.3;
      add(liner, dark, 0.875 * s, 0.34, z, 0, 0, Math.PI / 2);
      // Side mirrors at the foot of the front pillars
      if (z === axF) {
        add(rbox(0.16, 0.1, 0.08, 0.03, 1), paint, 0.97 * s, 1.07, SCREEN_Z - 0.2);
        add(box(0.1, 0.03, 0.04), dark, 0.89 * s, 1.03, SCREEN_Z - 0.2);
      }
    }

  // ---- the cabin: a dark tub, two front seats, a back bench, the dashboard with its screen
  const floorY = seatY - 0.05;
  add(box(1.56, 0.03, SCREEN_Z - REAR_Z), dark, 0, floorY, (SCREEN_Z + REAR_Z) / 2, 0, 0, 0, false);
  for (const s of [1, -1]) add(box(0.03, 0.97 - floorY, SCREEN_Z - REAR_Z), dark, 0.775 * s, (0.97 + floorY) / 2, (SCREEN_Z + REAR_Z) / 2, 0, 0, 0, false);
  for (const z of [SCREEN_Z - 0.01, REAR_Z + 0.01]) add(box(1.56, 0.97 - floorY, 0.03), dark, 0, (0.97 + floorY) / 2, z, 0, 0, 0, false);
  for (const x of [0.35, -0.35]) {
    add(rbox(0.56, 0.34, 0.56, 0.08), seat, x, seatY + 0.13, seatZ);
    add(rbox(0.54, 0.78, 0.14, 0.07), seat, x, seatY + 0.6, seatZ - 0.36, -0.12);
  }
  add(rbox(1.46, 0.34, 0.44, 0.08), seat, 0, seatY + 0.13, -1.0);
  add(rbox(1.46, 0.6, 0.14, 0.07), seat, 0, seatY + 0.5, -1.27, -0.3);
  add(rbox(1.52, 0.2, 0.34, 0.07), dark, 0, 0.9, SCREEN_Z - 0.2);
  add(rbox(0.3, 0.19, 0.03, 0.012, 1), dark, 0, 1.08, SCREEN_Z - 0.38, -0.25);
  add(box(0.26, 0.15, 0.012), mat('#8fd3ff', { rough: 0.6 }), 0, 1.08, SCREEN_Z - 0.398, -0.25, 0, 0, false);
  add(rbox(0.3, 0.1, 0.1, 0.03, 1), dark, 0.35, 1.02, SCREEN_Z - 0.34);
  // Steering wheel: a rim and three spokes in one piece, where the driver's mittens are
  const rim = new THREE.TorusGeometry(0.17, 0.025, 6, 16);
  const spoke = box(0.3, 0.035, 0.03);
  const stem = box(0.035, 0.16, 0.03).translate(0, -0.085, 0);
  car.wheelSteer = mesh(mergeGeometries([rim, spoke, stem]), dark);
  car.wheelSteer.position.set(0.35, seatY + 0.59, seatZ + 0.27);
  car.wheelSteer.rotation.x = -0.9;
  body.add(car.wheelSteer);

  // ---- the nose: slim swept lamps joined by a light strip, a dark trapezoid grille with fine bars
  for (const s of [1, -1]) {
    const lamp = add(new THREE.SphereGeometry(1, 10, 6), car.headMat, 0.56 * s, 0.735, noseZ - 0.115, 0, 0.62 * s, 0.1 * s, false);
    lamp.scale.set(0.23, 0.04, 0.08);
    // The air inlets at the corners, under the lamps
    add(rbox(0.07, 0.2, 0.06, 0.02, 1), dark, 0.6 * s, 0.47, noseZ - 0.1, 0, 0.6 * s, -0.25 * s, false);
  }
  add(box(0.74, 0.018, 0.03), car.headMat, 0, 0.745, noseZ - 0.005, 0, 0, 0, false);
  const trap = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0.37, 0.25), new THREE.Vector2(-0.37, 0.25)]);
  add(new THREE.ExtrudeGeometry(trap, { depth: 0.05, bevelEnabled: false }), dark, 0, 0.34, noseZ - 0.035, 0, 0, 0, false);
  for (let k = 0; k < 4; k++) add(box(0.9 - k * 0.062, 0.012, 0.012), silver, 0, 0.375 + k * 0.06, noseZ + 0.016, 0, 0, 0, false);

  // ---- the tail: a light bar across the car with the letters in its middle, plate, dark lower panel
  add(box(1.26, 0.065, 0.05), red, 0, 0.9, tailZ - 0.0, 0, 0, 0, false);
  for (const s of [1, -1]) add(box(0.3, 0.065, 0.05), red, 0.735 * s, 0.9, tailZ + 0.075, 0, -0.62 * s, 0, false);
  const signs = new THREE.MeshStandardMaterial({ map: signTex() });
  const put = (g, x, y, z, ry) => {
    const o = new THREE.Mesh(g, signs);
    o.position.set(x, y, z);
    o.rotation.y = ry;
    body.add(o);
  };
  put(signGeo(0.3, 0.075, 0.6, 1), 0, 0.9, tailZ - 0.027, Math.PI);
  const plate = signGeo(0.46, 0.17, 0, 0.6);
  put(plate, 0, 0.6, tailZ - 0.012, Math.PI);
  put(plate, 0, 0.465, noseZ + 0.024, 0);
  add(rbox(1.1, 0.14, 0.08, 0.03, 1), dark, 0, 0.4, tailZ + 0.02, 0, 0, 0, false);
  for (const s of [1, -1]) add(box(0.16, 0.03, 0.02), red, 0.42 * s, 0.4, tailZ - 0.025, 0, 0, 0, false);

  // ---- wheels: a tyre and a ten-spoke alloy, all in one roughness so each wheel bakes into one mesh
  car.wheels = [];
  const turn = (g) => g.rotateZ(Math.PI / 2);
  const tyre = turn(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 18));
  const rimG = turn(new THREE.CylinderGeometry(0.262, 0.262, 0.246, 16));
  const well = turn(new THREE.CylinderGeometry(0.228, 0.228, 0.252, 16));
  const cap = turn(new THREE.CylinderGeometry(0.065, 0.065, 0.27, 8));
  const spokeG = box(0.262, 0.455, 0.045);
  for (const [x, z] of [[0.8, axF], [-0.8, axF], [0.8, axR], [-0.8, axR]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.34, z);
    const spin = new THREE.Group();
    spin.add(mesh(tyre, dark), mesh(rimG, silver), mesh(well, dark), mesh(cap, silver));
    for (let k = 0; k < 5; k++) {
      const sp = mesh(spokeG, silver);
      sp.rotation.x = (k * Math.PI) / 5;
      spin.add(sp);
    }
    pivot.add(spin);
    car.root.add(pivot);
    car.wheels.push({ pivot, spin, front: z > 0 });
  }
  car.seats = [new THREE.Vector3(0.35, seatY, seatZ), new THREE.Vector3(-0.35, seatY, seatZ)];
  car.lean = 0.4; // a tall closed body leaning as far as the open car did looks like it is tipping over
  const blob = new THREE.Mesh(new THREE.CircleGeometry(1.5, 28), new THREE.MeshBasicMaterial({ color: '#2b3b2a', transparent: true, opacity: 0.2, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  blob.scale.set(0.8, (noseZ - tailZ) / 2.75, 1);
  blob.position.set(0, 0.02, (noseZ + tailZ) / 2);
  car.root.add(blob);
}
