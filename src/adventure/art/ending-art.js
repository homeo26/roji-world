// The look of the ending: the reflection on the water, the five keepsake stones on the fountain's rim,
// the garden bench at sunrise with the little silver house, and the credits walk with the study's monitor
// and the mark the two left in each of the five places.

import * as THREE from 'three';
import { box, rbox, cyl, sph, tor, mat, colorBake, canvasTexture, FONT, heartGeo } from '../../places/home/kit.js';
import { umat, mesh } from '../../util.js';

const at = (o, x, y, z) => (o.position.set(x, y, z), o);

// the two of them full size, lying on the water as a reflection, holding hands
export function buildReflection(L) {
  const g = new THREE.Group();
  const m = umat('#2e4b63', { rough: 0.2, transparent: true, opacity: 0.5, emissive: '#6fa8c8', ei: 0.25 });
  L.own(m);
  for (const sx of [-1, 1]) {
    const body = mesh(new THREE.CapsuleGeometry(1.5, 5.4, 6, 10), m, { cast: false, receive: false });
    body.rotation.x = -Math.PI / 2;
    body.position.set(sx * 3, 0, -1.4);
    const head = mesh(new THREE.SphereGeometry(1.9, 12, 10), m, { cast: false, receive: false });
    head.position.set(sx * 3, 0, 4.6);
    const arm = mesh(new THREE.CapsuleGeometry(0.5, 3, 4, 8), m, { cast: false, receive: false });
    arm.rotation.z = Math.PI / 2;
    arm.position.set(sx * 1.6, 0, 0.6);
    g.add(body, head, arm);
  }
  g.rotation.x = 0;
  return g;
}

// one stone on the rim per chapter: the keepsake if it was found, an empty frame if it was missed
// how high a stone stands on the rim: under the step a walker takes without jumping (0.28)
export const STONE = 0.22;

export function buildPedestal(L, found, i) {
  const g = new THREE.Group();
  g.add(at(rbox(3.4, STONE, 3.4, '#c8c0b2', 0.08), 0, STONE / 2, 0));
  g.add(at(box(2.9, 0.04, 2.9, '#b2aa9c'), 0, STONE, 0));
  colorBake(g);
  const hold = new THREE.Group();
  if (found) {
    const kinds = [
      () => at(sph(0.5, '#f58fb4'), 0, 0, 0), // a pressed flower
      () => at(cyl(0.5, 0.5, 0.3, '#bfe0dc', 14), 0, 0, 0), // a foil heart's tin
      () => at(box(0.9, 0.3, 0.9, '#e8e2d4'), 0, 0, 0), // a key cap
      () => at(rbox(0.8, 0.5, 1, '#f3a6b5', 0.14), 0, 0, 0), // a folded sock
      () => {
        const h = mesh(heartGeo(0.5, 0.14), umat('#ffe9f2', { emissive: '#ffc4dc', ei: 0.9 }), { cast: false });
        h.rotation.x = -Math.PI / 2;
        return h;
      },
    ];
    const o = kinds[i % 5]();
    o.position.y = 0.4;
    hold.add(o);
  } else {
    const f = tor(0.7, 0.09, '#d8cfbe', undefined, Math.PI * 2, 6, 18);
    f.position.y = 0.6;
    hold.add(f);
  }
  hold.position.y = 1.2;
  hold.visible = false;
  hold.name = 'hold';
  g.add(hold);
  return g;
}

export function showPedestal(ped, laid, t) {
  const hold = ped.getObjectByName('hold');
  if (!hold) return;
  hold.visible = laid;
  if (laid) {
    hold.position.y = 1.9 + Math.sin(t * 1.6) * 0.06; // over the head of whoever stands on the stone
    hold.rotation.y = t * 0.7;
  }
}

// the garden at full size: flower clumps, a bush or two, the dew
export function buildGarden(L) {
  const g = new THREE.Group();
  const rnd = (() => {
    let s = 9;
    return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  })();
  for (let i = 0; i < 26; i++) {
    const x = (rnd() - 0.5) * 70;
    const z = (rnd() - 0.5) * 60;
    if (Math.abs(x) < 7.5) continue; // the walk from the rim to the bench stays clear
    const bush = at(sph(0.8 + rnd() * 1.1, rnd() > 0.5 ? '#6fa35c' : '#5c9152'), x, 0.6, z);
    bush.scale.y = 0.8;
    g.add(bush);
    if (rnd() > 0.45) for (let k = 0; k < 3; k++) g.add(at(sph(0.17, ['#f58fb4', '#f2c14e', '#efe3cc'][k % 3]), x + (rnd() - 0.5) * 1.6, 1.3, z + (rnd() - 0.5) * 1.6));
  }
  colorBake(g);
  return g;
}

export function buildBench(L) {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    g.add(at(box(0.26, 1.5, 0.26, '#6f5236'), sx * 2.4, 0.75, -0.5));
    g.add(at(box(0.26, 0.8, 0.26, '#6f5236'), sx * 2.4, 0.4, 0.5));
    g.add(at(rbox(0.3, 0.3, 1.5, '#8a6239', 0.1), sx * 2.4, 1.55, 0));
  }
  for (let i = 0; i < 4; i++) g.add(at(box(5.2, 0.12, 0.34, '#a9793f'), 0, 1.5, -0.55 + i * 0.38));
  for (let i = 0; i < 4; i++) g.add(at(box(5.2, 0.34, 0.12, '#a9793f'), 0, 1.75 + i * 0.38, -0.66));
  colorBake(g);
  return g;
}

