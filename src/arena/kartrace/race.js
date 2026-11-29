import * as THREE from 'three';
import { mat, mesh, canvasTexture, roundRect, FONT, rng, damp, dampAngle, clamp, lerp, easeInOut } from '../../util.js';
import * as K from '../riding/kit.js';
import { startSequence } from '../../places/karting/track.js';
import { makeKart, addHelmet } from '../../places/karting/kart.js';
import { trophy } from '../../places/karting/scenery.js';
import { round, rank, Track } from '../races/together.js';
import { inPoly } from './world.js';
import { buildWorld } from './world.js';
import { Items, ITEMS, rollItem } from './items.js';

// One race on one track: six karts (or one in a time trial), the road physics in fixed sub-steps (so it
// drives the same at 20 and 60 fps), drifting with mini turbos, ramps and tricks, the start boost,
// slipstream, coins, items, the computer drivers, the camera and, played together online, the other
// player's kart and the shared computer racers.

export const MAX = 14;
const H = 1 / 60;
const GRAV = 20;
const GREEN = 3.0 + 5 * 0.55 + 0.6; // when the lights turn green, seconds into the intro (startSequence)
const TIME_CAP = 300;
export const KINDS = 'lllalllanllln'; // p x z yaw v turn slip spinA flags charge y scale held
const { r2, r3 } = round;

export const RIVALS = [
  { id: 'kai', name: 'Kai', color: '#3fbf7f', helmet: '#2e9a63', number: 3, base: 12.9, look: { id: 'kai', name: 'Kai', gender: 'boy', skin: '#c98f68', hair: '#141010', hairstyle: 'curly', outfit: 'tee-pants', top: '#3fbf7f', bottom: '#2c3e66', shoes: '#3b2b3f', accent: '#ffd166' } },
  { id: 'mina', name: 'Mina', color: '#a77bff', helmet: '#8b5cf6', number: 4, base: 12.7, look: { id: 'mina', name: 'Mina', gender: 'girl', skin: '#fbe6d8', hair: '#b5773d', hairstyle: 'bob', outfit: 'skirt', top: '#8b5cf6', bottom: '#c7a6ff', shoes: '#7a2e3a', accent: '#c7a6ff' } },
  { id: 'lulu', name: 'Lulu', color: '#ffc94d', helmet: '#f4b63a', number: 5, base: 12.6, look: { id: 'lulu', name: 'Lulu', gender: 'girl', skin: '#e3b08e', hair: '#7a4a26', hairstyle: 'ponytail', outfit: 'overalls', top: '#fff3df', bottom: '#ffc94d', shoes: '#ffffff', accent: '#ffd166' } },
  { id: 'sami', name: 'Sami', color: '#f08a5d', helmet: '#e5704a', number: 6, base: 12.5, look: { id: 'sami', name: 'Sami', gender: 'boy', skin: '#c98f68', hair: '#2a1a13', hairstyle: 'curly', outfit: 'tee-shorts', top: '#f08a5d', bottom: '#3f7bf0', shoes: '#e5484d', accent: '#ef5b6f' } },
];
export const KART_OF = { roji: { color: '#ff8fb1', helmet: '#ff7fa3', number: 1, tag: '#ef5b6f' }, homama: { color: '#5b9cf5', helmet: '#3f7bf0', number: 2, tag: '#3f7bf0' } };

// Stickers on the back of the seat, seen from the chase camera: Roji's "Dr. R" and Homama's heart for her
function sticker(kart, who) {
  const tex = canvasTexture(192, 112, (c, w, h) => {
    c.fillStyle = '#fffaf4';
    roundRect(c, 4, 4, w - 8, h - 8, 26);
    c.fill();
    c.lineWidth = 7;
    c.strokeStyle = who === 'roji' ? '#ef5b6f' : '#3f7bf0';
    c.stroke();
    if (who === 'roji') {
      // A little heart with a cross, then Dr. R
      c.fillStyle = '#ef5b6f';
      const hx = 42, hy = 58, r = 22;
      c.beginPath();
      c.moveTo(hx, hy + r * 0.9);
      c.bezierCurveTo(hx - r * 1.4, hy - r * 0.1, hx - r * 0.5, hy - r * 1.1, hx, hy - r * 0.35);
      c.bezierCurveTo(hx + r * 0.5, hy - r * 1.1, hx + r * 1.4, hy - r * 0.1, hx, hy + r * 0.9);
      c.fill();
      c.fillStyle = '#ffffff';
      c.fillRect(hx - 3, hy - 12, 6, 20);
      c.fillRect(hx - 10, hy - 5, 20, 6);
      c.fillStyle = '#3b2b3f';
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.font = `700 46px ${FONT}`;
      c.fillText('Dr. R', 72, 60);
    } else {
      c.fillStyle = '#ff5f8f';
      const hx = w / 2, hy = 58, r = 34;
      c.beginPath();
      c.moveTo(hx, hy + r * 0.9);
      c.bezierCurveTo(hx - r * 1.4, hy - r * 0.1, hx - r * 0.5, hy - r * 1.1, hx, hy - r * 0.35);
      c.bezierCurveTo(hx + r * 0.5, hy - r * 1.1, hx + r * 1.4, hy - r * 0.1, hx, hy + r * 0.9);
      c.fill();
      c.fillStyle = '#ffffff';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `700 34px ${FONT}`;
      c.fillText('R', hx, hy + 4);
    }
  });
  const m = mesh(new THREE.PlaneGeometry(0.44, 0.26), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }), { cast: false });
  m.position.set(0, 0.64, -0.68);
  m.rotation.set(0.16, Math.PI, 0);
  kart.body.add(m);
}

export function makeRacerModel(ctx, def, { live = false, ghost = false } = {}) {
  // The players' karts keep a turning steering wheel and front wheels; the others are baked whole
  const kart = makeKart({ color: def.color, number: def.number, flag: def.real ? '#ffd166' : '#fffaf4', live, shadowBlob: false });
  const kid = ctx.makeKid(def.real ? def.id : def.look);
  kart.seatKid(kid);
  addHelmet(kid, def.helmet);
  if (def.real && !ghost) sticker(kart, def.id);
  if (live) K.bakeLiveKid(kid);
  else {
    kid.update(0.016, 0, 0, 0, 0);
    kid.head.rotation.set(-0.08, 0, 0);
    K.bakeKid(kid);
    K.bakeVC(kart.body, [], { coarse: true });
    K.bakeVC(kart.root, [kart.body, kart.blob], { coarse: true });
  }
  if (ghost) {
    const gm = new THREE.MeshBasicMaterial({ color: '#d9ccff', transparent: true, opacity: 0.38, depthWrite: false });
    kart.root.traverse((o) => {
      if (!o.isMesh) return;
      o.material = gm;
      o.castShadow = false;
    });
  } else if (!def.real) {
    // Computer racers: a soft round shadow instead of shadow-casting parts (far fewer draw calls)
    kart.root.traverse((o) => o.isMesh && (o.castShadow = false));
    kart.root.add(kart.blob);
  } else {
    // The players: the kart, the torso and the head cast shadows; the small moving parts do not
    for (const p of [...kid.legs, ...kid.arms, ...kid.eyes, ...kid.tails.map((t) => t.pivot), kart.steer, ...kart.front]) p?.traverse((o) => o.isMesh && (o.castShadow = false));
  }
  return { kart, kid };
}

