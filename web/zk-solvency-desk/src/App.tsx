import React, {
  Suspense,
  lazy,
  startTransition,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";
import { computeBaselLcr } from "./engines/epochSolvencyEngine";
import {
  DEFAULT_ACCOUNTS,
  DEFAULT_ON_CHAIN_RESERVES_CENTS,
  FraudAttackType,
  HashCircuitFamily,
  analyzeR1csCircuit,
  buildMerkleSumTree,
  createDefaultDvpTrade,
  executeAtomicDvP,
  formatCompactUsd,
  formatUsdFromCents,
  generateInclusionProof,
  shortHash,
  simulateFraud,
  verifyInclusionAndSolvency,
} from "./engines/zkLedgerEngine";
import { Locale, TRANSLATIONS } from "./i18n/translations";
import {
  computePrngFingerprint,
  decodeAndVerifyReplayToken,
  encodeReplayToken,
} from "./utils/deterministicReplayCodec";
import { matchStudioShortcut } from "./utils/studioMotion";
import type { VaultCameraMode } from "./components/MerkleVault3D";
import type { DvpFaultMode } from "./components/WorkbenchDvpTab";
import type { WorkbenchTab } from "./components/WorkbenchDeepSuite";
import type { VaultLightingMode } from "./components/zkStageMaterials";

const MerkleVault3D = lazy(() => import("./components/MerkleVault3D"));
const WorkbenchDeepSuite = lazy(() => import("./components/WorkbenchDeepSuite"));
const ProjectDocsDrawer = lazy(() => import("./components/ProjectDocsDrawer"));

const WORKBENCH_TABS: readonly WorkbenchTab[] = ["merkle", "r1cs", "dvp", "epoch", "mica"];
const REPLAY_SEED = 20261205;

export const App: React.FC = () => {
  const [locale, setLocale] = useState<Locale>("en");
  const [lightingMode, setLightingMode] = useState<VaultLightingMode>("obsidian");
  const [activeTab, setActiveTab] = useState<WorkbenchTab>("merkle");
  const [selectedUserId, setSelectedUserId] = useState<string>(DEFAULT_ACCOUNTS[0].userId);
  const [onChainReservesCents, setOnChainReservesCents] = useState<number>(
    DEFAULT_ON_CHAIN_RESERVES_CENTS
  );
  const [activeAttack, setActiveAttack] = useState<FraudAttackType | null>(null);
  const [cameraMode, setCameraMode] = useState<VaultCameraMode>("SOLVENCY");
  const [isScenePaused, setIsScenePaused] = useState<boolean>(false);
  const [cameraResetSeq, setCameraResetSeq] = useState<number>(0);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [showDeepSuite, setShowDeepSuite] = useState<boolean>(false);
  const [docsOpen, setDocsOpen] = useState<boolean>(false);
  const [docsEverOpened, setDocsEverOpened] = useState<boolean>(false);

  // R1CS, ISO 20022 DvP & Basel III LCR live state coupled directly to 3D Vault
  const [r1csUserCount, setR1csUserCount] = useState<number>(100_000);
  const [r1csHashFamily, setR1csHashFamily] = useState<HashCircuitFamily>("Poseidon2");
  const [r1csBitWidth, setR1csBitWidth] = useState<number>(64);
  const [dvpFaultMode, setDvpFaultMode] = useState<DvpFaultMode>("NONE");
  const [redemptionShockPercent, setRedemptionShockPercent] = useState<number>(35);
  const [marketHaircutPercent, setMarketHaircutPercent] = useState<number>(0);
  const [tamperEpochNumber, setTamperEpochNumber] = useState<number | null>(null);

  // Wave 13 ?replay= Proof Bundle state
  const [replayStepCount, setReplayStepCount] = useState<number>(1);
  const [replayState, setReplayState] = useState<{
    status: "READY" | "SEALED" | "VERIFIED" | "TAMPERED";
    digestShort: string;
    prngHex: string;
    detail: string;
  }>(() => ({
    status: "READY",
    digestShort: "61e7c82b..12e923",
    prngHex: computePrngFingerprint(REPLAY_SEED, 16),
    detail: "TVT-REPLAY-V1",
  }));

  // Defer mounting below-the-fold workbench-deep chunk by 260ms so T=0 fetches <= 4 JS chunks (Rule 5)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShowDeepSuite(true);
    }, 260);
    return () => window.clearTimeout(timer);
  }, []);

  // Hydrate & verify ?replay=<token> on arrival if present
  useEffect(() => {
    if (typeof window === "undefined") return;
    const rawToken = new URLSearchParams(window.location.search).get("replay");
    if (!rawToken) return;

    let cancelled = false;
    decodeAndVerifyReplayToken(rawToken).then((res) => {
      if (cancelled) return;
      if (!res.valid || !res.payload || res.payload.appId !== "veriflow-zk-ledger") {
        setReplayState({
          status: "TAMPERED",
          digestShort: "REJECTED",
          prngHex: computePrngFingerprint(REPLAY_SEED, 16),
          detail: res.reason,
        });
        return;
      }
      const p = res.payload.params;
      if (typeof p.leafIdx === "number") {
        const idx = Math.max(0, Math.min(DEFAULT_ACCOUNTS.length - 1, Math.trunc(p.leafIdx)));
        setSelectedUserId(DEFAULT_ACCOUNTS[idx].userId);
      }
      if (p.circuit === "Sha256" || p.circuit === "Poseidon2") {
        setR1csHashFamily(p.circuit);
      }
      if (
        p.attack === "NegativeBalanceInjection" ||
        p.attack === "HiddenLiabilityExclusion" ||
        p.attack === "SiblingHashTamper" ||
        p.attack === "ReserveDeficitFractional"
      ) {
        setActiveAttack(p.attack);
      } else if (p.attack === "NONE") {
        setActiveAttack(null);
      }
      if (p.dvp === "CASH_SHORTFALL" || p.dvp === "BOND_SHORTFALL" || p.dvp === "NONE") {
        setDvpFaultMode(p.dvp);
      }
      if (typeof p.shockPct === "number" && p.shockPct >= 25 && p.shockPct <= 60) {
        setRedemptionShockPercent(Math.trunc(p.shockPct));
      }
      if (p.lighting === "daylight" || p.lighting === "obsidian") {
        setLightingMode(p.lighting);
      }
      setReplayStepCount(res.payload.stepCount);
      setReplayState({
        status: "VERIFIED",
        digestShort: res.digestHex ? shortHash(res.digestHex, 8, 6) : "OK",
        prngHex: res.payload.prngCheck,
        detail: "SHA-256 OK",
      });
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (docsOpen) return;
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
          setCameraMode("SOLVENCY");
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
  }, [docsOpen]);

  const t = TRANSLATIONS[locale];

  // Wave 19G: Defer non-urgent Poseidon/SHA-256 Merkle, Groth16 R1CS, DvP & Basel III LCR
  // computations so sliders, presets & pedestal selection keep <16ms INP.
  const deferredActiveAttack = useDeferredValue(activeAttack);
  const deferredSelectedUserId = useDeferredValue(selectedUserId);
  const deferredOnChainReservesCents = useDeferredValue(onChainReservesCents);
  const deferredR1csUserCount = useDeferredValue(r1csUserCount);
  const deferredR1csHashFamily = useDeferredValue(r1csHashFamily);
  const deferredR1csBitWidth = useDeferredValue(r1csBitWidth);
  const deferredDvpFaultMode = useDeferredValue(dvpFaultMode);
  const deferredRedemptionShockPercent = useDeferredValue(redemptionShockPercent);
  const deferredMarketHaircutPercent = useDeferredValue(marketHaircutPercent);

  const ledgerState = useMemo(() => {
    if (deferredActiveAttack !== null) {
      const targetUser =
        deferredActiveAttack === "NegativeBalanceInjection"
          ? "ZUR-CUST-001"
          : deferredSelectedUserId;
      const sim = simulateFraud(
        DEFAULT_ACCOUNTS,
        deferredOnChainReservesCents,
        deferredActiveAttack,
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

    const honestTree = buildMerkleSumTree(DEFAULT_ACCOUNTS, deferredOnChainReservesCents);
    const validUser = honestTree.accounts.some((a) => a.userId === deferredSelectedUserId)
      ? deferredSelectedUserId
      : honestTree.accounts[0].userId;
    const proof = generateInclusionProof(honestTree, validUser);
    const verification = verifyInclusionAndSolvency(proof, deferredOnChainReservesCents);

    return {
      tree: honestTree,
      proof,
      verification,
      effectiveUserId: validUser,
      compromisedNodeIds: [] as string[],
      attackDescription: null as string | null,
    };
  }, [deferredActiveAttack, deferredSelectedUserId, deferredOnChainReservesCents]);

  const r1csReport = useMemo(
    () => analyzeR1csCircuit(deferredR1csUserCount, deferredR1csHashFamily, deferredR1csBitWidth),
    [deferredR1csUserCount, deferredR1csHashFamily, deferredR1csBitWidth]
  );

  const dvpResult = useMemo(() => {
    const base = createDefaultDvpTrade();
    return executeAtomicDvP({
      ...base,
      simulateCashShortfall: deferredDvpFaultMode === "CASH_SHORTFALL",
      simulateBondShortfall: deferredDvpFaultMode === "BOND_SHORTFALL",
    });
  }, [deferredDvpFaultMode]);

  const lcrAssessment = useMemo(() => {
    const safeLiab = Math.max(100_000_000, ledgerState.tree.rootSumCents);
    return computeBaselLcr(
      safeLiab,
      ledgerState.tree.onChainReservesCents,
      deferredRedemptionShockPercent,
      deferredMarketHaircutPercent
    );
  }, [
    ledgerState.tree.rootSumCents,
    ledgerState.tree.onChainReservesCents,
    deferredRedemptionShockPercent,
    deferredMarketHaircutPercent,
  ]);

  const handleSelectUser = (userId: string) => {
    startTransition(() => {
      if (activeAttack === "NegativeBalanceInjection" && userId !== "PHANTOM-NEG-999") {
        setActiveAttack(null);
      }
      setSelectedUserId(userId);
      setReplayStepCount((n) => n + 1);
    });
  };

  const handleTriggerAttack = (attack: FraudAttackType | null) => {
    startTransition(() => {
      setActiveAttack(attack);
      if (attack === "NegativeBalanceInjection") {
        setCameraMode("PROOF_PATH");
      } else if (attack === null && selectedUserId === "PHANTOM-NEG-999") {
        setSelectedUserId(DEFAULT_ACCOUNTS[0].userId);
      }
      setReplayStepCount((n) => n + 1);
    });
  };

  const handleTabChange = (tab: WorkbenchTab) => {
    startTransition(() => {
      setActiveTab(tab);
    });
  };

  const handleReservesChange = (cents: number) => {
    startTransition(() => {
      setOnChainReservesCents(cents);
    });
  };

  const handleR1csUserCountChange = (count: number) => {
    startTransition(() => {
      setR1csUserCount(count);
    });
  };

  const handleR1csHashFamilyChange = (family: HashCircuitFamily) => {
    startTransition(() => {
      setR1csHashFamily(family);
    });
  };

  const handleR1csBitWidthChange = (bits: number) => {
    startTransition(() => {
      setR1csBitWidth(bits);
    });
  };

  const handleDvpFaultModeChange = (mode: DvpFaultMode) => {
    startTransition(() => {
      setDvpFaultMode(mode);
    });
  };

  const handleRedemptionShockChange = (pct: number) => {
    startTransition(() => {
      setRedemptionShockPercent(pct);
    });
  };

  const handleMarketHaircutChange = (pct: number) => {
    startTransition(() => {
      setMarketHaircutPercent(pct);
    });
  };

  const handleTamperEpochChange = (epochNum: number | null) => {
    startTransition(() => {
      setTamperEpochNumber(epochNum);
    });
  };

  const handleSealReplayBundle = async () => {
    const leafIdx = Math.max(
      0,
      DEFAULT_ACCOUNTS.findIndex((a) => a.userId === selectedUserId)
    );
    const nextStep = replayStepCount + 1;
    setReplayStepCount(nextStep);
    try {
      const encoded = await encodeReplayToken({
        appId: "veriflow-zk-ledger",
        seed: REPLAY_SEED,
        stepCount: nextStep,
        params: {
          attack: activeAttack ?? "NONE",
          circuit: r1csHashFamily,
          dvp: dvpFaultMode,
          leafIdx,
          lighting: lightingMode,
          shockPct: redemptionShockPercent,
        },
        events: [
          {
            frame: nextStep * 12,
            action: activeAttack ? "fraud:inject" : "solvency:verify",
            value: leafIdx,
          },
        ],
      });
      if (typeof window !== "undefined") {
        const nextUrl = `${window.location.pathname}?replay=${encoded.token}`;
        window.history.replaceState(null, "", nextUrl);
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText(window.location.href).catch(() => undefined);
        }
      }
      setReplayState({
        status: "SEALED",
        digestShort: shortHash(encoded.digestHex, 8, 6),
        prngHex: encoded.payload.prngCheck,
        detail: "URL + SHA-256 SEALED",
      });
    } catch {
      setReplayState((prev) => ({ ...prev, detail: "WEBCRYPTO UNAVAILABLE" }));
    }
  };

  const activeAttackLabel =
    activeAttack === "NegativeBalanceInjection"
      ? "MAXWELL NEGATIVE-BALANCE (-$42M)"
      : activeAttack === "HiddenLiabilityExclusion"
      ? "HIDDEN $42M LIABILITY OMISSION"
      : activeAttack === "SiblingHashTamper"
      ? "SIBLING SHA-256 TAMPER"
      : activeAttack === "ReserveDeficitFractional"
      ? "FRACTIONAL RESERVE DEFICIT"
      : null;

  const isBreach = !ledgerState.verification.isValid;

  return (
    <div className="app-shell" data-theme={lightingMode}>
      {/* Compact Subterranean Zurich Bullion Vault Masthead */}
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
              className={`docs-launcher-btn mono ${docsOpen ? "active" : ""}`}
              aria-haspopup="dialog"
              aria-expanded={docsOpen}
              onClick={() => {
                setShowShortcuts(false);
                setDocsEverOpened(true);
                setDocsOpen((prev) => !prev);
              }}
              data-testid="project-docs-launcher"
            >
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M3 2.25H10.5L13 4.75V13.75H3V2.25Z"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
                <path
                  d="M5.5 7H10.5M5.5 9.75H10.5M5.5 12H8.5"
                  stroke="currentColor"
                  strokeWidth="1.2"
                />
              </svg>
              <span>{locale === "vi" ? "TÀI LIỆU" : "DOCS & TECH"}</span>
            </button>

            <button
              type="button"
              className={`shortcut-trigger-btn mono ${showShortcuts ? "active" : ""}`}
              aria-expanded={showShortcuts}
              aria-label={
                locale === "vi" ? "Phím tắt Studio (?)" : "Studio Keyboard Shortcuts (?)"
              }
              title={locale === "vi" ? "Phím tắt (?)" : "Keyboard Shortcuts (?)"}
              onClick={() => setShowShortcuts((prev) => !prev)}
            >
              ?
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {/* Persistent Above-the-Fold 3D Bullion Vault Stage (>=66% Width x 604px Height) + Live Command Console */}
        <section className="hero-stage-grid" aria-label="3D Cryptographic Bullion Vault Stage">
          <div className="hero-stage-card ledger-card">
            <Suspense
              fallback={
                <div className="vault-skeleton" role="status" aria-live="polite">
                  <div className="skeleton-bar skeleton-bar-lg" />
                  <div className="mono skeleton-label">{t.loadingVault3d}</div>
                  <div className="skeleton-bar skeleton-bar-md" />
                </div>
              }
            >
              <MerkleVault3D
                tree={ledgerState.tree}
                proof={ledgerState.proof}
                verification={ledgerState.verification}
                selectedUserId={ledgerState.effectiveUserId}
                onSelectUser={handleSelectUser}
                cameraMode={cameraMode}
                onCameraModeChange={setCameraMode}
                lightingMode={lightingMode}
                onToggleLightingMode={() =>
                  startTransition(() =>
                    setLightingMode((prev) => (prev === "obsidian" ? "daylight" : "obsidian"))
                  )
                }
                r1csHashFamily={r1csHashFamily}
                dvpResult={dvpResult}
                compromisedNodeIds={ledgerState.compromisedNodeIds}
                activeAttackLabel={activeAttackLabel}
                isPaused={isScenePaused}
                onTogglePause={() => setIsScenePaused((prev) => !prev)}
                cameraResetSeq={cameraResetSeq}
                onResetCamera={() => {
                  setCameraMode("SOLVENCY");
                  setCameraResetSeq((n) => n + 1);
                }}
                locale={locale}
                docsOpen={docsOpen}
                t={t}
              />
            </Suspense>
          </div>

          {/* Right-Hand Docked Cryptographic Command & Proof Console */}
          <aside className="hero-console-card ledger-card" aria-label="Cryptographic Vault Controls">
            <div className="console-section">
              <div className="console-head-row">
                <span className="card-kicker">
                  {locale === "vi"
                    ? "ĐIỀU KHIỂN KHO MẬT MÃ ZURICH"
                    : "ZURICH BULLION VAULT CONSOLE"}
                </span>
                <span className={`tag ${isBreach ? "tag-crimson" : "tag-forest"}`}>
                  {isBreach ? t.verdictRejected : "GROTH16 · 192 B"}
                </span>
              </div>

              <div className="console-kpi-grid">
                <div className={`console-kpi ${isBreach ? "is-breach" : ""}`}>
                  <span className="console-kpi-label">{t.kpiReservesLabel}</span>
                  <span className="console-kpi-val forest">
                    {formatCompactUsd(ledgerState.tree.onChainReservesCents)}
                  </span>
                  <span className="console-kpi-sub">
                    {ledgerState.verification.reserveRatioPercent.toFixed(2)}% {t.ratioSuffix}
                  </span>
                </div>

                <div className="console-kpi">
                  <span className="console-kpi-label">{t.kpiLiabilitiesLabel}</span>
                  <span className="console-kpi-val">
                    {formatCompactUsd(ledgerState.tree.rootSumCents)}
                  </span>
                  <span className="console-kpi-sub">
                    16 {locale === "vi" ? "định chế" : "leaves"} · {ledgerState.tree.depth}{" "}
                    {t.hopsUnit}
                  </span>
                </div>

                <div className="console-kpi">
                  <span className="console-kpi-label">
                    {locale === "vi" ? "MẠCH R1CS" : "R1CS CIRCUIT"}
                  </span>
                  <span className="console-kpi-val brass">
                    {r1csHashFamily === "Poseidon2" ? "240g" : "27,280g"}
                  </span>
                  <span className="console-kpi-sub">Poseidon2 = 113.67x</span>
                </div>

                <div
                  className={`console-kpi ${
                    !lcrAssessment.isLcrCompliant ? "is-breach" : ""
                  }`}
                >
                  <span className="console-kpi-label">BASEL III LCR</span>
                  <span
                    className={`console-kpi-val ${
                      lcrAssessment.isLcrCompliant ? "forest" : "crimson"
                    }`}
                  >
                    {lcrAssessment.lcrPercent.toFixed(1)}%
                  </span>
                  <span className="console-kpi-sub">
                    {lcrAssessment.isLcrCompliant ? ">= 100.0% OK" : "< 100% BREACH"}
                  </span>
                </div>
              </div>
            </div>

            {/* Direct 3D-Coupled Adversarial Simulator */}
            <div className="console-section">
              <span className="console-group-title">
                {locale === "vi"
                  ? "MÔ PHỎNG TẤN CÔNG SỐ DƯ ÂM (MAXWELL)"
                  : "MAXWELL EXPLOIT & SOLVENCY STRESS"}
              </span>
              <div className="console-btn-grid">
                <button
                  type="button"
                  className={`btn btn-sm ${activeAttack === null ? "btn-forest" : ""}`}
                  onClick={() => handleTriggerAttack(null)}
                >
                  {t.btnHonestLedger}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm btn-crimson ${
                    activeAttack === "NegativeBalanceInjection" ? "active" : ""
                  }`}
                  onClick={() => handleTriggerAttack("NegativeBalanceInjection")}
                  data-testid="maxwell-exploit-simulator-btn"
                >
                  {locale === "vi"
                    ? "MÔ PHỎNG SIMULATOR -$42M"
                    : "SIMULATOR: MAXWELL -$42M"}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm btn-brass ${
                    activeAttack === "HiddenLiabilityExclusion" ? "active" : ""
                  }`}
                  onClick={() => handleTriggerAttack("HiddenLiabilityExclusion")}
                >
                  {t.btnHideLiability}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm btn-brass ${
                    activeAttack === "SiblingHashTamper" ? "active" : ""
                  }`}
                  onClick={() => handleTriggerAttack("SiblingHashTamper")}
                >
                  {t.btnTamperSibling}
                </button>
              </div>
            </div>

            {/* R1CS Gate Engine + ISO 20022 pacs.008 DvP + Basel III LCR Quick Controls */}
            <div className="console-section">
              <span className="console-group-title">
                {locale === "vi"
                  ? "CỔNG R1CS · ISO 20022 PACS.008 · BASEL LCR"
                  : "R1CS GATES · PACS.008 DVP · BASEL LCR"}
              </span>
              <div className="console-btn-grid">
                <button
                  type="button"
                  className={`btn btn-sm ${
                    r1csHashFamily === "Poseidon2" ? "btn-forest" : ""
                  }`}
                  onClick={() => handleR1csHashFamilyChange("Poseidon2")}
                >
                  POSEIDON2 (240G)
                </button>
                <button
                  type="button"
                  className={`btn btn-sm btn-brass ${
                    r1csHashFamily === "Sha256" ? "active" : ""
                  }`}
                  onClick={() => handleR1csHashFamilyChange("Sha256")}
                >
                  SHA-256 (27,280G)
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${
                    dvpFaultMode === "NONE" ? "btn-forest" : ""
                  }`}
                  onClick={() => {
                    startTransition(() => {
                      setDvpFaultMode("NONE");
                      setCameraMode("DVP_ESCROW");
                    });
                  }}
                >
                  {locale === "vi" ? "DVP NGUYÊN TỬ" : "PACS.008 SETTLE"}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm btn-crimson ${
                    dvpFaultMode !== "NONE" ? "active" : ""
                  }`}
                  onClick={() => {
                    startTransition(() => {
                      setDvpFaultMode((prev) =>
                        prev === "CASH_SHORTFALL" ? "NONE" : "CASH_SHORTFALL"
                      );
                      setCameraMode("DVP_ESCROW");
                    });
                  }}
                >
                  {locale === "vi" ? "HOÀN TÁC DVP" : "DVP ROLLBACK"}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${
                    redemptionShockPercent <= 35 ? "btn-forest" : ""
                  }`}
                  onClick={() => {
                    startTransition(() => {
                      setRedemptionShockPercent(35);
                      setMarketHaircutPercent(0);
                    });
                  }}
                >
                  LCR 35% PASS
                </button>
                <button
                  type="button"
                  className={`btn btn-sm btn-crimson ${
                    redemptionShockPercent >= 60 ? "active" : ""
                  }`}
                  onClick={() => {
                    startTransition(() => {
                      setRedemptionShockPercent(60);
                      setMarketHaircutPercent(15);
                    });
                  }}
                >
                  LCR 60% BREACH
                </button>
              </div>
            </div>

            {/* Active Institutional Pedestal Picker & O(log N) Proof Summary */}
            <div className="console-section">
              <label className="console-group-title" htmlFor="hero-pedestal-select">
                {locale === "vi"
                  ? "BỆ ĐỊNH CHẾ ĐANG CHỌN (16 LÁ MUỐI SHA-256)"
                  : "ACTIVE INSTITUTIONAL PEDESTAL (16 SALTED LEAVES)"}
              </label>
              <select
                id="hero-pedestal-select"
                className="field-select"
                value={
                  ledgerState.tree.accounts.some((a) => a.userId === selectedUserId)
                    ? selectedUserId
                    : DEFAULT_ACCOUNTS[0].userId
                }
                onChange={(e) => handleSelectUser(e.target.value)}
              >
                {DEFAULT_ACCOUNTS.map((acct, idx) => (
                  <option key={acct.userId} value={acct.userId}>
                    L0-{idx} · {acct.userId} · {acct.institutionName} (
                    {formatCompactUsd(acct.balanceCents)})
                  </option>
                ))}
              </select>
              <div className="console-proof-readout mono">
                <div>
                  LEAF L0-{ledgerState.proof.leafIndex}:{" "}
                  <strong>{formatUsdFromCents(ledgerState.proof.balanceCents)}</strong> ·{" "}
                  {shortHash(ledgerState.proof.leafHash, 6, 6)}
                </div>
                <div>
                  DVP {dvpResult.isin}: <strong>{dvpResult.status}</strong> (UETR{" "}
                  {dvpResult.uetr.slice(0, 8)})
                </div>
              </div>
            </div>

            {/* Wave 13 Tamper-Evident ?replay= Proof Bundle Codec */}
            <div className="console-section console-replay-box">
              <div className="console-head-row">
                <span className="console-group-title">
                  {locale === "vi" ? "GÓI BẰNG CHỨNG ?REPLAY=" : "DETERMINISTIC ?REPLAY= CODEC"}
                </span>
                <span
                  className={`tag ${
                    replayState.status === "TAMPERED" ? "tag-crimson" : "tag-brass"
                  }`}
                >
                  {replayState.status} · {replayState.prngHex}
                </span>
              </div>
              <div className="console-replay-row">
                <span className="mono console-replay-hash">
                  {replayState.detail}: {replayState.digestShort}
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-forest"
                  onClick={handleSealReplayBundle}
                >
                  {locale === "vi" ? "KÝ ?REPLAY=" : "SEAL ?REPLAY="}
                </button>
              </div>
            </div>
          </aside>
        </section>

        {/* Below-the-Fold Unified Deferred `workbench-deep` Institutional Audit Suite */}
        <section className="deep-workbench-host" aria-label="Deep Cryptographic Audit Modules">
          {showDeepSuite ? (
            <Suspense
              fallback={
                <div className="ledger-card module-skeleton" role="status" aria-live="polite">
                  <div className="skeleton-bar skeleton-bar-lg" />
                  <div className="mono skeleton-label">{t.loadingModule}</div>
                </div>
              }
            >
              <WorkbenchDeepSuite
                activeTab={activeTab}
                onTabChange={handleTabChange}
                tree={ledgerState.tree}
                proof={ledgerState.proof}
                verification={ledgerState.verification}
                selectedUserId={ledgerState.effectiveUserId}
                onSelectUser={handleSelectUser}
                onChainReservesCents={onChainReservesCents}
                onReservesChange={handleReservesChange}
                activeAttack={activeAttack}
                attackDescription={ledgerState.attackDescription}
                onTriggerAttack={handleTriggerAttack}
                r1csUserCount={r1csUserCount}
                onR1csUserCountChange={handleR1csUserCountChange}
                r1csHashFamily={r1csHashFamily}
                onR1csHashFamilyChange={handleR1csHashFamilyChange}
                r1csBitWidth={r1csBitWidth}
                onR1csBitWidthChange={handleR1csBitWidthChange}
                r1csReport={r1csReport}
                dvpFaultMode={dvpFaultMode}
                onDvpFaultModeChange={handleDvpFaultModeChange}
                redemptionShockPercent={redemptionShockPercent}
                onRedemptionShockChange={handleRedemptionShockChange}
                marketHaircutPercent={marketHaircutPercent}
                onMarketHaircutChange={handleMarketHaircutChange}
                tamperEpochNumber={tamperEpochNumber}
                onTamperEpochChange={handleTamperEpochChange}
                locale={locale}
                t={t}
              />
            </Suspense>
          ) : (
            <div className="ledger-card module-skeleton" role="status" aria-live="polite">
              <div className="skeleton-bar skeleton-bar-lg" />
              <div className="mono skeleton-label">{t.loadingModule}</div>
            </div>
          )}
        </section>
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
          aria-modal="true"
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
              <kbd>Ctrl+Wheel</kbd> {locale === "vi" ? "Thu phóng 3D" : "Zoom 3D"}
            </span>
          </div>
        </aside>
      )}

      {docsEverOpened && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer
            isOpen={docsOpen}
            onClose={() => setDocsOpen(false)}
            locale={locale}
            lightingMode={lightingMode}
          />
        </Suspense>
      )}
    </div>
  );
};

export default App;
