// The garden mirror on the path at dawn in chapter 5 (a round mirror on a stake, the kind that keeps birds
// off the seedlings), the upturned flowerpot beside it, and the sheet of dew over the path.

import * as THREE from 'three';
import { cyl, colorBake } from '../../places/home/kit.js';
import { C } from './homeward-art.js';
import { waterGeo } from '../pieces.js';

const at = (o, x, y, z) => (o.position.set(x, y, z), o);

// `head` turns about y; the mirror faces +z when head.rotation.y is 0
export function makeMirror() {
  const g = new THREE.Group();
  const base = new THREE.Group();
  base.add(at(cyl(1.3, 1.6, 1.2, C.stone, 16), 0, 0.6, 0));
  base.add(at(cyl(0.16, 0.16, 2.4, C.darkWood, 8), 0, 2.2, 0));
  colorBake(base);
  g.add(base);
  const head = new THREE.Group();
  const rim = cyl(2.05, 2.05, 0.22, C.brass, 24);
  rim.rotation.x = Math.PI / 2;
  const handle = at(cyl(0.2, 0.2, 0.9, C.brass, 8), 0, -2.3, 0);
  const frame = new THREE.Group();
  frame.add(rim, handle);
  colorBake(frame, [], { single: true });
  head.add(frame);
  const glassMat = new THREE.MeshStandardMaterial({ color: '#dff1f6', metalness: 0.9, roughness: 0.12, emissive: '#fff6c8', emissiveIntensity: 0 });
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.06, 24), glassMat);
  glass.rotation.x = Math.PI / 2;
  glass.position.z = 0.12;
  glass.castShadow = false;
  head.add(glass);
  head.position.y = 4.2;
  g.add(head);
  return { g, head, glassMat };
}

export function makePot() {
  const g = new THREE.Group();
  g.add(at(cyl(2.5, 3.1, 1.5, C.pot, 18), 0, 0.75, 0));
  g.add(at(cyl(2.6, 2.6, 0.14, C.clay, 18), 0, 1.53, 0));
  g.add(at(cyl(0.5, 0.5, 0.04, '#5d3f28', 10), 0, 1.61, 0)); // the drain hole
  colorBake(g);
  return g;
}

export function makeDew({ w = 15.4, z0 = -218.8, z1 = -267 } = {}) {
  // Stepping in sends you back, so it has the edge of water: a white line where it begins (waterGeo). The
  // middle keeps its own pale colour: the chalk under it must still be seen.
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, transparent: true, opacity: 0.55, roughness: 0.08, metalness: 0.2, depthWrite: false });
  const mesh = new THREE.Mesh(waterGeo(false, w, z0 - z1, '#cdeaf2', '#ffffff'), mat);
  mesh.scale.set(w, z0 - z1, 1);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0.42, (z0 + z1) / 2);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return { mesh, mat };
}
