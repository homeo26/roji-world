import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat, umat, mesh, damp, clamp, canvasTexture, roundRect, FONT } from './util.js';
import { heart, slab } from './looks/geo.js';
import { buildSeal } from './car/seal.js';

// Faces local +Z. The driver sits on the left (+X). Two models: 'classic', a small two-seat convertible
// (the driving school's car and the cars minigames ask for), and 'seal', Roji and Homama's blue saloon
// (./car/seal.js). Both fill in the same fields: root, body, wheels, wheelSteer, seats, paint, headMat.
// The body rocks about the line through the wheel centres (the wheels' own height), like a body on springs
const PIVOT = new THREE.Vector3(0, 0.34, 0);
const PIVOT_W = new THREE.Vector3();
const DIP = 0.07; // radians at most, about 4 degrees: a dip you can see that keeps the body clear of the road
const ACC_FULL = 12; // m/s/s for the full dip (the car brakes at 16, speeds up at 9)
// Drifting (the handbrake held at speed, see steerToward)
const DRIFT_MIN = 5; // m/s: slower than this the tyres just grip
const SLIP_MAX = 0.85; // radians the nose turns in past the way the car travels, at most (about 50 degrees)
const SLIP_OUT = 9; // a second: how fast the tail steps out
const SLIP_IN = 2.2; // ... and tucks back in while the handbrake is still held (slowly: the slide lingers)
const SLIP_GRIP = 6; // ... and once it is let go and the tyres bite
const DRIFT_SPEED = 0.88; // of the top speed, kept all the way round (with grip a U-turn drops to 0.28 of it)

