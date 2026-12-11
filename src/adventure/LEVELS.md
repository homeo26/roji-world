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
| `L.sign({ at, text, facing })` | a board with the words drawn on a canvas |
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

The screen reads the saved record, not the chapter, so a chapter says what it wants called what:

- `finds: 'keepsakes'` on the level module names what there is to find (`dewdrops` by default, and
  `keepsakes` by itself if any `L.collect` is given a `kind` of its own). It is used in the HUD, on the
  result card and on the chapter screen.
- A chapter that is being built, and so is not in `CHAPTERS` yet, belongs in `PLANNED` in `chapters.js`:
  the screen shows it locked, with the story's own title, so the two can see how far the story goes.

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
  use(L, actor, dt) { /* true when it did something */ },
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
`{ chapters: { <id>: { cp, drops: [i], time, done } }, done: [<id>], last, at }`.
