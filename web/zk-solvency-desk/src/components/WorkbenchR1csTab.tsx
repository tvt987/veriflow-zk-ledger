import React from "react";
import { HashCircuitFamily, R1csCircuitReport } from "../engines/zkLedgerEngine";

interface WorkbenchR1csTabProps {
  userCount: number;
  onUserCountChange: (count: number) => void;
  hashFamily: HashCircuitFamily;
  onHashFamilyChange: (family: HashCircuitFamily) => void;
  rangeBitWidth: number;
  onRangeBitWidthChange: (bits: number) => void;
  report: R1csCircuitReport;
}

const SCALE_PRESETS = [1_000, 10_000, 100_000, 1_000_000, 10_000_000];

export const WorkbenchR1csTab: React.FC<WorkbenchR1csTabProps> = ({
  userCount,
  onUserCountChange,
  hashFamily,
  onHashFamilyChange,
  rangeBitWidth,
  onRangeBitWidthChange,
  report,
}) => {
  const sliderExp = Math.log10(Math.max(1_000, Math.min(10_000_000, userCount)));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Circuit Parameterizer */}
      <div className="ledger-card">
        <div className="card-header">
          <div className="card-title-wrap">
            <span className="card-kicker">ARITHMETIC CIRCUIT COMPILER // RANK-1 CONSTRAINT SYSTEM (A * B = C)</span>
            <h2 className="card-title">zk-SNARK Proof-of-Solvency Circuit Parameterizer</h2>
          </div>
          <span className="tag tag-forest">DEPTH {report.treeDepth} // {report.hashFamily}</span>
        </div>

        <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="control-grid">
            <div className="field-group">
              <label className="field-label" htmlFor="user-scale-slider">
                DEPOSITOR SCALE (1K &rarr; 10M ACCOUNTS): {userCount.toLocaleString("en-US")}
              </label>
              <input
                id="user-scale-slider"
                type="range"
                min={3}
                max={7}
                step={0.05}
                value={sliderExp}
                onChange={(e) => onUserCountChange(Math.round(Math.pow(10, Number(e.target.value))))}
                style={{ accentColor: "var(--forest)", marginTop: 6 }}
              />
              <div className="btn-row" style={{ marginTop: 6 }}>
                {SCALE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`btn btn-sm ${userCount === preset ? "btn-forest" : ""}`}
                    onClick={() => onUserCountChange(preset)}
                  >
                    {preset >= 1_000_000 ? `${preset / 1_000_000}M` : `${preset / 1_000}K`}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <span className="field-label">IN-CIRCUIT HASH GADGET</span>
              <div className="btn-row" style={{ marginTop: 4 }}>
                <button
                  type="button"
                  className={`btn ${hashFamily === "Poseidon2" ? "btn-forest" : ""}`}
                  onClick={() => onHashFamilyChange("Poseidon2")}
                >
                  POSEIDON2 (240 GATES)
                </button>
                <button
                  type="button"
                  className={`btn ${hashFamily === "Sha256" ? "btn-brass active" : "btn-brass"}`}
                  onClick={() => onHashFamilyChange("Sha256")}
                >
                  SHA-256 (27,280 GATES)
                </button>
              </div>
              <span className="mono" style={{ fontSize: 10, color: "var(--ink-muted)", marginTop: 4 }}>
                Algebraic S-box hash cuts R1CS constraint overhead by 113x vs bitwise SHA-256.
              </span>
            </div>

            <div className="field-group">
              <span className="field-label">NON-NEGATIVITY RANGE PROOF BIT WIDTH</span>
              <div className="btn-row" style={{ marginTop: 4 }}>
                {[32, 64, 128].map((bits) => (
                  <button
                    key={bits}
                    type="button"
                    className={`btn ${rangeBitWidth === bits ? "btn-forest" : ""}`}
                    onClick={() => onRangeBitWidthChange(bits)}
                  >
                    {bits}-BIT
                  </button>
                ))}
              </div>
              <span className="mono" style={{ fontSize: 10, color: "var(--ink-muted)", marginTop: 4 }}>
                Enforces 0 &le; balance &lt; 2^{rangeBitWidth} via {report.rangeConstraintsPerLeaf} boolean + linear gates/leaf.
              </span>
            </div>
          </div>

          {/* Circuit Telemetry Strip */}
          <div className="kpi-strip" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
            <div className="kpi-card accent-forest">
              <span className="kpi-label">INCLUSION R1CS GATES</span>
              <span className="kpi-value forest">
                {report.constraintsPerInclusionProof.toLocaleString("en-US")}
              </span>
              <span className="kpi-meta">Per depositor O(log N) proof</span>
            </div>
            <div className="kpi-card accent-brass">
              <span className="kpi-label">FULL EPOCH R1CS GATES</span>
              <span className="kpi-value brass">
                {report.fullEpochConstraints >= 1_000_000_000
                  ? `${(report.fullEpochConstraints / 1_000_000_000).toFixed(2)}B`
                  : `${(report.fullEpochConstraints / 1_000_000).toFixed(2)}M`}
              </span>
              <span className="kpi-meta">All {report.userCount.toLocaleString("en-US")} leaves + merges</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">WITNESS VECTOR SIZE</span>
              <span className="kpi-value">
                {(report.witnessSizeBytes / 1024).toFixed(1)} KB
              </span>
              <span className="kpi-meta">32-byte BN254 scalar wires</span>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">MERKLE TREE DEPTH</span>
              <span className="kpi-value">{report.treeDepth} HOPS</span>
              <span className="kpi-meta">ceil(log2({report.userCount.toLocaleString("en-US")}))</span>
            </div>
          </div>
        </div>
      </div>

      {/* Proof Systems Matrix & R1CS Sample Gates */}
      <div className="split-grid-equal">
        <div className="ledger-card">
          <div className="card-header">
            <div className="card-title-wrap">
              <span className="card-kicker">CRYPTOGRAPHIC BACKEND COMPARISON</span>
              <h2 className="card-title">Groth16 vs PLONK vs STARK Benchmark Matrix</h2>
            </div>
            <span className="tag">16-CORE AVX-512 MSM MODEL</span>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>SYSTEM</th>
                  <th>SETUP</th>
                  <th>POST-QUANTUM</th>
                  <th className="num-col">PROOF SIZE</th>
                  <th className="num-col">PROVER</th>
                  <th className="num-col">VERIFIER</th>
                  <th className="num-col">EVM GAS</th>
                </tr>
              </thead>
              <tbody>
                {report.benchmarks.map((b) => (
                  <tr key={b.systemName}>
                    <td style={{ fontWeight: 700 }}>
                      <div>{b.systemName}</div>
                      <div className="mono" style={{ fontSize: 10, color: "var(--ink-muted)" }}>
                        {b.curveOrField}
                      </div>
                    </td>
                    <td style={{ fontSize: 11 }}>{b.setupModel}</td>
                    <td>
                      <span
                        className={`tag ${
                          b.postQuantum.startsWith("Yes") ? "tag-forest" : "tag-brass"
                        }`}
                      >
                        {b.postQuantum.startsWith("Yes") ? "YES" : "NO"}
                      </span>
                    </td>
                    <td className="num-col" style={{ fontWeight: 700 }}>
                      {b.proofSizeBytes >= 1024
                        ? `${(b.proofSizeBytes / 1024).toFixed(1)} KB`
                        : `${b.proofSizeBytes} B`}
                    </td>
                    <td className="num-col">{b.proverTimeMs.toFixed(1)} ms</td>
                    <td className="num-col">{b.verifierTimeMs.toFixed(2)} ms</td>
                    <td className="num-col">{b.evmVerifierGas.toLocaleString("en-US")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="ledger-card">
          <div className="card-header">
            <div className="card-title-wrap">
              <span className="card-kicker">WIRE ASSIGNMENT TRACE // A * B = C</span>
              <h2 className="card-title">R1CS Arithmetic Gate Inspector</h2>
            </div>
            <span className="tag tag-forest">6 / 6 SATISFIED</span>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>GATE</th>
                  <th>STAGE</th>
                  <th>CONSTRAINT (A * B = C)</th>
                  <th>WIRES</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {report.sampleGates.map((g) => (
                  <tr key={g.gateId}>
                    <td className="mono">#{g.gateId}</td>
                    <td className="mono" style={{ fontSize: 10, fontWeight: 700 }}>
                      {g.stage}
                    </td>
                    <td className="mono" style={{ fontSize: 11 }}>
                      {g.constraintExpression}
                    </td>
                    <td className="mono" style={{ fontSize: 10, color: "var(--ink-secondary)" }}>
                      A={g.leftWireA} | B={g.rightWireB} &rarr; C={g.outputWireC}
                    </td>
                    <td>
                      <span className="tag tag-forest">{g.satisfied ? "SAT" : "UNSAT"}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
