import { describe, expect, it } from "vitest";
import {
  FIRST_EPOCH_NUMBER,
  LAST_EPOCH_NUMBER,
  TRANSCRIPT_SCHEMA_VERSION,
  buildAndVerifyEpochChain,
  computeBaselLcr,
  computeGenesisAnchorHash,
  exportEpochTranscriptCsv,
} from "./epochSolvencyEngine";
import { DEFAULT_ON_CHAIN_RESERVES_CENTS } from "./zkLedgerEngine";
import { TRANSLATIONS } from "../i18n/translations";

describe("Continuous Multi-Epoch Hash-Chained Solvency Engine (#101..#112)", () => {
  it("builds 12 continuous epochs with Epoch #112 matching exact live Sovereign Merkle Root", () => {
    const report = buildAndVerifyEpochChain({ redemptionShockPercent: 35 });

    expect(report.schemaVersion).toBe(TRANSCRIPT_SCHEMA_VERSION);
    expect(report.epochCount).toBe(12);
    expect(report.epochs).toHaveLength(12);
    expect(report.epochs[0].epochNumber).toBe(FIRST_EPOCH_NUMBER);
    expect(report.epochs[11].epochNumber).toBe(LAST_EPOCH_NUMBER);
    expect(report.isChainContinuous).toBe(true);
    expect(report.firstBrokenEpochNumber).toBeNull();
    expect(report.brokenEpochCount).toBe(0);
    expect(report.chainVerdict).toBe("CONTINUOUS_SOLVENT_AND_LIQUID");

    const latest = report.epochs[11];
    expect(latest.merkleRootHash).toBe(
      "61e7c82b8a5bd5bd5bb3ba0831c16a4166c85dd7685eaafe9c04f27e7612e923"
    );
    expect(latest.totalLiabilitiesCents).toBe(48_250_000_000);
    expect(latest.onChainReservesCents).toBe(DEFAULT_ON_CHAIN_RESERVES_CENTS);
    expect(latest.reserveRatioPercent).toBe(108.77);
    expect(latest.isSolvent).toBe(true);
  });

  it("links every epoch strictly to its predecessor SHA-256 chain hash from Genesis #100", () => {
    const report = buildAndVerifyEpochChain({ redemptionShockPercent: 35 });
    const genesis = computeGenesisAnchorHash();

    expect(report.genesisAnchorHash).toBe(genesis);
    expect(report.genesisAnchorHash).toHaveLength(64);
    expect(report.epochs[0].previousChainHash).toBe(genesis);

    for (let i = 1; i < report.epochs.length; i++) {
      expect(report.epochs[i].previousChainHash).toBe(report.epochs[i - 1].publishedChainHash);
      expect(report.epochs[i].recomputedChainHash).toBe(report.epochs[i].publishedChainHash);
      expect(report.epochs[i].isHashLinkValid).toBe(true);
      expect(report.epochs[i].isMerkleValid).toBe(true);
      expect(report.epochs[i].integrityStatus).toBe("CHAIN_VERIFIED");
    }
  });

  it("detects retroactive -$25M erasure at Epoch #106 and cascades break across #106..#112", () => {
    const report = buildAndVerifyEpochChain({
      redemptionShockPercent: 35,
      tamperEpochNumber: 106,
      retroactiveErasureCents: 2_500_000_000,
    });

    expect(report.isChainContinuous).toBe(false);
    expect(report.firstBrokenEpochNumber).toBe(106);
    expect(report.brokenEpochCount).toBe(7);
    expect(report.chainVerdict).toBe("CHAIN_CONTINUITY_BROKEN");

    for (let i = 0; i < 5; i++) {
      expect(report.epochs[i].integrityStatus).toBe("CHAIN_VERIFIED");
    }
    expect(report.epochs[5].integrityStatus).toBe("RETROACTIVE_MERKLE_TAMPER");
    expect(report.epochs[5].isMerkleValid).toBe(false);
    expect(report.epochs[5].isHashLinkValid).toBe(false);

    for (let i = 6; i < report.epochs.length; i++) {
      expect(report.epochs[i].integrityStatus).toBe("BROKEN_PREV_HASH_LINK");
      expect(report.epochs[i].isMerkleValid).toBe(true);
      expect(report.epochs[i].isHashLinkValid).toBe(false);
    }
  });

  it("invalidates all 12 epochs when historical Epoch #101 is tampered", () => {
    const report = buildAndVerifyEpochChain({
      redemptionShockPercent: 35,
      tamperEpochNumber: 101,
    });

    expect(report.isChainContinuous).toBe(false);
    expect(report.firstBrokenEpochNumber).toBe(101);
    expect(report.brokenEpochCount).toBe(12);
    expect(report.epochs[0].integrityStatus).toBe("RETROACTIVE_MERKLE_TAMPER");
    expect(report.epochs[11].integrityStatus).toBe("BROKEN_PREV_HASH_LINK");
  });

  it("invalidates only final Epoch #112 when tampered directly", () => {
    const report = buildAndVerifyEpochChain({
      redemptionShockPercent: 35,
      tamperEpochNumber: 112,
    });

    expect(report.firstBrokenEpochNumber).toBe(112);
    expect(report.brokenEpochCount).toBe(1);
    expect(report.epochs[10].integrityStatus).toBe("CHAIN_VERIFIED");
    expect(report.epochs[11].integrityStatus).toBe("RETROACTIVE_MERKLE_TAMPER");
  });

  it("supports overriding latest Epoch #112 on-chain reserves and flags insolvency when depleted", () => {
    const report = buildAndVerifyEpochChain({
      redemptionShockPercent: 35,
      latestEpochReservesOverrideCents: 44_000_000_000,
    });

    const latest = report.epochs[11];
    expect(latest.onChainReservesCents).toBe(44_000_000_000);
    expect(latest.isSolvent).toBe(false);
    expect(report.chainVerdict).toBe("LATEST_EPOCH_INSOLVENT");
  });

  it("rejects out-of-range redemption shock, market haircut, or tamper epoch parameters", () => {
    expect(() => buildAndVerifyEpochChain({ redemptionShockPercent: 0 })).toThrow();
    expect(() => buildAndVerifyEpochChain({ redemptionShockPercent: 101 })).toThrow();
    expect(() => buildAndVerifyEpochChain({ marketHaircutPercent: 55 })).toThrow();
    expect(() => buildAndVerifyEpochChain({ tamperEpochNumber: 99 })).toThrow();
    expect(() => buildAndVerifyEpochChain({ tamperEpochNumber: 113 })).toThrow();
  });
});

