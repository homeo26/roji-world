import { bootProfile, savedRoom, takeGo, setGo, useSolo, watchOffline, builtOnce } from './online/profile.js';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STOPS } from './config.js';
import { World, islandSdf, shoreWobble, PADS, FUTURE, CAR_SPOT, snowAt } from './world.js';
import { Station, BUILDERS, makePony } from './stations.js';
import { makeScooter } from './scooter.js';
import { BigMap } from './bigmap.js';
import { installTextureMemory, memoryNote, releaseCanvases, releaseGeometry, warmAhead, warmDone, warmPlace, warmRoom, warmTotal } from './engine/texmem.js';
import { buildYumYum, buildPlaza } from './places.js';
import { Kid } from './kid.js';
import { Car } from './car.js';
import { Effects } from './fx.js';
import { Splash } from './feel/splash.js';
import { DriftFx } from './feel/drift.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import { UI, Minimap } from './ui.js';
import { loadLooks, saveLooks } from './looks.js';
import { avatar } from './games/avatar.js';
import { openGame, isGameOpen, closeOpenGame } from './games/shell.js';
import { GAMES, gamesAt } from './games/registry.js';
import { damp, dampAngle, clamp, canvasTexture, easeInOut, Tweens, bakeStatic } from './util.js';
import { colorBake } from './places/driving/kit.js';
import * as UTIL from './util.js';
import { ICONS } from './icons.js';
import { Daylight, TIME_CHOICES } from './engine/daylight.js';
import { Weather, WEATHER_CHOICES } from './engine/weather.js';
import { WeatherFx } from './weatherfx.js';
import { choose } from './engine/choose.js';
import { Physics } from './engine/physics.js';
import { createQuality, thinShadows } from './engine/quality.js';
import { Spaces } from './engine/spaces.js';
import { Activities } from './engine/activities.js';
import { ArenaHost } from './engine/arena.js';
import { loadProps } from './engine/props.js';
import { ARENAS, LIFE, STOP_MODULES } from './engine/manifest.js';
import { Life } from './engine/life.js';
import { makeActor, stepWalker, stepVertical, tryJump, faceTo, syncKid, airOf, RADIUS } from './engine/movement.js';
import { makeFollow } from './feel/follow.js';
import { groundKind } from './feel/ground.js';
import { makeXray } from './feel/xray.js';

const STORE = 'roji-weekends-stamps-v1';
const PLAYER_KEY = 'roji-weekends-player';
const params = new URLSearchParams(location.search);
// A saved room (src/online/profile.js): its progress stays loaded if the game was closed inside it, or
// when opening its link; go is set when the page just reloaded into or out of a room.
const roomLoaded = bootProfile(params.get('room'));
const go = takeGo();

// Who plays: chosen on the start screen once the island is ready (until then it shows only the loading
// bar, see index.html). One tap on a character starts the game as them. A player who has been here before
// finds the character they played last marked, and Enter continues as them.
const looks = loadLooks();
const returning = !!(localStorage.getItem(PLAYER_KEY) || localStorage.getItem(STORE));
let playerId = params.get('as') || localStorage.getItem(PLAYER_KEY) || 'roji';
if (!looks[playerId]) playerId = 'roji';
const pickBtns = [...document.querySelectorAll('.pick-btn')];
let onPick = null;
// Drawn once, just before the choice shows. roomText is boot.label ("Continue in our room CODE", set when a
// saved room's progress is loaded): then the one action is to carry on in the seat that room gave us.
const renderPick = (roomText = null) => {
  const esc = (t) => String(t).replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'));
  for (const b of pickBtns) {
    const id = b.dataset.pick;
    const mine = id === playerId;
    const text = roomText ? esc(roomText) : `${mine && returning ? 'Continue as' : 'Play as'} <b>${esc(looks[id].name)}</b>`;
    b.innerHTML = `${avatar(looks[id], 96)}<span class="pick-go">${text}</span>`;
    b.hidden = !!roomText && !mine;
    b.classList.toggle('last', mine && (returning || !!roomText));
    // The test tools and the keyboard start the game through #start: it is the current character's button
    if (mine) b.id = 'start';
    else b.removeAttribute('id');
  }
  document.querySelector('.pick').classList.toggle('one', !!roomText);
  document.getElementById('intro-ask').textContent = roomText ? 'Welcome back' : returning ? 'Welcome back. Who do you want to play?' : 'Who do you want to play?';
};

// The loading screen (index.html): each step says how much of the building is done (0..1) and what comes
// next, then lets the page repaint the bar before the next chunk of work. Building the town fills the
// first 85% of it; sending the town to the graphics chip (the warm-up before Ready) fills the rest.
const boot = window.__boot || { step() {}, done() {} };
const BUILD_SHARE = 0.85;
const bootStep = (k, label, warm = false) => {
  boot.step(warm ? BUILD_SHARE + (1 - BUILD_SHARE) * k : BUILD_SHARE * k, label);
  return new Promise((r) => {
    requestAnimationFrame(() => setTimeout(r, 0));
    setTimeout(r, 60); // hidden tabs do not run animation frames
  });
};

await Promise.race([document.fonts.load('600 40px Fredoka'), new Promise((r) => setTimeout(r, 1500))]);
await bootStep(0.02, 'Shaping the island');

// A long press is a hold in this game, never a text selection or a copy menu (iPhone Safari offers both
// outside full screen). Text fields stay selectable.
const typing = (t) => t?.closest?.('input, textarea, select, [contenteditable]');
document.addEventListener('selectstart', (e) => !typing(e.target) && e.preventDefault());
document.addEventListener('contextmenu', (e) => !typing(e.target) && e.preventDefault());

// ------------------------------------------------------------------ renderer and scene
// Phones and tablets (LITE) get the lighter build of everything that costs memory: see src/engine/texmem.js.
// ?hd turns it off on a phone, ?lite turns it on anywhere.
// LEAN: a start lighter still, after the browser stopped the last run or took the picture away twice (the
// boot script in index.html keeps the count): 1 = a 512 shadow map, at most 1.5 drawing pixels per CSS pixel
// and no room made ahead; 2 = textures up to 256 px as well, and one drawing pixel per CSS pixel.
const TOUCH_DEVICE = window.matchMedia?.('(pointer: coarse)').matches;
const LEAN = params.has('hd') ? 0 : boot.lean | 0;
const LITE = !params.has('hd') && (TOUCH_DEVICE || params.has('lite') || LEAN > 0);
// A dense phone screen (2.5 device pixels or more per CSS pixel) is drawn without multisampling: at 1852x856
// the four samples are about 50 MB of graphics memory. It is drawn finer instead, see BASE_RATIO. Screens less
// dense (tablets, older phones) keep it. ?aa=1 puts it back, ?aa=0 takes it off anywhere.
const ANTIALIAS = params.has('aa') ? params.get('aa') !== '0' : !(LITE && window.devicePixelRatio >= 2.5);
const renderer = new THREE.WebGLRenderer({ antialias: ANTIALIAS, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('capture') });
// Without multisampling a dense screen may be drawn up to its own resolution (3 drawing pixels per CSS pixel
// on an iPhone: 29 MB of buffer where 2 with four samples took 63), where a stair-step is one screen dot. The
// first visit starts at level 4 (2.16: a sixth more pixels than before, each drawn once instead of resolved
// from four samples), so the governor only goes finer on a device that shows it has room.
// A dense laptop screen (two device pixels or more per CSS pixel) is drawn at 1.7 with multisampling: 28% fewer
// pixels to shade than at 2, the largest single cost on a laptop's graphics chip, and in crops at full size
// the two cannot be told apart (.worktrees/_reports/frame-report.md). ?full draws it at 2.
const DENSE_LAPTOP = !LITE && ANTIALIAS && window.devicePixelRatio >= 2 && !params.has('full');
const BASE_RATIO = LEAN >= 2 ? 1 : DENSE_LAPTOP ? 1.7 : Math.min(window.devicePixelRatio, LEAN ? 1.5 : ANTIALIAS ? 2 : 3);
renderer.setPixelRatio(BASE_RATIO);
renderer.setSize(window.innerWidth, window.innerHeight);
// Keeps the frame rate on a slow device by lowering the resolution, then the shadow maps, and puts them back
// when there is room (src/engine/quality.js). ?q=3 fixes a level, ?noq turns it off, ?perf shows a readout.
// The test tools' ?capture keeps the picture as designed unless ?gov is there too.
const quality = createQuality(renderer, {
  base: BASE_RATIO,
  pin: params.has('q') ? +params.get('q') || 0 : null,
  off: params.has('noq') || (params.has('capture') && !params.has('gov')),
  perf: params.has('perf'),
  start: !ANTIALIAS && BASE_RATIO > 2 ? 4 : 0,
  climb: !LITE,
  light: params.has('light'),
});
// Phones and tablets: textures at most 512 px on a side (1024 until wave 6: 85 MB more on the graphics chip
// for a difference that shows only in a sign's lettering seen at three times its size; ?texmax=1024 puts
// it back), and every canvas texture's 2D canvas is let go once it is on the GPU (see src/engine/texmem.js).
// ?hd turns the size cap off, ?lite turns it on.
// Every device: vertex data with shared corners, and the page's copy of it let go once the graphics chip has
// it (SLIM: nothing in the picture changes; ?fat keeps the arrays as three.js makes them). Phones also pack
// normals and colours into bytes.
const SLIM = !params.has('fat');
installTextureMemory(renderer, { maxSize: LITE ? +params.get('texmax') || (LEAN >= 2 ? 256 : 512) : 0, slim: SLIM || LITE, pack: LITE });
// The browser took the 3D drawing away: an iPhone does that to a tab left in the background, and to one that
// runs out of memory. The town's textures and vertex data are kept only on the graphics chip, so the picture
// cannot be rebuilt in place: reload straight back into the game (progress is saved as it is made), at once
// when the player is looking, or the moment they come back. A second loss within a minute while the game
// is in front is a device out of memory: say so and leave the reload to the player, instead of reloading
// in a circle. (A loss in the background, or reported as the tab comes back, is the ordinary kind.)
const GL_LOST = 'rojidev-gl-lost';
let glLost = false;
let lostInFront = false;
let shownAt = -1e9; // when the tab last came to the front
const glReload = () => {
  if (!glLost || document.hidden) return;
  if (started) setGo({ msg: 'picture' }); // the game starts at once after the reload
  // (lost while the game was in front: that is a device short of memory, so the reload starts one step lighter)
  boot.end?.('reload', lostInFront ? Math.max(1, LEAN) : undefined);
  location.reload();
};
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  if (glLost) return;
  glLost = true;
  const away = document.hidden || performance.now() - shownAt < 3000;
  lostInFront = !away;
  let again = false;
  try {
    again = !away && Date.now() - (+sessionStorage.getItem(GL_LOST) || 0) < 60000;
    if (!away) sessionStorage.setItem(GL_LOST, String(Date.now()));
  } catch {
    /* no session storage: reload once all the same */
  }
  // (kept for the next visit's ?perf readout; the card's Reload starts the game in its lightest state)
  boot.run && (boot.run.lost = 1);
  boot.note?.(`graphics context lost${again ? ' again within a minute' : ''}${away ? ' (tab was away)' : ''}`);
  const el = document.createElement('div');
  el.id = 'gl-lost';
  el.innerHTML = again
    ? '<div><b>Roji World needs a fresh start</b><p>This device ran short of memory for the 3D island. Your progress is saved.</p><button type="button">Reload</button></div>'
    : '<div><b>One moment</b><p>Bringing the island back. Your progress is saved.</p></div>';
  el.querySelector('button')?.addEventListener('click', () => {
    boot.end?.('reload', 2);
    location.reload();
  });
  document.body.appendChild(el);
  if (!again) setTimeout(glReload, 600);
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) shownAt = performance.now();
  if (!document.hidden && glLost && !document.querySelector('#gl-lost button')) glReload();
  quality.rest(1500); // a tab coming back to the front stutters for a moment
});
// Safari zooms the page itself on a pinch or a double tap whatever the viewport tag says, and drags the
// whole page like rubber where nothing scrolls. Neither belongs in a game: the game reads its own touches
// (pointer events), and only a list that really scrolls may move under a finger.
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
{
  let mayScroll = false;
  const scrolls = (t) => {
    for (let el = t; el && el !== document.body && el.nodeType === 1; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) {
        const o = getComputedStyle(el);
        if (/auto|scroll/.test(o.overflowY + o.overflowX)) return true;
      }
    }
    return false;
  };
  document.addEventListener('touchstart', (e) => (mayScroll = !!typing(e.target) || scrolls(e.target)), { passive: true, capture: true });
  document.addEventListener('touchmove', (e) => (!mayScroll || e.touches.length > 1) && e.cancelable && e.preventDefault(), { passive: false });
}
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
// Checking every shader for errors makes the browser finish compiling it on the spot, which stalls a frame
// each time a new place comes into view. Keep the checks while developing (local server or ?debug).
const DEV = ['127.0.0.1', 'localhost'].includes(location.hostname) || params.has('debug');
renderer.debug.checkShaderErrors = DEV;
// Compile shaders ahead of time (in parallel where the browser can) so nothing stalls when it first shows up
const PARALLEL = renderer.extensions.has('KHR_parallel_shader_compile');
// three's compile throws half-way on a drawn object whose material is not a material (a colour passed where
// a material was meant), and a compile that throws leaves the scene held by the renderer for good. Such an
// object is also never drawn. Give it a plain material so it shows, compiles and is freed like the rest.
let plainMat = null;
const isMat = (m) => !!m && m.isMaterial === true;
function mendMaterials(root) {
  root?.traverse?.((o) => {
    if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || o.material == null) return;
    if (Array.isArray(o.material) ? o.material.every(isMat) : isMat(o.material)) return;
    if (DEV) console.warn('not a material on', o.name || o.type, o.material);
    plainMat ||= new THREE.MeshStandardMaterial({ color: '#f1e3d3', roughness: 0.9 });
    o.material = Array.isArray(o.material) ? o.material.map((m) => (isMat(m) ? m : plainMat)) : plainMat;
  });
}
const compileNow = (root, cam, target) => {
  try {
    mendMaterials(root);
    if (target && target !== root) mendMaterials(target);
    if (PARALLEL) return renderer.compileAsync(root, cam, target);
    renderer.compile(root, cam, target); // the browser compiles without telling when it is done: start it now
  } catch (e) {
    if (DEV) console.warn('precompile failed', e);
  }
  return Promise.resolve();
};
const precompile = (root, timeout = 6000) => Promise.race([Promise.resolve(compileNow(root, camera, scene)).catch(() => {}), new Promise((r) => setTimeout(r, timeout))]);
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
// The parts of the world that are hidden (the rooms you are not in, places out of view or past the fog) keep
// their positions while hidden instead of having them worked out again every frame: about half the scene.
// A part is brought up to date once as it hides and again as it shows.
const staleTops = new WeakSet();
scene.updateMatrixWorld = function (force) {
  if (this.matrixAutoUpdate) this.updateMatrix();
  if (this.matrixWorldNeedsUpdate || force) {
    this.matrixWorld.copy(this.matrix);
    this.matrixWorldNeedsUpdate = false;
    force = true;
  }
  for (const c of this.children) {
    if (c.visible) {
      c.updateMatrixWorld(force || staleTops.has(c));
      staleTops.delete(c);
    } else if (!staleTops.has(c)) {
      c.updateMatrixWorld(force);
      staleTops.add(c);
    }
  }
};
const SKY = new THREE.Color('#a6dde2');
const INSIDE_NIGHT = new THREE.Color('#3b3560');
scene.background = SKY.clone();
scene.fog = new THREE.Fog(SKY.clone(), 42, 120);
// three.js asks the GPU one question the first time a texture is made, and the answer waits for whatever the
// GPU is doing. Asked here it comes at once; asked after the next line it waited for the whole reflection map
// to be made (a second on a slow GPU) while the island could have been built meanwhile.
renderer.capabilities.getMaxAnisotropy();
const pmrem = new THREE.PMREMGenerator(renderer);
// (a phone makes the reflection map from a cube of 128 instead of 256: 1.5 MB for 6, behind a reflection that
// is drawn at 0.3; the generator's own working copy, as big again, is let go on every device once it is made)
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04, 0.1, 100, LITE ? { size: 128 } : {}).texture;
pmrem.dispose();
scene.environmentIntensity = 0.3;
const hemi = new THREE.HemisphereLight('#fff6ea', '#7fae74', 1.35);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d8', 2.5);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(+params.get('shadow') || (LEAN ? 512 : LITE ? 1024 : 2048)); // a phone: 8 MB instead of 32
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.04;
sun.shadow.radius = 2;
const DEFAULT_OFFSET = new THREE.Vector3(-11, 22, 12);
const SUN_OFFSET = DEFAULT_OFFSET.clone(); // follows the sun (or the moon) over the day
const setShadowBox = (half) => {
  const c = sun.shadow.camera;
  c.left = c.bottom = -half;
  c.right = c.top = half;
  c.near = 1;
  c.far = 70;
  c.updateProjectionMatrix();
};
setShadowBox(46);
scene.add(sun, sun.target);
const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 260);

// ------------------------------------------------------------------ world, physics, the shared game object
await bootStep(0.12, 'Laying the paths and the sea');
const world = new World(scene);
const physics = new Physics(world.colliders);
if (!params.has('nogrid')) physics.useGrid(8); // thousands of colliders: look only at the nearby ones
const fx = new Effects(scene);
const splash = new Splash(scene); // into the pool: a ring on the water and drops (the same splash as Side by Side)
fx.initExtras();
const tweens = new Tweens();
const sound = new Sound();
const otherId = (id) => (id === 'roji' ? 'homama' : 'roji');
let started = false;
let gameOpen = false;
let wardrobeTarget = null;
let nightTarget = 0;
let focus = null;
let elapsed = 0;
// Play together (src/online/play.js), loaded when the player opens it or follows a ?room= link. While the
// other player is in the room, they move the other kid: remoteLive() is true and the computer partner rests.
let online = null;
const remoteLive = () => !!online?.live();

