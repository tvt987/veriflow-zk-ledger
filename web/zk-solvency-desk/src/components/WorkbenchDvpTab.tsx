import React, { useMemo, useState } from "react";
import {
  DvpTradeRequest,
  MerkleSumTreeSnapshot,
  createDefaultDvpTrade,
  executeAtomicDvP,
  formatAmount,
  generateSolvencyAttestation,
  shortHash,
} from "../engines/zkLedgerEngine";
import { Dictionary } from "../i18n/translations";

export type DvpFaultMode = "NONE" | "CASH_SHORTFALL" | "BOND_SHORTFALL";

interface WorkbenchDvpTabProps {
  tree: MerkleSumTreeSnapshot;
  selectedUserId: string;
  faultMode: DvpFaultMode;
  onFaultModeChange: (mode: DvpFaultMode) => void;
  t: Dictionary;
}

interface BondPreset {
  isin: string;
  name: string;
  currency: string;
  unitPriceCents: number;
}

const BOND_PRESETS: readonly BondPreset[] = [
  {
    isin: "CH0557778310",
    name: "Swiss Confederation 2.25% 2036 Sovereign Bond",
    currency: "CHF",
    unitPriceCents: 101_400,
  },
  {
    isin: "US912828YV68",
    name: "US Treasury 4.125% 2036 Sovereign Note",
    currency: "USD",
    unitPriceCents: 99_650,
  },
  {
    isin: "DE0001102580",
    name: "Bundesrepublik Deutschland 2.60% 2036 Bund",
    currency: "EUR",
    unitPriceCents: 100_820,
  },
];

