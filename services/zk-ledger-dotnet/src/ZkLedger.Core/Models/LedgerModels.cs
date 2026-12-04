namespace ZkLedger.Core.Models;

public sealed record DepositorAccount(
    string UserId,
    string InstitutionName,
    string Jurisdiction,
    string AccountSalt,
    long BalanceCents,
    string Currency = "USD");

public sealed record MerkleSumNode(
    string Id,
    int Level,
    int Index,
    string Hash,
    long SumCents,
    string? UserId,
    bool IsPadding,
    bool IsTampered);

public sealed record MerkleSumTreeSnapshot(
    string EpochId,
    string RootHash,
    long RootSumCents,
    long OnChainReservesCents,
    int Depth,
    int LeafCount,
    int RealAccountCount,
    double ReserveRatioPercent,
    bool IsSolvent,
    IReadOnlyList<IReadOnlyList<MerkleSumNode>> Levels,
    IReadOnlyList<DepositorAccount> Accounts);

public sealed record SiblingNode(
    int Level,
    int Index,
    string Position,
    string Hash,
    long SumCents);

public sealed record InclusionProof(
    string EpochId,
    string UserId,
    string AccountSalt,
    int LeafIndex,
    long BalanceCents,
    string LeafHash,
    IReadOnlyList<SiblingNode> Siblings,
    string ExpectedRootHash,
    long ExpectedRootSumCents);

public sealed record ProofVerificationStep(
    int Level,
    string Direction,
    string CurrentHash,
    long CurrentSumCents,
    string SiblingHash,
    long SiblingSumCents,
    string ParentHash,
    long ParentSumCents,
    bool RangeValid);

public sealed record VerificationReport(
    bool IsValid,
    bool IsSolvent,
    bool HasNegativeBalanceViolation,
    bool HasHashMismatch,
    bool HasSumMismatch,
    string ComputedRootHash,
    long ComputedRootSumCents,
    long OnChainReservesCents,
    double ReserveRatioPercent,
    long ExcessReserveCents,
    string StatusCode,
    string Summary,
    IReadOnlyList<ProofVerificationStep> Steps);

public enum FraudAttackType
{
    NegativeBalanceInjection,
    HiddenLiabilityExclusion,
    SiblingHashTamper,
    ReserveDeficitFractional
}

public sealed record FraudSimulationResult(
    string AttackMode,
    string Description,
    string TargetUserId,
    long InjectedDeltaCents,
    MerkleSumTreeSnapshot CompromisedTree,
    InclusionProof CompromisedProof,
    VerificationReport VerifierReport,
    IReadOnlyList<string> CompromisedNodeIds);

public sealed record SolvencyAttestation(
    string SchemaVersion,
    string EpochId,
    string GeneratedAtUtc,
    string CustodianLei,
    string MerkleRootHash,
    long TotalLiabilityCents,
    long OnChainReservesCents,
    double ReserveRatioPercent,
    bool IsSolvent,
    int DepositorCount,
    int TreeDepth,
    string HashAlgorithm,
    string CircuitProfile,
    string AttestationSealSha256,
    InclusionProof SampleProof);
