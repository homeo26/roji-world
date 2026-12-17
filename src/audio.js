// All sounds are synthesised with Web Audio, so there are no audio files.
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
const MAX_VOICES = 12;
// A footstep on each kind of ground (src/feel/ground.js): a short burst of filtered noise.
// [filter, frequency for one foot, for the other, Q, loudness, length in seconds, a low knock under it]
const STEPS = {
  grass: ['bandpass', 620, 760, 0.7, 0.07, 0.1, 0],
  path: ['bandpass', 1500, 1850, 0.9, 0.085, 0.075, 0], // sand and grit: brighter, shorter
  road: ['bandpass', 1050, 1250, 2.4, 0.075, 0.05, 0], // a hard tap
  wood: ['lowpass', 520, 640, 1, 0.07, 0.06, 150], // a knock on boards
  snow: ['bandpass', 380, 460, 0.6, 0.11, 0.15, 0], // a soft crump
  ice: ['highpass', 2600, 3100, 0.7, 0.03, 0.05, 0],
};

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('roji-muted') === '1';
  }

  start({ music = true } = {}) {
    if (this.ctx) {
      this.ctx.resume();
      return;
    }
    this.wantMusic = music;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.7;
    this.sfx.connect(this.master);
    this.music = ctx.createGain();
    this.music.gain.value = 0.32;
    // Soft echo for the music box
    const delay = ctx.createDelay(1);
    delay.delayTime.value = 0.33;
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    this.music.connect(this.master);
    this.music.connect(delay);
    delay.connect(fb).connect(delay);
    delay.connect(wet).connect(this.master);
    this.noise = this.makeNoise();
    this.voices = 0;
    if (this.wantMusic) this.startMusic();
  }

  // Music volume: lowered while a minigame or the TV is playing.
  setMusicLevel(level) {
    if (this.music) this.music.gain.setTargetAtTime(0.32 * level, this.ctx.currentTime, 0.3);
  }

  // Short UI sounds for minigames.
  ui(name) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const seq = {
      tap: [[84, 0, 0.08, 0.05]],
      tick: [[96, 0, 0.04, 0.03]],
      pop: [[79, 0, 0.12, 0.08], [91, 0.04, 0.1, 0.05]],
      good: [[76, 0, 0.18, 0.08], [83, 0.08, 0.25, 0.08]],
      bad: [[60, 0, 0.25, 0.08, 'triangle'], [55, 0.12, 0.3, 0.08, 'triangle']],
      coin: [[88, 0, 0.08, 0.07], [95, 0.06, 0.3, 0.07]],
      swoosh: [[70, 0, 0.18, 0.05, 'triangle', 90]],
      win: [[72, 0, 0.3, 0.09], [76, 0.1, 0.3, 0.09], [79, 0.2, 0.3, 0.09], [84, 0.32, 0.8, 0.1]],
      lose: [[67, 0, 0.3, 0.08, 'triangle'], [63, 0.16, 0.3, 0.08, 'triangle'], [60, 0.32, 0.7, 0.08, 'triangle']],
    }[name];
    if (!seq) return;
    for (const [n, dt, dur, gain, type = 'sine', slide] of seq) {
      this.tone(NOTE(n), t + dt, dur, { gain, type, slideTo: slide ? NOTE(slide) : null });
    }
  }

  setMuted(m) {
    this.muted = m;
    localStorage.setItem('roji-muted', m ? '1' : '0');
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  makeNoise() {
    const len = this.ctx.sampleRate * 0.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // Effects may sound: started, not muted, and the browser has let the sound run
  get live() {
    return !!this.ctx && !this.muted && this.ctx.state === 'running';
  }

  // Room for one more effect? At most MAX_VOICES effects sound at once (the music is not counted): past
  // that a new one is dropped, which is quieter on the ear and on a phone than a pile of them.
  voice(node) {
    if (this.voices >= MAX_VOICES) return false;
    this.voices++;
    node.onended = () => this.voices--;
    return true;
  }

  tone(freq, time, dur, { type = 'sine', gain = 0.2, dest = this.sfx, attack = 0.005, slideTo = null } = {}) {
    // Muted: nothing is made at all (the master volume is at zero too, for the loops already running).
    // An effect asked for before the browser lets sound run (before the first tap or key) is dropped too:
    // queued, they would all go off together at that first tap.
    if (this.muted) return;
    const ctx = this.ctx;
    if (dest === this.sfx && ctx.state !== 'running') return;
    const o = ctx.createOscillator();
    if (dest === this.sfx && !this.voice(o)) return;
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, time);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, time + dur);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(gain, time + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    o.connect(g).connect(dest);
    o.start(time);
    o.stop(time + dur + 0.05);
  }

  // Music box loop: a gentle C major progression in eighth notes.
  startMusic() {
    const ctx = this.ctx;
    this.bpm = 84;
    const chords = [
      [60, 64, 67, 72],
      [57, 60, 64, 69],
      [53, 57, 60, 65],
      [55, 59, 62, 67],
    ];
    const melody = [
      76, null, 79, 76, 74, null, 72, null,
      72, null, 76, 72, 69, null, 72, null,
      69, null, 72, 77, 76, null, 72, null,
      74, 76, 74, 71, 67, null, null, null,
    ];
    let i = 0;
    let next = ctx.currentTime + 0.2;
    const tick = () => {
      while (next < ctx.currentTime + 0.25) {
        const bar = Math.floor(i / 8) % 4;
        const beat = i % 8;
        const chord = chords[bar];
        const m = melody[i % melody.length];
        if (m) {
          this.tone(NOTE(m), next, 1.4, { gain: 0.07, dest: this.music, attack: 0.004 });
          this.tone(NOTE(m + 12), next, 0.5, { gain: 0.015, dest: this.music, type: 'triangle' });
        }
        // Arpeggio underneath
        this.tone(NOTE(chord[beat % 4] - 12), next, 0.9, { gain: 0.03, dest: this.music, type: 'triangle' });
        if (beat === 0) this.tone(NOTE(chord[0] - 24), next, 2.2, { gain: 0.05, dest: this.music });
        if (this.party) {
          if (beat % 2 === 0) this.tone(150, next, 0.18, { gain: 0.22, dest: this.music, slideTo: 45 });
          else this.hat(next);
          if (beat === 4) this.tone(NOTE(chord[2]), next, 0.3, { gain: 0.05, dest: this.music, type: 'square' });
        }
        next += 60 / this.bpm / 2;
        i++;
      }
    };
    this.musicTimer = setInterval(tick, 60);
  }

  setParty(on) {
    this.party = on;
    this.bpm = on ? 116 : 84;
  }

  hat(time) {
    if (this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.05, time + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    src.connect(f).connect(g).connect(this.music);
    src.start(time, Math.random() * 0.3, 0.06);
  }

  honk() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const dt of [0, 0.2]) {
      this.tone(NOTE(69), t + dt, 0.16, { gain: 0.06, type: 'square' });
      this.tone(NOTE(73), t + dt, 0.16, { gain: 0.05, type: 'square' });
    }
  }

  wish() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [84, 88, 91, 96, 100].forEach((n, i) => this.tone(NOTE(n), t + 0.4 + i * 0.08, 1.2, { gain: 0.05 }));
    this.tone(NOTE(76), t + 0.35, 0.2, { gain: 0.06, type: 'triangle' });
  }

  // The car's engine: a low hum for as long as someone drives. Made only while sound may play: started
  // muted, it begins when the sound comes back on (engineSpeed looks every frame).
  engine(on) {
    if (!this.ctx) return;
    this.engineOn = on;
    if (on && !this.engineOsc && this.live) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = 50;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 320;
      g.gain.value = 0.025;
      o.connect(f).connect(g).connect(this.sfx);
      o.start();
      this.engineOsc = o;
      this.engineGain = g;
      this.engineV = -1;
    } else if (!on && this.engineOsc) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
      this.engineOsc.stop(this.ctx.currentTime + 0.4);
      this.engineOsc = null;
    }
  }

  // The engine note follows the speed, and it is a little louder when going fast. Only when the speed
  // has changed enough to hear, so a steady drive does not queue a change every frame.
  engineSpeed(v) {
    if (!this.engineOsc) {
      if (this.engineOn && this.live) this.engine(true);
      return;
    }
    const a = Math.abs(v);
    if (Math.abs(a - this.engineV) < 0.15) return;
    this.engineV = a;
    this.engineOsc.frequency.setTargetAtTime(50 + a * 9, this.ctx.currentTime, 0.1);
    this.engineGain.gain.setTargetAtTime(0.02 + Math.min(1, a / 24) * 0.014, this.ctx.currentTime, 0.15);
  }

  // A short burst of the noise buffer through a filter (footsteps, hooves)
  burst(filter, freq, q, gain, dur) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    if (!this.voice(src)) return;
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t, Math.random() * 0.3, dur + 0.02);
  }

  // One footstep. alt: which foot. kind: the ground under it (see STEPS).
  step(alt, kind = 'grass') {
    if (!this.live) return;
    const [filter, fa, fb, q, gain, dur, knock] = STEPS[kind] || STEPS.grass;
    this.burst(filter, alt ? fa : fb, q, gain, dur);
    if (knock) this.tone(alt ? knock : knock * 1.15, this.ctx.currentTime, 0.07, { slideTo: knock * 0.6, gain: 0.05 });
  }

  // The pony's hooves: a hollow clop, two notes apart for the two beats of the gait
  hoof(alt) {
    if (!this.live) return;
    this.tone(alt ? 560 : 470, this.ctx.currentTime, 0.055, { slideTo: alt ? 300 : 250, gain: 0.07, type: 'triangle', attack: 0.002 });
    this.burst('bandpass', 1400, 1.5, 0.03, 0.03);
  }

  // Wheels rolling (the scooters, the car's tyres): soft filtered noise that follows the speed.
  // level 0..1, eased, so it can be called every frame; one loop is shared by whatever is rolling.
  roll(level) {
    if (!this.ctx) return;
    const v = Math.max(0, Math.min(1, level));
    if (!this.rollGain) {
      if (v < 0.02 || this.muted) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      this.rollFilter = this.ctx.createBiquadFilter();
      this.rollFilter.type = 'bandpass';
      this.rollFilter.Q.value = 0.8;
      this.rollGain = this.ctx.createGain();
      this.rollGain.gain.value = 0;
      src.connect(this.rollFilter).connect(this.rollGain).connect(this.sfx);
      src.start();
      this.rollLevel = -1;
    }
    if (Math.abs(v - this.rollLevel) < 0.03 && (v > 0 || this.rollLevel === 0)) return;
    this.rollLevel = v;
    this.rollGain.gain.setTargetAtTime(v * 0.05, this.ctx.currentTime, 0.12);
    this.rollFilter.frequency.setTargetAtTime(500 + v * 900, this.ctx.currentTime, 0.12);
  }

  // Tyres sliding sideways: a narrow band of the same noise, higher and louder the harder the slide
  // (level 0 to 1; 0 lets it die away). Made on the first slide, like the roll above.
  skid(level) {
    if (!this.ctx) return;
    const v = Math.max(0, Math.min(1, level));
    if (!this.skidGain) {
      if (v < 0.05 || this.muted) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      this.skidFilter = this.ctx.createBiquadFilter();
      this.skidFilter.type = 'bandpass';
      this.skidFilter.Q.value = 9;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      src.connect(this.skidFilter).connect(this.skidGain).connect(this.sfx);
      src.start();
      this.skidLevel = -1;
    }
    if (Math.abs(v - this.skidLevel) < 0.04 && (v > 0 || this.skidLevel === 0)) return;
    this.skidLevel = v;
    this.skidGain.gain.setTargetAtTime(v * 0.075, this.ctx.currentTime, v > 0 ? 0.05 : 0.14);
    this.skidFilter.frequency.setTargetAtTime(1150 + v * 650, this.ctx.currentTime, 0.1);
  }

  jump() {
    if (!this.ctx) return;
    this.tone(330, this.ctx.currentTime, 0.22, { slideTo: 660, gain: 0.08, type: 'triangle' });
  }

  land() {
    if (!this.ctx) return;
    this.tone(160, this.ctx.currentTime, 0.12, { slideTo: 90, gain: 0.12 });
  }

  arrive() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [72, 76, 79, 84].forEach((n, i) => this.tone(NOTE(n), t + i * 0.07, 0.7, { gain: 0.09 }));
  }

  stamp() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(180, t, 0.25, { slideTo: 60, gain: 0.3 });
    [79, 83, 86, 91].forEach((n, i) => this.tone(NOTE(n), t + 0.12 + i * 0.06, 0.9, { gain: 0.07 }));
    for (let i = 0; i < 6; i++) this.tone(NOTE(88 + Math.floor(Math.random() * 12)), t + 0.3 + Math.random() * 0.6, 0.25, { gain: 0.03 });
  }

  locked() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.tone(NOTE(67), t, 0.25, { gain: 0.08, type: 'triangle' });
    this.tone(NOTE(64), t + 0.14, 0.35, { gain: 0.08, type: 'triangle' });
  }

  kick() {
    if (!this.ctx) return;
    this.tone(220, this.ctx.currentTime, 0.12, { slideTo: 120, gain: 0.12 });
  }

  // Rain on the town: soft filtered noise, level 0..1 (eased, so it can be called every frame)
  rain(level) {
    if (!this.ctx) return;
    const v = Math.max(0, Math.min(1, level)) * 0.16;
    if (!this.rainGain) {
      if (v < 0.002) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const lo = this.ctx.createBiquadFilter();
      lo.type = 'lowpass';
      lo.frequency.value = 2600;
      const hi = this.ctx.createBiquadFilter();
      hi.type = 'highpass';
      hi.frequency.value = 380;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      src.connect(lo).connect(hi).connect(this.rainGain).connect(this.sfx);
      src.start();
      this.rainLevel = -1;
    }
    if (Math.abs(v - this.rainLevel) < 0.004) return;
    this.rainLevel = v;
    this.rainGain.gain.setTargetAtTime(v, this.ctx.currentTime, 0.6);
  }

  // A thunder roll: a low rumble that swells and fades over a few seconds
  thunder() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(420, t);
    f.frequency.exponentialRampToValueAtTime(90, t + 3.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.9);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);
    src.connect(f).connect(g).connect(this.sfx);
    src.start(t, Math.random() * 0.4);
    src.stop(t + 3.7);
  }
}
