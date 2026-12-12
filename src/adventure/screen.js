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

// How many things there are to find in a chapter: what its last run saved, else what the list says
const keeps = (c, rec) => (rec && Number.isFinite(rec.of) ? rec.of : Number.isFinite(c.keeps) ? c.keeps : c.id === 'ending' ? 0 : 3);

// One line under a chapter's name: where it stands, what was found, how long it has been played
export function chapterLine(c, st) {
  const rec = (st.chapters || {})[c.id];
  const done = (st.done || []).includes(c.id);
  if (!rec && !done) return c.sub || 'Not started';
  const r = rec || {};
  const n = (r.drops || []).length;
  const what = r.what || 'keepsakes';
  const of = keeps(c, rec);
  const found = of ? `, ${n} of ${of} ${what}` : '';
  const flag = r.cps ? `flag ${Math.min(r.cps, (r.cp || 0) + 1)} of ${r.cps}` : r.cp ? 'the last flag' : '';
  const where = done ? (r.cp > 0 && flag ? `Finished. Playing again, ${flag}` : 'Finished') : flag ? flag[0].toUpperCase() + flag.slice(1) : 'Started';
  return `${where}${found}${r.time ? `, ${clock(r.time)}` : ''}`;
}

export function chapterScreen(saved, built = CHAPTERS, planned = PLANNED) {
  const st = saved || {};
  const recs = st.chapters || {};
  const done = new Set(st.done || []);
  const story = [...built.map((c) => ({ ...c, built: true })), ...planned.filter((p) => !built.some((c) => c.id === p.id || c.title === p.title)).map((p) => ({ ...p, built: false }))];
  const whole = story.every((c) => c.built); // nothing is left to build
  const finished = whole && built.every((c) => done.has(c.id));
  const open = (c, i) => c.built && (i === 0 || done.has(story[i - 1].id) || done.has(c.id) || !!recs[c.id]);
  // Where Continue goes: the chapter they were in, if it is under way (a finished one being played again
  // counts while it is past its first flag); else the first one not finished; else, with everything
  // finished, the ending (or the last chapter) to see again.
  const midway = (c) => !!recs[c.id] && (!done.has(c.id) || recs[c.id].cp > 0);
  const last = story.find((c) => c.built && c.id === st.last);
  const next = story.find((c) => c.built && !done.has(c.id));
  const cont = (last && midway(last) ? last : null) || next || story.find((c) => c.built && c.id === 'ending') || [...story].reverse().find((c) => c.built) || story[0];
  const verb = midway(cont) ? 'Continue' : done.has(cont.id) ? 'Play again' : 'Start';
  const options = [{ id: cont.id, label: `${verb}: ${cont.title}`, sub: chapterLine(cont, st) }];
  for (const [i, c] of story.entries()) {
    if (c.id === cont.id) continue;
    if (open(c, i)) options.push({ id: c.id, label: c.title, sub: chapterLine(c, st) });
    else options.push({ id: `lock:${c.id}`, label: c.title, sub: c.built ? `Locked. Finish ${story[i - 1].title.replace(/^[^:]*: /, '')} first` : 'Locked. Still being built' });
  }
  // The line across the top: chapters finished, everything found out of everything there is, time together
  const found = Object.values(recs).reduce((n, r) => n + (r.drops || []).length, 0);
  const total = story.reduce((n, c) => n + keeps(c, recs[c.id]), 0);
  const secs = Object.values(recs).reduce((n, r) => n + (r.time || 0), 0);
  const nDone = story.filter((c) => done.has(c.id)).length;
  const tally = `${found} of ${total} found, ${clock(secs)} played together`;
  const text = finished ? `The whole story, finished. ${tally}.` : nDone || found || secs ? `${nDone} of ${story.length} chapters finished, ${tally}.` : 'Roji and Homama, a wish at the fountain, and a garden the size of a country.';
  return { text, options, cont, finished, whole, story };
}
