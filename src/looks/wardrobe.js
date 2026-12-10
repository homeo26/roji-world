import * as THREE from 'three';
import { PROP } from './proportions.js';
import { Kid } from '../kid.js';
import { avatar } from '../games/avatar.js';
import { svgIcon } from '../icons.js';
import {
  DEFAULT_LOOKS,
  DESIGNS,
  DESIGNS_BY,
  HAIRSTYLES,
  HAIRSTYLE_NAMES,
  TIED,
  PATTERNS,
  PATTERN_NAMES,
  FACE_OPTIONS,
  MOOD_MOUTH,
  ACCESSORIES,
  ACCESSORIES_BY,
  PALETTE,
  resolveLook,
  designOf,
  fit,
  randomLook,
} from '../looks.js';

// The wardrobe (opened from src/ui.js): tabs for each kid, a live 3D preview that turns (drag it to turn
// it yourself, or make the kid walk, dance or sit), and Clothes, Hair, Face and Accessories tabs with
// a colour row for each part. Randomise and Reset at the bottom. Its styles are in wardrobe.css.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ico = (d, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = {
  walk: 'M13 4.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z M9.5 21l2-6 2.5 2.5V22 M7 11l3-3.5 3.5 1.5 2 3 2.5 1 M11.5 15l1.5-6.5',
  dance: 'M9 18V5l11-2v13 M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0z M20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  sit: 'M6 21v-5h12v5 M6 16V9a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v7 M4 12h2 M18 12h2',
  reset: 'M3 12a9 9 0 1 0 3-6.7L3 8 M3 3v5h5',
  check: 'M5 12.5 9.5 17 19 7.5',
  hair: 'M5 18c-1-6 1-13 7-13s8 7 7 13 M8 9c2 2 6 2 8 0',
  face: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M8.5 14.5s1.5 2 3.5 2 3.5-2 3.5-2 M9 9.5h.01 M15 9.5h.01',
  bag: 'M6 8h12l1 12H5z M9 8V6a3 3 0 0 1 6 0v2',
};
const CATS = [
  ['clothes', 'Clothes', () => svgIcon('shirt', 18)],
  ['hair', 'Hair', () => ico(ICON.hair)],
  ['face', 'Face', () => ico(ICON.face)],
  ['acc', 'Accessories', () => ico(ICON.bag)],
];

function injectCss() {
  if (document.getElementById('wardrobe-css')) return;
  const l = document.createElement('link');
  l.id = 'wardrobe-css';
  l.rel = 'stylesheet';
  l.href = new URL('./wardrobe.css', import.meta.url).href;
  document.head.appendChild(l);
}

let W = null;

// state: { looks, editing, onChange(id, look | null), onClose } (see UI.openWardrobe)
export function renderWardrobe(el, state, close) {
  injectCss();
  if (!W || W.el !== el) W = window.__wardrobe = new Wardrobe(el); // __wardrobe: for headless checks
  W.show(state, close);
}

export function closeWardrobe() {
  W?.hide();
}

class Wardrobe {
  constructor(el) {
    this.el = el;
    this.cat = 'clothes';
    this.scrolls = {};
    el.classList.add('wd-on');
    el.innerHTML = `<div class="wd">
      <div class="wd-head"><h3>${svgIcon('shirt', 20)} Wardrobe</h3><button class="round small wd-close" data-w="close" aria-label="Close wardrobe">${svgIcon('close', 16)}</button></div>
      <div class="wd-left">
        <div class="wd-stage">
          <canvas aria-label="Your kid, turning. Drag to turn."></canvas>
          <div class="wd-moves">
            <button class="wd-move" data-w="move:walk" aria-label="Walk" title="Walk">${ico(ICON.walk)}</button>
            <button class="wd-move" data-w="move:dance" aria-label="Dance" title="Dance">${ico(ICON.dance)}</button>
            <button class="wd-move" data-w="move:sit" aria-label="Sit down" title="Sit">${ico(ICON.sit)}</button>
          </div>
          <span class="wd-hint">Drag to turn</span>
        </div>
        <div class="wd-kids" role="tablist" aria-label="Whose wardrobe"></div>
      </div>
      <div class="wd-cats" role="tablist" aria-label="Wardrobe sections">${CATS.map(([id, name, icon]) => `<button class="wd-cat" role="tab" data-w="cat:${id}">${icon()}<span>${name}</span></button>`).join('')}<button class="round small wd-close2" data-w="close" aria-label="Close wardrobe">${svgIcon('close', 16)}</button></div>
      <div class="wd-scroll" tabindex="-1"></div>
      <div class="wd-foot">
        <button class="btn ghost wd-btn" data-w="random">${svgIcon('dice', 18)}<span>Randomise</span></button>
        <button class="btn ghost wd-btn" data-w="reset">${ico(ICON.reset)}<span>Reset</span></button>
      </div>
    </div>`;
    this.scroll = el.querySelector('.wd-scroll');
    this.kidsEl = el.querySelector('.wd-kids');
    this.preview = new Preview(el.querySelector('.wd-stage'));
    el.addEventListener('click', (e) => this.click(e));
  }

