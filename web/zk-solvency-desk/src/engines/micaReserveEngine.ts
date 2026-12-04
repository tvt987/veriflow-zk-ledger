import { sha256Hex } from "./sha256";
import {
  DEFAULT_ACCOUNTS,
  DEFAULT_CUSTODIAN_LEI,
  DEFAULT_ON_CHAIN_RESERVES_CENTS,
} from "./zkLedgerEngine";

export const MICA_SCHEMA_VERSION = "veriflow.mica-art36-reserve/v3.0";
export const STANDARD_EMT_BANK_FLOOR_BPS = 3_000;
export const SIGNIFICANT_EMT_BANK_FLOOR_BPS = 6_000;
export const MAX_SINGLE_BANK_CAP_BPS = 2_500;
export const SAFE_REBALANCE_BANK_TARGET_BPS = 2_200;
export const MAX_TBILL_WAM_DAYS = 90;

export type MicaEmtTier = "StandardEmt" | "SignificantEmt";
export type CustodianCategory = "Tier1GsibBank" | "SovereignTBill" | "OnChainCustodyVault";
export type MicaScenarioPreset =
  | "CompliantRingFence"
  | "SvbConcentrationBreach"
  | "UnderBankedDrift";

export interface CustodianReserveAllocation {
  custodianId: string;
  legalName: string;
  category: CustodianCategory;
  jurisdiction: string;
  creditRating: string;
  balanceCents: number;
  maturityDays: number;
  isRingFenced: boolean;
}

export interface CustodianAuditRow {
  custodianId: string;
  legalName: string;
  category: CustodianCategory;
  jurisdiction: string;
  creditRating: string;
  balanceCents: number;
  sharePercent: number;
  shareBps: number;
  maturityDays: number;
  isRingFenced: boolean;
  exceedsSingleBankCap: boolean;
  exceedsWamGuideline: boolean;
}

export interface MicaRuleCheck {
  ruleCode: string;
  articleReference: string;
  passed: boolean;
  actualValue: number;
  thresholdValue: number;
  unit: string;
  detail: string;
}

export interface RebalanceTransferAction {
  custodianId: string;
  legalName: string;
  deltaCents: number;
  previousMaturityDays: number;
  newMaturityDays: number;
  actionReason: string;
}

export interface MicaReserveAuditReport {
  schemaVersion: string;
  custodianLei: string;
  emtTier: MicaEmtTier;
  scenarioLabel: string;
  autoRebalanceApplied: boolean;
  totalReservesCents: number;
  totalLiabilitiesCents: number;
  reserveCoveragePercent: number;
  bankSafeguardedCents: number;
  bankSafeguardedPercent: number;
  requiredBankFloorPercent: number;
  maxSingleBankCustodianId: string;
  maxSingleBankPercent: number;
  singleBankCapPercent: number;
  tBillWeightedAvgMaturityDays: number;
  maxAllowedWamDays: number;
  concentrationHhi: number;
  ringFencedVaultCount: number;
  totalVaultCount: number;
  isMicaCompliant: boolean;
  complianceVerdict: string;
  breachedRuleCodes: string[];
  reserveAttestationSha256: string;
  ruleChecks: MicaRuleCheck[];
  custodians: CustodianAuditRow[];
  rebalanceActions: RebalanceTransferAction[];
}

interface WeightedSpec {
  id: string;
  name: string;
  category: CustodianCategory;
  jur: string;
  rating: string;
  weightBps: number;
  maturityDays: number;
  ringFenced: boolean;
}

function intDiv(numerator: number, denominator: number): number {
  return Math.trunc(numerator / denominator);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function buildWeightedPortfolio(
  totalReservesCents: number,
  specs: readonly WeightedSpec[]
): CustodianReserveAllocation[] {
  const result: CustodianReserveAllocation[] = [];
  let allocated = 0;

  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    const bal =
      i === specs.length - 1
        ? totalReservesCents - allocated
        : intDiv(totalReservesCents * s.weightBps, 10_000);
    allocated += bal;
    result.push({
      custodianId: s.id,
      legalName: s.name,
      category: s.category,
      jurisdiction: s.jur,
      creditRating: s.rating,
      balanceCents: bal,
      maturityDays: s.maturityDays,
      isRingFenced: s.ringFenced,
    });
  }

  return result;
}

export function createMicaScenarioAllocations(
  preset: MicaScenarioPreset,
  totalReservesCents: number = DEFAULT_ON_CHAIN_RESERVES_CENTS
): CustodianReserveAllocation[] {
  if (totalReservesCents <= 0) {
    throw new Error("Total reserves must be positive.");
  }

  if (preset === "SvbConcentrationBreach") {
    return buildWeightedPortfolio(totalReservesCents, [
      { id: "UBS-CH-01", name: "UBS Switzerland AG (Concentrated Desk)", category: "Tier1GsibBank", jur: "CH", rating: "AA-", weightBps: 4_800, maturityDays: 0, ringFenced: true },
      { id: "DBK-DE-02", name: "Deutsche Bank AG Frankfurt", category: "Tier1GsibBank", jur: "DE", rating: "A", weightBps: 600, maturityDays: 0, ringFenced: true },
      { id: "BNP-FR-03", name: "BNP Paribas Securities Services", category: "Tier1GsibBank", jur: "FR", rating: "A+", weightBps: 400, maturityDays: 0, ringFenced: true },
      { id: "SNB-TBILL-04", name: "Swiss Confederation / Bund Term Treasury", category: "SovereignTBill", jur: "CH", rating: "AAA", weightBps: 1_600, maturityDays: 112, ringFenced: true },
      { id: "UST-TBILL-05", name: "Euroclear Long-Dated Sovereign Basket", category: "SovereignTBill", jur: "LU", rating: "AAA", weightBps: 1_400, maturityDays: 135, ringFenced: true },
      { id: "SDX-VAULT-06", name: "SIX Digital Exchange MPC On-Chain Vault", category: "OnChainCustodyVault", jur: "CH", rating: "AA+", weightBps: 1_200, maturityDays: 0, ringFenced: true },
    ]);
  }

  if (preset === "UnderBankedDrift") {
    return buildWeightedPortfolio(totalReservesCents, [
      { id: "UBS-CH-01", name: "UBS Switzerland AG", category: "Tier1GsibBank", jur: "CH", rating: "AA-", weightBps: 1_000, maturityDays: 0, ringFenced: true },
      { id: "DBK-DE-02", name: "Deutsche Bank AG Frankfurt", category: "Tier1GsibBank", jur: "DE", rating: "A", weightBps: 800, maturityDays: 0, ringFenced: true },
      { id: "BNP-FR-03", name: "BNP Paribas Securities Services", category: "Tier1GsibBank", jur: "FR", rating: "A+", weightBps: 600, maturityDays: 0, ringFenced: true },
      { id: "SNB-TBILL-04", name: "Swiss Confederation 35d T-Bill Custody", category: "SovereignTBill", jur: "CH", rating: "AAA", weightBps: 3_000, maturityDays: 35, ringFenced: true },
      { id: "UST-TBILL-05", name: "Euroclear 65d Sovereign T-Bill Basket", category: "SovereignTBill", jur: "LU", rating: "AAA", weightBps: 2_600, maturityDays: 65, ringFenced: true },
      { id: "SDX-VAULT-06", name: "SIX Digital Exchange MPC On-Chain Vault", category: "OnChainCustodyVault", jur: "CH", rating: "AA+", weightBps: 2_000, maturityDays: 0, ringFenced: true },
    ]);
  }

  return buildWeightedPortfolio(totalReservesCents, [
    { id: "UBS-CH-01", name: "UBS Switzerland AG", category: "Tier1GsibBank", jur: "CH", rating: "AA-", weightBps: 2_200, maturityDays: 0, ringFenced: true },
    { id: "DBK-DE-02", name: "Deutsche Bank AG Frankfurt", category: "Tier1GsibBank", jur: "DE", rating: "A", weightBps: 2_100, maturityDays: 0, ringFenced: true },
    { id: "BNP-FR-03", name: "BNP Paribas Securities Services", category: "Tier1GsibBank", jur: "FR", rating: "A+", weightBps: 2_000, maturityDays: 0, ringFenced: true },
    { id: "SNB-TBILL-04", name: "Swiss Confederation 28d T-Bill Custody", category: "SovereignTBill", jur: "CH", rating: "AAA", weightBps: 1_600, maturityDays: 28, ringFenced: true },
    { id: "UST-TBILL-05", name: "Euroclear 56d Sovereign T-Bill Basket", category: "SovereignTBill", jur: "LU", rating: "AAA", weightBps: 1_200, maturityDays: 56, ringFenced: true },
    { id: "SDX-VAULT-06", name: "SIX Digital Exchange MPC On-Chain Vault", category: "OnChainCustodyVault", jur: "CH", rating: "AA+", weightBps: 900, maturityDays: 0, ringFenced: true },
  ]);
}

function validateAllocations(allocations: readonly CustodianReserveAllocation[]): void {
  if (!allocations || allocations.length === 0) {
    throw new Error("At least one custodian reserve allocation is required.");
  }
  for (const alloc of allocations) {
    if (alloc.balanceCents < 0) {
      throw new Error(`Custodian '${alloc.custodianId}' cannot have negative balance (${alloc.balanceCents}).`);
    }
    if (alloc.maturityDays < 0) {
      throw new Error(`Custodian '${alloc.custodianId}' cannot have negative maturity days (${alloc.maturityDays}).`);
    }
  }
}

export function executeDeterministicAutoRebalance(
  source: readonly CustodianReserveAllocation[],
  emtTier: MicaEmtTier
): { rebalanced: CustodianReserveAllocation[]; actions: RebalanceTransferAction[] } {
  validateAllocations(source);
  const totalReserves = source.reduce((acc, a) => acc + a.balanceCents, 0);
  if (totalReserves <= 0) {
    throw new Error("Total custodian reserves must be strictly positive for rebalancing.");
  }

  const working: CustodianReserveAllocation[] = source.map((a) => ({ ...a, isRingFenced: true }));
  const bankIndices: number[] = [];
  const tbillIndices: number[] = [];
  const vaultIndices: number[] = [];

  for (let i = 0; i < working.length; i++) {
    if (working[i].category === "Tier1GsibBank") bankIndices.push(i);
    else if (working[i].category === "SovereignTBill") tbillIndices.push(i);
    else vaultIndices.push(i);
  }

  // Step 1: Roll Sovereign T-Bills > 90d into short-dated liquid T-Bills (28d / 56d)
  for (let pos = 0; pos < tbillIndices.length; pos++) {
    const i = tbillIndices[pos];
    if (working[i].maturityDays > MAX_TBILL_WAM_DAYS) {
      working[i] = { ...working[i], maturityDays: pos % 2 === 0 ? 28 : 56 };
    }
  }

  // Step 2: Cap single-bank exposure at 22.00% (300 bps headroom below 25% MiCA hard cap)
  const bankCapCents = intDiv(totalReserves * SAFE_REBALANCE_BANK_TARGET_BPS, 10_000);
  let excessPool = 0;

  for (const bi of bankIndices) {
    if (working[bi].balanceCents > bankCapCents) {
      const trim = working[bi].balanceCents - bankCapCents;
      working[bi] = { ...working[bi], balanceCents: bankCapCents };
      excessPool += trim;
    }
  }

  for (const bi of bankIndices) {
    if (excessPool <= 0) break;
    const headroom = Math.max(0, bankCapCents - working[bi].balanceCents);
    if (headroom > 0) {
      const add = Math.min(excessPool, headroom);
      working[bi] = { ...working[bi], balanceCents: working[bi].balanceCents + add };
      excessPool -= add;
    }
  }

  if (excessPool > 0) {
    const sinkIdx = tbillIndices.length > 0 ? tbillIndices[0] : vaultIndices.length > 0 ? vaultIndices[0] : 0;
    working[sinkIdx] = { ...working[sinkIdx], balanceCents: working[sinkIdx].balanceCents + excessPool };
    excessPool = 0;
  }

  // Step 3: Lift aggregate credit-institution deposits to required MiCA floor + 300 bps buffer
  const requiredFloorBps =
    emtTier === "SignificantEmt" ? SIGNIFICANT_EMT_BANK_FLOOR_BPS : STANDARD_EMT_BANK_FLOOR_BPS;
  const targetBankTotalCents = intDiv(totalReserves * (requiredFloorBps + 300), 10_000);
  const currentBankTotal = bankIndices.reduce((acc, bi) => acc + working[bi].balanceCents, 0);

  if (currentBankTotal < targetBankTotalCents && bankIndices.length > 0) {
    const maxBankCapacity = bankIndices.reduce(
      (acc, bi) => acc + Math.max(0, bankCapCents - working[bi].balanceCents),
      0
    );
    const needed = Math.min(targetBankTotalCents - currentBankTotal, maxBankCapacity);

    if (needed > 0) {
      let drawn = 0;
      const minRetention = intDiv(totalReserves * 500, 10_000);

      for (const vi of vaultIndices) {
        if (drawn >= needed) break;
        const available = Math.max(0, working[vi].balanceCents - minRetention);
        const take = Math.min(needed - drawn, available);
        if (take > 0) {
          working[vi] = { ...working[vi], balanceCents: working[vi].balanceCents - take };
          drawn += take;
        }
      }

      for (const ti of tbillIndices) {
        if (drawn >= needed) break;
        const available = Math.max(0, working[ti].balanceCents - minRetention);
        const take = Math.min(needed - drawn, available);
        if (take > 0) {
          working[ti] = { ...working[ti], balanceCents: working[ti].balanceCents - take };
          drawn += take;
        }
      }

      let remainingToPlace = drawn;
      for (const bi of bankIndices) {
        if (remainingToPlace <= 0) break;
        const headroom = Math.max(0, bankCapCents - working[bi].balanceCents);
        const give = Math.min(remainingToPlace, headroom);
        if (give > 0) {
          working[bi] = { ...working[bi], balanceCents: working[bi].balanceCents + give };
          remainingToPlace -= give;
        }
      }
    }
  }

  const actions: RebalanceTransferAction[] = [];
  for (let i = 0; i < source.length; i++) {
    const delta = working[i].balanceCents - source[i].balanceCents;
    const maturityChanged = working[i].maturityDays !== source[i].maturityDays;
    const ringFenceFixed = !source[i].isRingFenced && working[i].isRingFenced;

    if (delta !== 0 || maturityChanged || ringFenceFixed) {
      const reason =
        delta < 0 && source[i].category === "Tier1GsibBank"
          ? "DECONCENTRATE_SINGLE_BANK_TO_22PCT_CAP"
          : delta > 0 && source[i].category === "Tier1GsibBank"
          ? "INCREASE_SEGREGATED_BANK_SAFEGUARDING"
          : maturityChanged
          ? "ROLL_SOVEREIGN_TBILL_TO_SHORT_DURATION"
          : ringFenceFixed
          ? "ENABLE_BANKRUPTCY_REMOTE_RING_FENCE"
          : "REALLOCATE_LIQUIDITY_BUFFER";

      actions.push({
        custodianId: working[i].custodianId,
        legalName: working[i].legalName,
        deltaCents: delta,
        previousMaturityDays: source[i].maturityDays,
        newMaturityDays: working[i].maturityDays,
        actionReason: reason,
      });
    }
  }

  return { rebalanced: working, actions };
}

