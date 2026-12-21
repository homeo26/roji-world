// Football: a 3D match in the Sunny Kicks stadium. Team up with your partner against the Sunny Stars,
// or play one vs one against your partner, each with a goalkeeper. Two short halves, first to 3 goals.
// The ball has real physics (football/ball.js, a fixed 120 Hz step): it rolls, bounces, curls and spins,
// stays at the feet of the kid a person dribbles it with (the computer's players nudge it ahead with each
// touch), and can be lost, tackled loose or saved by a diving keeper. A person's shot is helped onto the goal.
// Controls: stick to run (Sprint or Shift to run faster), hold Shoot to charge and let go to shoot where
// the stick (or the mouse) points; Pass (hold for a lofted pass, Chip in one vs one); on defence the
// buttons are Tackle and Switch (team mode).
// Online (both in a room): the starter picks "Team up" (both against the Sunny Stars) or "Roji vs Homama"
// (each runs their own kid on opposite sides, a computer keeper each). The device that started the game
// (the host) runs the ball, the keepers, the computer players, the clock and the score; the other device
// runs its own kid, plays its own touches on the ball it sees and sends them with the time they happened,
// and the host settles any clash between the two by those times.
import * as THREE from 'three';
import { damp, dampAngle, clamp, lerp } from '../util.js';
import * as K from './riding/kit.js';
import { buildStadium, A } from '../places/football/stadium.js';
import { PAL, makeBall, blobShadow, sfx as FS } from '../places/football/models.js';
import { Link, lerpA } from './duels/link.js';
import { Ball, R, STEP, simulate } from './football/ball.js';
import { shotKick, groundPass, loftKick, chipKick, pokeKick, trajectory, zoneOf } from './football/kicks.js';
import { fieldThink, keeperStep, keeperContact } from './football/ai.js';
import { makeHud, makeButtons, AimDots, makeRing, makeControlMarker } from './football/ui.js';
import { Recorder } from './football/replay.js';
import { Kisses, kissPose } from './football/moments.js';

const { L, W, GW, BX, BZ } = A;
const HALF = 60; // seconds per half
const TO_WIN = 3;
const TEAL = PAL.teal;
const PG = 18; // gravity on the players' hops
const REACH = 0.66; // a foot plays the ball this far from the body
const CONTROL = 14; // a ball faster than this (against the player) bounces off instead of being controlled
const KEEP = 1.9; // a dribbler this far from the ball has lost it
const CARRY = 1.7; // closer than this a dribbled ball is kept at the feet (see carry)
const STUMBLE = 0.3; // seconds a tackled player is off balance
const EDGE = 0.8; // how near the boards a player can stand (see bounds)
const HUMAN_TOP = 5.3;
const SPRINT = 1.22;
const ZONE_COLOR = { low: '#7fd3a7', drive: '#ffd166', high: '#ef5b6f' };
const ZONE_TEXT = { low: 'Low shot', drive: 'Drive', high: 'Power shot' };

const LOOKS = {
  pip: { id: 'pip', name: 'Pip', gender: 'boy', skin: '#fbe6d8', hair: '#b5773d', hairstyle: 'spiky', outfit: 'tee-pants', top: '#ffd166', bottom: '#2c3e66', shoes: '#3b2b3f', accent: '#ffd166' },
  nova: { id: 'nova', name: 'Nova', gender: 'girl', skin: '#c98f68', hair: '#2a1a13', hairstyle: 'buns', outfit: 'tee-pants', top: '#c7a6ff', bottom: '#3b2b3f', shoes: '#ffffff', accent: '#ff9eb5' },
  lulu: { id: 'lulu', name: 'Lulu', gender: 'girl', skin: '#e3b08e', hair: '#4a2c1a', hairstyle: 'ponytail', outfit: 'tee-shorts', top: TEAL, bottom: '#fffaf4', shoes: '#3b2b3f', accent: '#ffd166' },
  teo: { id: 'teo', name: 'Teo', gender: 'boy', skin: '#9c6a4a', hair: '#141010', hairstyle: 'curly', outfit: 'tee-shorts', top: TEAL, bottom: '#fffaf4', shoes: '#ffffff', accent: '#ffd166' },
  ref: { id: 'ref', name: 'Ref', gender: 'boy', skin: '#e3b08e', hair: '#4a2c1a', hairstyle: 'sidepart', outfit: 'tee-shorts', top: '#3b2b3f', bottom: '#3b2b3f', shoes: '#ffffff', accent: '#ffd166' },
};

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const V = () => new THREE.Vector3();
const hyp = Math.hypot;
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const vec3 = (a) => (Array.isArray(a) && a.length === 3 && a.every(Number.isFinite) ? new THREE.Vector3(a[0], a[1], a[2]) : null);
const arr = (v) => [r3(v.x), r3(v.y), r3(v.z)];

