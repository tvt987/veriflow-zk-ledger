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

  const reservesPctWidth = Math.min(
    100,
    Math.max(2, (tree.onChainReservesCents / maxCapital) * 100)
  );
  const liabilitiesPctWidth = Math.min(
    100,
    Math.max(2, (Math.max(0, tree.rootSumCents) / maxCapital) * 100)
  );
  const ratioCapped = Math.min(130, Math.max(0, verification.reserveRatioPercent));
  const isHealthy = verification.isValid && verification.isSolvent;

  const maxProverMs = Math.max(...r1cs.benchmarks.map((b) => b.proverTimeMs), 1);
  const maxGas = Math.max(...r1cs.benchmarks.map((b) => b.evmVerifierGas), 1);
  const maxLogBytes = Math.log10(Math.max(...r1cs.benchmarks.map((b) => b.proofSizeBytes), 100));

  const mandateLineX = 148 + (100 / 130) * 380;

  return (
    <div className="split-grid-equal">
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
            {[0, 25, 50, 75, 100].map((tick) => {
              const x = 148 + (tick / 100) * 380;
              return (
                <g key={tick}>
                  <line
                    x1={x}
                    y1={16}
                    x2={x}
                    y2={132}
                    stroke="var(--border-hairline)"
                    strokeWidth={1}
                    strokeDasharray="2 3"
                  />
                  <text
                    x={x}
                    y={146}
                    textAnchor="middle"
                    fontSize={9}
                    fontFamily="var(--font-mono)"
                    fill="var(--ink-muted)"
                  >
                    {formatCompactUsd((maxCapital * tick) / 100)}
                  </text>
                </g>
              );
            })}

            <text
              x={8}
              y={42}
              fontSize={9.5}
              fontWeight={700}
              fontFamily="var(--font-mono)"
              fill="var(--ink-primary)"
            >
              {t.chartOnChainReserves}
            </text>
            <text
              x={8}
              y={56}
              fontSize={9}
              fontFamily="var(--font-mono)"
              fill="var(--ink-muted)"
            >
              {formatCompactUsd(tree.onChainReservesCents)}
            </text>
            <rect
              x={148}
              y={28}
              width={380}
              height={28}
              fill="var(--bg-recessed)"
              stroke="var(--border-hairline)"
            />
            <rect
              x={148}
              y={28}
              width={(reservesPctWidth / 100) * 380}
              height={28}
              fill={isHealthy ? "var(--forest)" : "var(--brass)"}
            />
            <text
              x={148 + Math.max(54, Math.min((reservesPctWidth / 100) * 380 - 6, 372))}
              y={46}
              textAnchor="end"
              fontSize={10}
              fontWeight={700}
              fontFamily="var(--font-mono)"
              fill="#ffffff"
            >
              ASSETS
            </text>

            <text
              x={8}
              y={94}
              fontSize={9.5}
              fontWeight={700}
              fontFamily="var(--font-mono)"
              fill="var(--ink-primary)"
            >
              {t.chartRootLiabilities}
            </text>
            <text
              x={8}
              y={108}
              fontSize={9}
              fontFamily="var(--font-mono)"
              fill="var(--ink-muted)"
            >
              {formatCompactUsd(tree.rootSumCents)}
            </text>
            <rect
              x={148}
              y={80}
              width={380}
              height={28}
              fill="var(--bg-recessed)"
              stroke="var(--border-hairline)"
            />
            <rect
              x={148}
              y={80}
              width={(liabilitiesPctWidth / 100) * 380}
              height={28}
              fill={
                verification.hasNegativeBalanceViolation || verification.hasHashMismatch
                  ? "var(--crimson)"
                  : "#475569"
              }
            />
            <text
              x={148 + Math.max(76, Math.min((liabilitiesPctWidth / 100) * 380 - 6, 372))}
              y={98}
              textAnchor="end"
              fontSize={10}
              fontWeight={700}
              fontFamily="var(--font-mono)"
              fill="#ffffff"
            >
              MERKLE SUM
            </text>

            <line
              x1={148 + (liabilitiesPctWidth / 100) * 380}
              y1={16}
              x2={148 + (liabilitiesPctWidth / 100) * 380}
              y2={132}
              stroke={isHealthy ? "var(--forest)" : "var(--crimson)"}
              strokeWidth={1.5}
              strokeDasharray="4 2"
            />

            <text
              x={8}
              y={178}
              fontSize={9.5}
              fontWeight={700}
              fontFamily="var(--font-mono)"
              fill="var(--ink-primary)"
            >
              {t.chartSolvencyRatio}
            </text>
            <rect
              x={148}
              y={164}
              width={380}
              height={18}
              fill="var(--bg-recessed)"
              stroke="var(--border-hairline)"
            />
            <rect
              x={148}
              y={164}
              width={(ratioCapped / 130) * 380}
              height={18}
              fill={isHealthy ? "var(--forest)" : "var(--crimson)"}
            />
            <line
              x1={mandateLineX}
              y1={157}
              x2={mandateLineX}
              y2={190}
              stroke="var(--ink-primary)"
              strokeWidth={1.5}
            />
            <text
              x={148}
              y={206}
              textAnchor="start"
              fontSize={9}
              fontWeight={700}
              fontFamily="var(--font-mono)"
              fill={
                verification.excessReserveCents >= 0 && isHealthy
                  ? "var(--forest)"
                  : "var(--crimson)"
              }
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
              fontFamily="var(--font-mono)"
              fill="var(--ink-primary)"
            >
              {t.chartMandateLabel}
            </text>
          </svg>
        </div>
      </div>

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
            <g transform="translate(110, 8)">
              <rect x={0} y={0} width={10} height={10} fill="var(--forest)" />
              <text
                x={15}
                y={9}
                fontSize={9}
                fontFamily="var(--font-mono)"
                fill="var(--ink-secondary)"
              >
                PROOF SIZE (LOG10 B)
              </text>
              <rect x={155} y={0} width={10} height={10} fill="var(--brass)" />
              <text
                x={170}
                y={9}
                fontSize={9}
                fontFamily="var(--font-mono)"
                fill="var(--ink-secondary)"
              >
                PROVER TIME (MS)
              </text>
              <rect x={290} y={0} width={10} height={10} fill="#64748b" />
              <text
                x={305}
                y={9}
                fontSize={9}
                fontFamily="var(--font-mono)"
                fill="var(--ink-secondary)"
              >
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
                  <line
                    x1={8}
                    y1={baseY - 6}
                    x2={550}
                    y2={baseY - 6}
                    stroke="var(--border-hairline)"
                  />
                  <text
                    x={8}
                    y={baseY + 14}
                    fontSize={12}
                    fontWeight={700}
                    fontFamily="var(--font-sans)"
                    fill="var(--ink-primary)"
                  >
                    {b.systemName}
                  </text>
                  <text
                    x={8}
                    y={baseY + 29}
                    fontSize={8.5}
                    fontFamily="var(--font-mono)"
                    fill="var(--ink-muted)"
                  >
                    {b.systemName === "STARK"
                      ? "TRANSPARENT"
                      : b.systemName === "PLONK"
                      ? "UNIVERSAL"
                      : "CEREMONY"}
                  </text>

                  <rect x={110} y={baseY} width={320} height={11} fill="var(--bg-recessed)" />
                  <rect
                    x={110}
                    y={baseY}
                    width={Math.max(10, sizeBar)}
                    height={11}
                    fill="var(--forest)"
                  />
                  <text
                    x={438}
                    y={baseY + 9}
                    fontSize={9}
                    fontWeight={600}
                    fontFamily="var(--font-mono)"
                    fill="var(--forest)"
                  >
                    {b.proofSizeBytes >= 1024
                      ? `${(b.proofSizeBytes / 1024).toFixed(1)} KB`
                      : `${b.proofSizeBytes} B`}
                  </text>

                  <rect x={110} y={baseY + 15} width={320} height={11} fill="var(--bg-recessed)" />
                  <rect
                    x={110}
                    y={baseY + 15}
                    width={Math.max(10, proverBar)}
                    height={11}
                    fill="var(--brass)"
                  />
                  <text
                    x={438}
                    y={baseY + 24}
                    fontSize={9}
                    fontWeight={600}
                    fontFamily="var(--font-mono)"
                    fill="var(--brass)"
                  >
                    {b.proverTimeMs.toFixed(1)} ms
                  </text>

                  <rect x={110} y={baseY + 30} width={320} height={11} fill="var(--bg-recessed)" />
                  <rect
                    x={110}
                    y={baseY + 30}
                    width={Math.max(10, gasBar)}
                    height={11}
                    fill="#64748b"
                  />
                  <text
                    x={438}
                    y={baseY + 39}
                    fontSize={9}
                    fontWeight={600}
                    fontFamily="var(--font-mono)"
                    fill="var(--ink-secondary)"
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