export function auditMicaReservePortfolio(options?: {
  customAllocations?: readonly CustodianReserveAllocation[] | null;
  emtTier?: MicaEmtTier;
  scenarioPreset?: MicaScenarioPreset;
  autoRebalance?: boolean;
  totalLiabilitiesCentsOverride?: number | null;
  totalReservesCentsOverride?: number | null;
}): MicaReserveAuditReport {
  const emtTier = options?.emtTier ?? "SignificantEmt";
  const scenarioPreset = options?.scenarioPreset ?? "CompliantRingFence";
  const autoRebalance = options?.autoRebalance ?? false;
  const totalLiabilities =
    options?.totalLiabilitiesCentsOverride ??
    DEFAULT_ACCOUNTS.reduce((acc, a) => acc + a.balanceCents, 0);

  if (totalLiabilities <= 0) {
    throw new Error("Total liabilities must be positive.");
  }

  let initialAllocations: readonly CustodianReserveAllocation[];
  let scenarioLabel: string;

  if (options?.customAllocations && options.customAllocations.length > 0) {
    validateAllocations(options.customAllocations);
    initialAllocations = options.customAllocations;
    scenarioLabel = "CUSTOM_PORTFOLIO";
  } else {
    const reserves = options?.totalReservesCentsOverride ?? DEFAULT_ON_CHAIN_RESERVES_CENTS;
    initialAllocations = createMicaScenarioAllocations(scenarioPreset, reserves);
    scenarioLabel =
      scenarioPreset === "SvbConcentrationBreach"
        ? "SVB_SINGLE_BANK_48PCT_BREACH"
        : scenarioPreset === "UnderBankedDrift"
        ? "UNDER_BANKED_24PCT_DRIFT"
        : "COMPLIANT_RING_FENCE";
  }

  let evaluated: readonly CustodianReserveAllocation[] = initialAllocations;
  let rebalanceActions: RebalanceTransferAction[] = [];

  if (autoRebalance) {
    const res = executeDeterministicAutoRebalance(initialAllocations, emtTier);
    evaluated = res.rebalanced;
    rebalanceActions = res.actions;
    scenarioLabel = `${scenarioLabel}_AUTO_REBALANCED`;
  }

  const totalReserves = evaluated.reduce((acc, a) => acc + a.balanceCents, 0);
  if (totalReserves <= 0) {
    throw new Error("Total reserves across custodians must be strictly positive.");
  }

  const coveragePct = round2((totalReserves / totalLiabilities) * 100);
  const requiredBankFloorBps =
    emtTier === "SignificantEmt" ? SIGNIFICANT_EMT_BANK_FLOOR_BPS : STANDARD_EMT_BANK_FLOOR_BPS;
  const requiredBankFloorPct = requiredBankFloorBps / 100;

  let bankTotalCents = 0;
  let maxSingleBankCents = 0;
  let maxSingleBankId = "NONE";
  let tBillTotalCents = 0;
  let tBillWeightedDaysSum = 0;
  let ringFencedCount = 0;
  let hhiAccumulator = 0;

  const rows: CustodianAuditRow[] = [];
  const canonicalParts: string[] = [];

  for (const alloc of evaluated) {
    const shareBps = intDiv(alloc.balanceCents * 10_000, totalReserves);
    const sharePct = round2((alloc.balanceCents / totalReserves) * 100);
    const isBank = alloc.category === "Tier1GsibBank";
    const isTBill = alloc.category === "SovereignTBill";

    if (isBank) {
      bankTotalCents += alloc.balanceCents;
      if (alloc.balanceCents > maxSingleBankCents) {
        maxSingleBankCents = alloc.balanceCents;
        maxSingleBankId = alloc.custodianId;
      }
    }

    if (isTBill) {
      tBillTotalCents += alloc.balanceCents;
      tBillWeightedDaysSum += alloc.balanceCents * alloc.maturityDays;
    }

    if (alloc.isRingFenced) {
      ringFencedCount++;
    }

    hhiAccumulator += intDiv(shareBps * shareBps, 10_000);

    const exceedsSingleBankCap = isBank && alloc.balanceCents * 10_000 > totalReserves * MAX_SINGLE_BANK_CAP_BPS;
    const exceedsWamGuideline = isTBill && alloc.maturityDays > MAX_TBILL_WAM_DAYS;

    rows.push({
      custodianId: alloc.custodianId,
      legalName: alloc.legalName,
      category: alloc.category,
      jurisdiction: alloc.jurisdiction,
      creditRating: alloc.creditRating,
      balanceCents: alloc.balanceCents,
      sharePercent: sharePct,
      shareBps,
      maturityDays: alloc.maturityDays,
      isRingFenced: alloc.isRingFenced,
      exceedsSingleBankCap,
      exceedsWamGuideline,
    });

    canonicalParts.push(
      `${alloc.custodianId}:${alloc.category}:${alloc.balanceCents}:${alloc.maturityDays}:${alloc.isRingFenced ? 1 : 0}`
    );
  }

  const bankDepositBps = intDiv(bankTotalCents * 10_000, totalReserves);
  const bankSafeguardedPct = round2((bankTotalCents / totalReserves) * 100);
  const maxSingleBankBps = intDiv(maxSingleBankCents * 10_000, totalReserves);
  const maxSingleBankPct = round2((maxSingleBankCents / totalReserves) * 100);

  const tBillWamBasisDays =
    tBillTotalCents > 0 ? intDiv(tBillWeightedDaysSum * 100, tBillTotalCents) : 0;
  const tBillWamDays = tBillWamBasisDays / 100;

  const bankFloorPass = bankTotalCents * 10_000 >= totalReserves * requiredBankFloorBps;
  const singleBankCapPass = maxSingleBankCents * 10_000 <= totalReserves * MAX_SINGLE_BANK_CAP_BPS;
  const wamPass = tBillWamBasisDays <= MAX_TBILL_WAM_DAYS * 100;
  const ringFencePass = ringFencedCount === evaluated.length;
  const solvencyBackingPass = totalReserves >= totalLiabilities;

  const ruleChecks: MicaRuleCheck[] = [
    {
      ruleCode: "BANK_SAFEGUARDING_FLOOR",
      articleReference:
        emtTier === "SignificantEmt"
          ? "MiCA Art. 58 / 54 (Significant EMT)"
          : "MiCA Art. 54(1)(b) (Standard EMT)",
      passed: bankFloorPass,
      actualValue: bankSafeguardedPct,
      thresholdValue: requiredBankFloorPct,
      unit: "%",
      detail: bankFloorPass
        ? `Credit institution segregated deposits (${bankSafeguardedPct.toFixed(2)}%) satisfy >= ${requiredBankFloorPct.toFixed(0)}% MiCA safeguarding floor.`
        : `Credit institution deposits (${bankSafeguardedPct.toFixed(2)}%) fall below mandatory ${requiredBankFloorPct.toFixed(0)}% MiCA EMT floor.`,
    },
    {
      ruleCode: "SINGLE_BANK_CONCENTRATION_CAP",
      articleReference: "MiCA Art. 36 / EBA Concentration RTS",
      passed: singleBankCapPass,
      actualValue: maxSingleBankPct,
      thresholdValue: 25.0,
      unit: "%",
      detail: singleBankCapPass
        ? `Largest single bank exposure (${maxSingleBankId} at ${maxSingleBankPct.toFixed(2)}%) remains within <= 25.00% counterparty concentration cap.`
        : `SVB-style single-bank concentration breach: ${maxSingleBankId} holds ${maxSingleBankPct.toFixed(2)}% (> 25.00% hard cap).`,
    },
    {
      ruleCode: "TBILL_WAM_DURATION_CAP",
      articleReference: "MiCA Art. 38 / EBA High-Liquidity RTS",
      passed: wamPass,
      actualValue: tBillWamDays,
      thresholdValue: MAX_TBILL_WAM_DAYS,
      unit: "days",
      detail: wamPass
        ? `Sovereign T-Bill weighted average maturity (${tBillWamDays.toFixed(2)}d) complies with <= 90-day duration ceiling.`
        : `Duration mismatch breach: Sovereign T-Bill WAM (${tBillWamDays.toFixed(2)}d) exceeds 90-day MiCA liquidity ceiling.`,
    },
    {
      ruleCode: "RING_FENCING_SEGREGATION",
      articleReference: "MiCA Art. 36(2) / Art. 37 Custody",
      passed: ringFencePass,
      actualValue: ringFencedCount,
      thresholdValue: evaluated.length,
      unit: "vaults",
      detail: ringFencePass
        ? `All ${ringFencedCount}/${evaluated.length} multi-custodian vaults verified bankruptcy-remote & legally ring-fenced.`
        : `Segregation breach: only ${ringFencedCount}/${evaluated.length} vaults hold bankruptcy-remote ring-fencing.`,
    },
    {
      ruleCode: "MERKLE_RESERVE_BACKING",
      articleReference: "MiCA Art. 36(1) 1:1 Parity Mandate",
      passed: solvencyBackingPass,
      actualValue: coveragePct,
      thresholdValue: 100.0,
      unit: "%",
      detail: solvencyBackingPass
        ? `Ring-fenced reserves cover ${coveragePct.toFixed(2)}% of committed SHA-256 Merkle Root liabilities.`
        : `Reserve backing shortfall: total reserves cover only ${coveragePct.toFixed(2)}% (< 100%) of liabilities.`,
    },
  ];

  const breachedRuleCodes = ruleChecks.filter((c) => !c.passed).map((c) => c.ruleCode);
  const isMicaCompliant = breachedRuleCodes.length === 0;
  const complianceVerdict = isMicaCompliant
    ? "MICA_ART36_COMPLIANT"
    : !singleBankCapPass
    ? "MICA_BREACH_CONCENTRATION_RISK"
    : !bankFloorPass
    ? "MICA_BREACH_SAFEGUARDING_FLOOR"
    : !wamPass
    ? "MICA_BREACH_TBILL_DURATION"
    : "MICA_BREACH_SEGREGATION_OR_BACKING";

  const custodianLei = DEFAULT_CUSTODIAN_LEI;
  const canonicalAlloc = canonicalParts.join("|");
  const reserveAttestationSha256 = sha256Hex(
    `MICA36|3.0.0|${custodianLei}|${emtTier}|${totalReserves}|${totalLiabilities}|${bankDepositBps}|${maxSingleBankBps}|${tBillWamBasisDays}|${isMicaCompliant ? 1 : 0}|${canonicalAlloc}`
  );

  return {
    schemaVersion: MICA_SCHEMA_VERSION,
    custodianLei,
    emtTier,
    scenarioLabel,
    autoRebalanceApplied: autoRebalance,
    totalReservesCents: totalReserves,
    totalLiabilitiesCents: totalLiabilities,
    reserveCoveragePercent: coveragePct,
    bankSafeguardedCents: bankTotalCents,
    bankSafeguardedPercent: bankSafeguardedPct,
    requiredBankFloorPercent: requiredBankFloorPct,
    maxSingleBankCustodianId: maxSingleBankId,
    maxSingleBankPercent: maxSingleBankPct,
    singleBankCapPercent: 25.0,
    tBillWeightedAvgMaturityDays: tBillWamDays,
    maxAllowedWamDays: MAX_TBILL_WAM_DAYS,
    concentrationHhi: hhiAccumulator,
    ringFencedVaultCount: ringFencedCount,
    totalVaultCount: evaluated.length,
    isMicaCompliant,
    complianceVerdict,
    breachedRuleCodes,
    reserveAttestationSha256,
    ruleChecks,
    custodians: rows,
    rebalanceActions,
  };
}

export function exportMicaReserveCsv(report: MicaReserveAuditReport): string {
  const header =
    "custodian_id,legal_name,category,jurisdiction,rating,balance_usd,share_pct,maturity_days,ring_fenced,single_bank_breach,wam_breach";
  const rows = report.custodians.map((row) =>
    [
      row.custodianId,
      `"${row.legalName}"`,
      row.category,
      row.jurisdiction,
      row.creditRating,
      (row.balanceCents / 100).toFixed(2),
      row.sharePercent.toFixed(2),
      row.maturityDays,
      row.isRingFenced ? "True" : "False",
      row.exceedsSingleBankCap ? "True" : "False",
      row.exceedsWamGuideline ? "True" : "False",
    ].join(",")
  );
  return `${header}\n${rows.join("\n")}\n`;
}
