import { sha256Hex } from "./sha256";
import {
  DEFAULT_ACCOUNTS,
  DEFAULT_CUSTODIAN_LEI,
  DEFAULT_EPOCH_ID,
  DEFAULT_ON_CHAIN_RESERVES_CENTS,
  DepositorAccount,
  buildMerkleSumTree,
} from "./zkLedgerEngine";

export const FIRST_EPOCH_NUMBER = 101;
export const LAST_EPOCH_NUMBER = 112;
export const TRANSCRIPT_SCHEMA_VERSION = "veriflow.epoch-solvency-lcr/v2.0";

export interface HqlaBreakdown {
  level1GrossCents: number;
  level1EligibleCents: number;
  level2AGrossCents: number;
  level2AEligibleCents: number;
  level2BGrossCents: number;
  level2BEligibleCents: number;
  nonHqlaTermCents: number;
  level2CapAdjustmentCents: number;
  totalEligibleHqlaCents: number;
}

export interface BaselLcrAssessment {
  redemptionShockPercent: number;
  marketHaircutPercent: number;
  gross30DayOutflowCents: number;
  contractualInflowCents: number;
  net30DayCashOutflowCents: number;
  totalEligibleHqlaCents: number;
  liquidityBufferCents: number;
  lcrPercent: number;
  isLcrCompliant: boolean;
  lcrStatusCode: "LCR_COMPLIANT" | "LCR_WATCH_BUFFER" | "LCR_BREACH_ILLIQUID";
  hqla: HqlaBreakdown;
}

export interface EpochSolvencyRecord {
  epochNumber: number;
  epochId: string;
  timestampUtc: string;
  previousChainHash: string;
  expectedPreviousChainHash: string;
  merkleRootHash: string;
  publishedChainHash: string;
  recomputedChainHash: string;
  totalLiabilitiesCents: number;
  onChainReservesCents: number;
  reserveRatioPercent: number;
  isSolvent: boolean;
  isHashLinkValid: boolean;
  isMerkleValid: boolean;
  integrityStatus: "CHAIN_VERIFIED" | "RETROACTIVE_MERKLE_TAMPER" | "BROKEN_PREV_HASH_LINK";
  lcr: BaselLcrAssessment;
}

export interface EpochChainReport {
  schemaVersion: string;
  custodianLei: string;
  genesisAnchorHash: string;
  epochCount: number;
  redemptionShockPercent: number;
  marketHaircutPercent: number;
  tamperedEpochNumber: number | null;
  retroactiveErasureCents: number;
  isChainContinuous: boolean;
  firstBrokenEpochNumber: number | null;
  brokenEpochCount: number;
  compliantLcrEpochCount: number;
  latestReserveRatioPercent: number;
  latestLcrPercent: number;
  chainVerdict:
    | "CONTINUOUS_SOLVENT_AND_LIQUID"
    | "SOLVENT_BUT_LCR_ILLIQUID"
    | "LATEST_EPOCH_INSOLVENT"
    | "CHAIN_CONTINUITY_BROKEN";
  transcriptSealSha256: string;
  epochs: EpochSolvencyRecord[];
}

interface EpochSchedulePoint {
  epochNumber: number;
  epochId: string;
  timestampUtc: string;
  liabilityScaleBps: number;
  onChainReservesCents: number;
}

