import React from "react";
import {
  MerkleSumTreeSnapshot,
  R1csCircuitReport,
  VerificationReport,
  formatCompactUsd,
} from "../engines/zkLedgerEngine";
import { Dictionary } from "../i18n/translations";

interface ReserveProofChartProps {
  tree: MerkleSumTreeSnapshot;
  verification: VerificationReport;
  r1cs: R1csCircuitReport;
  t: Dictionary;
}

export const ReserveProofChart: React.FC<ReserveProofChartProps> = ({
  tree,
  verification,
  r1cs,
  t,
}) => {
  const maxCapital = Math.max(
    tree.onChainReservesCents,
    Math.abs(tree.rootSumCents),
    60_000_000_000
  );

  const reservesPctWidth = Math.min(100, Math.max(2, (tree.onChainReservesCents / maxCapital) * 100));
  const liabilitiesPctWidth = Math.min(
    100,
    Math.max(2, (Math.max(0, tree.rootSumCents) / maxCapital) * 100)
  );
  const ratioCapped = Math.min(130, Math.max(0, verification.reserveRatioPercent));
  const isHealthy = verification.isValid && verification.isSolvent;

  const maxProverMs = Math.max(...r1cs.benchmarks.map((b) => b.proverTimeMs), 1);
  const maxGas = Math.max(...r1cs.benchmarks.map((b) => b.evmVerifierGas), 1);
  const maxLogBytes = Math.log10(Math.max(...r1cs.benchmarks.map((b) => b.proofSizeBytes), 100));

  const mandateLineX = 148 + (100 / 130) * 380; // 440.3px

  return (
    <div className="split-grid-equal">
      {/* Left SVG Panel: Reserve Coverage Ratio & Solvency Buffer */}
      <div className="ledger-card">
        <div className="card-header">
          <div className="card-title-wrap">
            <span className="card-kicker">{t.chartLeftKicker}</span>
            <h2 className="card-title">{t.chartLeftTitle}</h2>
          </div>
          <span className={`tag ${isHealthy ? "tag-forest" : "tag-crimson"}`}>
            {verification.reserveRatioPercent.toFixed(2)}% {t.chartCoverageSuffix}
          </span>
        </div>
        <div className="card-body">
          <svg
            viewBox="0 0 560 220"
            style={{ width: "100%", height: "auto", display: "block" }}
            role="img"
            aria-label="Reserve Coverage Ratio and Liability Comparison Chart"
          >
            {/* Background gridlines */}
            {[0, 25, 50, 75, 100].map((tick) => {
              const x = 148 + (tick / 100) * 380;
              return (
                <g key={tick}>
                  <line
                    x1={x}
                    y1={16}
                    x2={x}
                    y2={132}
                    stroke="#e6e2da"
                    strokeWidth={1}
                    strokeDasharray="2 3"
                  />
                  <text
                    x={x}
                    y={146}
                    textAnchor="middle"
                    fontSize={9}
                    fontFamily="JetBrains Mono, monospace"
                    fill="#6f7772"
                  >
                    {formatCompactUsd((maxCapital * tick) / 100)}
                  </text>
                </g>
              );
            })}

            {/* Row 1: Verified On-Chain Reserves */}
            <text
              x={8}
              y={42}
              fontSize={9.5}
              fontWeight={700}
              fontFamily="JetBrains Mono, monospace"
              fill="#141917"
            >
              {t.chartOnChainReserves}
            </text>
            <text
              x={8}
              y={56}
              fontSize={9}
              fontFamily="JetBrains Mono, monospace"
              fill="#6f7772"
            >
              {formatCompactUsd(tree.onChainReservesCents)}
            </text>
            <rect x={148} y={28} width={380} height={28} fill="#f4f0e8" stroke="#d6d3cd" />
            <rect
              x={148}
              y={28}
              width={(reservesPctWidth / 100) * 380}
              height={28}
              fill={isHealthy ? "#0f4c3a" : "#b45309"}
            />
            <text
              x={148 + Math.max(54, Math.min((reservesPctWidth / 100) * 380 - 6, 372))}
              y={46}
              textAnchor="end"
              fontSize={10}
              fontWeight={700}
              fontFamily="JetBrains Mono, monospace"
              fill="#ffffff"
            >
              ASSETS
            </text>

            {/* Row 2: Committed Depositor Liabilities */}
            <text
              x={8}
              y={94}
              fontSize={9.5}
              fontWeight={700}
              fontFamily="JetBrains Mono, monospace"
              fill="#141917"
            >
              {t.chartRootLiabilities}
            </text>
            <text
              x={8}
              y={108}
              fontSize={9}
              fontFamily="JetBrains Mono, monospace"
              fill="#6f7772"
            >
              {formatCompactUsd(tree.rootSumCents)}
            </text>
            <rect x={148} y={80} width={380} height={28} fill="#f4f0e8" stroke="#d6d3cd" />
            <rect
              x={148}
              y={80}
              width={(liabilitiesPctWidth / 100) * 380}
              height={28}
              fill={
                verification.hasNegativeBalanceViolation || verification.hasHashMismatch
                  ? "#be123c"
                  : "#525b56"
              }
            />
            <text
              x={148 + Math.max(76, Math.min((liabilitiesPctWidth / 100) * 380 - 6, 372))}
              y={98}
              textAnchor="end"
              fontSize={10}
              fontWeight={700}
              fontFamily="JetBrains Mono, monospace"
              fill="#ffffff"
            >
              MERKLE SUM
            </text>

            {/* Solvency Threshold Marker at Liabilities Edge */}
            <line
              x1={148 + (liabilitiesPctWidth / 100) * 380}
              y1={16}
              x2={148 + (liabilitiesPctWidth / 100) * 380}
              y2={132}
              stroke={isHealthy ? "#0f4c3a" : "#be123c"}
              strokeWidth={1.5}
              strokeDasharray="4 2"
            />

            {/* Coverage Ratio Gauge Strip */}
            <text
              x={8}
              y={178}
              fontSize={9.5}
              fontWeight={700}
              fontFamily="JetBrains Mono, monospace"
              fill="#141917"
            >
              {t.chartSolvencyRatio}
            </text>
            <rect x={148} y={164} width={380} height={18} fill="#f4f0e8" stroke="#d6d3cd" />
            <rect
              x={148}
              y={164}
              width={(ratioCapped / 130) * 380}
              height={18}
              fill={isHealthy ? "#167358" : "#be123c"}
            />
            {/* 100% Solvency Mandate Vertical Hairline */}
            <line
              x1={mandateLineX}
              y1={157}
              x2={mandateLineX}
              y2={190}
              stroke="#141917"
              strokeWidth={1.5}
            />
            {/* Non-overlapping Footer Labels: Buffer left-aligned at x=148, Mandate centered at x=440.3 */}
            <text
              x={148}
              y={206}
              textAnchor="start"
              fontSize={9}
              fontWeight={700}
              fontFamily="JetBrains Mono, monospace"
              fill={verification.excessReserveCents >= 0 && isHealthy ? "#0f4c3a" : "#be123c"}
            >
              {t.chartBufferPrefix} {verification.excessReserveCents >= 0 ? "+" : ""}
              {formatCompactUsd(verification.excessReserveCents)}
            </text>
            <text
              x={mandateLineX}
              y={206}
              textAnchor="middle"
              fontSize={9}
              fontWeight={700}
              fontFamily="JetBrains Mono, monospace"
              fill="#141917"
            >
              {t.chartMandateLabel}
            </text>
          </svg>
        </div>
      </div>

      {/* Right SVG Panel: R1CS Proof Cost Comparison (Groth16 vs PLONK vs STARK) */}
      <div className="ledger-card">
        <div className="card-header">
          <div className="card-title-wrap">
            <span className="card-kicker">
              {t.chartRightKicker(r1cs.userCount.toLocaleString("en-US"), r1cs.hashFamily)}
            </span>
            <h2 className="card-title">{t.chartRightTitle}</h2>
          </div>
          <span className="tag tag-brass">
            {t.chartDepthPrefix} {r1cs.treeDepth}
          </span>
        </div>
        <div className="card-body">
          <svg
            viewBox="0 0 560 220"
            style={{ width: "100%", height: "auto", display: "block" }}
            role="img"
            aria-label="R1CS Proof Cost Comparison Chart for Groth16, PLONK, and STARK"
          >
            {/* Legend */}
            <g transform="translate(110, 8)">
              <rect x={0} y={0} width={10} height={10} fill="#0f4c3a" />
              <text x={15} y={9} fontSize={9} fontFamily="JetBrains Mono, monospace" fill="#434b47">
                PROOF SIZE (LOG10 B)
              </text>
              <rect x={155} y={0} width={10} height={10} fill="#b45309" />
              <text x={170} y={9} fontSize={9} fontFamily="JetBrains Mono, monospace" fill="#434b47">
                PROVER TIME (MS)
              </text>
              <rect x={290} y={0} width={10} height={10} fill="#525b56" />
              <text x={305} y={9} fontSize={9} fontFamily="JetBrains Mono, monospace" fill="#434b47">
                EVM VERIFIER GAS
              </text>
            </g>

            {r1cs.benchmarks.map((b, idx) => {
              const baseY = 36 + idx * 60;
              const sizeBar = (Math.log10(Math.max(10, b.proofSizeBytes)) / maxLogBytes) * 320;
              const proverBar = (b.proverTimeMs / maxProverMs) * 320;
              const gasBar = (b.evmVerifierGas / maxGas) * 320;

              return (
                <g key={b.systemName}>
                  <line x1={8} y1={baseY - 6} x2={550} y2={baseY - 6} stroke="#ebe7df" />
                  <text
                    x={8}
                    y={baseY + 14}
                    fontSize={12}
                    fontWeight={700}
                    fontFamily="Space Grotesk, sans-serif"
                    fill="#141917"
                  >
                    {b.systemName}
                  </text>
                  <text
                    x={8}
                    y={baseY + 29}
                    fontSize={8.5}
                    fontFamily="JetBrains Mono, monospace"
                    fill="#6f7772"
                  >
                    {b.systemName === "STARK"
                      ? "TRANSPARENT"
                      : b.systemName === "PLONK"
                      ? "UNIVERSAL"
                      : "CEREMONY"}
                  </text>

                  {/* Bar 1: Proof size */}
                  <rect x={110} y={baseY} width={320} height={11} fill="#f4f0e8" />
                  <rect x={110} y={baseY} width={Math.max(10, sizeBar)} height={11} fill="#0f4c3a" />
                  <text
                    x={438}
                    y={baseY + 9}
                    fontSize={9}
                    fontWeight={600}
                    fontFamily="JetBrains Mono, monospace"
                    fill="#0f4c3a"
                  >
                    {b.proofSizeBytes >= 1024
                      ? `${(b.proofSizeBytes / 1024).toFixed(1)} KB`
                      : `${b.proofSizeBytes} B`}
                  </text>

                  {/* Bar 2: Prover ms */}
                  <rect x={110} y={baseY + 15} width={320} height={11} fill="#f4f0e8" />
                  <rect x={110} y={baseY + 15} width={Math.max(10, proverBar)} height={11} fill="#b45309" />
                  <text
                    x={438}
                    y={baseY + 24}
                    fontSize={9}
                    fontWeight={600}
                    fontFamily="JetBrains Mono, monospace"
                    fill="#b45309"
                  >
                    {b.proverTimeMs.toFixed(1)} ms
                  </text>

                  {/* Bar 3: EVM Gas */}
                  <rect x={110} y={baseY + 30} width={320} height={11} fill="#f4f0e8" />
                  <rect x={110} y={baseY + 30} width={Math.max(10, gasBar)} height={11} fill="#525b56" />
                  <text
                    x={438}
                    y={baseY + 39}
                    fontSize={9}
                    fontWeight={600}
                    fontFamily="JetBrains Mono, monospace"
                    fill="#434b47"
                  >
                    {(b.evmVerifierGas / 1000).toFixed(1)}k gas
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
};
