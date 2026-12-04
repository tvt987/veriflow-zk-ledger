import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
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
import { Locale, TRANSLATIONS } from "./i18n/translations";
import type { VaultCameraMode } from "./components/MerkleVault3D";
import { ReserveProofChart } from "./components/ReserveProofChart";
import { WorkbenchMerkleTab } from "./components/WorkbenchMerkleTab";
import { matchStudioShortcut } from "./utils/studioMotion";

const WorkbenchR1csTab = lazy(() => import("./components/WorkbenchR1csTab"));
const WorkbenchDvpTab = lazy(() => import("./components/WorkbenchDvpTab"));
const WorkbenchEpochLcrTab = lazy(() => import("./components/WorkbenchEpochLcrTab"));
const WorkbenchMicaTab = lazy(() => import("./components/WorkbenchMicaTab"));

type WorkbenchTab = "merkle" | "r1cs" | "dvp" | "epoch" | "mica";
const WORKBENCH_TABS: readonly WorkbenchTab[] = ["merkle", "r1cs", "dvp", "epoch", "mica"];

const LedgerModuleSkeleton: React.FC<{ label: string }> = ({ label }) => (
  <div className="ledger-card module-skeleton" role="status" aria-live="polite">
    <div className="skeleton-bar skeleton-bar-lg" />
    <div className="mono skeleton-label">{label}</div>
    <div className="skeleton-grid">
      <div className="skeleton-tile" />
      <div className="skeleton-tile" />
      <div className="skeleton-tile" />
    </div>
  </div>
);