const game = {
  scene,
  physics,
  ground: world.groundFx,
  looks,
  sound,
  fx,
  actors: {},
  props: loadProps(),
  playerId: () => playerId,
  toast: (html, ms) => ui.toast(html, ms),
  time: () => elapsed,
  emote: (a, type) => a?.kid.emote(type),
  setNight: (k) => (nightTarget = k),
  setFocus: (spec) => (focus = spec),
  fade: (fn) => fadeThen(fn),
  onEnterInterior: (space) => onEnterInterior(space),
  onExitInterior: (space) => onExitInterior(space),
  playArena: (id, opts) => playArena(id, opts),
  openWardrobe: () => openWardrobe(),
  precompile: (root) => precompile(root, 2500),
  setHolding: (on) => (remoteLive() ? null : !!on !== holding ? toggleHands() : null),
  phase: () => daylight.state.phase,
};
game.life = new Life();
game.partnerBusy = null;
game.activities = new Activities(game);
const spaces = new Spaces(game);
game.spaces = spaces;

// Island edge, unless we are inside a building far away. The sea is not walked into: the island ends in a
// bank above the water, and the two stop at its lip, where the land is seen to end (it used to be an unseen
// wall on the grass, 1.2 to 2.2 m short of the bank). Kids only; a ball or a car keeps the old margin.
const islandBounds = (p, r, v, bounce) => {
  const s = islandSdf(p.x, p.z);
  if (s <= -0.9 - r) return;
  const margin = r <= 0.4 ? -0.3 - r + shoreWobble(p.x, p.z) * 0.7 : -0.9 - r;
  if (s <= margin) return;
  const e = 0.05;
  let gx = islandSdf(p.x + e, p.z) - islandSdf(p.x - e, p.z);
  let gz = islandSdf(p.x, p.z + e) - islandSdf(p.x, p.z - e);
  const gl = Math.hypot(gx, gz) || 1;
  gx /= gl;
  gz /= gl;
  p.x -= gx * (s - margin);
  p.z -= gz * (s - margin);
  const into = v.x * gx + v.z * gz;
  if (into > 0) {
    v.x -= gx * into * (1 + bounce);
    v.z -= gz * into * (1 + bounce);
  }
};
physics.bounds = (p, r, v, bounce) => {
  if (!spaces.inside && p.x < 300 && !spaces.onWalkway(p.x, p.z)) islandBounds(p, r, v, bounce);
};

// Places and interiors from src/engine/manifest.js (modules that are missing are skipped)
await bootStep(0.3, 'Downloading the town');
// Each finished place is handed to the GPU while the next one is built (see warmAhead): the GPU used to sit
// idle until the whole town stood, and then the page waited for it. Where the browser compiles shaders in the
// background they are only started here; the warm-up before Ready draws the places as before.
const warmPlaces = () => {
  if (params.has('nowarmahead')) return;
  try {
    // (a phone always draws them: what is on the graphics chip leaves the page at once, so loading never holds
    // the whole town twice)
    if (SLIM || LITE) for (const s of spaces.places) if (s.id !== 'ski') releaseGeometry(s.inst.group, { all: true });
    warmAhead(scene, camera, spaces.places.map((s) => s.inst.group), { draw: !PARALLEL || LITE });
  } catch (e) {
    if (DEV) console.warn('warm ahead failed', e); // the warm-up before Ready does it all, as it used to
  }
};
// Rebuilt weekend stops (src/stops/*.js); a stop that is not there yet keeps its old diorama
const stopMods = {};
await Promise.allSettled(
  STOP_MODULES.map(async (d) => {
    stopMods[d.id] = (await import(new URL(d.module, new URL('./engine/manifest.js', import.meta.url)).href)).default;
  }),
);
const stopInteriors = Object.entries(stopMods)
  .filter(([, m]) => m?.interior && m.door)
  .map(([id, m]) => ({ id, def: m.interior, door: m.door }));
await spaces.load({
  extra: stopInteriors,
  progress: (i, n, title) => {
    releaseCanvases(scene); // the places built so far go to the GPU and their canvases are let go
    warmPlaces(); // and so do their shaders and meshes, while the next place is being built
    return bootStep(0.32 + (0.5 * i) / n, `Building ${title}`);
  },
});
releaseCanvases(scene);
warmPlaces();
// Town life modules (see src/engine/life.js)
const lifeState = () => ({
  playerId,
  holding,
  mount: mount?.type || null,
  inside: spaces.inside?.id || null,
  activity: game.activities.active ? game.activities.current?.label || true : null,
  free: started && !gameOpen && !arena.active && !mount && !scooting && !game.activities.active && !ui.panelOpen && !document.querySelector('.choose'),
});
Promise.allSettled(LIFE.map((d) => import(new URL(d.module, new URL('./engine/manifest.js', import.meta.url)).href))).then((res) =>
  res.forEach((r, i) => {
    if (r.status !== 'fulfilled') return; // not built yet
    try {
      r.value.default.init({ THREE, util: UTIL, game, api: spaces.town.api, life: game.life, props: game.props, state: lifeState });
    } catch (e) {
      console.error(`life ${LIFE[i].id} failed to start`, e);
    }
  }),
);
const hasHome = !!spaces.byId.home;

// ------------------------------------------------------------------ stations: weekends, town places, city places
await bootStep(0.83, 'Setting out the weekend stops');
const builders = { ...BUILDERS, yumyum: buildYumYum, plaza: buildPlaza };
for (const [id, m] of Object.entries(stopMods)) if (m?.build) builders[id] = (st, sc) => m.build(st, sc);
if (hasHome) builders.home = null;
// Where the car is parked: the home's garage when the home place has one (inst.carSpot, in its own
// coordinates), else the old spot by the road
const homeSpace = spaces.byId.home;
const carSpot = homeSpace?.inst?.carSpot;
const CAR = carSpot ? { x: homeSpace.origin.x + carSpot.x, z: homeSpace.origin.z + carSpot.z, yaw: carSpot.yaw ?? -0.5 } : { x: CAR_SPOT[0], z: CAR_SPOT[1], yaw: -0.5 };
const stations = STOPS.map((stop) => new Station(world, scene, stop, builders[stop.id], stop.id === 'home' && hasHome ? { badgeY: 7.6 } : {}));
for (const sp of spaces.places) {
  if (sp.id === 'home') continue;
  const stop = { id: sp.id, kind: 'place', title: sp.id, tag: 'Place', icon: 'star', color: '#21a99a', text: '', ...sp.stop, id: sp.id, kind: 'place' };
  if (!ICONS[stop.icon]) stop.icon = 'star';
  stations.push(new Station(world, scene, stop, null, { pad: [sp.pad.x, sp.pad.z], origin: [sp.origin.x, sp.origin.z], badgeY: sp.inst.badgeY ?? 6.5 }));
}
const byId = Object.fromEntries(stations.map((s) => [s.stop.id, s]));
// The old Play Park's wooden sign (the rebuilt park has its own entrance arch)
if (!stopMods.plaza) {
  const plazaSign = world.sign(['Play Park'], { width: 2.2, height: 0.8, accent: '#21a99a', postHeight: 0.8 });
  plazaSign.position.set(PADS.plaza[0] + 3.2, 0, PADS.plaza[1] - 1.8);
  plazaSign.scale.setScalar(0.9);
  world.statics.add(plazaSign);
  world.addCollider({ type: 'box', x: PADS.plaza[0] + 3.2, z: PADS.plaza[1] - 1.86, hw: 0.9, hd: 0.15 });
}
const keepOut = [];
for (const s of stations) {
  const big = s.stop.kind === 'place' ? 6.6 : 5.4;
  if (!spaces.byId[s.stop.id]) keepOut.push({ x: s.origin.x, z: s.origin.z, r: big });
  keepOut.push({ x: s.pad.x, z: s.pad.z, r: 2.9 }, { x: s.pad.x - 3.3, z: s.pad.z - 2, r: 1.6 });
}
for (const [fx_, fz] of FUTURE) keepOut.push({ x: fx_, z: fz - 5.5, r: 3.2 }, { x: fx_, z: fz, r: 2.6 });
keepOut.push({ x: CAR.x, z: CAR.z, r: 3.4 }, { x: PADS.plaza[0] + 3.2, z: PADS.plaza[1] - 1.8, r: 1.6 });
keepOut.push({ x: byId.yumyum.origin.x, z: byId.yumyum.origin.z - 1.6, r: 6.4 }); // the bigger YumYum building
if (stopMods.fencing) keepOut.push({ x: byId.fencing.origin.x - 4.5, z: byId.fencing.origin.z + 2.5, r: 1.6 }); // the fencing club yard's front corner
const rects = spaces.places.map((s) => ({ x: s.origin.x, z: s.origin.z, hw: s.size.w / 2 + 1.2, hd: s.size.d / 2 + 1.2 }));
// Rebuilt weekend stops: no trees or bushes on their buildings and yards (boxes [x0, x1, z0, z1] relative to
// each stop's origin, 6.2 m behind its pad); the rest of each stop's plot keeps its trees and flowers
const STOP_GROUND = { horse: [-6.5, 6.5, -5, 3], fencing: [-6.5, 3, -5.5, 2], clay: [-5.5, 4, -4, 3], boardgames: [-4.5, 8.5, -5, 2], drawing: [-3.5, 8, -4, 2.5], plaza: [-7.5, 13, -10, 3] };
for (const [id, [x0, x1, z0, z1]] of Object.entries(STOP_GROUND)) {
  const o = stopMods[id] && byId[id]?.origin;
  if (o) rects.push({ x: o.x + (x0 + x1) / 2, z: o.z + (z0 + z1) / 2, hw: (x1 - x0) / 2 + 0.6, hd: (z1 - z0) / 2 + 0.6 });
}
warmPlaces(); // places the GPU was too busy to take while the town was going up
await bootStep(0.89, 'Planting trees and flowers');
world.scatterNature(keepOut, rects);
bakeStatic(world.statics, [], mergeGeometries);
warmPlaces();
await bootStep(0.94, 'Waking up Roji and Homama');

// ------------------------------------------------------------------ day and night
const daylight = new Daylight({ override: params.get('time') });
// Signs, lamps and lit windows glow brighter after dark
const glowMats = new Map();
const collectGlow = (root) =>
  root.traverse((o) => {
    if (!o.isMesh && !o.isInstancedMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m?.emissive || glowMats.has(m) || m === world.lampGlowMat) continue;
      if (m.emissiveIntensity > 0 && (m.emissive.r + m.emissive.g + m.emissive.b > 0.15 || m.emissiveMap)) glowMats.set(m, m.emissiveIntensity);
    }
  });
collectGlow(world.statics);
for (const st of stations) collectGlow(st.group);
for (const sp of spaces.places) collectGlow(sp.inst.group);
const clockEl = document.getElementById('clock');
const SUN_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>';
const MOON_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>';
let clockKey = '';
function updateClock() {
  const L = daylight.label();
  const key = L.time + L.phase + L.mode;
  if (key === clockKey) return;
  clockKey = key;
  const fixed = L.mode !== 'live';
  clockEl.innerHTML = `${L.night ? MOON_ICON : SUN_ICON}<span class="c-time">${L.time}</span><span class="c-phase">${L.phase}${fixed ? (L.mode === 'fast' ? ' · fast' : ' · set') : ''}</span>`;
  clockEl.classList.toggle('night', L.night);
  document.body.classList.toggle('night-time', L.night);
}
clockEl.addEventListener('click', async () => {
  sound.ui('tap');
  const L = daylight.label();
  const id = await choose({ title: 'Time of day', text: `Roji World follows your clock. It is ${L.time}, ${L.phase.toLowerCase()} here.`, options: TIME_CHOICES });
  if (!id) return;
  daylight.setMode(id);
  clockKey = '';
  const names = { live: 'Back to your own clock', fast: 'A whole day goes by in four minutes' };
  ui.toast(names[id] || `Now it is ${TIME_CHOICES.find((c) => c.id === id)?.label.toLowerCase()}`, 2400);
});
const skyTintEl = document.getElementById('skytint');
// (called every frame: numbers are compared, and the page is touched only when the tint changes by a step.
// With no tint the layer is taken out of the page: a soft-light layer over the whole canvas, even at nothing,
// can make the browser blend the picture through an extra full-screen surface every frame.)
let skyTintRgb = -1;
let skyTintA = -1;
let skyTintOn = true;
function setSkyTint(day) {
  const a = day ? Math.round(day.tintA * 100) : 0;
  const c = day ? day.tint : null;
  const rgb = c && a ? (Math.round(c.r * 255) << 16) | (Math.round(c.g * 255) << 8) | Math.round(c.b * 255) : skyTintRgb;
  if (a === skyTintA && rgb === skyTintRgb) return;
  if (rgb !== skyTintRgb) skyTintEl.style.setProperty('--tint', `${rgb >> 16}, ${(rgb >> 8) & 255}, ${rgb & 255}`);
  if ((a > 0) !== skyTintOn) skyTintEl.style.display = (skyTintOn = a > 0) ? '' : 'none';
  skyTintRgb = rgb;
  skyTintA = a;
  skyTintEl.style.setProperty('--tint-a', (a / 100).toFixed(2));
}
// ------------------------------------------------------------------ the weather in Amman
const weather = new Weather({ override: params.get('weather') });
const weatherFx = new WeatherFx({ scene, camera, phone: TOUCH_DEVICE, sound, snowAt });
const FOG = { near: scene.fog.near, far: scene.fog.far }; // the weather closes the fog in from here
const weatherEl = document.getElementById('weather');
const wIcon = (body) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const CLOUD = '<path d="M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.1 11.2 3.5 3.5 0 0 0 7 18z"/>';
const W_ICONS = {
  clear: wIcon('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>'),
  night: wIcon('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  partly: wIcon('<path d="M8.5 3.5v1.6M3.6 8.4h1.6M5 5l1.1 1.1M12 5l-1.1 1.1"/><path d="M6.2 10.8A3.4 3.4 0 0 1 11.6 7"/><path d="M9 19h8a3.5 3.5 0 0 0 .4-6.97A5 5 0 0 0 8 12.3 3.3 3.3 0 0 0 9 19z"/>'),
  cloudy: wIcon(CLOUD),
  drizzle: wIcon('<path d="M7 15h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.1 8.2 3.5 3.5 0 0 0 7 15z"/><path d="M9 18.5v1M13 18.5v1M17 18.5v1"/>'),
  rain: wIcon('<path d="M7 14h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.1 7.2 3.5 3.5 0 0 0 7 14z"/><path d="M8.5 17l-1 3M12.5 17l-1 3M16.5 17l-1 3"/>'),
  storm: wIcon('<path d="M7 14h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.1 7.2 3.5 3.5 0 0 0 7 14z"/><path d="M12.5 14.5l-2 3.5h3l-2 3.5"/>'),
  snow: wIcon('<path d="M7 14h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.1 7.2 3.5 3.5 0 0 0 7 14z"/><path d="M8.5 18h.01M12 20h.01M15.5 18h.01M10 21.5h.01M14 21.5h.01"/>'),
  fog: wIcon('<path d="M4 9h16M3 13h18M5 17h14"/>'),
};
let weatherKey = '';
function updateWeather() {
  const L = weather.label();
  const night = daylight.label().night;
  const icon = W_ICONS[L.kind === 'clear' && night ? 'night' : L.kind] || W_ICONS.cloudy;
  const key = `${L.kind}|${L.temp}|${L.name}|${night}`;
  if (key === weatherKey) return;
  weatherKey = key;
  const main = !L.live ? L.name : L.temp !== null ? `${L.temp}°` : 'Amman';
  weatherEl.innerHTML = `${icon}<span class="c-time">${main}</span>${L.live && L.name ? `<span class="c-phase">${L.name}</span>` : ''}`;
  weatherEl.classList.toggle('night', night);
  const what = L.name ? `${L.name}${L.temp !== null ? `, ${L.temp}°C` : ''}` : 'Weather';
  weatherEl.title = L.live ? `${what} in Amman` : `${what} (set by you)`;
  weatherEl.setAttribute('aria-label', weatherEl.title);
}
weather.onChange(() => {
  weatherKey = '';
  updateWeather();
});
weatherEl.addEventListener('click', async () => {
  sound.ui('tap');
  const L = weather.label();
  const r = weather.live;
  const at = r && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(r.time || '') ? r.time.slice(11) : null;
  const credit = '<br><a href="https://open-meteo.com/" target="_blank" rel="noopener">Weather data by Open-Meteo.com</a>';
  let text;
  if (!L.live) text = `The weather is set to ${L.name.toLowerCase()}. Live follows the weather in Amman.`;
  else if (L.status === 'none') text = 'Roji World follows the weather in Amman. It could not be read just now, so the sky is clear until it can.';
  else text = `Roji World follows the weather in Amman: ${L.name.toLowerCase()}, ${L.temp}°C, wind ${L.wind} km/h${at ? ` (at ${at} Amman time)` : ''}.${credit}`;
  const id = await choose({ title: 'Weather', text, options: WEATHER_CHOICES });
  if (!id) return;
  weather.setMode(id);
  ui.toast(id === 'live' ? 'Back to the weather in Amman' : `Now it is ${WEATHER_CHOICES.find((c) => c.id === id)?.label.toLowerCase()}`, 2400);
});
weather.start();

const greeting = () => {
  const h = daylight.state.hour;
  return h < 5 || h >= 22 ? 'Good night' : h < 12 ? 'Good morning' : h < 17.5 ? 'Good afternoon' : 'Good evening';
};

// ------------------------------------------------------------------ the two kids
const headPos = (kid) => kid.head.localToWorld(new THREE.Vector3(0, 0.75, 0));
function addActor(id, x, z, yaw) {
  const kid = new Kid(looks[id]);
  // Roji and Homama are always on screen: merging their fixed pieces saves draw calls in every view
  kid.autoBatch = !params.has('nobatch');
  if (kid.autoBatch) kid.batch();
  scene.add(kid.root);
  kid.onEmoteFx = (type, k) => fx.heartsAt(headPos(k), 4);
  return makeActor(id, kid, x, z, yaw);
}
const home = byId.home.pad;
const actors = game.actors;
actors.roji = addActor('roji', home.x + 0.3, home.z + 0.3, Math.PI * 0.75);
actors.homama = addActor('homama', home.x + 1.3, home.z + 0.6, Math.PI * 0.85);
// Kick scooters, one each: they ride under the kids (children of kid.root) and show while scooting
const scooters = { roji: makeScooter('#ff7fa3'), homama: makeScooter('#5aa0ff') };
for (const id of ['roji', 'homama']) {
  scooters[id].root.visible = false;
  actors[id].kid.root.add(scooters[id].root);
}
const P = () => actors[playerId];
const C = () => actors[otherId(playerId)];
let holding = false;
// Hand holding: which side the partner walks on (1 left, -1 right, 0 not chosen yet), whether the hands
// are joined right now, and how long something has been in the partner's way
let holdSign = 0;
let holdGrip = false;
let holdBlocked = 0;
const HOLD_GAP = 0.72;
const follow = makeFollow(); // the partner keeping company when not hand in hand (src/feel/follow.js)
let mount = null; // { type: 'car' } or { type: 'pony', ctl, walker }
let scooting = false; // both kids on their kick scooters (not a mount: they still walk the same paths, faster)

// ------------------------------------------------------------------ car
// Roji and Homama's car: a metallic blue saloon (src/car/seal.js)
const car = new Car('#2a6fe6', 'seal');
// One merged body (paint, lights and chrome keep their own materials) instead of a draw for every part
colorBake(car.body, [car.wheelSteer]);
bakeStatic(car.body, [car.wheelSteer], mergeGeometries);
for (const w of car.wheels) colorBake(w.spin);
car.yaw = CAR.yaw;
car.root.position.set(CAR.x, 0, CAR.z);
car.root.rotation.y = car.yaw;
// Tyre smoke and skid marks when it slides (Space held at speed: src/car.js, src/feel/drift.js)
const driftFx = new DriftFx(scene, car);
// The handbrake: Space, or the phone's jump button, while it is down. A quick tap is still the horn.
// A press let go within HONK_TAP is the horn; one still down after DRIFT_AFTER is the handbrake, so a honk
// in the middle of a corner does not twitch the tail out.
let jumpTouch = false;
let brakePressed = false; // pressed since the last frame (a tap shorter than one frame still honks)
let brakeHeld = 0; // seconds it has been down while driving; 0 when up
const HONK_TAP = 0.22;
const DRIFT_AFTER = 0.12;
const handbrake = () => input.keys.has(' ') || jumpTouch;
scene.add(car.root);
const carCollider = { type: 'circle', x: CAR.x, z: CAR.z, r: 0.95, isCar: true, h: 1.87, dynamic: true };
world.addCollider(carCollider);
// The saloon is longer than one circle: two lower ones over the bonnet and the boot, so nobody walks into them
const carEnds = [0.95, -0.95].map((off) => ({ type: 'circle', x: 0, z: 0, r: 0.95, isCar: true, h: 1.05, dynamic: true, off }));
for (const c of carEnds) world.addCollider(c);
function placeCarCollider(x, z) {
  carCollider.x = x;
  carCollider.z = z;
  for (const c of carEnds) {
    c.x = x + Math.sin(car.yaw) * c.off;
    c.z = z + Math.cos(car.yaw) * c.off;
  }
}
placeCarCollider(CAR.x, CAR.z);

// ------------------------------------------------------------------ beach balls
const ballTex = canvasTexture(256, 128, (ctx, w, h) => {
  const cols = ['#ef5b6f', '#ffffff', '#ffd166', '#ffffff', '#3f7bf0', '#ffffff'];
  cols.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect((i * w) / cols.length, 0, w / cols.length + 1, h);
  });
});
const balls = [
  [home.x + 3.2, home.z + 2.2],
  [PADS.boardgames[0] - 3.5, PADS.boardgames[1] + 1.6],
  [PADS.horse[0] + 4.2, PADS.horse[1] + 1.5],
  [PADS.plaza[0] - 3.5, PADS.plaza[1] + 1.2],
].map(([x, z]) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 16), new THREE.MeshStandardMaterial({ map: ballTex, roughness: 0.35 }));
  m.castShadow = true;
  m.position.set(x, 0.36, z);
  scene.add(m);
  return { m, v: new THREE.Vector3(), r: 0.36 };
});

