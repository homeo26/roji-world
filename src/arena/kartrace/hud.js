import * as THREE from 'three';
import * as K from '../riding/kit.js';
import { ICONS, ITEMS, ITEM_IDS } from './items.js';
import { clamp } from '../../util.js';

// The Kart Race HUD: the item slot with its roulette, coins, the mini map, name tags, warnings, the heart
// banner, and the results and standings panels. Phones: the touch buttons sit bottom right (Drift in the
// corner, Item next to it, Look back), all at least 56 px.

const CSS = `${K.BASE_CSS}
.kr-item { position: absolute; top: max(10px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); width: 62px; height: 62px; border-radius: 19px; background: rgba(255,250,244,.92); box-shadow: 0 6px 18px rgba(60,30,40,.15); display: grid; place-items: center; border: 3px dashed #e8d6cc; transition: transform .2s cubic-bezier(.2,1.5,.4,1); }
.kr-item.full { border: 3px solid #ffd166; animation: kr-glow .6s ease-in-out infinite alternate; }
.kr-item.spin { border: 3px solid #c7a6ff; }
.kr-item.pop { transform: translateX(-50%) scale(1.18); }
.kr-item .kr-n { position: absolute; right: -6px; bottom: -6px; min-width: 22px; height: 22px; border-radius: 11px; background: #ef5b6f; color: #fff; font-weight: 700; font-size: .78rem; display: none; place-items: center; box-shadow: 0 2px 6px rgba(60,30,40,.25); }
.kr-item .kr-n.on { display: grid; }
.kr-item .kr-k { position: absolute; top: calc(100% + 4px); left: 50%; transform: translateX(-50%); font-size: .7rem; font-weight: 700; white-space: nowrap; color: #fff; text-shadow: 0 1px 3px rgba(0,0,0,.4); }
@keyframes kr-glow { from { box-shadow: 0 0 0 0 rgba(255,209,102,.8), 0 6px 18px rgba(60,30,40,.15); } to { box-shadow: 0 0 0 8px rgba(255,209,102,0), 0 6px 18px rgba(60,30,40,.15); } }
.kr-coins { position: absolute; top: calc(max(10px, env(safe-area-inset-top)) + 16px); left: calc(50% + 42px); height: 30px; padding: 0 10px 0 6px; border-radius: 15px; background: rgba(255,250,244,.92); box-shadow: 0 6px 18px rgba(60,30,40,.12); display: flex; align-items: center; gap: 4px; font-weight: 700; font-size: .92rem; }
.kr-coins i { width: 18px; height: 18px; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #fff3b0, #ffcf4a 55%, #e0a02a); box-shadow: inset 0 0 0 2px #e0a02a; }
.kr-coins.max { color: #e0a02a; }
.kr-tag { position: absolute; transform: translate(-50%, -100%); color: #fff; border-radius: 999px; padding: 1px 8px; font-weight: 700; font-size: .72rem; box-shadow: 0 3px 8px rgba(60,30,40,.2); white-space: nowrap; display: none; }
.kr-map { position: absolute; top: calc(max(10px, env(safe-area-inset-top)) + 54px); right: max(12px, env(safe-area-inset-right)); width: 150px; height: 118px; border-radius: 16px; background: rgba(255,250,244,.88); box-shadow: 0 6px 18px rgba(60,30,40,.15); }
.kr-warn { position: absolute; left: 50%; bottom: max(64px, calc(env(safe-area-inset-bottom) + 56px)); transform: translateX(-50%); background: #ef5b6f; color: #fff; font-weight: 700; padding: 6px 14px; border-radius: 999px; box-shadow: 0 6px 18px rgba(60,30,40,.25); display: none; animation: kr-warn .35s ease-in-out infinite alternate; white-space: nowrap; }
.kr-warn.on { display: block; }
.kr-warn.comet { background: #5b9cf5; }
@keyframes kr-warn { to { transform: translateX(-50%) scale(1.08); } }
.kr-heart { position: absolute; left: 50%; top: calc(max(10px, env(safe-area-inset-top)) + 84px); transform: translateX(-50%) scale(.6); opacity: 0; transition: opacity .3s, transform .35s cubic-bezier(.2,1.5,.4,1); background: linear-gradient(90deg, #ff8fb1, #ff5f8f); color: #fff; font-weight: 700; padding: 7px 18px 7px 14px; border-radius: 999px; box-shadow: 0 8px 22px rgba(239,91,111,.35); white-space: nowrap; display: flex; align-items: center; gap: 8px; }
.kr-heart.on { opacity: 1; transform: translateX(-50%) scale(1); }
.kr-heart svg { flex: none; }
.kr-panel { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(460px, 92vw); max-height: calc(100vh - 90px); overflow: auto; background: rgba(255,250,244,.97); border-radius: 24px; box-shadow: 0 20px 60px rgba(40,20,30,.3); padding: 14px 18px 16px; pointer-events: auto; display: none; }
.kr-panel.on { display: block; animation: kr-in .3s cubic-bezier(.2,1.3,.4,1); }
@keyframes kr-in { from { transform: translate(-50%, -50%) scale(.9); opacity: 0; } }
.kr-panel h3 { margin: 0 0 2px; font-size: 1.2rem; text-align: center; }
.kr-panel .kr-sub { text-align: center; color: #7a6470; font-size: .82rem; margin-bottom: 8px; }
.kr-panel table { width: 100%; border-collapse: collapse; font-size: .9rem; }
.kr-panel td { padding: 3px 4px; white-space: nowrap; }
.kr-panel tr.me td { background: #fff1d8; }
.kr-panel tr.me td:first-child { border-radius: 10px 0 0 10px; }
.kr-panel tr.me td:last-child { border-radius: 0 10px 10px 0; }
.kr-panel td.pl { font-weight: 700; width: 34px; }
.kr-panel td.nm { font-weight: 600; }
.kr-panel td.nm i { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 6px; vertical-align: 0; }
.kr-panel td.tm, .kr-panel td.pt { text-align: right; color: #6a5662; font-variant-numeric: tabular-nums; }
.kr-panel td.pt b { color: #3b2b3f; }
.kr-panel td.it svg { width: 22px; height: 22px; vertical-align: middle; }
.kr-panel .kr-used { display: flex; gap: 10px; justify-content: center; align-items: center; margin: 10px 0 4px; font-size: .82rem; color: #6a5662; flex-wrap: wrap; }
.kr-panel .kr-used span { display: inline-flex; align-items: center; gap: 2px; }
.kr-panel .kr-used svg { width: 26px; height: 26px; }
.kr-panel .kr-row { display: flex; gap: 10px; justify-content: center; margin-top: 10px; }
.kr-panel button { border: 0; border-radius: 999px; padding: .65em 1.4em; font: 600 1rem var(--font, system-ui); cursor: pointer; background: #ef5b6f; color: #fff; min-height: 44px; }
.kr-panel button.soft { background: #f3e6dc; color: #3b2b3f; }
.kr-panel .kr-wait { text-align: center; font-size: .85rem; color: #7a6470; margin-top: 8px; }
.kr-flash { position: absolute; inset: 0; background: #fff8d8; opacity: 0; transition: opacity .5s; }
.kr-flash.on { opacity: .55; transition: none; }
.kr-look { position: absolute; top: 34%; left: 50%; transform: translateX(-50%); font-weight: 700; color: #fff; text-shadow: 0 2px 6px rgba(0,0,0,.35); display: none; }
.kr-look.on { display: block; }
.kr-help { position: absolute; left: calc(50% - 42px); bottom: max(8px, calc(env(safe-area-inset-bottom) + 4px)); transform: translateX(-50%); max-width: calc(100vw - 440px); min-width: 190px; text-align: center; line-height: 1.25; background: rgba(255,250,244,.94); border-radius: 16px; padding: 6px 14px; font-size: .82rem; box-shadow: 0 6px 18px rgba(60,30,40,.15); white-space: normal; opacity: 0; transition: opacity .4s; }
.kr-help.on { opacity: 1; }
body:not(.touch) .kr-help { display: none; }
body.touch #arena .a-btn[data-b="jump"] { width: 86px; height: 86px; order: 3; background: #5b9cf5; color: #fff; font-size: .92rem; }
body.touch #arena .a-btn[data-b="action"] { width: 72px; height: 72px; order: 2; font-size: .86rem; }
body.touch #arena .a-btn[data-b="back"] { width: 58px; height: 58px; order: 1; font-size: .66rem; line-height: 1.05; }
body.touch #arena .a-btns { gap: 12px; }
@media (max-height: 430px) {
  .kr-map { width: 116px; height: 92px; }
  .kr-item { width: 52px; height: 52px; border-radius: 16px; }
  .kr-item svg { width: 34px; height: 34px; }
  .kr-coins { top: calc(max(10px, env(safe-area-inset-top)) + 11px); left: calc(50% + 34px); height: 28px; font-size: .85rem; }
  .kr-heart { top: calc(max(10px, env(safe-area-inset-top)) + 70px); font-size: .86rem; padding: 5px 14px 5px 10px; }
  .kr-panel { width: min(430px, 56vw); left: max(14px, env(safe-area-inset-left)); transform: translate(0, -50%); padding: 10px 14px 12px; max-height: calc(100vh - 70px); top: calc(50% + 22px); }
  .kr-panel.on { animation: none; }
  .kr-panel h3 { font-size: 1.02rem; }
  .kr-panel .kr-sub { margin-bottom: 4px; font-size: .76rem; }
  .kr-panel table { font-size: .8rem; }
  .kr-panel td { padding: 1px 3px; }
  .kr-panel .kr-used { margin: 6px 0 2px; }
  .kr-panel .kr-used svg { width: 20px; height: 20px; }
  .kr-panel button { padding: .5em 1.1em; font-size: .9rem; min-height: 40px; }
  .kr-warn { bottom: 12px; }
}
`;

