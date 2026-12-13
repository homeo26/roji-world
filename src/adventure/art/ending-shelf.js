// The keepsake shelf, which the end of Side by Side unlocks in the study.
//
// Fifteen slots, three per chapter, read from the adventure's own saved record: a keepsake that was found
// shows its object and its line, one that was missed shows an empty slot and says it is still out there.
// Nothing here runs until the story is finished, so the shelf is simply not built before then.

import * as THREE from 'three';
import { box, rbox, cyl, sph, mat, canvasTexture, FONT, heartGeo, roundRect } from '../../places/home/kit.js';
import { umat, mesh } from '../../util.js';

const at = (o, x, y, z) => (o.position.set(x, y, z), o);
const KEY = 'roji-arena-sidebyside-progress';

// chapter id, what the shelf calls it, and the three keepsakes in it
const ROWS = [
  ['garden', 'The Garden', ['A lost button', 'A blue marble', 'The cat\'s bell']],
  ['kitchen', 'The Kitchen', ['A sticky note', 'Two coffee beans', 'A foil heart']],
  ['study', 'The Study', ['A pressed flower', 'A paper crane', 'A memory stick']],
  ['bedroom', 'The Bedroom', ['An earring', 'A ticket stub', 'A knitted bootee']],
  ['home', 'The Long Way Home', ['A photo strip', 'A bottle cap', 'A chalk heart']],
];

export function keepsakeProgress() {
  try {
    const rec = JSON.parse(localStorage.getItem(KEY) || '{}');
    const done = new Set(rec.done || []);
    const got = {};
    let n = 0;
    for (const [id] of ROWS) {
      got[id] = new Set((((rec.chapters || {})[id] || {}).drops || []).map(Number));
      n += got[id].size;
    }
    return { finished: done.has('ending'), got, n };
  } catch {
    return { finished: false, got: {}, n: 0 };
  }
}

function plate(n) {
  return canvasTexture(512, 768, (x, w, h) => {
    x.fillStyle = '#fff6e4';
    x.fillRect(0, 0, w, h);
    x.strokeStyle = '#e4d3b8';
    x.lineWidth = 6;
    x.strokeRect(10, 10, w - 20, h - 20);
    x.textAlign = 'center';
    x.fillStyle = '#4a3340';
    x.font = `700 40px ${FONT}`;
    x.fillText('Keepsakes', w / 2, 66);
    x.font = `600 26px ${FONT}`;
    x.fillStyle = '#8a6f52';
    x.fillText(`${n} of 15 found`, w / 2, 106);
    x.textAlign = 'left';
    let y = 160;
    const p = keepsakeProgress();
    for (const [id, title, names] of ROWS) {
      x.fillStyle = '#4a3340';
      x.font = `700 25px ${FONT}`;
      x.fillText(title, 36, y);
      y += 30;
      for (const [i, nm] of names.entries()) {
        const got = p.got[id] && p.got[id].has(i);
        x.fillStyle = got ? '#ef6b5e' : '#d7cbb6';
        roundRect(x, 36, y - 13, 14, 14, 4);
        x.fill();
        x.fillStyle = got ? '#5c4330' : '#b3a68e';
        x.font = `${got ? 600 : 500} 22px ${FONT}`;
        x.fillText(got ? nm : 'Still out there', 62, y);
        y += 28;
      }
      y += 10;
    }
  });
}

// one keepsake on the shelf: its own small object when it was found, an empty ring when it was not
function token(id, i, got) {
  const c = ['#f58fb4', '#bfe0dc', '#ffe680', '#f3a6b5', '#ffe9f2'][i % 5];
  if (!got) {
    const ring = cyl(0.016, 0.016, 0.004, '#b9a88a', 10); // an empty place, darker than the wallpaper
    ring.rotation.x = Math.PI / 2;
    return ring;
  }
  if (id === 'home' && i === 2) {
    const h = mesh(heartGeo(0.02, 0.006), umat('#ffe9f2', { emissive: '#ffc4dc', ei: 0.7 }), { cast: false });
    h.rotation.x = -Math.PI / 2;
    return h;
  }
  if (i === 0) return rbox(0.02, 0.026, 0.006, c, 0.004);
  if (i === 1) return cyl(0.013, 0.013, 0.007, c, 12);
  return sph(0.014, c, { rough: 0.5 }, 10);
}

// The shelf itself: a board per chapter with its three keepsakes, and the list beside it. x and z place it
// on the study's back wall. It is built once the story has been finished, and looked at again every time
// the home is entered: the home is built once a visit to the game, so a story finished after that, or a
// keepsake found on a second play, shows the next time they walk in rather than after a reload.
export function keepsakeShelf(R, x = 11.4, z = 0) {
  const add = (o) => (R.hang ? R.hang(o) : R.add(o));
  let made = [];
  let tex = null;
  let sig = '';
  const show = () => {
    const p = keepsakeProgress();
    const now = p.finished ? ROWS.map(([id]) => [...(p.got[id] || [])].sort().join('')).join('|') : '';
    if (now === sig) return;
    sig = now;
    for (const o of made) o.removeFromParent();
    made = [];
    tex?.dispose();
    tex = null;
    if (!p.finished) return;
    const put = (o) => (made.push(o), add(o));
    for (const [row, [id, , names]] of ROWS.entries()) {
      const y = 1.98 - row * 0.19;
      put(at(rbox(0.52, 0.016, 0.1, mat('#e2c29a', { rough: 0.75 }), 0.006), x, y, z + 0.17));
      for (const i of names.keys()) {
        const got = !!(p.got[id] && p.got[id].has(i));
        const o = token(id, i, got);
        o.scale.setScalar(3); // big enough to tell apart from across the room
        put(at(o, x - 0.16 + i * 0.16, y + 0.055, z + 0.18));
      }
    }
    tex = plate(p.n);
    put(at(rbox(0.3, 0.46, 0.012, mat('#f4c24f', { metal: 0.3, rough: 0.4 }), 0.01), x + 0.42, 1.74, z + 0.13));
    put(at(mesh(new THREE.PlaneGeometry(0.26, 0.4), umat('#ffffff', { rough: 0.85, map: tex }), { cast: false }), x + 0.42, 1.74, z + 0.142));
  };
  show();
  R.onEnter?.(show);
  return { show };
}
