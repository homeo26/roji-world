// The first minute: four short tips for a new player (how to move, jump, the action button, the path and
// the card), one at a time in a small bubble under the top bar. It never blocks the game: a tip moves on by
// itself when the player does what it says, or with Next, and Skip ends it. It shows once
// (`roji-world-guide-v1`), and never to someone who already has stamps, saved looks or notes.
import { svgIcon } from '../icons.js';

const DONE = 'roji-world-guide-v1';
const PROGRESS = ['roji-weekends-stamps-v1', 'roji-weekends-looks-v1', 'roji-weekends-notes-v1'];

const has = (key) => {
  try {
    const v = localStorage.getItem(key);
    return !!v && v !== '[]' && v !== '{}';
  } catch {
    return true; // blocked storage: the guide could never remember it was seen, so it stays away
  }
};
export const guideNeeded = () => !has(DONE) && !PROGRESS.some(has);

// probe() -> { x, z, air }: where the player is and whether they are off the ground
const STEPS = [
  {
    icon: (t) => (t ? 'stick' : 'keys'),
    title: 'Walk',
    text: (t) => (t ? 'Push the <b>thumbstick</b> to walk. Push it all the way to run. You can also tap the ground.' : 'Walk with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the arrow keys. Hold <kbd>Shift</kbd> to run.'),
    done: (now, from) => Math.hypot(now.x - from.x, now.z - from.z) > 3,
  },
  {
    icon: () => 'up',
    title: 'Jump',
    text: (t) => (t ? 'Tap the <b>up arrow</b> to jump. Tap it again in the air for a flip.' : 'Press <kbd>Space</kbd> to jump. Press it again in the air for a flip.'),
    done: (now) => now.air,
  },
  {
    icon: () => 'star',
    title: 'Do things',
    text: (t) => (t ? 'The big <b>A</b> button does what is in front of you: go inside, sit, ride. Its label says what.' : 'Press <kbd>E</kbd> to do what is in front of you: go inside, sit, ride. A hint shows at the bottom.'),
  },
  {
    icon: () => 'path',
    title: 'Follow the path',
    text: () => 'The golden path leads to the weekend stops. Stand on a round pad and a card opens: collect your stamp there.',
    last: true,
  },
];

export class Guide {
  // h: { probe(), onGo() } from the UI; el: the #guide element
  constructor(el, touch, h) {
    this.el = el;
    this.touch = touch;
    this.h = h;
    this.i = -1;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-g]');
      if (!b) return;
      if (b.dataset.g === 'skip') this.end();
      else if (b.dataset.g === 'go') {
        this.end();
        this.h.onGo();
      } else this.show(this.i + 1);
    });
  }

  get active() {
    return this.i >= 0;
  }

  start() {
    if (this.active) return;
    document.body.classList.add('guiding');
    this.show(0);
    // A slow look (not every frame) at what the player has done, only while the guide is up
    this.timer = setInterval(() => {
      const s = STEPS[this.i];
      if (!s?.done || !this.from) return;
      if (s.done(this.h.probe(), this.from)) this.show(this.i + 1, true);
    }, 300);
  }

  show(i, auto) {
    if (i >= STEPS.length) return this.end();
    if (i >= 1) this.remember(); // seen enough that it need not come back after a reload
    this.i = i;
    this.from = this.h.probe();
    const s = STEPS[i];
    this.el.innerHTML = `<span class="gd-ic">${svgIcon(s.icon(this.touch), 22)}</span>
      <div class="gd-body"><div class="gd-step">${s.title}<span>${i + 1} of ${STEPS.length}</span></div><p>${s.text(this.touch)}</p></div>
      <div class="gd-btns">${s.last ? `<button class="btn primary small" data-g="go">Show me the way</button><button class="btn small" data-g="skip">Got it</button>` : `<button class="btn primary small" data-g="next">Next</button><button class="btn ghost small" data-g="skip">Skip</button>`}</div>`;
    this.el.classList.remove('hidden');
    // A tip that moved on by itself gives a small nod, so the change is noticed
    if (auto && !matchMedia('(prefers-reduced-motion: reduce)').matches) this.el.animate([{ scale: 1 }, { scale: 1.04 }, { scale: 1 }], { duration: 260, easing: 'ease-out' });
  }

  remember() {
    try {
      localStorage.setItem(DONE, '1');
    } catch {
      /* blocked storage */
    }
  }

  end() {
    if (!this.active) return;
    this.i = -1;
    clearInterval(this.timer);
    this.remember();
    this.el.classList.add('hidden');
    document.body.classList.remove('guiding');
  }
}