export class Car {
  constructor(color = '#ff8fb1', model = 'classic') {
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.speed = 0;
    this.steer = 0;
    this.yaw = 0;
    this.slip = 0; // how far the nose points away from the way the car travels (radians; 0 with grip)
    this.drifting = false;
    this.bounce = 0;
    this.hop = 0;
    this.hopV = 0;
    this.radius = 1.15;
    if (model !== 'classic') {
      buildSeal(this, color, typeof model === 'object' ? model : {});
      return;
    }
    const paint = umat(color, { rough: 0.35, metal: 0.1 });
    this.paint = paint;
    const cream = mat('#fff6e8', { rough: 0.6 });
    const dark = mat('#3b2b3f', { rough: 0.6 });
    const chrome = mat('#e6ebf2', { rough: 0.2, metal: 0.8 });

    const lower = mesh(new RoundedBoxGeometry(1.6, 0.55, 2.7, 4, 0.22), paint);
    lower.position.y = 0.55;
    const hoodBump = mesh(new RoundedBoxGeometry(1.4, 0.3, 0.9, 4, 0.14), paint);
    hoodBump.position.set(0, 0.85, 0.85);
    const trunk = mesh(new RoundedBoxGeometry(1.4, 0.28, 0.6, 4, 0.12), paint);
    trunk.position.set(0, 0.84, -1.0);
    this.body.add(lower, hoodBump, trunk);
    // Cabin and seats
    const cabin = mesh(new RoundedBoxGeometry(1.36, 0.2, 1.1, 3, 0.08), dark);
    cabin.position.set(0, 0.82, -0.15);
    this.body.add(cabin);
    for (const x of [0.33, -0.33]) {
      const seat = mesh(new RoundedBoxGeometry(0.5, 0.18, 0.5, 3, 0.07), cream);
      seat.position.set(x, 0.9, -0.25);
      const back = mesh(new RoundedBoxGeometry(0.5, 0.55, 0.14, 3, 0.07), cream);
      back.position.set(x, 1.15, -0.55);
      back.rotation.x = -0.15;
      this.body.add(seat, back);
    }
    // Every detail below is a plain piece added to the body: the game merges the body into a few meshes
    // (colorBake and bakeStatic in main.js), so details cost triangles, not draw calls
    const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, cast = true) => {
      const o = mesh(geo, m, { cast });
      o.position.set(x, y, z);
      o.rotation.set(rx, ry, rz);
      this.body.add(o);
      return o;
    };
    // seg 0: a plain box for the smallest pieces (a rounded one costs 108 triangles or more)
    const box = (w, h, d, r = 0.012, seg = 1) => (seg ? new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d));
    // Same roughness as the cream and the dark, and chrome pieces all cast shadows: pieces that differ in
    // either stay separate meshes after the merge
    const amber = mat('#ffb347', { rough: 0.6 });
    const tan = mat('#a0602e', { rough: 0.6 });
    const berry = mat('#ef5b6f', { rough: 0.6 });

    // Windshield: the glass in a chrome frame, with two wipers. tilt(): a point on the tilted pane.
    const TILT = -0.35;
    const tilt = (lx, ly, lz) => [lx, 1.18 + ly * Math.cos(TILT) - lz * Math.sin(TILT), 0.38 + ly * Math.sin(TILT) + lz * Math.cos(TILT)];
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.42), new THREE.MeshStandardMaterial({ color: '#cdeeff', transparent: true, opacity: 0.45, roughness: 0.05, side: THREE.DoubleSide }));
    glass.position.set(0, 1.18, 0.38);
    glass.rotation.x = TILT;
    this.body.add(glass);
    add(box(1.38, 0.04, 0.04), chrome, ...tilt(0, 0.215, 0), TILT);
    add(box(1.38, 0.05, 0.05), chrome, ...tilt(0, -0.215, 0), TILT);
    for (const s of [1, -1]) {
      add(box(0.04, 0.47, 0.04), chrome, ...tilt(0.67 * s, 0, 0), TILT);
      add(box(0.34, 0.014, 0.014, 0.006, 0), dark, ...tilt(0.26 * s - 0.05, -0.13, 0.016), TILT, 0, 0.3, false);
      // Side mirrors on short stalks at the foot of the frame
      add(box(0.15, 0.1, 0.06, 0.025), paint, 0.83 * s, 1.07, 0.44);
      add(box(0.12, 0.07, 0.01, 0.004, 0), chrome, 0.83 * s, 1.07, 0.407);
      add(box(0.1, 0.03, 0.03, 0.012, 0), chrome, 0.74 * s, 1.03, 0.44);
    }
    // Dashboard with two dials, and the gear stick between the seats
    add(box(1.3, 0.14, 0.2, 0.05), dark, 0, 0.99, 0.27);
    const dial = new THREE.CylinderGeometry(0.05, 0.05, 0.012, 12);
    for (const x of [0.25, 0.41]) add(dial, cream, x, 1.03, 0.165, Math.PI / 2 - 0.5, 0, 0, false);
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), chrome, 0, 1.0, -0.02, 0.2);
    add(new THREE.SphereGeometry(0.035, 8, 6), cream, 0, 1.085, 0);
    // The folded soft top behind the seats, held by two straps
    add(box(1.34, 0.17, 0.26, 0.08, 2), cream, 0, 1.0, -0.82);
    for (const x of [0.42, -0.42]) add(box(0.05, 0.185, 0.275, 0.02, 0), tan, x, 1.0, -0.82);
    // A suitcase on a little chrome rack on the boot
    for (const z of [-1.0, -1.2]) add(new THREE.CylinderGeometry(0.014, 0.014, 0.74, 6), chrome, 0, 1.0, z, 0, 0, Math.PI / 2);
    add(box(0.6, 0.17, 0.3, 0.04), tan, 0, 1.095, -1.1);
    for (const x of [0.18, -0.18]) add(box(0.04, 0.18, 0.31, 0.01, 0), cream, x, 1.095, -1.1);
    add(box(0.14, 0.03, 0.03, 0.012, 0), dark, 0, 1.19, -1.1);
    // Mudguards over the wheels, running boards between them, a stripe and a handle on each door
    const guard = new THREE.TorusGeometry(0.4, 0.075, 6, 12, Math.PI);
    for (const s of [1, -1]) {
      for (const z of [0.9, -0.9]) add(guard, paint, 0.8 * s, 0.34, z, 0, Math.PI / 2).scale.z = 2.3;
      add(box(0.1, 0.05, 0.94, 0.02), cream, 0.85 * s, 0.27, 0);
      add(box(0.012, 0.04, 2.1, 0.004, 0), cream, 0.802 * s, 0.55, 0, 0, 0, 0, false);
      add(box(0.024, 0.03, 0.12, 0.01, 0), chrome, 0.806 * s, 0.6, -0.36);
    }
    // A heart on the bonnet, its lobes toward the windscreen: the right way up when the car faces you
    add(slab(heart(0.2), 0.016, 0, 6), cream, 0, 1.006, 0.9, -Math.PI / 2, 0, Math.PI, false);
    // An aerial with a berry on top
    add(new THREE.CylinderGeometry(0.008, 0.01, 0.56, 5), chrome, -0.6, 1.24, -1.02, -0.22);
    add(new THREE.SphereGeometry(0.038, 8, 6), berry, -0.6, 1.515, -1.082);
    // Steering wheel
    this.wheelSteer = mesh(new THREE.TorusGeometry(0.17, 0.025, 6, 16), dark);
    // Back and up to where the driver's short arms and big mittens actually sit
    this.wheelSteer.position.set(0.33, 1.25, 0.02);
    this.wheelSteer.rotation.x = -0.9;
    this.body.add(this.wheelSteer);
    // Lights and bumpers
    this.headMat = umat('#fff8d6', { emissive: '#ffe9a8', ei: 0.6, rough: 0.2 });
    for (const x of [0.5, -0.5]) {
      const hl = mesh(new THREE.SphereGeometry(0.13, 14, 10), this.headMat, { cast: false });
      hl.scale.z = 0.5;
      hl.position.set(x, 0.66, 1.36);
      const tl = mesh(new THREE.SphereGeometry(0.09, 10, 8), mat('#e5484d', { emissive: '#e5484d', ei: 0.5 }), { cast: false });
      tl.scale.z = 0.5;
      tl.position.set(x, 0.68, -1.36);
      this.body.add(hl, tl);
      // Chrome rims round the lamps, an amber indicator outside each and a small reversing lamp inside
      add(new THREE.TorusGeometry(0.135, 0.02, 6, 16), chrome, x, 0.66, 1.385);
      add(new THREE.TorusGeometry(0.095, 0.016, 6, 14), chrome, x, 0.68, -1.385);
      for (const z of [1.33, -1.33]) add(new THREE.SphereGeometry(0.05, 8, 6), amber, x * 1.42, 0.6, z, 0, 0, 0, false).scale.set(0.8, 1, 0.6);
      add(new THREE.SphereGeometry(0.04, 8, 6), cream, x * 0.56, 0.68, -1.37, 0, 0, 0, false).scale.z = 0.5;
    }
    for (const z of [1.38, -1.38]) {
      const b = mesh(new RoundedBoxGeometry(1.5, 0.14, 0.12, 2, 0.05), chrome);
      b.position.set(0, 0.38, z);
      this.body.add(b);
      for (const x of [0.38, -0.38]) add(box(0.07, 0.21, 0.09, 0.03), chrome, x, 0.4, z + Math.sign(z) * 0.03);
    }
    // The exhaust pipe
    add(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 10), chrome, 0.5, 0.29, -1.4, Math.PI / 2);
    add(new THREE.CylinderGeometry(0.032, 0.032, 0.204, 8), dark, 0.5, 0.29, -1.4, Math.PI / 2, 0, 0, false);
    // Smile grille and number plate
    const smile = mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 16, Math.PI), dark, { cast: false });
    smile.rotation.z = Math.PI;
    smile.position.set(0, 0.6, 1.37);
    this.body.add(smile);
    const plate = canvasTexture(256, 96, (ctx, w, h) => {
      ctx.fillStyle = '#ffffff';
      roundRect(ctx, 4, 4, w - 8, h - 8, 18);
      ctx.fill();
      ctx.fillStyle = '#3b2b3f';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${h * 0.55}px ${FONT}`;
      ctx.fillText('R + H', w / 2, h / 2 + 3);
    });
    const plateM = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.17), new THREE.MeshStandardMaterial({ map: plate }));
    plateM.position.set(0, 0.5, -1.45);
    plateM.rotation.y = Math.PI;
    const plateF = new THREE.Mesh(plateM.geometry, plateM.material);
    plateF.position.set(0, 0.42, 1.452);
    this.body.add(plateM, plateF);
    // Wheels
    this.wheels = [];
    const tire = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 18);
    tire.rotateZ(Math.PI / 2);
    const hub = new THREE.CylinderGeometry(0.16, 0.16, 0.285, 12);
    hub.rotateZ(Math.PI / 2);
    // A white wall on each side of the tyre, between the hub and the tread
    const wall = new THREE.CylinderGeometry(0.262, 0.262, 0.268, 18);
    wall.rotateZ(Math.PI / 2);
    const nutGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.3, 6);
    nutGeo.rotateZ(Math.PI / 2);
    for (const [x, z] of [[0.78, 0.9], [-0.78, 0.9], [0.78, -0.9], [-0.78, -0.9]]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.34, z);
      const spin = new THREE.Group();
      spin.add(mesh(tire, dark), mesh(wall, cream), mesh(hub, chrome));
      // Four wheel nuts off the middle, so a turning wheel shows that it turns
      for (let k = 0; k < 4; k++) {
        const nut = mesh(nutGeo, dark);
        nut.position.set(0, Math.cos((k * Math.PI) / 2) * 0.095, Math.sin((k * Math.PI) / 2) * 0.095);
        spin.add(nut);
      }
      pivot.add(spin);
      this.root.add(pivot);
      this.wheels.push({ pivot, spin, front: z > 0 });
    }
    // Where the driver and the passenger sit, in the body's frame (main.js seats them here)
    this.seats = [new THREE.Vector3(0.33, 0.66, -0.25), new THREE.Vector3(-0.33, 0.66, -0.25)];
    const blob = new THREE.Mesh(new THREE.CircleGeometry(1.5, 28), new THREE.MeshBasicMaterial({ color: '#2b3b2a', transparent: true, opacity: 0.2, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2;
    blob.scale.set(0.75, 1.15, 1);
    blob.position.y = 0.02;
    this.root.add(blob);
  }

  setColor(c) {
    this.paint.color.set(c);
  }

  // input: { x: steer (-1..1, right positive), y: throttle (-1..1) }
  drive(dt, input, boost = false) {
    const max = boost ? 15 : 11;
    const accel = input.y > 0 ? 9 : input.y < 0 ? (this.speed > 0.5 ? 18 : 7) : 0;
    if (input.y !== 0) this.speed += input.y * accel * dt;
    else this.speed = damp(this.speed, 0, 1.6, dt);
    this.speed = clamp(this.speed, -5, max);
    this.steer = damp(this.steer, -input.x * 0.55, 8, dt);
    const turn = this.steer * clamp(Math.abs(this.speed) / 4, 0, 1) * Math.sign(this.speed || 1) * 1.7;
    this.yaw += turn * dt;
    this.turnRate = turn;
  }

  // Point-and-go: turn toward wantYaw (world yaw the stick points at) and roll forward.
  // Slows in sharp turns instead of stopping, so a U-turn is a smooth arc. intent 0..1.
  // drift: the handbrake (Space, or the phone's jump button) is held. At speed the tail then steps out:
  // the nose turns in further than the car travels (this.slip is the angle between the two; the car moves
  // along yaw - slip, src/main.js), and the car keeps its speed round the corner where with grip it slows
  // for it. The path itself is steered exactly as with grip, so a drifting car still goes where it is
  // pointed and a drifted corner is not wider than a gripped one at the same speed.
  steerToward(dt, wantYaw, intent, boost = false, drift = false) {
    const max = boost ? 24 : 16; // about twice the scooters' cruise; Shift or a full push for the top speed
    let target = 0;
    const sliding = drift && !this.reversing && this.speed > DRIFT_MIN;
    this.drifting = sliding;
    let slipTo = 0;
    if (wantYaw !== null && intent > 0.05) {
      const course = this.yaw - this.slip; // the way it travels (the nose itself, with grip)
      const d = Math.atan2(Math.sin(wantYaw - course), Math.cos(wantYaw - course));
      // Asked to go the other way from a near stop (nose against a wall): back up while the nose swings round
      if (Math.abs(d) > 2.2 && Math.abs(this.speed) < 1.5) this.reversing = true;
      else if (Math.abs(d) < 1.6 || this.speed > 0.5) this.reversing = false;
      const grip = clamp(0.4 + Math.abs(this.speed) / 3, 0, 1);
      const rate = 2.9 - 0.9 * clamp(Math.abs(this.speed) / max, 0, 1);
      const turn = clamp(d * 3.4, -rate, rate) * grip;
      this.yaw += turn * dt;
      this.turnRate = turn;
      // the harder it turns, the further the tail steps out (all the way at the full turning rate)
      if (sliding) slipTo = clamp((turn / rate) * 1.25, -1, 1) * SLIP_MAX;
      // (in a slide the front wheels point the way the car is going, not the way its nose is: opposite lock)
      this.steer = damp(this.steer, clamp(this.reversing ? -d : d - this.slip, -0.6, 0.6), 10, dt);
      target = this.reversing ? -2.6 * Math.min(1, intent) : max * Math.min(1, intent) * (sliding ? DRIFT_SPEED : clamp(Math.cos(d) * 1.15, 0.28, 1));
    } else {
      this.reversing = false;
      this.turnRate = 0;
      this.steer = damp(this.steer, 0, 8, dt);
    }
    // The tail steps out fast and comes back slowly while the handbrake is held, and at once when it is
    // let go. The nose turns by the same amount, so the way the car travels is not changed by it.
    if (this.slip !== 0 || slipTo !== 0) {
      const out = Math.abs(slipTo) > Math.abs(this.slip) && slipTo * this.slip >= 0;
      let next = damp(this.slip, slipTo, sliding ? (out ? SLIP_OUT : SLIP_IN) : SLIP_GRIP, dt);
      if (slipTo === 0 && Math.abs(next) < 0.004) next = 0;
      this.yaw += next - this.slip;
      this.slip = next;
    }
    const dv = target - this.speed;
    // Speeding up forward 9, backward 4, braking (toward a stop) 16
    const up = this.speed >= 0 ? 9 : 16;
    const down = this.speed <= 0 ? 4 : 16;
    this.speed += clamp(dv, -down * dt, up * dt);
    if (Math.abs(this.speed) < 0.02 && target === 0) this.speed = 0;
  }

  update(dt, t) {
    for (const w of this.wheels) {
      w.spin.rotation.x += (this.speed * dt) / 0.34;
      if (w.front) w.pivot.rotation.y = this.steer;
    }
    this.wheelSteer.rotation.z = -this.steer * 2;
    // Lean into turns and bob on the road
    this.body.rotation.z = damp(this.body.rotation.z, -(this.turnRate || 0) * Math.abs(this.speed) * 0.012 * (this.lean ?? 1), 6, dt);
    // Dip on the brakes and sit back under power, from the acceleration itself (m/s/s). It used to come
    // from the speed the car gained or lost in that one frame, so the same braking asked for 9 degrees at
    // 60 frames a second and 27 at 20: on a phone the body tipped far enough to bury its own wheels.
    const acc = dt > 0 ? (this.speed - (this.lastSpeed ?? this.speed)) / dt : 0;
    this.body.rotation.x = damp(this.body.rotation.x, clamp(-acc / ACC_FULL, -1, 1) * DIP, 6, dt);
    this.lastSpeed = this.speed;
    // The body turns about the axle line, not about the road under it. Pitching about the road swung the
    // nose or the tail straight down through it (the front sat 0.35 m under the road at 30 frames a second),
    // and the wheels, which stay on the road, looked as if they were below the ground.
    const sprung = PIVOT_W.copy(PIVOT).applyQuaternion(this.body.quaternion);
    this.body.position.set(
      -sprung.x,
      PIVOT.y - sprung.y + Math.abs(Math.sin(t * 18)) * 0.02 * Math.min(1, Math.abs(this.speed) / 5) + this.hop,
      -sprung.z,
    );
    if (this.hop > 0 || this.hopV > 0) {
      this.hopV -= 18 * dt;
      this.hop = Math.max(0, this.hop + this.hopV * dt);
      if (this.hop === 0) this.hopV = 0;
    }
    // A honk puffs the body up on its springs for a moment (see honk)
    this.beep = Math.max(0, (this.beep || 0) - dt * 3.6);
    const puff = Math.sin(this.beep * Math.PI) * 0.05;
    this.body.scale.set(1 + puff, 1 - puff * 0.5, 1 + puff);
    this.root.rotation.y = this.yaw;
  }

  // The horn: the car puffs up and settles, with its wheels on the ground. It used to hop, and honking
  // again in the air kicked it higher every time, so the car could "jump" and keep jumping.
  honk() {
    this.beep = 1;
  }
}
