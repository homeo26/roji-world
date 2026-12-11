// Side by Side: a co-op story adventure for Roji and Homama, played from the home's place card.
//
// They wish at the fountain to be closer than ever and wake the size of a thimble. Each chapter is a part
// of their own home and garden at that size, and each gives one of them a tool the other does not have,
// so nothing opens unless both of them act. Alone on one device you play either of the two and the other
// follows and does their half; in a room, each player drives their own character on their own device.
//
// The engine, the pieces, the tools and the level format live in src/adventure/ (see its LEVELS.md). This
// module is only the chapter screen, the progress record and the result card.

import { Adventure } from '../adventure/engine.js';
import { Net, keep } from '../adventure/net.js';
import { CHAPTERS, PLANNED, chapterById, nextChapter } from '../adventure/chapters.js';

const NAME = { roji: 'Roji', homama: 'Homama' };

export default {
  id: 'sidebyside',
  title: 'Side by Side',
  tagline: 'A story for two',
  how: 'Walk the garden together. One of you waters, the other fans, and nothing opens alone.',
  keys: 'WASD to walk, Space to jump twice, E for your tool, C to call, Tab to swap who you are',
  touch: 'Stick to walk, Jump, A for your tool, the name button to call them over',
  goal: 'Finish a chapter and find every dewdrop in it',

  async start(ctx) {
    const store = {
      get: () => ctx.load('progress', null) || { chapters: {}, done: [] },
      set: (v) => ctx.save('progress', v),
    };
    // ------------------------------------------------------------ the chapter screen
    // One card per chapter, the locked ones too: what was found, the time played and the flag reached.
    // Continue is first, so one tap goes on from where the two stopped.
    const st = store.get();
    const doneList = new Set(st.done || []);
    const open = (c, i) => i === 0 || doneList.has(CHAPTERS[i - 1].id) || doneList.has(c.id) || !!(st.chapters || {})[c.id];
    const cont = chapterById(st.last && !doneList.has(st.last) ? st.last : nextChapter(doneList)?.id) || CHAPTERS[0];
    const started = !!(st.chapters || {})[cont.id];
    const opts = [{ id: cont.id, label: `${doneList.has(cont.id) ? 'Play again' : started ? 'Continue' : 'Start'}: ${cont.title}`, sub: subFor(cont, st) }];
    for (const [i, c] of CHAPTERS.entries()) {
      if (c.id === cont.id) continue;
      if (open(c, i)) opts.push({ id: c.id, label: c.title, sub: subFor(c, st) });
      else opts.push({ id: `lock:${c.id}`, label: c.title, sub: `Locked. Finish ${CHAPTERS[i - 1].title.replace(/^[^:]*: /, '')} first` });
    }
    for (const c of PLANNED) if (!chapterById(c.id)) opts.push({ id: `lock:${c.id}`, label: c.title, sub: 'Locked. Still being built' });
    let pick = await ctx.hud.choose({ title: 'Side by Side', text: foundLine(st), options: opts.slice(0, 8) });
    if (pick === null) {
      ctx.end({ quit: true });
      return { update() {} };
    }
    if (String(pick).startsWith('lock:')) pick = cont.id;
    const chapter = chapterById(pick) || CHAPTERS[0];
    const mod = (await chapter.load()).default;

    // ------------------------------------------------------------ the chapter
    // Online, each device drives the character the room gave it. Alone, you start as Roji and swap freely.
    const playing = ctx.online.inRoom ? ctx.online.me : ctx.me;
    let result = null;
    const adv = new Adventure(ctx, {
      save: store,
      onDone: (d) => {
        result = d;
      },
    });
    const net = ctx.online.inRoom ? new Net(ctx, adv) : null;
    await adv.load(mod, { playing, net });
    net?.start(adv.L);
    if (net) {
      ctx.hud.hint(`You are ${NAME[net.mine]}. ${NAME[net.mine === 'roji' ? 'homama' : 'roji']} is on the other screen.`, `You are ${NAME[net.mine]}`);
      ctx.online.progress(chapter.title);
    }
    await ctx.hud.ready();
    // A handle for the test bot (_tools/sbsbot.js): the chapter, its pieces and the two characters
    window.__sbs = {
      adv,
      net,
      L: adv.L,
      mod,
      chapter: chapter.id,
      bot: () => import('../adventure/bot.js').then((m) => m.runBot(adv)),
      // What this page shows, in a line or two (the two-page test reads it from both pages)
      state: () => {
        const r1 = (v) => Math.round(v * 10) / 10;
        const pcs = {};
        for (const p of adv.L.pieces) pcs[p.id] = Object.values(p.state).map((v) => (typeof v === 'number' ? r1(v) : v)).join('/');
        return {
          ch: chapter.id,
          mine: net ? net.mine : adv.playing,
          live: !!net?.live,
          owner: !net || net.owner,
          cp: adv.lastCp?.i || 0,
          drops: adv.drops,
          time: Math.round(adv.time),
          done: !!adv.done,
          roji: adv.actors[0].pos.toArray().map(r1).concat(r1(adv.actors[0].y)).join(','),
          homama: adv.actors[1].pos.toArray().map(r1).concat(r1(adv.actors[1].y)).join(','),
          pcs,
          log: net ? net.log.slice(-6) : [],
        };
      },
    };

    let ended = false;
    return {
      update(dt, t) {
        adv.update(dt, t);
        net?.push(dt);
        if (result && !ended) {
          ended = true;
          const total = result.total || 1;
          const stars = result.drops >= total ? 3 : result.drops >= Math.ceil(total / 2) ? 2 : 1;
          const after = nextChapter(new Set([...(store.get().done || [])]));
          ctx.finish({
            win: true,
            stars,
            title: `${chapter.title} - together`,
            text: `${result.drops} of ${total} ${adv.findName} found, in ${mmss(result.time)}.${after ? ` Next: ${after.title}.` : ' That is every chapter built so far.'}`,
            goal: `Find all the ${adv.findName} in the chapter for three stars`,
            best: { value: result.drops, text: `${result.drops} of ${total} ${adv.findName}` },
          });
        }
      },
      dispose() {
        if (window.__sbs?.adv === adv) delete window.__sbs;
        if (net && !result) keep(adv, net); // a restart into the partner's new session goes on from here
        net?.stop();
        adv.dispose();
      },
    };
  },
};

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// One line under a chapter's name: where it stands, what was found, how long it has been played
function subFor(c, st) {
  const r = (st.chapters || {})[c.id];
  const done = (st.done || []).includes(c.id);
  if (!r && !done) return c.sub || 'Not started';
  const rec = r || {};
  const n = (rec.drops || []).length;
  const what = rec.what || 'dewdrops';
  const found = rec.of ? `${n} of ${rec.of} ${what}` : `${n} ${what}`;
  const where = done ? 'Finished' : rec.cps ? `Flag ${Math.min(rec.cps, (rec.cp || 0) + 1)} of ${rec.cps}` : rec.cp ? 'At the last flag' : 'Started';
  return `${where}, ${found}${rec.time ? `, ${mmss(rec.time)}` : ''}`;
}

function foundLine(st) {
  const drops = Object.values(st.chapters || {}).reduce((n, c) => n + (c.drops || []).length, 0);
  const secs = Object.values(st.chapters || {}).reduce((n, c) => n + (c.time || 0), 0);
  const done = (st.done || []).length;
  return done || drops ? `${done} chapter${done === 1 ? '' : 's'} finished, ${drops} found, ${mmss(secs)} played together.` : 'Roji and Homama, a wish at the fountain, and a garden the size of a country.';
}
