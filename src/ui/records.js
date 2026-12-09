// What the journey book remembers besides the stamps.
//
// bestOf(gameId): one short line for the best saved result of a minigame, read from the game's own
// `roji-arena-<id>-*` keys (src/engine/arena.js ctx.save). Only what a game really saved is shown; a game
// with nothing saved, or with a value of another shape, gives null.
//
// memories: when each stamp was collected, under `roji-world-journal-v1` ({ stopId: { at } }), and a small
// photo of that moment under `roji-world-photo.<stopId>`. The dot keeps a photo on this device: in an online
// room only keys of letters, digits, - and _ are sent (src/online/profile.js KEY_RE), like any value too big
// to send. Stamps collected before this existed have no date; a stop without a photo shows a drawn picture.

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(`roji-arena-${key}`));
  } catch {
    return null;
  }
};
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
const clock = (s) => (s >= 60 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : `${s.toFixed(1)} s`);
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
// Win, loss and draw counts of the board games: { me, partner, draw }
const tally = (id) => {
  const t = read(`${id}-tally`);
  if (!t || typeof t !== 'object') return null;
  const [me, partner, draw] = [num(t.me) || 0, num(t.partner) || 0, num(t.draw) || 0];
  if (!me && !partner && !draw) return null;
  return `${many(me, 'win', 'wins')}, ${many(partner, 'loss', 'losses')}${draw ? `, ${many(draw, 'draw', 'draws')}` : ''}`;
};
// The highest number under any key that starts with the prefix (games that keep a best per show or per size)
const maxUnder = (prefix) => {
  let best = null;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k.startsWith(`roji-arena-${prefix}`)) continue;
      const v = num(JSON.parse(localStorage.getItem(k)));
      if (v && (!best || v > best)) best = v;
    }
  } catch {
    /* unreadable storage: nothing to show */
  }
  return best;
};

const READERS = {
  horserace: () => (num(read('horserace-best')) ? `Best time ${clock(read('horserace-best'))}` : null),
  cyclerace: () => (num(read('cyclerace-best')) ? `Best time ${clock(read('cyclerace-best'))}` : null),
  fencing: () => (num(read('fencing-wins')) ? `${many(read('fencing-wins'), 'bout', 'bouts')} won` : null),
  football: () => (num(read('football-wins')) ? `${many(read('football-wins'), 'match', 'matches')} won` : null),
  popcorn: () => {
    const b = maxUnder('popcorn-best');
    return b ? `Best catch ${Math.round(b)}` : null;
  },
  pottery: () => (num(read('pottery-best')) ? `Best pot ${Math.round(read('pottery-best'))}% match` : null),
  snakes: () => (num(read('snakes-best')) ? `Fastest win ${many(read('snakes-best'), 'roll', 'rolls')}` : null),
  coding: () => (num(read('coding-best')) ? `Best run ${many(read('coding-best'), 'bug', 'bugs')} squashed` : null),
  giraffes: () => (num(read('giraffes-best')) ? `Best score ${Math.round(read('giraffes-best'))}` : null),
  tictactoe: () => tally('tictactoe'),
  connect4: () => tally('connect4'),
  rps: () => tally('rps'),
  memory: () => {
    let best = null;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k.startsWith('roji-arena-memory-best-')) continue;
        const v = JSON.parse(localStorage.getItem(k));
        if (v && num(v.moves) && (!best || v.moves < best)) best = v.moves;
      }
    } catch {
      /* nothing to show */
    }
    return best ? `All pairs in ${best} moves` : null;
  },
};

export function bestOf(gameId) {
  try {
    return READERS[gameId]?.() || null;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ memories
const KEY = 'roji-world-journal-v1';
const PHOTO = 'roji-world-photo.';
const PHOTO_W = 280;
const PHOTO_H = 210;

export function loadMemories() {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) || '{}');
    return m && typeof m === 'object' ? m : {};
  } catch {
    return {};
  }
}
function saveMemories(m) {
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    /* storage full: the stamp itself is saved by the game, only its date is lost */
  }
}
export function photoOf(id) {
  try {
    const p = localStorage.getItem(PHOTO + id);
    return p && p.startsWith('data:image/jpeg') ? p : null;
  } catch {
    return null;
  }
}
// A stamp was collected now
export function rememberStamp(id) {
  const m = loadMemories();
  m[id] = { at: Date.now() };
  saveMemories(m);
}
// A stamp was taken off, or progress was cleared: forget what no longer has a stamp
export function forgetExcept(stamped, ids) {
  const m = loadMemories();
  let changed = false;
  for (const id of Object.keys(m)) {
    if (stamped.has(id)) continue;
    delete m[id];
    changed = true;
  }
  if (changed) saveMemories(m);
  try {
    for (const id of ids) if (!stamped.has(id)) localStorage.removeItem(PHOTO + id);
  } catch {
    /* blocked storage */
  }
  return m;
}
// Keep a small picture of the 3D view: the middle of the canvas, 4:3, as a JPEG of about 10 KB
export function rememberPhoto(id, canvas) {
  try {
    const h = canvas.height * 0.9;
    const w = Math.min(canvas.width, (h * PHOTO_W) / PHOTO_H);
    const c = document.createElement('canvas');
    c.width = PHOTO_W;
    c.height = PHOTO_H;
    c.getContext('2d').drawImage(canvas, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h, 0, 0, PHOTO_W, PHOTO_H);
    const photo = c.toDataURL('image/jpeg', 0.7);
    if (!photo.startsWith('data:image/jpeg') || photo.length < 2000) return false; // a blank or blocked canvas
    localStorage.setItem(PHOTO + id, photo);
    return true;
  } catch {
    return false; // storage full or a lost drawing context: the book keeps its drawn picture
  }
}
export const stampDate = (at) => (at ? new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
