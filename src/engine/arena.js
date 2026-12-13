import * as THREE from 'three';
import * as util from '../util.js';
import { Kid } from '../kid.js';
import { Effects } from '../fx.js';
import { Car } from '../car.js';
import { ARENAS } from './manifest.js';
import { Merger } from '../adventure/merge.js';
import { choose, closeChoices } from './choose.js';
import { readBest, saveBest, saveOwn } from '../ui/records.js';

// Runs a 3D minigame in its own scene, with the same renderer, characters and controls as the town.
// A game module (src/arena/<id>.js) default-exports:
//   { id, title, tagline, async start(ctx) -> { update(dt, t), dispose?() } }
// See ARENA-CONTRACT in the brief for every field of ctx.
//
// One loop for every game (the host does it, the game supplies the words and the rating):
//   start: the module also exports how (what to do, one line), keys and touch (how to control it on a
//     keyboard and on a phone) and goal (what three stars take). The host shows them on a start card over
//     the game's own scene. While the card is up the game idles: hud.countdown, hud.choose and hud.ready
//     wait for it and ctx.input reads as empty. Play again skips the card, and in an online room the same
//     lines show as a strip instead, so the two players' shared countdown stays in step.
//   hud.hint(keys, touchText): the line at the foot of the screen is for keys, and a phone hides it. Pass
//     touchText for anything a phone player must read (a step, a changed control): it shows as a small
//     line under the title on a phone.
//   result: ctx.finish({ win, title, text, stars: 1..3, goal?, best?: { value, lower, text } }). The host
//     shows the stars one by one, keeps the best under roji-arena-<id>-best (src/ui/records.js) and says
//     so on the card when an earlier best was beaten. A game with levels and its own result panel calls
//     ctx.rate({ stars, best }) after each level instead.
// ctx.online: playing together in an online room (src/online/together.js). While the other player plays
// the same game on their device it is that game's session; otherwise OFFLINE below, so a game can always
// call it. A game that does nothing special still shares its score badge (hud.score) and its result
// (finish or end) with the other player. The fields are listed in the stage B notes (v10).
const OFFLINE = (me, partner) => ({
  inRoom: false,
  me,
  partner,
  isHost: true,
  sid: null,
  seed: (Math.random() * 2 ** 31) >>> 0,
  kind: null,
  partnerHere: false,
  partnerState: null,
  partnerLive: null,
  partnerResult: null,
  send: async () => false,
  on: () => () => {},
  share() {},
  score() {},
  progress() {},
  finished() {},
  next() {},
  setting: (key, value) => value,
  now: () => Date.now(),
  waitPartner: async () => false,
  cheer() {},
});

const NO_AXIS = Object.freeze({ x: 0, y: 0, keyboard: false });
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const STAR = 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z';
// Three stars, the first n filled
const stars = (n) => [0, 1, 2].map((i) => `<svg viewBox="0 0 24 24" aria-hidden="true"${i < n ? ' class="on"' : ''}><path d="${STAR}"/></svg>`).join('');
// A ring of sparks for a new best (the angles are fixed, so it looks the same every time)
const sparks = () =>
  `<span class="a-sparks">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
    .map((i) => {
      const a = (i / 10) * Math.PI * 2 + 0.3;
      const r = 60 + (i % 3) * 22;
      return `<i style="--x:${Math.round(Math.cos(a) * r)}px;--y:${Math.round(Math.sin(a) * r * 0.6 - 30)}px;--c:${['#f7bd3f', '#ef5b6f', '#7fc8a9'][i % 3]};animation-delay:${i * 18}ms"></i>`;
    })
    .join('')}</span>`;

