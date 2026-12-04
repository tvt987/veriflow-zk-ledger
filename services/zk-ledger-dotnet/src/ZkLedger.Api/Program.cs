using System.Text.Json.Serialization;
using ZkLedger.Core.Crypto;
using ZkLedger.Core.Data;
using ZkLedger.Core.Models;

WebApplicationBuilder builder = WebApplication.CreateBuilder(args);

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
});

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod());
});

builder.Services.AddSingleton<MerkleSumTreeEngine>();
builder.Services.AddSingleton<EpochSolvencyEngine>();
builder.Services.AddSingleton<MicaReserveEngine>();
builder.Services.AddSingleton<R1csCircuitAnalyzer>();
builder.Services.AddSingleton<Iso20022DvpEngine>();

WebApplication app = builder.Build();
app.UseCors();

app.MapGet("/health", () => Results.Ok(new
{
    status = "healthy",
    version = "3.0.0",
    service = "veriflow-zk-ledger-api",
    engine = "SHA-256 Merkle Sum Tree + Epoch Chain + Basel III LCR + EU MiCA Art. 36 + ISO 20022 DvP",
    runtime = ".NET 10",
    epoch = InstitutionalLedgerSeed.DefaultEpochId
}));

app.MapPost("/api/v1/solvency/build-tree", (BuildTreeRequest? request, MerkleSumTreeEngine engine) =>
{
    IReadOnlyList<DepositorAccount> accounts =
        request?.Accounts is { Count: > 0 } ? request.Accounts : InstitutionalLedgerSeed.DefaultAccounts;
    long reserves = request?.OnChainReservesCents ?? InstitutionalLedgerSeed.DefaultOnChainReservesCents;
    string epochId = string.IsNullOrWhiteSpace(request?.EpochId)
        ? InstitutionalLedgerSeed.DefaultEpochId
        : request.EpochId;

    try
    {
        MerkleSumTreeSnapshot tree = engine.BuildTree(accounts, reserves, epochId);
        return Results.Ok(tree);
    }
    catch (Exception ex) when (ex is ArgumentException or InvalidOperationException)
    {
        return Results.BadRequest(new { error = ex.Message, code = "ZK_TREE_BUILD_REJECTED" });
    }
});