// ------------------------------------------------------------------ progress
let stamps = new Set();
try {
  stamps = new Set(JSON.parse(localStorage.getItem(STORE) || '[]'));
} catch {
  stamps = new Set();
}
const weeks = stations.filter((s) => s.stop.week);
const save = () => localStorage.setItem(STORE, JSON.stringify([...stamps]));
const refreshTrail = () => {
  let last = null;
  for (const s of weeks) {
    if (!s.unlocked || !stamps.has(s.stop.id)) break;
    last = s.stop.id;
  }
  world.setTrailTo(last);
};
stations.forEach((s) => s.refresh(stamps.has(s.stop.id)));
refreshTrail();
const nextStopAfter = (id) => {
  const i = weeks.findIndex((s) => s.stop.id === id);
  const later = weeks.slice(i + 1);
  return (later.find((s) => s.unlocked && !stamps.has(s.stop.id)) || later[0])?.stop;
};

// ------------------------------------------------------------------ routes: a graph over every path and street
const graph = (() => {
  const nodes = [];
  const lists = [world.samples, world.townSamples, world.futureSamples, ...world.cityRoads];
  lists.forEach((list, li) => {
    let prev = null;
    for (let i = 0; i < list.length; i += 2) {
      const n = { x: list[i].x, z: list[i].z, li, adj: [] };
      nodes.push(n);
      if (prev) {
        const d = Math.hypot(n.x - prev.x, n.z - prev.z);
        n.adj.push([prev, d]);
        prev.adj.push([n, d]);
      }
      prev = n;
    }
  });
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      if (a.li === b.li) continue;
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (d < 1.9) {
        a.adj.push([b, d]);
        b.adj.push([a, d]);
      }
    }
  }
  return nodes;
})();
const nearestNode = (x, z) => {
  let best = null;
  let bd = Infinity;
  for (const n of graph) {
    const d = (n.x - x) ** 2 + (n.z - z) ** 2;
    if (d < bd) {
      bd = d;
      best = n;
    }
  }
  return best;
};
function route(from, to) {
  const a = nearestNode(from.x, from.z);
  const b = nearestNode(to.x, to.z);
  const dist = new Map([[a, 0]]);
  const prev = new Map();
  const open = [a];
  const done = new Set();
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (dist.get(open[i]) < dist.get(open[bi])) bi = i;
    const n = open.splice(bi, 1)[0];
    if (n === b) break;
    if (done.has(n)) continue;
    done.add(n);
    for (const [m, w] of n.adj) {
      const nd = dist.get(n) + w;
      if (nd < (dist.get(m) ?? Infinity)) {
        dist.set(m, nd);
        prev.set(m, n);
        open.push(m);
      }
    }
  }
  const out = [];
  for (let n = b; n; n = prev.get(n)) out.unshift(new THREE.Vector3(n.x, 0, n.z));
  return out.filter((_, i) => i % 3 === 0 || i === out.length - 1);
}
let waypoints = [];
let pendingEnter = null;
function travelTo(id) {
  const st = byId[id];
  if (!st || spaces.inside || game.activities.active) return;
  waypoints = [...route(P().pos, st.pad), st.pad.clone()];
  fx.showMarker(st.pad);
}

// ------------------------------------------------------------------ games: 3D first, the old 2D ones only where no 3D version exists yet
const arena = new ArenaHost({
  renderer,
  sound,
  input: null, // set below once Input exists
  looks,
  models: { pony: (coat) => makePony(coat) },
  precompile: (s, cam) => Promise.race([Promise.resolve(compileNow(s, cam)).catch(() => {}), new Promise((r) => setTimeout(r, 2500))]),
});
game.arena = arena;
// On slow phones the games finish loading after the first card shows, so redraw it then
arena.preload().then(() => {
  if (currentStation && !spaces.inside) {
    ui.refreshCard();
    showStationCard(currentStation);
  }
});
const gamesFor = (placeId) => [
  ...ARENAS.filter((a) => !a.dev && a.place === placeId && arena.mods[a.id]).map((a) => arena.meta(a.id)),
  ...gamesAt(placeId).filter((g) => !arena.mods[g.id]),
];
const allGames = () => [...ARENAS.filter((a) => !a.dev && arena.mods[a.id]).map((a) => arena.meta(a.id)), ...GAMES.filter((g) => !arena.mods[g.id])];

// ------------------------------------------------------------------ UI
const ui = new UI({
  onAction: (act) => action(act),
  onTravel: (id) => {
    if (!started) return;
    if (mount) dismount();
    if (spaces.inside) {
      spaces.exit();
      setTimeout(() => travelTo(id), 500);
      return;
    }
    travelTo(id);
  },
  onToggleSound: () => {
    sound.setMuted(!sound.muted);
    ui.setSound(sound.muted);
  },
  onReset: () => {
    stamps.clear();
    save();
    stations.forEach((s) => s.refresh(false));
    refreshTrail();
    ui.hideCard();
    ui.toast('Progress cleared. The journey starts again.');
  },
  onWardrobe: () => openWardrobe(),
  onSwap: () => swapPlayer(),
  onEmote: (type) => emote(type),
  onHands: () => toggleHands(),
  onScooter: () => toggleScooting(),
  onJump: () => jump(),
  onJumpHold: (v) => (jumpTouch = v),
  onPlay: (id) => playGame(id),
  onFullscreen: () => toggleFullscreen(),
  onOnline: () => openOnline(),
  journalData: () => ({ stations, stamps, gamesAt: gamesFor, looks }),
  // The journey book's photo: the town drawn once more, because a WebGL canvas can only be copied right after a draw
  snapshot: () => {
    if (spaces.inside || arena.active || gameOpen) return null;
    renderer.render(scene, camera);
    return renderer.domElement;
  },
  // The first-steps guide looks now and then at where the player is
  probe: () => ({ x: P().pos.x, z: P().pos.z, air: airOf(P()) > 0.2 }),
});
ui.setSound(sound.muted);
ui.setPlayer(looks[playerId], looks[otherId(playerId)]);
const minimap = new Minimap(document.getElementById('minimap'), world, stations);
minimap.places = spaces.places.map((s) => ({ x: s.origin.x, z: s.origin.z, w: s.size.w, d: s.size.d, color: s.stop.color || '#21a99a' }));
// Tap or click the minimap for the whole island; tap a place there to walk to it
const bigMap = new BigMap({
  world,
  stations,
  places: () => minimap.places,
  state: () => ({
    me: mount?.type === 'car' ? car.root.position : P().pos,
    yaw: mount?.type === 'car' ? car.yaw : P().yaw,
    other: C().pos,
    car: car.root.position,
    stamps,
    inside: !!spaces.inside,
  }),
  onGo: (id) => {
    if (mount) dismount();
    travelTo(id);
  },
});
document.getElementById('minimap').addEventListener('click', () => started && bigMap.show());
const toast = (t, ms) => ui.toast(t, ms);

// ------------------------------------------------------------------ hotspots
const horse = byId.horse;
const gate = horse.gate || new THREE.Vector3(horse.origin.x, 0, horse.origin.z + 3.6); // a rebuilt stop may set st.gate
const homeSt = byId.home;
const plaza = byId.plaza;
const kiosk = plaza.kiosk || new THREE.Vector3(plaza.origin.x - 1.2, 0, plaza.origin.z - 2.6); // a rebuilt plaza may set st.kiosk
const homeDoor = () => spaces.interiors.home?.door || homeSt.door;
const hot = (pos, r, label, icon, act, when = () => true) => ({
  get pos() {
    return pos();
  },
  r,
  get label() {
    return typeof label === 'function' ? label() : label;
  },
  icon,
  act,
  when,
});
const danceFloor = new THREE.Vector3(plaza.danceFloor.x, 0, plaza.danceFloor.z);
const townHotspots = [
  hot(() => car.root.position, 2.6, () => online?.carLabel() || 'Drive the car', 'car', () => enterCar()),
  hot(() => gate, 1.8, 'Ride the pony', 'horse', () => mountPony()),
  hot(() => homeDoor(), 1.5, 'Go inside', 'door', () => enterPlace('home'), () => !hasHome || !spaces.interiors.home),
  hot(() => plaza.fountain, 2.6, 'Make a wish', 'star', () => makeWish()),
  hot(() => kiosk, 1.6, 'Arcade games', 'game', () => ui.openGames('Arcade', allGames())),
  {
    pos: danceFloor,
    inside: (p) => Math.abs(p.x - plaza.danceFloor.x) < plaza.danceFloor.half && Math.abs(p.z - plaza.danceFloor.z) < plaza.danceFloor.half,
    label: 'Dance together',
    icon: 'music',
    act: () => startDance(),
    when: () => true,
  },
];
function currentHotspot() {
  const p = P().pos;
  let best = null;
  let bd = Infinity;
  // (the town's own list first, then the places': two passes instead of a joined list made every frame)
  for (let pass = spaces.inside ? 1 : 0; pass < 2; pass++) {
    const list = pass ? spaces.hotspots() : townHotspots;
    for (const h of list) {
      if (!h.when()) continue;
      if (h.inside) {
        if (h.inside(p)) return h;
        continue;
      }
      const hp = h.pos;
      const d = Math.hypot(p.x - hp.x, p.z - hp.z);
      if (d < h.r && d < bd) {
        bd = d;
        best = h;
      }
    }
  }
  return best;
}

// ------------------------------------------------------------------ actions
let currentStation = null;
let currentHot = null;
let hotLockUntil = 0;
function action(act = 'auto') {
  if (!started || gameOpen) return;
  // While a choice card is up, E and A wait for a pick (the card has its own buttons; Esc closes it)
  if (act === 'auto' && (ui.panelOpen || document.querySelector('.choose'))) return;
  if (act === 'auto') {
    if (game.activities.active) return game.activities.end();
    if (mount) return dismount();
    if (currentHot) {
      // A quick second press must not run the same thing twice (some open their card after a short walk)
      const now = performance.now();
      if (now < hotLockUntil) return;
      hotLockUntil = now + 600;
      online?.pressed(currentHot);
      sound.ui('tap'); // every press answers
      return currentHot.act();
    }
    if (currentStation) {
      const s = currentStation.stop;
      if (s.kind === 'start') act = 'inside';
      else if (s.kind === 'place') {
        const gs = gamesFor(s.id);
        act = spaces.interiors[s.id] ? 'enter' : gs.length === 1 ? 'game:' + gs[0].id : gs.length ? 'games' : 'none';
      } else if (!currentStation.unlocked) act = 'locked';
      else act = stamps.has(s.id) ? 'travel-next' : 'stamp';
    } else return;
  }
  const st = currentStation;
  if (act === 'none') return;
  if (act !== 'stamp' && act !== 'unstamp' && act !== 'locked') sound.ui('tap'); // every button the town offers answers
  if (act.startsWith('game:')) return playGame(act.slice(5));
  if (act === 'games' && st) return ui.openGames(st.stop.title, gamesFor(st.stop.id));
  if (act === 'notes' && st) return ui.openNotes(st.stop.id);
  if (act === 'ride') return mountPony();
  if (act === 'inside') return enterPlace('home');
  if (act === 'enter' && st) return enterPlace(st.stop.id);
  if (act === 'travel-next' && st) {
    const next = st.stop.kind === 'start' ? weeks.find((s) => s.unlocked && !stamps.has(s.stop.id))?.stop || weeks[0].stop : nextStopAfter(st.stop.id);
    if (next) travelTo(next.id);
    return;
  }
  if (!st) return;
  if (act === 'unstamp' && stamps.has(st.stop.id)) {
    stamps.delete(st.stop.id);
    save();
    st.refresh(false);
    refreshTrail();
    sound.ui('swoosh');
    ui.refreshCard();
    showStationCard(st);
    ui.updateJourney(stations, stamps, st.stop.id);
    toast('Stamp taken off. You can collect it again any time.', 2600);
    return;
  }
  if (act === 'locked' || !st.unlocked) {
    sound.locked();
    ui.shakeCard();
    return;
  }
  if (act === 'stamp' && !stamps.has(st.stop.id)) {
    const stop = st.stop;
    stamps.add(stop.id);
    game.life.emit('stamp', stop.id);
    save();
    st.refresh(true);
    refreshTrail();
    sound.stamp();
    camPunch = 1; // the view leans in for the moment the stamp lands
    P().kid.squash = 0.8;
    ui.stampCard();
    ui.popChip(stop.id);
    P().kid.emote('cheer');
    if (!remoteLive()) setTimeout(() => C().kid.emote('cheer'), 250);
    fx.burst(new THREE.Vector3(st.pad.x, 1.2, st.pad.z), [stop.color, '#ffd166', '#ffffff', '#ff8fb1', '#7fd3ff']);
    setTimeout(() => {
      ui.refreshCard();
      showStationCard(st);
    }, 700);
    const open = weeks.filter((s) => s.unlocked);
    if (open.every((s) => stamps.has(s.stop.id))) setTimeout(() => toast(`<b>All ${open.length} weekends collected!</b> A new adventure unlocks next week.`, 6000), 1200);
  }
}

// Walk to a building's door, then go in
function enterPlace(id) {
  const rec = spaces.interiors[id];
  if (!rec) {
    toast('This door opens soon.', 2000);
    return;
  }
  const d = rec.door;
  if (Math.hypot(P().pos.x - d.x, P().pos.z - d.z) < 1.8) {
    spaces.enter(id);
    return;
  }
  waypoints = [...route(P().pos, d), d.clone().add(new THREE.Vector3(0, 0, 0.6))];
  pendingEnter = id;
}

function showStationCard(st) {
  const id = st.stop.id;
  const rec = spaces.interiors[id];
  ui.showCard(st, { stamped: stamps.has(id), nextStop: nextStopAfter(id), games: st.unlocked ? gamesFor(id) : [], ride: id === 'horse', inside: !!rec, insideLocked: rec?.locked() ? rec.lockedLabel : null });
}

