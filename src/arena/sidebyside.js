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
import { CHAPTERS, chapterById, nextChapter, loadChapter, chapterReachable } from '../adventure/chapters.js';
import { chapterScreen, clock, tidy, readRecord } from '../adventure/screen.js';
import { choose } from '../engine/choose.js';
import { activeRoom } from '../online/profile.js';

const NAME = { roji: 'Roji', homama: 'Homama' };

// The record when this device cannot save (private browsing, a full or blocked storage): the story goes
// on from it until the game is closed, and the chapter screen says so
let unsaved = null;
let roomTried = false; // the wait for a room that is still being entered happens once a page
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default {
  id: 'sidebyside',
  title: 'Side by Side',
  tagline: 'A story for two',
  story: true, // the place card puts it first, with its tagline, not among the minigames
  how: 'Alone, you play one of the two and the other follows: swap any time. Together, open Play together and each of you plays your own.',
  keys: 'WASD to walk, Space to jump twice, E for your tool, C to call, Tab to swap who you are',
  touch: 'Stick to walk, Jump, A for your tool, the name button to call them over',
  goal: 'Each of you has a tool the other does not. Finish a chapter and find its three keepsakes',

  async start(ctx) {
    // A page that was in a room is back in it about half a second after the game is (a reload, a phone
    // that restores the tab). Opened before that, the story used to start alone and never join, while
    // the other player waited in the room. It waits for the room (four seconds at most, once a page) and
    // then opens in it, the way Play again does.
    if (!ctx.online.inRoom && !roomTried && activeRoom()) {
      roomTried = true;
      const A = window.__roji?.arena;
      const cur = A?.current;
      const ready = () => {
        const T = A?.together;
        return !!(T && T.o.room && (T.live() || (T.o.otherHere && !T.o.liveWaits)));
      };
      let inAt = 0;
      for (let t = 0; A && cur && !ready() && t < 4000; t += 100) {
        // in the room and nobody else has shown up within a second and a half: alone it is
        if (A.together?.o.room && (inAt ||= t + 1) && t - inAt > 1500) break;
        if (t === 300) ctx.hud.message(`<span style="font-size:.42em">Opening room ${activeRoom()}...</span>`, 3800);
        await sleep(100);
        if (A.current !== cur || cur.ctx !== ctx) return { update() {} }; // closed meanwhile
      }
      if (A && cur && A.current === cur && ready()) {
        A.again(true); // a session in the room, and the story starts again in it
        return { update() {} };
      }
    }
    // The record goes through tidy() both ways (src/adventure/screen.js), so whatever is in storage reads
    // as a record and nothing in it can grow. A write is read back: if it did not land, the record is
    // kept here and the players are told once.
    let told = false;
    // What is stored may not be a record at all (cut short, damaged, another program's): what is whole
    // in it is kept, and the chapter screen says what happened
    const KEY = 'roji-arena-sidebyside-progress';
    const stored = () => {
      try {
        return readRecord(localStorage.getItem(KEY));
      } catch {
        return readRecord(null); // storage cannot even be read
      }
    };
    const found = stored().state;
    const store = {
      get() {
        const rec = stored().rec;
        return unsaved && !(rec.at >= unsaved.at) ? unsaved : rec; // what is in storage counts again once it is the newer one
      },
      set(v) {
        const rec = tidy(v);
        ctx.save('progress', rec);
        const back = stored();
        if (back.state === 'ok' && back.rec.at === rec.at) {
          unsaved = null;
          return;
        }
        unsaved = rec;
        if (!told) ctx.hud.message('<span style="font-size:.36em">This device is not saving right now.<br>Your progress lasts until you close the game.</span>', 3600);
        told = true;
      },
    };
    // ------------------------------------------------------------ the chapter screen
    // One card per chapter of the whole story, the locked ones too: where it stands, what was found, the
    // time played. Continue is first and wide, so one tap goes on from where the two stopped
    // (src/adventure/screen.js works out what the screen says from the saved record alone).
    const scr = chapterScreen(store.get());
    const css = document.createElement('style');
    css.textContent = `.choose .c-opts button:first-child { grid-column: 1 / -1; } .choose .c-opts button[data-c^="lock:"] { opacity: .55; } .choose p .sbs-how { display: block; margin-top: 4px; font-size: .86em; }`;
    document.head.appendChild(css);
    // One line on how it is played, for the way this device is playing now
    const how = ctx.online.inRoom
      ? `You are ${NAME[ctx.online.me] || 'one of the two'} and ${NAME[ctx.online.partner] || 'the other'} plays on the other device. What you two finish is saved in your room.`
      : 'Alone, you play one of the two and the other follows: swap any time. For two devices, open Play together first.';
    const lost =
      (found === 'lost' ? ' What was saved on this device could not be read, so the story starts again here.' : found === 'mended' ? ' What was saved on this device was damaged: this is what could be read of it.' : '') +
      (unsaved ? ' This device is not saving right now: your progress lasts until you close the game.' : '');
    let pick = await ctx.hud.choose({ title: 'Side by Side', text: `${scr.text}${lost}<span class="sbs-how">${how}</span>`, options: scr.options.slice(0, 10) });
    css.remove();
    const quit = () => {
      ctx.end({ quit: true });
      return { update() {} };
    };
    if (pick === null) return quit();
    if (String(pick).startsWith('lock:')) pick = scr.cont.id;
    const chapter = chapterById(pick) || CHAPTERS[0];
    // Where the time from the tap to the first frame goes (the report's opening table reads these)
    const open = (window.__sbsOpen = { pick: performance.now() });

    // ------------------------------------------------------------ opening the chapter
    // A chapter is fetched when it is picked, and a phone's connection can drop just then: the two get a
    // card with Try again and Back to town, never a screen that stays empty. The same card when the
    // chapter's files arrive but it cannot be set up. Each try fetches again (loadChapter).
    const playing = ctx.online.inRoom ? ctx.online.me : ctx.me;
    const closed = () => !!window.__roji?.arena && window.__roji.arena.current?.ctx !== ctx; // left with the X meanwhile
    let result = null;
    let adv = null;
    let net = null;
    let mod = null;
    for (let tries = 0; ; tries++) {
      let why = null;
      try {
        ctx.hud.message(`<span style="font-size:.42em">${tries ? 'Trying again' : 'Opening'}...</span>`, 1200);
        mod = await Promise.race([loadChapter(chapter, tries).then((m) => m.default), sleep(25000).then(() => Promise.reject(new Error('slow')))]);
        if (!mod || typeof mod.build !== 'function') throw new Error('not a chapter');
        open.fetched = performance.now();
        adv = new Adventure(ctx, {
          save: store,
          onDone: (d) => {
            result = d;
          },
        });
        net = ctx.online.inRoom ? new Net(ctx, adv) : null;
        await adv.load(mod, { playing, net });
        open.built = performance.now();
        break;
      } catch (e) {
        why = e;
        console.warn('side by side: the chapter did not open:', e?.message || e);
        try {
          net?.stop();
          adv?.dispose();
        } catch {
          /* half built: what it made is under the game's scene, which the host clears */
        }
        adv = net = null;
      }
      if (closed()) return { update() {} };
      // A second failure with the chapter's own file in reach: the browser remembers that a file the
      // chapter needs failed, and only starting the page again fetches it. Offer that, and say what it costs.
      const fresh = tries > 0 && why?.message !== 'slow' && (await chapterReachable(chapter));
      if (closed()) return { update() {} };
      const again = await choose({
        title: 'That chapter did not open',
        text: fresh
          ? `The connection is back, but the game has to start again to fetch this chapter. ${unsaved ? 'This device is not saving, so what you did since you opened the game would be lost.' : 'Your progress is saved.'}`
          : `${why?.message === 'slow' ? 'It is taking too long to arrive.' : 'It could not be fetched just now.'} Nothing is lost: check the internet and try again.`,
        options: [fresh ? { id: 'fresh', label: 'Start the game again', sub: 'Then open Side by Side' } : { id: 'again', label: 'Try again', sub: chapter.title }, { id: 'town', label: 'Back to town' }],
        exit: () => {},
      });
      if (again === 'fresh') {
        location.reload();
        return { update() {} };
      }
      if (again !== 'again') return quit();
    }

    // ------------------------------------------------------------ the chapter
    // Online, each device drives the character the room gave it. Alone, you start as Roji and swap freely.
    net?.start(adv.L);
    if (net) {
      ctx.hud.hint(`You are ${NAME[net.mine]}. ${NAME[net.mine === 'roji' ? 'homama' : 'roji']} is on the other screen.`, `You are ${NAME[net.mine]}`);
      ctx.online.progress(chapter.title);
    }
    await ctx.hud.ready();
    open.ready = performance.now();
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
          const rec = store.get();
          const after = nextChapter(new Set(rec.done));
          // With the whole story finished, the last card counts everything: found out of all there is
          const all = chapterScreen(rec);
          ctx.finish({
            win: true,
            team: true, // in a room the card has one line for the pair, not who won
            next: !!after, // the button then reads Next chapter
            stars,
            title: `${chapter.title} - together`,
            text: `${none ? `Finished in ${clock(result.time)}.` : `${result.drops} of ${total} ${adv.findName} found, in ${clock(result.time)}.`}${after ? ` Next: ${after.title}.` : all.finished ? ` ${all.text}` : ' That is every chapter built so far.'}`,
            goal: none ? '' : `Find all the ${adv.findName} in the chapter for three stars`,
            // a best of its own for each chapter: the card of one chapter never shows another's count
            best: none ? { key: chapter.id, value: 1, text: 'Finished' } : { key: chapter.id, value: result.drops, text: `${result.drops} of ${total} ${adv.findName}` },
          });
          // Alone as well, the button goes on with the story when there is more of it (the card's own
          // label comes back for the next game: the host reads it from data-label)
          const btn = document.querySelector('#arena [data-r="again"]');
          if (btn && after && !ctx.online.inRoom) {
            if (!btn.dataset.label) btn.dataset.label = btn.textContent;
            btn.textContent = 'Next chapter';
          }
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
