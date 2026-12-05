import { describe, expect, it } from "vitest";
import golden from "../../../../tests/golden_vectors.json";
import { sha256Hex } from "./sha256";
import {
  DEFAULT_ACCOUNTS,
  DEFAULT_CUSTODIAN_LEI,
  analyzeR1csCircuit,
  buildMerkleSumTree,
  computeInternalHash,
  computeLeafHash,
  createDefaultDvpTrade,
  executeAtomicDvP,
  generateInclusionProof,
  generateSolvencyAttestation,
  simulateFraud,
  verifyInclusionAndSolvency,
} from "./zkLedgerEngine";
import { computeBaselLcr, computeGenesisAnchorHash } from "./epochSolvencyEngine";
import {
  ClientPerfTelemetryGuard,
  assertRule14Consistency,
  formatTelemetryPill,
} from "../utils/clientPerfTelemetryGuard";
import {
  computePrngFingerprint,
  decodeAndVerifyReplayToken,
  encodeReplayToken,
} from "../utils/deterministicReplayCodec";

describe("Cross-Language Golden Vectors Parity (FE TypeScript === BE .NET 10)", () => {
  it("matches FIPS 180-4 SHA-256 hex digests bit-for-bit", () => {
    for (const vec of golden.sha256Fips180_4) {
      expect(sha256Hex(vec.input)).toBe(vec.expectedHex);
    }
  });

  it("verifies salted 4-leaf Merkle-Sum tree sums and SHA-256 commitments", () => {
    const m = golden.merkleSumMini4Leaf;
    const tree = buildMerkleSumTree(m.accounts, m.onChainReservesCents, m.epochId);

    expect(tree.levels[0].map((n) => n.hash)).toEqual(m.expectedLeafHashes);
    expect(
      tree.levels[1].map((n) => ({ id: n.id, sumCents: n.sumCents, hash: n.hash }))
    ).toEqual(m.expectedLevel1);

    // Parent sum equals exact integer sum of children + exact internal SHA-256 preimage
    for (let lvl = 1; lvl < tree.levels.length; lvl++) {
      for (let i = 0; i < tree.levels[lvl].length; i++) {
        const parent = tree.levels[lvl][i];
        const left = tree.levels[lvl - 1][i * 2];
        const right = tree.levels[lvl - 1][i * 2 + 1];
        expect(parent.sumCents).toBe(left.sumCents + right.sumCents);
        expect(parent.hash).toBe(
          computeInternalHash(left.hash, left.sumCents, right.hash, right.sumCents)
        );
      }
    }

    expect(tree.rootHash).toBe(m.expectedRootHash);
    expect(tree.rootSumCents).toBe(m.expectedRootSumCents);
    expect(tree.reserveRatioPercent).toBe(m.expectedReserveRatioPercent);
    expect(tree.isSolvent).toBe(m.expectedIsSolvent);
  });

  it("verifies 16-institution Zurich Merkle-Sum tree, O(log N) inclusion proofs, and attestation seal", () => {
    const z = golden.merkleSumZurich16;
    const tree = buildMerkleSumTree(DEFAULT_ACCOUNTS, z.onChainReservesCents, z.epochId);

    expect(tree.rootHash).toBe(z.expectedRootHash);
    expect(tree.rootSumCents).toBe(z.expectedRootSumCents);
    expect(tree.depth).toBe(z.expectedDepth);
    expect(tree.leafCount).toBe(z.expectedLeafCount);
    expect(tree.reserveRatioPercent).toBe(z.expectedReserveRatioPercent);
    expect(tree.isSolvent).toBe(z.expectedIsSolvent);

    expect(tree.levels[0][0].hash).toBe(z.levelCheckpoints.L0_0.hash);
    expect(tree.levels[0][7].hash).toBe(z.levelCheckpoints.L0_7.hash);
    expect(tree.levels[0][15].hash).toBe(z.levelCheckpoints.L0_15.hash);
    expect(tree.levels[1][0]).toMatchObject(z.levelCheckpoints.L1_0);
    expect(tree.levels[2][0]).toMatchObject(z.levelCheckpoints.L2_0);
    expect(tree.levels[3][0]).toMatchObject(z.levelCheckpoints.L3_0);
    expect(tree.levels[4][0]).toMatchObject(z.levelCheckpoints.L4_0);

    for (const expectedProof of z.sampleProofs) {
      const proof = generateInclusionProof(tree, expectedProof.userId);
      expect(proof).toEqual(expectedProof);
      const report = verifyInclusionAndSolvency(proof, z.onChainReservesCents);
      expect(report.isValid).toBe(true);
      expect(report.statusCode).toBe("VERIFIED_SOLVENT");
      expect(report.computedRootHash).toBe(z.expectedRootHash);
      expect(report.computedRootSumCents).toBe(z.expectedRootSumCents);
    }

    const attestation = generateSolvencyAttestation(tree, "ZUR-CUST-001", z.custodianLei);
    expect(attestation.attestationSealSha256).toBe(z.expectedAttestationSealSha256);
  });

  it("deterministically rejects Maxwell negative-balance exploits and parent sum mismatches", () => {
    const mx = golden.maxwellNegativeBalanceRejection;
    const sim = simulateFraud(
      DEFAULT_ACCOUNTS,
      golden.merkleSumZurich16.onChainReservesCents,
      "NegativeBalanceInjection",
      "ZUR-CUST-001",
      mx.deltaCents
    );

    expect(sim.targetUserId).toBe(mx.targetUserId);
    expect(sim.compromisedTree.rootHash).toBe(mx.expectedPoisonedRootHash);
    expect(sim.compromisedTree.rootSumCents).toBe(mx.expectedPoisonedRootSumCents);
    expect(sim.verifierReport.isValid).toBe(mx.expectedValid);
    expect(sim.verifierReport.hasNegativeBalanceViolation).toBe(
      mx.expectedHasNegativeBalanceViolation
    );
    expect(sim.verifierReport.statusCode).toBe(mx.expectedStatusCode);
    expect(sim.compromisedNodeIds).toEqual(mx.expectedCompromisedNodeIds);

    // Mismatched root sum with intact root hash must reject with MERKLE_SUM_MISMATCH
    const honestTree = buildMerkleSumTree(
      DEFAULT_ACCOUNTS,
      golden.merkleSumZurich16.onChainReservesCents
    );
    const honestProof = generateInclusionProof(honestTree, "ZUR-CUST-001");
    const sumTampered = {
      ...honestProof,
      expectedRootSumCents: honestProof.expectedRootSumCents - 1_000_000,
    };
    const sumReport = verifyInclusionAndSolvency(
      sumTampered,
      golden.merkleSumZurich16.onChainReservesCents
    );
    expect(sumReport.isValid).toBe(false);
    expect(sumReport.hasSumMismatch).toBe(true);
    expect(sumReport.statusCode).toBe("MERKLE_SUM_MISMATCH");

    // Direct negative leaf balance in honest mode throws
    expect(() =>
      buildMerkleSumTree(
        [
          {
            userId: "NEG-1",
            institutionName: "Ghost",
            jurisdiction: "CH",
            accountSalt: "s_neg",
            balanceCents: -100,
          },
        ],
        1_000_000
      )
    ).toThrow(/non-negativity/i);
    expect(computeLeafHash("s_neg", "NEG-1", -100)).toHaveLength(64);
  });

  it("locks R1CS gate counts at Poseidon2=240 vs SHA-256=27,280 (113.67x) and Groth16=192B", () => {
    const r = golden.r1csGateComparison;
    const pos = analyzeR1csCircuit(100_000, "Poseidon2", 64);
    const sha = analyzeR1csCircuit(100_000, "Sha256", 64);

    expect(pos.hashConstraintsPerMerge).toBe(r.poseidon2GatesPerMerge);
    expect(sha.hashConstraintsPerMerge).toBe(r.sha256GatesPerMerge);
    const ratio =
      Math.round((sha.hashConstraintsPerMerge / pos.hashConstraintsPerMerge) * 100) / 100;
    expect(ratio).toBe(r.reductionRatioRounded2);
    expect(pos.benchmarks[0].proofSizeBytes).toBe(r.groth16ProofSizeBytes);
    expect(pos.benchmarks[1].proofSizeBytes).toBe(r.plonkProofSizeBytes);

    for (const sc of r.scenarios) {
      const fam = sc.hashFamily === "POSEIDON2" ? "Poseidon2" : "Sha256";
      const actual = analyzeR1csCircuit(sc.userCount, fam, sc.rangeBitWidth);
      expect(actual.treeDepth).toBe(sc.treeDepth);
      expect(actual.hashConstraintsPerMerge).toBe(sc.hashConstraintsPerMerge);
      expect(actual.constraintsPerInclusionProof).toBe(sc.constraintsPerInclusionProof);
      expect(actual.fullEpochConstraints).toBe(sc.fullEpochConstraints);
      expect(actual.witnessSizeBytes).toBe(sc.witnessSizeBytes);
      expect(actual.benchmarks[0].proverTimeMs).toBe(sc.groth16ProverMs);
      expect(actual.benchmarks[1].proverTimeMs).toBe(sc.plonkProverMs);
      expect(actual.benchmarks[2].proofSizeBytes).toBe(sc.starkProofBytes);
      expect(actual.benchmarks[2].proverTimeMs).toBe(sc.starkProverMs);
    }
  });

  it("enforces atomic ISO 20022 pacs.008 DvP settlement & rollback conservation (sum_after === sum_before)", () => {
    const d = golden.iso20022DvpConservation;
    const baseTrade = createDefaultDvpTrade();

    const cases = [d.settledCase, d.cashShortfallRollbackCase, d.bondShortfallRollbackCase];
    for (const c of cases) {
      const res = executeAtomicDvP({
        ...baseTrade,
        simulateCashShortfall: c.simulateCashShortfall,
        simulateBondShortfall: c.simulateBondShortfall,
      });
      expect(res.uetr).toBe(d.expectedUetr);
      expect(res.settlementNotionalCents).toBe(d.expectedNotionalCents);
      expect(res.status).toBe(c.expectedStatus);
      expect(res.isAtomicSuccess).toBe(c.expectedIsAtomicSuccess);
      expect(res.settlementCommitmentHash).toBe(c.expectedCommitmentHash);
      expect(res.preTradeTotalCashCents).toBe(c.expectedPreTotalCashCents);
      expect(res.postTradeTotalCashCents).toBe(c.expectedPostTotalCashCents);
      expect(res.postTradeTotalCashCents).toBe(res.preTradeTotalCashCents);
      expect(res.preTradeTotalBonds).toBe(c.expectedPreTotalBonds);
      expect(res.postTradeTotalBonds).toBe(c.expectedPostTotalBonds);
      expect(res.postTradeTotalBonds).toBe(res.preTradeTotalBonds);
      expect(res.buyerMutation.cashAfterCents).toBe(c.expectedBuyerCashAfterCents);
      expect(res.sellerMutation.cashAfterCents).toBe(c.expectedSellerCashAfterCents);
      expect(res.buyerMutation.bondsAfter).toBe(c.expectedBuyerBondsAfter);
      expect(res.sellerMutation.bondsAfter).toBe(c.expectedSellerBondsAfter);
    }
  });

  it("enforces Basel III LCR >= 100.0% compliance and epoch genesis anchor hash", () => {
    for (const vec of golden.baselIiiLcrVectors) {
      const res = computeBaselLcr(
        vec.totalLiabilitiesCents,
        vec.onChainReservesCents,
        vec.redemptionShockPercent,
        vec.marketHaircutPercent
      );
      expect(res.totalEligibleHqlaCents).toBe(vec.totalEligibleHqlaCents);
      expect(res.net30DayCashOutflowCents).toBe(vec.net30DayCashOutflowCents);
      expect(res.liquidityBufferCents).toBe(vec.liquidityBufferCents);
      expect(res.lcrPercent).toBe(vec.lcrPercent);
      expect(res.isLcrCompliant).toBe(vec.isLcrCompliant);
      expect(res.isLcrCompliant).toBe(res.lcrPercent >= 100.0);
      expect(res.lcrStatusCode).toBe(vec.lcrStatusCode);
      expect(res.hqla.level1EligibleCents).toBe(vec.level1EligibleCents);
      expect(res.hqla.level2AEligibleCents).toBe(vec.level2AEligibleCents);
      expect(res.hqla.level2BEligibleCents).toBe(vec.level2BEligibleCents);
      expect(res.hqla.nonHqlaTermCents).toBe(vec.nonHqlaTermCents);
    }

    expect(computeGenesisAnchorHash(DEFAULT_CUSTODIAN_LEI)).toBe(
      golden.epochHashChainGenesisHash
    );
  });

  it("verifies Wave 13 ClientPerfTelemetryGuard skipFirstN=5 and Rule 14 consistency", () => {
    let now = 100;
    const pill = { textContent: "" as string | null };
    const guard = new ClientPerfTelemetryGuard({
      skipFirstN: 5,
      windowSize: 8,
      domUpdateStride: 1,
      tierLabel: "SW",
      clock: () => now,
    });
    guard.bindElement(pill);
    expect(pill.textContent).toBe("WARMUP | SW");

    // Skip first 5 warmup frames
    for (let i = 0; i < 5; i++) {
      guard.beginFrame();
      now += 3.2;
      expect(guard.endFrame()).toBe(false);
      expect(guard.getSnapshot().sampleCount).toBe(0);
      now += 120;
    }

    // 6th frame publishes real CPU work ms and clamped 60 FPS
    guard.beginFrame();
    now += 2.4;
    expect(guard.endFrame()).toBe(true);
    const snap = guard.getSnapshot();
    expect(snap.sampleCount).toBe(1);
    expect(snap.warmupFramesSkipped).toBe(5);
    expect(snap.displayedFps).toBe(60);
    expect(snap.displayedMs).toBe(2.4);
    expect(assertRule14Consistency(snap.displayedFps, snap.displayedMs)).toBe(true);
    expect(pill.textContent).toBe("60 FPS \u00B7 2.4ms | SW");

    guard.setPaused(true);
    expect(formatTelemetryPill(guard.getSnapshot())).toBe("0 FPS \u00B7 PAUSED | SW");
    guard.dispose();
    expect(guard.getSnapshot().disposed).toBe(true);
  });

  it("verifies Wave 13 deterministicReplayCodec SplitMix32 vectors and tamper defense", async () => {
    for (const rv of golden.replayPrngVectors) {
      expect(computePrngFingerprint(rv.seed, rv.draws)).toBe(rv.expectedHex8);
    }

    const encoded = await encodeReplayToken({
      appId: "veriflow-zk-ledger",
      seed: 42,
      stepCount: 4,
      params: {
        attack: "NONE",
        circuit: "Poseidon2",
        leafIndex: 0,
        shockPct: 35,
      },
      events: [{ frame: 12, action: "dvp:settle", value: 25000 }],
    });

    const decoded = await decodeAndVerifyReplayToken(encoded.token);
    expect(decoded.valid).toBe(true);
    expect(decoded.payload?.prngCheck).toBe(golden.replayPrngVectors[0].expectedHex8);
    expect(decoded.digestHex).toBe(encoded.digestHex);

    // Mutating a single character triggers tamper rejection
    const flippedChar = encoded.token.endsWith("A") ? "B" : "A";
    const tampered = await decodeAndVerifyReplayToken(encoded.token.slice(0, -1) + flippedChar);
    expect(tampered.valid).toBe(false);

    // Prototype pollution payload blocked deterministically
    const pollutedRaw = `{"p":{"__proto__":{"polluted":true},"appId":"veriflow-zk-ledger","events":[],"params":{},"prngCheck":"4f2ed286","seed":42,"stepCount":1,"v":1},"s":"${"a".repeat(64)}"}`;
    const pollutedToken = btoa(pollutedRaw)
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    const pollutedRes = await decodeAndVerifyReplayToken(pollutedToken);
    expect(pollutedRes.valid).toBe(false);
    expect(pollutedRes.reason).toBe("PROTOTYPE_POLLUTION_BLOCKED");
  });
});