const EPOCH_SCHEDULE: readonly EpochSchedulePoint[] = [
  { epochNumber: 101, epochId: "EPOCH-101-2026-M01", timestampUtc: "2026-01-31T23:59:59Z", liabilityScaleBps: 8_850, onChainReservesCents: 45_120_000_000 },
  { epochNumber: 102, epochId: "EPOCH-102-2026-M02", timestampUtc: "2026-02-28T23:59:59Z", liabilityScaleBps: 9_020, onChainReservesCents: 46_080_000_000 },
  { epochNumber: 103, epochId: "EPOCH-103-2026-M03", timestampUtc: "2026-03-31T23:59:59Z", liabilityScaleBps: 9_180, onChainReservesCents: 47_150_000_000 },
  { epochNumber: 104, epochId: "EPOCH-104-2026-M04", timestampUtc: "2026-04-30T23:59:59Z", liabilityScaleBps: 9_310, onChainReservesCents: 47_820_000_000 },
  { epochNumber: 105, epochId: "EPOCH-105-2026-M05", timestampUtc: "2026-05-31T23:59:59Z", liabilityScaleBps: 9_450, onChainReservesCents: 48_690_000_000 },
  { epochNumber: 106, epochId: "EPOCH-106-2026-M06", timestampUtc: "2026-06-30T23:59:59Z", liabilityScaleBps: 9_590, onChainReservesCents: 49_440_000_000 },
  { epochNumber: 107, epochId: "EPOCH-107-2026-M07", timestampUtc: "2026-07-31T23:59:59Z", liabilityScaleBps: 9_520, onChainReservesCents: 49_210_000_000 },
  { epochNumber: 108, epochId: "EPOCH-108-2026-M08", timestampUtc: "2026-08-31T23:59:59Z", liabilityScaleBps: 9_680, onChainReservesCents: 50_180_000_000 },
  { epochNumber: 109, epochId: "EPOCH-109-2026-M09", timestampUtc: "2026-09-30T23:59:59Z", liabilityScaleBps: 9_790, onChainReservesCents: 50_850_000_000 },
  { epochNumber: 110, epochId: "EPOCH-110-2026-M10", timestampUtc: "2026-10-31T23:59:59Z", liabilityScaleBps: 9_860, onChainReservesCents: 51_420_000_000 },
  { epochNumber: 111, epochId: "EPOCH-111-2026-M11", timestampUtc: "2026-11-30T23:59:59Z", liabilityScaleBps: 9_940, onChainReservesCents: 52_040_000_000 },
  { epochNumber: 112, epochId: DEFAULT_EPOCH_ID, timestampUtc: "2026-12-04T04:00:00Z", liabilityScaleBps: 10_000, onChainReservesCents: DEFAULT_ON_CHAIN_RESERVES_CENTS },
];

