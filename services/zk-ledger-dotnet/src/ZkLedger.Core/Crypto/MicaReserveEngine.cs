using System.Globalization;
using System.Text;
using ZkLedger.Core.Data;
using ZkLedger.Core.Models;

namespace ZkLedger.Core.Crypto;

/// <summary>
/// EU MiCA Regulation (EU) 2023/1114 Article 36 / 38 / 54 Multi-Custodian Reserve Ring-Fencing
/// and Counterparty Concentration Risk Engine.
/// Evaluates E-Money Token (EMT) safeguarding floors (&gt;= 30% Standard / &gt;= 60% Significant),
/// single-bank counterparty concentration caps (&lt;= 25%), sovereign T-Bill WAM (&lt;= 90 days),
/// statutory bankruptcy-remote ring-fencing, and deterministic auto-rebalancing.
/// </summary>
public sealed class MicaReserveEngine
{
    public const string SchemaVersion = "veriflow.mica-art36-reserve/v3.0";
    public const int StandardEmtBankFloorBps = 3_000;      // 30.00%
    public const int SignificantEmtBankFloorBps = 6_000;   // 60.00%
    public const int MaxSingleBankCapBps = 2_500;          // 25.00%
    public const int SafeRebalanceBankTargetBps = 2_200;   // 22.00% (300 bps headroom below 25% cap)
    public const int MaxTBillWamDays = 90;

    public static IReadOnlyList<CustodianReserveAllocation> CreateScenarioAllocations(
        MicaScenarioPreset preset,
        long totalReservesCents = InstitutionalLedgerSeed.DefaultOnChainReservesCents)
    {
        if (totalReservesCents <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(totalReservesCents), "Total reserves must be positive.");
        }

