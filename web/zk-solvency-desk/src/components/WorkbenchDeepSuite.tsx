import React from "react";
import {
  FraudAttackType,
  HashCircuitFamily,
  InclusionProof,
  MerkleSumTreeSnapshot,
  R1csCircuitReport,
  VerificationReport,
} from "../engines/zkLedgerEngine";
import { Dictionary, Locale } from "../i18n/translations";
import { ReserveProofChart } from "./ReserveProofChart";
import { DvpFaultMode, WorkbenchDvpTab } from "./WorkbenchDvpTab";
import { WorkbenchEpochLcrTab } from "./WorkbenchEpochLcrTab";
import { WorkbenchMerkleTab } from "./WorkbenchMerkleTab";
import { WorkbenchMicaTab } from "./WorkbenchMicaTab";
import { WorkbenchR1csTab } from "./WorkbenchR1csTab";

export type WorkbenchTab = "merkle" | "r1cs" | "dvp" | "epoch" | "mica";

export interface WorkbenchDeepSuiteProps {
  activeTab: WorkbenchTab;
  onTabChange: (tab: WorkbenchTab) => void;
  tree: MerkleSumTreeSnapshot;
  proof: InclusionProof;
  verification: VerificationReport;
  selectedUserId: string;
  onSelectUser: (userId: string) => void;
  onChainReservesCents: number;
  onReservesChange: (cents: number) => void;
  activeAttack: FraudAttackType | null;
  attackDescription: string | null;
  onTriggerAttack: (attack: FraudAttackType | null) => void;
  r1csUserCount: number;
  onR1csUserCountChange: (count: number) => void;
  r1csHashFamily: HashCircuitFamily;
  onR1csHashFamilyChange: (family: HashCircuitFamily) => void;
  r1csBitWidth: number;
  onR1csBitWidthChange: (bits: number) => void;
  r1csReport: R1csCircuitReport;
  dvpFaultMode: DvpFaultMode;
  onDvpFaultModeChange: (mode: DvpFaultMode) => void;
  redemptionShockPercent: number;
  onRedemptionShockChange: (pct: number) => void;
  marketHaircutPercent: number;
  onMarketHaircutChange: (pct: number) => void;
  tamperEpochNumber: number | null;
  onTamperEpochChange: (epochNum: number | null) => void;
  locale: Locale;
  t: Dictionary;
}

export const WorkbenchDeepSuite: React.FC<WorkbenchDeepSuiteProps> = ({
  activeTab,
  onTabChange,
  tree,
  proof,
  verification,
  selectedUserId,
  onSelectUser,
  onChainReservesCents,
  onReservesChange,
  activeAttack,
  attackDescription,
  onTriggerAttack,
  r1csUserCount,
  onR1csUserCountChange,
  r1csHashFamily,
  onR1csHashFamilyChange,
  r1csBitWidth,
  onR1csBitWidthChange,
  r1csReport,
  dvpFaultMode,
  onDvpFaultModeChange,
  redemptionShockPercent,
  onRedemptionShockChange,
  marketHaircutPercent,
  onMarketHaircutChange,
  tamperEpochNumber,
  onTamperEpochChange,
  locale,
  t,
}) => {
  return (
    <div className="deep-suite-stack">
      <nav className="tab-rail" aria-label="Workbench Modules">
        <button
          type="button"
          className={`tab-btn ${activeTab === "merkle" ? "active" : ""}`}
          onClick={() => onTabChange("merkle")}
        >
          <span className="tab-label">{t.tab01Title}</span>
          <span className="tab-code">SHA-256</span>
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "r1cs" ? "active" : ""}`}
          onClick={() => onTabChange("r1cs")}
        >
          <span className="tab-label">{t.tab02Title}</span>
          <span className="tab-code">A * B = C</span>
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "dvp" ? "active" : ""}`}
          onClick={() => onTabChange("dvp")}
        >
          <span className="tab-label">{t.tab03Title}</span>
          <span className="tab-code">PACS.008</span>
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "epoch" ? "active" : ""}`}
          onClick={() => onTabChange("epoch")}
        >
          <span className="tab-label">{t.tab04Title}</span>
          <span className="tab-code">BCBS 238</span>
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "mica" ? "active" : ""}`}
          onClick={() => onTabChange("mica")}
        >
          <span className="tab-label">{t.tab05Title}</span>
          <span className="tab-code">MICA-36</span>
        </button>
      </nav>

      {activeTab === "merkle" && (
        <WorkbenchMerkleTab
          tree={tree}
          proof={proof}
          verification={verification}
          selectedUserId={selectedUserId}
          onSelectUser={onSelectUser}
          onChainReservesCents={onChainReservesCents}
          onReservesChange={onReservesChange}
          activeAttack={activeAttack}
          attackDescription={attackDescription}
          onTriggerAttack={onTriggerAttack}
          t={t}
        />
      )}

      {activeTab === "r1cs" && (
        <WorkbenchR1csTab
          userCount={r1csUserCount}
          onUserCountChange={onR1csUserCountChange}
          hashFamily={r1csHashFamily}
          onHashFamilyChange={onR1csHashFamilyChange}
          rangeBitWidth={r1csBitWidth}
          onRangeBitWidthChange={onR1csBitWidthChange}
          report={r1csReport}
          t={t}
        />
      )}

      {activeTab === "dvp" && (
        <WorkbenchDvpTab
          tree={tree}
          selectedUserId={selectedUserId}
          faultMode={dvpFaultMode}
          onFaultModeChange={onDvpFaultModeChange}
          t={t}
        />
      )}

      {activeTab === "epoch" && (
        <WorkbenchEpochLcrTab
          redemptionShockPercent={redemptionShockPercent}
          onRedemptionShockChange={onRedemptionShockChange}
          marketHaircutPercent={marketHaircutPercent}
          onMarketHaircutChange={onMarketHaircutChange}
          tamperEpochNumber={tamperEpochNumber}
          onTamperEpochChange={onTamperEpochChange}
          latestEpochReservesOverrideCents={activeAttack === null ? onChainReservesCents : null}
          t={t}
          locale={locale}
        />
      )}

      {activeTab === "mica" && (
        <WorkbenchMicaTab
          onChainReservesCents={tree.onChainReservesCents}
          rootLiabilitiesCents={tree.rootSumCents}
          t={t}
          locale={locale}
        />
      )}

      <ReserveProofChart tree={tree} verification={verification} r1cs={r1csReport} t={t} />
    </div>
  );
};

export default WorkbenchDeepSuite;
