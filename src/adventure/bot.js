// The bot that proves every puzzle in a Side by Side chapter can still be solved, from both sides.
//
// It is not a player: it drives the same pieces the player drives, through the same calls, and reads the
// state back. For every piece that needs a tool it stands each of the two characters in front of it in
// turn and runs that character's tool; for every plate and lever it puts a character on it; for the exit
// it brings both. A chapter that changes and breaks shows up here as a piece that never reaches its
// finished state.
//
// Run it from the page: window.__sbs.bot ? ... ; the test tool calls it through _tools/sbsbot.js.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Put a character beside a piece, facing it, from the side the piece can be reached
function place(a, p, dist) {
  const ang = Math.atan2(a.pos.x - p.pos.x, a.pos.z - p.pos.z);
  a.pos.set(p.pos.x + Math.sin(ang) * dist, 0, p.pos.z + Math.cos(ang) * dist);
  a.y = a.ground = p.pos.y;
  a.vy = 0;
  a.yaw = ang + Math.PI;
}

export async function runBot(adv, { log = () => {} } = {}) {
  const L = adv.L;
  const out = { chapter: adv.mod.id, pieces: [], failed: [], drops: 0, cps: 0 };
  // `botSkip: true` on a piece keeps the bot off it (a door that a story step opens, a one-off)
  const byTool = L.pieces.filter((p) => p.tool && p.kind !== 'exit' && !p.botSkip);
  // 1. every piece a tool acts on, tried by each of the two in turn
  for (const p of byTool) {
    // A kind may say for itself when a tool has finished with it (p.botDone()); otherwise its own number
    const want = p.kind === 'sprout' ? 'g' : p.kind === 'puff' ? 'p' : p.kind === 'pinwheel' ? 's' : 'o';
    const reached = () => (p.botDone ? (p.botDone() ? 1 : 0) : p.state[want] || 0);
    let best = 0;
    let bywho = null;
    for (const a of adv.actors) {
      if (!a.tool || !a.tool.kinds.includes(p.kind)) continue;
      p.reset();
      place(a, p, Math.min(1.6, Math.min(a.tool.range, p.useRange || a.tool.range) * 0.6));
      a.tool.press?.(L, a); // one press of the button, then held
      for (let i = 0; i < 240; i++) {
        // A piece that drifts away (a dandelion puff) is kept in reach, the way a player keeps facing it
        if (i % 8 === 0) place(a, p, Math.min(1.6, Math.min(a.tool.range, p.useRange || a.tool.range) * 0.6));
        a.tool.use(L, a, 1 / 30, i === 0);
        p.update(L, 1 / 30, i / 30);
        if (reached() >= (p.kind === 'sprout' ? 1 : 0.97)) break; // a soak runs to full: other pieces wait for g >= 1
      }
      const got = reached();
      if (got > best) {
        best = got;
        bywho = a.who;
      }
    }
    out.pieces.push({ id: p.id, kind: p.kind, by: bywho, got: Math.round(best * 100) / 100 });
    if (best < 0.97) out.failed.push(`${p.id} (${p.kind}) only reached ${Math.round(best * 100)}%`);
  }
  // 2. every plate and every lever, from each of the two
  for (const p of L.pieces.filter((x) => (x.kind === 'plate' || x.kind === 'lever') && x.reset && !x.botSkip)) {
    let ok = false;
    for (const a of adv.actors) {
      p.reset();
      if (p.kind === 'plate') {
        a.pos.set(p.pos.x, 0, p.pos.z);
        a.y = a.ground = p.pos.y + 0.1;
        for (const o of L.loose) if ((p.needs || 1) > 1) Object.assign(o.state, { x: p.pos.x, y: p.pos.y + 0.12, z: p.pos.z, held: 0 });
        // a pad for two with nothing loose to put on it: both of them stand on it
        if ((p.needs || 1) > 1 && !L.loose.length) for (const b of adv.actors) if (b !== a) {
          b.pos.set(p.pos.x, 0, p.pos.z);
          b.y = b.ground = p.pos.y + 0.1;
        }
        p.update(L, 1 / 30, 0);
        ok = ok || !!p.state.down;
      } else {
        a.pos.set(p.pos.x + 0.5, 0, p.pos.z);
        a.y = a.ground = p.pos.y;
        a.holding = true;
        if (p.hold) p.update(L, 1 / 30, 0);
        else p.act(a, L);
        p.update(L, 1 / 30, 0);
        a.holding = false;
        ok = ok || !!p.state.on;
      }
    }
    out.pieces.push({ id: p.id, kind: p.kind, ok });
    if (!ok) out.failed.push(`${p.id} (${p.kind}) never went on`);
  }
  // 3. every door opens once what drives it is on
  for (const p of L.pieces.filter((x) => x.kind === 'door' && !x.botSkip)) {
    for (let i = 0; i < 90; i++) p.update(L, 1 / 30, 0);
    out.pieces.push({ id: p.id, kind: 'door', open: Math.round(p.state.k * 100) / 100 });
    if (p.state.k < 0.9) out.failed.push(`${p.id} (door) stayed shut with its drivers on`);
  }
  // 4. every checkpoint and every dewdrop is reachable where the level put it
  for (const c of L.checkpoints) {
    adv.at(c);
    adv.pickups(1 / 30);
    if (c.reached) out.cps++;
    else out.failed.push(`checkpoint ${c.i} (${c.name}) did not register`);
    await sleep(0);
  }
  for (const c of L.collects) {
    if (c.got) continue;
    const a = adv.actors[0];
    a.pos.set(c.at[0], 0, c.at[2]);
    a.y = a.ground = c.mesh.position.y - 0.5;
    adv.pickups(1 / 30);
    if (!c.got) out.failed.push(`dewdrop ${c.i} at ${c.at.join(',')} could not be touched`);
  }
  out.drops = L.collects.filter((c) => c.got).length;
  // 5. the exit, with both of them on it, ends the chapter
  const e = L.exits[0];
  if (e) {
    for (const [i, a] of adv.actors.entries()) {
      a.pos.set(e.at[0] + (i ? 0.5 : -0.5), 0, e.at[2]);
      a.y = a.ground = e.at[1];
    }
    adv.pickups(1 / 30);
    out.finished = !!adv.done;
    if (!adv.done) out.failed.push('the exit did not finish the chapter with both of them on it');
  }
  log(out);
  return out;
}