export default {
  id: 'football',
  title: 'Football',
  tagline: 'First to 3 goals, two short halves',
  how: 'Score more goals than the other side. First to 3 wins, two short halves.',
  keys: 'WASD run, Shift sprints, hold E to shoot, Space passes or chips',
  touch: 'The stick runs, hold Shoot to aim a shot, Pass and Sprint are buttons',
  goal: 'Win by two goals or more for three stars, a win or a draw for two',

  async start(ctx) {
    const { scene, camera, hud, input, sound, fx, looks } = ctx;
    const env = ctx.env.outdoor({ fog: [70, 230], shadow: 24 });
    const meId = ctx.me;
    const themId = ctx.partner;
    const meName = looks[meId].name;
    const themName = looks[themId].name;
    const isTouch = () => document.body.classList.contains('touch');

    // ---------------------------------------------------------------- the match
    let disposed = false;
    let mode = null; // 'team' | 'duel'
    let phase = 'choose'; // choose | sync | intro | play | goal | replay | cele | reset | half | full | hug | done
    let phaseT = 0;
    let half = 1;
    let clock = 0;
    let kickTeam = 0;
    let firstKick = 0;
    const score = [0, 0];
    let colors = [PAL.pink, TEAL];
    let teamNames = ['', ''];
    let H = null; // the HUD layer
    let marker = null;
    const players = [];
    let me = null; // my own kid
    let mate = null; // the other kid (teammate or opponent)
    let ctl = null; // the kid this device's stick runs (Switch changes it in team mode)
    let ref = null;
    let scorer = null;
    let scoringTeam = -1;
    let goalAt = 0;
    let lastBoardSec = -1;
    let simT = 0;
    let acc = 0;
    let bounceCd = 0;
    let level = clamp(Math.round(+ctx.load('level', 0) || 0), 0, 8);
    const later = [];
    const after = (sec, fn) => later.push({ t: sec, fn });
    const camT = V();
    const camLook = V();
    const tmp = V();
    const dbg = { auto: false, speed: 1, stats: { shots: [0, 0], saves: [0, 0], spills: [0, 0], tackles: [0, 0], passes: [0, 0], goals: [0, 0], posts: 0, steals: [0, 0] } };
    window.__football = dbg;

    // ---------------------------------------------------------------- online
    const link = new Link(ctx.online);
    let net = false; // the two of us play this match together right now
    let played = false; // the match started together (it keeps real time to the end)
    let goAt = 0;
    const now = () => link.now();
    const guest = () => net && !link.host;
    let myTeam = 0;

    // ---------------------------------------------------------------- the stadium and the ball
    const S = buildStadium(ctx, { colors });
    scene.add(S.group);
    const ballM = makeBall(R);
    scene.add(ballM);
    const ballShadow = blobShadow(R * 1.15);
    scene.add(ballShadow);
    // ball.ctrl: the player dribbling it; ball.held: a keeper holding it; ball.last: the last to touch it;
    // ball.kicker: the last field player to kick it (the scorer)
    const ball = Object.assign(new Ball(), { ctrl: null, held: null, last: null, kicker: null, shot: false });
    const disp = { p: new THREE.Vector3(0, R, 0), q: new THREE.Quaternion(), v: V(), off: V() }; // what the screen shows
    const aimDots = new AimDots(scene);
    const kisses = new Kisses(scene, fx);
    const recorder = new Recorder();
    hud.buttons({ action: null, jump: null, stick: false });
    hud.title('Football', 'Sunny Kicks Cup');
    camera.position.set(0, 14, 26);
    camera.lookAt(0, 0, 0);

    const VS = 'Roji vs Homama';
    function askMode() {
      hud
        .choose({
          title: 'How do you want to play?',
          text: `Two short halves. First to 3 goals wins.${level ? ` Sunny Stars level ${level + 1}.` : ''}`,
          options: [
            { id: 'team', label: 'Team up', sub: `${meName} and ${themName} vs the Sunny Stars` },
            { id: 'duel', label: 'One vs one', sub: `${meName} vs ${themName}, a keeper each` },
          ],
        })
        .then((id) => {
          if (disposed) return;
          if (!id) return ctx.end({ quit: true });
          setup(id);
        });
    }
    // In a room the starter picks how the two of them play (the other device gets the same answer),
    // then both wait for each other
    async function askTogether() {
      const id = await hud.choose({
        title: 'How shall we play together?',
        text: `Two short halves. First to 3 goals wins.`,
        options: [
          { id: 'team', label: 'Team up', sub: `${meName} and ${themName} vs the Sunny Stars` },
          { id: 'versus', label: VS, sub: `${meName} against ${themName}, a keeper each` },
        ],
      });
      if (disposed) return;
      if (!id) return ctx.end({ quit: true });
      const m = id === 'versus' ? 'duel' : 'team';
      const text = m === 'duel' ? `${themName} is invited to play against you, a keeper each.` : `${themName} is invited to team up with you against the Sunny Stars.`;
      const yes = await link.begin({ title: `Waiting for ${themName}`, text, solo: 'Play without them', exit: () => ctx.end({ quit: true }) });
      if (disposed) return;
      if (!yes) return setup(m);
      net = played = true;
      setup(m);
      phase = 'sync';
      phaseT = 0;
      if (link.host) {
        goAt = now() + 1200;
        link.send('go', { at: goAt });
      }
    }
    if (!link.inRoom) askMode();
    else askTogether();

    // ---------------------------------------------------------------- people
    function gloves(kid, color) {
      for (const arm of kid.arms) {
        const gl = K.ball(0.072, color, { rough: 0.5 }, 10);
        gl.position.set(0, -0.29, 0.01);
        gl.scale.set(1, 1.1, 0.9);
        arm.add(gl);
      }
    }
    function makePlayer({ look, name, team, role, kidId = null, top }) {
      const kid = ctx.makeKid(look);
      if (role === 'keeper') gloves(kid, team === 0 ? '#fffaf4' : '#ffd166');
      kid.onEmoteFx = (type) => type === 'heart' && fx.heartsAt(kid.head.localToWorld(new THREE.Vector3(0, 0.75, 0)), 4);
      if (typeof look !== 'string') K.lowpoly(kid.root, 0.6);
      K.bakeLiveKid(kid);
      scene.add(kid.root);
      const pl = {
        idx: players.length,
        name,
        team,
        role,
        kidId,
        human: false, // a person runs this kid
        remote: false, // host: the other device runs it
        kid,
        ring: makeRing(scene, colors[team]),
        p: V(),
        v: V(),
        want: V(),
        go: { x: 0, z: 0, spd: 0, sprint: false },
        aim: new THREE.Vector3(team === 0 ? 1 : -1, 0, 0),
        yaw: team === 0 ? Math.PI / 2 : -Math.PI / 2,
        turn: 0,
        y: 0,
        vy: 0,
        top,
        touchCd: 0,
        cd: 0,
        kickT: -1,
        hold: 0,
        passHold: 0,
        queued: null,
        dash: 0,
        dashDir: V(),
        dashHit: false,
        rec: 0,
        stun: 0,
        tackleCd: 0,
        think: Math.random() * 0.2,
        plan: null,
        planT: 0,
        own: 0,
        callFor: 0,
        receiving: 0,
        dive: null,
        scan: 0,
        set: 0,
        holdBall: 0,
        faceCam: false,
        kiss: -1,
        hugAt: null,
        spot: V(),
        tag: null,
        sprinting: false,
        far: 0, // seconds the ball they dribble has been out of their reach (carry)
      };
      players.push(pl);
      return pl;
    }

    function setup(id) {
      mode = id;
      const team = mode === 'team';
      // the same players in the same order on both devices: the host's kid first
      const firstId = net && !link.host ? themId : meId;
      const secondId = firstId === meId ? themId : meId;
      if (team) colors = [PAL.pink, TEAL];
      else {
        const a = looks[firstId].top || PAL.pink;
        let b = looks[secondId].top || PAL.blue;
        const ca = new THREE.Color(a);
        const cb = new THREE.Color(b);
        if (Math.abs(ca.r - cb.r) + Math.abs(ca.g - cb.g) + Math.abs(ca.b - cb.b) < 0.25) b = TEAL;
        colors = [a, b];
      }
      const lv = 1 + level * 0.025;
      const first = makePlayer({ look: firstId, name: looks[firstId].name, team: 0, role: 'field', kidId: firstId, top: HUMAN_TOP });
      const second = makePlayer({ look: secondId, name: looks[secondId].name, team: team ? 0 : 1, role: 'field', kidId: secondId, top: net ? HUMAN_TOP : team ? 5.05 : 5.0 * lv });
      me = first.kidId === meId ? first : second;
      mate = me === first ? second : first;
      me.human = true;
      if (net) {
        mate.human = true;
        mate.remote = link.host;
      }
      if (team) {
        makePlayer({ look: LOOKS.lulu, name: 'Lulu', team: 1, role: 'field', top: 4.85 * lv });
        makePlayer({ look: LOOKS.teo, name: 'Teo', team: 1, role: 'field', top: 4.75 * lv });
      }
      makePlayer({ look: LOOKS.pip, name: 'Pip', team: 0, role: 'keeper', top: 4.3 });
      makePlayer({ look: LOOKS.nova, name: 'Nova', team: 1, role: 'keeper', top: 4.3 });
      myTeam = me.team;
      ctl = me;
      teamNames = team ? [`${me.name} and ${mate.name}`, 'Sunny Stars'] : [first.name, second.name];

      // the referee with a whistle
      const rk = ctx.makeKid(LOOKS.ref);
      const whistle = K.cyl(0.022, 0.022, 0.07, '#ffd166', 8, { metal: 0.4, rough: 0.3 });
      whistle.rotation.x = Math.PI / 2;
      whistle.position.set(0.05, 0.6, 0.2);
      rk.body.add(whistle);
      const cord = K.cyl(0.006, 0.006, 0.3, '#ef5b6f', 4);
      cord.position.set(0.02, 0.7, 0.16);
      cord.rotation.z = 0.4;
      rk.body.add(cord);
      K.lowpoly(rk.root, 0.6);
      K.bakeLiveKid(rk);
      scene.add(rk.root);
      ref = { kid: rk, p: new THREE.Vector3(0, 0, -W + 1.2), v: V(), yaw: 0, turn: 0, blow: 0 };

      for (const p of players) p.ring.material.color.set(colors[p.team]);
      H = makeHud(players, colors);
      marker = makeControlMarker(scene, colors[me.team]);
      const lvTxt = team && !net ? ` (level ${level + 1})` : '';
      hud.title('Football', team ? `${me.name} and ${mate.name} vs Sunny Stars${lvTxt}` : `${first.name} vs ${second.name}`);
      hud.buttons({ action: 'Shoot', jump: team ? 'Pass' : 'Chip', extra: [{ id: 'sprint', label: 'Sprint' }] });
      hud.hint(team ? `WASD run, Shift sprint, hold E or the mouse to shoot, Space pass (hold to loft), E tackle${net ? '' : ', Q switch'}` : 'WASD run, Shift sprint, hold E or the mouse to shoot, Space chip, E tackle');
      firstKick = 0;
      kickTeam = 0;
      placeKickoff(true);
      updateHud();
      phase = 'intro';
      phaseT = 0;
    }

    // ---------------------------------------------------------------- helpers
    const field = (team) => players.filter((p) => p.team === team && p.role === 'field');
    const keeperOf = (team) => players.find((p) => p.team === team && p.role === 'keeper');
    const dist = (a, b) => hyp(a.x - b.x, a.z - b.z);
    const sgn = (team) => (team === 0 ? 1 : -1); // the direction a team attacks
    const setBtn = makeButtons();
    const roji = () => players.find((p) => p.kidId === 'roji');
    const homama = () => players.find((p) => p.kidId === 'homama');

    function updateHud() {
      const left = Math.max(0, HALF - clock);
      hud.score(`<span class="fb-score"><b style="color:${colors[0]}">${score[0]}</b> : <b style="color:${colors[1]}">${score[1]}</b><small>${half === 1 ? '1st' : '2nd'} ${fmt(left)}</small></span>`);
      const sec = Math.ceil(left);
      if (sec !== lastBoardSec) {
        lastBoardSec = sec;
        S.board.set({ a: score[0], b: score[1], nameA: mode === 'team' ? 'Us' : teamNames[0], nameB: mode === 'team' ? 'Stars' : teamNames[1], colorA: colors[0], colorB: colors[1], top: 'SUNNY KICKS CUP', sub: `${half === 1 ? '1st half' : '2nd half'}   ${fmt(left)}` });
      }
    }

    function kickoffSpots(kTeam) {
      for (const team of [0, 1]) {
        const s = -sgn(team); // own half side
        const kicks = team === kTeam;
        field(team).forEach((p, i) => {
          if (i === 0) p.spot.set(kicks ? s * 0.45 : s * 3.6, 0, kicks ? 0 : -1.2);
          else p.spot.set(s * (kicks ? 4.6 : 5.8), 0, kicks ? -3.4 : 2.8);
        });
        keeperOf(team).spot.set(s * (L - 0.6), 0, 0);
      }
    }
    function placeKickoff(snap) {
      kickoffSpots(kickTeam);
      for (const p of players) {
        if (snap) {
          p.p.copy(p.spot);
          p.v.set(0, 0, 0);
        }
        p.yaw = p.team === 0 ? Math.PI / 2 : -Math.PI / 2;
        p.hold = p.passHold = p.receiving = p.callFor = p.dash = p.stun = p.rec = p.own = 0;
        p.queued = null;
        p.dive = null;
        p.plan = null;
        p.set = 0;
        p.kiss = -1;
        p.hugAt = null;
        p.kid.danceLoop = false;
      }
      if (snap) {
        ball.set(new THREE.Vector3(0, R, 0), V(), V());
        ball.inGoal = 0;
        ball.ctrl = field(kickTeam)[0];
        ball.held = null;
        ball.last = ball.kicker = ball.ctrl;
        ball.shot = false;
        disp.off.set(0, 0, 0);
        if (ref) ref.p.set(0, 0, -W + 1.4);
      }
    }

    // A word at the top of the screen; the host also sends the other device theirs.
    // lines: { [player index]: text, '*': text for everyone else }
    function popFor(lines, color, ms) {
      const pick = (pl) => (pl && pl.idx in lines ? lines[pl.idx] : lines['*']);
      const mine = pick(me);
      if (mine) H.pop(mine, color, ms);
      if (net && link.host && mate?.remote) {
        const v = pick(mate);
        if (v) link.add(['p', v, color, ms]);
      }
    }
    const popAll = (text, color, ms) => popFor({ '*': text }, color, ms);
    function sfx(kind, k = 0.5) {
      if (kind === 'kick') FS.kick(sound, k);
      else if (kind === 'bounce') FS.bounce(sound, k);
      else if (kind === 'post') FS.post(sound);
      else if (kind === 'net') FS.net(sound);
      else if (kind === 'dive' || kind === 'swoosh') sound.ui('swoosh');
      else if (kind === 'pop') sound.ui('pop');
      if (net && link.host && kind !== 'bounce') link.add(['s', kind, r2(k)]);
    }
    function blow(kind = 'short') {
      FS.whistle(sound, kind);
      if (ref) ref.blow = kind === 'short' ? 0.7 : 1.4;
    }
    let chipT = 0;
    let chipFor = null;
    function chipText(text, pl, sec = 0.9) {
      const el = H.ui.$('.rr-chip');
      el.textContent = text;
      el.classList.add('on');
      chipT = sec;
      chipFor = pl;
    }

    // ---------------------------------------------------------------- kicks
    // The last contact that decided where the ball goes (a kick, a first touch, a tackle, a save), for
    // settling a clash with a touch the other device sent: { at: shared time, by: player }
    const hc = { at: 0, by: null };
    let cs = 0;
    function contact(pl, at = now()) {
      hc.at = at;
      hc.by = pl;
      cs++;
    }

    // kinds: { kind: 'shot', aim, k, err } | { kind: 'pass', to, lofted, throwIt } | { kind: 'chip', aim } | { kind: 'loft', aim }
    function queueKick(pl, spec) {
      pl.queued = { ...spec, age: 0 };
    }
    function kickOf(pl, spec, b) {
      const s = sgn(pl.team);
      if (spec.kind === 'shot') {
        const r = shotKick(b.p, spec.aim, spec.k, s, { err: spec.err });
        return { v: r.v, w: r.w, shot: spec.aim.x * s > 0.2, power: spec.k, zone: r.zone };
      }
      if (spec.kind === 'chip') {
        const r = chipKick(b.p, spec.aim, s);
        return { v: r.v, w: r.w, shot: true, power: 0.55 };
      }
      if (spec.kind === 'space') {
        const to = { x: clamp(b.p.x + spec.aim.x * 9, -L + 1, L - 1), z: clamp(b.p.z + spec.aim.z * 9, -W + 0.8, W - 0.8) };
        const r = groundPass(b.p, to, 1.5);
        return { v: r.v, w: r.w, shot: false, power: 0.4 };
      }
      if (spec.kind === 'loft') {
        const to = { x: clamp(b.p.x + spec.aim.x * 11, -L + 1, L - 1), z: clamp(b.p.z + spec.aim.z * 11, -W + 0.8, W - 0.8) };
        const r = loftKick(b.p, to, 1.05, 8);
        return { v: r.v, w: r.w, shot: false, power: 0.6 };
      }
      const to = spec.to;
      const d0 = dist(to.p, b.p);
      const lead = tmp.copy(to.p).addScaledVector(to.v, d0 / (spec.lofted ? 11 : 9.5));
      lead.x = clamp(lead.x, -L + 0.8, L - 0.8);
      lead.z = clamp(lead.z, -W + 0.6, W - 0.6);
      const d = dist(lead, b.p);
      const r = spec.lofted || spec.throwIt ? loftKick(b.p, lead, clamp(d / (spec.throwIt ? 13 : 11), 0.45, 1.3), spec.throwIt ? 2 : 8) : groundPass(b.p, lead, clamp(3 + d * 0.1, 3, 5));
      return { v: r.v, w: r.w, shot: false, power: 0.4, to: to.idx };
    }
    // The kick leaves the foot (the host's ball, or this device's own ball online)
    function applyKick(pl, r, b = ball) {
      b.v.copy(r.v);
      b.w.copy(r.w);
      if (b.p.y < R + 0.01 && r.v.y > 0) b.p.y = R + 0.002;
      b.ctrl = null;
      b.held = null;
      b.last = pl;
      if (pl.role === 'field') b.kicker = pl;
      b.shot = !!r.shot;
      pl.touchCd = 0.32;
      pl.kickT = 0;
      pl.own = 0;
      pl.hold = pl.passHold = 0;
      pl.queued = null;
      if (pl.role === 'keeper') {
        pl.cd = 0.6;
        pl.holdBall = 0;
      }
      if (r.to != null && players[r.to]) players[r.to].receiving = 1.3;
      if (r.shot) dbg.stats.shots[pl.team]++;
      else if (r.to != null) dbg.stats.passes[pl.team]++;
      sfx('kick', r.power ?? 0.5);
      if (r.zone === 'drive' && r.power > 0.72 && b === ball) popFor({ [pl.idx]: 'Power shot!' }, colors[pl.team], 700);
    }
    const inReach = (pl, b) => (b.held === pl ? true : hyp(b.p.x - pl.p.x, b.p.z - pl.p.z) <= R + 0.62 && b.p.y < 0.8);

    function tackle(pl, dx, dz) {
      if (pl.tackleCd > 0 || pl.dash > 0 || pl.stun > 0 || pl.rec > 0) return false;
      const l = hyp(dx, dz);
      if (l > 0.05 && l < 3.5) pl.dashDir.set(dx / l, 0, dz / l);
      else pl.dashDir.set(Math.sin(pl.yaw), 0, Math.cos(pl.yaw));
      pl.dash = 0.28;
      pl.dashHit = false;
      pl.tackleCd = pl.human ? 0.75 : Math.max(0.8, 1.35 - level * 0.06);
      pl.hold = pl.passHold = 0;
      pl.yaw = Math.atan2(pl.dashDir.x, pl.dashDir.z);
      sfx('swoosh');
      return true;
    }

    // The ball's path for the next seconds, for the computer players (cached)
    const path = [];
    let pathT = -1;
    let pathCs = -1;
    function ballPath() {
      if (simT - pathT < 0.1 && pathCs === cs) return path;
      pathT = simT;
      pathCs = cs;
      path.length = 0;
      path.push({ x: ball.p.x, y: ball.p.y, z: ball.p.z, t: 0 });
      if (ball.held) return path;
      let i = 0;
      simulate(ball.p, ball.v, ball.w, 2.4, (b, t) => {
        if (++i % 12 === 0) path.push({ x: b.p.x, y: b.p.y, z: b.p.z, t });
        return false;
      });
      return path;
    }

    function keeperCatch(kp, wasShot) {
      takeBack();
      ball.held = kp;
      ball.ctrl = kp;
      ball.last = kp;
      ball.v.set(0, 0, 0);
      ball.w.set(0, 0, 0);
      ball.shot = false;
      kp.holdBall = 0;
      contact(kp);
      sfx('pop');
      if (wasShot) {
        dbg.stats.saves[kp.team]++;
        popAll(`${kp.name} catches it!`, colors[kp.team], 900);
        S.crowd.cheer(0.4);
      }
    }
    function keeperSave(kp, kind, wasShot) {
      takeBack();
      contact(kp);
      sfx('kick', 0.5);
      if (wasShot) dbg.stats.saves[kp.team]++;
      if (kind === 'spill') {
        dbg.stats.spills[kp.team]++;
        popAll('Spilled it!', '#ffffff', 800);
      } else popAll(`${kp.name} saves!`, colors[kp.team], 900);
      S.crowd.cheer(0.5);
    }

    // What the computer players see and do (football/ai.js)
    const g = {
      players,
      ball,
      get time() {
        return simT;
      },
      sgn,
      field,
      keeperOf,
      // (the Sunny Stars' skill climbs 1.3 a level, to 10.4 at the top: with the ball at their feet and their
      // shots on the goal, the two players had become too much for the upper levels as they stood)
      level: (team) => (net && mode === 'duel' ? 3 : team === myTeam ? 3 : level * 1.3),
      rand: Math.random,
      ballPath,
      shoot: (pl, aim, k, err) => queueKick(pl, { kind: 'shot', aim, k, err }),
      pass: (pl, to, lofted, throwIt = false) => queueKick(pl, { kind: 'pass', to, lofted, throwIt }),
      tackle,
      keeperCatch,
      keeperSave,
      say: (kind, pl) => kind === 'fingertip' && popAll('Fingertips!', colors[pl.team], 700),
      sound: sfx,
    };

    // ---------------------------------------------------------------- touching the ball
    // What a player's feet do with ball b this step: a dribbling touch that nudges it ahead, a first
    // touch that brings it under control, a tackle's poke, or a bounce off the body. Each *Of() works
    // out the new velocity and spin; the caller applies it (the host to its ball, the other device to
    // its own copy, then sends it).
    // where a player means to take the ball: the stick for the kid you run, else where it runs
    function moveDir(pl) {
      if (pl.intent && pl === ctl && !dbg.auto) return [pl.intent.x, pl.intent.z, hyp(pl.want.x, pl.want.z)];
      const l = hyp(pl.want.x, pl.want.z);
      return l > 0.4 ? [pl.want.x / l, pl.want.z / l, l] : null;
    }
    function touchKind(pl, b) {
      if (pl.stun > 0 || pl.y > 0.35 || b.held) return null;
      const dx = b.p.x - pl.p.x;
      const dz = b.p.z - pl.p.z;
      const d = hyp(dx, dz);
      if (pl.dash > 0 && !pl.dashHit && b.ctrl !== pl) {
        const fx = pl.p.x + pl.dashDir.x * 0.3;
        const fz = pl.p.z + pl.dashDir.z * 0.3;
        if (hyp(b.p.x - fx, b.p.z - fz) < R + 0.48 && b.p.y < 0.85) return { kind: 'poke', dx, dz, d };
      }
      if (d > REACH + 0.1) return null;
      if (pl.touchCd <= 0 && !pl.queued && b.p.y < 0.62 && d <= REACH && b.ctrl === pl) {
        if (!pl.human) return { kind: 'dribble', dx, dz, d };
      } else if (pl.touchCd <= 0 && !pl.queued && b.p.y < 0.62 && d <= REACH) {
        // a ball someone dribbles close to their feet is won only by a tackle; one they let run is anyone's.
        // A person takes it off a computer player by getting a foot to it first (nearer to the ball than
        // its dribbler is): running in for the ball wins it, without having to time the Tackle button.
        const c = b.ctrl;
        const cd = c && c !== pl ? hyp(b.p.x - c.p.x, b.p.z - c.p.z) : 9;
        // (clearly first, the higher the level: by 5 cm at the first, by 30 cm at the last)
        const theirs = cd < 1.0 && (pl.human && !c.human ? cd < d - 0.05 - helpLevel() * 0.03 : cd < d + 0.3 || simT - (b.touchAt || 0) < 0.3);
        const rv = hyp(b.v.x - pl.v.x, b.v.z - pl.v.z);
        if (!theirs && rv <= CONTROL) return { kind: 'first', dx, dz, d, rv };
      }
      if (d < R + 0.24 && b.p.y - R < 1.1) {
        const nx = dx / (d || 1);
        const nz = dz / (d || 1);
        // the body: someone else's ball bounces off; our own is pushed along, never walked through
        if (b.ctrl === pl) return { kind: 'push', nx, nz, d };
        // (not the ball they have just kicked: struck from the far side of their body, toward where they
        // aim, it used to bounce straight back off their own legs)
        if (b.last === pl && pl.touchCd > 0.08) return null;
        if ((b.v.x - pl.v.x) * nx + (b.v.z - pl.v.z) * nz < -0.3) return { kind: 'block', nx, nz, d };
      }
      return null;
    }
    // Close control, for the kids a person runs. The ball they dribble stays at their feet: just ahead of
    // the way the stick points, round them when they turn, still when they stand.
    // It used to be nudged ahead by a touch every quarter of a second and then roll free, as the computer's
    // players still dribble. For a person that ran it 0.7 to 1.2 m off the foot, which the computer's
    // defenders read as a loose ball and tackled at once; it kept its old line through a turn; it rolled
    // away from a player who stopped; and against the boards its own dribbler pinned it there (a casual
    // match had it at the boards for 27% of the play).
    function carry(pl, b, h) {
      if (pl.stun > 0 || pl.y > 0.35 || b.p.y > R + 0.25) return;
      const dx = b.p.x - pl.p.x;
      const dz = b.p.z - pl.p.z;
      const d = hyp(dx, dz);
      if (d > CARRY || d < 1e-4) return;
      // a ball that will not come (it lies beyond a post, a net or another player) is not theirs for long
      pl.far = d > REACH + 0.3 ? pl.far + h : 0;
      if (pl.far > 0.6) {
        pl.far = 0;
        b.ctrl = null;
        return;
      }
      const m = moveDir(pl);
      const sp = hyp(pl.v.x, pl.v.z);
      const want = m ? Math.atan2(m[0], m[1]) : pl.yaw;
      const at = Math.atan2(dx, dz);
      const turn = Math.atan2(Math.sin(want - at), Math.cos(want - at));
      // it goes round the player, never through them: at most a step of the way round at a time
      const ang = at + clamp(turn, -1.1, 1.1);
      // a stride's length ahead, a little more at a run, and tapped on with each step
      const lead = 0.56 + sp * 0.035 + (pl.sprinting ? 0.08 : 0) + (sp > 1 ? Math.sin(simT * 11 + pl.idx) * 0.045 : 0);
      const rad = Math.abs(turn) > 1.1 ? clamp(d, 0.52, lead) : lead;
      const tx = pl.p.x + Math.sin(ang) * rad;
      const tz = pl.p.z + Math.cos(ang) * rad;
      b.v.x = damp(b.v.x, pl.v.x + (tx - b.p.x) * 11, 18, h);
      b.v.z = damp(b.v.z, pl.v.z + (tz - b.p.z) * 11, 18, h);
      if (b.p.y <= R + 0.02) b.v.y = Math.min(b.v.y, 0);
      Ball.rolling(b.v, b.w);
      if (d <= REACH + 0.25) b.touchAt = simT;
    }
    // The computer's players dribble with a touch every quarter of a second that rolls the ball on ahead of
    // them (so a person can get a foot to it first)
    function dribbleOf(pl, dx, dz, d) {
      const m = moveDir(pl);
      const out = { v: V(), w: V(), cd: 0.12 };
      if (!m) {
        // standing: stop it under the sole
        out.v.set(pl.v.x * 0.6, 0, pl.v.z * 0.6);
        Ball.rolling(out.v, out.w);
        return out;
      }
      const [mx, mz, ml] = m;
      const sp = Math.max(hyp(pl.v.x, pl.v.z), ml * 0.8);
      const fast = pl.sprinting;
      let vb = sp * (fast ? 1.27 : 1.1) + (fast ? 0.6 : 0.35);
      const along = dx * mx + dz * mz;
      const ex = dx - mx * along;
      const ez = dz - mz * along;
      out.cd = fast ? 0.2 : 0.26;
      if (along / (d || 1) < 0.35) {
        // a sharp turn: it is dragged round, slower
        vb = vb * 0.5 + 0.3;
        out.cd = 0.34;
      }
      out.v.set(mx * vb - ex * 2.2, 0, mz * vb - ez * 2.2);
      Ball.rolling(out.v, out.w);
      return out;
    }
    function firstTouchOf(pl, b, rv) {
      const s = sgn(pl.team);
      // a person steers it with the stick; the computer settles it toward the goal it attacks
      const m = pl === ctl && !dbg.auto ? moveDir(pl) : null;
      let mx;
      let mz;
      let vb;
      if (m) {
        [mx, mz] = m;
        vb = hyp(pl.v.x, pl.v.z) * 1.02 + 0.5;
      } else {
        const gx = s * L - pl.p.x;
        const gz = -pl.p.z * 0.6;
        const gl0 = hyp(gx, gz) || 1;
        mx = (gx / gl0) * 0.8 + Math.sin(pl.yaw) * 0.2;
        mz = (gz / gl0) * 0.8 + Math.cos(pl.yaw) * 0.2;
        const ml = hyp(mx, mz) || 1;
        mx /= ml;
        mz /= ml;
        vb = Math.min(hyp(pl.v.x, pl.v.z), 3.5) * 0.9 + 0.6;
      }
      // a hard ball is harder to kill: some of it carries on
      const q = clamp((rv - 4) / 22, 0, 0.35) * (pl.human ? 0.7 : 1) + Math.random() * 0.06;
      const v = new THREE.Vector3(mx * vb + b.v.x * q, Math.max(0, b.v.y) * 0.2, mz * vb + b.v.z * q);
      return { v, w: Ball.rolling(v) };
    }
    function blockOf(pl, b, nx, nz) {
      const into = (b.v.x - pl.v.x) * nx + (b.v.z - pl.v.z) * nz;
      const v = b.v.clone();
      v.x -= nx * into * 1.4;
      v.z -= nz * into * 1.4;
      v.multiplyScalar(0.8);
      return { v, w: b.w.clone().multiplyScalar(0.3) };
    }
    function pushOut(pl, b, nx, nz) {
      b.p.x = pl.p.x + nx * (R + 0.24);
      b.p.z = pl.p.z + nz * (R + 0.24);
      const into = (b.v.x - pl.v.x) * nx + (b.v.z - pl.v.z) * nz;
      if (into < 0) {
        b.v.x -= nx * into;
        b.v.z -= nz * into;
      }
    }
    const pokeOf = (pl, dx, dz, d) => pokeKick(pl.dashDir, { x: dx / (d || 1), z: dz / (d || 1) });

    function stumble(pl) {
      pl.stun = STUMBLE;
      pl.kid.squash = 0.75;
      pl.hold = pl.passHold = 0;
      pl.queued = null;
      if (pl.remote) link.send('stun', {});
    }

    // The host's ball against every player it runs, then the keepers' hands
    function touches() {
      for (const pl of players) {
        if (pl.remote || pl.role === 'keeper') continue;
        if (ball.ctrl === pl && pl.human && !ball.held && !following) carry(pl, ball, STEP);
        const t = touchKind(pl, ball);
        if (!t) continue;
        if (t.kind === 'push') {
          if (!following) pushOut(pl, ball, t.nx, t.nz);
          continue;
        }
        if (t.kind === 'dribble') {
          const r = dribbleOf(pl, t.dx, t.dz, t.d);
          ball.v.copy(r.v);
          ball.w.copy(r.w);
          ball.touchAt = simT;
          pl.touchCd = r.cd;
          continue;
        }
        const prev = ball.ctrl;
        takeBack();
        if (t.kind === 'first') {
          const r = firstTouchOf(pl, ball, t.rv);
          ball.v.copy(r.v);
          ball.w.copy(r.w);
          ball.ctrl = pl;
          ball.last = pl;
          ball.shot = false;
          ball.touchAt = simT;
          pl.touchCd = 0.24;
          pl.own = 0;
          pl.receiving = 0;
          pl.think = 0;
          sfx('kick', 0.15);
          if (prev && prev.team !== pl.team && prev.role === 'field') {
            dbg.stats.steals[pl.team]++;
            popFor({ [pl.idx]: 'Got it!', '*': `${pl.name} nicks it!` }, colors[pl.team], 800);
          }
        } else if (t.kind === 'poke') {
          const victim = prev && prev !== pl && dist(prev.p, ball.p) < 1.3 ? prev : null;
          const r = pokeOf(pl, t.dx, t.dz, t.d);
          ball.v.copy(r.v);
          ball.w.copy(r.w);
          ball.ctrl = null;
          ball.last = pl;
          ball.shot = false;
          pl.dashHit = true;
          pl.dash = Math.min(pl.dash, 0.05);
          pl.touchCd = 0.12;
          dbg.stats.tackles[pl.team]++;
          sfx('kick', 0.45);
          if (victim) {
            stumble(victim);
            popFor({ [pl.idx]: 'Tackle!', [victim.idx]: `${pl.name} tackles you!`, '*': `${pl.name} tackles!` }, colors[pl.team], 800);
          }
        } else {
          // (only a hard ball takes a moment to bring down: a slow one off the body is played at once.
          // Every bump used to cost 0.15 s, so a ball rolling back into a player again and again was never
          // theirs to play)
          const hard = hyp(ball.v.x - pl.v.x, ball.v.z - pl.v.z) > 4;
          const r = blockOf(pl, ball, t.nx, t.nz);
          ball.v.copy(r.v);
          ball.w.copy(r.w);
          ball.p.x = pl.p.x + t.nx * (R + 0.25);
          ball.p.z = pl.p.z + t.nz * (R + 0.25);
          if (prev && prev !== pl) ball.ctrl = null;
          ball.last = pl;
          ball.shot = false;
          if (hard) pl.touchCd = Math.max(pl.touchCd, 0.15);
          sfx('kick', 0.3);
        }
        contact(pl);
      }
      for (const kp of players) if (kp.role === 'keeper' && !kp.remote) keeperContact(g, kp);
    }

    // Kicks waiting for the ball to be in reach (a dribbled ball rolls a little ahead)
    function kicks(h) {
      for (const pl of players) {
        if (pl.remote || !pl.queued) continue;
        pl.queued.age += h;
        if (pl.queued.age > 0.65 || pl.stun > 0) {
          pl.queued = null;
          continue;
        }
        if (!inReach(pl, ball)) continue;
        if (ball.held ? ball.held !== pl : ball.ctrl && ball.ctrl !== pl) {
          pl.queued = null;
          continue;
        }
        applyKick(pl, kickOf(pl, pl.queued, ball));
        contact(pl);
      }
    }

    // ---------------------------------------------------------------- the stick and the buttons
    // The mouse aims on a desktop (when it moved lately) and its left button shoots like the Shoot key
    const mouse = { ndc: new THREE.Vector2(), moved: -1e9, down: false, justDown: false };
    const dom = ctx.renderer.domElement;
    const onMove = (e) => {
      if (e.pointerType !== 'mouse') return;
      mouse.ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      mouse.moved = performance.now();
    };
    const onDown = (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      onMove(e);
      mouse.down = mouse.justDown = true;
    };
    const onUp = (e) => e.pointerType === 'mouse' && (mouse.down = false);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    const ray = new THREE.Raycaster();
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitP = V();
    function mouseAim(from) {
      if (isTouch() || (performance.now() - mouse.moved > 2500 && !mouse.down)) return null;
      ray.setFromCamera(mouse.ndc, camera);
      if (!ray.ray.intersectPlane(ground, hitP)) return null;
      const dx = hitP.x - from.x;
      const dz = hitP.z - from.z;
      const l = hyp(dx, dz);
      return l > 0.3 ? { x: dx / l, z: dz / l } : null;
    }

    const canSwitch = () => mode === 'team' && !net;
    function switchCtl() {
      const next = field(ctl.team).find((q) => q !== ctl && !q.remote);
      if (!next) return;
      ctl.hold = ctl.passHold = 0;
      ctl.queued = null;
      ctl.think = 0;
      ctl.sprinting = false;
      ctl.human = false;
      ctl = next;
      ctl.human = true;
      ctl.plan = null;
      ctl.queued = null;
      marker.set(colors[ctl.team]);
      sound.ui('tick');
      chipText(`You run ${ctl.name}`, ctl, 1);
    }
    function callForBall(p) {
      p.callFor = 0.9;
      chipText('Pass!', p);
      if (net) link.send('call', {});
    }
    // A pass goes to the teammate the aim points at, or into space along the aim
    function passSpec(p, lofted) {
      const tm = mode === 'team' ? field(p.team).find((q) => q !== p) : null;
      if (tm) {
        const dx = tm.p.x - p.p.x;
        const dz = tm.p.z - p.p.z;
        const d = hyp(dx, dz) || 1;
        if ((dx * p.aim.x + dz * p.aim.z) / d > 0.35 || hyp(p.aim.x, p.aim.z) < 0.1) return { kind: 'pass', to: tm, lofted };
      }
      return { kind: lofted ? 'loft' : 'space', aim: { x: p.aim.x, z: p.aim.z } };
    }

    // The two helps a person gets (the shot onto the goal, the foot in first) ease off as the level rises.
    // A match played together has no level of its own (each device keeps its own): the middle one.
    const helpLevel = () => (net ? 3 : level);

    // A person's shot is helped onto the goal. A stick has eight ways to point on a keyboard and a thumb is
    // no finer, and the goal is 3.6 m wide: aimed goalward from most of the pitch the ball went wide. If the
    // aim points roughly at the goal, the shot goes inside the posts on the side it leans to; aimed well
    // away from the goal (a clearance, a ball down the wing) it goes where it points, as before.
    function goalAim(p, b, aim) {
      const s = sgn(p.team);
      const gx = (s * L - b.p.x) * s; // metres to the goal line
      if (gx < 0.4 || gx > 19 || aim.x * s < 0.25) return { x: aim.x, z: aim.z };
      const zt = b.p.z + (aim.z / (aim.x * s)) * gx; // where the aim crosses the goal line
      if (Math.abs(zt) > GW + 5) return { x: aim.x, z: aim.z };
      // (as far inside the post as the keeper's side needs: 0.5 m at the first level, 0.8 m at the last)
      const inside = GW - 0.5 - helpLevel() * 0.04;
      // an aim inside the posts is kept; one that misses is brought in, and the further it misses the nearer
      // the middle the shot goes (a stick pointed well across the goal used to find the far corner every
      // time, where no keeper can get: twelve goals from twelve from the wings)
      const over = Math.abs(zt) - inside;
      const z = over <= 0 ? zt : Math.sign(zt) * Math.max(0.3, inside - over * 0.3);
      const l = hyp(gx, z - b.p.z);
      return { x: (s * gx) / l, z: (z - b.p.z) / l };
    }

    // Once a frame: the stick moves the kid you run, the buttons kick, tackle, pass, call and switch
    // Seconds the player has had a hand on the controls. The partner and the keeper can win a match on
    // their own, and a match nobody played should not earn the stars of one that was
    let joinedT = 0;
    function humanFrame(dt) {
      const p = ctl;
      const b = playBall();
      const ax = input.axis();
      const mag = Math.min(1, hyp(ax.x, ax.y));
      let dx = 0;
      let dz = 0;
      if (mag > 0.08) {
        dx = ax.x / mag;
        dz = -ax.y / mag;
      }
      const has = owns(p);
      if (mag > 0.08 || input.held('action') || input.held('jump') || input.held('sprint')) joinedT += dt;
      p.sprinting = (input.held('sprint') || input.held('shift')) && mag > 0.5;
      const spd = p.top * (p.sprinting ? SPRINT : 1) * (has ? 0.95 : 1) * (p.hold > 0 ? 0.8 : 1);
      p.want.set(dx * spd * mag, 0, dz * spd * mag);
      p.intent = mag > 0.2 ? { x: dx, z: dz } : null;
      // (the kid goes where the stick points; the ball it dribbles comes round to its feet: carry)
      // where a kick goes: the mouse, else the stick, else the way the kid faces
      const m = mouseAim(b.p);
      if (m) p.aim.set(m.x, 0, m.z);
      else if (mag > 0.25) p.aim.set(dx, 0, dz);
      else p.aim.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      const carrier = ballCarrier();
      const tm = mode === 'team' ? field(p.team).find((q) => q !== p) : null;
      const mateHas = !!tm && carrier === tm;
      if (input.pressed('action') || mouse.justDown) {
        if (has) p.hold = 0.001;
        else if (mateHas) callForBall(p);
        else tackle(p, b.p.x - p.p.x, b.p.z - p.p.z);
      }
      if (p.hold > 0) {
        if (!has) p.hold = 0;
        else if ((input.held('action') || mouse.down) && p.hold < 1) p.hold += dt;
        else {
          queueKick(p, { kind: 'shot', aim: goalAim(p, b, p.aim), k: clamp(p.hold / 0.95, 0.06, 1) });
          p.hold = 0;
        }
      }
      if (input.pressed('jump')) {
        if (has) {
          if (mode === 'team') p.passHold = 0.001;
          else queueKick(p, { kind: 'chip', aim: { x: p.aim.x, z: p.aim.z } });
        } else if (canSwitch()) switchCtl();
        else if (mateHas) callForBall(p);
      }
      if (input.pressed('q') && canSwitch()) switchCtl();
      if (p.passHold > 0) {
        if (!has) p.passHold = 0;
        else if (input.held('jump') && p.passHold < 0.7) p.passHold += dt;
        else {
          queueKick(p, passSpec(p, p.passHold >= 0.28));
          p.passHold = 0;
        }
      }
      setBtn({ action: has ? 'Shoot' : mateHas ? 'Call' : 'Tackle', jump: has ? (mode === 'team' ? 'Pass' : 'Chip') : canSwitch() ? 'Switch' : null, sprint: 'Sprint' });
    }

    // ---------------------------------------------------------------- moving
    function steer(pl) {
      const dx = pl.go.x - pl.p.x;
      const dz = pl.go.z - pl.p.z;
      const d = hyp(dx, dz);
      const spd = Math.min(pl.go.spd * (pl.go.sprint ? 1.18 : 1), pl.top * 1.2);
      pl.sprinting = pl.go.sprint;
      const k = clamp(d / 0.9, 0, 1);
      if (d < 0.05) pl.want.set(0, 0, 0);
      else pl.want.set((dx / d) * spd * k, 0, (dz / d) * spd * k);
    }
    function goSpot(pl, x, z, spd = pl.top) {
      pl.go.x = x;
      pl.go.z = z;
      pl.go.spd = spd;
      pl.go.sprint = false;
      steer(pl);
    }
    function bounds(pl) {
      // 0.8 m off the boards: a ball lying against them (its centre 0.3 m off) is then a foot's length from
      // the nearest a player can stand, and never inside them. At 0.4 m a player stood inside such a ball:
      // their body blocked every kick they played on it, two of them held it still between them, and in
      // six casual matches the ball lay dead at the boards for 30 to 86 of the 120 seconds in three.
      pl.p.z = clamp(pl.p.z, -BZ + EDGE, BZ - EDGE);
      pl.p.x = clamp(pl.p.x, -BX + EDGE, BX - EDGE);
      // the posts stop everyone; only keepers step into their goal
      for (const s of [-1, 1]) {
        for (const zs of [-1, 1]) {
          const dx = pl.p.x - s * L;
          const dz = pl.p.z - zs * GW;
          const d = hyp(dx, dz);
          if (d < 0.31 && d > 1e-4) {
            pl.p.x = s * L + (dx / d) * 0.31;
            pl.p.z = zs * GW + (dz / d) * 0.31;
          }
        }
      }
      if (Math.abs(pl.p.x) > L - 0.05 && Math.abs(pl.p.z) < GW + 0.3) {
        const sx = Math.sign(pl.p.x);
        if (pl.role === 'keeper') pl.p.x = sx * Math.min(Math.abs(pl.p.x), L + 0.25);
        else {
          const inX = Math.abs(pl.p.x) - (L - 0.05);
          const inZ = GW + 0.3 - Math.abs(pl.p.z);
          if (inX < inZ) pl.p.x = sx * (L - 0.05);
          else pl.p.z = Math.sign(pl.p.z || 1) * (GW + 0.3);
        }
      }
    }
    function move(pl, h) {
      pl.touchCd -= h;
      pl.stun -= h;
      pl.tackleCd -= h;
      pl.rec -= h;
      pl.receiving -= h;
      pl.callFor -= h;
      if (pl.kiss >= 0) pl.kiss += h;
      if (pl.kiss > 1.4) pl.kiss = -1;
      const prev = pl.yaw;
      if (pl.role === 'keeper' && pl.dive) {
        pl.v.set(0, 0, 0);
        bounds(pl);
        pl.turn = 0;
        return;
      }
      if (pl.queued && phase === 'play') {
        // step to the ball to strike it
        const b = playBall();
        if (!inReach(pl, b)) {
          const dx = b.p.x - pl.p.x;
          const dz = b.p.z - pl.p.z;
          const d = hyp(dx, dz) || 1;
          pl.want.set((dx / d) * pl.top, 0, (dz / d) * pl.top);
        }
      }
      if (pl.dash > 0) {
        pl.dash -= h;
        pl.want.copy(pl.dashDir).multiplyScalar(8.2);
        if (pl.dash <= 0 && !pl.dashHit) pl.rec = 0.5;
      }
      let wx = pl.want.x;
      let wz = pl.want.z;
      if (pl.stun > 0) {
        wx *= 0.25;
        wz *= 0.25;
      } else if (pl.rec > 0) {
        wx *= 0.55;
        wz *= 0.55;
      }
      const a = pl.dash > 0 ? 22 : pl.role === 'keeper' ? 12 : 9.5;
      pl.v.x = damp(pl.v.x, wx, a, h);
      pl.v.z = damp(pl.v.z, wz, a, h);
      pl.p.x += pl.v.x * h;
      pl.p.z += pl.v.z * h;
      bounds(pl);
      pl.vy -= PG * h;
      pl.y = Math.max(0, pl.y + pl.vy * h);
      if (pl.y === 0) pl.vy = 0;
      const sp = hyp(pl.v.x, pl.v.z);
      if (pl.dash > 0) pl.yaw = Math.atan2(pl.dashDir.x, pl.dashDir.z);
      else if (sp > 0.35) pl.yaw = dampAngle(pl.yaw, Math.atan2(pl.v.x, pl.v.z), 12, h);
      else if (pl.face) pl.yaw = dampAngle(pl.yaw, Math.atan2(pl.face.x - pl.p.x, pl.face.z - pl.p.z), 7, h);
      else if (pl.faceCam) pl.yaw = dampAngle(pl.yaw, 0, 5, h);
      else pl.yaw = dampAngle(pl.yaw, Math.atan2(disp.p.x - pl.p.x, disp.p.z - pl.p.z), pl.role === 'keeper' ? 6 : 5, h);
      let tr = pl.yaw - prev;
      tr = Math.atan2(Math.sin(tr), Math.cos(tr));
      pl.turn = tr / Math.max(h, 1e-4);
    }
    // nobody walks through anybody (the other device's kid is where its own device put it), the referee too
    function separate() {
      if (ref) {
        for (const p of players) {
          if (p.remote || (guest() && p !== me)) continue;
          const dx = p.p.x - ref.p.x;
          const dz = p.p.z - ref.p.z;
          const d = hyp(dx, dz);
          if (d < 0.6 && d > 1e-4) {
            p.p.x = ref.p.x + (dx / d) * 0.6;
            p.p.z = ref.p.z + (dz / d) * 0.6;
          }
        }
      }
      for (let i = 0; i < players.length; i++) {
        for (let j = i + 1; j < players.length; j++) {
          const a = players[i];
          const b = players[j];
          if (a.hugAt && b.hugAt) continue;
          const fixedA = a.remote || (guest() && a !== me);
          const fixedB = b.remote || (guest() && b !== me);
          if (fixedA && fixedB) continue;
          const dx = b.p.x - a.p.x;
          const dz = b.p.z - a.p.z;
          const d = hyp(dx, dz);
          const min = 0.6;
          if (d < min && d > 1e-4) {
            const k = min - d;
            const ka = fixedA ? 0 : fixedB ? 1 : 0.5;
            a.p.x -= (dx / d) * k * ka;
            a.p.z -= (dz / d) * k * ka;
            b.p.x += (dx / d) * k * (1 - ka);
            b.p.z += (dz / d) * k * (1 - ka);
            if (!fixedA) bounds(a);
            if (!fixedB) bounds(b);
          }
        }
      }
    }

    // ---------------------------------------------------------------- the host's ball
    let netCd = 0;
    function ballEvent(kind, k, s) {
      if (kind === 'bounce') {
        if (bounceCd <= 0 && k > 0.08) FS.bounce(sound, k);
        bounceCd = 0.08;
      } else if (kind === 'board') {
        if (bounceCd <= 0) FS.bounce(sound, 0.4 + k * 0.4);
        bounceCd = 0.08;
      } else if (kind === 'post' || kind === 'bar') {
        if (k < 0.08) return;
        sfx('post');
        if (phase === 'play' && k > 0.15) {
          dbg.stats.posts++;
          popAll(kind === 'post' ? 'Off the post!' : 'Off the bar!', '#ffffff', 900);
        }
      } else if (kind === 'net' && netCd <= 0) {
        netCd = 0.5;
        lastNet = { s, z: ball.p.z, y: ball.p.y, k };
        S.goals.find((q) => q.side === s)?.bulge(s * ball.p.z, ball.p.y, k);
        sfx('net');
        if (net && link.host) link.add(['n', s, r2(ball.p.z), r2(ball.p.y), r2(k)]);
      }
    }
    function ballStep(h) {
      netCd -= h;
      if (ball.held) {
        const kp = ball.held;
        ball.p.set(kp.p.x + Math.sin(kp.yaw) * 0.3, (kp.dive ? 0.45 : 0.78) + kp.y, kp.p.z + Math.cos(kp.yaw) * 0.3);
        ball.v.set(0, 0, 0);
        ball.w.set(0, 0, 0);
        return;
      }
      if (!followRemote(h)) ball.step(h, ballEvent);
      if (phase === 'play' && ball.out) return outOfPlay();
      // possession ends when the dribbler is too far from the ball
      if (ball.ctrl && !ball.ctrl.remote && dist(ball.ctrl.p, ball.p) > KEEP) ball.ctrl = null;
      if (ball.ctrl && phase === 'play') ball.ctrl.own += h;
      if (phase === 'play' && ball.inGoal && ball.inGoal * ball.p.x - L > R && Math.abs(ball.p.z) < GW) goal(ball.inGoal > 0 ? 0 : 1, ball.inGoal);
    }

    // Over the boards: a goal kick from the end lines, a kick-in from the sides
    let restart = null;
    function outOfPlay() {
      const o = ball.out;
      takeBack();
      ball.ctrl = null;
      if (o.end) {
        const team = o.x > 0 ? 1 : 0;
        restart = { kind: 'gk', team, x: -sgn(team) * (L - 0.9), z: 0 };
      } else {
        const team = ball.last ? 1 - ball.last.team : 0;
        restart = { kind: 'ki', team, x: clamp(o.x, -L + 1.5, L - 1.5), z: Math.sign(o.z) * (W - 0.35) };
      }
      phase = 'out';
      phaseT = 0;
      blow('short');
      popAll(restart.kind === 'gk' ? 'Goal kick' : 'Kick-in', colors[restart.team], 1200);
      if (net) link.send('ph', { k: 'out' });
      for (const p of players) {
        p.queued = null;
        p.hold = p.passHold = 0;
      }
    }
    function restartPlay() {
      const rs = restart;
      restart = null;
      let taker = keeperOf(rs.team);
      if (rs.kind === 'gk') {
        taker.p.set(rs.x, 0, rs.z);
        taker.dive = null;
      } else {
        taker = field(rs.team).reduce((a, b) => (dist(a.p, rs) <= dist(b.p, rs) ? a : b));
        taker.p.set(rs.x, 0, rs.z - Math.sign(rs.z) * 0.45);
      }
      taker.v.set(0, 0, 0);
      taker.yaw = Math.atan2(sgn(rs.team) * 0.7, rs.kind === 'gk' ? 0 : -Math.sign(rs.z));
      fx.poof(disp.p.clone());
      ball.set(tmp.set(rs.x, R, rs.z), V(), V());
      ball.inGoal = 0;
      ball.last = taker;
      ball.ctrl = taker;
      ball.held = rs.kind === 'gk' ? taker : null;
      taker.holdBall = 0.2;
      disp.off.set(0, 0, 0);
      disp.p.copy(ball.p);
      phase = 'play';
      phaseT = 0;
      contact(taker);
      if (net) link.send('ph', { k: 'rs', i: taker.idx, x: r2(taker.p.x), z: r2(taker.p.z), bx: r2(rs.x), bz: r2(rs.z), gk: rs.kind === 'gk' ? 1 : 0 });
      if (taker.remote) {
        remoteAuth = now() - 400;
        rb = null;
      }
    }

    // ---------------------------------------------------------------- goals and the match
    function goal(team, side) {
      score[team]++;
      dbg.stats.goals[team]++;
      const k = ball.kicker;
      const own = !!(k && k.team !== team);
      const sc = k && k.team === team ? k : field(team)[0];
      takeBack();
      ball.ctrl = null;
      if (net) link.send('ph', { k: 'goal', team, side, s: [...score], sc: sc.idx, own: own ? 1 : 0 });
      goalFx(team, side, sc, own);
    }
    // The goal itself: the crowd, the whistle, the cheer (both devices)
    function goalFx(team, side, sc, own) {
      scoringTeam = team;
      scorer = sc;
      phase = 'goal';
      phaseT = 0;
      goalAt = simT;
      FS.cheer(sound, 1);
      S.crowd.cheer(1);
      blow('short');
      fx.burst(new THREE.Vector3(side * (L + 0.4), 1.2, clamp(disp.p.z, -GW, GW)), [colors[team], '#ffffff', PAL.yellow, PAL.rose], 150);
      hud.message('GOAL!', 1600);
      after(0.5, () => H.pop(own ? 'A lucky goal!' : `${scorer.name} scores!`, colors[team], 1600));
      updateHud();
      lastBoardSec = -1;
      after(0.5, () => scorer.kid.emote('cheer'));
      for (const p of players) {
        p.hold = p.passHold = 0;
        p.queued = null;
      }
    }
    // Slow motion of the last second before the goal, from low beside the pitch
    let rpT = 0;
    let rpEnd = 0;
    let rpBulged = false;
    function startReplay() {
      if (recorder.last - recorder.first < 0.5) return startCele();
      phase = 'replay';
      phaseT = 0;
      rpT = Math.max(recorder.first, goalAt - 1.15);
      rpEnd = Math.min(recorder.last, goalAt + 0.4);
      rpBulged = false;
      H.replay(true);
    }
    function startCele() {
      phase = 'cele';
      phaseT = 0;
      H.replay(false);
      for (const p of field(scoringTeam)) {
        if (p.kidId === 'homama' && roji()) continue;
        p.kid.danceLoop = true;
        p.kid.emote('dance');
      }
      // Homama blows Roji a kiss when either of them scores
      const r = roji();
      const hm = homama();
      if (r && hm && (scorer === r || scorer === hm)) {
        hm.kiss = 0;
        hm.kid.cancelEmote();
        hm.face = r.p;
        after(0.45, () =>
          kisses.blow(
            (o) => hm.kid.arms[1].localToWorld(o.set(0, -0.28, 0)),
            (o) => o.set(r.p.x, r.y + 1.25, r.p.z),
            () => r.kid.emote('heart'),
          ),
        );
        after(1.6, () => (hm.face = null));
        const line = scorer === r ? 'Homama: That is my Roji!' : mode === 'team' ? 'Homama: That one was for you, Roji!' : 'Homama: For you, Roji!';
        after(0.3, () => chipText(line, hm, 1.8));
      } else if (mode === 'team' && scoringTeam === myTeam && scorer === mate) after(0.3, () => chipText('What a goal!', me, 1.2));
    }
    function startReset(kTeam) {
      if (net && link.host) link.send('ph', { k: 'reset', kt: kTeam, hf: half });
      kickTeam = kTeam;
      kickoffSpots(kickTeam);
      phase = 'reset';
      phaseT = 0;
      H.replay(false);
      for (const p of players) {
        p.kid.danceLoop = false;
        p.kid.cancelEmote();
        p.dive = null;
        p.dash = 0;
        p.face = null;
        p.faceCam = false;
      }
      if (disp.p.distanceTo(tmp.set(0, R, 0)) > 0.5) fx.poof(disp.p.clone());
      takeBack();
      ball.ctrl = null;
      ball.held = null;
      ball.inGoal = 0;
      ball.set(tmp.set(0, R, 0), V(), V());
      disp.off.set(0, 0, 0);
    }
    function kickOff() {
      if (net && link.host) link.send('ph', { k: 'play', hf: half, kt: kickTeam });
      placeKickoff(true);
      blow('short');
      hud.message(half === 2 && clock < 1 ? 'Second half!' : 'Play!', 800);
      phase = 'play';
      phaseT = 0;
      contact(ball.ctrl);
      if (ball.ctrl?.remote) remoteAuth = now() - 400;
    }
    function halfTime() {
      if (net && link.host) link.send('ph', { k: 'half' });
      phase = 'half';
      phaseT = 0;
      blow('long');
      hud.message('Half time', 2000);
      for (const p of players) {
        p.want.set(0, 0, 0);
        p.queued = null;
        p.hold = p.passHold = 0;
      }
      takeBack();
      ball.ctrl = null;
    }
    let meet = null;
    function finishMatch(m = null) {
      phase = 'full';
      phaseT = 0;
      blow('end');
      hud.message('Full time!', 1800);
      S.crowd.cheer(1);
      FS.cheer(sound, 0.8);
      H.replay(false);
      const r = roji();
      const hm = homama();
      meet = m || (r && hm ? { x: clamp((r.p.x + hm.p.x) / 2, -L + 2, L - 2), z: clamp((r.p.z + hm.p.z) / 2, -W + 1.5, W - 1.5) } : null);
      if (net && link.host) link.send('ph', { k: 'full', s: [...score], m: meet && [r2(meet.x), r2(meet.z)] });
      for (const p of players) {
        p.want.set(0, 0, 0);
        p.dash = 0;
        p.queued = null;
        p.hold = p.passHold = 0;
      }
      takeBack();
      ball.ctrl = null;
      const win = score[0] > score[1] ? 0 : score[1] > score[0] ? 1 : -1;
      after(1.0, () => {
        for (const p of players.filter((q) => q.team === win && q.role === 'keeper')) p.kid.emote('cheer');
        if (win >= 0) fx.burst(new THREE.Vector3(camT.x, 2, camT.z), [colors[win], '#ffffff', PAL.yellow], 160);
      });
      after(1.2, () => {
        if (phase !== 'full') return;
        phase = 'hug';
        phaseT = 0;
        if (meet && r && hm) {
          r.hugAt = { x: meet.x - 0.28, z: meet.z };
          hm.hugAt = { x: meet.x + 0.28, z: meet.z };
          r.face = hm.p;
          hm.face = r.p;
        }
      });
    }
    let hugged = false;
    function hugStep() {
      const r = roji();
      const hm = homama();
      if (!r?.hugAt || !hm?.hugAt || hugged) return;
      const there = (p) => hyp(p.p.x - p.hugAt.x, p.p.z - p.hugAt.z) < 0.15 && hyp(p.v.x, p.v.z) < 0.3;
      if ((there(r) && there(hm)) || phaseT > 2.6) {
        hugged = true;
        for (const p of [r, hm]) {
          p.kid.danceLoop = false;
          p.kid.emote('hug');
        }
        fx.heartsAt(new THREE.Vector3(meet.x, 1.6, meet.z), 10);
        chipText(score[0] === score[1] ? 'A hug for a great match' : 'Good game, my love', r, 2.2);
      }
    }

    function resultCard() {
      const a = score[myTeam];
      const b = score[1 - myTeam];
      const win = a > b ? true : a < b ? false : null;
      let title;
      let text;
      if (mode === 'team') {
        const voice = meId === 'roji' ? 'Homama' : 'Roji';
        const sc = `${a} - ${b}`;
        if (win) {
          title = 'You win!';
          text = `${meName} and ${themName} beat the Sunny Stars ${sc}. <b>${voice}:</b> ${meId === 'roji' ? 'You were magic out there, Roji.' : 'What a team we are, Homama.'}`;
        } else if (win === false) {
          title = 'So close!';
          text = `The Sunny Stars won ${b} - ${a}. <b>${voice}:</b> We will get them next time.`;
        } else {
          title = 'What a match!';
          text = `A ${sc} draw. ${meName} and ${themName} share a big high five.`;
        }
      } else {
        const rojiTeam = roji().team;
        const rs = score[rojiTeam];
        const hs = score[1 - rojiTeam];
        if (rs === hs) {
          title = 'A draw!';
          text = `${rs} - ${hs}. Roji and Homama call it a tie and go for ice cream.`;
        } else if (rs > hs) {
          title = net ? 'Roji wins!' : win ? 'You win!' : 'Roji wins!';
          text = `Roji wins ${rs} - ${hs}. <b>Homama:</b> She is unstoppable. I am so proud of her.`;
        } else {
          title = net ? 'Homama wins!' : win ? 'You win!' : 'Homama wins!';
          text = `Homama wins ${hs} - ${rs}. <b>Roji:</b> Lucky shot. Rematch, please!`;
        }
      }
      const joined = net || joinedT >= 6;
      if (!joined && win !== false) text += ` ${meId === 'roji' ? 'Homama' : 'Roji'} and the keeper played this one for you: run to the ball and join in for the stars.`;
      // the computer gets better each time you beat it (and eases off after a loss)
      if (joined && !(net && mode === 'duel')) {
        if (win) level = Math.min(8, level + 1);
        else if (win === false) level = Math.max(0, level - 1);
        ctx.save('level', level);
      }
      if (win) ctx.save('wins', (ctx.load('wins', 0) || 0) + 1);
      // Played together on one team the shared card shows one team result; in Roji vs Homama, a duel
      ctx.finish({
        win,
        title,
        text,
        score: a,
        opp: b,
        stars: !joined ? 1 : win ? (a - b >= 2 ? 3 : 2) : win === null ? 2 : 1,
        best: { value: a - b, text: `${win ? 'Won' : win === null ? 'Drew' : 'Lost'} ${a} - ${b}` },
        ...(net && mode === 'team' ? { team: true } : {}),
      });
    }

    // ---------------------------------------------------------------- poses on top of Kid.update
    const eul = new THREE.Euler(0, 0, 0, 'YXZ');
    function poses(pl, st, t) {
      const k = pl.kid;
      const kickT = st ? st[5] : pl.kickT;
      if (kickT >= 0) {
        const q = kickT;
        const a = q < 0.08 ? 0.6 * (q / 0.08) : q < 0.16 ? 0.6 - 2.0 * ((q - 0.08) / 0.08) : -1.4 * Math.max(0, 1 - (q - 0.16) / 0.22);
        k.legs[1].rotation.x = a;
        k.arms[0].rotation.x = a * 0.5;
        k.arms[1].rotation.x = -a * 0.3;
      }
      if (!st && (pl.hold > 0 || pl.passHold > 0)) {
        const c = clamp(Math.max(pl.hold / 0.95, pl.passHold / 0.5), 0, 1);
        k.legs[1].rotation.x = 0.25 + c * 0.6;
        k.body.rotation.x = -0.08 * c;
      }
      if (!st && pl.stun > 0) k.body.rotation.z = Math.sin(t * 20) * 0.15 * Math.min(1, pl.stun * 2);
      if (st ? st[8] : pl.dash > 0) {
        k.body.rotation.x = 0.35;
        k.legs[1].rotation.x = -1.1;
        k.legs[0].rotation.x = 0.5;
      }
      if (!st && pl.kiss >= 0) kissPose(k, pl.kiss / 1.3);
      if (pl.role !== 'keeper') return;
      const [aL, aR] = k.arms;
      const dv = st ? (st[6] ? { dir: st[6], t: st[7] } : null) : pl.dive;
      if (dv) {
        const e = Math.min(1, dv.t / 0.3) * (dv.t < 1.05 ? 1 : Math.max(0, 1 - (dv.t - 1.05) / 0.4));
        const up = Math.sin(Math.min(1, dv.t / 0.34) * Math.PI) * 0.35 * (dv.t < 1.05 ? 1 : 0);
        const fz = Math.sin(st ? st[3] : pl.yaw);
        eul.set(0, st ? st[3] : pl.yaw, dv.dir * fz * 1.3 * e);
        k.root.quaternion.setFromEuler(eul);
        k.root.position.y = (st ? st[1] : pl.y) + up + 0.1 * e;
        aL.rotation.set(-0.2, 0, 0.2 + 2.6 * e);
        aR.rotation.set(-0.2, 0, -0.2 - 2.6 * e);
      } else if (!st && ball.held === pl) {
        aL.rotation.set(-1.25, 0, -0.32);
        aR.rotation.set(-1.25, 0, 0.32);
      } else if (!k.emoteType) {
        aL.rotation.set(-0.5, 0, 0.75);
        aR.rotation.set(-0.5, 0, -0.75);
      }
    }
    // st: a replay frame for this player ([x, y, z, yaw, speed, kickT, diveDir, diveT, dash]) or null
    function syncKid(pl, dt, t, st = null) {
      const k = pl.kid;
      if (st) {
        k.root.position.set(st[0], st[1], st[2]);
        k.root.rotation.set(0, st[3], 0);
        k.update(dt, t, st[4], st[1], 0);
      } else {
        k.root.position.set(pl.p.x, pl.y, pl.p.z);
        k.root.rotation.set(0, pl.yaw, 0);
        k.update(dt, t, hyp(pl.v.x, pl.v.z), pl.y, pl.turn);
        if (pl.kickT >= 0) {
          pl.kickT += dt;
          if (pl.kickT > 0.4) pl.kickT = -1;
        }
      }
      poses(pl, st, t);
      pl.ring.position.set(k.root.position.x, 0.025, k.root.position.z);
    }

    // ---------------------------------------------------------------- the camera and labels
    function cam(dt, t) {
      if (phase === 'choose' || !me) {
        const a = Math.sin(t * 0.18) * 0.55;
        camera.position.set(Math.sin(a) * 27, 13 + Math.sin(t * 0.3), Math.cos(a) * 27);
        camera.lookAt(0, 0.5, -2);
        env.follow(tmp.set(0, 0, 0));
        return;
      }
      const c = ctl;
      let fx0 = lerp(disp.p.x, c.p.x, 0.35) + clamp(disp.v.x * 0.22, -2.5, 2.5);
      let fz0 = lerp(disp.p.z, c.p.z, 0.35);
      let zoom = 1;
      let rate = 3.2;
      if (c.hold > 0 || c.passHold > 0.12) {
        // look where the kick is going
        fx0 = lerp(fx0, c.p.x + c.aim.x * 4, 0.5);
        fz0 = lerp(fz0, c.p.z + c.aim.z * 3, 0.5);
      }
      if (phase === 'intro') zoom = 1.15 - Math.min(1, phaseT / 2.6) * 0.15;
      if (phase === 'goal' && phaseT > 0.5 && scorer) {
        fx0 = scorer.p.x;
        fz0 = scorer.p.z;
        zoom = 0.66;
      }
      if (phase === 'cele' && scorer) {
        const r = roji();
        const hm = homama();
        const pair = r && hm && hm.kiss >= 0;
        fx0 = pair ? (r.p.x + hm.p.x) / 2 : scorer.p.x;
        fz0 = pair ? (r.p.z + hm.p.z) / 2 : scorer.p.z;
        zoom = pair ? clamp(0.5 + dist(r.p, hm.p) * 0.045, 0.62, 1.05) : 0.62;
      }
      if ((phase === 'hug' || phase === 'done' || phase === 'full') && meet) {
        fx0 = meet.x;
        fz0 = meet.z;
        zoom = phase === 'full' ? 0.8 : 0.55;
      }
      if (phase === 'replay') {
        // lower and closer, following the replayed ball
        const bp = ballM.position;
        const tx = clamp(bp.x, -L + 2.5, L - 2.5);
        const tz = clamp(bp.z, -W + 1.5, W - 1);
        if (phaseT < 0.05) camT.set(tx, 0, tz);
        camT.x = damp(camT.x, tx, 3, dt);
        camT.z = damp(camT.z, tz, 3, dt);
        camera.position.set(camT.x - Math.sign(lastNet?.s || bp.x || 1) * 3.2, 4.6, camT.z + 7.6);
        camLook.set(camT.x, 0.6, camT.z - 0.4);
        camera.lookAt(camLook);
        env.follow(camT);
        return;
      }
      fx0 = clamp(fx0, -L + 3.2, L - 3.2);
      fz0 = clamp(fz0, -W + 2.6, W - 1.6);
      camT.x = damp(camT.x, fx0, rate, dt);
      camT.z = damp(camT.z, fz0, rate, dt);
      const asp = camera.aspect;
      const z = zoom * (window.innerHeight < 520 ? 0.84 : asp > 1.9 ? 0.94 : asp < 1.3 ? 1.3 : 1.04);
      camera.userData.z = damp(camera.userData.z ?? z, z, 2.5, dt);
      const zz = camera.userData.z;
      camera.position.set(camT.x, 12.2 * zz + 0.4, camT.z + 11.2 * zz + 0.5);
      camera.lookAt(camT.x, 0.3, camT.z - 0.7);
      env.follow(camT);
    }
    const proj = V();
    function labels(replaying) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      for (const p of players) {
        if (!p.tag) continue;
        const pos = p.kid.root.position;
        proj.set(pos.x, pos.y + 1.85, pos.z).project(camera);
        const vis = p !== ctl && !replaying && proj.z < 1 && Math.abs(proj.x) < 1.05 && Math.abs(proj.y) < 1.05 && phase !== 'done';
        p.tag.style.display = vis ? 'block' : 'none';
        if (vis) {
          p.tag.style.left = `${(proj.x * 0.5 + 0.5) * w}px`;
          p.tag.style.top = `${(-proj.y * 0.5 + 0.5) * h}px`;
        }
      }
      const chip = H.ui.$('.rr-chip');
      if (chipT > 0 && chipFor && phase !== 'done' && !replaying) {
        proj.set(chipFor.p.x, chipFor.y + 2.3, chipFor.p.z).project(camera);
        chip.style.left = `${(proj.x * 0.5 + 0.5) * w}px`;
        chip.style.top = `${(-proj.y * 0.5 + 0.5) * h}px`;
      } else chip.classList.remove('on');
    }

    // ---------------------------------------------------------------- the aiming line and the power bar
    const dots = [];
    function aimFrame() {
      const p = ctl;
      if (!p || phase !== 'play' || dbg.auto) {
        H?.hidePower();
        aimDots.hide();
        return;
      }
      const b = playBall();
      if (p.hold > 0) {
        const k = clamp(p.hold / 0.95, 0.06, 1);
        const zone = zoneOf(k);
        H.power(k, ZONE_TEXT[zone]);
        const r = shotKick(b.p, goalAim(p, b, p.aim), k, sgn(p.team));
        trajectory(b.p, r.v, r.w, 1.6, 6, dots);
        aimDots.show(dots, ZONE_COLOR[zone]);
      } else if (p.passHold > 0.12) {
        const lofted = p.passHold >= 0.28;
        H.power(Math.min(1, p.passHold / 0.5), lofted ? 'Lofted pass' : 'Pass');
        const r = kickOf(p, passSpec(p, lofted), b);
        trajectory(b.p, r.v, r.w, 1.6, 6, dots);
        aimDots.show(dots, lofted ? '#ffd166' : '#ffffff');
      } else {
        H.hidePower();
        aimDots.hide();
      }
    }

    // ---------------------------------------------------------------- the loop: fixed 120 Hz steps
    function step(h) {
      simT += h;
      for (let i = later.length - 1; i >= 0; i--) {
        later[i].t -= h;
        if (later[i].t <= 0) {
          const f = later[i].fn;
          later.splice(i, 1);
          f();
        }
      }
      phaseT += h;
      bounceCd -= h;
      chipT -= h;
      if (phase === 'sync' && goAt && now() >= goAt) {
        phase = 'intro';
        phaseT = 0;
      }
      if (phase === 'intro') {
        for (const [at, txt] of [[0.5, '3'], [1.3, '2'], [2.1, '1']]) {
          if (phaseT - h < at && phaseT >= at) {
            hud.message(txt, 700);
            sound.ui('tick');
          }
        }
        if (phaseT >= 2.9) {
          hud.message('Kick off!', 900);
          blow('short');
          phase = 'play';
          phaseT = 0;
          if (!guest()) contact(ball.ctrl);
          if (ball.ctrl?.remote) remoteAuth = now() - 400;
          if (guest() && ball.ctrl === me) startLocal();
        }
      }
      if (guest()) return stepGuest(h);
      const playing = phase === 'play';
      if (playing) {
        clock += h;
        if (clock >= HALF) {
          clock = HALF;
          if (half === 1) halfTime();
          else finishMatch();
        }
      }
      // what everyone wants to do
      for (const p of players) {
        p.faceCam = false;
        if (p.remote) continue;
        if (phase === 'play') {
          if (p === ctl && !dbg.auto) continue; // the stick (humanFrame)
          if (dbg.freeze && (p.role === 'field' || dbg.freeze === 'all')) {
            p.want.set(0, 0, 0);
            continue;
          }
          if (p.role === 'keeper') keeperStep(g, p, h);
          else {
            p.think -= h;
            if (p.think <= 0 && !p.queued) fieldThink(g, p);
          }
          if (!p.dive) steer(p);
        } else if (phase === 'reset' || phase === 'intro' || phase === 'sync') goSpot(p, p.spot.x, p.spot.z);
        else if (phase === 'hug' && p.hugAt) goSpot(p, p.hugAt.x, p.hugAt.z, 2.6);
        else if (phase === 'hug' && meet && dist(p.p, meet) < 2.6) {
          // make room for the hug
          const d = dist(p.p, meet) || 1;
          goSpot(p, meet.x + ((p.p.x - meet.x) / d) * 3, meet.z + ((p.p.z - meet.z) / d) * 3 + 0.01, 3);
        } else {
          p.want.set(0, 0, 0);
          const party = ((phase === 'goal' || phase === 'cele' || phase === 'replay') && p.team === scoringTeam) || phase === 'full' || phase === 'hug' || phase === 'done';
          p.faceCam = party && p.role === 'field' && phaseT > 0.3 && !p.face;
        }
      }
      for (const p of players) if (!p.remote) move(p, h);
      separate();
      if (playing) {
        kicks(h);
        touches();
      }
      ballStep(h);
      flow(h);
    }
    // The match moves on: replay, kick-off, half time, full time (the host; the other device follows)
    function flow(h) {
      if (phase === 'goal' && phaseT > 1.4) startReplay();
      if (phase === 'replay') {
        rpT += h * 0.5;
        if (rpT >= rpEnd) startCele();
      }
      if (guest()) return;
      if (phase === 'out' && phaseT > 1.3) restartPlay();
      if (phase === 'cele' && phaseT > 1.9) {
        if (score[0] >= TO_WIN || score[1] >= TO_WIN) finishMatch();
        else startReset(1 - scoringTeam);
      }
      if (phase === 'half' && phaseT > 2.6) {
        half = 2;
        clock = 0;
        lastBoardSec = -1;
        startReset(1 - firstKick);
      }
      if (phase === 'reset') {
        const ready = players.every((p) => p.remote || dist(p.p, p.spot) < 0.3);
        if (ready || phaseT > 2.6) kickOff();
      }
      if (phase === 'hug') {
        hugStep();
        if (phaseT > 4.4) {
          phase = 'done';
          resultCard();
        }
      }
    }

    function update(dt0, t) {
      if (disposed) return;
      // a match played together keeps real time on both devices, whatever the frame rate
      const rdt = link.dt();
      if (link.check()) (link.host ? partnerLeftHost : takeOver)();
      const dt = played ? rdt : Math.min(dt0, 0.1) * dbg.speed;
      if (phase === 'choose' || !me) {
        S.update(dt, t);
        cam(dt, t);
        return;
      }
      if (guest()) applySnap();
      else if (net) remoteSample();
      if (phase === 'play' && !dbg.auto) humanFrame(dt);
      else if (phase === 'play') joinedT += dt; // the test bot plays
      else if (phase === 'replay' && !net && (input.pressed('action') || input.pressed('jump') || mouse.justDown || input.taps().length)) rpT = rpEnd;
      mouse.justDown = false;
      acc += dt;
      let n = 0;
      while (acc >= STEP - 1e-9 && n < 40) {
        step(STEP);
        acc -= STEP;
        n++;
      }
      if (n >= 40) acc = 0;
      if (net && link.host) shareHost();
      else if (guest()) shareGuest();
      link.flush();
      render(dt, t);
    }

    let lastNet = null;
    function render(dt, t) {
      S.update(dt, t);
      const replaying = phase === 'replay';
      const fr = replaying ? recorder.at(rpT) : null;
      if (fr) {
        ballM.position.set(fr.b[0], fr.b[1], fr.b[2]);
        ballM.quaternion.set(fr.b[3], fr.b[4], fr.b[5], fr.b[6]);
        if (!rpBulged && rpT >= goalAt - 0.02 && lastNet) {
          rpBulged = true;
          S.goals.find((q) => q.side === lastNet.s)?.bulge(lastNet.s * lastNet.z, lastNet.y, lastNet.k);
          FS.net(sound);
        }
      } else {
        showBall(dt);
        ballM.position.copy(disp.p);
        ballM.quaternion.copy(disp.q);
      }
      const bp = ballM.position;
      const hgt = Math.max(0, bp.y - R);
      ballShadow.position.set(bp.x, 0.03, bp.z);
      ballShadow.scale.setScalar(1 - Math.min(0.55, hgt * 0.3));
      ballShadow.material.opacity = 0.28 * (1 - Math.min(0.7, hgt * 0.35));
      for (const p of players) syncKid(p, replaying ? dt * 0.5 : dt, t, fr ? fr.p[p.idx] : null);
      refStep(dt, t);
      marker.place(ctl.p.x, ctl.y, ctl.p.z, ctl.yaw, t, !replaying && phase !== 'done');
      kisses.update(dt, t);
      if (phase === 'play' || phase === 'goal') recorder.record(dt, simT, { p: disp.p, q: disp.q }, players);
      aimFrame();
      labels(replaying);
      updateHud();
      cam(dt, t);
    }

    function refStep(dt, t) {
      if (!ref) return;
      const tx = clamp(disp.p.x * 0.85, -L + 1, L - 1);
      const tz = clamp(disp.p.z - 4.6, -W + 0.4, W - 2);
      const dx = tx - ref.p.x;
      const dz = tz - ref.p.z;
      const d = hyp(dx, dz);
      const spd = d > 0.4 ? Math.min(4.2, d * 1.6) : 0;
      ref.v.x = damp(ref.v.x, d > 0.01 ? (dx / d) * spd : 0, 6, dt);
      ref.v.z = damp(ref.v.z, d > 0.01 ? (dz / d) * spd : 0, 6, dt);
      ref.p.x += ref.v.x * dt;
      ref.p.z += ref.v.z * dt;
      const sp = hyp(ref.v.x, ref.v.z);
      const prev = ref.yaw;
      ref.yaw = dampAngle(ref.yaw, sp > 0.5 ? Math.atan2(ref.v.x, ref.v.z) : Math.atan2(disp.p.x - ref.p.x, disp.p.z - ref.p.z), 6, dt);
      ref.turn = (ref.yaw - prev) / Math.max(dt, 1e-3);
      const k = ref.kid;
      k.root.position.set(ref.p.x, 0, ref.p.z);
      k.root.rotation.set(0, ref.yaw, 0);
      k.update(dt, t, sp, 0, ref.turn);
      ref.blow -= dt;
      if (ref.blow > 0) {
        k.arms[1].rotation.set(-0.3, 0, -2.6);
        k.arms[0].rotation.set(-1.3, 0, -0.5);
        k.head.rotation.x = -0.25;
      }
    }

    // ---------------------------------------------------------------- what the screen shows of the ball
    const prevDisp = V();
    const rollQ = new THREE.Quaternion();
    const rollAxis = V();
    let following = false;
    function showBall(dt) {
      let src;
      let spin = null;
      if (!guest()) {
        src = ball.p;
        spin = following ? null : ball.q;
        disp.v.copy(ball.v);
      } else if (gl.auth) {
        src = gl.ball.p;
        spin = gl.ball.q;
        disp.v.copy(gl.ball.v);
      } else if (gl.ghost) {
        const G = gl.ghost;
        // back to the host's ball once it plays our touch where we see it, or when something else happened
        const d = G.b.p.distanceTo(stream.p);
        if ((G.t > 0.1 && d < 0.45 && stream.last === me) || G.t > 1.4 || (stream.cs !== G.cs0 && stream.last && stream.last !== me)) {
          disp.off.copy(disp.p).sub(stream.p);
          gl.ghost = null;
          src = stream.p;
          disp.v.copy(stream.v);
        } else {
          src = G.b.p;
          spin = G.b.q;
          disp.v.copy(G.b.v).multiplyScalar(0.5);
        }
      } else {
        src = stream.p;
        disp.v.copy(stream.v);
      }
      prevDisp.copy(disp.p);
      disp.off.multiplyScalar(Math.exp(-9 * dt));
      if (disp.off.lengthSq() < 1e-6) disp.off.set(0, 0, 0);
      disp.p.copy(src).add(disp.off);
      if (disp.p.y < R) disp.p.y = R;
      if (spin) disp.q.copy(spin);
      else {
        const dx = disp.p.x - prevDisp.x;
        const dz = disp.p.z - prevDisp.z;
        const ds = hyp(dx, dz);
        if (ds > 1e-4 && ds < 3) {
          rollQ.setFromAxisAngle(rollAxis.set(dz / ds, 0, -dx / ds), ds / R);
          disp.q.premultiply(rollQ);
        }
      }
    }

    // ---------------------------------------------------------------- online: the host
    let remoteAuth = 0; // the other device dribbles the ball: follow its reports from this time on
    let rb = null; // the other device's ball as it reports it, replayed with its kid
    function remoteSample() {
      const pl = mate;
      if (!pl?.remote) return;
      const sm = link.sample();
      if (!sm) return;
      const { a, b, k } = sm;
      const Lp = (q) => (a[q] ?? 0) + ((b[q] ?? 0) - (a[q] ?? 0)) * k;
      pl.p.set(Lp('x'), 0, Lp('z'));
      pl.v.set(Lp('vx'), 0, Lp('vz'));
      pl.y = Math.max(0, Lp('y'));
      const prev = pl.yaw;
      pl.yaw = lerpA(a.yw || 0, b.yw || 0, k);
      pl.turn = Math.atan2(Math.sin(pl.yaw - prev), Math.cos(pl.yaw - prev)) * 30;
      pl.hold = b.h || 0;
      const bits = b.f | 0;
      pl.dash = bits & 2 ? 0.1 : 0;
      if (bits & 4 && !pl.kickOn) pl.kickT = 0;
      pl.kickOn = !!(bits & 4);
      pl.stun = bits & 1 ? Math.max(pl.stun, 0.05) : pl.stun;
      if (Array.isArray(b.b) && b.b.length === 6 && b.t >= remoteAuth) {
        const A2 = Array.isArray(a.b) && a.t >= remoteAuth ? a.b : b.b;
        rb = rb || { p: V(), v: V() };
        rb.p.set(A2[0] + (b.b[0] - A2[0]) * k, Math.max(R, A2[1] + (b.b[1] - A2[1]) * k), A2[2] + (b.b[2] - A2[2]) * k);
        rb.v.set(b.b[3], b.b[4], b.b[5]);
      } else rb = null;
    }
    // While the other device dribbles, its ball is where it says (its own touches move it)
    function followRemote() {
      following = false;
      if (!remoteAuth || ball.ctrl !== mate || !mate?.remote || !rb) return false;
      const px = ball.p.x;
      ball.p.copy(rb.p);
      ball.v.copy(rb.v);
      for (const s of [-1, 1]) ball.net(s, px, null);
      if (Math.abs(rb.p.z) > BZ - 0.06 || Math.abs(rb.p.x) > BX - 0.06) ball.out = { x: rb.p.x, z: rb.p.z, end: Math.abs(rb.p.x) > BX - 0.06 };
      following = true;
      return true;
    }
    // A touch here takes the ball back from the other device
    function takeBack() {
      if (!remoteAuth) return;
      remoteAuth = 0;
      if (net && link.host) link.send('lost', { at: Math.round(now()) });
    }
    function shareHost() {
      link.share({
        ph: phase,
        cl: Math.round(clock * 10) / 10,
        hf: half,
        p: players.map((p) => [r2(p.p.x), r2(p.p.z), r2(p.y), r2(p.yaw), r2(p.v.x), r2(p.v.z), (p.stun > 0 ? 1 : 0) | (p.dash > 0 ? 2 : 0) | (p.kickT >= 0 ? 4 : 0) | (p.faceCam ? 8 : 0), p.dive ? p.dive.dir : 0, p.dive ? r2(p.dive.t) : 0, r2(Math.max(0, p.hold))]),
        b: [r2(ball.p.x), r2(ball.p.y), r2(ball.p.z), r2(ball.v.x), r2(ball.v.y), r2(ball.v.z), ball.ctrl ? ball.ctrl.idx : -1, ball.held ? ball.held.idx : -1, ball.last ? ball.last.idx : -1, cs],
      });
    }
    // The other device's own touches: they stand unless a touch here that it could not see yet came first
    link.listen('c', (d) => {
      if (!link.host || !mate?.remote || !d) return;
      const n = d.n | 0;
      const no = () => link.send('no', { n });
      if (phase !== 'play') return no();
      const at = Number.isFinite(d.at) ? d.at : now();
      const seen = Number.isFinite(d.seen) ? d.seen : at;
      if (hc.by && hc.by !== mate && hc.at > seen + 20 && hc.at < at) return no();
      const p = vec3(d.p);
      const v = vec3(d.v);
      const w = vec3(d.w);
      if (!p || !v || !w || hyp(p.x - mate.p.x, p.z - mate.p.z) > 3.5 || v.length() > 30) return no();
      const kind = d.k;
      const victim = ball.ctrl && ball.ctrl !== mate && !ball.held ? ball.ctrl : null;
      if (ball.held) ball.held.holdBall = 0;
      ball.held = null;
      if (kind === 'poke' && hyp(ball.p.x - p.x, ball.p.z - p.z) < 1.6) {
        ball.v.copy(v);
        ball.w.copy(w);
      } else {
        ball.set(p, v, w);
        if (Math.abs(p.x) < L - R) ball.inGoal = 0;
      }
      ball.last = mate;
      ball.shot = !!d.sh;
      if (kind === 'tch') {
        ball.ctrl = mate;
        remoteAuth = at;
        rb = null;
      } else {
        ball.ctrl = null;
        remoteAuth = 0;
        if (kind === 'kick') {
          ball.kicker = mate;
          mate.kickT = 0;
          FS.kick(sound, clamp(+d.pw || 0.5, 0, 1));
          if (d.sh) dbg.stats.shots[mate.team]++;
          if (Number.isFinite(d.to) && players[d.to]) {
            players[d.to].receiving = 1.3;
            dbg.stats.passes[mate.team]++;
          }
        }
      }
      if (kind === 'poke') {
        dbg.stats.tackles[mate.team]++;
        FS.kick(sound, 0.45);
        if (victim && dist(victim.p, ball.p) < 1.6) {
          stumble(victim);
          popFor({ [victim.idx]: `${mate.name} tackles you!`, [mate.idx]: 'Tackle!', '*': `${mate.name} tackles!` }, colors[mate.team], 800);
        }
      } else if (kind === 'tch' && victim && victim.team !== mate.team) popFor({ [mate.idx]: 'Got it!', '*': `${mate.name} nicks it!` }, colors[mate.team], 800);
      contact(mate, at);
      link.send('ok', { n });
    });
    link.listen('call', () => {
      if (!mate) return;
      mate.callFor = 0.9;
      chipText('Pass!', mate);
    });
    // The other player had to go: the computer runs their kid
    function partnerLeftHost() {
      net = false;
      remoteAuth = 0;
      rb = null;
      if (mate) {
        mate.remote = false;
        mate.human = false;
        mate.top = 5.0;
        mate.dash = 0;
        mate.think = 0;
      }
      H?.pop(`${themName} had to go. The computer plays for ${themName}.`, '#ffffff', 2600);
    }

    // ---------------------------------------------------------------- online: the other device
    // Its own kid runs here. The ball it plays is the host's (replayed about 100 ms behind), its own copy
    // while it dribbles (gl.auth), or its last kick still on its way (gl.ghost, at half speed until the
    // host's ball catches up). Each touch it makes goes to the host with the time it happened.
    const gl = { auth: false, ball: Object.assign(new Ball(), { ctrl: null, held: null }), ghost: null, n: 0, pending: new Map(), seen: 0, lone: 0 };
    const stream = { p: new THREE.Vector3(0, R, 0), v: V(), w: V(), ctrl: null, held: null, last: null, cs: 0 };
    function playBall() {
      if (!guest()) return ball;
      return gl.auth ? gl.ball : gl.ghost ? gl.ghost.b : stream;
    }
    function owns(p) {
      return guest() ? gl.auth && p === me : ball.ctrl === p && !ball.held;
    }
    function ballCarrier() {
      if (!guest()) return ball.held ? null : ball.ctrl;
      return gl.auth ? me : stream.held ? null : stream.ctrl;
    }
    function applySnap() {
      const sm = link.sample();
      if (!sm) return;
      const { a, b, k } = sm;
      if (!Array.isArray(b.p) || !Array.isArray(b.b)) return;
      const Ln = (x, y) => x + (y - x) * k;
      players.forEach((pl, i) => {
        if (pl === me) return;
        const B = b.p[i];
        const A2 = (Array.isArray(a.p) && a.p[i]) || B;
        if (!B) return;
        const prev = pl.yaw;
        pl.p.set(Ln(A2[0], B[0]), 0, Ln(A2[1], B[1]));
        pl.y = Math.max(0, Ln(A2[2], B[2]));
        pl.yaw = lerpA(A2[3], B[3], k);
        pl.v.set(B[4], 0, B[5]);
        pl.turn = Math.atan2(Math.sin(pl.yaw - prev), Math.cos(pl.yaw - prev)) * 30;
        const bits = B[6];
        pl.stun = bits & 1 ? 0.3 : 0;
        pl.dash = bits & 2 ? 0.1 : 0;
        if (bits & 4 && !pl.kickOn) pl.kickT = 0;
        pl.kickOn = !!(bits & 4);
        pl.faceCam = !!(bits & 8);
        pl.dive = B[7] ? { dir: B[7], t: B[8] } : null;
        pl.hold = B[9];
      });
      const B = b.b;
      const A2 = Array.isArray(a.b) ? a.b : B;
      stream.p.set(Ln(A2[0], B[0]), Math.max(R, Ln(A2[1], B[1])), Ln(A2[2], B[2]));
      stream.v.set(B[3], B[4], B[5]);
      stream.ctrl = B[6] >= 0 ? players[B[6]] || null : null;
      stream.held = B[7] >= 0 ? players[B[7]] || null : null;
      stream.last = B[8] >= 0 ? players[B[8]] || null : null;
      stream.cs = B[9] | 0;
      gl.seen = link.renderTime();
      ball.ctrl = gl.auth ? me : stream.ctrl;
      ball.held = stream.held;
      if (Number.isFinite(b.cl) && phase !== 'half') clock = b.cl;
      if (b.hf === 1 || b.hf === 2) half = b.hf;
    }
    function startLocal(x = 0, z = 0) {
      gl.ball.set(tmp.set(x, R, z), V(), V());
      gl.ball.ctrl = me;
      gl.ball.inGoal = 0;
      gl.ball.q.copy(disp.q);
      gl.auth = true;
      gl.authAt = now();
      gl.ghost = null;
      gl.lone = 0;
    }
    function dropLocal() {
      if (gl.auth || gl.ghost) disp.off.copy(disp.p).sub(stream.p);
      gl.auth = false;
      gl.ghost = null;
      me.queued = null;
      me.hold = me.passHold = 0;
    }
    function startGhost(b) {
      const gb = new Ball().copy(b);
      gb.q.copy(disp.q);
      gl.ghost = { b: gb, t: 0, cs0: stream.cs };
      gl.auth = false;
    }
    function sendTouch(k, b, extra = {}) {
      const n = ++gl.n;
      const at = Math.round(now());
      gl.pending.set(n, { at, k });
      if (gl.pending.size > 12) gl.pending.delete(gl.pending.keys().next().value);
      link.send('c', { n, k, at, seen: Math.round(gl.seen), p: arr(b.p), v: arr(b.v), w: arr(b.w), ...extra });
    }
    const scratchB = new Ball();
    function guestBall(h) {
      if (gl.auth) {
        const b = gl.ball;
        if (me.queued) {
          me.queued.age += h;
          if (me.queued.age > 0.65 || me.stun > 0) me.queued = null;
          else if (inReach(me, b)) {
            const r = kickOf(me, me.queued, b);
            applyKick(me, r, b);
            sendTouch('kick', b, { sh: r.shot ? 1 : 0, to: r.to ?? -1, pw: r2(r.power ?? 0.5) });
            startGhost(b);
            return;
          }
        }
        carry(me, b, h);
        const t = touchKind(me, b);
        if (t?.kind === 'push') pushOut(me, b, t.nx, t.nz);
        b.step(h, guestEvent);
        me.own += h;
        // the host never confirmed it: show its ball again
        gl.lone = stream.ctrl === me || gl.pending.size ? 0 : gl.lone + h;
        if (gl.lone > 1.5) dropLocal();
        else if (dist(me.p, b.p) > KEEP) {
          sendTouch('free', b);
          startGhost(b);
        }
        return;
      }
      const src = playBall();
      if (src.held) return;
      const t = touchKind(me, src);
      if (!t || t.kind === 'dribble' || t.kind === 'push') return;
      scratchB.set(src.p, src.v, src.w || tmp.set(0, 0, 0));
      if (t.kind === 'first') {
        const r = firstTouchOf(me, src, t.rv);
        gl.ball.set(src.p, r.v, r.w);
        gl.ball.ctrl = me;
        gl.ball.inGoal = 0;
        gl.ball.q.copy(disp.q);
        me.touchCd = 0.24;
        me.own = 0;
        sendTouch('tch', gl.ball);
        if (gl.ghost) disp.off.copy(disp.p).sub(gl.ball.p);
        gl.auth = true;
        gl.authAt = now();
        gl.ghost = null;
        gl.lone = 0;
        FS.kick(sound, 0.15);
      } else if (t.kind === 'poke') {
        const r = pokeOf(me, t.dx, t.dz, t.d);
        scratchB.v.copy(r.v);
        scratchB.w.copy(r.w);
        me.dashHit = true;
        me.dash = Math.min(me.dash, 0.05);
        me.touchCd = 0.12;
        sendTouch('poke', scratchB);
        startGhost(scratchB);
        FS.kick(sound, 0.45);
      } else if (t.kind === 'block') {
        const r = blockOf(me, src, t.nx, t.nz);
        scratchB.v.copy(r.v);
        scratchB.w.copy(r.w);
        scratchB.p.x = me.p.x + t.nx * (R + 0.25);
        scratchB.p.z = me.p.z + t.nz * (R + 0.25);
        if (hyp(src.v.x - me.v.x, src.v.z - me.v.z) > 4) me.touchCd = Math.max(me.touchCd, 0.15);
        sendTouch('blk', scratchB);
        startGhost(scratchB);
        FS.kick(sound, 0.3);
      }
    }
    function guestEvent(kind, k) {
      if ((kind === 'bounce' || kind === 'board') && bounceCd <= 0) {
        FS.bounce(sound, kind === 'board' ? 0.5 : k);
        bounceCd = 0.08;
      } else if (kind === 'post' || kind === 'bar') FS.post(sound);
    }
    function stepGuest(h) {
      const playing = phase === 'play';
      me.faceCam = false;
      if (playing) {
        if (dbg.auto) {
          const b = playBall();
          const s = sgn(me.team);
          if (owns(me)) {
            goSpot(me, s * L, 0, me.top);
            if (Math.abs(s * L - me.p.x) < 8) queueKick(me, { kind: 'shot', aim: { x: s, z: 0 }, k: 0.6 });
          } else goSpot(me, b.p.x, b.p.z, me.top);
        }
      } else if (phase === 'reset' || phase === 'intro' || phase === 'sync') goSpot(me, me.spot.x, me.spot.z);
      else if (phase === 'hug' && me.hugAt) goSpot(me, me.hugAt.x, me.hugAt.z, 2.6);
      else {
        me.want.set(0, 0, 0);
        const party = ((phase === 'goal' || phase === 'cele' || phase === 'replay') && me.team === scoringTeam) || phase === 'full' || phase === 'hug' || phase === 'done';
        me.faceCam = party && phaseT > 0.3 && !me.face;
      }
      move(me, h);
      separate();
      if (playing) guestBall(h);
      else if (gl.auth || gl.ghost) dropLocal();
      if (gl.ghost) {
        gl.ghost.b.step(h * 0.5, null);
        gl.ghost.t += h;
      }
      flow(h);
      if (phase === 'hug') {
        hugStep();
        if (phaseT > 4.4) {
          phase = 'done';
          resultCard();
        }
      }
    }
    function shareGuest() {
      const bits = (me.stun > 0 ? 1 : 0) | (me.dash > 0 ? 2 : 0) | (me.kickT >= 0 ? 4 : 0);
      const s = { x: r3(me.p.x), z: r3(me.p.z), y: r2(me.y), yw: r2(me.yaw), vx: r2(me.v.x), vz: r2(me.v.z), h: r2(Math.max(0, me.hold)), f: bits };
      if (gl.auth) s.b = [r3(gl.ball.p.x), r3(gl.ball.p.y), r3(gl.ball.p.z), r2(gl.ball.v.x), r2(gl.ball.v.y), r2(gl.ball.v.z)];
      link.share(s);
    }

    // The host's verdicts on our touches, its goals, kick-offs and whistles
    link.listen('ok', (d) => gl.pending.delete(d?.n | 0));
    link.listen('no', (d) => {
      const n = d?.n | 0;
      if (!gl.pending.has(n)) return;
      gl.pending.delete(n);
      if (n === gl.n) dropLocal(); // our latest touch did not stand: show the host's ball
    });
    link.listen('lost', (d) => {
      if (link.host) return;
      const at = +d?.at || 0;
      if (gl.authAt > at) return; // we took the ball again since
      for (const [, c] of gl.pending) if (c.at < at && c.k !== 'tch') return; // a kick of ours came first and stands
      if (gl.auth) dropLocal();
    });
    link.listen('stun', () => {
      if (link.host || !me) return;
      me.stun = STUMBLE;
      me.kid.squash = 0.75;
      me.hold = me.passHold = 0;
      me.queued = null;
      if (gl.auth) dropLocal();
    });
    link.listen('go', (d) => !link.host && Number.isFinite(d?.at) && (goAt = d.at));
    link.listen('ph', (d) => {
      if (link.host || !d || !me) return;
      if (Array.isArray(d.s)) [score[0], score[1]] = [d.s[0] | 0, d.s[1] | 0];
      if (d.k === 'goal') {
        dropLocal();
        const team = d.team ? 1 : 0;
        after(0.1, () => goalFx(team, d.side < 0 ? -1 : 1, players[d.sc | 0] || field(team)[0], !!d.own));
      } else if (d.k === 'reset') {
        if (d.hf === 2 && half === 1) {
          half = 2;
          clock = 0;
          lastBoardSec = -1;
        }
        dropLocal();
        startReset(d.kt ? 1 : 0);
      } else if (d.k === 'play') {
        kickTeam = d.kt ? 1 : 0;
        kickoffSpots(kickTeam);
        me.p.copy(me.spot);
        me.v.set(0, 0, 0);
        me.yaw = me.team === 0 ? Math.PI / 2 : -Math.PI / 2;
        me.hold = me.passHold = me.dash = me.stun = 0;
        me.queued = null;
        blow('short');
        hud.message(half === 2 && clock < 1 ? 'Second half!' : 'Play!', 800);
        phase = 'play';
        phaseT = 0;
        if (field(kickTeam)[0] === me) startLocal();
      } else if (d.k === 'out') {
        dropLocal();
        phase = 'out';
        phaseT = 0;
        blow('short');
      } else if (d.k === 'rs') {
        phase = 'play';
        phaseT = 0;
        if ((d.i | 0) === me.idx) {
          me.p.set(+d.x || 0, 0, +d.z || 0);
          me.v.set(0, 0, 0);
          if (!d.gk) startLocal(+d.bx || 0, +d.bz || 0);
        }
      } else if (d.k === 'half') {
        dropLocal();
        phase = 'half';
        phaseT = 0;
        clock = HALF;
        blow('long');
        hud.message('Half time', 2000);
      } else if (d.k === 'full') {
        dropLocal();
        finishMatch(Array.isArray(d.m) ? { x: +d.m[0] || 0, z: +d.m[1] || 0 } : null);
      }
      updateHud();
      lastBoardSec = -1;
    });
    link.listen('ev', (d) => {
      if (link.host || !Array.isArray(d?.e)) return;
      for (const e of d.e) {
        if (!Array.isArray(e)) continue;
        if (e[0] === 'p') H?.pop(String(e[1]).slice(0, 60), String(e[2] || '#fff').slice(0, 9), +e[3] || 800);
        else if (e[0] === 's') {
          const k = clamp(+e[2] || 0.5, 0, 1);
          if (e[1] === 'kick') FS.kick(sound, k);
          else if (e[1] === 'post') FS.post(sound);
          else if (e[1] === 'net') FS.net(sound);
          else if (e[1] === 'dive' || e[1] === 'swoosh') sound.ui('swoosh');
          else if (e[1] === 'pop') sound.ui('pop');
        } else if (e[0] === 'n') {
          const s = e[1] < 0 ? -1 : 1;
          lastNet = { s, z: +e[2] || 0, y: +e[3] || 0.5, k: clamp(+e[4] || 0.5, 0, 1) };
          setTimeout(() => S.goals.find((q) => q.side === s)?.bulge(s * lastNet.z, lastNet.y, lastNet.k), link.delay);
        }
      }
    });

    // The host had to go: this device runs the match from here, the computer runs their kid
    function takeOver() {
      net = false;
      if (mate) {
        mate.human = false;
        mate.remote = false;
        mate.top = 5.0;
        mate.think = 0;
      }
      for (const p of players) {
        p.dash = 0;
        p.kickOn = false;
      }
      const src = gl.auth ? gl.ball : gl.ghost ? gl.ghost.b : null;
      if (src) ball.copy(src);
      else ball.set(stream.p, stream.v, tmp.set(0, 0, 0));
      ball.ctrl = gl.auth ? me : stream.ctrl;
      ball.held = stream.held;
      ball.last = stream.last;
      ball.q.copy(disp.q);
      gl.auth = false;
      gl.ghost = null;
      disp.off.set(0, 0, 0);
      H?.pop(`${themName} had to go. The computer plays for ${themName}.`, '#ffffff', 2600);
      if (!me) return askMode();
      if (phase === 'sync') {
        phase = 'intro';
        phaseT = 0;
      }
    }

    // ---------------------------------------------------------------- test hooks (window.__football)
    // dbg.sim(seconds, dt): run the match without waiting for frames; dbg.speed: game time per real time
    dbg.sim = (sec, dt = 1 / 30) => {
      for (let i = 0; i < sec / dt; i++) {
        dbg.t = (dbg.t || 0) + dt;
        update(dt, dbg.t);
        if (phase === 'done') break;
      }
      return dbg.state;
    };
    Object.defineProperty(dbg, 'state', { get: () => ({ phase, half, mode, level, clock: +clock.toFixed(1), score: [...score], owner: (ball.held || ballCarrier())?.name || null, ctl: ctl?.name || null, ball: [+disp.p.x.toFixed(2), +disp.p.y.toFixed(2), +disp.p.z.toFixed(2)] }) });
    dbg.skip = (sec) => (clock = sec);
    dbg.ball = ball;
    dbg.disp = disp;
    dbg.players = players;
    dbg.give = (x, z) => {
      if (guest()) return false;
      takeBack();
      me.p.set(x, 0, z);
      me.yaw = me.team === 0 ? Math.PI / 2 : -Math.PI / 2;
      ball.set(tmp.set(x + 0.5 * sgn(me.team), R, z), V(), V());
      ball.ctrl = me;
      ball.held = null;
      ball.last = ball.kicker = me;
      ball.inGoal = 0;
      contact(me);
      return true;
    };
    dbg.net = () => ({ net, host: link.host, mode, phase, score: [...score], half, clock: +clock.toFixed(1), owner: ballCarrier()?.name || null, me: me && [+me.p.x.toFixed(2), +me.p.z.toFixed(2)], mate: mate && [+mate.p.x.toFixed(2), +mate.p.z.toFixed(2)], ball: [+disp.p.x.toFixed(2), +disp.p.z.toFixed(2)], names: players.map((p) => p.name), human: players.filter((p) => p.human).map((p) => p.name), teams: players.map((p) => p.team), auth: gl.auth, ghost: !!gl.ghost, lag: Math.round(link.lag) });
    dbg.kick = (k = 1, aim = null) => {
      if (!owns(me)) return false;
      queueKick(me, { kind: 'shot', aim: aim || { x: sgn(me.team), z: 0 }, k });
      return true;
    };
    dbg.goal = (team = 0) => {
      if (guest() || phase !== 'play') return false;
      goal(team, team === 0 ? 1 : -1);
      return true;
    };
    dbg.tackle = () => {
      const b = playBall();
      return tackle(ctl, b.p.x - ctl.p.x, b.p.z - ctl.p.z);
    };
    dbg.choose = (id) => document.querySelector(`.choose [data-c="${id}"]`)?.click();
    // The physics lab: everyone steps aside to the touchline and the ball is alone on the pitch
    dbg.lab = () => {
      phase = 'lab';
      phaseT = 0;
      takeBack();
      players.forEach((p, i) => {
        p.p.set(-6 + i * 1.3, 0, BZ - EDGE);
        p.v.set(0, 0, 0);
        p.want.set(0, 0, 0);
        p.dive = null;
      });
      ball.ctrl = ball.held = null;
      return true;
    };
    // A kick in the lab: { x, z, aim: { x, z }, k } for a shot, or { x, z, v: [..], w: [..] }
    dbg.labKick = (o) => {
      ball.set(tmp.set(o.x, o.y ?? R, o.z), V(), V());
      ball.inGoal = 0;
      ball.q.identity();
      ball.ctrl = ball.held = null;
      if (o.v) {
        ball.v.set(...o.v);
        ball.w.set(...(o.w || [0, 0, 0]));
        return 'set';
      }
      const r = o.chip ? chipKick(ball.p, o.aim, sgn(0)) : shotKick(ball.p, o.aim, o.k, o.s ?? 1);
      ball.v.copy(r.v);
      ball.w.copy(r.w);
      return { zone: r.zone, v: arr(r.v), w: arr(r.w) };
    };
    dbg.acc = () => acc;
    dbg.goalAim = (x, z, ax, az) => goalAim(me, { p: { x, z } }, { x: ax, z: az });
    dbg.resetScore = () => (score[0] = score[1] = 0);
    // a loose ball at (x, z) (the host)
    dbg.place = (x, z) => {
      if (guest()) return false;
      takeBack();
      ball.set(tmp.set(x, R, z), V(), V());
      ball.ctrl = ball.held = null;
      ball.inGoal = 0;
      contact(null);
      return true;
    };
    dbg.setLevel = (n) => (level = n);

    return {
      update,
      dispose() {
        disposed = true;
        link.dispose();
        H?.ui.remove();
        dom.removeEventListener('pointermove', onMove);
        dom.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointerup', onUp);
        if (window.__football === dbg) delete window.__football;
      },
    };
  },
};
