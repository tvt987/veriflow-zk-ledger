import React, { useMemo, useState } from "react";
import {
  DEFAULT_ACCOUNTS,
  DEFAULT_ON_CHAIN_RESERVES_CENTS,
  FraudAttackType,
  HashCircuitFamily,
  analyzeR1csCircuit,
  buildMerkleSumTree,
  formatCompactUsd,
  formatUsdFromCents,
  generateInclusionProof,
  shortHash,
  simulateFraud,
  verifyInclusionAndSolvency,
} from "./engines/zkLedgerEngine";
import { VaultCameraMode } from "./components/MerkleVault3D";
import { ReserveProofChart } from "./components/ReserveProofChart";
import { WorkbenchMerkleTab } from "./components/WorkbenchMerkleTab";
import { WorkbenchR1csTab } from "./components/WorkbenchR1csTab";
import { WorkbenchDvpTab } from "./components/WorkbenchDvpTab";

type WorkbenchTab = "merkle" | "r1cs" | "dvp";

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>("merkle");
  const [selectedUserId, setSelectedUserId] = useState<string>(DEFAULT_ACCOUNTS[0].userId);
  const [onChainReservesCents, setOnChainReservesCents] = useState<number>(
    DEFAULT_ON_CHAIN_RESERVES_CENTS
  );
  const [activeAttack, setActiveAttack] = useState<FraudAttackType | null>(null);
  const [cameraMode, setCameraMode] = useState<VaultCameraMode>("PYRAMID");

  // R1CS Circuit Inspector state
  const [r1csUserCount, setR1csUserCount] = useState<number>(100_000);
  const [r1csHashFamily, setR1csHashFamily] = useState<HashCircuitFamily>("Poseidon2");
  const [r1csBitWidth, setR1csBitWidth] = useState<number>(64);

  const ledgerState = useMemo(() => {
    if (activeAttack !== null) {
      const targetUser =
        activeAttack === "NegativeBalanceInjection" ? "ZUR-CUST-001" : selectedUserId;
      const sim = simulateFraud(
        DEFAULT_ACCOUNTS,
        onChainReservesCents,
        activeAttack,
        targetUser,
        4_200_000_000
      );
      return {
        tree: sim.compromisedTree,
        proof: sim.compromisedProof,
        verification: sim.verifierReport,
        effectiveUserId: sim.targetUserId,
        compromisedNodeIds: sim.compromisedNodeIds,
        attackDescription: sim.description,
      };
    }

    const honestTree = buildMerkleSumTree(DEFAULT_ACCOUNTS, onChainReservesCents);
    const validUser = honestTree.accounts.some((a) => a.userId === selectedUserId)
      ? selectedUserId
      : honestTree.accounts[0].userId;
    const proof = generateInclusionProof(honestTree, validUser);
    const verification = verifyInclusionAndSolvency(proof, onChainReservesCents);

    return {
      tree: honestTree,
      proof,
      verification,
      effectiveUserId: validUser,
      compromisedNodeIds: [] as string[],
      attackDescription: null as string | null,
    };
  }, [activeAttack, selectedUserId, onChainReservesCents]);

  const r1csReport = useMemo(
    () => analyzeR1csCircuit(r1csUserCount, r1csHashFamily, r1csBitWidth),
    [r1csUserCount, r1csHashFamily, r1csBitWidth]
  );

  const handleSelectUser = (userId: string) => {
    if (activeAttack === "NegativeBalanceInjection" && userId !== "PHANTOM-NEG-999") {
      setActiveAttack(null);
    }
    setSelectedUserId(userId);
  };

  const handleTriggerAttack = (attack: FraudAttackType | null) => {
    setActiveAttack(attack);
    if (attack === null && selectedUserId === "PHANTOM-NEG-999") {
      setSelectedUserId(DEFAULT_ACCOUNTS[0].userId);
    }
  };

  const isBreach = !ledgerState.verification.isValid;

  return (
    <div className="app-shell">
      {/* Zurich Institutional Masthead */}
      <header className="masthead">
        <div className="masthead-inner">
          <div className="brand-block">
            <div className="brand-mark" aria-hidden="true">
              ZK
            </div>
            <div className="brand-title-group">
              <h1 className="brand-title">
                VERIFLOW ZK-LEDGER
                <span className="brand-edition">ZURICH AUDIT DESK v1.0</span>
              </h1>
              <p className="brand-subtitle">
                Zero-Knowledge Proof-of-Solvency (SHA-256 Merkle Sum Tree) &amp; Programmable ISO 20022 DvP Clearing Engine
              </p>
            </div>
          </div>

          <div className="masthead-telemetry">
            <div className="telemetry-pill">
              <span className="telemetry-pill-label">AUDIT EPOCH</span>
              <span className="telemetry-pill-value">{ledgerState.tree.epochId}</span>
            </div>
            <div className="telemetry-pill">
              <span className="telemetry-pill-label">SOVEREIGN ROOT</span>
              <span className="telemetry-pill-value">
                {shortHash(ledgerState.tree.rootHash, 8, 6)}
              </span>
            </div>
            <div className={`status-badge ${isBreach ? "breach" : ""}`} role="status">
              {isBreach
                ? `BREACH // ${ledgerState.verification.statusCode}`
                : "SOLVENT // ZK PROOF VERIFIED"}
            </div>
          </div>
        </div>
      </header>

      <main className="main-container">
        {/* Top Institutional Telemetry KPI Strip */}
        <section className="kpi-strip" aria-label="Solvency Key Performance Indicators">
          <div className={`kpi-card ${isBreach ? "accent-crimson" : "accent-forest"}`}>
            <span className="kpi-label">VERIFIED ON-CHAIN RESERVES</span>
            <span className={`kpi-value ${isBreach ? "crimson" : "forest"}`}>
              {formatCompactUsd(ledgerState.tree.onChainReservesCents)}
            </span>
            <span className="kpi-meta">{formatUsdFromCents(ledgerState.tree.onChainReservesCents)}</span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">MERKLE ROOT LIABILITIES</span>
            <span className="kpi-value">
              {formatCompactUsd(ledgerState.tree.rootSumCents)}
            </span>
            <span className="kpi-meta">
              {ledgerState.tree.realAccountCount} institutional depositors (depth {ledgerState.tree.depth})
            </span>
          </div>

          <div className={`kpi-card ${isBreach ? "accent-crimson" : "accent-brass"}`}>
            <span className="kpi-label">RESERVE COVERAGE RATIO</span>
            <span className={`kpi-value ${isBreach ? "crimson" : "brass"}`}>
              {ledgerState.verification.reserveRatioPercent.toFixed(2)}%
            </span>
            <span className="kpi-meta">
              Excess buffer: {ledgerState.verification.excessReserveCents >= 0 ? "+" : ""}
              {formatCompactUsd(ledgerState.verification.excessReserveCents)}
            </span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">PROOF COMPLEXITY</span>
            <span className="kpi-value">O(log N) = {ledgerState.proof.siblings.length} HOPS</span>
            <span className="kpi-meta">
              Groth16 proof: 192 B // {r1csReport.benchmarks[0].proverTimeMs.toFixed(1)} ms
            </span>
          </div>

          <div className={`kpi-card ${isBreach ? "accent-crimson" : "accent-forest"}`}>
            <span className="kpi-label">INVARIANT VERDICT</span>
            <span className={`kpi-value ${isBreach ? "crimson" : "forest"}`}>
              {isBreach ? "REJECTED" : "VERIFIED"}
            </span>
            <span className="kpi-meta">{ledgerState.verification.statusCode}</span>
          </div>
        </section>

        {/* Primary 3-Tab Institutional Workbench Navigation */}
        <nav className="tab-rail" aria-label="Workbench Modules">
          <button
            type="button"
            className={`tab-btn ${activeTab === "merkle" ? "active" : ""}`}
            onClick={() => setActiveTab("merkle")}
          >
            <span>01 // 3D MERKLE SUM TREE &amp; PROOF-OF-SOLVENCY</span>
            <span className="tab-code">SHA-256</span>
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === "r1cs" ? "active" : ""}`}
            onClick={() => setActiveTab("r1cs")}
          >
            <span>02 // R1CS CIRCUIT INSPECTOR &amp; GROTH16 / PLONK BENCHMARK</span>
            <span className="tab-code">A * B = C</span>
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === "dvp" ? "active" : ""}`}
            onClick={() => setActiveTab("dvp")}
          >
            <span>03 // ISO 20022 ATOMIC DVP CLEARING &amp; AUDIT ATTESTATION</span>
            <span className="tab-code">PACS.008</span>
          </button>
        </nav>

        {/* Active Workbench Module */}
        {activeTab === "merkle" && (
          <WorkbenchMerkleTab
            tree={ledgerState.tree}
            proof={ledgerState.proof}
            verification={ledgerState.verification}
            selectedUserId={ledgerState.effectiveUserId}
            onSelectUser={handleSelectUser}
            onChainReservesCents={onChainReservesCents}
            onReservesChange={setOnChainReservesCents}
            activeAttack={activeAttack}
            attackDescription={ledgerState.attackDescription}
            compromisedNodeIds={ledgerState.compromisedNodeIds}
            onTriggerAttack={handleTriggerAttack}
            cameraMode={cameraMode}
            onCameraModeChange={setCameraMode}
          />
        )}

        {activeTab === "r1cs" && (
          <WorkbenchR1csTab
            userCount={r1csUserCount}
            onUserCountChange={setR1csUserCount}
            hashFamily={r1csHashFamily}
            onHashFamilyChange={setR1csHashFamily}
            rangeBitWidth={r1csBitWidth}
            onRangeBitWidthChange={setR1csBitWidth}
            report={r1csReport}
          />
        )}

        {activeTab === "dvp" && (
          <WorkbenchDvpTab
            tree={ledgerState.tree}
            selectedUserId={ledgerState.effectiveUserId}
          />
        )}

        {/* Secondary Analytical SVG Visualization: Reserve Coverage & R1CS Proof Cost */}
        <ReserveProofChart
          tree={ledgerState.tree}
          verification={ledgerState.verification}
          r1cs={r1csReport}
        />
      </main>

      <footer className="app-footer">
        <div className="footer-inner">
          <span>
            VERIFLOW ZK-LEDGER // DETERMINISTIC .NET 10 + TYPESCRIPT SHA-256 MERKLE-SUM TWIN
          </span>
          <span>
            ARCHITECT: TRUONG VAN TINH (GITHUB.COM/TVT987/VERIFLOW-ZK-LEDGER) // ZERO-DEPENDENCY LIVE CLIENT VERIFIER
          </span>
        </div>
      </footer>
    </div>
  );
};

export default App;
