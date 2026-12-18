import type { ToolId } from '../levels/types';

/**
 * Every sound is synthesised with WebAudio: no audio files, tiny download, and pitch can follow
 * the game (a run of perfect fits climbs a pentatonic scale). The context is created on the first
 * user gesture, as mobile browsers require.
 */

/** Major pentatonic steps in semitones; consecutive perfect fits walk up this ladder. */
const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const BASE_NOTE_HZ = 523.25; // C5
const MUSIC_TEMPO_S = 0.5;
const MUSIC_LOOKAHEAD_S = 1.2;

/** Music bus gain at full volume: the loop sits quietly under the effects. */
const MUSIC_LEVEL = 0.16;

const semitone = (hz: number, steps: number): number => hz * 2 ** (steps / 12);
const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1);

type Wave = OscillatorType;

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private sfxOn = true;
  private musicOn = true;
  private sfxVolume = 1;
  private musicVolume = 1;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private nextBeat = 0;
  private beat = 0;

  /** Call from a user gesture handler; safe to call repeatedly. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = globalThis.AudioContext as typeof AudioContext | undefined;
    if (!Ctor) return;
    try {
      const ctx = new Ctor();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0.9;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(ctx.destination);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = this.sfxOn ? this.sfxVolume : 0;
      this.sfxBus.connect(this.master);
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.musicOn ? MUSIC_LEVEL * this.musicVolume : 0;
      this.musicBus.connect(this.master);
      this.noiseBuffer = this.makeNoise(ctx);
      if (this.musicOn) this.startMusic();
    } catch {
      this.ctx = null;
    }
  }

  /** Sound effects on or off, at a volume of 0..1. */
  setSfx(on: boolean, volume = 1): void {
    this.sfxVolume = clamp01(volume);
    this.sfxOn = on && this.sfxVolume > 0;
    if (this.sfxBus && this.ctx)
      this.sfxBus.gain.setTargetAtTime(this.sfxOn ? this.sfxVolume : 0, this.ctx.currentTime, 0.05);
  }

  /** Music on or off, at a volume of 0..1. */
  setMusic(on: boolean, volume = 1): void {
    this.musicVolume = clamp01(volume);
    const next = on && this.musicVolume > 0;
    this.musicOn = next;
    if (this.musicBus && this.ctx)
      this.musicBus.gain.setTargetAtTime(
        next ? MUSIC_LEVEL * this.musicVolume : 0,
        this.ctx.currentTime,
        0.3,
      );
    if (next) this.startMusic();
    else this.stopMusic();
  }

  /** Pause everything while the app is in the background. */
  suspend(): void {
    if (this.ctx?.state === 'running') void this.ctx.suspend();
  }

  resume(): void {
    if (this.ctx?.state === 'suspended') void this.ctx.resume();
  }

  // ---- Sound effects --------------------------------------------------------------------------

  /** The cut itself: each tool has its own voice. */
  cut(tool: ToolId): void {
    switch (tool) {
      case 'glassCutter':
        this.noise({ duration: 0.16, type: 'bandpass', freq: 4200, q: 2.5, gain: 0.35, sweepTo: 6000 });
        this.tone({ freq: 2600, duration: 0.09, wave: 'sine', gain: 0.18, delay: 0.15 });
        break;
      case 'wetSaw':
        this.tone({ freq: 140, duration: 0.32, wave: 'sawtooth', gain: 0.07, sweepTo: 170 });
        this.noise({ duration: 0.34, type: 'highpass', freq: 3500, gain: 0.16 });
        break;
      case 'grinder':
        this.tone({ freq: 620, duration: 0.3, wave: 'sawtooth', gain: 0.06, sweepTo: 940 });
        this.noise({ duration: 0.3, type: 'bandpass', freq: 2400, q: 1.2, gain: 0.2 });
        break;
      case 'laser':
        this.tone({ freq: 1400, duration: 0.28, wave: 'sine', gain: 0.16, sweepTo: 320 });
        this.tone({ freq: 2100, duration: 0.18, wave: 'triangle', gain: 0.06, sweepTo: 700 });
        break;
    }
    this.noise({
      duration: 0.05,
      type: 'highpass',
      freq: 1800,
      gain: 0.3,
      delay: tool === 'glassCutter' ? 0.15 : 0.26,
    });
  }

  /**
   * The "klik" of a tile seating: a dry click plus a bell note. Perfect fits climb the pentatonic
   * ladder with the combo; good fits sit lower and softer.
   */
  place(grade: 'perfect' | 'good', combo: number): void {
    this.noise({ duration: 0.025, type: 'highpass', freq: 2500, gain: 0.45 });
    this.tone({ freq: 180, duration: 0.07, wave: 'sine', gain: 0.35, sweepTo: 90 });
    if (grade === 'perfect') {
      const step = PENTATONIC[Math.min(Math.max(combo - 1, 0), PENTATONIC.length - 1)];
      const f = semitone(BASE_NOTE_HZ, step);
      this.bell(f, 0.22, 0.03);
      this.bell(f * 2, 0.06, 0.05);
    } else {
      this.bell(semitone(BASE_NOTE_HZ, -5), 0.14, 0.03);
    }
  }

  nearMiss(): void {
    this.tone({ freq: 440, duration: 0.12, wave: 'triangle', gain: 0.16 });
    this.tone({ freq: 349, duration: 0.18, wave: 'triangle', gain: 0.16, delay: 0.11 });
  }

  scrap(): void {
    this.tone({ freq: 130, duration: 0.22, wave: 'sine', gain: 0.3, sweepTo: 55 });
    this.noise({ duration: 0.12, type: 'lowpass', freq: 900, gain: 0.3 });
  }

  slab(): void {
    this.tone({ freq: 220, duration: 0.09, wave: 'triangle', gain: 0.18, sweepTo: 150 });
    this.noise({ duration: 0.05, type: 'bandpass', freq: 900, q: 1, gain: 0.18 });
  }

  pick(): void {
    this.tone({ freq: 880, duration: 0.05, wave: 'sine', gain: 0.1, sweepTo: 1100 });
  }

  ui(): void {
    this.tone({ freq: 660, duration: 0.06, wave: 'sine', gain: 0.12, sweepTo: 990 });
  }

  reject(): void {
    this.tone({ freq: 196, duration: 0.14, wave: 'square', gain: 0.05 });
  }

  /** Grout flooding in: a soft wet swish that opens up. */
  grout(duration = 1.4): void {
    this.noise({ duration, type: 'lowpass', freq: 400, gain: 0.22, sweepTo: 2200, attack: 0.3 });
  }

  /** The finishing shine: a quick sparkling arpeggio. */
  shine(): void {
    [0, 4, 7, 12, 16, 19].forEach((s, i) => this.bell(semitone(BASE_NOTE_HZ * 2, s), 0.07, 0.04, i * 0.06));
  }

  star(index: number): void {
    const f = semitone(BASE_NOTE_HZ, [0, 4, 7][Math.min(index, 2)]);
    this.bell(f, 0.2, 0.02);
    this.bell(f * 1.5, 0.08, 0.02, 0.04);
  }

  coin(): void {
    this.tone({ freq: 1568, duration: 0.06, wave: 'square', gain: 0.05 });
    this.tone({ freq: 2093, duration: 0.12, wave: 'square', gain: 0.05, delay: 0.06 });
  }

  meow(): void {
    this.tone({ freq: 700, duration: 0.35, wave: 'sawtooth', gain: 0.05, sweepTo: 520, vibrato: 7 });
  }

  // ---- Internals ----------------------------------------------------------------------------

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private ready(): AudioContext | null {
    if (!this.ctx || !this.sfxBus || !this.sfxOn) return null;
    return this.ctx;
  }

  private tone(o: {
    freq: number;
    duration: number;
    wave: Wave;
    gain: number;
    delay?: number;
    sweepTo?: number;
    vibrato?: number;
    bus?: GainNode | null;
  }): void {
    const ctx = this.ctx;
    const bus = o.bus ?? this.sfxBus;
    if (!ctx || !bus || (bus === this.sfxBus && !this.sfxOn)) return;
    const t = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    osc.type = o.wave;
    osc.frequency.setValueAtTime(o.freq, t);
    if (o.sweepTo) osc.frequency.exponentialRampToValueAtTime(o.sweepTo, t + o.duration);
    if (o.vibrato) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = o.vibrato;
      depth.gain.value = o.freq * 0.03;
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + o.duration);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.duration);
    osc.connect(g).connect(bus);
    osc.start(t);
    osc.stop(t + o.duration + 0.02);
  }

  /** A soft bell: sine fundamental with a quieter inharmonic partial and a long tail. */
  private bell(
    freq: number,
    gain: number,
    attack: number,
    delay = 0,
    bus: GainNode | null = this.sfxBus,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !bus || (bus === this.sfxBus && !this.sfxOn)) return;
    const t = ctx.currentTime + delay;
    for (const [mult, share, length] of [
      [1, 1, 0.9],
      [2.76, 0.25, 0.35],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain * share, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      osc.connect(g).connect(bus);
      osc.start(t);
      osc.stop(t + length + 0.05);
    }
  }

  private noise(o: {
    duration: number;
    type: BiquadFilterType;
    freq: number;
    gain: number;
    q?: number;
    delay?: number;
    sweepTo?: number;
    attack?: number;
  }): void {
    const ctx = this.ready();
    if (!ctx || !this.noiseBuffer || !this.sfxBus) return;
    const t = ctx.currentTime + (o.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = o.type;
    filter.frequency.setValueAtTime(o.freq, t);
    if (o.sweepTo) filter.frequency.exponentialRampToValueAtTime(o.sweepTo, t + o.duration);
    filter.Q.value = o.q ?? 0.8;
    const g = ctx.createGain();
    const attack = o.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.duration);
    src.connect(filter).connect(g).connect(this.sfxBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + o.duration + 0.02);
  }

  // ---- Music: a calm marimba-like loop on a I-vi-IV-V progression ------------------------------

  private startMusic(): void {
    if (!this.ctx || this.musicTimer) return;
    this.nextBeat = this.ctx.currentTime + 0.2;
    this.musicTimer = setInterval(() => this.scheduleMusic(), 250);
  }

  private stopMusic(): void {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  private scheduleMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || ctx.state !== 'running') return;
    const chords = [
      [0, 4, 7],
      [9, 12, 16],
      [5, 9, 12],
      [7, 11, 14],
    ];
    while (this.nextBeat < ctx.currentTime + MUSIC_LOOKAHEAD_S) {
      const bar = Math.floor(this.beat / 8) % chords.length;
      const chord = chords[bar];
      const step = this.beat % 8;
      const delay = Math.max(0, this.nextBeat - ctx.currentTime);
      const root = 261.63;
      if (step === 0) this.bell(semitone(root / 2, chord[0]), 0.5, 0.02, delay, this.musicBus);
      // A gentle, deterministic melody: chord tones in a rocking pattern with rests.
      const pattern = [0, 2, 1, 2, -1, 2, 1, -1];
      const idx = pattern[step];
      if (idx >= 0)
        this.bell(semitone(root, chord[idx] + (step > 4 ? 12 : 0)), 0.22, 0.015, delay, this.musicBus);
      this.nextBeat += MUSIC_TEMPO_S / 2;
      this.beat++;
    }
  }
}
