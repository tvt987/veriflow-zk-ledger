using System.Globalization;
using System.Text;
using ZkLedger.Core.Data;
using ZkLedger.Core.Models;

namespace ZkLedger.Core.Crypto;

/// <summary>
/// Continuous Multi-Epoch Hash-Chained Proof-of-Solvency &amp; Basel III Liquidity Coverage Ratio (LCR)
/// stress engine. Prevents retroactive liability erasure via previous-root SHA-256 hash chaining
/// across Epochs #101..#112 and quantifies 30-day bank-run liquidity survival under BCBS 238 HQLA haircuts.
/// </summary>
public sealed class EpochSolvencyEngine
{
    public const int FirstEpochNumber = 101;
    public const int LastEpochNumber = 112;
    public const string TranscriptSchemaVersion = "veriflow.epoch-solvency-lcr/v2.0";

    private sealed record EpochSchedulePoint(
        int EpochNumber,
        string EpochId,
        string TimestampUtc,
        long LiabilityScaleBps,
        long OnChainReservesCents);

    private static readonly IReadOnlyList<EpochSchedulePoint> Schedule =
    [
        new(101, "EPOCH-101-2026-M01", "2026-01-31T23:59:59Z", 8_850L, 45_120_000_000L),
        new(102, "EPOCH-102-2026-M02", "2026-02-28T23:59:59Z", 9_020L, 46_080_000_000L),
        new(103, "EPOCH-103-2026-M03", "2026-03-31T23:59:59Z", 9_180L, 47_150_000_000L),
        new(104, "EPOCH-104-2026-M04", "2026-04-30T23:59:59Z", 9_310L, 47_820_000_000L),
        new(105, "EPOCH-105-2026-M05", "2026-05-31T23:59:59Z", 9_450L, 48_690_000_000L),
        new(106, "EPOCH-106-2026-M06", "2026-06-30T23:59:59Z", 9_590L, 49_440_000_000L),
        new(107, "EPOCH-107-2026-M07", "2026-07-31T23:59:59Z", 9_520L, 49_210_000_000L),
        new(108, "EPOCH-108-2026-M08", "2026-08-31T23:59:59Z", 9_680L, 50_180_000_000L),
        new(109, "EPOCH-109-2026-M09", "2026-09-30T23:59:59Z", 9_790L, 50_850_000_000L),
        new(110, "EPOCH-110-2026-M10", "2026-10-31T23:59:59Z", 9_860L, 51_420_000_000L),
        new(111, "EPOCH-111-2026-M11", "2026-11-30T23:59:59Z", 9_940L, 52_040_000_000L),
        new(112, InstitutionalLedgerSeed.DefaultEpochId, "2026-12-04T04:00:00Z", 10_000L, InstitutionalLedgerSeed.DefaultOnChainReservesCents)
    ];

    private readonly MerkleSumTreeEngine _merkleEngine;

    public EpochSolvencyEngine(MerkleSumTreeEngine merkleEngine)
    {
        _merkleEngine = merkleEngine ?? throw new ArgumentNullException(nameof(merkleEngine));
    }

    public static string ComputeGenesisAnchorHash(string custodianLei = InstitutionalLedgerSeed.DefaultCustodianLei)
    {
        return MerkleSumTreeEngine.Sha256Hex($"GENESIS|VERIFLOW-ZK-LEDGER|{custodianLei}|EPOCH-100");
    }

    public static string ComputeEpochChainHash(
        int epochNumber,
        string epochId,
        string timestampUtc,
        string previousChainHash,
        string merkleRootHash,
        long totalLiabilitiesCents,
        long onChainReservesCents,
        long totalEligibleHqlaCents)
    {
        string preimage = string.Create(
            CultureInfo.InvariantCulture,
            $"EPOCH|{epochNumber}|{epochId}|{timestampUtc}|{previousChainHash}|{merkleRootHash}|{totalLiabilitiesCents}|{onChainReservesCents}|{totalEligibleHqlaCents}");
        return MerkleSumTreeEngine.Sha256Hex(preimage);
    }

