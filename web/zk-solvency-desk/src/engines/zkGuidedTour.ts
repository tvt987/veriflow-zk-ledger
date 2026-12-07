import type { ZkActivityPhaseId } from "./zkActivityDirector";

export type ZkTourStopId =
  | "verifier_arm_console"
  | "poseidon_pyramid"
  | "groth16_lens"
  | "vault_overview";

export interface ZkSphericalCameraPose {
  readonly targetX: number;
  readonly targetY: number;
  readonly targetZ: number;
  readonly yaw: number;
  readonly elevation: number;
  readonly radius: number;
}

export interface ZkGuidedTourStop {
  readonly id: ZkTourStopId;
  readonly index: 0 | 1 | 2 | 3;
  readonly code: "01" | "02" | "03" | "04";
  readonly enTitle: string;
  readonly viTitle: string;
  readonly enSubtitle: string;
  readonly viSubtitle: string;
  readonly recommendedPhase: ZkActivityPhaseId;
  readonly pose: ZkSphericalCameraPose;
  readonly glideSec: number;
  readonly dwellSec: number;
}

export const ZK_GUIDED_TOUR_STOPS: readonly ZkGuidedTourStop[] = [
  {
    id: "verifier_arm_console",
    index: 0,
    code: "01",
    enTitle: "01 Groth16 Optical Verifier Arm & Proof Console",
    viTitle: "01 Cánh Tay Quang Học Groth16 & Bàn Điều Khiển",
    enSubtitle:
      "Swiss horological brass-and-obsidian optical lens arm, rotating Merkle-Seal press & live Groth16 proof console",
    viSubtitle:
      "Cánh tay thấu kính đồng-obsidian Thụy Sĩ, máy dập dấu Merkle quay & bàn xác minh Groth16",
    recommendedPhase: "snark_prove",
    pose: {
      targetX: 4.08,
      targetY: 2.02,
      targetZ: 0.16,
      yaw: 0.65,
      elevation: 0.24,
      radius: 7.45,
    },
    glideSec: 1.15,
    dwellSec: 5.6,
  },
  {
    id: "poseidon_pyramid",
    index: 1,
    code: "02",
    enTitle: "02 Poseidon Merkle-Sum Core & Prover Drones",
    viTitle: "02 Lõi Merkle-Sum Poseidon & Cặp Drone Chứng Minh",
    enSubtitle:
      "16 brushed-platinum pedestals, opaque witness capsule & dual faceted quad-ring prover drones blinding Pedersen leaves",
    viSubtitle:
      "16 bệ bạch kim định chế, khoang chứng cứ mù & cặp drone tinh thể 4 vòng chiếu tia làm mù lá Pedersen",
    recommendedPhase: "witness_seal",
    pose: {
      targetX: -0.35,
      targetY: 2.15,
      targetZ: 0.65,
      yaw: -0.36,
      elevation: 0.34,
      radius: 11.5,
    },
    glideSec: 1.85,
    dwellSec: 5.8,
  },
  {
    id: "groth16_lens",
    index: 2,
    code: "03",
    enTitle: "03 Groth16 Pairing Rings & Inclusion Path",
    viTitle: "03 Vòng Ghép Cặp Groth16 & Đường Dẫn O(log N)",
    enSubtitle:
      "192-byte Groth16 toroidal pairing rings, emerald optical lock beam, climbing O(log N) hash pulses & solvency crown",
    viSubtitle:
      "Vòng ghép cặp Groth16 192 byte, tia quang học khóa nhánh O(log N) & vương miện thanh toán",
    recommendedPhase: "snark_prove",
    pose: {
      targetX: 0.0,
      targetY: 4.12,
      targetZ: 0.0,
      yaw: 0.42,
      elevation: 0.26,
      radius: 8.6,
    },
    glideSec: 1.85,
    dwellSec: 5.8,
  },
  {
    id: "vault_overview",
    index: 3,
    code: "04",
    enTitle: "04 Full ZK Solvency Vault Overview",
    viTitle: "04 Toàn Cảnh Hầm Mật Mã Thanh Toán ZK",
    enSubtitle:
      "Complete subterranean Zurich bullion chamber with Groth16 optical verifier arm, dual prover drones, witness capsule & crown",
    viSubtitle:
      "Toàn cảnh hầm mật mã Zurich với cánh tay quang học Groth16, cặp drone chứng minh, khoang chứng cứ & vương miện",
    recommendedPhase: "solvency_ok",
    pose: {
      targetX: 0.35,
      targetY: 2.55,
      targetZ: 0.1,
      yaw: 0.64,
      elevation: 0.43,
      radius: 15.8,
    },
    glideSec: 1.95,
    dwellSec: 6.0,
  },
] as const;

