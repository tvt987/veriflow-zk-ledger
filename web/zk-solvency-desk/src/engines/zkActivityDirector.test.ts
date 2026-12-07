import { describe, expect, it } from "vitest";
import {
  ZK_ACTIVITY_PHASES,
  advanceZkActivityDirector,
  computeZkChoreographyFrame,
  createZkActivityDirectorState,
  getNextZkActivityPhase,
  getZkActivityPhaseMeta,
  selectZkActivityPhase,
  toggleZkActivityAutoCycle,
} from "./zkActivityDirector";

describe("zkActivityDirector", () => {
  it("defines 4 ordered bilingual phases with zero UI emojis and zero human-auditor labels", () => {
    expect(ZK_ACTIVITY_PHASES).toHaveLength(4);
    expect(ZK_ACTIVITY_PHASES.map((p) => p.id)).toEqual([
      "witness_seal",
      "snark_prove",
      "tamper_trap",
      "solvency_ok",
    ]);

    const emojiPattern = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    const humanAuditorPattern = /\bauditor\b|kiểm toán viên/i;
    for (const phase of ZK_ACTIVITY_PHASES) {
      expect(phase.enLabel.length).toBeGreaterThan(3);
      expect(phase.viLabel.length).toBeGreaterThan(3);
      expect(emojiPattern.test(phase.enLabel)).toBe(false);
      expect(emojiPattern.test(phase.viLabel)).toBe(false);
      expect(emojiPattern.test(phase.enCaption)).toBe(false);
      expect(emojiPattern.test(phase.viCaption)).toBe(false);
      expect(humanAuditorPattern.test(phase.enCaption)).toBe(false);
      expect(humanAuditorPattern.test(phase.viCaption)).toBe(false);
    }
  });

  it("initializes cleanly and allows manual phase selection and auto-cycle toggling", () => {
    const initial = createZkActivityDirectorState();
    expect(initial.activePhase).toBe("witness_seal");
    expect(initial.autoCycle).toBe(true);
    expect(initial.phaseElapsedSec).toBe(0);

    const pinned = selectZkActivityPhase(initial, "snark_prove", true);
    expect(pinned.activePhase).toBe("snark_prove");
    expect(pinned.autoCycle).toBe(false);
    expect(pinned.phaseElapsedSec).toBe(0);

    const resumed = toggleZkActivityAutoCycle(pinned);
    expect(resumed.autoCycle).toBe(true);

    const keptAuto = selectZkActivityPhase(resumed, "tamper_trap", false);
    expect(keptAuto.activePhase).toBe("tamper_trap");
    expect(keptAuto.autoCycle).toBe(true);
  });

  it("clamps dt spikes, respects isPaused, and cycles smoothly through all 4 phases", () => {
    let state = createZkActivityDirectorState("witness_seal", true);

    // Paused ticks do not advance state
    const paused = advanceZkActivityDirector(state, 0.04, true);
    expect(paused).toBe(state);

    // Large dt spike must be clamped to 0.05s
    const spiked = advanceZkActivityDirector(state, 10.0, false);
    expect(spiked.totalElapsedSec).toBeCloseTo(0.05, 6);
    expect(spiked.activePhase).toBe("witness_seal");

    // Step through an entire 4-phase cycle (4 * 6.5s = 26s => 520 ticks of 0.05s)
    const seen = new Set<string>([state.activePhase]);
    for (let i = 0; i < 530; i++) {
      state = advanceZkActivityDirector(state, 0.05, false);
      seen.add(state.activePhase);
    }

    expect(Array.from(seen)).toEqual([
      "witness_seal",
      "snark_prove",
      "tamper_trap",
      "solvency_ok",
    ]);
    expect(state.cycleCount).toBe(1);
    expect(state.activePhase).toBe("witness_seal");
    expect(getNextZkActivityPhase("solvency_ok")).toBe("witness_seal");
  });

  it("keeps pinned phase locked when autoCycle is false", () => {
    let state = selectZkActivityPhase(
      createZkActivityDirectorState(),
      "snark_prove",
      true
    );
    const meta = getZkActivityPhaseMeta("snark_prove");
    const steps = Math.ceil((meta.durationSec + 2) / 0.05);
    for (let i = 0; i < steps; i++) {
      state = advanceZkActivityDirector(state, 0.05, false);
    }
    expect(state.activePhase).toBe("snark_prove");
    expect(state.cycleCount).toBe(0);
  });

  it("computes phase-dominant optical verifier arm, Merkle-Seal press, and prover drone telemetry", () => {
    const f1 = computeZkChoreographyFrame(
      createZkActivityDirectorState("witness_seal", false)
    );
    expect(f1.witnessFlowIntensity).toBeGreaterThan(0.7);
    expect(f1.droneBlindingIntensity).toBeGreaterThan(0.8);
    expect(f1.opticalBeamIntensity).toBeGreaterThan(0.6);
    expect(f1.tamperAlertIntensity).toBe(0);
    expect(f1.tamperArcIntensity).toBe(0);
    expect(f1.consoleModeCode).toBe(0);
    expect(f1.droneMode).toBe("blind_leaves");

    const f2 = computeZkChoreographyFrame(
      createZkActivityDirectorState("snark_prove", false)
    );
    expect(f2.snarkBeamIntensity).toBeGreaterThan(0.8);
    expect(f2.opticalBeamIntensity).toBeGreaterThan(0.9);
    expect(f2.sealPressRingSpeed).toBeGreaterThan(2.0);
    expect(f2.consoleModeCode).toBe(1);
    expect(f2.droneMode).toBe("trace_snark");

    const f3 = computeZkChoreographyFrame(
      createZkActivityDirectorState("tamper_trap", false)
    );
    expect(f3.tamperAlertIntensity).toBeGreaterThan(0.8);
    expect(f3.tamperArcIntensity).toBeGreaterThan(0.8);
    expect(f3.sealPressRingSpeed).toBeLessThan(0);
    expect(f3.solvencyCrownIntensity).toBe(0);
    expect(f3.consoleModeCode).toBe(2);
    expect(f3.droneMode).toBe("intercept_tamper");

    const f4 = computeZkChoreographyFrame(
      createZkActivityDirectorState("solvency_ok", false)
    );
    expect(f4.solvencyCrownIntensity).toBeGreaterThan(0.8);
    expect(f4.verifierArmPathT).toBe(1.0);
    expect(f4.sealStampDepth).toBeGreaterThan(0.7);
    expect(f4.consoleModeCode).toBe(3);
    expect(f4.droneMode).toBe("crown_escort");

    // Live cryptographic fraud breach forces Tamper Trap visualization + crimson drone arcs
    const breachFrame = computeZkChoreographyFrame(
      createZkActivityDirectorState("solvency_ok", false),
      true
    );
    expect(breachFrame.phase).toBe("tamper_trap");
    expect(breachFrame.tamperAlertIntensity).toBeGreaterThan(0.8);
    expect(breachFrame.tamperArcIntensity).toBeGreaterThan(0.8);
    expect(breachFrame.droneMode).toBe("intercept_tamper");
    expect(breachFrame.consoleModeCode).toBe(2);
  });
});
