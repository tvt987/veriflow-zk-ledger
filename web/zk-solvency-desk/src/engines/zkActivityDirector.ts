export type ZkActivityPhaseId =
  | "witness_seal"
  | "snark_prove"
  | "tamper_trap"
  | "solvency_ok";

export type ZkDroneMode =
  | "orbit_capsule"
  | "trace_snark"
  | "lock_tamper"
  | "crown_escort";

export interface ZkActivityPhaseMeta {
  readonly id: ZkActivityPhaseId;
  readonly stepNumber: 1 | 2 | 3 | 4;
  readonly code: string;
  readonly enLabel: string;
  readonly viLabel: string;
  readonly enCaption: string;
  readonly viCaption: string;
  readonly statusBadgeEn: string;
  readonly statusBadgeVi: string;
  readonly accentHex: string;
  readonly durationSec: number;
}

export const ZK_ACTIVITY_PHASES: readonly ZkActivityPhaseMeta[] = [
  {
    id: "witness_seal",
    stepNumber: 1,
    code: "01",
    enLabel: "Witness Seal",
    viLabel: "Niêm Phong Chứng Cứ Mù",
    enCaption:
      "Opaque witness orbs enter Merkle leaves while auditor inspects zero-knowledge inputs",
    viCaption:
      "Cầu chứng cứ mù nạp vào các lá Merkle trong khi kiểm toán viên rà soát đầu vào ZK",
    statusBadgeEn: "0 LEAK SEALED",
    statusBadgeVi: "NIÊM PHONG MÙ",
    accentHex: "#38bdf8",
    durationSec: 6.5,
  },
  {
    id: "snark_prove",
    stepNumber: 2,
    code: "02",
    enLabel: "SNARK Prove",
    viLabel: "Sinh Bằng Chứng SNARK",
    enCaption:
      "Golden-cyan Groth16/PLONK proof beams climb Merkle branches cleanly up to Sovereign Root",
    viCaption:
      "Tia bằng chứng Groth16/PLONK vàng-lam leo dọc cây Merkle hợp nhất về Gốc Chủ Quyền",
    statusBadgeEn: "GROTH16 · 192 B",
    statusBadgeVi: "GROTH16 · 192 B",
    accentHex: "#f59e0b",
    durationSec: 6.5,
  },
  {
    id: "tamper_trap",
    stepNumber: 3,
    code: "03",
    enLabel: "Tamper Trap",
    viLabel: "Bắt Gọn Giả Mạo Sổ Cái",
    enCaption:
      "Crimson forged leaf triggers instant amber Merkle-mismatch laser sweep catching tampering in <2ms",
    viCaption:
      "Lá giả mạo đỏ kích hoạt tia laser hổ phách lệch băm Merkle bắt gọn gian lận dưới 2ms",
    statusBadgeEn: "CAUGHT <2MS",
    statusBadgeVi: "BẮT GỌN <2MS",
    accentHex: "#ef4444",
    durationSec: 6.5,
  },
  {
    id: "solvency_ok",
    stepNumber: 4,
    code: "04",
    enLabel: "Solvency OK",
    viLabel: "Xác Minh Khả Năng Thanh Toán",
    enCaption:
      "Emerald mathematical solvency crown locks vault & console with 0 client data leaked",
    viCaption:
      "Vương miện toán học ngọc lục bảo khóa xác nhận đủ thanh toán với 0 dữ liệu bị rò rỉ",
    statusBadgeEn: "0 DATA LEAKED",
    statusBadgeVi: "0 RÒ RỈ DỮ LIỆU",
    accentHex: "#10b981",
    durationSec: 6.5,
  },
] as const;

const PHASE_INDEX_MAP: Record<ZkActivityPhaseId, number> = {
  witness_seal: 0,
  snark_prove: 1,
  tamper_trap: 2,
  solvency_ok: 3,
};

export interface ZkActivityDirectorState {
  readonly activePhase: ZkActivityPhaseId;
  readonly autoCycle: boolean;
  readonly phaseElapsedSec: number;
  readonly totalElapsedSec: number;
  readonly cycleCount: number;
}

export interface ZkChoreographyFrame {
  readonly phase: ZkActivityPhaseId;
  readonly phaseProgress: number;
  readonly witnessFlowIntensity: number;
  readonly snarkBeamIntensity: number;
  readonly tamperAlertIntensity: number;
  readonly solvencyCrownIntensity: number;
  readonly auditorKeyLift: number;
  readonly auditorHeadYawTarget: number;
  readonly consoleModeCode: 0 | 1 | 2 | 3;
  readonly droneMode: ZkDroneMode;
}

export function getZkActivityPhaseMeta(phase: ZkActivityPhaseId): ZkActivityPhaseMeta {
  return ZK_ACTIVITY_PHASES[PHASE_INDEX_MAP[phase]];
}

