// What the journey book remembers besides the stamps.
//
// Bests: every minigame's best result is one record under `roji-arena-<id>-best`:
//   { v: 1, stars: 0..3, value?, lower?, text?, plays, at, own? }
// stars: the most stars ever earned. value: the game's own measure (a time, a score), kept when it gets
// better (lower: a smaller value is the better one). text: that measure in words ("Time 52.3 s").
// own: what the game itself keeps under `ctx.save('best', ...)`; many games used that key before the
// record existed, so their old value moves into `own` the first time it is read and nothing is lost.
// readBest(id) gives the record (converting an old save once), saveBest(id, stars, best) adds a result,
// bestOf(id) is one short line for the book, and starsOf(id) the stars for a game's button.
//
// memories: when each stamp was collected, under `roji-world-journal-v1` ({ stopId: { at } }), and a small
// photo of that moment under `roji-world-photo.<stopId>`. The dot keeps a photo on this device: in an online
// room only keys of letters, digits, - and _ are sent (src/online/profile.js KEY_RE), like any value too big
// to send. Stamps collected before this existed have no date; a stop without a photo shows a drawn picture.

const isRec = (v) => !!v && typeof v === 'object' && v.v === 1 && typeof v.stars === 'number';
const raw = (key) => {
  try {
    return JSON.parse(localStorage.getItem(`roji-arena-${key}`));
  } catch {
    return null;
  }
};
// A game's own saved value: inside a best record it is the `own` part
const read = (key) => {
  const v = raw(key);
  return isRec(v) ? (v.own ?? null) : v;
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

// The line an old save gives (from before the best record existed), or null
function oldLine(gameId) {
  try {
    return READERS[gameId]?.() || null;
  } catch {
    return null;
  }
}
const clampStars = (n) => Math.max(0, Math.min(3, Math.round(+n) || 0));
// Stars and the measure an old save is worth. Stars were not counted then, so a saved result is one star,
// except where the game already kept its own stars.
const OLD = {
  horserace: (own) => (num(own) ? { value: own, lower: true } : null),
  cyclerace: (own) => (num(own) ? { value: own, lower: true } : null),
  snakes: (own) => (num(own) ? { value: own, lower: true } : null),
  giraffes: (own) => ({ stars: clampStars(read('giraffes-stars')), ...(num(own) ? { value: own } : {}) }),
  coding: (own) => (num(own) ? { value: own } : null),
  pottery: (own) => (num(own) ? { value: own } : null),
  patients: (own) => ({ stars: clampStars(own) }),
  drivinglesson: (own) => ({ stars: clampStars(own) }),
  ghosttrain: (own) => ({ stars: clampStars(own?.stars), ...(num(own?.score) ? { value: own.score } : {}) }),
  // The board games kept a tally: it is a best only once a game was won
  tictactoe: () => ({ stars: num(read('tictactoe-tally')?.me) ? 1 : 0 }),
  connect4: () => ({ stars: num(read('connect4-tally')?.me) ? 1 : 0 }),
  rps: () => ({ stars: num(read('rps-tally')?.me) ? 1 : 0 }),
};

const write = (id, rec) => {
  try {
    localStorage.setItem(`roji-arena-${id}-best`, JSON.stringify(rec));
  } catch {
    /* storage full: the result still shows on the card, only the record is not kept */
  }
};

// create: write the record even when nothing was saved before. The host does this as a game opens, so
// that what the game saves while it runs is never taken for an old save afterwards.
export function readBest(id, create = false) {
  const v = raw(`${id}-best`);
  if (isRec(v)) return v;
  // Nothing saved yet, or a save from before the record: keep the old value as the game's own part
  const rec = { v: 1, stars: 0, plays: 0 };
  if (v !== null && v !== undefined) rec.own = v;
  const text = oldLine(id);
  if (text) {
    let old = null;
    try {
      old = OLD[id]?.(rec.own) || null;
    } catch {
      old = null;
    }
    rec.text = text;
    rec.stars = typeof old?.stars === 'number' ? old.stars : 1;
    if (num(old?.value)) {
      rec.value = old.value;
      rec.lower = !!old.lower;
    }
  }
  if (rec.own !== undefined || text || create) write(id, rec);
  return rec;
}

// The game's own value under the key `best` (ctx.save('best', value) in src/engine/arena.js)
export function saveOwn(id, value) {
  const rec = readBest(id);
  rec.own = value;
  write(id, rec);
}

// A finished round. stars: 0..3. best: { value, lower, text } (all optional). Returns what changed:
// { rec, first: nothing was saved before, beaten: an earlier best was beaten, prev }
// best.key: a game with several modes or booths names the one played, and each keeps its own best
// (rec.modes[key]); the result then compares with that mode's best, never with another mode's.
export function saveBest(id, stars, best = null) {
  const prev = readBest(id);
  const rec = { ...prev, plays: (prev.plays || 0) + 1, at: Date.now() };
  const s = clampStars(stars); // 0: a round that earned no star (a failed level) still counts as played
  const key = typeof best?.key === 'string' && best.key ? best.key.slice(0, 40) : null;
  if (key) {
    const was = (prev.modes && prev.modes[key]) || { stars: 0 };
    const m = better(was, s, best);
    const mode = { ...was, ...m.out };
    rec.modes = { ...(prev.modes || {}), [key]: mode };
    // The game's own line (the place card, the games menu, the book) follows its best-starred mode
    if (mode.stars > 0 && mode.stars >= (prev.stars || 0)) Object.assign(rec, { stars: mode.stars, value: mode.value, lower: mode.lower, text: mode.text });
    write(id, rec);
    return { rec: mode, prev: was, first: m.first, beaten: m.beaten };
  }
  const b = better(prev, s, best);
  Object.assign(rec, b.out);
  write(id, rec);
  return { rec, prev, first: b.first, beaten: b.beaten };
}
// What a round changes in a best: { out: the fields to keep, first, beaten }
function better(prev, s, best) {
  const out = { stars: prev.stars || 0 };
  const first = !(prev.stars > 0);
  let beaten = false;
  if (s > out.stars) {
    out.stars = s;
    beaten = !first;
  }
  const val = typeof best?.value === 'number' && Number.isFinite(best.value) ? best.value : null;
  if (val !== null) {
    const lower = !!best.lower;
    const had = typeof prev.value === 'number';
    if (!had || (lower ? val < prev.value : val > prev.value)) {
      out.value = val;
      out.lower = lower;
      if (best.text) out.text = String(best.text).slice(0, 60);
      if (had) beaten = true;
    }
  } else if (best?.text && typeof prev.value !== 'number' && s > 0 && s >= (prev.stars || 0)) out.text = String(best.text).slice(0, 60);
  return { out, first, beaten };
}

export const starsOf = (gameId) => clampStars(readBest(gameId).stars);
const STAR = 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z';
const starSvg = (on) => `<svg viewBox="0 0 24 24" aria-hidden="true"${on ? ' class="on"' : ''}><path d="${STAR}"/></svg>`;
// Three small stars for a game's button, the earned ones filled (styled by .g-stars in style.css)
export function starsHtml(gameId) {
  const n = starsOf(gameId);
  return `<span class="g-stars" role="img" aria-label="${n} of 3 stars">${starSvg(n > 0)}${starSvg(n > 1)}${starSvg(n > 2)}</span>`;
}
// One star and "4/9" for a button that opens several games
export function starsTotal(gameIds) {
  const got = gameIds.reduce((n, id) => n + starsOf(id), 0);
  return `<span class="g-stars sum" role="img" aria-label="${got} of ${gameIds.length * 3} stars">${starSvg(got > 0)}${got}/${gameIds.length * 3}</span>`;
}
// The best measure in words, without the stars (shown beside drawn stars)
export const bestText = (gameId) => readBest(gameId).text || null;

export function bestOf(gameId) {
  const rec = readBest(gameId);
  if (!rec.stars) return null;
  // The measure follows the stars in one sentence, so its first word loses its capital (names keep theirs)
  const text = rec.text && /^[A-Z][a-z]/.test(rec.text) && !/^(Roji|Homama)\b/.test(rec.text) ? rec.text.charAt(0).toLowerCase() + rec.text.slice(1) : rec.text;
  return `${rec.stars} of 3 stars${text ? `, ${text}` : ''}`;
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
