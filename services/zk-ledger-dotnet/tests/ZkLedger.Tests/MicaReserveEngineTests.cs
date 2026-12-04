using ZkLedger.Core.Crypto;
using ZkLedger.Core.Data;
using ZkLedger.Core.Models;

namespace ZkLedger.Tests;

public sealed class MicaReserveEngineTests
{
    private readonly MicaReserveEngine _engine = new();

    [Fact]
    public void AuditReservePortfolio_CompliantStandardEmtPassesAllFiveMicaRules()
    {
        MicaReserveAuditReport report = _engine.AuditReservePortfolio(
            emtTier: MicaEmtTier.StandardEmt,
            scenarioPreset: MicaScenarioPreset.CompliantRingFence);

        Assert.True(report.IsMicaCompliant);
        Assert.Equal("MICA_ART36_COMPLIANT", report.ComplianceVerdict);
        Assert.Empty(report.BreachedRuleCodes);
        Assert.Equal(InstitutionalLedgerSeed.DefaultOnChainReservesCents, report.TotalReservesCents);
        Assert.Equal(63.0, report.BankSafeguardedPercent);
        Assert.Equal(30.0, report.RequiredBankFloorPercent);
        Assert.Equal(22.0, report.MaxSingleBankPercent);
        Assert.Equal(40.0, report.TBillWeightedAvgMaturityDays);
        Assert.Equal(6, report.RingFencedVaultCount);
        Assert.Equal(5, report.RuleChecks.Count);
        Assert.All(report.RuleChecks, c => Assert.True(c.Passed));
    }

    [Fact]
    public void AuditReservePortfolio_CompliantSignificantEmtSatisfies60PercentBankFloor()
    {
        MicaReserveAuditReport report = _engine.AuditReservePortfolio(
            emtTier: MicaEmtTier.SignificantEmt,
            scenarioPreset: MicaScenarioPreset.CompliantRingFence);

        Assert.True(report.IsMicaCompliant);
        Assert.Equal(60.0, report.RequiredBankFloorPercent);
        Assert.True(report.BankSafeguardedPercent >= 60.0);
        Assert.True(report.MaxSingleBankPercent <= 25.0);
        Assert.True(report.TBillWeightedAvgMaturityDays <= 90.0);
    }

    [Fact]
    public void AuditReservePortfolio_Svb48PercentBreachDetectsConcentrationAndDurationViolation()
    {
        MicaReserveAuditReport report = _engine.AuditReservePortfolio(
            emtTier: MicaEmtTier.StandardEmt,
            scenarioPreset: MicaScenarioPreset.SvbConcentrationBreach);

        Assert.False(report.IsMicaCompliant);
        Assert.Equal("MICA_BREACH_CONCENTRATION_RISK", report.ComplianceVerdict);
        Assert.Equal("UBS-CH-01", report.MaxSingleBankCustodianId);
        Assert.Equal(48.0, report.MaxSingleBankPercent);
        Assert.Contains("SINGLE_BANK_CONCENTRATION_BREACH".Replace("_BREACH", "_CAP"), report.BreachedRuleCodes);
        Assert.Contains("TBILL_WAM_DURATION_CAP", report.BreachedRuleCodes);
        Assert.True(report.TBillWeightedAvgMaturityDays > 90.0);
        Assert.Contains(report.Custodians, c => c.CustodianId == "UBS-CH-01" && c.ExceedsSingleBankCap);
    }

    [Fact]
    public void AuditReservePortfolio_SvbBreachUnderSignificantEmtAlsoBreaches60PercentBankFloor()
    {
        MicaReserveAuditReport report = _engine.AuditReservePortfolio(
            emtTier: MicaEmtTier.SignificantEmt,
            scenarioPreset: MicaScenarioPreset.SvbConcentrationBreach);

        Assert.False(report.IsMicaCompliant);
        Assert.Equal(58.0, report.BankSafeguardedPercent);
        Assert.Contains("BANK_SAFEGUARDING_FLOOR", report.BreachedRuleCodes);
        Assert.Contains("SINGLE_BANK_CONCENTRATION_CAP", report.BreachedRuleCodes);
        Assert.Contains("TBILL_WAM_DURATION_CAP", report.BreachedRuleCodes);
        Assert.Equal(3, report.BreachedRuleCodes.Count);
    }

