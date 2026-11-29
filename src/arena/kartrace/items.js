import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, heartShape, clamp, lerp } from '../../util.js';

// Kart Race items: what each does, how often it comes out of a box by place, and the system that runs
// projectiles, things on the road and their hits. Played together online, each device owns its own
// racers' items (the host also owns the computer racers) and says when one is used; the device of a
// kart that would be hit decides whether it was, and says so, so both screens agree.

export const ITEMS = {
  banana: { code: 1, name: 'Banana', pop: 'Banana!', held: 1 },
  bananas3: { code: 2, name: 'Triple bananas', pop: 'Triple bananas!', held: 3 },
  ball: { code: 3, name: 'Bouncy ball', pop: 'Bouncy ball!' },
  heart: { code: 4, name: 'Heart seeker', pop: 'Heart seeker!' },
  comet: { code: 5, name: 'Comet', pop: 'Comet!' },
  rocket: { code: 6, name: 'Rocket boost', pop: 'Rocket boost!' },
  rocket3: { code: 7, name: 'Triple rocket', pop: 'Triple rocket!', count: 3 },
  star: { code: 8, name: 'Star', pop: 'Star power!' },
  shield: { code: 9, name: 'Bubble shield', pop: 'Shield up!' },
  thunder: { code: 10, name: 'Thunder cloud', pop: 'Thunder cloud!' },
  mine: { code: 11, name: 'Shock mine', pop: 'Shock mine!' },
  barge: { code: 12, name: 'Barge', pop: 'Barge!' },
  magnet: { code: 13, name: 'Magnet', pop: 'Magnet!' },
  bolt: { code: 14, name: 'Bolt', pop: 'Bolt!' },
};
export const ITEM_IDS = Object.keys(ITEMS);
const BY_CODE = Object.fromEntries(ITEM_IDS.map((k) => [ITEMS[k].code, k]));

// Weights from the front of the race to the back: leaders get bananas and shields, the back gets boosts,
// heart seekers, stars and the comet.
const W_FRONT = { banana: 26, bananas3: 12, shield: 16, mine: 14, ball: 16, bolt: 10, barge: 6 };
const W_MID = { banana: 6, bananas3: 8, ball: 14, heart: 16, rocket: 12, bolt: 12, barge: 10, magnet: 8, mine: 6, shield: 6, rocket3: 4 };
const W_BACK = { rocket: 12, rocket3: 18, heart: 14, star: 12, magnet: 12, comet: 10, thunder: 8, bolt: 6, barge: 6 };
export function weights(f) {
  const out = {};
  const a = f < 0.5 ? W_FRONT : W_MID;
  const b = f < 0.5 ? W_MID : W_BACK;
  const k = f < 0.5 ? f * 2 : (f - 0.5) * 2;
  for (const id of ITEM_IDS) out[id] = lerp(a[id] || 0, b[id] || 0, k);
  return out;
}
export function rollItem(f, rand, { comet = true, thunder = true } = {}) {
  const w = weights(f);
  if (!comet || f < 0.3) w.comet = 0;
  if (!thunder || f < 0.45) w.thunder = 0;
  let sum = 0;
  for (const id of ITEM_IDS) sum += w[id];
  let x = rand() * sum;
  for (const id of ITEM_IDS) {
    x -= w[id];
    if (x <= 0) return id;
  }
  return 'banana';
}

