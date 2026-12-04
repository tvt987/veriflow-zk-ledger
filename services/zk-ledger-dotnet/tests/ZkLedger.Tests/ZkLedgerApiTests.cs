using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using ZkLedger.Core.Data;
using ZkLedger.Core.Models;

namespace ZkLedger.Tests;

public sealed class ZkLedgerApiTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;

    public ZkLedgerApiTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task HealthEndpoint_ReturnsHealthyStatus()
    {
        HttpResponseMessage response = await _client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        string json = await response.Content.ReadAsStringAsync();
        Assert.Contains("healthy", json, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("veriflow-zk-ledger-api", json, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task BuildTreeEndpoint_ReturnsDeterministicSolvencyTree()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/v1/solvency/build-tree",
            new { onChainReservesCents = InstitutionalLedgerSeed.DefaultOnChainReservesCents });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using JsonDocument doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(48_250_000_000L, doc.RootElement.GetProperty("rootSumCents").GetInt64());
        Assert.True(doc.RootElement.GetProperty("isSolvent").GetBoolean());
    }

    [Fact]
    public async Task BuildTreeEndpoint_ReturnsBadRequestOnNegativeBalance()
    {
        var payload = new
        {
            accounts = new[]
            {
                new DepositorAccount("BAD-001", "Fraud Account", "CH", "s1", -10_000L)
            },
            onChainReservesCents = 100_000L
        };

        HttpResponseMessage response = await _client.PostAsJsonAsync("/api/v1/solvency/build-tree", payload);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task VerifyInclusionEndpoint_VerifiesDepositorProofAndSolvency()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/v1/solvency/verify-inclusion",
            new
            {
                userId = "ZUR-CUST-001",
                onChainReservesCents = InstitutionalLedgerSeed.DefaultOnChainReservesCents
            });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using JsonDocument doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.True(doc.RootElement.GetProperty("verification").GetProperty("isValid").GetBoolean());
        Assert.Equal("VERIFIED_SOLVENT", doc.RootElement.GetProperty("verification").GetProperty("statusCode").GetString());
    }

    [Fact]
    public async Task SimulateFraudEndpoint_DetectsNegativeBalanceInjection()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/v1/solvency/simulate-fraud",
            new { attackType = "NegativeBalanceInjection" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using JsonDocument doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        JsonElement report = doc.RootElement.GetProperty("verifierReport");
        Assert.False(report.GetProperty("isValid").GetBoolean());
        Assert.True(report.GetProperty("hasNegativeBalanceViolation").GetBoolean());
        Assert.Equal("ZK_RANGE_INVARIANT_BROKEN", report.GetProperty("statusCode").GetString());
    }

    [Fact]
    public async Task AnalyzeR1csEndpoint_ReturnsGroth16PlonkStarkBenchmarks()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/v1/r1cs/analyze",
            new { userCount = 1_000_000L, hashFamily = "Poseidon2", rangeBitWidth = 64 });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using JsonDocument doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(20, doc.RootElement.GetProperty("treeDepth").GetInt32());
        Assert.Equal(3, doc.RootElement.GetProperty("benchmarks").GetArrayLength());
    }

    [Fact]
    public async Task DvpSettleEndpoint_ExecutesAtomicIso20022Clearing()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/v1/dvp/settle",
            InstitutionalLedgerSeed.DefaultDvpTrade());

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using JsonDocument doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.True(doc.RootElement.GetProperty("isAtomicSuccess").GetBoolean());
        Assert.Equal("SETTLED_ATOMIC", doc.RootElement.GetProperty("status").GetString());
        Assert.Contains("pacs.008.001.10", doc.RootElement.GetProperty("iso20022Pacs008Xml").GetString());
    }

    [Fact]
    public async Task EpochChainEndpoint_ReturnsContinuous12EpochHistoryAndBaselLcr()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/v1/solvency/epoch-chain",
            new { redemptionShockPercent = 35, marketHaircutPercent = 0 });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using JsonDocument doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(12, doc.RootElement.GetProperty("epochCount").GetInt32());
        Assert.True(doc.RootElement.GetProperty("isChainContinuous").GetBoolean());
        Assert.Equal("CONTINUOUS_SOLVENT_AND_LIQUID", doc.RootElement.GetProperty("chainVerdict").GetString());
        Assert.Equal(12, doc.RootElement.GetProperty("epochs").GetArrayLength());
    }

    [Fact]
    public async Task EpochChainEndpoint_DetectsRetroactiveTamperAnd60PercentBankRunIlliquidity()
    {
        HttpResponseMessage tamperResp = await _client.PostAsJsonAsync(
            "/api/v1/solvency/epoch-chain",
            new { redemptionShockPercent = 35, tamperEpochNumber = 105 });

        Assert.Equal(HttpStatusCode.OK, tamperResp.StatusCode);
        using JsonDocument tamperDoc = JsonDocument.Parse(await tamperResp.Content.ReadAsStringAsync());
        Assert.False(tamperDoc.RootElement.GetProperty("isChainContinuous").GetBoolean());
        Assert.Equal(105, tamperDoc.RootElement.GetProperty("firstBrokenEpochNumber").GetInt32());
        Assert.Equal(8, tamperDoc.RootElement.GetProperty("brokenEpochCount").GetInt32());

        HttpResponseMessage bankRunResp = await _client.PostAsJsonAsync(
            "/api/v1/solvency/epoch-chain",
            new { redemptionShockPercent = 60, marketHaircutPercent = 0 });

        Assert.Equal(HttpStatusCode.OK, bankRunResp.StatusCode);
        using JsonDocument bankRunDoc = JsonDocument.Parse(await bankRunResp.Content.ReadAsStringAsync());
        Assert.Equal("SOLVENT_BUT_LCR_ILLIQUID", bankRunDoc.RootElement.GetProperty("chainVerdict").GetString());
        Assert.True(bankRunDoc.RootElement.GetProperty("latestLcrPercent").GetDouble() < 100.0);
    }

    [Fact]
    public async Task EpochChainEndpoint_ReturnsBadRequestOnInvalidShockOrEpoch()
    {
        HttpResponseMessage badShock = await _client.PostAsJsonAsync(
            "/api/v1/solvency/epoch-chain",
            new { redemptionShockPercent = 150 });
        Assert.Equal(HttpStatusCode.BadRequest, badShock.StatusCode);

        HttpResponseMessage badEpoch = await _client.PostAsJsonAsync(
            "/api/v1/solvency/epoch-chain",
            new { redemptionShockPercent = 35, tamperEpochNumber = 999 });
        Assert.Equal(HttpStatusCode.BadRequest, badEpoch.StatusCode);
    }

    [Fact]
    public async Task AttestationEndpoint_ReturnsDeterministicSealedCertificate()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/v1/solvency/attestation",
            new { sampleUserId = "ZUR-CUST-001" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using JsonDocument doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.True(doc.RootElement.GetProperty("isSolvent").GetBoolean());
        Assert.Equal(64, doc.RootElement.GetProperty("attestationSealSha256").GetString()!.Length);
    }

    [Fact]
    public async Task MicaReserveEndpoint_ReturnsCompliantDefaultPortfolio()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/v1/solvency/mica-reserve",
            new { emtTier = "SignificantEmt", scenarioPreset = "CompliantRingFence", autoRebalance = false });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using JsonDocument doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.True(doc.RootElement.GetProperty("isMicaCompliant").GetBoolean());
        Assert.Equal("MICA_ART36_COMPLIANT", doc.RootElement.GetProperty("complianceVerdict").GetString());
        Assert.Equal(6, doc.RootElement.GetProperty("custodians").GetArrayLength());
    }

    [Fact]
    public async Task MicaReserveEndpoint_SimulatesSvb48PercentBreachOverHttp()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/v1/solvency/mica-reserve",
            new { emtTier = "SignificantEmt", scenarioPreset = "SvbConcentrationBreach", autoRebalance = false });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using JsonDocument doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.False(doc.RootElement.GetProperty("isMicaCompliant").GetBoolean());
        Assert.Equal(48.0, doc.RootElement.GetProperty("maxSingleBankPercent").GetDouble());
        Assert.Equal(3, doc.RootElement.GetProperty("breachedRuleCodes").GetArrayLength());
    }

    [Fact]
    public async Task MicaReserveEndpoint_AutoRebalancesSvbBreachToCompliantRingFence()
    {
        HttpResponseMessage response = await _client.PostAsJsonAsync(
            "/api/v1/solvency/mica-reserve",
            new { emtTier = "SignificantEmt", scenarioPreset = "SvbConcentrationBreach", autoRebalance = true });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using JsonDocument doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.True(doc.RootElement.GetProperty("isMicaCompliant").GetBoolean());
        Assert.True(doc.RootElement.GetProperty("autoRebalanceApplied").GetBoolean());
        Assert.True(doc.RootElement.GetProperty("rebalanceActions").GetArrayLength() > 0);
    }

    [Fact]
    public async Task MicaReserveEndpoint_ReturnsBadRequestOnNegativeCustodianBalance()
    {
        var payload = new
        {
            emtTier = "StandardEmt",
            customAllocations = new[]
            {
                new CustodianReserveAllocation("BAD-1", "Negative Vault", CustodianCategory.Tier1GsibBank, "CH", "A", -500L, 0, true)
            }
        };

        HttpResponseMessage response = await _client.PostAsJsonAsync("/api/v1/solvency/mica-reserve", payload);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
