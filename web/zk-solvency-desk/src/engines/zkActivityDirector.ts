export type ZkActivityPhaseId =
  | "witness_seal"
  | "snark_prove"
  | "tamper_trap"
  | "solvency_ok";

export type ZkDroneMode =
  | "blind_leaves"
  | "trace_snark"
  | "intercept_tamper"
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
      "Dual crystalline prover drones project witness-blinding beams onto Pedersen leaves while the Groth16 optical arm aligns on L0 -> Root",
    viCaption:
      "Cặp drone chứng minh tinh thể chiếu tia làm mù nhân chứng vào các lá Pedersen khi cánh tay quang học Groth16 căn chuẩn nhánh L0 -> Root",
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
      "Articulated Groth16 optical-lens verifier arm focuses an emerald beam along L0 -> Root while concentric brass cipher rings verify 192 B pairing",
    viCaption:
      "Cánh tay thấu kính quang học Groth16 hội tụ tia ngọc lục bảo dọc nhánh L0 -> Root khi các vòng đồng mã hóa quay xác minh ghép cặp 192 B",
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
      "Dual prover drones trigger crimson tamper-interception arcs while the optical verifier arm locks an amber mismatch beam onto the forged leaf in <2ms",
    viCaption:
      "Cặp drone chứng minh kích hoạt hồ quang đánh chặn đỏ thẫm trong khi cánh tay quang học khóa tia lệch băm vào lá giả mạo dưới 2ms",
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
      "Rotating brass-and-emerald Merkle-Seal press stamps the sovereign solvency crown as twin prover drones escort the locked root with 0 bytes leaked",
    viCaption:
      "Máy dập dấu Merkle đồng-ngọc lục bảo quay đóng triện vương miện thanh toán trong khi cặp drone hộ tống gốc chủ quyền với 0 byte rò rỉ",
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
  readonly verifierArmElevation: number;
  readonly verifierArmPathT: number;
  readonly sealPressRingSpeed: number;
  readonly sealStampDepth: number;
  readonly opticalBeamIntensity: number;
  readonly droneBlindingIntensity: number;
  readonly tamperArcIntensity: number;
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
        witnessFlowIntensity: 0.74 + 0.26 * rampIn,
        snarkBeamIntensity: 0.16,
        tamperAlertIntensity: 0.0,
        solvencyCrownIntensity: 0.14,
        verifierArmElevation: 0.34 + 0.08 * Math.sin(state.totalElapsedSec * 1.6),
        verifierArmPathT: 0.24 + 0.26 * (0.5 + 0.5 * Math.sin(state.totalElapsedSec * 1.15)),
        sealPressRingSpeed: 1.05,
        sealStampDepth: 0.18 + 0.08 * Math.sin(state.totalElapsedSec * 2.1),
        opticalBeamIntensity: 0.68 + 0.14 * rampIn,
        droneBlindingIntensity: 0.84 + 0.16 * rampIn,
        tamperArcIntensity: 0.0,
        consoleModeCode: 0,
        droneMode: "blind_leaves",
      };
    case "snark_prove":
      return {
        phase: effectivePhase,
        phaseProgress: progress,
        witnessFlowIntensity: 0.34,
        snarkBeamIntensity: 0.86 + 0.14 * rampIn,
        tamperAlertIntensity: 0.0,
        solvencyCrownIntensity: 0.28 + 0.2 * progress,
        verifierArmElevation: 0.64 + 0.12 * Math.sin(state.totalElapsedSec * 2.2),
        verifierArmPathT: 0.3 + 0.65 * clamp01(progress * 1.15),
        sealPressRingSpeed: 2.35,
        sealStampDepth: 0.42 + 0.18 * Math.sin(state.totalElapsedSec * 3.2),
        opticalBeamIntensity: 0.94 + 0.06 * rampIn,
        droneBlindingIntensity: 0.44,
        tamperArcIntensity: 0.0,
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
        verifierArmElevation: 0.26,
        verifierArmPathT: 0.0,
        sealPressRingSpeed: -2.9,
        sealStampDepth: 0.08,
        opticalBeamIntensity: 0.92,
        droneBlindingIntensity: 0.0,
        tamperArcIntensity: 0.88 + 0.12 * rampIn,
        consoleModeCode: 2,
        droneMode: "intercept_tamper",
      };
    case "solvency_ok":
      return {
        phase: effectivePhase,
        phaseProgress: progress,
        witnessFlowIntensity: 0.24,
        snarkBeamIntensity: 0.44,
        tamperAlertIntensity: 0.0,
        solvencyCrownIntensity: 0.88 + 0.12 * rampIn,
        verifierArmElevation: 0.86 + 0.06 * Math.sin(state.totalElapsedSec * 1.8),
        verifierArmPathT: 1.0,
        sealPressRingSpeed: 1.65,
        sealStampDepth: 0.72 + 0.28 * Math.pow(0.5 + 0.5 * Math.sin(state.totalElapsedSec * 2.6), 2),
        opticalBeamIntensity: 0.96,
        droneBlindingIntensity: 0.22,
        tamperArcIntensity: 0.0,
        consoleModeCode: 3,
        droneMode: "crown_escort",
      };
  }
}
