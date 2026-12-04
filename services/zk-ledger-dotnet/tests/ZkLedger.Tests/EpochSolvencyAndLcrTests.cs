using ZkLedger.Core.Crypto;
using ZkLedger.Core.Data;
using ZkLedger.Core.Models;

namespace ZkLedger.Tests;

public sealed class EpochSolvencyAndLcrTests
{
    private readonly MerkleSumTreeEngine _merkle = new();
    private readonly EpochSolvencyEngine _engine;

    public EpochSolvencyAndLcrTests()
    {
        _engine = new EpochSolvencyEngine(_merkle);
    }

    [Fact]
    public void BuildAndVerifyEpochChain_Produces12ContinuousEpochsAndMatchesLiveEpoch112Root()
    {
        EpochChainReport report = _engine.BuildAndVerifyEpochChain(redemptionShockPercent: 35);

        Assert.Equal(12, report.EpochCount);
        Assert.Equal(12, report.Epochs.Count);
        Assert.Equal(101, report.Epochs[0].EpochNumber);
        Assert.Equal(112, report.Epochs[^1].EpochNumber);
        Assert.True(report.IsChainContinuous);
        Assert.Null(report.FirstBrokenEpochNumber);
        Assert.Equal(0, report.BrokenEpochCount);
        Assert.Equal("CONTINUOUS_SOLVENT_AND_LIQUID", report.ChainVerdict);

        // Epoch #112 must match the live Sovereign Merkle Root bit-for-bit
        EpochSolvencyRecord latest = report.Epochs[^1];
        Assert.Equal("61e7c82b8a5bd5bd5bb3ba0831c16a4166c85dd7685eaafe9c04f27e7612e923", latest.MerkleRootHash);
        Assert.Equal(48_250_000_000L, latest.TotalLiabilitiesCents);
        Assert.Equal(InstitutionalLedgerSeed.DefaultOnChainReservesCents, latest.OnChainReservesCents);
        Assert.Equal(108.77, latest.ReserveRatioPercent);
        Assert.True(latest.IsSolvent);

        // Cross-engine bit-for-bit SHA-256 parity vectors shared with TypeScript FIPS 180-4 twin
        Assert.Equal("6f344f2ba4578cfd7a4a3060cbdfc3ca454d9ee86fbfd4838c3a61070245487b", report.GenesisAnchorHash);
        Assert.Equal("cd3fb24fe2758271379bd5a16a85d54093b5a7dda7f262c114e11efee43cdd01", report.Epochs[0].PublishedChainHash);
        Assert.Equal("548c01a221b6dc42e410a10395361867fa64e157d2baf890f9895af31ea8d334", latest.PublishedChainHash);
        Assert.Equal("ecee3dae280c636600120e6ff04c430fce0f5ee82437d14df9453dc2909861ae", report.TranscriptSealSha256);
        Assert.Equal(159.99, report.LatestLcrPercent);
    }

    [Fact]
    public void BuildAndVerifyEpochChain_LinksEveryEpochToExactPredecessorChainHash()
    {
        EpochChainReport report = _engine.BuildAndVerifyEpochChain(redemptionShockPercent: 35);

        Assert.Equal(report.GenesisAnchorHash, report.Epochs[0].PreviousChainHash);
        for (int i = 1; i < report.Epochs.Count; i++)
        {
            Assert.Equal(report.Epochs[i - 1].PublishedChainHash, report.Epochs[i].PreviousChainHash);
            Assert.Equal(report.Epochs[i].PublishedChainHash, report.Epochs[i].RecomputedChainHash);
            Assert.True(report.Epochs[i].IsHashLinkValid);
            Assert.True(report.Epochs[i].IsMerkleValid);
            Assert.Equal("CHAIN_VERIFIED", report.Epochs[i].IntegrityStatus);
        }
    }

