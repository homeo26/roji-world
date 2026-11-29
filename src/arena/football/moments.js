// Little loving moments on the pitch: Homama blows Roji a kiss after a goal (a heart flies from his
// hand to her), and the arm movements for it. Both devices play them on their own.
import * as THREE from 'three';
import { heartShape } from '../../util.js';

export class Kisses {
  constructor(scene, fx) {
    const geo = new THREE.ExtrudeGeometry(heartShape(0.34), { depth: 0.08, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 10 });
    geo.center();
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#ff6f91', emissive: '#ff3d6e', emissiveIntensity: 0.35, roughness: 0.45 }));
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.fx = fx;
    this.fly = null;
    this.a = new THREE.Vector3();
    this.b = new THREE.Vector3();
  }

  // from(), to(): world positions, read every frame (the kids keep moving)
  blow(from, to, onArrive) {
    this.fly = { t: 0, from, to, onArrive, T: 1.15 };
  }

  update(dt, t) {
    const f = this.fly;
    if (!f) return;
    f.t += dt;
    const k = Math.min(1, f.t / f.T);
    f.from(this.a);
    f.to(this.b);
    const e = k * k * (3 - 2 * k);
    this.mesh.visible = true;
    this.mesh.position.lerpVectors(this.a, this.b, e);
    this.mesh.position.y += Math.sin(k * Math.PI) * 1.1;
    this.mesh.scale.setScalar(0.6 + Math.sin(k * Math.PI) * 0.6);
    this.mesh.rotation.set(0, t * 3, Math.sin(t * 9) * 0.2);
    if (k >= 1) {
      this.mesh.visible = false;
      this.fx.heartsAt(this.b.clone().setY(this.b.y + 0.2), 6);
      this.fly = null;
      f.onArrive?.();
    }
  }
}

// Arm pose for blowing a kiss: hand to the mouth, then flung toward her. k: 0..1 through it.
export function kissPose(kid, k) {
  const [, aR] = kid.arms;
  if (k < 0.45) {
    const e = Math.min(1, k / 0.2);
    aR.rotation.set(-2.2 * e, 0, -0.5 * e);
  } else {
    const e = Math.min(1, (k - 0.45) / 0.2);
    aR.rotation.set(-2.2 + 0.9 * e, 0, -0.5 - 1.1 * e);
  }
  kid.head.rotation.x -= 0.1;
}
