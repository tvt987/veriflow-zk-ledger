import type { ZkActivityPhaseId } from "./zkActivityDirector";

export type ZkAudioSilenceReason = "hidden" | "bg_pause" | "docs" | "scene_pause";

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, startTime: number): unknown;
  linearRampToValueAtTime(value: number, endTime: number): unknown;
  exponentialRampToValueAtTime(value: number, endTime: number): unknown;
  cancelScheduledValues?(cancelTime: number): unknown;
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): unknown;
  disconnect?(): void;
}

export interface GainNodeLike extends AudioNodeLike {
  gain: AudioParamLike;
}

export interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorType;
  frequency: AudioParamLike;
  detune?: AudioParamLike;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface BiquadFilterNodeLike extends AudioNodeLike {
  type: BiquadFilterType;
  frequency: AudioParamLike;
  Q: AudioParamLike;
}

export interface AudioBufferLike {
  getChannelData(channel: number): Float32Array;
}

export interface AudioBufferSourceNodeLike extends AudioNodeLike {
  buffer: AudioBufferLike | null;
  loop: boolean;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface AudioContextLike {
  readonly state: AudioContextState | string;
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly destination: AudioNodeLike;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBiquadFilter(): BiquadFilterNodeLike;
  createBuffer(numberOfChannels: number, length: number, sampleRate: number): AudioBufferLike;
  createBufferSource(): AudioBufferSourceNodeLike;
  resume(): Promise<void> | void;
  suspend(): Promise<void> | void;
  close(): Promise<void> | void;
}

export type AudioContextFactory = () => AudioContextLike | null;

export interface ZkAudioFoleyOptions {
  readonly audioContextFactory?: AudioContextFactory;
  readonly masterVolume?: number;
}

export interface ZkAudioFoleySnapshot {
  readonly enabled: boolean;
  readonly silenced: boolean;
  readonly activeSilenceReasons: readonly ZkAudioSilenceReason[];
  readonly contextCreated: boolean;
  readonly supported: boolean;
  readonly disposed: boolean;
}

// Pentatonic crystalline ratios for Poseidon-hash leaf verification ticks (Hz)
const MERKLE_TICK_FREQS: readonly number[] = [
  1174.66, // D6
  1318.51, // E6
  1479.98, // F#6
  1760.0, // A6
  1975.53, // B6
  2349.32, // D7
  2637.02, // E7
  2959.96, // F#7
];

// Groth16 proving-key shimmer triad (D5 -> F#5 -> A5 -> C#6)
const GROTH16_SHIMMER_FREQS: readonly number[] = [587.33, 739.99, 880.0, 1108.73];

// Proof-of-Solvency Verified crystalline major-9th chord (C5, G5, B5, D6, E6)
const SOLVENCY_CHORD_FREQS: readonly number[] = [523.25, 783.99, 987.77, 1174.66, 1318.51];

// Tour stop soft glass cues (4 ascending fifths/octaves)
const TOUR_CUE_FREQS: readonly number[] = [440.0, 523.25, 659.25, 783.99];

function defaultAudioContextFactory(): AudioContextLike | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (typeof Ctor !== "function") return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

function safeCancel(param: AudioParamLike, now: number): void {
  if (typeof param.cancelScheduledValues === "function") {
    try {
      param.cancelScheduledValues(now);
    } catch {
      // Ignore mocked or restricted AudioParam implementations
    }
  }
}

/**
 * Procedural Web Audio ZK-SNARK Solvency Vault Foley Engine.
 * - Muted by default: creates ZERO AudioContext until explicitly opted in by user gesture.
 * - Zero external audio files or CDN URLs ($0, strict OWASP CSP safe).
 * - Immediately silences on tvt:pause-bg-webgl, document.hidden, Docs drawer open, or dispose().
 */
export class ZkVaultAudioFoley {
  private readonly factory: AudioContextFactory;
  private readonly masterVolume: number;

