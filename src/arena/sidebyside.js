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
import { CHAPTERS, chapterById, nextChapter } from '../adventure/chapters.js';
import { chapterScreen, clock } from '../adventure/screen.js';

const NAME = { roji: 'Roji', homama: 'Homama' };

export default {
  id: 'sidebyside',
  title: 'Side by Side',
  tagline: 'A story for two',
  story: true, // the place card puts it first, with its tagline, not among the minigames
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
    // One card per chapter of the whole story, the locked ones too: where it stands, what was found, the
    // time played. Continue is first and wide, so one tap goes on from where the two stopped
    // (src/adventure/screen.js works out what the screen says from the saved record alone).
    const scr = chapterScreen(store.get());
    const css = document.createElement('style');
    css.textContent = `.choose .c-opts button:first-child { grid-column: 1 / -1; } .choose .c-opts button[data-c^="lock:"] { opacity: .55; }`;
    document.head.appendChild(css);
    let pick = await ctx.hud.choose({ title: 'Side by Side', text: scr.text, options: scr.options.slice(0, 10) });
    css.remove();
    if (pick === null) {
      ctx.end({ quit: true });
      return { update() {} };
    }
    if (String(pick).startsWith('lock:')) pick = scr.cont.id;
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
          // A level with nothing to find (the ending) has no count line and three stars
          const none = !result.total;
          const total = result.total || 1;
          const stars = none || result.drops >= total ? 3 : result.drops >= Math.ceil(total / 2) ? 2 : 1;
          const after = nextChapter(new Set([...(store.get().done || [])]));
          ctx.finish({
            win: true,
            stars,
            title: `${chapter.title} - together`,
            text: `${none ? `Finished in ${clock(result.time)}.` : `${result.drops} of ${total} ${adv.findName} found, in ${clock(result.time)}.`}${after ? ` Next: ${after.title}.` : scr.whole ? ' That is the whole story.' : ' That is every chapter built so far.'}`,
            goal: none ? '' : `Find all the ${adv.findName} in the chapter for three stars`,
            best: none ? { value: 1, text: 'Finished' } : { value: result.drops, text: `${result.drops} of ${total} ${adv.findName}` },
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