// the little silver house on a chain, opened
export function buildLocket(L) {
  const g = new THREE.Group();
  const silver = mat('#dfe5ea', { rough: 0.22, metal: 0.8 });
  g.add(at(box(0.34, 0.3, 0.1, silver), 0, 0, 0));
  const roof = at(cyl(0.01, 0.26, 0.22, silver, 4), 0, 0.24, 0);
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  g.add(at(box(0.1, 0.14, 0.12, '#f2c14e'), 0, -0.07, 0.03));
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.add(at(sph(0.035, silver), Math.sin(a) * 0.5, 0.42 + Math.cos(a) * 0.2, 0));
  }
  colorBake(g, [], { single: true });
  return g;
}

// the study's monitor, with the credits rolling on it
export function buildMonitor(L, { total = 0 } = {}) {
  const g = new THREE.Group();
  const stand = new THREE.Group();
  stand.add(at(box(2.6, 0.12, 1.4, '#8a6239'), 0, 1.5, 0));
  for (const sx of [-1, 1]) stand.add(at(box(0.16, 1.5, 0.16, '#6f5236'), sx * 1.1, 0.75, 0));
  stand.add(at(box(0.3, 0.5, 0.3, '#3b3360'), 0, 1.8, 0));
  stand.add(at(box(1, 0.08, 0.6, '#3b3360'), 0, 1.58, 0));
  stand.add(at(box(2.3, 1.5, 0.12, '#2e2742'), 0, 2.8, -0.05));
  colorBake(stand);
  g.add(stand);
  const lines = ['SIDE BY SIDE', '', 'Roji', 'Homama', '', 'Mishmish', 'as the cat', '', 'The Garden', 'The Kitchen', 'The Study', 'The Bedroom', 'The Long Way Home', '', `Keepsakes found: ${total} of 15`, '', 'A fountain', 'with no imagination', '', 'Thank you for', 'playing together', '', 'THE END', '', '', ''];
  const tex = canvasTexture(256, 1024, (x, w, h) => {
    x.fillStyle = '#1d2a3a';
    x.fillRect(0, 0, w, h);
    x.textAlign = 'center';
    for (const [i, l] of lines.entries()) {
      x.fillStyle = i === 0 || l === 'THE END' ? '#ffd98a' : '#dceaf5';
      x.font = `${i === 0 || l === 'THE END' ? 700 : 500} ${i === 0 ? 34 : 24}px ${FONT}`;
      x.fillText(l, w / 2, 40 + i * 38);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 0.42);
  L.own(tex);
  const smat = umat('#ffffff', { map: tex, emissive: '#ffffff', ei: 0.42, rough: 0.5 });
  L.own(smat);
  const screen = mesh(new THREE.PlaneGeometry(2.1, 1.3), smat, { cast: false, receive: false });
  screen.position.set(0, 2.8, 0.03);
  g.add(screen);
  return { g, screen, scroll: (k) => (tex.offset.y = 1 - k) };
}

// the mark the two left in each place, as a small diorama on the grass
export function buildMark(L, i) {
  const g = new THREE.Group();
  if (i === 0) {
    const ring = tor(0.8, 0.09, '#cfe6f2', undefined, Math.PI * 2, 6, 20);
    ring.rotation.x = Math.PI / 2;
    g.add(at(ring, 0, 0.06, 0));
    g.add(at(cyl(0.85, 0.85, 0.05, '#b9d8e8', 18), 0, 0.03, 0));
  } else if (i === 1) {
    g.add(at(rbox(2.2, 1.4, 1.6, '#a9793f', 0.1), 0, 0.7, 0));
    g.add(at(box(2, 0.5, 0.2, '#8a6239'), 0, 0.75, 0.9));
    g.add(at(sph(0.12, '#f2c14e'), 0, 0.75, 1));
  } else if (i === 2) {
    for (let k = 0; k < 4; k++) g.add(at(rbox(1.6 - k * 0.2, 0.26, 0.7, k % 2 ? '#f3e3cc' : '#eed9bd', 0.08), 0, 0.14 + k * 0.26, -k * 0.42));
  } else if (i === 3) {
    for (const sx of [-1, 1]) g.add(at(rbox(0.6, 0.34, 0.9, '#f3a6b5', 0.12), sx * 0.45, 0.2, 0));
  } else {
    const h = mesh(heartGeo(0.9, 0.12), umat('#ffe9f2', { emissive: '#ffc4dc', ei: 0.55 }), { cast: false });
    h.rotation.x = -Math.PI / 2;
    g.add(at(h, 0, 0.08, 0));
    g.add(at(cyl(1.5, 1.5, 0.1, '#b9b2a6', 16), 0, 0.03, 0));
  }
  colorBake(g);
  return g;
}

// a keepsake card on a post: the line if it was found, an empty frame if it was not
export function buildCard(L, place, line, found, scale = 1) {
  const g = new THREE.Group();
  g.add(at(cyl(0.07, 0.08, 2.4, '#8a6239', 8), 0, -1.2, 0));
  const frame = at(box(2.5, 1.5, 0.12, found ? '#f6efe0' : '#cdc3b2'), 0, 0, 0);
  g.add(frame);
  colorBake(g);
  const tex = L.textPlate(found ? `${place}: ${line}` : `${place}: still out there`, { bg: found ? '#fff6e4' : '#e8e1d2', fg: found ? '#4a3340' : '#8a8070' });
  const face = mesh(new THREE.PlaneGeometry(2.3, 1.3), umat('#ffffff', { map: tex, flat: true }), { cast: false, receive: false });
  face.position.z = 0.08;
  g.add(face);
  g.scale.setScalar(scale * 0.5);
  return g;
}