function playGame(id) {
  if (gameOpen) return;
  // Wait for a 3D game that is still loading; the 2D version is only a fallback if it fails
  if (arena.has(id)) return playArena(id).then((r) => (r === null && !arena.has(id) && GAMES.some((g) => g.id === id) ? playGame(id) : r));
  // A 3D game that could not load and has no 2D version: say so instead of locking every other game
  if (!GAMES.some((g) => g.id === id)) {
    toast('That game is not ready yet. Try again in a moment.', 2200);
    return Promise.resolve(null);
  }
  gameOpen = true;
  input.enabled = false;
  input.keys.clear();
  waypoints = [];
  ui.closePanels();
  sound.setMusicLevel(0.2);
  openGame(id, {
    me: looks[playerId],
    partner: looks[otherId(playerId)],
    sound,
    together: online?.games || null, // in an online room: played together with the other player
    onClose: (result) => {
      gameOpen = false;
      input.enabled = true;
      sound.setMusicLevel(1);
      celebrate(result);
    },
  });
}

async function playArena(id, opts = {}) {
  if (gameOpen || arena.active) return null;
  gameOpen = true;
  waypoints = [];
  input.keys.clear();
  ui.closePanels();
  ui.hideCard();
  currentStation = null;
  sound.setMusicLevel(0.25);
  game.life.emit('arena', id);
  const result = await arena.open(id, { me: playerId, ...opts });
  gameOpen = false;
  game.life.emit('arena-end', id, result);
  sound.setMusicLevel(1);
  celebrate(result);
  return result;
}

function celebrate(result) {
  if (result?.win === true) {
    P().kid.emote('cheer');
    if (!remoteLive()) setTimeout(() => C().kid.emote('heart'), 300);
  } else if (result && !result.quit) P().kid.emote('wave');
}

const EMOTE_KEYS = ['wave', 'dance', 'spin', 'cheer', 'heart', 'bow', 'dabke', 'slow', 'twirl', 'robot'];
function emote(type) {
  if (!started || mount || game.activities.active) return;
  waypoints = [];
  P().kid.emote(type);
  const c = C();
  if (!remoteLive() && c.pos.distanceTo(P().pos) < 9) setTimeout(() => c.kid.emote(type), 350);
}

// ------------------------------------------------------------------ scooters
function startScooting() {
  if (!started || scooting || mount || spaces.inside || arena.active || gameOpen || game.activities.active) return;
  if (P().mode === 'swim' || C().mode === 'swim') return toast('Out of the water first!', 1800);
  if (holding) {
    holding = false;
    ui.setHands(false);
    P().kid.holdSide = C().kid.holdSide = 0;
  }
  scooting = true;
  for (const a of remoteLive() ? [P()] : [P(), C()]) {
    scooters[a.id].root.visible = true;
    a.kid.pose = 'scoot';
    a.kid.cancelEmote();
    fx.poof(a.pos);
    // A little hop onto the deck
    a.kid.squash = 1.2;
    if (airOf(a) < 0.02 && a.mode !== 'swim') {
      a.vy = 3;
      a.jumps = 1;
    }
  }
  ui.setScooter(true);
  sound.arrive();
  toast('Scooters out! Hold Shift (or push the stick all the way) to zoom.', 2600);
}
function stopScooting(silent = false) {
  if (!scooting) return;
  scooting = false;
  for (const a of remoteLive() ? [P()] : [P(), C()]) {
    scooters[a.id].root.visible = false;
    if (a.kid.pose === 'scoot') a.kid.pose = 'stand';
    a.kid.kickWant = 0;
    if (!silent) {
      fx.poof(a.pos);
      a.kid.squash = 0.85; // stepping off
    }
  }
  sound.roll(0);
  ui.setScooter(false);
}
const toggleScooting = () => (scooting ? stopScooting() : startScooting());

function toggleHands() {
  if (!started || mount || game.activities.active) return;
  if (scooting && !holding) return toast('Hands on the handlebars! Hop off the scooters to hold hands.', 2200);
  if (online?.hands()) return; // the other player is in the room: ask them
  setHolding(!holding);
  if (holding) toast(`${looks[playerId].name} and ${looks[otherId(playerId)].name} are holding hands`, 2200);
}
// sign: the side the partner walks on (1 left, -1 right, 0 pick the nearer side)
function setHolding(on, sign = 0) {
  holding = on;
  holdSign = sign;
  holdGrip = false;
  ui.setHands(holding);
  if (!holding) {
    P().kid.holdSide = 0;
    C().kid.holdSide = 0;
  }
}

// Play as id without asking (joining a room as the other kid)
function becomePlayer(id) {
  if (id === playerId || !looks[id]) return;
  if (mount) dismount();
  if (game.activities.active) game.activities.end(true);
  stopScooting(true);
  setHolding(false);
  playerId = id;
  waypoints = [];
  ui.setPlayer(looks[playerId], looks[otherId(playerId)]);
}

// Stand the player at a world position (the guest arriving next to the host)
function placePlayer(x, z) {
  const p = P();
  p.pos.set(x, 0, z);
  physics.resolve(p.pos, RADIUS, p.vel);
  p.y = physics.support(p.pos.x, p.pos.z, RADIUS, 20, 0);
  p.vy = 0;
  p.vel.set(0, 0, 0);
  p.kid.root.position.set(p.pos.x, p.y, p.pos.z);
  camLook.set(p.pos.x, 0.9 + p.y, p.pos.z);
  waypoints = [];
}

// What src/online/play.js may see and do in the town
function onlineHooks() {
  return {
    game,
    looks,
    actors,
    scene,
    car,
    physics,
    spaces,
    fx,
    sound,
    scooters,
    activities: game.activities,
    townOrigin: new THREE.Vector3(),
    makePony: (coat) => makePony(coat),
    playerId: () => playerId,
    becomePlayer,
    placePlayer,
    toast: (html, ms) => ui.toast(html, ms),
    mount: () => mount,
    scooting: () => scooting,
    holding: () => holding,
    setHolding,
    setHandsUi: (on) => ui.setHands(on),
    dismount,
    rideAlong,
    stopScooting: () => stopScooting(true),
    spaceId: () => spaces.inside?.id || 'town',
    hotspots: () => (spaces.inside ? spaces.hotspots() : [...townHotspots, ...spaces.hotspots()]),
    moveCarCollider: (x, z) => placeCarCollider(x, z),
    refreshLooks: (save = false) => {
      ui.setPlayer(looks[playerId], looks[otherId(playerId)]);
      if (save) saveLooks(looks);
    },
    reloadProgress,
    savePlayer: (id) => localStorage.setItem(PLAYER_KEY, id),
    reloadPage: (url) => location.replace(url),
    setOnlineButton: (code) => ui.setOnlineRoom(code),
    arenaActive: () => arena.active || gameOpen,
    // Minigames played together (src/online/together.js)
    arena,
    openGame: (id, opts) => (arena.has(id) ? playArena(id, opts) : playGame(id)),
    gameOpen: () => isGameOpen(),
    closeGame2d: () => closeOpenGame(),
    gameTitle: (id) => (arena.has(id) ? arena.meta(id)?.title : GAMES.find((g) => g.id === id)?.title) || 'a game',
  };
}

// The progress in localStorage changed under the game: the other player's changes arrived in the room (keys:
// the changed keys), or the whole progress was swapped for a room's or for the device's own (null: all of
// it; src/online/play.js). Read again what the town keeps in memory, quietly: nothing opens, nobody moves.
// Everything else reads localStorage when it is used (the book, the notes, the photos, the best results,
// the first-steps flag), except a few places that src/online/profile.js lists (builtOnce); a module that
// keeps a value can listen for 'roji-progress'.
function reloadProgress(keys = null) {
  const has = (k) => !keys || keys.includes(k);
  if (has(STORE)) {
    try {
      stamps = new Set(JSON.parse(localStorage.getItem(STORE) || '[]'));
    } catch {
      stamps = new Set();
    }
    stations.forEach((s) => s.refresh(stamps.has(s.stop.id)));
    refreshTrail();
    ui.updateJourney(stations, stamps, null);
    // The card is redrawn only when it is up already
    if (currentStation && !spaces.inside && !document.getElementById('card').classList.contains('hidden')) {
      ui.refreshCard();
      showStationCard(currentStation);
    }
  }
  if (has('roji-weekends-looks-v1')) {
    const L = loadLooks();
    for (const id of ['roji', 'homama']) {
      if (remoteLive() && id === online.remoteId()) continue; // the other player's kid wears what they send
      if (JSON.stringify(L[id]) === JSON.stringify(looks[id])) continue;
      looks[id] = L[id];
      actors[id].kid.setLook(L[id]);
    }
    ui.setPlayer(looks[playerId], looks[otherId(playerId)]);
  }
  if (!keys || keys.some((k) => k === STORE || k === 'roji-weekends-notes-v1')) ui.renderJournal();
  if (has('roji-world-weather') && !params.get('weather')) {
    const mode = localStorage.getItem('roji-world-weather') || 'live';
    if (mode !== weather.mode) weather.setMode(mode);
  }
  window.dispatchEvent(new CustomEvent('roji-progress', { detail: { keys } }));
}

let onlineLoad = null;
let onlineRetry = 0;
let onlineTries = 0;
async function openOnline(opts) {
  if (!started) return;
  try {
    // A module that failed to load stays failed under its address: a new try needs a new address
    onlineLoad ||= import(`./online/play.js${opts?.again ? `?again=${++onlineTries}` : ''}`).then((m) => (online = m.createOnline(onlineHooks())));
    await onlineLoad;
    await online.open(opts);
  } catch (e) {
    onlineLoad = null;
    console.warn('online play could not start:', e?.message);
    if (opts?.join && !online) {
      // Our room at the start and no connection to load Play together with: said once, then tried again
      // quietly, in a while and when the device is online again
      if (!opts.again) toast(`We could not reach room <b>${opts.join}</b> yet. Keep playing: we keep trying.`, 4600);
      const again = () => {
        clearTimeout(onlineRetry);
        window.removeEventListener('online', again);
        if (!online) openOnline({ ...opts, again: true });
      };
      clearTimeout(onlineRetry);
      onlineRetry = setTimeout(again, 20000);
      window.addEventListener('online', again);
      return;
    }
    toast('Playing together is not available right now. You can keep playing here.', 3600);
  }
}

function swapPlayer() {
  if (!started) return;
  if (online?.inRoom()) {
    toast(`You are ${looks[playerId].name} in this room. Leave the room to switch.`, 2600);
    return;
  }
  if (mount || game.activities.active) {
    toast('Get out first, then switch.');
    return;
  }
  const carried = P().kid.carried;
  playerId = otherId(playerId);
  holdSign = 0;
  holdGrip = false;
  follow.reset();
  localStorage.setItem(PLAYER_KEY, playerId);
  waypoints = [];
  ui.setPlayer(looks[playerId], looks[otherId(playerId)]);
  P().kid.holdSide = 0;
  C().kid.holdSide = 0;
  P().kid.wave();
  if (carried) void carried;
  toast(`Now playing as <b>${looks[playerId].name}</b>`, 2200);
}

function jump() {
  if (!started || gameOpen) return;
  if (mount?.type === 'car') {
    // The driver's Space is the handbrake while it is held and the horn on a quick tap: the driving code
    // sees which it was when it is let go. A passenger just honks.
    if (mount.ride) {
      car.honk();
      sound.honk();
    } else brakePressed = true;
    return;
  }
  if (game.activities.active) return;
  if (mount?.type === 'pony') {
    if (tryJump(mount.walker, { power: 6, allowDouble: false })) sound.jump();
    return;
  }
  const p = P();
  const r = tryJump(p);
  if (!r) {
    // Pressed a moment before landing: jump as soon as the feet touch down
    if (airOf(p) > 0.05 && p.mode !== 'swim') p.jumpBuf = 0.16;
    return;
  }
  p.jumpBuf = 0;
  hop(p, r);
  // The partner hops too when holding hands or close by
  const c = C();
  if (!remoteLive() && c.pos.distanceTo(p.pos) < 3.2 && !c.seated) {
    setTimeout(() => {
      const rc = tryJump(c);
      if (rc) hop(c, rc, true);
    }, holding ? 40 : 160);
  }
}
// A cute hop: stretch up and a dust puff, and on the double jump a flip with a ring of air under the feet
function hop(a, kind, quiet = false) {
  a.kid.squash = kind === 'double' ? 1.18 : 1.3;
  if (!quiet) {
    if (kind === 'double') {
      if (sound.ctx) sound.tone(660, sound.ctx.currentTime, 0.18, { slideTo: 1320, gain: 0.06, type: 'triangle' });
      sound.ui('pop');
    } else sound.jump();
  }
  if (kind === 'double') fx.airRing(a.pos, a.y);
  else fx.puff(a.pos);
}

const WISHES = [
  'I wish for a hundred more weekends together.',
  'I wish for warm cocoa and a movie tonight.',
  'I wish for a sunny day and a long walk.',
  'I wish we always laugh this much.',
  'I wish for pancakes for breakfast.',
  'I wish the next weekend comes quickly.',
];
function makeWish() {
  const p = P();
  p.kid.emote('heart');
  fx.tossCoin(headPos(p.kid), plaza.fountain.clone().setY(0.6), () => {
    sound.wish();
    fx.burst(plaza.fountain.clone().setY(1.2), ['#ffd166', '#ffffff', '#7fd3ff', '#ff8fb1'], 60);
    toast(WISHES[Math.floor(Math.random() * WISHES.length)], 4200);
  });
}

function startDance() {
  const p = P();
  const c = C();
  const side = new THREE.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
  game.activities.start({
    label: 'Stop dancing',
    seats: [
      { who: 'player', x: p.pos.x, z: p.pos.z, yaw: p.yaw, pose: 'stand' },
      { who: 'partner', x: p.pos.x + side.x, z: p.pos.z + side.z, yaw: p.yaw, pose: 'stand' },
    ],
    onEnd: () => {
      plaza.dancing = false;
      sound.setParty(false);
    },
  });
  plaza.dancing = true;
  sound.setParty(true);
  for (const a of remoteLive() ? [p] : [p, c]) {
    a.kid.danceLoop = true;
    a.kid.emote('dance');
  }
  toast('Dance party! Move to stop.', 2400);
}

