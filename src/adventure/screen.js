// The chapter screen of Side by Side, as plain data: which card is first, what each card says, and the
// line across the top. It reads only the saved record, so it costs nothing to show and can be checked
// without a browser. src/arena/sidebyside.js draws it.
//
//   chapterScreen(saved) -> { text, options: [{ id, label, sub }], cont, finished, story }
//
// The story is every chapter in CHAPTERS, in order, followed by the ones in PLANNED that are not built
// yet. A card's id is the chapter's id, or `lock:<id>` for one that cannot be opened yet.

import { CHAPTERS, PLANNED } from './chapters.js';

export const clock = (s) => {
  s = Math.max(0, Math.round(s || 0));
  const m = Math.floor(s / 60);
  const ss = String(s % 60).padStart(2, '0');
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};

// ---------------------------------------------------------------------------------------------------
// The saved record, made safe to read. Whatever is in storage (an old version's record, half a record,
// something that is not a record at all, a newer version's chapters, two devices' records merged key by
// key by the room's save) comes out in one shape, with every list short and every number a number:
//
//   { chapters: { <id>: { cp, fl: [cp], drops: [i], beats: [i], time, t0, of, cps, what, done, at } }, done: [<id>], last, at }
//
// Nothing in it can grow: a chapter has at most 64 things to find and 160 lines, there are at most 16
// chapters, and anything else is dropped. A chapter this version does not know stays in the record (a
// newer game on the other device knows it); the chapter screen does not count it.
//   fl: the flag reached, as a list of one. The room's save joins lists and lets the later device win a
//       plain number, so two devices that played apart keep the further flag only through a list.
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const int = (v, max) => (Number.isFinite(+v) && typeof v !== 'boolean' && v !== null && v !== '' ? Math.min(max, Math.max(0, Math.floor(+v))) : 0);
const ints = (v, max, n) => (Array.isArray(v) ? [...new Set(v.map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x < max))].sort((a, b) => a - b).slice(0, n) : []);
const ID = /^[a-z][a-z0-9_-]{0,23}$/;
const MAX_CHAPTERS = 16;
const MAX_BEATS = 160; // a chapter has 10 to 60 lines today

export function tidyChapter(r) {
  if (!isObj(r)) return null;
  const done = r.done === true;
  const cp = Math.max(int(r.cp, 99), ...ints(r.fl, 100, 8));
  const out = { cp, fl: cp ? [cp] : [], drops: ints(r.drops, 64, 64), time: int(r.time, 3599999) };
  const beats = ints(r.beats, MAX_BEATS, MAX_BEATS);
  if (Array.isArray(r.beats) && !(done && !cp)) out.beats = beats; // a finished chapter at its start has said nothing yet
  if (int(r.t0, 3599999) && cp) out.t0 = Math.min(out.time, int(r.t0, 3599999));
  if (Number.isFinite(r.of)) out.of = int(r.of, 64);
  if (Number.isFinite(r.cps)) out.cps = int(r.cps, 100);
  if (typeof r.what === 'string' && /^[a-z ]{1,24}$/.test(r.what)) out.what = r.what;
  if (done) out.done = true;
  if (int(r.at, 9e15)) out.at = int(r.at, 9e15);
  return out;
}

export function tidy(saved) {
  const st = isObj(saved) ? saved : {};
  const out = { chapters: {}, done: [] };
  const known = new Set(CHAPTERS.map((c) => c.id));
  const ids = Object.keys(isObj(st.chapters) ? st.chapters : {}).filter((id) => ID.test(id));
  ids.sort((a, b) => known.has(b) - known.has(a)); // the chapters of this version first, if there are too many
  for (const id of ids.slice(0, MAX_CHAPTERS)) {
    const r = tidyChapter(st.chapters[id]);
    if (r) out.chapters[id] = r;
  }
  const done = new Set((Array.isArray(st.done) ? st.done : []).filter((id) => typeof id === 'string' && ID.test(id)));
  for (const [id, r] of Object.entries(out.chapters)) if (r.done) done.add(id); // a chapter's own mark counts too: one of the two can be lost in a merge
  out.done = [...done].sort((a, b) => known.has(b) - known.has(a)).slice(0, MAX_CHAPTERS);
  for (const id of out.done) if (out.chapters[id]) out.chapters[id].done = true;
  if (typeof st.last === 'string' && ID.test(st.last)) out.last = st.last;
  if (int(st.at, 9e15)) out.at = int(st.at, 9e15);
  return out;
}

// The stored text of the record -> { rec, state }. state: 'none' (nothing stored), 'ok', 'mended' (it was
// cut short or damaged and the whole chapters still in it were kept), 'lost' (nothing in it could be read).
// A chapter's record is flat, so each whole one can be lifted out of a damaged text by itself.
export function readRecord(text) {
  if (text === null || text === undefined || text === '') return { rec: tidy(null), state: 'none' };
  try {
    const v = JSON.parse(text);
    if (isObj(v)) return { rec: tidy(v), state: 'ok' };
  } catch {
    /* not JSON: look for what is whole in it */
  }
  const st = { chapters: {}, done: [] };
  const str = String(text);
  for (const m of str.matchAll(/"([a-z][a-z0-9_-]{0,23})":(\{[^{}]*\})/g)) {
    try {
      st.chapters[m[1]] = JSON.parse(m[2]);
    } catch {
      /* this one is damaged too */
    }
  }
  const done = str.match(/"done":(\[[^[\]{}]*\])/);
  try {
    if (done) st.done = JSON.parse(done[1]);
  } catch {
    /* the chapters' own marks still count */
  }
  const rec = tidy(st);
  return { rec, state: Object.keys(rec.chapters).length || rec.done.length ? 'mended' : 'lost' };
}

