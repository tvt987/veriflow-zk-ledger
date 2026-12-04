import { describe, expect, it } from "vitest";
import { sha256Hex } from "./sha256";
import {
  DEFAULT_ACCOUNTS,
  DEFAULT_ON_CHAIN_RESERVES_CENTS,
  analyzeR1csCircuit,
  buildMerkleSumTree,
  computeInternalHash,
  computeLeafHash,
  createDefaultDvpTrade,
  executeAtomicDvP,
  formatCompactUsd,
  formatUsdFromCents,
  generateInclusionProof,
  generateSolvencyAttestation,
  simulateFraud,
  verifyInclusionAndSolvency,
} from "./zkLedgerEngine";

describe("FIPS 180-4 SHA-256 Engine", () => {
  it("matches NIST standard test vector for 'abc'", () => {
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
  });

  it("matches NIST empty-string test vector", () => {
    expect(sha256Hex("")).toBe(
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    );
  });

  it("matches NIST multi-block 448-bit test vector", () => {
    expect(sha256Hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")).toBe(
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
    );
  });
});

describe("Merkle Sum Tree Proof-of-Solvency Engine", () => {
  it("builds a deterministic 64-char SHA-256 root and exact institutional liability sum", () => {
    const treeA = buildMerkleSumTree(DEFAULT_ACCOUNTS, DEFAULT_ON_CHAIN_RESERVES_CENTS);
    const treeB = buildMerkleSumTree(DEFAULT_ACCOUNTS, DEFAULT_ON_CHAIN_RESERVES_CENTS);

    expect(treeA.rootHash).toBe(treeB.rootHash);
    expect(treeA.rootHash).toBe(
      "61e7c82b8a5bd5bd5bb3ba0831c16a4166c85dd7685eaafe9c04f27e7612e923"
    );
    expect(treeA.rootHash).toHaveLength(64);
    expect(treeA.rootSumCents).toBe(48_250_000_000);
    expect(treeA.leafCount).toBe(16);
    expect(treeA.depth).toBe(4);
    expect(treeA.reserveRatioPercent).toBe(108.77);
    expect(treeA.isSolvent).toBe(true);
  });

  it("produces deterministic leaf and internal node hashes", () => {
    const h0 = computeLeafHash("salt_zur_01_f9a2", "ZUR-CUST-001", 4_850_000_000);
    const h1 = computeLeafHash("salt_zur_02_c4e8", "ZUR-CUST-002", 6_225_000_000);
    const parent = computeInternalHash(h0, 4_850_000_000, h1, 6_225_000_000);

    const tree = buildMerkleSumTree(DEFAULT_ACCOUNTS, DEFAULT_ON_CHAIN_RESERVES_CENTS);
    expect(tree.levels[0][0].hash).toBe(h0);
    expect(tree.levels[0][1].hash).toBe(h1);
    expect(tree.levels[1][0].hash).toBe(parent);
    expect(tree.levels[1][0].sumCents).toBe(11_075_000_000);
  });

  it("pads non-power-of-two depositor lists cleanly without altering root liability", () => {
    const subset = DEFAULT_ACCOUNTS.slice(0, 5);
    const expectedSum = subset.reduce((s, a) => s + a.balanceCents, 0);
    const tree = buildMerkleSumTree(subset, expectedSum + 500_000);

    expect(tree.leafCount).toBe(8);
    expect(tree.depth).toBe(3);
    expect(tree.rootSumCents).toBe(expectedSum);
    expect(tree.levels[0].filter((n) => n.isPadding)).toHaveLength(3);
  });

  it("rejects negative depositor balances during honest tree construction", () => {
    expect(() =>
      buildMerkleSumTree(
        [
          {
            userId: "BAD-1",
            institutionName: "Ghost",
            jurisdiction: "CH",
            accountSalt: "s1",
            balanceCents: -100,
          },
        ],
        10_000
      )
    ).toThrow(/non-negativity invariant/i);
  });

  it("verifies O(log N) inclusion proofs for all 16 institutional depositors", () => {
    const tree = buildMerkleSumTree(DEFAULT_ACCOUNTS, DEFAULT_ON_CHAIN_RESERVES_CENTS);

    for (const acct of DEFAULT_ACCOUNTS) {
      const proof = generateInclusionProof(tree, acct.userId);
      const report = verifyInclusionAndSolvency(proof, DEFAULT_ON_CHAIN_RESERVES_CENTS);

      expect(proof.siblings).toHaveLength(4);
      expect(report.isValid).toBe(true);
      expect(report.isSolvent).toBe(true);
      expect(report.hasNegativeBalanceViolation).toBe(false);
      expect(report.hasHashMismatch).toBe(false);
      expect(report.statusCode).toBe("VERIFIED_SOLVENT");
      expect(report.computedRootHash).toBe(tree.rootHash);
      expect(report.computedRootSumCents).toBe(tree.rootSumCents);
    }
  });

  it("rejects tampered leaf balance in inclusion proof", () => {
    const tree = buildMerkleSumTree(DEFAULT_ACCOUNTS, DEFAULT_ON_CHAIN_RESERVES_CENTS);
    const proof = generateInclusionProof(tree, "ZUR-CUST-002");
    const tampered = { ...proof, balanceCents: proof.balanceCents - 500_000 };

    const report = verifyInclusionAndSolvency(tampered, DEFAULT_ON_CHAIN_RESERVES_CENTS);
    expect(report.isValid).toBe(false);
    expect(report.hasHashMismatch).toBe(true);
    expect(report.hasSumMismatch).toBe(true);
    expect(report.statusCode).toBe("MERKLE_ROOT_HASH_MISMATCH");
  });

  it("rejects tampered sibling hash in inclusion proof", () => {
    const tree = buildMerkleSumTree(DEFAULT_ACCOUNTS, DEFAULT_ON_CHAIN_RESERVES_CENTS);
    const proof = generateInclusionProof(tree, "LON-CLR-004");
    const siblings = proof.siblings.map((s, idx) =>
      idx === 1 ? { ...s, hash: "a".repeat(64) } : s
    );

    const report = verifyInclusionAndSolvency({ ...proof, siblings }, DEFAULT_ON_CHAIN_RESERVES_CENTS);
    expect(report.isValid).toBe(false);
    expect(report.hasHashMismatch).toBe(true);
    expect(report.statusCode).toBe("MERKLE_ROOT_HASH_MISMATCH");
  });

  it("rejects negative sibling balance via ZK non-negativity range check", () => {
    const tree = buildMerkleSumTree(DEFAULT_ACCOUNTS, DEFAULT_ON_CHAIN_RESERVES_CENTS);
    const proof = generateInclusionProof(tree, "SGP-MAS-003");
    const siblings = proof.siblings.map((s, idx) =>
      idx === 0 ? { ...s, sumCents: -250_000 } : s
    );

    const report = verifyInclusionAndSolvency({ ...proof, siblings }, DEFAULT_ON_CHAIN_RESERVES_CENTS);
    expect(report.isValid).toBe(false);
    expect(report.hasNegativeBalanceViolation).toBe(true);
    expect(report.statusCode).toBe("ZK_RANGE_INVARIANT_BROKEN");
  });
});

