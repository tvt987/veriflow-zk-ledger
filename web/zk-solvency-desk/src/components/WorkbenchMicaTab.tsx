import React, { useMemo, useState } from "react";
import {
  MicaEmtTier,
  MicaScenarioPreset,
  auditMicaReservePortfolio,
  exportMicaReserveCsv,
} from "../engines/micaReserveEngine";
import { formatCompactUsd, formatUsdFromCents, shortHash } from "../engines/zkLedgerEngine";
import { Dictionary, Locale } from "../i18n/translations";

interface WorkbenchMicaTabProps {
  onChainReservesCents: number;
  rootLiabilitiesCents: number;
  t: Dictionary;
  locale: Locale;
}

export const WorkbenchMicaTab: React.FC<WorkbenchMicaTabProps> = ({
  onChainReservesCents,
  rootLiabilitiesCents,
  t,
  locale,
}) => {
  const [emtTier, setEmtTier] = useState<MicaEmtTier>("SignificantEmt");
  const [scenarioPreset, setScenarioPreset] = useState<MicaScenarioPreset>("CompliantRingFence");
  const [autoRebalance, setAutoRebalance] = useState<boolean>(false);
  const [exportState, setExportState] = useState<"NONE" | "JSON" | "CSV">("NONE");

  const report = useMemo(
    () =>
      auditMicaReservePortfolio({
        emtTier,
        scenarioPreset,
        autoRebalance,
        totalReservesCentsOverride: onChainReservesCents,
        totalLiabilitiesCentsOverride: rootLiabilitiesCents,
      }),
    [emtTier, scenarioPreset, autoRebalance, onChainReservesCents, rootLiabilitiesCents]
  );

  const triggerDownload = (content: string, filename: string, mime: string, kind: "JSON" | "CSV") => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportState(kind);
    setTimeout(() => setExportState("NONE"), 2200);
  };

  const handleExportJson = () => {
    triggerDownload(
      JSON.stringify(report, null, 2),
      `veriflow-mica-art36-${report.scenarioLabel.toLowerCase()}.json`,
      "application/json;charset=utf-8",
      "JSON"
    );
  };

  const handleExportCsv = () => {
    triggerDownload(
      exportMicaReserveCsv(report),
      `veriflow-mica-art36-${report.scenarioLabel.toLowerCase()}.csv`,
      "text/csv;charset=utf-8",
      "CSV"
    );
  };

  const handleSelectScenario = (preset: MicaScenarioPreset) => {
    setScenarioPreset(preset);
    setAutoRebalance(false);
  };

  const verdictNarrative = useMemo(() => {
    if (report.isMicaCompliant && report.autoRebalanceApplied) {
      return locale === "vi"
        ? `Tái cân bằng tự động thành công (${report.rebalanceActions.length} lệnh điều chuyển). Toàn bộ ${report.totalVaultCount} kho lưu ký tuân thủ EU MiCA: tiền gửi ngân hàng ${report.bankSafeguardedPercent.toFixed(2)}% (>= ${report.requiredBankFloorPercent.toFixed(0)}%), trần đơn ngân hàng ${report.maxSingleBankPercent.toFixed(2)}% (<= 25%), WAM Tín phiếu ${report.tBillWeightedAvgMaturityDays.toFixed(2)} ngày (<= 90 ngày).`
        : `Deterministic auto-rebalance converged (${report.rebalanceActions.length} transfer/roll actions, zero cent drift). All ${report.totalVaultCount} vaults comply with EU MiCA: bank deposits ${report.bankSafeguardedPercent.toFixed(2)}% (>= ${report.requiredBankFloorPercent.toFixed(0)}%), max single-bank exposure ${report.maxSingleBankPercent.toFixed(2)}% (<= 25%), T-Bill WAM ${report.tBillWeightedAvgMaturityDays.toFixed(2)}d (<= 90d).`;
    }
    if (report.isMicaCompliant) {
      return locale === "vi"
        ? `Danh mục dự trữ đa lưu ký đạt 5/5 tiêu chuẩn EU MiCA Điều 36/38/54. Tiền gửi ngân hàng G-SIB đạt ${report.bankSafeguardedPercent.toFixed(2)}% (yêu cầu >= ${report.requiredBankFloorPercent.toFixed(0)}%), mức tập trung lớn nhất ${report.maxSingleBankCustodianId} là ${report.maxSingleBankPercent.toFixed(2)}% (<= 25%), WAM Tín phiếu ${report.tBillWeightedAvgMaturityDays.toFixed(2)} ngày.`
        : `Multi-custodian reserve portfolio passes 5/5 statutory EU MiCA Art. 36/38/54 checks. G-SIB bank deposits stand at ${report.bankSafeguardedPercent.toFixed(2)}% (>= ${report.requiredBankFloorPercent.toFixed(0)}% floor), largest single bank ${report.maxSingleBankCustodianId} at ${report.maxSingleBankPercent.toFixed(2)}% (<= 25% cap), T-Bill WAM at ${report.tBillWeightedAvgMaturityDays.toFixed(2)}d.`;
    }
    return locale === "vi"
      ? `PHÁT HIỆN ${report.breachedRuleCodes.length} VI PHẠM EU MICA (${report.breachedRuleCodes.join(", ")}). Mức tập trung lớn nhất tại ${report.maxSingleBankCustodianId} đạt ${report.maxSingleBankPercent.toFixed(2)}% (trần 25%), tiền gửi ngân hàng ${report.bankSafeguardedPercent.toFixed(2)}%, WAM Tín phiếu ${report.tBillWeightedAvgMaturityDays.toFixed(2)} ngày. Nhấn "TỰ ĐỘNG TÁI CÂN BẰNG" để khôi phục tuân thủ tức thì.`
      : `DETECTED ${report.breachedRuleCodes.length} EU MiCA VIOLATION(S): ${report.breachedRuleCodes.join(", ")}. Largest bank ${report.maxSingleBankCustodianId} sits at ${report.maxSingleBankPercent.toFixed(2)}% (25% cap), bank safeguarding ${report.bankSafeguardedPercent.toFixed(2)}% (${report.requiredBankFloorPercent.toFixed(0)}% floor), T-Bill WAM ${report.tBillWeightedAvgMaturityDays.toFixed(2)}d. Trigger Auto-Rebalance to restore full statutory ring-fencing.`;
  }, [report, locale]);

  // SVG Concentration Chart Geometry
  const chartW = 560;
  const chartH = 264;
  const barX = 140;
  const barMaxW = 350;
  const scaleMaxPct = 55; // Fits 48% SVB breach cleanly with margin
  const capX = barX + (25 / scaleMaxPct) * barMaxW;

  const categoryLabel = (cat: string) => {
    if (cat === "Tier1GsibBank") return "G-SIB BANK";
    if (cat === "SovereignTBill") return "SOV T-BILL";
    return "MPC VAULT";
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Top Control & Policy Matrix Card */}
      <div className="ledger-card">
        <div className="card-header">
          <div className="card-title-wrap">
            <span className="card-kicker">{t.micaKicker}</span>
            <h2 className="card-title">{t.micaTitle}</h2>
          </div>
          <div className="btn-row">
            <button type="button" className="btn btn-sm btn-forest" onClick={handleExportJson}>
              {exportState === "JSON" ? t.micaExportedTag : t.micaExportJson}
            </button>
            <button type="button" className="btn btn-sm" onClick={handleExportCsv}>
              {exportState === "CSV" ? t.micaExportedTag : t.micaExportCsv}
            </button>
          </div>
        </div>

        <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="split-grid-equal">
            <div className="field-group">
              <span className="field-label">{t.micaTierLabel}</span>
              <div className="btn-row">
                <button
                  type="button"
                  className={`btn btn-sm ${emtTier === "StandardEmt" ? "btn-forest" : ""}`}
                  onClick={() => setEmtTier("StandardEmt")}
                >
                  {t.micaTierStandard}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${emtTier === "SignificantEmt" ? "btn-forest" : ""}`}
                  onClick={() => setEmtTier("SignificantEmt")}
                >
                  {t.micaTierSignificant}
                </button>
              </div>
            </div>

            <div className="field-group">
              <span className="field-label">{t.micaScenarioLabel}</span>
              <div className="btn-row">
                <button
                  type="button"
                  className={`btn btn-sm ${
                    scenarioPreset === "CompliantRingFence" && !autoRebalance ? "btn-forest" : ""
                  }`}
                  onClick={() => handleSelectScenario("CompliantRingFence")}
                >
                  {t.micaBtnCompliant}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm btn-crimson ${
                    scenarioPreset === "SvbConcentrationBreach" && !autoRebalance ? "active" : ""
                  }`}
                  onClick={() => handleSelectScenario("SvbConcentrationBreach")}
                >
                  {t.micaBtnSvbBreach}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm btn-brass ${
                    scenarioPreset === "UnderBankedDrift" && !autoRebalance ? "active" : ""
                  }`}
                  onClick={() => handleSelectScenario("UnderBankedDrift")}
                >
                  {t.micaBtnUnderBanked}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${autoRebalance ? "btn-forest" : "btn-brass"}`}
                  onClick={() => setAutoRebalance(true)}
                >
                  {t.micaBtnAutoRebalance}
                </button>
              </div>
            </div>
          </div>

          <div className={`alert-box ${report.isMicaCompliant ? "" : "breach"}`}>
            <span className="alert-box-title hash-wrap">
              {report.isMicaCompliant ? "[OK] " : "[BREACH] "}
              {report.complianceVerdict} // ATTESTATION {shortHash(report.reserveAttestationSha256, 12, 8)}
            </span>
            <span>{verdictNarrative}</span>
          </div>

          {/* 4-Card MiCA KPI Telemetry Strip */}
          <div className="kpi-strip kpi-strip-4">
            <div
              className={`kpi-card ${
                report.bankSafeguardedPercent >= report.requiredBankFloorPercent
                  ? "accent-forest"
                  : "accent-crimson"
              }`}
            >
              <span className="kpi-label">{t.micaKpiBankFloor}</span>
              <span
                className={`kpi-value ${
                  report.bankSafeguardedPercent >= report.requiredBankFloorPercent
                    ? "forest"
                    : "crimson"
                }`}
              >
                {report.bankSafeguardedPercent.toFixed(2)}%
              </span>
              <span className="kpi-meta">
                {formatCompactUsd(report.bankSafeguardedCents)} (floor &gt;= {report.requiredBankFloorPercent.toFixed(0)}%)
              </span>
            </div>

            <div
              className={`kpi-card ${
                report.maxSingleBankPercent <= report.singleBankCapPercent
                  ? "accent-forest"
                  : "accent-crimson"
              }`}
            >
              <span className="kpi-label">{t.micaKpiMaxBank}</span>
              <span
                className={`kpi-value ${
                  report.maxSingleBankPercent <= report.singleBankCapPercent ? "forest" : "crimson"
                }`}
              >
                {report.maxSingleBankPercent.toFixed(2)}%
              </span>
              <span className="kpi-meta">
                {report.maxSingleBankCustodianId} (hard cap &lt;= 25.00%)
              </span>
            </div>

            <div
              className={`kpi-card ${
                report.tBillWeightedAvgMaturityDays <= report.maxAllowedWamDays
                  ? "accent-brass"
                  : "accent-crimson"
              }`}
            >
              <span className="kpi-label">{t.micaKpiTBillWam}</span>
              <span
                className={`kpi-value ${
                  report.tBillWeightedAvgMaturityDays <= report.maxAllowedWamDays
                    ? "brass"
                    : "crimson"
                }`}
              >
                {report.tBillWeightedAvgMaturityDays.toFixed(2)} d
              </span>
              <span className="kpi-meta">MiCA Art. 38 ceiling &lt;= {report.maxAllowedWamDays} days</span>
            </div>

            <div
              className={`kpi-card ${
                report.concentrationHhi <= 2_200 ? "accent-forest" : "accent-crimson"
              }`}
            >
              <span className="kpi-label">{t.micaKpiHhi}</span>
              <span
                className={`kpi-value ${
                  report.concentrationHhi <= 2_200 ? "forest" : "crimson"
                }`}
              >
                {report.concentrationHhi.toLocaleString("en-US")}
              </span>
              <span className="kpi-meta">
                Ring-fenced: {report.ringFencedVaultCount}/{report.totalVaultCount} vaults
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Middle Split: SVG Multi-Custodian Concentration Chart + 5-Rule MiCA Scorecard */}
      <div className="split-grid-equal">
        <div className="ledger-card">
          <div className="card-header">
            <div className="card-title-wrap">
              <span className="card-kicker">{t.micaChartKicker}</span>
              <h2 className="card-title">{t.micaChartTitle}</h2>
            </div>
            <span className={`tag ${report.isMicaCompliant ? "tag-forest" : "tag-crimson"}`}>
              {report.isMicaCompliant ? "5 / 5 PASS" : `${report.breachedRuleCodes.length} BREACH`}
            </span>
          </div>
          <div className="card-body">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              style={{ width: "100%", height: "auto", display: "block" }}
              role="img"
              aria-label="Multi-Custodian Reserve Concentration and MiCA 25 Percent Cap Chart"
            >
              {/* Legend */}
              <g transform="translate(8, 8)">
                <rect x={0} y={0} width={9} height={9} fill="var(--forest)" />
                <text x={13} y={8} fontSize={8.5} fontFamily="var(--font-mono)" fill="var(--ink-secondary)">
                  G-SIB BANK
                </text>
                <rect x={92} y={0} width={9} height={9} fill="var(--brass)" />
                <text x={105} y={8} fontSize={8.5} fontFamily="var(--font-mono)" fill="var(--ink-secondary)">
                  SOV T-BILL
                </text>
                <rect x={186} y={0} width={9} height={9} fill="#64748b" />
                <text x={199} y={8} fontSize={8.5} fontFamily="var(--font-mono)" fill="var(--ink-secondary)">
                  MPC VAULT
                </text>
                <rect x={274} y={0} width={9} height={9} fill="var(--crimson)" />
                <text x={287} y={8} fontSize={8.5} fontFamily="var(--font-mono)" fill="var(--crimson)">
                  MICA BREACH
                </text>
              </g>

              {/* Vertical grid ticks */}
              {[0, 15, 25, 40, 55].map((pct) => {
                const gx = barX + (pct / scaleMaxPct) * barMaxW;
                const isCap = pct === 25;
                return (
                  <g key={pct}>
                    <line
                      x1={gx}
                      y1={28}
                      x2={gx}
                      y2={228}
                      stroke={isCap ? "var(--crimson)" : "var(--border-hairline)"}
                      strokeWidth={isCap ? 1.6 : 1}
                      strokeDasharray={isCap ? "4 2" : "2 3"}
                    />
                    <text
                      x={gx}
                      y={242}
                      textAnchor="middle"
                      fontSize={8.5}
                      fontWeight={isCap ? 700 : 500}
                      fontFamily="var(--font-mono)"
                      fill={isCap ? "var(--crimson)" : "var(--ink-muted)"}
                    >
                      {pct}%
                    </text>
                  </g>
                );
              })}

              {/* 25% Single-Bank Cap Callout */}
              <text
                x={capX}
                y={257}
                textAnchor="middle"
                fontSize={8.5}
                fontWeight={700}
                fontFamily="var(--font-mono)"
                fill="var(--crimson)"
              >
                {t.micaChartCapLabel}
              </text>

              {/* Custodian Horizontal Concentration Bars */}
              {report.custodians.map((c, idx) => {
                const rowY = 34 + idx * 32;
                const barW = Math.min(barMaxW, Math.max(4, (c.sharePercent / scaleMaxPct) * barMaxW));
                const isViolating = c.exceedsSingleBankCap || c.exceedsWamGuideline || !c.isRingFenced;
                const fillColor = isViolating
                  ? "var(--crimson)"
                  : c.category === "Tier1GsibBank"
                  ? "var(--forest)"
                  : c.category === "SovereignTBill"
                  ? "var(--brass)"
                  : "#64748b";

                return (
                  <g key={c.custodianId}>
                    <text
                      x={8}
                      y={rowY + 11}
                      fontSize={9.5}
                      fontWeight={700}
                      fontFamily="var(--font-mono)"
                      fill={isViolating ? "var(--crimson)" : "var(--ink-primary)"}
                    >
                      {c.custodianId}
                    </text>
                    <text
                      x={8}
                      y={rowY + 22}
                      fontSize={8}
                      fontFamily="var(--font-mono)"
                      fill="var(--ink-muted)"
                    >
                      {categoryLabel(c.category)}{c.maturityDays > 0 ? ` (${c.maturityDays}d)` : ""}
                    </text>
                    <rect x={barX} y={rowY + 2} width={barMaxW} height={19} fill="var(--bg-recessed)" stroke="var(--border-hairline)" />
                    <rect x={barX} y={rowY + 2} width={barW} height={19} fill={fillColor} />
                    <text
                      x={barX + barMaxW + 8}
                      y={rowY + 15}
                      fontSize={9.5}
                      fontWeight={700}
                      fontFamily="var(--font-mono)"
                      fill={isViolating ? "var(--crimson)" : "var(--ink-primary)"}
                    >
                      {c.sharePercent.toFixed(1)}%
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Right: 5 Statutory MiCA Compliance Rule Checks */}
        <div className="ledger-card">
          <div className="card-header">
            <div className="card-title-wrap">
              <span className="card-kicker">{t.micaRulesKicker}</span>
              <h2 className="card-title">{t.micaRulesTitle}</h2>
            </div>
            <span className="tag tag-brass">{report.emtTier === "SignificantEmt" ? "SIGNIFICANT EMT" : "STANDARD EMT"}</span>
          </div>
          <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {report.ruleChecks.map((rule) => (
              <div key={rule.ruleCode} className={`proof-step ${rule.passed ? "step-ok" : "step-fail"}`}>
                <div className="proof-step-head">
                  <span>{rule.ruleCode}</span>
                  <span className={`tag ${rule.passed ? "tag-forest" : "tag-crimson"}`}>
                    {rule.passed ? "PASS" : "BREACH"} // {rule.actualValue.toFixed(rule.unit === "vaults" ? 0 : 2)}
                    {rule.unit === "%" ? "%" : ` ${rule.unit}`}
                  </span>
                </div>
                <div className="mono" style={{ fontSize: 10, color: "var(--ink-muted)" }}>
                  {rule.articleReference}
                </div>
                <div style={{ fontSize: 11.5, color: "var(--ink-secondary)" }}>{rule.detail}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Split: Multi-Custodian Register + Rebalance Log & SHA-256 Attestation */}
      <div className="split-grid-main">
        <div className="ledger-card">
          <div className="card-header">
            <div className="card-title-wrap">
              <span className="card-kicker">{t.micaVaultsKicker}</span>
              <h2 className="card-title">{t.micaVaultsTitle}</h2>
            </div>
            <span className="tag">{formatUsdFromCents(report.totalReservesCents)}</span>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>CUSTODIAN</th>
                  <th>CATEGORY</th>
                  <th>JUR / RATING</th>
                  <th className="num-col">BALANCE</th>
                  <th className="num-col">SHARE</th>
                  <th className="num-col">WAM</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {report.custodians.map((c) => {
                  const isViolating = c.exceedsSingleBankCap || c.exceedsWamGuideline || !c.isRingFenced;
                  return (
                    <tr key={c.custodianId} className={isViolating ? "tampered-row" : ""}>
                      <td>
                        <div className="mono" style={{ fontWeight: 700, fontSize: 11 }}>{c.custodianId}</div>
                        <div style={{ fontSize: 11, color: "var(--ink-secondary)" }}>{c.legalName}</div>
                      </td>
                      <td className="mono" style={{ fontSize: 10 }}>{categoryLabel(c.category)}</td>
                      <td className="mono" style={{ fontSize: 11 }}>{c.jurisdiction} / {c.creditRating}</td>
                      <td className="num-col" style={{ fontWeight: 700 }}>{formatUsdFromCents(c.balanceCents)}</td>
                      <td
                        className="num-col"
                        style={{ fontWeight: 700, color: c.exceedsSingleBankCap ? "var(--crimson)" : "var(--ink-primary)" }}
                      >
                        {c.sharePercent.toFixed(2)}%
                      </td>
                      <td
                        className="num-col"
                        style={{ color: c.exceedsWamGuideline ? "var(--crimson)" : "var(--ink-secondary)" }}
                      >
                        {c.maturityDays > 0 ? `${c.maturityDays}d` : "O/N"}
                      </td>
                      <td>
                        <span className={`tag ${isViolating ? "tag-crimson" : "tag-forest"}`}>
                          {c.exceedsSingleBankCap
                            ? "CAP BREACH"
                            : c.exceedsWamGuideline
                            ? "WAM > 90D"
                            : !c.isRingFenced
                            ? "UNSEGREGATED"
                            : "RING-FENCED"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: SHA-256 Reserve Attestation & Rebalance Audit Log */}
        <div className="ledger-card">
          <div className="card-header">
            <div className="card-title-wrap">
              <span className="card-kicker">{t.micaRebalanceKicker}</span>
              <h2 className="card-title">{t.micaRebalanceTitle}</h2>
            </div>
            <span className={`tag ${report.autoRebalanceApplied ? "tag-forest" : "tag-brass"}`}>
              {report.autoRebalanceApplied ? `${report.rebalanceActions.length} ACTIONS` : "STANDBY"}
            </span>
          </div>
          <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div className={`proof-step ${report.isMicaCompliant ? "step-ok" : "step-fail"}`}>
              <div className="proof-step-head">
                <span>DETERMINISTIC MICA ART. 36 ATTESTATION SEAL</span>
                <span className="tag tag-brass">SHA-256</span>
              </div>
              <div className="mono hash-wrap" style={{ fontSize: 10, display: "flex", flexDirection: "column", gap: 3 }}>
                <div>SCHEMA  : {report.schemaVersion}</div>
                <div>LEI     : {report.custodianLei}</div>
                <div>SCENARIO: {report.scenarioLabel}</div>
                <div>SHA-256 : {report.reserveAttestationSha256}</div>
              </div>
            </div>

            {report.rebalanceActions.length > 0 ? (
              <div className="proof-step-list">
                {report.rebalanceActions.map((act) => (
                  <div key={act.custodianId} className="proof-step step-ok">
                    <div className="proof-step-head">
                      <span>{act.custodianId}</span>
                      <span className={`tag ${act.deltaCents >= 0 ? "tag-forest" : "tag-brass"}`}>
                        {act.deltaCents >= 0 ? "+" : ""}
                        {formatCompactUsd(act.deltaCents)}
                      </span>
                    </div>
                    <div className="mono" style={{ fontSize: 10, color: "var(--ink-secondary)" }}>
                      {act.actionReason}
                      {act.previousMaturityDays !== act.newMaturityDays
                        ? ` // WAM ${act.previousMaturityDays}d -> ${act.newMaturityDays}d`
                        : ""}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="proof-step">
                <div className="mono" style={{ fontSize: 11, color: "var(--ink-secondary)" }}>
                  {locale === "vi"
                    ? "Chưa kích hoạt lệnh tái cân bằng. Hãy thử kích hoạt kịch bản vi phạm tập trung kiểu SVB (48%) rồi nhấn TỰ ĐỘNG TÁI CÂN BẰNG để xem chuỗi điều chuyển tất định."
                    : "No rebalance transfers active. Trigger the SVB 48% Concentration Breach or 24% Under-Banked Drift preset, then click AUTO-REBALANCE to inspect the deterministic penny-conserving transfer schedule."}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default WorkbenchMicaTab;
