# Side by Side: how to add a chapter

A chapter is one module under `src/adventure/levels/` plus one line in `chapters.js`. Nothing else in the
game changes: no engine edit, no new file in `src/arena/`, no manifest entry.

## The level format

```js
export default {
  id: 'hedge',                       // saved under this name; never change it once it has shipped
  chapter: 2,
  title: 'The Hedge',
  tagline: 'Side by Side, chapter 2',
  tools: { roji: 'can', homama: 'fan' },   // one tool each, from src/adventure/tools.js
  spawn: { roji: [-1.1, 0, 2.2], homama: [1.1, 0, 2.2] },
  sky: { sky: '#bfe7f0', fog: [38, 165], sun: [-10, 20, 13], shadow: 26 },  // ctx.env.outdoor
  camera: { back: 9.6, height: 6.6 },

  build(L) { /* the set, the pieces, the checkpoints, the beats, the exit */ },
  update(L, dt, t) {},               // optional: anything the pieces cannot say on their own
};
```

A chapter runs toward **-z**, which is away from the camera and up the screen.

## What `L` gives you

The set (every one of these adds its own collider unless it says otherwise):

| call | what it is |
| --- | --- |
| `L.ground({ at, size, color })` | a flat patch, no collider |
| `L.slab({ at, size, color, top })` | a box you can stand on; `at[1]` is its underside |
| `L.wall({ at, size, color })` | solid all the way up, nobody stands on it |
| `L.steps({ from, to, n, wide })` | a run of slabs reading as a ramp, along x, along z or diagonal (a column collider cannot slope). `n` is worked out from the climb unless you give one |
| `L.prop(mesh, at)` | dressing, no collider |
| `L.dress(obj, at)` | `L.add` with a place; the name says it stands still, so it is merged (see below) |
| `L.live(obj)` | this one moves, turns, hides or changes colour later: keep it out of the merging |
| `L.sign({ at, text, full, facing })` | a hint board: `text` is what the board says, six words or fewer, in letters about 11 CSS px tall on a phone (the board is sized from the words); `full` is the whole sentence, shown as a caption in the line bubble when the one you play walks up; the board fades while one of the two is behind it |
| `L.add(obj)` | anything of your own, under the level's group |
| `L.physics.add(collider)` | `{ type: 'box'|'circle', x, z, hw, hd | r, h? }`; without `h` it is a wall |

The pieces (all sync-ready; each returns the piece, so other pieces can read its state):

| call | what it does | state |
| --- | --- | --- |
| `L.plate({ at, r, needs })` | down while enough weight rests on it | `down` |
| `L.lever({ at, hold })` | `hold: true` is on only while somebody stands there with the action button down | `on` |
| `L.door({ at, size, on })` | `on(L)` says whether it lifts; its collider goes with it | `k` 0..1 |
| `L.mover({ path, size, speed, drive })` | rides between waypoints; `drive(L)` returning 0..1 makes it powered, and it drifts back when the power stops | `p`, `dir` |
| `L.faller({ at, hold, back })` | drops a moment after somebody stands on it, comes back | `t`, `f` |
| `L.carryable({ at, weight, kind })` | picked up and thrown with the action button | `x, y, z, vx, vy, vz, held` |
| `L.pushable({ at, size, weight })` | slides when walked into, or when the fan blows it | `x, y, z` |
| `L.seesaw({ at, len, wide })` | the heavy end goes down and carries the other end up | `a` |
| `L.bounce({ at, power, open })` | throws a kid up; `open: false` until a tool opens it | `o`, `k` |
| `L.hazard({ at, size, kind, path })` | touching it puts you back at the last flag; no lives, no fail | `p`, `dir` |
| `L.sprout({ at, grow, r })` | watered, it grows into a leaf you can stand on | `g` 0..1 |
| `L.pinwheel({ at, r, decay })` | fanned, it spins; `piece.spin()` is 0..1 for a `drive` | `s`, `a` |
| `L.puff({ path, speed, fall })` | fanned, it carries a rider along its path | `p` 0..1 |