  private ctx: AudioContextLike | null = null;
  private masterGain: GainNodeLike | null = null;
  private bedNodes: {
    oscA: OscillatorNodeLike;
    oscB: OscillatorNodeLike;
    oscHarm: OscillatorNodeLike;
    lfo: OscillatorNodeLike;
    airSource: AudioBufferSourceNodeLike | null;
    bedGain: GainNodeLike;
  } | null = null;

  private enabled = false;
  private supported = true;
  private disposed = false;
  private readonly silenceReasons = new Set<ZkAudioSilenceReason>();
  private tickTimerId: ReturnType<typeof setInterval> | null = null;
  private tickPhase: ZkActivityPhaseId = "witness_seal";
  private tickCounter = 0;

  constructor(options: ZkAudioFoleyOptions = {}) {
    this.factory = options.audioContextFactory ?? defaultAudioContextFactory;
    this.masterVolume =
      typeof options.masterVolume === "number" && Number.isFinite(options.masterVolume)
        ? Math.max(0.05, Math.min(0.6, options.masterVolume))
        : 0.24;
  }

  getSnapshot(): ZkAudioFoleySnapshot {
    return {
      enabled: this.enabled,
      silenced: this.isEffectivelySilenced(),
      activeSilenceReasons: Array.from(this.silenceReasons),
      contextCreated: this.ctx !== null,
      supported: this.supported,
      disposed: this.disposed,
    };
  }

  isEnabled(): boolean {
    return this.enabled && !this.disposed;
  }

  isEffectivelySilenced(): boolean {
    return this.disposed || !this.enabled || this.silenceReasons.size > 0;
  }

  /**
   * Opt-in toggle (must be invoked from user click/gesture).
   * Never allocates an AudioContext while remaining disabled.
   */
  setEnabled(nextEnabled: boolean): boolean {
    if (this.disposed) return false;
    const target = Boolean(nextEnabled);
    if (!target) {
      this.enabled = false;
      this.stopTickScheduler();
      this.syncOutputGain(true);
      return false;
    }

    if (!this.ensureAudioGraph()) {
      this.enabled = false;
      this.supported = false;
      return false;
    }

    this.enabled = true;
    this.syncOutputGain(false);
    if (!this.isEffectivelySilenced()) {
      this.startTickScheduler();
      // Subtle immediate crystalline confirmation so user hears opt-in worked cleanly
      this.playMerkleTick(0);
    }
    return true;
  }

  toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  setSilenceReason(reason: ZkAudioSilenceReason, active: boolean): void {
    if (this.disposed) return;
    const had = this.silenceReasons.has(reason);
    if (active === had) return;
    if (active) {
      this.silenceReasons.add(reason);
    } else {
      this.silenceReasons.delete(reason);
    }

    if (this.isEffectivelySilenced()) {
      this.stopTickScheduler();
      this.syncOutputGain(true);
    } else if (this.enabled && this.ctx) {
      this.syncOutputGain(false);
      this.startTickScheduler();
    }
  }

  /**
   * Synthesize a crisp Poseidon-hash Merkle leaf verification glass tick.
   */
  playMerkleTick(leafIndex = 0): void {
    if (this.isEffectivelySilenced() || !this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      const freq = MERKLE_TICK_FREQS[Math.abs(Math.trunc(leafIndex)) % MERKLE_TICK_FREQS.length];

      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.015, now + 0.045);

      filter.type = "bandpass";
      filter.frequency.setValueAtTime(freq * 1.25, now);
      filter.Q.setValueAtTime(4.2, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.14, now + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.11);
    } catch {
      // Safe no-op on restricted audio state
    }
  }

