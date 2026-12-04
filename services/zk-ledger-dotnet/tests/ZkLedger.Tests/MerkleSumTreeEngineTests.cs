using ZkLedger.Core.Crypto;
using ZkLedger.Core.Data;
using ZkLedger.Core.Models;

namespace ZkLedger.Tests;

public sealed class MerkleSumTreeEngineTests
{
    private readonly MerkleSumTreeEngine _engine = new();

    [Fact]
    public void Sha256Hex_MatchesNistStandardVector()
    {
        string digest = MerkleSumTreeEngine.Sha256Hex("abc");
        Assert.Equal("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", digest);
    }

    [Fact]
    public void BuildTree_IsDeterministicAcrossRepeatedInvocations()
    {
        MerkleSumTreeSnapshot treeA = _engine.BuildTree(
            InstitutionalLedgerSeed.DefaultAccounts,
            InstitutionalLedgerSeed.DefaultOnChainReservesCents);
        MerkleSumTreeSnapshot treeB = _engine.BuildTree(
            InstitutionalLedgerSeed.DefaultAccounts,
            InstitutionalLedgerSeed.DefaultOnChainReservesCents);

        Assert.Equal(treeA.RootHash, treeB.RootHash);
        Assert.Equal(treeA.RootSumCents, treeB.RootSumCents);
        Assert.Equal(64, treeA.RootHash.Length);
        Assert.Equal("61e7c82b8a5bd5bd5bb3ba0831c16a4166c85dd7685eaafe9c04f27e7612e923", treeA.RootHash);
    }

    [Fact]
    public void BuildTree_SumsAllInstitutionalLiabilitiesAndComputesReserveRatio()
    {
        MerkleSumTreeSnapshot tree = _engine.BuildTree(
            InstitutionalLedgerSeed.DefaultAccounts,
            InstitutionalLedgerSeed.DefaultOnChainReservesCents);

        Assert.Equal(48_250_000_000L, tree.RootSumCents);
        Assert.Equal(16, tree.LeafCount);
        Assert.Equal(4, tree.Depth);
        Assert.Equal(5, tree.Levels.Count);
        Assert.True(tree.IsSolvent);
        Assert.Equal(108.77, tree.ReserveRatioPercent);
    }

    [Fact]
    public void BuildTree_PadsNonPowerOfTwoAccountsWithoutAlteringRootSum()
    {
        IReadOnlyList<DepositorAccount> subset = InstitutionalLedgerSeed.DefaultAccounts.Take(5).ToList();
        long expectedSum = subset.Sum(a => a.BalanceCents);

        MerkleSumTreeSnapshot tree = _engine.BuildTree(subset, expectedSum + 100_000L);

        Assert.Equal(8, tree.LeafCount);
        Assert.Equal(3, tree.Depth);
        Assert.Equal(5, tree.RealAccountCount);
        Assert.Equal(expectedSum, tree.RootSumCents);
        Assert.Equal(3, tree.Levels[0].Count(n => n.IsPadding));
    }

