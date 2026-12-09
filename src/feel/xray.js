import * as THREE from 'three';

// Roji and Homama stay readable behind a house or a tree: where something stands between a kid and the
// camera, the kid's shape shows through it as a soft flat silhouette.
//
// How: every solid piece of a kid gets a twin that shares its geometry and follows it, drawn after the
// town and before the kid, and only where the picture so far is nearer than the twin (depth test
// "greater"). The kid drawn afterwards covers its own twin, so only the hidden part shows.
//
// When: the twins cost a draw each, so they are on only while a kid really is hidden. Two checks, neither
// a raycast (phones keep no vertex data on the CPU to cast against):
// 1. a cheap look every few frames for a tree or a wall to the south of the player (the camera looks
//    north). It says yes far too often (a low fence counts), so it only arms the second check;
// 2. the graphics chip is asked whether a small box at the kid's chest drew any pixel after the town
//    (an occlusion query, WebGL 2). No pixel: the kid is behind something. The answer comes a frame or
//    two later. Where queries are missing, the first check decides alone.

const LOOK_EVERY = 3; // frames between looks for something in the way
const MIN_PIECE = 0.105; // metres: smaller pieces of a kid get no twin
const SYNC_EVERY = 24; // frames between checks that the twins still match the kid (a new outfit rebuilds it)