    [Fact]
    public void AuditReservePortfolio_UnderBanked24PercentDriftBreachesStandardEmtFloor()
    {
        MicaReserveAuditReport report = _engine.AuditReservePortfolio(
            emtTier: MicaEmtTier.StandardEmt,
            scenarioPreset: MicaScenarioPreset.UnderBankedDrift);

        Assert.False(report.IsMicaCompliant);
        Assert.Equal("MICA_BREACH_SAFEGUARDING_FLOOR", report.ComplianceVerdict);
        Assert.Equal(24.0, report.BankSafeguardedPercent);
        Assert.Single(report.BreachedRuleCodes);
        Assert.Equal("BANK_SAFEGUARDING_FLOOR", report.BreachedRuleCodes[0]);
    }

    [Fact]
    public void AuditReservePortfolio_DetectsUnringfencedCustodianVault()
    {
        List<CustodianReserveAllocation> custom = MicaReserveEngine
            .CreateScenarioAllocations(MicaScenarioPreset.CompliantRingFence)
            .Select((a, idx) => idx == 5 ? a with { IsRingFenced = false } : a)
            .ToList();

        MicaReserveAuditReport report = _engine.AuditReservePortfolio(
            customAllocations: custom,
            emtTier: MicaEmtTier.SignificantEmt);

        Assert.False(report.IsMicaCompliant);
        Assert.Equal(5, report.RingFencedVaultCount);
        Assert.Contains("RING_FENCING_SEGREGATION", report.BreachedRuleCodes);
    }

    [Fact]
    public void AuditReservePortfolio_DetectsReserveBackingDeficitBelowMerkleLiabilities()
    {
        MicaReserveAuditReport report = _engine.AuditReservePortfolio(
            emtTier: MicaEmtTier.StandardEmt,
            scenarioPreset: MicaScenarioPreset.CompliantRingFence,
            totalReservesCentsOverride: 44_000_000_000L);

        Assert.False(report.IsMicaCompliant);
        Assert.True(report.ReserveCoveragePercent < 100.0);
        Assert.Contains("MERKLE_RESERVE_BACKING", report.BreachedRuleCodes);
    }

    [Fact]
    public void AuditReservePortfolio_AutoRebalanceResolvesSvbBreachUnderStandardEmtWithPennyConservation()
    {
        MicaReserveAuditReport before = _engine.AuditReservePortfolio(
            emtTier: MicaEmtTier.StandardEmt,
            scenarioPreset: MicaScenarioPreset.SvbConcentrationBreach,
            autoRebalance: false);

        MicaReserveAuditReport after = _engine.AuditReservePortfolio(
            emtTier: MicaEmtTier.StandardEmt,
            scenarioPreset: MicaScenarioPreset.SvbConcentrationBreach,
            autoRebalance: true);

        Assert.False(before.IsMicaCompliant);
        Assert.True(after.IsMicaCompliant);
        Assert.True(after.AutoRebalanceApplied);
        Assert.Equal(before.TotalReservesCents, after.TotalReservesCents);
        Assert.True(after.MaxSingleBankPercent <= 25.0);
        Assert.True(after.TBillWeightedAvgMaturityDays <= 90.0);
        Assert.NotEmpty(after.RebalanceActions);
        Assert.Equal(0L, after.RebalanceActions.Sum(a => a.DeltaCents));
    }

    [Fact]
    public void AuditReservePortfolio_AutoRebalanceResolvesSvbBreachUnderSignificantEmt()
    {
        MicaReserveAuditReport after = _engine.AuditReservePortfolio(
            emtTier: MicaEmtTier.SignificantEmt,
            scenarioPreset: MicaScenarioPreset.SvbConcentrationBreach,
            autoRebalance: true);

        Assert.True(after.IsMicaCompliant);
        Assert.Equal("MICA_ART36_COMPLIANT", after.ComplianceVerdict);
        Assert.True(after.BankSafeguardedPercent >= 60.0);
        Assert.True(after.MaxSingleBankPercent <= 25.0);
        Assert.True(after.TBillWeightedAvgMaturityDays <= 90.0);
        Assert.Equal(InstitutionalLedgerSeed.DefaultOnChainReservesCents, after.TotalReservesCents);
    }

