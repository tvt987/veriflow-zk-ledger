using ZkLedger.Core.Crypto;
using ZkLedger.Core.Data;
using ZkLedger.Core.Models;

namespace ZkLedger.Tests;

public sealed class R1csAndDvpEngineTests
{
    private readonly R1csCircuitAnalyzer _r1cs = new();
    private readonly Iso20022DvpEngine _dvp = new();
    private readonly MerkleSumTreeEngine _merkle = new();

    [Fact]
    public void AnalyzeCircuit_ScalesDepthAndConstraintsFrom1KTo10MUsers()
    {
        R1csCircuitReport small = _r1cs.AnalyzeCircuit(1_000L, HashCircuitFamily.Poseidon2);
        R1csCircuitReport large = _r1cs.AnalyzeCircuit(10_000_000L, HashCircuitFamily.Poseidon2);

        Assert.Equal(10, small.TreeDepth);
        Assert.Equal(24, large.TreeDepth);
        Assert.True(large.ConstraintsPerInclusionProof > small.ConstraintsPerInclusionProof);
        Assert.True(large.FullEpochConstraints > small.FullEpochConstraints);
        Assert.Equal(6, large.SampleGates.Count);
    }

    [Fact]
    public void AnalyzeCircuit_Sha256RequiresMoreConstraintsThanPoseidon2()
    {
        R1csCircuitReport poseidon = _r1cs.AnalyzeCircuit(100_000L, HashCircuitFamily.Poseidon2);
        R1csCircuitReport sha = _r1cs.AnalyzeCircuit(100_000L, HashCircuitFamily.Sha256);

        Assert.Equal(240L, poseidon.HashConstraintsPerMerge);
        Assert.Equal(27_280L, sha.HashConstraintsPerMerge);
        Assert.True(sha.ConstraintsPerInclusionProof > poseidon.ConstraintsPerInclusionProof * 50);
    }

    [Fact]
    public void AnalyzeCircuit_Groth16IsConstant192BytesWhileStarkScales()
    {
        R1csCircuitReport report = _r1cs.AnalyzeCircuit(1_000_000L, HashCircuitFamily.Poseidon2);
        ProofSystemBenchmark groth = report.Benchmarks.Single(b => b.SystemName == "Groth16");
        ProofSystemBenchmark plonk = report.Benchmarks.Single(b => b.SystemName == "PLONK");
        ProofSystemBenchmark stark = report.Benchmarks.Single(b => b.SystemName == "STARK");

        Assert.Equal(192, groth.ProofSizeBytes);
        Assert.Equal(768, plonk.ProofSizeBytes);
        Assert.True(stark.ProofSizeBytes > 30_000);
        Assert.True(groth.EvmVerifierGas < plonk.EvmVerifierGas);
        Assert.True(plonk.EvmVerifierGas < stark.EvmVerifierGas);
    }

    [Fact]
    public void GenerateAttestation_ProducesDeterministicSealAndValidSampleProof()
    {
        MerkleSumTreeSnapshot tree = _merkle.BuildTree(
            InstitutionalLedgerSeed.DefaultAccounts,
            InstitutionalLedgerSeed.DefaultOnChainReservesCents);

        SolvencyAttestation att1 = _merkle.GenerateAttestation(tree, "ZUR-CUST-001");
        SolvencyAttestation att2 = _merkle.GenerateAttestation(tree, "ZUR-CUST-001");

        Assert.Equal(att1.AttestationSealSha256, att2.AttestationSealSha256);
        Assert.Equal(64, att1.AttestationSealSha256.Length);
        Assert.True(att1.IsSolvent);
        VerificationReport verify = _merkle.VerifyInclusionAndSolvency(att1.SampleProof, att1.OnChainReservesCents);
        Assert.True(verify.IsValid);
    }

    [Fact]
    public void ExecuteAtomicDvP_SettlesSimultaneouslyWithStrictValueConservation()
    {
        DvpTradeRequest trade = InstitutionalLedgerSeed.DefaultDvpTrade();
        DvpSettlementResult result = _dvp.ExecuteAtomicDvP(trade);

        Assert.True(result.IsAtomicSuccess);
        Assert.Equal("SETTLED_ATOMIC", result.Status);
        Assert.Equal(2_535_000_000L, result.SettlementNotionalCents);
        Assert.Equal(result.PreTradeTotalCashCents, result.PostTradeTotalCashCents);
        Assert.Equal(result.PreTradeTotalBonds, result.PostTradeTotalBonds);
        Assert.Equal(trade.Buyer.CbdcCashCents - 2_535_000_000L, result.BuyerMutation.CashAfterCents);
        Assert.Equal(trade.Seller.CbdcCashCents + 2_535_000_000L, result.SellerMutation.CashAfterCents);
        Assert.Equal(trade.Buyer.BondUnitsHeld + 25_000L, result.BuyerMutation.BondsAfter);
        Assert.Equal(trade.Seller.BondUnitsHeld - 25_000L, result.SellerMutation.BondsAfter);
    }

    [Fact]
    public void ExecuteAtomicDvP_GeneratesCanonicalIso20022Pacs008Xml()
    {
        DvpTradeRequest trade = InstitutionalLedgerSeed.DefaultDvpTrade();
        DvpSettlementResult result = _dvp.ExecuteAtomicDvP(trade);

        Assert.Contains("urn:iso:std:iso:20022:tech:xsd:pacs.008.001.10", result.Iso20022Pacs008Xml);
        Assert.Contains("<FIToFICstmrCdtTrf>", result.Iso20022Pacs008Xml);
        Assert.Contains(trade.Isin, result.Iso20022Pacs008Xml);
        Assert.Contains(result.Uetr, result.Iso20022Pacs008Xml);
        Assert.Contains("25350000.00", result.Iso20022Pacs008Xml);
    }

    [Fact]
    public void ExecuteAtomicDvP_RollsBackCleanlyOnBuyerCashShortfall()
    {
        DvpTradeRequest trade = InstitutionalLedgerSeed.DefaultDvpTrade() with { SimulateCashShortfall = true };
        DvpSettlementResult result = _dvp.ExecuteAtomicDvP(trade);

        Assert.False(result.IsAtomicSuccess);
        Assert.Equal("REJECTED_ROLLED_BACK", result.Status);
        Assert.Contains("CASH_SHORTFALL", result.FailureReason);
        Assert.Equal(result.BuyerMutation.CashBeforeCents, result.BuyerMutation.CashAfterCents);
        Assert.Equal(result.BuyerMutation.BondsBefore, result.BuyerMutation.BondsAfter);
        Assert.Equal(result.SellerMutation.CashBeforeCents, result.SellerMutation.CashAfterCents);
        Assert.Equal(result.SellerMutation.BondsBefore, result.SellerMutation.BondsAfter);
    }

    [Fact]
    public void ExecuteAtomicDvP_RollsBackCleanlyOnSellerBondShortfall()
    {
        DvpTradeRequest trade = InstitutionalLedgerSeed.DefaultDvpTrade() with { SimulateBondShortfall = true };
        DvpSettlementResult result = _dvp.ExecuteAtomicDvP(trade);

        Assert.False(result.IsAtomicSuccess);
        Assert.Equal("REJECTED_ROLLED_BACK", result.Status);
        Assert.Contains("BOND_SHORTFALL", result.FailureReason);
        Assert.Equal(result.BuyerMutation.CashBeforeCents, result.BuyerMutation.CashAfterCents);
        Assert.Equal(result.SellerMutation.BondsBefore, result.SellerMutation.BondsAfter);
    }
}