    [Fact]
    public void BuildAndVerifyEpochChain_RetroactiveErasureAtEpoch106CascadesBreakThroughEpoch112()
    {
        EpochChainReport report = _engine.BuildAndVerifyEpochChain(
            redemptionShockPercent: 35,
            tamperEpochNumber: 106,
            retroactiveErasureCents: 2_500_000_000L);

        Assert.False(report.IsChainContinuous);
        Assert.Equal(106, report.FirstBrokenEpochNumber);
        Assert.Equal(7, report.BrokenEpochCount); // Epochs #106, #107, #108, #109, #110, #111, #112
        Assert.Equal("CHAIN_CONTINUITY_BROKEN", report.ChainVerdict);

        // Epochs #101..#105 remain verified
        for (int i = 0; i < 5; i++)
        {
            Assert.Equal("CHAIN_VERIFIED", report.Epochs[i].IntegrityStatus);
            Assert.True(report.Epochs[i].IsHashLinkValid);
        }

        // Epoch #106 directly shows retroactive Merkle tamper
        Assert.Equal("RETROACTIVE_MERKLE_TAMPER", report.Epochs[5].IntegrityStatus);
        Assert.False(report.Epochs[5].IsMerkleValid);
        Assert.False(report.Epochs[5].IsHashLinkValid);

        // Epochs #107..#112 fail previous-hash linkage due to cascading hash chain avalanche
        for (int i = 6; i < report.Epochs.Count; i++)
        {
            Assert.Equal("BROKEN_PREV_HASH_LINK", report.Epochs[i].IntegrityStatus);
            Assert.True(report.Epochs[i].IsMerkleValid);
            Assert.False(report.Epochs[i].IsHashLinkValid);
        }
    }

    [Fact]
    public void BuildAndVerifyEpochChain_RetroactiveErasureAtEpoch101BreaksAll12Epochs()
    {
        EpochChainReport report = _engine.BuildAndVerifyEpochChain(
            redemptionShockPercent: 35,
            tamperEpochNumber: 101);

        Assert.False(report.IsChainContinuous);
        Assert.Equal(101, report.FirstBrokenEpochNumber);
        Assert.Equal(12, report.BrokenEpochCount);
        Assert.Equal("RETROACTIVE_MERKLE_TAMPER", report.Epochs[0].IntegrityStatus);
        Assert.Equal("BROKEN_PREV_HASH_LINK", report.Epochs[^1].IntegrityStatus);
    }

    [Fact]
    public void BuildAndVerifyEpochChain_RetroactiveErasureAtEpoch112BreaksOnlyFinalEpoch()
    {
        EpochChainReport report = _engine.BuildAndVerifyEpochChain(
            redemptionShockPercent: 35,
            tamperEpochNumber: 112);

        Assert.False(report.IsChainContinuous);
        Assert.Equal(112, report.FirstBrokenEpochNumber);
        Assert.Equal(1, report.BrokenEpochCount);
        Assert.Equal("CHAIN_VERIFIED", report.Epochs[^2].IntegrityStatus);
        Assert.Equal("RETROACTIVE_MERKLE_TAMPER", report.Epochs[^1].IntegrityStatus);
    }

    [Fact]
    public void ComputeBaselLcr_25PercentShockIsStronglyCompliantAbove200Percent()
    {
        BaselLcrAssessment lcr = _engine.ComputeBaselLcr(
            totalLiabilitiesCents: 48_250_000_000L,
            onChainReservesCents: 52_480_000_000L,
            redemptionShockPercent: 25,
            marketHaircutPercent: 0);

        Assert.True(lcr.IsLcrCompliant);
        Assert.Equal("LCR_COMPLIANT", lcr.LcrStatusCode);
        Assert.True(lcr.LcrPercent > 200.0);
        Assert.True(lcr.LiquidityBufferCents > 0);
        // Gross reserve conservation across all 4 liquidity buckets
        long bucketSum = lcr.Hqla.Level1GrossCents + lcr.Hqla.Level2AGrossCents +
                         lcr.Hqla.Level2BGrossCents + lcr.Hqla.NonHqlaTermCents;
        Assert.Equal(52_480_000_000L, bucketSum);
    }

    [Fact]
    public void ComputeBaselLcr_50PercentShockEntersRegulatoryWatchBuffer()
    {
        BaselLcrAssessment lcr = _engine.ComputeBaselLcr(
            totalLiabilitiesCents: 48_250_000_000L,
            onChainReservesCents: 52_480_000_000L,
            redemptionShockPercent: 50,
            marketHaircutPercent: 0);

        Assert.True(lcr.IsLcrCompliant);
        Assert.Equal("LCR_WATCH_BUFFER", lcr.LcrStatusCode);
        Assert.InRange(lcr.LcrPercent, 100.0, 115.0);
    }