Progress and story:

- `L.checkpoint({ at, name })` - the first one is where the chapter starts, and the one reached last is
  where a reload continues from.
- `L.collect({ at })` - a dewdrop; which ones were found is saved per chapter.
- `L.beat({ at, r, lines: [[who, text]], cam, after })` - plays once when either of them walks in; `cam`
  holds the camera on a point while it runs, `after(L)` fires when it ends.
- `L.exit({ at, r, needsBoth })` - the end of the chapter.
- `L.every(fn)` - a per-frame hook without owning the loop.

## Draw calls: you get them for free

A chapter is dressed with hundreds of small meshes, and each one is a draw call, twice over with shadows.
So when `build(L)` returns, everything in the level that stands still is merged: **one mesh per material
per 14 m stretch of the level**. A chapter author does nothing for this.

What is never merged: the pieces, a flag's ring, a thing to find, an exit pad, and anything you passed to
`L.live(obj)` or marked `obj.userData.live = true`.

What is merged is also watched. The day your chapter moves, turns, scales, hides or shows something that
was merged (or any group above it), that thing is taken back out by itself and is an ordinary live object
from then on, a frame later at worst. So a snail that crawls or a paw that swipes just works; `L.live()`
is only the polite way to say so up front, and it costs nothing to use it.

```js
// Scenery: forty blades in one group, drawn as one mesh with every other blade in the stretch
const clump = new THREE.Group();
for (...) clump.add(util.mesh(bladeGeo, L.pal.leaf));
L.dress(clump, [3.2, 0, -8.4]);

// Not scenery: this one is swung in update(), so say so (or just swing it and let it be noticed)
const paw = L.live(util.mesh(pawGeo, L.pal.fur));
```

Inside one object, `fuse(obj)` from `merge.js` does the same for the meshes under it, in the object's own
space, so the object can still be moved and turned as a whole. The pieces use it for their own parts (the
thorns of a thorn bed, the leaves of a sprout pad, the vanes of a pinwheel).

`merge: false` on the level module turns the whole thing off, for a chapter that wants to measure without it.

## What the chapter screen shows

`src/adventure/screen.js` works the whole screen out from the saved record (`chapterScreen(saved)`), and
`src/arena/sidebyside.js` draws it. The story is every entry of `CHAPTERS`, in order, then the entries of
`PLANNED` that are not built yet (shown "Locked. Still being built"). So a chapter is on the screen the day
its line is in `CHAPTERS`, and the ending is one more line (`id: 'ending'`) if it is a level of its own.

- The first card is wide and is where one tap should go: `Continue:` the chapter under way (the one
  played last by its own time stamp; a chapter of the story that is not finished comes before a finished
  one being played again, which counts once it is past its first flag), else `Start:` the first chapter
  not finished, else, with everything finished, `Play again:` the ending (or the last chapter).
- Each card says where it stands ("Flag 3 of 9", "Finished", "Finished. Playing again, flag 4 of 9"), what
  was found out of how many, and the time played. A chapter is open when the one before it is finished.
- The line across the top: "3 of 7 chapters finished, 8 of 18 found, 14:09 played together", and "The whole
  story, finished. 15 of 18 found, 44:14 played together." when every chapter is built and finished. The
  total to find counts 3 for a chapter that has never been opened; say `keeps: n` on its `CHAPTERS` line
  if it has another number (`keeps: 0` for an ending with nothing to find).
- `finds: 'keepsakes'` on the level module is the word used on the HUD, the result card and the cards.

## The camera

It frames both of them and needs nothing from a chapter, but two things are worth knowing:

- It climbs until its line to each of them clears whatever stands between, reading the tops of your
  colliders. A collider is as tall as its `h`; a wall (no `h`) can say how tall it looks with `top`, which
  `L.wall` sets for you. `see: true` on a collider means the camera looks straight through it.
- What it cannot look over shows that character as a soft ring drawn through it, so nobody is ever lost.

## Writing a puzzle that needs both of them

Two shapes cover almost everything:

