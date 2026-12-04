namespace ZkLedger.Core.Models;

public enum HashCircuitFamily
{
    Poseidon2,
    Sha256
}

public sealed record R1csGateSample(
    int GateId,
    string Stage,
    string ConstraintExpression,
    string LeftWireA,
    string RightWireB,
    string OutputWireC,
    bool Satisfied);

public sealed record ProofSystemBenchmark(
    string SystemName,
    string SetupModel,
    string PostQuantum,
    int ProofSizeBytes,
    double ProverTimeMs,
    double VerifierTimeMs,
    long EvmVerifierGas,
    string CurveOrField);

public sealed record R1csCircuitReport(
    long UserCount,
    int TreeDepth,
    string HashFamily,
    int RangeBitWidth,
    long RangeConstraintsPerLeaf,
    long HashConstraintsPerMerge,
    long SumConstraintsPerMerge,
    long ConstraintsPerInclusionProof,
    long FullEpochConstraints,
    long WitnessSizeBytes,
    IReadOnlyList<ProofSystemBenchmark> Benchmarks,
    IReadOnlyList<R1csGateSample> SampleGates);