export const App: React.FC = () => {
  const [locale, setLocale] = useState<Locale>("en");
  const [activeTab, setActiveTab] = useState<WorkbenchTab>("merkle");
  const [selectedUserId, setSelectedUserId] = useState<string>(DEFAULT_ACCOUNTS[0].userId);
  const [onChainReservesCents, setOnChainReservesCents] = useState<number>(
    DEFAULT_ON_CHAIN_RESERVES_CENTS
  );
  const [activeAttack, setActiveAttack] = useState<FraudAttackType | null>(null);
  const [cameraMode, setCameraMode] = useState<VaultCameraMode>("PYRAMID");
  const [isScenePaused, setIsScenePaused] = useState<boolean>(false);
  const [cameraResetSeq, setCameraResetSeq] = useState<number>(0);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      const action = matchStudioShortcut(ev, WORKBENCH_TABS.length);
      if (!action) return;
      switch (action.type) {
        case "tab":
          setActiveTab(WORKBENCH_TABS[action.index]);
          break;
        case "togglePlay":
          ev.preventDefault();
          setIsScenePaused((prev) => !prev);
          break;
        case "resetCamera":
          setCameraMode("PYRAMID");
          setCameraResetSeq((n) => n + 1);
          break;
        case "toggleLocale":
          setLocale((prev) => (prev === "en" ? "vi" : "en"));
          break;
        case "toggleShortcuts":
          setShowShortcuts((prev) => !prev);
          break;
        case "closeShortcuts":
          setShowShortcuts(false);
          break;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // R1CS Circuit Inspector state
  const [r1csUserCount, setR1csUserCount] = useState<number>(100_000);
  const [r1csHashFamily, setR1csHashFamily] = useState<HashCircuitFamily>("Poseidon2");
  const [r1csBitWidth, setR1csBitWidth] = useState<number>(64);

  // Continuous Epoch Chain & Basel III LCR state
  const [redemptionShockPercent, setRedemptionShockPercent] = useState<number>(35);
  const [marketHaircutPercent, setMarketHaircutPercent] = useState<number>(0);
  const [tamperEpochNumber, setTamperEpochNumber] = useState<number | null>(null);

  const t = TRANSLATIONS[locale];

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
                <span className="brand-edition">{t.brandEdition}</span>
              </h1>
              <p className="brand-subtitle">{t.brandSubtitle}</p>
            </div>
          </div>

          <div className="masthead-telemetry">
            <div className="lang-toggle" role="group" aria-label="Language Selector">
              <button
                type="button"
                className={`lang-btn ${locale === "en" ? "active" : ""}`}
                aria-pressed={locale === "en"}
                onClick={() => setLocale("en")}
              >
                EN
              </button>
              <button
                type="button"
                className={`lang-btn ${locale === "vi" ? "active" : ""}`}
                aria-pressed={locale === "vi"}
                onClick={() => setLocale("vi")}
              >
                VI
              </button>
            </div>
            <button
              type="button"
              className={`shortcut-trigger-btn mono ${showShortcuts ? "active" : ""}`}
              aria-expanded={showShortcuts}
              aria-label={locale === "vi" ? "Phím tắt Studio (?)" : "Studio Keyboard Shortcuts (?)"}
              title={locale === "vi" ? "Phím tắt (?)" : "Keyboard Shortcuts (?)"}
              onClick={() => setShowShortcuts((prev) => !prev)}
            >
              ?
            </button>
            <div className="telemetry-pill">
              <span className="telemetry-pill-label">{t.auditEpoch}</span>
              <span className="telemetry-pill-value">{ledgerState.tree.epochId}</span>
            </div>
            <div className="telemetry-pill">
              <span className="telemetry-pill-label">{t.sovereignRoot}</span>
              <span className="telemetry-pill-value">
                {shortHash(ledgerState.tree.rootHash, 8, 6)}
              </span>
            </div>
            <div className={`status-badge ${isBreach ? "breach" : ""}`} role="status">
              {isBreach
                ? `${t.statusBreachPrefix} ${ledgerState.verification.statusCode}`
                : t.statusSolvent}
            </div>
          </div>
        </div>
      </header>

      <main className="main-container">
        {/* Top Institutional Telemetry KPI Strip */}
        <section className="kpi-strip" aria-label="Solvency Key Performance Indicators">
          <div className={`kpi-card ${isBreach ? "accent-crimson" : "accent-forest"}`}>
            <span className="kpi-label">{t.kpiReservesLabel}</span>
            <span className={`kpi-value ${isBreach ? "crimson" : "forest"}`}>
              {formatCompactUsd(ledgerState.tree.onChainReservesCents)}
            </span>
            <span className="kpi-meta">{formatUsdFromCents(ledgerState.tree.onChainReservesCents)}</span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">{t.kpiLiabilitiesLabel}</span>
            <span className="kpi-value">
              {formatCompactUsd(ledgerState.tree.rootSumCents)}
            </span>
            <span className="kpi-meta">
              {t.kpiDepositorsMeta(ledgerState.tree.realAccountCount, ledgerState.tree.depth)}
            </span>
          </div>

          <div className={`kpi-card ${isBreach ? "accent-crimson" : "accent-brass"}`}>
            <span className="kpi-label">{t.kpiCoverageLabel}</span>
            <span className={`kpi-value ${isBreach ? "crimson" : "brass"}`}>
              {ledgerState.verification.reserveRatioPercent.toFixed(2)}%
            </span>
            <span className="kpi-meta">
              {t.kpiExcessBuffer}: {ledgerState.verification.excessReserveCents >= 0 ? "+" : ""}
              {formatCompactUsd(ledgerState.verification.excessReserveCents)}
            </span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">{t.kpiComplexityLabel}</span>
            <span className="kpi-value">
              O(log N) = {ledgerState.proof.siblings.length} {t.hopsUnit}
            </span>
            <span className="kpi-meta">
              Groth16: 192 B // {r1csReport.benchmarks[0].proverTimeMs.toFixed(1)} ms
            </span>
          </div>

          <div className={`kpi-card ${isBreach ? "accent-crimson" : "accent-forest"}`}>
            <span className="kpi-label">{t.kpiVerdictLabel}</span>
            <span className={`kpi-value ${isBreach ? "crimson" : "forest"}`}>
              {isBreach ? t.verdictRejected : t.verdictVerified}
            </span>
            <span className="kpi-meta">{ledgerState.verification.statusCode}</span>
          </div>
        </section>

        {/* Primary 5-Tab Institutional Workbench Navigation */}
        <nav className="tab-rail" aria-label="Workbench Modules">
          <button
            type="button"
            className={`tab-btn ${activeTab === "merkle" ? "active" : ""}`}
            onClick={() => setActiveTab("merkle")}
          >
            <span className="tab-label">{t.tab01Title}</span>
            <span className="tab-code">SHA-256</span>
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === "r1cs" ? "active" : ""}`}
            onClick={() => setActiveTab("r1cs")}
          >
            <span className="tab-label">{t.tab02Title}</span>
            <span className="tab-code">A * B = C</span>
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === "dvp" ? "active" : ""}`}
            onClick={() => setActiveTab("dvp")}
          >
            <span className="tab-label">{t.tab03Title}</span>
            <span className="tab-code">PACS.008</span>
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === "epoch" ? "active" : ""}`}
            onClick={() => setActiveTab("epoch")}
          >
            <span className="tab-label">{t.tab04Title}</span>
            <span className="tab-code">BCBS 238</span>
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === "mica" ? "active" : ""}`}
            onClick={() => setActiveTab("mica")}
          >
            <span className="tab-label">{t.tab05Title}</span>
            <span className="tab-code">MICA-36</span>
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
            isScenePaused={isScenePaused}
            onToggleScenePause={() => setIsScenePaused((prev) => !prev)}
            cameraResetSeq={cameraResetSeq}
            onResetCamera={() => {
              setCameraMode("PYRAMID");
              setCameraResetSeq((n) => n + 1);
            }}
            locale={locale}
            t={t}
          />
        )}

        {activeTab === "r1cs" && (
          <Suspense fallback={<LedgerModuleSkeleton label={t.loadingModule} />}>
            <WorkbenchR1csTab
              userCount={r1csUserCount}
              onUserCountChange={setR1csUserCount}
              hashFamily={r1csHashFamily}
              onHashFamilyChange={setR1csHashFamily}
              rangeBitWidth={r1csBitWidth}
              onRangeBitWidthChange={setR1csBitWidth}
              report={r1csReport}
              t={t}
            />
          </Suspense>
        )}

        {activeTab === "dvp" && (
          <Suspense fallback={<LedgerModuleSkeleton label={t.loadingModule} />}>
            <WorkbenchDvpTab
              tree={ledgerState.tree}
              selectedUserId={ledgerState.effectiveUserId}
              t={t}
            />
          </Suspense>
        )}

        {activeTab === "epoch" && (
          <Suspense fallback={<LedgerModuleSkeleton label={t.loadingModule} />}>
            <WorkbenchEpochLcrTab
              redemptionShockPercent={redemptionShockPercent}
              onRedemptionShockChange={setRedemptionShockPercent}
              marketHaircutPercent={marketHaircutPercent}
              onMarketHaircutChange={setMarketHaircutPercent}
              tamperEpochNumber={tamperEpochNumber}
              onTamperEpochChange={setTamperEpochNumber}
              latestEpochReservesOverrideCents={activeAttack === null ? onChainReservesCents : null}
              t={t}
              locale={locale}
            />
          </Suspense>
        )}

        {activeTab === "mica" && (
          <Suspense fallback={<LedgerModuleSkeleton label={t.loadingModule} />}>
            <WorkbenchMicaTab
              onChainReservesCents={ledgerState.tree.onChainReservesCents}
              rootLiabilitiesCents={ledgerState.tree.rootSumCents}
              t={t}
              locale={locale}
            />
          </Suspense>
        )}

        {/* Secondary Analytical SVG Visualization: Reserve Coverage & R1CS Proof Cost */}
        <ReserveProofChart
          tree={ledgerState.tree}
          verification={ledgerState.verification}
          r1cs={r1csReport}
          t={t}
        />
      </main>

      <footer className="app-footer">
        <div className="footer-inner">
          <span>{t.footerLeft}</span>
          <span>{t.footerRight}</span>
        </div>
      </footer>

      {showShortcuts && (
        <aside
          className="studio-shortcut-pill"
          role="dialog"
          aria-label={locale === "vi" ? "Phím tắt Studio" : "Studio Keyboard Shortcuts"}
        >
          <div className="shortcut-pill-head">
            <span className="mono shortcut-pill-title">
              {locale === "vi" ? "PHÍM TẮT STUDIO" : "STUDIO SHORTCUTS"}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setShowShortcuts(false)}
              aria-label="Close shortcuts"
            >
              ESC
            </button>
          </div>
          <div className="shortcut-pill-grid mono">
            <span className="shortcut-item">
              <kbd>1-5</kbd> {locale === "vi" ? "Chuyển tab" : "Switch tabs"}
            </span>
            <span className="shortcut-item">
              <kbd>Space</kbd> {locale === "vi" ? "Chạy / Dừng 3D" : "Play / Pause 3D"}
            </span>
            <span className="shortcut-item">
              <kbd>R</kbd> {locale === "vi" ? "Đặt lại camera" : "Reset camera"}
            </span>
            <span className="shortcut-item">
              <kbd>L</kbd> {locale === "vi" ? "Đổi EN / VI" : "Toggle EN / VI"}
            </span>
            <span className="shortcut-item">
              <kbd>?</kbd> {locale === "vi" ? "Bảng phím tắt" : "Toggle legend"}
            </span>
          </div>
        </aside>
      )}
    </div>
  );
};

export default App;
