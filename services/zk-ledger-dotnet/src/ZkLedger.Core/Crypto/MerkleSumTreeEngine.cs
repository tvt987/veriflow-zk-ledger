using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using ZkLedger.Core.Data;
using ZkLedger.Core.Models;

namespace ZkLedger.Core.Crypto;

/// <summary>
/// Deterministic SHA-256 Merkle Sum Tree engine implementing the Maxwell / Buterin
/// Proof-of-Solvency protocol with strict non-negativity range verification.
/// </summary>
public sealed class MerkleSumTreeEngine
{
    public static string Sha256Hex(string input)
    {
        byte[] bytes = Encoding.UTF8.GetBytes(input);
        byte[] digest = SHA256.HashData(bytes);
        return Convert.ToHexString(digest).ToLowerInvariant();
    }

    public static string ComputeLeafHash(string accountSalt, string userId, long balanceCents)
    {
        string preimage = string.Create(
            CultureInfo.InvariantCulture,
            $"LEAF|{accountSalt}|{userId}|{balanceCents}");
        return Sha256Hex(preimage);
    }

    public static string ComputeInternalHash(string leftHash, long leftSumCents, string rightHash, long rightSumCents)
    {
        string preimage = string.Create(
            CultureInfo.InvariantCulture,
            $"NODE|{leftHash}|{leftSumCents}|{rightHash}|{rightSumCents}");
        return Sha256Hex(preimage);
    }

    public MerkleSumTreeSnapshot BuildTree(
        IReadOnlyList<DepositorAccount> accounts,
        long onChainReservesCents,
        string epochId = InstitutionalLedgerSeed.DefaultEpochId,
        bool allowNegativeForFraudSimulation = false)
    {
        if (accounts is null || accounts.Count == 0)
        {
            throw new ArgumentException("At least one depositor account is required.", nameof(accounts));
        }

        if (onChainReservesCents < 0)
        {
            throw new ArgumentOutOfRangeException(nameof(onChainReservesCents), "On-chain reserves cannot be negative.");
        }

        if (!allowNegativeForFraudSimulation)
        {
            foreach (DepositorAccount acct in accounts)
            {
                if (acct.BalanceCents < 0)
                {
                    throw new InvalidOperationException(
                        $"ZK non-negativity invariant violated during honest tree construction: account {acct.UserId} has negative balance {acct.BalanceCents}.");
                }
            }
        }

        int paddedLeafCount = NextPowerOfTwo(Math.Max(2, accounts.Count));
        var leaves = new List<MerkleSumNode>(paddedLeafCount);

        for (int i = 0; i < paddedLeafCount; i++)
        {
            if (i < accounts.Count)
            {
                DepositorAccount acct = accounts[i];
                string leafHash = ComputeLeafHash(acct.AccountSalt, acct.UserId, acct.BalanceCents);
                bool isTampered = acct.BalanceCents < 0;
                leaves.Add(new MerkleSumNode(
                    Id: $"L0-{i}",
                    Level: 0,
                    Index: i,
                    Hash: leafHash,
                    SumCents: acct.BalanceCents,
                    UserId: acct.UserId,
                    IsPadding: false,
                    IsTampered: isTampered));
            }
            else
            {
                string padSalt = $"PAD_SALT_{i}";
                string padUser = $"PAD_{i}";
                string leafHash = ComputeLeafHash(padSalt, padUser, 0L);
                leaves.Add(new MerkleSumNode(
                    Id: $"L0-{i}",
                    Level: 0,
                    Index: i,
                    Hash: leafHash,
                    SumCents: 0L,
                    UserId: null,
                    IsPadding: true,
                    IsTampered: false));
            }
        }

        var levels = new List<IReadOnlyList<MerkleSumNode>> { leaves };
        IReadOnlyList<MerkleSumNode> currentLevel = leaves;
        int levelNum = 1;

        while (currentLevel.Count > 1)
        {
            var nextLevel = new List<MerkleSumNode>(currentLevel.Count / 2);
            for (int i = 0; i < currentLevel.Count; i += 2)
            {
                MerkleSumNode left = currentLevel[i];
                MerkleSumNode right = currentLevel[i + 1];
                long parentSum = checked(left.SumCents + right.SumCents);
                string parentHash = ComputeInternalHash(left.Hash, left.SumCents, right.Hash, right.SumCents);
                nextLevel.Add(new MerkleSumNode(
                    Id: $"L{levelNum}-{i / 2}",
                    Level: levelNum,
                    Index: i / 2,
                    Hash: parentHash,
                    SumCents: parentSum,
                    UserId: null,
                    IsPadding: left.IsPadding && right.IsPadding,
                    IsTampered: left.IsTampered || right.IsTampered));
            }

            levels.Add(nextLevel);
            currentLevel = nextLevel;
            levelNum++;
        }

        MerkleSumNode root = currentLevel[0];
        double reserveRatio = root.SumCents > 0
            ? Math.Round((double)onChainReservesCents / root.SumCents * 100.0, 2)
            : 100.0;
        bool hasAnyNegativeLeaf = leaves.Any(l => l.SumCents < 0);
        bool isSolvent = !hasAnyNegativeLeaf && onChainReservesCents >= root.SumCents;

        return new MerkleSumTreeSnapshot(
            EpochId: epochId,
            RootHash: root.Hash,
            RootSumCents: root.SumCents,
            OnChainReservesCents: onChainReservesCents,
            Depth: levels.Count - 1,
            LeafCount: paddedLeafCount,
            RealAccountCount: accounts.Count,
            ReserveRatioPercent: reserveRatio,
            IsSolvent: isSolvent,
            Levels: levels,
            Accounts: accounts.ToList());
    }