const HEART = '<svg width="20" height="18" viewBox="0 0 24 22"><path d="M12 21C4 15 1 11 2 7c1-4 6-6 10-1 4-5 9-3 10 1 1 4-2 8-10 14z" fill="#fff"/></svg>';
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
export const fmt = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}` : `${s.toFixed(2)} s`);

export class KartHud {
  constructor(ctx, sfx) {
    this.ctx = ctx;
    this.sfx = sfx;
    this.ui = K.overlay(
      CSS,
      `<div class="kr-flash"></div>
       <div class="kr-item"><span class="kr-ic"></span><span class="kr-n"></span><span class="kr-k"></span></div>
       <div class="kr-coins"><i></i><span>0</span></div>
       <canvas class="kr-map"></canvas>
       <div class="rr-pop"></div>
       <div class="kr-heart">${HEART}<span></span></div>
       <div class="kr-warn"></div>
       <div class="kr-look">Looking back</div>
       <div class="kr-help"></div>
       <div class="kr-panel"></div>`,
    );
    const $ = (s) => this.ui.$(s);
    this.popEl = K.popper($('.rr-pop'));
    this.itemEl = $('.kr-item');
    this.icEl = $('.kr-ic');
    this.nEl = $('.kr-n');
    this.keyEl = $('.kr-k');
    this.coinEl = $('.kr-coins');
    this.mapCv = $('.kr-map');
    this.warnEl = $('.kr-warn');
    this.heartEl = $('.kr-heart');
    this.panelEl = $('.kr-panel');
    this.flashEl = $('.kr-flash');
    this.lookEl = $('.kr-look');
    this.helpEl = $('.kr-help');
    this.tags = [];
    this.shown = '';
    this.spinT = 0;
    this.warnT = 0;
    this.timers = new Set();
  }

  get touch() {
    return document.body.classList.contains('touch');
  }

  later(fn, ms) {
    const id = setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
  }

  pop(html, color = '#fff', ms = 900) {
    this.popEl(html, color, ms);
  }

  help(text, ms = 4200) {
    this.helpEl.textContent = text;
    this.helpEl.classList.add('on');
    clearTimeout(this.helpTimer);
    this.helpTimer = setTimeout(() => this.helpEl.classList.remove('on'), ms);
  }

  setTags(racers) {
    for (const t of this.tags) t.remove();
    this.tags = [];
    for (const r of racers) {
      if (r.me) continue;
      const el = document.createElement('div');
      el.className = 'kr-tag';
      el.style.background = r.def.tag || r.def.color;
      el.textContent = r.name;
      this.ui.el.appendChild(el);
      r.tag = el;
      this.tags.push(el);
    }
  }

  // The slot: the item, a short roulette spin when a box is picked up, and the count
  slot(me, dt) {
    let key;
    if (me.roulette > 0) {
      this.spinT -= dt;
      if (this.spinT <= 0) {
        this.spinT = 0.06 + (1 - clamp(me.roulette / 1.1, 0, 1)) * 0.12;
        const id = ITEM_IDS[Math.floor(Math.random() * ITEM_IDS.length)];
        this.icEl.innerHTML = ICONS[id];
        this.sfx?.tick();
      }
      key = 'spin';
      if (this.shown !== key) {
        this.shown = key;
        this.itemEl.classList.add('spin');
        this.itemEl.classList.remove('full');
        this.nEl.classList.remove('on');
        this.keyEl.textContent = '';
      }
      return;
    }
    const n = me.item === 'bananas3' ? me.held : me.item === 'rocket3' ? me.count : 0;
    key = `${me.item || ''}|${n}`;
    if (key === this.shown) return;
    const was = this.shown;
    this.shown = key;
    this.itemEl.classList.remove('spin');
    this.icEl.innerHTML = me.item ? ICONS[me.item] : '';
    this.itemEl.classList.toggle('full', !!me.item);
    this.nEl.textContent = n > 1 ? `x${n}` : '';
    this.nEl.classList.toggle('on', n > 1);
    this.keyEl.textContent = me.item ? (this.touch ? 'Tap Item' : 'Press E') : '';
    K.hotButton('action', !!me.item);
    if (me.item && was === 'spin') {
      this.itemEl.classList.add('pop');
      this.later(() => this.itemEl.classList.remove('pop'), 220);
    }
  }

  coins(n) {
    if (n === this.coinN) return;
    this.coinN = n;
    this.coinEl.querySelector('span').textContent = String(n);
    this.coinEl.classList.toggle('max', n >= 10);
  }

  racing(on) {
    for (const el of [this.itemEl, this.coinEl, this.mapCv]) el.style.display = on ? '' : 'none';
    if (!on) {
      this.warn(null);
      for (const t of this.tags) t.style.display = 'none';
    }
  }

  warn(kind) {
    if (!kind) {
      this.warnEl.classList.remove('on');
      return;
    }
    this.warnEl.textContent = kind === 'comet' ? 'A comet is coming!' : 'Heart seeker behind you!';
    this.warnEl.classList.toggle('comet', kind === 'comet');
    this.warnEl.classList.add('on');
    clearTimeout(this.warnTimer);
    this.warnTimer = setTimeout(() => this.warnEl.classList.remove('on'), kind === 'comet' ? 3200 : 2200);
  }

  heart(text) {
    this.heartEl.querySelector('span').textContent = text;
    this.heartEl.classList.add('on');
    clearTimeout(this.heartTimer);
    this.heartTimer = setTimeout(() => this.heartEl.classList.remove('on'), 4200);
  }

  flash() {
    this.flashEl.classList.add('on');
    this.later(() => this.flashEl.classList.remove('on'), 60);
  }

  look(on) {
    this.lookEl.classList.toggle('on', !!on);
  }

  // Mini map with the shortcut and every racer
  map(W, racers) {
    const cv = this.mapCv;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (!w) return;
    const T = W.T;
    if (!this.bounds || this.bounds.W !== W) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < T.N; i++) {
        x0 = Math.min(x0, T.px[i]);
        x1 = Math.max(x1, T.px[i]);
        z0 = Math.min(z0, T.pz[i]);
        z1 = Math.max(z1, T.pz[i]);
      }
      this.bounds = { W, x0, x1, z0, z1 };
    }
    const { x0, x1, z0, z1 } = this.bounds;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const pad = 12;
    const k = Math.min((w - pad * 2) / (x1 - x0), (h - pad * 2) / (z1 - z0));
    const ox = (w - (x1 - x0) * k) / 2;
    const oz = (h - (z1 - z0) * k) / 2;
    const X = (x) => ox + (x - x0) * k;
    const Z = (z) => oz + (z - z0) * k;
    c.lineJoin = 'round';
    c.lineCap = 'round';
    if (W.sc) {
      const P = W.sc.P;
      c.beginPath();
      for (let i = 0; i < P.N; i += 4) (i ? c.lineTo : c.moveTo).call(c, X(P.px[i]), Z(P.pz[i]));
      c.lineTo(X(P.px[P.N - 1]), Z(P.pz[P.N - 1]));
      c.strokeStyle = '#d8c3a5';
      c.lineWidth = 3;
      c.setLineDash([3, 3]);
      c.stroke();
      c.setLineDash([]);
    }
    c.beginPath();
    for (let i = 0; i <= T.N; i += 6) {
      const j = i % T.N;
      if (i === 0) c.moveTo(X(T.px[j]), Z(T.pz[j]));
      else c.lineTo(X(T.px[j]), Z(T.pz[j]));
    }
    c.closePath();
    c.strokeStyle = '#b4aec3';
    c.lineWidth = 7;
    c.stroke();
    c.strokeStyle = '#fffaf4';
    c.lineWidth = 1.5;
    c.stroke();
    const f = T.at(W.START, 0);
    c.fillStyle = '#3b2b3f';
    c.fillRect(X(f.x) - 1, Z(f.z) - 5, 2, 10);
    for (const r of [...racers].sort((a, b) => a.me - b.me)) {
      if (r.ghost) continue;
      c.beginPath();
      c.arc(X(r.x), Z(r.z), r.me ? 5 : 3.6, 0, Math.PI * 2);
      c.fillStyle = r.def.tag || r.def.color;
      c.fill();
      c.lineWidth = r.me ? 2.2 : 1.2;
      c.strokeStyle = '#ffffff';
      c.stroke();
    }
  }

  // Name tags over the other karts
  tagsUpdate(racers, camera, on) {
    const v = new THREE.Vector3();
    for (const r of racers) {
      if (!r.tag) continue;
      const dist = Math.hypot(r.x - camera.position.x, r.z - camera.position.z);
      r.kid.head.getWorldPosition(v);
      v.y += 0.95;
      v.project(camera);
      const show = on && v.z < 1 && dist < 40 && dist > 2.5 && Math.abs(v.x) < 1.1 && r.kart.root.visible;
      r.tag.style.display = show ? 'block' : 'none';
      if (show) {
        r.tag.style.left = `${((v.x + 1) / 2) * 100}%`;
        r.tag.style.top = `${((1 - v.y) / 2) * 100}%`;
        r.tag.style.opacity = String(clamp((40 - dist) / 10, 0, 1));
      }
    }
  }

  // A results or standings table. rows: [{ place, name, color, time, item, points, total, me }]
  panel({ title, sub = '', rows, cols = ['time', 'item'], used = null, button = null, soft = null, wait = '' }) {
    const head = `<h3>${esc(title)}</h3>${sub ? `<div class="kr-sub">${esc(sub)}</div>` : ''}`;
    const body = rows
      .map(
        (r) =>
          `<tr class="${r.me ? 'me' : ''}"><td class="pl">${K.ord(r.place)}</td><td class="nm"><i style="background:${r.color}"></i>${esc(r.name)}</td>${cols
            .map((c) =>
              c === 'time'
                ? `<td class="tm">${r.time != null ? fmt(r.time) : ''}</td>`
                : c === 'item'
                  ? `<td class="it">${r.item ? ICONS[r.item] : ''}</td>`
                  : c === 'points'
                    ? `<td class="pt">+${r.points}</td>`
                    : `<td class="pt"><b>${r.total}</b></td>`,
            )
            .join('')}</tr>`,
      )
      .join('');
    const usedHtml = used && used.length ? `<div class="kr-used">Items you used most: ${used.map(([id, n]) => `<span>${ICONS[id]}x${n}</span>`).join('')}</div>` : used ? '<div class="kr-used">No items used this time</div>' : '';
    const btns = button || soft ? `<div class="kr-row">${soft ? `<button class="soft" data-k="soft">${esc(soft)}</button>` : ''}${button ? `<button data-k="go">${esc(button)}</button>` : ''}</div>` : '';
    this.panelEl.innerHTML = `${head}<table>${body}</table>${usedHtml}${btns}<div class="kr-wait">${esc(wait)}</div>`;
    this.panelEl.classList.add('on');
    return new Promise((resolve) => {
      this.panelDone = resolve;
      this.panelEl.onclick = (e) => {
        const b = e.target.closest('[data-k]');
        if (!b) return;
        this.ctx.sound?.ui?.('tap');
        resolve(b.dataset.k);
      };
    });
  }
  panelWait(text) {
    const el = this.panelEl.querySelector('.kr-wait');
    if (el) el.textContent = text;
  }
  panelOff() {
    this.panelEl.classList.remove('on');
    this.panelEl.onclick = null;
  }

  remove() {
    for (const id of this.timers) clearTimeout(id);
    clearTimeout(this.warnTimer);
    clearTimeout(this.heartTimer);
    clearTimeout(this.helpTimer);
    K.hotButton('action', false);
    this.ui.remove();
  }
}

export { ITEMS };
