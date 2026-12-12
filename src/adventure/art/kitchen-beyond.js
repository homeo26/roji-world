// The look of the far end of chapter 2: what lies past the sink on the long counter. The sink with its
// sponge and its water, the drying rack, the rice cooker, the dishwasher with a tray leaning off its roof,
// the bread bin and the fruit bowl, the hob, the oven with its door down and three buns on a tray, and
// a balloon flown over a cereal box, under a wall cupboard and over the blender, and the door to the study. Built the same way as kitchen-art.js: one baked set per stretch, and only what
// moves or changes is left as a mesh of its own and handed back to the level.

import * as THREE from 'three';
import { box, rbox, cyl, sph, tor, colorBake, mergeGeometries } from '../../places/home/kit.js';
import { umat, mesh } from '../../util.js';
import { C, END, makeSet, bake, wallTiles } from './kitchen-art.js';

export const ZE = -378; // where the counter ends, at the study door
// the balloon's flight from the oven to the last shelf: [z, +1 over it or -1 under it, the height it takes]
export const GATES = [[-326, 1, 2.9], [-333, -1, 0.8], [-341, 1, 3.1], [-349, -1, 0.8], [-357, 1, 3], [-366.2, -1, 0.6]];
export const PANLID = [62.6, -241.2];
export const SPONGE = [61.6, -213.5];
export const BUNS = [-301.5, -304, -306.5];
export const BUNX = [64.7, 66, 67.3]; // a diagonal row, so each one shows from behind

const put = (g, m, x, y, z, rx = 0, ry = 0, rz = 0) => {
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
};
const track = (L, thing) => {
  (L.textures = L.textures || []).push(thing); // the level disposes these when it ends
  return thing;
};
const own = (L, geo, material, cast = false) => mesh(track(L, geo), material, { cast });