  show(state, close) {
    this.state = state;
    this.close = close;
    this.preview.setLook(this.look);
    this.preview.start();
    this.render();
  }

  hide() {
    this.preview.stop();
  }

  get look() {
    return this.state.looks[this.state.editing];
  }

  render() {
    const { looks, editing } = this.state;
    this.kidsEl.innerHTML = ['roji', 'homama']
      .map((id) => `<button class="wd-kid ${id === editing ? 'on' : ''}" role="tab" aria-selected="${id === editing}" data-w="tab:${id}">${avatar(looks[id], 34)}<span>${esc(looks[id].name)}</span></button>`)
      .join('');
    for (const b of this.el.querySelectorAll('.wd-cat')) {
      const on = b.dataset.w === 'cat:' + this.cat;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', String(on));
    }
    this.el.querySelector('.wd-foot [data-w="reset"]').title = `Back to ${looks[editing].name}'s usual look`;
    this.preview.setFocus(this.cat);
    this.renderBody();
  }

  renderBody() {
    const L = this.look;
    const F = resolveLook(L);
    const g = L.gender === 'girl' ? 'girl' : 'boy';
    const chips = (key, items, names, cur, label = null) =>
      `<div class="wd-chips" role="group"${label ? ` aria-label="${esc(label)}"` : ''}>${items.map((v) => `<button class="wd-chip ${cur === v ? 'on' : ''}" aria-pressed="${cur === v}" data-w="${key}:${v}">${esc(names[v] ?? v)}</button>`).join('')}</div>`;
    const sw = (key, colors, cur, label) =>
      `<div class="wd-sws" role="group" aria-label="${esc(label)}">${colors.map((c) => `<button class="wd-sw ${String(cur).toLowerCase() === c ? 'on' : ''}" style="--sw:${c}" aria-pressed="${String(cur).toLowerCase() === c}" data-w="${key}:${c}" aria-label="${esc(label)} ${c}"></button>`).join('')}</div>`;
    const sec = (title, body) => `<section class="wd-sec"><h4>${esc(title)}</h4>${body}</section>`;
    let html = '';
    if (this.cat === 'clothes') {
      const design = designOf(L);
      const d = DESIGNS[design];
      html += sec('Outfit', chips('design', DESIGNS_BY[g], Object.fromEntries(DESIGNS_BY[g].map((k) => [k, DESIGNS[k].name])), design));
      if (d.bases.length > 1) html += sec('Length', chips('base', d.bases, { 'tee-shorts': 'Shorts', 'tee-pants': 'Trousers' }, L.outfit));
      for (const [part, name0] of Object.entries(d.parts)) {
        const name = part === 'bottom' && (L.outfit === 'tee-shorts' || L.outfit === 'tee-pants') && name0 !== 'Jeans' && name0 !== 'Track trousers' ? (L.outfit === 'tee-shorts' ? 'Shorts' : 'Trousers') : name0;
        const cur = part === 'trim' ? F.trim : L[part];
        const pal = part === 'trim' ? PALETTE.trim : part === 'accent' ? PALETTE.accent : PALETTE.clothes;
        html += sec(name, sw(part, pal, cur, name));
      }
      if (d.print) {
        html += sec('Pattern', chips('pattern', PATTERNS, PATTERN_NAMES, F.pattern));
        if (F.pattern !== 'none') html += sec('Print colour', sw('print', PALETTE.clothes, F.print, 'Print colour'));
      }
      html += sec('Shoes', sw('shoes', PALETTE.shoes, L.shoes, 'Shoes'));
    } else if (this.cat === 'hair') {
      html += sec('Hairstyle', chips('hairstyle', HAIRSTYLES[g], HAIRSTYLE_NAMES, L.hairstyle));
      if (L.hairstyle !== 'hijab') html += sec('Hair colour', sw('hair', PALETTE.hair, L.hair, 'Hair colour'));
      if (L.hairstyle === 'hijab') html += sec('Headscarf colour', sw('accent', PALETTE.accent, L.accent, 'Headscarf colour'));
      else if (TIED.has(L.hairstyle) || F.acc.bow) html += sec(F.acc.bow ? 'Bow and ties' : 'Hair ties', sw('accent', PALETTE.accent, L.accent, 'Bow and ties'));
      if (L.hairstyle === 'hijab') html += sec('Eyebrows', sw('hair', PALETTE.hair, L.hair, 'Eyebrow colour'));
    } else if (this.cat === 'face') {
      const O = FACE_OPTIONS;
      html += sec('Mood', chips('mood', Object.keys(O.mood), O.mood, F.mood));
      html += sec('Face shape', chips('face', Object.keys(O.face), O.face, F.face));
      html += sec('Skin', sw('skin', PALETTE.skin, L.skin, 'Skin'));
      html += sec('Eyes', chips('eyes', Object.keys(O.eyes), O.eyes, F.eyes));
      html += sec('Eye size', chips('eyeSize', Object.keys(O.eyeSize), O.eyeSize, F.eyeSize));
      html += sec('Eye colour', sw('eyeColor', PALETTE.eyes, F.eyeColor, 'Eye colour'));
      html += sec('Lashes', chips('lashes', ['on', 'off'], { on: 'On', off: 'Off' }, F.lashes ? 'on' : 'off'));
      html += sec('Eyebrows', chips('brows', Object.keys(O.brows), O.brows, F.brows));
      html += sec('Nose', chips('nose', Object.keys(O.nose), O.nose, F.nose));
      if (MOOD_MOUTH[F.mood]) html += sec('Mouth', `<p class="wd-note">The ${esc(O.mood[F.mood])} mood has its own mouth. Pick Smiling or Wink to choose one.</p>`);
      else html += sec('Mouth', chips('mouth', Object.keys(O.mouth), O.mouth, F.mouth));
      html += sec('Lips', sw('lips', PALETTE.lips, F.lips, 'Lips'));
      html += sec('Blush', chips('blush', Object.keys(O.blush), O.blush, F.blush));
      html += sec('Freckles', chips('freckles', Object.keys(O.freckles), O.freckles, F.freckles));
      html += sec('Glasses', chips('glasses', Object.keys(O.glasses), O.glasses, F.glasses));
      if (F.glasses !== 'none') html += sec('Frames', sw('glassesColor', PALETTE.frames, F.glassesColor, 'Frames'));
    } else {
      const list = ACCESSORIES_BY[g];
      html += sec(
        'Wear',
        `<div class="wd-chips">${list
          .map((id) => {
            const on = !!F.acc[id];
            return `<button class="wd-chip wd-tog ${on ? 'on' : ''}" aria-pressed="${on}" data-w="acc:${id}">${on ? ico(ICON.check, 16) : ''}${esc(ACCESSORIES[id].name)}</button>`;
          })
          .join('')}</div>`,
      );
      for (const id of list) {
        if (!F.acc[id]) continue;
        const a = ACCESSORIES[id];
        if (id === 'bow') html += sec('Bow colour', sw('accent', PALETTE.accent, L.accent, 'Bow colour'));
        else html += sec(`${a.name} colour`, sw('acccol-' + id, PALETTE[a.palette] || PALETTE.clothes, F.acc[id], `${a.name} colour`));
      }
      if (!list.some((id) => F.acc[id])) html += `<p class="wd-note">Tap one to wear it, and again to take it off.</p>`;
    }
    const top = this.scroll.scrollTop;
    const sameCat = this.lastCat === this.cat;
    this.scroll.innerHTML = html;
    this.scroll.scrollTop = sameCat ? top : this.scrolls[this.cat] || 0;
    this.lastCat = this.cat;
  }