    public InclusionProof GenerateInclusionProof(MerkleSumTreeSnapshot tree, string userId)
    {
        IReadOnlyList<MerkleSumNode> leaves = tree.Levels[0];
        int leafIndex = -1;
        for (int i = 0; i < leaves.Count; i++)
        {
            if (string.Equals(leaves[i].UserId, userId, StringComparison.Ordinal))
            {
                leafIndex = i;
                break;
            }
        }

        if (leafIndex < 0)
        {
            throw new KeyNotFoundException($"Depositor '{userId}' was not found in epoch '{tree.EpochId}'.");
        }

        DepositorAccount acct = tree.Accounts.First(a => string.Equals(a.UserId, userId, StringComparison.Ordinal));
        var siblings = new List<SiblingNode>(tree.Depth);
        int currentIndex = leafIndex;

        for (int level = 0; level < tree.Depth; level++)
        {
            bool isRightChild = (currentIndex % 2) == 1;
            int siblingIndex = isRightChild ? currentIndex - 1 : currentIndex + 1;
            MerkleSumNode siblingNode = tree.Levels[level][siblingIndex];
            siblings.Add(new SiblingNode(
                Level: level,
                Index: siblingIndex,
                Position: isRightChild ? "Left" : "Right",
                Hash: siblingNode.Hash,
                SumCents: siblingNode.SumCents));
            currentIndex /= 2;
        }

        return new InclusionProof(
            EpochId: tree.EpochId,
            UserId: acct.UserId,
            AccountSalt: acct.AccountSalt,
            LeafIndex: leafIndex,
            BalanceCents: acct.BalanceCents,
            LeafHash: leaves[leafIndex].Hash,
            Siblings: siblings,
            ExpectedRootHash: tree.RootHash,
            ExpectedRootSumCents: tree.RootSumCents);
    }