// Line icons in the HUD slot (48 x 48)
const svg = (inner) => `<svg viewBox="0 0 48 48" width="40" height="40">${inner}</svg>`;
const BANANA = '<path d="M10 12c2 14 10 24 26 24 2 0 3 2 1 3-4 2-9 3-14 1C12 36 6 24 7 12c0-2 3-2 3 0z" fill="#ffd166" stroke="#c99a2e" stroke-width="2.2" stroke-linejoin="round"/><path d="M7 11l2-4 2 4" fill="#8b5e3c"/>';
const ROCKET = '<path d="M30 6c6 2 10 8 10 14L26 34l-12-12L28 8z" fill="#ff8a5b" stroke="#d0563a" stroke-width="2.2" stroke-linejoin="round"/><circle cx="30" cy="17" r="3.4" fill="#fffaf4"/><path d="M14 22l-6 2 4 4zM26 34l-2 6-4-4z" fill="#ffd166"/><path d="M15 33c-3 1-6 4-6 7 3 0 6-3 7-6" fill="#ffd166" stroke="#ff9a3c" stroke-width="1.6"/>';
export const ICONS = {
  banana: svg(BANANA),
  bananas3: svg(`<g transform="translate(-4 -3) scale(.62)">${BANANA}</g><g transform="translate(18 -3) scale(.62)">${BANANA}</g><g transform="translate(7 17) scale(.62)">${BANANA}</g>`),
  ball: svg('<circle cx="24" cy="24" r="16" fill="#7fd3a7" stroke="#3f9a6a" stroke-width="2.2"/><path d="M8 24c6-4 26-4 32 0M24 8c-4 6-4 26 0 32" fill="none" stroke="#fffaf4" stroke-width="3.2"/>'),
  heart: svg('<path d="M24 40C10 30 6 22 8 15c2-6 10-8 16-1 6-7 14-5 16 1 2 7-2 15-16 25z" fill="#ff5f8f" stroke="#d63c6c" stroke-width="2.2" stroke-linejoin="round"/><path d="M15 17c1-3 4-4 6-3" fill="none" stroke="#ffd6e2" stroke-width="2.4" stroke-linecap="round"/>'),
  comet: svg('<path d="M30 8l3.5 8 8.5 1-6.5 6 2 8.5-7.5-4.5-7.5 4.5 2-8.5-6.5-6 8.5-1z" fill="#8fd6ff" stroke="#3f8fd8" stroke-width="2" stroke-linejoin="round"/><path d="M18 26 6 40M14 22 5 30M22 32l-8 10" stroke="#c7a6ff" stroke-width="3" stroke-linecap="round"/>'),
  rocket: svg(ROCKET),
  rocket3: svg(`<g transform="translate(-2 -2) scale(.6)">${ROCKET}</g><g transform="translate(19 -2) scale(.6)">${ROCKET}</g><g transform="translate(8.5 18) scale(.6)">${ROCKET}</g>`),
  star: svg('<path d="M24 5l5.6 12 13 1.6-9.6 9 2.6 13L24 34l-11.6 6.6 2.6-13-9.6-9 13-1.6z" fill="#ffd166" stroke="#e0a02a" stroke-width="2.2" stroke-linejoin="round"/><circle cx="20" cy="22" r="1.8" fill="#3b2b3f"/><circle cx="28" cy="22" r="1.8" fill="#3b2b3f"/><path d="M20.5 27c2 2 5 2 7 0" fill="none" stroke="#3b2b3f" stroke-width="1.8" stroke-linecap="round"/>'),
  shield: svg('<circle cx="24" cy="24" r="16" fill="#cfeeff" fill-opacity=".8" stroke="#6fb8ff" stroke-width="2.4"/><path d="M15 18c2-4 6-6 10-6" fill="none" stroke="#fffaf4" stroke-width="3" stroke-linecap="round"/><circle cx="31" cy="31" r="2.2" fill="#fffaf4"/>'),
  thunder: svg('<path d="M12 26a8 8 0 0 1 2-15 10 10 0 0 1 19 2 7 7 0 0 1 1 13z" fill="#c7b8e8" stroke="#8a74c0" stroke-width="2.2" stroke-linejoin="round"/><path d="M24 26l-4 8h5l-3 9 9-12h-5l3-5z" fill="#ffd166" stroke="#e0a02a" stroke-width="1.6" stroke-linejoin="round"/>'),
  mine: svg('<ellipse cx="24" cy="31" rx="15" ry="7" fill="#ffd166" stroke="#e0a02a" stroke-width="2.2"/><path d="M11 30c0-9 6-15 13-15s13 6 13 15" fill="#ffe8a0" stroke="#e0a02a" stroke-width="2.2"/><path d="M25 19l-4 7h4l-3 6 7-9h-4l2-4z" fill="#ef5b6f"/><circle cx="24" cy="11" r="3" fill="#ef5b6f"/>'),
  barge: svg('<circle cx="24" cy="24" r="6" fill="#ff8fb1"/><circle cx="24" cy="24" r="12" fill="none" stroke="#ff8fb1" stroke-width="3"/><circle cx="24" cy="24" r="18.5" fill="none" stroke="#ffc2d4" stroke-width="3" stroke-dasharray="5 4"/>'),
  magnet: svg('<path d="M12 10v14a12 12 0 0 0 24 0V10h-8v14a4 4 0 0 1-8 0V10z" fill="#ef5b6f" stroke="#b83a4e" stroke-width="2.2" stroke-linejoin="round"/><path d="M12 10h8v6h-8zM28 10h8v6h-8z" fill="#d8dde6"/>'),
  bolt: svg('<path d="M8 20h18l-4-6 16 10-16 10 4-6H8z" fill="#8fe8ff" stroke="#3fb0d8" stroke-width="2.2" stroke-linejoin="round"/><path d="M4 26h6M6 32h4" stroke="#8fe8ff" stroke-width="2.4" stroke-linecap="round"/>'),
};

const HIT = { spin: 0, wobble: 1, bubble: 2, shrink: 3 };
const HIT_BY = ['spin', 'wobble', 'bubble', 'shrink'];
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;

// G: { racers, W, link, together(), me, fx, sfx, popMe(text, color, ms), group, rand }
export class Items {
  constructor(G) {
    this.G = G;
    this.list = []; // projectiles and things on the road
    this.gone = new Set(); // ids already removed here (a late message never brings one back)
    this.bursts = new Set();
    this.queue = [];
    this.flushT = 0;
    this.n = 0;
    this.cometLive = 0;
    this.thunderCd = 0;
    this.rings = [];
    this.log = []; // hits decided here and heard from the other device (tests read it)
    this.tmp = new THREE.Vector3();
    this.v1 = new THREE.Vector3();
    this.buildMeshes();
    this.off = G.link?.inRoom ? G.link.on('kv', (d) => this.receive(d)) : null;
  }