describe("Basel III Liquidity Coverage Ratio (LCR) Bank-Run Simulator", () => {
  it("computes strongly compliant LCR (>200%) at 25% baseline shock with exact reserve conservation", () => {
    const lcr = computeBaselLcr(48_250_000_000, 52_480_000_000, 25, 0);

    expect(lcr.isLcrCompliant).toBe(true);
    expect(lcr.lcrStatusCode).toBe("LCR_COMPLIANT");
    expect(lcr.lcrPercent).toBeGreaterThan(200);
    expect(lcr.liquidityBufferCents).toBeGreaterThan(0);

    const grossTotal =
      lcr.hqla.level1GrossCents +
      lcr.hqla.level2AGrossCents +
      lcr.hqla.level2BGrossCents +
      lcr.hqla.nonHqlaTermCents;
    expect(grossTotal).toBe(52_480_000_000);
  });

  it("transitions into LCR_WATCH_BUFFER (100%..115%) at 50% wholesale runoff", () => {
    const lcr = computeBaselLcr(48_250_000_000, 52_480_000_000, 50, 0);

    expect(lcr.isLcrCompliant).toBe(true);
    expect(lcr.lcrStatusCode).toBe("LCR_WATCH_BUFFER");
    expect(lcr.lcrPercent).toBeGreaterThanOrEqual(100);
    expect(lcr.lcrPercent).toBeLessThan(115);
  });

  it("breaches Basel III 100% LCR (<100%) under 60% bank run while custodian remains 108.77% solvent", () => {
    const report = buildAndVerifyEpochChain({ redemptionShockPercent: 60, marketHaircutPercent: 0 });
    const latest = report.epochs[11];

    expect(latest.isSolvent).toBe(true);
    expect(latest.reserveRatioPercent).toBe(108.77);
    expect(latest.lcr.isLcrCompliant).toBe(false);
    expect(latest.lcr.lcrStatusCode).toBe("LCR_BREACH_ILLIQUID");
    expect(latest.lcr.lcrPercent).toBeLessThan(100);
    expect(latest.lcr.liquidityBufferCents).toBeLessThan(0);
    expect(report.chainVerdict).toBe("SOLVENT_BUT_LCR_ILLIQUID");
  });

  it("reduces eligible HQLA and LCR monotonically under sovereign market haircut stress", () => {
    const calm = computeBaselLcr(48_250_000_000, 52_480_000_000, 45, 0);
    const stressed = computeBaselLcr(48_250_000_000, 52_480_000_000, 45, 15);

    expect(stressed.totalEligibleHqlaCents).toBeLessThan(calm.totalEligibleHqlaCents);
    expect(stressed.lcrPercent).toBeLessThan(calm.lcrPercent);
  });

  it("produces deterministic SHA-256 transcript seal and RFC 4180 CSV export for all 12 epochs", () => {
    const a = buildAndVerifyEpochChain({ redemptionShockPercent: 35, marketHaircutPercent: 5 });
    const b = buildAndVerifyEpochChain({ redemptionShockPercent: 35, marketHaircutPercent: 5 });
    const c = buildAndVerifyEpochChain({ redemptionShockPercent: 60, marketHaircutPercent: 5 });

    expect(a.transcriptSealSha256).toBe(b.transcriptSealSha256);
    expect(a.transcriptSealSha256).toHaveLength(64);
    expect(a.transcriptSealSha256).not.toBe(c.transcriptSealSha256);

    const csv = exportEpochTranscriptCsv(a);
    const lines = csv.trim().split("\n");
    expect(lines).toHaveLength(13);
    expect(lines[0]).toContain("epoch_number,epoch_id,timestamp_utc");
    expect(csv).toContain("EPOCH-101-2026-M01");
    expect(csv).toContain("EPOCH-2026-Q4-ZURICH-0419");
  });

  it("matches .NET 10 bit-for-bit SHA-256 Genesis Anchor and Epoch #112 Transcript vectors", () => {
    const report = buildAndVerifyEpochChain({ redemptionShockPercent: 35, marketHaircutPercent: 0 });
    expect(report.genesisAnchorHash).toBe(
      "6f344f2ba4578cfd7a4a3060cbdfc3ca454d9ee86fbfd4838c3a61070245487b"
    );
    expect(report.epochs[0].publishedChainHash).toBe(
      "cd3fb24fe2758271379bd5a16a85d54093b5a7dda7f262c114e11efee43cdd01"
    );
    expect(report.epochs[11].publishedChainHash).toBe(
      "548c01a221b6dc42e410a10395361867fa64e157d2baf890f9895af31ea8d334"
    );
    expect(report.transcriptSealSha256).toBe(
      "ecee3dae280c636600120e6ff04c430fce0f5ee82437d14df9453dc2909861ae"
    );
    expect(report.latestLcrPercent).toBe(159.99);
  });

  it("provides complete EN/VI bilingual dictionaries with zero emojis", () => {
    const enKeys = Object.keys(TRANSLATIONS.en).sort();
    const viKeys = Object.keys(TRANSLATIONS.vi).sort();
    expect(viKeys).toEqual(enKeys);

    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    for (const locale of ["en", "vi"] as const) {
      for (const value of Object.values(TRANSLATIONS[locale])) {
        if (typeof value === "string") {
          expect(value.length).toBeGreaterThan(0);
          expect(emojiRegex.test(value)).toBe(false);
        }
      }
    }
  });
});
