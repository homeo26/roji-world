import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mat, mesh, canvasTexture, roundRect, FONT, rng, clamp } from '../../util.js';
import * as K from '../riding/kit.js';
import { makeLoop, bends, ribbon, asphaltMaterial, kerbMaterial, checkerMaterial, tyreStacks, waveFlags, gantry, startSequence } from '../../places/karting/track.js';
import { C, rbox, cyl, at, grandstand, podium, bannerBoard } from '../../places/karting/scenery.js';
import { smooth, makePath, wrap, straightest } from './path.js';
import { THEMES } from './themes.js';

// One track's world: the road, its soft bumpers, boost pads, ramps, item boxes, coins, the risky
// shortcut, the start gantry, the stand and the podium, plus the theme's scenery. Everything static
// is merged into a few meshes; the moving parts are instanced.

const RAMP_LEN = 3.6;
const RAMP_H = 0.95;

export function buildWorld(ctx, def) {
  const theme = THEMES[def.theme];
  const T = makeLoop(smooth(def.ctrl, 2), 900);
  const L = T.L;
  const hw = def.hw || 5;
  const LIM = hw - 0.45;
  const START = T.mod(def.start);
  const S = (p) => T.mod(START + p);
  const group = new THREE.Group();
  const keep = [];
  const ups = [];
  const add = (...o) => (group.add(...o), o[0]);
  const tmp = new THREE.Vector3();
  const R = rng(def.id.length * 7 + 3);
  const W = { def, theme, T, L, hw, LIM, START, S, group, keep, ups, add, R, wrap: (a, b) => wrap(a, b, L) };

  // ---------------------------------------------------------------- features (snapped to straights)
  const snap = (s) => T.mod(straightest(T, (p) => T.mod(p), s));
  W.pads = def.pads.map((s) => ({ s: snap(s), d: 0, len: 3.4 }));
  W.pads.forEach((q, i) => (q.d = [2.2, -2.0, 1.8, -2.2][i % 4]));
  W.ramps = (def.ramps || []).map((r) => {
    const s1 = snap(r.s);
    return { s0: T.mod(s1 - RAMP_LEN), s1, h: RAMP_H, gap: r.gap ? [s1, T.mod(s1 + r.gap)] : null };
  });
  W.rows = def.rows.map((s) => snap(s));

  // ---------------------------------------------------------------- shortcut
  let sc = null;
  if (def.shortcut) {
    const d0 = def.shortcut;
    const sA = T.mod(d0.s);
    const sB = T.mod(d0.s + d0.len);
    const side = Math.sign(T.bend(T.mod(d0.s + d0.len / 2), 10)) || 1;
    const P0 = T.at(sA, side * (hw - 1.0));
    const P3 = T.at(sB, side * (hw - 1.0));
    const chord = P0.distanceTo(P3);
    const t0 = new THREE.Vector3(Math.sin(T.yaw(sA)), 0, Math.cos(T.yaw(sA)));
    const t3 = new THREE.Vector3(Math.sin(T.yaw(sB)), 0, Math.cos(T.yaw(sB)));
    const P1 = P0.clone().addScaledVector(t0, chord * 0.32);
    const P2 = P3.clone().addScaledVector(t3, -chord * 0.32);
    const pts = [];
    for (let i = 0; i <= 18; i++) {
      const u = i / 18;
      const a = (1 - u) ** 3;
      const b = 3 * (1 - u) ** 2 * u;
      const c = 3 * (1 - u) * u * u;
      const e = u ** 3;
      pts.push([P0.x * a + P1.x * b + P2.x * c + P3.x * e, P0.z * a + P1.z * b + P2.z * c + P3.z * e]);
    }
    const P = makePath(pts);
    // Which side of the path the cut-off bend lies on
    const mid = T.at(T.mod(sA + d0.len / 2), 0);
    const arcSide = Math.sign(P.project(mid.x, mid.z).d) || 1;
    // Where the shortcut passes through the bumper line: gaps in the bumpers there
    const gapsOf = (u0, u1) => {
      let a = Infinity;
      let b = -Infinity;
      for (let u = u0; u <= u1; u += 0.01) {
        for (const e of [-(d0.hw + 0.5), 0, d0.hw + 0.5]) {
          const q = P.at(u * P.L, e, tmp);
          const pr = T.project(q.x, q.z);
          if (Math.abs(pr.d) < hw + 1.4 && Math.sign(pr.d) === side) {
            const w = wrap(pr.s, sA, L);
            a = Math.min(a, w);
            b = Math.max(b, w);
          }
        }
      }
      return a < b ? [T.mod(sA + a - 0.6), T.mod(sA + b + 0.6)] : null;
    };
    sc = { ...d0, sA, sB, side, P, arc: wrap(sB, sA, L), arcSide, hwb: d0.hw, gaps: [gapsOf(0, 0.5), gapsOf(0.5, 1)].filter(Boolean) };
  }
  W.sc = sc;
  const inGap = (s, side) => {
    if (sc && side === sc.side) for (const [a, b] of sc.gaps) if (wrap(s, a, L) >= 0 && wrap(s, b, L) <= 0) return true;
    for (const r of W.ramps) if (r.gap && wrap(s, r.gap[0], L) >= -0.4 && wrap(s, r.gap[1], L) <= 0.4) return true;
    return false;
  };
  W.inGap = inGap;

  // ---------------------------------------------------------------- ground and road
  const ground = mesh(new THREE.CircleGeometry(theme.groundR || 280, 48), mat(theme.ground, { rough: 1 }), { cast: false });
  ground.rotation.x = -Math.PI / 2;
  add(ground);
  const roadMat = asphaltMaterial({ base: theme.road });
  // The road in pieces round the ramp gaps (and a plank boardwalk where the theme has one)
  const cuts = [];
  for (const r of W.ramps) if (r.gap) cuts.push([wrap(r.gap[0], START, L), wrap(r.gap[1], START, L)]);
  const walk = def.boardwalk ? [wrap(T.mod(def.boardwalk[0]), START, L), wrap(T.mod(def.boardwalk[1]), START, L)] : null;
  const pieces = [];
  let from = -L / 2;
  for (const [a, b] of cuts.sort((x, y) => x[0] - y[0])) {
    pieces.push([from, a]);
    from = b;
  }
  pieces.push([from, L / 2]);
  const roadGeos = [];
  const walkGeos = [];
  for (const [a, b] of pieces) {
    if (walk && b > walk[0] && a < walk[1]) {
      if (walk[0] > a) roadGeos.push(ribbon(T, START + a, START + walk[0], -hw, hw, 0.02, { step: 0.6, vLen: 6 }));
      walkGeos.push(ribbon(T, START + Math.max(a, walk[0]), START + Math.min(b, walk[1]), -hw, hw, 0.025, { step: 0.6, vLen: 3 }));
      if (walk[1] < b) roadGeos.push(ribbon(T, START + walk[1], START + b, -hw, hw, 0.02, { step: 0.6, vLen: 6 }));
    } else roadGeos.push(ribbon(T, START + a, START + b, -hw, hw, 0.02, { step: 0.6, vLen: 6 }));
  }
  add(mesh(mergeGeometries(roadGeos), roadMat, { cast: false }));
  if (walkGeos.length) add(mesh(mergeGeometries(walkGeos), planksMaterial(theme.planks || '#d2a06a'), { cast: false }));
  const kerbM = kerbMaterial(...(theme.kerb || ['#ef5b6f', '#fffaf4']));
  const corners = bends(T, 0.035, 2);
  const kerbGeos = [];
  for (const [a, b] of corners) {
    kerbGeos.push(ribbon(T, a, b, hw - 0.15, hw + 0.25, 0.03, { step: 0.5, vLen: 2 }));
    kerbGeos.push(ribbon(T, a, b, -hw + 0.15, -hw - 0.25, 0.03, { step: 0.5, vLen: 2 }));
  }
  if (kerbGeos.length) add(mesh(mergeGeometries(kerbGeos), kerbM, { cast: false }));
  add(mesh(ribbon(T, START - 0.5, START + 0.5, -hw + 0.2, hw - 0.2, 0.03, { step: 1, vLen: 1 }), checkerMaterial(20, 2), { cast: false }));
  W.grid = [
    { p: -5, d: 2.2 },
    { p: -5, d: -2.2 },
    { p: -10.5, d: 2.2 },
    { p: -10.5, d: -2.2 },
    { p: -16, d: 2.2 },
    { p: -16, d: -2.2 },
  ];
  for (const gp of W.grid) {
    const p = T.at(S(gp.p + 1.2), gp.d);
    add(at(rbox(1.6, 0.012, 0.12, C.cream, 0.01), p.x, 0.035, p.z, T.yaw(S(gp.p))));
  }

  // ---------------------------------------------------------------- soft bumpers (one draw call)
  const SEG = 2.5;
  const nSeg = Math.floor(L / SEG);
  const bumperGeo = new THREE.CapsuleGeometry(0.28, SEG - 0.62, 2, 6);
  bumperGeo.rotateX(Math.PI / 2);
  const bumpers = new THREE.InstancedMesh(bumperGeo, mat('#ffffff', { rough: 0.6 }), nSeg * 2);
  bumpers.castShadow = true;
  bumpers.receiveShadow = true;
  const bc = theme.bumpers || [[C.rose, C.cream], [C.sky, C.cream]];
  const squish = new Float32Array(nSeg * 2);
  const hidden = new Uint8Array(nSeg * 2);
  const q4 = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const m4 = new THREE.Matrix4();
  const v4 = new THREE.Vector3();
  const s4 = new THREE.Vector3();
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const bumpMat = (i, k = 0) => {
    if (hidden[i]) return ZERO;
    const side = i < nSeg ? 1 : -1;
    const s = ((i % nSeg) + 0.5) * SEG;
    const p = T.at(s, side * (hw + 0.55), tmp);
    q4.setFromAxisAngle(UP, T.yaw(s));
    return m4.compose(v4.set(p.x, 0.3 - k * 0.08, p.z), q4, s4.set(1 + k * 0.35, 1 - k * 0.35, 1));
  };
  for (let i = 0; i < nSeg * 2; i++) {
    const side = i < nSeg ? 1 : -1;
    const s = ((i % nSeg) + 0.5) * SEG;
    if (inGap(s, side) || inGap(s - SEG * 0.4, side) || inGap(s + SEG * 0.4, side)) hidden[i] = 1;
    bumpers.setMatrixAt(i, bumpMat(i));
    bumpers.setColorAt(i, new THREE.Color(bc[side > 0 ? 0 : 1][(i % nSeg) % 2]));
  }
  add(bumpers);
  keep.push(bumpers);
  const squishing = new Set();
  W.bumpAt = (s, side) => {
    const j = Math.floor(T.mod(s) / SEG) % nSeg;
    const i = side > 0 ? j : nSeg + j;
    squish[i] = 1;
    squishing.add(i);
  };

  // Tyre walls on the outside of the bends
  const tyres = [];
  const tops = theme.tyreTops || [C.rose, C.cream, C.sky, C.sun, C.mint];
  let ti = 0;
  for (const [a, b, sg] of corners) {
    if (b - a < 8) continue;
    for (let s = a + 1; s < b - 1; s += 1.15) {
      if (Math.abs(T.bend(s)) < 0.05) continue;
      if (inGap(s, -sg)) continue;
      const p = T.at(s, -sg * (hw + 1.5));
      if (T.dist(p.x, p.z) < hw + 1.2) continue;
      tyres.push({ x: p.x, z: p.z, n: 2, top: tops[ti++ % tops.length] });
    }
  }
  if (tyres.length) {
    const ts = add(tyreStacks(tyres, { segs: [5, 9] }));
    ts.castShadow = false;
  }

  // ---------------------------------------------------------------- boost pads
  const padTex = canvasTexture(128, 128, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, '#ff9a3c');
    gr.addColorStop(0.5, '#ffd166');
    gr.addColorStop(1, '#ff9a3c');
    c.fillStyle = gr;
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#fffaf4';
    for (const y of [h * 0.12, h * 0.62]) {
      c.beginPath();
      c.moveTo(w * 0.16, y + h * 0.3);
      c.lineTo(w * 0.5, y);
      c.lineTo(w * 0.84, y + h * 0.3);
      c.lineTo(w * 0.68, y + h * 0.3);
      c.lineTo(w * 0.5, y + h * 0.14);
      c.lineTo(w * 0.32, y + h * 0.3);
      c.closePath();
      c.fill();
    }
  });
  padTex.wrapS = padTex.wrapT = THREE.RepeatWrapping;
  const pads = mesh(mergeGeometries(W.pads.map((q) => ribbon(T, q.s, q.s + q.len, q.d - 1.4, q.d + 1.4, 0.04, { step: 0.4, vLen: 1.7 }))), new THREE.MeshBasicMaterial({ map: padTex }), { cast: false });
  add(pads);
  keep.push(pads);
  ups.push((dt) => (padTex.offset.y -= dt * 1.6));

  // ---------------------------------------------------------------- ramps (and the creek under a jump)
  if (W.ramps.length) {
    const rampTex = canvasTexture(64, 128, (c, w, h) => {
      c.fillStyle = '#ff8fb1';
      c.fillRect(0, 0, w, h);
      c.fillStyle = '#fffaf4';
      for (let k = 0; k < 4; k++) {
        c.beginPath();
        c.moveTo(0, k * 32 + 22);
        c.lineTo(w / 2, k * 32 + 6);
        c.lineTo(w, k * 32 + 22);
        c.lineTo(w, k * 32 + 30);
        c.lineTo(w / 2, k * 32 + 14);
        c.lineTo(0, k * 32 + 30);
        c.fill();
      }
    });
    rampTex.wrapS = rampTex.wrapT = THREE.RepeatWrapping;
    const rg = [];
    for (const r of W.ramps) rg.push(rampGeo(T, r.s0, r.s1, hw - 0.3, r.h));
    add(mesh(mergeGeometries(rg), new THREE.MeshStandardMaterial({ map: rampTex, roughness: 0.6 }), { cast: true }));
    for (const r of W.ramps) {
      // Little striped posts at both ends of the ramp lip
      for (const s of [-1, 1]) {
        const p = T.at(r.s1, s * (hw - 0.1));
        add(at(cyl(0.09, 0.11, 1.5, C.cream, 10), p.x, 0.75, p.z));
        add(at(K.ball(0.16, theme.accent || C.rose, undefined, 12), p.x, 1.58, p.z));
      }
      if (!r.gap) continue;
      const g0 = T.at(r.gap[0], 0);
      const g1 = T.at(r.gap[1], 0);
      const mid = g0.clone().lerp(g1, 0.5);
      const len = g0.distanceTo(g1);
      const yaw = T.yaw(T.mod(r.gap[0] + len / 2));
      const river = theme.river || '#5db8d8';
      const creek = mesh(new THREE.PlaneGeometry(90, len + 1.2), new THREE.MeshStandardMaterial({ color: river, roughness: 0.25, metalness: 0.1, emissive: river, emissiveIntensity: 0.12 }), { cast: false });
      creek.rotation.set(-Math.PI / 2, 0, yaw);
      creek.position.set(mid.x, 0.015, mid.z);
      add(creek);
      // Soft banks along the creek
      for (const k of [-1, 1]) {
        const bank = mesh(new THREE.CapsuleGeometry(0.22, 90, 2, 6).rotateZ(Math.PI / 2), mat(theme.bank || '#fffaf4', { rough: 0.8 }), { cast: false });
        bank.position.set(mid.x + Math.sin(yaw) * k * (len / 2 + 0.5), 0.06, mid.z + Math.cos(yaw) * k * (len / 2 + 0.5));
        bank.rotation.y = yaw;
        add(bank);
      }
      r.creek = { yaw, mid };
    }
  }

  // ---------------------------------------------------------------- item boxes (instanced)
  const boxes = [];
  for (const s of W.rows) for (const d of [-3.4, -1.15, 1.15, 3.4]) boxes.push({ s, d, x: 0, z: 0, off: 0, ph: boxes.length * 0.7 });
  if (sc) {
    for (const u of [0.5]) {
      for (const e of [-0.7, 0.7]) {
        const q = sc.P.at(u * sc.P.L, e);
        boxes.push({ s: -1, d: 0, x: q.x, z: q.z, off: 0, ph: boxes.length * 0.7, branch: true });
      }
    }
  }
  for (const b of boxes) {
    if (b.branch) continue;
    const p = T.at(b.s, b.d);
    b.x = p.x;
    b.z = p.z;
  }
  const boxTex = canvasTexture(128, 128, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#ff8fb1');
    gr.addColorStop(0.35, '#ffd166');
    gr.addColorStop(0.7, '#7fd3a7');
    gr.addColorStop(1, '#6fb8ff');
    c.fillStyle = gr;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#fffaf4';
    c.lineWidth = 10;
    roundRect(c, 8, 8, w - 16, h - 16, 20);
    c.stroke();
    c.fillStyle = '#ffffff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${h * 0.62}px ${FONT}`;
    c.fillText('?', w / 2, h / 2 + 6);
  });
  const boxIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), new THREE.MeshStandardMaterial({ map: boxTex, roughness: 0.4, emissive: '#ffffff', emissiveMap: boxTex, emissiveIntensity: theme.night ? 0.7 : 0.35 }), boxes.length);
  boxIM.castShadow = true;
  add(boxIM);
  keep.push(boxIM);
  W.boxes = boxes;

  // ---------------------------------------------------------------- coins (instanced)
  const coins = [];
  for (const c of def.coins || []) for (let i = 0; i < c.n; i++) {
    const s = T.mod(c.s + i * 2.2);
    const p = T.at(s, c.d);
    coins.push({ x: p.x, z: p.z, off: 0, ph: coins.length * 0.5 });
  }
  if (sc) for (let i = 1; i <= 5; i++) {
    const q = sc.P.at((i / 6.5 + 0.08) * sc.P.L, 0);
    coins.push({ x: q.x, z: q.z, off: 0, ph: coins.length * 0.5, branch: true });
  }
  const coinGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.08, 16);
  coinGeo.rotateX(Math.PI / 2);
  const coinIM = new THREE.InstancedMesh(coinGeo, new THREE.MeshStandardMaterial({ color: '#ffcf4a', roughness: 0.3, metalness: 0.5, emissive: '#ffb020', emissiveIntensity: theme.night ? 0.6 : 0.25 }), Math.max(1, coins.length));
  coinIM.castShadow = false;
  add(coinIM);
  keep.push(coinIM);
  W.coins = coins;

  // ---------------------------------------------------------------- the shortcut path
  if (sc) buildShortcut(W, sc, theme);

  // ---------------------------------------------------------------- start gantry, stand, podium
  const sp = T.at(START, 0);
  const syaw = T.yaw(START);
  const gan = gantry({ span: hw * 2 + 1.6, height: 4.6, text: theme.banner || 'Roji World Karting', lamps: 5, accent: theme.accent || '#ef5b6f' });
  gan.group.scale.setScalar(1.15);
  gan.group.position.set(sp.x, 0, sp.z);
  gan.group.rotation.y = syaw + Math.PI;
  add(gan.group);
  keep.push(gan.lamps);
  W.gantry = gan;
  const right = (s, d) => T.at(s, -d);
  const left = (s, d) => T.at(s, d);
  W.left = left;
  W.right = right;
  // The stand on the outside of the main straight
  W.standS = S(theme.standAt ?? 24);
  const stand = grandstand({ w: theme.standW || 12, tiers: 3, roof: 3.4, colors: theme.seats });
  const stp = right(W.standS, hw + 3.2);
  stand.group.position.set(stp.x, 0, stp.z);
  stand.group.rotation.y = T.yaw(W.standS) + Math.PI / 2;
  add(stand.group);
  stand.group.add(at(bannerBoard(def.name, 'Kart Race', { w: 8, h: 1.4 }), 0, 4.4, stand.back - 0.1));
  const fanR = rng(12 + def.id.length);
  const fans = [];
  const kinds = ['cheer', 'wave', 'flag', 'clap', 'cheer', 'flag', 'wave'];
  const flagCols = [C.sun, C.rose, C.sky, C.mint, C.pink];
  stand.group.updateMatrixWorld(true);
  let fi = 0;
  stand.rows.forEach((row, ri) => {
    for (let x = -(theme.standW || 12) / 2 + 0.8 + (ri % 2) * 1.1; x < (theme.standW || 12) / 2 - 0.4; x += 2.6 + fanR() * 0.6) {
      const kid = ctx.makeKid(K.randomLook(fanR, fi));
      const lp = new THREE.Vector3(x, row.top, row.z - 0.12).applyMatrix4(stand.group.matrixWorld);
      kid.root.position.copy(lp);
      kid.root.rotation.y = stand.group.rotation.y + (fanR() - 0.5) * 0.4;
      K.poseFan(kid, kinds[fi % kinds.length], flagCols[fi % flagCols.length]);
      if (theme.night) kid.root.traverse((o) => o.isMesh && o.material.color && o.material.map && (o.material = mat('#' + o.material.color.getHexString(), { rough: 0.45 })));
      else kid.root.traverse((o) => o.isMesh && o.material.map && o.material.color && (o.material = mat('#' + o.material.color.getHexString(), { rough: 0.45 })));
      fans.push({ kid });
      fi++;
    }
  });
  const crowd = K.makeCrowd(fans);
  crowd.mesh.castShadow = false; // under the stand's roof
  add(crowd.mesh);
  keep.push(crowd.mesh);
  W.crowd = crowd;
  // Podium in the infield by the line
  const PODIUM_S = S(theme.podiumAt ?? 46);
  const pdp = left(PODIUM_S, hw + 9);
  const pod = podium(1.2);
  const podYaw = T.yaw(PODIUM_S) - Math.PI / 2;
  pod.group.position.set(pdp.x, 0, pdp.z);
  pod.group.rotation.y = podYaw;
  add(pod.group);
  const winBoard = bannerBoard('Winners', def.name, { w: 4.2, h: 1.1 });
  winBoard.position.set(0, 2.6, -1.0);
  pod.group.add(winBoard);
  for (const s of [-1, 1]) pod.group.add(at(cyl(0.06, 0.06, 2.4, C.cream, 8), s * 1.6, 1.2, -1.05));
  W.pod = pod;
  W.podYaw = podYaw;
  W.pdp = pdp;
  // Flags along the straight
  const flagList = [];
  const checkList = [];
  for (let k = 0; k < 9; k++) {
    const s = S(-30 + k * 8);
    const p = left(s, hw + 1.8);
    add(at(cyl(0.05, 0.06, 3.4, C.cream, 8), p.x, 1.7, p.z));
    (k % 3 === 1 ? checkList : flagList).push({ x: p.x, y: 3.0, z: p.z, yaw: T.yaw(s) + Math.PI, color: (theme.flags || [C.rose, C.sun, C.sky, C.mint, C.lilac])[k % 5] });
  }
  const flagsA = waveFlags(flagList);
  const flagsB = waveFlags(checkList, { checker: true });
  add(flagsA.mesh, flagsB.mesh);
  keep.push(flagsA.mesh, flagsB.mesh);
  ups.push((dt, t) => {
    crowd.update(dt, t);
    flagsA.update(t);
    flagsB.update(t);
  });

  // Where scenery may not grow
  W.keepOut = [
    [stp.x, stp.z, 11],
    [pdp.x, pdp.z, 6],
  ];
  W.free = (x, z, margin = 2.5) => {
    if (T.dist(x, z) < hw + margin) return false;
    for (const [kx, kz, r] of W.keepOut) if (Math.hypot(x - kx, z - kz) < r) return false;
    if (sc) {
      const pr = sc.P.project(x, z);
      if (pr.u > 0.001 && pr.u < 0.999 && Math.abs(pr.d) < sc.hwb + margin + (sc.water ? sc.waterW : 0)) return false;
      if (sc.poly && inPoly(sc.poly, x, z)) return false;
    }
    return true;
  };

  // ---------------------------------------------------------------- theme scenery
  const envSet = theme.build(W, ctx) || {};
  W.env = envSet;

  // Static scenery becomes a few vertex-coloured meshes
  K.bakeVC(group, keep, { emissive: 'keep' });

  // ---------------------------------------------------------------- per frame
  const E = new THREE.Euler();
  const p4 = new THREE.Vector3();
  W.update = (dt, t, st) => {
    for (const f of ups) f(dt, t, st);
    for (const i of squishing) {
      squish[i] = Math.max(0, squish[i] - dt * 2.4);
      const k = squish[i] * (0.6 + 0.4 * Math.cos((1 - squish[i]) * 14));
      bumpers.setMatrixAt(i, bumpMat(i, k));
      if (squish[i] <= 0) squishing.delete(i);
    }
    if (squishing.size) bumpers.instanceMatrix.needsUpdate = true;
    boxes.forEach((b, i) => {
      b.off -= dt;
      const k = b.off <= 0 ? clamp(-b.off * 3, 0, 1) : 0;
      q4.setFromEuler(E.set(0.5, t * 1.6 + b.ph, 0.6));
      s4.setScalar(Math.max(0.0001, k * (b.hide ? 0 : 1)));
      p4.set(b.x, 1.0 + Math.sin(t * 2.4 + b.ph) * 0.12, b.z);
      boxIM.setMatrixAt(i, m4.compose(p4, q4, s4));
    });
    boxIM.instanceMatrix.needsUpdate = true;
    coins.forEach((c, i) => {
      c.off -= dt;
      const k = c.off <= 0 ? clamp(-c.off * 3, 0, 1) : 0;
      q4.setFromEuler(E.set(0, t * 3 + c.ph, 0));
      s4.setScalar(Math.max(0.0001, k));
      p4.set(c.x, 0.62 + Math.sin(t * 3 + c.ph) * 0.08, c.z);
      coinIM.setMatrixAt(i, m4.compose(p4, q4, s4));
    });
    coinIM.instanceMatrix.needsUpdate = true;
    if (st.phase === 'intro') {
      const [red, green] = startSequence(st.introT - 3.0);
      gan.setLights(red, green);
    } else gan.setLights(0, st.raceT < 2);
  };

  // ---------------------------------------------------------------- queries used by the karts
  // Height of the road surface at (s, d) on the main road: the ramps rise to their lip
  W.rampAt = (s, d) => {
    if (Math.abs(d) > hw - 0.2) return null;
    for (const r of W.ramps) {
      const k = wrap(s, r.s0, L) / RAMP_LEN;
      if (k >= 0 && k <= 1) return { r, y: k * r.h, k };
    }
    return null;
  };
  W.gapAt = (s) => {
    for (const r of W.ramps) if (r.gap && wrap(s, r.gap[0], L) >= -0.2 && wrap(s, r.gap[1], L) <= 0.2) return r;
    return null;
  };
  W.padAt = (s, d) => {
    for (const q of W.pads) {
      const ds = wrap(s, q.s, L);
      if (ds > 0 && ds < q.len && Math.abs(d - q.d) < 1.6) return q;
    }
    return null;
  };

  W.dispose = () => {
    group.removeFromParent();
    group.traverse((o) => {
      o.geometry?.dispose?.();
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of ms) {
        if (m.userData.shared) continue; // the number plates are the town's too (its canvas is gone once uploaded)
        for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
        m.dispose?.();
      }
    });
    envSet.dispose?.();
  };
  return W;
}