    public BaselLcrAssessment ComputeBaselLcr(
        long totalLiabilitiesCents,
        long onChainReservesCents,
        int redemptionShockPercent,
        int marketHaircutPercent = 0)
    {
        if (totalLiabilitiesCents < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(totalLiabilitiesCents), "Total liabilities cannot be negative.");
        }

        if (onChainReservesCents < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(onChainReservesCents), "On-chain reserves cannot be negative.");
        }

        if (redemptionShockPercent < 1 || redemptionShockPercent > 100)
        {
            throw new ArgumentOutOfRangeException(nameof(redemptionShockPercent), "Redemption shock percent must be between 1 and 100.");
        }

        if (marketHaircutPercent < 0 || marketHaircutPercent > 50)
        {
            throw new ArgumentOutOfRangeException(nameof(marketHaircutPercent), "Market haircut percent must be between 0 and 50.");
        }

        // Institutional Reserve Liquidity Buckets (Sum = 100% of On-Chain & Sovereign Custody Reserves):
        //   28% Level 1 HQLA (Central Bank wCBDC & AAA Sovereign T-Bills — 0% statutory haircut)
        //   16% Level 2A HQLA (AA Sovereign & Agency Covered Bonds — 15% statutory haircut + market stress)
        //    8% Level 2B HQLA (IG Corporate & Tokenized Repo Notes — 50% statutory haircut + market stress)
        //   48% Non-HQLA Term-Locked / Encumbered Custody Assets (100% LCR haircut; solvent but illiquid in 30d)
        long level1Gross = checked(onChainReservesCents * 2_800L / 10_000L);
        long level2AGross = checked(onChainReservesCents * 1_600L / 10_000L);
        long level2BGross = checked(onChainReservesCents * 800L / 10_000L);
        long nonHqlaTerm = checked(onChainReservesCents - level1Gross - level2AGross - level2BGross);

        long marketStressBps = marketHaircutPercent * 100L;
        long l1WeightBps = Math.Max(5_000L, 10_000L - (marketStressBps / 4L)); // Mild duration impact on L1 T-Bills under extreme yield shock
        long l2AWeightBps = Math.Max(0L, 8_500L - marketStressBps);
        long l2BWeightBps = Math.Max(0L, 5_000L - marketStressBps);

        long level1Eligible = checked(level1Gross * l1WeightBps / 10_000L);
        long level2AEligible = checked(level2AGross * l2AWeightBps / 10_000L);
        long level2BEligible = checked(level2BGross * l2BWeightBps / 10_000L);

        // Enforce BCBS 238 Basel III composition caps:
        // 1) Level 2B <= 15% of total HQLA => L2B <= (15/85) * (L1 + L2A)
        long maxLevel2B = checked((level1Eligible + level2AEligible) * 15L / 85L);
        long cappedLevel2B = Math.Min(level2BEligible, maxLevel2B);

        // 2) Total Level 2 (L2A + L2B) <= 40% of total HQLA => L2 <= (2/3) * L1
        long combinedLevel2 = checked(level2AEligible + cappedLevel2B);
        long maxLevel2 = checked(level1Eligible * 2L / 3L);
        long effectiveLevel2 = Math.Min(combinedLevel2, maxLevel2);

        long uncappedTotal = checked(level1Eligible + level2AEligible + level2BEligible);
        long totalEligibleHqla = checked(level1Eligible + effectiveLevel2);
        long capAdjustment = checked(uncappedTotal - totalEligibleHqla);

        // 30-day stressed cash outflows & Basel III 75%-capped contractual inflows (4% maturing sovereign coupons/repo)
        long grossOutflows = checked(totalLiabilitiesCents * redemptionShockPercent / 100L);
        long rawInflows = checked(totalLiabilitiesCents * 400L / 10_000L);
        long inflowCap = checked(grossOutflows * 75L / 100L);
        long contractualInflows = Math.Min(rawInflows, inflowCap);
        long netCashOutflows = Math.Max(1L, checked(grossOutflows - contractualInflows));

        long liquidityBuffer = checked(totalEligibleHqla - netCashOutflows);
        double lcrPercent = Math.Round((double)totalEligibleHqla / netCashOutflows * 100.0, 2, MidpointRounding.AwayFromZero);
        bool isCompliant = totalEligibleHqla >= netCashOutflows;

        string statusCode = !isCompliant
            ? "LCR_BREACH_ILLIQUID"
            : lcrPercent < 115.0
                ? "LCR_WATCH_BUFFER"
                : "LCR_COMPLIANT";

        var breakdown = new HqlaBreakdown(
            Level1GrossCents: level1Gross,
            Level1EligibleCents: level1Eligible,
            Level2AGrossCents: level2AGross,
            Level2AEligibleCents: level2AEligible,
            Level2BGrossCents: level2BGross,
            Level2BEligibleCents: level2BEligible,
            NonHqlaTermCents: nonHqlaTerm,
            Level2CapAdjustmentCents: capAdjustment,
            TotalEligibleHqlaCents: totalEligibleHqla);

        return new BaselLcrAssessment(
            RedemptionShockPercent: redemptionShockPercent,
            MarketHaircutPercent: marketHaircutPercent,
            Gross30DayOutflowCents: grossOutflows,
            ContractualInflowCents: contractualInflows,
            Net30DayCashOutflowCents: netCashOutflows,
            TotalEligibleHqlaCents: totalEligibleHqla,
            LiquidityBufferCents: liquidityBuffer,
            LcrPercent: lcrPercent,
            IsLcrCompliant: isCompliant,
            LcrStatusCode: statusCode,
            Hqla: breakdown);
    }

    public EpochChainReport BuildAndVerifyEpochChain(
        int redemptionShockPercent = 35,
        int marketHaircutPercent = 0,
        int? tamperEpochNumber = null,
        long retroactiveErasureCents = 2_500_000_000L,
        long? latestEpochReservesOverrideCents = null)
    {
        if (redemptionShockPercent < 1 || redemptionShockPercent > 100)
        {
            throw new ArgumentOutOfRangeException(nameof(redemptionShockPercent), "Redemption shock must be between 1% and 100%.");
        }

        if (marketHaircutPercent < 0 || marketHaircutPercent > 50)
        {
            throw new ArgumentOutOfRangeException(nameof(marketHaircutPercent), "Market haircut must be between 0% and 50%.");
        }

        if (tamperEpochNumber.HasValue && (tamperEpochNumber.Value < FirstEpochNumber || tamperEpochNumber.Value > LastEpochNumber))
        {
            throw new ArgumentOutOfRangeException(
                nameof(tamperEpochNumber),
                $"Tamper epoch number must be between {FirstEpochNumber} and {LastEpochNumber}.");
        }

        long effectiveErasure = retroactiveErasureCents > 0 ? retroactiveErasureCents : 2_500_000_000L;
        string custodianLei = InstitutionalLedgerSeed.DefaultCustodianLei;
        string genesisAnchor = ComputeGenesisAnchorHash(custodianLei);

        // Pass 1: Build the authentic published multi-epoch hash chain (#101..#112)
        var honestSnapshots = new List<(EpochSchedulePoint Point, MerkleSumTreeSnapshot Tree, BaselLcrAssessment Lcr, string PrevHash, string ChainHash)>(Schedule.Count);
        string runningPublishedHash = genesisAnchor;

        foreach (EpochSchedulePoint point in Schedule)
        {
            long reservesCents = point.EpochNumber == LastEpochNumber && latestEpochReservesOverrideCents.HasValue
                ? Math.Max(0L, latestEpochReservesOverrideCents.Value)
                : point.OnChainReservesCents;

            List<DepositorAccount> epochAccounts = ScaleAccounts(InstitutionalLedgerSeed.DefaultAccounts, point.LiabilityScaleBps);
            MerkleSumTreeSnapshot tree = _merkleEngine.BuildTree(epochAccounts, reservesCents, point.EpochId);
            BaselLcrAssessment lcr = ComputeBaselLcr(tree.RootSumCents, reservesCents, redemptionShockPercent, marketHaircutPercent);

            string chainHash = ComputeEpochChainHash(
                point.EpochNumber,
                point.EpochId,
                point.TimestampUtc,
                runningPublishedHash,
                tree.RootHash,
                tree.RootSumCents,
                reservesCents,
                lcr.TotalEligibleHqlaCents);

            honestSnapshots.Add((point, tree, lcr, runningPublishedHash, chainHash));
            runningPublishedHash = chainHash;
        }

        // Pass 2: Independently verify chain continuity (and optionally inject retroactive historical erasure)
        var verifiedRecords = new List<EpochSolvencyRecord>(honestSnapshots.Count);
        string expectedPrevFromVerifier = genesisAnchor;
        int? firstBrokenEpoch = null;
        int brokenCount = 0;
        int compliantLcrCount = 0;

        foreach ((EpochSchedulePoint point, MerkleSumTreeSnapshot honestTree, BaselLcrAssessment honestLcr, string publishedPrevHash, string publishedChainHash) in honestSnapshots)
        {
            bool isTargetTamper = tamperEpochNumber.HasValue && point.EpochNumber == tamperEpochNumber.Value;
            MerkleSumTreeSnapshot activeTree = honestTree;
            BaselLcrAssessment activeLcr = honestLcr;

            if (isTargetTamper)
            {
                List<DepositorAccount> tamperedAccounts = ScaleAccounts(InstitutionalLedgerSeed.DefaultAccounts, point.LiabilityScaleBps);
                // Retroactively erase liability from second-largest depositor (ZUR-CUST-002)
                DepositorAccount victim = tamperedAccounts[1];
                long shaved = Math.Max(0L, victim.BalanceCents - effectiveErasure);
                tamperedAccounts[1] = victim with { BalanceCents = shaved };

                long reservesCents = honestTree.OnChainReservesCents;
                activeTree = _merkleEngine.BuildTree(tamperedAccounts, reservesCents, point.EpochId);
                activeLcr = ComputeBaselLcr(activeTree.RootSumCents, reservesCents, redemptionShockPercent, marketHaircutPercent);
            }

            string recomputedChainHash = ComputeEpochChainHash(
                point.EpochNumber,
                point.EpochId,
                point.TimestampUtc,
                expectedPrevFromVerifier,
                activeTree.RootHash,
                activeTree.RootSumCents,
                activeTree.OnChainReservesCents,
                activeLcr.TotalEligibleHqlaCents);

            bool isMerkleValid = string.Equals(activeTree.RootHash, honestTree.RootHash, StringComparison.Ordinal);
            bool isHashLinkValid =
                string.Equals(publishedPrevHash, expectedPrevFromVerifier, StringComparison.Ordinal) &&
                string.Equals(recomputedChainHash, publishedChainHash, StringComparison.Ordinal);

            string integrityStatus;
            if (!isMerkleValid)
            {
                integrityStatus = "RETROACTIVE_MERKLE_TAMPER";
            }
            else if (!isHashLinkValid)
            {
                integrityStatus = "BROKEN_PREV_HASH_LINK";
            }
            else
            {
                integrityStatus = "CHAIN_VERIFIED";
            }

            if (!isMerkleValid || !isHashLinkValid)
            {
                firstBrokenEpoch ??= point.EpochNumber;
                brokenCount++;
            }

            if (activeLcr.IsLcrCompliant)
            {
                compliantLcrCount++;
            }

            verifiedRecords.Add(new EpochSolvencyRecord(
                EpochNumber: point.EpochNumber,
                EpochId: point.EpochId,
                TimestampUtc: point.TimestampUtc,
                PreviousChainHash: publishedPrevHash,
                ExpectedPreviousChainHash: expectedPrevFromVerifier,
                MerkleRootHash: activeTree.RootHash,
                PublishedChainHash: publishedChainHash,
                RecomputedChainHash: recomputedChainHash,
                TotalLiabilitiesCents: activeTree.RootSumCents,
                OnChainReservesCents: activeTree.OnChainReservesCents,
                ReserveRatioPercent: activeTree.ReserveRatioPercent,
                IsSolvent: activeTree.IsSolvent,
                IsHashLinkValid: isHashLinkValid,
                IsMerkleValid: isMerkleValid,
                IntegrityStatus: integrityStatus,
                Lcr: activeLcr));

            expectedPrevFromVerifier = recomputedChainHash;
        }

        bool isChainContinuous = brokenCount == 0;
        EpochSolvencyRecord latest = verifiedRecords[^1];
        string chainVerdict = !isChainContinuous
            ? "CHAIN_CONTINUITY_BROKEN"
            : !latest.IsSolvent
                ? "LATEST_EPOCH_INSOLVENT"
                : !latest.Lcr.IsLcrCompliant
                    ? "SOLVENT_BUT_LCR_ILLIQUID"
                    : "CONTINUOUS_SOLVENT_AND_LIQUID";

        string sealPayload = string.Create(
            CultureInfo.InvariantCulture,
            $"TRANSCRIPT|2.0.0|{custodianLei}|{genesisAnchor}|{latest.RecomputedChainHash}|{redemptionShockPercent}|{marketHaircutPercent}|{tamperEpochNumber?.ToString(CultureInfo.InvariantCulture) ?? "NONE"}|{brokenCount}|{latest.Lcr.TotalEligibleHqlaCents}|{latest.Lcr.Net30DayCashOutflowCents}");
        string transcriptSeal = MerkleSumTreeEngine.Sha256Hex(sealPayload);

        return new EpochChainReport(
            SchemaVersion: TranscriptSchemaVersion,
            CustodianLei: custodianLei,
            GenesisAnchorHash: genesisAnchor,
            EpochCount: verifiedRecords.Count,
            RedemptionShockPercent: redemptionShockPercent,
            MarketHaircutPercent: marketHaircutPercent,
            TamperedEpochNumber: tamperEpochNumber,
            RetroactiveErasureCents: tamperEpochNumber.HasValue ? effectiveErasure : 0L,
            IsChainContinuous: isChainContinuous,
            FirstBrokenEpochNumber: firstBrokenEpoch,
            BrokenEpochCount: brokenCount,
            CompliantLcrEpochCount: compliantLcrCount,
            LatestReserveRatioPercent: latest.ReserveRatioPercent,
            LatestLcrPercent: latest.Lcr.LcrPercent,
            ChainVerdict: chainVerdict,
            TranscriptSealSha256: transcriptSeal,
            Epochs: verifiedRecords);
    }

    public string ExportTranscriptCsv(EpochChainReport report)
    {
        var sb = new StringBuilder();
        sb.AppendLine("epoch_number,epoch_id,timestamp_utc,liabilities_usd,reserves_usd,reserve_ratio_pct,hqla_usd,net_30d_outflows_usd,lcr_pct,lcr_status,integrity_status,merkle_root_sha256,previous_chain_sha256,recomputed_chain_sha256");

        foreach (EpochSolvencyRecord ep in report.Epochs)
        {
            sb.AppendLine(string.Create(
                CultureInfo.InvariantCulture,
                $"{ep.EpochNumber},{ep.EpochId},{ep.TimestampUtc},{ep.TotalLiabilitiesCents / 100.0:F2},{ep.OnChainReservesCents / 100.0:F2},{ep.ReserveRatioPercent:F2},{ep.Lcr.TotalEligibleHqlaCents / 100.0:F2},{ep.Lcr.Net30DayCashOutflowCents / 100.0:F2},{ep.Lcr.LcrPercent:F2},{ep.Lcr.LcrStatusCode},{ep.IntegrityStatus},{ep.MerkleRootHash},{ep.PreviousChainHash},{ep.RecomputedChainHash}"));
        }

        return sb.ToString();
    }

    private static List<DepositorAccount> ScaleAccounts(IReadOnlyList<DepositorAccount> baseAccounts, long scaleBps)
    {
        var scaled = new List<DepositorAccount>(baseAccounts.Count);
        foreach (DepositorAccount acct in baseAccounts)
        {
            long bal = scaleBps == 10_000L
                ? acct.BalanceCents
                : checked(acct.BalanceCents * scaleBps / 10_000L);
            scaled.Add(acct with { BalanceCents = bal });
        }

        return scaled;
    }
}