// ------------------------------------------------------------------ car and pony
const leftOf = (yaw, d) => new THREE.Vector3(Math.cos(yaw) * d, 0, -Math.sin(yaw) * d);
function seatKid(a, parent, pos, pose) {
  a.hopId = (a.hopId || 0) + 1; // a hop still in the air ends here
  a.hopping = false;
  a.kid.root.scale.set(1, 1, 1);
  parent.add(a.kid.root);
  a.kid.root.position.copy(pos);
  a.kid.root.rotation.set(0, 0, 0);
  a.kid.pose = pose;
  a.kid.cancelEmote();
  a.kid.holdSide = 0;
  a.vel.set(0, 0, 0);
}
function unseatKid(a, worldPos, yaw) {
  a.hopId = (a.hopId || 0) + 1;
  a.hopping = false;
  a.kid.root.scale.set(1, 1, 1);
  scene.add(a.kid.root);
  a.pos.copy(worldPos).setY(0);
  physics.resolve(a.pos, RADIUS, a.vel);
  a.yaw = yaw;
  a.y = 0;
  a.vy = 0;
  a.kid.pose = 'stand';
  a.kid.root.rotation.set(0, yaw, 0);
  a.kid.root.position.copy(a.pos);
}
// A short hop into a seat, or out of one onto the ground, so getting on and off is one motion and not a
// cut. While it lasts the hop moves the body (a.hopping: the walk and syncKid leave it alone) and the kid
// shows its jump; the seat's pose starts when it lands.
const HOP_Q = new THREE.Quaternion();
const HOP_ONE = new THREE.Vector3(1, 1, 1);
const hopW = new THREE.Vector3();
function hopTo(a, parent, to, quat, pose, dur, onLand) {
  const k = a.kid;
  const id = (a.hopId = (a.hopId || 0) + 1);
  k.cancelEmote();
  k.holdSide = 0;
  a.vel.set(0, 0, 0);
  a.speed = 0;
  parent.attach(k.root); // the body stays where it is while it changes hands
  const from = k.root.position.clone();
  const q0 = k.root.quaternion.clone();
  const s0 = k.root.scale.clone();
  const q1 = quat.clone();
  const lift = 0.4 + Math.max(0, to.y - from.y) * 0.35;
  a.hopping = true;
  a.ground = 0;
  k.pose = 'stand';
  const done = () => {
    a.hopping = false;
    a.y = 0;
    a.vy = 0;
  };
  tweens.add(
    dur,
    (e) => {
      // Something else took the kid in the meantime (another seat, an activity): let it
      if (a.hopId !== id || k.pose !== 'stand') return;
      k.root.position.lerpVectors(from, to, e);
      k.root.position.y += Math.sin(e * Math.PI) * lift;
      k.root.quaternion.slerpQuaternions(q0, q1, e);
      k.root.scale.lerpVectors(s0, HOP_ONE, e);
      a.y = Math.max(0.02, k.root.getWorldPosition(hopW).y); // how high the body is: the jump pose, and its shadow stays on the ground
    },
    easeInOut,
    () => {
      if (a.hopId !== id) return;
      done();
      if (k.pose !== 'stand') return;
      k.root.position.copy(to);
      k.root.quaternion.copy(q1);
      k.root.scale.set(1, 1, 1);
      k.pose = pose;
      k.squash = 0.8;
      onLand?.();
    },
  );
}
const hopSeat = (a, parent, seat, pose, dur = 0.32, onLand = null) => hopTo(a, parent, seat, HOP_Q.identity(), pose, dur, onLand);
// Out of a seat to a spot on the ground: the actor is there from now on, the body lands a moment later
function hopOut(a, worldPos, yaw, dur = 0.3) {
  a.pos.copy(worldPos).setY(0);
  physics.resolve(a.pos, RADIUS, a.vel);
  a.yaw = yaw;
  hopTo(a, scene, a.pos.clone(), HOP_Q.setFromAxisAngle(UP, yaw), 'stand', dur, () => {
    fx.puff(a.pos);
    if (a === P()) sound.land();
  });
}
function enterCar() {
  if (mount || spaces.inside) return;
  if (online?.carTaken()) return rideAlong();
  stopScooting(true);
  holding = false;
  ui.setHands(false);
  waypoints = [];
  mount = { type: 'car' };
  const c = C();
  // Both hop in (the partner a beat later) and the car dips as they land
  hopSeat(P(), car.body, car.seats[0], 'drive', 0.32, () => (car.hopV = Math.max(car.hopV, 1.3)));
  if (!remoteLive()) {
    if (c.pos.distanceTo(car.root.position) > 6) {
      fx.poof(c.pos);
      seatKid(c, car.body, car.seats[1], 'sit');
    } else hopSeat(c, car.body, car.seats[1], 'sit', 0.42);
  }
  sound.engine(true);
  sound.honk();
  toast(ui.touch ? 'Beep beep! Point the stick where you want to go. Hold the jump button to drift, tap it to honk.' : 'Beep beep! Point the arrows where you want to go. Hold Space to drift, tap it to honk.', 3800);
}
function exitCar() {
  const y = car.yaw;
  const cp = car.root.position;
  sound.roll(0);
  sound.skid(0);
  car.slip = 0;
  brakeHeld = 0;
  brakePressed = false;
  if (mount.ride) {
    hopOut(P(), cp.clone().add(leftOf(y, -1.6)), y);
    mount = null;
    sound.engine(false);
    return;
  }
  hopOut(P(), cp.clone().add(leftOf(y, 1.6)), y);
  if (!remoteLive()) hopOut(C(), cp.clone().add(leftOf(y, -1.6)), y, 0.38);
  follow.reset();
  car.speed = 0;
  mount = null;
  sound.engine(false);
}
// The other player is driving: sit next to them (the car follows their states)
function rideAlong() {
  if (mount || spaces.inside || !online?.carTaken()) return;
  stopScooting(true);
  setHolding(false);
  waypoints = [];
  mount = { type: 'car', ride: true };
  fx.poof(P().pos);
  seatKid(P(), car.body, car.seats[1], 'sit');
  sound.engine(true);
  toast(`Buckle up! ${looks[otherId(playerId)].name} is driving.`, 2600);
}
// Getting on and off the pony: the rider steps to its side, takes the saddle, puts the near foot in the
// stirrup and swings the other leg over (src/horse/rider.js); off is the same motion backwards. The pony
// comes to stand beside the rider on the side it was already on, so it works from wherever they walk up.
const PONY_ON = 1.05;
const PONY_OFF = 0.8;
const ponyLin = (x) => x;
function ponySwing(a, H, side, k0, k1, dur, onDone) {
  const k = a.kid;
  const id = (a.hopId = (a.hopId || 0) + 1);
  k.cancelEmote();
  k.holdSide = 0;
  a.vel.set(0, 0, 0);
  a.speed = 0;
  a.hopping = true;
  a.ground = 0;
  k.pose = 'stand';
  let kk = k0;
  const from = k.root.position.clone(); // where the rider stands, in the seat's frame
  // (only while the kid is still on the horse's seat point: a place or a game may take it meanwhile)
  const fn = (kd) => (kd.root.parent === H.seat ? H.getOn(kd, kk, side, from) : (kd.poseFn = null));
  k.poseFn = fn;
  H.nudge(side);
  tweens.add(
    dur,
    (e) => {
      // Something else took the kid in the meantime (another seat, an activity): let it
      if (a.hopId !== id) return k.poseFn === fn && (k.poseFn = null);
      kk = k0 + (k1 - k0) * e;
      a.y = Math.max(0.02, k.root.getWorldPosition(hopW).y);
    },
    ponyLin,
    () => {
      if (k.poseFn === fn) k.poseFn = null;
      const mine = a.hopId === id;
      if (mine) {
        a.hopping = false;
        a.y = 0;
        a.vy = 0;
      }
      onDone(mine && k.root.parent === H.seat);
    },
  );
}
function mountPony() {
  if (mount || spaces.inside) return;
  stopScooting(true);
  const ctl = horse.pony;
  holding = false;
  ui.setHands(false);
  waypoints = [];
  const p = P();
  const pr = ctl.pony.root;
  const H = ctl.pony;
  const was = pr.getWorldPosition(new THREE.Vector3());
  fx.poof(was);
  // which side of the rider the pony was on: it comes to stand there, and the rider gets on from that side
  const left = leftOf(p.yaw, 1);
  const side = was.sub(p.pos).dot(left) > 0 ? -1 : 1;
  scene.attach(pr);
  pr.position.set(p.pos.x - left.x * side * 0.6, 0, p.pos.z - left.z * side * 0.6);
  pr.rotation.set(0, p.yaw, 0);
  ctl.ridden = true;
  const walker = { pos: pr.position, vel: new THREE.Vector3(), y: 0, ground: 0, vy: 0, jumps: 0, flipT: -1, mode: 'walk', surface: null, speed: 0 };
  mount = { type: 'pony', ctl, walker, o: { turn: 0, air: false, vy: 0 } };
  fx.poof(pr.position);
  if (H.seat) {
    pr.updateMatrixWorld(true);
    H.seat.attach(p.kid.root); // the body stays where it is while it changes hands
    ponySwing(p, H, side, 0, 1, PONY_ON, (mine) => {
      if (!mine || mount?.ctl !== ctl) return;
      p.kid.pose = 'ride';
      p.kid.root.position.set(0, 0, 0);
      p.kid.root.rotation.set(0, 0, 0);
      H.sit(p.kid);
    });
  } else hopSeat(p, pr, new THREE.Vector3(0, 1.42, -0.02), 'ride', 0.36);
  sound.arrive();
  toast('Giddy up! Space to hop, E to get off.', 2600);
}
function dismountPony() {
  const ctl = mount.ctl;
  const pr = ctl.pony.root;
  const H = ctl.pony;
  const y = pr.rotation.y;
  pr.position.y = 0;
  pr.rotation.z = 0;
  const home = () => {
    if (mount?.ctl === ctl) return; // ridden again already
    fx.poof(pr.position);
    horse.group.attach(pr);
    ctl.ridden = false;
    ctl.home();
    pr.rotation.set(0, 0, 0);
  };
  mount = null;
  const a = P();
  if (!H.seat || a.kid.root.parent !== H.seat) {
    hopOut(a, pr.position.clone().add(leftOf(y, 1.1)), y);
    return home();
  }
  // down on the left, where the rider got on; the pony waits until they are off, then goes home
  a.pos.copy(pr.position).add(leftOf(y, 0.6)).setY(0);
  physics.resolve(a.pos, RADIUS, a.vel);
  a.yaw = y;
  pr.updateMatrixWorld(true);
  const to = H.seat.worldToLocal(a.pos.clone());
  a.kid.root.position.copy(to); // ponySwing reads where the rider will stand from here
  ponySwing(a, H, to.x >= 0 ? 1 : -1, 1, 0, PONY_OFF, (mine) => {
    if (mine) {
      scene.attach(a.kid.root);
      a.kid.root.position.copy(a.pos);
      a.kid.root.rotation.set(0, a.yaw, 0);
      a.kid.root.scale.set(1, 1, 1);
      a.kid.pose = 'stand';
      fx.puff(a.pos);
      if (a === P()) sound.land();
    }
    home();
  });
}
function dismount() {
  if (!mount) return;
  if (mount.type === 'car') exitCar();
  else dismountPony();
}

// ------------------------------------------------------------------ interiors
const fadeEl = document.getElementById('fade');
function fadeThen(fn) {
  fadeEl.classList.add('on');
  setTimeout(async () => {
    try {
      await fn(); // may be async (a room being built and its shaders compiled while the screen is dark)
    } finally {
      setTimeout(() => fadeEl.classList.remove('on'), 60);
    }
  }, 360);
}
function placePair(pos, yaw) {
  const p = P();
  const c = C();
  p.pos.set(pos.x, 0, pos.z);
  c.pos.copy(p.pos).add(leftOf(yaw, 0.9));
  for (const a of [p, c]) {
    a.yaw = yaw;
    a.y = physics.support(a.pos.x, a.pos.z, RADIUS, 3, 0); // a raised door landing keeps them up
    a.vy = 0;
    a.vel.set(0, 0, 0);
    a.kid.root.position.copy(a.pos);
  }
  camLook.set(pos.x, 0.9, pos.z);
}
function onEnterInterior(space) {
  if (mount) dismount();
  stopScooting(true);
  // Hands stay joined through the door; the partner takes the hand again on the other side
  holdSign = 0;
  holdGrip = false;
  waypoints = [];
  placePair(space.spawn, space.spawnYaw);
  setTimeout(() => game.life.emit('enter', space), 0);
  document.body.classList.add('inside');
  world.water.visible = false;
  ui.hideCard();
  currentStation = null;
  setShadowBox(16);
}
function onExitInterior(space) {
  placePair(space.returnTo, 0);
  lift = 0; // the inside view shift does not carry outside
  camera.clearViewOffset();
  setTimeout(() => game.life.emit('exit', space), 0);
  holdSign = 0;
  holdGrip = false;
  document.body.classList.remove('inside');
  world.water.visible = true;
  nightTarget = 0;
  setShadowBox(20);
}

// ------------------------------------------------------------------ wardrobe
function openWardrobe() {
  if (!started) return;
  ui.closePanels();
  wardrobeTarget = playerId;
  ui.openWardrobe(
    looks,
    playerId,
    (id, look) => {
      wardrobeTarget = id;
      if (look) {
        actors[id].kid.setLook(look);
        saveLooks(looks);
        ui.setPlayer(looks[playerId], looks[otherId(playerId)]);
      }
    },
    () => {
      wardrobeTarget = null;
      camera.clearViewOffset();
    },
  );
}

// ------------------------------------------------------------------ input
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hit = new THREE.Vector3();
const input = new Input(renderer.domElement, {
  onTap: (x, y) => {
    if (mount || game.activities.active || gameOpen) return;
    ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    if (!spaces.inside) {
      for (const st of stations) {
        if (raycaster.intersectObjects([st.group, st.badge], true).length) {
          travelTo(st.stop.id);
          return;
        }
      }
      if (raycaster.intersectObject(car.root, true).length) {
        waypoints = [car.root.position.clone().add(leftOf(car.yaw, 1.6))];
        return;
      }
    }
    if (raycaster.ray.intersectPlane(groundPlane, hit) && (spaces.inside || islandSdf(hit.x, hit.z) < -0.8)) {
      waypoints = [hit.clone()];
      fx.showMarker(hit);
    }
  },
  onAction: () => action('auto'),
  onJump: () => jump(),
  onZoom: (d) => (zoom = clamp(zoom + d, 0.55, 1.8)),
  onKey: (k, e) => {
    if (gameOpen) return;
    if (k === 'escape') {
      if (ui.closeWardrobe()) return;
      ui.closeTop();
      return;
    }
    if (ui.panelOpen) return;
    if (k === 'm') {
      sound.setMuted(!sound.muted);
      ui.setSound(sound.muted);
    }
    if (k === 'f') toggleFullscreen();
    if (k === 'h') toggleHands();
    if (k === 'k') toggleScooting();
    // Tab switches the character while playing, as it always has (Q does too). Once the keyboard focus is on
    // a button (Shift+Tab steps into the buttons), Tab moves over them as the browser does.
    const onButton = document.activeElement && document.activeElement !== document.body && document.activeElement !== renderer.domElement;
    if (k === 'tab' && !e.shiftKey && !onButton) {
      e.preventDefault();
      swapPlayer();
    }
    if (k === 'q') swapPlayer();
    if (k === 'c') openWardrobe();
    if (k === 'j') ui.toggleJournal();
    if (k === '=' || k === '+') zoom = clamp(zoom - 0.1, 0.55, 1.8);
    if (k === '-') zoom = clamp(zoom + 0.1, 0.55, 1.8);
    const n = k === '0' ? 10 : Number(k);
    if (n >= 1 && n <= EMOTE_KEYS.length) emote(EMOTE_KEYS[n - 1]);
  },
});
input.attachStick(document.getElementById('stick'), document.getElementById('stick-knob'));
arena.input = input;

// ------------------------------------------------------------------ camera
let zoom = 1;
let introBlend = 0;
const camLook = new THREE.Vector3(P().pos.x, 0.9, P().pos.z);
// The look point follows on a spring (it has a speed of its own, so the view never changes speed in a
// jerk), looks a little ahead of the way they are going, and the distance eases too
const camVel = new THREE.Vector3();
const camLead = new THREE.Vector3();
const camLast = new THREE.Vector3(Infinity, 0, 0); // where updateCamera left the look point: set from outside since, it is a cut
const camGoal = new THREE.Vector3(); // where the look point was headed last frame
let camZoom = 0;
let camZoomVel = 0; // how fast the distance is changing (the spring's own speed)
let camPunch = 0; // a short push in when a stamp lands
// Roji and Homama show through a house or a tree that stands in front of them (src/feel/xray.js)
const xray = makeXray(scene, world, physics, { roji: '#ff9fbd', homama: '#8db6ff' }, renderer);
const camPos = new THREE.Vector3();
const followPos = new THREE.Vector3();
const introPos = new THREE.Vector3();
const introLook = new THREE.Vector3(4, 0, 2); // the middle of the island, round Roji's home
const desiredLook = new THREE.Vector3();
const lookTmp = new THREE.Vector3();
const offset = new THREE.Vector3(0, 12, 13.5);
const OFFSET_OUT = new THREE.Vector3(0, 12, 13.5);
const OFFSET_IN = new THREE.Vector3(0, 8.2, 10.5);
const camFwd = new THREE.Vector3();
const camRight = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const rollAxis = new THREE.Vector3();
const aspectZoom = () => (camera.aspect < 0.8 ? 1.55 : camera.aspect < 1.2 ? 1.25 : camera.aspect > 2 && window.innerHeight < 520 ? 0.95 : 1);

// Short screens: shift the view up so the player stays above the station card.
const cardEl = document.getElementById('card');
const liftTmp = new THREE.Vector3();
let lift = 0;
// Inside: when the back wall's top would sit under the stamps bar, slide the view down into the empty
// band below the floor's front edge (never past it), so signs on the back wall stay readable.
const journeyEl = document.getElementById('journey');
let barBottom = 0;
const insideBox = new THREE.Box3();
function insideDrop(h) {
  const s = spaces.inside;
  const b = s.bounds;
  if (s.wallTop === undefined) s.wallTop = clamp(insideBox.setFromObject(s.inst.group).max.y, 2.4, 4.2);
  if (frameCount % 20 === 0 || !barBottom) barBottom = journeyEl.getBoundingClientRect().bottom;
  const x = clamp(camLook.x, b.x0 + 1, b.x1 - 1);
  liftTmp.set(x, s.wallTop, b.z0).project(camera);
  const topPx = ((1 - liftTmp.y) / 2) * h + lift;
  liftTmp.set(x, 0, b.z1).project(camera);
  const frontPx = ((1 - liftTmp.y) / 2) * h + lift;
  if (topPx > h * 0.5 || frontPx < 0) return 0;
  return clamp(barBottom + 10 - topPx, 0, Math.min(h - frontPx - 6, h * 0.14));
}
function updateLift(target, dt) {
  const h = window.innerHeight;
  let want = 0;
  if (h < 620 && !cardEl.classList.contains('hidden') && introBlend > 0.98) {
    const top = cardEl.getBoundingClientRect().top;
    liftTmp.copy(target).project(camera);
    const feetFull = ((1 - liftTmp.y) / 2) * h + lift;
    want = clamp(feetFull - (top - 14), 0, h * 0.3);
  } else if (spaces.inside && introBlend > 0.98) want = -insideDrop(h);
  lift = damp(lift, want, 5, dt);
  if (Math.abs(lift) > 0.5) camera.setViewOffset(window.innerWidth, h, 0, lift, window.innerWidth, h);
  else if (camera.view?.enabled) {
    lift = 0;
    camera.clearViewOffset();
  }
}

// Skip places that are neither in view nor able to cast a shadow into it (see Spaces.cull)
const viewFrustum = new THREE.Frustum();
const shadowFrustum = new THREE.Frustum();
const cullMatrix = new THREE.Matrix4();
function cullPlaces() {
  camera.updateMatrixWorld();
  viewFrustum.setFromProjectionMatrix(cullMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  let shadow = null;
  if (renderer.shadowMap.enabled && sun.castShadow) {
    // (a frame that keeps the last shadow map keeps the box that map was drawn with: a place that only
    // casts into view stays as it was, instead of hiding and showing every other frame, which had every
    // matrix in it worked out again each time it came back)
    if (!shadowKept) {
      sun.updateMatrixWorld();
      sun.target.updateMatrixWorld();
      sun.shadow.updateMatrices(sun);
      const sc = sun.shadow.camera;
      shadowFrustum.setFromProjectionMatrix(cullMatrix.multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse));
    }
    shadow = shadowFrustum;
  }
  spaces.cull(viewFrustum, shadow);
}

