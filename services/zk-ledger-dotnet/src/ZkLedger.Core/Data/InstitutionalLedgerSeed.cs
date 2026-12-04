using ZkLedger.Core.Models;

namespace ZkLedger.Core.Data;

public static class InstitutionalLedgerSeed
{
    public const string DefaultEpochId = "EPOCH-2026-Q4-ZURICH-0419";
    public const string DefaultCustodianLei = "549300VERIFLOWZKCH09";
    public const long DefaultOnChainReservesCents = 52_480_000_000L; // $524,800,000.00

    public static IReadOnlyList<DepositorAccount> DefaultAccounts { get; } =
    [
        new("ZUR-CUST-001", "Helvetia Pension Fund", "CH", "salt_zur_01_f9a2", 4_850_000_000L),
        new("ZUR-CUST-002", "Swiss Re Treasury Pool", "CH", "salt_zur_02_c4e8", 6_225_000_000L),
        new("SGP-MAS-003", "Temasek Liquidity Desk", "SG", "salt_sgp_03_b7d1", 4_180_000_000L),
        new("LON-CLR-004", "LCH Clearnet Collateral", "GB", "salt_lon_04_8a3f", 5_340_000_000L),
        new("FRA-ECB-005", "Bundesbank Repo Vault", "DE", "salt_fra_05_2e9c", 3_765_000_000L),
        new("NYC-DTCC-006", "DTCC Settlement Trust", "US", "salt_nyc_06_6d1b", 4_590_000_000L),
        new("TYO-BOJ-007", "Nomura Institutional Custody", "JP", "salt_tyo_07_9f4a", 2_910_000_000L),
        new("ZUR-SNB-008", "SIX Digital Exchange Pool", "CH", "salt_zur_08_1c5e", 3_475_000_000L),
        new("LUX-CLR-009", "Clearstream Bond Reserve", "LU", "salt_lux_09_4b8d", 2_260_000_000L),
        new("HKG-HKM-010", "HKMA mBridge Settlement", "HK", "salt_hkg_10_7e2a", 1_985_000_000L),
        new("OSL-NBIM-011", "Nordic Sovereign Wealth", "NO", "salt_osl_11_3a6c", 2_730_000_000L),
        new("PAR-BNP-012", "Euroclear Collateral Desk", "FR", "salt_par_12_5d9f", 1_845_000_000L),
        new("AUH-ADIA-013", "Abu Dhabi Treasury Custody", "AE", "salt_auh_13_8c1e", 1_620_000_000L),
        new("TOR-CDS-014", "Maple Leaf Fixed Income", "CA", "salt_tor_14_0f7b", 1_195_000_000L),
        new("SYD-RBA-015", "ASX Clearing Liquidity", "AU", "salt_syd_15_6a4d", 740_000_000L),
        new("GVA-BIS-016", "BIS Innovation Hub Vault", "CH", "salt_gva_16_e3b9", 540_000_000L)
    ];

    public static DvpTradeRequest DefaultDvpTrade() => new(
        TradeId: "DVP-CH-2026-009412",
        Isin: "CH0557778310",
        SecurityName: "Swiss Confederation 2.25% 2036 Sovereign Bond",
        QuantityUnits: 25_000L,
        UnitPriceCents: 101_400L, // $1,014.00 per $1,000 par unit => $25,350,000.00 notional
        Currency: "CHF",
        Buyer: new DvpParticipant(
            AccountId: "ZUR-CUST-001",
            LegalName: "Helvetia Pension Fund AG",
            Bic: "HELVCHZZXXX",
            Lei: "549300HELVETIA000001",
            CbdcCashCents: 4_850_000_000L,
            BondUnitsHeld: 12_000L),
        Seller: new DvpParticipant(
            AccountId: "ZUR-SNB-008",
            LegalName: "SIX Digital Exchange Clearing AG",
            Bic: "SDEXCHZZXXX",
            Lei: "549300SIXDIGITAL0008",
            CbdcCashCents: 3_475_000_000L,
            BondUnitsHeld: 85_000L));
}
