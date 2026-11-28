export type SfxName =
  | 'fart'
  | 'charge'
  | 'hit'
  | 'bump'
  | 'boost'
  | 'cp'
  | 'lap'
  | 'finish'
  | 'goal'
  | 'elim'
  | 'land'
  | 'click'
  | 'purchase'
  | 'unlock'
  | 'countdown'
  | 'go'
  | 'splash'
  | 'win'
  | 'lose';

type FartStyle = 'classic' | 'bubbly' | 'neon' | 'royal' | 'cosmic';

class AudioEngine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  sfxBus: GainNode | null = null;
  musicBus: GainNode | null = null;
  noiseBuf: AudioBuffer | null = null;
  sfxVol = 0.85;
  musicVol = 0.35;
  private musicTimer: number | undefined;
  private step = 0;
  musicPlaying = false;

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    type WinAudio = typeof window & { webkitAudioContext?: typeof AudioContext };
    const Ctx = window.AudioContext || (window as WinAudio).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxVol;
    this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVol * 0.4;
    this.musicBus.connect(this.master);
    const len = Math.floor(ctx.sampleRate * 1.2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    if (this.musicPlaying) this.startMusic();
  }

  setVolumes(sfx: number, music: number) {
    this.sfxVol = sfx;
    this.musicVol = music;
    if (this.sfxBus) this.sfxBus.gain.value = sfx;
    if (this.musicBus) this.musicBus.gain.value = music * 0.4;
  }

  private now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  private tone(
    type: OscillatorType,
    f0: number,
    f1: number,
    dur: number,
    gain: number,
    when = 0,
    filterFreq?: number,
    q = 1,
  ) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus) return;
    const t = this.now() + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f0), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = osc;
    if (filterFreq) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = filterFreq;
      f.Q.value = q;
      osc.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private noise(
    dur: number,
    gain: number,
    f0: number,
    f1: number,
    kind: BiquadFilterType = 'bandpass',
    q = 1,
    when = 0,
    pan?: number,
  ) {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || !this.noiseBuf) return;
    const t = this.now() + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = kind;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    let out: AudioNode = g;
    if (pan !== undefined) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      out = p;
    }
    out.connect(this.sfxBus);
    src.start(t, Math.random() * 0.3);
    src.stop(t + dur + 0.05);
  }

  fart(tier = 1, style: FartStyle = 'classic', pan = 0) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = this.now();
    const base = 120 - tier * 18 + Math.random() * 24;
    const dur = 0.16 + tier * 0.1 + Math.random() * 0.05;
    this.tone('sawtooth', base, base * 0.42, dur, 0.16 + tier * 0.03, Math.random() * 0.02, 700, 3);
    this.tone('square', base * 2.1, base * 0.8, dur * 0.8, 0.05, 0.01, 1400, 2);
    this.noise(dur * 1.15, 0.14 + tier * 0.04, 900 + tier * 160, 190, 'bandpass', 2.4, 0, pan);
    if (style === 'bubbly') {
      for (let i = 0; i < 3 + tier; i++) {
        this.tone('sine', 500 + Math.random() * 700, 240, 0.08, 0.05, 0.04 + i * 0.035);
      }
    } else if (style === 'neon') {
      this.tone('sawtooth', 900, 320, 0.1, 0.05, 0.02, 2600, 8);
      this.noise(0.14, 0.06, 3200, 1200, 'highpass', 3, 0.02);
    } else if (style === 'royal') {
      this.tone('triangle', 660, 880, 0.18, 0.06, 0.03);
      this.tone('triangle', 880, 660, 0.18, 0.05, 0.12);
    } else if (style === 'cosmic') {
      this.tone('sine', 320, 1400, 0.35, 0.06, 0.02);
      this.noise(0.3, 0.05, 2400, 400, 'bandpass', 8, 0);
    }
    // little splutter at the end
    this.tone('square', 90, 60, 0.09, 0.05, dur * 0.75 + 0.03, 400, 2);
    void t;
  }

  charge(level: number) {
    this.tone('sine', 180 + level * 260, 240 + level * 420, 0.09, 0.035);
  }

  play(name: SfxName, opts: { tier?: number; power?: number; style?: FartStyle; pan?: number } = {}) {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const tier = opts.tier ?? 1;
    const pan = opts.pan ?? 0;
    switch (name) {
      case 'fart':
        this.fart(tier, opts.style ?? 'classic', pan);
        return;
      case 'charge':
        this.charge(Math.random());
        return;
      case 'hit': {
        const p = Math.min(1.6, (opts.power ?? 6) / 10);
        this.tone('sine', 150, 46, 0.18, 0.24 * p + 0.05, 0, 600, 2);
        this.noise(0.13, 0.18 * p, 1800, 300, 'bandpass', 1.5, 0, pan);
        this.tone('triangle', 420, 180, 0.09, 0.08 * p);
        return;
      }
      case 'bump':
        this.tone('sine', 190, 90, 0.16, 0.14, 0, 500, 1);
        this.noise(0.1, 0.09, 1400, 500, 'bandpass', 1.2);
        return;
      case 'boost':
        this.tone('sine', 300, 1000, 0.22, 0.1);
        this.noise(0.2, 0.08, 800, 2600, 'bandpass', 1.6);
        return;
      case 'cp':
        this.tone('triangle', 880, 880, 0.1, 0.09);
        this.tone('triangle', 1320, 1320, 0.14, 0.08, 0.08);
        return;
      case 'lap':
        [660, 880, 1100, 1320].forEach((f, i) => this.tone('triangle', f, f, 0.12, 0.08, i * 0.08));
        return;
      case 'finish':
        [523, 659, 784, 1046].forEach((f, i) => this.tone('square', f, f, 0.2, 0.06, i * 0.11, 2600, 1));
        this.noise(0.5, 0.06, 2000, 5000, 'highpass', 1, 0.3);
        return;
      case 'goal':
        this.tone('sawtooth', 196, 196, 0.5, 0.1, 0, 1200, 5);
        this.tone('sawtooth', 247, 247, 0.5, 0.08, 0, 1400, 5);
        this.tone('sawtooth', 294, 294, 0.55, 0.07, 0, 1600, 5);
        this.noise(0.4, 0.08, 900, 300, 'bandpass', 1.4, 0.15);
        return;
      case 'elim':
        this.tone('sawtooth', 600, 80, 0.5, 0.1, 0, 900, 2);
        this.noise(0.45, 0.12, 2400, 240, 'bandpass', 1.2, 0.08);
        return;
      case 'land':
        this.tone('sine', 220, 80, 0.12, 0.09);
        this.noise(0.12, 0.1, 1200, 400, 'bandpass', 1.4);
        return;
      case 'splash':
        this.noise(0.22, 0.1, 2600, 700, 'bandpass', 1.1);
        return;
      case 'click':
        this.tone('square', 700, 900, 0.05, 0.045, 0, 2400, 1);
        return;
      case 'purchase':
        [880, 1174, 1568].forEach((f, i) => this.tone('triangle', f, f, 0.1, 0.07, i * 0.055));
        return;
      case 'unlock':
        [784, 988, 1174, 1568].forEach((f, i) => this.tone('sine', f, f, 0.22, 0.08, i * 0.075));
        return;
      case 'countdown':
        this.tone('square', 440, 440, 0.16, 0.08, 0, 2000, 1);
        return;
      case 'go':
        this.tone('square', 880, 880, 0.35, 0.11, 0, 3000, 1);
        this.tone('square', 1320, 1320, 0.3, 0.06, 0.02, 3000, 1);
        return;
      case 'win':
        [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone('triangle', f, f, 0.28, 0.09, i * 0.12));
        return;
      case 'lose':
        [440, 392, 349, 262].forEach((f, i) => this.tone('triangle', f, f, 0.26, 0.07, i * 0.14));
        return;
    }
  }

  startMusic() {
    if (this.musicTimer || !this.ctx) return;
    this.musicPlaying = true;
    this.step = 0;
    const chords = [
      [220, 261.63, 329.63],
      [174.61, 220, 261.63],
      [196, 246.94, 293.66],
      [164.81, 207.65, 246.94],
    ];
    const pluck = [523.25, 587.33, 659.25, 783.99, 880, 659.25, 587.33, 523.25];
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicBus) return;
      const t = this.now() + 0.02;
      const s = this.step++;
      const bar = Math.floor(s / 8) % chords.length;
      const beat = s % 8;
      if (beat === 0) {
        for (const f of chords[bar]) {
          const o = this.ctx.createOscillator();
          o.type = 'sine';
          o.frequency.value = f / 2;
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.05, t + 0.15);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
          o.connect(g);
          g.connect(this.musicBus);
          o.start(t);
          o.stop(t + 2);
        }
      }
      if (beat % 2 === 0 || beat === 5) {
        const o = this.ctx.createOscillator();
        o.type = 'triangle';
        const f = pluck[(s * 3) % pluck.length];
        o.frequency.value = f;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.03, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        o.connect(g);
        g.connect(this.musicBus);
        o.start(t);
        o.stop(t + 0.55);
      }
      if (beat % 2 === 0) {
        const o = this.ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = 72;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.09, t + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        o.connect(g);
        g.connect(this.musicBus);
        o.start(t);
        o.stop(t + 0.15);
      }
      if (beat % 2 === 1) {
        this.noise(0.045, 0.012, 8000, 6000, 'highpass', 1, 0);
      }
    }, 245);
  }

  stopMusic() {
    if (this.musicTimer) window.clearInterval(this.musicTimer);
    this.musicTimer = undefined;
    this.musicPlaying = false;
  }
}

export const audio = new AudioEngine();
