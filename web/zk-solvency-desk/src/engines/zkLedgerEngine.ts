import { sha256Hex } from "./sha256";

export interface DepositorAccount {
  userId: string;
  institutionName: string;
  jurisdiction: string;
  accountSalt: string;
  balanceCents: number;
  currency?: string;
}

export interface MerkleSumNode {
  id: string;
  level: number;
  index: number;
  hash: string;
  sumCents: number;
  userId: string | null;
  isPadding: boolean;
  isTampered: boolean;
}

export interface MerkleSumTreeSnapshot {
  epochId: string;
  rootHash: string;
  rootSumCents: number;
  onChainReservesCents: number;
  depth: number;
  leafCount: number;
  realAccountCount: number;
  reserveRatioPercent: number;
  isSolvent: boolean;
  levels: MerkleSumNode[][];
  accounts: DepositorAccount[];
}

export interface SiblingNode {
  level: number;
  index: number;
  position: "Left" | "Right";
  hash: string;
  sumCents: number;
}

export interface InclusionProof {
  epochId: string;
  userId: string;
  accountSalt: string;
  leafIndex: number;
  balanceCents: number;
  leafHash: string;
  siblings: SiblingNode[];
  expectedRootHash: string;
  expectedRootSumCents: number;
}

export interface ProofVerificationStep {
  level: number;
  direction: "Left" | "Right";
  currentHash: string;
  currentSumCents: number;
  siblingHash: string;
  siblingSumCents: number;
  parentHash: string;
  parentSumCents: number;
  rangeValid: boolean;
}

export interface VerificationReport {
  isValid: boolean;
  isSolvent: boolean;
  hasNegativeBalanceViolation: boolean;
  hasHashMismatch: boolean;
  hasSumMismatch: boolean;
  computedRootHash: string;
  computedRootSumCents: number;
  onChainReservesCents: number;
  reserveRatioPercent: number;
  excessReserveCents: number;
  statusCode: string;
  summary: string;
  steps: ProofVerificationStep[];
}

export type FraudAttackType =
  | "NegativeBalanceInjection"
  | "HiddenLiabilityExclusion"
  | "SiblingHashTamper"
  | "ReserveDeficitFractional";

export interface FraudSimulationResult {
  attackMode: string;
  description: string;
  targetUserId: string;
  injectedDeltaCents: number;
  compromisedTree: MerkleSumTreeSnapshot;
  compromisedProof: InclusionProof;
  verifierReport: VerificationReport;
  compromisedNodeIds: string[];
}

export type HashCircuitFamily = "Poseidon2" | "Sha256";

export interface R1csGateSample {
  gateId: number;
  stage: string;
  constraintExpression: string;
  leftWireA: string;
  rightWireB: string;
  outputWireC: string;
  satisfied: boolean;
}

export interface ProofSystemBenchmark {
  systemName: "Groth16" | "PLONK" | "STARK";
  setupModel: string;
  postQuantum: string;
  proofSizeBytes: number;
  proverTimeMs: number;
  verifierTimeMs: number;
  evmVerifierGas: number;
  curveOrField: string;
}

export interface R1csCircuitReport {
  userCount: number;
  treeDepth: number;
  hashFamily: "POSEIDON2" | "SHA256";
  rangeBitWidth: number;
  rangeConstraintsPerLeaf: number;
  hashConstraintsPerMerge: number;
  sumConstraintsPerMerge: number;
  constraintsPerInclusionProof: number;
  fullEpochConstraints: number;
  witnessSizeBytes: number;
  benchmarks: ProofSystemBenchmark[];
  sampleGates: R1csGateSample[];
}

export interface DvpParticipant {
  accountId: string;
  legalName: string;
  bic: string;
  lei: string;
  cbdcCashCents: number;
  bondUnitsHeld: number;
}

export interface DvpTradeRequest {
  tradeId: string;
  isin: string;
  securityName: string;
  quantityUnits: number;
  unitPriceCents: number;
  currency: string;
  buyer: DvpParticipant;
  seller: DvpParticipant;
  simulateCashShortfall?: boolean;
  simulateBondShortfall?: boolean;
}

export interface DvpLedgerMutation {
  accountId: string;
  cashBeforeCents: number;
  cashAfterCents: number;
  bondsBefore: number;
  bondsAfter: number;
}

export interface DvpSettlementResult {
  tradeId: string;
  status: "SETTLED_ATOMIC" | "REJECTED_ROLLED_BACK";
  isAtomicSuccess: boolean;
  failureReason: string;
  uetr: string;
  settlementNotionalCents: number;
  currency: string;
  isin: string;
  quantityUnits: number;
  settlementCommitmentHash: string;
  preTradeTotalCashCents: number;
  postTradeTotalCashCents: number;
  preTradeTotalBonds: number;
  postTradeTotalBonds: number;
  buyerMutation: DvpLedgerMutation;
  sellerMutation: DvpLedgerMutation;
  iso20022Pacs008Xml: string;
}