export function buildBeyond(L) {
  const out = {};
  const len = END - 26 - ZE;
  const zc = (END - 26 + ZE) / 2;

  // ---------------------------------------------------------------- the counter, the walls, the far end
  const base = makeSet(L);
  put(base, box(15.8, 3.2, len, C.cab), 66.2, 1.6, zc).castShadow = false;
  put(base, box(15.9, 0.2, len, C.stone), 66.2, 3.1, zc).castShadow = false;
  put(base, box(0.5, 20, len, C.wall), 74.4, 10, zc).castShadow = false;
  put(base, box(0.5, 20, len, C.wall), 58.05, 10, zc).castShadow = false;
  put(base, box(15.8, 20, 0.6, C.wall), 66.2, 10, ZE - 0.5).castShadow = false;
  bake(base);
  wallTiles(L, len, 9, 74.1, 8, zc, -Math.PI / 2, '#cfe8e4', '#f4fbfa', 3);
  wallTiles(L, len, 9, 58.35, 8, zc, Math.PI / 2, '#f3dcc8', '#fbf1e6', 3, 0.45);

  // ---------------------------------------------------------------- 9. the sink and the drying rack
  const s = makeSet(L);
  // the rack: a tray, wire hoops, five plates on edge, a cup of spoons
  put(s, rbox(6, 0.25, 13, '#e9eef1', 0.1), 70.8, 3.33, -235.2);
  for (let i = 0; i < 5; i++) {
    put(s, cyl(2.3, 2.3, 0.22, i % 2 ? '#fff8ea' : '#ffffff', 22), 70.8, 5.75, -230.4 - i * 2.2, Math.PI / 2 - 0.1, 0, 0);
    put(s, tor(2.3, 0.07, i % 2 ? C.pink : '#8fc7e8', {}, Math.PI * 2, 6, 22), 70.8, 5.75, -230.28 - i * 2.2, -0.1, 0, 0).castShadow = false;
    put(s, tor(0.9, 0.07, '#9aa9b5', {}, Math.PI, 5, 10), 70.8, 3.45, -231.5 - i * 2.2, 0, Math.PI / 2, 0).castShadow = false;
  }
  for (const x of [68, 73.6]) put(s, cyl(0.09, 0.09, 13, '#9aa9b5', 6), x, 4.4, -235.2, Math.PI / 2, 0, 0).castShadow = false;
  put(s, cyl(1.1, 0.95, 2.4, C.mint, 14), 72.2, 4.6, -241.6);
  for (const k of [-1, 0, 1]) {
    put(s, cyl(0.1, 0.1, 3.4, '#cfd6db', 6), 72.2 + k * 0.4, 6.4, -241.6, 0.12 * k, 0, 0.1 * k);
    put(s, sph(0.42, '#cfd6db'), 72.2 + k * 0.45, 8.1, -241.6 + k * 0.2).scale.set(0.8, 1.2, 0.35);
  }
  // an upturned glass and a folded tea towel on the draining board
  put(s, cyl(0.95, 1.1, 2.6, '#eaf6fb', 16, { rough: 0.2 }), 59.9, 4.5, -233.5);
  put(s, rbox(3, 0.3, 4.4, '#f3a6b5', 0.12), 60.4, 3.35, -251 + 12.4);
  for (let i = 0; i < 3; i++) put(s, box(3.02, 0.31, 0.3, '#ffffff'), 60.4, 3.35, -240 + i * 1.2).castShadow = false;
  // the rice paddle that leans on the rice cooker, and the cooker's pot
  put(s, rbox(1.6, 0.22, 5.6, C.wood, 0.1), 67.4, 3.32, -246.4, 0, 0.5, 0); // the rice paddle, put down
  put(s, cyl(1.3, 1.3, 0.22, C.wood, 14), 66, 3.32, -248.9).scale.set(1, 1, 1.2);
  // the hot plate with a pan of milk on it, in front of the rice cooker; its dial is the thermostat
  put(s, rbox(4.4, 0.3, 4, '#3b3f4a', 0.1), 62.6, 3.35, -241);
  put(s, tor(1.1, 0.1, '#ff6a3d', {}, Math.PI * 2, 5, 18), 62.6, 3.52, -241.2, Math.PI / 2, 0, 0).castShadow = false;
  put(s, cyl(1.5, 1.4, 0.5, '#cfd6db', 18, { rough: 0.3 }), 62.6, 3.6, -241.2);
  put(s, rbox(2.6, 0.24, 0.5, '#3b3f4a', 0.1), 60, 3.75, -241.2);
  put(s, cyl(0.42, 0.42, 0.3, '#f4f7fa', 12), 64, 3.42, -239.1, Math.PI / 2, 0, 0);
  put(s, box(0.1, 0.34, 0.1, C.red), 64, 3.5, -238.92).castShadow = false;
  put(s, cyl(3.0, 2.8, 2.9, '#f7f3ea', 24), 62.6, 4.65, -246);
  put(s, cyl(3.04, 3.04, 0.45, C.red, 24), 62.6, 5.95, -246).castShadow = false;
  put(s, cyl(2.9, 2.9, 0.2, '#3b3f4a', 24), 62.6, 3.3, -246).castShadow = false;
  put(s, rbox(1.7, 1.1, 0.3, '#3b3f4a', 0.1), 62.6, 4.5, -243.05);
  put(s, sph(0.22, '#ffb347'), 62.2, 4.6, -242.9).castShadow = false;
  put(s, sph(0.22, '#8fcf6a'), 63, 4.6, -242.9).castShadow = false;
  bake(s);

  // the sponge: it floats
  const sponge = new THREE.Group();
  sponge.add(rbox(3.6, 0.6, 2.8, '#f2d04e', 0.18));
  put(sponge, rbox(3.62, 0.2, 2.82, '#6fbf73', 0.08), 0, 0.36, 0);
  colorBake(sponge, [], { single: true });
  L.add(sponge);
  // the plug, lying out of its drain until the two shove it home
  const plug = new THREE.Group();
  plug.add(cyl(1.35, 1.5, 0.5, '#7b8794', 20));
  put(plug, tor(0.5, 0.1, '#cfd6db', {}), 0, 0.5, 0);
  colorBake(plug, [], { single: true });
  plug.position.set(69.8, 0.86, END - 16);
  L.add(plug);
  out.plug = plug;
  // the water, which is also the ice when it is frozen
  const waterMat = track(L, umat('#a9d8ee', { transparent: true, opacity: 0.62, rough: 0.15 }));
  const iceMat = track(L, umat(C.ice, { rough: 0.25, emissive: '#bfe9ff', ei: 0.3 }));
  const water = own(L, new THREE.PlaneGeometry(15.6, 23.5).rotateX(-Math.PI / 2), waterMat);
  water.position.set(66.3, 0.6, END - 11.75);
  water.visible = false;
  L.add(water);
  const stream = own(L, new THREE.CylinderGeometry(0.34, 0.42, 1, 10).translate(0, -0.5, 0), track(L, umat('#dff4fb', { transparent: true, opacity: 0.8 })));
  stream.position.set(66, 9.1, END - 20.1);
  stream.visible = false;
  L.add(stream);
  // the pan's lid, which the steam lifts, and the steam under it
  const panLid = new THREE.Group();
  panLid.add(cyl(1.55, 1.55, 0.14, '#e9eef1', 18));
  put(panLid, tor(1.5, 0.07, '#9aa9b5', {}, Math.PI * 2, 5, 18), 0, 0.02, 0, Math.PI / 2, 0, 0);
  put(panLid, sph(0.16, '#3b3f4a'), 1.2, 0.12, 0);
  colorBake(panLid, [], { single: true });
  panLid.position.set(PANLID[0], 3.88, PANLID[1]);
  L.add(panLid);
  const puff = own(L, new THREE.CylinderGeometry(1.2, 0.7, 1, 12, 1, true).translate(0, 0.5, 0), track(L, umat('#ffffff', { transparent: true, opacity: 0.5, side: THREE.DoubleSide })));
  puff.position.set(PANLID[0], 3.8, PANLID[1]);
  puff.visible = false;
  L.add(puff);
  Object.assign(out, { panLid, puff });
  // the cooker's lid, hung on its hinge at the back
  const lid = new THREE.Group();
  put(lid, cyl(3.0, 3.0, 0.6, '#fbf8f0', 24), 0, 0.3, 3);
  put(lid, rbox(1.6, 0.3, 0.8, '#3b3f4a', 0.1), 0, 0.62, 5.2);
  put(lid, cyl(0.3, 0.36, 0.3, '#9aa9b5', 10), 0.9, 0.7, 1.4);
  colorBake(lid, [], { single: true });
  lid.position.set(62.6, 6.2, -249);
  L.add(lid);
  Object.assign(out, { sponge, water, waterMat, iceMat, stream, lid });

  // ---------------------------------------------------------------- 10. the dishwasher, the tray, the hob
  const d = makeSet(L);
  put(d, rbox(15.6, 6, 14, '#eef1f3', 0.35), 66.3, 6.2, -259);
  put(d, rbox(13.4, 4.1, 0.3, '#dfe5e9', 0.1), 66.3, 5.5, -251.9).castShadow = false;
  put(d, rbox(9, 0.36, 0.5, '#9aa9b5', 0.1), 66.3, 7.9, -251.7);
  put(d, box(15, 0.8, 0.2, '#3b3f4a'), 66.3, 8.65, -251.95).castShadow = false;
  for (let i = 0; i < 3; i++) put(d, sph(0.16, ['#8fcf6a', '#ffb347', '#8fc7e8'][i]), 71 + i * 0.7, 8.65, -251.8).castShadow = false;
  put(d, box(2.6, 0.12, 1.8, '#6c7780'), 70.5, 9.22, -256.6).castShadow = false; // the steam vent
  for (let i = 0; i < 4; i++) put(d, box(2.4, 0.14, 0.14, '#3b3f4a'), 70.5, 9.26, -257.2 + i * 0.4).castShadow = false;
  // two cookbooks the tray's high end rests on
  put(d, rbox(6, 0.9, 4, C.red, 0.1), 70.5, 9.65, -264);
  put(d, box(5.8, 0.6, 0.1, '#fff8ea'), 70.5, 9.65, -261.98).castShadow = false;
  put(d, rbox(5.6, 0.9, 3.8, '#5aa7d8', 0.1), 70.5, 10.55, -264.05);
  put(d, box(5.4, 0.6, 0.1, '#fff8ea'), 70.5, 10.55, -262.13).castShadow = false;
  // the bread bin with a roll top, a loaf, the fruit bowl
  put(d, rbox(7.8, 2.4, 8, '#d9b98a', 0.2), 70.1, 4.4, -272);
  put(d, cyl(4, 4, 7.8, '#e7cfa5', 18), 70.1, 5.2, -272, 0, 0, Math.PI / 2).scale.set(0.36, 1, 1);
  put(d, sph(0.3, '#8a6239'), 66.15, 5.4, -269.4);
  put(d, cyl(3.2, 2, 1.9, '#8fb8d6', 20), 62.3, 4.15, -271.6);
  put(d, sph(1.3, '#f2a03d'), 61.4, 5.4, -272.2);
  put(d, sph(1.25, C.red), 63.3, 5.4, -272.3);
  put(d, sph(1.1, '#8fcf6a'), 62.5, 5.3, -270.4);
  put(d, sph(1.0, C.yellow), 62.2, 6.4, -271.7).scale.set(1, 0.85, 1.25);
  put(d, tor(1.9, 0.45, '#f6d24a', {}, 2.3, 7, 12), 61.2, 5.6, -270.3, 0.5, 0.4, 0.2);
  // the hob: black glass and four hot rings, a pan on one of them
  put(d, box(15.6, 0.16, 14, '#2b2e36', { rough: 0.25 }), 66.3, 3.26, -285).castShadow = false;
  // the frying pan in the middle of it, and the fried egg they land on
  put(d, cyl(3.1, 2.8, 0.5, '#4a4f58', 22), 66.3, 3.5, -282);
  put(d, tor(3.1, 0.16, '#3b3f4a', {}, Math.PI * 2, 6, 24), 66.3, 3.8, -282, Math.PI / 2, 0, 0).castShadow = false;
  put(d, rbox(5, 0.4, 0.7, '#3b3f4a', 0.15), 71.4, 3.9, -282);
  put(d, cyl(1.95, 2.3, 0.3, '#fffdf6', 18), 66.3, 3.95, -281.4).scale.set(1.12, 1, 1);
  put(d, sph(0.95, C.yellow), 66.3, 4.05, -281.4).scale.set(1, 0.42, 1);
  put(d, cyl(1.15, 1.15, 0.06, '#a9d8ee', 16, { rough: 0.15 }), 66.3, 3.79, -284.1).castShadow = false; // a splash of water by its lip
  for (let i = 0; i < 4; i++) put(d, cyl(0.45, 0.45, 0.3, '#cfd6db', 12), 60.4 + i * 1.3, 3.5, -292.6).castShadow = false; // its knobs
  bake(d);

  // the four rings: hot until the hob is switched off
  const rg = [];
  for (const [x, z, r] of [[61.2, -280.6, 1.7], [71.4, -280.6, 1.4], [61.2, -289.4, 1.4], [71.4, -289.4, 1.7]]) {
    rg.push(new THREE.TorusGeometry(r, 0.13, 5, 22).rotateX(Math.PI / 2).translate(x, 3.37, z));
    rg.push(new THREE.TorusGeometry(r * 0.55, 0.11, 5, 16).rotateX(Math.PI / 2).translate(x, 3.37, z));
  }
  const ringHot = track(L, umat('#ff6a3d', { emissive: '#ff4a1a', ei: 0.9 }));
  const ringOff = track(L, umat('#5a4a48', { rough: 0.4 }));
  const rings = own(L, mergeGeometries(rg, false), ringHot);
  L.add(rings);
  Object.assign(out, { rings, ringHot, ringOff });
  // the tray: steel until it is frosted
  const steel = track(L, umat('#aeb7bf', { rough: 0.35, metal: 0.4 }));
  const trayIce = track(L, umat('#eaf8ff', { rough: 0.15, emissive: '#bfe9ff', ei: 0.35 }));
  const tg = [new THREE.BoxGeometry(4, 0.16, 12.95)];
  for (const k of [-1, 1]) tg.push(new THREE.BoxGeometry(0.16, 0.4, 12.95).translate(k * 2, 0.2, 0));
  const tray = own(L, mergeGeometries(tg, false), steel, true);
  tray.position.set(70.5, 9.0, -271.35);
  tray.rotation.x = -0.314;
  L.add(tray);
  // the snowdrift on the dishwasher roof, and the steam it is made from
  const sg = [new THREE.BoxGeometry(3.4, 0.5, 4.5).rotateX(0.42).translate(0, 0.85, -0.1)];
  for (const [x, y, z, r] of [[-1.2, 0.3, 1.7, 0.7], [1.1, 0.35, 1.5, 0.8], [0, 0.5, 0.6, 1], [-1, 1, -0.8, 0.9], [1, 1.1, -1, 0.9], [0, 1.3, -1.7, 0.8]]) sg.push(new THREE.SphereGeometry(r, 8, 6).translate(x, y, z).toNonIndexed());
  sg[0] = sg[0].toNonIndexed();
  const snow = own(L, mergeGeometries(sg, false), track(L, umat('#ffffff', { rough: 0.9, emissive: '#dff4fb', ei: 0.25 })), true);
  snow.position.set(70.5, 9.2, -260);
  snow.visible = false;
  L.add(snow);
  const pg = [];
  for (const [x, y, z, r] of [[0, 0.5, 0, 0.5], [0.4, 1.3, 0.2, 0.65], [-0.3, 2.2, -0.1, 0.8], [0.2, 3.2, 0.1, 0.95]]) pg.push(new THREE.SphereGeometry(r, 8, 6).translate(x, y, z));
  const steam = own(L, mergeGeometries(pg, false), track(L, umat('#ffffff', { transparent: true, opacity: 0.55 })));
  steam.position.set(70.5, 9.2, -256.6);
  steam.visible = false;
  L.add(steam);
  Object.assign(out, { tray, steel, trayIce, snow, steam });

  // ---------------------------------------------------------------- 11. the oven, its door, the buns
  const o = makeSet(L);
  put(o, rbox(15.6, 4.2, 12, '#e9e4dc', 0.35), 66.3, 5.3, -314);
  put(o, box(11.4, 2.9, 0.2, '#3a2f2a'), 65, 5.45, -307.95).castShadow = false; // the oven's mouth
  put(o, box(11.6, 0.2, 5.6, '#6b5a52', { rough: 0.3 }), 65, 3.3, -305.1).castShadow = false; // its door, let down
  put(o, rbox(8, 0.3, 0.3, '#9aa9b5', 0.1), 65, 3.5, -302.5);
  for (let i = 0; i < 3; i++) {
    put(o, cyl(0.5, 0.5, 0.3, '#3b3f4a', 12), 72.6, 6.5 - i * 1.2, -307.9, Math.PI / 2, 0, 0);
    put(o, box(0.1, 0.4, 0.34, '#ffffff'), 72.6, 6.6 - i * 1.2, -307.8).castShadow = false;
  }
  put(o, rbox(5.8, 0.18, 8.4, '#8e9aa3', 0.06), 66, 3.42, -304); // the baking tray, and its paper
  put(o, box(5.3, 0.06, 7.9, '#f3e3cc'), 66, 3.53, -304).castShadow = false;
  // on the oven: a bag of flour, a bag of sugar, the kitchen timer
  put(o, rbox(5.4, 5.2, 3, '#f4efe6', 0.5), 61.3, 10, -315);
  put(o, box(3.6, 1.6, 0.1, '#8fc7e8'), 61.3, 10.2, -313.45).castShadow = false;
  put(o, rbox(5.6, 5.2, 3, C.pink, 0.5), 71.1, 10, -315);
  put(o, box(3.6, 1.6, 0.1, '#ffffff'), 71.1, 10.2, -313.45).castShadow = false;
  put(o, sph(1, C.red), 59.9, 8.2, -311.6).scale.set(1, 0.85, 1);
  put(o, cyl(0.7, 0.7, 0.1, '#ffffff', 16), 60.3, 8.3, -310.75, Math.PI / 2 - 0.2, 0.45, 0).castShadow = false;
  put(o, box(0.08, 0.5, 0.06, '#3b3f4a'), 60.33, 8.45, -310.68, -0.2, 0.45, 0.5).castShadow = false;
  // the door to the study, ajar, with the desk lamp's outline in it
  put(o, box(6.6, 8.6, 0.2, '#8a6239'), 66, 11.7, ZE - 0.1).castShadow = false;
  put(o, cyl(0.2, 0.2, 2.4, '#4a3340', 6), 67.2, 9.8, ZE + 0.3).castShadow = false;
  put(o, cyl(0.4, 1.1, 1, '#4a3340', 10), 67.2, 11.4, ZE + 0.3).castShadow = false;
  put(o, box(4.4, 0.3, 0.3, '#4a3340'), 66, 8.6, ZE + 0.3).castShadow = false;
  bake(o);
  const glow = own(L, new THREE.PlaneGeometry(5.8, 7.8), track(L, umat('#ffe9b8', { emissive: '#ffcf7a', ei: 0.9 })));
  glow.position.set(66, 11.7, ZE + 0.06);
  L.add(glow);
  // the oven's light, which is on while it runs
  const lamp = own(L, new THREE.PlaneGeometry(10.6, 2.3), track(L, umat('#7a4a2a', { emissive: '#ff9a3d', ei: 0 })));
  lamp.position.set(65, 5.45, -307.82);
  L.add(lamp);
  // three buns: a column of dough that grows, and a cap with a swirl of cinnamon
  const dough = track(L, umat(C.bun, { rough: 0.8 }));
  const set = track(L, umat('#f6fbff', { rough: 0.3, emissive: '#bfe9ff', ei: 0.3 }));
  const colGeo = track(L, new THREE.CylinderGeometry(1.02, 1.12, 1, 16).translate(0, 0.5, 0));
  const cg = [new THREE.SphereGeometry(1.1, 14, 8).scale(1, 0.42, 1).toNonIndexed(), new THREE.TorusGeometry(0.55, 0.1, 5, 14).rotateX(Math.PI / 2).translate(0, 0.42, 0).toNonIndexed(), new THREE.TorusGeometry(0.2, 0.09, 5, 10).rotateX(Math.PI / 2).translate(0, 0.47, 0).toNonIndexed()];
  const capGeo = track(L, mergeGeometries(cg, false));
  const buns = BUNS.map((z, i) => {
    const col = mesh(colGeo, dough, { cast: true });
    const cap = mesh(capGeo, dough, { cast: true });
    col.position.set(BUNX[i], 3.5, z);
    cap.position.set(BUNX[i], 3.8, z);
    L.add(col);
    L.add(cap);
    return { col, cap };
  });
  // the pane of caramel between the two bags
  const amber = track(L, umat('#e59a3a', { transparent: true, opacity: 0.72, rough: 0.15 }));
  const brittle = track(L, umat('#fbfdff', { transparent: true, opacity: 0.9, rough: 0.4, emissive: '#bfe9ff', ei: 0.35 }));
  const pane = own(L, new THREE.BoxGeometry(4.3, 3.6, 0.24), amber);
  pane.position.set(66.2, 9.2, -315);
  L.add(pane);
  Object.assign(out, { glow, lamp, buns, dough, set, pane, amber, brittle });

  // ---------------------------------------------------------------- 12. the balloon's way to the last shelf
  const e = makeSet(L);
  put(e, rbox(6, 6.2, 2.4, C.yellow, 0.15), 66, 6.3, -326); // a cereal box to fly over
  put(e, box(4.6, 2.6, 0.1, '#ffffff'), 66, 7.3, -324.75).castShadow = false;
  put(e, sph(0.8, C.red), 66, 7.4, -324.7).scale.set(1, 1, 0.2);
  put(e, box(4.6, 0.7, 0.1, '#5aa7d8'), 66, 5, -324.75).castShadow = false;
  // a rail between two wall cupboards to fly under: nothing hangs over the middle, where the camera goes
  for (const x of [60.4, 72.2]) {
    put(e, box(3.8, 5, 4, C.cabDoor), x, 16.9, -333).castShadow = false;
    put(e, box(3.2, 4.2, 0.12, C.cab), x, 16.9, -330.95).castShadow = false;
    put(e, sph(0.2, '#9aa9b5'), x + (x < 66 ? 1.2 : -1.2), 15.6, -330.8).castShadow = false;
  }
  put(e, cyl(0.07, 0.07, 8, '#9aa9b5', 6), 66.3, 14.6, -333, 0, 0, Math.PI / 2).castShadow = false;
  for (const x of [63.2, 64.3, 68.3, 69.4]) put(e, cyl(0.05, 0.05, 0.5, '#9aa9b5', 5), x, 14.35, -333).castShadow = false;
  put(e, cyl(1.9, 2.1, 2.2, '#3b3f4a', 16), 66, 4.3, -341); // the blender to fly over
  put(e, cyl(1.75, 1.45, 4, '#eaf6fb', 16, { rough: 0.2 }), 66, 7.4, -341);
  put(e, cyl(1.5, 1.75, 0.5, '#3b3f4a', 16), 66, 9.65, -341);
  put(e, sph(0.3, C.red), 66, 4.4, -338.9).castShadow = false;
  // on the counter under the flight: a mixing bowl, a rolling pin, a jar of flour scoops
  put(e, cyl(3, 1.8, 2, C.mint, 20), 61.4, 4.2, -322.6);
  put(e, cyl(0.6, 0.6, 7, C.wood, 12), 70.6, 3.85, -329.6, 0, 0, Math.PI / 2);
  put(e, cyl(1.5, 1.5, 3, '#f4efe6', 16), 71.2, 4.7, -336.4);
  put(e, cyl(1.56, 1.56, 0.5, C.red, 16), 71.2, 6.3, -336.4).castShadow = false;
  put(e, rbox(4, 0.3, 6, C.wood, 0.1), 61.2, 3.35, -344.6);
  put(e, sph(1.2, C.bun), 61.2, 4.2, -344.6).scale.set(1.2, 0.7, 1.9);
  // a string of chillies between two pans on the walls to fly under, a stack of cake tins to fly over
  for (const [x, r, c] of [[59.6, 1.7, '#4a4f58'], [73, 1.6, '#b8702f']]) put(e, cyl(r, r, 0.3, c, 18), x, 16.6, -349, Math.PI / 2, 0, 0);
  put(e, cyl(0.04, 0.04, 11.8, '#f4efe6', 5), 66.3, 14.7, -349, 0, 0, Math.PI / 2).castShadow = false;
  for (let i = 0; i < 9; i++) put(e, cyl(0.12, 0.03, 0.5, i % 2 ? C.red : '#8fcf6a', 6), 61.5 + i * 1.2, 14.4, -349, 0, 0, 0.2).castShadow = false;
  put(e, cyl(2.5, 2.5, 2, C.mint, 20), 66, 4.2, -357);
  put(e, cyl(2.1, 2.1, 2, C.pink, 20), 66, 6.2, -357);
  put(e, cyl(1.7, 1.7, 2, C.yellow, 20), 66, 8.2, -357);
  // the last shelf: a chest of spice drawers under the study door
  put(e, rbox(15.6, 4.2, 12, C.cab, 0.2), 66.3, 5.3, -372);
  for (let i = 0; i < 4; i++) {
    put(e, box(3.3, 1.5, 0.1, C.cabDoor), 60.6 + i * 3.8, 6.3, -365.95).castShadow = false;
    put(e, box(3.3, 1.5, 0.1, C.cabDoor), 60.6 + i * 3.8, 4.5, -365.95).castShadow = false;
    put(e, sph(0.18, '#8a6239'), 60.6 + i * 3.8, 6.3, -365.85).castShadow = false;
    put(e, sph(0.18, '#8a6239'), 60.6 + i * 3.8, 4.5, -365.85).castShadow = false;
  }
  bake(e);
  // the paper case and its strings, and the balloon that carries it
  const basket = new THREE.Group();
  put(basket, cyl(1.75, 1.3, 0.8, C.pink, 14, { side: THREE.DoubleSide }), 0, 0.4, 0);
  put(basket, cyl(1.3, 1.3, 0.2, '#fff3dc', 14), 0, 0.1, 0);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    put(basket, cyl(0.03, 0.03, 2.5, '#ffffff', 5), Math.sin(a) * 1.15, 1.9, Math.cos(a) * 1.15, Math.cos(a) * 0.42, 0, -Math.sin(a) * 0.42).castShadow = false;
  }
  colorBake(basket, [], { single: true });
  basket.position.set(66, 7.4, -318.3);
  L.add(basket);
  const balloon = own(L, mergeGeometries([new THREE.SphereGeometry(1.4, 16, 12).scale(1, 1.15, 1).toNonIndexed(), new THREE.ConeGeometry(0.24, 0.36, 8).translate(0, -1.7, 0).toNonIndexed()], false), track(L, umat(C.red, { rough: 0.3, emissive: '#7a1f1a', ei: 0.25 })), true);
  balloon.position.set(66, 12.6, -318.3);
  L.add(balloon);
  Object.assign(out, { basket, balloon });
  return out;
}
