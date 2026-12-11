// The big map: tap the minimap to see the whole island, with every weekend stop and town place, where
// Roji, Homama and the car are, and the golden trail. Tap a place to see its name and walk there.
const CSS = `
#bigmap { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: rgba(40, 24, 36, 0.45);
  -webkit-user-select: none; user-select: none; touch-action: none; transition: opacity var(--dur, 200ms) ease-out, visibility 0s; }
#bigmap.hidden { visibility: hidden; opacity: 0; pointer-events: none; transition: opacity var(--dur-fast, 150ms) ease-in, visibility 0s linear var(--dur-fast, 150ms); }
#bigmap .bm-card { transition: scale var(--dur-slow, 250ms) var(--ease-pop, ease-out); }
#bigmap.hidden .bm-card { scale: 0.96; }
#bigmap .bm-card { position: relative; background: var(--paper, #fffaf4); color: var(--ink, #3b2b3f); border-radius: 22px;
  box-shadow: 0 12px 40px rgba(40, 20, 40, 0.3); padding: 12px; max-width: calc(100vw - 24px); max-height: calc(100vh - 24px); }
#bigmap .bm-head { display: flex; align-items: center; gap: 10px; margin: 0 4px 8px 6px; font: 700 1.05rem var(--font, sans-serif); }
#bigmap .bm-head span { flex: 1; }
#bigmap .bm-close { width: 40px; height: 40px; border: 0; border-radius: 50%; background: #f3e8df; color: inherit; display: grid; place-items: center; }
#bigmap canvas { display: block; border-radius: 16px; touch-action: none; }
#bigmap .bm-pop { position: absolute; transform: translate(-50%, calc(-100% - 12px)); background: var(--paper, #fffaf4); color: var(--ink, #3b2b3f);
  border-radius: 14px; box-shadow: 0 6px 18px rgba(40, 20, 40, 0.25); padding: 8px 10px; font: 600 0.9rem var(--font, sans-serif); white-space: nowrap;
  display: flex; align-items: center; gap: 8px; }
#bigmap .bm-pop.hidden { display: none; }
#bigmap .bm-pop button { min-height: 40px; padding: 0 14px; border: 0; border-radius: 20px; background: var(--rose-strong, #d63c57); color: #fff; font: 700 0.85rem var(--font, sans-serif); }
@media (max-height: 520px) {
  #bigmap .bm-card { padding: 8px; }
  #bigmap .bm-head { margin-bottom: 4px; font-size: 0.95rem; }
}
`;

