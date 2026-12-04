import React from "react";
import {
  FraudAttackType,
  InclusionProof,
  MerkleSumTreeSnapshot,
  VerificationReport,
  formatCompactUsd,
  formatUsdFromCents,
  shortHash,
} from "../engines/zkLedgerEngine";
import { MerkleVault3D, VaultCameraMode } from "./MerkleVault3D";

interface WorkbenchMerkleTabProps {
  tree: MerkleSumTreeSnapshot;
  proof: InclusionProof;
  verification: VerificationReport;
  selectedUserId: string;
  onSelectUser: (userId: string) => void;
  onChainReservesCents: number;
  onReservesChange: (cents: number) => void;
  activeAttack: FraudAttackType | null;
  attackDescription: string | null;
  compromisedNodeIds: readonly string[];
  onTriggerAttack: (attack: FraudAttackType | null) => void;
  cameraMode: VaultCameraMode;
  onCameraModeChange: (mode: VaultCameraMode) => void;
}

export const WorkbenchMerkleTab: React.FC<WorkbenchMerkleTabProps> = ({
  tree,
  proof,
  verification,
  selectedUserId,
  onSelectUser,
  onChainReservesCents,
  onReservesChange,
  activeAttack,
  attackDescription,
  compromisedNodeIds,
  onTriggerAttack,
  cameraMode,
  onCameraModeChange,
}) => {
  const activeAttackLabel =
    activeAttack === "NegativeBalanceInjection"
      ? "NEGATIVE-BALANCE INJECTION (-$42M)"
      : activeAttack === "HiddenLiabilityExclusion"
      ? "HIDDEN $42M LIABILITY OMISSION"
      : activeAttack === "SiblingHashTamper"
      ? "SIBLING SHA-256 TAMPER"
      : activeAttack === "ReserveDeficitFractional"
      ? "FRACTIONAL RESERVE DEFICIT"
      : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* Primary 3D Solvency Vault Card */}
      <div className="ledger-card">
        <div className="fraud-toolbar">
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span className="toolbar-label">ADVERSARIAL FRAUD &amp; SOLVENCY STRESS SIMULATOR</span>
            <span className="mono" style={{ fontSize: 11, color: "var(--ink-muted)" }}>
              Test Maxwell / Buterin Proof-of-Solvency invariants against real cryptographic tampering
            </span>
          </div>
          <div className="btn-row">
            <button
              type="button"
              className={`btn btn-sm ${activeAttack === null ? "btn-forest" : ""}`}
              onClick={() => onTriggerAttack(null)}
            >
              HONEST LEDGER
            </button>
            <button
              type="button"
              className={`btn btn-sm btn-crimson ${activeAttack === "NegativeBalanceInjection" ? "active" : ""}`}
              onClick={() => onTriggerAttack("NegativeBalanceInjection")}
            >
              INJECT NEGATIVE-BALANCE FRAUD
            </button>
            <button
              type="button"
              className={`btn btn-sm btn-crimson ${activeAttack === "HiddenLiabilityExclusion" ? "active" : ""}`}
              onClick={() => onTriggerAttack("HiddenLiabilityExclusion")}
            >
              HIDE $42M LIABILITY
            </button>
            <button
              type="button"
              className={`btn btn-sm btn-brass ${activeAttack === "SiblingHashTamper" ? "active" : ""}`}
              onClick={() => onTriggerAttack("SiblingHashTamper")}
            >
              TAMPER SIBLING HASH
            </button>
            <button
              type="button"
              className={`btn btn-sm btn-brass ${activeAttack === "ReserveDeficitFractional" ? "active" : ""}`}
              onClick={() => onTriggerAttack("ReserveDeficitFractional")}
            >
              RESERVE DEFICIT (-$42M)
            </button>
          </div>
        </div>

        <div className="slider-row">
          <span className="toolbar-label" style={{ minWidth: 210 }}>
            VERIFIED ON-CHAIN CUSTODY RESERVES
          </span>
          <input
            type="range"
            min={42_000_000_000}
            max={60_000_000_000}
            step={250_000_000}
            value={onChainReservesCents}
            disabled={activeAttack !== null}
            onChange={(e) => onReservesChange(Number(e.target.value))}
            aria-label="Adjust Verified On-Chain Custody Reserves"
          />
          <span className="mono" style={{ fontWeight: 700, fontSize: 13, minWidth: 145, textAlign: "right" }}>
            {formatUsdFromCents(tree.onChainReservesCents)}
          </span>
          <span className={`tag ${verification.isSolvent && verification.isValid ? "tag-forest" : "tag-crimson"}`}>
            {verification.reserveRatioPercent.toFixed(2)}% RATIO
          </span>
        </div>

        <MerkleVault3D
          tree={tree}
          proof={proof}
          verification={verification}
          selectedUserId={selectedUserId}
          onSelectUser={onSelectUser}
          cameraMode={cameraMode}
          onCameraModeChange={onCameraModeChange}
          compromisedNodeIds={compromisedNodeIds}
          activeAttackLabel={activeAttackLabel}
        />
      </div>

      {/* Lower Split: Institutional Depositor Ledger + O(log N) Cryptographic Proof Trace */}
      <div className="split-grid-main">
        {/* Left: Depositor Liability Ledger */}
        <div className="ledger-card">
          <div className="card-header">
            <div className="card-title-wrap">
              <span className="card-kicker">INSTITUTIONAL LIABILITY LEAF REGISTER // {tree.epochId}</span>
              <h2 className="card-title">Depositor Accounts ({tree.realAccountCount} Active Leaves)</h2>
            </div>
            <span className="tag">SELECT ROW TO AUDIT PROOF</span>
          </div>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>LEAF</th>
                  <th>DEPOSITOR ID</th>
                  <th>INSTITUTION</th>
                  <th>JUR</th>
                  <th className="num-col">COMMITTED BALANCE</th>
                  <th>LEAF SHA-256</th>
                </tr>
              </thead>
              <tbody>
                {tree.accounts.map((acct, idx) => {
                  const leafNode = tree.levels[0][idx];
                  const isSelected = acct.userId === selectedUserId;
                  const isTampered = leafNode?.isTampered || acct.balanceCents < 0;
                  return (
                    <tr
                      key={acct.userId}
                      className={`clickable ${
                        isTampered ? "tampered-row" : isSelected ? "selected-row" : ""
                      }`}
                      onClick={() => onSelectUser(acct.userId)}
                    >
                      <td className="mono" style={{ fontSize: 11, color: "var(--ink-muted)" }}>
                        L0-{idx}
                      </td>
                      <td className="mono" style={{ fontWeight: 700, fontSize: 11 }}>
                        {acct.userId}
                      </td>
                      <td style={{ fontSize: 12, fontWeight: isSelected ? 700 : 500 }}>
                        {acct.institutionName}
                      </td>
                      <td className="mono" style={{ fontSize: 11 }}>
                        {acct.jurisdiction}
                      </td>
                      <td
                        className="num-col"
                        style={{
                          fontWeight: 700,
                          color: acct.balanceCents < 0 ? "var(--crimson)" : "var(--ink-primary)",
                        }}
                      >
                        {formatUsdFromCents(acct.balanceCents)}
                      </td>
                      <td className="mono" style={{ fontSize: 11, color: "var(--ink-secondary)" }}>
                        {leafNode ? shortHash(leafNode.hash, 8, 6) : "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Independent O(log N) Cryptographic Verification Trace */}
        <div className="ledger-card">
          <div className="card-header">
            <div className="card-title-wrap">
              <span className="card-kicker">CLIENT-SIDE SHA-256 VERIFIER // ZERO-KNOWLEDGE PRIVACY</span>
              <h2 className="card-title">O(log N) Inclusion Proof Trace: {proof.userId}</h2>
            </div>
            <span className={`tag ${verification.isValid ? "tag-forest" : "tag-crimson"}`}>
              {verification.statusCode}
            </span>
          </div>

          <div className="card-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className={`alert-box ${verification.isValid ? "" : "breach"}`}>
              <span className="alert-box-title">
                {verification.isValid ? "[OK] CRYPTOGRAPHIC SOLVENCY VERIFIED" : "[BREACH] " + verification.statusCode}
              </span>
              <span>{attackDescription ?? verification.summary}</span>
            </div>

            <div className="proof-step-list">
              {/* Leaf Commitment */}
              <div className={`proof-step ${proof.balanceCents >= 0 ? "step-ok" : "step-fail"}`}>
                <div className="proof-step-head">
                  <span>STEP 0 // LEAF COMMITMENT (L0-{proof.leafIndex})</span>
                  <span className={`tag ${proof.balanceCents >= 0 ? "tag-forest" : "tag-crimson"}`}>
                    {proof.balanceCents >= 0 ? "RANGE >= 0 OK" : "NEGATIVE RANGE VIOLATION"}
                  </span>
                </div>
                <div className="proof-kv-grid">
                  <div>DEPOSITOR: {proof.userId}</div>
                  <div>BALANCE: {formatUsdFromCents(proof.balanceCents)}</div>
                  <div>SALT: {proof.accountSalt}</div>
                  <div>DIGEST: {shortHash(proof.leafHash, 10, 6)}</div>
                </div>
              </div>

              {/* O(log N) Merkle-Sum Hops */}
              {verification.steps.map((step, i) => (
                <div
                  key={step.level}
                  className={`proof-step ${step.rangeValid && !verification.hasHashMismatch ? "step-ok" : "step-fail"}`}
                >
                  <div className="proof-step-head">
                    <span>
                      HOP {i + 1} // L{step.level} &rarr; L{step.level + 1} (SIBLING ON {step.direction.toUpperCase()})
                    </span>
                    <span className={`tag ${step.rangeValid ? "tag-brass" : "tag-crimson"}`}>
                      {step.rangeValid ? "SUM + HASH MERGE" : "RANGE BREACH"}
                    </span>
                  </div>
                  <div className="proof-kv-grid">
                    <div>NODE SUM: {formatCompactUsd(step.currentSumCents)}</div>
                    <div>SIBLING SUM: {formatCompactUsd(step.siblingSumCents)}</div>
                    <div>SIBLING HASH: {shortHash(step.siblingHash, 8, 6)}</div>
                    <div>PARENT SUM: {formatCompactUsd(step.parentSumCents)}</div>
                  </div>
                  <div className="mono" style={{ fontSize: 10, color: "var(--ink-muted)" }}>
                    PARENT SHA-256: {step.parentHash}
                  </div>
                </div>
              ))}

              {/* Final Sovereign Root Equality */}
              <div className={`proof-step ${verification.isValid ? "step-ok" : "step-fail"}`}>
                <div className="proof-step-head">
                  <span>FINAL ASSERTION // SOVEREIGN ROOT &amp; RESERVE INEQUALITY</span>
                  <span className={`tag ${verification.isValid ? "tag-forest" : "tag-crimson"}`}>
                    {verification.isValid ? "PASS" : "REJECTED"}
                  </span>
                </div>
                <div className="mono" style={{ fontSize: 10, display: "flex", flexDirection: "column", gap: 3 }}>
                  <div>PUBLISHED ROOT : {proof.expectedRootHash}</div>
                  <div>COMPUTED ROOT  : {verification.computedRootHash}</div>
                  <div>
                    RESERVE CHECK  : {formatUsdFromCents(verification.onChainReservesCents)}{" "}
                    {verification.isSolvent ? ">=" : "<"}{" "}
                    {formatUsdFromCents(verification.computedRootSumCents)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