const CSS = `
#arena { position: fixed; inset: 0; z-index: 40; pointer-events: none; font-family: var(--font, 'Fredoka', system-ui, sans-serif); color: #3b2b3f; }
#arena.hidden { display: none; }
#arena .a-top { position: absolute; top: max(10px, env(safe-area-inset-top)); left: max(12px, env(safe-area-inset-left)); right: max(12px, env(safe-area-inset-right)); display: flex; align-items: center; gap: 10px; }
#arena .a-title { background: rgba(255,250,244,.92); border-radius: 16px; padding: 6px 14px; box-shadow: 0 6px 18px rgba(60,30,40,.15); }
#arena .a-title b { display: block; font-size: 1.05rem; line-height: 1.1; }
#arena .a-title span { font-size: .78rem; color: #7a6470; }
#arena .a-score { margin-left: auto; background: rgba(255,250,244,.92); border-radius: 16px; padding: 8px 14px; font-weight: 700; box-shadow: 0 6px 18px rgba(60,30,40,.15); min-width: 40px; text-align: center; }
#arena .a-score:empty { display: none; }
body.choosing #arena .a-close { visibility: hidden; } /* the question card shows its own X in the same corner */
/* The X always sits in the top-right corner, whatever a game hides next to it */
#arena .a-top { padding-right: 52px; min-height: 42px; }
#arena .a-close { position: absolute; top: 0; right: 0; pointer-events: auto; width: 42px; height: 42px; border-radius: 50%; border: 0; background: #fffaf4; box-shadow: 0 6px 18px rgba(60,30,40,.18); display: grid; place-items: center; cursor: pointer; color: #3b2b3f; }
#arena .a-msg { position: absolute; left: 50%; top: 38%; transform: translate(-50%, -50%) scale(.8); font-size: clamp(2rem, 7vw, 4.2rem); font-weight: 700; color: #fff; text-shadow: 0 4px 0 rgba(0,0,0,.18), 0 10px 30px rgba(0,0,0,.25); opacity: 0; transition: opacity .2s, transform .25s cubic-bezier(.2,1.4,.4,1); text-align: center; white-space: nowrap; }
#arena .a-msg.on { opacity: 1; transform: translate(-50%, -50%) scale(1); }
#arena .a-hint { position: absolute; left: 50%; bottom: max(16px, env(safe-area-inset-bottom)); transform: translateX(-50%); background: rgba(255,250,244,.9); border-radius: 999px; padding: 6px 14px; font-size: .85rem; box-shadow: 0 6px 18px rgba(60,30,40,.12); white-space: nowrap; }
#arena .a-hint:empty { display: none; }
body.touch #arena .a-hint:not(.touch) { display: none; }
/* A phone's own hint (hud.hint(keys, touch)) sits under the title, clear of the stick and the buttons */
body.touch #arena .a-hint.touch { bottom: auto; top: calc(max(10px, env(safe-area-inset-top)) + 50px); font-size: .76rem; padding: 4px 12px; max-width: 70vw; text-align: center; }
#arena .a-btns { position: absolute; right: max(18px, env(safe-area-inset-right)); bottom: max(18px, env(safe-area-inset-bottom)); display: none; gap: 10px; align-items: flex-end; pointer-events: auto; }
body.touch #arena .a-btns { display: flex; }
#arena .a-btn { border: 0; border-radius: 50%; width: 64px; height: 64px; background: #fffaf4; box-shadow: 0 6px 18px rgba(60,30,40,.2); font: 700 .78rem var(--font, system-ui); color: #3b2b3f; touch-action: none; }
#arena .a-btn.main { width: 88px; height: 88px; background: #ef5b6f; color: #fff; font-size: .9rem; }
#arena .a-btn.on { transform: scale(.94); filter: brightness(.95); }
#arena .a-btns, #arena .a-btn { touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
#arena .a-btn:empty, #arena .a-btn.off { display: none; }
#arena .a-result { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(40,24,40,.35); pointer-events: auto; z-index: 50; }
#arena .a-result.hidden { display: none; }
#arena .a-card { background: #fffaf4; border-radius: 26px; padding: 22px 26px; width: min(420px, 86vw); text-align: center; box-shadow: 0 20px 60px rgba(40,20,30,.35); }
#arena .a-card h2 { margin: 0 0 6px; font-size: 1.7rem; }
#arena .a-card p { margin: 0 0 16px; color: #6a5662; }
#arena .a-card .row { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
#arena .a-card button { border: 0; border-radius: 999px; padding: .7em 1.3em; font: 600 1rem var(--font, system-ui); cursor: pointer; background: #f3e6dc; color: #3b2b3f; }
#arena .a-card button.primary { background: #ef5b6f; color: #fff; }
#arena .a-card h2:empty, #arena .a-card p:empty, #arena .a-best:empty, #arena .a-goal:empty { display: none; }
/* Stars: three on every result card and start card; a filled one pops in */
#arena .a-stars { display: flex; justify-content: center; gap: 6px; margin: 0 0 6px; }
#arena .a-stars svg { width: 38px; height: 38px; fill: #eadfd6; stroke: #d9c9bc; stroke-width: 1.2; stroke-linejoin: round; }
#arena .a-stars svg.on { fill: #f7bd3f; stroke: #dd9a1b; animation: a-star .45s cubic-bezier(.2,1.6,.4,1); }
#arena .a-stars.small { display: inline-flex; gap: 2px; margin: 0; vertical-align: -3px; }
#arena .a-stars.small svg { width: 16px; height: 16px; animation: none; }
@keyframes a-star { from { transform: scale(.2) rotate(-40deg); } 60% { transform: scale(1.3) rotate(6deg); } to { transform: none; } }
#arena .a-best { position: relative; margin: -6px 0 10px; font-size: .9rem; color: #6a5662; }
#arena .a-best b { display: inline-block; background: #ef5b6f; color: #fff; border-radius: 999px; padding: 2px 12px; margin-right: 6px; animation: a-star .5s cubic-bezier(.2,1.6,.4,1); }
#arena .a-goal { margin: -4px 0 14px; font-size: .82rem; color: #8a7480; }
/* A new best: a few sparks fly out from the stars */
#arena .a-sparks { position: absolute; left: 50%; top: 0; width: 0; height: 0; pointer-events: none; }
#arena .a-sparks i { position: absolute; width: 8px; height: 8px; border-radius: 50%; background: var(--c, #f7bd3f); opacity: 0; animation: a-spark .9s ease-out forwards; }
@keyframes a-spark { from { transform: translate(0, 0) scale(1); opacity: 1; } to { transform: translate(var(--x), var(--y)) scale(.3); opacity: 0; } }
/* The start card: what to do, how to control it here, what three stars take */
#arena .a-intro { position: absolute; inset: 0; display: grid; place-items: center; background: rgba(40,24,40,.3); pointer-events: auto; z-index: 49; }
#arena .a-intro.hidden { display: none; }
#arena .a-how { background: #fffaf4; border-radius: 26px; padding: 20px 24px 18px; width: min(430px, 88vw); text-align: center; box-shadow: 0 20px 60px rgba(40,20,30,.35); animation: a-in .25s cubic-bezier(.2,1.3,.4,1); }
@keyframes a-in { from { transform: scale(.92); opacity: 0; } to { transform: none; opacity: 1; } }
#arena .a-how h2 { margin: 0 0 4px; font-size: 1.5rem; }
#arena .a-how .how { margin: 0 0 12px; font-size: 1.02rem; line-height: 1.3; }
#arena .a-how .ctl, #arena .a-how .goal { margin: 0 0 8px; padding: 7px 12px; border-radius: 14px; background: #f6ece4; font-size: .86rem; line-height: 1.3; color: #5d4a56; }
#arena .a-how .goal { background: none; padding: 0 6px; margin-bottom: 12px; }
#arena .a-how .ctl:empty, #arena .a-how .goal:empty { display: none; }
#arena .a-how button { border: 0; border-radius: 999px; padding: .7em 2em; font: 600 1.05rem var(--font, system-ui); cursor: pointer; background: #ef5b6f; color: #fff; min-height: 44px; }
#arena .a-how button:active { transform: scale(.97); }
body.arena-intro #arena .a-btns, body.arena-intro #stick, body.arena-intro #joy, body.arena-intro #arena .a-hint, body.arena-intro #arena .a-msg { display: none !important; }
body.arena-intro #arena .a-top { z-index: 51; } /* the X stays tappable over the start card */
/* In an online room the start card is a strip that goes away by itself */
#arena .a-tip { position: absolute; left: 50%; top: calc(max(10px, env(safe-area-inset-top)) + 54px); transform: translateX(-50%); max-width: min(560px, 92vw); background: rgba(255,250,244,.94); border-radius: 16px; padding: 7px 14px; font-size: .86rem; line-height: 1.3; text-align: center; box-shadow: 0 6px 18px rgba(60,30,40,.15); transition: opacity .3s; }
#arena .a-tip.hidden { opacity: 0; visibility: hidden; }
@media (prefers-reduced-motion: reduce) { #arena .a-stars svg.on, #arena .a-best b, #arena .a-how { animation: none; } #arena .a-sparks { display: none; } }
body.arena-result #arena .a-btns, body.arena-result #stick, body.arena-result #joy { display: none !important; }
body.arena-result #arena { z-index: 48; }
body.arena-result #arena .a-top { z-index: 51; } /* the X stays tappable over the result card */
@media (max-height: 520px) and (orientation: landscape) {
  #arena .a-card { max-height: calc(100vh - 20px); overflow-y: auto; } /* two results side by side fit on short screens */
  #arena .a-result { place-items: center end; padding-right: max(16px, env(safe-area-inset-right)); background: linear-gradient(90deg, rgba(40,24,40,0) 35%, rgba(40,24,40,.32)); }
  #arena .a-card { width: min(320px, 40vw); padding: 14px 18px; border-radius: 22px; }
  #arena .a-card h2 { font-size: 1.3rem; margin-bottom: 4px; }
  #arena .a-card p { font-size: .86rem; margin-bottom: 12px; line-height: 1.3; }
  #arena .a-card button { padding: .6em 1.05em; font-size: .92rem; }
  #arena .a-stars svg { width: 30px; height: 30px; }
  #arena .a-stars { margin-bottom: 2px; }
  /* A long card (a ride photo, five lines of results) scrolls; the two buttons stay at its foot, the photo
     is kept small, and the score badge steps aside, since the card says the score */
  #arena .a-card .row { position: sticky; bottom: 0; background: #fffaf4; padding-top: 6px; }
  #arena .a-card p img { max-height: 24vh !important; width: auto !important; max-width: 100% !important; margin-left: auto !important; margin-right: auto !important; }
  body.arena-result #arena .a-score { display: none; }
  #arena .a-best { margin: -4px 0 8px; font-size: .82rem; }
  /* Short screens: a few seconds into play the title badge is just the game's name, small */
  #arena .a-title { transition: padding .25s ease, opacity .25s ease; }
  #arena .a-title.quiet { padding: 4px 11px; opacity: .82; }
  #arena .a-title.quiet b { font-size: .86rem; }
  #arena .a-title.quiet span { display: none; }
  body.arena-result #arena .a-title.quiet span { display: block; }
  /* Short screens: a game's message sits in the upper part and smaller, off the middle of the action */
  #arena .a-msg { top: 25%; font-size: clamp(1.5rem, 5.4vw, 2.6rem); }
  #arena .a-goal { margin: -2px 0 10px; font-size: .76rem; }
  #arena .a-how { padding: 12px 20px; width: min(430px, 70vw); }
  #arena .a-how h2 { font-size: 1.25rem; }
  #arena .a-how .how { font-size: .95rem; margin-bottom: 8px; }
  #arena .a-how .ctl, #arena .a-how .goal { font-size: .82rem; margin-bottom: 6px; }
  #arena .a-how .goal { margin-bottom: 8px; }
}
body.arena-nostick #stick, body.arena-nostick #joy { display: none !important; }
/* Phones: every button a game shows is at least 40 px tall, so it is easy to hit with a thumb */
body.touch.arena-on button:not(.a-btn):not(.a-close):not(.c-exit):not(.dl-paint) { min-height: 40px; }
body.touch #arena .a-card button { min-height: 44px; }
body.arena-on #hud, body.arena-on #minimap, body.arena-on #card, body.arena-on #prompt, body.arena-on #dock, body.arena-on #tbuttons, body.arena-on #toast { display: none !important; }
`;