export interface SolvencyAttestation {
  schemaVersion: string;
  epochId: string;
  generatedAtUtc: string;
  custodianLei: string;
  merkleRootHash: string;
  totalLiabilityCents: number;
  onChainReservesCents: number;
  reserveRatioPercent: number;
  isSolvent: boolean;
  depositorCount: number;
  treeDepth: number;
  hashAlgorithm: string;
  circuitProfile: string;
  attestationSealSha256: string;
  sampleProof: InclusionProof;
}

export const DEFAULT_EPOCH_ID = "EPOCH-2026-Q4-ZURICH-0419";
export const DEFAULT_CUSTODIAN_LEI = "549300VERIFLOWZKCH09";
export const DEFAULT_ON_CHAIN_RESERVES_CENTS = 52_480_000_000; // $524,800,000.00

export const DEFAULT_ACCOUNTS: readonly DepositorAccount[] = [
  { userId: "ZUR-CUST-001", institutionName: "Helvetia Pension Fund", jurisdiction: "CH", accountSalt: "salt_zur_01_f9a2", balanceCents: 4_850_000_000, currency: "USD" },
  { userId: "ZUR-CUST-002", institutionName: "Swiss Re Treasury Pool", jurisdiction: "CH", accountSalt: "salt_zur_02_c4e8", balanceCents: 6_225_000_000, currency: "USD" },
  { userId: "SGP-MAS-003", institutionName: "Temasek Liquidity Desk", jurisdiction: "SG", accountSalt: "salt_sgp_03_b7d1", balanceCents: 4_180_000_000, currency: "USD" },
  { userId: "LON-CLR-004", institutionName: "LCH Clearnet Collateral", jurisdiction: "GB", accountSalt: "salt_lon_04_8a3f", balanceCents: 5_340_000_000, currency: "USD" },
  { userId: "FRA-ECB-005", institutionName: "Bundesbank Repo Vault", jurisdiction: "DE", accountSalt: "salt_fra_05_2e9c", balanceCents: 3_765_000_000, currency: "USD" },
  { userId: "NYC-DTCC-006", institutionName: "DTCC Settlement Trust", jurisdiction: "US", accountSalt: "salt_nyc_06_6d1b", balanceCents: 4_590_000_000, currency: "USD" },
  { userId: "TYO-BOJ-007", institutionName: "Nomura Institutional Custody", jurisdiction: "JP", accountSalt: "salt_tyo_07_9f4a", balanceCents: 2_910_000_000, currency: "USD" },
  { userId: "ZUR-SNB-008", institutionName: "SIX Digital Exchange Pool", jurisdiction: "CH", accountSalt: "salt_zur_08_1c5e", balanceCents: 3_475_000_000, currency: "USD" },
  { userId: "LUX-CLR-009", institutionName: "Clearstream Bond Reserve", jurisdiction: "LU", accountSalt: "salt_lux_09_4b8d", balanceCents: 2_260_000_000, currency: "USD" },
  { userId: "HKG-HKM-010", institutionName: "HKMA mBridge Settlement", jurisdiction: "HK", accountSalt: "salt_hkg_10_7e2a", balanceCents: 1_985_000_000, currency: "USD" },
  { userId: "OSL-NBIM-011", institutionName: "Nordic Sovereign Wealth", jurisdiction: "NO", accountSalt: "salt_osl_11_3a6c", balanceCents: 2_730_000_000, currency: "USD" },
  { userId: "PAR-BNP-012", institutionName: "Euroclear Collateral Desk", jurisdiction: "FR", accountSalt: "salt_par_12_5d9f", balanceCents: 1_845_000_000, currency: "USD" },
  { userId: "AUH-ADIA-013", institutionName: "Abu Dhabi Treasury Custody", jurisdiction: "AE", accountSalt: "salt_auh_13_8c1e", balanceCents: 1_620_000_000, currency: "USD" },
  { userId: "TOR-CDS-014", institutionName: "Maple Leaf Fixed Income", jurisdiction: "CA", accountSalt: "salt_tor_14_0f7b", balanceCents: 1_195_000_000, currency: "USD" },
  { userId: "SYD-RBA-015", institutionName: "ASX Clearing Liquidity", jurisdiction: "AU", accountSalt: "salt_syd_15_6a4d", balanceCents: 740_000_000, currency: "USD" },
  { userId: "GVA-BIS-016", institutionName: "BIS Innovation Hub Vault", jurisdiction: "CH", accountSalt: "salt_gva_16_e3b9", balanceCents: 540_000_000, currency: "USD" },
];

export function createDefaultDvpTrade(): DvpTradeRequest {
  return {
    tradeId: "DVP-CH-2026-009412",
    isin: "CH0557778310",
    securityName: "Swiss Confederation 2.25% 2036 Sovereign Bond",
    quantityUnits: 25_000,
    unitPriceCents: 101_400,
    currency: "CHF",
    buyer: {
      accountId: "ZUR-CUST-001",
      legalName: "Helvetia Pension Fund AG",
      bic: "HELVCHZZXXX",
      lei: "549300HELVETIA000001",
      cbdcCashCents: 4_850_000_000,
      bondUnitsHeld: 12_000,
    },
    seller: {
      accountId: "ZUR-SNB-008",
      legalName: "SIX Digital Exchange Clearing AG",
      bic: "SDEXCHZZXXX",
      lei: "549300SIXDIGITAL0008",
      cbdcCashCents: 3_475_000_000,
      bondUnitsHeld: 85_000,
    },
  };
}