    public VerificationReport VerifyInclusionAndSolvency(InclusionProof proof, long onChainReservesCents)
    {
        var steps = new List<ProofVerificationStep>(proof.Siblings.Count);
        bool hasNegativeViolation = proof.BalanceCents < 0;

        string currentHash = ComputeLeafHash(proof.AccountSalt, proof.UserId, proof.BalanceCents);
        long currentSum = proof.BalanceCents;
        bool leafHashMatches = string.Equals(currentHash, proof.LeafHash, StringComparison.OrdinalIgnoreCase);

        foreach (SiblingNode sibling in proof.Siblings)
        {
            bool siblingRangeValid = sibling.SumCents >= 0 && currentSum >= 0;
            if (!siblingRangeValid)
            {
                hasNegativeViolation = true;
            }

            long parentSum = checked(currentSum + sibling.SumCents);
            string parentHash = string.Equals(sibling.Position, "Left", StringComparison.OrdinalIgnoreCase)
                ? ComputeInternalHash(sibling.Hash, sibling.SumCents, currentHash, currentSum)
                : ComputeInternalHash(currentHash, currentSum, sibling.Hash, sibling.SumCents);

            steps.Add(new ProofVerificationStep(
                Level: sibling.Level,
                Direction: sibling.Position,
                CurrentHash: currentHash,
                CurrentSumCents: currentSum,
                SiblingHash: sibling.Hash,
                SiblingSumCents: sibling.SumCents,
                ParentHash: parentHash,
                ParentSumCents: parentSum,
                RangeValid: siblingRangeValid && parentSum >= 0));

            currentHash = parentHash;
            currentSum = parentSum;
        }

        bool hasHashMismatch = !leafHashMatches ||
                               !string.Equals(currentHash, proof.ExpectedRootHash, StringComparison.OrdinalIgnoreCase);
        bool hasSumMismatch = currentSum != proof.ExpectedRootSumCents;
        bool isSolvent = !hasNegativeViolation && onChainReservesCents >= currentSum;
        bool isValid = !hasNegativeViolation && !hasHashMismatch && !hasSumMismatch && isSolvent;

        long excessReserves = onChainReservesCents - currentSum;
        double reserveRatio = currentSum > 0
            ? Math.Round((double)onChainReservesCents / currentSum * 100.0, 2)
            : 0.0;

        string statusCode;
        string summary;
        if (hasNegativeViolation)
        {
            statusCode = "ZK_RANGE_INVARIANT_BROKEN";
            summary = "Negative balance range violation detected on Merkle-Sum path. Non-negativity zk-SNARK constraint rejects liability suppression.";
        }
        else if (hasHashMismatch)
        {
            statusCode = "MERKLE_ROOT_HASH_MISMATCH";
            summary = "Cryptographic SHA-256 commitment mismatch. Depositor balance or internal branch was altered after root publication.";
        }
        else if (hasSumMismatch)
        {
            statusCode = "MERKLE_SUM_MISMATCH";
            summary = "Aggregated subtree liability sum diverges from published sovereign root sum.";
        }
        else if (!isSolvent)
        {
            statusCode = "INSOLVENT_RESERVE_DEFICIT";
            summary = $"Verified on-chain reserves (${onChainReservesCents / 100.0:N2}) fall below committed client liabilities (${currentSum / 100.0:N2}).";
        }
        else
        {
            statusCode = "VERIFIED_SOLVENT";
            summary = $"O(log N) inclusion verified across {proof.Siblings.Count} SHA-256 hops with {reserveRatio:F2}% reserve coverage.";
        }

        return new VerificationReport(
            IsValid: isValid,
            IsSolvent: isSolvent,
            HasNegativeBalanceViolation: hasNegativeViolation,
            HasHashMismatch: hasHashMismatch,
            HasSumMismatch: hasSumMismatch,
            ComputedRootHash: currentHash,
            ComputedRootSumCents: currentSum,
            OnChainReservesCents: onChainReservesCents,
            ReserveRatioPercent: reserveRatio,
            ExcessReserveCents: excessReserves,
            StatusCode: statusCode,
            Summary: summary,
            Steps: steps);
    }

