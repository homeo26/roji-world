import * as THREE from 'three';

// What the weather looks like in the town (the amounts come from src/engine/weather.js):
// - rain: streaks falling round the camera, slanted by the wind, and little splash rings on the ground;
// - snow: soft flakes drifting down (rain turns to snow up at the ski hill);
// - storm: lightning flashes, then thunder a moment later;
// - cloud and fog: greyer, softer light and shadows, and the fog closes in.
// Each effect is one draw call and is only made the first time it is needed. Nothing shows inside or in a game.

const RAIN_N = (phone) => (phone ? 480 : 1000);
const SNOW_N = (phone) => (phone ? 420 : 900);
const SPLASH_N = 48;
const BOX = { x: 30, y: 22, z: 30 }; // the volume round the camera's target that the drops fill
const FALL = 12; // metres the rain and snow fall through (the camera is about 13 m up at the usual zoom)
const GREY = new THREE.Color('#aab2bd');
const STORM_GREY = new THREE.Color('#6d7683');
const LIGHT_GREY = new THREE.Color('#dde2e8');
const FLASH = new THREE.Color('#dfe6ff');
const FOG_WHITE = new THREE.Color('#e4e8ec');
const TINT_GREY = new THREE.Color('#5d6673');
const C = new THREE.Color();

// How overcast it looks, 0..1: the cloud cover, and more when it rains, snows or is foggy
const cover = (W) => THREE.MathUtils.smoothstep(W.cloud, 0.25, 1) * 0.8 + Math.max(W.rain, W.snow, W.fog) * 0.2;

function flakeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class WeatherFx {
  // o: { scene, camera, phone, sound, snowAt(x, z) }
  constructor(o) {
    this.o = o;
    this.scene = o.scene;
    this.phone = !!o.phone;
    this.rain = null;
    this.snow = null;
    this.splash = null;
    this.flash = 0; // 0..1 brightness of a lightning flash now
    this.nextBolt = 6;
    this.thunderAt = -1;
    this.center = new THREE.Vector3();
  }

  // Rain: one static mesh of thin crossed streaks; the vertex shader moves each one down through a box
  // that follows the camera (anchored to the world, so walking does not drag the rain along)
  makeRain() {
    const n = RAIN_N(this.phone);
    const corners = [[-1, 0], [1, 0], [1, 1], [-1, 1]];
    const seed = new Float32Array(n * 8 * 4);
    const corner = new Float32Array(n * 8 * 3);
    const idx = [];
    for (let i = 0; i < n; i++) {
      const sd = [Math.random(), Math.random(), Math.random(), i / n];
      for (let pl = 0; pl < 2; pl++) {
        const base = i * 8 + pl * 4;
        corners.forEach(([x, y], k) => {
          seed.set(sd, (base + k) * 4);
          corner.set([x, y, pl], (base + k) * 3);
        });
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 8 * 3), 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 3));
    g.setIndex(idx);
    const u = {
      uCenter: { value: new THREE.Vector3() },
      uTime: { value: 0 },
      uAmount: { value: 0 },
      uWind: { value: new THREE.Vector2() },
      uBox: { value: new THREE.Vector3(BOX.x, BOX.y, BOX.z) },
      uCeil: { value: FALL },
      uOpacity: { value: 0.5 },
      uWidth: { value: this.phone ? 0.04 : 0.032 },
    };
    const m = new THREE.ShaderMaterial({
      uniforms: u,
      defines: { FALL: FALL.toFixed(1) },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `
        attribute vec4 aSeed;
        attribute vec3 aCorner;
        uniform vec3 uCenter;
        uniform float uTime;
        uniform float uAmount;
        uniform vec2 uWind;
        uniform vec3 uBox;
        uniform float uWidth;
        uniform float uCeil;
        varying float vA;
        float wrapTo(float s, float c, float b) { return c + (fract((s * b - c) / b + 0.5) - 0.5) * b; }
        void main() {
          if (aSeed.w > uAmount) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          float speed = 17.0 + 6.0 * uAmount;
          float fall = fract(aSeed.y + uTime * speed / FALL);
          vec3 p = vec3(wrapTo(aSeed.x, uCenter.x - uWind.x * 0.25 * fall, uBox.x) + uWind.x * 0.25 * fall,
                        FALL * (1.0 - fall) - 0.5,
                        wrapTo(aSeed.z, uCenter.z - uWind.y * 0.25 * fall, uBox.z) + uWind.y * 0.25 * fall);
          float len = 0.6 + 0.4 * uAmount;
          vec3 dir = normalize(vec3(-uWind.x * 0.06, 1.0, -uWind.y * 0.06));
          vec3 side = aCorner.z < 0.5 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0);
          p += dir * len * aCorner.y + side * aCorner.x * uWidth;
          // fade at the ground, near the top (just under the camera) and close to the camera, where a streak
          // would fill the screen
          vA = (0.25 + 0.75 * (1.0 - aCorner.y)) * smoothstep(-0.4, 0.6, p.y) * smoothstep(uCeil, uCeil - 2.0, p.y) * smoothstep(5.0, 10.0, distance(p, cameraPosition));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform float uOpacity;
        varying float vA;
        void main() { gl_FragColor = vec4(0.9, 0.95, 1.0, vA * uOpacity); }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    this.scene.add(mesh);
    this.rain = { mesh, u };
  }

  makeSnow() {
    const n = SNOW_N(this.phone);
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random(), Math.random()], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.PointsMaterial({ size: 0.44, map: flakeTexture(), transparent: true, opacity: 1, depthWrite: false, sizeAttenuation: true, fog: false });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    pts.renderOrder = 5;
    this.scene.add(pts);
    this.snow = { pts, pos, seed, n, fall: new Float32Array(n).map(() => Math.random()) };
  }

  makeSplash() {
    const geo = new THREE.RingGeometry(0.06, 0.1, 14);
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const inst = new THREE.InstancedMesh(geo, m, SPLASH_N);
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < SPLASH_N; i++) inst.setColorAt(i, C.setRGB(0, 0, 0));
    inst.frustumCulled = false;
    inst.renderOrder = 4;
    this.scene.add(inst);
    this.splash = { inst, life: new Float32Array(SPLASH_N).map(() => Math.random()), at: new Float32Array(SPLASH_N * 2), m4: new THREE.Matrix4() };
  }

  // W: the weather now; at: where the camera looks (the drops fill a box round it); outside: false
  // inside a room or a game, where nothing shows; t: seconds
  update(dt, t, W, at, outside) {
    const show = outside;
    // The ski hill is always cold: rain falls as snow up there
    const cold = this.o.snowAt?.(at.x, at.z, 14);
    const rain = show ? (cold ? 0 : W.rain) : 0;
    const snow = show ? Math.max(W.snow, cold ? W.rain : 0) : 0;
    this.center.copy(at);
    // Drops fall through the same fixed height wherever the camera is, so they never jump when the camera
    // rises or falls (a jump, a zoom, the car speeding up); the ones that would pass right by the camera fade
    const ceil = (this.o.camera?.position.y ?? FALL + 4) - 3;
    // Where the wind blows the drops toward (the reading says where it comes from; north is -z here)
    const a = (W.windDir * Math.PI) / 180;
    const wx = -Math.sin(a) * W.wind;
    const wz = Math.cos(a) * W.wind;

    if (rain > 0.01 && !this.rain) this.makeRain();
    if (this.rain) {
      const u = this.rain.u;
      this.rain.mesh.visible = rain > 0.01;
      u.uAmount.value = Math.min(1, rain * 1.1);
      u.uTime.value = t;
      u.uCenter.value.copy(at);
      u.uWind.value.set(wx, wz);
      u.uCeil.value = ceil;
      u.uOpacity.value = 0.42 + 0.3 * rain;
    }
    // Splashes on the ground near the camera's target
    if (rain > 0.05 && !this.splash) this.makeSplash();
    if (this.splash) {
      const S = this.splash;
      S.inst.visible = rain > 0.05;
      if (S.inst.visible) {
        for (let i = 0; i < SPLASH_N; i++) {
          S.life[i] += dt * (1.6 + rain);
          if (S.life[i] >= 1) {
            S.life[i] = Math.random() < rain ? 0 : 1 - Math.random() * 0.2;
            S.at[i * 2] = at.x + (Math.random() - 0.5) * 22;
            S.at[i * 2 + 1] = at.z + (Math.random() - 0.5) * 16;
          }
          const k = Math.min(1, S.life[i]);
          const s = 0.4 + k * 1.1;
          S.m4.makeScale(s, 1, s).setPosition(S.at[i * 2], 0.03, S.at[i * 2 + 1]);
          S.inst.setMatrixAt(i, S.m4);
          const f = (1 - k) * 0.32 * Math.min(1, rain * 1.5);
          S.inst.setColorAt(i, C.setRGB(f, f, f));
        }
        S.inst.instanceMatrix.needsUpdate = true;
        S.inst.instanceColor.needsUpdate = true;
      }
    }

    if (snow > 0.01 && !this.snow) this.makeSnow();
    if (this.snow) {
      const N = this.snow;
      const count = Math.round(N.n * Math.min(1, snow * 1.1));
      N.pts.visible = count > 0;
      if (count > 0) {
        const speed = 1.6 + 0.6 * snow;
        for (let i = 0; i < count; i++) {
          N.fall[i] = (N.fall[i] + (dt * speed) / FALL) % 1;
          const ph = N.seed[i * 3 + 1] * 6.28;
          const x = at.x + (N.seed[i * 3] - 0.5) * BOX.x + Math.sin(t * 0.9 + ph) * 0.6 + wx * 0.6 * N.fall[i];
          const z = at.z + (N.seed[i * 3 + 2] - 0.5) * BOX.z + Math.cos(t * 0.7 + ph) * 0.6 + wz * 0.6 * N.fall[i];
          const y = FALL * (1 - N.fall[i]) - 0.3;
          N.pos.set([x, y < ceil ? y : -60, z], i * 3); // above the ceiling: out of sight below the ground
        }
        N.pts.geometry.attributes.position.needsUpdate = true;
        N.pts.geometry.setDrawRange(0, count);
      }
    }

    // Lightning: a double flicker every few seconds in a storm, thunder a moment later
    this.flash = Math.max(0, this.flash - dt * 5.5);
    if (show && W.storm > 0.5) {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) {
        this.nextBolt = 5 + Math.random() * 9;
        this.flash = 1;
        this.flicker = 0.12;
        this.thunderAt = t + 0.7 + Math.random() * 1.6;
      }
    }
    if (this.flicker > 0) {
      this.flicker -= dt;
      if (this.flicker <= 0) this.flash = Math.max(this.flash, 0.8);
    }
    if (this.thunderAt > 0 && t >= this.thunderAt) {
      this.thunderAt = -1;
      if (show) this.o.sound?.thunder?.();
    }
    this.o.sound?.rain?.(show ? Math.max(rain, W.storm * 0.8) : 0);
  }

  // The sky tint overlay (a soft-light wash, see setSkyTint in main.js) with a grey added under cloud and
  // in storms, so an overcast day reads as one even when the sky is out of view
  tint(day, W) {
    const k = cover(W);
    const a = 0.34 * k + 0.22 * W.storm - 0.12 * W.fog;
    if (a <= 0.01) return day;
    this.wash ||= { tint: new THREE.Color(), tintA: 0 };
    const w = a / (a + day.tintA + 1e-6);
    this.wash.tint.copy(day.tint).lerp(TINT_GREY, w);
    this.wash.tintA = Math.min(0.8, day.tintA + a);
    return this.wash;
  }

  // Greyer, softer light under cloud, darker in a storm, the fog closer in rain, snow and fog; called after
  // the time of day has set the lights. bg: the sky and fog colour, changed in place.
  light({ W, sun, hemi, bg, fog, renderer, base, cloudMat }) {
    const k = cover(W);
    const st = W.storm;
    sun.intensity *= 1 - 0.6 * k - 0.15 * st;
    sun.color.lerp(LIGHT_GREY, 0.45 * k);
    sun.shadow.intensity = 1 - 0.65 * k;
    hemi.color.lerp(LIGHT_GREY, 0.4 * k);
    hemi.intensity *= 1 + 0.08 * k - 0.12 * st;
    const lum = bg.r * 0.3 + bg.g * 0.55 + bg.b * 0.15;
    C.copy(st > 0.5 ? STORM_GREY : GREY).multiplyScalar(Math.min(1.2, lum / 0.62));
    bg.lerp(C, 0.6 * k + 0.15 * st);
    if (cloudMat) cloudMat.color.set('#ffffff').lerp(STORM_GREY, 0.5 * k + 0.3 * st);
    // The fog closes in: a little in rain or snow, a lot in fog
    const wet = Math.max(W.rain, W.snow);
    const near = base.near * (1 - 0.8 * W.fog - 0.3 * wet);
    const far = base.far * (1 - 0.55 * W.fog - 0.18 * wet);
    if (W.fog > 0.01) bg.lerp(C.copy(FOG_WHITE).multiplyScalar(Math.min(1, lum / 0.62)), 0.7 * W.fog);
    fog.near = near;
    fog.far = far;
    renderer.toneMappingExposure *= 1 - 0.1 * k - 0.1 * st;
    if (this.flash > 0) {
      renderer.toneMappingExposure *= 1 + this.flash * 0.9;
      hemi.color.lerp(FLASH, this.flash * 0.7);
      hemi.intensity += this.flash * 1.4;
      bg.lerp(FLASH, this.flash * 0.5);
    }
  }
}
