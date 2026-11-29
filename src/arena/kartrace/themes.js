import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, mesh, canvasTexture, roundRect, FONT, rng, heartShape } from '../../util.js';
import * as K from '../riding/kit.js';
import { C, rbox, cyl, ball, box, at, tree, tower, billboard, heartBed } from '../../places/karting/scenery.js';

// The look of each Kart Race track: colours, light and its own scenery, all instanced or merged.

const m4 = new THREE.Matrix4();
const q4 = new THREE.Quaternion();
const e4 = new THREE.Euler();
const v4 = new THREE.Vector3();
const s4 = new THREE.Vector3();
const col = new THREE.Color();

// Many copies of one geometry in one draw call. list: [{ x, y, z, rx, ry, rz, s | sx, sy, sz, c }]
function inst(W, geo, material, list, { cast = true, receive = true } = {}) {
  if (!list.length) return null;
  const im = new THREE.InstancedMesh(geo, material, list.length);
  list.forEach((o, i) => {
    const s = o.s ?? 1;
    m4.compose(v4.set(o.x, o.y || 0, o.z), q4.setFromEuler(e4.set(o.rx || 0, o.ry || 0, o.rz || 0)), s4.set(o.sx ?? s, o.sy ?? s, o.sz ?? s));
    im.setMatrixAt(i, m4);
    if (o.c) im.setColorAt(i, col.set(o.c));
  });
  im.castShadow = cast;
  im.receiveShadow = receive;
  W.add(im);
  return im;
}

// Points on both sides of the road every `step` metres, `off` metres out from the edge
function alongside(W, step, off, jitter = 0) {
  const out = [];
  for (let s = 0; s < W.L; s += step) {
    for (const side of [1, -1]) {
      const d = side * (W.hw + off + (jitter ? (W.R() - 0.5) * jitter : 0));
      const p = W.T.at(s + (W.R() - 0.5) * step * 0.4, d);
      // Not too close to another part of the road, and not where the shortcut or the podium is
      if (W.T.dist(p.x, p.z) < W.hw + off - 0.6) continue;
      if (!W.free(p.x, p.z, off - 0.8)) continue;
      out.push({ x: p.x, z: p.z, s, side });
    }
  }
  return out;
}

function scatter(W, n, bounds, margin, test = () => true) {
  const out = [];
  const [x0, x1, z0, z1] = bounds;
  for (let i = 0; i < n * 30 && out.length < n; i++) {
    const x = x0 + W.R() * (x1 - x0);
    const z = z0 + W.R() * (z1 - z0);
    if (!W.free(x, z, margin) || !test(x, z)) continue;
    if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 2.2)) continue;
    out.push({ x, z });
  }
  return out;
}

function boundsOf(W, pad = 40) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < W.T.N; i++) {
    x0 = Math.min(x0, W.T.px[i]);
    x1 = Math.max(x1, W.T.px[i]);
    z0 = Math.min(z0, W.T.pz[i]);
    z1 = Math.max(z1, W.T.pz[i]);
  }
  return [x0 - pad, x1 + pad, z0 - pad, z1 + pad];
}

// Cheering boards round the lap
function boards(W, list) {
  for (const [p, txt, color, side] of list) {
    const s = W.S(p);
    const q = side > 0 ? W.left(s, W.hw + 3.4) : W.right(s, W.hw + 3.4);
    if (!W.free(q.x, q.z, 1.2)) continue;
    const bb = billboard(txt, color, { w: 3.6, h: 1.5, y: 1.4 });
    bb.position.set(q.x, 0, q.z);
    bb.rotation.y = W.T.yaw(s) + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
    W.add(bb);
  }
}

// Soft distant hills in the theme's colours
function hills(W, colors, { radius = 190, n = 18, h = [10, 24], y = -2 } = {}) {
  const r = rng(9);
  const list = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.2;
    const d = radius + r() * 40;
    const w = 30 + r() * 35;
    list.push({ x: Math.cos(a) * d, y, z: Math.sin(a) * d, sx: w, sy: h[0] + r() * (h[1] - h[0]), sz: w * 0.8, c: colors[i % colors.length] });
  }
  inst(W, new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#ffffff', { rough: 1 }), list, { cast: false });
}

