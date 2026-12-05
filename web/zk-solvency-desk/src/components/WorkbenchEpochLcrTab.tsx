import React, { useMemo, useState } from "react";
import {
  EpochSolvencyRecord,
  buildAndVerifyEpochChain,
  exportEpochTranscriptCsv,
} from "../engines/epochSolvencyEngine";
import { formatCompactUsd, formatUsdFromCents, shortHash } from "../engines/zkLedgerEngine";
import { Dictionary, Locale } from "../i18n/translations";

interface WorkbenchEpochLcrTabProps {
  redemptionShockPercent: number;
  onRedemptionShockChange: (pct: number) => void;
  marketHaircutPercent: number;
  onMarketHaircutChange: (pct: number) => void;
  tamperEpochNumber: number | null;
  onTamperEpochChange: (epochNum: number | null) => void;
  latestEpochReservesOverrideCents: number | null;
  t: Dictionary;
  locale: Locale;
}

const SHOCK_PRESETS = [25, 35, 50, 60] as const;
const HAIRCUT_PRESETS = [0, 5, 10, 15] as const;

export const WorkbenchEpochLcrTab: React.FC<WorkbenchEpochLcrTabProps> = ({
  redemptionShockPercent,
  onRedemptionShockChange,
  marketHaircutPercent,
  onMarketHaircutChange,
  tamperEpochNumber,
  onTamperEpochChange,
  latestEpochReservesOverrideCents,
  t,
  locale,
}) => {
  const [selectedEpochNum, setSelectedEpochNum] = useState<number>(112);
  const [exportStatus, setExportStatus] = useState<"NONE" | "JSON" | "CSV">("NONE");

  const report = useMemo(
    () =>
      buildAndVerifyEpochChain({
        redemptionShockPercent,
        marketHaircutPercent,
        tamperEpochNumber,
        latestEpochReservesOverrideCents,
      }),
    [redemptionShockPercent, marketHaircutPercent, tamperEpochNumber, latestEpochReservesOverrideCents]
  );

  const selectedEpoch: EpochSolvencyRecord = useMemo(() => {
    return (
      report.epochs.find((e) => e.epochNumber === selectedEpochNum) ??
      report.epochs[report.epochs.length - 1]
    );
  }, [report.epochs, selectedEpochNum]);

  const latestEpoch = report.epochs[report.epochs.length - 1];
  const isChainHealthy = report.isChainContinuous;
  const isLcrHealthy = latestEpoch.lcr.isLcrCompliant;
  const isLcrWatch = latestEpoch.lcr.lcrStatusCode === "LCR_WATCH_BUFFER";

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
    setExportStatus(kind);
    setTimeout(() => setExportStatus("NONE"), 2200);
  };

  const handleExportJson = () => {
    const json = JSON.stringify(report, null, 2);
    triggerDownload(
      json,
      `veriflow-epoch-solvency-lcr-shock${report.redemptionShockPercent}pct.json`,
      "application/json;charset=utf-8",
      "JSON"
    );
  };

  const handleExportCsv = () => {
    const csv = exportEpochTranscriptCsv(report);
    triggerDownload(
      csv,
      `veriflow-epoch-solvency-lcr-shock${report.redemptionShockPercent}pct.csv`,
      "text/csv;charset=utf-8",
      "CSV"
    );
  };

  const verdictDescription = useMemo(() => {
    if (!report.isChainContinuous) {
      return locale === "vi"
        ? `Phát hiện xóa hồi tố -$25.00M nghĩa vụ tại Kỳ #${report.firstBrokenEpochNumber}. Con trỏ SHA-256 gốc trước lập tức đổ vỡ dây chuyền trên ${report.brokenEpochCount} kỳ liên tiếp (#${report.firstBrokenEpochNumber} -> #112), vô hiệu hóa mọi nỗ lực sửa lịch sử.`
        : `Retroactive -$25.00M liability erasure detected at Epoch #${report.firstBrokenEpochNumber}. Previous-root SHA-256 pointers cascade failure across ${report.brokenEpochCount} consecutive epochs (#${report.firstBrokenEpochNumber} -> #112), preventing history rewriting.`;
    }
    if (!latestEpoch.isSolvent) {
      return locale === "vi"
        ? `Chuỗi 12 kỳ liên tục về mặt mật mã, nhưng dự trữ on-chain kỳ #112 (${formatCompactUsd(latestEpoch.onChainReservesCents)}) thấp hơn tổng nghĩa vụ gốc (${formatCompactUsd(latestEpoch.totalLiabilitiesCents)}).`
        : `12-epoch hash chain is intact, but Epoch #112 on-chain reserves (${formatCompactUsd(latestEpoch.onChainReservesCents)}) fall below committed root liabilities (${formatCompactUsd(latestEpoch.totalLiabilitiesCents)}).`;
    }
    if (!latestEpoch.lcr.isLcrCompliant) {
      return locale === "vi"
        ? `CẢNH BÁO THANH KHOẢN BASEL III: Định chế vẫn ĐỦ KHẢ NĂNG THANH TOÁN (${latestEpoch.reserveRatioPercent.toFixed(2)}%), nhưng cú sốc rút tiền ${report.redemptionShockPercent}% đẩy Basel III LCR xuống ${latestEpoch.lcr.lcrPercent.toFixed(2)}% (< 100%) do 48% dự trữ bị khóa kỳ hạn ngoài HQLA (thiếu hụt ${formatCompactUsd(latestEpoch.lcr.liquidityBufferCents)}).`
        : `BASEL III LIQUIDITY BREACH: Custodian remains cryptographically SOLVENT (${latestEpoch.reserveRatioPercent.toFixed(2)}%), yet a ${report.redemptionShockPercent}% bank-run shock drives Basel III LCR to ${latestEpoch.lcr.lcrPercent.toFixed(2)}% (< 100% mandate) because 48% of reserves are term-encumbered Non-HQLA (deficit ${formatCompactUsd(latestEpoch.lcr.liquidityBufferCents)}).`;
    }
    return locale === "vi"
      ? `Chuỗi 12 kỳ (#101 -> #112) liên kết SHA-256 toàn vẹn không đứt gãy. Dưới cú sốc rút tiền ${report.redemptionShockPercent}% (+${report.marketHaircutPercent}% chiết khấu thị trường), Kỳ #112 đạt Tỷ lệ Thanh toán ${latestEpoch.reserveRatioPercent.toFixed(2)}% và Basel III LCR ${latestEpoch.lcr.lcrPercent.toFixed(2)}% (>= 100%).`
      : `All 12 audit epochs (#101 -> #112) verify continuous SHA-256 previous-root linkage. Under ${report.redemptionShockPercent}% bank-run shock (+${report.marketHaircutPercent}% market haircut), Epoch #112 sustains ${latestEpoch.reserveRatioPercent.toFixed(2)}% Solvency and ${latestEpoch.lcr.lcrPercent.toFixed(2)}% Basel III LCR (>= 100% mandate).`;
  }, [report, latestEpoch, locale]);

  // SVG Timeline geometry
  const chartW = 560;
  const chartH = 240;
  const padL = 48;
  const padR = 20;
  const padT = 32;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const maxY = Math.max(250, Math.ceil(Math.max(...report.epochs.map((e) => e.lcr.lcrPercent), 130) / 50) * 50);

  const xForIdx = (idx: number) => padL + (idx / Math.max(1, report.epochs.length - 1)) * plotW;
  const yForPct = (pct: number) => padT + plotH - (Math.min(maxY, Math.max(0, pct)) / maxY) * plotH;

  const solvencyPolyline = report.epochs
    .map((ep, idx) => `${xForIdx(idx).toFixed(1)},${yForPct(ep.reserveRatioPercent).toFixed(1)}`)
    .join(" ");
  const lcrPolyline = report.epochs
    .map((ep, idx) => `${xForIdx(idx).toFixed(1)},${yForPct(ep.lcr.lcrPercent).toFixed(1)}`)
    .join(" ");

  const mandateY = yForPct(100);
  const yTicks = [0, 100, Math.round((100 + maxY) / 2 / 5) * 5, maxY];

  const hqlaBuckets = [
    {
      code: "LEVEL 1 HQLA",
      desc: locale === "vi" ? "wCBDC NHTW & Tín phiếu Kho bạc AAA (chiết khấu 0%)" : "Central Bank wCBDC & AAA Sovereign T-Bills (0% base)",
      gross: selectedEpoch.lcr.hqla.level1GrossCents,
      eligible: selectedEpoch.lcr.hqla.level1EligibleCents,
      color: "#0f4c3a",
    },
    {
      code: "LEVEL 2A HQLA",
      desc: locale === "vi" ? "Trái phiếu Chính phủ/Cơ quan AA (chiết khấu 15%+)" : "AA Sovereign & Agency Covered Bonds (15%+ stress)",
      gross: selectedEpoch.lcr.hqla.level2AGrossCents,
      eligible: selectedEpoch.lcr.hqla.level2AEligibleCents,
      color: "#167358",
    },
    {
      code: "LEVEL 2B HQLA",
      desc: locale === "vi" ? "Trái phiếu DN Hạng Đầu tư & Repo (chiết khấu 50%+)" : "IG Corporate & Tokenized Repo Notes (50%+ stress)",
      gross: selectedEpoch.lcr.hqla.level2BGrossCents,
      eligible: selectedEpoch.lcr.hqla.level2BEligibleCents,
      color: "#b45309",
    },
    {
      code: "NON-HQLA TERM",
      desc: locale === "vi" ? "Tài sản khóa kỳ hạn / cho vay 90 ngày (0% LCR)" : "Term-Locked Custody / 90d Repo (100% LCR haircut)",
      gross: selectedEpoch.lcr.hqla.nonHqlaTermCents,
      eligible: 0,
      color: "#8b857b",
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Top Stress & Tamper Control Workbench */}
      <div className="ledger-card">
        <div className="card-header">
          <div className="card-title-wrap">
            <span className="card-kicker">{t.epochKicker}</span>
            <h2 className="card-title">{t.epochTitle}</h2>
          </div>
          <div className="btn-row">
            <button type="button" className="btn btn-sm btn-forest" onClick={handleExportJson}>
              {exportStatus === "JSON" ? t.epochExportedTag : t.epochExportJson}
            </button>
            <button type="button" className="btn btn-sm" onClick={handleExportCsv}>
              {exportStatus === "CSV" ? t.epochExportedTag : t.epochExportCsv}
            </button>
          </div>
        </div>

        <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="control-grid">
            {/* Control 1: Redemption Shock */}
            <div className="field-group">
              <label className="field-label" htmlFor="lcr-shock-slider">
                {t.epochShockLabel(redemptionShockPercent)}
              </label>
              <input
                id="lcr-shock-slider"
                type="range"
                min={25}
                max={60}
                step={1}
                value={redemptionShockPercent}
                onChange={(e) => onRedemptionShockChange(Number(e.target.value))}
                style={{ accentColor: redemptionShockPercent >= 55 ? "var(--crimson)" : "var(--forest)", marginTop: 4 }}
              />
              <div className="btn-row" style={{ marginTop: 4 }}>
                {SHOCK_PRESETS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    className={`btn btn-sm ${
                      redemptionShockPercent === pct
                        ? pct >= 60
                          ? "btn-crimson active"
                          : pct >= 50
                          ? "btn-brass active"
                          : "btn-forest"
                        : ""
                    }`}
                    onClick={() => onRedemptionShockChange(pct)}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>

            {/* Control 2: Market Haircut */}
            <div className="field-group">
              <label className="field-label" htmlFor="lcr-haircut-slider">
                {t.epochHaircutLabel(marketHaircutPercent)}
              </label>
              <input
                id="lcr-haircut-slider"
                type="range"
                min={0}
                max={20}
                step={1}
                value={marketHaircutPercent}
                onChange={(e) => onMarketHaircutChange(Number(e.target.value))}
                style={{ accentColor: "var(--brass)", marginTop: 4 }}
              />
              <div className="btn-row" style={{ marginTop: 4 }}>
                {HAIRCUT_PRESETS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    className={`btn btn-sm ${marketHaircutPercent === pct ? "btn-brass active" : ""}`}
                    onClick={() => onMarketHaircutChange(pct)}
                  >
                    +{pct}%
                  </button>
                ))}
              </div>
            </div>

            {/* Control 3: Retroactive Erasure Attack */}
            <div className="field-group">
              <span className="field-label">{t.epochTamperLabel}</span>
              <div className="btn-row" style={{ marginTop: 4 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${tamperEpochNumber === null ? "btn-forest" : ""}`}
                  onClick={() => onTamperEpochChange(null)}
                >
                  {t.epochBtnHonestChain}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm btn-crimson ${tamperEpochNumber === 104 ? "active" : ""}`}
                  onClick={() => {
                    onTamperEpochChange(104);
                    setSelectedEpochNum(104);
                  }}
                >
                  {t.epochBtnTamper104}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm btn-crimson ${tamperEpochNumber === 106 ? "active" : ""}`}
                  onClick={() => {
                    onTamperEpochChange(106);
                    setSelectedEpochNum(106);
                  }}
                >
                  {t.epochBtnTamper106}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm btn-crimson ${tamperEpochNumber === 110 ? "active" : ""}`}
                  onClick={() => {
                    onTamperEpochChange(110);
                    setSelectedEpochNum(110);
                  }}
                >
                  {t.epochBtnTamper110}
                </button>
              </div>
            </div>
          </div>

          <div className={`alert-box ${!isChainHealthy || !isLcrHealthy ? "breach" : ""}`}>
            <span className="alert-box-title">
              {isChainHealthy && isLcrHealthy ? "[OK] " : "[ALERT] "}
              {report.chainVerdict} // SEAL {shortHash(report.transcriptSealSha256, 12, 8)}
            </span>
            <span>{verdictDescription}</span>
          </div>

          {/* 4-Card Epoch & Basel III LCR KPI Strip */}
          <div className="kpi-strip kpi-strip-4">
            <div className={`kpi-card ${isChainHealthy ? "accent-forest" : "accent-crimson"}`}>
              <span className="kpi-label">{t.epochKpiContinuity}</span>
              <span className={`kpi-value ${isChainHealthy ? "forest" : "crimson"}`}>
                {isChainHealthy
                  ? `${report.epochCount} / ${report.epochCount} LINKED`
                  : `BROKEN #${report.firstBrokenEpochNumber}`}
              </span>
              <span className="kpi-meta">
                {isChainHealthy
                  ? "0 tampered prev-root pointers"
                  : `${report.brokenEpochCount} epochs invalidated`}
              </span>
            </div>

            <div
              className={`kpi-card ${
                !isLcrHealthy ? "accent-crimson" : isLcrWatch ? "accent-brass" : "accent-forest"
              }`}
            >
              <span className="kpi-label">{t.epochKpiLatestLcr}</span>
              <span
                className={`kpi-value ${
                  !isLcrHealthy ? "crimson" : isLcrWatch ? "brass" : "forest"
                }`}
              >
                {latestEpoch.lcr.lcrPercent.toFixed(2)}%
              </span>
              <span className="kpi-meta">
                {latestEpoch.lcr.lcrStatusCode} ({report.compliantLcrEpochCount}/12 &gt;= 100%)
              </span>
            </div>

            <div className="kpi-card">
              <span className="kpi-label">{t.epochKpiEligibleHqla}</span>
              <span className="kpi-value">
                {formatCompactUsd(latestEpoch.lcr.totalEligibleHqlaCents)}
              </span>
              <span className="kpi-meta">
                L1: {formatCompactUsd(latestEpoch.lcr.hqla.level1EligibleCents)} // L2:{" "}
                {formatCompactUsd(
                  latestEpoch.lcr.hqla.totalEligibleHqlaCents -
                    latestEpoch.lcr.hqla.level1EligibleCents
                )}
              </span>
            </div>

            <div className={`kpi-card ${latestEpoch.lcr.liquidityBufferCents < 0 ? "accent-crimson" : "accent-brass"}`}>
              <span className="kpi-label">{t.epochKpiNetOutflows}</span>
              <span className="kpi-value">
                {formatCompactUsd(latestEpoch.lcr.net30DayCashOutflowCents)}
              </span>
              <span className="kpi-meta">
                LCR {latestEpoch.lcr.liquidityBufferCents >= 0 ? "surplus" : "deficit"}:{" "}
                {latestEpoch.lcr.liquidityBufferCents >= 0 ? "+" : ""}
                {formatCompactUsd(latestEpoch.lcr.liquidityBufferCents)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Middle Analytical Split: 12-Epoch SVG Chart + BCBS 238 HQLA Waterfall */}
      <div className="split-grid-equal">
        <div className="ledger-card">
          <div className="card-header">
            <div className="card-title-wrap">
              <span className="card-kicker">{t.epochChartKicker}</span>
              <h2 className="card-title">{t.epochChartTitle}</h2>
            </div>
            <span className={`tag ${isLcrHealthy ? "tag-forest" : "tag-crimson"}`}>
              SHOCK {report.redemptionShockPercent}%
            </span>
          </div>
          <div className="card-body">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              style={{ width: "100%", height: "auto", display: "block" }}
              role="img"
              aria-label="Multi-Epoch Solvency Ratio and Basel III LCR Timeline"
            >
              {/* Top Legend */}
              <g transform="translate(48, 8)">
                <rect x={0} y={0} width={10} height={10} fill="var(--forest)" />
                <text x={14} y={9} fontSize={9} fontFamily="var(--font-mono)" fill="var(--ink-secondary)">
                  SOLVENCY RATIO (%)
                </text>
                <rect x={150} y={0} width={10} height={10} fill={isLcrHealthy ? "var(--brass)" : "var(--crimson)"} />
                <text x={164} y={9} fontSize={9} fontFamily="var(--font-mono)" fill="var(--ink-secondary)">
                  BASEL III LCR (%)
                </text>
                <line x1={296} y1={5} x2={316} y2={5} stroke="var(--ink-primary)" strokeWidth={1.5} strokeDasharray="4 2" />
                <text x={322} y={9} fontSize={9} fontFamily="var(--font-mono)" fill="var(--ink-primary)">
                  100% MANDATE
                </text>
              </g>

              {/* Y-axis ticks & gridlines */}
              {yTicks.map((tick) => {
                const y = yForPct(tick);
                return (
                  <g key={tick}>
                    <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="var(--border-hairline)" strokeWidth={1} />
                    <text
                      x={padL - 8}
                      y={y + 3}
                      textAnchor="end"
                      fontSize={9}
                      fontFamily="var(--font-mono)"
                      fill="var(--ink-muted)"
                    >
                      {tick}%
                    </text>
                  </g>
                );
              })}

              {/* Shaded broken chain region if retroactive tamper active */}
              {report.firstBrokenEpochNumber !== null && (() => {
                const startIdx = report.epochs.findIndex(
                  (e) => e.epochNumber === report.firstBrokenEpochNumber
                );
                if (startIdx < 0) return null;
                const rx = xForIdx(startIdx) - 10;
                const rw = chartW - padR - rx + 6;
                return (
                  <rect
                    x={rx}
                    y={padT}
                    width={rw}
                    height={plotH}
                    fill="rgba(190, 18, 60, 0.08)"
                    stroke="rgba(190, 18, 60, 0.35)"
                    strokeDasharray="3 3"
                  />
                );
              })()}

              {/* 100% Solvency & Basel III LCR Regulatory Mandate Line */}
              <line
                x1={padL}
                y1={mandateY}
                x2={chartW - padR}
                y2={mandateY}
                stroke="var(--ink-primary)"
                strokeWidth={1.5}
                strokeDasharray="5 3"
              />

              {/* Solvency Ratio Polyline */}
              <polyline
                fill="none"
                stroke="var(--forest)"
                strokeWidth={2.2}
                points={solvencyPolyline}
              />

              {/* Basel III LCR Polyline */}
              <polyline
                fill="none"
                stroke={isLcrHealthy ? "var(--brass)" : "var(--crimson)"}
                strokeWidth={2.4}
                points={lcrPolyline}
              />

              {/* Clickable Epoch Points & X-axis labels */}
              {report.epochs.map((ep, idx) => {
                const cx = xForIdx(idx);
                const sy = yForPct(ep.reserveRatioPercent);
                const ly = yForPct(ep.lcr.lcrPercent);
                const isSelected = ep.epochNumber === selectedEpoch.epochNumber;
                const isBroken = !ep.isHashLinkValid || !ep.isMerkleValid;

                return (
                  <g
                    key={ep.epochNumber}
                    style={{ cursor: "pointer" }}
                    onClick={() => setSelectedEpochNum(ep.epochNumber)}
                  >
                    {isSelected && (
                      <line
                        x1={cx}
                        y1={padT}
                        x2={cx}
                        y2={padT + plotH}
                        stroke="#0f4c3a"
                        strokeWidth={1}
                        strokeDasharray="2 2"
                      />
                    )}
                    <circle
                      cx={cx}
                      cy={sy}
                      r={isSelected ? 4.5 : 3}
                      fill={isBroken ? "#be123c" : "#0f4c3a"}
                      stroke="#ffffff"
                      strokeWidth={1.2}
                    />
                    <circle
                      cx={cx}
                      cy={ly}
                      r={isSelected ? 4.8 : 3.2}
                      fill={!ep.lcr.isLcrCompliant ? "#be123c" : "#b45309"}
                      stroke="#ffffff"
                      strokeWidth={1.2}
                    />
                    <text
                      x={cx}
                      y={chartH - 12}
                      textAnchor="middle"
                      fontSize={8.5}
                      fontWeight={isSelected ? 700 : 500}
                      fontFamily="JetBrains Mono, monospace"
                      fill={isBroken ? "#be123c" : isSelected ? "#0f4c3a" : "#6f7772"}
                    >
                      #{ep.epochNumber}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Right: BCBS 238 HQLA Collateral Waterfall */}
        <div className="ledger-card">
          <div className="card-header">
            <div className="card-title-wrap">
              <span className="card-kicker">{t.epochHqlaKicker}</span>
              <h2 className="card-title">{t.epochHqlaTitle}</h2>
            </div>
            <span className="tag tag-brass">EPOCH #{selectedEpoch.epochNumber}</span>
          </div>
          <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {hqlaBuckets.map((b) => {
              const grossPct =
                selectedEpoch.onChainReservesCents > 0
                  ? (b.gross / selectedEpoch.onChainReservesCents) * 100
                  : 0;
              const eligPct =
                selectedEpoch.onChainReservesCents > 0
                  ? (b.eligible / selectedEpoch.onChainReservesCents) * 100
                  : 0;
              return (
                <div key={b.code} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "baseline",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <span className="mono" style={{ fontSize: 11, fontWeight: 700 }}>
                      {b.code} ({grossPct.toFixed(0)}%)
                    </span>
                    <span className="mono" style={{ fontSize: 11, color: "var(--ink-secondary)" }}>
                      GROSS {formatCompactUsd(b.gross)} &rarr;{" "}
                      <strong style={{ color: b.eligible > 0 ? "var(--forest)" : "var(--ink-muted)" }}>
                        HQLA {formatCompactUsd(b.eligible)}
                      </strong>
                    </span>
                  </div>
                  <div className="hqla-bar-track">
                    <div
                      className="hqla-bar-gross"
                      style={{ width: `${Math.min(100, grossPct)}%` }}
                    />
                    <div
                      className="hqla-bar-eligible"
                      style={{ width: `${Math.min(100, eligPct)}%`, background: b.color }}
                    />
                  </div>
                  <span className="mono" style={{ fontSize: 10, color: "var(--ink-muted)" }}>
                    {b.desc}
                  </span>
                </div>
              );
            })}

            <div className="proof-step step-ok" style={{ marginTop: 4 }}>
              <div className="proof-kv-grid">
                <div>GROSS 30D OUTFLOW: {formatCompactUsd(selectedEpoch.lcr.gross30DayOutflowCents)}</div>
                <div>INFLOW OFFSET (75% CAP): -{formatCompactUsd(selectedEpoch.lcr.contractualInflowCents)}</div>
                <div>
                  L2 CAP ADJUSTMENT:{" "}
                  {selectedEpoch.lcr.hqla.level2CapAdjustmentCents > 0
                    ? `-${formatCompactUsd(selectedEpoch.lcr.hqla.level2CapAdjustmentCents)}`
                    : "$0"}
                </div>
                <div>
                  ELIGIBLE HQLA / NET OUTFLOW:{" "}
                  <strong>{selectedEpoch.lcr.lcrPercent.toFixed(2)}%</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Split: 12-Epoch Hash Chain Table + Selected Epoch Cryptographic Inspector */}
      <div className="split-grid-main">
        <div className="ledger-card">
          <div className="card-header">
            <div className="card-title-wrap">
              <span className="card-kicker">{t.epochLedgerKicker}</span>
              <h2 className="card-title">{t.epochLedgerTitle}</h2>
            </div>
            <span className={`tag ${isChainHealthy ? "tag-forest" : "tag-crimson"}`}>
              {isChainHealthy ? "12 / 12 VERIFIED" : `${report.brokenEpochCount} BROKEN`}
            </span>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>EPOCH</th>
                  <th className="num-col">LIABILITIES</th>
                  <th className="num-col">RESERVES</th>
                  <th className="num-col">SOLVENCY</th>
                  <th className="num-col">BASEL LCR</th>
                  <th>CHAIN STATUS</th>
                  <th>CHAIN SHA-256</th>
                </tr>
              </thead>
              <tbody>
                {report.epochs.map((ep) => {
                  const isBroken = !ep.isHashLinkValid || !ep.isMerkleValid;
                  const isSelected = ep.epochNumber === selectedEpoch.epochNumber;
                  return (
                    <tr
                      key={ep.epochNumber}
                      className={`clickable ${
                        isBroken ? "tampered-row" : isSelected ? "selected-row" : ""
                      }`}
                      onClick={() => setSelectedEpochNum(ep.epochNumber)}
                    >
                      <td className="mono" style={{ fontWeight: 700, fontSize: 11 }}>
                        #{ep.epochNumber}
                      </td>
                      <td className="num-col">{formatCompactUsd(ep.totalLiabilitiesCents)}</td>
                      <td className="num-col">{formatCompactUsd(ep.onChainReservesCents)}</td>
                      <td className="num-col" style={{ fontWeight: 700, color: ep.isSolvent ? "var(--forest)" : "var(--crimson)" }}>
                        {ep.reserveRatioPercent.toFixed(2)}%
                      </td>
                      <td
                        className="num-col"
                        style={{
                          fontWeight: 700,
                          color: !ep.lcr.isLcrCompliant
                            ? "var(--crimson)"
                            : ep.lcr.lcrStatusCode === "LCR_WATCH_BUFFER"
                            ? "var(--brass)"
                            : "var(--forest)",
                        }}
                      >
                        {ep.lcr.lcrPercent.toFixed(2)}%
                      </td>
                      <td>
                        <span
                          className={`tag ${
                            ep.integrityStatus === "CHAIN_VERIFIED" ? "tag-forest" : "tag-crimson"
                          }`}
                        >
                          {ep.integrityStatus}
                        </span>
                      </td>
                      <td className="mono" style={{ fontSize: 11, color: "var(--ink-secondary)" }}>
                        {shortHash(ep.recomputedChainHash, 8, 6)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Selected Epoch Cryptographic Link Inspector */}
        <div className="ledger-card">
          <div className="card-header">
            <div className="card-title-wrap">
              <span className="card-kicker">{t.epochInspectorKicker}</span>
              <h2 className="card-title">{t.epochInspectorTitle(selectedEpoch.epochNumber)}</h2>
            </div>
            <span
              className={`tag ${
                selectedEpoch.integrityStatus === "CHAIN_VERIFIED" ? "tag-forest" : "tag-crimson"
              }`}
            >
              {selectedEpoch.integrityStatus}
            </span>
          </div>
          <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div
              className={`proof-step ${
                selectedEpoch.isMerkleValid && selectedEpoch.isHashLinkValid ? "step-ok" : "step-fail"
              }`}
            >
              <div className="proof-step-head">
                <span>EPOCH METADATA &amp; BALANCE SHEET</span>
                <span className="tag">{selectedEpoch.epochId}</span>
              </div>
              <div className="proof-kv-grid">
                <div>TIMESTAMP: {selectedEpoch.timestampUtc}</div>
                <div>RESERVE RATIO: {selectedEpoch.reserveRatioPercent.toFixed(2)}%</div>
                <div>LIABILITIES: {formatUsdFromCents(selectedEpoch.totalLiabilitiesCents)}</div>
                <div>RESERVES: {formatUsdFromCents(selectedEpoch.onChainReservesCents)}</div>
              </div>
            </div>

            <div className={`proof-step ${selectedEpoch.isHashLinkValid ? "step-ok" : "step-fail"}`}>
              <div className="proof-step-head">
                <span>PREVIOUS-ROOT POINTER VERIFICATION</span>
                <span className={`tag ${selectedEpoch.isHashLinkValid ? "tag-forest" : "tag-crimson"}`}>
                  {selectedEpoch.isHashLinkValid ? "LINK MATCH" : "POINTER DIVERGENCE"}
                </span>
              </div>
              <div className="mono hash-wrap" style={{ fontSize: 10, display: "flex", flexDirection: "column", gap: 4 }}>
                <div>PUBLISHED PREV : {selectedEpoch.previousChainHash}</div>
                <div>VERIFIER PREV  : {selectedEpoch.expectedPreviousChainHash}</div>
              </div>
            </div>

            <div className={`proof-step ${selectedEpoch.isMerkleValid ? "step-ok" : "step-fail"}`}>
              <div className="proof-step-head">
                <span>MERKLE-SUM ROOT &amp; EPOCH CHAIN DIGEST</span>
                <span className={`tag ${selectedEpoch.isMerkleValid ? "tag-forest" : "tag-crimson"}`}>
                  {selectedEpoch.isMerkleValid ? "ROOT INTACT" : "MERKLE ALTERED"}
                </span>
              </div>
              <div className="mono hash-wrap" style={{ fontSize: 10, display: "flex", flexDirection: "column", gap: 4 }}>
                <div>MERKLE ROOT    : {selectedEpoch.merkleRootHash}</div>
                <div>PUBLISHED HASH : {selectedEpoch.publishedChainHash}</div>
                <div>RECOMPUTED HASH: {selectedEpoch.recomputedChainHash}</div>
              </div>
            </div>

            <div className="proof-step step-ok">
              <div className="proof-step-head">
                <span>GENESIS ANCHOR &amp; AUDITOR TRANSCRIPT SEAL</span>
                <span className="tag tag-brass">SHA-256</span>
              </div>
              <div className="mono hash-wrap" style={{ fontSize: 10, display: "flex", flexDirection: "column", gap: 4 }}>
                <div>GENESIS (#100) : {report.genesisAnchorHash}</div>
                <div>TRANSCRIPT SEAL: {report.transcriptSealSha256}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WorkbenchEpochLcrTab;
