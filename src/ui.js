import { svgIcon, ICONS } from './icons.js';
import { STOPS } from './config.js';
import { avatar } from './games/avatar.js';
import { EMOTES } from './kid.js';
import { helpHtml } from './ui/help.js';
import { Guide, guideNeeded } from './ui/guide.js';
import { sceneSvg } from './ui/scenes.js';
import { bestOf, bestText, starsHtml, starsTotal, loadMemories, photoOf, rememberStamp, rememberPhoto, forgetExcept, stampDate } from './ui/records.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// ------------------------------------------------------------------ notes
const NOTES_KEY = 'roji-weekends-notes-v1';
export function loadNotes() {
  try {
    return JSON.parse(localStorage.getItem(NOTES_KEY) || '{}');
  } catch {
    return {};
  }
}
function saveNote(id, text) {
  const all = loadNotes();
  if (text.trim()) all[id] = { text, updated: Date.now() };
  else delete all[id];
  localStorage.setItem(NOTES_KEY, JSON.stringify(all));
}

// Dance icons on the 24x24 grid (registered into ICONS below so svgIcon can draw them)
const ring = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const DANCE_ICONS = {
  dabke: `${ring(5, 5.5, 2)} ${ring(12, 5.5, 2)} ${ring(19, 5.5, 2)} M5 8.5v5.5 M12 8.5v5.5 M19 8.5v5.5 M5 11h14 M5 14l-1.8 5.5 M5 14l2 3 M12 14l-2 3 M12 14l1.8 5.5 M19 14l-2 3 M19 14l1.8 5.5`,
  slow: `${ring(8, 11, 2.6)} ${ring(16, 11, 2.6)} M3.5 21c0-3 2-4.6 4.5-4.6s4 1 4 1 1.5-1 4-1 4.5 1.6 4.5 4.6 M12 6.6s-2.6-1.6-2.6-3.3a1.4 1.4 0 0 1 2.6-.7 1.4 1.4 0 0 1 2.6.7c0 1.7-2.6 3.3-2.6 3.3z`,
  twirl: 'M12 12a1.2 1.2 0 1 1 1.2 1.2 3.4 3.4 0 1 1 2.2-3 5.6 5.6 0 1 1-8.6-1.2 7.8 7.8 0 1 1 1.6 10.6',
  robot: 'M6.5 8h11A1.5 1.5 0 0 1 19 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 17.5v-8A1.5 1.5 0 0 1 6.5 8z M12 8V5 M12 3.5h.01 M9.5 12.2h.01 M14.5 12.2h.01 M9.5 15.6h5 M2.5 12v3 M21.5 12v3',
  salsa: `${ring(8, 7.5, 3.6)} M10.3 10.3 16 20.5 ${ring(17, 6.2, 3)} M15.2 8.7 12.4 13 M4 15.5l-1.5 1 M5.5 18.5l-1 1.5 M21 12.5l1 1.2`,
  moonwalk: 'M2.5 16.5c3.5 2.2 15.5 2.2 19 0 M6.5 16l1-6.5C7.8 7.4 9.5 6 12 6s4.2 1.4 4.5 3.5l1 6.5 M7.3 12.5c2.8.8 6.6.8 9.4 0',
  hop: `M10.2 9.6 7.7 4.3a1.5 1.5 0 0 1 2.7-1.2l1.6 5.6 M14.4 8.8l1.7-5.7a1.5 1.5 0 0 1 2.7 1.2l-2.5 5.4 ${ring(12.5, 14.6, 5.4)} M10.6 13.9h.01 M14.4 13.9h.01 M11.5 16.6c.7.5 1.3.5 2 0`,
  shimmy: 'M3 8l3-2.2 3 2.2 3-2.2 3 2.2 3-2.2 3 2.2 M3 13l3-2.2 3 2.2 3-2.2 3 2.2 3-2.2 3 2.2 M7 19h10',
  ballet: `${ring(12, 3.8, 2)} M12 6v5.5 M12 8.2 7.5 5 M12 8.2l4.5-3.2 M5.5 13.5c2.4-2.2 10.6-2.2 13 0-2.4 1.6-10.6 1.6-13 0z M11 14.5 10 21 M13.2 14.5l3.3 5.6`,
  jazz: 'M8 13V7.5a1.5 1.5 0 0 1 3 0V11 M11 10V6a1.5 1.5 0 0 1 3 0v4 M14 10.5V7.5a1.5 1.5 0 0 1 3 0V13 M17 11.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-4.8-2.4L4.6 15.6a1.5 1.5 0 0 1 2.3-1.9L8 15 M4 3.5l1.3 1.6 M2.5 8.5h2 M9.5 2v1.8 M20.5 4.5l-1.4 1.3',
  'dance-more': 'M5 5h4v4H5z M15 5h4v4h-4z M5 15h4v4H5z M15 15h4v4h-4z',
};
Object.assign(ICONS, DANCE_ICONS);
// Play together: two phones and a heart, sharing and copying the room link
Object.assign(ICONS, {
  together: 'M4 4.5h4.5A1.5 1.5 0 0 1 10 6v12a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18V6A1.5 1.5 0 0 1 4 4.5z M15.5 4.5H20A1.5 1.5 0 0 1 21.5 6v12a1.5 1.5 0 0 1-1.5 1.5h-4.5A1.5 1.5 0 0 1 14 18V6a1.5 1.5 0 0 1 1.5-1.5z M5.6 16.5h1.3 M17.1 16.5h1.3 M12 13.6s-1.7-1.1-1.7-2.3a.85.85 0 0 1 1.7-.4.85.85 0 0 1 1.7.4c0 1.2-1.7 2.3-1.7 2.3z',
  share: 'M12 3.5v11 M8 7.5l4-4 4 4 M5.5 12v6.5A1.5 1.5 0 0 0 7 20h10a1.5 1.5 0 0 0 1.5-1.5V12',
  copy: 'M9 8.5h9a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H9A1.5 1.5 0 0 1 7.5 19v-9A1.5 1.5 0 0 1 9 8.5z M15.5 8.5V5A1.5 1.5 0 0 0 14 3.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h2.5',
});
const EMOTE_ICONS = { wave: 'hand', dance: 'music', spin: 'spin', cheer: 'star', heart: 'heart', bow: 'smile', ...Object.fromEntries(Object.keys(DANCE_ICONS).map((k) => [k, k])) };
const EMOTE_KEY = (i) => (i < 9 ? String(i + 1) : i === 9 ? '0' : '');
const reduceMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
// Is the focus where a keyboard player put it (not where a click or a tap left it)?
const keyboardFocus = () => !!document.activeElement?.matches?.(':focus-visible');
const clip = (s, n) => (s.length > n ? s.slice(0, n).trimEnd() + '...' : s);
const shortDate = (at) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export class UI {
  constructor(h) {
    this.h = h; // handlers from main.js
    this.card = $('card');
    this.toastEl = $('toast');
    this.journey = $('journey');
    this.count = $('count');
    this.help = $('help');
    this.prompt = $('prompt');
    this.current = null;
    this.skychips = document.querySelector('.skychips');
    this.touch = matchMedia('(pointer: coarse)').matches;
    document.body.classList.toggle('touch', this.touch);
    this.pops = [];

    // Top bar, middle: one pill that says how far the journey is (a pip per weekend, the count, what is
    // next) and opens the list of weekends; a row in the list walks to that stop
    this.weeks = STOPS.filter((s) => s.week);
    $('pips').innerHTML = this.weeks.map((s) => `<i style="--c:${s.color}"></i>`).join('');
    this.pips = Object.fromEntries(this.weeks.map((s, i) => [s.id, $('pips').children[i]]));
    $('weekends').innerHTML = `<div class="pop-head"><b>Weekends</b><span>${this.touch ? 'Tap' : 'Pick'} one to walk there</span></div><div class="wk-list">${this.weeks
      .map((s) => `<button class="wk" data-stop="${s.id}" style="--c:${s.color}"><span class="wk-ic">${svgIcon(s.icon, 18)}</span><span class="wk-t"><small>Weekend ${s.week}</small><b>${esc(s.title)}</b></span><span class="wk-s"></span></button>`)
      .join('')}</div>`;
    this.rows = Object.fromEntries(this.weeks.map((s) => [s.id, $('weekends').querySelector(`[data-stop="${s.id}"]`)]));
    this.popover($('progress'), $('weekends'));
    $('weekends').addEventListener('click', (e) => {
      const b = e.target.closest('[data-stop]');
      if (!b) return;
      this.closeMenus();
      h.onTravel(b.dataset.stop);
    });

    // Top bar, right: Play together, the other character's face, the journey book, and a menu for what
    // is used less (full screen, sound, help; the wardrobe too where the bar is short)
    const label = (id, icon, text, key) => {
      const b = $(id);
      b.innerHTML = `${svgIcon(icon, 20)}<span class="hb-t">${text}</span>${key ? `<kbd>${key}</kbd>` : ''}`;
      b.dataset.tip = key && !this.touch ? `${text} (${key})` : text;
      return b;
    };
    this.soundBtn = $('btn-sound');
    this.soundBtn.addEventListener('click', () => h.onToggleSound());
    label('btn-help', 'help', 'How to play').addEventListener('click', () => this.toggleHelp());
    label('btn-wardrobe', 'shirt', 'Wardrobe', 'C').addEventListener('click', () => h.onWardrobe());
    label('btn-full', 'expand', 'Full screen', 'F').addEventListener('click', () => h.onFullscreen());
    this.canFullscreen = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
    // An iPhone has no full-screen call for a page. Opened from the home screen the game has the whole
    // screen, so there the button shows how to put it there (and is not needed once it is)
    const iphone = /iPhone|iPod/.test(navigator.userAgent);
    const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
    this.homeScreen = !this.canFullscreen && iphone && !standalone;
    if (!this.canFullscreen && !this.homeScreen) $('btn-full').hidden = true;
    label('btn-journal', 'book', 'Journal', 'J').addEventListener('click', () => this.toggleJournal());
    label('btn-more', 'menu', 'Menu');
    $('btn-swap').addEventListener('click', () => h.onSwap());
    this.setOnlineRoom(null);
    $('btn-online').addEventListener('click', () => h.onOnline());
    this.popover($('btn-more'), $('hud-menu'));
    $('hud-menu').addEventListener('click', (e) => e.target.closest('button') && this.closeMenus());
    // The wardrobe button sits in the bar where there is room, and in the menu on phones and narrow windows
    const narrow = matchMedia('(max-width: 900px), (max-height: 520px)');
    const placeWardrobe = () => (narrow.matches ? $('hud-menu').prepend($('btn-wardrobe')) : $('btn-journal').before($('btn-wardrobe')));
    placeWardrobe();
    narrow.addEventListener('change', placeWardrobe);

    // How to play, in this device's words
    this.help.innerHTML = helpHtml(this.touch, this.canFullscreen || this.homeScreen);
    $('help-close').addEventListener('click', () => this.toggleHelp(false));
    this.help.addEventListener('click', (e) => e.target === this.help && this.toggleHelp(false)); // a tap beside it closes it
    // Starting over clears every stamp, so it asks once more before it does
    const reset = $('btn-reset');
    const resetWords = reset.textContent;
    reset.addEventListener('click', () => {
      if (!reset.classList.contains('sure')) {
        reset.classList.add('sure');
        reset.textContent = 'Clear every stamp? Press again';
        clearTimeout(this.resetTimer);
        this.resetTimer = setTimeout(() => this.disarmReset?.(), 4000);
        return;
      }
      this.disarmReset();
      h.onReset();
      forgetExcept(new Set(), STOPS.map((s) => s.id));
      this.journeyKey = null;
      this.toggleHelp(false);
    });
    this.disarmReset = () => {
      clearTimeout(this.resetTimer);
      reset.classList.remove('sure');
      reset.textContent = resetWords;
    };
    $('btn-fullscreen')?.addEventListener('click', () => h.onFullscreen());
    $('btn-tips').addEventListener('click', () => {
      this.toggleHelp(false);
      this.startGuide({ force: true });
    });
    this.guide = new Guide($('guide'), this.touch, {
      probe: () => h.probe?.() || { x: 0, z: 0, air: false },
      onGo: () => this.nextStop && h.onTravel(this.nextStop.id),
    });

    for (const el of [$('hud'), $('dock'), this.card, $('guide'), $('touch'), this.skychips]) if (el) this.dropFocusOnPress(el);
    const toggleMore = this.press(() => this.expandCard(!this.card.classList.contains('open')));
    this.card.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' && e.target.closest('[data-card="more"]')) toggleMore(e);
    });
    this.card.addEventListener('click', (e) => {
      if (e.target.closest('[data-card="more"]')) return this.expandCard(!this.card.classList.contains('open'));
      const b = e.target.closest('[data-act]');
      if (b) h.onAction(b.dataset.act);
    });
    this.prompt.addEventListener('click', () => h.onAction('auto'));

    // Dances, hand holding and scooters: the dock (desktop) and the touch buttons.
    // Desktop: three buttons that say what they are; Dances opens every move in a grid.
    // Phones: the dance button opens the wheel, a two-row grid of every move.
    const dock = $('dock');
    const wheel = Object.entries(EMOTES).filter(([, v]) => v.wheel !== false);
    const tile = ([k, v], i, size) =>
      `<button class="wheel-btn${v.duo ? ' duo' : ''}" data-emote="${k}" title="${esc(v.name)}${v.duo ? ' (for two)' : ''}${EMOTE_KEY(i) ? ` (${EMOTE_KEY(i)})` : ''}">${svgIcon(EMOTE_ICONS[k] || 'music', size)}<span>${esc(v.name)}</span>${v.duo ? `<i>${svgIcon('heart', 10, 3)}</i>` : ''}${EMOTE_KEY(i) ? `<kbd>${EMOTE_KEY(i)}</kbd>` : ''}</button>`;
    dock.innerHTML = `<button class="dock-btn" id="btn-dances" title="Dances (1 to 0)" aria-label="Dances" aria-haspopup="true" aria-expanded="false">${svgIcon('music', 20)}<span>Dances</span>${svgIcon('chevron', 14, 2.8)}</button><span class="dock-sep"></span><button class="dock-btn" id="btn-hands" title="Hold hands (H)" aria-label="Hold hands" aria-pressed="false">${svgIcon('hands', 20)}<span>Hold hands</span><kbd>H</kbd></button><button class="dock-btn" id="btn-scooter" title="Scooters (K)" aria-label="Scooters" aria-pressed="false">${svgIcon('scooter', 20)}<span>Scooters</span><kbd>K</kbd></button>
      <div class="dock-more pop hidden" role="group" aria-label="Dances"><div class="dock-more-head"><b>Dances</b><span>${svgIcon('heart', 12, 3)} for two</span></div><div class="dock-grid">${wheel.map((e, i) => tile(e, i, 20)).join('')}</div></div>`;
    $('emote-wheel').innerHTML = wheel.map((e, i) => tile(e, i, 20)).join('');
    this.popover($('btn-dances'), dock.querySelector('.dock-more'));
    for (const el of [dock, $('emote-wheel')]) {
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-emote]');
        if (b) {
          h.onEmote(b.dataset.emote);
          this.closeMenus();
        }
      });
    }
    // One menu at a time: a press anywhere else closes the open one, and so does Escape (which then goes
    // no further, so the panel under the menu stays)
    window.addEventListener('pointerdown', (e) => {
      if (!e.target.closest?.('.pop, [aria-haspopup], #emote-wheel, #t-emote')) this.closeMenus();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const open = this.pops.find((p) => !p.panel.classList.contains('hidden'));
      if (!this.closeMenus()) return;
      e.stopImmediatePropagation();
      if (open?.panel.contains(document.activeElement)) open.btn.focus();
    });
    const press = (fn) => this.press(fn);
    $('btn-hands').addEventListener('click', () => h.onHands());
    $('btn-scooter').addEventListener('click', () => h.onScooter?.());
    $('t-scooter').innerHTML = svgIcon('scooter', 26);
    $('t-scooter').addEventListener('pointerdown', press(() => h.onScooter?.()));
    $('t-hands').innerHTML = svgIcon('hands', 26);
    $('t-hands').addEventListener('pointerdown', press(() => h.onHands()));
    $('t-emote').innerHTML = svgIcon('music', 26);
    $('t-emote').setAttribute('aria-haspopup', 'true');
    $('t-emote').addEventListener('pointerdown', press(() => this.toggleWheel()));
    $('t-jump').addEventListener('pointerdown', press(() => h.onJump()));
    // (held, it is the car's handbrake: the game asks whether it is down)
    $('t-jump').addEventListener('pointerdown', () => h.onJumpHold?.(true));
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('t-jump').addEventListener(ev, () => h.onJumpHold?.(false));
    $('t-action').addEventListener('pointerdown', press(() => h.onAction('auto')));

    // Panels
    $('journal').addEventListener('click', (e) => {
      if (e.target.id === 'journal') return this.toggleJournal(false); // a tap beside the book closes it
      const b = e.target.closest('[data-j]');
      if (!b) return;
      const [act, id] = b.dataset.j.split(':');
      if (act === 'go') {
        this.toggleJournal(false);
        h.onTravel(id);
      } else if (act === 'notes') this.openNotes(id);
      else if (act === 'close') this.toggleJournal(false);
      else if (act === 'next') this.turnTo(this.spread + 1);
      else if (act === 'prev') this.turnTo(this.spread - 1);
      else if (act === 'page') this.turnTo(Math.floor(Number(id) / 2));
    });
    // Arrow keys and swipes turn the pages
    window.addEventListener('keydown', (e) => {
      if ($('journal').classList.contains('hidden') || !$('notes').classList.contains('hidden')) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') this.turnTo(this.spread + 1);
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') this.turnTo(this.spread - 1);
      else if (e.key === 'Home') this.turnTo(1);
      else return;
      e.preventDefault();
    });
    // A swipe may start anywhere on the pages, buttons included: most of a page is a button (the contents
    // rows, the note, Go there), and a drag of 50 px off a button never counts as a press of it anyway.
    let swipe = null;
    $('journal').addEventListener('pointerdown', (e) => (swipe = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY }));
    $('journal').addEventListener('pointermove', (e) => {
      if (!swipe) return;
      swipe.lx = e.clientX;
      swipe.ly = e.clientY;
    });
    const endSwipe = () => {
      if (!swipe) return;
      const dx = swipe.lx - swipe.x;
      const dy = swipe.ly - swipe.y;
      swipe = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) this.turnTo(this.spread + (dx < 0 ? 1 : -1));
    };
    $('journal').addEventListener('pointerup', endSwipe);
    $('journal').addEventListener('pointercancel', endSwipe);
    $('notes').addEventListener('click', (e) => {
      if (e.target.id === 'notes' || e.target.closest('[data-n="close"]')) this.closeNotes();
    });
    $('games-menu').addEventListener('click', (e) => {
      const b = e.target.closest('[data-g]');
      if (e.target.id === 'games-menu' || b?.dataset.g === 'close') return this.closeGames();
      if (b) {
        this.closeGames();
        h.onPlay(b.dataset.g);
      }
    });
    // Tab stays inside an open window (the book, notes, games, play together), so a keyboard player does
    // not wander off under it
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const top = ['notes', 'games-menu', 'online', 'journal'].map($).find((el) => !el.classList.contains('hidden'));
      if (!top) return;
      const stops = [...top.querySelectorAll('button, textarea, input, select, a[href]')].filter((el) => !el.disabled && el.getClientRects().length);
      if (!stops.length) return;
      const at = stops.indexOf(document.activeElement);
      if (at >= 0 && !(e.shiftKey ? at === 0 : at === stops.length - 1)) return;
      e.preventDefault();
      stops[e.shiftKey ? stops.length - 1 : 0].focus();
    });
  }

  // Touch buttons act on touch-down. The click the browser sends when the finger lifts would land on
  // whatever that press just opened (a choice card, a panel), so it is swallowed.
  press(fn) {
    return (e) => {
      e.preventDefault();
      const t = performance.now();
      const eat = (ev) => {
        window.removeEventListener('click', eat, true);
        if (performance.now() - t < 800) {
          ev.stopPropagation();
          ev.preventDefault();
        }
      };
      window.addEventListener('click', eat, true);
      setTimeout(() => window.removeEventListener('click', eat, true), 900);
      fn();
    };
  }

  // A press of the mouse or a finger leaves no keyboard focus behind on a HUD button: otherwise the
  // next Space or Enter would press that button again instead of jumping or doing what is in front.
  dropFocusOnPress(root) {
    root.addEventListener('click', (e) => {
      if (e.detail === 0) return; // the keyboard's own click: the focus belongs where it is
      const b = e.target.closest('button');
      if (b && b === document.activeElement && !b.closest('.pop, #journal, #notes, #games-menu, #online, #help, #wardrobe')) b.blur();
    });
  }

  // A small menu that drops from a button (the weekends, the menu, the dances). Opened with the keyboard,
  // the focus goes to its first item.
  popover(btn, panel) {
    const set = (on, focus) => {
      if (on) this.closeMenus();
      panel.classList.toggle('hidden', !on);
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-expanded', String(on));
      if (on && focus) panel.querySelector('button')?.focus();
    };
    btn.addEventListener('click', (e) => set(panel.classList.contains('hidden'), e.detail === 0));
    this.pops.push({ btn, panel, set });
  }

  // Close whatever menu is open; true when one was
  closeMenus() {
    let any = false;
    for (const p of this.pops) {
      if (p.panel.classList.contains('hidden')) continue;
      p.set(false);
      any = true;
    }
    if (!$('emote-wheel').classList.contains('hidden')) {
      this.toggleWheel(false);
      any = true;
    }
    return any;
  }

  toggleWheel(force) {
    const el = $('emote-wheel');
    const show = force ?? el.classList.contains('hidden');
    if (show) this.closeMenus();
    el.classList.toggle('hidden', !show);
    document.body.classList.toggle('wheel-open', show);
    $('t-emote').classList.toggle('on', show);
    $('t-emote').setAttribute('aria-expanded', String(show));
  }

  // Asked every frame: the six panels are looked at again only after one of them changed its classes
  get panelOpen() {
    if (!this.panelEls) {
      this.panelEls = ['journal', 'wardrobe', 'notes', 'games-menu', 'help', 'online'].map($);
      this.panelStale = true;
      const mo = new MutationObserver(() => (this.panelStale = true));
      for (const el of this.panelEls) mo.observe(el, { attributes: true, attributeFilter: ['class'] });
      this.panelWatch = mo;
    }
    // (a change made this very moment has not reached the observer yet: take what is waiting first)
    if (this.panelWatch.takeRecords().length) this.panelStale = true;
    if (this.panelStale) {
      this.panelStale = false;
      this.panelIsOpen = this.panelEls.some((el) => !el.classList.contains('hidden'));
    }
    return this.panelIsOpen;
  }

  closePanels() {
    this.toggleJournal(false);
    this.closeNotes();
    this.closeGames();
    this.toggleHelp(false);
    $('online').classList.add('hidden');
    this.closeMenus();
  }

  // Escape: close only what is on top (a menu, then notes, games, play together, help, the book)
  closeTop() {
    if (this.closeMenus()) return true;
    if (!$('notes').classList.contains('hidden')) this.closeNotes();
    else if (!$('games-menu').classList.contains('hidden')) this.closeGames();
    else if (!$('online').classList.contains('hidden')) $('online').classList.add('hidden');
    else if (!this.help.classList.contains('hidden')) this.toggleHelp(false);
    else if (!$('journal').classList.contains('hidden')) this.toggleJournal(false);
    else {
      // Nothing open: let go of a focused button, so the keys go back to the game
      if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
      return false;
    }
    return true;
  }

  setSound(muted) {
    this.soundBtn.innerHTML = `${svgIcon(muted ? 'mute' : 'sound', 20)}<span class="hb-t">${muted ? 'Sound is off' : 'Sound is on'}</span>${this.touch ? '' : '<kbd>M</kbd>'}`;
    this.soundBtn.setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
    this.soundBtn.setAttribute('aria-pressed', String(!muted));
  }

  setPlayer(me, other) {
    this.meName = me.name;
    $('btn-swap').innerHTML = `${avatar(other, 34)}<i class="hb-swap">${svgIcon('swap', 11, 3)}</i>`;
    $('btn-swap').dataset.tip = this.touch ? `Play as ${other.name}` : `Play as ${other.name} (Tab)`;
    $('btn-swap').setAttribute('aria-label', `Play as ${other.name}`);
    $('brand-me').innerHTML = avatar(me, 34);
    $('brand-who').textContent = `Playing as ${me.name}`;
  }

  setHands(on) {
    $('btn-hands').classList.toggle('on', on);
    $('btn-hands').setAttribute('aria-pressed', String(on));
    $('t-hands').classList.toggle('on', on);
  }

  setScooter(on) {
    $('btn-scooter').classList.toggle('on', on);
    $('btn-scooter').setAttribute('aria-pressed', String(on));
    $('t-scooter').classList.toggle('on', on);
    document.body.classList.toggle('scooting', on);
  }

  toggleHelp(force) {
    const show = force ?? this.help.classList.contains('hidden');
    if (!show) this.disarmReset?.();
    else if (this.help.classList.contains('hidden')) this.closePanels();
    const byKeys = keyboardFocus();
    if (!show && this.help.contains(document.activeElement)) document.activeElement.blur();
    this.help.classList.toggle('hidden', !show);
    $('btn-help').setAttribute('aria-expanded', String(show));
    if (show && byKeys) $('help-close').focus();
  }

  // ---------------------------------------------------------------- first steps
  // The guide for a new player (src/ui/guide.js). Returns false when it is not needed, so the caller can
  // greet a returning player instead.
  startGuide({ force = false } = {}) {
    if (!force && !guideNeeded()) return false;
    this.guide.start();
    return true;
  }

  // The words that greet a returning player
  welcome(greeting, name) {
    const n = this.nextStop;
    return `${esc(greeting)}, ${esc(name)}! ${n ? `Explore the town, or follow the path to <b>Weekend ${n.week}</b>.` : 'Every weekend is stamped. The town is yours to explore.'}`;
  }

  // ---------------------------------------------------------------- journey
  // Called often by the game loop: the bar is only touched when something changed
  updateJourney(stations, stamps, nearId) {
    let key = nearId || '';
    for (const st of stations) if (st.stop.week) key += `|${st.unlocked ? 1 : 0}${stamps.has(st.stop.id) ? 1 : 0}`;
    if (key === this.journeyKey) return;
    this.journeyKey = key;
    let n = 0;
    let total = 0;
    let next = null;
    for (const st of stations) {
      const s = st.stop;
      const pip = this.pips[s.id];
      if (!pip) continue;
      if (st.unlocked) total++;
      const stamped = stamps.has(s.id);
      if (stamped) n++;
      const isNext = !next && st.unlocked && !stamped;
      if (isNext) next = s;
      const row = this.rows[s.id];
      for (const el of [pip, row]) {
        el.classList.toggle('stamped', stamped);
        el.classList.toggle('locked', !st.unlocked);
        el.classList.toggle('next', isNext);
        el.classList.toggle('here', nearId === s.id);
      }
      row.querySelector('.wk-ic').innerHTML = svgIcon(!st.unlocked ? 'lock' : stamped ? 'check' : s.icon, 18, stamped ? 3 : 2.2);
      row.querySelector('.wk-t b').textContent = st.unlocked ? s.title : st.label || 'Coming soon'; // a locked weekend says when it opens
      row.querySelector('.wk-s').textContent = nearId === s.id ? 'You are here' : !st.unlocked ? '' : stamped ? 'Stamped' : isNext ? 'Next' : '';
    }
    this.nextStop = next;
    this.count.innerHTML = `<b>${n}</b> of ${total}<span class="pr-w"> stamps</span>`;
    $('next').innerHTML = next ? `Next<span class="pr-w">:</span> <b>Weekend ${next.week}</b><span class="pr-w2"> ${esc(next.title)}</span>` : total ? '<b>All stamped</b>' : '';
    $('progress').setAttribute('aria-label', `${n} of ${total} stamps. ${next ? `Next: Weekend ${next.week}, ${next.title}. ` : ''}Show all weekends`);
    forgetExcept(stamps, STOPS.map((s) => s.id)); // a stamp taken off takes its date and photo with it
  }

  popChip(id) {
    if (reduceMotion()) return;
    this.pips[id]?.animate([{ transform: 'scale(2.4)' }, { transform: 'scale(0.8)' }, { transform: 'scale(1)' }], { duration: 520, easing: 'cubic-bezier(.2,1.6,.4,1)' });
    $('progress').animate([{ transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 360, easing: 'ease-out' });
  }

  // ---------------------------------------------------------------- station card
  // o: { stamped, nextStop, games: [{id,title}], ride, inside }
  // Phones in landscape show it compact: the title, the main action and a More button that opens the rest
  // (the story, the note, the other actions). Wide screens show it whole.
  showCard(station, o) {
    const stop = station.stop;
    const notes = loadNotes();
    const key = [stop.id, o.stamped, station.unlocked, !!notes[stop.id], this.meName, o.games.length, o.insideLocked].join(':');
    if (this.current === key && !this.card.classList.contains('hidden')) return;
    const sameStop = this.cardStop === stop.id && !this.card.classList.contains('hidden');
    this.current = key;
    this.cardStop = stop.id;
    const eyebrow = stop.week ? `Weekend ${stop.week}` : stop.tag;
    const btns = [];
    if (stop.kind === 'start') {
      btns.push(`<button class="btn primary" data-act="inside">${svgIcon('door', 18)} Go inside</button>`);
      btns.push(`<button class="btn" data-act="travel-next">Show me the way ${svgIcon('arrow', 18)}</button>`);
    } else if (stop.week && !station.unlocked) {
      btns.push(`<div class="soon">${svgIcon('lock', 18)} ${esc(station.label)}</div>`);
    } else if (stop.week && !o.stamped) {
      btns.push(`<button class="btn primary" data-act="stamp">${svgIcon('stamp', 18)} Collect the stamp <kbd>E</kbd></button>`);
    } else if (stop.week && o.nextStop) {
      btns.push(`<button class="btn" data-act="travel-next">Walk to ${o.nextStop.week ? 'Weekend ' + o.nextStop.week : esc(o.nextStop.title)} ${svgIcon('arrow', 18)}</button>`);
    }
    if (o.inside && stop.kind !== 'start') btns.push(`<button class="btn ${o.insideLocked ? '' : 'primary'}" data-act="enter">${svgIcon(o.insideLocked ? 'lock' : 'door', 18)} ${esc(o.insideLocked || 'Go inside')}</button>`);
    if (o.ride) btns.push(`<button class="btn primary" data-act="ride">${svgIcon('horse', 18)} Ride the pony</button>`);
    // A story (Side by Side) is not one more minigame: it goes first, so the compact card on a phone
    // shows it beside the place's name instead of keeping it behind More, and it says what it is
    const story = (station.unlocked || stop.kind) && o.games.find((g) => g.story);
    if (story) {
      if (btns[0]) btns[0] = btns[0].replace('class="btn primary"', 'class="btn"'); // one filled button a card
      btns.unshift(`<button class="btn primary story" data-act="game:${story.id}">${svgIcon('game', 18)} <span class="story-t">${esc(story.title)}<small>${esc(story.tagline)}</small></span></button>`);
      o = { ...o, games: o.games.filter((g) => g !== story) };
    }
    if (station.unlocked || stop.kind) {
      if (o.games.length === 1) btns.push(`<button class="btn game" data-act="game:${o.games[0].id}">${svgIcon('game', 18)} ${esc(o.games[0].title)} ${starsHtml(o.games[0].id)}</button>`);
      else if (o.games.length > 1) btns.push(`<button class="btn game" data-act="games">${svgIcon('game', 18)} Play games <span class="pill">${o.games.length}</span> ${starsTotal(o.games.map((g) => g.id))}</button>`);
    }
    btns.push(`<button class="btn icon ${notes[stop.id] ? 'has' : ''}" data-act="notes" title="Notes" aria-label="Notes">${svgIcon('note', 18)}<span class="btn-t">${notes[stop.id] ? 'Read the note' : 'Write a note'}</span></button>`);
    if (stop.week && o.stamped) btns.push(`<button class="btn ghost" data-act="unstamp" title="Take the stamp off">Unstamp</button>`);
    this.card.style.setProperty('--c', station.unlocked ? stop.color : '#8f8ab0');
    const note = notes[stop.id]?.text;
    // The first button is the main action. The compact card shows it beside the title; the full card
    // shows it first in the row of actions (`main` marks the copy that the compact card leaves out).
    const main = btns[0];
    const rest = btns.slice(1);
    this.card.innerHTML = `
      <div class="card-band">${svgIcon(stop.icon, 26)}</div>
      <div class="card-body">
        <div class="card-head">
          <div class="card-titles"><div class="eyebrow">${esc(eyebrow)}<span class="tag">${stop.week ? esc(station.label) : ''}</span></div>
          <h2>${esc(stop.title)}</h2></div>
          <div class="card-main">${main}</div>
          <button class="card-more" data-card="more" aria-expanded="false" aria-label="More about ${esc(stop.title)}" title="More">${svgIcon('chevron', 20, 2.8)}</button>
        </div>
        <div class="card-extra">
          <p>${esc(stop.text.replace('{name}', this.meName || 'Roji'))}</p>
          ${note ? `<p class="note-preview">${svgIcon('note', 14)} ${esc(note.length > 90 ? note.slice(0, 90) + '...' : note)}</p>` : ''}
          <div class="card-actions"><span class="main">${main}</span>${rest.join('')}</div>
        </div>
      </div>
      <div class="stamp-mark ${o.stamped ? 'on' : ''}"><span>${svgIcon('heart', 22)}</span><b>Stamped</b></div>`;
    this.expandCard(sameStop && this.card.classList.contains('open'));
    this.card.classList.remove('hidden');
    document.body.classList.add('card-open');
    // A stop stamped before the book kept photos: take its picture on this visit
    if (o.stamped && stop.week && !photoOf(stop.id)) this.takePhoto(stop.id, 1500);
  }

  // The compact card opened up (phones): the story, the note and the other actions
  expandCard(on) {
    this.card.classList.toggle('open', on);
    this.card.querySelector('.card-more')?.setAttribute('aria-expanded', String(on));
  }

  refreshCard() {
    this.current = null;
  }

  // The stamp lands on the card: the book remembers the day, and keeps a photo of the cheer that follows
  stampCard() {
    if (this.cardStop) {
      rememberStamp(this.cardStop);
      this.takePhoto(this.cardStop, 550);
    }
    const mark = this.card.querySelector('.stamp-mark');
    if (!mark) return;
    mark.classList.add('on');
    if (reduceMotion()) return;
    mark.animate([{ transform: 'rotate(-14deg) scale(2.4)', opacity: 0 }, { transform: 'rotate(-14deg) scale(0.92)', opacity: 1, offset: 0.7 }, { transform: 'rotate(-14deg) scale(1)', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.3,1.4,.5,1)' });
  }

  // A small photo of the 3D view for the journey book, a moment from now, if the player is still there
  takePhoto(id, delay) {
    clearTimeout(this.photoTimer);
    this.photoTimer = setTimeout(() => {
      if (this.cardStop !== id || this.card.classList.contains('hidden') || this.panelOpen) return;
      const canvas = this.h.snapshot?.();
      if (canvas && rememberPhoto(id, canvas)) this.renderJournal();
    }, delay);
  }

  shakeCard() {
    if (reduceMotion()) return;
    this.card.animate([{ marginLeft: '0' }, { marginLeft: '-8px' }, { marginLeft: '8px' }, { marginLeft: '-5px' }, { marginLeft: '0' }], { duration: 320 });
  }

  // The Play together button: its words on wide screens, the room code while in a room
  setOnlineRoom(code) {
    const b = $('btn-online');
    b.innerHTML = `${svgIcon('together', 22)}<span class="ol-btn-t">${code ? esc(code) : 'Play together'}</span>`;
    b.classList.toggle('in-room', !!code);
    b.setAttribute('aria-label', code ? `Room ${code}` : 'Play together');
    b.dataset.tip = code ? `Room ${code}: who is here, the code and the link` : 'Play together on two devices';
  }

  hideCard() {
    if (this.card.classList.contains('hidden')) return;
    this.current = null;
    this.cardStop = null;
    this.card.classList.add('hidden');
    document.body.classList.remove('card-open');
  }

  // Context prompt for hotspots (car, pony, door, sofa...)
  setPrompt(label, icon = 'arrow') {
    if (!label) {
      if (this.promptLabel === null) return; // already hidden: nothing to tell the page, every frame
      this.prompt.classList.add('hidden');
      this.promptLabel = null;
    } else if (label !== this.promptLabel) {
      this.promptLabel = label;
      this.prompt.innerHTML = `<kbd>E</kbd>${svgIcon(icon, 18)}<span>${esc(label)}</span>`;
      this.prompt.classList.remove('hidden');
    }
  }

  // The big touch button shows what it will do
  setActionLabel(label) {
    if (this.actionLabel === (label || '')) return; // every frame: compared here, not read back from the page
    this.actionLabel = label || '';
    const b = $('t-action');
    b.dataset.label = label || '';
    b.innerHTML = `<b>A</b><span>${esc(label || '')}</span>`;
    b.classList.toggle('idle', !label);
    b.setAttribute('aria-label', label ? `Action: ${label}` : 'Action');
  }

  // Full screen on an iPhone: the three steps that put the game on the home screen
  showHomeScreen() {
    if ($('a2hs')) return;
    const el = document.createElement('div');
    el.id = 'a2hs';
    el.innerHTML = `<div role="dialog" aria-modal="true" aria-label="Full screen on iPhone">
      <b>Full screen on iPhone</b>
      <ol>
        <li>Tap ${svgIcon('share', 18)} <b>Share</b> in Safari</li>
        <li>Choose <b>Add to Home Screen</b></li>
        <li>Open <b>Roji World</b> from its new icon</li>
      </ol>
      <p>It opens with no browser bars. Progress is kept apart there: to bring yours along, start a room in Play together here and join it from the new icon.</p>
      <button type="button">Got it</button></div>`;
    el.addEventListener('click', (e) => (e.target === el || e.target.closest('button')) && el.remove());
    document.body.appendChild(el);
  }

  toast(html, ms = 3600) {
    this.toastEl.innerHTML = html;
    this.toastEl.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove('on'), ms);
  }

  // ---------------------------------------------------------------- journey book
  // A scrapbook that opens from its cover and turns its pages: the title page with the stamp card and the
  // contents, one page per weekend (a photo of the place, the stamp and its date, the story, your note and
  // the best results of its games), the places you visit, and an ending.
  // Pages come in spreads: spread n shows pages 2n (left) and 2n + 1 (right); spread 0 is the closed cover.
  toggleJournal(force) {
    const el = $('journal');
    const show = force ?? el.classList.contains('hidden');
    if (show === !el.classList.contains('hidden')) return;
    document.body.classList.toggle('journal-open', show);
    $('btn-journal').setAttribute('aria-expanded', String(show));
    if (show) {
      this.closeMenus();
      this.toggleHelp(false);
      const byKeys = keyboardFocus();
      el.classList.remove('hidden', 'closing');
      this.pages = this.bookPages();
      this.spread = 0;
      this.showSpread();
      requestAnimationFrame(() => this.turnTo(this.lastSpread || 1));
      if (byKeys) el.querySelector('.bk-close').focus();
    } else {
      this.lastSpread = Math.max(1, this.spread || 1);
      clearTimeout(this.flipTimer);
      this.flipping = false;
      if (el.contains(document.activeElement)) $('btn-journal').focus();
      el.classList.add('closing');
      setTimeout(() => el.classList.contains('closing') && el.classList.add('hidden'), 220);
    }
  }

  // Called when something in the book changed (a note, a stamp): redraw the open spread
  renderJournal() {
    if ($('journal').classList.contains('hidden') || this.flipping) return;
    this.pages = this.bookPages();
    this.showSpread();
  }

  get spreads() {
    return Math.ceil(this.pages.length / 2);
  }

  bookPages() {
    const { stations, stamps, gamesAt, looks } = this.h.journalData();
    const notes = loadNotes();
    const mem = loadMemories();
    const bests = (games) => games.map((g) => ({ title: g.title, best: bestOf(g.id) })).filter((b) => b.best);
    const weeks = stations.filter((st) => st.stop.week).sort((a, b) => a.stop.week - b.stop.week);
    const places = stations.filter((st) => !st.stop.week);
    const got = weeks.filter((st) => stamps.has(st.stop.id)).length;
    const total = weeks.filter((st) => !st.stop.locked).length;
    const pages = [{ kind: 'empty' }, { kind: 'cover', got, total }];
    const weekPages = weeks.map((st) => {
      const id = st.stop.id;
      const games = gamesAt(id);
      const stamped = stamps.has(id);
      return { kind: 'week', st, stamped, games, bests: bests(games), note: notes[id]?.text, at: stamped ? mem[id]?.at : null, photo: stamped ? photoOf(id) : null };
    });
    pages.push({ kind: 'titlepage', got, total, looks, weeks: weekPages, notes: Object.keys(notes).length, bests: weekPages.reduce((n, p) => n + p.bests.length, 0) });
    const contentsAt = pages.push({ kind: 'contents' }) - 1;
    pages.push(...weekPages);
    const firstPlace = pages.length;
    const per = window.innerHeight > 620 ? 6 : 4; // tall pages hold more places
    for (let i = 0; i < places.length; i += per) pages.push({ kind: 'places', list: places.slice(i, i + per).map((st) => ({ st, games: gamesAt(st.stop.id), best: bests(gamesAt(st.stop.id))[0], note: notes[st.stop.id]?.text })), first: i === 0 });
    const endAt = pages.push({ kind: 'end', looks }) - 1;
    if (pages.length % 2) pages.push({ kind: 'blank' });
    const contents = pages[contentsAt];
    contents.weeks = weeks.map((st, i) => ({ st, page: contentsAt + 1 + i, stamped: stamps.has(st.stop.id) }));
    contents.places = firstPlace;
    contents.end = endAt;
    return pages;
  }

  pageHtml(i) {
    const pg = this.pages[i];
    if (!pg || pg.kind === 'empty') return '';
    const num = i >= 3 && pg.kind !== 'blank' && pg.kind !== 'cover' ? `<span class="pg-num">${i - 2}</span>` : '';
    const side = i % 2 ? 'right' : 'left';
    const last = Math.floor(i / 2) >= this.spreads - 1;
    const turn =
      pg.kind === 'cover'
        ? ''
        : side === 'right' && !last
          ? `<button class="pg-turn next" data-j="next:" aria-label="Next page" title="Next page">${svgIcon('arrow', 18)}</button>`
          : side === 'left' && i > 2
            ? `<button class="pg-turn prev" data-j="prev:" aria-label="Previous page" title="Previous page">${svgIcon('arrow', 18)}</button>`
            : '';
    return `<div class="pg-in pg-${pg.kind}">${this.pageBody(pg)}</div>${num}${turn}`;
  }

  pageBody(pg) {
    const stampSvg = (st, stamped) => {
      const s = st.stop;
      const id = `ring-${s.id}`;
      if (s.locked) return `<div class="seal locked">${svgIcon('lock', 30)}<small>Coming soon</small></div>`;
      if (!stamped) return `<div class="seal empty"><small>Stamp<br />here</small></div>`;
      const ring = `WEEKEND ${s.week} \u2022 ${s.title.toUpperCase()} \u2022 `;
      return `<svg class="seal stamped" viewBox="0 0 120 120" style="--c:${s.color}" role="img" aria-label="Stamp collected">
        <defs><path id="${id}" d="M60 60 m-41 0 a41 41 0 1 1 82 0 a41 41 0 1 1 -82 0" /></defs>
        <circle cx="60" cy="60" r="55" fill="none" stroke="currentColor" stroke-width="4" />
        <circle cx="60" cy="60" r="31" fill="none" stroke="currentColor" stroke-width="2.5" />
        <text font-size="11.5" font-weight="700" letter-spacing="1.2" fill="currentColor"><textPath href="#${id}" textLength="252">${esc(ring)}</textPath></text>
        <g transform="translate(46 44) scale(1.15)" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[s.icon] || ICONS.star}" /></g>
      </svg>`;
    };
    switch (pg.kind) {
      case 'cover':
        return `<div class="cv-frame"><div class="cv-corner a"></div><div class="cv-corner b"></div><div class="cv-corner c"></div><div class="cv-corner d"></div>
          <div class="cv-heart">${svgIcon('heart', 34)}</div><div class="cv-title">Our Journey</div><div class="cv-sub">Roji &amp; Homama</div>
          <div class="cv-stamps">${pg.got} of ${pg.total} stamps</div></div>`;
      case 'titlepage': {
        const open = pg.weeks.filter((w) => !w.st.stop.locked);
        const more = [pg.notes ? `${pg.notes} ${pg.notes === 1 ? 'note' : 'notes'}` : '', pg.bests ? `${pg.bests} game ${pg.bests === 1 ? 'record' : 'records'}` : ''].filter(Boolean);
        return `<div class="tt-kicker">This book belongs to</div>
          <div class="tt-pair">${avatar(pg.looks.roji, 72)}<span class="tt-amp">${svgIcon('heart', 22)}</span>${avatar(pg.looks.homama, 72)}</div>
          <div class="tt-names">Roji &amp; Homama</div>
          <p class="tt-line">One weekend at a time. Every stop on the island path is a little adventure, and every adventure gets a stamp in this book.</p>
          <ol class="tt-card" aria-label="Stamp card">${open
            .map((w) => {
              const s = w.st.stop;
              return `<li class="${w.stamped ? 'on' : ''}" style="--c:${s.color}"><span class="tt-dot">${svgIcon(w.stamped ? 'check' : s.icon, 16, w.stamped ? 3 : 2.2)}</span><small>${w.stamped ? (w.at ? shortDate(w.at) : 'Stamped') : `Week ${s.week}`}</small></li>`;
            })
            .join('')}</ol>
          <div class="tt-count">${pg.got} of ${pg.total} weekends stamped${more.length ? ` \u2022 ${more.join(' \u2022 ')}` : ''}</div>`;
      }
      case 'contents':
        return `<h4 class="pg-h">Contents</h4><ol class="toc">${pg.weeks
          .map(({ st, page, stamped }) => `<li><button data-j="page:${page}" style="--c:${st.stop.color}"><span class="toc-ic ${stamped ? 'on' : st.stop.locked ? 'lock' : ''}">${svgIcon(stamped ? 'check' : st.stop.locked ? 'lock' : st.stop.icon, 13)}</span><span class="toc-t"><small>Weekend ${st.stop.week}</small>${esc(st.stop.locked ? 'Coming soon' : st.stop.title)}</span><span class="toc-dots"></span><span class="toc-n">${page - 2}</span></button></li>`)
          .join('')}
          <li><button data-j="page:${pg.places}"><span class="toc-ic">${svgIcon('home', 13)}</span><span class="toc-t"><small>And more</small>Places we love</span><span class="toc-dots"></span><span class="toc-n">${pg.places - 2}</span></button></li>
          <li><button data-j="page:${pg.end}"><span class="toc-ic">${svgIcon('heart', 13)}</span><span class="toc-t"><small>The end?</small>To be continued</span><span class="toc-dots"></span><span class="toc-n">${pg.end - 2}</span></button></li></ol>`;
      case 'week': {
        const s = pg.st.stop;
        const locked = s.locked;
        const picture = locked ? sceneSvg('locked') : pg.photo ? `<img src="${pg.photo}" alt="Roji and Homama at ${esc(s.title)}" draggable="false" />` : sceneSvg(s.id) || svgIcon(s.icon, 54);
        const note = locked
          ? ''
          : pg.note
            ? `<button class="pg-note" data-j="notes:${s.id}" aria-label="Edit the note" title="Edit the note"><span>${esc(clip(pg.note, 170))}</span></button>`
            : `<button class="pg-note empty" data-j="notes:${s.id}">${svgIcon('note', 14)}<span>Write a memory of this day</span></button>`;
        const games = pg.bests.length
          ? `<ul class="pg-bests">${pg.bests.map((b) => `<li>${svgIcon('trophy', 14)}<b>${esc(b.title)}</b><span>${esc(b.best)}</span></li>`).join('')}</ul>`
          : pg.games.length
            ? `<p class="pg-games">${svgIcon('game', 14)}<span>${pg.games.map((g) => esc(g.title)).join(', ')}</span></p>`
            : '';
        return `<div class="pg-head"><div class="pg-kicker" style="--c:${s.color}">Weekend ${s.week}<span>${esc(locked ? 'A secret for now' : s.tag || '')}</span></div>
          <h4 class="pg-title">${esc(locked ? 'Coming soon' : s.title)}</h4></div>
          <div class="pg-art">
            <figure class="polaroid ${locked ? 'locked' : ''}" style="--c:${locked ? '#a9a6bf' : s.color}"><span class="tape"></span><div class="ph">${picture}</div></figure>
            <div class="pg-seal">${stampSvg(pg.st, pg.stamped)}${pg.at ? `<time>${stampDate(pg.at)}</time>` : ''}</div>
          </div>
          <div class="pg-story"><p class="pg-text">${esc(locked ? 'This page fills in when the weekend arrives.' : s.text || '')}</p>${note}${games}</div>
          <div class="pg-actions"><button class="bk-btn go" data-j="go:${s.id}" style="--c:${locked ? '#8f8ab0' : s.color}">${svgIcon('arrow', 15)} Go there</button></div>`;
      }
      case 'places':
        return `${pg.first ? '<h4 class="pg-h">Places we love</h4>' : '<h4 class="pg-h small">More places</h4>'}<ul class="pl-list">${pg.list
          .map(({ st, games, best, note }) => {
            const s = st.stop;
            const sub = best ? `${svgIcon('trophy', 12)} ${esc(best.title)}: ${esc(best.best)}` : esc(games.length ? games.map((g) => g.title).join(', ') : s.tag || '');
            return `<li style="--c:${s.color}"><span class="pl-ic">${svgIcon(s.icon, 18)}</span><div class="pl-t"><b>${esc(s.title)}</b><small>${sub}</small>${note ? `<span class="pl-note">${esc(clip(note, 60))}</span>` : ''}</div><button class="bk-btn mini go" data-j="go:${s.id}" aria-label="Go to ${esc(s.title)}">Go</button><button class="bk-btn mini" data-j="notes:${s.id}" aria-label="Note about ${esc(s.title)}" title="Note">${svgIcon('note', 15)}</button></li>`;
          })
          .join('')}</ul>`;
      case 'end':
        return `<h4 class="pg-h">To be continued</h4><div class="end-hearts">${svgIcon('heart', 26)}${svgIcon('heart', 18)}${svgIcon('heart', 22)}</div>
          <p class="pg-text center">More weekends are on their way. Keep the empty pages for the adventures still to come.</p>
          <div class="tt-pair small">${avatar(pg.looks.roji, 44)}<span class="tt-amp">${svgIcon('heart', 16)}</span>${avatar(pg.looks.homama, 44)}</div><div class="end-sign">Love, R &amp; H</div>`;
      default:
        return '';
    }
  }

  // Draw the spread as it rests (no page turning). A keyboard player keeps their place: the focus goes
  // back to the same control on the new pages, or to the close button.
  showSpread() {
    const el = $('journal');
    const s = this.spread;
    const held = this.heldJ || (el.contains(document.activeElement) ? document.activeElement.dataset.j : null);
    this.heldJ = null;
    el.innerHTML = `<div class="book ${s === 0 ? 'closed' : ''}">
      <div class="bk-board"></div>
      <div class="bk-page left ${this.paperCls(2 * s)}">${this.pageHtml(2 * s)}</div>
      <div class="bk-page right ${this.paperCls(2 * s + 1)}">${this.pageHtml(2 * s + 1)}</div>
      <div class="bk-ribbon"></div>
      <button class="round small bk-close" data-j="close:" aria-label="Close the book" title="Close the book">${svgIcon('close', 16)}</button>
    </div>`;
    if (held) (el.querySelector(`[data-j="${held}"]`) || el.querySelector('.bk-close')).focus();
  }

  paperCls(i) {
    const k = this.pages[i]?.kind;
    return k === 'cover' ? 'is-cover' : !k || k === 'empty' ? 'is-empty' : 'is-paper';
  }

  // Turn to spread t: the page lifts at the spine and turns over to the other side
  turnTo(t) {
    t = Math.max(1, Math.min(this.spreads - 1, t));
    if (t === this.spread || this.flipping || $('journal').classList.contains('hidden')) return;
    const from = this.spread;
    // The pages are about to be redrawn: remember which control the keyboard was on
    const at = document.activeElement;
    if ($('journal').contains(at) && at.matches(':focus-visible')) this.heldJ = at.dataset.j || 'close:';
    if (reduceMotion()) {
      this.spread = t;
      this.showSpread();
      return;
    }
    const fwd = t > from;
    const book = $('journal').querySelector('.book');
    const L = book.querySelector('.bk-page.left');
    const R = book.querySelector('.bk-page.right');
    // Underneath: the page that stays, and the page that will be revealed
    if (fwd) {
      R.className = `bk-page right ${this.paperCls(2 * t + 1)}`;
      R.innerHTML = this.pageHtml(2 * t + 1);
    } else {
      L.className = `bk-page left ${this.paperCls(2 * t)}`;
      L.innerHTML = this.pageHtml(2 * t);
    }
    const leaf = document.createElement('div');
    leaf.className = `bk-leaf ${fwd ? 'fwd' : 'back'}`;
    const front = fwd ? 2 * from + 1 : 2 * from;
    const back = fwd ? 2 * t : 2 * t + 1;
    leaf.innerHTML = `<div class="bk-face front bk-page ${fwd ? 'right' : 'left'} ${this.paperCls(front)}">${this.pageHtml(front)}</div><div class="bk-face back bk-page ${fwd ? 'left' : 'right'} ${this.paperCls(back)}">${this.pageHtml(back)}</div>`;
    leaf.inert = true; // the turning page is a picture of a page: its copies of the buttons are not for pressing
    book.appendChild(leaf);
    if (from === 0) book.classList.remove('closed');
    this.flipping = true;
    this.spread = t;
    requestAnimationFrame(() => requestAnimationFrame(() => leaf.classList.add('turn')));
    this.flipTimer = setTimeout(() => {
      this.flipping = false;
      this.showSpread();
    }, from === 0 ? 760 : 620);
  }

  // ---------------------------------------------------------------- notes
  openNotes(id) {
    const stop = STOPS.find((s) => s.id === id);
    const n = loadNotes()[id];
    const el = $('notes');
    this.closeMenus();
    this.notesFrom = document.activeElement;
    el.innerHTML = `<div class="modal-card" style="--c:${stop.color}">
      <div class="sheet-head"><h3>${svgIcon('note', 22)} ${esc(stop.week ? 'Weekend ' + stop.week + ': ' : '')}${esc(stop.title)}</h3><button class="round small" data-n="close" aria-label="Close" title="Close">${svgIcon('close', 16)}</button></div>
      <textarea id="note-text" rows="7" aria-label="Your note" placeholder="Write a memory, a plan, or what to bring...">${esc(n?.text || '')}</textarea>
      <div class="note-foot"><span id="note-saved">${n ? 'Saved ' + new Date(n.updated).toLocaleString() : document.body.classList.contains('ol-in-room') ? 'Notes save in your room' : 'Notes save on this device'}</span><button class="btn primary" data-n="close">Done</button></div>
    </div>`;
    el.classList.remove('hidden');
    const ta = $('note-text');
    ta.focus();
    let timer;
    ta.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        saveNote(id, ta.value);
        $('note-saved').textContent = 'Saved';
        this.refreshCard();
      }, 300);
    });
    this.noteId = id;
  }

  closeNotes() {
    const el = $('notes');
    if (el.classList.contains('hidden')) return;
    const ta = $('note-text');
    if (ta && this.noteId) saveNote(this.noteId, ta.value);
    el.classList.add('hidden');
    this.refreshCard();
    if (!$('journal').classList.contains('hidden')) {
      const j = this.notesFrom?.dataset?.j;
      this.renderJournal();
      // Back to the control that opened the note (the book was redrawn, so find it again)
      if (j) $('journal').querySelector(`[data-j="${j}"]`)?.focus({ focusVisible: false });
    } else if (document.activeElement === ta) ta.blur();
  }

  // ---------------------------------------------------------------- games menu
  openGames(title, games) {
    const el = $('games-menu');
    this.closeMenus();
    el.innerHTML = `<div class="modal-card">
      <div class="sheet-head"><h3>${svgIcon('game', 22)} ${esc(title)}</h3><button class="round small" data-g="close" aria-label="Close" title="Close">${svgIcon('close', 16)}</button></div>
      <div class="g-list">${games
        .map((g) => {
          const best = bestText(g.id);
          return `<button class="g-tile" data-g="${g.id}"><b>${esc(g.title)}</b><span>${esc(g.tagline)}</span><small>${starsHtml(g.id)}${best ? ` ${esc(best)}` : ''}</small></button>`;
        })
        .join('')}</div>
    </div>`;
    el.classList.remove('hidden');
    el.querySelector('.g-tile')?.focus();
  }

  closeGames() {
    $('games-menu').classList.add('hidden');
  }

  // ---------------------------------------------------------------- wardrobe
  // The wardrobe itself (a turning 3D preview, Clothes, Hair, Face and Accessories) is
  // src/looks/wardrobe.js, loaded the first time it opens.
  openWardrobe(looks, editing, onChange, onClose) {
    const el = $('wardrobe');
    this.wardrobeState = { looks, editing, onChange, onClose };
    el.classList.remove('hidden');
    document.body.classList.add('wardrobe-open');
    this.renderWardrobe();
  }

  renderWardrobe() {
    this.wardrobeMod ||= import('./looks/wardrobe.js');
    this.wardrobeMod.then((m) => {
      if ($('wardrobe').classList.contains('hidden')) return;
      m.renderWardrobe($('wardrobe'), this.wardrobeState, () => this.closeWardrobe());
    });
  }

  closeWardrobe() {
    const el = $('wardrobe');
    if (el.classList.contains('hidden')) return false;
    el.classList.add('hidden');
    document.body.classList.remove('wardrobe-open');
    this.wardrobeMod?.then((m) => m.closeWardrobe());
    this.wardrobeState?.onClose();
    return true;
  }
}

// ------------------------------------------------------------------ minimap
export class Minimap {
  // Shows the area around the player (the island is too big to show whole at this size).
  constructor(canvas, world, stations) {
    this.canvas = canvas;
    this.world = world;
    this.stations = stations;
    this.places = []; // [{ x, z, w, d, color }] footprints of city places
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = 220;
    this.h = 140;
    canvas.width = this.w * dpr;
    canvas.height = this.h * dpr;
    canvas.style.width = this.w + 'px';
    canvas.style.height = this.h + 'px';
    this.dpr = dpr;
    this.span = 96; // metres across
    // Reachable by keyboard like the buttons round it: Enter or Space opens the big map
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'button');
    canvas.title = 'Map of the island';
    canvas.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      canvas.click();
    });
    this.s = this.w / this.span;
    this.cx = 0;
    this.cz = 0;
  }

  P(x, z) {
    return [this.w / 2 + (x - this.cx) * this.s, this.h / 2 + (z - this.cz) * this.s];
  }

  // The island, the snow, the places, the roads and the paths never move: they are drawn once into a big
  // canvas at the map's own scale and copied in each frame (redrawn when the golden trail grows).
  staticLayer() {
    const trail = Math.floor(this.world.trailShown || 0);
    const key = `${trail}|${this.places.length}`;
    if (this.layer && this.layerKey === key) return this.layer;
    const s = this.s;
    const dpr = this.dpr;
    const ol = this.world.outline;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of ol) {
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      z0 = Math.min(z0, p.y);
      z1 = Math.max(z1, p.y);
    }
    // Room for the widest view past every edge
    const padX = this.w / s / 2 + 4;
    const padZ = this.h / s / 2 + 4;
    x0 -= padX;
    x1 += padX;
    z0 -= padZ;
    z1 += padZ;
    const c = this.layer || document.createElement('canvas');
    c.width = Math.ceil((x1 - x0) * s * dpr);
    c.height = Math.ceil((z1 - z0) * s * dpr);
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    const P = (x, z) => [(x - x0) * s, (z - z0) * s];
    ctx.fillStyle = '#9ad06a';
    ctx.strokeStyle = '#d9a066';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ol.forEach((p, i) => {
      const [x, y] = P(p.x, p.y);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    // Snow at the north end: the ski hill's snow field (world.snow, world metres)
    const sn = this.world.snow;
    if (sn) {
      const [sx0, sy0] = P(sn.x0, sn.z0);
      const [sx1, sy1] = P(sn.x1, sn.z1);
      const g = ctx.createLinearGradient(0, sy1, 0, sy1 - 10);
      g.addColorStop(0, 'rgba(242,246,251,0)');
      g.addColorStop(1, 'rgba(242,246,251,0.95)');
      ctx.save();
      ctx.clip(); // inside the island outline drawn just above
      ctx.fillStyle = g;
      ctx.fillRect(sx0, sy0, sx1 - sx0, sy1 - sy0);
      ctx.restore();
    }
    for (const pl of this.places) {
      const [x, y] = P(pl.x - pl.w / 2, pl.z - pl.d / 2);
      ctx.fillStyle = pl.color + '55';
      ctx.beginPath();
      ctx.roundRect?.(x, y, pl.w * s, pl.d * s, 4);
      ctx.fill();
    }
    const line = (pts, style, width, dash = []) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash(dash);
      ctx.beginPath();
      pts.forEach((p, i) => {
        const [x, y] = P(p.x, p.z);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    };
    for (const road of this.world.cityRoads || []) line(road, '#d8d2e2', 8);
    line(this.world.samples, '#f6e4bd', 6);
    line(this.world.townSamples, '#f6e4bd', 6);
    line(this.world.futureSamples, 'rgba(255,255,255,0.8)', 2, [3, 5]);
    if (trail > 0) line(this.world.samples.slice(0, trail + 1), '#ffb347', 3);
    this.layer = c;
    this.layerKey = key;
    this.layerOrigin = [x0, z0];
    return c;
  }

  // Once a frame: redraws at most 30 times a second while something on it moves (the map under the arrow,
  // the arrow's turn, the other one, the car, a stamp), and 10 times a second for the ring's slow pulse
  // when nothing does. It was drawn every other frame whatever happened: 60 times a second on a 120 Hz screen.
  frame(me, yaw, stamps, t, other, car) {
    const now = performance.now();
    const since = now - (this.drawnAt || 0);
    if (since < 32) return;
    const k = ((this.dpr * this.w) / this.span) * 2; // half device pixels
    const key = Math.round(me.x * k) + Math.round(me.z * k) * 4099 + Math.round(yaw * 60) * 65537 + Math.round(other.x * k) * 31 + Math.round(other.z * k) * 8191 + Math.round(car.x * k) * 127 + Math.round(car.z * k) * 2053 + stamps.size * 524287;
    if (key === this.drawnKey && since < 100) return;
    this.drawnKey = key;
    this.drawnAt = now;
    this.draw(me, yaw, stamps, t, other, car);
  }

  draw(me, yaw, stamps, t, other, car) {
    const ctx = (this.ctx ||= this.canvas.getContext('2d'));
    this.cx = me.x;
    this.cz = me.z;
    const layer = this.staticLayer();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect?.(0, 0, this.w, this.h, 18);
    ctx.clip();
    ctx.fillStyle = '#7fcad3';
    ctx.fillRect(0, 0, this.w, this.h);
    // Copy the fixed map in at whole device pixels, so it stays as crisp as drawing it fresh
    const [ox, oz] = this.P(this.layerOrigin[0], this.layerOrigin[1]);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layer, Math.round(ox * this.dpr), Math.round(oz * this.dpr));
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const st of this.stations) {
      const [x, y] = this.P(st.pad.x, st.pad.z);
      if (x < -8 || y < -8 || x > this.w + 8 || y > this.h + 8) continue;
      ctx.fillStyle = st.unlocked ? st.stop.color : '#a9a6bf';
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = stamps.has(st.stop.id) ? '#ffd166' : '#ffffff';
      ctx.stroke();
    }
    if (car) {
      const [cx, cy] = this.P(car.x, car.z);
      ctx.fillStyle = '#2466d8';
      ctx.fillRect(cx - 4, cy - 3, 8, 6);
    }
    if (other) {
      const [ox, oy] = this.P(other.x, other.z);
      ctx.fillStyle = '#3f7bf0';
      ctx.beginPath();
      ctx.arc(ox, oy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const [rx, ry] = this.P(me.x, me.z);
    ctx.translate(rx, ry);
    ctx.rotate(-yaw + Math.PI);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-5.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(239,91,111,' + (0.5 + Math.sin(t * 4) * 0.3) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(rx, ry, 10 + Math.sin(t * 4) * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
}
