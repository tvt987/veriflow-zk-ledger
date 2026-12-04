namespace ZkLedger.Core.Models;

public sealed record HqlaBreakdown(
    long Level1GrossCents,
    long Level1EligibleCents,
    long Level2AGrossCents,
    long Level2AEligibleCents,
    long Level2BGrossCents,
    long Level2BEligibleCents,
    long NonHqlaTermCents,
    long Level2CapAdjustmentCents,
    long TotalEligibleHqlaCents);

public sealed record BaselLcrAssessment(
    int RedemptionShockPercent,
    int MarketHaircutPercent,
    long Gross30DayOutflowCents,
    long ContractualInflowCents,
    long Net30DayCashOutflowCents,
    long TotalEligibleHqlaCents,
    long LiquidityBufferCents,
    double LcrPercent,
    bool IsLcrCompliant,
    string LcrStatusCode,
    HqlaBreakdown Hqla);

public sealed record EpochSolvencyRecord(
    int EpochNumber,
    string EpochId,
    string TimestampUtc,
    string PreviousChainHash,
    string ExpectedPreviousChainHash,
    string MerkleRootHash,
    string PublishedChainHash,
    string RecomputedChainHash,
    long TotalLiabilitiesCents,
    long OnChainReservesCents,
    double ReserveRatioPercent,
    bool IsSolvent,
    bool IsHashLinkValid,
    bool IsMerkleValid,
    string IntegrityStatus,
    BaselLcrAssessment Lcr);

public sealed record EpochChainReport(
    string SchemaVersion,
    string CustodianLei,
    string GenesisAnchorHash,
    int EpochCount,
    int RedemptionShockPercent,
    int MarketHaircutPercent,
    int? TamperedEpochNumber,
    long RetroactiveErasureCents,
    bool IsChainContinuous,
    int? FirstBrokenEpochNumber,
    int BrokenEpochCount,
    int CompliantLcrEpochCount,
    double LatestReserveRatioPercent,
    double LatestLcrPercent,
    string ChainVerdict,
    string TranscriptSealSha256,
    IReadOnlyList<EpochSolvencyRecord> Epochs);
