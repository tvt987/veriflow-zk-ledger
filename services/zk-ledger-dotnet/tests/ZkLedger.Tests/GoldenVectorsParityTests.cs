using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Mvc.Testing;
using ZkLedger.Core.Crypto;
using ZkLedger.Core.Data;
using ZkLedger.Core.Models;

namespace ZkLedger.Tests;

public sealed class GoldenVectorsParityTests : IClassFixture<WebApplicationFactory<Program>>
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() }
    };

    private readonly HttpClient _client;
    private readonly MerkleSumTreeEngine _merkle = new();
    private readonly R1csCircuitAnalyzer _r1cs = new();
    private readonly Iso20022DvpEngine _dvp = new();
    private readonly EpochSolvencyEngine _epoch;

    public GoldenVectorsParityTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
        _epoch = new EpochSolvencyEngine(_merkle);
    }

    private static JsonElement LoadGoldenRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            string candidate = Path.Combine(dir.FullName, "tests", "golden_vectors.json");
            if (File.Exists(candidate))
            {
                using JsonDocument doc = JsonDocument.Parse(File.ReadAllText(candidate));
                return doc.RootElement.Clone();
            }

            dir = dir.Parent;
        }

        throw new FileNotFoundException("Could not locate shared tests/golden_vectors.json.");
    }

    private static string ComputeSplitMix32Fingerprint(uint seed, int draws)
    {
        uint state = seed;
        uint hash = 0x811c9dc5u;
        for (int i = 0; i < draws; i++)
        {
            state = unchecked(state + 0x9e3779b9u);
            uint z = unchecked((state ^ (state >> 16)) * 0x85ebca6bu);
            z = unchecked((z ^ (z >> 13)) * 0xc2b2ae35u);
            uint u = z ^ (z >> 16);
            hash = unchecked((hash ^ u) * 0x01000193u);
        }

        return hash.ToString("x8");
    }

    [Fact]
    public void Sha256Fips180_4_MatchesSharedGoldenVectors()
    {
        JsonElement root = LoadGoldenRoot();
        foreach (JsonElement vec in root.GetProperty("sha256Fips180_4").EnumerateArray())
        {
            string input = vec.GetProperty("input").GetString() ?? string.Empty;
            string expected = vec.GetProperty("expectedHex").GetString() ?? string.Empty;
            Assert.Equal(expected, MerkleSumTreeEngine.Sha256Hex(input));
        }
    }

    [Fact]
    public void SaltedMini4LeafMerkleSumTree_MatchesGoldenDigestsAndSums()
    {
        JsonElement m = LoadGoldenRoot().GetProperty("merkleSumMini4Leaf");
        string epochId = m.GetProperty("epochId").GetString()!;
        long reserves = m.GetProperty("onChainReservesCents").GetInt64();

        var accounts = new List<DepositorAccount>();
        foreach (JsonElement a in m.GetProperty("accounts").EnumerateArray())
        {
            accounts.Add(new DepositorAccount(
                a.GetProperty("userId").GetString()!,
                a.GetProperty("institutionName").GetString()!,
                a.GetProperty("jurisdiction").GetString()!,
                a.GetProperty("accountSalt").GetString()!,
                a.GetProperty("balanceCents").GetInt64()));
        }

        MerkleSumTreeSnapshot tree = _merkle.BuildTree(accounts, reserves, epochId);

        string[] expectedLeafHashes = m.GetProperty("expectedLeafHashes")
            .EnumerateArray()
            .Select(x => x.GetString()!)
            .ToArray();
        Assert.Equal(expectedLeafHashes, tree.Levels[0].Select(n => n.Hash).ToArray());

        JsonElement[] expectedL1 = m.GetProperty("expectedLevel1").EnumerateArray().ToArray();
        for (int i = 0; i < expectedL1.Length; i++)
        {
            Assert.Equal(expectedL1[i].GetProperty("id").GetString(), tree.Levels[1][i].Id);
            Assert.Equal(expectedL1[i].GetProperty("sumCents").GetInt64(), tree.Levels[1][i].SumCents);
            Assert.Equal(expectedL1[i].GetProperty("hash").GetString(), tree.Levels[1][i].Hash);
        }

        for (int lvl = 1; lvl < tree.Levels.Count; lvl++)
        {
            for (int i = 0; i < tree.Levels[lvl].Count; i++)
            {
                MerkleSumNode parent = tree.Levels[lvl][i];
                MerkleSumNode left = tree.Levels[lvl - 1][i * 2];
                MerkleSumNode right = tree.Levels[lvl - 1][i * 2 + 1];
                Assert.Equal(left.SumCents + right.SumCents, parent.SumCents);
                Assert.Equal(
                    MerkleSumTreeEngine.ComputeInternalHash(left.Hash, left.SumCents, right.Hash, right.SumCents),
                    parent.Hash);
            }
        }

        Assert.Equal(m.GetProperty("expectedRootHash").GetString(), tree.RootHash);
        Assert.Equal(m.GetProperty("expectedRootSumCents").GetInt64(), tree.RootSumCents);
        Assert.Equal(m.GetProperty("expectedReserveRatioPercent").GetDouble(), tree.ReserveRatioPercent);
        Assert.Equal(m.GetProperty("expectedIsSolvent").GetBoolean(), tree.IsSolvent);
    }

    [Fact]
    public async Task Zurich16InstitutionalTree_ProofsAndApi_MatchGoldenVectors()
    {
        JsonElement z = LoadGoldenRoot().GetProperty("merkleSumZurich16");
        long reserves = z.GetProperty("onChainReservesCents").GetInt64();
        string epochId = z.GetProperty("epochId").GetString()!;

        MerkleSumTreeSnapshot tree = _merkle.BuildTree(InstitutionalLedgerSeed.DefaultAccounts, reserves, epochId);
        Assert.Equal(z.GetProperty("expectedRootHash").GetString(), tree.RootHash);
        Assert.Equal(z.GetProperty("expectedRootSumCents").GetInt64(), tree.RootSumCents);
        Assert.Equal(z.GetProperty("expectedDepth").GetInt32(), tree.Depth);
        Assert.Equal(z.GetProperty("expectedLeafCount").GetInt32(), tree.LeafCount);
        Assert.Equal(z.GetProperty("expectedReserveRatioPercent").GetDouble(), tree.ReserveRatioPercent);
        Assert.Equal(z.GetProperty("expectedIsSolvent").GetBoolean(), tree.IsSolvent);

        JsonElement cp = z.GetProperty("levelCheckpoints");
        Assert.Equal(cp.GetProperty("L0_0").GetProperty("hash").GetString(), tree.Levels[0][0].Hash);
        Assert.Equal(cp.GetProperty("L0_7").GetProperty("hash").GetString(), tree.Levels[0][7].Hash);
        Assert.Equal(cp.GetProperty("L0_15").GetProperty("hash").GetString(), tree.Levels[0][15].Hash);
        Assert.Equal(cp.GetProperty("L1_0").GetProperty("hash").GetString(), tree.Levels[1][0].Hash);
        Assert.Equal(cp.GetProperty("L1_0").GetProperty("sumCents").GetInt64(), tree.Levels[1][0].SumCents);
        Assert.Equal(cp.GetProperty("L2_0").GetProperty("hash").GetString(), tree.Levels[2][0].Hash);
        Assert.Equal(cp.GetProperty("L3_0").GetProperty("hash").GetString(), tree.Levels[3][0].Hash);
        Assert.Equal(cp.GetProperty("L4_0").GetProperty("hash").GetString(), tree.Levels[4][0].Hash);

        foreach (JsonElement p in z.GetProperty("sampleProofs").EnumerateArray())
        {
            string userId = p.GetProperty("userId").GetString()!;
            InclusionProof actual = _merkle.GenerateInclusionProof(tree, userId);
            Assert.Equal(p.GetProperty("leafIndex").GetInt32(), actual.LeafIndex);
            Assert.Equal(p.GetProperty("balanceCents").GetInt64(), actual.BalanceCents);
            Assert.Equal(p.GetProperty("leafHash").GetString(), actual.LeafHash);
            Assert.Equal(p.GetProperty("expectedRootHash").GetString(), actual.ExpectedRootHash);
            Assert.Equal(p.GetProperty("expectedRootSumCents").GetInt64(), actual.ExpectedRootSumCents);

            JsonElement[] sibs = p.GetProperty("siblings").EnumerateArray().ToArray();
            Assert.Equal(sibs.Length, actual.Siblings.Count);
            for (int i = 0; i < sibs.Length; i++)
            {
                Assert.Equal(sibs[i].GetProperty("hash").GetString(), actual.Siblings[i].Hash);
                Assert.Equal(sibs[i].GetProperty("sumCents").GetInt64(), actual.Siblings[i].SumCents);
                Assert.Equal(sibs[i].GetProperty("position").GetString(), actual.Siblings[i].Position);
            }

            VerificationReport report = _merkle.VerifyInclusionAndSolvency(actual, reserves);
            Assert.True(report.IsValid);
            Assert.Equal("VERIFIED_SOLVENT", report.StatusCode);
        }

        SolvencyAttestation att = _merkle.GenerateAttestation(tree, "ZUR-CUST-001", z.GetProperty("custodianLei").GetString()!);
        Assert.Equal(z.GetProperty("expectedAttestationSealSha256").GetString(), att.AttestationSealSha256);

        HttpResponseMessage apiResp = await _client.PostAsJsonAsync("/api/v1/solvency/build-tree", new { });
        Assert.Equal(HttpStatusCode.OK, apiResp.StatusCode);
        MerkleSumTreeSnapshot? apiTree = await apiResp.Content.ReadFromJsonAsync<MerkleSumTreeSnapshot>(JsonOpts);
        Assert.NotNull(apiTree);
        Assert.Equal(tree.RootHash, apiTree.RootHash);
        Assert.Equal(tree.RootSumCents, apiTree.RootSumCents);
    }

    [Fact]
    public async Task MaxwellNegativeBalanceAndSumMismatch_RejectDeterministically()
    {
        JsonElement root = LoadGoldenRoot();
        JsonElement mx = root.GetProperty("maxwellNegativeBalanceRejection");
        long reserves = root.GetProperty("merkleSumZurich16").GetProperty("onChainReservesCents").GetInt64();
        long delta = mx.GetProperty("deltaCents").GetInt64();

        FraudSimulationResult sim = _merkle.SimulateFraud(
            InstitutionalLedgerSeed.DefaultAccounts,
            reserves,
            FraudAttackType.NegativeBalanceInjection,
            "ZUR-CUST-001",
            delta);

        Assert.Equal(mx.GetProperty("targetUserId").GetString(), sim.TargetUserId);
        Assert.Equal(mx.GetProperty("expectedPoisonedRootHash").GetString(), sim.CompromisedTree.RootHash);
        Assert.Equal(mx.GetProperty("expectedPoisonedRootSumCents").GetInt64(), sim.CompromisedTree.RootSumCents);
        Assert.Equal(mx.GetProperty("expectedValid").GetBoolean(), sim.VerifierReport.IsValid);
        Assert.Equal(
            mx.GetProperty("expectedHasNegativeBalanceViolation").GetBoolean(),
            sim.VerifierReport.HasNegativeBalanceViolation);
        Assert.Equal(mx.GetProperty("expectedStatusCode").GetString(), sim.VerifierReport.StatusCode);
        Assert.Equal(
            mx.GetProperty("expectedCompromisedNodeIds").EnumerateArray().Select(x => x.GetString()!).ToArray(),
            sim.CompromisedNodeIds);

        MerkleSumTreeSnapshot honest = _merkle.BuildTree(InstitutionalLedgerSeed.DefaultAccounts, reserves);
        InclusionProof honestProof = _merkle.GenerateInclusionProof(honest, "ZUR-CUST-001");
        VerificationReport sumMismatch = _merkle.VerifyInclusionAndSolvency(
            honestProof with { ExpectedRootSumCents = honestProof.ExpectedRootSumCents - 1_000_000L },
            reserves);
        Assert.False(sumMismatch.IsValid);
        Assert.True(sumMismatch.HasSumMismatch);
        Assert.Equal("MERKLE_SUM_MISMATCH", sumMismatch.StatusCode);

        HttpResponseMessage apiResp = await _client.PostAsJsonAsync(
            "/api/v1/solvency/simulate-fraud",
            new { AttackType = "NegativeBalanceInjection", DeltaCents = delta });
        Assert.Equal(HttpStatusCode.OK, apiResp.StatusCode);
        FraudSimulationResult? apiSim = await apiResp.Content.ReadFromJsonAsync<FraudSimulationResult>(JsonOpts);
        Assert.NotNull(apiSim);
        Assert.False(apiSim.VerifierReport.IsValid);
        Assert.Equal("ZK_RANGE_INVARIANT_BROKEN", apiSim.VerifierReport.StatusCode);
    }

    [Fact]
    public async Task R1csGateComparison_Matches240Vs27280And113_67xRatio()
    {
        JsonElement r = LoadGoldenRoot().GetProperty("r1csGateComparison");
        R1csCircuitReport pos = _r1cs.AnalyzeCircuit(100_000L, HashCircuitFamily.Poseidon2, 64);
        R1csCircuitReport sha = _r1cs.AnalyzeCircuit(100_000L, HashCircuitFamily.Sha256, 64);

        Assert.Equal(r.GetProperty("poseidon2GatesPerMerge").GetInt64(), pos.HashConstraintsPerMerge);
        Assert.Equal(r.GetProperty("sha256GatesPerMerge").GetInt64(), sha.HashConstraintsPerMerge);

        double ratio = Math.Round((double)sha.HashConstraintsPerMerge / pos.HashConstraintsPerMerge, 2, MidpointRounding.AwayFromZero);
        Assert.Equal(r.GetProperty("reductionRatioRounded2").GetDouble(), ratio);
        Assert.Equal(r.GetProperty("groth16ProofSizeBytes").GetInt32(), pos.Benchmarks[0].ProofSizeBytes);
        Assert.Equal(r.GetProperty("plonkProofSizeBytes").GetInt32(), pos.Benchmarks[1].ProofSizeBytes);

        foreach (JsonElement sc in r.GetProperty("scenarios").EnumerateArray())
        {
            long users = sc.GetProperty("userCount").GetInt64();
            HashCircuitFamily fam = sc.GetProperty("hashFamily").GetString() == "POSEIDON2"
                ? HashCircuitFamily.Poseidon2
                : HashCircuitFamily.Sha256;
            int bits = sc.GetProperty("rangeBitWidth").GetInt32();

            R1csCircuitReport actual = _r1cs.AnalyzeCircuit(users, fam, bits);
            Assert.Equal(sc.GetProperty("treeDepth").GetInt32(), actual.TreeDepth);
            Assert.Equal(sc.GetProperty("hashConstraintsPerMerge").GetInt64(), actual.HashConstraintsPerMerge);
            Assert.Equal(sc.GetProperty("constraintsPerInclusionProof").GetInt64(), actual.ConstraintsPerInclusionProof);
            Assert.Equal(sc.GetProperty("fullEpochConstraints").GetInt64(), actual.FullEpochConstraints);
            Assert.Equal(sc.GetProperty("witnessSizeBytes").GetInt64(), actual.WitnessSizeBytes);
            Assert.Equal(sc.GetProperty("groth16ProverMs").GetDouble(), actual.Benchmarks[0].ProverTimeMs);
            Assert.Equal(sc.GetProperty("plonkProverMs").GetDouble(), actual.Benchmarks[1].ProverTimeMs);
            Assert.Equal(sc.GetProperty("starkProofBytes").GetInt32(), actual.Benchmarks[2].ProofSizeBytes);
            Assert.Equal(sc.GetProperty("starkProverMs").GetDouble(), actual.Benchmarks[2].ProverTimeMs);
        }

        HttpResponseMessage apiResp = await _client.PostAsJsonAsync(
            "/api/v1/r1cs/analyze",
            new { UserCount = 100_000L, HashFamily = "Poseidon2", RangeBitWidth = 64 });
        Assert.Equal(HttpStatusCode.OK, apiResp.StatusCode);
    }

    [Fact]
    public async Task Iso20022DvpConservation_MatchesSettledAndRollbackVectors()
    {
        JsonElement d = LoadGoldenRoot().GetProperty("iso20022DvpConservation");
        DvpTradeRequest baseTrade = InstitutionalLedgerSeed.DefaultDvpTrade();

        JsonElement[] cases =
        [
            d.GetProperty("settledCase"),
            d.GetProperty("cashShortfallRollbackCase"),
            d.GetProperty("bondShortfallRollbackCase")
        ];

        foreach (JsonElement c in cases)
        {
            DvpTradeRequest req = baseTrade with
            {
                SimulateCashShortfall = c.GetProperty("simulateCashShortfall").GetBoolean(),
                SimulateBondShortfall = c.GetProperty("simulateBondShortfall").GetBoolean()
            };

            DvpSettlementResult res = _dvp.ExecuteAtomicDvP(req);
            Assert.Equal(d.GetProperty("expectedUetr").GetString(), res.Uetr);
            Assert.Equal(d.GetProperty("expectedNotionalCents").GetInt64(), res.SettlementNotionalCents);
            Assert.Equal(c.GetProperty("expectedStatus").GetString(), res.Status);
            Assert.Equal(c.GetProperty("expectedIsAtomicSuccess").GetBoolean(), res.IsAtomicSuccess);
            Assert.Equal(c.GetProperty("expectedCommitmentHash").GetString(), res.SettlementCommitmentHash);
            Assert.Equal(c.GetProperty("expectedPreTotalCashCents").GetInt64(), res.PreTradeTotalCashCents);
            Assert.Equal(c.GetProperty("expectedPostTotalCashCents").GetInt64(), res.PostTradeTotalCashCents);
            Assert.Equal(res.PreTradeTotalCashCents, res.PostTradeTotalCashCents);
            Assert.Equal(c.GetProperty("expectedPreTotalBonds").GetInt64(), res.PreTradeTotalBonds);
            Assert.Equal(c.GetProperty("expectedPostTotalBonds").GetInt64(), res.PostTradeTotalBonds);
            Assert.Equal(res.PreTradeTotalBonds, res.PostTradeTotalBonds);
            Assert.Equal(c.GetProperty("expectedBuyerCashAfterCents").GetInt64(), res.BuyerMutation.CashAfterCents);
            Assert.Equal(c.GetProperty("expectedSellerCashAfterCents").GetInt64(), res.SellerMutation.CashAfterCents);
            Assert.Equal(c.GetProperty("expectedBuyerBondsAfter").GetInt64(), res.BuyerMutation.BondsAfter);
            Assert.Equal(c.GetProperty("expectedSellerBondsAfter").GetInt64(), res.SellerMutation.BondsAfter);

            HttpResponseMessage apiResp = await _client.PostAsJsonAsync("/api/v1/dvp/settle", req);
            Assert.Equal(HttpStatusCode.OK, apiResp.StatusCode);
            DvpSettlementResult? apiRes = await apiResp.Content.ReadFromJsonAsync<DvpSettlementResult>(JsonOpts);
            Assert.NotNull(apiRes);
            Assert.Equal(res.SettlementCommitmentHash, apiRes.SettlementCommitmentHash);
            Assert.Equal(apiRes.PreTradeTotalCashCents, apiRes.PostTradeTotalCashCents);
        }
    }

    [Fact]
    public void BaselIiiLcrAndReplayPrng_MatchGoldenVectorsBitForBit()
    {
        JsonElement root = LoadGoldenRoot();
        foreach (JsonElement vec in root.GetProperty("baselIiiLcrVectors").EnumerateArray())
        {
            BaselLcrAssessment res = _epoch.ComputeBaselLcr(
                vec.GetProperty("totalLiabilitiesCents").GetInt64(),
                vec.GetProperty("onChainReservesCents").GetInt64(),
                vec.GetProperty("redemptionShockPercent").GetInt32(),
                vec.GetProperty("marketHaircutPercent").GetInt32());

            Assert.Equal(vec.GetProperty("totalEligibleHqlaCents").GetInt64(), res.TotalEligibleHqlaCents);
            Assert.Equal(vec.GetProperty("net30DayCashOutflowCents").GetInt64(), res.Net30DayCashOutflowCents);
            Assert.Equal(vec.GetProperty("liquidityBufferCents").GetInt64(), res.LiquidityBufferCents);
            Assert.Equal(vec.GetProperty("lcrPercent").GetDouble(), res.LcrPercent);
            Assert.Equal(vec.GetProperty("isLcrCompliant").GetBoolean(), res.IsLcrCompliant);
            Assert.Equal(res.LcrPercent >= 100.0, res.IsLcrCompliant);
            Assert.Equal(vec.GetProperty("lcrStatusCode").GetString(), res.LcrStatusCode);
            Assert.Equal(vec.GetProperty("level1EligibleCents").GetInt64(), res.Hqla.Level1EligibleCents);
            Assert.Equal(vec.GetProperty("level2AEligibleCents").GetInt64(), res.Hqla.Level2AEligibleCents);
            Assert.Equal(vec.GetProperty("level2BEligibleCents").GetInt64(), res.Hqla.Level2BEligibleCents);
            Assert.Equal(vec.GetProperty("nonHqlaTermCents").GetInt64(), res.Hqla.NonHqlaTermCents);
        }

        Assert.Equal(
            root.GetProperty("epochHashChainGenesisHash").GetString(),
            EpochSolvencyEngine.ComputeGenesisAnchorHash());

        foreach (JsonElement rv in root.GetProperty("replayPrngVectors").EnumerateArray())
        {
            uint seed = rv.GetProperty("seed").GetUInt32();
            int draws = rv.GetProperty("draws").GetInt32();
            Assert.Equal(rv.GetProperty("expectedHex8").GetString(), ComputeSplitMix32Fingerprint(seed, draws));
        }
    }
}