1. **Two tools, one road.** One of them powers the way to a target the other has to act on:
   `const w = L.pinwheel(...); L.mover({ path, drive: () => w.spin() }); L.sprout({ at: <at the far end> })`.
   Homama fans the stone out, Roji rides it and waters the pads nobody could reach from the bank.
2. **Two bodies, one gate.** A `hold` lever and a plate beyond the door, both wired into the same door:
   `L.door({ on: () => lever.state.on || padBeyond.state.down })`. One holds, the other goes through and
   stands on the pad so the first can follow.

Both read the same whether a second player or the follower does the other half: the follower takes any
job it can see (a piece its own tool acts on, a plate that is not down, a `hold` lever, the far end of a
seesaw) when you press Call, and also by itself when you stop moving beside one.

## Online: what a chapter gets for free, and the three things it must do

Two players, one character each, in the game's own room. Each device moves its own character; one device
(the owner: the host, or whoever is left) runs the pieces and sends their `state`; the other is fed it.

For free:

- **Every piece's `state`** (plain numbers and short strings) reaches the other device, also when a partner
  joins late, reloads, or leaves and comes back.
- **A rider is drawn on the other screen's copy of the platform.** Anybody standing on a collider that
  moves (a stock mover, a puff, a seesaw, or a collider of your own that your level moves by hand: a sled,
  a raft, a zipline seat) is sent as "on that collider, here", so nobody is seen trailing behind their
  ride. Nothing to declare: colliders are numbered in build order, which is the same on both devices, so
  add your colliders during `build(L)` and move those objects rather than making new ones later.
- **Numbers that move steadily glide.** A piece may say `smooth: { p: 0.3 }`: the fed device glides to the
  owner's number for `p` instead of stepping six times a second, unless the change is bigger than 0.3 (a
  reset), which is taken at once. The stock mover, puff and seesaw do. Never mark a flag, a count or a
  bit mask as smooth.
- **The end is told.** The device that first sees the two on the exit tells the other, with its time: both
  get the result card, with the same minutes on it. In a room the card has one line for the pair ("You did
  it, side by side!") and its button reads Next chapter while there is one (`src/online/games.js`,
  `story: true`).

What a chapter must do:

1. **Keep what both devices must agree on in a piece's `state`, not in a `let`.** A closure variable lives
   on one device only and is lost when the owner changes. `const W = L.shared('myworld', { ride: 0, x: 0 },
   { smooth: { x: 2 } })` gives you such a state with no piece to write: write it only when `L.owner`.
2. **Write shared numbers only when `L.owner` is true**, and read them everywhere.
3. **Do not key a rule on `host.me` alone**: on the owner's device that is the owner's own character, so
   "is the player near" must ask about either of `L.actors`.

## Wave 3 helpers (all optional)

| helper | what it is for |
| --- | --- |
| `needsRider: true` on a mover or a puff | the ride only moves with somebody standing on it, whoever is working it; `piece.ridden(L)` asks |
| `L.seesaw({ low: 'left', ratio: true })` | `low` rests that end on the ground when the plank is empty (a way on) and sizes the tilt so an end touches the ground; `ratio` tilts by how the two ends compare, so one against one swings it when one stands nearer the middle |
| `model: obj` (and `modelAt: [x, y, z]`) in any piece's spec, or `L.skin(piece, obj)` | the chapter's own look for a stock piece: its stock meshes stop drawing |
| `L.water({ at, size, round, dry, below })` | a pool that sends a wader back to the last flag; `dry(L)` drains it. Also `L.hazard({ kind: 'water' | 'none', round, dry, below, mesh })` |
| `L.shared(key, init, { smooth })` | a few numbers of the chapter's own, the same on both devices (see above) |
| `L.body(b)` / `L.unbody(b)` | an actor-like thing of your own (`{ pos: Vector3, y, holding }`) that plates, held levers, seesaws, falling platforms and rides that need a rider count as somebody: a recorded ghost, a wind-up toy |
| `host.carrierOf(actor)` | the stock piece carrying that character now, or null |