// How many things there are to find in a chapter: what its last run saved, else what the list says
const keeps = (c, rec) => (rec && Number.isFinite(rec.of) ? rec.of : Number.isFinite(c.keeps) ? c.keeps : c.id === 'ending' ? 0 : 3);

// One line under a chapter's name: where it stands, what was found, how long it has been played
export function chapterLine(c, st) {
  const rec = (st.chapters || {})[c.id];
  const done = (st.done || []).includes(c.id);
  if (!rec && !done) return c.sub || 'Not started';
  const r = rec || {};
  const what = r.what || 'keepsakes';
  const of = keeps(c, rec);
  const n = Math.min(of, (r.drops || []).length);
  const found = of ? `, ${n} of ${of} ${what}` : '';
  const flag = r.cps ? `flag ${Math.min(r.cps, (r.cp || 0) + 1)} of ${r.cps}` : r.cp ? 'the last flag' : '';
  const where = done ? (r.cp > 0 && flag ? `Finished. Playing again, ${flag}` : 'Finished') : flag ? flag[0].toUpperCase() + flag.slice(1) : 'Started';
  return `${where}${found}${r.time ? `, ${clock(r.time)}` : ''}`;
}

export function chapterScreen(saved, built = CHAPTERS, planned = PLANNED) {
  const st = tidy(saved);
  const recs = st.chapters;
  const done = new Set(st.done || []);
  const story = [...built.map((c) => ({ ...c, built: true })), ...planned.filter((p) => !built.some((c) => c.id === p.id || c.title === p.title)).map((p) => ({ ...p, built: false }))];
  const whole = story.every((c) => c.built); // nothing is left to build
  const finished = whole && built.every((c) => done.has(c.id));
  const open = (c, i) => c.built && (i === 0 || done.has(story[i - 1].id) || done.has(c.id) || !!recs[c.id]);
  // Where Continue goes: the chapter they were in, if it is under way (a finished one being played again
  // counts while it is past its first flag); else the first one not finished; else, with everything
  // finished, the ending (or the last chapter) to see again.
  const midway = (c) => !!recs[c.id] && (!done.has(c.id) || recs[c.id].cp > 0);
  // The one under way that was played last, by each chapter's own time stamp (two devices that played
  // apart both keep theirs; an old record has only `last`). A chapter of the story that is not finished
  // comes before a finished one being played again: one tap goes on with the story.
  const stamp = (c) => (recs[c.id] && recs[c.id].at) || (c.id === st.last ? 1 : 0);
  const under = story.filter((c) => c.built && midway(c)).sort((a, b) => done.has(a.id) - done.has(b.id) || stamp(b) - stamp(a));
  const last = under.find((c) => !done.has(c.id) || stamp(c)) || null;
  const next = story.find((c) => c.built && !done.has(c.id));
  const cont = last || next || story.find((c) => c.built && c.id === 'ending') || [...story].reverse().find((c) => c.built) || story[0];
  const verb = midway(cont) ? 'Continue' : done.has(cont.id) ? 'Play again' : 'Start';
  const options = [{ id: cont.id, label: `${verb}: ${cont.title}`, sub: chapterLine(cont, st) }];
  for (const [i, c] of story.entries()) {
    if (c.id === cont.id) continue;
    if (open(c, i)) options.push({ id: c.id, label: c.title, sub: chapterLine(c, st) });
    else options.push({ id: `lock:${c.id}`, label: c.title, sub: c.built ? `Locked. Finish ${story[i - 1].title.replace(/^[^:]*: /, '')} first` : 'Locked. Still being built' });
  }
  // The line across the top: chapters finished, everything found out of everything there is, time together
  // (only the chapters of the story: a record may hold a chapter this version does not have)
  const total = story.reduce((n, c) => n + keeps(c, recs[c.id]), 0);
  const found = story.reduce((n, c) => n + (recs[c.id] ? Math.min(keeps(c, recs[c.id]), recs[c.id].drops.length) : 0), 0);
  const secs = story.reduce((n, c) => n + (recs[c.id] ? recs[c.id].time : 0), 0);
  const nDone = story.filter((c) => done.has(c.id)).length;
  const tally = `${found} of ${total} found, ${clock(secs)} played together`;
  const text = finished ? `The whole story, finished. ${tally}.` : nDone || found || secs ? `${nDone} of ${story.length} chapters finished, ${tally}.` : 'Roji and Homama, a wish at the fountain, and a garden the size of a country.';
  return { text, options, cont, finished, whole, story };
}