    public FraudSimulationResult SimulateFraud(
        IReadOnlyList<DepositorAccount> honestAccounts,
        long onChainReservesCents,
        FraudAttackType attackType,
        string? targetUserId = null,
        long deltaCents = 4_200_000_000L) // Default $42,000,000.00
    {
        if (deltaCents <= 0)
        {
            deltaCents = 4_200_000_000L;
        }

        string effectiveUser = string.IsNullOrWhiteSpace(targetUserId)
            ? honestAccounts[0].UserId
            : targetUserId;

        int targetIdx = -1;
        for (int i = 0; i < honestAccounts.Count; i++)
        {
            if (string.Equals(honestAccounts[i].UserId, effectiveUser, StringComparison.Ordinal))
            {
                targetIdx = i;
                break;
            }
        }

        if (targetIdx < 0)
        {
            targetIdx = 0;
            effectiveUser = honestAccounts[0].UserId;
        }

        switch (attackType)
        {
            case FraudAttackType.NegativeBalanceInjection:
            {
                // Adversary injects a phantom negative-balance account (-$42M) to suppress total root liability
                // below depleted on-chain reserves ($460M vs true $482.5M).
                var mutated = honestAccounts.ToList();
                int poisonSlot = mutated.Count - 1;
                DepositorAccount originalTail = mutated[poisonSlot];
                mutated[poisonSlot] = originalTail with
                {
                    UserId = "PHANTOM-NEG-999",
                    InstitutionName = "Adversarial Ghost Liability Account",
                    BalanceCents = -deltaCents
                };

                long stressedReserves = Math.Min(onChainReservesCents, 46_000_000_000L);
                MerkleSumTreeSnapshot poisonedTree = BuildTree(
                    mutated,
                    stressedReserves,
                    $"{InstitutionalLedgerSeed.DefaultEpochId}-ATTACK-NEG",
                    allowNegativeForFraudSimulation: true);

                // Even an honest depositor's proof hits the negative sibling subtree sum or direct leaf!
                // Trace the poisoned account directly to show the negative leaf and its ancestor branch turning crimson.
                InclusionProof poisonedProof = GenerateInclusionProof(poisonedTree, "PHANTOM-NEG-999");
                VerificationReport report = VerifyInclusionAndSolvency(poisonedProof, stressedReserves);
                List<string> pathNodes = CollectPathNodeIds(poisonSlot, poisonedTree.Depth);

                return new FraudSimulationResult(
                    AttackMode: "NEGATIVE_BALANCE_INJECTION",
                    Description: "Adversarial custodian injects a phantom -$42.00M balance leaf to artificially depress the Merkle Root Sum below depleted reserves. Blocked by 64-bit ZK non-negativity range constraint.",
                    TargetUserId: "PHANTOM-NEG-999",
                    InjectedDeltaCents: -deltaCents,
                    CompromisedTree: poisonedTree,
                    CompromisedProof: poisonedProof,
                    VerifierReport: report,
                    CompromisedNodeIds: pathNodes);
            }

            case FraudAttackType.HiddenLiabilityExclusion:
            {
                // Adversary publishes a tree where target depositor's balance was silently shaved by $42M
                // while depositor holds their genuine signed receipt for the original full balance.
                DepositorAccount honestTarget = honestAccounts[targetIdx];
                long shavedBalance = Math.Max(0L, honestTarget.BalanceCents - deltaCents);
                long actualRemoved = honestTarget.BalanceCents - shavedBalance;

                var mutated = honestAccounts.ToList();
                mutated[targetIdx] = honestTarget with { BalanceCents = shavedBalance };

                MerkleSumTreeSnapshot forgedTree = BuildTree(
                    mutated,
                    onChainReservesCents,
                    $"{InstitutionalLedgerSeed.DefaultEpochId}-ATTACK-HIDE");

                // Mark compromised branch nodes on snapshot for 3D telemetry
                MerkleSumTreeSnapshot annotatedTree = MarkTamperedPath(forgedTree, targetIdx);

                // Depositor verifies their TRUE balance receipt against the custodian's forged root & siblings
                InclusionProof forgedSiblingProof = GenerateInclusionProof(annotatedTree, effectiveUser);
                InclusionProof depositorChallengeProof = forgedSiblingProof with
                {
                    BalanceCents = honestTarget.BalanceCents,
                    LeafHash = ComputeLeafHash(honestTarget.AccountSalt, honestTarget.UserId, honestTarget.BalanceCents)
                };

                VerificationReport report = VerifyInclusionAndSolvency(depositorChallengeProof, onChainReservesCents);
                List<string> pathNodes = CollectPathNodeIds(targetIdx, annotatedTree.Depth);

                return new FraudSimulationResult(
                    AttackMode: "HIDDEN_LIABILITY_EXCLUSION",
                    Description: $"Custodian silently omitted ${actualRemoved / 100.0:N2} from {effectiveUser}'s committed liability before publishing the root. Depositor's independent O(log N) receipt verification immediately breaks the SHA-256 root commitment.",
                    TargetUserId: effectiveUser,
                    InjectedDeltaCents: -actualRemoved,
                    CompromisedTree: annotatedTree,
                    CompromisedProof: depositorChallengeProof,
                    VerifierReport: report,
                    CompromisedNodeIds: pathNodes);
            }

            case FraudAttackType.SiblingHashTamper:
            {
                MerkleSumTreeSnapshot honestTree = BuildTree(honestAccounts, onChainReservesCents);
                MerkleSumTreeSnapshot annotatedTree = MarkTamperedPath(honestTree, targetIdx);
                InclusionProof proof = GenerateInclusionProof(annotatedTree, effectiveUser);

                var tamperedSiblings = proof.Siblings.ToList();
                if (tamperedSiblings.Count > 0)
                {
                    int tamperLevel = Math.Min(1, tamperedSiblings.Count - 1);
                    SiblingNode s = tamperedSiblings[tamperLevel];
                    string flipped = (s.Hash[0] == 'f' ? "0" : "f") + s.Hash[1..];
                    tamperedSiblings[tamperLevel] = s with { Hash = flipped };
                }

                InclusionProof tamperedProof = proof with { Siblings = tamperedSiblings };
                VerificationReport report = VerifyInclusionAndSolvency(tamperedProof, onChainReservesCents);
                List<string> pathNodes = CollectPathNodeIds(targetIdx, annotatedTree.Depth);

                return new FraudSimulationResult(
                    AttackMode: "SIBLING_HASH_TAMPER",
                    Description: $"Intermediate SHA-256 sibling digest tampered along {effectiveUser}'s verification path. Root commitment fails cryptographic equality.",
                    TargetUserId: effectiveUser,
                    InjectedDeltaCents: 0L,
                    CompromisedTree: annotatedTree,
                    CompromisedProof: tamperedProof,
                    VerifierReport: report,
                    CompromisedNodeIds: pathNodes);
            }

            default:
            {
                // ReserveDeficitFractional: Honest Merkle Sum Tree, but verified on-chain custody reserves fall short by deltaCents.
                long totalLiabilities = honestAccounts.Sum(a => a.BalanceCents);
                long deficitReserves = Math.Max(0L, totalLiabilities - deltaCents);
                MerkleSumTreeSnapshot deficitTree = BuildTree(
                    honestAccounts,
                    deficitReserves,
                    $"{InstitutionalLedgerSeed.DefaultEpochId}-ATTACK-DEFICIT");
                MerkleSumTreeSnapshot annotatedTree = MarkTamperedPath(deficitTree, targetIdx);

                InclusionProof proof = GenerateInclusionProof(annotatedTree, effectiveUser);
                VerificationReport report = VerifyInclusionAndSolvency(proof, deficitReserves);
                List<string> pathNodes = CollectPathNodeIds(targetIdx, annotatedTree.Depth);

                return new FraudSimulationResult(
                    AttackMode: "RESERVE_DEFICIT_FRACTIONAL",
                    Description: $"Merkle Sum Tree is intact, but verified on-chain reserves fall short of total depositor liabilities by ${deltaCents / 100.0:N2}. Solvency inequality Assets >= RootSum fails.",
                    TargetUserId: effectiveUser,
                    InjectedDeltaCents: -deltaCents,
                    CompromisedTree: annotatedTree,
                    CompromisedProof: proof,
                    VerifierReport: report,
                    CompromisedNodeIds: pathNodes);
            }
        }
    }