export class ArenaHost {
  // o: { renderer, sound, input, looks, onOpen(), onClose(result) }. together: set by online play, it
  // gives a game its session with the other player: begin(id, opts, '3d') -> session | null.
  constructor(o) {
    Object.assign(this, o);
    this.together = null;
    this.fast = 1; // test tools: game steps a frame
    this.skipIntro = false; // test tools: open games without the start card
    this.current = null;
    this.mods = {};
    this.pressedSet = new Set();
    this.heldSet = new Set();
    this.taps = [];
    this.pointer = { down: false, x: 0, y: 0, ndc: new THREE.Vector2(), justDown: false, justUp: false };
    this.buildDom();
    this.bindPointer();
    window.addEventListener('keydown', (e) => {
      if (!this.current) return;
      if (this.current.gate) return; // the start card is up: no key reaches the game yet
      const k = e.key.toLowerCase();
      if (!e.repeat) this.pressedSet.add(k);
      if (k === ' ') this.pressedSet.add('jump');
      if (k === 'e' || k === 'enter') this.pressedSet.add('action');
    });
    // Esc always closes the game, also while a choice card or a game's own card has the focus
    window.addEventListener(
      'keydown',
      (e) => {
        if (this.current && e.key === 'Escape') {
          e.stopImmediatePropagation();
          this.end({ quit: true });
        } else if (this.current?.gate && (e.key === 'Enter' || e.key === ' ' || e.key.toLowerCase() === 'e') && !e.repeat) {
          // Enter, Space or E starts the game from the start card
          e.stopImmediatePropagation();
          e.preventDefault();
          this.closeIntro(this.current);
        }
      },
      true,
    );
  }