    [Fact]
    public void BuildTree_RejectsNegativeBalanceUnderHonestMode()
    {
        var poisoned = new List<DepositorAccount>
        {
            new("U1", "Honest Desk", "CH", "s1", 10_000_000L),
            new("U2", "Ghost Negative", "CH", "s2", -5_000_000L)
        };

        InvalidOperationException ex = Assert.Throws<InvalidOperationException>(() =>
            _engine.BuildTree(poisoned, 20_000_000L));

        Assert.Contains("non-negativity invariant", ex.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void VerifyInclusionAndSolvency_SucceedsForEveryDepositorInLogNSteps()
    {
        MerkleSumTreeSnapshot tree = _engine.BuildTree(
            InstitutionalLedgerSeed.DefaultAccounts,
            InstitutionalLedgerSeed.DefaultOnChainReservesCents);

        foreach (DepositorAccount acct in InstitutionalLedgerSeed.DefaultAccounts)
        {
            InclusionProof proof = _engine.GenerateInclusionProof(tree, acct.UserId);
            VerificationReport report = _engine.VerifyInclusionAndSolvency(
                proof,
                InstitutionalLedgerSeed.DefaultOnChainReservesCents);

            Assert.Equal(tree.Depth, proof.Siblings.Count);
            Assert.True(report.IsValid);
            Assert.True(report.IsSolvent);
            Assert.False(report.HasNegativeBalanceViolation);
            Assert.False(report.HasHashMismatch);
            Assert.False(report.HasSumMismatch);
            Assert.Equal("VERIFIED_SOLVENT", report.StatusCode);
            Assert.Equal(tree.RootHash, report.ComputedRootHash);
            Assert.Equal(tree.RootSumCents, report.ComputedRootSumCents);
        }
    }

    [Fact]
    public void VerifyInclusionAndSolvency_RejectsTamperedDepositorBalance()
    {
        MerkleSumTreeSnapshot tree = _engine.BuildTree(
            InstitutionalLedgerSeed.DefaultAccounts,
            InstitutionalLedgerSeed.DefaultOnChainReservesCents);
        InclusionProof proof = _engine.GenerateInclusionProof(tree, "ZUR-CUST-002");

        InclusionProof tampered = proof with { BalanceCents = proof.BalanceCents - 100_000L };
        VerificationReport report = _engine.VerifyInclusionAndSolvency(
            tampered,
            InstitutionalLedgerSeed.DefaultOnChainReservesCents);

        Assert.False(report.IsValid);
        Assert.True(report.HasHashMismatch);
        Assert.True(report.HasSumMismatch);
        Assert.Equal("MERKLE_ROOT_HASH_MISMATCH", report.StatusCode);
    }

    [Fact]
    public void VerifyInclusionAndSolvency_RejectsTamperedSiblingHash()
    {
        MerkleSumTreeSnapshot tree = _engine.BuildTree(
            InstitutionalLedgerSeed.DefaultAccounts,
            InstitutionalLedgerSeed.DefaultOnChainReservesCents);
        InclusionProof proof = _engine.GenerateInclusionProof(tree, "LON-CLR-004");

        List<SiblingNode> siblings = proof.Siblings.ToList();
        siblings[1] = siblings[1] with { Hash = new string('a', 64) };

        VerificationReport report = _engine.VerifyInclusionAndSolvency(
            proof with { Siblings = siblings },
            InstitutionalLedgerSeed.DefaultOnChainReservesCents);

        Assert.False(report.IsValid);
        Assert.True(report.HasHashMismatch);
        Assert.Equal("MERKLE_ROOT_HASH_MISMATCH", report.StatusCode);
    }

    [Fact]
    public void VerifyInclusionAndSolvency_RejectsNegativeSiblingBalance()
    {
        MerkleSumTreeSnapshot tree = _engine.BuildTree(
            InstitutionalLedgerSeed.DefaultAccounts,
            InstitutionalLedgerSeed.DefaultOnChainReservesCents);
        InclusionProof proof = _engine.GenerateInclusionProof(tree, "SGP-MAS-003");

        List<SiblingNode> siblings = proof.Siblings.ToList();
        siblings[0] = siblings[0] with { SumCents = -1_000_000L };

        VerificationReport report = _engine.VerifyInclusionAndSolvency(
            proof with { Siblings = siblings },
            InstitutionalLedgerSeed.DefaultOnChainReservesCents);

        Assert.False(report.IsValid);
        Assert.True(report.HasNegativeBalanceViolation);
        Assert.Equal("ZK_RANGE_INVARIANT_BROKEN", report.StatusCode);
    }

    [Fact]
    public void SimulateFraud_NegativeBalanceInjection_TriggersZkRangeViolation()
    {
        FraudSimulationResult sim = _engine.SimulateFraud(
            InstitutionalLedgerSeed.DefaultAccounts,
            InstitutionalLedgerSeed.DefaultOnChainReservesCents,
            FraudAttackType.NegativeBalanceInjection);

        Assert.Equal("NEGATIVE_BALANCE_INJECTION", sim.AttackMode);
        Assert.False(sim.VerifierReport.IsValid);
        Assert.True(sim.VerifierReport.HasNegativeBalanceViolation);
        Assert.Equal("ZK_RANGE_INVARIANT_BROKEN", sim.VerifierReport.StatusCode);
        Assert.NotEmpty(sim.CompromisedNodeIds);
    }

    [Fact]
    public void SimulateFraud_HiddenLiabilityExclusion_BreaksRootHashCommitment()
    {
        FraudSimulationResult sim = _engine.SimulateFraud(
            InstitutionalLedgerSeed.DefaultAccounts,
            InstitutionalLedgerSeed.DefaultOnChainReservesCents,
            FraudAttackType.HiddenLiabilityExclusion,
            targetUserId: "ZUR-CUST-002",
            deltaCents: 4_200_000_000L);

        Assert.Equal("HIDDEN_LIABILITY_EXCLUSION", sim.AttackMode);
        Assert.False(sim.VerifierReport.IsValid);
        Assert.True(sim.VerifierReport.HasHashMismatch);
        Assert.Equal("MERKLE_ROOT_HASH_MISMATCH", sim.VerifierReport.StatusCode);
    }

    [Fact]
    public void SimulateFraud_ReserveDeficitFractional_DetectsInsolvency()
    {
        FraudSimulationResult sim = _engine.SimulateFraud(
            InstitutionalLedgerSeed.DefaultAccounts,
            InstitutionalLedgerSeed.DefaultOnChainReservesCents,
            FraudAttackType.ReserveDeficitFractional,
            targetUserId: "ZUR-CUST-001",
            deltaCents: 4_200_000_000L);

        Assert.Equal("RESERVE_DEFICIT_FRACTIONAL", sim.AttackMode);
        Assert.False(sim.VerifierReport.IsValid);
        Assert.False(sim.VerifierReport.IsSolvent);
        Assert.False(sim.VerifierReport.HasHashMismatch);
        Assert.True(sim.VerifierReport.ExcessReserveCents < 0);
        Assert.Equal("INSOLVENT_RESERVE_DEFICIT", sim.VerifierReport.StatusCode);
    }
}