        return preset switch
        {
            MicaScenarioPreset.SvbConcentrationBreach => BuildWeightedPortfolio(
                totalReservesCents,
                [
                    ("UBS-CH-01", "UBS Switzerland AG (Concentrated Desk)", CustodianCategory.Tier1GsibBank, "CH", "AA-", 4_800, 0, true),
                    ("DBK-DE-02", "Deutsche Bank AG Frankfurt", CustodianCategory.Tier1GsibBank, "DE", "A", 600, 0, true),
                    ("BNP-FR-03", "BNP Paribas Securities Services", CustodianCategory.Tier1GsibBank, "FR", "A+", 400, 0, true),
                    ("SNB-TBILL-04", "Swiss Confederation / Bund Term Treasury", CustodianCategory.SovereignTBill, "CH", "AAA", 1_600, 112, true),
                    ("UST-TBILL-05", "Euroclear Long-Dated Sovereign Basket", CustodianCategory.SovereignTBill, "LU", "AAA", 1_400, 135, true),
                    ("SDX-VAULT-06", "SIX Digital Exchange MPC On-Chain Vault", CustodianCategory.OnChainCustodyVault, "CH", "AA+", 1_200, 0, true)
                ]),

            MicaScenarioPreset.UnderBankedDrift => BuildWeightedPortfolio(
                totalReservesCents,
                [
                    ("UBS-CH-01", "UBS Switzerland AG", CustodianCategory.Tier1GsibBank, "CH", "AA-", 1_000, 0, true),
                    ("DBK-DE-02", "Deutsche Bank AG Frankfurt", CustodianCategory.Tier1GsibBank, "DE", "A", 800, 0, true),
                    ("BNP-FR-03", "BNP Paribas Securities Services", CustodianCategory.Tier1GsibBank, "FR", "A+", 600, 0, true),
                    ("SNB-TBILL-04", "Swiss Confederation 35d T-Bill Custody", CustodianCategory.SovereignTBill, "CH", "AAA", 3_000, 35, true),
                    ("UST-TBILL-05", "Euroclear 65d Sovereign T-Bill Basket", CustodianCategory.SovereignTBill, "LU", "AAA", 2_600, 65, true),
                    ("SDX-VAULT-06", "SIX Digital Exchange MPC On-Chain Vault", CustodianCategory.OnChainCustodyVault, "CH", "AA+", 2_000, 0, true)
                ]),

            _ => BuildWeightedPortfolio(
                totalReservesCents,
                [
                    ("UBS-CH-01", "UBS Switzerland AG", CustodianCategory.Tier1GsibBank, "CH", "AA-", 2_200, 0, true),
                    ("DBK-DE-02", "Deutsche Bank AG Frankfurt", CustodianCategory.Tier1GsibBank, "DE", "A", 2_100, 0, true),
                    ("BNP-FR-03", "BNP Paribas Securities Services", CustodianCategory.Tier1GsibBank, "FR", "A+", 2_000, 0, true),
                    ("SNB-TBILL-04", "Swiss Confederation 28d T-Bill Custody", CustodianCategory.SovereignTBill, "CH", "AAA", 1_600, 28, true),
                    ("UST-TBILL-05", "Euroclear 56d Sovereign T-Bill Basket", CustodianCategory.SovereignTBill, "LU", "AAA", 1_200, 56, true),
                    ("SDX-VAULT-06", "SIX Digital Exchange MPC On-Chain Vault", CustodianCategory.OnChainCustodyVault, "CH", "AA+", 900, 0, true)
                ])
        };
    }

    public MicaReserveAuditReport AuditReservePortfolio(
        IReadOnlyList<CustodianReserveAllocation>? customAllocations = null,
        MicaEmtTier emtTier = MicaEmtTier.SignificantEmt,
        MicaScenarioPreset scenarioPreset = MicaScenarioPreset.CompliantRingFence,
        bool autoRebalance = false,
        long? totalLiabilitiesCentsOverride = null,
        long? totalReservesCentsOverride = null)
    {
        long totalLiabilities = totalLiabilitiesCentsOverride ?? InstitutionalLedgerSeed.DefaultAccounts.Sum(a => a.BalanceCents);
        if (totalLiabilities <= 0)
        {
            throw new ArgumentOutOfRangeException(nameof(totalLiabilitiesCentsOverride), "Total liabilities must be positive.");
        }

        IReadOnlyList<CustodianReserveAllocation> initialAllocations;
        string scenarioLabel;

        if (customAllocations is { Count: > 0 })
        {
            ValidateAllocations(customAllocations);
            initialAllocations = customAllocations;
            scenarioLabel = "CUSTOM_PORTFOLIO";
        }
        else
        {
            long reserves = totalReservesCentsOverride ?? InstitutionalLedgerSeed.DefaultOnChainReservesCents;
            initialAllocations = CreateScenarioAllocations(scenarioPreset, reserves);
            scenarioLabel = scenarioPreset switch
            {
                MicaScenarioPreset.SvbConcentrationBreach => "SVB_SINGLE_BANK_48PCT_BREACH",
                MicaScenarioPreset.UnderBankedDrift => "UNDER_BANKED_24PCT_DRIFT",
                _ => "COMPLIANT_RING_FENCE"
            };
        }

        IReadOnlyList<CustodianReserveAllocation> evaluated = initialAllocations;
        List<RebalanceTransferAction> rebalanceActions = [];

        if (autoRebalance)
        {
            (evaluated, rebalanceActions) = ExecuteDeterministicAutoRebalance(initialAllocations, emtTier);
            scenarioLabel = $"{scenarioLabel}_AUTO_REBALANCED";
        }

        return EvaluatePortfolio(evaluated, emtTier, scenarioLabel, autoRebalance, totalLiabilities, rebalanceActions);
    }

    public static (IReadOnlyList<CustodianReserveAllocation> Rebalanced, List<RebalanceTransferAction> Actions)
        ExecuteDeterministicAutoRebalance(
            IReadOnlyList<CustodianReserveAllocation> source,
            MicaEmtTier emtTier)
    {
        ValidateAllocations(source);
        long totalReserves = source.Sum(a => a.BalanceCents);
        if (totalReserves <= 0)
        {
            throw new ArgumentException("Total custodian reserves must be strictly positive for rebalancing.", nameof(source));
        }

        var working = source.Select(a => a with { IsRingFenced = true }).ToList();
        var bankIndices = new List<int>();
        var tbillIndices = new List<int>();
        var vaultIndices = new List<int>();

        for (int i = 0; i < working.Count; i++)
        {
            switch (working[i].Category)
            {
                case CustodianCategory.Tier1GsibBank:
                    bankIndices.Add(i);
                    break;
                case CustodianCategory.SovereignTBill:
                    tbillIndices.Add(i);
                    break;
                default:
                    vaultIndices.Add(i);
                    break;
            }
        }

        // Step 1: Roll any Sovereign T-Bills exceeding 90d maturity into short-dated liquid T-Bills (28d / 56d)
        for (int idxPos = 0; idxPos < tbillIndices.Count; idxPos++)
        {
            int i = tbillIndices[idxPos];
            if (working[i].MaturityDays > MaxTBillWamDays)
            {
                int targetDays = idxPos % 2 == 0 ? 28 : 56;
                working[i] = working[i] with { MaturityDays = targetDays };
            }
        }

        // Step 2: Cap every single bank at SafeRebalanceBankTargetBps (22.00% <= 25.00% MiCA cap)
        long bankCapCents = checked(totalReserves * SafeRebalanceBankTargetBps / 10_000L);
        long excessPool = 0L;

        foreach (int bi in bankIndices)
        {
            if (working[bi].BalanceCents > bankCapCents)
            {
                long trim = working[bi].BalanceCents - bankCapCents;
                working[bi] = working[bi] with { BalanceCents = bankCapCents };
                excessPool = checked(excessPool + trim);
            }
        }

        // Redistribute bank excess across sibling banks up to bankCapCents
        foreach (int bi in bankIndices)
        {
            if (excessPool <= 0)
            {
                break;
            }

            long headroom = Math.Max(0L, bankCapCents - working[bi].BalanceCents);
            if (headroom > 0)
            {
                long add = Math.Min(excessPool, headroom);
                working[bi] = working[bi] with { BalanceCents = checked(working[bi].BalanceCents + add) };
                excessPool = checked(excessPool - add);
            }
        }

        // Place any residual excess into Sovereign T-Bills (or On-Chain Vault fallback)
        if (excessPool > 0)
        {
            int sinkIdx = tbillIndices.Count > 0 ? tbillIndices[0] : (vaultIndices.Count > 0 ? vaultIndices[0] : 0);
            working[sinkIdx] = working[sinkIdx] with { BalanceCents = checked(working[sinkIdx].BalanceCents + excessPool) };
            excessPool = 0L;
        }

        // Step 3: Ensure total credit institution deposits meet target safeguarding floor (+300 bps buffer)
        int requiredFloorBps = emtTier == MicaEmtTier.SignificantEmt
            ? SignificantEmtBankFloorBps
            : StandardEmtBankFloorBps;
        long targetBankTotalCents = checked(totalReserves * (requiredFloorBps + 300) / 10_000L);
        long currentBankTotal = bankIndices.Sum(bi => working[bi].BalanceCents);

        if (currentBankTotal < targetBankTotalCents && bankIndices.Count > 0)
        {
            long maxBankCapacity = bankIndices.Sum(bi => Math.Max(0L, bankCapCents - working[bi].BalanceCents));
            long needed = Math.Min(targetBankTotalCents - currentBankTotal, maxBankCapacity);

            if (needed > 0)
            {
                // Draw proportionally from On-Chain Vaults first, then Sovereign T-Bills (leaving >= 5% T-Bill liquidity)
                long drawn = 0L;
                long minRetention = checked(totalReserves * 500L / 10_000L);

                foreach (int vi in vaultIndices)
                {
                    if (drawn >= needed)
                    {
                        break;
                    }

                    long available = Math.Max(0L, working[vi].BalanceCents - minRetention);
                    long take = Math.Min(needed - drawn, available);
                    if (take > 0)
                    {
                        working[vi] = working[vi] with { BalanceCents = working[vi].BalanceCents - take };
                        drawn = checked(drawn + take);
                    }
                }

                foreach (int ti in tbillIndices)
                {
                    if (drawn >= needed)
                    {
                        break;
                    }

                    long available = Math.Max(0L, working[ti].BalanceCents - minRetention);
                    long take = Math.Min(needed - drawn, available);
                    if (take > 0)
                    {
                        working[ti] = working[ti] with { BalanceCents = working[ti].BalanceCents - take };
                        drawn = checked(drawn + take);
                    }
                }

                // Allocate drawn liquidity evenly across banks under cap
                long remainingToPlace = drawn;
                foreach (int bi in bankIndices)
                {
                    if (remainingToPlace <= 0)
                    {
                        break;
                    }

                    long headroom = Math.Max(0L, bankCapCents - working[bi].BalanceCents);
                    long give = Math.Min(remainingToPlace, headroom);
                    if (give > 0)
                    {
                        working[bi] = working[bi] with { BalanceCents = checked(working[bi].BalanceCents + give) };
                        remainingToPlace = checked(remainingToPlace - give);
                    }
                }
            }
        }

        // Build deterministic audit trail of all rebalance mutations
        var actions = new List<RebalanceTransferAction>();
        for (int i = 0; i < source.Count; i++)
        {
            long delta = working[i].BalanceCents - source[i].BalanceCents;
            bool maturityChanged = working[i].MaturityDays != source[i].MaturityDays;
            bool ringFenceFixed = !source[i].IsRingFenced && working[i].IsRingFenced;

            if (delta != 0 || maturityChanged || ringFenceFixed)
            {
                string reason = delta < 0 && source[i].Category == CustodianCategory.Tier1GsibBank
                    ? "DECONCENTRATE_SINGLE_BANK_TO_22PCT_CAP"
                    : delta > 0 && source[i].Category == CustodianCategory.Tier1GsibBank
                        ? "INCREASE_SEGREGATED_BANK_SAFEGUARDING"
                        : maturityChanged
                            ? "ROLL_SOVEREIGN_TBILL_TO_SHORT_DURATION"
                            : ringFenceFixed
                                ? "ENABLE_BANKRUPTCY_REMOTE_RING_FENCE"
                                : "REALLOCATE_LIQUIDITY_BUFFER";

                actions.Add(new RebalanceTransferAction(
                    CustodianId: working[i].CustodianId,
                    LegalName: working[i].LegalName,
                    DeltaCents: delta,
                    PreviousMaturityDays: source[i].MaturityDays,
                    NewMaturityDays: working[i].MaturityDays,
                    ActionReason: reason));
            }
        }

        return (working, actions);
    }

    public string ExportReserveScheduleCsv(MicaReserveAuditReport report)
    {
        var sb = new StringBuilder();
        sb.AppendLine("custodian_id,legal_name,category,jurisdiction,rating,balance_usd,share_pct,maturity_days,ring_fenced,single_bank_breach,wam_breach");
        foreach (CustodianAuditRow row in report.Custodians)
        {
            sb.AppendLine(string.Create(
                CultureInfo.InvariantCulture,
                $"{row.CustodianId},\"{row.LegalName}\",{row.Category},{row.Jurisdiction},{row.CreditRating},{row.BalanceCents / 100.0:F2},{row.SharePercent:F2},{row.MaturityDays},{row.IsRingFenced},{row.ExceedsSingleBankCap},{row.ExceedsWamGuideline}"));
        }

        return sb.ToString();
    }

    private static MicaReserveAuditReport EvaluatePortfolio(
        IReadOnlyList<CustodianReserveAllocation> allocations,
        MicaEmtTier emtTier,
        string scenarioLabel,
        bool autoRebalanceApplied,
        long totalLiabilitiesCents,
        IReadOnlyList<RebalanceTransferAction> rebalanceActions)
    {
        long totalReserves = allocations.Sum(a => a.BalanceCents);
        if (totalReserves <= 0)
        {
            throw new ArgumentException("Total reserves across custodians must be strictly positive.", nameof(allocations));
        }

        double coveragePct = Math.Round((double)totalReserves / totalLiabilitiesCents * 100.0, 2, MidpointRounding.AwayFromZero);
        int requiredBankFloorBps = emtTier == MicaEmtTier.SignificantEmt
            ? SignificantEmtBankFloorBps
            : StandardEmtBankFloorBps;
        double requiredBankFloorPct = requiredBankFloorBps / 100.0;

        long bankTotalCents = 0L;
        long maxSingleBankCents = 0L;
        string maxSingleBankId = "NONE";
        long tBillTotalCents = 0L;
        long tBillWeightedDaysSum = 0L;
        int ringFencedCount = 0;
        long hhiAccumulator = 0L;

        var rows = new List<CustodianAuditRow>(allocations.Count);
        var canonicalParts = new List<string>(allocations.Count);

        foreach (CustodianReserveAllocation alloc in allocations)
        {
            int shareBps = (int)checked(alloc.BalanceCents * 10_000L / totalReserves);
            double sharePct = Math.Round((double)alloc.BalanceCents / totalReserves * 100.0, 2, MidpointRounding.AwayFromZero);
            bool isBank = alloc.Category == CustodianCategory.Tier1GsibBank;
            bool isTBill = alloc.Category == CustodianCategory.SovereignTBill;

            if (isBank)
            {
                bankTotalCents = checked(bankTotalCents + alloc.BalanceCents);
                if (alloc.BalanceCents > maxSingleBankCents)
                {
                    maxSingleBankCents = alloc.BalanceCents;
                    maxSingleBankId = alloc.CustodianId;
                }
            }

            if (isTBill)
            {
                tBillTotalCents = checked(tBillTotalCents + alloc.BalanceCents);
                tBillWeightedDaysSum = checked(tBillWeightedDaysSum + checked(alloc.BalanceCents * alloc.MaturityDays));
            }

            if (alloc.IsRingFenced)
            {
                ringFencedCount++;
            }

            long sharePctInt = checked(shareBps * shareBps / 10_000L);
            hhiAccumulator = checked(hhiAccumulator + sharePctInt);

            bool exceedsSingleBank = isBank && checked(alloc.BalanceCents * 10_000L) > checked(totalReserves * MaxSingleBankCapBps);
            bool exceedsWam = isTBill && alloc.MaturityDays > MaxTBillWamDays;

            rows.Add(new CustodianAuditRow(
                CustodianId: alloc.CustodianId,
                LegalName: alloc.LegalName,
                Category: alloc.Category,
                Jurisdiction: alloc.Jurisdiction,
                CreditRating: alloc.CreditRating,
                BalanceCents: alloc.BalanceCents,
                SharePercent: sharePct,
                ShareBps: shareBps,
                MaturityDays: alloc.MaturityDays,
                IsRingFenced: alloc.IsRingFenced,
                ExceedsSingleBankCap: exceedsSingleBank,
                ExceedsWamGuideline: exceedsWam));

            canonicalParts.Add(string.Create(
                CultureInfo.InvariantCulture,
                $"{alloc.CustodianId}:{alloc.Category}:{alloc.BalanceCents}:{alloc.MaturityDays}:{(alloc.IsRingFenced ? 1 : 0)}"));
        }

        int bankDepositBps = (int)checked(bankTotalCents * 10_000L / totalReserves);
        double bankSafeguardedPct = Math.Round((double)bankTotalCents / totalReserves * 100.0, 2, MidpointRounding.AwayFromZero);

        int maxSingleBankBps = (int)checked(maxSingleBankCents * 10_000L / totalReserves);
        double maxSingleBankPct = Math.Round((double)maxSingleBankCents / totalReserves * 100.0, 2, MidpointRounding.AwayFromZero);

        long tBillWamBasisDays = tBillTotalCents > 0
            ? checked(tBillWeightedDaysSum * 100L / tBillTotalCents)
            : 0L;
        double tBillWamDays = tBillWamBasisDays / 100.0;

        bool bankFloorPass = checked(bankTotalCents * 10_000L) >= checked(totalReserves * requiredBankFloorBps);
        bool singleBankCapPass = checked(maxSingleBankCents * 10_000L) <= checked(totalReserves * MaxSingleBankCapBps);
        bool wamPass = tBillWamBasisDays <= MaxTBillWamDays * 100L;
        bool ringFencePass = ringFencedCount == allocations.Count;
        bool solvencyBackingPass = totalReserves >= totalLiabilitiesCents;

        var checks = new List<MicaRuleCheck>
        {
            new(
                RuleCode: "BANK_SAFEGUARDING_FLOOR",
                ArticleReference: emtTier == MicaEmtTier.SignificantEmt ? "MiCA Art. 58 / 54 (Significant EMT)" : "MiCA Art. 54(1)(b) (Standard EMT)",
                Passed: bankFloorPass,
                ActualValue: bankSafeguardedPct,
                ThresholdValue: requiredBankFloorPct,
                Unit: "%",
                Detail: bankFloorPass
                    ? $"Credit institution segregated deposits ({bankSafeguardedPct:F2}%) satisfy >= {requiredBankFloorPct:F0}% MiCA safeguarding floor."
                    : $"Credit institution deposits ({bankSafeguardedPct:F2}%) fall below mandatory {requiredBankFloorPct:F0}% MiCA EMT floor."),
            new(
                RuleCode: "SINGLE_BANK_CONCENTRATION_CAP",
                ArticleReference: "MiCA Art. 36 / EBA Concentration RTS",
                Passed: singleBankCapPass,
                ActualValue: maxSingleBankPct,
                ThresholdValue: 25.0,
                Unit: "%",
                Detail: singleBankCapPass
                    ? $"Largest single bank exposure ({maxSingleBankId} at {maxSingleBankPct:F2}%) remains within <= 25.00% counterparty concentration cap."
                    : $"SVB-style single-bank concentration breach: {maxSingleBankId} holds {maxSingleBankPct:F2}% (> 25.00% hard cap)."),
            new(
                RuleCode: "TBILL_WAM_DURATION_CAP",
                ArticleReference: "MiCA Art. 38 / EBA High-Liquidity RTS",
                Passed: wamPass,
                ActualValue: tBillWamDays,
                ThresholdValue: MaxTBillWamDays,
                Unit: "days",
                Detail: wamPass
                    ? $"Sovereign T-Bill weighted average maturity ({tBillWamDays:F2}d) complies with <= 90-day duration ceiling."
                    : $"Duration mismatch breach: Sovereign T-Bill WAM ({tBillWamDays:F2}d) exceeds 90-day MiCA liquidity ceiling."),
            new(
                RuleCode: "RING_FENCING_SEGREGATION",
                ArticleReference: "MiCA Art. 36(2) / Art. 37 Custody",
                Passed: ringFencePass,
                ActualValue: ringFencedCount,
                ThresholdValue: allocations.Count,
                Unit: "vaults",
                Detail: ringFencePass
                    ? $"All {ringFencedCount}/{allocations.Count} multi-custodian vaults verified bankruptcy-remote & legally ring-fenced."
                    : $"Segregation breach: only {ringFencedCount}/{allocations.Count} vaults hold bankruptcy-remote ring-fencing."),
            new(
                RuleCode: "MERKLE_RESERVE_BACKING",
                ArticleReference: "MiCA Art. 36(1) 1:1 Parity Mandate",
                Passed: solvencyBackingPass,
                ActualValue: coveragePct,
                ThresholdValue: 100.0,
                Unit: "%",
                Detail: solvencyBackingPass
                    ? $"Ring-fenced reserves cover {coveragePct:F2}% of committed SHA-256 Merkle Root liabilities."
                    : $"Reserve backing shortfall: total reserves cover only {coveragePct:F2}% (< 100%) of liabilities.")
        };

        List<string> breachedCodes = checks.Where(c => !c.Passed).Select(c => c.RuleCode).ToList();
        bool isCompliant = breachedCodes.Count == 0;
        string verdict = isCompliant
            ? "MICA_ART36_COMPLIANT"
            : !singleBankCapPass
                ? "MICA_BREACH_CONCENTRATION_RISK"
                : !bankFloorPass
                    ? "MICA_BREACH_SAFEGUARDING_FLOOR"
                    : !wamPass
                        ? "MICA_BREACH_TBILL_DURATION"
                        : "MICA_BREACH_SEGREGATION_OR_BACKING";

        string custodianLei = InstitutionalLedgerSeed.DefaultCustodianLei;
        string canonicalAlloc = string.Join("|", canonicalParts);
        string attestationPayload = string.Create(
            CultureInfo.InvariantCulture,
            $"MICA36|3.0.0|{custodianLei}|{emtTier}|{totalReserves}|{totalLiabilitiesCents}|{bankDepositBps}|{maxSingleBankBps}|{tBillWamBasisDays}|{(isCompliant ? 1 : 0)}|{canonicalAlloc}");
        string attestationSha256 = MerkleSumTreeEngine.Sha256Hex(attestationPayload);

        return new MicaReserveAuditReport(
            SchemaVersion: SchemaVersion,
            CustodianLei: custodianLei,
            EmtTier: emtTier,
            ScenarioLabel: scenarioLabel,
            AutoRebalanceApplied: autoRebalanceApplied,
            TotalReservesCents: totalReserves,
            TotalLiabilitiesCents: totalLiabilitiesCents,
            ReserveCoveragePercent: coveragePct,
            BankSafeguardedCents: bankTotalCents,
            BankSafeguardedPercent: bankSafeguardedPct,
            RequiredBankFloorPercent: requiredBankFloorPct,
            MaxSingleBankCustodianId: maxSingleBankId,
            MaxSingleBankPercent: maxSingleBankPct,
            SingleBankCapPercent: 25.0,
            TBillWeightedAvgMaturityDays: tBillWamDays,
            MaxAllowedWamDays: MaxTBillWamDays,
            ConcentrationHhi: (int)hhiAccumulator,
            RingFencedVaultCount: ringFencedCount,
            TotalVaultCount: allocations.Count,
            IsMicaCompliant: isCompliant,
            ComplianceVerdict: verdict,
            BreachedRuleCodes: breachedCodes,
            ReserveAttestationSha256: attestationSha256,
            RuleChecks: checks,
            Custodians: rows,
            RebalanceActions: rebalanceActions);
    }

    private static IReadOnlyList<CustodianReserveAllocation> BuildWeightedPortfolio(
        long totalReservesCents,
        (string Id, string Name, CustodianCategory Category, string Jur, string Rating, int WeightBps, int MaturityDays, bool RingFenced)[] specs)
    {
        var result = new List<CustodianReserveAllocation>(specs.Length);
        long allocated = 0L;
        for (int i = 0; i < specs.Length; i++)
        {
            var s = specs[i];
            long bal = i == specs.Length - 1
                ? checked(totalReservesCents - allocated)
                : checked(totalReservesCents * s.WeightBps / 10_000L);
            allocated = checked(allocated + bal);
            result.Add(new CustodianReserveAllocation(
                CustodianId: s.Id,
                LegalName: s.Name,
                Category: s.Category,
                Jurisdiction: s.Jur,
                CreditRating: s.Rating,
                BalanceCents: bal,
                MaturityDays: s.MaturityDays,
                IsRingFenced: s.RingFenced));
        }

        return result;
    }

    private static void ValidateAllocations(IReadOnlyList<CustodianReserveAllocation> allocations)
    {
        if (allocations is null || allocations.Count == 0)
        {
            throw new ArgumentException("At least one custodian reserve allocation is required.", nameof(allocations));
        }

        foreach (CustodianReserveAllocation alloc in allocations)
        {
            if (alloc.BalanceCents < 0)
            {
                throw new ArgumentOutOfRangeException(
                    nameof(allocations),
                    $"Custodian '{alloc.CustodianId}' cannot have negative balance ({alloc.BalanceCents}).");
            }

            if (alloc.MaturityDays < 0)
            {
                throw new ArgumentOutOfRangeException(
                    nameof(allocations),
                    $"Custodian '{alloc.CustodianId}' cannot have negative maturity days ({alloc.MaturityDays}).");
            }
        }
    }
}