// opts: { def (track), mode: 'race' | 'trial', laps, index (race in a cup), grid (slot order), ghost, best }
// S: { hud, sfx, link, dbg, unlock... } the session's shared parts
export function createRace(ctx, S, opts) {
  const { scene, camera, input, fx, looks } = ctx;
  const { hud, sfx, link } = S;
  const def = opts.def;
  const trial = opts.mode === 'trial';
  const LAPS = opts.laps || 3;
  const W = buildWorld(ctx, def);
  scene.add(W.group);
  const { T, L, hw, LIM } = W;
  const Sp = W.S;
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const rand = rng((link?.inRoom ? link.seed : 0) + (opts.index || 0) * 977 + 13);
  const fxGroup = new THREE.Group();
  scene.add(fxGroup);
  const disposers = [];

  // ---------------------------------------------------------------- light and sky for the theme
  const E = W.theme.env || {};
  const envL = S.env;
  scene.background = new THREE.Color(E.sky || def.sky);
  scene.fog = new THREE.Fog(E.sky || def.sky, ...(E.fog || def.fog || [90, 260]));
  envL.hemi.color.set((E.hemi || ['#fff6ea'])[0]);
  envL.hemi.groundColor.set((E.hemi || ['#fff6ea', '#7fae74'])[1]);
  envL.hemi.intensity = 1.35 * (E.intensity ?? 1);
  envL.sun.color.set(E.sunColor || '#fff0d8');
  envL.sun.intensity = 2.5 * (E.intensity ?? 1);
  const sunOff = E.sun || [-11, 22, 12];

  // ---------------------------------------------------------------- sparks: one pool of tiny glowing bits
  const MAXS = 180;
  const sparkIM = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: '#ffffff' }), MAXS);
  sparkIM.frustumCulled = false;
  fxGroup.add(sparkIM);
  const sparks = Array.from({ length: MAXS }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 1, max: 1 }));
  let sparkNext = 0;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < MAXS; i++) {
    sparkIM.setMatrixAt(i, zero);
    sparkIM.setColorAt(i, new THREE.Color('#ffffff'));
  }
  const sc = new THREE.Color();
  function spark(pos, vel, color, life = 0.35, size = 1) {
    const k = sparkNext;
    sparkNext = (sparkNext + 1) % MAXS;
    const s = sparks[k];
    s.life = life;
    s.max = life;
    s.p.copy(pos);
    s.v.copy(vel);
    s.s = size;
    sparkIM.setColorAt(k, sc.set(color));
    sparkIM.instanceColor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- racers
  const meId = ctx.me;
  const partnerId = ctx.partner;
  const meName = looks[meId].name;
  const partnerName = looks[partnerId].name;
  const defs = [{ id: meId, name: meName, real: true, me: true, ...KART_OF[meId], base: 12.8 }];
  if (!trial) {
    defs.push({ id: partnerId, name: partnerName, real: true, ...KART_OF[partnerId], base: 12.8 });
    for (const rv of RIVALS) defs.push({ ...rv, tag: rv.color });
  }
  // slot: a fixed number for each racer on both screens (0 Roji, 1 Homama, 2.. the rivals)
  const slotOf = (d) => (d.id === 'roji' ? 0 : d.id === 'homama' ? 1 : 2 + RIVALS.findIndex((x) => x.id === d.id));
  const racers = defs.map((d, i) => {
    const { kart, kid } = makeRacerModel(ctx, d, { live: d.real });
    W.group.add(kart.root);
    return {
      i,
      slot: slotOf(d),
      def: d,
      name: d.name,
      me: !!d.me,
      real: !!d.real,
      remote: false,
      kart,
      kid,
      p: 0, s: 0, d: 0, x: 0, z: 0, y: 0, vy: 0, yaw: 0, mvYaw: 0, v: 0, turn: 0, slip: 0, hint: -1,
      mode: 'main', bu: 0, be: 0, bp0: 0,
      boost: 0, boostK: 1.42, spin: 0, spinA: 0, wobble: 0, bubble: 0, shrink: 0, scale: 1, star: 0, shield: 0, inv: 0, rescue: 0,
      held: 0, item: null, count: 0, roulette: 0, pending: null, magnet: 0, bolts: 0, boltT: 0, push: null,
      coins: 0, drift: { on: false, side: 0, charge: 0, level: 0, arm: 0 }, draft: 0, slipT: 0,
      air: false, onRamp: null, trick: 0, tricked: false, hop: 0, stall: 0, revved: false, flags: 0,
      laneT: 0, laneCd: 0, seed: i * 1.7 + 0.3, short: false, shortLap: -1, aiBoostT: 3 + rand() * 4,
      finished: false, place: 0, time: 0, crossed: false, lastLap: 1, wrongT: 0, bumpCd: 0, onWall: false,
      used: {}, lapStart: 0, laps: [], sparkT: 0,
    };
  });
  const me = racers[0];
  const partner = racers.find((r) => r.real && !r.me) || null;
  const rivals = racers.filter((r) => !r.real);
  const order = () => [...racers].sort((a, b) => (a.finished && b.finished ? a.place - b.place : a.finished ? -1 : b.finished ? 1 : b.p - a.p));
  const near = (r, k = 32) => Math.hypot(r.x - me.x, r.z - me.z) < k;
  const wrap = (a, b) => W.wrap(a, b);

  const toGrid = (r, k) => {
    const gp = W.grid[k];
    r.gridK = k;
    r.p = gp.p;
    r.s = Sp(gp.p);
    r.d = r.laneT = gp.d;
    r.yaw = r.mvYaw = T.yaw(r.s);
    const q = T.at(r.s, r.d);
    r.x = q.x;
    r.z = q.z;
    r.hint = -1;
  };
  // The grid: given order of slots (front first), or the player in the middle of the field
  const gridOrder = opts.grid || (trial ? [0] : [2, 3, meId === 'roji' ? 0 : 1, 4, meId === 'roji' ? 1 : 0, 5]);
  gridOrder.forEach((slot, k) => {
    const r = racers.find((o) => o.slot === slot);
    if (r) toGrid(r, k);
  });
  for (const r of racers) if (r.gridK === undefined) toGrid(r, racers.indexOf(r));
  // Rival pace grows a little through a cup
  for (const r of rivals) r.def = { ...r.def, base: r.def.base + (opts.index || 0) * 0.15 };
  if (partner) partner.def = { ...partner.def, base: 12.85 };

  // Ghost of the best lap (time trial)
  let ghost = null;
  if (trial && opts.ghost?.pts?.length > 8) {
    const g = makeRacerModel(ctx, { ...defs[0], real: true }, { live: false, ghost: true });
    W.group.add(g.kart.root);
    ghost = { ...g, pts: opts.ghost.pts, lap: opts.ghost.lap, x: 0, z: 0, yaw: 0 };
  }
  const rec = [];
  let recT = 0;

  // ---------------------------------------------------------------- items
  const items = new Items({
    racers,
    W,
    link: link?.inRoom ? link : null,
    ri: opts.index || 0,
    together: () => together && !link.left,
    me,
    fx,
    sfx,
    group: fxGroup,
    rand,
    near: (r, k) => near(r, k),
    order,
    popMe: (t, c, ms) => hud.pop(t, c, ms),
    warn: (k) => hud.warn(k),
    flash: () => hud.flash(),
    spark,
    boost: (r, t, k) => boost(r, t, k),
    applyHit: (r, kind, src) => applyHit(r, kind, src),
  });
  if (trial) {
    for (const b of W.boxes) b.hide = true;
  }

  // ---------------------------------------------------------------- state
  let phase = 'intro'; // intro | race | done | over
  let introT = 0;
  let raceT = 0;
  let finishCount = 0;
  let doneT = 0;
  let bothT = -1;
  let spectate = false;
  let lastRed = 0;
  let cheerCd = 0;
  let heartSaid = false;
  let acc = 0;
  let together = false;
  let shake = 0;
  let camRoll = 0;
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let camYaw = me.yaw;
  let fov = 52;
  let resolveDone;
  const done = new Promise((r) => (resolveDone = r));
  let podium = null;

  function boost(r, t, k = 1.42) {
    r.boost = Math.max(r.boost, t);
    r.boostK = Math.max(k, r.boost > 0 ? r.boostK : 0);
    if (r.me) sfx.boost();
  }

  const HIT_LINES = { spin: 'Wheee, a spin!', wobble: 'Wobble wobble!', bubble: 'Up in a bubble!', shrink: 'Tiny kart!' };
  function applyHit(r, kind) {
    const lost = kind === 'spin' || kind === 'bubble' ? 3 : kind === 'wobble' ? 1 : 0;
    if (lost && r.coins > 0) {
      const n = Math.min(lost, r.coins);
      r.coins -= n;
      if (near(r)) for (let i = 0; i < n * 3; i++) spark(tmp.set(r.x, 0.8, r.z), tmp2.set((rand() - 0.5) * 6, 4 + rand() * 3, (rand() - 0.5) * 6), '#ffcf4a', 0.7, 2.2);
    }
    r.drift.on = false;
    r.drift.charge = 0;
    r.drift.level = 0;
    if (kind === 'spin') {
      r.spin = 1.0;
      r.spinA = 0;
      r.v *= 0.45;
      r.boost = 0;
      r.kid.squash = 0.85;
      r.inv = 1.5;
      if (near(r)) sfx.spin();
    } else if (kind === 'wobble') {
      r.wobble = 0.7;
      r.v *= 0.7;
      r.inv = 1.0;
      if (near(r)) sfx.wobble();
    } else if (kind === 'bubble') {
      r.bubble = 1.6;
      r.v = 0;
      r.boost = 0;
      r.inv = 2.2;
      r.air = false;
    } else if (kind === 'shrink') {
      r.shrink = 3.2;
      r.held = 0;
      if (r.item === 'banana' || r.item === 'bananas3') r.item = null;
    }
    if (r.me) {
      shake = kind === 'shrink' ? 0.15 : 0.45;
      hud.pop(HIT_LINES[kind], '#ffe1e6', 1000);
    }
  }

  // ---------------------------------------------------------------- items from boxes
  function giveItem(r) {
    if (r.item || r.roulette > 0) return;
    const o = order().filter((x) => !x.finished);
    const k = Math.max(0, o.indexOf(r));
    const f = o.length > 1 ? k / (o.length - 1) : 0;
    r.pending = rollItem(f, rand, { comet: items.cometLive === 0 && !racers.some((x) => x.item === 'comet' || x.pending === 'comet'), thunder: items.thunderCd <= 0 });
    if (S.dbg?.nextItem && r.me) {
      r.pending = S.dbg.nextItem;
      S.dbg.nextItem = null;
    }
    r.roulette = 1.1;
    if (r.me) sfx.tick();
  }
  function landItem(r) {
    const id = r.pending;
    r.pending = null;
    r.item = id;
    r.held = ITEMS[id].held || 0;
    r.count = ITEMS[id].count || 0;
    r.aiHold = 0;
    if (r.me) {
      sfx.got();
      hud.pop(ITEMS[id].name, '#fff6c8', 900);
    }
  }

  // ---------------------------------------------------------------- input
  const inp = { steer: 0, brake: false, driftHeld: false, driftPress: false, use: false, aim: 0, back: false, rev: false };
  function readInput() {
    const ax = input.axis();
    inp.steer = Math.abs(ax.x) < 0.12 ? 0 : clamp(ax.x, -1, 1);
    inp.brake = ax.y < -0.6 && Math.abs(ax.x) < 0.6;
    inp.aim = ax.y > 0.55 ? 1 : ax.y < -0.55 ? -1 : 0;
    inp.driftHeld = input.held('jump') || input.held('shift');
    inp.driftPress = input.pressed('jump') || input.pressed('shift');
    inp.use = input.pressed('action');
    if (input.pressed('q')) {
      inp.use = true;
      inp.aim = me.item === 'banana' || me.item === 'bananas3' ? 1 : -1;
    }
    if (inp.use && S.dbg?.aim) {
      inp.aim = S.dbg.aim;
      S.dbg.aim = 0;
    }
    inp.back = input.held('back') || input.held('c');
    inp.rev = input.pressed('arrowup') || input.pressed('w') || input.pressed('action') || input.pressed('jump');
    if (S.dbg?.auto || me.finished) {
      inp.steer = 0;
      inp.driftHeld = false;
      inp.use = S.dbg?.auto && me.item && rand() < 0.02;
      inp.brake = false;
    }
  }

  // ---------------------------------------------------------------- the player's kart (free 2D physics)
  function controlPlayer(r, h, first) {
    const auto = S.dbg?.auto || r.finished;
    let steer = inp.steer;
    if (auto) {
      const ahead = T.at(Sp(r.p + 8 + r.v * 0.25), clamp(T.bend(Sp(r.p + 10)) * 22, -2.6, 2.6), tmp2);
      if (r.mode === 'branch') W.sc.P.at(Math.min(W.sc.P.L, r.bu * W.sc.P.L + 6), 0, ahead);
      const want = Math.atan2(ahead.x - r.x, ahead.z - r.z);
      steer = clamp(-Math.atan2(Math.sin(want - r.yaw), Math.cos(want - r.yaw)) * 2.2, -1, 1);
    }
    const vk = clamp(r.v / MAX, 0, 1.3);
    const grip = clamp(0.25 + r.v / 4, 0, 1);
    let yawRate = 0;
    const ice = r.mode === 'branch' && W.sc?.ice;
    if (r.air) {
      yawRate = -steer * 0.8;
      if (first && inp.driftPress && !r.tricked && !auto) {
        r.tricked = true;
        r.trick = 0.45;
        sfx.trick();
        hud.pop('Trick!', '#fff1a8', 600);
      }
      if (auto && !r.tricked && r.vy < 1) {
        r.tricked = true;
        r.trick = 0.45;
      }
    } else if (r.spin <= 0 && r.bubble <= 0) {
      const D = r.drift;
      if (!D.on) {
        if (first && inp.driftPress && r.v > 5) {
          r.hop = 0.2;
          D.arm = 0.35;
        }
        D.arm -= h;
        if ((D.arm > 0 || inp.driftHeld) && inp.driftHeld && Math.abs(steer) > 0.3 && r.v > 6.5 && !r.onWall) {
          if (D.arm <= 0) r.hop = 0.2;
          D.on = true;
          D.side = Math.sign(steer);
          D.charge = 0;
          D.level = 0;
        }
      }
      if (D.on) {
        if (!inp.driftHeld || r.v < 4 || r.onWall) {
          D.on = false;
          // A drift cut short by the wall still pays, one level lower (kinder for small hands)
          const lvl = r.onWall ? D.level - 1 : D.level;
          if (lvl > 0) {
            boost(r, [0, 0.5, 0.95, 1.4][lvl], 1.34);
            if (r.me) hud.pop(['', 'Mini turbo!', 'Super turbo!', 'Ultra turbo!'][lvl], ['', '#cfe6ff', '#ffe3a8', '#ffd0e6'][lvl], 800);
          }
          D.charge = 0;
          D.level = 0;
        } else {
          const into = clamp(steer * D.side, -1, 1);
          yawRate = -D.side * (0.8 + 0.7 * into);
          D.charge += h * (1 + 0.6 * Math.max(0, into));
          const lvl = D.charge >= 1.8 ? 3 : D.charge >= 1.1 ? 2 : D.charge >= 0.5 ? 1 : 0;
          if (lvl > D.level) {
            D.level = lvl;
            if (r.me) sfx.charge(lvl);
          }
        }
      }
      if (!D.on) {
        const rate = lerp(2.3, 1.65, Math.min(1, vk));
        yawRate = -steer * rate * grip;
        if (steer === 0 && r.mode === 'main' && !auto) {
          // Gentle help: follow the road when nobody is steering
          const ahead = T.at(T.mod(r.s + 7), clamp(r.d, -2.4, 2.4) * 0.85, tmp2);
          const aim = Math.atan2(ahead.x - r.x, ahead.z - r.z);
          const d = Math.atan2(Math.sin(aim - r.yaw), Math.cos(aim - r.yaw));
          yawRate = clamp(d * 1.5, -1.2, 1.2) * grip;
        }
      }
      if (ice) yawRate *= 0.65;
    }
    r.yaw += yawRate * h;
    r.turn = damp(r.turn, yawRate, 10, h);
    r.slip = damp(r.slip, r.drift.on ? -r.drift.side * 0.3 : 0, 7, h);
    r.mvYaw = dampAngle(r.mvYaw, r.yaw, ice ? 2.2 : r.drift.on ? 9 : 30, h);
    // Speed
    const top = MAX * (1 + 0.006 * r.coins);
    let target = inp.brake && !auto ? MAX * 0.35 : top;
    if (r.finished) target = Math.max(0, MAX * 0.55 - doneT * 2.2);
    targetMods(r, target, top, h);
    move(r, h);
    // Wrong way
    if (r.mode === 'main') {
      const fwd = Math.cos(r.yaw - T.yaw(r.s));
      r.wrongT = fwd < -0.3 && r.v > 2 ? r.wrongT + h : r.wrongT > 0 ? 0 : r.wrongT + h;
      if (r.wrongT > 0.9) {
        hud.pop('Wrong way! Turn around', '#ffe1e6', 1200);
        r.wrongT = -1.5;
      }
    }
    if (first && inp.use && r.item && !r.finished && r.bubble <= 0 && r.rescue <= 0) items.use(r, inp.aim);
  }

  // Speed towards a target with every effect on it
  function targetMods(r, target, top, h) {
    if (r.mode === 'branch' && r.boost <= 0 && r.star <= 0) target *= 0.86;
    if (r.shrink > 0) target *= 0.72;
    if (r.wobble > 0) target *= 0.62;
    if (r.spin > 0) target *= 0.3;
    if (r.star > 0) target = Math.max(target, top * 1.13);
    if (r.magnet > 0) target = Math.max(target, top * 1.2);
    if (r.slipT > 0) target = Math.max(target, top * 1.14);
    if (r.boost > 0) target = Math.max(target, MAX * r.boostK);
    if (phase === 'intro' || r.stall > 0 || r.bubble > 0 || r.rescue > 0) target = 0;
    const up = r.boost > 0 || r.star > 0 ? 18 : 7.5;
    r.v += clamp(target - r.v, -14 * h, up * h);
    r.v = Math.max(0, r.v);
  }

  // Move a free kart and keep it on the road (or the shortcut)
  function move(r, h) {
    if (r.bubble > 0 || r.rescue > 0) return;
    r.x += Math.sin(r.mvYaw) * r.v * h;
    r.z += Math.cos(r.mvYaw) * r.v * h;
    if (r.push) {
      r.x += r.push.x * h;
      r.z += r.push.z * h;
      r.push.t -= h;
      if (r.push.t <= 0) r.push = null;
    }
    const sc = W.sc;
    if (r.mode === 'branch') {
      const pr = sc.P.project(r.x, r.z);
      r.bu = pr.u;
      r.be = pr.d;
      r.p = r.bp0 + pr.u * sc.arc;
      r.s = T.mod(sc.sA + pr.u * sc.arc);
      r.d = 0;
      const ends = pr.u > 0.6 || pr.u < 0.25;
      const pm = ends ? T.project(r.x, r.z, -1) : null;
      if (ends && Math.abs(pm.d) < LIM - 0.1 && Math.abs(wrap(pm.s, pr.u > 0.5 ? sc.sB : sc.sA)) < 20) {
        // Back on the road
        r.mode = 'main';
        r.hint = pm.i;
        r.p = pr.u > 0.5 ? r.bp0 + sc.arc + wrap(pm.s, sc.sB) : r.bp0 + wrap(pm.s, sc.sA);
        r.s = pm.s;
        r.d = pm.d;
        return;
      }
      if (Math.abs(pr.d) > sc.hwb + 0.35 && !r.air) {
        if (inPoly(sc.poly, r.x, r.z) || (pr.u > 0.12 && pr.u < 0.88)) fall(r, 'shortcut');
        else {
          const q = sc.P.at(pr.u * sc.P.L, Math.sign(pr.d) * (sc.hwb + 0.3), tmp);
          r.x = q.x;
          r.z = q.z;
          r.v *= 0.97;
        }
      }
      return;
    }
    const pr = T.project(r.x, r.z, r.hint);
    r.hint = pr.i;
    r.p += wrap(pr.s, r.s);
    r.s = pr.s;
    r.d = pr.d;
    ramps(r, h);
    wall(r, h);
  }

  // Ramps: up the slope, then off the lip into the air; a trick in the air gives a boost on landing
  function ramps(r, h) {
    if (r.air) {
      r.vy -= GRAV * h;
      r.y += r.vy * h;
      r.airT = (r.airT || 0) + h;
      if (r.y <= 0) {
        r.y = 0;
        r.air = false;
        r.kid.squash = 0.82;
        if (W.gapAt(r.s) && r.mode === 'main') return fall(r, 'gap');
        if (r.tricked) {
          boost(r, 0.85, 1.38);
          if (r.me) hud.pop('Nice trick!', '#fff1a8', 700);
        }
        r.tricked = false;
        if (near(r)) sfx.bonk();
      }
      return;
    }
    const rp = r.mode === 'main' ? W.rampAt(r.s, r.d) : null;
    if (rp) {
      r.y = rp.y;
      r.onRamp = rp.r;
    } else if (r.onRamp) {
      const rr = r.onRamp;
      r.onRamp = null;
      if (wrap(r.s, rr.s1) >= -0.1 && wrap(r.s, rr.s1) < 3) {
        if (rr.gap) r.v = Math.max(r.v, 11.5);
        r.air = true;
        r.airT = 0;
        r.vy = 3.2 + r.v * 0.28;
        r.y = rr.h;
        r.tricked = false;
      } else r.y = 0;
    } else r.y = 0;
  }

  // Into the water (or a creek): a bubble lifts the kart back onto the road
  function fall(r, why) {
    if (r.rescue > 0) return;
    r.rescue = 1.7;
    r.rescueFrom = { x: r.x, z: r.z };
    r.v = 0;
    r.air = false;
    r.y = 0;
    r.drift.on = false;
    r.boost = 0;
    const sc = W.sc;
    let p;
    if (why === 'shortcut') p = r.bp0 - 3;
    else {
      const g = W.gapAt(r.s);
      p = r.p + (g ? wrap(g.gap[1], r.s) + 4 : 4);
    }
    r.rescueP = p;
    if (near(r)) {
      sfx.splash();
      const wc = why === 'shortcut' ? W.theme.shortcut?.water || '#6cc6e0' : W.theme.river || '#5db8d8';
      fx.burst(tmp.set(r.x, 0.4, r.z), [wc, '#ffffff', '#cfeeff'], 24);
    }
    if (r.me) hud.pop(W.sc?.ice && why === 'shortcut' ? 'Plop! Through the ice' : 'Splash!', '#cfeeff', 1000);
  }
  function rescueStep(r, h) {
    r.rescue -= h;
    const k = 1 - Math.max(0, r.rescue) / 1.7;
    const to = T.at(Sp(r.rescueP), r.rescueP === undefined ? 0 : clamp(r.d, -2, 2) * 0, tmp);
    const e = easeInOut(clamp((k - 0.25) / 0.6, 0, 1));
    r.x = lerp(r.rescueFrom.x, to.x, e);
    r.z = lerp(r.rescueFrom.z, to.z, e);
    r.y = Math.sin(Math.min(1, k * 1.15) * Math.PI) * 2.2;
    r.yaw = dampAngle(r.yaw, T.yaw(Sp(r.rescueP)), 4, h);
    r.mvYaw = r.yaw;
    if (r.rescue <= 0) {
      r.rescue = 0;
      r.mode = 'main';
      r.p = r.rescueP;
      r.s = Sp(r.p);
      r.d = 0;
      r.hint = -1;
      const q = T.at(r.s, 0);
      r.x = q.x;
      r.z = q.z;
      r.y = 0;
      r.yaw = r.mvYaw = T.yaw(r.s);
      r.inv = 1;
    }
  }

  // Soft bumpers: slow down and slide along instead of stopping; through the gap onto the shortcut
  function wall(r, h) {
    r.bumpCd -= h;
    if (Math.abs(r.d) > LIM) {
      const side = Math.sign(r.d);
      const sc = W.sc;
      if (sc && side === sc.side && W.inGap(r.s, side)) {
        const pr = sc.P.project(r.x, r.z);
        if (Math.abs(pr.d) < sc.hwb + 0.2 && pr.u < 0.35) {
          r.mode = 'branch';
          r.bp0 = r.p - wrap(r.s, sc.sA);
          r.bu = pr.u;
          r.be = pr.d;
          if (r.me) hud.pop(sc.name + '!', '#e8ffe0', 900);
          return;
        }
      }
      if (r.air && W.gapAt(r.s)) return;
      r.d = side * LIM;
      if (!r.onWall && r.bumpCd <= 0) {
        r.v = Math.max(Math.min(r.v, 4.5), r.v * 0.7);
        r.bumpCd = 0.45;
        W.bumpAt(r.s, side);
        if (near(r)) {
          sfx.boing();
          fx.puff(tmp.set(r.x, 0.2, r.z));
        }
        r.kid.squash = 0.86;
        r.drift.on = false;
        r.drift.charge = 0;
        r.drift.level = 0;
      }
      r.onWall = true;
      r.yaw = dampAngle(r.yaw, T.yaw(r.s) - side * 0.12, 5, h);
      r.mvYaw = r.yaw;
      const p = T.at(r.s, r.d, tmp);
      r.x = p.x;
      r.z = p.z;
    } else r.onWall = Math.abs(r.d) > LIM - 0.15;
  }

  // ---------------------------------------------------------------- the computer drivers (on rails)
  function controlAI(r, h, t) {
    if (r.rescue > 0) return;
    let target = r.def.base * (1 + 0.025 * Math.sin(t * 0.31 + r.seed));
    const bendAhead = Math.max(Math.abs(T.bend(T.mod(r.s + 4))), Math.abs(T.bend(T.mod(r.s + 12))));
    target *= 1 - clamp((bendAhead - 0.045) * 3.2, 0, 0.26);
    // Keep the race close to the player (and to the other player online)
    const ref = partner && partner.remote && !partner.finished && partner.p > me.p ? partner : me;
    const gap = r.p - ref.p;
    if (!ref.finished && !trial) {
      if (gap > 9) target -= Math.min(2.6, (gap - 9) * 0.12);
      if (gap < -14) target += Math.min(1.4, (-gap - 14) * 0.05);
    }
    target = Math.min(target, MAX * 0.98);
    if (r.finished) target = Math.max(0, 6 - (raceT - r.time) * 2.2);
    // Mini turbos out of the bends now and then, like the player's drifts
    r.aiBoostT -= h;
    if (r.aiBoostT <= 0 && bendAhead < 0.02 && Math.abs(r.turn) > 0.6) {
      boost(r, 0.5 + rand() * 0.4, 1.32);
      r.aiBoostT = 4 + rand() * 5;
    }
    const top = r.def.base / 0.92;
    targetMods(r, target, top, h);
    if (r.mode === 'branch') {
      const sc = W.sc;
      r.bu += (r.v * h) / sc.P.L;
      r.be = damp(r.be, 0, 2, h);
      const q = sc.P.at(r.bu * sc.P.L, r.be, tmp);
      r.x = q.x;
      r.z = q.z;
      r.yaw = r.mvYaw = sc.P.yaw(r.bu * sc.P.L);
      r.p = r.bp0 + r.bu * sc.arc;
      r.s = T.mod(sc.sA + r.bu * sc.arc);
      r.turn = 0;
      if (r.bu >= 0.985) {
        const pm = T.project(r.x, r.z);
        r.mode = 'main';
        r.p = r.bp0 + sc.arc + wrap(pm.s, sc.sB);
        r.s = pm.s;
        r.d = r.laneT = clamp(pm.d, -LIM, LIM);
      }
      return;
    }
    // Lanes: the inside of the next bend, passing slower karts, dodging bananas and mines
    r.laneCd -= h;
    const line = clamp(T.bend(T.mod(r.s + 12)) * 24, -2.8, 2.8);
    const laneWant = clamp((W.grid[r.gridK]?.d || 0) * 0.4 + line, -LIM + 0.6, LIM - 0.6);
    for (const o of racers) {
      if (o === r || o.mode !== 'main') continue;
      const dp = wrap(o.s, r.s);
      if (dp > 0 && dp < 6 && Math.abs(o.d - r.laneT) < 1.3 && o.v < target - 0.4 && r.laneCd <= 0) {
        const l = o.d + 1.9;
        const rr = o.d - 1.9;
        r.laneT = l < LIM - 0.4 && (rr < -LIM + 0.4 || rand() < 0.5) ? l : rr;
        r.laneCd = 1.4;
      }
    }
    for (const it of items.list) {
      if (it.kind !== 'banana' && it.kind !== 'mine') continue;
      if (it.hs === undefined) {
        const pr = T.project(it.x, it.z);
        it.hs = pr.s;
        it.hd = pr.d;
      }
      const dp = wrap(it.hs, r.s);
      if (dp > 1 && dp < 14 && Math.abs(it.hd - r.laneT) < 1.5 && r.laneCd <= 0 && it.owner !== r.slot) {
        if (rand() < 0.7) r.laneT = clamp(it.hd + (it.hd > 0 ? -2.2 : 2.2), -LIM + 0.4, LIM - 0.4);
        r.laneCd = 1.0;
      }
    }
    // The shortcut: now and then, and more often with a boost or a star
    const sc = W.sc;
    const lap = Math.floor(r.p / L);
    if (sc && !r.finished) {
      const toA = wrap(sc.sA, r.s);
      if (toA > 0 && toA < 30 && r.shortLap !== lap) {
        r.shortLap = lap;
        r.short = rand() < (r.boost > 0 || r.star > 0 || r.item === 'rocket' || r.item === 'rocket3' ? 0.85 : 0.28);
      }
      if (r.short && toA > -1 && toA < 26) {
        r.laneT = sc.side * (LIM - 0.1);
        r.laneCd = 0.5;
        if ((r.item === 'rocket' || r.item === 'rocket3') && toA < 6) items.use(r, 0);
        if (toA < 1.5 && r.d * sc.side > LIM - 0.9 && W.inGap(r.s, sc.side)) {
          const pr = sc.P.project(r.x, r.z);
          r.mode = 'branch';
          r.bp0 = r.p - wrap(r.s, sc.sA);
          r.bu = Math.max(0, pr.u);
          r.be = clamp(pr.d, -sc.hwb, sc.hwb);
          r.short = false;
          return;
        }
      }
    }
    if (r.laneCd <= 0) r.laneT = damp(r.laneT, laneWant, 0.8, h);
    const prevD = r.d;
    r.d = clamp(damp(r.d, r.laneT, 1.6, h), -LIM, LIM);
    if (r.push) {
      r.d = clamp(r.d + (r.push.x * Math.cos(T.yaw(r.s)) - r.push.z * Math.sin(T.yaw(r.s))) * h * 0.6, -LIM, LIM);
      r.push.t -= h;
      if (r.push.t <= 0) r.push = null;
    }
    if (r.bubble <= 0) r.p += r.v * h;
    r.s = Sp(r.p);
    const vd = (r.d - prevD) / Math.max(h, 1e-3);
    r.yaw = r.mvYaw = T.yaw(r.s) + Math.atan2(vd, Math.max(2, r.v));
    r.turn = T.bend(r.s) * r.v;
    const p = T.at(r.s, r.d, tmp);
    r.x = p.x;
    r.z = p.z;
    ramps(r, h);
    if (r.air && r.vy < 1 && !r.tricked && rand() < 0.7 * h * 10) {
      r.tricked = true;
      r.trick = 0.45;
    }
    // Cosmetic drift sparks in tight bends
    const dr = Math.abs(r.turn) > 1.15 && r.v > 8.5;
    if (dr && !r.drift.on) {
      r.drift.on = true;
      r.drift.side = -Math.sign(r.turn);
      r.drift.charge = 0;
    }
    if (!dr) r.drift.on = false;
    r.drift.charge = r.drift.on ? r.drift.charge + h : 0;
    r.drift.level = r.drift.charge > 1.8 ? 3 : r.drift.charge > 1.1 ? 2 : r.drift.charge > 0.5 ? 1 : 0;
    r.slip = damp(r.slip, r.drift.on ? -r.drift.side * 0.25 : 0, 6, h);
    items.think(r, h);
  }

  // ---------------------------------------------------------------- things every owned kart meets
  function surroundings(r, h) {
    if (r.finished && r.place) return;
    // Boost pads
    if (r.mode === 'main' && !r.air && W.padAt(r.s, r.d) && r.boost < 0.9) {
      boost(r, 1.15, 1.42);
      if (r.me) hud.pop('Zoom!', '#ffe3a8', 600);
    }
    // Item boxes
    for (const b of W.boxes) {
      if (b.off > 0 || b.hide) continue;
      if (Math.hypot(r.x - b.x, r.z - b.z) < 1.4 && Math.abs(r.y - 0.6) < 1.6) {
        b.off = 3;
        if (near(r)) fx.burst(tmp.set(b.x, 0.9, b.z), ['#ff8fb1', '#ffd166', '#7fd3a7', '#6fb8ff'], r.me ? 26 : 10);
        giveItem(r);
      }
    }
    // Coins
    for (const c of W.coins) {
      if (c.off > 0) continue;
      if (Math.hypot(r.x - c.x, r.z - c.z) < 1.25 && r.y < 1.6) {
        c.off = 12;
        if (r.coins < 10) r.coins++;
        if (r.me) sfx.coin();
      }
    }
    // Slipstream: close behind another kart for a moment
    if (r.mode === 'main' && r.v > 9 && !r.air) {
      let behind = false;
      for (const o of racers) {
        if (o === r || o.mode !== 'main' || o.finished) continue;
        const dp = wrap(o.s, r.s);
        if (dp > 2.5 && dp < 11 && Math.abs(o.d - r.d) < 1.25) behind = true;
      }
      r.draft = behind ? r.draft + h : Math.max(0, r.draft - h * 2);
      if (r.draft > 1.3) {
        r.draft = 0;
        r.slipT = 1.1;
        if (r.me) {
          hud.pop('Slipstream!', '#e8f6ff', 700);
          sfx.boost();
        }
      }
    } else r.draft = 0;
  }

  function timers(r, h) {
    r.boost -= h;
    r.inv -= h;
    r.slipT -= h;
    r.stall -= h;
    if (r.roulette > 0) {
      r.roulette -= h;
      if (r.roulette <= 0) landItem(r);
    }
    if (r.spin > 0) {
      r.spin -= h;
      r.spinA = (1 - Math.pow(Math.max(0, r.spin) / 1.0, 2)) * Math.PI * 2;
      if (r.spin <= 0) r.spinA = 0;
    }
    if (r.wobble > 0) r.wobble -= h;
    if (r.bubble > 0) {
      r.bubble -= h;
      r.y = Math.sin(Math.min(1, (1.6 - r.bubble) / 1.6) * Math.PI) * 1.7;
      if (r.bubble <= 0) r.y = 0;
    }
    if (r.shrink > 0) r.shrink -= h;
    r.scale = damp(r.scale, r.shrink > 0 ? 0.6 : 1, 8, h);
    if (r.star > 0) r.star -= h;
    if (r.shield > 0) r.shield -= h;
    if (r.magnet > 0) {
      r.magnet -= h;
      // Pulled towards the kart ahead
      const ahead = items.ahead(r);
      if (ahead && r.mode === 'main' && ahead.mode === 'main' && !r.remote) {
        const dp = wrap(ahead.s, r.s);
        if (dp > 0 && dp < 40 && !r.me) r.laneT = ahead.d;
        if (r.me && dp > 0 && dp < 40) {
          const want = Math.atan2(ahead.x - r.x, ahead.z - r.z);
          r.yaw = dampAngle(r.yaw, want, 1.6, h);
        }
      }
    }
    if (r.trick > 0) r.trick -= h;
    if (r.hop > 0) r.hop -= h;
  }

  // ---------------------------------------------------------------- finishing
  function finishRider(r, at = null) {
    r.finished = true;
    r.place = ++finishCount;
    r.time = raceT;
    if (together) {
      r.time = at ?? r2(Math.max(0, link.elapsed()));
      rank(racers);
      if (r.me) {
        // Places settle a moment later (the other player's crossing reaches us with a little delay)
        setTimeout(() => {
          if (phase === 'over') return;
          rank(racers);
          hud.pop(me.place === 1 ? 'You win!' : `${K.ord(me.place)} place`, '#fff6c8', 1600);
          if (me.place === 1) fx.heartsAt(tmp.set(me.x, 2.4, me.z), 6);
        }, 650);
      }
    }
    if (finishCount === 1) {
      fx.burst(T.at(W.START, 0, new THREE.Vector3()).setY(2.5), ['#ff7fa3', '#ffd166', '#ffffff', '#7fd3a7', '#6fb8ff'], 90);
      W.crowd.cheer(1);
      sfx.cheer(0.08, 2);
    }
    if (r.me) {
      phase = 'done';
      doneT = 0;
      ctx.sound?.ui?.(r.place === 1 ? 'win' : 'good');
      if (together) hud.pop('Finish!', '#fff6c8', 700);
      else if (trial) hud.pop('Finish!', '#fff6c8', 1400);
      else {
        hud.pop(r.place === 1 ? 'You win!' : `${K.ord(r.place)} place`, '#fff6c8', 1800);
        if (r.place === 1) fx.heartsAt(tmp.set(r.x, 2.4, r.z), 6);
      }
    }
  }
  function forceFinish() {
    const rest = racers.filter((r) => !r.finished && !r.remote).sort((a, b) => b.p - a.p);
    for (const r of rest) {
      const left = Math.max(0, LAPS * L - r.p) / (MAX * 0.9);
      finishRider(r, together ? r2(Math.max(0, link.elapsed()) + left) : null);
      if (!together) r.time = raceT + left;
    }
  }

  function lapCheck(r) {
    if (r.finished) return;
    const lap = Math.floor(r.p / L) + 1;
    if (lap > r.lastLap && lap <= LAPS + 1 && r.p > 0) {
      const lt = raceT - r.lapStart;
      r.laps.push(lt);
      r.lapStart = raceT;
      if (r.me) {
        if (trial) lapDone(lt);
        if (lap <= LAPS) {
          hud.pop(lap === LAPS ? 'Final lap!' : `Lap ${lap}`, '#ffffff', 1200);
          ctx.sound?.ui?.('good');
        }
      }
    }
    r.lastLap = Math.max(r.lastLap, lap);
    if (r.p >= LAPS * L) {
      r.crossed = true;
      finishRider(r);
    }
  }

  // Time trial: keep the best lap as the ghost
  let bestLap = opts.ghost?.lap ?? null;
  let newBestLap = false;
  function lapDone(lt) {
    if (lt < L / 30) return; // not a real lap (a test warp)
    if (bestLap === null || lt < bestLap) {
      bestLap = lt;
      newBestLap = true;
      S.saveGhost?.(def.id, { lap: r3(lt), pts: rec.slice() });
      hud.pop(`Best lap ${lt.toFixed(2)} s`, '#e8ffe0', 1300);
    }
    rec.length = 0;
    recT = 0;
  }

  // ---------------------------------------------------------------- playing together online
  // Our racers as small arrays: p x z yaw v turn slip spinA flags charge y scale held
  const flagsOf = (r) => (r.boost > 0 ? 1 : 0) | (r.drift.on ? 2 : 0) | (r.onWall ? 4 : 0) | (r.star > 0 ? 8 : 0) | (r.shield > 0 ? 16 : 0) | (r.bubble > 0 || r.rescue > 0 ? 32 : 0) | (r.trick > 0 ? 64 : 0) | (r.mode === 'branch' ? 128 : 0) | (r.wobble > 0 ? 256 : 0) | (r.magnet > 0 ? 512 : 0) | (r.slipT > 0 ? 1024 : 0);
  const sampleOf = (r) => [r2(r.p), r2(r.x), r2(r.z), r3(r.yaw), r2(r.v), r2(r.turn), r3(r.slip), r3(r.spinA), flagsOf(r), r2(r.drift.charge), r2(r.y), r2(r.scale), r.held | 0];
  const rs = [];
  const seenF = new Map();
  // The other device's racers for this race only (a sample from the race before is never mixed in)
  const them = new Track(KINDS);
  const aiT = [];
  let last = null;
  const offState = link?.inRoom
    ? link.on('state', (st) => {
        if (!st || typeof st !== 'object' || (st.ri ?? 0) !== (opts.index || 0)) return;
        last = st;
        const n = link.now();
        if (Array.isArray(st.me)) them.push(st.t, st.me, n);
        if (Array.isArray(st.ai) && !link.host) st.ai.forEach((a, i) => (aiT[i] || (aiT[i] = new Track(KINDS))).push(st.t, a, n));
      })
    : null;
  if (offState) disposers.push(offState);
  const viewAt = () => link.now() - Math.max(100, Math.min(600, Math.max(0, them.lat)) + 100);
  const takeOver = (r) => {
    r.remote = false;
    const pr = T.project(r.x, r.z);
    r.mode = 'main';
    r.s = pr.s;
    r.d = r.laneT = clamp(pr.d, -LIM, LIM);
    r.laneCd = 0;
    r.hint = -1;
    r.flags = 0;
  };
  function goTogether() {
    together = true;
    // Both players on the front row: the one who opened the race on pole, the rest behind
    const host = link.host ? me : partner;
    const guest = host === me ? partner : me;
    if (opts.index > 0 && opts.grid) {
      opts.grid.forEach((slot, k) => {
        const r = racers.find((o) => o.slot === slot);
        if (r) toGrid(r, k);
      });
    } else {
      toGrid(host, 0);
      toGrid(guest, 1);
      rivals.forEach((r, i) => toGrid(r, 2 + i));
    }
    camYaw = me.yaw;
    partner.remote = true;
    if (!link.host) rivals.forEach((r, i) => ((r.remote = true), (r.aiIndex = i)));
  }
  function partnerLeft() {
    for (const r of racers) if (r.remote) takeOver(r);
    if (partner && !partner.finished) hud.pop(`${partnerName} left the race`, '#ffe1e6', 1600);
  }
  function followRemote() {
    const st = last;
    if (!st) return;
    const T0 = viewAt();
    for (const r of racers) {
      if (!r.remote) continue;
      const tr = r === partner ? them : aiT[r.aiIndex];
      const a = tr && tr.at(T0, rs);
      if (a) {
        r.p = a[0];
        r.x = a[1];
        r.z = a[2];
        r.yaw = r.mvYaw = a[3];
        r.v = a[4];
        r.turn = a[5];
        r.slip = a[6];
        r.spinA = a[7];
        const f = a[8] | 0;
        r.flags = f;
        r.boost = f & 1 ? 0.2 : 0;
        r.drift.on = !!(f & 2);
        r.onWall = !!(f & 4);
        r.star = f & 8 ? 0.2 : 0;
        r.shield = f & 16 ? 0.2 : 0;
        r.bubble = f & 32 ? 0.2 : 0;
        r.trick = f & 64 ? 0.2 : 0;
        r.mode = f & 128 ? 'branch' : 'main';
        r.wobble = f & 256 ? 0.2 : 0;
        r.magnet = f & 512 ? 0.2 : 0;
        r.drift.charge = a[9];
        r.drift.level = a[9] > 1.8 ? 3 : a[9] > 1.1 ? 2 : a[9] > 0.5 ? 1 : 0;
        r.y = a[10];
        r.scale = a[11];
        r.held = a[12] | 0;
        if (r.mode === 'main') {
          const pr = T.project(r.x, r.z, r.hint);
          r.hint = pr.i;
          r.s = pr.s;
          r.d = pr.d;
        } else r.s = Sp(r.p);
      }
      // Their finish time arrives a moment before we see them cross the line
      const fin = r === partner ? st.f : Array.isArray(st.af) ? st.af[r.aiIndex] : null;
      if (Number.isFinite(fin) && !r.finished) {
        if (!seenF.has(r)) seenF.set(r, link.now());
        if (r.p >= LAPS * L - 0.3 || link.now() - seenF.get(r) > 700) {
          r.crossed = true;
          finishRider(r, fin);
        }
      }
    }
  }
  function shareMe() {
    if (!link?.inRoom) return;
    const st = { ri: opts.index || 0, me: sampleOf(me), f: me.finished ? me.time : null };
    if (link.host && together) {
      st.ai = rivals.map(sampleOf);
      st.af = rivals.map((r) => (r.finished ? r.time : null));
    }
    link.share(st);
  }

  // ---------------------------------------------------------------- simulation step
  function step(h, t, first) {
    if (phase === 'intro') {
      introT = together ? clamp(GREEN - (link.at - link.now()) / 1000, 0, GREEN + 0.5) : S.waiting ? 0 : introT + h;
      // The start boost: press accelerate just as the last lights are on
      if (inp.rev && first && !me.revved && introT > 3.0) {
        me.revved = true;
        const before = GREEN - introT;
        me.revAt = before;
      }
      if (introT >= GREEN) startRace();
      return;
    }
    raceT = together ? Math.max(0, link.elapsed()) : raceT + h;
    for (const r of racers) {
      if (r.remote) {
        // Moved by the other device: here it only takes boxes and coins it drives through
        for (const b of W.boxes) if (b.off <= 0 && !b.hide && Math.hypot(r.x - b.x, r.z - b.z) < 1.4) b.off = 3;
        for (const c of W.coins) if (c.off <= 0 && Math.hypot(r.x - c.x, r.z - c.z) < 1.25) c.off = 12;
        continue;
      }
      timers(r, h);
      if (r.rescue > 0) {
        rescueStep(r, h);
        continue;
      }
      if (r.me) controlPlayer(r, h, first);
      else controlAI(r, h, t);
      if (r.finished) continue;
      surroundings(r, h);
      lapCheck(r);
    }
    items.step(h);
    bumps(h);
    // Ghost recording at 10 Hz
    if (trial && !me.finished) {
      recT -= h;
      if (recT <= 0) {
        recT = 0.1;
        rec.push([r2(me.x), r2(me.z), r2(me.yaw), r2(me.y)]);
      }
    }
    if (phase === 'race' && raceT > TIME_CAP && !me.finished) forceFinish();
    if (phase === 'done') doneStep(h);
    cheerCd -= h;
  }

  // Karts bump softly into each other; a star knocks them aside
  function bumps(h) {
    for (let i = 0; i < racers.length; i++) {
      for (let j = i + 1; j < racers.length; j++) {
        const a = racers[i];
        const b = racers[j];
        if (a.mode !== 'main' || b.mode !== 'main' || a.rescue > 0 || b.rescue > 0) continue;
        if (Math.abs(a.y - b.y) > 1) continue;
        const dp = wrap(b.s, a.s);
        if (Math.abs(dp) > 1.95) continue;
        const dd = b.d - a.d;
        if (Math.abs(dd) > 1.3 * Math.max(a.scale, b.scale)) continue;
        if ((a.star > 0) !== (b.star > 0)) {
          const v = a.star > 0 ? b : a;
          if (!v.remote && v.inv <= 0) {
            const res = items.hit(v, 'spin', 'star');
            if (res === 'hit' && near(v)) fx.burst(tmp.set(v.x, 1, v.z), ['#ffd166', '#ffffff', '#ff8fb1', '#7fd3a7'], 18);
          }
          continue;
        }
        // A tiny kart gets squashed flat by a big one
        if (a.scale < 0.8 !== b.scale < 0.8) {
          const v = a.scale < 0.8 ? a : b;
          if (!v.remote && v.inv <= 0) items.hit(v, 'wobble', 'squash');
        }
        const push = (1.3 - Math.abs(dd)) * 0.5 * (Math.sign(dd) || 1);
        if (!a.remote) a.d = clamp(a.d - push, -LIM, LIM);
        if (!b.remote) b.d = clamp(b.d + push, -LIM, LIM);
        if (Math.abs(dd) < 0.9) {
          const back = dp > 0 ? a : b;
          const front = dp > 0 ? b : a;
          if (!back.remote) back.v = Math.min(back.v, front.v * 0.97);
        }
        if ((a.me || b.me) && me.bumpCd <= 0) {
          me.bumpCd = 0.5;
          sfx.bonk();
          me.kid.squash = 0.9;
        }
        for (const r of [a, b]) {
          if (r.remote) continue;
          const p = T.at(r.s, r.d, tmp);
          r.x = p.x;
          r.z = p.z;
        }
      }
    }
  }

  function startRace() {
    phase = 'race';
    raceT = 0;
    sfx.beep(true);
    ctx.hud.message('Go!', 800);
    W.crowd.cheer(0.9);
    sfx.cheer(0.06, 1.5);
    for (const r of racers) r.lapStart = 0;
    // The start boost
    if (me.revved && me.revAt !== undefined) {
      if (me.revAt <= 0.55) {
        boost(me, 1.3, 1.45);
        hud.pop('Rocket start!', '#ffe3a8', 1100);
      } else if (me.revAt <= 1.15) {
        boost(me, 0.6, 1.35);
        hud.pop('Good start!', '#ffe3a8', 900);
      } else {
        me.stall = 0.8;
        hud.pop('Too early! Wheels spin', '#ffe1e6', 1100);
        for (let i = 0; i < 4; i++) fx.puff(tmp.set(me.x - Math.sin(me.yaw) * 0.9, 0.2, me.z - Math.cos(me.yaw) * 0.9));
      }
    }
    for (const r of rivals) if (!r.remote && rand() < 0.55) boost(r, 0.6 + rand() * 0.7, 1.35);
    if (partner && !partner.remote && rand() < 0.5) boost(partner, 0.9, 1.4);
    if (trial) {
      me.item = 'rocket3';
      me.count = 3;
      hud.pop('Triple rocket to start!', '#ffe3a8', 1200);
    }
  }

  function doneStep(h) {
    doneT += h;
    const fin = racers.filter((r) => r.finished).length;
    if (!together) {
      if (doneT > 2.6 && fin < racers.length && (fin >= 3 || doneT > 5)) forceFinish();
      if (doneT > 3.4 && racers.every((r) => r.finished)) over();
    } else {
      // Together: wait for the other player (and watch them drive in), then the rest as always
      const theirs = !partner.remote || partner.finished;
      if (!theirs && doneT > 4 && !spectate) {
        spectate = true;
        hud.pop(`Go, ${partnerName}!`, '#fff6c8', 1400);
      }
      if (theirs && bothT < 0) bothT = doneT;
      if (theirs && spectate && doneT - bothT > 1.6) {
        spectate = false;
        doneT = 2.4;
        bothT = doneT;
      }
      const k = bothT < 0 ? 0 : doneT - bothT;
      if (k > 2.6 && fin < racers.length && (fin >= 3 || k > 5)) forceFinish();
      if (k > 3.4 && racers.every((r) => r.finished)) over();
      if (doneT > 95 && !theirs) {
        partner.remote = false; // they never came: settle it here
        forceFinish();
      }
    }
  }

  function over() {
    if (phase === 'over') return;
    phase = 'over';
    if (together) rank(racers);
    sfx.engine(0, false);
    const res = racers
      .map((r) => {
        const top = Object.entries(r.used).sort((a, b) => b[1] - a[1]);
        return { slot: r.slot, id: r.def.id, name: r.name, color: r.def.tag || r.def.color, place: r.place, time: r.time, me: r.me, item: top[0]?.[0] || null, used: top, laps: r.laps };
      })
      .sort((a, b) => a.place - b.place);
    resolveDone({ racers: res, me: res.find((x) => x.me), bestLap, newBestLap, together, left: !!link?.left });
  }

  // ---------------------------------------------------------------- visuals
  function poseRacer(r, dt, t) {
    const k = r.kart;
    const sc = r.scale || 1;
    const hop = r.hop > 0 ? Math.sin((1 - r.hop / 0.2) * Math.PI) * 0.22 : 0;
    k.root.position.set(r.x, (r.y || 0) + hop, r.z);
    k.root.scale.setScalar(sc);
    const wob = r.wobble > 0 ? Math.sin(t * 30) * 0.25 : 0;
    const trick = r.trick > 0 ? (1 - r.trick / 0.45) * Math.PI * 2 : 0;
    k.root.rotation.set(0, r.yaw + r.slip + r.spinA + wob, 0);
    k.body.rotation.z = damp(k.body.rotation.z, clamp(-r.turn * r.v * 0.012, -0.12, 0.12) + (r.trick > 0 ? trick : 0), r.trick > 0 ? 60 : 6, dt);
    k.body.rotation.x = damp(k.body.rotation.x, r.boost > 0 ? -0.05 : r.air ? -0.12 : 0, 6, dt);
    const steerVis = clamp(-r.turn / 1.6, -1, 1) * -1 - r.slip * 1.2;
    k.animate(dt, t, r.v, steerVis);
    if (r.real) {
      const kid = r.kid;
      kid.update(dt, t, 0, 0, 0);
      const [aL, aR] = kid.arms;
      aL.rotation.x = -1.15 - steerVis * 0.22;
      aR.rotation.x = -1.15 + steerVis * 0.22;
      kid.body.rotation.z = clamp(-r.turn * 0.05, -0.12, 0.12);
      kid.head.rotation.y = steerVis * 0.3;
      if ((r.finished && r.place <= 3 && raceT - r.time < 5) || r.trick > 0) {
        aL.rotation.set(0, 0, 2.4 + Math.sin(t * 11) * 0.25);
        aR.rotation.set(0, 0, -2.4 - Math.sin(t * 11 + 1) * 0.25);
      }
    }
    if (!near(r) || !k.root.visible) return;
    r.sparkT -= dt;
    if (r.sparkT > 0) return;
    r.sparkT = 0.03;
    const fwX = Math.sin(r.yaw);
    const fwZ = Math.cos(r.yaw);
    const lx = fwZ;
    const lz = -fwX;
    const y0 = (r.y || 0) + 0.08;
    if (r.drift.on && r.v > 5 && !r.air) {
      const lv = r.drift.level;
      const col = lv >= 3 ? '#ff6bb5' : lv === 2 ? '#ffb36b' : lv === 1 ? '#8fd0ff' : '#fffaf4';
      for (const s of [1, -1]) {
        tmp.set(r.x - fwX * 0.75 + lx * 0.66 * s, y0, r.z - fwZ * 0.75 + lz * 0.66 * s);
        tmp2.set(-fwX * 2 + lx * s * (Math.random() * 2) + (Math.random() - 0.5), 1.5 + Math.random() * 2, -fwZ * 2 + lz * s * (Math.random() * 2) + (Math.random() - 0.5));
        spark(tmp, tmp2, col, 0.3, lv ? 1.2 : 0.7);
      }
    }
    if (r.boost > 0) {
      tmp.set(r.x - fwX * 1.2 - lx * 0.48, y0 + 0.25, r.z - fwZ * 1.2 - lz * 0.48);
      tmp2.set(-fwX * 3 + (Math.random() - 0.5), 0.6 + Math.random(), -fwZ * 3 + (Math.random() - 0.5));
      spark(tmp, tmp2, Math.random() < 0.5 ? '#ffd166' : '#ff8a3c', 0.25, 1.6);
    }
    if (r.slipT > 0 || r.draft > 0.4 || r.magnet > 0) {
      const s = Math.random() < 0.5 ? 1 : -1;
      tmp.set(r.x + lx * 0.9 * s + fwX * 1.5, y0 + 0.5 + Math.random() * 0.6, r.z + lz * 0.9 * s + fwZ * 1.5);
      tmp2.set(-fwX * 9, 0, -fwZ * 9);
      spark(tmp, tmp2, r.magnet > 0 ? '#ffb3c7' : '#ffffff', 0.25, 0.8);
    }
    if (r.star > 0 && Math.random() < 0.5) spark(tmp.set(r.x, y0 + 0.6, r.z), tmp2.set((Math.random() - 0.5) * 3, 2, (Math.random() - 0.5) * 3), new THREE.Color().setHSL(Math.random(), 0.9, 0.65).getStyle(), 0.4, 1.4);
    if ((r.v > 11 && (r.drift.on || r.boost > 0) && Math.random() < 0.25) || (r.onWall && r.v > 3 && Math.random() < 0.3)) fx.puff(tmp.set(r.x - fwX, 0.1, r.z - fwZ));
  }

  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const s4 = new THREE.Vector3();
  const E4 = new THREE.Euler();
  function updateSparks(dt, t) {
    for (let i = 0; i < MAXS; i++) {
      const s = sparks[i];
      if (s.life <= 0) continue;
      s.life -= dt;
      if (s.life <= 0) {
        sparkIM.setMatrixAt(i, zero);
        continue;
      }
      s.v.y -= 9 * dt;
      s.p.addScaledVector(s.v, dt);
      if (s.p.y < 0.03) {
        s.p.y = 0.03;
        s.v.y *= -0.4;
      }
      const k = (s.life / s.max) * s.s;
      q4.setFromEuler(E4.set(t * 9 + i, t * 7, 0));
      sparkIM.setMatrixAt(i, m4.compose(s.p, q4, s4.setScalar(k)));
    }
    sparkIM.instanceMatrix.needsUpdate = true;
  }

  function updateGhost() {
    if (!ghost) return;
    const pts = ghost.pts;
    const lt = phase === 'intro' ? 0 : raceT - me.lapStart;
    const f = lt * 10;
    const i = Math.min(pts.length - 2, Math.floor(f));
    const u = clamp(f - i, 0, 1);
    const a = pts[i];
    const b = pts[i + 1];
    const show = !me.finished && f < pts.length - 1;
    ghost.kart.root.visible = show && phase !== 'intro';
    if (!show) return;
    ghost.kart.root.position.set(lerp(a[0], b[0], u), lerp(a[3] || 0, b[3] || 0, u), lerp(a[1], b[1], u));
    let dy = b[2] - a[2];
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    ghost.kart.root.rotation.y = a[2] + dy * u;
    ghost.x = ghost.kart.root.position.x;
    ghost.z = ghost.kart.root.position.z;
  }

  function updateIntro() {
    const [red, green] = startSequence(introT - 3.0);
    if (red > lastRed) {
      sfx.beep(false);
      if (red >= 3) ctx.hud.message(String(6 - red), 500);
    }
    lastRed = red;
    if (green) lastRed = 0;
  }

  function updateCamera(dt) {
    const wide = camera.aspect > 1.9;
    const F = spectate ? partner : me;
    const boosting = F.boost > 0 || F.star > 0 || F.slipT > 0;
    const vk = clamp(F.v / MAX, 0, 1.4);
    const dist = (wide ? 5.2 : 6.6) + vk * 0.7 + (boosting ? 0.5 : 0);
    const high = (wide ? 2.4 : 3.0) + (F.y || 0) * 0.5;
    camYaw = dampAngle(camYaw, (F.mvYaw ?? F.yaw) + F.slip * 0.2, spectate ? 2.4 : 3.4, dt);
    const back = inp.back && phase === 'race' && !me.finished;
    hud.look(back);
    let fovT = 50 + vk * 8 + (boosting ? 6 : 0);
    if (phase === 'intro') {
      const k = easeInOut(clamp((introT - 1.6) / 1.4, 0, 1));
      const a = T.at(Sp(4 - Math.min(introT, 3) * 0.6), -2.5 + Math.min(introT, 3) * 0.5).setY(2.3);
      const al = T.at(Sp(-9), 0).setY(0.9);
      const chasePos = tmp.set(me.x - Math.sin(camYaw) * dist, high, me.z - Math.cos(camYaw) * dist);
      const chaseLook = tmp2.set(me.x + Math.sin(camYaw) * 5, 1.0, me.z + Math.cos(camYaw) * 5);
      camPos.lerpVectors(a, chasePos, k);
      camPos.y += Math.sin(k * Math.PI) * 2.5;
      camLook.lerpVectors(al, chaseLook, k);
      fovT = 50;
    } else if (podium) {
      const pg = W.pod.group;
      pg.updateMatrixWorld(true);
      const nearD = camera.aspect > 1.9 ? 4.9 : 6.2;
      const cp = new THREE.Vector3(Math.sin(podium.t * 0.25) * 1.2, 2.1, nearD).applyMatrix4(pg.matrixWorld);
      const cl = new THREE.Vector3(0, 1.5, 0).applyMatrix4(pg.matrixWorld);
      const k = 1 - Math.exp(-4 * dt);
      if (podium.t < 0.05) {
        camPos.copy(cp);
        camLook.copy(cl);
      }
      camPos.lerp(cp, k);
      camLook.lerp(cl, k);
      fovT = 50;
    } else if ((phase === 'done' || phase === 'over') && !spectate) {
      // Swing round to the front of the kart to see the happy driver
      const k = easeInOut(clamp(doneT / 2.4, 0, 1));
      const a = me.yaw + Math.PI * 0.85 * k;
      const fp = new THREE.Vector3(me.x - Math.sin(a) * 5.2, 2.2 + (me.y || 0), me.z - Math.cos(a) * 5.2);
      camPos.lerp(fp, 1 - Math.exp(-5 * dt));
      camLook.lerp(new THREE.Vector3(me.x, 1.0 + (me.y || 0), me.z), 1 - Math.exp(-6 * dt));
      fovT = 50;
    } else if (back) {
      const fp = tmp.set(F.x + Math.sin(F.yaw) * 4.2, high - 0.3, F.z + Math.cos(F.yaw) * 4.2);
      camPos.copy(fp);
      camLook.set(F.x - Math.sin(F.yaw) * 6, 1.0 + (F.y || 0), F.z - Math.cos(F.yaw) * 6);
    } else {
      const chasePos = tmp.set(F.x - Math.sin(camYaw) * dist, high, F.z - Math.cos(camYaw) * dist);
      const chaseLook = tmp2.set(F.x + Math.sin(camYaw) * 5, 1.0 + (F.y || 0) * 0.6, F.z + Math.cos(camYaw) * 5);
      camPos.lerp(chasePos, 1 - Math.exp(-9 * dt));
      camLook.lerp(chaseLook, 1 - Math.exp(-11 * dt));
    }
    fov = damp(fov, fovT, 4, dt);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.position.copy(camPos);
    if (shake > 0) {
      shake = Math.max(0, shake - dt * 1.4);
      camera.position.x += (Math.random() - 0.5) * shake * 0.5;
      camera.position.y += (Math.random() - 0.5) * shake * 0.4;
      camera.position.z += (Math.random() - 0.5) * shake * 0.5;
    }
    camera.lookAt(camLook);
    // Tilt into drifts
    camRoll = damp(camRoll, phase === 'race' && !back && me.drift.on ? me.drift.side * 0.055 : 0, 4, dt);
    if (camRoll) camera.rotateZ(camRoll);
    camera.updateMatrixWorld();
    const f = podium ? W.pdp : F;
    envL.follow(tmp.set(f.x, 0, f.z));
    envL.sun.position.set(f.x + sunOff[0], sunOff[1], f.z + sunOff[2]);
  }

  // ---------------------------------------------------------------- podium (after a single race or a cup)
  // list: [{ id, slot }] first, second, third (and a fourth who waves)
  function showPodium(list) {
    podium = { t: 0, kids: [] };
    phase = 'over';
    const pg = W.pod.group;
    pg.updateMatrixWorld(true);
    const lookOf = (x) => {
      const rv = RIVALS.find((o) => o.id === x.id);
      return rv ? rv.look : x.id;
    };
    const top = list.slice(0, 3);
    const extra = [];
    // Homama always cheers for Roji when she wins, beside the podium if he is not on it
    const winner = top[0];
    for (const real of ['roji', 'homama']) if (!top.some((x) => x.id === real) && (racers.some((r) => r.def.id === real) || real === meId)) extra.push({ id: real });
    top.forEach((x, k) => {
      const kid = ctx.makeKid(lookOf(x));
      const spot = W.pod.spots[k];
      kid.root.position.copy(new THREE.Vector3(spot.x / 1.2, spot.y / 1.2, 0).applyMatrix4(pg.matrixWorld));
      kid.root.rotation.y = W.podYaw;
      K.bakeLiveKid(kid);
      W.group.add(kid.root);
      if (k === 0) {
        const cup = trophy(1.4);
        cup.rotation.x = Math.PI;
        cup.position.set(0, -0.3, 0.02);
        kid.arms[1].add(cup);
      }
      podium.kids.push({ kid, k, id: x.id });
    });
    extra.slice(0, 2).forEach((x, i) => {
      const kid = ctx.makeKid(lookOf(x));
      kid.root.position.copy(new THREE.Vector3(2.4 + i * 0.9, 0, 0.6).applyMatrix4(pg.matrixWorld));
      kid.root.rotation.y = W.podYaw - 0.4;
      K.bakeLiveKid(kid);
      W.group.add(kid.root);
      podium.kids.push({ kid, k: 3 + i, id: x.id });
    });
    podium.rojiWins = winner?.id === 'roji';
    for (const r of racers) r.kart.root.visible = false;
    if (ghost) ghost.kart.root.visible = false;
    fx.burst(new THREE.Vector3(W.pdp.x, 3, W.pdp.z), ['#ff7fa3', '#ffd166', '#ffffff', '#7fd3a7', '#6fb8ff'], 120);
    W.crowd.cheer(1);
    sfx.cheer(0.08, 2.2);
    ctx.sound?.ui?.('win');
  }
  function podiumUpdate(dt, t) {
    if (!podium) return;
    podium.t += dt;
    for (const pk of podium.kids) {
      const kid = pk.kid;
      const cheering = pk.id === 'homama' && podium.rojiWins;
      if (pk.k > 0 && pk.k < 3 && !kid.emoteType) kid.emote('cheer');
      if (pk.k >= 3 && !kid.emoteType) kid.emote(cheering ? 'cheer' : 'wave');
      kid.update(dt, t, 0, 0, 0);
      if (pk.k === 0) {
        const [aL, aR] = kid.arms;
        aR.rotation.set(0, 0, -2.6 + Math.sin(t * 6) * 0.15);
        aL.rotation.set(0, 0, 2.2 + Math.sin(t * 9) * 0.3);
        kid.body.position.y = Math.abs(Math.sin(t * 5)) * 0.08;
      }
      if (cheering && Math.floor(podium.t * 0.8) !== pk.hearted) {
        pk.hearted = Math.floor(podium.t * 0.8);
        kid.root.getWorldPosition(tmp);
        fx.heartsAt(tmp.setY(tmp.y + 1.8), 3);
      }
    }
    if (podium.t > 1.2 && Math.random() < dt * 2) fx.burst(new THREE.Vector3(W.pdp.x, 3.4, W.pdp.z), ['#ff7fa3', '#ffd166', '#ffffff', '#7fd3a7', '#6fb8ff'], 24);
  }

  // ---------------------------------------------------------------- HUD per frame
  let lastScore = '';
  function updateHud(dt) {
    const o = order();
    const place = o.indexOf(me) + 1;
    const lap = clamp(Math.floor(me.p / L) + 1, 1, LAPS);
    let s;
    if (trial) s = phase === 'intro' ? `Lap 1 / ${LAPS}` : `Lap ${lap} / ${LAPS} &nbsp; <b>${(me.finished ? me.time : raceT).toFixed(1)}</b> s`;
    else s = phase === 'intro' ? `Lap 1 / ${LAPS}` : `Lap ${lap} / ${LAPS} &nbsp; <b style="color:${me.def.tag}">${K.ord(me.finished ? me.place : place)}</b>`;
    if (opts.cupLabel) s = `${opts.cupLabel} &nbsp; ${s}`;
    if (s !== lastScore) {
      ctx.hud.score(s);
      lastScore = s;
    }
    const racing = phase === 'race' || phase === 'intro';
    hud.racing(racing && !podium);
    if (racing) {
      hud.slot(me, dt);
      hud.coins(me.coins);
      hud.map(W, racers);
    }
    hud.tagsUpdate(racers, camera, racing);
    // A heart banner on the final lap when Roji and Homama are first and second
    if (!heartSaid && partner && phase === 'race' && Math.floor(Math.max(me.p, partner.p) / L) + 1 >= LAPS) {
      const top2 = o.slice(0, 2);
      if (top2.includes(me) && top2.includes(partner)) {
        heartSaid = true;
        hud.heart(`${looks.roji.name} and ${looks.homama.name}, first and second!`);
        fx.heartsAt(tmp.set(me.x, 2.2, me.z), 5);
      }
    }
  }

  // ---------------------------------------------------------------- start
  for (const r of racers) poseRacer(r, 0.016, 0);
  updateCamera(1);
  hud.setTags(racers);
  hud.racing(true);
  const startTogether = () => {
    goTogether();
    for (const r of racers) poseRacer(r, 0.016, 0);
    updateCamera(1);
  };

  return {
    W,
    racers,
    me,
    partner,
    items,
    done,
    get phase() {
      return phase;
    },
    get raceT() {
      return raceT;
    },
    get introT() {
      return introT;
    },
    get together() {
      return together;
    },
    L,
    LAPS,
    trial,
    order,
    startTogether,
    regrid(g) {
      if (Array.isArray(g) && g.length) opts.grid = g;
    },
    partnerLeft,
    showPodium,
    get podiumT() {
      return podium ? podium.t : 0;
    },
    // Who stands where and who cheers (for the tests)
    get podium() {
      return podium && { rojiWins: !!podium.rojiWins, kids: podium.kids.map((pk) => ({ id: pk.id, k: pk.k, emote: pk.kid.emoteType || null, hearts: pk.hearted ?? null })) };
    },
    finishNow: () => forceFinish(),
    give(item) {
      me.item = item;
      me.held = ITEMS[item]?.held || 0;
      me.count = ITEMS[item]?.count || 0;
      me.roulette = 0;
    },
    warp(p) {
      for (const r of racers) {
        if (r.remote || r.finished) continue;
        r.p = p;
        r.mode = 'main';
        r.s = Sp(p);
        r.d = clamp(r.d, -LIM, LIM);
        const q = T.at(r.s, r.d);
        r.x = q.x;
        r.z = q.z;
        r.yaw = r.mvYaw = T.yaw(r.s);
        r.lastLap = Math.floor(p / L) + 1;
        r.lapStart = raceT;
        r.hint = -1;
        r.air = false;
        r.y = 0;
      }
    },
    update(dt, t, fast = 1) {
      readInput();
      if (together && phase !== 'intro') followRemote();
      acc += dt * fast;
      let n = 0;
      while (acc >= H && n < 14 * fast) {
        step(H, t + n * H, n === 0);
        acc -= H;
        n++;
      }
      if (acc > H * 3) acc = 0;
      if (phase === 'intro') updateIntro();
      for (const r of racers) poseRacer(r, dt, t);
      updateGhost();
      podiumUpdate(dt, t);
      items.update(dt, t);
      updateSparks(dt, t);
      sfx.engine(me.v, phase === 'race' || phase === 'done', me.boost > 0);
      shareMe();
      W.update(dt, t, { phase: phase === 'over' ? 'race' : phase, introT, raceT, cam: camera.position });
      // Crowd cheers as you pass the stand
      if (phase === 'race' && Math.abs(wrap(me.s, W.standS)) < 10 && cheerCd <= 0) {
        W.crowd.cheer(0.8);
        sfx.cheer(0.05, 1.3);
        cheerCd = 8;
      }
      updateCamera(dt * Math.min(fast, 3));
      updateHud(dt);
    },
    dispose() {
      items.dispose();
      for (const f of disposers) f();
      W.dispose();
      fxGroup.removeFromParent();
      fxGroup.traverse((o) => {
        o.geometry?.dispose?.();
        if (o.material) {
          for (const v of Object.values(o.material)) if (v?.isTexture) v.dispose();
          o.material.dispose?.();
        }
      });
    },
  };
}