let tidyKey = -1; // what the scene held when frame() last walked it for canvases to let go
let tidyAt = 0;
let warmedAt = -1; // how many objects the town had when the warm-up in frame() last finished
// While the start screen shows, the insides of the home and the cinema (Weekend 1), built otherwise the first
// time someone goes in, are built and warmed with their lights on and the kids in them, so going in the first
// time does not freeze for a few seconds. One room at a time, a few pieces a frame.
const PREWARM = LEAN ? [] : ['home', 'cinema']; // a lean start builds a room when someone goes in
let homeWarm = false;
const roomCam = new THREE.PerspectiveCamera(40, 1.6, 0.1, 80);
function warmHome() {
  const key = PREWARM.find((k) => spaces.interiors[k] && !spaces.interiors[k].warm);
  if (!key) return void (homeWarm = true);
  const rec = spaces.interiors[key];
  if (!rec.space) {
    try {
      spaces.buildInterior(rec);
    } catch {
      rec.warm = true; // going in builds it (and shows why it could not be built)
    }
    return;
  }
  const sp = rec.space.spawn;
  roomCam.position.set(sp.x, 7, sp.z + 9);
  roomCam.lookAt(sp.x, 0.8, sp.z - 2);
  roomCam.updateMatrixWorld();
  const kids = Object.values(actors).map((a) => a.kid.root);
  if (warmRoom(scene, roomCam, rec.space.inst.group, kids, { max: 40 })) releaseCanvases(rec.space.inst.group);
  else {
    rec.warm = true;
    if (SLIM || LITE) releaseGeometry(rec.space.inst.group, { all: true }); // nothing in a room is tapped or measured
  }
}
const placeView = { pos: camera.position, far: 120 }; // places past the fog from the camera are not drawn
const carVel = new THREE.Vector3();
let carWide = 0;
const sunBasis = new THREE.Matrix4();
const sunRight = new THREE.Vector3();
const sunUp = new THREE.Vector3();
const sunCenter = new THREE.Vector3();
const ORIGIN = new THREE.Vector3();
function updateCamera(dt, t) {
  const p = P();
  const target = mount?.type === 'car' ? car.root.position : mount?.type === 'pony' ? mount.ctl.pony.root.position : p.pos;
  // In the car the look-ahead and the zoom follow a smoothed speed, so a bump or a brake does not make
  // the camera jump
  if (mount?.type === 'car') carVel.lerp(lookTmp.set(Math.sin(car.yaw - car.slip) * car.speed, 0, Math.cos(car.yaw - car.slip) * car.speed), 1 - Math.exp(-2.5 * dt));
  else carVel.set(0, 0, 0);
  carWide = damp(carWide, mount?.type === 'car' ? clamp(carVel.length() / 24, 0, 1) * 0.18 : 0, 2, dt);
  // Look ahead of where they are going. The look-ahead eases on its own, slowly, so turning right round
  // swings the view over half a second instead of whipping it across.
  const vel = mount?.type === 'car' ? carVel : mount?.type === 'pony' ? mount.walker.vel : p.vel;
  const lead = mount?.type === 'car' ? 0.2 : 0.15;
  // (Slowing down it comes back faster, so the view settles on the player without first drifting on ahead)
  const slowing = Math.hypot(vel.x, vel.z) * lead < Math.hypot(camLead.x, camLead.z);
  const lk = 1 - Math.exp(-(mount?.type === 'car' ? 6 : slowing ? 9 : 3.5) * dt);
  camLead.x += (vel.x * lead - camLead.x) * lk;
  camLead.z += (vel.z * lead - camLead.z) * lk;
  // Height: the ground they stand on and only a little of a jump, so hopping does not bob the view
  desiredLook.set(target.x + camLead.x, 0.9 + (mount ? 0 : (p.y - airOf(p) * 0.7) * 0.5), target.z + camLead.z);
  let z = zoom * aspectZoom();
  const inside = spaces.inside;
  offset.lerp(inside ? OFFSET_IN : OFFSET_OUT, 1 - Math.exp(-4 * dt));
  if (mount?.type === 'car') z *= 1.3 + carWide; // a little wider at speed
  if (mount?.type === 'pony') z *= 1.1;
  if (scooting) z *= 1.08;
  if (currentStation && !mount && !spaces.byId[currentStation.stop.id]) {
    const o = currentStation.origin;
    desiredLook.x += (o.x - desiredLook.x) * 0.32;
    desiredLook.z += (o.z + 1 - desiredLook.z) * 0.32;
    desiredLook.y = 1.4;
    z *= 1.2;
  }
  if (inside) {
    const b = inside.bounds;
    desiredLook.x = clamp(desiredLook.x, Math.min(b.x0 + 3, (b.x0 + b.x1) / 2), Math.max(b.x1 - 3, (b.x0 + b.x1) / 2));
    // Stop following toward the front once the floor's front edge reaches the bottom of the screen,
    // so the room fills the view and its back wall stays clear of the top bar
    const frontGap = Math.max(1.5, 5.4 * z - 1.4);
    desiredLook.z = clamp(desiredLook.z, Math.min(b.z0 + 2, (b.z0 + b.z1) / 2), Math.max(b.z1 - frontGap, (b.z0 + b.z1) / 2));
  }
  if (focus) {
    desiredLook.set(focus.x, focus.y ?? 1, focus.z);
    z = focus.zoom ?? 0.62;
  }
  if (wardrobeTarget) {
    const a = actors[wardrobeTarget];
    const wp = a.kid.root.getWorldPosition(lookTmp);
    desiredLook.set(wp.x, 0.95, wp.z);
    z = 0.36;
    const panel = document.getElementById('wardrobe');
    const pw = panel.classList.contains('hidden') ? 0 : panel.offsetWidth + 12;
    camera.setViewOffset(window.innerWidth, window.innerHeight, -pw / 2, 0, window.innerWidth, window.innerHeight);
  } else updateLift(target, dt);
  // The look point follows on a critically damped spring that is told how fast its goal is moving, so it
  // keeps up with a steady walk without trailing, and eases into every change of speed instead of copying
  // it. Each frame is solved exactly for a goal moving in a straight line (the same glide at any frame
  // rate). A goal that jumps (a pad, a card, a door) is not chased at its "speed": the spring just glides over.
  const cut = camLook.x !== camLast.x || camLook.y !== camLast.y || camLook.z !== camLast.z;
  if (cut) {
    camVel.set(0, 0, 0);
    camGoal.copy(desiredLook);
  }
  const w = wardrobeTarget ? 14 : 6.5;
  const e = Math.exp(-w * dt);
  const idt = 1 / Math.max(dt, 1e-4);
  const ux = (desiredLook.x - camGoal.x) * idt;
  const uy = (desiredLook.y - camGoal.y) * idt;
  const uz = (desiredLook.z - camGoal.z) * idt;
  // Keep up with the goal only as fast as what is followed really moves (plus a little)
  const lim = (mount?.type === 'car' ? Math.abs(car.speed) : mount?.type === 'pony' ? mount.walker.speed : p.speed) + 1.5;
  const um = Math.hypot(ux, uz);
  const fk = um > lim ? lim / um : 1;
  let yp = (2 * (ux * fk - ux)) / w;
  let o = camLook.x - camGoal.x - yp;
  let ov = camVel.x - ux;
  let g = (ov + w * o) * dt;
  camLook.x = desiredLook.x + yp + (o + g) * e;
  camVel.x = ux + (ov - w * g) * e;
  yp = (-2 * uy) / w;
  o = camLook.y - camGoal.y - yp;
  ov = camVel.y - uy;
  g = (ov + w * o) * dt;
  camLook.y = desiredLook.y + yp + (o + g) * e;
  camVel.y = uy + (ov - w * g) * e;
  yp = (2 * (uz * fk - uz)) / w;
  o = camLook.z - camGoal.z - yp;
  ov = camVel.z - uz;
  g = (ov + w * o) * dt;
  camLook.z = desiredLook.z + yp + (o + g) * e;
  camVel.z = uz + (ov - w * g) * e;
  camGoal.copy(desiredLook);
  camLast.copy(camLook);
  // The distance eases as well (it used to jump when a pad, the scooter or the car changed it)
  camPunch = camPunch < 0.01 ? 0 : damp(camPunch, 0, 7, dt);
  z *= 1 - 0.05 * camPunch;
  // (on a spring, like the look point: a plain ease toward the new distance started at full speed, a lurch
  // of 12 m/s when the scooter came out and 43 m/s when the car door shut)
  if (cut || !camZoom) {
    camZoom = z;
    camZoomVel = 0;
  } else {
    const zw = 9;
    const ze = Math.exp(-zw * dt);
    const zo = camZoom - z;
    const zg = (camZoomVel + zw * zo) * dt;
    camZoom = z + (zo + zg) * ze;
    camZoomVel = (camZoomVel - zw * zg) * ze;
  }
  followPos.copy(camLook).addScaledVector(offset, camZoom);
  const a = t * 0.05 + 0.4;
  introPos.set(introLook.x + Math.sin(a) * 60, 40, introLook.z + Math.cos(a) * 60);
  const k = easeInOut(introBlend);
  camPos.lerpVectors(introPos, followPos, k);
  camera.position.copy(camPos);
  lookTmp.lerpVectors(introLook, camLook, k);
  camera.lookAt(lookTmp);
  const center = k > 0.5 ? camLook : introLook;
  // The shadow box moves in whole shadow-map pixels, so shadows stay put instead of shimmering while the
  // camera glides (snapped along the light's own right and up axes)
  const sc = sun.shadow.camera;
  const texel = (sc.right - sc.left) / sun.shadow.mapSize.x;
  sunBasis.lookAt(SUN_OFFSET, ORIGIN, sun.up);
  sunRight.setFromMatrixColumn(sunBasis, 0);
  sunUp.setFromMatrixColumn(sunBasis, 1);
  const r0 = center.dot(sunRight);
  const u0 = center.dot(sunUp);
  sunCenter.copy(center).addScaledVector(sunRight, Math.round(r0 / texel) * texel - r0).addScaledVector(sunUp, Math.round(u0 / texel) * texel - u0);
  // (on a frame that keeps the last shadow map, see frame(), the light stays where that map was drawn from)
  if (shadowKept) return;
  sun.position.copy(sunCenter).add(SUN_OFFSET);
  sun.target.position.copy(sunCenter);
}
// The shadow pass draws the town a second time: 140 of the home view's 393 draw calls and 247,000 of its
// 664,000 triangles. A frame that keeps the shadow map of the frame before saves all of it, and what moves
// then has a shadow one frame old. So every other frame keeps it only when that cannot show: when neither
// of the two, nor the car, nor the pony moved in the frame before. The town's own life (people strolling,
// flags) then gets its shadows 30 times a second on a 60 Hz screen, which is under one shadow-map dot of
// lag at a stroll. The camera may glide meanwhile: the map is drawn in the world, and the box it covers
// stays where it was drawn for that one frame.
// While a player walks, rides or drives, the map is redrawn every frame at any frame rate, so their own
// shadow never lags. (It used to be kept every other frame above 100 frames a second and whenever the
// processor was the limit: at a walk on a 120 Hz screen the shadow stood 3 cm behind the feet every other
// frame, 20 cm behind the car at speed, and more at 50 frames a second. That saving is gone.)
// With the governor off (?noq, ?capture) every frame redraws it.
const SHADOW_SAVER = !(params.has('noq') || (params.has('capture') && !params.has('gov'))); // (?q=0 keeps it: only the level is fixed)
let shadowKept = false; // decided once at the start of a frame: the light, the culling and the draw agree
const was = new Float32Array(11);
const is = new Float32Array(11);
function movedSinceLastFrame() {
  P().pos.toArray(is, 0); // (toArray writes in place; nothing is made here)
  C().pos.toArray(is, 3);
  (mount?.type === 'pony' ? mount.ctl.pony.root.position : car.root.position).toArray(is, 6);
  is[9] = P().y;
  is[10] = C().y;
  let moved = false;
  for (let i = 0; i < 11; i++) if (Math.abs(is[i] - was[i]) > 1e-4) moved = true;
  was.set(is);
  return moved;
}
const keepShadowNow = () => {
  const moved = movedSinceLastFrame();
  const half = (quality.light || (SHADOW_SAVER && started)) && !moved;
  return half && (frameCount & 1) === 1 && !!sun.shadow.map && !arena.active;
};

// ------------------------------------------------------------------ start screen
const introEl = document.getElementById('intro');
// The top bar shows who plays; a pick on the start screen tells it
onPick = () => ui.setPlayer(looks[playerId], looks[otherId(playerId)]);
onPick();

async function goFullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    await screen.orientation?.lock?.('landscape');
  } catch {
    /* not supported (iOS): the rotate hint covers it */
  }
}
async function toggleFullscreen() {
  if (ui.homeScreen) return ui.showHomeScreen(); // an iPhone: the whole screen comes from the home screen
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await goFullscreen();
  } catch {
    /* not supported */
  }
}
document.addEventListener('fullscreenchange', () => document.body.classList.toggle('is-full', !!document.fullscreenElement));

// The saved room on the start screen: continue in it (its progress is loaded already, or comes in when the
// room is joined), or play on our own when it is loaded: the device's own progress comes back in place
const savedAtStart = savedRoom();
const introRoom = document.getElementById('intro-room');
let joinAtStart = go?.join || params.get('room') || roomLoaded || null;
if (savedAtStart && !go) {
  const startLabel = boot.label;
  let loaded = roomLoaded;
  const showRoom = () => {
    introRoom.innerHTML = loaded ? 'Play on my own instead' : `Continue in our room <b>${savedAtStart.code}</b>`;
    introRoom.classList.toggle('alt', !!loaded);
    boot.label = loaded ? `Continue in our room ${loaded}` : startLabel;
  };
  showRoom();
  introRoom.hidden = false;
  introRoom.addEventListener('click', () => {
    if (!loaded) {
      joinAtStart = savedAtStart.code;
      return start();
    }
    const url = new URL(location.href);
    url.searchParams.delete('room');
    const built = (id) => !!spaces.interiors[id]?.space;
    const before = builtOnce(built);
    useSolo();
    watchOffline();
    let ok = before === builtOnce(built);
    try {
      if (ok) reloadProgress(null);
    } catch {
      ok = false;
    }
    if (!ok) return location.replace(url.href); // a place remembers the room's value: start again
    history.replaceState(null, '', url.href);
    loaded = joinAtStart = null;
    showRoom();
  });
}
// After a reload into or out of a room the game starts at once; the first touch turns the sound on
// (and full screen on phones), which a page may only do after a tap
function afterReload() {
  const wake = () => {
    sound.start();
    if (ui.touch) goFullscreen();
  };
  window.addEventListener('pointerdown', wake, { once: true, capture: true });
  window.addEventListener('keydown', wake, { once: true, capture: true });
}
// An iPhone stops the sound when the tab is left, the screen locks or a call comes in, and starts it again
// only from inside a touch (the end of one, or a click: not the start)
{
  const wake = () => {
    const c = sound.ctx;
    if (started && c && c.state !== 'running') c.resume().catch(() => {});
  };
  for (const ev of ['touchend', 'click', 'keydown']) window.addEventListener(ev, wake, { capture: true, passive: true });
}
const GO_MSG = {
  left: (g) => `You left room <b>${g.code}</b>. It stays saved: open Play together to carry on.`,
  solo: () => 'Playing on your own. Your room stays saved for later.',
  forgot: (g) => `Room ${g.code} is forgotten on this device.`,
  gone: (g) => `Room ${g.code} is deleted. Back to your own journey on this device.`,
  deleted: (g) => `${g.name || 'The other player'} deleted room ${g.code}. Back to your own journey on this device.`,
  lost: (g) => `Room ${g.code} is not open to you any more: it was deleted, or your seat went to another phone. Back to your own journey.`,
};

function start() {
  if (started) return;
  started = true;
  window.removeEventListener('keydown', introKeys);
  if (introEl.contains(document.activeElement)) document.activeElement.blur(); // Space and Enter belong to the game now
  sound.start();
  if (joinAtStart) setTimeout(() => openOnline({ join: joinAtStart, show: go?.show, msg: go?.msg }), 400); // our room, or a Play together link
  const goText = !joinAtStart && GO_MSG[go?.msg]?.(go); // what just happened to the room, after a reload out of it
  if (ui.touch) goFullscreen();
  introEl.classList.add('gone');
  introEl.inert = true; // nothing in it can be touched, focused or read out from here on
  setTimeout(() => (introEl.style.display = 'none'), 1200); // after the fade: out of the page, so its animations stop too
  document.body.classList.add('playing');
  input.enabled = true;
  tweens.add(2.4, (k) => (introBlend = k), (x) => x, () => setShadowBox(20));
  setTimeout(() => {
    P().kid.wave();
    setTimeout(() => C().kid.wave(), 300);
    if (goText) toast(goText, 5600);
    else if (!go && (joinAtStart || !ui.startGuide())) toast(ui.welcome(greeting(), looks[playerId].name), 4400); // first steps for a new player, a greeting otherwise
  }, 2000);
}
// The choice (the second moment of the start screen): one tap on a character starts the game as them
pickBtns.forEach((b) =>
  b.addEventListener('click', () => {
    if (started || !document.body.classList.contains('boot-done')) return;
    playerId = b.dataset.pick;
    if (!boot.label) localStorage.setItem(PLAYER_KEY, playerId); // in our room the seat decides, not a choice to remember
    onPick();
    start();
  }),
);
// Left and right move between the two; Enter and Space press the button with the focus as buttons do, and
// start as the last character when the focus has wandered off (a click beside the card)
function introKeys(e) {
  if (started || !document.body.classList.contains('boot-done') || e.altKey || e.ctrlKey || e.metaKey) return;
  const shown = pickBtns.filter((b) => !b.hidden);
  const at = shown.indexOf(document.activeElement);
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    (at < 0 ? document.getElementById('start') : shown[(at + (e.key === 'ArrowRight' ? 1 : shown.length - 1)) % shown.length]).focus();
  } else if ((e.key === 'Enter' || e.key === ' ') && !introEl.contains(document.activeElement)) {
    e.preventDefault();
    start();
  }
}
// The keyboard starts on the character played last (a phone has no keyboard, and would only show the ring).
// The button cannot take the focus until the choice is showing, which with reduced motion is a moment after
// boot-done, so try a few times; never take the focus from something the player has gone to.
function focusPick(tries = 6) {
  const b = document.getElementById('start');
  if (started || (document.activeElement && document.activeElement !== document.body)) return;
  b.focus({ preventScroll: true });
  if (document.activeElement !== b && tries > 0) setTimeout(focusPick, 80, tries - 1);
}
// Called when the island is ready, just before the loading parts leave
function showChoice() {
  const seat = boot.label && savedRoom()?.seat;
  if (seat && looks[seat]) {
    playerId = seat;
    onPick();
  }
  renderPick(boot.label || null);
  window.addEventListener('keydown', introKeys);
}
ui.updateJourney(stations, stamps, null);