// A wedge across the road from s0 (flat) to s1 (the lip, height h)
function rampGeo(T, s0, s1, half, h) {
  const n = 6;
  const pos = [];
  const uv = [];
  const idx = [];
  const a = new THREE.Vector3();
  const len = ((s1 - s0) % T.L + T.L) % T.L;
  for (let i = 0; i <= n; i++) {
    const s = s0 + (len * i) / n;
    const y = 0.03 + (h * i) / n;
    T.at(s, -half, a);
    pos.push(a.x, y, a.z);
    T.at(s, half, a);
    pos.push(a.x, y, a.z);
    uv.push(0, (i / n) * 1.4, 1, (i / n) * 1.4);
  }
  for (let i = 0; i < n; i++) {
    const p = i * 2;
    idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
  }
  // The lip face and the two sides
  const top0 = n * 2;
  const base = pos.length / 3;
  T.at(s0 + len, -half, a);
  pos.push(a.x, 0.02, a.z);
  T.at(s0 + len, half, a);
  pos.push(a.x, 0.02, a.z);
  uv.push(0, 0, 1, 0);
  idx.push(top0, base, top0 + 1, top0 + 1, base, base + 1);
  for (const [side, col] of [[-half, 0], [half, 1]]) {
    const b2 = pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const s = s0 + (len * i) / n;
      T.at(s, side, a);
      pos.push(a.x, 0.02, a.z, a.x, 0.03 + (h * i) / n, a.z);
      uv.push(0, 0, 0, 0);
    }
    for (let i = 0; i < n; i++) {
      const p = b2 + i * 2;
      if (col) idx.push(p, p + 2, p + 1, p + 1, p + 2, p + 3);
      else idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Faces may come out facing down depending on the road direction: flip if so
  if (g.attributes.normal.getY(2) < 0) {
    const ix = g.index.array;
    for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
    g.computeVertexNormals();
  }
  return g;
}

export function planksMaterial(base = '#d2a06a') {
  const tex = canvasTexture(128, 128, (c, w, h) => {
    const col = new THREE.Color(base);
    for (let i = 0; i < 8; i++) {
      const k = 0.92 + ((i * 37) % 11) / 80;
      c.fillStyle = '#' + col.clone().multiplyScalar(k).getHexString();
      c.fillRect(0, (i * h) / 8, w, h / 8 - 2);
      c.fillStyle = 'rgba(80,50,30,0.35)';
      c.fillRect(0, ((i + 1) * h) / 8 - 2, w, 2);
      c.fillStyle = 'rgba(80,50,30,0.5)';
      for (const x of [0.08, 0.92]) {
        c.beginPath();
        c.arc(w * x, (i * h) / 8 + h / 16, 1.6, 0, Math.PI * 2);
        c.fill();
      }
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
}

export function inPoly(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

// The narrow path of the shortcut over water (a pond, a chocolate river, the lagoon or the frozen pond)
function buildShortcut(W, sc, theme) {
  const { T, hw, add } = W;
  const P = sc.P;
  const look = theme.shortcut || {};
  // Water between the cut-off bend and the path, and a strip beyond the path on the other side
  const poly = [];
  const n = 40;
  for (let i = 0; i <= n; i++) {
    const s = sc.sA + (sc.arc * i) / n;
    const q = T.at(s, sc.side * (hw + 1.3));
    poly.push([q.x, q.z]);
  }
  for (let i = n; i >= 0; i--) {
    const u = i / n;
    const taper = Math.sin(Math.PI * u) ** 0.6;
    const q = P.at(u * P.L, -sc.arcSide * (sc.hwb + 0.4 + 4.2 * taper));
    poly.push([q.x, q.z]);
  }
  sc.poly = poly;
  sc.water = true;
  sc.waterW = 4.5;
  const shape = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
  const wg = new THREE.ShapeGeometry(shape, 1);
  wg.rotateX(-Math.PI / 2);
  const wcol = look.water || '#6cc6e0';
  const water = mesh(wg, new THREE.MeshStandardMaterial({ color: wcol, roughness: look.ice ? 0.15 : 0.2, metalness: 0.05, emissive: wcol, emissiveIntensity: theme.night ? 0.25 : 0.1 }), { cast: false });
  water.position.y = 0.012;
  add(water);
  // A soft rim round the water
  const rimPts = poly.map(([x, z]) => new THREE.Vector3(x, 0.05, z));
  rimPts.push(rimPts[0].clone());
  const rim = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rimPts, true), 160, 0.18, 5, true), mat(look.rim || '#fffaf4', { rough: 0.8 }), { cast: false });
  add(rim);
  // The path itself, a little raised over the water
  const pathMat = look.planks ? planksMaterial(look.planks) : new THREE.MeshStandardMaterial({ map: look.tex?.() || null, color: look.tex ? '#ffffff' : look.path || '#e9d8b8', roughness: 0.8 });
  const pg = ribbon(P, 0, P.L, -sc.hwb, sc.hwb, 0.16, { step: 0.4, vLen: 2.2 });
  add(mesh(pg, pathMat, { cast: false }));
  // Edge beams along both sides of the path
  const beamCol = look.beam || '#b07a4a';
  for (const e of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 30; i++) pts.push(P.at((i / 30) * P.L, e * (sc.hwb + 0.05)).setY(0.12));
    add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.09, 5), mat(beamCol, { rough: 0.8 }), { cast: false }));
  }
  // Posts under the path every few metres
  if (look.posts !== false) {
    for (let s = 1.5; s < P.L - 1; s += 3.2) {
      for (const e of [-1, 1]) {
        const q = P.at(s, e * (sc.hwb + 0.1));
        add(at(cyl(0.11, 0.13, 0.7, beamCol, 8), q.x, -0.1, q.z));
      }
    }
  }
  // A sign at the entrance
  const sp = P.at(1.2, sc.arcSide * (sc.hwb + 0.9));
  const sign = new THREE.Group();
  sign.add(at(cyl(0.06, 0.07, 1.5, C.wood, 8), 0, 0.75, 0));
  sign.add(at(K.painted(1.5, 0.5, 96, (c, w, h) => {
    c.fillStyle = '#fffaf4';
    roundRect(c, 2, 2, w - 4, h - 4, h * 0.3);
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = theme.accent || C.rose;
    c.stroke();
    c.fillStyle = C.ink;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${Math.round(h * 0.42)}px ${FONT}`;
    c.fillText(sc.name, w / 2, h / 2 + 2);
  }), 0, 1.6, 0.05));
  sign.position.set(sp.x, 0, sp.z);
  sign.rotation.y = P.yaw(1.2) + Math.PI;
  add(sign);
}
