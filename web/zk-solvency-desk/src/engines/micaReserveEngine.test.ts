import { describe, expect, it } from "vitest";
import {
  MICA_SCHEMA_VERSION,
  auditMicaReservePortfolio,
  createMicaScenarioAllocations,
  exportMicaReserveCsv,
} from "./micaReserveEngine";
import { DEFAULT_ON_CHAIN_RESERVES_CENTS } from "./zkLedgerEngine";
import { TRANSLATIONS } from "../i18n/translations";

describe("EU MiCA Article 36 Multi-Custodian Reserve Ring-Fencing Engine", () => {
  it("passes all 5 MiCA Art. 36/38/54 rules under Compliant Standard EMT portfolio", () => {
    const report = auditMicaReservePortfolio({
      emtTier: "StandardEmt",
      scenarioPreset: "CompliantRingFence",
    });

    expect(report.schemaVersion).toBe(MICA_SCHEMA_VERSION);
    expect(report.isMicaCompliant).toBe(true);
    expect(report.complianceVerdict).toBe("MICA_ART36_COMPLIANT");
    expect(report.breachedRuleCodes).toHaveLength(0);
    expect(report.totalReservesCents).toBe(DEFAULT_ON_CHAIN_RESERVES_CENTS);
    expect(report.bankSafeguardedPercent).toBe(63);
    expect(report.requiredBankFloorPercent).toBe(30);
    expect(report.maxSingleBankPercent).toBe(22);
    expect(report.tBillWeightedAvgMaturityDays).toBe(40);
    expect(report.ringFencedVaultCount).toBe(6);
    expect(report.ruleChecks).toHaveLength(5);
    expect(report.ruleChecks.every((c) => c.passed)).toBe(true);
  });

  it("passes stricter Significant EMT (>= 60% credit institution) safeguarding floor", () => {
    const report = auditMicaReservePortfolio({
      emtTier: "SignificantEmt",
      scenarioPreset: "CompliantRingFence",
    });

    expect(report.isMicaCompliant).toBe(true);
    expect(report.requiredBankFloorPercent).toBe(60);
    expect(report.bankSafeguardedPercent).toBeGreaterThanOrEqual(60);
    expect(report.maxSingleBankPercent).toBeLessThanOrEqual(25);
    expect(report.tBillWeightedAvgMaturityDays).toBeLessThanOrEqual(90);
  });

  it("detects SVB-style 48% single-bank concentration breach and >90d T-Bill WAM duration breach", () => {
    const report = auditMicaReservePortfolio({
      emtTier: "StandardEmt",
      scenarioPreset: "SvbConcentrationBreach",
    });

    expect(report.isMicaCompliant).toBe(false);
    expect(report.complianceVerdict).toBe("MICA_BREACH_CONCENTRATION_RISK");
    expect(report.maxSingleBankCustodianId).toBe("UBS-CH-01");
    expect(report.maxSingleBankPercent).toBe(48);
    expect(report.breachedRuleCodes).toContain("SINGLE_BANK_CONCENTRATION_CAP");
    expect(report.breachedRuleCodes).toContain("TBILL_WAM_DURATION_CAP");
    expect(report.tBillWeightedAvgMaturityDays).toBeGreaterThan(90);
    expect(report.custodians.some((c) => c.custodianId === "UBS-CH-01" && c.exceedsSingleBankCap)).toBe(true);
  });

  it("flags all 3 breaches (Concentration, WAM, Bank Floor) for SVB breach under Significant EMT", () => {
    const report = auditMicaReservePortfolio({
      emtTier: "SignificantEmt",
      scenarioPreset: "SvbConcentrationBreach",
    });

    expect(report.isMicaCompliant).toBe(false);
    expect(report.bankSafeguardedPercent).toBe(58);
    expect(report.breachedRuleCodes).toEqual([
      "BANK_SAFEGUARDING_FLOOR",
      "SINGLE_BANK_CONCENTRATION_CAP",
      "TBILL_WAM_DURATION_CAP",
    ]);
  });

  it("detects Under-Banked 24% drift below 30% Standard EMT safeguarding floor", () => {
    const report = auditMicaReservePortfolio({
      emtTier: "StandardEmt",
      scenarioPreset: "UnderBankedDrift",
    });

    expect(report.isMicaCompliant).toBe(false);
    expect(report.complianceVerdict).toBe("MICA_BREACH_SAFEGUARDING_FLOOR");
    expect(report.bankSafeguardedPercent).toBe(24);
    expect(report.breachedRuleCodes).toEqual(["BANK_SAFEGUARDING_FLOOR"]);
  });

  it("flags RING_FENCING_SEGREGATION violation when any vault is unsegregated", () => {
    const custom = createMicaScenarioAllocations("CompliantRingFence").map((a, idx) =>
      idx === 5 ? { ...a, isRingFenced: false } : a
    );
    const report = auditMicaReservePortfolio({
      customAllocations: custom,
      emtTier: "SignificantEmt",
    });

    expect(report.isMicaCompliant).toBe(false);
    expect(report.ringFencedVaultCount).toBe(5);
    expect(report.breachedRuleCodes).toContain("RING_FENCING_SEGREGATION");
  });

  it("flags MERKLE_RESERVE_BACKING violation when total reserves drop below committed liabilities", () => {
    const report = auditMicaReservePortfolio({
      emtTier: "StandardEmt",
      scenarioPreset: "CompliantRingFence",
      totalReservesCentsOverride: 44_000_000_000,
    });

    expect(report.isMicaCompliant).toBe(false);
    expect(report.reserveCoveragePercent).toBeLessThan(100);
    expect(report.breachedRuleCodes).toContain("MERKLE_RESERVE_BACKING");
  });

  it("auto-rebalances SVB 48% breach to full Standard EMT compliance with exact cent conservation", () => {
    const before = auditMicaReservePortfolio({
      emtTier: "StandardEmt",
      scenarioPreset: "SvbConcentrationBreach",
      autoRebalance: false,
    });
    const after = auditMicaReservePortfolio({
      emtTier: "StandardEmt",
      scenarioPreset: "SvbConcentrationBreach",
      autoRebalance: true,
    });

    expect(before.isMicaCompliant).toBe(false);
    expect(after.isMicaCompliant).toBe(true);
    expect(after.autoRebalanceApplied).toBe(true);
    expect(after.totalReservesCents).toBe(before.totalReservesCents);
    expect(after.maxSingleBankPercent).toBeLessThanOrEqual(25);
    expect(after.tBillWeightedAvgMaturityDays).toBeLessThanOrEqual(90);
    expect(after.rebalanceActions.length).toBeGreaterThan(0);
    expect(after.rebalanceActions.reduce((s, a) => s + a.deltaCents, 0)).toBe(0);
  });

  it("auto-rebalances SVB 48% breach cleanly under Significant EMT (>= 60% banks, <= 25% cap)", () => {
    const after = auditMicaReservePortfolio({
      emtTier: "SignificantEmt",
      scenarioPreset: "SvbConcentrationBreach",
      autoRebalance: true,
    });

    expect(after.isMicaCompliant).toBe(true);
    expect(after.complianceVerdict).toBe("MICA_ART36_COMPLIANT");
    expect(after.bankSafeguardedPercent).toBeGreaterThanOrEqual(60);
    expect(after.maxSingleBankPercent).toBeLessThanOrEqual(25);
    expect(after.tBillWeightedAvgMaturityDays).toBeLessThanOrEqual(90);
    expect(after.totalReservesCents).toBe(DEFAULT_ON_CHAIN_RESERVES_CENTS);
  });

  it("auto-rebalances Under-Banked 24% drift above 60% Significant EMT floor", () => {
    const after = auditMicaReservePortfolio({
      emtTier: "SignificantEmt",
      scenarioPreset: "UnderBankedDrift",
      autoRebalance: true,
    });

    expect(after.isMicaCompliant).toBe(true);
    expect(after.bankSafeguardedPercent).toBeGreaterThanOrEqual(60);
    expect(after.maxSingleBankPercent).toBeLessThanOrEqual(25);
    expect(after.totalReservesCents).toBe(DEFAULT_ON_CHAIN_RESERVES_CENTS);
  });

  it("materially reduces Herfindahl-Hirschman Index (HHI) after rebalancing SVB concentration", () => {
    const breached = auditMicaReservePortfolio({
      emtTier: "SignificantEmt",
      scenarioPreset: "SvbConcentrationBreach",
      autoRebalance: false,
    });
    const rebalanced = auditMicaReservePortfolio({
      emtTier: "SignificantEmt",
      scenarioPreset: "SvbConcentrationBreach",
      autoRebalance: true,
    });

    expect(breached.concentrationHhi).toBeGreaterThan(2_800);
    expect(rebalanced.concentrationHhi).toBeLessThan(2_000);
    expect(rebalanced.concentrationHhi).toBeLessThan(breached.concentrationHhi);
  });

  it("exports RFC 4180 CSV schedule covering all 6 segregated custodians", () => {
    const report = auditMicaReservePortfolio({
      emtTier: "SignificantEmt",
      scenarioPreset: "CompliantRingFence",
    });
    const csv = exportMicaReserveCsv(report);
    const lines = csv.trim().split("\n");

    expect(lines).toHaveLength(7);
    expect(lines[0]).toContain("custodian_id,legal_name,category");
    expect(csv).toContain("UBS-CH-01");
    expect(csv).toContain("SDX-VAULT-06");
  });

  it("rejects negative custodian balances or non-positive total reserves", () => {
    expect(() =>
      auditMicaReservePortfolio({
        customAllocations: [
          {
            custodianId: "BAD-1",
            legalName: "Negative Bank",
            category: "Tier1GsibBank",
            jurisdiction: "CH",
            creditRating: "AA",
            balanceCents: -100,
            maturityDays: 0,
            isRingFenced: true,
          },
        ],
      })
    ).toThrow();
    expect(() =>
      auditMicaReservePortfolio({ totalReservesCentsOverride: 0 })
    ).toThrow();
  });

  it("verifies cross-engine deterministic SHA-256 MiCA attestation hashes and EN/VI v3.0 dictionary hygiene", () => {
    const compliant = auditMicaReservePortfolio({
      emtTier: "SignificantEmt",
      scenarioPreset: "CompliantRingFence",
    });
    const breached = auditMicaReservePortfolio({
      emtTier: "SignificantEmt",
      scenarioPreset: "SvbConcentrationBreach",
    });
    const rebalanced = auditMicaReservePortfolio({
      emtTier: "SignificantEmt",
      scenarioPreset: "SvbConcentrationBreach",
      autoRebalance: true,
    });

    expect(compliant.reserveAttestationSha256).toBe(
      "bdc505f79eb75b26ce7310786b0d47499334ea7dc25a38e196dc966069105fbb"
    );
    expect(breached.reserveAttestationSha256).toBe(
      "90fc7dfd47a8f0a5e27f51a411c9b63ca2eed715dd2cfb1cfcb0b3d099f182a5"
    );
    expect(rebalanced.reserveAttestationSha256).toBe(
      "01b748f8e9a0d042bb9fb242b3ba2eaeae4effe491e2fcd203e689ac80f65379"
    );
    expect(compliant.concentrationHhi).toBe(1806);
    expect(breached.concentrationHhi).toBe(2952);
    expect(rebalanced.concentrationHhi).toBe(1830);

    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    const viKeys = Object.keys(TRANSLATIONS.vi).sort();
    expect(viKeys).toEqual(enKeys);
    expect(TRANSLATIONS.en.brandEdition).toContain("v3.0");
    expect(TRANSLATIONS.vi.brandEdition).toContain("v3.0");
  });
});
