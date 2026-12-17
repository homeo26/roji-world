import * as THREE from 'three';
import { canvasTexture } from '../util.js';

// Tyre smoke and skid marks under a car that slides (src/car.js: the handbrake held at speed).
//
// Both come from how the car really moves, not from the key: the sideways part of its speed, worked out
// from where it stood a frame ago. So the car of the other player in a room, which arrives here only as
// positions and a heading, smokes and marks the road the same way, with nothing new sent between the two.
//
// Two draw calls at most: all the marks (instanced strips that darken the ground under them and fade by going
// back to white) and all the smoke (instanced puffs that face the camera, each with its own fade). Nothing
// is drawn, and next to nothing is worked out, while the car grips. Nothing here allocates after the constructor.
const MARKS = 200;
const PUFFS = 40;
const PUFF_LIFE = 1; // seconds
const MARK_LIFE = 7; // seconds a mark stays, the last MARK_FADE of them fading
const MARK_FADE = 2.5;
const MARK_W = 0.2; // the tread's width
const MARK_STEP = 0.32; // a new piece of mark every this many metres
const MARK_Y = 0.055; // just over the highest strip on the ground (the golden trail at 0.05, src/world.js)
const SIDE_MIN = 2.5; // m/s sideways before the tyres mark the road (a car that grips has none; the other player's,
// which is drawn between the positions it sends, may show a little in a sharp turn)
const SIDE_FULL = 6.5; // ... and the sideways speed that counts as a full slide
const DARK = new THREE.Color(0.3, 0.28, 0.31); // what a fresh mark multiplies the road by (about 0.58 on screen)
const WHITE = new THREE.Color(1, 1, 1);

const m4 = new THREE.Matrix4();
const pos = new THREE.Vector3();
const quat = new THREE.Quaternion();
const scl = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const col = new THREE.Color();