  get active() {
    return !!this.current;
  }

  has(id) {
    return ARENAS.some((a) => a.id === id) && this.mods[id] !== false;
  }

  // Try loading every arena module once, so cards only list the games that exist.
  async preload(ids = ARENAS.filter((a) => !a.dev).map((a) => a.id)) {
    await Promise.allSettled(
      ids.map(async (id) => {
        if (this.mods[id]) return;
        const def = ARENAS.find((a) => a.id === id);
        try {
          this.mods[id] = (await import(def.module)).default;
        } catch {
          this.mods[id] = false;
        }
      }),
    );
    return ids.filter((id) => this.mods[id]);
  }

  meta(id) {
    const m = this.mods[id];
    return m ? { id, title: m.title, tagline: m.tagline || '', story: !!m.story, place: ARENAS.find((a) => a.id === id)?.place } : null;
  }

  // ---------------------------------------------------------------- the start card
  // Shown over the game's scene when a game opens from town. c.gate.wait resolves when the player starts.
  showIntro(c) {
    const m = c.mod;
    const touch = document.body.classList.contains('touch');
    const ctl = (touch ? m.touch || m.keys : m.keys || m.touch) || '';
    const rec = readBest(c.id);
    const best = rec.stars ? `<span class="a-stars small" role="img" aria-label="${rec.stars} of 3 stars">${stars(rec.stars)}</span> ${esc(rec.text || 'Your best so far')}<br>` : '';
    this.$('.a-how').innerHTML = `<h2>${esc(m.title || c.id)}</h2><p class="how">${esc(m.how || m.tagline || '')}</p><p class="ctl">${esc(ctl)}</p><p class="goal">${best}${esc(m.goal || '')}</p><button data-i="go">Start</button>`;
    this.$('.a-intro').classList.remove('hidden');
    document.body.classList.add('arena-intro');
    const gate = {};
    gate.wait = new Promise((r) => (gate.open = r));
    c.gate = gate;
    this.$('.a-how button').focus({ preventScroll: true, focusVisible: false });
  }

  // The title badge shows whole for a few seconds whenever it changes, then (on short screens, see the
  // CSS) shrinks to the game's name, so a game does not have to frame its action round the badge
  showTitle() {
    const t = this.$('.a-title');
    t.classList.remove('quiet');
    clearTimeout(this.titleTimer);
    this.titleTimer = setTimeout(() => t.classList.add('quiet'), 6000);
  }

  closeIntro(c, quiet = false) {
    const gate = c?.gate;
    if (!gate) return;
    c.gate = null;
    this.showTitle(); // play begins: the badge has its few seconds from now
    this.$('.a-intro').classList.add('hidden');
    document.body.classList.remove('arena-intro');
    // The tap or key that started the game is not a move in it
    this.pressedSet.clear();
    this.heldSet.clear();
    this.taps.length = 0;
    this.input?.keys?.clear();
    if (!quiet) this.sound?.ui('tap');
    gate.open();
  }

  // In an online room: the same lines as a strip under the title, for a few seconds
  showTip(c) {
    const m = c.mod;
    if (!m.how) return;
    const touch = document.body.classList.contains('touch');
    const tip = this.$('.a-tip');
    tip.innerHTML = `<b>${esc(m.how)}</b><br>${esc((touch ? m.touch || m.keys : m.keys || m.touch) || '')}`;
    tip.classList.remove('hidden');
    clearTimeout(this.tipTimer);
    this.tipTimer = setTimeout(() => tip.classList.add('hidden'), 7000);
  }