function intDiv(numerator: number, denominator: number): number {
  return Math.trunc(numerator / denominator);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeGenesisAnchorHash(custodianLei: string = DEFAULT_CUSTODIAN_LEI): string {
  return sha256Hex(`GENESIS|VERIFLOW-ZK-LEDGER|${custodianLei}|EPOCH-100`);
}

export function computeEpochChainHash(
  epochNumber: number,
  epochId: string,
  timestampUtc: string,
  previousChainHash: string,
  merkleRootHash: string,
  totalLiabilitiesCents: number,
  onChainReservesCents: number,
  totalEligibleHqlaCents: number
): string {
  return sha256Hex(
    `EPOCH|${epochNumber}|${epochId}|${timestampUtc}|${previousChainHash}|${merkleRootHash}|${totalLiabilitiesCents}|${onChainReservesCents}|${totalEligibleHqlaCents}`
  );
}

export function computeBaselLcr(
  totalLiabilitiesCents: number,
  onChainReservesCents: number,
  redemptionShockPercent: number,
  marketHaircutPercent = 0
): BaselLcrAssessment {
  if (totalLiabilitiesCents < 0) {
    throw new Error("Total liabilities cannot be negative.");
  }
  if (onChainReservesCents < 0) {
    throw new Error("On-chain reserves cannot be negative.");
  }
  if (redemptionShockPercent < 1 || redemptionShockPercent > 100) {
    throw new Error("Redemption shock percent must be between 1 and 100.");
  }
  if (marketHaircutPercent < 0 || marketHaircutPercent > 50) {
    throw new Error("Market haircut percent must be between 0 and 50.");
  }

  const level1GrossCents = intDiv(onChainReservesCents * 2_800, 10_000);
  const level2AGrossCents = intDiv(onChainReservesCents * 1_600, 10_000);
  const level2BGrossCents = intDiv(onChainReservesCents * 800, 10_000);
  const nonHqlaTermCents =
    onChainReservesCents - level1GrossCents - level2AGrossCents - level2BGrossCents;

  const marketStressBps = marketHaircutPercent * 100;
  const l1WeightBps = Math.max(5_000, 10_000 - intDiv(marketStressBps, 4));
  const l2AWeightBps = Math.max(0, 8_500 - marketStressBps);
  const l2BWeightBps = Math.max(0, 5_000 - marketStressBps);

  const level1EligibleCents = intDiv(level1GrossCents * l1WeightBps, 10_000);
  const level2AEligibleCents = intDiv(level2AGrossCents * l2AWeightBps, 10_000);
  const level2BEligibleCents = intDiv(level2BGrossCents * l2BWeightBps, 10_000);

  // BCBS 238 Basel III composition caps: L2B <= 15% of HQLA, L2A + L2B <= 40% of HQLA
  const maxLevel2B = intDiv((level1EligibleCents + level2AEligibleCents) * 15, 85);
  const cappedLevel2B = Math.min(level2BEligibleCents, maxLevel2B);

  const combinedLevel2 = level2AEligibleCents + cappedLevel2B;
  const maxLevel2 = intDiv(level1EligibleCents * 2, 3);
  const effectiveLevel2 = Math.min(combinedLevel2, maxLevel2);

  const uncappedTotal = level1EligibleCents + level2AEligibleCents + level2BEligibleCents;
  const totalEligibleHqlaCents = level1EligibleCents + effectiveLevel2;
  const level2CapAdjustmentCents = uncappedTotal - totalEligibleHqlaCents;

  const gross30DayOutflowCents = intDiv(totalLiabilitiesCents * redemptionShockPercent, 100);
  const rawInflows = intDiv(totalLiabilitiesCents * 400, 10_000);
  const inflowCap = intDiv(gross30DayOutflowCents * 75, 100);
  const contractualInflowCents = Math.min(rawInflows, inflowCap);
  const net30DayCashOutflowCents = Math.max(1, gross30DayOutflowCents - contractualInflowCents);

  const liquidityBufferCents = totalEligibleHqlaCents - net30DayCashOutflowCents;
  const lcrPercent = round2((totalEligibleHqlaCents / net30DayCashOutflowCents) * 100);
  const isLcrCompliant = totalEligibleHqlaCents >= net30DayCashOutflowCents;

  const lcrStatusCode: BaselLcrAssessment["lcrStatusCode"] = !isLcrCompliant
    ? "LCR_BREACH_ILLIQUID"
    : lcrPercent < 115.0
    ? "LCR_WATCH_BUFFER"
    : "LCR_COMPLIANT";

  return {
    redemptionShockPercent,
    marketHaircutPercent,
    gross30DayOutflowCents,
    contractualInflowCents,
    net30DayCashOutflowCents,
    totalEligibleHqlaCents,
    liquidityBufferCents,
    lcrPercent,
    isLcrCompliant,
    lcrStatusCode,
    hqla: {
      level1GrossCents,
      level1EligibleCents,
      level2AGrossCents,
      level2AEligibleCents,
      level2BGrossCents,
      level2BEligibleCents,
      nonHqlaTermCents,
      level2CapAdjustmentCents,
      totalEligibleHqlaCents,
    },
  };
}

function scaleAccounts(baseAccounts: readonly DepositorAccount[], scaleBps: number): DepositorAccount[] {
  return baseAccounts.map((acct) => ({
    ...acct,
    balanceCents:
      scaleBps === 10_000 ? acct.balanceCents : intDiv(acct.balanceCents * scaleBps, 10_000),
  }));
}

export function buildAndVerifyEpochChain(options?: {
  redemptionShockPercent?: number;
  marketHaircutPercent?: number;
  tamperEpochNumber?: number | null;
  retroactiveErasureCents?: number;
  latestEpochReservesOverrideCents?: number | null;
}): EpochChainReport {
  const redemptionShockPercent = options?.redemptionShockPercent ?? 35;
  const marketHaircutPercent = options?.marketHaircutPercent ?? 0;
  const tamperEpochNumber = options?.tamperEpochNumber ?? null;
  const effectiveErasure =
    options?.retroactiveErasureCents && options.retroactiveErasureCents > 0
      ? options.retroactiveErasureCents
      : 2_500_000_000;
  const latestEpochReservesOverrideCents = options?.latestEpochReservesOverrideCents ?? null;

  if (redemptionShockPercent < 1 || redemptionShockPercent > 100) {
    throw new Error("Redemption shock must be between 1% and 100%.");
  }
  if (marketHaircutPercent < 0 || marketHaircutPercent > 50) {
    throw new Error("Market haircut must be between 0% and 50%.");
  }
  if (
    tamperEpochNumber !== null &&
    (tamperEpochNumber < FIRST_EPOCH_NUMBER || tamperEpochNumber > LAST_EPOCH_NUMBER)
  ) {
    throw new Error(
      `Tamper epoch number must be between ${FIRST_EPOCH_NUMBER} and ${LAST_EPOCH_NUMBER}.`
    );
  }

  const custodianLei = DEFAULT_CUSTODIAN_LEI;
  const genesisAnchorHash = computeGenesisAnchorHash(custodianLei);

  const honestSnapshots = [] as {
    point: EpochSchedulePoint;
    tree: ReturnType<typeof buildMerkleSumTree>;
    lcr: BaselLcrAssessment;
    prevHash: string;
    chainHash: string;
  }[];

  let runningPublishedHash = genesisAnchorHash;

  for (const point of EPOCH_SCHEDULE) {
    const reservesCents =
      point.epochNumber === LAST_EPOCH_NUMBER && latestEpochReservesOverrideCents !== null
        ? Math.max(0, latestEpochReservesOverrideCents)
        : point.onChainReservesCents;

    const epochAccounts = scaleAccounts(DEFAULT_ACCOUNTS, point.liabilityScaleBps);
    const tree = buildMerkleSumTree(epochAccounts, reservesCents, point.epochId);
    const lcr = computeBaselLcr(
      tree.rootSumCents,
      reservesCents,
      redemptionShockPercent,
      marketHaircutPercent
    );

    const chainHash = computeEpochChainHash(
      point.epochNumber,
      point.epochId,
      point.timestampUtc,
      runningPublishedHash,
      tree.rootHash,
      tree.rootSumCents,
      reservesCents,
      lcr.totalEligibleHqlaCents
    );

    honestSnapshots.push({ point, tree, lcr, prevHash: runningPublishedHash, chainHash });
    runningPublishedHash = chainHash;
  }

  const verifiedRecords: EpochSolvencyRecord[] = [];
  let expectedPrevFromVerifier = genesisAnchorHash;
  let firstBrokenEpochNumber: number | null = null;
  let brokenEpochCount = 0;
  let compliantLcrEpochCount = 0;

  for (const snap of honestSnapshots) {
    const isTargetTamper = tamperEpochNumber !== null && snap.point.epochNumber === tamperEpochNumber;
    let activeTree = snap.tree;
    let activeLcr = snap.lcr;

    if (isTargetTamper) {
      const tamperedAccounts = scaleAccounts(DEFAULT_ACCOUNTS, snap.point.liabilityScaleBps);
      const victim = tamperedAccounts[1];
      tamperedAccounts[1] = {
        ...victim,
        balanceCents: Math.max(0, victim.balanceCents - effectiveErasure),
      };
      const reservesCents = snap.tree.onChainReservesCents;
      activeTree = buildMerkleSumTree(tamperedAccounts, reservesCents, snap.point.epochId);
      activeLcr = computeBaselLcr(
        activeTree.rootSumCents,
        reservesCents,
        redemptionShockPercent,
        marketHaircutPercent
      );
    }

    const recomputedChainHash = computeEpochChainHash(
      snap.point.epochNumber,
      snap.point.epochId,
      snap.point.timestampUtc,
      expectedPrevFromVerifier,
      activeTree.rootHash,
      activeTree.rootSumCents,
      activeTree.onChainReservesCents,
      activeLcr.totalEligibleHqlaCents
    );

    const isMerkleValid = activeTree.rootHash === snap.tree.rootHash;
    const isHashLinkValid =
      snap.prevHash === expectedPrevFromVerifier && recomputedChainHash === snap.chainHash;

    const integrityStatus: EpochSolvencyRecord["integrityStatus"] = !isMerkleValid
      ? "RETROACTIVE_MERKLE_TAMPER"
      : !isHashLinkValid
      ? "BROKEN_PREV_HASH_LINK"
      : "CHAIN_VERIFIED";

    if (!isMerkleValid || !isHashLinkValid) {
      if (firstBrokenEpochNumber === null) {
        firstBrokenEpochNumber = snap.point.epochNumber;
      }
      brokenEpochCount++;
    }

    if (activeLcr.isLcrCompliant) {
      compliantLcrEpochCount++;
    }

    verifiedRecords.push({
      epochNumber: snap.point.epochNumber,
      epochId: snap.point.epochId,
      timestampUtc: snap.point.timestampUtc,
      previousChainHash: snap.prevHash,
      expectedPreviousChainHash: expectedPrevFromVerifier,
      merkleRootHash: activeTree.rootHash,
      publishedChainHash: snap.chainHash,
      recomputedChainHash,
      totalLiabilitiesCents: activeTree.rootSumCents,
      onChainReservesCents: activeTree.onChainReservesCents,
      reserveRatioPercent: activeTree.reserveRatioPercent,
      isSolvent: activeTree.isSolvent,
      isHashLinkValid,
      isMerkleValid,
      integrityStatus,
      lcr: activeLcr,
    });

    expectedPrevFromVerifier = recomputedChainHash;
  }

  const isChainContinuous = brokenEpochCount === 0;
  const latest = verifiedRecords[verifiedRecords.length - 1];
  const chainVerdict: EpochChainReport["chainVerdict"] = !isChainContinuous
    ? "CHAIN_CONTINUITY_BROKEN"
    : !latest.isSolvent
    ? "LATEST_EPOCH_INSOLVENT"
    : !latest.lcr.isLcrCompliant
    ? "SOLVENT_BUT_LCR_ILLIQUID"
    : "CONTINUOUS_SOLVENT_AND_LIQUID";

  const tamperTag = tamperEpochNumber === null ? "NONE" : String(tamperEpochNumber);
  const transcriptSealSha256 = sha256Hex(
    `TRANSCRIPT|2.0.0|${custodianLei}|${genesisAnchorHash}|${latest.recomputedChainHash}|${redemptionShockPercent}|${marketHaircutPercent}|${tamperTag}|${brokenEpochCount}|${latest.lcr.totalEligibleHqlaCents}|${latest.lcr.net30DayCashOutflowCents}`
  );

  return {
    schemaVersion: TRANSCRIPT_SCHEMA_VERSION,
    custodianLei,
    genesisAnchorHash,
    epochCount: verifiedRecords.length,
    redemptionShockPercent,
    marketHaircutPercent,
    tamperedEpochNumber: tamperEpochNumber,
    retroactiveErasureCents: tamperEpochNumber !== null ? effectiveErasure : 0,
    isChainContinuous,
    firstBrokenEpochNumber,
    brokenEpochCount,
    compliantLcrEpochCount,
    latestReserveRatioPercent: latest.reserveRatioPercent,
    latestLcrPercent: latest.lcr.lcrPercent,
    chainVerdict,
    transcriptSealSha256,
    epochs: verifiedRecords,
  };
}

export function exportEpochTranscriptCsv(report: EpochChainReport): string {
  const header =
    "epoch_number,epoch_id,timestamp_utc,liabilities_usd,reserves_usd,reserve_ratio_pct,hqla_usd,net_30d_outflows_usd,lcr_pct,lcr_status,integrity_status,merkle_root_sha256,previous_chain_sha256,recomputed_chain_sha256";
  const rows = report.epochs.map((ep) =>
    [
      ep.epochNumber,
      ep.epochId,
      ep.timestampUtc,
      (ep.totalLiabilitiesCents / 100).toFixed(2),
      (ep.onChainReservesCents / 100).toFixed(2),
      ep.reserveRatioPercent.toFixed(2),
      (ep.lcr.totalEligibleHqlaCents / 100).toFixed(2),
      (ep.lcr.net30DayCashOutflowCents / 100).toFixed(2),
      ep.lcr.lcrPercent.toFixed(2),
      ep.lcr.lcrStatusCode,
      ep.integrityStatus,
      ep.merkleRootHash,
      ep.previousChainHash,
      ep.recomputedChainHash,
    ].join(",")
  );
  return `${header}\n${rows.join("\n")}\n`;
}