// ------------------------------------------------------------------ per-frame movement
// Reused every frame, so the walk, the car and the partner make no garbage
const carV = new THREE.Vector3();
const CAR_RES = { skip: (c) => c.isCar, feet: 0 };
const HOLD_RES = { feet: 0 };
const holdBefore = new THREE.Vector3();
const holdWant = new THREE.Vector3();
const sideV = new THREE.Vector3();
const leftInto = (out, yaw, d) => out.set(Math.cos(yaw) * d, 0, -Math.sin(yaw) * d);
function updatePlayer(dt, ax) {
  const p = P();
  let dirX = camRight.x * ax.x + camFwd.x * ax.y;
  let dirZ = camRight.z * ax.x + camFwd.z * ax.y;
  let intent = Math.hypot(ax.x, ax.y);
  if (intent > 0.05) {
    waypoints = [];
    pendingEnter = null;
  } else if (waypoints.length) {
    const w = waypoints[0];
    const dx = w.x - p.pos.x;
    const dz = w.z - p.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < (waypoints.length > 1 ? 1.2 : 0.3)) {
      waypoints.shift();
      if (!waypoints.length) {
        fx.hideMarker();
        if (pendingEnter) {
          const id = pendingEnter;
          pendingEnter = null;
          spaces.enter(id);
        }
      }
    } else {
      dirX = dx / d;
      dirZ = dz / d;
      intent = waypoints.length > 1 ? 1 : Math.min(1, d / 1.2 + 0.3);
    }
  }
  // How much of the run: Shift, or the stick's outer ring (it eases from a walk into a run). Long routes are run.
  const runK = Math.max(ax.run || 0, waypoints.length > 6 ? 1 : 0);

  if (game.activities.active) {
    game.activities.update(dt, elapsed, waypoints.length ? 0 : intent);
    return;
  }

  if (mount?.type === 'car' && mount.ride) {
    p.pos.copy(car.root.position);
    p.speed = Math.abs(car.speed);
    sound.engineSpeed(car.speed);
    sound.roll(Math.abs(car.speed) / 24);
    return;
  }
  if (mount?.type === 'car') {
    const want = intent > 0.05 ? Math.atan2(dirX, dirZ) : null;
    const brake = handbrake();
    if (brake) brakeHeld += dt;
    else {
      if ((brakeHeld > 0 || brakePressed) && brakeHeld < HONK_TAP) {
        car.honk();
        sound.honk();
      }
      brakeHeld = 0;
    }
    brakePressed = false;
    car.steerToward(dt, want, intent, runK > 0.5, brake && brakeHeld > DRIFT_AFTER);
    const cp = car.root.position;
    const before = car.speed;
    // (it travels the way it is sliding, which in a drift is not the way its nose points)
    const course = car.yaw - car.slip;
    const v = carV.set(Math.sin(course) * car.speed, 0, Math.cos(course) * car.speed);
    // Small steps (at most 0.3 m each), so a fast car on a slow phone cannot jump through a thin fence
    const steps = Math.max(1, Math.ceil((Math.abs(car.speed) * dt) / 0.3));
    for (let i = 0; i < steps; i++) {
      cp.x += (v.x * dt) / steps;
      cp.z += (v.z * dt) / steps;
      physics.resolve(cp, car.radius, v, CAR_RES);
    }
    const fwd = v.x * Math.sin(course) + v.z * Math.cos(course);
    if (Math.abs(fwd) < Math.abs(before) - 3) {
      car.speed = fwd * 0.7;
      car.slip *= 0.3; // a bump ends the slide
      sound.kick();
    } else car.speed = fwd;
    placeCarCollider(cp.x, cp.z);
    car.update(dt, elapsed);
    sound.engineSpeed(car.speed);
    sound.roll(Math.abs(car.speed) / 24); // the tyres on the road
    p.pos.copy(cp);
    p.speed = Math.abs(car.speed);
    return;
  }

  if (mount?.type === 'pony') {
    const w = mount.walker;
    const pr = mount.ctl.pony.root;
    // A pony has weight: it gathers speed over half a second and takes a metre to pull up
    stepWalker(w, physics, dirX, dirZ, p.hopping ? 0 : intent, 8 + 3 * runK, 5, dt, 0.75, 9, 14); // it stands while the rider gets on
    p.speed = w.speed;
    if (w.speed > 0.3) faceTo(p, dt, Math.atan2(w.vel.x, w.vel.z), 6);
    else p.turn = 0;
    pr.rotation.y = p.yaw;
    pr.rotation.z = damp(pr.rotation.z, clamp(-p.turn * w.speed * 0.012, -0.16, 0.16), 6, dt); // leans into its turns
    if (stepVertical(w, physics, dt, null, 0.75) === 'land') {
      sound.land();
      fx.puff(pr.position);
    }
    pr.position.y = w.y;
    // the horse bends its neck into the turn and folds its legs in the air
    mount.o.turn = clamp(p.turn / 4, -1, 1);
    mount.o.air = w.y - w.ground > 0.03;
    mount.o.vy = w.vy;
    mount.ctl.legs(dt, w.speed, mount.o);
    // Hooves, in step with the legs (the horse counts its hoof falls)
    const hb = mount.ctl.pony.beat;
    const hs = hb === undefined ? Math.sin(mount.ctl.phase) > 0 : (hb & 1) === 1;
    if ((hb === undefined ? hs !== mount.hoof : hb !== mount.hoofN) && w.speed > 0.6 && w.y - w.ground < 0.02) sound.hoof(hs);
    mount.hoof = hs;
    mount.hoofN = hb;
    p.pos.set(pr.position.x, 0, pr.position.z);
    if (w.speed > 6 && Math.random() < dt * 6) fx.puff(pr.position);
    return;
  }

  // Hand in hand with the other player, who leads: walk at their side
  if (online?.following() && online.follow(dt, waypoints.length ? 0 : intent)) {
    waypoints = [];
    return;
  }
  if (p.hopping) return; // a hop out of a seat is still landing
  p.surface = spaces.zoneAt(p.pos.x, p.pos.z);
  const top = scooting ? 12 + 6 * runK : 4.6 + 2.6 * runK;
  // Feet answer at once and stop dead; a scooter takes a few kicks to get going and rolls on when let go
  stepWalker(p, physics, dirX, dirZ, intent, top, scooting ? 6.5 : 12, dt, RADIUS, scooting ? 9 : 13, scooting ? 22 : Infinity);
  if (scooting) {
    p.kid.kickWant = intent > 0.15 && p.speed < top * 0.86 ? 1 : 0; // kick while speeding up
    sound.roll(airOf(p) < 0.05 ? p.speed / 18 : 0);
  }
  const water = spaces.waterAt(p.pos.x, p.pos.z);
  const wasSwim = p.mode === 'swim';
  if (stepVertical(p, physics, dt, water) === 'land') {
    p.kid.squash = 0.72;
    sound.land();
    if (p.mode === 'swim') splash.wet(p.pos.x, water ? water.y : p.y, p.pos.z, 1.2); // jumped in: a splash on the surface
    else fx.puff(p.pos);
  } else if (!wasSwim && p.mode === 'swim') splash.wet(p.pos.x, water ? water.y : p.y, p.pos.z); // waded in
  if (scooting && p.mode === 'swim') stopScooting(); // into the water: the scooters wait on the side
  if (p.jumpBuf > 0) {
    p.jumpBuf -= dt;
    if (airOf(p) < 0.02 && p.vy === 0) jump();
  }
  p.idle = p.speed > 0.25 ? 0 : p.idle + dt;
  // On foot the body turns to where the stick points straight away (the feet catch up within a step); on
  // wheels and on ice it follows the way it is sliding. Capped, so a turn right round is an arc and not a snap.
  if (intent > 0.05 && !scooting && p.surface !== 'ice') faceTo(p, dt, Math.atan2(dirX, dirZ), 12, 14);
  else if (p.speed > 0.25) faceTo(p, dt, Math.atan2(p.vel.x, p.vel.z), 12, 14);
  else if (p.idle > 1.2) faceTo(p, dt, spaces.inside ? 0.2 : 0.3, 3);
  else p.turn = 0;
}

const tmpV = new THREE.Vector3();
function updateCompanion(dt) {
  const p = P();
  const c = C();
  if (game.activities.active || mount?.type === 'car' || c.seated || c.hopping || (game.partnerBusy && !online?.leading())) return;
  const leader = mount?.type === 'pony' ? mount.ctl.pony.root.position : p.pos;
  c.surface = spaces.zoneAt(c.pos.x, c.pos.z);
  if (holding && !mount && p.mode !== 'swim' && c.mode !== 'swim') {
    // Hand in hand: the partner keeps to one side of the player and swings around them on an arc
    // when the player turns, so they never pass through each other. If a wall, a door frame or a
    // bench gets in the way the hands let go for a moment and grab again once there is room.
    const ox = c.pos.x - p.pos.x;
    const oz = c.pos.z - p.pos.z;
    const r0 = Math.hypot(ox, oz);
    if (!holdSign) {
      const l = leftOf(p.yaw, 1);
      holdSign = ox * l.x + oz * l.z >= 0 ? 1 : -1;
    }
    const side = leftInto(sideV, p.yaw, holdSign);
    if (holdGrip && r0 < 1.6) {
      const before = holdBefore.copy(c.pos);
      const ang = dampAngle(Math.atan2(ox, oz), Math.atan2(side.x, side.z), 14, dt);
      const r = damp(r0, HOLD_GAP, 14, dt);
      c.pos.set(p.pos.x + Math.sin(ang) * r, 0, p.pos.z + Math.cos(ang) * r);
      const want = holdWant.copy(c.pos);
      HOLD_RES.feet = c.y;
      physics.resolve(c.pos, RADIUS, c.vel, HOLD_RES);
      holdBlocked = c.pos.distanceTo(want) > 0.18 ? holdBlocked + dt : 0;
      c.vel.subVectors(c.pos, before).divideScalar(Math.max(dt, 1e-3));
      c.vel.y = 0;
      c.speed = Math.min(p.speed + 0.01, Math.hypot(c.vel.x, c.vel.z));
      faceTo(c, dt, p.yaw, 14);
      const linked = Math.abs(r - HOLD_GAP) < 0.2;
      p.kid.holdSide = linked ? holdSign : 0;
      c.kid.holdSide = linked ? -holdSign : 0;
      if (holdBlocked > 0.25 || r0 > 1.5) holdGrip = false;
    } else {
      // Walk back to the player's side, then take their hand again
      p.kid.holdSide = 0;
      c.kid.holdSide = 0;
      const target = tmpV.copy(p.pos).addScaledVector(side, HOLD_GAP);
      const dx = target.x - c.pos.x;
      const dz = target.z - c.pos.z;
      const d = Math.hypot(dx, dz);
      stepWalker(c, physics, dx, dz, clamp(d * 2, 0, 1), d > 3 ? 7.2 : 5.4, 14, dt);
      if (c.speed > 0.25) faceTo(c, dt, Math.atan2(c.vel.x, c.vel.z));
      else faceTo(c, dt, p.yaw, 8);
      c.stuckT = d > 3 && c.speed < 0.6 ? (c.stuckT || 0) + dt : 0;
      if (d > 30 || c.stuckT > 2.2) {
        c.stuckT = 0;
        fx.poof(c.pos);
        c.pos.set(target.x, 0, target.z);
        physics.resolve(c.pos, RADIUS, c.vel, { feet: p.y });
        c.y = p.y;
        fx.poof(c.pos);
      }
      if (d < 0.35 && Math.abs(c.y - p.y) < 0.2) {
        holdGrip = true;
        holdBlocked = 0;
      }
    }
    // Hop up onto a step or a bench together
    if (p.y > c.y + 0.25 && airOf(c) < 0.02 && airOf(p) < 0.02) {
      tryJump(c);
      holdGrip = false;
    }
  } else {
    p.kid.holdSide = 0;
    c.kid.holdSide = 0;
    // A step behind and a step to one side of where the player is going (src/feel/follow.js)
    const lv = mount?.type === 'pony' ? mount.walker.vel : p.vel;
    const cap = scooting ? 19.5 : mount ? 9 : 7.8;
    const d = follow.step(c, leader, lv.x, lv.z, mount ? 0 : p.ground, p.yaw, physics, dt, mount || scooting ? 2.0 : 0.9, scooting ? 1.1 : 0.8, cap, scooting ? 8 : 10, scooting ? 9 : 13);
    // Caught behind a fence or a wall for a while: hop over to the player with a poof
    c.stuckT = d > 4.5 && c.speed < 0.8 ? (c.stuckT || 0) + dt : 0;
    if (d > 30 || c.stuckT > 2.2) {
      c.stuckT = 0;
      fx.poof(c.pos);
      const target = tmpV.set(follow.tx, 0, follow.tz);
      // On a pier the spot beside the player may be over the sea: land right behind them instead
      if (spaces.onWalkway(p.pos.x, p.pos.z) && !spaces.onWalkway(target.x, target.z)) target.set(p.pos.x - Math.sin(p.yaw) * 0.7, 0, p.pos.z - Math.cos(p.yaw) * 0.7);
      c.pos.set(target.x, 0, target.z);
      c.y = p.y;
      c.vel.set(0, 0, 0);
      fx.poof(c.pos);
    }
    if (scooting) c.kid.kickWant = d > 1.2 && c.speed < cap * 0.8 ? 1 : 0;
    c.idle = c.speed > 0.25 ? 0 : c.idle + dt;
    if (c.speed > 0.25) faceTo(c, dt, Math.atan2(c.vel.x, c.vel.z), 12, 14);
    else if (c.idle > 1.4) {
      const toP = Math.atan2(p.pos.x - c.pos.x, p.pos.z - c.pos.z);
      faceTo(c, dt, c.idle > 4 ? 0.3 : toP, 3);
    } else c.turn = 0;
  }
  // Follow the player up onto ledges they jumped to
  if (p.y > c.y + 0.3 && c.speed < 0.5 && airOf(c) < 0.02 && c.pos.distanceTo(p.pos) < 2.4 && Math.random() < dt * 2) tryJump(c);
  const cWater = spaces.waterAt(c.pos.x, c.pos.z);
  const cSwam = c.mode === 'swim';
  if (stepVertical(c, physics, dt, cWater) === 'land') {
    c.kid.squash = 0.78;
    if (c.mode === 'swim') splash.wet(c.pos.x, cWater ? cWater.y : c.y, c.pos.z, 1.2);
    else fx.puff(c.pos);
  } else if (!cSwam && c.mode === 'swim') splash.wet(c.pos.x, cWater ? cWater.y : c.y, c.pos.z); // the partner goes in with a splash too
}

// People are solid: Roji and Homama step around the people of the place they are in instead of walking
// through them. Small enough that chats, high fives and selfies (0.56 m or more apart) still fit.
const inScene = (o) => {
  for (; o; o = o.parent) {
    if (!o.visible) return false;
    if (o === scene) return true;
  }
  return false;
};
function pushOffPeople(a) {
  if (a.seated || (a.kid.pose !== 'stand' && a.kid.pose !== 'scoot')) return;
  for (const n of spaces.npcs) {
    const e = n.kid.root.matrixWorld.elements;
    const dx = a.pos.x - e[12];
    const dz = a.pos.z - e[14];
    if (Math.abs(dx) > 0.9 || Math.abs(dz) > 0.9) continue;
    const s = Math.hypot(e[0], e[1], e[2]) || 1;
    const r = 0.24 + 0.22 * s;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r || Math.abs(e[13] - a.y) > 1 || n.kid.pose === 'sleep' || !inScene(n.kid.root)) continue;
    const d = Math.sqrt(d2) || 1e-3;
    const nx = d2 > 1e-6 ? dx / d : 1;
    const nz = d2 > 1e-6 ? dz / d : 0;
    a.pos.x = e[12] + nx * r;
    a.pos.z = e[14] + nz * r;
    const into = a.vel.x * nx + a.vel.z * nz;
    if (into < 0) {
      a.vel.x -= nx * into;
      a.vel.z -= nz * into;
    }
  }
}

function footsteps(a) {
  const k = a.kid;
  if (k.pose !== 'stand') return;
  const s = Math.sign(Math.sin(k.walkPhase));
  if (s !== a.stepSign && a.speed > 0.6 && airOf(a) < 0.02) {
    if (a === P()) sound.step(s > 0, groundKind(world, spaces, a)); // the step sounds like what it lands on
    if (a.speed > 3) fx.puff(a.pos);
  }
  a.stepSign = s;
}