  // ---------------------------------------------------------------- visuals: one instanced mesh per kind
  buildMeshes() {
    const g = this.G.group;
    const IM = (geo, material, n, { cast = false, order = 0 } = {}) => {
      const im = new THREE.InstancedMesh(geo, material, n);
      im.count = 0;
      im.frustumCulled = false; // it starts empty, so three.js would size its bounds then and never draw it
      im.castShadow = cast;
      im.renderOrder = order;
      g.add(im);
      return im;
    };
    const paint = (geo, hex) => {
      geo = geo.index ? geo.toNonIndexed() : geo;
      const c = new THREE.Color(hex);
      const n = geo.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      geo.deleteAttribute('uv');
      return geo;
    };
    // Banana
    const body = new THREE.TorusGeometry(0.26, 0.09, 8, 14, 2.3);
    body.rotateZ(0.42);
    const parts = [paint(body, '#ffd166')];
    for (const a of [0.42, 0.42 + 2.3]) parts.push(paint(new THREE.SphereGeometry(0.05, 8, 6).translate(Math.cos(a) * 0.26, Math.sin(a) * 0.26, 0), '#8b5e3c'));
    const bg = mergeGeometries(parts);
    bg.rotateX(-Math.PI / 2 + 0.25);
    bg.translate(0, 0.12, 0);
    const vc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
    this.mBanana = IM(bg, vc, 40, { cast: true });
    // Bouncy ball: a striped beach ball
    const ballTex = canvasTexture(128, 64, (c, w, h) => {
      const cols = ['#7fd3a7', '#fffaf4', '#6fb8ff', '#fffaf4', '#ffd166', '#fffaf4', '#ff8fb1', '#fffaf4'];
      cols.forEach((k, i) => {
        c.fillStyle = k;
        c.fillRect((i * w) / 8, 0, w / 8 + 1, h);
      });
    });
    this.mBall = IM(new THREE.SphereGeometry(0.34, 14, 10), new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.35 }), 24, { cast: true });
    // Heart seeker
    const hg = new THREE.ExtrudeGeometry(heartShape(0.42), { depth: 0.16, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 8 });
    hg.center();
    hg.rotateZ(Math.PI);
    this.mHeart = IM(hg, new THREE.MeshStandardMaterial({ color: '#ff5f8f', roughness: 0.3, emissive: '#ff3f7f', emissiveIntensity: 0.5 }), 16, { cast: true });
    // Comet: a glowing star ball
    this.mComet = IM(new THREE.IcosahedronGeometry(0.55, 0), new THREE.MeshBasicMaterial({ color: '#9fdcff' }), 4);
    // Shock mine
    const mg = mergeGeometries([
      paint(new THREE.CylinderGeometry(0.42, 0.48, 0.14, 14).translate(0, 0.07, 0), '#ffd166'),
      paint(new THREE.SphereGeometry(0.36, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.13, 0), '#ffe8a0'),
      paint(new THREE.SphereGeometry(0.1, 10, 8).translate(0, 0.52, 0), '#ef5b6f'),
      paint(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 5).translate(0, 0.42, 0), '#3b2b3f'),
    ]);
    this.mMine = IM(mg, vc, 16, { cast: true });
    // Bolt shots
    this.mBolt = IM(new THREE.CapsuleGeometry(0.12, 0.9, 2, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#9ff0ff' }), 24);
    // Bubbles (the shield, and a kart floating up after a comet)
    this.mBubble = IM(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshStandardMaterial({ color: '#cfeeff', roughness: 0.05, transparent: true, opacity: 0.32, depthWrite: false, emissive: '#bfe6ff', emissiveIntensity: 0.25 }), 8, { order: 3 });
    // Star glow
    this.mStar = IM(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.42, depthWrite: false }), 8, { order: 3 });
    // Thunder clouds over shrunk karts
    const cg = mergeGeometries([new THREE.SphereGeometry(0.5, 10, 8), new THREE.SphereGeometry(0.38, 10, 8).translate(0.45, -0.08, 0), new THREE.SphereGeometry(0.36, 10, 8).translate(-0.44, -0.1, 0.05), new THREE.SphereGeometry(0.3, 10, 8).translate(0.1, -0.05, 0.36)]);
    this.mCloud = IM(cg, new THREE.MeshStandardMaterial({ color: '#c9bde6', roughness: 0.9, emissive: '#8a74c0', emissiveIntensity: 0.15 }), 8);
    // Rings (barge, mine pulse, comet splash)
    this.mRing = IM(new THREE.TorusGeometry(1, 0.08, 6, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }), 12, { order: 4 });
    // Magnet over the kart
    this.mMagnet = IM(
      mergeGeometries([paint(new THREE.TorusGeometry(0.22, 0.08, 8, 14, Math.PI).rotateZ(Math.PI), '#ef5b6f'), paint(new THREE.CylinderGeometry(0.08, 0.08, 0.2, 8).translate(0.22, 0.1, 0), '#d8dde6'), paint(new THREE.CylinderGeometry(0.08, 0.08, 0.2, 8).translate(-0.22, 0.1, 0), '#d8dde6')]),
      vc,
      8,
    );
    this.meshes = [this.mBanana, this.mBall, this.mHeart, this.mComet, this.mMine, this.mBolt, this.mBubble, this.mStar, this.mCloud, this.mRing, this.mMagnet];
  }

  // ---------------------------------------------------------------- ids and messages
  newId(r) {
    return (r.slot + 1) * 100000 + (this.n++ % 100000);
  }
  owns(r) {
    return !r.remote;
  }
  emit(ev) {
    if (!this.G.together()) return;
    this.queue.push(ev);
  }
  flush(dt) {
    this.flushT -= dt;
    if (!this.queue.length || this.flushT > 0) return;
    this.flushT = 0.13;
    // Small batches, each well under the message size
    let batch = [];
    let len = 0;
    const out = [];
    for (const e of this.queue) {
      const l = JSON.stringify(e).length + 1;
      if (len + l > 640 && batch.length) {
        out.push(batch);
        batch = [];
        len = 0;
      }
      batch.push(e);
      len += l;
    }
    if (batch.length) out.push(batch);
    this.queue.length = 0;
    for (const b of out) this.G.link.send('kv', { ri: this.G.ri || 0, e: b });
  }
  receive(d) {
    if (!d || !Array.isArray(d.e) || (d.ri || 0) !== (this.G.ri || 0)) return;
    for (const e of d.e) {
      if (!Array.isArray(e)) continue;
      try {
        if (e[0] === 'u') this.onUse(e);
        else if (e[0] === 'h') this.onHit(e);
        else if (e[0] === 'b') this.onBurst(e);
        else if (e[0] === 't') this.onThunder(e);
        else if (e[0] === 'p') for (const id of e.slice(1)) this.remove(id, false);
      } catch (err) {
        console.warn('kart item message', err?.message);
      }
    }
  }

  note(e) {
    if (this.log.length > 60) this.log.shift();
    this.log.push(e);
  }

  dispose() {
    this.off?.();
    this.queue.length = 0;
    this.list.length = 0;
  }

  bySlot(slot) {
    return this.G.racers.find((r) => r.slot === slot) || null;
  }

  // ---------------------------------------------------------------- using an item
  // aim: 1 ahead, -1 behind, 0 the item's usual way. Returns the item used (or null).
  use(r, aim = 0) {
    const id = r.item;
    if (!id || r.roulette > 0) return null;
    const G = this.G;
    r.used[id] = (r.used[id] || 0) + 1;
    const pop = (t, c = '#fff6c8') => r.me && G.popMe(t, c, 800);
    const near = G.near(r);
    switch (id) {
      case 'banana':
      case 'bananas3': {
        this.throwBanana(r, aim > 0);
        r.held = Math.max(0, r.held - 1);
        if (r.held <= 0) r.item = null;
        if (near) G.sfx.pop();
        if (r.me) pop(aim > 0 ? 'Banana, catch!' : 'Banana dropped!');
        return id;
      }
      case 'mine': {
        const p = this.behind(r, 2.2);
        this.spawn({ kind: 'mine', id: this.newId(r), owner: r.slot, x: p.x, z: p.z, t: 0 }, true);
        r.item = null;
        if (near) G.sfx.drop();
        pop('Shock mine!');
        return id;
      }
      case 'ball':
        this.fireBall(r, aim < 0);
        r.item = null;
        if (near) G.sfx.boing();
        pop('Bouncy ball!');
        return id;
      case 'heart': {
        const target = this.ahead(r);
        this.fireHeart(r, target);
        r.item = null;
        if (near) G.sfx.heart();
        pop('Heart seeker!', '#ffd6e2');
        return id;
      }
      case 'comet': {
        const lead = G.order().find((o) => !o.finished);
        if (!lead || lead === r) {
          // Nobody ahead: it sparkles off and comes to nothing
          r.item = null;
          pop('Comet!', '#cfe6ff');
          return id;
        }
        this.fireComet(r, lead);
        r.item = null;
        G.sfx.comet();
        pop('Comet!', '#cfe6ff');
        return id;
      }
      case 'rocket':
      case 'rocket3':
        G.boost(r, 1.3, 1.42);
        r.count = (r.count || 1) - 1;
        if (id === 'rocket' || r.count <= 0) {
          r.item = null;
          r.count = 0;
        }
        if (near) G.sfx.rocket();
        pop('Rocket boost!', '#ffe3a8');
        return id;
      case 'star':
        r.star = 7;
        r.item = null;
        G.sfx.star(r);
        pop('Star power!', '#fff1a8');
        return id;
      case 'shield':
        r.shield = 12;
        r.item = null;
        if (near) G.sfx.shield();
        pop('Shield up!', '#cfeeff');
        return id;
      case 'thunder': {
        const order = G.order();
        const k = order.indexOf(r);
        const victims = order.slice(0, Math.max(0, k)).filter((o) => !o.finished);
        r.item = null;
        this.thunderCd = 14;
        this.emit(['t', r.slot, ...victims.map((o) => o.slot)]);
        this.thunder(r, victims);
        return id;
      }
      case 'barge': {
        const bid = this.newId(r);
        this.burst(bid, r.x, r.z, 6.5, 'barge', r.slot, null, true);
        r.item = null;
        pop('Barge!', '#ffd0e6');
        return id;
      }
      case 'magnet':
        r.magnet = 3.5;
        r.item = null;
        if (near) G.sfx.magnet();
        pop('Magnet!', '#ffd6e2');
        return id;
      case 'bolt':
        r.bolts = 3;
        r.boltT = 0;
        r.item = null;
        pop('Bolt!', '#cff6ff');
        return id;
    }
    return null;
  }

  behind(r, k) {
    return { x: r.x - Math.sin(r.yaw) * k, z: r.z - Math.cos(r.yaw) * k };
  }
  // The racer just ahead in the order
  ahead(r) {
    const order = this.G.order();
    const k = order.indexOf(r);
    for (let i = k - 1; i >= 0; i--) if (!order[i].finished) return order[i];
    return null;
  }

  throwBanana(r, ahead) {
    const id = this.newId(r);
    if (ahead) {
      // Lobbed ahead: it lands about 14 m in front
      const it = { kind: 'banana', id, owner: r.slot, x: r.x + Math.sin(r.yaw) * 1.6, z: r.z + Math.cos(r.yaw) * 1.6, y: 0.8, vx: Math.sin(r.yaw) * (r.v + 9), vz: Math.cos(r.yaw) * (r.v + 9), vy: 5, t: 0, air: true };
      this.spawn(it, true);
    } else {
      const p = this.behind(r, 1.9);
      this.spawn({ kind: 'banana', id, owner: r.slot, x: p.x, z: p.z, t: 0 }, true);
    }
  }

  fireBall(r, back) {
    const T = this.G.W.T;
    const yaw = r.yaw + (back ? Math.PI : 0);
    const sp = 27;
    const ty = T.yaw(r.s);
    const a = yaw - ty;
    const it = { kind: 'ball', id: this.newId(r), owner: r.slot, s: r.s + (back ? -1.6 : 1.8) * Math.cos(a), d: r.mode === 'main' ? r.d : 0, vs: Math.cos(a) * sp, vd: Math.sin(a) * sp, t: 0, life: 6, bounces: 4, free: r.mode !== 'main', x: r.x + Math.sin(yaw) * 1.6, z: r.z + Math.cos(yaw) * 1.6, vx: Math.sin(yaw) * sp, vz: Math.cos(yaw) * sp };
    this.spawn(it, true);
  }

  fireHeart(r, target) {
    const it = { kind: 'heart', id: this.newId(r), owner: r.slot, target: target ? target.slot : -1, s: r.s + 1.5, d: r.mode === 'main' ? r.d : 0, t: 0, life: 9, free: r.mode !== 'main', x: r.x + Math.sin(r.yaw) * 1.6, z: r.z + Math.cos(r.yaw) * 1.6, vx: Math.sin(r.yaw) * 30, vz: Math.cos(r.yaw) * 30 };
    this.spawn(it, true);
    if (target?.me) this.G.warn('heart');
  }

  fireComet(r, lead) {
    const it = { kind: 'comet', id: this.newId(r), owner: r.slot, target: lead.slot, s: r.s, d: 0, y: 1.5, t: 0, life: 20, x: r.x, z: r.z };
    this.spawn(it, true);
    this.cometLive++;
    if (lead.me) this.G.warn('comet');
  }

  // A new projectile or thing on the road. mine: we made it here, so tell the other device.
  spawn(it, mine) {
    it.y = it.y ?? (it.kind === 'banana' || it.kind === 'mine' ? 0 : 0.42);
    this.list.push(it);
    if (mine) {
      const G = this.G;
      this.emit(['u', ITEMS[it.kind].code, it.id, it.owner, r2(it.x ?? 0), r2(it.z ?? 0), r2(it.s ?? 0), r2(it.d ?? 0), r2(it.vs ?? 0), r2(it.vd ?? 0), r2(it.vx ?? 0), r2(it.vz ?? 0), it.target ?? -1, it.free ? 1 : 0, it.air ? 1 : 0, Math.round(G.link?.now?.() ?? 0)]);
    }
    return it;
  }
  onUse(e) {
    const [, code, id, owner, x, z, s, d, vs, vd, vx, vz, target, free, air, at] = e;
    const kind = BY_CODE[code];
    if (!kind || this.gone.has(id) || this.list.some((o) => o.id === id)) return;
    this.note(['used', owner, kind]);
    const it = { kind, id, owner, x, z, s, d, vs, vd, vx, vz, target, free: !!free, t: 0 };
    if (kind === 'ball') Object.assign(it, { life: 6, bounces: 4 });
    if (kind === 'heart') it.life = 9;
    if (kind === 'comet') Object.assign(it, { life: 20, y: 1.5 });
    if (kind === 'bolt') it.life = 0.9;
    if (kind === 'banana' && air) Object.assign(it, { air: true, y: 0.8, vy: 5 });
    this.spawn(it, false);
    if (kind === 'comet') this.cometLive++;
    const tgt = this.bySlot(target);
    if (tgt?.me && (kind === 'heart' || kind === 'comet')) this.G.warn(kind);
    // Catch up with the time it spent on the way here
    const late = clamp(((this.G.link?.now?.() ?? at) - at) / 1000, 0, 0.5);
    for (let k = 0; k < Math.round(late * 60); k++) this.move(it, 1 / 60);
    if (this.G.near(this.bySlot(owner) || this.G.me)) {
      const sx = this.G.sfx;
      ({ banana: sx.pop, mine: sx.drop, ball: sx.boing, heart: sx.heart, comet: sx.comet, bolt: sx.zap }[kind] || (() => {}))();
    }
  }

  remove(id, tell, pairWith = null) {
    if (this.gone.has(id)) return null;
    this.gone.add(id);
    const k = this.list.findIndex((o) => o.id === id);
    const it = k >= 0 ? this.list.splice(k, 1)[0] : null;
    if (it?.kind === 'comet') this.cometLive = Math.max(0, this.cometLive - 1);
    if (tell) this.emit(pairWith !== null ? ['p', id, pairWith] : ['p', id]);
    return it;
  }

  // ---------------------------------------------------------------- hits
  // r is ours: decide the hit here. Returns 'hit' | 'block' | 'immune'.
  hit(r, kind, src = null) {
    const G = this.G;
    if (r.finished && kind !== 'bubble') return 'immune';
    if (r.star > 0 || r.inv > 0 || r.rescue > 0) return 'immune';
    if (kind !== 'shrink' && kind !== 'bubble' && r.shield > 0) {
      r.shield = 0;
      r.inv = 0.6;
      if (G.near(r)) {
        G.sfx.pop();
        G.fx.burst(this.tmp.set(r.x, 1, r.z), ['#cfeeff', '#ffffff', '#8fd6ff'], 16);
      }
      if (r.me) G.popMe('Shield saved you!', '#cfeeff', 900);
      this.note(['block', r.slot, kind, src]);
      return 'block';
    }
    if (kind === 'shrink' && r.shield > 0) {
      r.shield = 0;
      return 'block';
    }
    if ((kind === 'spin' || kind === 'wobble') && r.held > 0 && src !== 'banana' && src !== 'mine') {
      r.held -= 1;
      if (r.held <= 0 && (r.item === 'banana' || r.item === 'bananas3')) r.item = null;
      r.inv = 0.5;
      if (G.near(r)) G.sfx.pop();
      if (r.me) G.popMe('Banana blocked it!', '#fff6c8', 800);
      return 'block';
    }
    G.applyHit(r, kind, src);
    this.note(['hit', r.slot, kind, src]);
    return 'hit';
  }

  onHit(e) {
    const [, id, slot, res, code] = e;
    const it = this.remove(id, false);
    const r = this.bySlot(slot);
    if (!r) return;
    this.note(['heard', slot, res, BY_CODE[code] || '']);
    const G = this.G;
    if (G.near(r)) {
      if (res === 0) {
        G.fx.burst(this.tmp.set(r.x, 1, r.z), ['#ffd166', '#ffffff', '#ff8fb1'], 14);
        G.sfx.spin();
      } else G.sfx.pop();
    }
  }

  // Something round goes off: everyone near wobbles, spins or floats. Each device handles its own karts.
  burst(id, x, z, rad, what, owner, srcId, mine) {
    if (this.bursts.has(id)) return;
    this.bursts.add(id);
    const G = this.G;
    if (srcId !== null && srcId !== undefined) this.remove(srcId, false);
    const eff = what === 'barge' ? 'wobble' : what === 'comet' ? 'spin' : 'spin';
    this.ring(x, z, what === 'barge' ? '#ff8fb1' : what === 'comet' ? '#9fdcff' : '#ffd166', rad);
    if (G.near({ x, z })) {
      if (what === 'barge') G.sfx.barge();
      else if (what === 'mine') G.sfx.zap();
    }
    for (const r of G.racers) {
      if (!this.owns(r) || r.slot === owner) continue;
      const dd = Math.hypot(r.x - x, r.z - z);
      if (dd > rad) continue;
      if (what === 'barge') {
        // Pushed away, and a little wobble
        const k = (1 - dd / rad) * 7 + 3;
        r.push = { x: ((r.x - x) / (dd || 1)) * k, z: ((r.z - z) / (dd || 1)) * k, t: 0.35 };
      }
      const res = this.hit(r, eff, what);
      if (G.together() && !mine) this.emit(['h', id * 10 + r.slot, r.slot, res === 'hit' ? 0 : 1, 0]);
    }
    if (mine) this.emit(['b', id, r2(x), r2(z), r2(rad), what === 'barge' ? 1 : what === 'comet' ? 2 : 0, owner, srcId ?? -1]);
  }
  onBurst(e) {
    const [, id, x, z, rad, w, owner, src] = e;
    this.burst(id, x, z, rad, w === 1 ? 'barge' : w === 2 ? 'comet' : 'mine', owner, src >= 0 ? src : null, false);
    if (w === 2) this.splash(x, z, false);
  }

  thunder(from, victims) {
    const G = this.G;
    G.sfx.thunder();
    if (from.me) G.popMe('Thunder cloud!', '#e6dcff', 900);
    for (const r of victims) {
      if (G.near(r)) G.fx.burst(this.tmp.set(r.x, 2.2, r.z), ['#ffd166', '#ffffff', '#c7b8e8'], 10);
      if (!this.owns(r)) continue;
      this.hit(r, 'shrink', 'thunder');
    }
    G.flash?.();
  }
  onThunder(e) {
    const from = this.bySlot(e[1]);
    const victims = e.slice(2).map((s) => this.bySlot(s)).filter(Boolean);
    if (from) this.thunder(from, victims);
  }

  splash(x, z, big = true) {
    const G = this.G;
    this.ring(x, z, '#9fdcff', 5);
    this.ring(x, z, '#ffffff', 3.5);
    if (G.near({ x, z })) {
      G.fx.burst(this.tmp.set(x, 1.2, z), ['#9fdcff', '#ffffff', '#c7a6ff', '#ffd166'], big ? 60 : 40);
      G.sfx.sparkle();
    }
  }

  ring(x, z, color, rad) {
    if (this.rings.length > 10) this.rings.shift();
    this.rings.push({ x, z, t: 0, rad, color: new THREE.Color(color) });
  }

  // ---------------------------------------------------------------- simulation (fixed steps)
  move(it, h) {
    const G = this.G;
    const T = G.W.T;
    it.t += h;
    if (it.kind === 'banana' && it.air) {
      it.x += it.vx * h;
      it.z += it.vz * h;
      it.vy -= 20 * h;
      it.y += it.vy * h;
      if (it.y <= 0) {
        it.y = 0;
        it.air = false;
      }
      return;
    }
    if (it.kind === 'banana' || it.kind === 'mine') return;
    if (it.kind === 'bolt') {
      it.x += it.vx * h;
      it.z += it.vz * h;
      return;
    }
    if (it.kind === 'comet') {
      const tg = this.bySlot(it.target);
      const sp = 40;
      if (tg && !it.dive) {
        const gap = G.W.wrap(tg.s, it.s);
        it.s = T.mod(it.s + Math.min(sp * h, Math.max(0.5, gap)));
        it.y = Math.min(5, it.y + h * 8);
        const q = T.at(it.s, 0, this.tmp);
        it.x = q.x;
        it.z = q.z;
        if (Math.hypot(tg.x - it.x, tg.z - it.z) < 9 && Math.abs(gap) < 9) it.dive = true;
      } else if (tg) {
        const dx = tg.x - it.x;
        const dz = tg.z - it.z;
        const l = Math.hypot(dx, dz) || 1;
        const k = Math.min(1, (22 * h) / l);
        it.x += dx * k;
        it.z += dz * k;
        it.y = Math.max(tg.y + 0.6, it.y - 14 * h);
      }
      return;
    }
    // Ball and heart: along the road (s, d), or straight across when off it
    if (it.kind === 'heart') {
      const tg = this.bySlot(it.target);
      if (tg && !tg.finished) {
        const dist = Math.hypot(tg.x - it.x, tg.z - it.z);
        if (dist < 16 || it.free) {
          it.free = true;
          const want = Math.atan2(tg.x - it.x, tg.z - it.z);
          let cur = Math.atan2(it.vx, it.vz);
          let dA = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
          cur += clamp(dA, -7 * h, 7 * h);
          it.vx = Math.sin(cur) * 31;
          it.vz = Math.cos(cur) * 31;
          it.x += it.vx * h;
          it.z += it.vz * h;
          return;
        }
        it.s = T.mod(it.s + 31 * h);
        it.d += clamp((tg.mode === 'main' ? tg.d : 0) - it.d, -4 * h, 4 * h);
      } else if (it.free) {
        it.x += it.vx * h;
        it.z += it.vz * h;
        return;
      } else it.s = T.mod(it.s + 31 * h);
      const q = T.at(it.s, it.d, this.tmp);
      it.x = q.x;
      it.z = q.z;
      return;
    }
    if (it.kind === 'ball') {
      if (it.free) {
        it.x += it.vx * h;
        it.z += it.vz * h;
        const pr = T.project(it.x, it.z, it.hint ?? -1);
        it.hint = pr.i;
        // Back over the road: carry on along it
        if (Math.abs(pr.d) < G.W.hw - 0.5 && it.t > 0.2) {
          it.free = false;
          it.s = pr.s;
          it.d = pr.d;
          const a = Math.atan2(it.vx, it.vz) - T.yaw(pr.s);
          it.vs = Math.cos(a) * 27;
          it.vd = Math.sin(a) * 27;
        }
        return;
      }
      it.s = T.mod(it.s + it.vs * h);
      it.d += it.vd * h;
      const lim = G.W.hw - 0.4;
      if (Math.abs(it.d) > lim) {
        it.d = Math.sign(it.d) * lim;
        it.vd = -it.vd * 0.9;
        it.bounces--;
        if (G.near(it)) G.sfx.bonk();
        G.W.bumpAt(it.s, Math.sign(it.d));
      }
      const q = T.at(it.s, it.d, this.tmp);
      it.x = q.x;
      it.z = q.z;
    }
  }

  step(h) {
    const G = this.G;
    this.thunderCd -= h;
    // Bolts leave their kart one after another
    for (const r of G.racers) {
      if (!r.bolts || r.remote) continue;
      r.boltT -= h;
      if (r.boltT > 0) continue;
      r.boltT = 0.22;
      r.bolts--;
      // A little aim help: towards the nearest kart in front, within a narrow cone
      let yaw = r.yaw + (G.rand() - 0.5) * 0.04;
      let bestD = 38;
      for (const o of G.racers) {
        if (o === r || o.finished) continue;
        const dx = o.x - r.x;
        const dz = o.z - r.z;
        const dist = Math.hypot(dx, dz);
        const a = Math.atan2(dx, dz);
        if (dist < bestD && Math.abs(Math.atan2(Math.sin(a - r.yaw), Math.cos(a - r.yaw))) < 0.32) {
          bestD = dist;
          const lead = dist / 50;
          yaw = Math.atan2(dx + Math.sin(o.mvYaw ?? o.yaw) * o.v * lead, dz + Math.cos(o.mvYaw ?? o.yaw) * o.v * lead);
        }
      }
      this.spawn({ kind: 'bolt', id: this.newId(r), owner: r.slot, x: r.x + Math.sin(yaw) * 1.5, z: r.z + Math.cos(yaw) * 1.5, vx: Math.sin(yaw) * (46 + r.v), vz: Math.cos(yaw) * (46 + r.v), t: 0, life: 0.9 }, true);
      if (G.near(r)) G.sfx.zap();
    }
    for (let k = this.list.length - 1; k >= 0; k--) {
      const it = this.list[k];
      this.move(it, h);
      const life = it.life ?? (it.kind === 'banana' ? 60 : it.kind === 'mine' ? 30 : 10);
      if (it.t > life || (it.kind === 'ball' && it.bounces < 0)) {
        this.list.splice(k, 1);
        this.gone.add(it.id);
        if (it.kind === 'comet') this.cometLive = Math.max(0, this.cometLive - 1);
        if (it.kind === 'ball' && G.near(it)) G.fx.puff(this.tmp.set(it.x, 0.4, it.z));
        continue;
      }
    }
    // Projectiles meet things on the road (decided by whoever owns the moving one)
    outer: for (const a of [...this.list]) {
      if (a.kind !== 'ball' && a.kind !== 'heart' && a.kind !== 'bolt') continue;
      if (this.gone.has(a.id)) continue;
      const owner = this.bySlot(a.owner);
      if (owner && !this.owns(owner)) continue;
      for (const b of this.list) {
        if (b === a || (b.kind !== 'banana' && b.kind !== 'mine' && b.kind !== 'ball')) continue;
        if (b.kind === 'ball' && a.kind === 'ball' && b.id < a.id) continue;
        if (Math.hypot(a.x - b.x, a.z - b.z) < 0.8 && Math.abs((a.y || 0) - (b.y || 0)) < 1) {
          if (G.near(a)) {
            G.fx.puff(this.tmp.set(b.x, 0.4, b.z));
            G.sfx.pop();
          }
          const ida = a.id;
          const idb = b.id;
          this.remove(ida, false);
          this.remove(idb, false);
          this.emit(['p', ida, idb]);
          continue outer;
        }
      }
    }
    // Our karts meet projectiles
    for (const r of G.racers) {
      if (!this.owns(r)) continue;
      for (let k = this.list.length - 1; k >= 0; k--) {
        const it = this.list[k];
        if (!it) continue;
        const rad = it.kind === 'mine' ? 2.4 : it.kind === 'comet' ? 1.6 : it.kind === 'bolt' ? 1.25 : 1.0;
        if (it.kind === 'banana' && it.air) continue;
        if (it.owner === r.slot) {
          if (it.kind === 'heart' || it.kind === 'bolt' || it.kind === 'comet') continue;
          if ((it.kind === 'banana' || it.kind === 'mine') && it.t < 1.2) continue;
          if (it.kind === 'ball' && it.t < 0.6) continue;
        }
        if (it.kind === 'mine' && it.t < 0.7) continue;
        if (it.kind === 'comet' && (it.target !== r.slot || !it.dive)) continue;
        const dy = Math.abs((it.y || 0) - (r.y || 0));
        if (dy > (it.kind === 'comet' ? 3 : 1.3)) continue;
        if (Math.hypot(r.x - it.x, r.z - it.z) > rad) continue;
        if (it.kind === 'mine') {
          // A pulse round the mine
          this.burst(it.id * 10 + 1, it.x, it.z, 3.4, 'mine', -1, it.id, true);
          continue;
        }
        if (it.kind === 'comet') {
          this.remove(it.id, false);
          const res = this.hit(r, 'bubble', 'comet');
          this.emit(['h', it.id, r.slot, res === 'hit' ? 0 : 1, ITEMS.comet.code]);
          this.splash(it.x, it.z, true);
          // The sparkle splash knocks the karts round the leader too
          this.burst(it.id * 10 + 2, r.x, r.z, 4.5, 'comet', r.slot, null, true);
          continue;
        }
        this.remove(it.id, false);
        const eff = it.kind === 'bolt' ? 'wobble' : 'spin';
        const res = this.hit(r, eff, it.kind);
        this.emit(['h', it.id, r.slot, res === 'hit' ? 0 : res === 'block' ? 1 : 2, ITEMS[it.kind].code]);
        if (G.near(r)) G.fx.burst(this.tmp.set(it.x, 0.8, it.z), it.kind === 'heart' ? ['#ff5f8f', '#ffd6e2', '#ffffff'] : ['#ffd166', '#ffffff', '#7fd3a7'], 14);
      }
    }
  }

  // Any held bananas trail behind; triple bananas circle round
  heldPos(r, i, t) {
    if (r.held >= 2 || (r.item === 'bananas3' && r.held > 0)) {
      const a = t * 3.2 + (i / Math.max(1, r.held)) * Math.PI * 2;
      return { x: r.x + Math.sin(a) * 1.35, y: (r.y || 0) + 0.1, z: r.z + Math.cos(a) * 1.35, yaw: a };
    }
    return { x: r.x - Math.sin(r.yaw) * 1.45, y: (r.y || 0) + 0.05, z: r.z - Math.cos(r.yaw) * 1.45, yaw: r.yaw };
  }

  // ---------------------------------------------------------------- per frame visuals
  update(dt, t) {
    const G = this.G;
    this.flush(dt);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const s = new THREE.Vector3();
    const c = new THREE.Color();
    const put = (im, n, x, y, z, yaw, sc, color) => {
      if (n >= im.instanceMatrix.count) return n;
      q.setFromEuler(e.set(0, yaw, 0));
      im.setMatrixAt(n, m.compose(p.set(x, y, z), q, typeof sc === 'number' ? s.setScalar(sc) : sc));
      if (color) im.setColorAt(n, color);
      return n + 1;
    };
    const cnt = {};
    for (const im of this.meshes) cnt[im.uuid] = 0;
    const add = (im, ...a) => (cnt[im.uuid] = put(im, cnt[im.uuid], ...a));
    for (const it of this.list) {
      const sc = Math.min(1, it.t * 6 + 0.3);
      if (it.kind === 'banana') add(this.mBanana, it.x, it.y || 0, it.z, (it.id % 7) * 0.9, 1.3 * sc);
      else if (it.kind === 'mine') {
        add(this.mMine, it.x, 0, it.z, t, sc * (it.t > 0.7 ? 1 + Math.max(0, Math.sin(t * 9)) * 0.06 : 1));
      } else if (it.kind === 'ball') add(this.mBall, it.x, 0.34 + Math.abs(Math.sin(it.t * 9)) * 0.25, it.z, it.t * 8, 1);
      else if (it.kind === 'heart') {
        add(this.mHeart, it.x, 0.8 + Math.sin(it.t * 10) * 0.1, it.z, it.t * 7, 1.5);
        if (G.near(it) && Math.random() < 0.6) G.spark(this.tmp.set(it.x, 0.8, it.z), this.v1.set((Math.random() - 0.5) * 1.5, 1.2, (Math.random() - 0.5) * 1.5), Math.random() < 0.5 ? '#ff8fb1' : '#ffd6e2', 0.45, 1.3);
      } else if (it.kind === 'comet') {
        add(this.mComet, it.x, it.y, it.z, t * 5, 1.6 + Math.sin(t * 20) * 0.15);
        if (G.near(it, 60)) for (let k = 0; k < 2; k++) G.spark(this.tmp.set(it.x, it.y, it.z), this.v1.set((Math.random() - 0.5) * 2, 1, (Math.random() - 0.5) * 2), ['#9fdcff', '#c7a6ff', '#ffffff', '#ffd166'][Math.floor(Math.random() * 4)], 0.7, 2);
      } else if (it.kind === 'bolt') add(this.mBolt, it.x, 0.55, it.z, Math.atan2(it.vx, it.vz), 1);
    }
    for (const r of G.racers) {
      if (!r.kart.root.visible) continue;
      const y = r.y || 0;
      const held = r.held || 0;
      for (let i = 0; i < held; i++) {
        const hp = this.heldPos(r, i, t);
        add(this.mBanana, hp.x, hp.y, hp.z, hp.yaw, 1.15);
      }
      if (r.shield > 0) add(this.mBubble, r.x, y + 0.75, r.z, 0, s.set(1.35, 1.2, 1.5).multiplyScalar(r.scale || 1));
      if (r.bubble > 0 || r.rescue > 0) add(this.mBubble, r.x, y + 0.7, r.z, 0, 1.6);
      if (r.star > 0) add(this.mStar, r.x, y + 0.7, r.z, 0, s.set(1.5, 1.25, 1.75), c.setHSL((t * 1.5) % 1, 1, 0.62));
      if (r.scale < 0.95) add(this.mCloud, r.x, y + 2.3 + Math.sin(t * 3 + r.slot) * 0.1, r.z, t * 0.5, 1);
      if (r.magnet > 0) add(this.mMagnet, r.x + Math.sin(r.yaw) * 0.2, y + 2.0, r.z + Math.cos(r.yaw) * 0.2, r.yaw, 1.2);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const rg = this.rings[i];
      rg.t += dt;
      if (rg.t > 0.6) {
        this.rings.splice(i, 1);
        continue;
      }
      const k = rg.t / 0.6;
      add(this.mRing, rg.x, 0.3, rg.z, 0, s.set(rg.rad * (0.3 + k), 1 + k * 2, rg.rad * (0.3 + k)), c.copy(rg.color).multiplyScalar(1 - k));
    }
    for (const im of this.meshes) {
      im.count = cnt[im.uuid];
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  }

  // Item chatter for the computer racers: defend from behind, fire when someone is ahead and in line,
  // keep a star for a straight.
  think(r, h) {
    if (!r.item || r.roulette > 0 || r.finished || r.remote) return;
    const G = this.G;
    r.aiT = (r.aiT ?? 0.8 + G.rand() * 1.5) - h;
    if (r.aiT > 0) return;
    r.aiT = 0.25;
    r.aiHold = (r.aiHold || 0) + 0.25;
    const W = G.W;
    const order = G.order();
    const k = order.indexOf(r);
    const ahead = k > 0 ? order[k - 1] : null;
    const behind = order[k + 1] || null;
    const gapA = ahead ? ahead.p - r.p : 999;
    const gapB = behind ? r.p - behind.p : 999;
    const inLine = ahead && gapA < 26 && Math.abs((ahead.mode === 'main' ? ahead.d : 0) - r.d) < 1.6 && Math.abs(W.T.bend(W.T.mod(r.s + 10))) < 0.035;
    const straight = Math.abs(W.T.bend(W.T.mod(r.s + 12))) < 0.02 && Math.abs(W.T.bend(W.T.mod(r.s + 28))) < 0.025;
    const threat = this.list.some((it) => (it.kind === 'heart' || it.kind === 'comet') && it.target === r.slot);
    const id = r.item;
    let go = false;
    let aim = 0;
    switch (id) {
      case 'banana':
      case 'bananas3':
      case 'mine':
        // Keep it behind as a guard; drop it when someone is right behind, or now and then
        if (gapB < 7 || r.aiHold > 14) go = true;
        if (id !== 'mine' && inLine && gapA < 16 && G.rand() < 0.3) {
          go = true;
          aim = 1;
        }
        break;
      case 'ball':
      case 'bolt':
        go = inLine || (gapB < 5 && id === 'ball' && G.rand() < 0.4) || r.aiHold > 12;
        if (!inLine && gapB < 5 && id === 'ball') aim = -1;
        break;
      case 'heart':
        go = !!ahead && gapA < 70 && !ahead.finished;
        break;
      case 'comet':
      case 'thunder':
        go = k > 0 && r.aiHold > 1;
        break;
      case 'rocket':
      case 'rocket3':
        go = straight || threat || r.aiHold > 8;
        break;
      case 'star':
        go = straight || threat || r.aiHold > 10;
        break;
      case 'shield':
        go = threat || gapB < 9 || r.aiHold > 6;
        break;
      case 'barge':
        go = G.racers.some((o) => o !== r && Math.hypot(o.x - r.x, o.z - r.z) < 5) || r.aiHold > 12;
        break;
      case 'magnet':
        go = (ahead && gapA > 6 && gapA < 40) || r.aiHold > 10;
        break;
    }
    if (go) {
      r.aiHold = 0;
      if (this.use(r, aim)) r.aiT = id === 'rocket3' || id === 'bananas3' ? 0.9 + G.rand() : 1 + G.rand() * 2;
    }
  }
}

export { HIT, HIT_BY, r3 };