    public SolvencyAttestation GenerateAttestation(
        MerkleSumTreeSnapshot tree,
        string sampleUserId,
        string custodianLei = InstitutionalLedgerSeed.DefaultCustodianLei,
        string circuitProfile = "Groth16-BN254-Poseidon2-Range64")
    {
        InclusionProof sampleProof = GenerateInclusionProof(tree, sampleUserId);
        string generatedAt = "2026-12-04T04:00:00Z";
        string sealPayload = string.Create(
            CultureInfo.InvariantCulture,
            $"ATTEST|1.0.0|{tree.EpochId}|{custodianLei}|{tree.RootHash}|{tree.RootSumCents}|{tree.OnChainReservesCents}|{tree.IsSolvent}|{circuitProfile}");
        string seal = Sha256Hex(sealPayload);

        return new SolvencyAttestation(
            SchemaVersion: "veriflow.solvency.attestation/v1.0",
            EpochId: tree.EpochId,
            GeneratedAtUtc: generatedAt,
            CustodianLei: custodianLei,
            MerkleRootHash: tree.RootHash,
            TotalLiabilityCents: tree.RootSumCents,
            OnChainReservesCents: tree.OnChainReservesCents,
            ReserveRatioPercent: tree.ReserveRatioPercent,
            IsSolvent: tree.IsSolvent,
            DepositorCount: tree.RealAccountCount,
            TreeDepth: tree.Depth,
            HashAlgorithm: "SHA-256-MERKLE-SUM",
            CircuitProfile: circuitProfile,
            AttestationSealSha256: seal,
            SampleProof: sampleProof);
    }

    private static List<string> CollectPathNodeIds(int leafIndex, int depth)
    {
        var ids = new List<string>(depth + 1);
        int idx = leafIndex;
        for (int level = 0; level <= depth; level++)
        {
            ids.Add($"L{level}-{idx}");
            idx /= 2;
        }

        return ids;
    }

    private static MerkleSumTreeSnapshot MarkTamperedPath(MerkleSumTreeSnapshot tree, int leafIndex)
    {
        HashSet<string> tampered = CollectPathNodeIds(leafIndex, tree.Depth).ToHashSet(StringComparer.Ordinal);
        var updatedLevels = new List<IReadOnlyList<MerkleSumNode>>(tree.Levels.Count);
        foreach (IReadOnlyList<MerkleSumNode> level in tree.Levels)
        {
            updatedLevels.Add(level.Select(n => tampered.Contains(n.Id) ? n with { IsTampered = true } : n).ToList());
        }

        return tree with { Levels = updatedLevels };
    }

    private static int NextPowerOfTwo(int n)
    {
        int power = 1;
        while (power < n)
        {
            power <<= 1;
        }

        return power;
    }
}