export function makeXray(scene, world, physics, colors, renderer) {
  const group = new THREE.Group();
  group.name = 'xray';
  scene.add(group);
  const gl = renderer.getContext();
  let canQuery = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  const probeGeo = new THREE.BoxGeometry(0.14, 0.45, 0.1);
  const probeMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const sets = {};
  for (const id of Object.keys(colors)) {
    const mat = new THREE.MeshBasicMaterial({ color: colors[id], depthFunc: THREE.GreaterDepth, depthWrite: false, fog: false, alphaHash: true, opacity: 0 });
    const set = (sets[id] = { mat, twins: [], used: 0, k: 0, hold: 0, hidden: !canQuery, pending: false, open: false, age: 0, query: canQuery ? gl.createQuery() : null, probe: null });
    // One tiny piece that is always there (under the ground), so the shader is made during the loading
    // warm-up and not on the first walk behind a house
    const warm = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), mat);
    warm.position.set(0, -40, 0);
    warm.castShadow = warm.receiveShadow = false;
    group.add(warm);
    // The box the graphics chip is asked about: drawn after the town, writes nothing
    const probe = (set.probe = new THREE.Mesh(probeGeo, probeMat));
    probe.renderOrder = 1;
    probe.castShadow = probe.receiveShadow = false;
    probe.visible = false;
    probe.onBeforeRender = () => {
      if (!canQuery || set.pending) return;
      try {
        gl.beginQuery(gl.ANY_SAMPLES_PASSED, set.query);
        set.open = true;
      } catch {
        canQuery = false;
      }
    };
    probe.onAfterRender = () => {
      if (!set.open) return;
      gl.endQuery(gl.ANY_SAMPLES_PASSED);
      set.open = false;
      set.pending = true;
    };
    group.add(probe);
  }
  let want = false;
  let frame = 0;
  let last = null;
  const at = new THREE.Vector3();

  const twin = (set) => {
    const g = new THREE.Mesh(undefined, set.mat);
    g.matrixAutoUpdate = false;
    g.matrixWorldAutoUpdate = false;
    g.castShadow = g.receiveShadow = false;
    g.renderOrder = 1;
    g.visible = false;
    group.add(g);
    set.twins.push(g);
    return g;
  };
  // Pair every solid, visible piece under `o` with a twin
  const pair = (set, o) => {
    if (!o.visible) return;
    if (o.isMesh && !o.isSprite && o.geometry?.attributes?.position) {
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      // Small pieces (eyes, buttons, laces) are left out: the shape reads without them at half the draws
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if (m && !m.transparent && m.depthWrite !== false && m.visible !== false && o.geometry.boundingSphere.radius > MIN_PIECE) {
        const g = set.twins[set.used] || twin(set);
        set.used++;
        g.geometry = o.geometry;
        g.userData.src = o;
        g.visible = true;
        o.renderOrder = 2; // the kid is drawn after its twins and covers them
      }
    }
    const ch = o.children;
    for (let i = 0; i < ch.length; i++) pair(set, ch[i]);
  };
  const sync = (set, a) => {
    set.used = 0;
    pair(set, a.kid.root);
    for (let i = set.used; i < set.twins.length; i++) set.twins[i].visible = false;
  };
  const hide = (set) => {
    for (const g of set.twins) g.visible = false;
    set.used = 0;
  };

  // Is something tall just to the south of (x, z)? Generous on purpose: a wrong yes only costs a few draws.
  const inTheWay = (x, z) => {
    const trees = world.trees;
    for (let i = 0; i < trees.length; i++) {
      const t = trees[i];
      const dz = t.z - z;
      if (dz > 0.2 && dz < 3.6 * t.s + 1.2 && Math.abs(t.x - x) < 1.5 * t.s + 0.4) return true;
    }
    const list = physics.near(x, z + 3.5, 4.5);
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c.isCar) continue;
      const box = c.type !== 'circle';
      const ex = box ? c.hw : c.r;
      const ez = box ? c.hd : c.r;
      let reach;
      if (c.h !== undefined) {
        if (c.h < 1) continue;
        reach = c.h * 1.2 + 0.5;
      } else {
        // No height known: long walls and thick blocks count (houses), posts and short rails do not
        if (Math.max(ex, ez) < 1.2) continue;
        reach = 7;
      }
      if (Math.abs(c.x - x) < ex + 0.5 && c.z + ez > z + 0.2 && c.z - ez - z < reach) return true;
    }
    return false;
  };

  return {
    group,
    // on: outdoors and on foot, a scooter or the pony. p: the player's actor.
    update(dt, on, p, actors) {
      frame++;
      if (!on) want = false;
      else if (frame % LOOK_EVERY === 0) want = inTheWay(p.pos.x, p.pos.z);
      const resync = last === null || frame - last >= SYNC_EVERY;
      for (const id in sets) {
        const set = sets[id];
        const a = actors[id];
        if (!a) continue;
        // The answer to the last question, if it has come
        if (set.pending && gl.getQueryParameter(set.query, gl.QUERY_RESULT_AVAILABLE)) {
          set.hidden = !gl.getQueryParameter(set.query, gl.QUERY_RESULT);
          set.pending = false;
          set.age = 0;
        }
        const armed = on && want;
        // Indoors, in the car, in a minigame: gone at once (no fade to finish in another place)
        if (!on && set.k > 0) {
          hide(set);
          set.k = 0;
        }
        set.probe.visible = armed && canQuery;
        if (!armed) set.hidden = !canQuery; // an old answer does not count the next time
        if (armed) {
          a.kid.root.getWorldPosition(at);
          set.probe.position.set(at.x, at.y + 0.9, at.z);
          // No answer for a while (the box is off the screen): not hidden
          set.age += dt;
          if (canQuery && set.age > 0.6) set.hidden = false;
          if (!canQuery) set.hidden = true;
          if (set.hidden) set.hold = 0.35;
        }
        set.hold = Math.max(0, set.hold - dt);
        const target = armed && (set.hidden || set.hold > 0) ? 1 : 0;
        set.k += (target - set.k) * (1 - Math.exp(-(target ? 22 : 10) * dt));
        if (target === 0 && set.k < 0.02) {
          if (set.used) hide(set);
          set.k = 0;
          continue;
        }
        if (resync || !set.used) sync(set, a);
        set.mat.opacity = 0.62 * set.k;
        a.kid.root.updateWorldMatrix(true, true);
        for (let i = 0; i < set.used; i++) {
          const g = set.twins[i];
          const src = g.userData.src;
          // A piece taken off or rebuilt since the last check: hide its twin until the next check
          if (!src.parent || g.geometry !== src.geometry) g.visible = false;
          else g.matrixWorld.copy(src.matrixWorld);
        }
      }
      if (resync) last = frame;
    },
    state: () => ({ armed: want, query: canQuery, kids: Object.fromEntries(Object.entries(sets).map(([id, s]) => [id, { k: +s.k.toFixed(2), hidden: s.hidden, twins: s.used }])) }),
  };
}