export function getNextZkActivityPhase(phase: ZkActivityPhaseId): ZkActivityPhaseId {
  const idx = PHASE_INDEX_MAP[phase];
  return ZK_ACTIVITY_PHASES[(idx + 1) % ZK_ACTIVITY_PHASES.length].id;
}

export function createZkActivityDirectorState(
  initialPhase: ZkActivityPhaseId = "witness_seal",
  autoCycle = true
): ZkActivityDirectorState {
  return {
    activePhase: initialPhase,
    autoCycle,
    phaseElapsedSec: 0,
    totalElapsedSec: 0,
    cycleCount: 0,
  };
}

export function selectZkActivityPhase(
  state: ZkActivityDirectorState,
  phase: ZkActivityPhaseId,
  disableAutoCycle = true
): ZkActivityDirectorState {
  return {
    ...state,
    activePhase: phase,
    autoCycle: disableAutoCycle ? false : state.autoCycle,
    phaseElapsedSec: 0,
  };
}

export function toggleZkActivityAutoCycle(
  state: ZkActivityDirectorState
): ZkActivityDirectorState {
  return {
    ...state,
    autoCycle: !state.autoCycle,
  };
}

export function advanceZkActivityDirector(
  state: ZkActivityDirectorState,
  dtSec: number,
  isPaused = false
): ZkActivityDirectorState {
  if (isPaused || !Number.isFinite(dtSec) || dtSec <= 0) {
    return state;
  }
  const safeDt = Math.min(0.05, Math.max(0, dtSec));
  const nextTotal = state.totalElapsedSec + safeDt;
  const meta = getZkActivityPhaseMeta(state.activePhase);
  let nextElapsed = state.phaseElapsedSec + safeDt;
  let nextPhase = state.activePhase;
  let nextCycles = state.cycleCount;

  if (state.autoCycle && nextElapsed >= meta.durationSec) {
    nextElapsed = nextElapsed - meta.durationSec;
    if (nextPhase === "solvency_ok") {
      nextCycles += 1;
    }
    nextPhase = getNextZkActivityPhase(nextPhase);
  } else if (!state.autoCycle && nextElapsed > meta.durationSec) {
    nextElapsed = nextElapsed % meta.durationSec;
  }

  return {
    ...state,
    activePhase: nextPhase,
    phaseElapsedSec: nextElapsed,
    totalElapsedSec: nextTotal,
    cycleCount: nextCycles,
  };
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function computeZkChoreographyFrame(
  state: ZkActivityDirectorState,
  breachOverride = false
): ZkChoreographyFrame {
  const effectivePhase: ZkActivityPhaseId = breachOverride
    ? "tamper_trap"
    : state.activePhase;
  const meta = getZkActivityPhaseMeta(effectivePhase);
  const progress = clamp01(state.phaseElapsedSec / Math.max(0.001, meta.durationSec));
  const rampIn = clamp01(progress * 4.5);

  switch (effectivePhase) {
    case "witness_seal":
      return {
        phase: effectivePhase,
        phaseProgress: progress,
        witnessFlowIntensity: 0.72 + 0.28 * rampIn,
        snarkBeamIntensity: 0.14,
        tamperAlertIntensity: 0.0,
        solvencyCrownIntensity: 0.12,
        auditorKeyLift: 0.28 + 0.12 * Math.sin(state.totalElapsedSec * 2.2),
        auditorHeadYawTarget: 0.12,
        consoleModeCode: 0,
        droneMode: "orbit_capsule",
      };
    case "snark_prove":
      return {
        phase: effectivePhase,
        phaseProgress: progress,
        witnessFlowIntensity: 0.32,
        snarkBeamIntensity: 0.85 + 0.15 * rampIn,
        tamperAlertIntensity: 0.0,
        solvencyCrownIntensity: 0.26 + 0.18 * progress,
        auditorKeyLift: 0.72 + 0.14 * Math.sin(state.totalElapsedSec * 3.1),
        auditorHeadYawTarget: -0.22,
        consoleModeCode: 1,
        droneMode: "trace_snark",
      };
    case "tamper_trap":
      return {
        phase: effectivePhase,
        phaseProgress: progress,
        witnessFlowIntensity: 0.08,
        snarkBeamIntensity: 0.12,
        tamperAlertIntensity: 0.86 + 0.14 * rampIn,
        solvencyCrownIntensity: 0.0,
        auditorKeyLift: 0.62,
        auditorHeadYawTarget: -0.34,
        consoleModeCode: 2,
        droneMode: "lock_tamper",
      };
    case "solvency_ok":
      return {
        phase: effectivePhase,
        phaseProgress: progress,
        witnessFlowIntensity: 0.24,
        snarkBeamIntensity: 0.42,
        tamperAlertIntensity: 0.0,
        solvencyCrownIntensity: 0.88 + 0.12 * rampIn,
        auditorKeyLift: 0.86 + 0.1 * Math.sin(state.totalElapsedSec * 2.4),
        auditorHeadYawTarget: -0.08,
        consoleModeCode: 3,
        droneMode: "crown_escort",
      };
  }
}
