import { describe, expect, it } from "vitest";
import {
  ZK_GUIDED_TOUR_STOPS,
  advanceZkGuidedTour,
  c2Smoothstep,
  cancelZkGuidedTour,
  cartesianToSphericalPose,
  createIdleZkGuidedTourState,
  evaluateZkGuidedTourPose,
  getZkGuidedTourStop,
  jumpToZkGuidedTourStop,
  lerpAngleShortest,
  sphericalPoseToCartesian,
  startZkGuidedTour,
} from "./zkGuidedTour";

const FORBIDDEN_EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;

describe("Wave 19G — zkGuidedTour (4-Stop Guided Cinematic Camera Tour)", () => {
  it("defines 4 bespoke bilingual stops framing non-human vault machinery with zero UI emojis", () => {
    expect(ZK_GUIDED_TOUR_STOPS).toHaveLength(4);
    expect(ZK_GUIDED_TOUR_STOPS.map((s) => s.code)).toEqual(["01", "02", "03", "04"]);
    expect(ZK_GUIDED_TOUR_STOPS[0].id).toBe("verifier_arm_console");
    expect(ZK_GUIDED_TOUR_STOPS[0].enTitle).toContain("Groth16 Optical Verifier Arm");
    expect(ZK_GUIDED_TOUR_STOPS[0].viTitle).toContain("Cánh Tay Quang Học Groth16");

    const humanAuditorRe = /\bauditor\b|kiểm toán viên/i;
    for (const stop of ZK_GUIDED_TOUR_STOPS) {
      expect(stop.enTitle.length).toBeGreaterThan(8);
      expect(stop.viTitle.length).toBeGreaterThan(8);
      expect(FORBIDDEN_EMOJI_RE.test(stop.enTitle)).toBe(false);
      expect(FORBIDDEN_EMOJI_RE.test(stop.viTitle)).toBe(false);
      expect(FORBIDDEN_EMOJI_RE.test(stop.enSubtitle)).toBe(false);
      expect(FORBIDDEN_EMOJI_RE.test(stop.viSubtitle)).toBe(false);
      expect(humanAuditorRe.test(stop.enTitle)).toBe(false);
      expect(humanAuditorRe.test(stop.viTitle)).toBe(false);
      expect(humanAuditorRe.test(stop.enSubtitle)).toBe(false);
      expect(humanAuditorRe.test(stop.viSubtitle)).toBe(false);
      expect(stop.pose.radius).toBeGreaterThan(3);
      expect(stop.glideSec).toBeGreaterThan(0.5);
      expect(stop.dwellSec).toBeGreaterThan(2.0);
    }
  });

  it("satisfies C2 smoothstep boundary, symmetry, and monotonicity invariants", () => {
    expect(c2Smoothstep(-0.5)).toBe(0);
    expect(c2Smoothstep(0)).toBe(0);
    expect(c2Smoothstep(0.5)).toBeCloseTo(0.5, 6);
    expect(c2Smoothstep(1)).toBe(1);
    expect(c2Smoothstep(2.0)).toBe(1);
    expect(c2Smoothstep(Number.NaN)).toBe(0);

    // Monotonically increasing & symmetric f(1-t) = 1 - f(t)
    let prev = 0;
    for (let i = 1; i <= 20; i++) {
      const t = i / 20;
      const v = c2Smoothstep(t);
      expect(v).toBeGreaterThanOrEqual(prev);
      expect(c2Smoothstep(1 - t)).toBeCloseTo(1 - v, 6);
      prev = v;
    }

    // Zero slope near t=0 and t=1 (C2 smoothness: f'(0)=f''(0)=0)
    expect(c2Smoothstep(0.01)).toBeLessThan(0.0001);
    expect(1 - c2Smoothstep(0.99)).toBeLessThan(0.0001);
  });

  it("interpolates angles across the +/-PI seam via shortest arc", () => {
    const midAcrossSeam = lerpAngleShortest(Math.PI - 0.1, -Math.PI + 0.1, 0.5);
    expect(Math.abs(Math.abs(midAcrossSeam) - Math.PI)).toBeLessThan(1e-5);

    const quarter = lerpAngleShortest(0, Math.PI / 2, 0.5);
    expect(quarter).toBeCloseTo(Math.PI / 4, 6);
  });

  it("round-trips spherical and Cartesian camera poses accurately", () => {
    const pos = { x: 0, y: 0, z: 0 };
    const target = { x: 0, y: 0, z: 0 };

    for (const stop of ZK_GUIDED_TOUR_STOPS) {
      sphericalPoseToCartesian(stop.pose, pos, target);
      const recovered = cartesianToSphericalPose(pos, target);
      expect(recovered.targetX).toBeCloseTo(stop.pose.targetX, 5);
      expect(recovered.targetY).toBeCloseTo(stop.pose.targetY, 5);
      expect(recovered.targetZ).toBeCloseTo(stop.pose.targetZ, 5);
      expect(recovered.radius).toBeCloseTo(stop.pose.radius, 5);
      expect(recovered.elevation).toBeCloseTo(stop.pose.elevation, 5);
      expect(recovered.yaw).toBeCloseTo(stop.pose.yaw, 5);
    }
  });

  it("glides smoothly across all 4 stops, supports jump & manual cancel, and clamps dt spikes", () => {
    const idle = createIdleZkGuidedTourState();
    expect(idle.active).toBe(false);

    // Idle tour does not advance
    const idleStep = advanceZkGuidedTour(idle, 0.1, false);
    expect(idleStep.state).toBe(idle);

    // Start tour from current live camera position
    let tour = startZkGuidedTour({ x: 9.2, y: 7.4, z: 10.6 }, { x: 0, y: 2.5, z: 0 }, 0);
    expect(tour.active).toBe(true);
    expect(tour.stopIndex).toBe(0);
    expect(tour.stage).toBe("gliding");

    // Paused ticks do not advance tour
    const pausedRes = advanceZkGuidedTour(tour, 0.05, true);
    expect(pausedRes.state).toBe(tour);

    // Huge dt spike is safely clamped to 0.16s
    const spiked = advanceZkGuidedTour(tour, 25.0, false);
    expect(spiked.state.totalElapsedSec).toBeCloseTo(0.16, 6);

    // Step through an entire 4-stop cycle
    const visitedStops = new Set<number>([tour.stopIndex]);
    const outPos = { x: 0, y: 0, z: 0 };
    const outTarget = { x: 0, y: 0, z: 0 };

    for (let i = 0; i < 650; i++) {
      const res = advanceZkGuidedTour(tour, 0.05, false);
      tour = res.state;
      visitedStops.add(tour.stopIndex);
      evaluateZkGuidedTourPose(tour, outPos, outTarget);
      expect(Number.isFinite(outPos.x)).toBe(true);
      expect(Number.isFinite(outPos.y)).toBe(true);
      expect(outPos.y).toBeGreaterThanOrEqual(1.25);
      expect(Number.isFinite(outPos.z)).toBe(true);
    }

    expect(Array.from(visitedStops).sort()).toEqual([0, 1, 2, 3]);
    expect(tour.completedLoops).toBeGreaterThanOrEqual(1);

    // Direct jump to stop 03 (index 2)
    const jumped = jumpToZkGuidedTourStop(tour, outPos, outTarget, 2);
    expect(jumped.active).toBe(true);
    expect(jumped.stopIndex).toBe(2);
    expect(jumped.stage).toBe("gliding");
    expect(getZkGuidedTourStop(jumped.stopIndex).id).toBe("groth16_lens");

    // Graceful cancellation on manual drag/wheel
    const cancelled = cancelZkGuidedTour(jumped);
    expect(cancelled.active).toBe(false);
    expect(cancelZkGuidedTour(cancelled)).toBe(cancelled);
  });
});