  /**
   * Synthesize an ethereal Groth16 proving-key harmonic shimmer arpeggio.
   */
  playGroth16Shimmer(): void {
    if (this.isEffectivelySilenced() || !this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      GROTH16_SHIMMER_FREQS.forEach((freq, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const start = now + idx * 0.068;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const env = this.ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.006, start + 0.42);

        filter.type = "highpass";
        filter.frequency.setValueAtTime(420, start);
        filter.Q.setValueAtTime(1.2, start);

        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(0.085, start + 0.032);
        env.gain.exponentialRampToValueAtTime(0.0001, start + 0.56);

        osc.connect(filter);
        filter.connect(env);
        env.connect(this.masterGain);

        osc.start(start);
        osc.stop(start + 0.58);
      });
    } catch {
      // Safe no-op
    }
  }

  /**
   * Synthesize a restrained cryptographic Tamper Trap rejection double-pulse.
   */
  playTamperAlert(): void {
    if (this.isEffectivelySilenced() || !this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      const notes = [311.13, 233.08]; // Eb4 -> Bb3 muted marble alert
      notes.forEach((freq, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const start = now + idx * 0.14;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const env = this.ctx.createGain();

        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, start);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.94, start + 0.16);

        filter.type = "lowpass";
        filter.frequency.setValueAtTime(920, start);
        filter.Q.setValueAtTime(2.0, start);

        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(0.15, start + 0.012);
        env.gain.exponentialRampToValueAtTime(0.0001, start + 0.21);

        osc.connect(filter);
        filter.connect(env);
        env.connect(this.masterGain);

        osc.start(start);
        osc.stop(start + 0.23);
      });
    } catch {
      // Safe no-op
    }
  }

  /**
   * Synthesize the crystalline Proof-of-Solvency Verified major-9th glass chord.
   */
  playSolvencyVerifiedChord(): void {
    if (this.isEffectivelySilenced() || !this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      SOLVENCY_CHORD_FREQS.forEach((freq, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const start = now + idx * 0.036;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const env = this.ctx.createGain();

        osc.type = idx % 2 === 0 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(freq, start);

        filter.type = "lowpass";
        filter.frequency.setValueAtTime(2600, start);
        filter.Q.setValueAtTime(1.1, start);

        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(0.072, start + 0.045);
        env.gain.exponentialRampToValueAtTime(0.0001, start + 0.92);

        osc.connect(filter);
        filter.connect(env);
        env.connect(this.masterGain);

        osc.start(start);
        osc.stop(start + 0.95);
      });
    } catch {
      // Safe no-op
    }
  }

  /**
   * Subtle crystalline chime for guided tour waypoint transitions.
   */
  playTourStopCue(stopIndex: number): void {
    if (this.isEffectivelySilenced() || !this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      const baseFreq = TOUR_CUE_FREQS[Math.abs(Math.trunc(stopIndex)) % TOUR_CUE_FREQS.length];
      const freqs = [baseFreq, baseFreq * 1.5];
      freqs.forEach((freq, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const start = now + idx * 0.055;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);

        env.gain.setValueAtTime(0.0001, start);
        env.gain.linearRampToValueAtTime(0.07, start + 0.02);
        env.gain.exponentialRampToValueAtTime(0.0001, start + 0.36);

        osc.connect(env);
        env.connect(this.masterGain);

        osc.start(start);
        osc.stop(start + 0.38);
      });
    } catch {
      // Safe no-op
    }
  }

  /**
   * Route choreography phase changes to domain-authentic cryptographic cues.
   */
  onPhaseTransition(phase: ZkActivityPhaseId, isBreach = false): void {
    const effective: ZkActivityPhaseId = isBreach ? "tamper_trap" : phase;
    this.tickPhase = effective;
    if (this.isEffectivelySilenced()) return;

    switch (effective) {
      case "witness_seal":
        this.playMerkleTick(this.tickCounter++);
        break;
      case "snark_prove":
        this.playGroth16Shimmer();
        break;
      case "tamper_trap":
        this.playTamperAlert();
        break;
      case "solvency_ok":
        this.playSolvencyVerifiedChord();
        break;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    this.stopTickScheduler();
    this.silenceReasons.clear();

    if (this.bedNodes) {
      try {
        this.bedNodes.oscA.stop();
        this.bedNodes.oscB.stop();
        this.bedNodes.oscHarm.stop();
        this.bedNodes.lfo.stop();
        this.bedNodes.airSource?.stop();
      } catch {
        // Ignore already-stopped nodes
      }
      this.bedNodes = null;
    }

    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // Safe cleanup
      }
      this.ctx = null;
    }
    this.masterGain = null;
  }

  private ensureAudioGraph(): boolean {
    if (this.ctx && this.masterGain) return true;
    const ctx = this.factory();
    if (!ctx) return false;

    try {
      const now = ctx.currentTime;
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.connect(ctx.destination);

      // Quiet marble-and-glass subterranean vault chamber acoustic bed
      const bedGain = ctx.createGain();
      bedGain.gain.setValueAtTime(0.11, now);

      const bedFilter = ctx.createBiquadFilter();
      bedFilter.type = "lowpass";
      bedFilter.frequency.setValueAtTime(245, now);
      bedFilter.Q.setValueAtTime(0.9, now);

      const oscA = ctx.createOscillator();
      oscA.type = "sine";
      oscA.frequency.setValueAtTime(55.0, now); // A1 deep marble resonance

      const oscB = ctx.createOscillator();
      oscB.type = "sine";
      oscB.frequency.setValueAtTime(82.41, now); // E2 perfect fifth warmth

      const oscHarm = ctx.createOscillator();
      oscHarm.type = "triangle";
      oscHarm.frequency.setValueAtTime(110.22, now); // Gentle glass beating

      const oscHarmGain = ctx.createGain();
      oscHarmGain.gain.setValueAtTime(0.24, now);

      // Subtle slow chamber breathing LFO (0.14 Hz)
      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(0.14, now);
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.setValueAtTime(0.022, now);
      lfo.connect(lfoDepth);
      lfoDepth.connect(bedGain);

      oscA.connect(bedFilter);
      oscB.connect(bedFilter);
      oscHarm.connect(oscHarmGain);
      oscHarmGain.connect(bedFilter);
      bedFilter.connect(bedGain);
      bedGain.connect(masterGain);

      // Whisper-quiet filtered marble chamber air buffer (deterministic PRNG, zero external files)
      let airSource: AudioBufferSourceNodeLike | null = null;
      try {
        const sr = Math.max(8000, Math.min(48000, Math.trunc(ctx.sampleRate || 24000)));
        const frames = Math.min(sr * 2, 48000);
        const buf = ctx.createBuffer(1, frames, sr);
        const data = buf.getChannelData(0);
        let seed = 0x51a7c3d1;
        let lp = 0;
        for (let i = 0; i < data.length; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          const white = (seed / 4294967295) * 2 - 1;
          lp = lp * 0.92 + white * 0.08;
          data[i] = lp * 0.32;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;

        const airFilter = ctx.createBiquadFilter();
        airFilter.type = "bandpass";
        airFilter.frequency.setValueAtTime(410, now);
        airFilter.Q.setValueAtTime(0.8, now);

        const airGain = ctx.createGain();
        airGain.gain.setValueAtTime(0.045, now);

        src.connect(airFilter);
        airFilter.connect(airGain);
        airGain.connect(masterGain);
        src.start(now);
        airSource = src;
      } catch {
        airSource = null;
      }

      oscA.start(now);
      oscB.start(now);
      oscHarm.start(now);
      lfo.start(now);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.bedNodes = { oscA, oscB, oscHarm, lfo, airSource, bedGain };
      return true;
    } catch {
      return false;
    }
  }

  private syncOutputGain(silence: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      safeCancel(this.masterGain.gain, now);
      if (silence) {
        this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
        this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.04);
        if (this.ctx.state === "running") {
          void this.ctx.suspend();
        }
      } else {
        if (this.ctx.state === "suspended") {
          void this.ctx.resume();
        }
        this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
        this.masterGain.gain.linearRampToValueAtTime(this.masterVolume, now + 0.14);
      }
    } catch {
      // Safe no-op
    }
  }

  private startTickScheduler(): void {
    if (this.tickTimerId !== null) return;
    this.tickTimerId = setInterval(() => {
      if (this.isEffectivelySilenced()) return;
      if (this.tickPhase === "witness_seal" || this.tickPhase === "snark_prove") {
        this.playMerkleTick(this.tickCounter++);
      }
    }, 1150);
  }

  private stopTickScheduler(): void {
    if (this.tickTimerId !== null) {
      clearInterval(this.tickTimerId);
      this.tickTimerId = null;
    }
  }
}