    [Fact]
    public void ComputeBaselLcr_60PercentBankRunBreachesLcrWhileCustodianRemainsSolvent()
    {
        EpochChainReport report = _engine.BuildAndVerifyEpochChain(redemptionShockPercent: 60, marketHaircutPercent: 0);
        EpochSolvencyRecord latest = report.Epochs[^1];

        Assert.True(latest.IsSolvent);
        Assert.Equal(108.77, latest.ReserveRatioPercent);
        Assert.False(latest.Lcr.IsLcrCompliant);
        Assert.Equal("LCR_BREACH_ILLIQUID", latest.Lcr.LcrStatusCode);
        Assert.True(latest.Lcr.LcrPercent < 100.0);
        Assert.True(latest.Lcr.LiquidityBufferCents < 0);
        Assert.Equal("SOLVENT_BUT_LCR_ILLIQUID", report.ChainVerdict);
    }

    [Fact]
    public void ComputeBaselLcr_MarketHaircutStressMonotonicallyReducesHqlaAndLcr()
    {
        BaselLcrAssessment calm = _engine.ComputeBaselLcr(48_250_000_000L, 52_480_000_000L, 45, marketHaircutPercent: 0);
        BaselLcrAssessment stressed = _engine.ComputeBaselLcr(48_250_000_000L, 52_480_000_000L, 45, marketHaircutPercent: 15);

        Assert.True(stressed.TotalEligibleHqlaCents < calm.TotalEligibleHqlaCents);
        Assert.True(stressed.LcrPercent < calm.LcrPercent);
        Assert.True(calm.IsLcrCompliant);
        Assert.Equal(0L, calm.Hqla.Level2CapAdjustmentCents);
    }

    [Fact]
    public void BuildAndVerifyEpochChain_ProducesDeterministicTranscriptSealAndCsvExport()
    {
        EpochChainReport a = _engine.BuildAndVerifyEpochChain(redemptionShockPercent: 35, marketHaircutPercent: 5);
        EpochChainReport b = _engine.BuildAndVerifyEpochChain(redemptionShockPercent: 35, marketHaircutPercent: 5);
        EpochChainReport c = _engine.BuildAndVerifyEpochChain(redemptionShockPercent: 60, marketHaircutPercent: 5);

        Assert.Equal(a.TranscriptSealSha256, b.TranscriptSealSha256);
        Assert.Equal(64, a.TranscriptSealSha256.Length);
        Assert.NotEqual(a.TranscriptSealSha256, c.TranscriptSealSha256);

        string csv = _engine.ExportTranscriptCsv(a);
        string[] lines = csv.Split('\n', StringSplitOptions.RemoveEmptyEntries);
        Assert.Equal(13, lines.Length); // 1 header + 12 epoch rows
        Assert.StartsWith("epoch_number,epoch_id,timestamp_utc", lines[0], StringComparison.Ordinal);
        Assert.Contains("EPOCH-101-2026-M01", csv, StringComparison.Ordinal);
        Assert.Contains(InstitutionalLedgerSeed.DefaultEpochId, csv, StringComparison.Ordinal);
    }

    [Fact]
    public void BuildAndVerifyEpochChain_RejectsInvalidParameters()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => _engine.BuildAndVerifyEpochChain(redemptionShockPercent: 0));
        Assert.Throws<ArgumentOutOfRangeException>(() => _engine.BuildAndVerifyEpochChain(redemptionShockPercent: 101));
        Assert.Throws<ArgumentOutOfRangeException>(() => _engine.BuildAndVerifyEpochChain(marketHaircutPercent: 55));
        Assert.Throws<ArgumentOutOfRangeException>(() => _engine.BuildAndVerifyEpochChain(tamperEpochNumber: 99));
        Assert.Throws<ArgumentOutOfRangeException>(() => _engine.BuildAndVerifyEpochChain(tamperEpochNumber: 113));
    }

    [Fact]
    public void BuildAndVerifyEpochChain_RespectsLatestEpochReservesOverride()
    {
        EpochChainReport report = _engine.BuildAndVerifyEpochChain(
            redemptionShockPercent: 35,
            latestEpochReservesOverrideCents: 44_000_000_000L);

        EpochSolvencyRecord latest = report.Epochs[^1];
        Assert.Equal(44_000_000_000L, latest.OnChainReservesCents);
        Assert.False(latest.IsSolvent);
        Assert.Equal("LATEST_EPOCH_INSOLVENT", report.ChainVerdict);
    }
}