function swirlTex(a, b) {
  return canvasTexture(128, 128, (c, w, h) => {
    c.fillStyle = a;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = b;
    c.lineWidth = 9;
    c.beginPath();
    for (let t = 0; t < 26; t += 0.05) {
      const r = t * 2.4;
      const x = w / 2 + Math.cos(t) * r;
      const y = h / 2 + Math.sin(t) * r;
      if (t === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
  });
}

function stripeTex(a, b, n = 6) {
  const t = canvasTexture(64, 64, (c, w, h) => {
    for (let i = 0; i < n * 2; i++) {
      c.fillStyle = i % 2 ? b : a;
      c.beginPath();
      c.moveTo(0, (i * h) / n - h);
      c.lineTo(w, (i * h) / n - h + h * 0.6);
      c.lineTo(w, ((i + 1) * h) / n - h + h * 0.6);
      c.lineTo(0, ((i + 1) * h) / n - h);
      c.fill();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Glowing lamps (one unlit instanced mesh) with soft halos (one additive instanced mesh)
function lamps(W, list, { color = '#ffd88a', halo = '#ffb34d', r = 0.18, haloR = 0.9, op = 0.22 } = {}) {
  inst(W, new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color }), list, { cast: false, receive: false });
  const hm = new THREE.MeshBasicMaterial({ color: halo, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false });
  const h = inst(W, new THREE.SphereGeometry(haloR, 12, 8), hm, list, { cast: false, receive: false });
  if (h) {
    h.renderOrder = 2;
    W.keep.push(h);
  }
}

// ------------------------------------------------------------------ meadow: the Roji World circuit
const meadow = {
  ground: '#a9dc6b',
  road: '#8d86a0',
  accent: '#ef5b6f',
  river: '#5db8d8',
  standW: 12,
  shortcut: { water: '#69c3e2', rim: '#fff1dc', planks: '#c9935e', beam: '#9a6a42' },
  env: { sky: '#a6dde2', fog: [90, 260] },
  build(W, ctx) {
    const { T, hw, S } = W;
    const twp = W.left(S(-14), hw + 6);
    const tw = tower('Race Control');
    tw.group.position.set(twp.x, 0, twp.z);
    tw.group.rotation.y = T.yaw(W.START) - Math.PI / 2;
    W.add(tw.group);
    W.keepOut.push([twp.x, twp.z, 4]);
    boards(W, [[95, 'Go Roji!', C.rose, -1], [150, 'Go Homama!', C.blue, -1], [230, 'Vroom!', C.teal, -1], [300, 'Go Roji!', C.pink, 1]]);
    // A heart of flowers by the podium, with R + H in the middle (an easter egg)
    const hb = heartBed(1.6);
    const hp = W.left(W.S(60), hw + 7);
    hb.position.set(hp.x, 0, hp.z);
    hb.rotation.y = T.yaw(W.S(60));
    W.add(hb);
    const tag = K.painted(0.9, 0.45, 64, (c, w, h) => {
      c.fillStyle = '#ffffff';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `700 ${Math.round(h * 0.7)}px ${FONT}`;
      c.fillText('R + H', w / 2, h / 2 + 2);
    });
    tag.rotation.x = -Math.PI / 2;
    tag.position.set(hp.x, 0.22, hp.z);
    W.add(tag);
    W.keepOut.push([hp.x, hp.z, 3]);
    K.scatterNature(W.group, {
      seed: 8,
      bounds: boundsOf(W, 40),
      trees: 46,
      bushes: 34,
      flowers: 280,
      tufts: 320,
      rocks: 14,
      free: (x, z, kind) => W.free(x, z, kind === 'tree' ? 6 : kind === 'flower' || kind === 'tuft' ? 2.2 : 3.5),
    });
    K.sky(W.group, { radius: 170, center: [-4, -4] });
    for (const [x, z, s, k] of [[-20, 25, 1.2, 'blossom'], [8, 20, 1.1, 'round'], [36, 14, 1.3, 'blossom'], [-40, -2, 1.2, 'round'], [0, -28, 1.2, 'blossom']]) if (W.free(x, z, 4)) W.add(at(tree(s, k), x, 0, z));
    // Lily pads and cattails on the pond
    const sc = W.sc;
    if (sc) {
      const pads = [];
      const reeds = [];
      for (let i = 0; i < 40; i++) {
        const u = 0.08 + W.R() * 0.84;
        const e = -sc.arcSide * (sc.hwb + 1 + W.R() * 2.6);
        const q = sc.P.at(u * sc.P.L, i % 2 ? e : sc.arcSide * (sc.hwb + 1.2 + W.R() * 6));
        if (!inPolyLocal(sc.poly, q.x, q.z)) continue;
        pads.push({ x: q.x, y: 0.03, z: q.z, ry: W.R() * 6, s: 0.5 + W.R() * 0.4, c: W.R() < 0.5 ? '#6fbf5a' : '#86cc62' });
        if (W.R() < 0.2) reeds.push({ x: q.x + 0.3, y: 0.4, z: q.z, s: 1, c: '#8b5e3c' });
      }
      const padGeo = new THREE.CylinderGeometry(1, 1, 0.04, 14, 1, false, 0.4, Math.PI * 2 - 0.5);
      inst(W, padGeo, mat('#ffffff', { rough: 0.7 }), pads, { cast: false });
      inst(W, new THREE.CapsuleGeometry(0.07, 0.36, 2, 6), mat('#ffffff', { rough: 0.8 }), reeds, { cast: false });
    }
  },
};

function inPolyLocal(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

// ------------------------------------------------------------------ candy canyon
const CANDY = ['#ff9fbf', '#9fe6c8', '#ffe38a', '#c9b0ff', '#ffc29a', '#8fd6ff'];
const candy = {
  ground: '#ffd6e4',
  road: '#a98fb3',
  kerb: ['#ff6fa3', '#fffaf4'],
  bumpers: [['#ff8fb1', '#fffaf4'], ['#7fd3a7', '#fffaf4']],
  accent: '#ff6fa3',
  river: '#7a4a32',
  bank: '#ffe8c8',
  flags: ['#ff6fa3', '#ffe38a', '#9fe6c8', '#c9b0ff', '#8fd6ff'],
  seats: ['#ff9fbf', '#ffe38a', '#9fe6c8', '#c9b0ff'],
  banner: 'Candy Canyon',
  tyreTops: ['#ff9fbf', '#ffe38a', '#9fe6c8'],
  shortcut: {
    water: '#7a4a32',
    rim: '#ffe8c8',
    beam: '#c98a4a',
    tex: () => {
      const t = canvasTexture(64, 64, (c, w, h) => {
        c.fillStyle = '#e8b878';
        c.fillRect(0, 0, w, h);
        c.strokeStyle = '#c98f52';
        c.lineWidth = 4;
        for (let i = 0; i <= 4; i++) {
          c.beginPath();
          c.moveTo((i * w) / 4, 0);
          c.lineTo((i * w) / 4, h);
          c.moveTo(0, (i * h) / 4);
          c.lineTo(w, (i * h) / 4);
          c.stroke();
        }
      });
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    },
  },
  env: { sky: '#ffd9e4', fog: [80, 240], hemi: ['#fff0f4', '#e7a3c0'] },
  build(W) {
    const { T, hw } = W;
    // Canyon walls of rock candy along the outside of the road
    const rocks = [];
    for (const p of alongside(W, 5.5, 11, 4)) {
      const s = 1.8 + W.R() * 2.2;
      rocks.push({ x: p.x, y: s * 0.35, z: p.z, s, sy: s * (0.8 + W.R() * 0.5), ry: W.R() * 6, c: CANDY[Math.floor(W.R() * CANDY.length)] });
      if (W.R() < 0.4) rocks.push({ x: p.x + (W.R() - 0.5) * 3, y: s * 1.1, z: p.z + (W.R() - 0.5) * 3, s: s * 0.6, ry: W.R() * 6, c: CANDY[Math.floor(W.R() * CANDY.length)] });
    }
    inst(W, new THREE.IcosahedronGeometry(1, 1), mat('#ffffff', { rough: 0.55, flat: true }), rocks, { cast: false });
    // Lollipops and gumdrops
    const B = boundsOf(W, 30);
    const pops = scatter(W, 46, B, 5);
    const sticks = pops.map((p) => ({ x: p.x, y: 1.3, z: p.z, s: 1 }));
    inst(W, new THREE.CylinderGeometry(0.08, 0.08, 2.6, 8), mat('#fffaf4', { rough: 0.5 }), sticks);
    const swirlA = new THREE.MeshStandardMaterial({ map: swirlTex('#ff8fb1', '#fffaf4'), roughness: 0.35 });
    const swirlB = new THREE.MeshStandardMaterial({ map: swirlTex('#7fd3a7', '#fffaf4'), roughness: 0.35 });
    const disc = new THREE.CylinderGeometry(0.9, 0.9, 0.22, 22);
    disc.rotateX(Math.PI / 2);
    inst(W, disc, swirlA, pops.filter((_, i) => i % 2 === 0).map((p) => ({ x: p.x, y: 3.2, z: p.z, ry: W.R() * 6, s: 1 })));
    inst(W, disc, swirlB, pops.filter((_, i) => i % 2 === 1).map((p) => ({ x: p.x, y: 3.2, z: p.z, ry: W.R() * 6, s: 1 })));
    const drops = scatter(W, 120, B, 2.5).map((p) => ({ x: p.x, y: 0, z: p.z, s: 0.5 + W.R() * 0.6, c: CANDY[Math.floor(W.R() * CANDY.length)] }));
    inst(W, new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), mat('#ffffff', { rough: 0.3 }), drops, { cast: false });
    // Sprinkles on the ground
    const spr = scatter(W, 380, B, 1.6).map((p) => ({ x: p.x, y: 0.04, z: p.z, ry: W.R() * 6, s: 1, c: CANDY[Math.floor(W.R() * CANDY.length)] }));
    inst(W, new THREE.CapsuleGeometry(0.05, 0.22, 1, 4).rotateZ(Math.PI / 2), mat('#ffffff', { rough: 0.5 }), spr, { cast: false });
    // Candy canes
    const caneMat = new THREE.MeshStandardMaterial({ map: stripeTex('#ef4f6f', '#fffaf4', 5), roughness: 0.4 });
    for (const p of scatter(W, 10, B, 4)) {
      const g = new THREE.Group();
      g.add(at(mesh(new THREE.CylinderGeometry(0.2, 0.2, 3.2, 12), caneMat), 0, 1.6, 0));
      const hook = mesh(new THREE.TorusGeometry(0.5, 0.2, 10, 14, Math.PI), caneMat);
      hook.position.set(0.5, 3.2, 0);
      g.add(hook);
      g.position.set(p.x, 0, p.z);
      g.rotation.y = W.R() * 6;
      W.add(g);
    }
    // Donut arches over the road
    for (const p of [70, 240]) {
      const s = W.S(p);
      const q = T.at(s, 0);
      const g = new THREE.Group();
      const dough = mesh(new THREE.TorusGeometry(hw + 1.6, 0.95, 12, 36, Math.PI), mat('#e8b06a', { rough: 0.7 }));
      const icing = mesh(new THREE.TorusGeometry(hw + 1.6, 1.0, 12, 36, Math.PI * 0.86), mat('#ff8fb6', { rough: 0.35 }));
      icing.rotation.z = Math.PI * 0.07;
      icing.position.z = 0.1;
      icing.scale.set(1, 1, 0.75);
      g.add(dough, icing);
      for (let k = 0; k < 16; k++) {
        const a = 0.25 + (k / 15) * (Math.PI - 0.5);
        const sp = rbox(0.12, 0.34, 0.12, CANDY[k % CANDY.length], 0.05);
        sp.position.set(Math.cos(a) * (hw + 1.6), Math.sin(a) * (hw + 1.6) + 0.7, 0.6 + (k % 2) * 0.2);
        sp.rotation.z = a;
        g.add(sp);
      }
      g.position.set(q.x, 0, q.z);
      g.rotation.y = T.yaw(s) + Math.PI / 2;
      W.add(g);
    }
    // Cupcake houses
    for (const p of scatter(W, 5, boundsOf(W, 10), 8)) {
      const g = new THREE.Group();
      g.add(at(cyl(1.6, 1.25, 1.8, '#ffc9a0', 18), 0, 0.9, 0));
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        g.add(at(box(0.12, 1.8, 0.1, '#ffffff'), Math.cos(a) * 1.44, 0.9, Math.sin(a) * 1.44, -a));
      }
      const top = ball(1.9, CANDY[Math.floor(W.R() * CANDY.length)], 18);
      top.scale.set(1, 0.7, 1);
      g.add(at(top, 0, 2.1, 0));
      g.add(at(ball(0.35, '#ef3f5f', 12), 0, 3.5, 0));
      g.add(at(rbox(0.7, 1.0, 0.1, '#8b5e3c', 0.1), 0, 0.55, 1.42));
      g.position.set(p.x, 0, p.z);
      g.rotation.y = W.R() * 6;
      W.add(g);
    }
    boards(W, [[95, 'Sweet Roji!', '#ff6fa3', -1], [160, 'Go Homama!', C.blue, -1], [300, 'Sugar rush!', '#c9b0ff', 1]]);
    // A heart lollipop that says R + H (an easter egg)
    const hp = W.left(W.S(36), hw + 8);
    if (W.free(hp.x, hp.z, 1)) {
      const g = new THREE.Group();
      g.add(at(cyl(0.07, 0.07, 2.4, '#fffaf4', 8), 0, 1.2, 0));
      const heart = mesh(new THREE.ExtrudeGeometry(heartShape(0.6), { depth: 0.18, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), mat('#ff5f8f', { rough: 0.3 }));
      heart.geometry.center();
      heart.rotation.z = Math.PI;
      g.add(at(heart, 0, 2.9, 0));
      const tag = K.painted(0.8, 0.36, 64, (c, w, h) => {
        c.fillStyle = '#ffffff';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = `700 ${Math.round(h * 0.7)}px ${FONT}`;
        c.fillText('R + H', w / 2, h / 2 + 2);
      });
      g.add(at(tag, 0, 2.95, 0.16));
      g.position.set(hp.x, 0, hp.z);
      g.rotation.y = T.yaw(W.S(36)) + Math.PI / 2;
      W.add(g);
    }
    hills(W, ['#ffb3cc', '#c9b0ff', '#9fe6c8', '#ffd38a']);
    K.sky(W.group, { radius: 170, hills: false, seed: 4 });
  },
};

// ------------------------------------------------------------------ sunset boardwalk
const seaside = {
  ground: '#f2d7a6',
  groundR: 150,
  road: '#9b8fae',
  planks: '#d8a46c',
  kerb: ['#ff8a5b', '#fffaf4'],
  bumpers: [['#ff8a5b', '#fffaf4'], ['#5bb8d8', '#fffaf4']],
  accent: '#ff8a5b',
  flags: ['#ff8a5b', '#ffd166', '#5bb8d8', '#ff8fb1', '#fffaf4'],
  seats: ['#ff8a5b', '#ffd166', '#5bb8d8', '#ff8fb1'],
  banner: 'Sunset Boardwalk',
  standW: 10,
  shortcut: { water: '#4fb8cf', rim: '#f6e2b8', planks: '#c98f5a', beam: '#8b5e3c' },
  env: { sky: '#ffc59a', fog: [70, 240], sun: [-70, 26, -60], sunColor: '#ffc08a', intensity: 0.92, hemi: ['#ffe0c4', '#c79a70'] },
  build(W) {
    const { T, hw } = W;
    // The sea round the sandy island, with a band of foam
    const sea = mesh(new THREE.CircleGeometry(520, 48), new THREE.MeshStandardMaterial({ color: '#4fa9c7', roughness: 0.2, metalness: 0.1, emissive: '#ff9a6a', emissiveIntensity: 0.12 }), { cast: false });
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -0.06;
    W.add(sea);
    const foam = mesh(new THREE.RingGeometry(149, 153, 64), mat('#fff6ea', { rough: 0.8 }), { cast: false });
    foam.rotation.x = -Math.PI / 2;
    foam.position.y = -0.03;
    W.add(foam);
    // The sun low over the sea, and its glow
    const sun = new THREE.Mesh(new THREE.CircleGeometry(24, 32), new THREE.MeshBasicMaterial({ color: '#fff1b8', fog: false }));
    sun.position.set(-210, 26, -190);
    sun.lookAt(0, 26, 0);
    W.add(sun);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(60, 32), new THREE.MeshBasicMaterial({ color: '#ffb070', transparent: true, opacity: 0.35, fog: false, depthWrite: false }));
    glow.position.copy(sun.position).multiplyScalar(1.01);
    glow.lookAt(0, 26, 0);
    W.add(glow);
    W.keep.push(sun, glow);
    // Palm trees
    const B = boundsOf(W, 18);
    const onIsland = (x, z) => Math.hypot(x, z) < 140;
    const palms = scatter(W, 40, B, 4.5, onIsland);
    const segs = [];
    const fronds = [];
    const nuts = [];
    for (const p of palms) {
      const lean = (W.R() - 0.5) * 0.5;
      const dir = W.R() * 6;
      let x = p.x, y = 0, z = p.z;
      const h = 4 + W.R() * 2;
      for (let k = 0; k < 6; k++) {
        const t = k / 6;
        segs.push({ x, y: y + h / 12, z, rx: Math.cos(dir) * lean * t, rz: Math.sin(dir) * lean * t, s: 1 - t * 0.3, sy: h / 6 });
        x += Math.sin(dir) * lean * t * 0.9;
        z += Math.cos(dir) * lean * t * 0.9;
        y += h / 6;
      }
      for (let k = 0; k < 7; k++) fronds.push({ x, y, z, ry: (k / 7) * Math.PI * 2 + W.R() * 0.3, rz: 0, rx: 0, s: 1 + W.R() * 0.3, c: k % 2 ? '#5aa84f' : '#6dbb58' });
      for (let k = 0; k < 3; k++) nuts.push({ x: x + Math.cos(k * 2) * 0.25, y: y - 0.25, z: z + Math.sin(k * 2) * 0.25, s: 0.2 });
    }
    const segGeo = new THREE.CylinderGeometry(0.2, 0.24, 1, 8);
    inst(W, segGeo, mat('#b98a5a', { rough: 0.9 }), segs);
    const leaf = new THREE.Shape();
    leaf.moveTo(0, 0);
    leaf.quadraticCurveTo(1.2, 0.5, 2.6, -0.6);
    leaf.quadraticCurveTo(1.2, -0.1, 0, 0);
    const lg = new THREE.ShapeGeometry(leaf, 6);
    lg.rotateX(-Math.PI / 2 + 0.25);
    inst(W, lg, mat('#ffffff', { rough: 0.8, side: THREE.DoubleSide }), fronds);
    inst(W, new THREE.SphereGeometry(1, 8, 6), mat('#7a5232', { rough: 0.7 }), nuts, { cast: false });
    // Beach umbrellas and towels on the sand
    const umb = scatter(W, 14, B, 4, onIsland);
    const umbMats = ['#ff8a5b', '#5bb8d8', '#ffd166', '#ff8fb1'];
    for (const [i, p] of umb.entries()) {
      const g = new THREE.Group();
      g.add(at(cyl(0.04, 0.04, 2.2, '#fffaf4', 6), 0, 1.1, 0));
      const top = mesh(new THREE.ConeGeometry(1.3, 0.55, 10), mat(umbMats[i % 4], { rough: 0.7 }));
      g.add(at(top, 0, 2.2, 0));
      g.add(at(rbox(0.8, 0.03, 1.6, umbMats[(i + 1) % 4], 0.01), 0.9, 0.02, 0.4));
      g.position.set(p.x, 0, p.z);
      g.rotation.set(0.12, W.R() * 6, 0);
      W.add(g);
    }
    // Striped beach huts
    for (const [i, p] of scatter(W, 6, boundsOf(W, 12), 7, onIsland).entries()) {
      const g = new THREE.Group();
      const c2 = umbMats[i % 4];
      for (let k = 0; k < 5; k++) g.add(at(box(0.44, 2.2, 2.0, k % 2 ? '#fffaf4' : c2), -0.88 + k * 0.44, 1.1, 0));
      const roof = mesh(new THREE.ConeGeometry(1.8, 1.0, 4), mat(c2, { rough: 0.7 }));
      roof.rotation.y = Math.PI / 4;
      g.add(at(roof, 0, 2.7, 0));
      g.add(at(rbox(0.7, 1.4, 0.06, '#8b5e3c', 0.05), 0, 0.75, 1.02));
      g.position.set(p.x, 0, p.z);
      g.rotation.y = Math.atan2(-p.x, -p.z);
      W.add(g);
    }
    // A lighthouse on the far shore
    const lh = new THREE.Group();
    for (let k = 0; k < 6; k++) lh.add(at(cyl(1.5 - k * 0.12, 1.6 - k * 0.12, 2, k % 2 ? '#fffaf4' : '#ef5b6f', 16), 0, 1 + k * 2, 0));
    lh.add(at(cyl(1.0, 1.0, 1.2, '#fff6d8', 16), 0, 12.6, 0));
    lh.add(at(mesh(new THREE.ConeGeometry(1.3, 1.2, 16), mat('#ef5b6f')), 0, 13.8, 0));
    const lhp = new THREE.Vector3(-118, 0, -70);
    lh.position.copy(lhp);
    W.add(lh);
    lamps(W, [{ x: lhp.x, y: 12.6, z: lhp.z, s: 3.6 }], { color: '#fff2c0', halo: '#ffd890', haloR: 1, op: 0.3 });
    // The tunnel through a rocky headland
    if (W.def.tunnel) tunnel(W, W.def.tunnel[0], W.def.tunnel[1]);
    // String lights on poles along the boardwalk
    if (W.def.boardwalk) {
      const [a, b] = W.def.boardwalk;
      const bulbs = [];
      const poles = [];
      for (let s = a; s <= b; s += 9) {
        for (const side of [1, -1]) {
          const p = T.at(T.mod(s), side * (hw + 1.2));
          if (!W.free(p.x, p.z, 0.3)) continue;
          poles.push({ x: p.x, y: 1.6, z: p.z, s: 1 });
          bulbs.push({ x: p.x, y: 3.25, z: p.z, s: 1.3 });
          for (let k = 1; k < 6; k++) {
            const q = T.at(T.mod(s + (k / 6) * 9), side * (hw + 1.2));
            bulbs.push({ x: q.x, y: 3.1 - Math.sin((k / 6) * Math.PI) * 0.5, z: q.z, s: 0.8 });
          }
        }
      }
      inst(W, new THREE.CylinderGeometry(0.06, 0.07, 3.2, 6), mat('#8b5e3c', { rough: 0.8 }), poles);
      lamps(W, bulbs, { color: '#fff0b8', halo: '#ffc070', r: 0.1, haloR: 0.26, op: 0.2 });
    }
    // Sandcastle with a heart flag (an easter egg), R + H written in the sand
    const hp = W.left(W.S(40), hw + 8);
    if (W.free(hp.x, hp.z, 1)) {
      const g = new THREE.Group();
      g.add(at(rbox(1.6, 0.6, 1.6, '#e8c48a', 0.1), 0, 0.3, 0));
      for (const [x, z] of [[-0.65, -0.65], [0.65, -0.65], [-0.65, 0.65], [0.65, 0.65]]) g.add(at(cyl(0.28, 0.32, 1.0, '#e8c48a', 10), x, 0.5, z));
      g.add(at(cyl(0.4, 0.45, 1.3, '#e3bd80', 12), 0, 0.95, 0));
      g.add(at(cyl(0.02, 0.02, 0.8, '#fffaf4', 5), 0, 2.0, 0));
      const flag = mesh(new THREE.ShapeGeometry(heartShape(0.22)), mat('#ff5f8f', { side: THREE.DoubleSide }));
      flag.position.set(0.05, 2.2, 0);
      flag.rotation.z = Math.PI;
      g.add(flag);
      g.position.set(hp.x, 0, hp.z);
      W.add(g);
      const tag = K.painted(1.4, 0.6, 64, (c, w, h) => {
        c.fillStyle = 'rgba(150,100,60,0.55)';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = `700 ${Math.round(h * 0.7)}px ${FONT}`;
        c.fillText('R + H', w / 2, h / 2 + 2);
      });
      tag.material.transparent = true;
      tag.rotation.x = -Math.PI / 2;
      tag.position.set(hp.x + 1.9, 0.02, hp.z);
      W.add(tag);
      W.keep.push(tag);
    }
    boards(W, [[110, 'Go Roji!', '#ff8a5b', -1], [180, 'Go Homama!', C.blue, -1], [300, 'Surf up!', '#5bb8d8', 1]]);
    K.sky(W.group, { radius: 170, hills: false, seed: 7 });
  },
};

// A rocky headland with a tunnel through it from s0 to s1 (metres from the first control point)
function tunnel(W, s0, s1) {
  const { T, hw } = W;
  const r = hw + 1.0;
  const n = Math.ceil((s1 - s0) / 1.0);
  const segs = 14;
  const pos = [];
  const idx = [];
  const a = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const s = T.mod(s0 + ((s1 - s0) * i) / n);
    for (let k = 0; k <= segs; k++) {
      const ang = (k / segs) * Math.PI;
      T.at(s, Math.cos(ang) * r, a);
      pos.push(a.x, Math.sin(ang) * r * 0.85, a.z);
    }
  }
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < segs; k++) {
      const p = i * (segs + 1) + k;
      idx.push(p, p + 1, p + segs + 1, p + 1, p + segs + 2, p + segs + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  W.add(mesh(g, mat('#9a8478', { rough: 0.95, side: THREE.DoubleSide }), { cast: true }));
  // Rock over and around it
  const rocks = [];
  for (let s = s0 - 6; s <= s1 + 6; s += 2.6) {
    for (const k of [-1, -0.5, 0, 0.5, 1]) {
      const q = T.at(T.mod(s), k * (r + 1.5));
      const sz = 2.8 + W.R() * 2.2;
      const inside = s > s0 + 1 && s < s1 - 1;
      if (!inside && Math.abs(k) < 1) continue;
      rocks.push({ x: q.x, y: (Math.abs(k) < 0.9 ? r * 0.9 : sz * 0.4) + W.R(), z: q.z, s: sz, sy: sz * 0.75, ry: W.R() * 6, c: W.R() < 0.5 ? '#b29a8a' : '#c4ab92' });
    }
  }
  inst(W, new THREE.DodecahedronGeometry(1, 0), mat('#ffffff', { rough: 0.95, flat: true }), rocks, { cast: false });
  // Lamps along the ceiling
  const lampList = [];
  for (let s = s0 + 2; s < s1 - 1; s += 4) {
    const q = T.at(T.mod(s), 0);
    lampList.push({ x: q.x, y: r * 0.85 - 0.2, z: q.z, s: 1 });
  }
  lamps(W, lampList, { color: '#ffe9a8', halo: '#ffc060', r: 0.16, haloR: 0.5, op: 0.22 });
  W.tunnel = [T.mod(s0), T.mod(s1)];
}

// ------------------------------------------------------------------ snowy lantern night
const snow = {
  ground: '#e6eeff',
  road: '#a29dc0',
  kerb: ['#5b9cf5', '#fffaf4'],
  bumpers: [['#6fb8ff', '#fffaf4'], ['#c7a6ff', '#fffaf4']],
  accent: '#5b9cf5',
  flags: ['#6fb8ff', '#c7a6ff', '#fffaf4', '#ff8fb1', '#ffd166'],
  seats: ['#6fb8ff', '#c7a6ff', '#ff8fb1', '#ffd166'],
  banner: 'Lantern Night',
  night: true,
  standW: 10,
  tyreTops: ['#6fb8ff', '#fffaf4', '#c7a6ff'],
  shortcut: { water: '#a8d8f0', rim: '#ffffff', path: '#e8f6ff', beam: '#ffffff', posts: false, ice: true },
  env: { sky: '#22305a', fog: [60, 210], sun: [30, 40, 20], sunColor: '#c8d6ff', intensity: 0.62, hemi: ['#9fb4ff', '#55638f'] },
  build(W, ctx) {
    const { T, hw } = W;
    const B = boundsOf(W, 35);
    // Pine trees with snow on their tiers
    const pines = scatter(W, 110, B, 5.5);
    const trunks = [];
    const tiers = [];
    const caps = [];
    for (const p of pines) {
      const s = 0.9 + W.R() * 0.8;
      trunks.push({ x: p.x, y: 0.5 * s, z: p.z, s });
      for (let k = 0; k < 3; k++) {
        tiers.push({ x: p.x, y: (1.3 + k * 0.85) * s, z: p.z, s: (1.25 - k * 0.3) * s, c: k === 2 ? '#3f8a62' : '#2f7a55' });
        caps.push({ x: p.x, y: (1.62 + k * 0.85) * s, z: p.z, s: (0.82 - k * 0.2) * s });
      }
    }
    inst(W, new THREE.CylinderGeometry(0.14, 0.2, 1, 7), mat('#6a4a36', { rough: 0.9 }), trunks);
    inst(W, new THREE.ConeGeometry(1, 1.4, 9), mat('#ffffff', { rough: 0.85, flat: true }), tiers);
    inst(W, new THREE.ConeGeometry(1, 0.6, 9), mat('#ffffff', { rough: 0.8, flat: true }), caps, { cast: false });
    // Snow drifts
    const drifts = scatter(W, 70, B, 2.5).map((p) => ({ x: p.x, y: 0, z: p.z, s: 0.6 + W.R() * 1.2, sy: 0.35 + W.R() * 0.3, ry: W.R() * 6 }));
    inst(W, new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat('#f4f8ff', { rough: 0.9 }), drifts, { cast: false });
    // Lanterns along the road
    const posts = [];
    const lights = [];
    for (const p of alongside(W, 13, 1.6)) {
      posts.push({ x: p.x, y: 1.1, z: p.z, s: 1 });
      lights.push({ x: p.x, y: 2.35, z: p.z, s: 1 });
    }
    inst(W, new THREE.CylinderGeometry(0.06, 0.08, 2.2, 6), mat('#4a3a52', { rough: 0.7 }), posts);
    inst(W, new THREE.CylinderGeometry(0.2, 0.16, 0.08, 8), mat('#4a3a52', { rough: 0.7 }), lights.map((l) => ({ ...l, y: l.y + 0.3 })), { cast: false });
    lamps(W, lights, { color: '#ffd88a', halo: '#ffb34d', r: 0.2, haloR: 0.55, op: 0.16 });
    // Cabins with warm windows and smoke-less chimneys
    for (const p of scatter(W, 6, boundsOf(W, 14), 8)) {
      const g = new THREE.Group();
      g.add(at(rbox(3.2, 2.2, 2.6, '#a8754e', 0.08), 0, 1.1, 0));
      const roof = mesh(new THREE.CylinderGeometry(0.01, 2.3, 1.4, 4), mat('#7a4a3a', { rough: 0.8 }));
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.25, 1, 1);
      g.add(at(roof, 0, 2.9, 0));
      const snowRoof = mesh(new THREE.CylinderGeometry(0.01, 2.35, 0.5, 4), mat('#ffffff', { rough: 0.85 }));
      snowRoof.rotation.y = Math.PI / 4;
      snowRoof.scale.set(1.25, 1, 1);
      g.add(at(snowRoof, 0, 3.35, 0));
      g.add(at(rbox(0.4, 1.2, 0.4, '#8a6a5a', 0.04), 1.0, 3.3, -0.4));
      for (const x of [-0.9, 0.9]) g.add(at(mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshBasicMaterial({ color: '#ffd27a' }), { cast: false }), x, 1.3, 1.31));
      g.add(at(rbox(0.7, 1.4, 0.06, '#5a3a2a', 0.04), 0, 0.72, 1.31));
      g.position.set(p.x, 0, p.z);
      g.rotation.y = Math.atan2(-p.x, -p.z);
      W.add(g);
    }
    // Two snowmen holding hands, one with a pink scarf and one with a blue scarf (an easter egg)
    const hp = W.left(W.S(42), hw + 8);
    if (W.free(hp.x, hp.z, 1)) {
      const g = new THREE.Group();
      for (const [x, scarf] of [[-0.75, '#ff7fa3'], [0.75, '#3f7bf0']]) {
        g.add(at(ball(0.62, '#ffffff', 14), x, 0.55, 0));
        g.add(at(ball(0.44, '#ffffff', 14), x, 1.32, 0));
        g.add(at(ball(0.32, '#ffffff', 14), x, 1.9, 0));
        g.add(at(mesh(new THREE.TorusGeometry(0.3, 0.07, 6, 14).rotateX(Math.PI / 2), mat(scarf)), x, 1.66, 0));
        const nose = mesh(new THREE.ConeGeometry(0.05, 0.26, 8), mat('#ff8a3c'));
        nose.rotation.x = Math.PI / 2;
        g.add(at(nose, x, 1.9, 0.34));
        for (const ex of [-0.1, 0.1]) g.add(at(ball(0.035, C.ink, 6), x + ex, 1.98, 0.29));
      }
      const arm = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.0, 5), mat('#6a4a36'));
      arm.rotation.z = Math.PI / 2;
      g.add(at(arm, 0, 1.35, 0.1));
      const heart = mesh(new THREE.ShapeGeometry(heartShape(0.18)), mat('#ff5f8f', { side: THREE.DoubleSide }));
      heart.rotation.z = Math.PI;
      g.add(at(heart, 0, 2.3, 0));
      g.position.set(hp.x, 0, hp.z);
      g.rotation.y = T.yaw(W.S(42)) + Math.PI / 2;
      W.add(g);
    }
    boards(W, [[90, 'Go Roji!', '#ff7fa3', -1], [170, 'Go Homama!', C.blue, -1], [260, 'Cosy!', '#c7a6ff', 1]]);
    hills(W, ['#dfe8ff', '#cfdcff', '#e8efff']);
    // Stars and a moon
    const starGeo = new THREE.BufferGeometry();
    const sp = [];
    const r = rng(3);
    for (let i = 0; i < 500; i++) {
      const a = r() * Math.PI * 2;
      const el = 0.12 + r() * 1.2;
      sp.push(Math.cos(a) * Math.cos(el) * 240, Math.sin(el) * 240, Math.sin(a) * Math.cos(el) * 240);
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, fog: false }));
    W.add(stars);
    W.keep.push(stars);
    const moon = new THREE.Mesh(new THREE.CircleGeometry(9, 28), new THREE.MeshBasicMaterial({ color: '#f6f2d8', fog: false }));
    moon.position.set(120, 80, -150);
    moon.lookAt(0, 0, 0);
    W.add(moon);
    W.keep.push(moon);
    // Falling snow round the camera
    const N = 900;
    const fg = new THREE.BufferGeometry();
    const fp = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      fp[i * 3] = (r() - 0.5) * 60;
      fp[i * 3 + 1] = r() * 18;
      fp[i * 3 + 2] = (r() - 0.5) * 60;
    }
    fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    const flakes = new THREE.Points(fg, new THREE.PointsMaterial({ color: '#ffffff', size: 0.16, transparent: true, opacity: 0.85, depthWrite: false }));
    flakes.frustumCulled = false;
    W.add(flakes);
    W.keep.push(flakes);
    W.ups.push((dt, t, st) => {
      const c = st.cam;
      if (!c) return;
      for (let i = 0; i < N; i++) {
        let y = fp[i * 3 + 1] - dt * (1.2 + (i % 5) * 0.2);
        if (y < 0) y += 18;
        fp[i * 3 + 1] = y;
        fp[i * 3] += Math.sin(t + i) * dt * 0.3;
      }
      flakes.position.set(Math.round(c.x / 30) * 30, 0, Math.round(c.z / 30) * 30);
      fg.attributes.position.needsUpdate = true;
    });
  },
};

export const THEMES = { meadow, candy, seaside, snow };