| `actor.ride = (a, dt) => {}` | a line, a rail, a slide: the level moves that character itself until it sets `ride` back to null; the follower and the regroup rules keep off |
| `tool.press(L, actor)`, `use(L, actor, dt, pressed)` | one call on the frame the button goes down; replayed press for press on the other device |
| collider `from` | the underside of a platform over open space: walk beneath it, stand on it (give it when you add the collider) |
| `L.figure(who, { material })` | a kid model of the chapter's own that the level moves: `show(x, y, z, yaw, speed, dt, t)`, `hide()`, `holding` |
| piece `onCall: true` | the partner takes this job only when the player presses Call |
| piece `together: true` (on one that carries) | the partner rides with the player: its follow spot is on the piece, and it hops aboard |
| piece `botSkip: true` | the test bot leaves it alone |
| piece `patient: true` | the partner never gives this job up for being slow (it does after eight seconds otherwise, and keeps off the piece for ten): a job that only moves on while the player's own tool is on it too |
| `L.moves(actor)` | does this device move that character? Alone: both. In a room: only your own. See "Rules that move a character" below |
| `L.door({ latch: true })` | stays open once what opens it has been on; the latch is in its state |
| `exit.assist = false` | an exit that is not open yet: the partner does not go and stand on it |
| piece `covers(x, y, z)` | would feet at `y` there be sent back? The stock `hazard` has it; give it to a hazard of the chapter's own. The partner asks before every step |
| `L.unsafe = (x, y, z) => bool` | the chapter's own pools and drop zones, asked the same way |
| `L.zone(...)` | the partner asks the level's zones too: it does not step where feet at the ground's height would be sent back |
| piece `fades()` (with a collider `col`) | seconds this step stays solid (glow paint, an echo step; `Infinity` when it stays): the partner does not step onto one with under a second and a half left, and leaves one for the player's spot |
| piece `useHigh` | how far above or below it a tool still works: a tool job further up or down than that is no job for the partner from where it stands |
| `actor.aim` | set by the partner code while it uses its tool: the piece its job is about. A tool that takes "the nearest thing" (the magnet) must take only this one when it is set |
| checkpoint `at: [x, y, z, yaw]` | the way the two face when a reload puts them at this flag (up the level, `Math.PI`, when left out) |

The follower, alone: it comes to a player from straight below as well as from far off; on its way to a job
it cannot reach while the player is above it or far away, it gives the job up after about three seconds
and comes; it hops over to a player who has stopped on safe ground after it was sent back to a
flag twice in a row (a crossing it cannot time), never while the player is being carried by a piece, and
it lets go of a job it has been walking at for three seconds without getting anywhere.

It looks at the ground ahead (`covers`, `L.unsafe`, and a drop deeper than three metres): it jumps what a
double jump clears, with a run-up or from standing when the gap is short, and stops at the edge of what it
does not, where it is brought over two seconds after the player stands safe. Its follow spot (a step
behind the player) moves to the player's side when the step behind is water or an edge, and stays on a
piece that carries the two. A player who stands still on something above it for three and a half seconds
gets the partner beside them. So a chapter should not count on the partner walking into water to cross,
or on it staying below a player who waits on a ledge: give it a job (a plate, a lever, its tool) to keep
it somewhere.

What it takes as a job: only what its tool can do from the storey it stands on (`useHigh`), never a piece
its tool reaches from nowhere (`range` under 0.3: chalk that only the mirror lights). Called with nothing
to do beside the player, it takes the nearest job to itself, but it does not walk off to one that is far
from the player (6.5 m) and on another storey (3 m up or down); a tool that reaches such a piece from where
it stands is still used (the can on the cupboard). It walks the way it faces, so before a step that is
water, a gap or an edge it turns on the spot.

Swap and Call pressed by mistake: a Swap and a Swap back within two and a half seconds gives the partner
its job and its Call back, unless the tool was used in between (Swap, light the star yourself, Swap back
is a real swap: the partner starts afresh beside you); Call on and off within the same time gives it back
the job it had. A job is only handed back if it is not done, not one the partner has just given up, and
still in reach of its tool. The one just let go of by a Swap takes no job by itself for two and a half
seconds.

