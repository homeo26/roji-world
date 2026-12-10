// Kart Race: Roji, Homama, Kai, Mina, Lulu and Sami on four tracks, with item boxes full of cute items
// (bananas, bouncy balls, heart seekers, the comet, rockets, the star, bubble shields, thunder clouds,
// shock mines, barges, magnets and bolts), drifting with mini turbos, ramps with tricks, a start boost,
// slipstream and coins. Modes: a Grand Prix cup of three races with points and a podium, a single race on
// any unlocked track, and a time trial against the ghost of your best lap.
// Played together online, the partner's kart is the other player, driving on their own device; the
// computer racers belong to the one who opened the race, and each device owns its own racers' items.
// The parts live in src/arena/kartrace/.
import { raceLink } from './races/together.js';
import * as K from './riding/kit.js';
import { TRACKS, CUPS, POINTS, trackById, cupById, unlocked } from './kartrace/tracks.js';
import { createRace, KINDS, RIVALS, KART_OF } from './kartrace/race.js';
import { buildWorld } from './kartrace/world.js';
import { KartHud, fmt } from './kartrace/hud.js';
import { makeSfx } from './kartrace/sfx.js';
import { ITEMS } from './kartrace/items.js';

const LAPS = 3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default {
  id: 'kartrace',
  title: 'Kart Race',
  tagline: 'Items, drifts and four tracks',
  how: 'Race three laps, pick up items and drift through the bends.',
  keys: 'Arrows or A and D steer, hold Space to drift, E uses an item',
  touch: 'The stick steers, hold Drift in the bends, Item uses what you hold',
  goal: 'First place for three stars, the top three for two',

  async start(ctx) {
    const { hud: H, sound, looks, input } = ctx;
    const on = ctx.online;
    const env = ctx.env.outdoor({ fog: [90, 260], shadow: 24 });
    const sfx = makeSfx(sound);
    const hud = new KartHud(ctx, sfx);
    hud.racing(false); // nothing of the race HUD under the menu cards
    const link = raceLink(ctx, { lead: 6600, kinds: KINDS, aiKinds: KINDS });
    const meName = looks[ctx.me].name;
    const partnerName = looks[ctx.partner].name;
    let dead = false;
    let race = null;
    let resultShown = false;
    let panelOpen = false;
    const S = { hud, sfx, link, env, dbg: null, waiting: false, saveGhost: (id, g) => ctx.save(`ghost-${id}`, g) };
    const dbg = {
      fast: 1,
      auto: false,
      nextItem: null,
      get racers() {
        return race?.racers || [];
      },
      get race() {
        return race;
      },
      get phase() {
        return race ? (race.phase === 'over' ? 'podium' : race.phase) : 'menu';
      },
      get raceT() {
        return race?.raceT || 0;
      },
      get L() {
        return race?.L || 1;
      },
      get W() {
        return race?.W;
      },
      get items() {
        return race?.items.list.map((i) => [i.kind, i.owner, Math.round(i.x), Math.round(i.z)]) || [];
      },
      get log() {
        return race?.items.log || [];
      },
      link,
      pick: null,
      cup: null,
      get shown() {
        return resultShown;
      },
      get panel() {
        return panelOpen;
      },
      give: (item, who) => {
        if (!race) return;
        if (who === undefined) return race.give(item);
        const r = race.racers.find((o) => o.slot === who || o.name === who);
        if (r) Object.assign(r, { item, held: ITEMS[item]?.held || 0, count: ITEMS[item]?.count || 0, roulette: 0 });
      },
      use: (aim = 0) => race && race.items.use(race.me, aim),
      warp: (p) => race?.warp(p),
      finishNow: () => race?.finishNow(),
      next: () => panelNext?.(),
    };
    S.dbg = dbg;
    window.__kart = dbg;
    H.buttons({ action: null, jump: null, stick: false });
    H.hint('');

    // ---------------------------------------------------------------- what to play
    const best = () => ctx.load('cups', {}) || {};
    const open = () => unlocked(typeof best() === 'object' ? best() : {});
    // A card dismissed by a tap beside it comes back; closing the game (X or Esc) ends the menu
    async function ask(spec) {
      for (let k = 0; k < 6; k++) {
        const v = await H.choose(spec);
        if (v || dead || !document.body.classList.contains('arena-on')) return v;
        await sleep(120);
      }
      return spec.options[0]?.id || null;
    }
    async function choosePick() {
      const u = open();
      const last = ctx.opts.kartPick;
      const opts = [];
      if (last) opts.push({ id: 'again', label: 'Race again', sub: describe(last) });
      opts.push(
        { id: 'gp', label: 'Grand Prix', sub: 'A cup of three races' },
        { id: 'race', label: 'Single race', sub: 'Any open track' },
        { id: 'trial', label: 'Time trial', sub: 'Race your ghost' },
      );
      const mode = await ask({ title: 'Kart Race', text: 'Item boxes, drifts, ramps and coins. Who will take the trophy?', options: opts });
      if (dead || !mode) return null;
      if (mode === 'again') return last;
      if (mode === 'gp') {
        const locked = CUPS.filter((c) => !u.cups.includes(c.id));
        const id = await ask({
          title: 'Pick a cup',
          text: locked.length ? `The ${locked.map((c) => c.name).join(' and ')} opens when you finish the Heart Cup in the top three.` : 'Three races, points for every place.',
          options: CUPS.filter((c) => u.cups.includes(c.id)).map((c) => ({ id: c.id, label: c.name, sub: c.tracks.map((t) => trackById(t).name).join(', ') })),
        });
        return id ? `gp:${id}` : null;
      }
      const lockedT = TRACKS.filter((t) => !u.tracks.includes(t.id));
      const id = await ask({
        title: mode === 'trial' ? 'Time trial track' : 'Pick a track',
        text: lockedT.length ? `${lockedT.map((t) => t.name).join(' and ')} ${lockedT.length > 1 ? 'open' : 'opens'} with a top three finish in the ${lockedT.some((t) => t.id === 'snow') ? 'cups' : 'Heart Cup'}.` : mode === 'trial' ? 'Three laps on your own. Your best lap comes back as a ghost.' : 'Three laps against everyone.',
        options: TRACKS.filter((t) => u.tracks.includes(t.id)).map((t) => ({ id: t.id, label: t.name, sub: mode === 'trial' && ctx.load(`ghost-${t.id}`, null)?.lap ? `Best lap ${fmt(ctx.load(`ghost-${t.id}`).lap)}` : t.sub })),
      });
      return id ? `${mode}:${id}` : null;
    }
    function describe(pick) {
      const [m, id] = pick.split(':');
      return m === 'gp' ? cupById(id).name : `${m === 'trial' ? 'Time trial, ' : ''}${trackById(id).name}`;
    }
    // The one who joined plays what the starter picked (their setting), or the rematch's pick
    async function joinerPick() {
      const have = on.setting('kr');
      if (typeof have === 'string') return have;
      hud.help(`${partnerName} is picking the race...`, 60000);
      const got = await new Promise((resolve) => {
        const off = on.on('setting', (k, v) => k === 'kr' && typeof v === 'string' && (off(), clearTimeout(tm), resolve(v)));
        const tm = setTimeout(() => (off(), resolve(null)), 45000);
      });
      hud.help('', 10);
      return got;
    }
    let cup = null;
    let trackIds = [];
    let trial = false;
    // ---------------------------------------------------------------- together online
    let mode0 = 'solo';
    if (link.inRoom && !trial) {
      link.onLeave(() => race?.partnerLeft());
    }

    // ---------------------------------------------------------------- the races
    const table = new Map(); // slot -> { name, color, pts, places: [] }
    let panelNext = null;
    let grid = null;
    const nextGrid = new Map();
    if (link.inRoom) link.on('kn', (d) => d && Number.isFinite(d.ri) && Array.isArray(d.g) && nextGrid.set(d.ri, d.g.filter(Number.isFinite)));
    const results = [];

    function standings() {
      return [...table.values()].sort((a, b) => b.pts - a.pts || a.places[a.places.length - 1] - b.places[b.places.length - 1]);
    }

    async function runRace(i) {
      const def = trackById(trackIds[i]);
      const ghost = trial ? ctx.load(`ghost-${def.id}`, null) : null;
      S.waiting = !trial && link.inRoom && (i === 0 ? link.mode !== 'solo' : link.together && !link.left);
      race = createRace(ctx, S, { def, mode: trial ? 'trial' : 'race', laps: LAPS, index: i, grid, ghost: ghost && typeof ghost === 'object' ? ghost : null, cupLabel: cup ? `Race ${i + 1} / ${trackIds.length}` : '' });
      ctx.hud.message(cup && i > 0 ? def.name : i === 0 ? 'Kart Race' : def.name, 1300);
      if (i === 0) hud.pop(def.name, '#fffaf4', 1500);
      // Start together: the first race waits for the other player; later ones meet at the line
      if (!trial && link.inRoom) {
        if (i === 0) {
          link.begin().then((m) => {
            mode0 = m;
            S.waiting = false;
            if (m === 'together' && !dead && race?.W.def === def) race.startTogether();
          });
        } else if (link.together && !link.left) {
          if (link.host) link.send('kn', { ri: i, g: grid });
          link.meet(`r${i}`, 6600).then((at) => {
            S.waiting = false;
            if (!at || dead) return;
            link.at = at;
            if (!link.host && nextGrid.has(i)) race.regrid?.(nextGrid.get(i));
            race.startTogether();
          });
        }
      }
      const res = await race.done;
      results.push(res);
      return res;
    }

    function rowsOf(res, withPts) {
      return res.racers.map((r) => ({ place: r.place, name: r.name, color: r.color, time: r.time, item: r.item, me: r.me, points: POINTS[r.place - 1] || 0, total: table.get(r.slot)?.pts }));
    }

    async function showPanel(spec, autoMs = 0) {
      panelOpen = true;
      let tm = null;
      const p = hud.panel(spec);
      const go = new Promise((resolve) => {
        panelNext = () => resolve('go');
        if (autoMs) tm = setTimeout(() => resolve('go'), autoMs);
      });
      const v = await Promise.race([p, go]);
      clearTimeout(tm);
      panelNext = null;
      panelOpen = false;
      hud.panelOff();
      return v;
    }

    async function main() {
      let pick = null;
      const url = new URLSearchParams(location.search).get('kart');
      if (url && /^(gp|race|trial):[a-z]+$/.test(url)) pick = url;
      else if (on.inRoom && !on.isHost) pick = (await joinerPick()) || ctx.opts.kartPick || null;
      else if (on.inRoom && ctx.opts.kartPick) pick = ctx.opts.kartPick; // a rematch: the same race again
      if (!pick) {
        showBackdrop();
        pick = await choosePick();
      }
      backdrop?.dispose();
      backdrop = null;
      if (dead || !pick) return;
      // Both opened it at once and the other's session won: play what they picked
      if (on.inRoom && !on.isHost && !url) pick = (await joinerPick()) || pick;
      if (on.inRoom && on.isHost) on.setting('kr', pick);
      ctx.opts.kartPick = pick;
      dbg.pick = pick;
      const [mode, pid] = pick.split(':');
      cup = mode === 'gp' ? cupById(pid) : null;
      trackIds = cup ? cup.tracks : [trackById(pid).id];
      trial = mode === 'trial';

      // ---------------------------------------------------------------- controls
      const touch = document.body.classList.contains('touch');
      H.buttons({ action: 'Item', jump: 'Drift', extra: [{ id: 'back', label: 'Look<br>back' }] });
      H.hint('Steer with the arrows or A / D, hold Space to drift, E for an item (hold up to throw ahead, down to fire back), C to look back');
      if (touch) setTimeout(() => !dead && hud.help('Steer with the stick. Hold Drift in a bend, tap Item to use it', 5200), 1500);


      try {
        for (let i = 0; i < trackIds.length; i++) {
          if (dead) return;
          const res = await runRace(i);
          if (dead) return;
          // Points
          for (const r of res.racers) {
            if (!table.has(r.slot)) table.set(r.slot, { slot: r.slot, id: r.id, name: r.name, color: r.color, pts: 0, places: [], me: r.me });
            const t = table.get(r.slot);
            t.pts += POINTS[r.place - 1] || 0;
            t.places.push(r.place);
          }
          const used = res.me.used.slice(0, 3);
          const last = i === trackIds.length - 1;
          if (trial) {
            const laps = res.me.laps.slice(0, LAPS);
            const best0 = res.bestLap;
            await showPanel(
              {
                title: `Time trial: ${trackById(trackIds[i]).name}`,
                sub: `Total ${fmt(res.me.time)}${best0 ? ` · best lap ${fmt(best0)}${res.newBestLap ? ', a new best' : ''}` : ''}`,
                rows: laps.map((t, k) => ({ place: k + 1, name: `Lap ${k + 1}`, color: t === Math.min(...laps) ? '#ffd166' : '#d8d1e2', time: t, me: t === best0 })),
                cols: ['time'],
                button: 'Done',
              },
              12000,
            );
            break;
          }
          await showPanel(
            {
              title: cup ? `${cup.name}, race ${i + 1}: ${trackById(trackIds[i]).name}` : `${trackById(trackIds[i]).name}`,
              sub: res.me.place === 1 ? `${meName} wins the race!` : `${meName} came ${K.ord(res.me.place)}`,
              rows: rowsOf(res, !!cup),
              cols: cup ? ['time', 'item', 'points', 'total'] : ['time', 'item'],
              used,
              button: cup && !last ? 'Next race' : cup ? 'Standings' : 'Podium',
              wait: cup && !last && link.together && !link.left ? `The next race starts when you are both ready` : '',
            },
            cup && !last ? 15000 : 9000,
          );
          if (dead) return;
          if (cup && !last) {
            // The next grid: the last of the standings at the front, like a real cup
            grid = standings()
              .map((t) => t.slot)
              .reverse();
            race.dispose();
            race = null;
            continue;
          }
          if (cup) {
            const st = standings();
            const stRows = st.map((t, k) => ({ place: k + 1, name: t.name, color: t.color, total: t.pts, me: t.me, points: 0 }));
            await showPanel({ title: `${cup.name} standings`, sub: st[0].me ? `${meName} wins the ${cup.name}!` : `${st[0].name} wins the ${cup.name}`, rows: stRows, cols: ['total'], button: 'Podium' }, 9000);
          }
        }
        if (dead) return;
        // ---------------------------------------------------------------- podium and the result card
        const finalOrder = cup ? standings().map((t) => ({ id: t.id, slot: t.slot })) : results[results.length - 1].racers.map((r) => ({ id: r.id, slot: r.slot }));
        if (!trial) race.showPodium(finalOrder);
        await sleep(trial ? 300 : 5200);
        if (dead) return;
        showResult(finalOrder);
      } catch (e) {
        if (!dead) console.error('kart race', e);
      }

    }

    function showResult(finalOrder) {
      resultShown = true;
      const res = results[results.length - 1];
      const roji = looks.roji.name;
      const homama = looks.homama.name;
      if (trial) {
        const t = res.me.time;
        const prev = ctx.load(`trial-${res.me.id}-${trackIds[0]}`, null);
        const isBest = !prev || t < prev;
        if (isBest) ctx.save(`trial-${res.me.id}-${trackIds[0]}`, t);
        // A time trial is rated against your own best: beat it for three stars, come within 3% for two
        const trialStars = prev && t < prev ? 3 : !prev || t <= prev * 1.03 ? 2 : 1;
        ctx.finish({ win: isBest, stars: trialStars, goal: 'Beat your best time on this track for three stars', best: { text: `${trackById(trackIds[0]).name} in ${fmt(t)}` }, title: isBest ? 'A new best time!' : 'Time trial done', text: `${meName} drove ${trackById(trackIds[0]).name} in ${fmt(t)}. Best lap ${res.bestLap ? fmt(res.bestLap) : '-'}${res.newBestLap ? ': the ghost is faster now' : ''}.`, time: t });
        return;
      }
      if (cup) {
        const st = standings();
        const place = st.findIndex((t) => t.me) + 1;
        const pts = st[place - 1].pts;
        const b = best();
        const prev = b?.[cup.id] || 0;
        const before = open();
        if (!prev || place < prev) ctx.save('cups', { ...(typeof b === 'object' ? b : {}), [cup.id]: place });
        const after = open();
        const opened = [...after.tracks.filter((t) => !before.tracks.includes(t)).map((t) => trackById(t).name), ...after.cups.filter((c) => !before.cups.includes(c)).map((c) => cupById(c).name)];
        const rojiWon = st[0].id === 'roji';
        let text = place === 1 ? `${meName} takes the ${cup.name} trophy with ${pts} points!` : `${meName} finished the ${cup.name} ${K.ord(place)} with ${pts} points.`;
        if (rojiWon) text += ` ${homama} cheered the loudest.`;
        if (opened.length) text += ` New: ${opened.join(' and ')}!`;
        ctx.finish({ win: place === 1, title: place === 1 ? `${meName} wins the ${cup.name}!` : `${K.ord(place)} in the ${cup.name}`, text, place, score: pts, stars: place === 1 ? 3 : place <= 3 ? 2 : 1, best: { text: `${K.ord(place)} in the ${cup.name}` } });
        return;
      }
      const me = res.me;
      const place = me.place;
      const winner = res.racers[0];
      const partner = res.racers.find((r) => r.id === ctx.partner);
      let text;
      if (place === 1) {
        const key = `best-${trackIds[0]}`;
        const bt = ctx.load(key, null);
        const isBest = !bt || me.time < bt;
        if (isBest) ctx.save(key, me.time);
        text = `${meName} crossed the line first in ${fmt(me.time)}${isBest ? ', a new best' : ''}.`;
        if (partner) text += partner.place === 2 ? ` ${partnerName} came second and cheered the loudest.` : ` ${partnerName} cheered from beside the podium.`;
      } else if (winner.id === ctx.partner) {
        text = `${partnerName} won this time and shared the trophy with you. You came ${K.ord(place)}. Drift for mini turbos and save a shield for the comet.`;
      } else {
        text = `${winner.name} won this time. You came ${K.ord(place)} in ${fmt(me.time)}. Hold Drift through the bends until the sparks turn pink.`;
      }
      if (winner.id === 'roji' && ctx.me === 'roji' && partner) text = text.replace('cheered the loudest', 'cheered the loudest of all');
      ctx.finish({ win: place === 1, title: place === 1 ? `${meName} wins the Kart Race!` : `${K.ord(place)} place`, text, place, time: me.time, stars: place === 1 ? 3 : place <= 3 ? 2 : 1, best: { text: `${K.ord(place)} on ${trackById(trackIds[0]).name}` } });
    }

    // Until a race is picked there is no track yet, and the start card and the menu would sit on an empty
    // sky: show the home track's start line, with the camera drifting along the grid
    let backdrop = null;
    function showBackdrop() {
      const { THREE, scene, camera } = ctx;
      const def = TRACKS[0];
      const W = buildWorld(ctx, def);
      scene.add(W.group);
      const E = W.theme.env || {};
      scene.background = new THREE.Color(E.sky || def.sky);
      scene.fog = new THREE.Fog(E.sky || def.sky, ...(E.fog || def.fog || [90, 260]));
      const from = new THREE.Vector3();
      const to = new THREE.Vector3();
      let bt = 0;
      backdrop = {
        update(dt) {
          bt += dt;
          const k = Math.sin(bt * 0.22);
          W.T.at(W.S(7 + k * 4), -2.6 + k * 0.8, from).setY(2.5);
          W.T.at(W.S(-10), 0, to).setY(1);
          camera.position.copy(from);
          camera.lookAt(to);
          env.follow(to);
        },
        dispose() {
          W.dispose();
        },
      };
      backdrop.update(0);
    }

    function cleanup() {
      dead = true;
      backdrop?.dispose();
      backdrop = null;
      race?.dispose();
      race = null;
      link.dispose();
      sfx.stop();
      hud.remove();
      if (window.__kart === dbg) delete window.__kart;
    }

    main().catch((e) => !dead && console.error('kart race', e));

    return {
      update(dt, t) {
        link.update();
        if (panelOpen && (input.pressed('action') || input.pressed('enter'))) panelNext?.();
        if (!race) return void backdrop?.update(dt);
        const n = Math.max(1, Math.min(8, Math.round(dbg.fast) || 1));
        race.update(dt, t, n);
      },
      dispose: cleanup,
    };
  },
};
