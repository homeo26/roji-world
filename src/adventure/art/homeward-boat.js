// The last crossing of chapter 5: a tin tugboat with a little solar motor, the tin can that floats in its
// lane, and the plinth in the middle of the fountain where the wish coin lies.

import * as THREE from 'three';
import { box, rbox, cyl, colorBake } from '../../places/home/kit.js';
import { C } from './homeward-art.js';

const at = (o, x, y, z) => (o.position.set(x, y, z), o);

// Its deck is at y = 0 of the group and it points along -z. `panel` is the solar panel, a mesh of its own
// so the level can light it up while the beam is on it.
export function makeBoat() {
  const g = new THREE.Group();
  const hull = new THREE.Group();
  hull.add(at(cyl(2.05, 1.6, 0.9, '#d5503f', 20), 0, -0.45, 0));
  hull.add(at(cyl(2.1, 2.1, 0.14, '#f3e6c8', 20), 0, 0.02, 0));
  hull.add(at(cyl(2.12, 2.12, 0.2, '#2f6f8f', 20), 0, -0.2, 0));
  hull.add(at(rbox(1.1, 0.9, 0.9, '#f3e6c8', 0.12), 0, 0.5, -1.2)); // the wheelhouse, small enough to stand beside
  hull.add(at(box(1.14, 0.26, 0.94, '#2f6f8f'), 0, 0.62, -1.2));
  hull.add(at(cyl(0.22, 0.26, 0.8, '#f0b94a', 10), 0, 1.3, -1.2)); // the funnel
  hull.add(at(cyl(0.26, 0.26, 0.12, '#d5503f', 10), 0, 1.66, -1.2));
  hull.add(at(cyl(0.07, 0.07, 0.5, C.steel, 6), 0, 0.3, 1.75)); // the motor's stalk at the stern
  colorBake(hull);
  g.add(hull);
  const panelMat = new THREE.MeshStandardMaterial({ color: '#27304f', emissive: '#ffe9a8', emissiveIntensity: 0, roughness: 0.3, metalness: 0.2 });
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.9), panelMat);
  panel.position.set(0, 0.62, 1.7);
  panel.rotation.x = 0.5;
  panel.castShadow = false;
  g.add(panel);
  const prop = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const b = box(0.12, 0.55, 0.04, C.brass);
    b.position.y = 0.26;
    const h = new THREE.Group();
    h.add(b);
    h.rotation.z = (i / 3) * Math.PI * 2;
    prop.add(h);
  }
  colorBake(prop, [], { single: true });
  prop.position.set(0, -0.3, 2.15);
  g.add(prop);
  return { g, panel, panelMat, prop };
}

export function makeFloat() {
  const g = new THREE.Group();
  g.add(at(cyl(0.85, 0.85, 1.3, C.steel, 14), 0, 0, 0));
  g.add(at(cyl(0.87, 0.87, 0.5, '#d5503f', 14), 0, 0, 0));
  g.add(at(cyl(0.6, 0.6, 0.06, '#8c949c', 12), 0, 0.67, 0));
  colorBake(g, [], { single: true });
  return g;
}

// the plinth round the fountain's column, with the coin they threw lying on it
export function buildPlinth({ r = 5.8, top = 8 } = {}) {
  const g = new THREE.Group();
  g.add(at(cyl(r, r + 0.5, 1.4, C.stone, 28), 0, top - 0.7, 0));
  g.add(at(cyl(r - 0.5, r - 0.5, 0.08, C.stoneCool, 28), 0, top + 0.02, 0));
  g.add(at(cyl(1.25, 1.25, 0.16, C.brass, 18), -3.3, top + 0.1, 2.9));
  g.add(at(cyl(0.9, 0.9, 0.18, '#e9c476', 18), -3.3, top + 0.12, 2.9));
  // the gangplank at the boat's mooring: it lies over the deck, so the step off is a walk, not a jump
  g.add(at(box(1.7, 0.08, 1.3, '#b98a5a'), -6.2, top - 0.02, -0.75));
  g.add(at(box(0.08, 0.05, 1.3, '#8e643c'), -6.9, top + 0.04, -0.75));
  g.add(at(box(0.08, 0.05, 1.3, '#8e643c'), -6.3, top + 0.04, -0.75));
  colorBake(g);
  return g;
}