export interface ZkGuidedTourState {
  readonly active: boolean;
  readonly stopIndex: 0 | 1 | 2 | 3;
  readonly stage: "gliding" | "dwelling";
  readonly stageElapsedSec: number;
  readonly fromPose: ZkSphericalCameraPose;
  readonly totalElapsedSec: number;
  readonly completedLoops: number;
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/**
 * C2-continuous quintic smootherstep (Ken Perlin):
 * f(0)=0, f(1)=1, f'(0)=f'(1)=0, f''(0)=f''(1)=0 — zero acceleration jerk on camera glides.
 */
export function c2Smoothstep(t: number): number {
  if (!Number.isFinite(t) || t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Shortest-arc angular interpolation in radians (-PI..+PI wrap).
 */
export function lerpAngleShortest(fromRad: number, toRad: number, t: number): number {
  const twoPi = Math.PI * 2;
  let delta = ((toRad - fromRad) % twoPi + twoPi + Math.PI) % twoPi - Math.PI;
  if (delta < -Math.PI) delta += twoPi;
  return fromRad + delta * t;
}

export function sphericalPoseToCartesian(
  pose: ZkSphericalCameraPose,
  outPos: Vec3Like,
  outTarget: Vec3Like
): void {
  const cosElev = Math.cos(pose.elevation);
  outTarget.x = pose.targetX;
  outTarget.y = pose.targetY;
  outTarget.z = pose.targetZ;
  outPos.x = pose.targetX + Math.sin(pose.yaw) * cosElev * pose.radius;
  outPos.y = pose.targetY + Math.sin(pose.elevation) * pose.radius;
  outPos.z = pose.targetZ + Math.cos(pose.yaw) * cosElev * pose.radius;
}

export function cartesianToSphericalPose(
  camPos: Readonly<Vec3Like>,
  target: Readonly<Vec3Like>
): ZkSphericalCameraPose {
  const dx = camPos.x - target.x;
  const dy = camPos.y - target.y;
  const dz = camPos.z - target.z;
  const radius = Math.max(2.0, Math.hypot(dx, dy, dz));
  const clampedSin = Math.max(-0.98, Math.min(0.98, dy / radius));
  const elevation = Math.asin(clampedSin);
  const yaw = Math.atan2(dx, dz);
  return {
    targetX: target.x,
    targetY: target.y,
    targetZ: target.z,
    yaw,
    elevation,
    radius,
  };
}

export function createIdleZkGuidedTourState(): ZkGuidedTourState {
  return {
    active: false,
    stopIndex: 0,
    stage: "dwelling",
    stageElapsedSec: 0,
    fromPose: ZK_GUIDED_TOUR_STOPS[3].pose,
    totalElapsedSec: 0,
    completedLoops: 0,
  };
}

export function getZkGuidedTourStop(stopIndex: number): ZkGuidedTourStop {
  const idx =
    ((Math.trunc(stopIndex) % ZK_GUIDED_TOUR_STOPS.length) + ZK_GUIDED_TOUR_STOPS.length) %
    ZK_GUIDED_TOUR_STOPS.length;
  return ZK_GUIDED_TOUR_STOPS[idx];
}

export function startZkGuidedTour(
  currentCamPos: Readonly<Vec3Like>,
  currentTarget: Readonly<Vec3Like>,
  startIndex: 0 | 1 | 2 | 3 = 0
): ZkGuidedTourState {
  const fromPose = cartesianToSphericalPose(currentCamPos, currentTarget);
  return {
    active: true,
    stopIndex: startIndex,
    stage: "gliding",
    stageElapsedSec: 0,
    fromPose,
    totalElapsedSec: 0,
    completedLoops: 0,
  };
}

export function jumpToZkGuidedTourStop(
  state: ZkGuidedTourState,
  currentCamPos: Readonly<Vec3Like>,
  currentTarget: Readonly<Vec3Like>,
  nextIndex: 0 | 1 | 2 | 3
): ZkGuidedTourState {
  const fromPose = cartesianToSphericalPose(currentCamPos, currentTarget);
  return {
    ...state,
    active: true,
    stopIndex: nextIndex,
    stage: "gliding",
    stageElapsedSec: 0,
    fromPose,
  };
}

export function cancelZkGuidedTour(state: ZkGuidedTourState): ZkGuidedTourState {
  if (!state.active) return state;
  return {
    ...state,
    active: false,
  };
}

export interface ZkGuidedTourAdvanceResult {
  readonly state: ZkGuidedTourState;
  readonly stopChanged: boolean;
  readonly activeStop: ZkGuidedTourStop;
}

/**
 * Advance guided tour timeline using bounded delta (safe against tab-switch spikes while
 * remaining wall-clock accurate even on paced SwiftShader frames).
 */
export function advanceZkGuidedTour(
  state: ZkGuidedTourState,
  dtSec: number,
  isPaused = false
): ZkGuidedTourAdvanceResult {
  const currentStop = getZkGuidedTourStop(state.stopIndex);
  if (!state.active || isPaused || !Number.isFinite(dtSec) || dtSec <= 0) {
    return { state, stopChanged: false, activeStop: currentStop };
  }

  const safeDt = Math.min(0.16, Math.max(0, dtSec));
  let stage = state.stage;
  let stageElapsed = state.stageElapsedSec + safeDt;
  let stopIndex = state.stopIndex;
  let fromPose = state.fromPose;
  let completedLoops = state.completedLoops;
  let stopChanged = false;

  if (stage === "gliding" && stageElapsed >= currentStop.glideSec) {
    stage = "dwelling";
    stageElapsed = stageElapsed - currentStop.glideSec;
    fromPose = currentStop.pose;
  }

  const activeStopNow = getZkGuidedTourStop(stopIndex);
  if (stage === "dwelling" && stageElapsed >= activeStopNow.dwellSec) {
    stageElapsed = stageElapsed - activeStopNow.dwellSec;
    fromPose = activeStopNow.pose;
    const nextIdx = ((stopIndex + 1) % ZK_GUIDED_TOUR_STOPS.length) as 0 | 1 | 2 | 3;
    if (nextIdx === 0) {
      completedLoops += 1;
    }
    stopIndex = nextIdx;
    stage = "gliding";
    stopChanged = true;
  }

  const nextState: ZkGuidedTourState = {
    active: true,
    stopIndex,
    stage,
    stageElapsedSec: stageElapsed,
    fromPose,
    totalElapsedSec: state.totalElapsedSec + safeDt,
    completedLoops,
  };

  return {
    state: nextState,
    stopChanged,
    activeStop: getZkGuidedTourStop(stopIndex),
  };
}

/**
 * Zero-allocation camera pose evaluator for the rAF animation loop.
 * Smoothly interpolates spherical coordinates + lookAt target via C2 smoothstep,
 * adding a subtle organic floating micro-drift during dwell so the vault feels alive.
 */
export function evaluateZkGuidedTourPose(
  state: ZkGuidedTourState,
  outPos: Vec3Like,
  outTarget: Vec3Like
): void {
  const stop = getZkGuidedTourStop(state.stopIndex);
  const to = stop.pose;

  let targetX = to.targetX;
  let targetY = to.targetY;
  let targetZ = to.targetZ;
  let yaw = to.yaw;
  let elevation = to.elevation;
  let radius = to.radius;

  if (state.stage === "gliding") {
    const rawT = stop.glideSec > 0 ? state.stageElapsedSec / stop.glideSec : 1;
    const ease = c2Smoothstep(rawT);
    const from = state.fromPose;
    targetX = from.targetX + (to.targetX - from.targetX) * ease;
    targetY = from.targetY + (to.targetY - from.targetY) * ease;
    targetZ = from.targetZ + (to.targetZ - from.targetZ) * ease;
    yaw = lerpAngleShortest(from.yaw, to.yaw, ease);
    elevation = from.elevation + (to.elevation - from.elevation) * ease;
    radius = from.radius + (to.radius - from.radius) * ease;
  } else {
    // Subtle calm cinema breathing drift during dwell (zero jerk, starts smoothly from 0)
    const dwellFade = c2Smoothstep(Math.min(1, state.stageElapsedSec / 0.8));
    const driftYaw = Math.sin(state.stageElapsedSec * 0.42) * 0.075 * dwellFade;
    const driftElev = Math.sin(state.stageElapsedSec * 0.28) * 0.014 * dwellFade;
    yaw = to.yaw + driftYaw;
    elevation = Math.max(0.08, Math.min(1.15, to.elevation + driftElev));
  }

  const cosElev = Math.cos(elevation);
  outTarget.x = targetX;
  outTarget.y = targetY;
  outTarget.z = targetZ;
  outPos.x = targetX + Math.sin(yaw) * cosElev * radius;
  outPos.y = Math.max(1.25, targetY + Math.sin(elevation) * radius);
  outPos.z = targetZ + Math.cos(yaw) * cosElev * radius;
}