    [Fact]
    public void AuditReservePortfolio_AutoRebalanceLiftsUnderBankedPortfolioAbove60PercentForSignificantEmt()
    {
        MicaReserveAuditReport after = _engine.AuditReservePortfolio(
            emtTier: MicaEmtTier.SignificantEmt,
            scenarioPreset: MicaScenarioPreset.UnderBankedDrift,
            autoRebalance: true);

        Assert.True(after.IsMicaCompliant);
        Assert.True(after.BankSafeguardedPercent >= 60.0);
        Assert.True(after.MaxSingleBankPercent <= 25.0);
        Assert.Equal(InstitutionalLedgerSeed.DefaultOnChainReservesCents, after.TotalReservesCents);
    }

    [Fact]
    public void AuditReservePortfolio_AutoRebalanceMateriallyReducesHhiConcentrationIndex()
    {
        MicaReserveAuditReport breached = _engine.AuditReservePortfolio(
            emtTier: MicaEmtTier.SignificantEmt,
            scenarioPreset: MicaScenarioPreset.SvbConcentrationBreach,
            autoRebalance: false);

        MicaReserveAuditReport rebalanced = _engine.AuditReservePortfolio(
            emtTier: MicaEmtTier.SignificantEmt,
            scenarioPreset: MicaScenarioPreset.SvbConcentrationBreach,
            autoRebalance: true);

        Assert.True(breached.ConcentrationHhi > 2_800);
        Assert.True(rebalanced.ConcentrationHhi < 2_000);
        Assert.True(rebalanced.ConcentrationHhi < breached.ConcentrationHhi);
    }

    [Fact]
    public void AuditReservePortfolio_ProducesDeterministicSha256AttestationAndCsvSchedule()
    {
        MicaReserveAuditReport a = _engine.AuditReservePortfolio(
            emtTier: MicaEmtTier.SignificantEmt,
            scenarioPreset: MicaScenarioPreset.CompliantRingFence);
        MicaReserveAuditReport b = _engine.AuditReservePortfolio(
            emtTier: MicaEmtTier.SignificantEmt,
            scenarioPreset: MicaScenarioPreset.CompliantRingFence);
        MicaReserveAuditReport breached = _engine.AuditReservePortfolio(
            emtTier: MicaEmtTier.SignificantEmt,
            scenarioPreset: MicaScenarioPreset.SvbConcentrationBreach);
        MicaReserveAuditReport rebalanced = _engine.AuditReservePortfolio(
            emtTier: MicaEmtTier.SignificantEmt,
            scenarioPreset: MicaScenarioPreset.SvbConcentrationBreach,
            autoRebalance: true);

        Assert.Equal(a.ReserveAttestationSha256, b.ReserveAttestationSha256);
        Assert.Equal(64, a.ReserveAttestationSha256.Length);
        Assert.NotEqual(a.ReserveAttestationSha256, breached.ReserveAttestationSha256);

        // Cross-runtime bit-for-bit SHA-256 parity vectors shared with TypeScript FIPS 180-4 twin
        Assert.Equal("bdc505f79eb75b26ce7310786b0d47499334ea7dc25a38e196dc966069105fbb", a.ReserveAttestationSha256);
        Assert.Equal("90fc7dfd47a8f0a5e27f51a411c9b63ca2eed715dd2cfb1cfcb0b3d099f182a5", breached.ReserveAttestationSha256);
        Assert.Equal("01b748f8e9a0d042bb9fb242b3ba2eaeae4effe491e2fcd203e689ac80f65379", rebalanced.ReserveAttestationSha256);
        Assert.Equal(1806, a.ConcentrationHhi);
        Assert.Equal(2952, breached.ConcentrationHhi);
        Assert.Equal(1830, rebalanced.ConcentrationHhi);

        string csv = _engine.ExportReserveScheduleCsv(a);
        string[] lines = csv.Split('\n', StringSplitOptions.RemoveEmptyEntries);
        Assert.Equal(7, lines.Length); // 1 header + 6 custodians
        Assert.Contains("UBS-CH-01", csv, StringComparison.Ordinal);
        Assert.Contains("SDX-VAULT-06", csv, StringComparison.Ordinal);
    }

    [Fact]
    public void AuditReservePortfolio_RejectsNegativeBalanceOrZeroReserves()
    {
        var invalid = new List<CustodianReserveAllocation>
        {
            new("BAD-BANK", "Negative Bank", CustodianCategory.Tier1GsibBank, "CH", "AA", -1_000L, 0, true)
        };

        Assert.Throws<ArgumentOutOfRangeException>(() =>
            _engine.AuditReservePortfolio(customAllocations: invalid));
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            _engine.AuditReservePortfolio(totalReservesCentsOverride: 0L));
    }
}
