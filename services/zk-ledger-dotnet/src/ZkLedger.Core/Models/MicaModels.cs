namespace ZkLedger.Core.Models;

public enum MicaEmtTier
{
    StandardEmt,
    SignificantEmt
}

public enum CustodianCategory
{
    Tier1GsibBank,
    SovereignTBill,
    OnChainCustodyVault
}

public enum MicaScenarioPreset
{
    CompliantRingFence,
    SvbConcentrationBreach,
    UnderBankedDrift
}

public sealed record CustodianReserveAllocation(
    string CustodianId,
    string LegalName,
    CustodianCategory Category,
    string Jurisdiction,
    string CreditRating,
    long BalanceCents,
    int MaturityDays,
    bool IsRingFenced);

public sealed record CustodianAuditRow(
    string CustodianId,
    string LegalName,
    CustodianCategory Category,
    string Jurisdiction,
    string CreditRating,
    long BalanceCents,
    double SharePercent,
    int ShareBps,
    int MaturityDays,
    bool IsRingFenced,
    bool ExceedsSingleBankCap,
    bool ExceedsWamGuideline);

public sealed record MicaRuleCheck(
    string RuleCode,
    string ArticleReference,
    bool Passed,
    double ActualValue,
    double ThresholdValue,
    string Unit,
    string Detail);

public sealed record RebalanceTransferAction(
    string CustodianId,
    string LegalName,
    long DeltaCents,
    int PreviousMaturityDays,
    int NewMaturityDays,
    string ActionReason);

public sealed record MicaReserveAuditReport(
    string SchemaVersion,
    string CustodianLei,
    MicaEmtTier EmtTier,
    string ScenarioLabel,
    bool AutoRebalanceApplied,
    long TotalReservesCents,
    long TotalLiabilitiesCents,
    double ReserveCoveragePercent,
    long BankSafeguardedCents,
    double BankSafeguardedPercent,
    double RequiredBankFloorPercent,
    string MaxSingleBankCustodianId,
    double MaxSingleBankPercent,
    double SingleBankCapPercent,
    double TBillWeightedAvgMaturityDays,
    double MaxAllowedWamDays,
    int ConcentrationHhi,
    int RingFencedVaultCount,
    int TotalVaultCount,
    bool IsMicaCompliant,
    string ComplianceVerdict,
    IReadOnlyList<string> BreachedRuleCodes,
    string ReserveAttestationSha256,
    IReadOnlyList<MicaRuleCheck> RuleChecks,
    IReadOnlyList<CustodianAuditRow> Custodians,
    IReadOnlyList<RebalanceTransferAction> RebalanceActions);