  // Change the look being edited: keep it in that kid's own wardrobe, save it, show it
  set(patch) {
    const { looks, editing, onChange } = this.state;
    const next = { ...looks[editing], ...patch };
    for (const k of Object.keys(patch)) if (patch[k] === undefined) delete next[k];
    looks[editing] = fit(next, DEFAULT_LOOKS[editing]);
    onChange(editing, looks[editing]);
    this.preview.setLook(looks[editing]);
    this.render();
  }

  click(e) {
    const b = e.target.closest('[data-w]');
    if (!b || !this.state) return;
    const [key, value] = b.dataset.w.split(/:(.*)/s);
    const L = this.look;
    const F = resolveLook(L);
    if (key === 'close') return this.close();
    if (key === 'tab') {
      if (value === this.state.editing) return;
      this.state.editing = value;
      this.state.onChange(value, null);
      this.preview.setLook(this.look);
      return this.render();
    }
    if (key === 'cat') {
      this.scrolls[this.cat] = this.scroll.scrollTop;
      this.cat = value;
      if (value === 'face') this.preview.idle = 9; // turn to the front now
      return this.render();
    }
    if (key === 'move') return this.preview.move(value, b);
    if (key === 'random') return this.set(randomLook(L));
    if (key === 'reset') {
      const { looks, editing, onChange } = this.state;
      looks[editing] = { ...DEFAULT_LOOKS[editing] };
      onChange(editing, looks[editing]);
      this.preview.setLook(looks[editing]);
      return this.render();
    }
    if (key === 'design') {
      const d = DESIGNS[value];
      const outfit = d.bases.includes(L.outfit) ? L.outfit : d.bases[0];
      const patch = { outfit, style: value === outfit ? undefined : value, trim: undefined };
      if (outfit === 'dress') patch.bottom = L.top;
      // A thobe is white unless it is chosen otherwise
      if (value === 'thobe' && designOf(L) !== 'thobe') patch.top = '#ffffff';
      return this.set(patch);
    }
    if (key === 'base') return this.set({ outfit: value });
    if (key === 'lashes') return this.set({ lashes: value === 'on' });
    if (key === 'acc') {
      const acc = { ...F.acc };
      if (acc.bow) acc.bow = true;
      if (acc[value]) delete acc[value];
      else {
        const slot = ACCESSORIES[value].slot;
        if (slot) for (const id of Object.keys(acc)) if (ACCESSORIES[id].slot === slot) delete acc[id];
        acc[value] = value === 'bow' ? true : ACCESSORIES[value].color;
      }
      return this.set({ acc });
    }
    if (key.startsWith('acccol-')) {
      const id = key.slice(7);
      const acc = { ...F.acc, [id]: value };
      if (acc.bow) acc.bow = true;
      return this.set({ acc });
    }
    const patch = { [key]: value };
    if (key === 'top' && L.outfit === 'dress') patch.bottom = value;
    this.set(patch);
  }
}