export const WorkbenchDvpTab: React.FC<WorkbenchDvpTabProps> = ({
  tree,
  selectedUserId,
  faultMode,
  onFaultModeChange: setFaultMode,
  t,
}) => {
  const defaultTrade = useMemo(() => createDefaultDvpTrade(), []);
  const [selectedPresetIdx, setSelectedPresetIdx] = useState(0);
  const [quantityUnits, setQuantityUnits] = useState(defaultTrade.quantityUnits);
  const [copiedXml, setCopiedXml] = useState(false);
  const [exportedCert, setExportedCert] = useState(false);

  const preset = BOND_PRESETS[selectedPresetIdx];

  const tradeRequest: DvpTradeRequest = useMemo(
    () => ({
      ...defaultTrade,
      tradeId: `DVP-${preset.currency}-2026-009412`,
      isin: preset.isin,
      securityName: preset.name,
      currency: preset.currency,
      unitPriceCents: preset.unitPriceCents,
      quantityUnits: Math.max(100, quantityUnits),
      simulateCashShortfall: faultMode === "CASH_SHORTFALL",
      simulateBondShortfall: faultMode === "BOND_SHORTFALL",
    }),
    [defaultTrade, preset, quantityUnits, faultMode]
  );

  const dvpResult = useMemo(() => executeAtomicDvP(tradeRequest), [tradeRequest]);

  const attestation = useMemo(
    () => generateSolvencyAttestation(tree, selectedUserId),
    [tree, selectedUserId]
  );

  const attestationJson = useMemo(() => JSON.stringify(attestation, null, 2), [attestation]);

  const handleCopyXml = async () => {
    try {
      await navigator.clipboard.writeText(dvpResult.iso20022Pacs008Xml);
      setCopiedXml(true);
      setTimeout(() => setCopiedXml(false), 1800);
    } catch {
      setCopiedXml(false);
    }
  };

  const handleExportCertificate = () => {
    const blob = new Blob([attestationJson], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `veriflow-solvency-attestation-${attestation.epochId.toLowerCase()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportedCert(true);
    setTimeout(() => setExportedCert(false), 2200);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Atomic ISO 20022 DvP Clearing Desk */}
      <div className="ledger-card">
        <div className="card-header">
          <div className="card-title-wrap">
            <span className="card-kicker">{t.dvpKicker}</span>
            <h2 className="card-title">{t.dvpTitle}</h2>
          </div>
          <span className={`tag ${dvpResult.isAtomicSuccess ? "tag-forest" : "tag-crimson"}`}>
            {dvpResult.status}
          </span>
        </div>

        <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="control-grid">
            <div className="field-group">
              <label className="field-label" htmlFor="bond-preset-select">
                {t.dvpSecurityLabel}
              </label>
              <select
                id="bond-preset-select"
                className="field-select"
                value={selectedPresetIdx}
                onChange={(e) => setSelectedPresetIdx(Number(e.target.value))}
              >
                {BOND_PRESETS.map((b, idx) => (
                  <option key={b.isin} value={idx}>
                    {b.isin} // {b.name} ({b.currency})
                  </option>
                ))}
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="dvp-qty-input">
                {t.dvpQtyLabel} // {formatAmount(dvpResult.settlementNotionalCents, dvpResult.currency)}
              </label>
              <input
                id="dvp-qty-input"
                type="number"
                className="field-input"
                min={1000}
                max={45000}
                step={1000}
                value={quantityUnits}
                onChange={(e) => setQuantityUnits(Math.max(1000, Number(e.target.value) || 1000))}
              />
            </div>

            <div className="field-group">
              <span className="field-label">{t.dvpFaultLabel}</span>
              <div className="btn-row">
                <button
                  type="button"
                  className={`btn btn-sm ${faultMode === "NONE" ? "btn-forest" : ""}`}
                  onClick={() => setFaultMode("NONE")}
                >
                  {t.dvpBtnAtomic}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm btn-crimson ${faultMode === "CASH_SHORTFALL" ? "active" : ""}`}
                  onClick={() => setFaultMode("CASH_SHORTFALL")}
                >
                  {t.dvpBtnCashFail}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm btn-crimson ${faultMode === "BOND_SHORTFALL" ? "active" : ""}`}
                  onClick={() => setFaultMode("BOND_SHORTFALL")}
                >
                  {t.dvpBtnBondFail}
                </button>
              </div>
            </div>
          </div>

          <div className={`alert-box ${dvpResult.isAtomicSuccess ? "" : "breach"}`}>
            <span className="alert-box-title hash-wrap">
              {dvpResult.isAtomicSuccess
                ? `[OK] ATOMIC DVP COMMITTED // UETR ${dvpResult.uetr} // COMMITMENT ${shortHash(dvpResult.settlementCommitmentHash, 12, 8)}`
                : `[ATOMIC ROLLBACK] ${dvpResult.status} // ZERO PRINCIPAL RISK`}
            </span>
            <span>
              {dvpResult.isAtomicSuccess
                ? `Simultaneous final transfer of ${dvpResult.quantityUnits.toLocaleString("en-US")} units of ${dvpResult.isin} against ${formatAmount(dvpResult.settlementNotionalCents, dvpResult.currency)}. Conservation verified: Pre-Trade Cash == Post-Trade Cash, Pre-Trade Bonds == Post-Trade Bonds.`
                : dvpResult.failureReason}
            </span>
          </div>

          {/* Before / After Ledger State Mutations */}
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>COUNTERPARTY</th>
                  <th>BIC / LEI</th>
                  <th className="num-col">wCBDC BEFORE</th>
                  <th className="num-col">wCBDC AFTER</th>
                  <th className="num-col">BONDS BEFORE</th>
                  <th className="num-col">BONDS AFTER</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <div style={{ fontWeight: 700 }}>{tradeRequest.buyer.legalName}</div>
                    <div className="mono" style={{ fontSize: 10, color: "var(--ink-muted)" }}>
                      BUYER // {dvpResult.buyerMutation.accountId}
                    </div>
                  </td>
                  <td className="mono" style={{ fontSize: 11 }}>
                    {tradeRequest.buyer.bic} / {tradeRequest.buyer.lei}
                  </td>
                  <td className="num-col">
                    {formatAmount(dvpResult.buyerMutation.cashBeforeCents, dvpResult.currency)}
                  </td>
                  <td className="num-col" style={{ fontWeight: 700, color: "var(--forest)" }}>
                    {formatAmount(dvpResult.buyerMutation.cashAfterCents, dvpResult.currency)}
                  </td>
                  <td className="num-col">
                    {dvpResult.buyerMutation.bondsBefore.toLocaleString("en-US")}
                  </td>
                  <td className="num-col" style={{ fontWeight: 700, color: "var(--forest)" }}>
                    {dvpResult.buyerMutation.bondsAfter.toLocaleString("en-US")}
                  </td>
                </tr>
                <tr>
                  <td>
                    <div style={{ fontWeight: 700 }}>{tradeRequest.seller.legalName}</div>
                    <div className="mono" style={{ fontSize: 10, color: "var(--ink-muted)" }}>
                      SELLER // {dvpResult.sellerMutation.accountId}
                    </div>
                  </td>
                  <td className="mono" style={{ fontSize: 11 }}>
                    {tradeRequest.seller.bic} / {tradeRequest.seller.lei}
                  </td>
                  <td className="num-col">
                    {formatAmount(dvpResult.sellerMutation.cashBeforeCents, dvpResult.currency)}
                  </td>
                  <td className="num-col" style={{ fontWeight: 700, color: "var(--brass)" }}>
                    {formatAmount(dvpResult.sellerMutation.cashAfterCents, dvpResult.currency)}
                  </td>
                  <td className="num-col">
                    {dvpResult.sellerMutation.bondsBefore.toLocaleString("en-US")}
                  </td>
                  <td className="num-col" style={{ fontWeight: 700, color: "var(--brass)" }}>
                    {dvpResult.sellerMutation.bondsAfter.toLocaleString("en-US")}
                  </td>
                </tr>
                <tr style={{ background: "var(--bg-subpanel)", fontWeight: 700 }}>
                  <td colSpan={2} className="mono" style={{ fontSize: 11 }}>
                    SYSTEM CONSERVATION INVARIANT (PRE == POST)
                  </td>
                  <td className="num-col">
                    {formatAmount(dvpResult.preTradeTotalCashCents, dvpResult.currency)}
                  </td>
                  <td className="num-col">
                    {formatAmount(dvpResult.postTradeTotalCashCents, dvpResult.currency)}
                  </td>
                  <td className="num-col">
                    {dvpResult.preTradeTotalBonds.toLocaleString("en-US")}
                  </td>
                  <td className="num-col">
                    {dvpResult.postTradeTotalBonds.toLocaleString("en-US")}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Bottom Split: ISO 20022 pacs.008 XML & Signed JSON Proof-of-Solvency Certificate */}
      <div className="split-grid-equal">
        <div className="ledger-card">
          <div className="card-header">
            <div className="card-title-wrap">
              <span className="card-kicker">{t.dvpXmlKicker}</span>
              <h2 className="card-title">{t.dvpXmlTitle}</h2>
            </div>
            <button type="button" className="btn btn-sm" onClick={handleCopyXml}>
              {copiedXml ? t.dvpCopiedXml : t.dvpCopyXml}
            </button>
          </div>
          <div className="card-body">
            <pre className="code-block">{dvpResult.iso20022Pacs008Xml}</pre>
          </div>
        </div>

        <div className="ledger-card">
          <div className="card-header">
            <div className="card-title-wrap">
              <span className="card-kicker">{t.dvpCertKicker}</span>
              <h2 className="card-title">{t.dvpCertTitle}</h2>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-forest"
              onClick={handleExportCertificate}
            >
              {exportedCert ? t.dvpExportedCert : t.dvpExportCert}
            </button>
          </div>
          <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div className="mono hash-wrap" style={{ fontSize: 11, color: "var(--ink-secondary)" }}>
              SEAL SHA-256: <strong style={{ color: "var(--forest)" }}>{attestation.attestationSealSha256}</strong>
            </div>
            <pre className="code-block">{attestationJson}</pre>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WorkbenchDvpTab;