  // ---------------------------------------------------------------- DOM
  buildDom() {
    if (!document.getElementById('arena-style')) {
      const s = document.createElement('style');
      s.id = 'arena-style';
      s.textContent = CSS;
      document.head.appendChild(s);
    }
    const el = document.createElement('div');
    el.id = 'arena';
    el.className = 'hidden';
    el.innerHTML = `
      <div class="a-top"><div class="a-title"><b></b><span></span></div><div class="a-score"></div>
        <button class="a-close" aria-label="Back to town"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      <div class="a-msg"></div>
      <div class="a-hint"></div>
      <div class="a-btns"></div>
      <div class="a-tip hidden"></div>
      <div class="a-intro hidden"><div class="a-how" role="dialog" aria-label="How to play"></div></div>
      <div class="a-result hidden"><div class="a-card"><div class="a-stars"></div><h2></h2><p></p><div class="a-best"></div><div class="a-goal"></div><div class="row"><button data-r="again" class="primary">Play again</button><button data-r="exit">Back to town</button></div></div></div>`;
    document.body.appendChild(el);
    this.el = el;
    this.$ = (s) => el.querySelector(s);
    this.$('.a-close').addEventListener('click', () => this.end({ quit: true }));
    this.$('.a-intro').addEventListener('click', (e) => {
      if (e.target.closest('[data-i="go"]')) this.closeIntro(this.current);
    });
    this.$('.a-result').addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]');
      if (!b) return;
      this.sound?.ui('tap');
      if (b.dataset.r === 'again') this.again();
      else this.end(this.lastResult || {});
    });
  }

  // spec: { action: label | null, jump: label | null, extra: [{ id, label }], stick: false to hide the thumbstick }
  setButtons(spec = {}) {
    document.body.classList.toggle('arena-nostick', spec.stick === false);
    const box = this.$('.a-btns');
    const list = [...(spec.extra || []).map((b) => ({ ...b, cls: '' })), spec.jump !== null ? { id: 'jump', label: spec.jump || 'Jump', cls: '' } : null, spec.action !== null ? { id: 'action', label: spec.action || 'A', cls: 'main' } : null].filter(Boolean);
    box.innerHTML = list.map((b) => `<button class="a-btn ${b.cls}" data-b="${b.id}">${b.label}</button>`).join('');
    for (const btn of box.querySelectorAll('[data-b]')) {
      const id = btn.dataset.b;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        btn.classList.add('on');
        this.pressedSet.add(id);
        this.heldSet.add(id);
      });
      // iPhone Safari: without this a held button turns into a text selection or a page scroll
      btn.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
      const up = () => {
        btn.classList.remove('on');
        this.heldSet.delete(id);
      };
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
    }
  }

  bindPointer() {
    const dom = this.renderer.domElement;
    const set = (e) => {
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      this.pointer.ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    };
    let downAt = null;
    dom.addEventListener('pointerdown', (e) => {
      if (!this.current) return;
      set(e);
      this.pointer.down = true;
      this.pointer.justDown = true;
      downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    dom.addEventListener('pointermove', (e) => {
      if (this.current) set(e);
    });
    const up = (e) => {
      if (!this.current || !this.pointer.down) return;
      set(e);
      this.pointer.down = false;
      this.pointer.justUp = true;
      if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 16 && performance.now() - downAt.t < 500) this.taps.push({ x: e.clientX, y: e.clientY, ndc: this.pointer.ndc.clone() });
      downAt = null;
    };
    dom.addEventListener('pointerup', up);
    dom.addEventListener('pointercancel', up);
  }

  message(html, ms = 1400) {
    const m = this.$('.a-msg');
    m.innerHTML = html;
    m.classList.add('on');
    clearTimeout(this.msgTimer);
    if (ms > 0) this.msgTimer = setTimeout(() => m.classList.remove('on'), ms);
  }

  // ---------------------------------------------------------------- lifecycle
  async open(id, opts = {}) {
    if (this.current) return null;
    await this.preload([id]);
    const mod = this.mods[id];
    if (!mod) return null;
    this.current = { id, mod, opts, starting: true, fresh: true };
    readBest(id, true); // an old save becomes a best record now, before the game adds to its own keys
    try {
      this.current.sess = this.together?.begin(id, opts, '3d') || null;
    } catch (e) {
      console.warn('online game:', e?.message);
    }
    document.body.classList.add('arena-on');
    this.el.classList.remove('hidden');
    this.$('.a-title b').textContent = mod.title || id;
    this.$('.a-title span').textContent = mod.tagline || '';
    this.showTitle();
    this.input.pointerSteer = false;
    this.onOpen?.(id);
    const done = new Promise((resolve) => (this.current.resolve = resolve));
    await this.boot();
    return done;
  }

  async boot() {
    const c = this.current;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 600);
    const fx = new Effects(scene);
    fx.initExtras();
    c.scene = scene;
    c.camera = camera;
    c.fx = fx;
    this.$('.a-score').innerHTML = '';
    this.$('.a-hint').textContent = '';
    this.$('.a-result').classList.add('hidden');
    this.$('.a-card .ol-vs')?.remove();
    document.body.classList.remove('arena-result');
    c.viewShift = 0;
    c.viewShiftNow = 0;
    this.setButtons({});
    this.pressedSet.clear();
    this.taps.length = 0;
    this.clearCard(c);
    // Opened from town: the start card. Not on Play again, and not in an online room, where the two
    // players count down to the same moment and a card on one side would hold the other up.
    this.closeIntro(c, true);
    this.$('.a-tip').classList.add('hidden');
    if (c.fresh && !this.skipIntro && !c.opts.noIntro && (c.mod.how || c.mod.keys)) {
      if (c.sess) this.showTip(c);
      else this.showIntro(c);
    }
    c.fresh = false;
    const ctx = this.makeCtx(c);
    c.ctx = ctx;
    let game;
    try {
      game = (await c.mod.start(ctx)) || {};
    } catch (e) {
      console.error(`arena ${c.id} failed to start`, e);
      if (this.current === c && c.ctx === ctx) this.end({ error: true });
      return;
    }
    // Closed (Esc) or restarted while it was still starting: clean up the game that just started
    if (this.current !== c || c.ctx !== ctx) {
      try {
        game.dispose?.();
      } catch (e) {
        console.error(e);
      }
      return;
    }
    // Have the game's shaders ready before its first frame, so it does not stall as it starts
    await this.precompile?.(scene, camera);
    if (this.current !== c || c.ctx !== ctx) {
      try {
        game.dispose?.();
      } catch (e) {
        console.error(e);
      }
      return;
    }
    c.game = game;
    // A game that says `still: true` has its scenery merged: what stands still in its scene and shares a
    // look becomes one draw call per stretch, and anything the game later moves, hides, reshapes or takes
    // out is an ordinary object again within four frames (adventure/merge.js)
    c.merger = (c.mod.still || globalThis.__arenaAllMerge) && c.id !== 'sidebyside' && !globalThis.__arenaNoMerge ? new Merger(scene, { keep: true }) : null;
    c.mframes = 0;
    c.starting = false;
    c.sess?.started();
  }

  makeCtx(c) {
    const host = this;
    const looks = this.looks;
    const me = c.opts.me || 'roji';
    const partner = me === 'roji' ? 'homama' : 'roji';
    const sess = c.sess;
    const ask = (spec) => choose({ exit: () => host.end({ quit: true }), ...spec });
    const ctx = {
      THREE,
      util,
      FONT: util.FONT,
      scene: c.scene,
      camera: c.camera,
      renderer: this.renderer,
      fx: c.fx,
      sound: this.sound,
      me,
      partner,
      looks,
      opts: c.opts,
      online: sess ? sess.api() : OFFLINE(me, partner),
      makeKid: (who) => new Kid(typeof who === 'string' ? looks[who] : who),
      models: {
        pony: (coat) => this.models?.pony?.(coat),
        car: (color) => new Car(color),
      },
      env: {
        // Daylight like the town: sky colour, fog, hemisphere light and a shadow-casting sun.
        outdoor({ sky = '#a6dde2', fog = [40, 160], sun = [-11, 22, 12], shadow = 30, intensity = 1 } = {}) {
          const s = c.scene;
          s.background = new THREE.Color(sky);
          if (fog) s.fog = new THREE.Fog(sky, fog[0], fog[1]);
          const hemi = new THREE.HemisphereLight('#fff6ea', '#7fae74', 1.35 * intensity);
          const light = new THREE.DirectionalLight('#fff0d8', 2.5 * intensity);
          light.position.set(...sun);
          light.castShadow = true;
          light.shadow.mapSize.set(2048, 2048);
          light.shadow.bias = -0.0004;
          light.shadow.normalBias = 0.04;
          const cam = light.shadow.camera;
          cam.left = cam.bottom = -shadow;
          cam.right = cam.top = shadow;
          cam.near = 1;
          cam.far = 120;
          s.add(hemi, light, light.target);
          // A game whose camera travels moves the light with it. The shadow box moves in whole shadow-map
          // dots (along the light's own right and up axes), so every shadow edge stays put while the view
          // glides, instead of crawling a fraction of a dot each frame.
          const basis = new THREE.Matrix4().lookAt(new THREE.Vector3(...sun), new THREE.Vector3(), light.up);
          const right = new THREE.Vector3().setFromMatrixColumn(basis, 0);
          const up = new THREE.Vector3().setFromMatrixColumn(basis, 1);
          const follow = (v) => {
            const dot = (cam.right - cam.left) / light.shadow.mapSize.x;
            const r = v.x * right.x + v.y * right.y + v.z * right.z;
            const u = v.x * up.x + v.y * up.y + v.z * up.z;
            const dr = Math.round(r / dot) * dot - r;
            const du = Math.round(u / dot) * dot - u;
            const x = v.x + right.x * dr + up.x * du;
            const y = v.y + right.y * dr + up.y * du;
            const z = v.z + right.z * dr + up.z * du;
            light.position.set(x + sun[0], y + sun[1], z + sun[2]);
            light.target.position.set(x, y, z);
          };
          return { hemi, sun: light, follow };
        },
        indoor({ color = '#f7dcc8', warm = 1 } = {}) {
          const s = c.scene;
          s.background = new THREE.Color(color);
          const hemi = new THREE.HemisphereLight('#fff4e6', '#d8b9a0', 1.5 * warm);
          const light = new THREE.DirectionalLight('#fff0d8', 1.8 * warm);
          light.position.set(-4, 9, 6);
          light.castShadow = true;
          light.shadow.mapSize.set(1024, 1024);
          const cam = light.shadow.camera;
          cam.left = cam.bottom = -10;
          cam.right = cam.top = 10;
          s.add(hemi, light, light.target);
          return { hemi, sun: light };
        },
      },
      input: {
        // While the start card is up the game gets no input at all
        axis: () => (c.gate ? NO_AXIS : host.input.axis()),
        pressed: (name) => !c.gate && host.pressedSet.has(name),
        held: (name) => !c.gate && (host.heldSet.has(name) || host.input.keys.has(name) || (name === 'jump' && host.input.keys.has(' ')) || (name === 'action' && (host.input.keys.has('e') || host.input.keys.has('enter'))) || (name === 'run' && host.input.running)),
        pointer: host.pointer,
        taps: () => host.taps,
        // Objects hit by the last tap (or the pointer when held). Returns three.js intersections.
        pick(objects, at = host.taps[host.taps.length - 1]?.ndc || host.pointer.ndc) {
          host.ray = host.ray || new THREE.Raycaster();
          host.ray.setFromCamera(at, c.camera);
          return host.ray.intersectObjects(objects, true);
        },
      },
      hud: {
        title: (t, sub = '') => {
          const el = host.$('.a-title span');
          const changed = el.textContent !== sub || host.$('.a-title b').textContent !== t;
          host.$('.a-title b').textContent = t;
          el.textContent = sub;
          if (changed) host.showTitle();
        },
        score: (html) => {
          host.$('.a-score').innerHTML = html;
          sess?.badge(html);
        },
        message: (html, ms) => host.message(html, ms),
        // The line of keys at the foot of the screen. A phone hides it; pass touchText to say on a phone
        // what changed inside the game (a booth, a second mode), as a small line under the title.
        hint: (text, touchText) => {
          const el = host.$('.a-hint');
          const touch = document.body.classList.contains('touch');
          el.classList.toggle('touch', touch && !!touchText);
          el.textContent = (touch && touchText ? touchText : text) || '';
        },
        buttons: (spec) => host.setButtons(spec),
        // { title, text, options: [{ id, label, sub }] } -> Promise<id | null>. Played together, the other
        // player gets the starter's answer without the card.
        choose: async (spec) => {
          if (c.gate) await c.gate.wait;
          if (host.current !== c || c.ctx !== ctx) return null; // closed from the start card
          return sess ? sess.choose(spec, ask) : ask(spec);
        },
        // Resolves when the player has pressed Start on the start card (at once when there is none).
        // A game that neither counts down nor asks a question first waits for this before its clock runs.
        ready: () => c.gate?.wait || Promise.resolve(),
        async countdown(n = 3) {
          if (c.gate) await c.gate.wait;
          if (host.current !== c || c.ctx !== ctx) return;
          for (let i = n; i > 0; i--) {
            host.message(String(i), 700);
            host.sound?.ui('tick');
            await new Promise((r) => setTimeout(r, 800));
          }
          host.message('Go!', 700);
          host.sound?.ui('good');
        },
      },
      // Show the result card. { win: true|false|null, title, text, stars: 1..3, goal, best }. "Play again"
      // restarts the game. stars rates the round; without it a win is 3 stars, a draw 2 and anything else
      // 1. goal: one line on what three stars take (the module's goal when left out). best: { value,
      // lower, text }, the game's own measure, kept when it beats the saved one. Played together, the card
      // also shows the other player's result. A result may carry numbers to compare: { score, opp, time, place }.
      finish(result = {}) {
        if (host.current !== c || c.ctx !== ctx) return;
        const n = Math.max(1, Math.min(3, Math.round(typeof result.stars === 'number' && Number.isFinite(result.stars) ? result.stars : result.win === true ? 3 : result.win === null ? 2 : 1)));
        result = { ...result, stars: n };
        const saved = saveBest(c.id, n, result.best || null);
        host.lastResult = result;
        host.clearCard(c);
        host.closeIntro(c, true);
        host.$('.a-card h2').textContent = result.title || (result.win ? 'You win!' : result.win === false ? 'So close!' : 'Well played!');
        host.$('.a-card p').innerHTML = result.text || '';
        const box = host.$('.a-card .a-stars');
        box.innerHTML = stars(0);
        box.setAttribute('role', 'img');
        box.setAttribute('aria-label', `${n} of 3 stars`);
        const best = host.$('.a-card .a-best');
        const rec = saved.rec;
        best.innerHTML = saved.beaten ? `<b>New best!</b>${esc(rec.text || '')}` : saved.first || !rec.stars ? '' : `Your best: <span class="a-stars small" role="img" aria-label="${rec.stars} of 3 stars">${stars(rec.stars)}</span> ${esc(rec.text || '')}`;
        host.$('.a-card .a-goal').textContent = n >= 3 ? '' : result.goal || c.mod.goal || '';
        const again = host.$('[data-r="again"]');
        again.textContent = again.dataset.label || again.textContent;
        if (c.sess) {
          c.sess.finished(result);
          c.sess.cardShown(host.$('.a-card'));
        }
        host.$('.a-result').classList.remove('hidden');
        document.body.classList.add('arena-result');
        // Short landscape screens: the card sits on the right, so slide the scene left to keep the celebration in view
        const W = window.innerWidth;
        const H = window.innerHeight;
        c.viewShift = H <= 520 && W > H ? Math.min(host.$('.a-card').offsetWidth / 2 + 16, W * 0.25) : 0;
        host.sound?.ui(result.win === false ? 'lose' : 'win');
        // The stars arrive one by one, each with a sound; then the news of a new best
        const svgs = box.querySelectorAll('svg');
        for (let i = 0; i < n; i++)
          c.timers.push(
            setTimeout(() => {
              svgs[i].classList.add('on');
              host.sound?.ui('pop');
            }, 550 + i * 340),
          );
        if (saved.beaten)
          c.timers.push(
            setTimeout(() => {
              best.insertAdjacentHTML('beforeend', sparks());
              host.sound?.ui('coin');
            }, 650 + n * 340),
          );
      },
      // The saved best of this game: { stars, value, text, plays } (src/ui/records.js)
      best: () => readBest(c.id),
      // A game with levels and its own result panel (cooking, the driving course) rates each level here
      // instead of with finish: the best is kept the same way, no card is shown. stars: 0..3.
      // Returns { stars, first, beaten }.
      rate(result = {}) {
        const n = Math.max(0, Math.min(3, Math.round(+result.stars || 0)));
        const saved = saveBest(c.id, n, result.best || null);
        return { stars: n, first: saved.first, beaten: saved.beaten };
      },
      end: (result) => host.end(result || {}),
      save(key, value) {
        if (key === 'best') return saveOwn(c.id, value); // the game's own part of the best record
        try {
          localStorage.setItem(`roji-arena-${c.id}-${key}`, JSON.stringify(value));
        } catch {
          /* storage full */
        }
      },
      load(key, fallback = null) {
        let v;
        try {
          if (key === 'best') {
            const own = readBest(c.id).own;
            v = own === undefined ? fallback : own;
          } else {
            const s = localStorage.getItem(`roji-arena-${c.id}-${key}`);
            v = s === null ? fallback : JSON.parse(s);
          }
        } catch {
          v = fallback;
        }
        return sess ? sess.load(key, v) : v; // played together: the starter's round or course at the start
      },
    };
    return ctx;
  }

  // Take down what the result card left running (its star timers) and empty it
  clearCard(c) {
    for (const t of c.timers || []) clearTimeout(t);
    c.timers = [];
    this.$('.a-card .a-stars').innerHTML = '';
    this.$('.a-card .a-best').innerHTML = '';
    this.$('.a-card .a-goal').textContent = '';
  }

  dispose(c) {
    try {
      c.game?.dispose?.();
    } catch (e) {
      console.error(e);
    }
    c.scene?.traverse((o) => {
      o.geometry?.dispose?.();
      if (o.isLight) o.dispose?.(); // frees the shadow map
      o.skeleton?.dispose?.(); // and a skinned model's bone texture
      const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of ms) {
        for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
        for (const u of Object.values(m.uniforms || {})) if (u?.value?.isTexture) u.value.dispose();
        m.dispose?.();
      }
    });
    for (const k of ['background', 'environment']) if (c.scene?.[k]?.isTexture) c.scene[k].dispose();
    c.merger?.dispose();
    c.merger = null;
    c.scene = null;
    c.game = null;
  }

  async restart() {
    const c = this.current;
    if (!c) return;
    c.starting = true;
    this.dispose(c);
    await this.boot();
  }

  // Play again (or Rematch): played together, a new session that invites the other player again.
  // rejoin: we said yes to the other player's rematch, so take their session.
  again(rejoin = false) {
    const c = this.current;
    if (!c) return;
    try {
      if (rejoin || !c.sess) {
        c.sess?.close({ quit: true }, true);
        c.sess = this.together?.begin(c.id, c.opts, '3d') || null;
      } else c.sess = c.sess.again();
    } catch (e) {
      console.warn('online game:', e?.message);
      c.sess = null;
    }
    return this.restart();
  }

  end(result = {}) {
    const c = this.current;
    if (!c) return;
    try {
      c.sess?.close(result);
    } catch (e) {
      console.warn('online game:', e?.message);
    }
    c.sess = null;
    this.clearCard(c);
    this.closeIntro(c, true);
    clearTimeout(this.tipTimer);
    this.$('.a-tip').classList.add('hidden');
    this.dispose(c);
    this.current = null;
    closeChoices();
    clearTimeout(this.msgTimer);
    clearTimeout(this.titleTimer);
    this.$('.a-msg').classList.remove('on');
    this.el.classList.add('hidden');
    this.$('.a-result').classList.add('hidden');
    document.body.classList.remove('arena-on', 'arena-nostick', 'arena-result');
    this.input.pointerSteer = true;
    this.heldSet.clear();
    this.onClose?.(c.id, result);
    c.resolve?.(result);
  }

  resize() {
    const c = this.current;
    if (!c?.camera) return;
    c.camera.aspect = window.innerWidth / window.innerHeight;
    c.camera.updateProjectionMatrix();
  }

  // The scene frame() draws this frame, or null while a game is loading (the quality governor reads it)
  get drawn() {
    const c = this.current;
    return c && !c.starting && c.game ? c.scene : null;
  }

  // Called by the host loop every frame while a game is open.
  frame(dt, t) {
    const c = this.current;
    if (!c || c.starting || !c.game) return;
    if (c.camera.aspect !== window.innerWidth / window.innerHeight) this.resize();
    // Test tools may run a game several steps a frame (window.__roji.arena.fast = 8); play is one step
    const steps = Math.max(1, Math.min(32, this.fast | 0));
    try {
      for (let k = 0; k < steps && this.current === c && c.game; k++) {
        if (k) c.ahead = (c.ahead || 0) + dt;
        c.game.update?.(dt, t + (c.ahead || 0));
      }
    } catch (e) {
      console.error(`arena ${c.id} update failed`, e);
      this.end({ error: true });
      return;
    }
    if (this.current !== c || !c.game) return;
    if (c.merger && !c.gate) {
      const f = ++c.mframes;
      const at = globalThis.__arenaMergeAt || 40; // frames after the start at which it merges (a test at one frame a second sets it lower)
      if (f === 2) c.merger.prepare();
      else if (f === at) c.merger.seal();
      else if (f > at) c.merger.step();
    }
    c.fx.update(dt, t);
    const shift = c.viewShift || 0;
    if (shift || c.viewShiftNow) {
      c.viewShiftNow = Math.abs(shift - c.viewShiftNow) < 0.5 ? shift : c.viewShiftNow + (shift - c.viewShiftNow) * (1 - Math.exp(-6 * dt));
      const W = window.innerWidth;
      const H = window.innerHeight;
      if (c.viewShiftNow > 0.5) c.camera.setViewOffset(W, H, c.viewShiftNow, 0, W, H);
      else c.camera.clearViewOffset();
    }
    this.renderer.render(c.scene, c.camera);
    this.pressedSet.clear();
    this.taps.length = 0;
    this.pointer.justDown = this.pointer.justUp = false;
  }
}
