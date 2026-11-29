import * as K from '../riding/kit.js';

// Kart Race sounds, all synthesised: the engine, item sounds and the star tune.
export function makeSfx(sound) {
  const ok = () => !!sound?.ctx && !sound.muted;
  const T = () => sound.ctx.currentTime;
  const tone = (f, at, dur, o) => sound.tone(f, T() + at, dur, o);
  let engine = null;
  let starUntil = 0;
  const S = {
    boing() {
      if (!ok()) return;
      tone(240, 0, 0.2, { type: 'sine', gain: 0.07, slideTo: 520 });
      tone(160, 0, 0.12, { type: 'triangle', gain: 0.04, slideTo: 90 });
    },
    bonk() {
      if (!ok()) return;
      tone(300, 0, 0.08, { type: 'square', gain: 0.03, slideTo: 200 });
    },
    spin() {
      if (!ok()) return;
      for (let i = 0; i < 4; i++) tone(700 - i * 120, i * 0.09, 0.1, { type: 'triangle', gain: 0.05 });
    },
    wobble() {
      if (!ok()) return;
      tone(420, 0, 0.3, { type: 'sine', gain: 0.05, slideTo: 260 });
      tone(380, 0.12, 0.25, { type: 'sine', gain: 0.04, slideTo: 300 });
    },
    beep(hi) {
      if (!ok()) return;
      tone(hi ? 880 : 520, 0, hi ? 0.45 : 0.22, { type: 'square', gain: 0.035 });
    },
    pop() {
      if (!ok()) return;
      tone(520, 0, 0.08, { type: 'sine', gain: 0.07, slideTo: 900 });
    },
    drop() {
      if (!ok()) return;
      tone(200, 0, 0.12, { type: 'triangle', gain: 0.06, slideTo: 120 });
      tone(980, 0.08, 0.06, { type: 'square', gain: 0.02 });
    },
    heart() {
      if (!ok()) return;
      [660, 880, 1320].forEach((f, i) => tone(f, i * 0.06, 0.18, { type: 'sine', gain: 0.05 }));
    },
    comet() {
      if (!ok()) return;
      tone(300, 0, 0.6, { type: 'sawtooth', gain: 0.025, slideTo: 1400 });
      [1568, 1976, 2349].forEach((f, i) => tone(f, 0.25 + i * 0.07, 0.2, { type: 'sine', gain: 0.03 }));
    },
    sparkle() {
      if (!ok()) return;
      for (let i = 0; i < 6; i++) tone(1400 + Math.random() * 1600, i * 0.05, 0.16, { type: 'sine', gain: 0.03 });
      tone(140, 0, 0.4, { type: 'sine', gain: 0.09, slideTo: 60 });
    },
    rocket() {
      if (!ok()) return;
      tone(180, 0, 0.5, { type: 'sawtooth', gain: 0.03, slideTo: 700 });
      tone(90, 0, 0.4, { type: 'square', gain: 0.02, slideTo: 200 });
    },
    boost() {
      sound?.ui?.('swoosh');
    },
    shield() {
      if (!ok()) return;
      tone(300, 0, 0.25, { type: 'sine', gain: 0.06, slideTo: 760 });
      tone(760, 0.18, 0.2, { type: 'sine', gain: 0.03 });
    },
    barge() {
      if (!ok()) return;
      tone(110, 0, 0.3, { type: 'sine', gain: 0.12, slideTo: 50 });
      tone(500, 0, 0.25, { type: 'triangle', gain: 0.03, slideTo: 200 });
    },
    zap() {
      if (!ok()) return;
      tone(1800, 0, 0.09, { type: 'square', gain: 0.02, slideTo: 600 });
    },
    thunder() {
      if (!ok()) return;
      tone(70, 0, 0.9, { type: 'sawtooth', gain: 0.04, slideTo: 40 });
      tone(1200, 0.05, 0.12, { type: 'square', gain: 0.02, slideTo: 300 });
      K.sfx.splash(sound);
    },
    magnet() {
      if (!ok()) return;
      for (let i = 0; i < 5; i++) tone(300 + (i % 2) * 80, i * 0.1, 0.12, { type: 'triangle', gain: 0.03 });
    },
    coin() {
      if (!ok()) return;
      tone(1320, 0, 0.07, { type: 'square', gain: 0.025 });
      tone(1760, 0.06, 0.12, { type: 'square', gain: 0.025 });
    },
    tick() {
      if (!ok()) return;
      tone(1100 + Math.random() * 400, 0, 0.04, { type: 'square', gain: 0.012 });
    },
    got() {
      if (!ok()) return;
      tone(880, 0, 0.1, { type: 'triangle', gain: 0.05 });
      tone(1320, 0.08, 0.16, { type: 'triangle', gain: 0.05 });
    },
    charge(level) {
      if (!ok()) return;
      tone([0, 900, 1200, 1600][level] || 900, 0, 0.1, { type: 'sine', gain: 0.04 });
    },
    trick() {
      if (!ok()) return;
      tone(600, 0, 0.18, { type: 'sine', gain: 0.05, slideTo: 1200 });
    },
    splash() {
      K.sfx.splash(sound);
    },
    cheer(g = 0.06, d = 1.4) {
      K.sfx.cheer(sound, g, d);
    },
    // A bouncy tune while the player has a star
    star(r) {
      if (!r?.me || !ok()) return;
      const now = T();
      const from = Math.max(now, starUntil);
      const notes = [523, 659, 784, 1047, 784, 659, 587, 740, 880, 1175, 880, 740];
      let k = 0;
      for (let t = from - now; t < 7; t += 0.13) {
        tone(notes[k % notes.length], t, 0.11, { type: 'square', gain: 0.018 });
        if (k % 4 === 0) tone(notes[k % notes.length] / 4, t, 0.2, { type: 'triangle', gain: 0.03 });
        k++;
      }
      starUntil = now + 7;
    },
    engine(v, on, boosting) {
      const ac = sound?.ctx;
      if (!ac || sound.muted || !sound.sfx) return;
      if (!engine && on) {
        const o = ac.createOscillator();
        const o2 = ac.createOscillator();
        o.type = 'sawtooth';
        o2.type = 'square';
        const f = ac.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 520;
        const g = ac.createGain();
        g.gain.value = 0;
        o.connect(f);
        o2.connect(f);
        f.connect(g).connect(sound.sfx);
        o.start();
        o2.start();
        engine = { o, o2, f, g };
      }
      if (!engine) return;
      const t = ac.currentTime;
      const hz = 62 + v * 7.5 + (boosting ? 25 : 0);
      engine.o.frequency.setTargetAtTime(hz, t, 0.08);
      engine.o2.frequency.setTargetAtTime(hz * 0.5, t, 0.08);
      engine.g.gain.setTargetAtTime(on ? 0.018 + Math.min(0.012, v * 0.0008) : 0, t, 0.15);
    },
    stop() {
      if (!engine) return;
      const t = sound.ctx.currentTime;
      engine.g.gain.setTargetAtTime(0, t, 0.08);
      engine.o.stop(t + 0.4);
      engine.o2.stop(t + 0.4);
      engine = null;
    },
  };
  return S;
}
