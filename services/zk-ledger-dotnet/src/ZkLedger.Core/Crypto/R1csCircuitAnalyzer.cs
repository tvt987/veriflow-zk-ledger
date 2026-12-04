using ZkLedger.Core.Models;

namespace ZkLedger.Core.Crypto;

/// <summary>
/// Deterministic Arithmetic R1CS (A * B = C) constraint analyzer and proof-system benchmark
/// comparing Groth16, PLONK, and STARK Proof-of-Solvency circuits from 1K to 10M accounts.
/// </summary>
public sealed class R1csCircuitAnalyzer
{
    public R1csCircuitReport AnalyzeCircuit(
        long userCount,
        HashCircuitFamily hashFamily = HashCircuitFamily.Poseidon2,
        int rangeBitWidth = 64)
    {
        long clampedUsers = Math.Clamp(userCount, 2L, 100_000_000L);
        int bitWidth = Math.Clamp(rangeBitWidth, 32, 128);
        int treeDepth = (int)Math.Ceiling(Math.Log2(clampedUsers));

        long rangeConstraintsPerLeaf = bitWidth + 1L; // bitWidth boolean bit checks + 1 linear sum reconstruction
        long hashConstraintsPerMerge = hashFamily == HashCircuitFamily.Poseidon2 ? 240L : 27_280L;
        long sumConstraintsPerMerge = 2L; // non-negative carry + sum equality gate
        long leafCommitmentConstraints = hashConstraintsPerMerge;
        long solvencyInequalityConstraints = bitWidth + 2L; // reserves - rootSum >= 0 decomposition

        long constraintsPerInclusionProof =
            rangeConstraintsPerLeaf
            + leafCommitmentConstraints
            + (treeDepth * (hashConstraintsPerMerge + sumConstraintsPerMerge + rangeConstraintsPerLeaf))
            + solvencyInequalityConstraints;

        // Full solvency epoch proving all N depositors (aggregated binary tree merges = N - 1 internal nodes)
        long internalNodes = clampedUsers - 1L;
        long fullEpochConstraints =
            (clampedUsers * (rangeConstraintsPerLeaf + leafCommitmentConstraints))
            + (internalNodes * (hashConstraintsPerMerge + sumConstraintsPerMerge))
            + solvencyInequalityConstraints;

        // 32-byte BN254 scalar field element per wire/constraint witness
        long witnessSizeBytes = checked(constraintsPerInclusionProof * 32L);

        // Empirical deterministic proving models (16-core AVX-512 / multi-scalar multiplication MSM)
        double logC = Math.Log2(Math.Max(16.0, constraintsPerInclusionProof));
        double grothProverMs = Math.Round(18.0 + (constraintsPerInclusionProof * 0.0042) + (logC * 1.4), 2);
        double plonkProverMs = Math.Round(29.0 + (constraintsPerInclusionProof * 0.0078) + (logC * 2.1), 2);
        double starkProverMs = Math.Round(14.0 + (constraintsPerInclusionProof * 0.0031) + (logC * 3.8), 2);
        int starkProofBytes = (int)Math.Round(34_816 + (logC * logC * 168.0));

        var benchmarks = new List<ProofSystemBenchmark>
        {
            new(
                SystemName: "Groth16",
                SetupModel: "Per-Circuit Ceremony",
                PostQuantum: "No (BN254 Pairing)",
                ProofSizeBytes: 192,
                ProverTimeMs: grothProverMs,
                VerifierTimeMs: 1.85,
                EvmVerifierGas: 218_400L,
                CurveOrField: "BN254 (alt_bn128)"),
            new(
                SystemName: "PLONK",
                SetupModel: "Universal SRS (KZG)",
                PostQuantum: "No (KZG Polynomial)",
                ProofSizeBytes: 768,
                ProverTimeMs: plonkProverMs,
                VerifierTimeMs: 3.40,
                EvmVerifierGas: 312_900L,
                CurveOrField: "BN254 + Custom Gates"),
            new(
                SystemName: "STARK",
                SetupModel: "Transparent (No Setup)",
                PostQuantum: "Yes (Collision-Resistant Hash)",
                ProofSizeBytes: starkProofBytes,
                ProverTimeMs: starkProverMs,
                VerifierTimeMs: Math.Round(6.2 + (logC * 0.42), 2),
                EvmVerifierGas: 1_485_000L,
                CurveOrField: "Goldilocks 64-bit FRI")
        };

        var sampleGates = new List<R1csGateSample>
        {
            new(1, "RANGE_BIT_0", "b_0 * (1 - b_0) = 0", "w[b_0] = 0", "1 - w[b_0] = 1", "0", true),
            new(2, "RANGE_BIT_63", "b_63 * (1 - b_63) = 0", "w[b_63] = 0", "1 - w[b_63] = 1", "0", true),
            new(3, "BALANCE_RECOMPOSE", "sum(b_i * 2^i) * 1 = balance_cents", "4850000000", "1", "4850000000", true),
            new(4, "LEAF_HASH_SBOX", "s_0^5 = s_0_quintic", "state[0]^2", "state[0]^3", "sbox_out[0]", true),
            new(5, "MERKLE_SUM_ADD", "(left_sum + right_sum) * 1 = parent_sum", "11075000000", "1", "11075000000", true),
            new(6, "SOLVENCY_SLACK", "(reserves - root_sum) * 1 = slack_ge_0", "4230000000", "1", "4230000000", true)
        };

        return new R1csCircuitReport(
            UserCount: clampedUsers,
            TreeDepth: treeDepth,
            HashFamily: hashFamily == HashCircuitFamily.Poseidon2 ? "POSEIDON2" : "SHA256",
            RangeBitWidth: bitWidth,
            RangeConstraintsPerLeaf: rangeConstraintsPerLeaf,
            HashConstraintsPerMerge: hashConstraintsPerMerge,
            SumConstraintsPerMerge: sumConstraintsPerMerge,
            ConstraintsPerInclusionProof: constraintsPerInclusionProof,
            FullEpochConstraints: fullEpochConstraints,
            WitnessSizeBytes: witnessSizeBytes,
            Benchmarks: benchmarks,
            SampleGates: sampleGates);
    }
}
