// A splash where somebody went into water, a puff where somebody popped: a ring that widens on the
// surface and a handful of drops. Everything is made once; nothing is allocated while it plays.
// Used by Side by Side (being sent back to a flag) and by the town (the sea, the pond, the pool).
import * as THREE from 'three';

const N = 36; // drops alive at once (two characters can go in together)
const RINGS = 6;
const WET = [0xffffff, 0xcdf1fb, 0x9fe3f5];
const DRY = [0xffffff, 0xffe9a8, 0xffd7e8];
const M = new THREE.Matrix4();
const C = new THREE.Color();

export class Splash {
  constructor(scene) {
    this.scene = scene;
    this.geo = new THREE.SphereGeometry(1, 6, 5);
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const d = (this.drops = new THREE.InstancedMesh(this.geo, this.mat, N));
    d.frustumCulled = false;
    d.visible = false;
    d.userData.live = true;
    for (let i = 0; i < N; i++) {
      d.setMatrixAt(i, M.makeScale(0, 0, 0));
      d.setColorAt(i, C.set(0xffffff));
    }
    scene.add(d);
    this.p = new Float32Array(N * 3);
    this.v = new Float32Array(N * 3);
    this.life = new Float32Array(N);
    this.size = new Float32Array(N);
    this.next = 0;
    this.alive = 0;
    this.ringGeo = new THREE.RingGeometry(0.8, 1, 32);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.rings = [];
    for (let i = 0; i < RINGS; i++) {
      const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
      m.visible = false;
      m.userData.live = true;
      m.renderOrder = 3;
      scene.add(m);
      this.rings.push({ m, life: 0, wait: 0, r: 1 });
    }
    this.ringNext = 0;
  }

  ring(x, y, z, r, wait, color) {
    const k = this.rings[this.ringNext];
    this.ringNext = (this.ringNext + 1) % RINGS;
    k.life = 1;
    k.wait = wait;
    k.r = r;
    k.m.position.set(x, y, z);
    k.m.material.color.set(color);
    k.m.visible = false;
  }

  drop(x, y, z, vx, vy, vz, size, color) {
    const i = this.next;
    this.next = (i + 1) % N;
    this.p[i * 3] = x;
    this.p[i * 3 + 1] = y;
    this.p[i * 3 + 2] = z;
    this.v[i * 3] = vx;
    this.v[i * 3 + 1] = vy;
    this.v[i * 3 + 2] = vz;
    this.life[i] = 1;
    this.size[i] = size;
    this.drops.setColorAt(i, C.set(color));
    this.drops.instanceColor.needsUpdate = true;
    this.alive = 1;
  }

  // Into water: two rings on the surface (y is the surface) and drops thrown up and outward
  wet(x, y, z, big = 1) {
    this.ring(x, y + 0.04, z, 1.25 * big, 0, 0xffffff);
    this.ring(x, y + 0.04, z, 1.9 * big, 0.14, 0xe6f8fd);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
      const s = (0.9 + Math.random() * 1.3) * big;
      this.drop(x + Math.cos(a) * 0.2, y + 0.05, z + Math.sin(a) * 0.2, Math.cos(a) * s, (3.4 + Math.random() * 2.2) * Math.sqrt(big), Math.sin(a) * s, 0.07 + Math.random() * 0.06, WET[i % 3]);
    }
  }

  // A pop in the air or on dry ground: a ring that opens where the character was and a ring of soft sparks
  puff(x, y, z, big = 1) {
    this.ring(x, y, z, 1.1 * big, 0, 0xfff3d6);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const s = 2.3 * big;
      this.drop(x, y + 0.45, z, Math.cos(a) * s, 1.6 + (i % 2) * 1.3, Math.sin(a) * s, 0.08 + (i % 3) * 0.02, DRY[i % 3]);
    }
  }

  update(dt) {
    for (let i = 0; i < RINGS; i++) {
      const k = this.rings[i];
      if (k.life <= 0) continue;
      if (k.wait > 0) {
        k.wait -= dt;
        continue;
      }
      k.life -= dt * 1.9;
      const u = 1 - Math.max(0, k.life);
      const e = 1 - (1 - u) * (1 - u);
      k.m.visible = k.life > 0;
      k.m.scale.setScalar(k.r * (0.25 + 0.75 * e));
      k.m.material.opacity = Math.max(0, k.life) * 0.85;
    }
    if (!this.alive) return;
    let any = 0;
    const { p, v, life, size, drops } = this;
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt * 1.7;
      const j = i * 3;
      v[j + 1] -= 13 * dt;
      p[j] += v[j] * dt;
      p[j + 1] += v[j + 1] * dt;
      p[j + 2] += v[j + 2] * dt;
      const s = life[i] > 0 ? size[i] * Math.min(1, life[i] * 2.5) : 0;
      drops.setMatrixAt(i, M.makeScale(s, s, s).setPosition(p[j], p[j + 1], p[j + 2]));
      if (life[i] > 0) any = 1;
    }
    drops.instanceMatrix.needsUpdate = true;
    drops.visible = !!any;
    this.alive = any;
  }

  dispose() {
    this.scene.remove(this.drops);
    this.drops.dispose();
    this.geo.dispose();
    this.mat.dispose();
    for (const k of this.rings) {
      this.scene.remove(k.m);
      k.m.material.dispose();
    }
    this.ringGeo.dispose();
  }
}