describe("Adversarial Fraud Simulation Suite", () => {
  it("detects NEGATIVE_BALANCE_INJECTION attack and marks compromised branch", () => {
    const sim = simulateFraud(
      DEFAULT_ACCOUNTS,
      DEFAULT_ON_CHAIN_RESERVES_CENTS,
      "NegativeBalanceInjection"
    );

    expect(sim.attackMode).toBe("NEGATIVE_BALANCE_INJECTION");
    expect(sim.verifierReport.isValid).toBe(false);
    expect(sim.verifierReport.hasNegativeBalanceViolation).toBe(true);
    expect(sim.verifierReport.statusCode).toBe("ZK_RANGE_INVARIANT_BROKEN");
    expect(sim.compromisedNodeIds).toHaveLength(5);
  });

  it("detects HIDDEN_LIABILITY_EXCLUSION ($42M omitted balance) via depositor receipt challenge", () => {
    const sim = simulateFraud(
      DEFAULT_ACCOUNTS,
      DEFAULT_ON_CHAIN_RESERVES_CENTS,
      "HiddenLiabilityExclusion",
      "ZUR-CUST-002",
      4_200_000_000
    );

    expect(sim.attackMode).toBe("HIDDEN_LIABILITY_EXCLUSION");
    expect(sim.verifierReport.isValid).toBe(false);
    expect(sim.verifierReport.hasHashMismatch).toBe(true);
    expect(sim.verifierReport.statusCode).toBe("MERKLE_ROOT_HASH_MISMATCH");
  });

  it("detects SIBLING_HASH_TAMPER attack", () => {
    const sim = simulateFraud(
      DEFAULT_ACCOUNTS,
      DEFAULT_ON_CHAIN_RESERVES_CENTS,
      "SiblingHashTamper",
      "NYC-DTCC-006"
    );

    expect(sim.attackMode).toBe("SIBLING_HASH_TAMPER");
    expect(sim.verifierReport.isValid).toBe(false);
    expect(sim.verifierReport.hasHashMismatch).toBe(true);
  });

  it("detects RESERVE_DEFICIT_FRACTIONAL insolvency when reserves fall below root liabilities", () => {
    const sim = simulateFraud(
      DEFAULT_ACCOUNTS,
      DEFAULT_ON_CHAIN_RESERVES_CENTS,
      "ReserveDeficitFractional",
      "ZUR-CUST-001",
      4_200_000_000
    );

    expect(sim.attackMode).toBe("RESERVE_DEFICIT_FRACTIONAL");
    expect(sim.verifierReport.isValid).toBe(false);
    expect(sim.verifierReport.isSolvent).toBe(false);
    expect(sim.verifierReport.excessReserveCents).toBeLessThan(0);
    expect(sim.verifierReport.statusCode).toBe("INSOLVENT_RESERVE_DEFICIT");
  });
});