app.MapPost("/api/v1/solvency/verify-inclusion", (VerifyInclusionRequest request, MerkleSumTreeEngine engine) =>
{
    if (request.Proof is not null)
    {
        VerificationReport directReport = engine.VerifyInclusionAndSolvency(request.Proof, request.OnChainReservesCents);
        return Results.Ok(new { proof = request.Proof, verification = directReport });
    }

    IReadOnlyList<DepositorAccount> accounts =
        request.Accounts is { Count: > 0 } ? request.Accounts : InstitutionalLedgerSeed.DefaultAccounts;
    long reserves = request.OnChainReservesCents > 0
        ? request.OnChainReservesCents
        : InstitutionalLedgerSeed.DefaultOnChainReservesCents;
    string userId = string.IsNullOrWhiteSpace(request.UserId) ? accounts[0].UserId : request.UserId;

    try
    {
        MerkleSumTreeSnapshot tree = engine.BuildTree(accounts, reserves);
        InclusionProof proof = engine.GenerateInclusionProof(tree, userId);
        VerificationReport report = engine.VerifyInclusionAndSolvency(proof, reserves);
        return Results.Ok(new { proof, verification = report });
    }
    catch (KeyNotFoundException ex)
    {
        return Results.NotFound(new { error = ex.Message });
    }
    catch (Exception ex) when (ex is ArgumentException or InvalidOperationException)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.MapPost("/api/v1/solvency/simulate-fraud", (SimulateFraudRequest? request, MerkleSumTreeEngine engine) =>
{
    IReadOnlyList<DepositorAccount> accounts =
        request?.Accounts is { Count: > 0 } ? request.Accounts : InstitutionalLedgerSeed.DefaultAccounts;
    long reserves = request?.OnChainReservesCents ?? InstitutionalLedgerSeed.DefaultOnChainReservesCents;
    FraudAttackType attackType = request?.AttackType ?? FraudAttackType.NegativeBalanceInjection;
    long deltaCents = request?.DeltaCents ?? 4_200_000_000L;

    FraudSimulationResult result = engine.SimulateFraud(
        accounts,
        reserves,
        attackType,
        request?.TargetUserId,
        deltaCents);

    return Results.Ok(result);
});

app.MapPost("/api/v1/r1cs/analyze", (AnalyzeR1csRequest? request, R1csCircuitAnalyzer analyzer) =>
{
    long userCount = request?.UserCount ?? 100_000L;
    HashCircuitFamily hashFamily = request?.HashFamily ?? HashCircuitFamily.Poseidon2;
    int bitWidth = request?.RangeBitWidth ?? 64;
    R1csCircuitReport report = analyzer.AnalyzeCircuit(userCount, hashFamily, bitWidth);
    return Results.Ok(report);
});

app.MapPost("/api/v1/solvency/attestation", (AttestationRequest? request, MerkleSumTreeEngine engine) =>
{
    IReadOnlyList<DepositorAccount> accounts =
        request?.Accounts is { Count: > 0 } ? request.Accounts : InstitutionalLedgerSeed.DefaultAccounts;
    long reserves = request?.OnChainReservesCents ?? InstitutionalLedgerSeed.DefaultOnChainReservesCents;
    string sampleUser = string.IsNullOrWhiteSpace(request?.SampleUserId) ? accounts[0].UserId : request.SampleUserId;

    MerkleSumTreeSnapshot tree = engine.BuildTree(accounts, reserves);
    SolvencyAttestation attestation = engine.GenerateAttestation(tree, sampleUser);
    return Results.Ok(attestation);
});

app.MapPost("/api/v1/solvency/epoch-chain", (EpochChainRequest? request, EpochSolvencyEngine epochEngine) =>
{
    int shock = request?.RedemptionShockPercent ?? 35;
    int haircut = request?.MarketHaircutPercent ?? 0;
    int? tamperEpoch = request?.TamperEpochNumber;
    long erasureCents = request?.RetroactiveErasureCents ?? 2_500_000_000L;
    long? latestReservesOverride = request?.LatestEpochReservesOverrideCents;

    try
    {
        EpochChainReport report = epochEngine.BuildAndVerifyEpochChain(
            redemptionShockPercent: shock,
            marketHaircutPercent: haircut,
            tamperEpochNumber: tamperEpoch,
            retroactiveErasureCents: erasureCents,
            latestEpochReservesOverrideCents: latestReservesOverride);
        return Results.Ok(report);
    }
    catch (ArgumentOutOfRangeException ex)
    {
        return Results.BadRequest(new { error = ex.Message, code = "EPOCH_CHAIN_INVALID_PARAMETER" });
    }
});

app.MapPost("/api/v1/solvency/mica-reserve", (MicaReserveRequest? request, MicaReserveEngine micaEngine) =>
{
    MicaEmtTier tier = request?.EmtTier ?? MicaEmtTier.SignificantEmt;
    MicaScenarioPreset scenario = request?.ScenarioPreset ?? MicaScenarioPreset.CompliantRingFence;
    bool autoRebalance = request?.AutoRebalance ?? false;

    try
    {
        MicaReserveAuditReport report = micaEngine.AuditReservePortfolio(
            customAllocations: request?.CustomAllocations,
            emtTier: tier,
            scenarioPreset: scenario,
            autoRebalance: autoRebalance,
            totalLiabilitiesCentsOverride: request?.TotalLiabilitiesCents,
            totalReservesCentsOverride: request?.TotalReservesCents);
        return Results.Ok(report);
    }
    catch (Exception ex) when (ex is ArgumentException or ArgumentOutOfRangeException)
    {
        return Results.BadRequest(new { error = ex.Message, code = "MICA_RESERVE_INVALID_INPUT" });
    }
});

app.MapPost("/api/v1/dvp/settle", (DvpTradeRequest? request, Iso20022DvpEngine dvpEngine) =>
{
    DvpTradeRequest effective = request ?? InstitutionalLedgerSeed.DefaultDvpTrade();
    try
    {
        DvpSettlementResult result = dvpEngine.ExecuteAtomicDvP(effective);
        return Results.Ok(result);
    }
    catch (ArgumentOutOfRangeException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.Run();

public sealed record BuildTreeRequest(
    IReadOnlyList<DepositorAccount>? Accounts,
    long? OnChainReservesCents,
    string? EpochId);

public sealed record VerifyInclusionRequest(
    string? UserId,
    long OnChainReservesCents,
    IReadOnlyList<DepositorAccount>? Accounts = null,
    InclusionProof? Proof = null);

public sealed record SimulateFraudRequest(
    FraudAttackType AttackType,
    string? TargetUserId = null,
    long? DeltaCents = null,
    long? OnChainReservesCents = null,
    IReadOnlyList<DepositorAccount>? Accounts = null);

public sealed record AnalyzeR1csRequest(
    long UserCount = 100_000L,
    HashCircuitFamily HashFamily = HashCircuitFamily.Poseidon2,
    int RangeBitWidth = 64);

public sealed record AttestationRequest(
    string? SampleUserId = null,
    long? OnChainReservesCents = null,
    IReadOnlyList<DepositorAccount>? Accounts = null);

public sealed record EpochChainRequest(
    int RedemptionShockPercent = 35,
    int MarketHaircutPercent = 0,
    int? TamperEpochNumber = null,
    long RetroactiveErasureCents = 2_500_000_000L,
    long? LatestEpochReservesOverrideCents = null);

public sealed record MicaReserveRequest(
    MicaEmtTier EmtTier = MicaEmtTier.SignificantEmt,
    MicaScenarioPreset ScenarioPreset = MicaScenarioPreset.CompliantRingFence,
    bool AutoRebalance = false,
    long? TotalReservesCents = null,
    long? TotalLiabilitiesCents = null,
    IReadOnlyList<CustodianReserveAllocation>? CustomAllocations = null);

public partial class Program;
