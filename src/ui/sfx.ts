/** 8-bit sound effects, synthesized on the spot: no files, no licenses. */

type Wave = OscillatorType;

export class Sfx {
  on = true;
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private hiss!: AudioBuffer;

  constructor() {
    try {
      this.on = (localStorage.getItem("cc-sound") ?? "on") === "on";
    } catch {
      // storage blocked: default to on
    }
  }

  toggle() {
    this.on = !this.on;
    try {
      localStorage.setItem("cc-sound", this.on ? "on" : "off");
    } catch {
      // best effort
    }
    if (this.on) this.play("loot");
  }

  /** Call from a tap or key: phones keep audio locked until then. */
  wake() {
    if (!this.on) return;
    try {
      if (!this.ctx) this.boot();
      if (this.ctx!.state !== "running") this.ctx!.resume().catch(() => {});
    } catch {
      // no audio here: the game plays on silently
    }
  }

  play(name: keyof typeof RECIPES, step = 0) {
    if (!this.on) return;
    try {
      this.wake();
      RECIPES[name](this, step);
    } catch {
      // no audio here: the game plays on silently
    }
  }

  private boot() {
    this.ctx = new AudioContext();
    this.out = this.ctx.createGain();
    this.out.gain.value = 0.26;
    this.out.connect(this.ctx.destination);
    this.hiss = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = this.hiss.getChannelData(0);
    // hold each value for a few samples: crunchier than plain white noise
    for (let i = 0, v = 0; i < data.length; i++) data[i] = i % 4 ? v : (v = Math.random() * 2 - 1);
  }

  private envelope(at: number, len: number, vol: number): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + len);
    g.connect(this.out);
    return g;
  }

  /** One note sliding from f0 to f1 Hz. */
  tone(f0: number, f1: number, len: number, { wave = "square" as Wave, delay = 0, vol = 0.6 } = {}) {
    const at = this.ctx!.currentTime + delay;
    const o = this.ctx!.createOscillator();
    o.type = wave;
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + len);
    o.connect(this.envelope(at, len, vol));
    o.start(at);
    o.stop(at + len);
  }

  /** Filtered noise sweeping from f0 to f1 Hz. */
  noise(f0: number, f1: number, len: number, { delay = 0, vol = 0.7, type = "bandpass" as BiquadFilterType } = {}) {
    const at = this.ctx!.currentTime + delay;
    const n = this.ctx!.createBufferSource();
    n.buffer = this.hiss;
    n.loop = true;
    const f = this.ctx!.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, at);
    f.frequency.exponentialRampToValueAtTime(f1, at + len);
    n.connect(f).connect(this.envelope(at, len, vol));
    n.start(at);
    n.stop(at + len);
  }

  tune(notes: number[], beat: number, opts: { wave?: Wave; vol?: number } = {}) {
    notes.forEach((f, i) => f && this.tone(f, f, beat * 1.6, { ...opts, delay: i * beat }));
  }
}

export const RECIPES = {
  /** One card into the sword; each one lands a step higher. */
  charge: (s: Sfx, i: number) => s.tone(330 * 1.19 ** i, 520 * 1.19 ** i, 0.13, { vol: 0.45 }),
  step: (s: Sfx) => s.noise(420, 160, 0.05, { vol: 0.4 }),
  swing: (s: Sfx) => s.noise(900, 4200, 0.14, { vol: 0.8 }),
  kill: (s: Sfx) => {
    s.noise(2600, 180, 0.32, { type: "lowpass", vol: 1 });
    s.tone(300, 46, 0.3, { vol: 0.7 });
  },
  clang: (s: Sfx) => {
    s.tone(1480, 1400, 0.26, { vol: 0.35 });
    s.tone(2093, 1980, 0.2, { vol: 0.3 });
    s.noise(5200, 3000, 0.06, { vol: 0.7 });
  },
  thud: (s: Sfx) => {
    s.tone(140, 38, 0.2, { wave: "triangle", vol: 1 });
    s.noise(500, 90, 0.16, { type: "lowpass", vol: 0.8 });
  },
  bolt: (s: Sfx) => s.tone(1200, 180, 0.2, { wave: "sawtooth", vol: 0.4 }),
  flip: (s: Sfx) => s.noise(1800, 3600, 0.06, { vol: 0.45 }),
  deal: (s: Sfx, i: number) => s.noise(1500 + i * 120, 2600, 0.045, { vol: 0.35 }),
  rise: (s: Sfx) => s.tone(90, 210, 0.2, { wave: "triangle", vol: 0.8 }),
  loot: (s: Sfx, i: number) => s.tune([784 * 1.06 ** i, 1175 * 1.06 ** i], 0.06, { vol: 0.35 }),
  goblin: (s: Sfx) => [0, 1, 2, 3].forEach((i) => s.tone(720 - i * 60, 940 - i * 90, 0.07, { delay: i * 0.085, vol: 0.45 })),
  leech: (s: Sfx) => [0, 1].forEach((i) => s.tone(110, 260, 0.16, { wave: "sawtooth", delay: i * 0.15, vol: 0.5 })),
  phantom: (s: Sfx) => {
    s.tone(420, 880, 0.35, { wave: "triangle", vol: 0.6 });
    s.tone(890, 390, 0.4, { wave: "triangle", delay: 0.3, vol: 0.5 });
  },
  boss: (s: Sfx) => {
    s.tone(82, 41, 0.7, { wave: "sawtooth", vol: 0.9 });
    s.tone(87, 43, 0.7, { wave: "sawtooth", vol: 0.7 });
    s.noise(300, 70, 0.6, { type: "lowpass", vol: 0.9 });
  },
  holy: (s: Sfx) => s.tune([523, 659, 784, 1047, 1319], 0.07, { wave: "triangle", vol: 0.8 }),
  climb: (s: Sfx) => s.noise(120, 260, 1.5, { type: "lowpass", vol: 0.8 }),
  clear: (s: Sfx) => s.tune([392, 523, 659, 784], 0.1, { vol: 0.4 }),
  win: (s: Sfx) => s.tune([523, 523, 523, 698, 0, 659, 698, 1047], 0.13, { vol: 0.45 }),
  lose: (s: Sfx) => s.tune([392, 349, 311, 233, 196], 0.2, { wave: "triangle", vol: 0.9 }),
};