describe("R1CS Circuit Analyzer & Proof System Benchmarks", () => {
  it("scales depth and constraints cleanly from 1K to 10M depositors", () => {
    const r1k = analyzeR1csCircuit(1_000, "Poseidon2");
    const r10m = analyzeR1csCircuit(10_000_000, "Poseidon2");

    expect(r1k.treeDepth).toBe(10);
    expect(r10m.treeDepth).toBe(24);
    expect(r10m.constraintsPerInclusionProof).toBeGreaterThan(r1k.constraintsPerInclusionProof);
    expect(r10m.fullEpochConstraints).toBeGreaterThan(r1k.fullEpochConstraints);
    expect(r10m.sampleGates).toHaveLength(6);
  });

  it("reflects SHA-256 arithmetic overhead vs Poseidon2 ZK-friendly hash", () => {
    const poseidon = analyzeR1csCircuit(100_000, "Poseidon2");
    const sha = analyzeR1csCircuit(100_000, "Sha256");

    expect(poseidon.hashConstraintsPerMerge).toBe(240);
    expect(sha.hashConstraintsPerMerge).toBe(27_280);
    expect(sha.constraintsPerInclusionProof).toBeGreaterThan(poseidon.constraintsPerInclusionProof * 50);
  });

  it("preserves Groth16 192B constant proof size and gas ordering Groth16 < PLONK < STARK", () => {
    const report = analyzeR1csCircuit(1_000_000, "Poseidon2");
    const groth = report.benchmarks.find((b) => b.systemName === "Groth16")!;
    const plonk = report.benchmarks.find((b) => b.systemName === "PLONK")!;
    const stark = report.benchmarks.find((b) => b.systemName === "STARK")!;

    expect(groth.proofSizeBytes).toBe(192);
    expect(plonk.proofSizeBytes).toBe(768);
    expect(stark.proofSizeBytes).toBeGreaterThan(30_000);
    expect(groth.evmVerifierGas).toBeLessThan(plonk.evmVerifierGas);
    expect(plonk.evmVerifierGas).toBeLessThan(stark.evmVerifierGas);
  });
});

describe("ISO 20022 Atomic DvP Engine & Solvency Attestation", () => {
  it("settles atomic Treasury Bond vs Wholesale CBDC swap with exact conservation", () => {
    const trade = createDefaultDvpTrade();
    const res = executeAtomicDvP(trade);

    expect(res.isAtomicSuccess).toBe(true);
    expect(res.status).toBe("SETTLED_ATOMIC");
    expect(res.settlementNotionalCents).toBe(2_535_000_000);
    expect(res.preTradeTotalCashCents).toBe(res.postTradeTotalCashCents);
    expect(res.preTradeTotalBonds).toBe(res.postTradeTotalBonds);
    expect(res.iso20022Pacs008Xml).toContain("urn:iso:std:iso:20022:tech:xsd:pacs.008.001.10");
    expect(res.iso20022Pacs008Xml).toContain(res.uetr);
  });

  it("rolls back atomically with zero mutations on buyer wCBDC cash shortfall", () => {
    const trade = { ...createDefaultDvpTrade(), simulateCashShortfall: true };
    const res = executeAtomicDvP(trade);

    expect(res.isAtomicSuccess).toBe(false);
    expect(res.status).toBe("REJECTED_ROLLED_BACK");
    expect(res.failureReason).toContain("CASH_SHORTFALL");
    expect(res.buyerMutation.cashBeforeCents).toBe(res.buyerMutation.cashAfterCents);
    expect(res.buyerMutation.bondsBefore).toBe(res.buyerMutation.bondsAfter);
    expect(res.sellerMutation.bondsBefore).toBe(res.sellerMutation.bondsAfter);
  });

  it("rolls back atomically with zero mutations on seller bond inventory shortfall", () => {
    const trade = { ...createDefaultDvpTrade(), simulateBondShortfall: true };
    const res = executeAtomicDvP(trade);

    expect(res.isAtomicSuccess).toBe(false);
    expect(res.status).toBe("REJECTED_ROLLED_BACK");
    expect(res.failureReason).toContain("BOND_SHORTFALL");
    expect(res.buyerMutation.cashBeforeCents).toBe(res.buyerMutation.cashAfterCents);
    expect(res.sellerMutation.bondsBefore).toBe(res.sellerMutation.bondsAfter);
  });

  it("generates deterministic signed JSON solvency attestation & currency formatters", () => {
    const tree = buildMerkleSumTree(DEFAULT_ACCOUNTS, DEFAULT_ON_CHAIN_RESERVES_CENTS);
    const attA = generateSolvencyAttestation(tree, "ZUR-CUST-001");
    const attB = generateSolvencyAttestation(tree, "ZUR-CUST-001");

    expect(attA.attestationSealSha256).toBe(attB.attestationSealSha256);
    expect(attA.attestationSealSha256).toHaveLength(64);
    expect(verifyInclusionAndSolvency(attA.sampleProof, attA.onChainReservesCents).isValid).toBe(true);
    expect(formatUsdFromCents(4_850_000_000)).toBe("$48,500,000.00");
    expect(formatCompactUsd(-4_200_000_000)).toBe("-$42.00M");
  });
});