export class BigMap {
  // o: { world, stations, places: () => [{ id, x, z, w, d, color, title }], state: () => ({ me, yaw, other, car, stamps, inside }),
  //      onGo(id) }
  constructor(o) {
    this.o = o;
    const st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);
    const el = document.createElement('div');
    el.id = 'bigmap';
    el.className = 'hidden';
    el.innerHTML = `<div class="bm-card" role="dialog" aria-label="Map of the island"><div class="bm-head"><span>Map of the island</span>
      <button class="bm-close" aria-label="Close the map" title="Close the map"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      <canvas></canvas><div class="bm-pop hidden"><b></b><button type="button">Take me there</button></div></div>`;
    document.body.appendChild(el);
    this.el = el;
    this.cv = el.querySelector('canvas');
    this.pop = el.querySelector('.bm-pop');
    this.picked = null;
    el.querySelector('.bm-close').addEventListener('click', () => this.close());
    el.addEventListener('pointerdown', (e) => {
      if (e.target === el) this.close();
    });
    this.cv.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.tap(e);
    });
    this.pop.querySelector('button').addEventListener('click', () => {
      const id = this.picked?.id;
      this.close();
      if (id) this.o.onGo(id);
    });
    window.addEventListener('keydown', (e) => {
      if (this.open && e.key === 'Escape') {
        e.stopImmediatePropagation();
        this.close();
      }
    }, true);
    window.addEventListener('resize', () => this.open && this.layout());
  }

  get open() {
    return !this.el.classList.contains('hidden');
  }

  show() {
    if (this.o.state().inside) return;
    this.el.classList.remove('hidden');
    if (document.activeElement?.matches?.(':focus-visible')) this.el.querySelector('.bm-close').focus();
    this.picked = null;
    this.pop.classList.add('hidden');
    this.layout();
    this.loop();
  }

  close() {
    if (this.el.contains(document.activeElement)) document.getElementById('minimap')?.focus();
    this.el.classList.add('hidden');
    cancelAnimationFrame(this.raf);
  }

  // Fit the whole island in the space the screen has
  layout() {
    const ol = this.o.world.outline;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of ol) {
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      z0 = Math.min(z0, p.y);
      z1 = Math.max(z1, p.y);
    }
    const pad = 4;
    this.box = { x0: x0 - pad, x1: x1 + pad, z0: z0 - pad, z1: z1 + pad };
    const head = window.innerHeight <= 520 ? 48 : 64;
    const maxW = window.innerWidth - 48;
    const maxH = window.innerHeight - 48 - head;
    const bw = this.box.x1 - this.box.x0;
    const bh = this.box.z1 - this.box.z0;
    this.s = Math.min(maxW / bw, maxH / bh);
    this.w = Math.floor(bw * this.s);
    this.h = Math.floor(bh * this.s);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.dpr = dpr;
    this.cv.width = this.w * dpr;
    this.cv.height = this.h * dpr;
    this.cv.style.width = this.w + 'px';
    this.cv.style.height = this.h + 'px';
    this.base = null; // the fixed island is drawn again at the new size
  }

  P(x, z) {
    return [(x - this.box.x0) * this.s, (z - this.box.z0) * this.s];
  }

  // The things you can tap: every station (weekend stops and town places) at its pad
  spots() {
    const out = [];
    for (const st of this.o.stations) {
      const [x, y] = this.P(st.pad.x, st.pad.z);
      out.push({ id: st.stop.id, x, y, title: st.stop.title || st.stop.id, color: st.unlocked ? st.stop.color || '#21a99a' : '#a9a6bf', locked: !st.unlocked, st });
    }
    return out;
  }

  tap(e) {
    const r = this.cv.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    let best = null;
    let bd = 26 * 26;
    for (const sp of this.spots()) {
      const d = (sp.x - x) ** 2 + (sp.y - y) ** 2;
      if (d < bd) {
        bd = d;
        best = sp;
      }
    }
    this.picked = best;
    if (!best) {
      this.pop.classList.add('hidden');
      return;
    }
    this.pop.querySelector('b').textContent = best.locked ? `${best.title} (locked)` : best.title;
    this.pop.querySelector('button').hidden = best.locked;
    const cr = this.el.querySelector('.bm-card').getBoundingClientRect();
    this.pop.style.left = `${r.left - cr.left + best.x}px`;
    this.pop.style.top = `${r.top - cr.top + best.y}px`;
    this.pop.classList.remove('hidden');
  }

  drawBase() {
    const c = document.createElement('canvas');
    c.width = this.cv.width;
    c.height = this.cv.height;
    const ctx = c.getContext('2d');
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const w = this.o.world;
    ctx.fillStyle = '#7fcad3';
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.fillStyle = '#9ad06a';
    ctx.strokeStyle = '#d9a066';
    ctx.lineWidth = 3;
    ctx.beginPath();
    w.outline.forEach((p, i) => {
      const [x, y] = this.P(p.x, p.y);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    if (w.snow) {
      ctx.save();
      ctx.clip();
      const [sx0, sy0] = this.P(w.snow.x0, w.snow.z0);
      const [sx1, sy1] = this.P(w.snow.x1, w.snow.z1);
      ctx.fillStyle = 'rgba(242,246,251,0.9)';
      ctx.fillRect(sx0, sy0, sx1 - sx0, sy1 - sy0);
      ctx.restore();
    }
    for (const pl of this.o.places()) {
      const [x, y] = this.P(pl.x - pl.w / 2, pl.z - pl.d / 2);
      ctx.fillStyle = pl.color + '55';
      ctx.beginPath();
      ctx.roundRect?.(x, y, pl.w * this.s, pl.d * this.s, 4);
      ctx.fill();
    }
    const line = (pts, style, width, dash = []) => {
      if (!pts?.length) return;
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash(dash);
      ctx.beginPath();
      pts.forEach((p, i) => {
        const [x, y] = this.P(p.x, p.z);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    };
    const k = Math.max(0.6, this.s / 2.5);
    for (const road of w.cityRoads || []) line(road, '#d8d2e2', 5 * k);
    line(w.samples, '#f6e4bd', 3.5 * k);
    line(w.townSamples, '#f6e4bd', 3.5 * k);
    line(w.futureSamples, 'rgba(255,255,255,0.8)', 1.5, [3, 5]);
    const trail = Math.floor(w.trailShown || 0);
    if (trail > 0) line(w.samples.slice(0, trail + 1), '#ffb347', 2.5);
    // Labels where they fit without overlapping, the rest show their name when tapped
    const spots = this.spots();
    const taken = [];
    ctx.font = `600 ${this.s > 3 ? 12 : 11}px Fredoka, sans-serif`; // never under 11 px
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const sp of spots) {
      const tw = ctx.measureText(sp.title).width + 8;
      const box = [sp.x - tw / 2, sp.y + 8, sp.x + tw / 2, sp.y + 22];
      if (box[0] < 2 || box[2] > this.w - 2 || box[3] > this.h - 2) continue;
      if (taken.some((b) => !(box[2] < b[0] || box[0] > b[2] || box[3] < b[1] || box[1] > b[3]))) continue;
      taken.push(box);
      ctx.fillStyle = 'rgba(255,250,244,0.85)';
      ctx.beginPath();
      ctx.roundRect?.(box[0], box[1], tw, 14, 7);
      ctx.fill();
      ctx.fillStyle = '#3b2b3f';
      ctx.fillText(sp.title, sp.x, sp.y + 9);
    }
    this.base = c;
    this.baseKey = trail;
  }

  loop() {
    if (!this.open) return;
    this.raf = requestAnimationFrame(() => this.loop());
    const w = this.o.world;
    if (!this.base || this.baseKey !== Math.floor(w.trailShown || 0)) this.drawBase();
    const ctx = this.cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.base, 0, 0);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const s = this.o.state();
    const t = performance.now() / 1000;
    for (const sp of this.spots()) {
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = s.stamps?.has(sp.id) ? '#ffd166' : '#ffffff';
      ctx.stroke();
      if (this.picked?.id === sp.id) {
        ctx.strokeStyle = '#ef5b6f';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 10, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (s.car) {
      const [cx, cy] = this.P(s.car.x, s.car.z);
      ctx.fillStyle = '#2466d8';
      ctx.fillRect(cx - 5, cy - 4, 10, 8);
    }
    if (s.other) {
      const [ox, oy] = this.P(s.other.x, s.other.z);
      ctx.fillStyle = '#3f7bf0';
      ctx.beginPath();
      ctx.arc(ox, oy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (s.me) {
      const [rx, ry] = this.P(s.me.x, s.me.z);
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(-s.yaw + Math.PI);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#ef5b6f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -9);
      ctx.lineTo(6.5, 6);
      ctx.lineTo(0, 3);
      ctx.lineTo(-6.5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = `rgba(239,91,111,${0.5 + Math.sin(t * 4) * 0.3})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx, ry, 13 + Math.sin(t * 4) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}
