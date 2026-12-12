// The far end of the sunroom in chapter 5: the potting bench, the cupboard the watering can stands on, the
// doormat step and the glass door with the cat flap in it. Plain boxes baked into a few meshes; the glass is
// one see-through mesh, so the camera can stay indoors and watch the two step out onto the doorstep.

import * as THREE from 'three';
import { box, rbox, cyl, colorBake } from '../../places/home/kit.js';
import { C } from './homeward-art.js';

const at = (o, x, y, z) => (o.position.set(x, y, z), o);

// the bench along the right wall (its top is where the cork arrives) and the cupboard on it
export function buildBench({ x0 = 3.4, x1 = 17, z0 = -176.4, z1 = -199, top = 7.4, cup = { x0: 4, x1: 10, z0: -179.5, z1: -186, top: 12.6 } } = {}) {
  const g = new THREE.Group();
  const w = x1 - x0;
  const d = z0 - z1;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  // the bench in two lengths with the potting sink between them: an enamel basin full of water
  const SINK = { z0: -188, z1: -195.4 };
  // (the far length stops at x = 10: the last gap to the doormat is open floor, five metres across)
  for (const [a, b2, xa] of [[z0, SINK.z0, x0], [SINK.z1, z1, 10]]) {
    const w2 = x1 - xa;
    g.add(at(box(w2 - 0.6, top - 0.5, a - b2 - 0.1, C.darkWood), (xa + x1) / 2, (top - 0.5) / 2, (a + b2) / 2));
    g.add(at(rbox(w2 + 0.3, 0.5, a - b2 + 0.1, '#b98a5c', 0.12), (xa + x1) / 2, top - 0.25, (a + b2) / 2));
  }
  g.add(at(box(w - 0.4, top - 1.6, SINK.z0 - SINK.z1, '#f2efe6'), cx, (top - 1.6) / 2, (SINK.z0 + SINK.z1) / 2));
  g.add(at(box(w - 0.9, 0.5, SINK.z0 - SINK.z1 - 0.3, '#9fcfe0'), cx, top - 0.75, (SINK.z0 + SINK.z1) / 2)); // the water
  for (const sx of [x0 + 0.2, x1 - 0.2]) g.add(at(box(0.5, 0.7, SINK.z0 - SINK.z1, '#f2efe6'), sx, top - 0.35, (SINK.z0 + SINK.z1) / 2));
  // the brass tap on the far bank
  g.add(at(cyl(0.3, 0.36, 2.4, C.brass, 10), 11.6, top + 1.2, SINK.z1 - 0.5));
  g.add(at(box(0.5, 0.5, 1.6, C.brass), 11.6, top + 2.3, SINK.z1 + 0.1));
  g.add(at(box(1.2, 0.3, 0.3, C.brass), 11.6, top + 2.7, SINK.z1 - 0.5));
  // drawer fronts on the face the two walk up to, each with a brass knob
  for (let i = 0; i < 3; i++) {
    const x = x0 + (w / 3) * (i + 0.5);
    g.add(at(rbox(w / 3 - 0.7, 2.4, 0.3, C.wood, 0.1), x, top - 2.2, z0 + 0.12));
    g.add(at(box(0.5, 0.5, 0.4, C.brass), x, top - 2.2, z0 + 0.4));
    g.add(at(rbox(w / 3 - 0.7, 3, 0.3, C.wood, 0.1), x, 2.2, z0 + 0.12));
  }
  // the cupboard: two doors and a top board
  const cw = cup.x1 - cup.x0;
  const cd = cup.z0 - cup.z1;
  const ccx = (cup.x0 + cup.x1) / 2;
  const ccz = (cup.z0 + cup.z1) / 2;
  g.add(at(box(cw - 0.3, cup.top - top - 0.4, cd - 0.3, '#8fae9c'), ccx, top + (cup.top - top - 0.4) / 2, ccz));
  g.add(at(rbox(cw + 0.4, 0.4, cd + 0.4, '#dfe9df', 0.1), ccx, cup.top - 0.2, ccz));
  for (const s of [-1, 1]) {
    g.add(at(rbox(cw / 2 - 0.5, cup.top - top - 1.4, 0.25, '#a9c4b4', 0.1), ccx + (s * cw) / 4, top + (cup.top - top) / 2 - 0.2, cup.z0 + 0.1));
    g.add(at(box(0.3, 0.9, 0.3, C.brass), ccx + s * 0.5, top + (cup.top - top) / 2, cup.z0 + 0.3));
  }
  // a seed tray and two small pots on the bench top, out of the way along the wall
  g.add(at(rbox(2.6, 0.7, 2.6, '#5d4a3a', 0.15), x1 - 1.6, top + 0.35, z1 + 1.8));
  for (let i = 0; i < 6; i++) g.add(at(box(0.3, 0.9, 0.3, C.leaf), x1 - 2.2 + (i % 2) * 1.2, top + 1.1, z1 + 1 + Math.floor(i / 2) * 0.8));
  colorBake(g);
  return g;
}

