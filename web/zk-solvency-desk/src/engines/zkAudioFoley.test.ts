import { describe, expect, it, vi } from "vitest";
import {
  AudioContextLike,
  AudioNodeLike,
  AudioParamLike,
  ZkVaultAudioFoley,
} from "./zkAudioFoley";

function createMockAudioContext() {
  let state: "running" | "suspended" | "closed" = "running";
  let oscCount = 0;
  let filterCount = 0;
  let gainCount = 0;
  let bufferSourceCount = 0;

  const newParam = (initial = 0): AudioParamLike => {
    const p: AudioParamLike = {
      value: initial,
      setValueAtTime: vi.fn((v: number) => {
        p.value = v;
      }),
      linearRampToValueAtTime: vi.fn((v: number) => {
        p.value = v;
      }),
      exponentialRampToValueAtTime: vi.fn((v: number) => {
        p.value = v;
      }),
      cancelScheduledValues: vi.fn(),
    };
    return p;
  };

  const destination: AudioNodeLike = { connect: vi.fn() };
  const suspendSpy = vi.fn(() => {
    state = "suspended";
  });
  const resumeSpy = vi.fn(() => {
    state = "running";
  });
  const closeSpy = vi.fn(() => {
    state = "closed";
  });

  const ctx: AudioContextLike = {
    get state() {
      return state;
    },
    currentTime: 1.25,
    sampleRate: 24000,
    destination,
    createGain() {
      gainCount += 1;
      return {
        gain: newParam(0.1),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
    },
    createOscillator() {
      oscCount += 1;
      return {
        type: "sine",
        frequency: newParam(440),
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
    },
    createBiquadFilter() {
      filterCount += 1;
      return {
        type: "lowpass",
        frequency: newParam(300),
        Q: newParam(1),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
    },
    createBuffer(_channels: number, length: number) {
      const arr = new Float32Array(length);
      return {
        getChannelData: () => arr,
      };
    },
    createBufferSource() {
      bufferSourceCount += 1;
      return {
        buffer: null,
        loop: false,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
    },
    suspend: suspendSpy,
    resume: resumeSpy,
    close: closeSpy,
  };

  return {
    ctx,
    suspendSpy,
    resumeSpy,
    closeSpy,
    getCounts: () => ({ oscCount, filterCount, gainCount, bufferSourceCount }),
  };
}

describe("Wave 19G — ZkVaultAudioFoley (Opt-In Procedural Web Audio)", () => {
  it("starts muted by default and creates ZERO AudioContext until user explicitly opts in", () => {
    const factorySpy = vi.fn(() => createMockAudioContext().ctx);
    const foley = new ZkVaultAudioFoley({ audioContextFactory: factorySpy });

    const snap = foley.getSnapshot();
    expect(snap.enabled).toBe(false);
    expect(snap.silenced).toBe(true);
    expect(snap.contextCreated).toBe(false);
    expect(factorySpy).not.toHaveBeenCalled();

    // Calling cues while muted creates zero AudioContext
    foley.playMerkleTick(3);
    foley.playGroth16Shimmer();
    foley.playTamperAlert();
    foley.playSolvencyVerifiedChord();
    foley.onPhaseTransition("solvency_ok", false);
    expect(factorySpy).not.toHaveBeenCalled();

    foley.dispose();
  });

  it("lazily constructs chamber bed on opt-in and synthesizes ZK foley cues cleanly", () => {
    const mock = createMockAudioContext();
    const factorySpy = vi.fn(() => mock.ctx);
    const foley = new ZkVaultAudioFoley({ audioContextFactory: factorySpy });

    expect(foley.toggle()).toBe(true);
    expect(factorySpy).toHaveBeenCalledTimes(1);
    expect(foley.getSnapshot().enabled).toBe(true);
    expect(foley.getSnapshot().contextCreated).toBe(true);

    const afterBed = mock.getCounts();
    // 3 chamber bed oscillators + 1 LFO + 1 immediate confirmation Merkle tick = 5 oscillators + 1 air buffer
    expect(afterBed.oscCount).toBeGreaterThanOrEqual(5);
    expect(afterBed.bufferSourceCount).toBe(1);

    foley.onPhaseTransition("snark_prove", false);
    const afterShimmer = mock.getCounts();
    expect(afterShimmer.oscCount).toBe(afterBed.oscCount + 4);

    foley.onPhaseTransition("solvency_ok", false);
    const afterChord = mock.getCounts();
    expect(afterChord.oscCount).toBe(afterShimmer.oscCount + 5);

    foley.onPhaseTransition("tamper_trap", true);
    const afterTamper = mock.getCounts();
    expect(afterTamper.oscCount).toBe(afterChord.oscCount + 2);

    foley.playTourStopCue(2);
    expect(mock.getCounts().oscCount).toBe(afterTamper.oscCount + 2);

    foley.dispose();
    expect(mock.closeSpy).toHaveBeenCalledTimes(1);
    expect(foley.getSnapshot().disposed).toBe(true);
  });

  it("auto-silences immediately on hidden, tvt:pause-bg-webgl, docs open, and resumes only when all gates clear", () => {
    const mock = createMockAudioContext();
    const foley = new ZkVaultAudioFoley({ audioContextFactory: () => mock.ctx });

    foley.setEnabled(true);
    expect(foley.isEffectivelySilenced()).toBe(false);

    // Trigger Docs open -> immediately silenced + suspended
    foley.setSilenceReason("docs", true);
    expect(foley.isEffectivelySilenced()).toBe(true);
    expect(mock.suspendSpy).toHaveBeenCalledTimes(1);

    // Also trigger tvt:pause-bg-webgl + document.hidden
    foley.setSilenceReason("bg_pause", true);
    foley.setSilenceReason("hidden", true);
    const countWhileSilenced = mock.getCounts().oscCount;
    foley.playMerkleTick(1);
    foley.playSolvencyVerifiedChord();
    expect(mock.getCounts().oscCount).toBe(countWhileSilenced);

    // Clearing only docs while hidden + bg_pause are still active keeps audio silenced
    foley.setSilenceReason("docs", false);
    expect(foley.isEffectivelySilenced()).toBe(true);
    expect(mock.resumeSpy).not.toHaveBeenCalled();

    // Clearing all silence reasons cleanly resumes AudioContext
    foley.setSilenceReason("bg_pause", false);
    foley.setSilenceReason("hidden", false);
    expect(foley.isEffectivelySilenced()).toBe(false);
    expect(mock.resumeSpy).toHaveBeenCalledTimes(1);

    foley.dispose();
  });

  it("falls back safely as a no-op when Web Audio AudioContext is absent", () => {
    const foley = new ZkVaultAudioFoley({ audioContextFactory: () => null });

    expect(foley.setEnabled(true)).toBe(false);
    expect(foley.getSnapshot().supported).toBe(false);
    expect(foley.getSnapshot().contextCreated).toBe(false);
    expect(() => {
      foley.playMerkleTick(0);
      foley.playGroth16Shimmer();
      foley.playSolvencyVerifiedChord();
      foley.setSilenceReason("docs", true);
      foley.dispose();
    }).not.toThrow();
  });
});