## The tool interface

```js
export const can = {
  id: 'can',
  name: 'Watering can',
  hint: 'Water a sprout to grow it',
  range: 2.6,                 // metres; a piece's own useRange caps it further
  kinds: ['sprout', 'bounce'],// the piece kinds it acts on
  build(pal) { return <Object3D>; },        // what it looks like in the hand
  start(L) { /* particles, pools: once per chapter */ },
  use(L, actor, dt, pressed) { /* true when it did something; pressed: the button went down this frame */ },
  press(L, actor) { /* optional: once per press of the button */ },
  update(L, actor, dt, t, on) { /* the spray, the swing */ },
  dispose() {},
};
```

Add it to `TOOLS` at the foot of `tools.js` and a chapter can hand it out. The engine does the rest: it
hangs the model in the hand, points the action button at `use`, draws a ring over every piece the tool can
act on, tells the follower what to look for, and mirrors the use to the other player's device.

## Saved progress

Everything goes through `ctx.save('progress', ...)`, which is `roji-arena-sidebyside-progress` in
localStorage. That key is a progress key by `src/online/profile.js`, so while the player is in a room the
game's own save mirror puts it at `rooms/<CODE>/save/` and merges it back. Nothing new is needed in the
database rules. The record is
`{ chapters: { <id>: { cp, fl: [cp], drops: [i], beats: [i], time, t0, of, cps, what, done, at } }, done: [<id>], last, at }`.

It is read and written only through `tidy()` (`src/adventure/screen.js`), which gives any stored value
that shape (an old version's record, half a record, something that is not JSON, a chapter this version
does not know) and keeps it small for good: at most 64 finds and 160 lines a chapter, 16 chapters, no other
keys. So do not add a key to the record without adding it to `tidyChapter`, and never one that grows with
play (a list per visit, a log). The room's save merges two devices' records key by key: lists are joined,
a plain number is the later device's. That is why the flag is also kept as a list of one (`fl`): the
further flag survives. `persist()` joins what is in storage with what this copy knows, so a second tab or
the other device never takes back a flag or a find. `node _reports/harden/savecheck.mjs <worktree>` checks
all of this without a browser.

A beat is saved as said when it starts (`runBeat`), a flag when it is touched, a find when it is picked up,
and everything every ten seconds.

If a write does not land (private browsing, a full storage), `src/arena/sidebyside.js` keeps the record
in memory, tells the players once, and the chapter screen says it. A chapter that cannot be fetched shows
a card with Try again and Back to town (`loadChapter` in `chapters.js` asks under a new address).

## Rules that move a character (online)

Each device moves its own character; the other one is drawn from what its device sends. A rule inside
`if (L.owner)` that pushes, blows, throws or carries a character therefore only ever reaches the owner's
own character: the guest walks through the paw, the fan and the throw. Write such a rule like this:

- **Outside `if (L.owner)`**, on every device, from numbers in a piece's `state` or `L.shared` (the owner
  keeps the clock; both devices have the number), and only for `L.actors` that `L.moves(a)` is true for.
  Alone it is true for both, so the same code plays offline. A clock both devices must run through from
  the start (a three-second throw) is best a local `let` started when the shared number goes above zero:
  the shared one arrives six times a second.
- **Numbers that move steadily** (a paw's sweep, a beat clock) should be listed in the piece's `smooth`,
  so the fed device glides instead of stepping.
- **`L.sendBack(actor)` needs nothing**: called on the owner's device for the other player's character it
  tells their device, which sends them back itself. `actor.ride`, a moving collider under the feet and the
  stock pieces need nothing either.
- **A tool whose press toggles something** (a recorder, a folding iron) starts its `use` with
  `if (!L.owner && !L.moves(actor)) return false;`: when the other player's device owns the pieces, their press
  has already been decided there, and playing it again on this screen would toggle it twice. A tool that is
  held (a spray, a pulse) needs nothing.