// the glass door at the end of the sunroom, with the cat flap. Returns the group, the hinged flap and the
// glass material (the level owns it).
export function buildGlassDoor({ z = -200, sill = 7.4, hole = 4.2, out = -205 } = {}) {
  const g = new THREE.Group();
  const solid = new THREE.Group();
  // the threshold either side of the flap's tunnel, and the doormat step in front of it
  const depth = z + 1 - out;
  for (const s of [-1, 1]) solid.add(at(box(18 - hole, sill, depth, '#53462f'), s * (hole + (18 - hole) / 2), sill / 2, (z + 1 + out) / 2));
  solid.add(at(box(hole * 2, sill - 1.2, 0.5, '#3d3324'), 0, (sill - 1.2) / 2, z + 0.9)); // the dark under the tunnel, seen from indoors
  solid.add(at(rbox(9.2, sill, 4.5, '#6b5a44', 0.2), 0, sill / 2, z + 1.25));
  solid.add(at(rbox(7.6, 0.16, 3, '#b0563f', 0.06), -0.4, sill + 0.08, z + 1.6)); // the doormat
  // the doorstep outside
  solid.add(at(rbox(13, sill, 2.4, C.stone, 0.2), 0, sill / 2, out - 1.2));
  // the door frame and the flap's own frame
  for (const s of [-1, 1]) {
    solid.add(at(box(0.9, 7.4, 1.2, '#c9a05a'), s * (hole - 0.1), sill + 3.7, z));
    solid.add(at(box(1.2, 15, 1.2, '#e9e2d2'), s * 12.4, sill + 7.5, z));
  }
  solid.add(at(box(hole * 2 + 1, 0.9, 1.2, '#c9a05a'), 0, sill + 7.4, z));
  solid.add(at(box(36, 1, 1.2, '#e9e2d2'), 0, sill + 15, z));
  solid.add(at(box(1.6, 2.2, 0.4, C.brass), 3.1, sill + 1.5, z + 0.9)); // the lock plate
  colorBake(solid);
  g.add(solid);
  // the glass: see-through, so the garden at dawn shows before they are out in it
  const glassMat = new THREE.MeshStandardMaterial({ color: '#cfeaf2', transparent: true, opacity: 0.16, roughness: 0.15, depthWrite: false, side: THREE.DoubleSide });
  const panes = new THREE.Group();
  for (const s of [-1, 1]) panes.add(at(new THREE.Mesh(new THREE.BoxGeometry(18 - hole, 15, 0.2), glassMat), s * (hole + (18 - hole) / 2), sill + 7.5, z));
  panes.add(at(new THREE.Mesh(new THREE.BoxGeometry(hole * 2, 7.2, 0.2), glassMat), 0, sill + 11.4, z));
  for (const m of panes.children) m.castShadow = false;
  g.add(panes);
  const flap = new THREE.Group();
  flap.add(at(box(7.4, 6.6, 0.4, '#e4dccb'), 0, -3.3, 0));
  flap.add(at(box(7.6, 0.5, 0.6, '#c9a05a'), 0, -6.5, 0));
  colorBake(flap, [], { single: true });
  flap.position.set(0, sill + 7, z - 0.4);
  g.add(flap);
  return { g, flap, glassMat };
}

// the wind chimes over the bench: the bar they hang from, and one brass tube with its string (its top is
// 3 m above the group's origin, which is the middle of the tube)
export function buildChimeBar({ x0 = 9.6, x1 = 17, y = 12.4 } = {}) {
  const g = new THREE.Group();
  g.add(at(box(x1 - x0, 0.3, 0.3, C.darkWood), (x0 + x1) / 2, y, 0));
  g.add(at(cyl(0.7, 0.7, 0.12, '#e9e2d2', 14), 13.5, y - 0.4, 0));
  colorBake(g);
  return g;
}