export class DriftFx {
  constructor(scene, car) {
    this.car = car;
    // The rear wheels, in the car's own frame (the model says where they are)
    this.rear = car.wheels.filter((w) => !w.front).map((w) => ({ x: w.pivot.position.x, z: w.pivot.position.z, px: 0, pz: 0, laid: false }));
    this.level = 0; // 0 gripping .. 1 a full slide (the game plays the tyres' squeal from it)
    this.has = false;
    this.lx = 0;
    this.lz = 0;
    this.time = 0; // the marks' own clock, in the game's time (a slow device's frames are shorter than the wall's)

    // ---- skid marks: flat pieces on the road, drawn after it, that darken what is under them
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      blending: THREE.MultiplyBlending,
      premultipliedAlpha: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      toneMapped: false, // white must stay white: it is "no mark"
      fog: false,
    });
    this.marks = new THREE.InstancedMesh(g, mat, MARKS);
    this.marks.frustumCulled = false;
    this.marks.renderOrder = 6; // over the road, the paths and the trail (LAYER in src/world.js)
    this.marks.castShadow = this.marks.receiveShadow = false;
    this.marks.visible = false;
    this.born = new Float32Array(MARKS).fill(-1e9);
    m4.makeScale(0, 0, 0);
    for (let i = 0; i < MARKS; i++) {
      this.marks.setMatrixAt(i, m4);
      this.marks.setColorAt(i, WHITE);
    }
    this.nextMark = 0;
    this.alive = 0;
    scene.add(this.marks);

    // ---- smoke: soft round puffs that hang where the tyres made them, grow, rise and thin out. A pale grey,
    // a shade under the town's near-white roads: white smoke does not show on them at all.
    const tex = canvasTexture(64, 64, (ctx) => {
      const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
      grad.addColorStop(0, 'rgba(196,189,206,1)');
      grad.addColorStop(0.55, 'rgba(200,193,210,0.9)');
      grad.addColorStop(0.82, 'rgba(206,199,216,0.45)');
      grad.addColorStop(1, 'rgba(212,205,222,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
    });
    const sg = new THREE.PlaneGeometry(1, 1);
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4); // each puff's shade and fade
    this.tint.setUsage(THREE.DynamicDrawUsage);
    sg.setAttribute('color', this.tint);
    this.smoke = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false }), PUFFS);
    this.smoke.frustumCulled = false;
    this.smoke.renderOrder = 7;
    this.smoke.castShadow = this.smoke.receiveShadow = false;
    this.smoke.visible = false;
    m4.makeScale(0, 0, 0);
    this.puffs = [];
    for (let i = 0; i < PUFFS; i++) {
      this.smoke.setMatrixAt(i, m4);
      this.puffs.push({ life: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, k: 1 });
    }
    scene.add(this.smoke);
    this.nextPuff = 0;
    this.smoking = 0;
    this.emit = 0;
  }

  // Once a frame while the town is drawn. dark: 0 by day .. 1 at night (smoke is lit by nothing, so it is
  // dimmed by hand). camera: the puffs face it. Returns the slide's strength, 0 to 1.
  update(dt, dark, camera) {
    this.time += dt;
    const t = this.time;
    const car = this.car;
    const p = car.root.position;
    let side = 0;
    let vx = 0;
    let vz = 0;
    if (this.has && dt > 0) {
      vx = (p.x - this.lx) / dt;
      vz = (p.z - this.lz) / dt;
      const sp = Math.hypot(vx, vz);
      // (a jump of the whole car, to its parking place or into a room, is not a slide)
      if (sp > 3 && sp < 60) side = Math.abs(vx * Math.cos(car.yaw) - vz * Math.sin(car.yaw)); // the part of it across the car
    }
    this.has = true;
    this.lx = p.x;
    this.lz = p.z;
    const want = Math.min(1, Math.max(0, (side - SIDE_MIN) / (SIDE_FULL - SIDE_MIN)));
    this.level += (want - this.level) * (1 - Math.exp(-(want > this.level ? 14 : 5) * dt));
    if (this.level < 0.01) this.level = 0;
    const on = this.level > 0.08;

    // ---- lay marks and puffs at the rear wheels
    const sy = Math.sin(car.yaw);
    const cy = Math.cos(car.yaw);
    if (on) this.emit -= dt;
    for (const w of this.rear) {
      const wx = p.x + cy * w.x + sy * w.z;
      const wz = p.z - sy * w.x + cy * w.z;
      if (!on) {
        w.laid = false;
        continue;
      }
      if (!w.laid) {
        w.laid = true;
        w.px = wx;
        w.pz = wz;
      } else {
        const dx = wx - w.px;
        const dz = wz - w.pz;
        const len = Math.hypot(dx, dz);
        if (len > 2.5) {
          w.px = wx; // moved by something else: start a new mark here
          w.pz = wz;
        } else if (len >= MARK_STEP) {
          const i = this.nextMark;
          this.nextMark = (i + 1) % MARKS;
          pos.set((wx + w.px) / 2, MARK_Y, (wz + w.pz) / 2);
          quat.setFromAxisAngle(UP, Math.atan2(dx, dz));
          scl.set(MARK_W, 1, len + 0.05);
          this.marks.setMatrixAt(i, m4.compose(pos, quat, scl));
          this.born[i] = t;
          this.marks.instanceMatrix.needsUpdate = true;
          this.marks.visible = true;
          w.px = wx;
          w.pz = wz;
        }
      }
      if (this.emit <= 0) this.puff(wx, wz, vx, vz, this.level);
    }
    if (on && this.emit <= 0) this.emit = 0.085 - 0.03 * this.level;

    // ---- marks fade back to white and are then taken away
    if (this.marks.visible) {
      let alive = 0;
      for (let i = 0; i < MARKS; i++) {
        if (this.born[i] < -1e8) continue; // not on the road
        const age = t - this.born[i];
        if (age >= MARK_LIFE) {
          this.born[i] = -1e9;
          m4.makeScale(0, 0, 0);
          this.marks.setMatrixAt(i, m4);
          this.marks.instanceMatrix.needsUpdate = true;
          continue;
        }
        alive++;
        const k = age < MARK_LIFE - MARK_FADE ? 0 : (age - (MARK_LIFE - MARK_FADE)) / MARK_FADE;
        this.marks.setColorAt(i, col.copy(DARK).lerp(WHITE, k));
      }
      this.marks.instanceColor.needsUpdate = true;
      this.alive = alive;
      if (!alive) this.marks.visible = false;
    }

    // ---- smoke
    if (this.smoking > 0) {
      const shade = 1 - 0.6 * dark;
      let n = 0;
      for (let i = 0; i < PUFFS; i++) {
        const q = this.puffs[i];
        if (q.life <= 0) continue;
        q.life -= dt / PUFF_LIFE;
        if (q.life <= 0) {
          m4.makeScale(0, 0, 0);
          this.smoke.setMatrixAt(i, m4);
          continue;
        }
        n++;
        const a = 1 - q.life; // 0 new .. 1 gone
        const size = (0.7 + a * 1.7) * q.k;
        q.x += q.vx * dt;
        q.z += q.vz * dt;
        q.y += dt * 0.45;
        // (high enough that its lower edge, tilted toward the camera, stays out of the road)
        pos.set(q.x, q.y + 0.34 * size, q.z);
        this.smoke.setMatrixAt(i, m4.compose(pos, camera.quaternion, scl.set(size, size, 1)));
        this.tint.setXYZW(i, shade, shade, shade, 0.88 * q.k * Math.min(1, a * 10) * q.life ** 0.7);
      }
      this.smoke.instanceMatrix.needsUpdate = true;
      this.tint.needsUpdate = true;
      this.smoking = n;
      this.smoke.visible = n > 0;
    }
    return this.level;
  }

  puff(x, z, vx, vz, level) {
    const i = this.nextPuff;
    const q = this.puffs[i];
    this.nextPuff = (i + 1) % PUFFS;
    if (q.life <= 0) this.smoking++;
    q.life = 1;
    q.k = 0.65 + 0.35 * level;
    // it hangs where it was made, drawn a little way after the car
    q.vx = vx * 0.05 + (Math.random() - 0.5) * 0.6;
    q.vz = vz * 0.05 + (Math.random() - 0.5) * 0.6;
    q.x = x + (Math.random() - 0.5) * 0.25;
    q.y = 0.1;
    q.z = z + (Math.random() - 0.5) * 0.25;
    this.tint.setXYZW(i, 1, 1, 1, 0);
    this.smoke.visible = true;
  }
}