// ------------------------------------------------------------------ loop
const timer = new THREE.Timer();
timer.connect(document);
// Reused every frame: the stick's reading, the two kids, and who can push a beach ball
const AXIS = { x: 0, y: 0, run: 0 };
const AXIS_REST = { x: 0, y: 0, run: 0 };
const ACTORS = [actors.roji, actors.homama];
const pushCar = { p: car.root.position, v: new THREE.Vector3(), r: 1.1, air: 0 };
const pushers = [{ p: null, v: null, r: RADIUS, air: 0 }, { p: null, v: null, r: RADIUS, air: 0 }];
let promptWas = null;
let promptTickAt = -9;
let frameCount = 0;
let fpsFrames = 0;
let fpsTime = performance.now();
let night = 0;
const insideColor = new THREE.Color();
// Test hooks for headless checks
window.__roji = {
  renderer,
  quality,
  weather,
  weatherFx,
  releaseCanvases: () => releaseCanvases(scene),
  scoot: () => toggleScooting(),
  scooting: () => scooting,
  minimap,
  ui,
  scene,
  world,
  car,
  driftFx,
  camera,
  stations,
  actors,
  spaces,
  arena,
  game,
  get pos() {
    return P().pos;
  },
  info: () => renderer.info.render,
  fps: 0,
  travelTo,
  start,
  action,
  stamps,
  emote,
  toggleHands,
  enterCar,
  mountPony,
  enterPlace,
  enter: (id) => spaces.enter(id),
  exit: () => spaces.exit(),
  startDance,
  openWardrobe,
  playGame,
  swapPlayer,
  jump,
  setZoom: (z) => (zoom = z),
  hotspots: () => (spaces.inside ? spaces.hotspots() : [...townHotspots, ...spaces.hotspots()]).map((h) => ({ label: h.label, x: +h.pos.x.toFixed(1), z: +h.pos.z.toFixed(1) })),
  online: () => online,
  openOnline,
  state: () => ({ playerId, holding, mount: mount?.type, ride: !!mount?.ride, activity: game.activities.active, inside: spaces.inside?.id || null, speed: P().speed, yaw: P().yaw, y: P().y, mode: P().mode }),
  teleport: (id) => {
    const p = byId[id]?.pad;
    if (!p) return false;
    return window.__roji.goto(p.x, p.z);
  },
  goto: (x, z) => {
    P().pos.set(x, 0, z);
    C().pos.set(x + 1, 0, z + 0.6);
    // Stand them on what is under them (a terrace, a step), not inside it
    for (const a of [P(), C()]) {
      a.y = physics.support(a.pos.x, a.pos.z, RADIUS, 20, 0);
      a.vy = 0;
    }
    camLook.set(x, 0.9 + P().y, z);
    return true;
  },
  // Run the movement for n frames without drawing: ax is { x, y } or (i) => { x, y }. Returns a trace.
  sim(n = 60, ax = { x: 0, y: 0 }, dt = 1 / 60, every = 10) {
    const trace = [];
    for (let i = 0; i < n; i++) {
      elapsed += dt;
      updatePlayer(dt, typeof ax === 'function' ? ax(i) : ax);
      updateCompanion(dt);
      if (!game.activities.active && !mount) {
        pushOffPeople(P());
        pushOffPeople(C());
      }
      for (const a of Object.values(actors)) syncKid(a, dt, elapsed);
      spaces.update(dt, elapsed, P().pos);
      game.life.emit('tick', dt, elapsed);
      if (i % every === 0 || i === n - 1) trace.push({ p: [+P().pos.x.toFixed(2), +P().pos.z.toFixed(2), +P().y.toFixed(2)], c: [+C().pos.x.toFixed(2), +C().pos.z.toFixed(2), +C().y.toFixed(2)], grip: holdGrip, gap: +P().pos.distanceTo(C().pos).toFixed(2) });
    }
    return trace;
  },
  // One town frame without drawing (movement, partner, people, feet, effects, camera), so scripted runs can
  // measure how the town plays at a fixed frame time. ax: { x, y } as Input.axis() gives it.
  input,
  sound,
  feelStep(dt, ax) {
    elapsed += dt;
    tweens.update(dt);
    camera.getWorldDirection(camFwd);
    camFwd.y = 0;
    camFwd.normalize();
    camRight.crossVectors(camFwd, UP);
    updatePlayer(dt, ax);
    updateCompanion(dt);
    if (!game.activities.active && !mount) {
      pushOffPeople(P());
      pushOffPeople(C());
    }
    for (const a of ACTORS) {
      syncKid(a, dt, elapsed);
      footsteps(a);
      if (scooting) scooters[a.id].spin(dt, a.speed);
    }
    if (!mount) car.update(dt, elapsed);
    fx.update(dt, elapsed);
    splash.update(dt);
    updateCamera(dt, elapsed);
    xray.update(dt, started && !spaces.inside && mount?.type !== 'car' && !game.activities.active && !wardrobeTarget && introBlend > 0.98, P(), actors);
    camera.updateMatrixWorld();
  },
  xray,
  // Stand next to the hotspot whose label contains `text` and press it
  act(text) {
    const list = spaces.inside ? spaces.hotspots() : [...townHotspots, ...spaces.hotspots()];
    const h = list.find((q) => q.when() && q.label && q.label.toLowerCase().includes(text.toLowerCase()));
    if (!h) return false;
    const hp = h.pos;
    P().pos.set(hp.x, 0, hp.z + 0.3);
    online?.pressed(h);
    h.act();
    return h.label;
  },
};

// The loop: the frame, and how long its script took (for the governor and the ?perf readout)
function loop(time) {
  // (a fast screen this device cannot fill is given every second refresh, evenly: src/engine/quality.js)
  if (started && quality.skip(time > 0 ? time : performance.now())) return;
  const t0 = performance.now();
  frame(time);
  if (started) quality.spent(performance.now() - t0);
}
function frame(time) {
  // (the browser's own frame time where it gives one: it is the screen's clock, steadier than asking now)
  if (started) quality.frame(time > 0 ? time : performance.now(), arena.active ? arena.drawn : gameOpen ? null : scene);
  timer.update();
  const dt = Math.min(timer.getDelta(), 1 / 20);
  physics.tick(timer.getDelta());
  const t = timer.getElapsed();
  elapsed = t;
  tweens.update(dt);
  if (arena.active) {
    renderer.toneMappingExposure = 1;
    setSkyTint(null);
    sound.rain(0);
    sound.roll(0);
    sound.skid(0);
    arena.frame(dt, t);
    online?.background();
    return;
  }
  if (gameOpen) {
    sound.rain(0);
    sound.roll(0);
    return void online?.background(); // a 2D minigame owns the screen
  }

  shadowKept = keepShadowNow();
  camera.getWorldDirection(camFwd);
  camFwd.y = 0;
  camFwd.normalize();
  camRight.crossVectors(camFwd, UP);
  const ax = started && !ui.panelOpen ? input.move(AXIS) : AXIS_REST;
  updatePlayer(dt, ax);
  updateCompanion(dt);
  online?.frame(dt, t);
  if (!game.activities.active && !mount) {
    pushOffPeople(P());
    pushOffPeople(C());
  }
  if (scooting && (spaces.inside || mount || arena.active || gameOpen || game.activities.active)) stopScooting(true);
  for (const a of ACTORS) {
    syncKid(a, dt, t);
    footsteps(a);
    if (scooting && (a === P() || !remoteLive())) scooters[a.id].spin(dt, a.speed);
  }

  // Beach balls
  if (!spaces.inside) {
    pushers.length = 2;
    for (let i = 0; i < 2; i++) {
      const a = i ? C() : P();
      pushers[i].p = a.pos;
      pushers[i].v = a.vel;
      pushers[i].air = airOf(a);
    }
    if (mount?.type === 'car') {
      pushCar.v.set(Math.sin(car.yaw) * car.speed, 0, Math.cos(car.yaw) * car.speed);
      pushers.push(pushCar);
    }
    for (const b of balls) {
      for (const k of pushers) {
        if (mount?.type === 'car' && k.r === RADIUS) continue;
        const dx = b.m.position.x - k.p.x;
        const dz = b.m.position.z - k.p.z;
        const d = Math.hypot(dx, dz);
        const min = b.r + k.r;
        if (d < min && k.air < 0.5) {
          const nx = dx / (d || 1);
          const nz = dz / (d || 1);
          b.m.position.x += nx * (min - d);
          b.m.position.z += nz * (min - d);
          const push = Math.max(0, k.v.x * nx + k.v.z * nz);
          b.v.x += nx * (push * 1.3 + 0.8);
          b.v.z += nz * (push * 1.3 + 0.8);
          if (push > 1.5) sound.kick();
        }
      }
      b.v.multiplyScalar(Math.exp(-1.1 * dt));
      b.m.position.x += b.v.x * dt;
      b.m.position.z += b.v.z * dt;
      physics.resolve(b.m.position, b.r, b.v, { bounce: 0.6 });
      b.m.position.y = b.r;
      const bs = Math.hypot(b.v.x, b.v.z);
      if (bs > 0.01) b.m.rotateOnWorldAxis(rollAxis.set(b.v.z / bs, 0, -b.v.x / bs), (bs * dt) / b.r);
    }
  }
  if (!mount) car.update(dt, t);

  // Stations, cards and prompts
  let onPad = null;
  if (!spaces.inside) {
    for (const st of stations) {
      st.update(dt, t, P().pos);
      if (st.onPad && started && !mount && !game.activities.active) onPad = st;
    }
  }
  if (onPad !== currentStation) {
    currentStation = onPad;
    if (onPad) {
      showStationCard(onPad);
      if (onPad.unlocked) {
        sound.arrive();
        if (waypoints.length <= 1) P().kid.wave();
      } else sound.locked();
    } else ui.hideCard();
    ui.updateJourney(stations, stamps, onPad?.stop.id);
  } else if (onPad && frameCount % 30 === 0) showStationCard(onPad);
  if (frameCount % 20 === 0) ui.updateJourney(stations, stamps, onPad?.stop.id);

  currentHot = started && !game.activities.active && !mount ? currentHotspot() : null;
  let label = null;
  let icon = 'arrow';
  if (game.activities.active) label = game.activities.label;
  else if (mount) [label, icon] = [mount.type === 'car' ? 'Get out' : 'Get off', mount.type === 'car' ? 'car' : 'horse'];
  else if (currentHot) [label, icon] = [currentHot.label, currentHot.icon];
  ui.setPrompt(started && !gameOpen ? label : null, icon);
  // A soft tick when a prompt comes up or turns into another one (once: never while it just shows)
  const prompted = started && !gameOpen && label ? label : null;
  if (prompted && prompted !== promptWas && t - promptTickAt > 0.8) {
    sound.ui('tick');
    promptTickAt = t;
  }
  promptWas = prompted;
  let aLabel = label;
  if (!aLabel && currentStation) {
    const s = currentStation.stop;
    const rec = s.kind === 'place' ? spaces.interiors[s.id] : null;
    aLabel = s.kind === 'start' ? 'Go inside' : s.kind === 'place' ? (rec ? (rec.locked() ? rec.lockedLabel : 'Go inside') : 'Play') : !currentStation.unlocked ? 'Locked' : stamps.has(s.id) ? 'Next' : 'Stamp';
  }
  ui.setActionLabel(aLabel);

  // Time of day outside, cosy light inside; activities (sleep, movie night) can dim either
  const day = daylight.update(t);
  night = damp(night, nightTarget, 2, dt);
  let bg;
  if (spaces.inside) {
    const dim = Math.max(night, day.dark * 0.22);
    hemi.color.set('#fff6ea');
    hemi.groundColor.set('#7fae74');
    hemi.intensity = 1.35 - dim * 1.0;
    sun.color.set('#fff0d8');
    sun.intensity = 2.5 - dim * 2.1;
    SUN_OFFSET.copy(DEFAULT_OFFSET);
    bg = insideColor.set(spaces.inside.inst.background || '#f7dcc8').lerp(INSIDE_NIGHT, Math.max(night, day.dark * 0.55));
  } else {
    hemi.color.copy(day.sky);
    hemi.groundColor.copy(day.ground);
    hemi.intensity = day.hemiI * (1 - night * 0.6);
    sun.color.copy(day.sun);
    sun.intensity = day.sunI * (1 - night * 0.8);
    if (frameCount === 0) SUN_OFFSET.copy(day.lightOffset);
    else SUN_OFFSET.lerp(day.lightOffset, 1 - Math.exp(-2.5 * dt));
    bg = insideColor.copy(day.fog).lerp(INSIDE_NIGHT, night * 0.8);
    const glow = Math.max(day.glow, night * 0.6);
    world.setGlow(glow, day.water, day.cloud, day.cloudI);
    for (const [m, base] of glowMats) m.emissiveIntensity = base * (1 + glow * 1.8);
  }
  const W = weather.update(dt);
  renderer.toneMappingExposure = spaces.inside ? 1 - day.dark * 0.06 : day.exp;
  setSkyTint(spaces.inside ? null : weatherFx.tint(day, W));
  scene.environmentIntensity = 0.3 * (1 - day.dark * (spaces.inside ? 0.3 : 0.75));
  // The weather in Amman: greyer light under cloud, the fog closing in, lightning
  if (!spaces.inside) weatherFx.light({ W, sun, hemi, bg, fog: scene.fog, renderer, base: FOG, cloudMat: world.cloudMat });
  else {
    scene.fog.near = FOG.near;
    scene.fog.far = FOG.far;
    sun.shadow.intensity = 1;
  }
  if (frameCount === 0) scene.background.copy(bg);
  else scene.background.lerp(bg, 1 - Math.exp(-6 * dt));
  scene.fog.color.copy(scene.background);
  if (frameCount % 30 === 0) {
    updateClock();
    updateWeather();
  }
  if (frameCount % 300 === 150) {
    // Walking the whole scene (5,000 objects) is a long frame every five seconds: only when a texture or a
    // mesh has been made or let go since the last walk, or the two changed rooms (and every minute, for a
    // board redrawn onto a texture it already had)
    const mem = renderer.info.memory;
    const key = mem.textures * 100003 + mem.geometries * 13 + scene.children.length + (spaces.inside ? spaces.inside.inst.group.id * 7 : 0);
    if (key !== tidyKey || frameCount - tidyAt >= 3600) {
      tidyKey = key;
      tidyAt = frameCount;
      releaseCanvases(scene); // new rooms and redrawn boards let go of their canvases too
      if ((SLIM || LITE) && spaces.inside) releaseGeometry(spaces.inside.inst.group, { all: true }); // and a room built on the way in, its arrays
      if (LITE) thinShadows(scene);
    }
  }

  world.update(dt, t, { W, inside: !!spaces.inside, a: P().pos, b: C().pos });
  placeView.far = scene.fog ? scene.fog.far : 120;
  spaces.thin = quality.light;
  spaces.update(dt, t, P().pos, placeView);
  // One town object every other frame goes to the GPU from the start screen on, so none of them stalls a frame later
  // when it first comes into view
  // (everything was uploaded before Ready; this pass adds the shadow shaders, in a few big slices, then stops
  // until something new is added to the town)
  if (!spaces.inside && frameCount > 3 && frameCount % 2 === 0 && warmedAt !== scene.children.length) {
    if (warmPlace(scene, camera, { max: 200 })) releaseCanvases(scene);
    else warmedAt = scene.children.length;
  } else if (!started && !homeWarm && frameCount % 2 === 0) warmHome();
  if (!arena.active) game.life.emit('tick', dt, t);
  fx.update(dt, t);
  splash.update(dt);
  sound.skid(started && !spaces.inside ? driftFx.update(dt, day.dark, camera) : 0);
  updateCamera(dt, t);
  xray.update(dt, started && !spaces.inside && mount?.type !== 'car' && !game.activities.active && !wardrobeTarget && introBlend > 0.98, P(), actors);
  weatherFx.update(dt, t, W, camLook, !spaces.inside);
  cullPlaces();
  online?.late();
  if (started && !spaces.inside) minimap.frame(mount?.type === 'car' ? car.root.position : P().pos, mount?.type === 'car' ? car.yaw : P().yaw, stamps, t, C().pos, car.root.position);
  renderer.shadowMap.autoUpdate = !shadowKept;
  renderer.render(scene, camera);
  renderer.shadowMap.autoUpdate = true; // a minigame's own picture always draws its shadows

  frameCount++;
  fpsFrames++;
  const now = performance.now();
  if (now - fpsTime > 1000) {
    window.__roji.fps = (fpsFrames * 1000) / (now - fpsTime);
    fpsFrames = 0;
    fpsTime = now;
  }
}
// Before the first frame: every material in the town (all places, the kids, the stops) gets its shader ready
await bootStep(0.97, 'Mixing the paints');
releaseCanvases(scene);
// The town's merged buildings keep their vertex data only on the GPU (the ski hill is raycast by a love
// secret, so it keeps its own)
if (SLIM || LITE) {
  for (const s of spaces.places) if (s.id !== 'ski') releaseGeometry(s.inst.group, { all: true });
  releaseGeometry(world.statics);
}
// Where the browser compiles shaders in the background, start them all now. Elsewhere the warm-up below
// compiles them one at a time: queued all at once, the first one used waits for every one of them.
if (PARALLEL && !params.has('noprecompile')) await precompile(scene);
if (DEV) boot.log?.push(['programs after precompile', renderer.info.programs.length]);
// Then draw the town a few objects at a time (into one pixel), which compiles the shaders still missing and
// sends the meshes and textures to the graphics chip, in slices of about 100 ms with the bar moving in between.
// Done in one go by the first frame, this froze the page for seconds after Ready. Shadows are left to the
// warm-up in frame() on the start screen (only the first draw here makes the shadow map).
{
  const total = Math.max(1, warmTotal(scene));
  let n = warmDone(scene); // the places are already there (warmAhead)
  let more = true;
  scene.updateMatrixWorld(true);
  scene.matrixWorldAutoUpdate = false; // nothing moves until the first frame
  while (more) {
    const t0 = performance.now();
    while (more && performance.now() - t0 < 100) {
      more = warmPlace(scene, camera, { shadows: false, max: 4 });
      n += 4;
    }
    await bootStep(Math.min(1, n / total), more ? 'Getting everything ready' : 'Opening the island', true); // the last one stays up while the first picture is drawn
  }
  scene.matrixWorldAutoUpdate = true;
  releaseCanvases(scene);
}
if (LITE) thinShadows(scene);
renderer.setAnimationLoop(loop);
// Every few seconds: where the game is and what memory figures this browser gives, kept for the next visit's
// ?perf readout (index.html). An iPhone gives no memory figure of its own, so these are the game's counts.
if (boot.beat) {
  const where = () => {
    try {
      if (!started) return 'start screen';
      const g = arena.current?.id || arena.current?.def?.id;
      return (arena.active || gameOpen ? `game ${g || ''}` : spaces.inside ? `inside ${spaces.inside.id}` : 'town') + ` level ${quality.level}`;
    } catch {
      return 'playing';
    }
  };
  const figures = () => {
    const m = renderer.info.memory;
    const c = renderer.domElement;
    const heap = performance.memory ? ` heap ${Math.round(performance.memory.usedJSHeapSize / 1048576)} MB` : '';
    return `${c.width}x${c.height} geometries ${m.geometries} textures ${m.textures} shaders ${renderer.info.programs?.length || 0} ${memoryNote()}${heap}`;
  };
  boot.figures = figures;
  boot.where = where;
  setInterval(() => !document.hidden && boot.beat(where(), figures()), 5000);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  arena.resize();
  quality.rest(1500); // a turned phone or the address bar sliding away is not a slow device
});

// The window may have been resized while the island was loading
if (renderer.domElement.width !== Math.floor(window.innerWidth * renderer.getPixelRatio())) window.dispatchEvent(new Event('resize'));
document.body.classList.add('ready');
if (params.has('play') || go) introEl.classList.add('skip'); // no choice to show: the game starts at once
else showChoice();
boot.done();
if (!introEl.classList.contains('skip') && !ui.touch) focusPick();
if (params.has('play') || go) {
  if (go && !params.has('play')) afterReload();
  start();
  introBlend = 1;
  tweens.list.length = 0;
  setShadowBox(20);
}