export function computeLeafHash(accountSalt: string, userId: string, balanceCents: number): string {
  return sha256Hex(`LEAF|${accountSalt}|${userId}|${balanceCents}`);
}

export function computeInternalHash(
  leftHash: string,
  leftSumCents: number,
  rightHash: string,
  rightSumCents: number
): string {
  return sha256Hex(`NODE|${leftHash}|${leftSumCents}|${rightHash}|${rightSumCents}`);
}

function nextPowerOfTwo(n: number): number {
  let power = 1;
  while (power < n) {
    power <<= 1;
  }
  return power;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function buildMerkleSumTree(
  accounts: readonly DepositorAccount[],
  onChainReservesCents: number,
  epochId: string = DEFAULT_EPOCH_ID,
  allowNegativeForFraudSimulation = false
): MerkleSumTreeSnapshot {
  if (!accounts || accounts.length === 0) {
    throw new Error("At least one depositor account is required.");
  }
  if (onChainReservesCents < 0) {
    throw new Error("On-chain reserves cannot be negative.");
  }
  if (!allowNegativeForFraudSimulation) {
    for (const acct of accounts) {
      if (acct.balanceCents < 0) {
        throw new Error(
          `ZK non-negativity invariant violated during honest tree construction: account ${acct.userId} has negative balance ${acct.balanceCents}.`
        );
      }
    }
  }

  const paddedLeafCount = nextPowerOfTwo(Math.max(2, accounts.length));
  const leaves: MerkleSumNode[] = [];

  for (let i = 0; i < paddedLeafCount; i++) {
    if (i < accounts.length) {
      const acct = accounts[i];
      leaves.push({
        id: `L0-${i}`,
        level: 0,
        index: i,
        hash: computeLeafHash(acct.accountSalt, acct.userId, acct.balanceCents),
        sumCents: acct.balanceCents,
        userId: acct.userId,
        isPadding: false,
        isTampered: acct.balanceCents < 0,
      });
    } else {
      const padSalt = `PAD_SALT_${i}`;
      const padUser = `PAD_${i}`;
      leaves.push({
        id: `L0-${i}`,
        level: 0,
        index: i,
        hash: computeLeafHash(padSalt, padUser, 0),
        sumCents: 0,
        userId: null,
        isPadding: true,
        isTampered: false,
      });
    }
  }

  const levels: MerkleSumNode[][] = [leaves];
  let currentLevel = leaves;
  let levelNum = 1;

  while (currentLevel.length > 1) {
    const nextLevel: MerkleSumNode[] = [];
    for (let i = 0; i < currentLevel.length; i += 2) {
      const left = currentLevel[i];
      const right = currentLevel[i + 1];
      const parentSum = left.sumCents + right.sumCents;
      const parentHash = computeInternalHash(left.hash, left.sumCents, right.hash, right.sumCents);
      nextLevel.push({
        id: `L${levelNum}-${i / 2}`,
        level: levelNum,
        index: i / 2,
        hash: parentHash,
        sumCents: parentSum,
        userId: null,
        isPadding: left.isPadding && right.isPadding,
        isTampered: left.isTampered || right.isTampered,
      });
    }
    levels.push(nextLevel);
    currentLevel = nextLevel;
    levelNum++;
  }

  const root = currentLevel[0];
  const reserveRatio = root.sumCents > 0 ? round2((onChainReservesCents / root.sumCents) * 100) : 100;
  const hasAnyNegativeLeaf = leaves.some((l) => l.sumCents < 0);
  const isSolvent = !hasAnyNegativeLeaf && onChainReservesCents >= root.sumCents;

  return {
    epochId,
    rootHash: root.hash,
    rootSumCents: root.sumCents,
    onChainReservesCents,
    depth: levels.length - 1,
    leafCount: paddedLeafCount,
    realAccountCount: accounts.length,
    reserveRatioPercent: reserveRatio,
    isSolvent,
    levels,
    accounts: accounts.map((a) => ({ ...a })),
  };
}

export function generateInclusionProof(tree: MerkleSumTreeSnapshot, userId: string): InclusionProof {
  const leaves = tree.levels[0];
  const leafIndex = leaves.findIndex((l) => l.userId === userId);
  if (leafIndex < 0) {
    throw new Error(`Depositor '${userId}' was not found in epoch '${tree.epochId}'.`);
  }

  const acct = tree.accounts.find((a) => a.userId === userId);
  if (!acct) {
    throw new Error(`Account metadata for '${userId}' not found.`);
  }

  const siblings: SiblingNode[] = [];
  let currentIndex = leafIndex;

  for (let level = 0; level < tree.depth; level++) {
    const isRightChild = currentIndex % 2 === 1;
    const siblingIndex = isRightChild ? currentIndex - 1 : currentIndex + 1;
    const siblingNode = tree.levels[level][siblingIndex];
    siblings.push({
      level,
      index: siblingIndex,
      position: isRightChild ? "Left" : "Right",
      hash: siblingNode.hash,
      sumCents: siblingNode.sumCents,
    });
    currentIndex = Math.floor(currentIndex / 2);
  }

  return {
    epochId: tree.epochId,
    userId: acct.userId,
    accountSalt: acct.accountSalt,
    leafIndex,
    balanceCents: acct.balanceCents,
    leafHash: leaves[leafIndex].hash,
    siblings,
    expectedRootHash: tree.rootHash,
    expectedRootSumCents: tree.rootSumCents,
  };
}

export function verifyInclusionAndSolvency(
  proof: InclusionProof,
  onChainReservesCents: number
): VerificationReport {
  const steps: ProofVerificationStep[] = [];
  let hasNegativeViolation = proof.balanceCents < 0;

  let currentHash = computeLeafHash(proof.accountSalt, proof.userId, proof.balanceCents);
  let currentSum = proof.balanceCents;
  const leafHashMatches = currentHash.toLowerCase() === proof.leafHash.toLowerCase();

  for (const sibling of proof.siblings) {
    const siblingRangeValid = sibling.sumCents >= 0 && currentSum >= 0;
    if (!siblingRangeValid) {
      hasNegativeViolation = true;
    }

    const parentSum = currentSum + sibling.sumCents;
    const parentHash =
      sibling.position === "Left"
        ? computeInternalHash(sibling.hash, sibling.sumCents, currentHash, currentSum)
        : computeInternalHash(currentHash, currentSum, sibling.hash, sibling.sumCents);

    steps.push({
      level: sibling.level,
      direction: sibling.position,
      currentHash,
      currentSumCents: currentSum,
      siblingHash: sibling.hash,
      siblingSumCents: sibling.sumCents,
      parentHash,
      parentSumCents: parentSum,
      rangeValid: siblingRangeValid && parentSum >= 0,
    });

    currentHash = parentHash;
    currentSum = parentSum;
  }

  const hasHashMismatch =
    !leafHashMatches || currentHash.toLowerCase() !== proof.expectedRootHash.toLowerCase();
  const hasSumMismatch = currentSum !== proof.expectedRootSumCents;
  const isSolvent = !hasNegativeViolation && onChainReservesCents >= currentSum;
  const isValid = !hasNegativeViolation && !hasHashMismatch && !hasSumMismatch && isSolvent;

  const excessReserves = onChainReservesCents - currentSum;
  const reserveRatio = currentSum > 0 ? round2((onChainReservesCents / currentSum) * 100) : 0;

  let statusCode: string;
  let summary: string;

  if (hasNegativeViolation) {
    statusCode = "ZK_RANGE_INVARIANT_BROKEN";
    summary =
      "Negative balance range violation detected on Merkle-Sum path. Non-negativity zk-SNARK constraint rejects liability suppression.";
  } else if (hasHashMismatch) {
    statusCode = "MERKLE_ROOT_HASH_MISMATCH";
    summary =
      "Cryptographic SHA-256 commitment mismatch. Depositor balance or internal branch was altered after root publication.";
  } else if (hasSumMismatch) {
    statusCode = "MERKLE_SUM_MISMATCH";
    summary = "Aggregated subtree liability sum diverges from published sovereign root sum.";
  } else if (!isSolvent) {
    statusCode = "INSOLVENT_RESERVE_DEFICIT";
    summary = `Verified on-chain reserves (${formatUsdFromCents(onChainReservesCents)}) fall below committed client liabilities (${formatUsdFromCents(currentSum)}).`;
  } else {
    statusCode = "VERIFIED_SOLVENT";
    summary = `O(log N) inclusion verified across ${proof.siblings.length} SHA-256 hops with ${reserveRatio.toFixed(2)}% reserve coverage.`;
  }

  return {
    isValid,
    isSolvent,
    hasNegativeBalanceViolation: hasNegativeViolation,
    hasHashMismatch,
    hasSumMismatch,
    computedRootHash: currentHash,
    computedRootSumCents: currentSum,
    onChainReservesCents,
    reserveRatioPercent: reserveRatio,
    excessReserveCents: excessReserves,
    statusCode,
    summary,
    steps,
  };
}

export function collectPathNodeIds(leafIndex: number, depth: number): string[] {
  const ids: string[] = [];
  let idx = leafIndex;
  for (let level = 0; level <= depth; level++) {
    ids.push(`L${level}-${idx}`);
    idx = Math.floor(idx / 2);
  }
  return ids;
}

function markTamperedPath(tree: MerkleSumTreeSnapshot, leafIndex: number): MerkleSumTreeSnapshot {
  const tampered = new Set(collectPathNodeIds(leafIndex, tree.depth));
  return {
    ...tree,
    levels: tree.levels.map((level) =>
      level.map((n) => (tampered.has(n.id) ? { ...n, isTampered: true } : n))
    ),
  };
}

export function simulateFraud(
  honestAccounts: readonly DepositorAccount[],
  onChainReservesCents: number,
  attackType: FraudAttackType,
  targetUserId?: string,
  deltaCents = 4_200_000_000
): FraudSimulationResult {
  const effectiveDelta = deltaCents > 0 ? deltaCents : 4_200_000_000;
  let targetIdx = targetUserId
    ? honestAccounts.findIndex((a) => a.userId === targetUserId)
    : 0;
  if (targetIdx < 0) {
    targetIdx = 0;
  }
  const effectiveUser = honestAccounts[targetIdx].userId;

  if (attackType === "NegativeBalanceInjection") {
    const mutated = honestAccounts.map((a) => ({ ...a }));
    const poisonSlot = mutated.length - 1;
    mutated[poisonSlot] = {
      ...mutated[poisonSlot],
      userId: "PHANTOM-NEG-999",
      institutionName: "Adversarial Ghost Liability Account",
      balanceCents: -effectiveDelta,
    };

    const stressedReserves = Math.min(onChainReservesCents, 46_000_000_000);
    const poisonedTree = buildMerkleSumTree(
      mutated,
      stressedReserves,
      `${DEFAULT_EPOCH_ID}-ATTACK-NEG`,
      true
    );
    const poisonedProof = generateInclusionProof(poisonedTree, "PHANTOM-NEG-999");
    const report = verifyInclusionAndSolvency(poisonedProof, stressedReserves);

    return {
      attackMode: "NEGATIVE_BALANCE_INJECTION",
      description:
        "Adversarial custodian injects a phantom -$42.00M balance leaf to artificially depress the Merkle Root Sum below depleted reserves. Blocked by 64-bit ZK non-negativity range constraint.",
      targetUserId: "PHANTOM-NEG-999",
      injectedDeltaCents: -effectiveDelta,
      compromisedTree: poisonedTree,
      compromisedProof: poisonedProof,
      verifierReport: report,
      compromisedNodeIds: collectPathNodeIds(poisonSlot, poisonedTree.depth),
    };
  }

  if (attackType === "HiddenLiabilityExclusion") {
    const honestTarget = honestAccounts[targetIdx];
    const shavedBalance = Math.max(0, honestTarget.balanceCents - effectiveDelta);
    const actualRemoved = honestTarget.balanceCents - shavedBalance;

    const mutated = honestAccounts.map((a, idx) =>
      idx === targetIdx ? { ...a, balanceCents: shavedBalance } : { ...a }
    );

    const forgedTree = buildMerkleSumTree(
      mutated,
      onChainReservesCents,
      `${DEFAULT_EPOCH_ID}-ATTACK-HIDE`
    );
    const annotatedTree = markTamperedPath(forgedTree, targetIdx);
    const forgedSiblingProof = generateInclusionProof(annotatedTree, effectiveUser);
    const depositorChallengeProof: InclusionProof = {
      ...forgedSiblingProof,
      balanceCents: honestTarget.balanceCents,
      leafHash: computeLeafHash(
        honestTarget.accountSalt,
        honestTarget.userId,
        honestTarget.balanceCents
      ),
    };
    const report = verifyInclusionAndSolvency(depositorChallengeProof, onChainReservesCents);

    return {
      attackMode: "HIDDEN_LIABILITY_EXCLUSION",
      description: `Custodian silently omitted ${formatUsdFromCents(actualRemoved)} from ${effectiveUser}'s committed liability before publishing the root. Depositor's independent O(log N) receipt verification immediately breaks the SHA-256 root commitment.`,
      targetUserId: effectiveUser,
      injectedDeltaCents: -actualRemoved,
      compromisedTree: annotatedTree,
      compromisedProof: depositorChallengeProof,
      verifierReport: report,
      compromisedNodeIds: collectPathNodeIds(targetIdx, annotatedTree.depth),
    };
  }

  if (attackType === "SiblingHashTamper") {
    const honestTree = buildMerkleSumTree(honestAccounts, onChainReservesCents);
    const annotatedTree = markTamperedPath(honestTree, targetIdx);
    const proof = generateInclusionProof(annotatedTree, effectiveUser);
    const siblings = proof.siblings.map((s) => ({ ...s }));
    if (siblings.length > 0) {
      const tamperLevel = Math.min(1, siblings.length - 1);
      const oldHash = siblings[tamperLevel].hash;
      siblings[tamperLevel].hash = (oldHash[0] === "f" ? "0" : "f") + oldHash.slice(1);
    }
    const tamperedProof: InclusionProof = { ...proof, siblings };
    const report = verifyInclusionAndSolvency(tamperedProof, onChainReservesCents);

    return {
      attackMode: "SIBLING_HASH_TAMPER",
      description: `Intermediate SHA-256 sibling digest tampered along ${effectiveUser}'s verification path. Root commitment fails cryptographic equality.`,
      targetUserId: effectiveUser,
      injectedDeltaCents: 0,
      compromisedTree: annotatedTree,
      compromisedProof: tamperedProof,
      verifierReport: report,
      compromisedNodeIds: collectPathNodeIds(targetIdx, annotatedTree.depth),
    };
  }

  // ReserveDeficitFractional
  const totalLiabilities = honestAccounts.reduce((acc, a) => acc + a.balanceCents, 0);
  const deficitReserves = Math.max(0, totalLiabilities - effectiveDelta);
  const deficitTree = buildMerkleSumTree(
    honestAccounts,
    deficitReserves,
    `${DEFAULT_EPOCH_ID}-ATTACK-DEFICIT`
  );
  const annotatedTree = markTamperedPath(deficitTree, targetIdx);
  const proof = generateInclusionProof(annotatedTree, effectiveUser);
  const report = verifyInclusionAndSolvency(proof, deficitReserves);

  return {
    attackMode: "RESERVE_DEFICIT_FRACTIONAL",
    description: `Merkle Sum Tree is intact, but verified on-chain reserves fall short of total depositor liabilities by ${formatUsdFromCents(effectiveDelta)}. Solvency inequality Assets >= RootSum fails.`,
    targetUserId: effectiveUser,
    injectedDeltaCents: -effectiveDelta,
    compromisedTree: annotatedTree,
    compromisedProof: proof,
    verifierReport: report,
    compromisedNodeIds: collectPathNodeIds(targetIdx, annotatedTree.depth),
  };
}

export function analyzeR1csCircuit(
  userCount: number,
  hashFamily: HashCircuitFamily = "Poseidon2",
  rangeBitWidth = 64
): R1csCircuitReport {
  const clampedUsers = Math.max(2, Math.min(100_000_000, Math.floor(userCount)));
  const bitWidth = Math.max(32, Math.min(128, Math.floor(rangeBitWidth)));
  const treeDepth = Math.ceil(Math.log2(clampedUsers));

  const rangeConstraintsPerLeaf = bitWidth + 1;
  const hashConstraintsPerMerge = hashFamily === "Poseidon2" ? 240 : 27_280;
  const sumConstraintsPerMerge = 2;
  const leafCommitmentConstraints = hashConstraintsPerMerge;
  const solvencyInequalityConstraints = bitWidth + 2;

  const constraintsPerInclusionProof =
    rangeConstraintsPerLeaf +
    leafCommitmentConstraints +
    treeDepth * (hashConstraintsPerMerge + sumConstraintsPerMerge + rangeConstraintsPerLeaf) +
    solvencyInequalityConstraints;

  const internalNodes = clampedUsers - 1;
  const fullEpochConstraints =
    clampedUsers * (rangeConstraintsPerLeaf + leafCommitmentConstraints) +
    internalNodes * (hashConstraintsPerMerge + sumConstraintsPerMerge) +
    solvencyInequalityConstraints;

  const witnessSizeBytes = constraintsPerInclusionProof * 32;

  const logC = Math.log2(Math.max(16, constraintsPerInclusionProof));
  const grothProverMs = round2(18.0 + constraintsPerInclusionProof * 0.0042 + logC * 1.4);
  const plonkProverMs = round2(29.0 + constraintsPerInclusionProof * 0.0078 + logC * 2.1);
  const starkProverMs = round2(14.0 + constraintsPerInclusionProof * 0.0031 + logC * 3.8);
  const starkProofBytes = Math.round(34_816 + logC * logC * 168.0);

  const benchmarks: ProofSystemBenchmark[] = [
    {
      systemName: "Groth16",
      setupModel: "Per-Circuit Ceremony",
      postQuantum: "No (BN254 Pairing)",
      proofSizeBytes: 192,
      proverTimeMs: grothProverMs,
      verifierTimeMs: 1.85,
      evmVerifierGas: 218_400,
      curveOrField: "BN254 (alt_bn128)",
    },
    {
      systemName: "PLONK",
      setupModel: "Universal SRS (KZG)",
      postQuantum: "No (KZG Polynomial)",
      proofSizeBytes: 768,
      proverTimeMs: plonkProverMs,
      verifierTimeMs: 3.4,
      evmVerifierGas: 312_900,
      curveOrField: "BN254 + Custom Gates",
    },
    {
      systemName: "STARK",
      setupModel: "Transparent (No Setup)",
      postQuantum: "Yes (Collision-Resistant Hash)",
      proofSizeBytes: starkProofBytes,
      proverTimeMs: starkProverMs,
      verifierTimeMs: round2(6.2 + logC * 0.42),
      evmVerifierGas: 1_485_000,
      curveOrField: "Goldilocks 64-bit FRI",
    },
  ];

  const sampleGates: R1csGateSample[] = [
    { gateId: 1, stage: "RANGE_BIT_0", constraintExpression: "b_0 * (1 - b_0) = 0", leftWireA: "w[b_0] = 0", rightWireB: "1 - w[b_0] = 1", outputWireC: "0", satisfied: true },
    { gateId: 2, stage: "RANGE_BIT_63", constraintExpression: "b_63 * (1 - b_63) = 0", leftWireA: "w[b_63] = 0", rightWireB: "1 - w[b_63] = 1", outputWireC: "0", satisfied: true },
    { gateId: 3, stage: "BALANCE_RECOMPOSE", constraintExpression: "sum(b_i * 2^i) * 1 = balance_cents", leftWireA: "4850000000", rightWireB: "1", outputWireC: "4850000000", satisfied: true },
    { gateId: 4, stage: "LEAF_HASH_SBOX", constraintExpression: "s_0^5 = s_0_quintic", leftWireA: "state[0]^2", rightWireB: "state[0]^3", outputWireC: "sbox_out[0]", satisfied: true },
    { gateId: 5, stage: "MERKLE_SUM_ADD", constraintExpression: "(left_sum + right_sum) * 1 = parent_sum", leftWireA: "11075000000", rightWireB: "1", outputWireC: "11075000000", satisfied: true },
    { gateId: 6, stage: "SOLVENCY_SLACK", constraintExpression: "(reserves - root_sum) * 1 = slack_ge_0", leftWireA: "4230000000", rightWireB: "1", outputWireC: "4230000000", satisfied: true },
  ];

  return {
    userCount: clampedUsers,
    treeDepth,
    hashFamily: hashFamily === "Poseidon2" ? "POSEIDON2" : "SHA256",
    rangeBitWidth: bitWidth,
    rangeConstraintsPerLeaf,
    hashConstraintsPerMerge,
    sumConstraintsPerMerge,
    constraintsPerInclusionProof,
    fullEpochConstraints,
    witnessSizeBytes,
    benchmarks,
    sampleGates,
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildDeterministicUetr(tradeId: string, isin: string, notionalCents: number): string {
  const h = sha256Hex(`UETR|${tradeId}|${isin}|${notionalCents}`);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export function executeAtomicDvP(request: DvpTradeRequest): DvpSettlementResult {
  if (request.quantityUnits <= 0 || request.unitPriceCents <= 0) {
    throw new Error("Trade quantity and unit price must be strictly positive.");
  }

  const notionalCents = request.quantityUnits * request.unitPriceCents;
  const buyerCashAvailable = request.simulateCashShortfall
    ? Math.max(0, notionalCents - 500_000_000)
    : request.buyer.cbdcCashCents;
  const sellerBondsAvailable = request.simulateBondShortfall
    ? Math.max(0, request.quantityUnits - 5_000)
    : request.seller.bondUnitsHeld;

  const preTotalCash = buyerCashAvailable + request.seller.cbdcCashCents;
  const preTotalBonds = request.buyer.bondUnitsHeld + sellerBondsAvailable;
  const uetr = buildDeterministicUetr(request.tradeId, request.isin, notionalCents);

  let failureReason = "";
  if (request.buyer.lei.length !== 20 || request.seller.lei.length !== 20) {
    failureReason =
      "ISO 17442 LEI validation failed: counterparty Legal Entity Identifier must be 20 characters.";
  } else if (buyerCashAvailable < notionalCents) {
    failureReason = `ATOMIC_ROLLBACK_CASH_SHORTFALL: Buyer wCBDC balance (${formatAmount(buyerCashAvailable, request.currency)}) is below required DvP notional (${formatAmount(notionalCents, request.currency)}). Zero legs mutated.`;
  } else if (sellerBondsAvailable < request.quantityUnits) {
    failureReason = `ATOMIC_ROLLBACK_BOND_SHORTFALL: Seller tokenized bond inventory (${sellerBondsAvailable.toLocaleString("en-US")} units of ${request.isin}) is below required delivery (${request.quantityUnits.toLocaleString("en-US")} units). Zero legs mutated.`;
  }

  const isSuccess = failureReason.length === 0;
  const buyerCashAfter = isSuccess ? buyerCashAvailable - notionalCents : buyerCashAvailable;
  const sellerCashAfter = isSuccess
    ? request.seller.cbdcCashCents + notionalCents
    : request.seller.cbdcCashCents;
  const buyerBondsAfter = isSuccess
    ? request.buyer.bondUnitsHeld + request.quantityUnits
    : request.buyer.bondUnitsHeld;
  const sellerBondsAfter = isSuccess
    ? sellerBondsAvailable - request.quantityUnits
    : sellerBondsAvailable;

  const postTotalCash = buyerCashAfter + sellerCashAfter;
  const postTotalBonds = buyerBondsAfter + sellerBondsAfter;
  const status: "SETTLED_ATOMIC" | "REJECTED_ROLLED_BACK" = isSuccess
    ? "SETTLED_ATOMIC"
    : "REJECTED_ROLLED_BACK";

  const commitmentHash = sha256Hex(
    `DVP|${request.tradeId}|${status}|${uetr}|${request.isin}|${request.quantityUnits}|${notionalCents}|${request.currency}|${request.buyer.lei}|${request.seller.lei}`
  );

  const amountFormatted = (notionalCents / 100).toFixed(2);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pacs.008.001.10">
  <FIToFICstmrCdtTrf>
    <GrpHdr>
      <MsgId>${escapeXml(request.tradeId)}</MsgId>
      <CreDtTm>2026-12-04T04:00:00Z</CreDtTm>
      <NbOfTxs>1</NbOfTxs>
      <SttlmInf>
        <SttlmMtd>CLRG</SttlmMtd>
        <ClrSys><Prtry>VERIFLOW-ZK-DVP-M1</Prtry></ClrSys>
      </SttlmInf>
    </GrpHdr>
    <CdtTrfTxInf>
      <PmtId>
        <EndToEndId>${escapeXml(request.tradeId)}-DVP-LEG</EndToEndId>
        <UETR>${uetr}</UETR>
      </PmtId>
      <IntrBkSttlmAmt Ccy="${escapeXml(request.currency)}">${amountFormatted}</IntrBkSttlmAmt>
      <Dbtr>
        <Nm>${escapeXml(request.buyer.legalName)}</Nm>
        <Id><OrgId><LEI>${escapeXml(request.buyer.lei)}</LEI></OrgId></Id>
      </Dbtr>
      <DbtrAgt><FinInstnId><BICFI>${escapeXml(request.buyer.bic)}</BICFI></FinInstnId></DbtrAgt>
      <CdtrAgt><FinInstnId><BICFI>${escapeXml(request.seller.bic)}</BICFI></FinInstnId></CdtrAgt>
      <Cdtr>
        <Nm>${escapeXml(request.seller.legalName)}</Nm>
        <Id><OrgId><LEI>${escapeXml(request.seller.lei)}</LEI></OrgId></Id>
      </Cdtr>
      <RmtInf>
        <Ustrd>DVP_STATUS=${status};ISIN=${escapeXml(request.isin)};QTY=${request.quantityUnits};ZK_COMMIT=${commitmentHash.slice(0, 24)}</Ustrd>
      </RmtInf>
    </CdtTrfTxInf>
  </FIToFICstmrCdtTrf>
</Document>`;

  return {
    tradeId: request.tradeId,
    status,
    isAtomicSuccess: isSuccess,
    failureReason,
    uetr,
    settlementNotionalCents: notionalCents,
    currency: request.currency,
    isin: request.isin,
    quantityUnits: request.quantityUnits,
    settlementCommitmentHash: commitmentHash,
    preTradeTotalCashCents: preTotalCash,
    postTradeTotalCashCents: postTotalCash,
    preTradeTotalBonds: preTotalBonds,
    postTradeTotalBonds: postTotalBonds,
    buyerMutation: {
      accountId: request.buyer.accountId,
      cashBeforeCents: buyerCashAvailable,
      cashAfterCents: buyerCashAfter,
      bondsBefore: request.buyer.bondUnitsHeld,
      bondsAfter: buyerBondsAfter,
    },
    sellerMutation: {
      accountId: request.seller.accountId,
      cashBeforeCents: request.seller.cbdcCashCents,
      cashAfterCents: sellerCashAfter,
      bondsBefore: sellerBondsAvailable,
      bondsAfter: sellerBondsAfter,
    },
    iso20022Pacs008Xml: xml,
  };
}

export function generateSolvencyAttestation(
  tree: MerkleSumTreeSnapshot,
  sampleUserId: string,
  custodianLei: string = DEFAULT_CUSTODIAN_LEI,
  circuitProfile = "Groth16-BN254-Poseidon2-Range64"
): SolvencyAttestation {
  const sampleProof = generateInclusionProof(tree, sampleUserId);
  const generatedAtUtc = "2026-12-04T04:00:00Z";
  const boolStr = tree.isSolvent ? "True" : "False";
  const sealPayload = `ATTEST|1.0.0|${tree.epochId}|${custodianLei}|${tree.rootHash}|${tree.rootSumCents}|${tree.onChainReservesCents}|${boolStr}|${circuitProfile}`;
  const attestationSealSha256 = sha256Hex(sealPayload);

  return {
    schemaVersion: "veriflow.solvency.attestation/v1.0",
    epochId: tree.epochId,
    generatedAtUtc,
    custodianLei,
    merkleRootHash: tree.rootHash,
    totalLiabilityCents: tree.rootSumCents,
    onChainReservesCents: tree.onChainReservesCents,
    reserveRatioPercent: tree.reserveRatioPercent,
    isSolvent: tree.isSolvent,
    depositorCount: tree.realAccountCount,
    treeDepth: tree.depth,
    hashAlgorithm: "SHA-256-MERKLE-SUM",
    circuitProfile,
    attestationSealSha256,
    sampleProof,
  };
}

export function formatUsdFromCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const absDollars = Math.abs(cents) / 100;
  return `${sign}$${absDollars.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatAmount(cents: number, currency: string): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents) / 100;
  return `${sign}${abs.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

export function formatCompactUsd(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const absDollars = Math.abs(cents) / 100;
  if (absDollars >= 1_000_000_000) {
    return `${sign}$${(absDollars / 1_000_000_000).toFixed(2)}B`;
  }
  if (absDollars >= 1_000_000) {
    return `${sign}$${(absDollars / 1_000_000).toFixed(2)}M`;
  }
  if (absDollars >= 1_000) {
    return `${sign}$${(absDollars / 1_000).toFixed(1)}K`;
  }
  return `${sign}$${absDollars.toFixed(0)}`;
}

export function shortHash(hash: string, prefix = 10, suffix = 6): string {
  if (hash.length <= prefix + suffix + 3) {
    return hash;
  }
  return `${hash.slice(0, prefix)}...${hash.slice(-suffix)}`;
}