export function makeChime() {
  const g = new THREE.Group();
  g.add(at(cyl(0.42, 0.42, 3.2, C.brass, 12), 0, 0, 0));
  g.add(at(cyl(0.03, 0.03, 1.5, '#e9e2d2', 5), 0, 2.35, 0));
  colorBake(g, [], { single: true });
  return g;
}

// The solar daisy: a windowsill toy that wags while light is on its little panel. `head` nods, `leaf` is
// the one big leaf that lifts (a mesh of its own, its top at its origin), `panelMat` lights up.
export function makeDaisy() {
  const g = new THREE.Group();
  const pot = new THREE.Group();
  pot.add(at(cyl(1.25, 0.95, 1.6, '#f3e6c8', 14), 0, 0.8, 0));
  pot.add(at(cyl(1.3, 1.3, 0.2, '#e58aa6', 14), 0, 1.6, 0));
  pot.add(at(cyl(0.14, 0.14, 3.4, C.leaf, 6), 0, 3.3, 0));
  colorBake(pot);
  g.add(pot);
  const panelMat = new THREE.MeshStandardMaterial({ color: '#27304f', emissive: '#ffe9a8', emissiveIntensity: 0, roughness: 0.3, metalness: 0.2 });
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.8), panelMat);
  panel.position.set(0, 1.2, 1.2);
  panel.rotation.x = 0.7;
  panel.castShadow = false;
  g.add(panel);
  const head = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const petal = at(cyl(0.5, 0.5, 0.12, i % 2 ? '#ffffff' : '#fff3c4', 8), Math.sin(a) * 0.95, Math.cos(a) * 0.95, 0);
    petal.rotation.x = Math.PI / 2;
    head.add(petal);
  }
  const eye = cyl(0.62, 0.62, 0.2, '#f0b94a', 12);
  eye.rotation.x = Math.PI / 2;
  head.add(eye);
  colorBake(head, [], { single: true });
  head.position.set(0, 5.2, 0.2);
  g.add(head);
  const leaf = new THREE.Group();
  leaf.add(at(cyl(1.5, 1.4, 0.22, C.leaf, 16), 0, -0.11, 0));
  leaf.add(at(cyl(0.34, 0.34, 0.08, C.brass, 10), 0.7, 0.03, 0.6)); // the brass eyelet the toy's wire goes through
  colorBake(leaf, [], { single: true });
  return { g, head, leaf, panelMat };
}

// the cork on the window seat, with the corkscrew still in it
export function makeCorkscrew() {
  const g = new THREE.Group();
  g.add(at(cyl(1.1, 1.3, 1.1, C.cork, 14), 0, 0, 0));
  g.add(at(cyl(0.08, 0.08, 0.9, C.steel, 6), 0, 0.9, 0));
  const bar = cyl(0.14, 0.14, 1.3, C.brass, 8);
  bar.rotation.z = Math.PI / 2;
  g.add(at(bar, 0, 1.4, 0));
  colorBake(g, [], { single: true });
  return g;
}

// the tin soap dish that floats in the potting sink (its rim is at y = 0 of the group)
export function makeSoapDish() {
  const g = new THREE.Group();
  g.add(at(cyl(1.35, 1.1, 0.5, C.steel, 16), 0, -0.25, 0));
  g.add(at(cyl(1.2, 1.2, 0.06, '#dfe5ea', 16), 0, 0.0, 0));
  g.add(at(rbox(1.0, 0.3, 0.6, '#f3c4d4', 0.12), 0.3, 0.15, -0.4)); // a sliver of soap
  colorBake(g, [], { single: true });
  return g;
}

// the boot scraper beside the doormat: a brass blade between two posts
export function makeScraper() {
  const g = new THREE.Group();
  for (const sx of [-0.7, 0.7]) g.add(at(cyl(0.12, 0.14, 1.2, C.brass, 8), sx, 0.6, 0));
  g.add(at(box(1.5, 0.5, 0.1, C.brass), 0, 0.9, 0));
  colorBake(g, [], { single: true });
  return g;
}