// ------------------------------------------------------------------ the turning 3D preview
// What the camera looks at per tab: the height, the distance, and the half width that must fit
// (the figure stands taller by its legs, PROP.legExtra, and the head's middle follows the head's size)
const LEGS = PROP.legExtra;
const HEAD_MID = PROP.headY + 0.29 * PROP.headScale + LEGS;
const FOCUS = {
  clothes: { y: 0.68 + LEGS * 0.55, dist: 3.4 + LEGS * 2.2, half: 0.52 },
  // A narrow stage forces the camera back, so the hair view aims a little above the head's middle to keep
  // the whole hairstyle centred instead of leaving a band of sky over it
  hair: { y: HEAD_MID + 0.06, dist: 1.75 * PROP.headScale, half: 0.42 * PROP.headScale },
  face: { y: HEAD_MID, dist: 1.3 * PROP.headScale, half: 0.34 * PROP.headScale },
  acc: { y: 0.8 + LEGS * 0.8, dist: 2.8 + LEGS * 1.6, half: 0.5 },
};
const TAN = Math.tan((30 / 2) * (Math.PI / 180));

class Preview {
  constructor(stage) {
    this.stage = stage;
    this.canvas = stage.querySelector('canvas');
    this.yaw = 0.45;
    this.spin = 0.45; // rad/s
    this.idle = 0;
    this.walk = false;
    this.sitting = false;
    this.focus = FOCUS.clothes;
    this.cam = { y: this.focus.y, dist: this.focus.dist };
    this.t = 0;
    this.running = false;
    this.ok = true;
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      this.ok = false;
      stage.classList.add('wd-noview');
      return;
    }
    const r = this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.ok = false;
      stage.classList.add('wd-noview');
    });
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight('#fff6ea', '#c9a7b4', 1.45));
    const sun = new THREE.DirectionalLight('#fff0d8', 2.3);
    sun.position.set(2.2, 4.5, 3.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -1.2;
    sc.right = sc.top = 1.2;
    sc.near = 1;
    sc.far = 10;
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight('#ffe3ef', 0.6);
    fill.position.set(-3, 2, -2);
    this.scene.add(fill);
    // A soft round rug to stand on, and a pouf for sitting
    const rug = new THREE.Mesh(new THREE.CircleGeometry(0.75, 40), new THREE.MeshStandardMaterial({ color: '#ffe7ee', roughness: 0.95 }));
    rug.rotation.x = -Math.PI / 2;
    rug.receiveShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.025, 6, 48), new THREE.MeshStandardMaterial({ color: '#ffc2d3', roughness: 0.8 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.005;
    this.scene.add(rug, rim);
    this.pouf = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.27, 24), new THREE.MeshStandardMaterial({ color: '#c7a6ff', roughness: 0.85 }));
    this.pouf.position.set(0, 0.135, -0.06);
    this.pouf.castShadow = this.pouf.receiveShadow = true;
    this.pouf.visible = false;
    this.scene.add(this.pouf);
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.05, 30);
    // Drag to turn
    let drag = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, id: e.pointerId };
      this.canvas.setPointerCapture?.(e.pointerId);
      this.idle = 0;
      stage.classList.add('wd-dragged');
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      this.yaw += (e.clientX - drag.x) * 0.012;
      drag.x = e.clientX;
      this.idle = 0;
    });
    const up = () => (drag = null);
    this.canvas.addEventListener('pointerup', up);
    this.canvas.addEventListener('pointercancel', up);
    this.tick = this.tick.bind(this);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(stage);
  }

  setLook(look) {
    if (!this.ok) return;
    if (!this.kid) {
      this.kid = new Kid(look);
      this.scene.add(this.kid.root);
    } else this.kid.setLook(look);
    this.kid.pose = this.sitting ? 'sit' : 'stand';
  }

  setFocus(cat) {
    this.focus = FOCUS[cat] || FOCUS.clothes;
    this.cat = cat;
  }

  move(type, btn) {
    if (!this.kid) return;
    this.idle = 3;
    if (type === 'walk') {
      this.walk = !this.walk;
      if (this.walk) this.sitting = false;
    } else if (type === 'sit') {
      this.sitting = !this.sitting;
      if (this.sitting) this.walk = false;
    } else if (type === 'dance') {
      this.walk = false;
      this.sitting = false;
      this.kid.pose = 'stand';
      this.kid.emote('dance');
    }
    this.kid.pose = this.sitting ? 'sit' : 'stand';
    this.pouf.visible = this.sitting;
    for (const b of this.stage.querySelectorAll('.wd-move')) {
      const on = (b.dataset.w === 'move:walk' && this.walk) || (b.dataset.w === 'move:sit' && this.sitting);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }

  resize() {
    if (!this.ok) return;
    const w = Math.max(1, this.stage.clientWidth);
    const h = Math.max(1, this.stage.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  start() {
    if (!this.ok || this.running) return;
    this.running = true;
    this.last = performance.now();
    this.resize();
    requestAnimationFrame(this.tick);
  }

  stop() {
    this.running = false;
  }

  tick() {
    if (!this.running || !this.ok) return;
    const now = performance.now();
    requestAnimationFrame(this.tick);
    if (!this.stage.isConnected || this.stage.offsetParent === null) return;
    const real = Math.max(0, Math.min(0.3, (now - this.last) / 1000 || 0));
    const dt = Math.min(0.05, real);
    this.last = now;
    this.t += dt;
    this.idle += dt;
    const k = this.kid;
    if (!k) return;
    // Turn by itself after a moment without dragging; the face tab sways side to side instead
    if (this.idle > 2.5) {
      if (this.cat === 'face') {
        this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw));
        this.yaw += (Math.sin(this.t * 0.6) * 0.55 - this.yaw) * Math.min(1, real * 2.5);
      }
      else this.yaw += dt * this.spin;
    }
    k.root.rotation.y = this.yaw;
    k.update(dt, this.t, this.walk ? 2.4 : 0, 0, 0);
    const f = this.focus;
    // The camera eases in real time, also when frames are slow
    const a = 1 - Math.exp(-real * 5);
    this.cam.y += (f.y - this.cam.y) * a;
    const want = Math.max(f.dist, f.half / (TAN * this.camera.aspect));
    this.cam.dist += (want - this.cam.dist) * a;
    this.camera.position.set(0, this.cam.y + this.cam.dist * 0.12, this.cam.dist);
    this.camera.lookAt(0, this.cam.y, 0);
    this.renderer.render(this.scene, this.camera);
  }
}
