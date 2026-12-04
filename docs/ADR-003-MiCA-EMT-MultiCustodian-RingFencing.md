# ADR-003: EU MiCA Article 36 Multi-Custodian Reserve Ring-Fencing, Counterparty Concentration Caps & OWASP CSP Hardening

- **Status**: Accepted
- **Date**: 2026-12-04
- **Author**: Truong Van Tinh (Principal Systems Architect)
- **Repository**: `veriflow-zk-ledger`
- **Extends**: [ADR-001](ADR-001-Merkle-Sum-Proof-Of-Solvency.md), [ADR-002](ADR-002-Epoch-Hash-Chained-Solvency-And-Basel-LCR.md)

---

## 1. Context & Institutional Threat Model

Following the March 2023 collapse of Silicon Valley Bank — where `$3.3B` of institutional stablecoin cash reserves became temporarily trapped in a single regional credit institution despite 100%+ nominal asset solvency — the European Union enacted **Regulation (EU) 2023/1114 (Markets in Crypto-Assets, MiCA)**.

Proof-of-Solvency ([ADR-001](ADR-001-Merkle-Sum-Proof-Of-Solvency.md)) proves `TotalAssets >= MerkleRootLiabilities`, and Basel III LCR ([ADR-002](ADR-002-Epoch-Hash-Chained-Solvency-And-Basel-LCR.md)) tests 30-day aggregate HQLA liquidity survival. Neither layer alone prevents **single-bank counterparty concentration**, **long-duration sovereign Treasury HTM mismatches**, or **unsegregated commingled custody**.

---

## 2. Architectural Decision

VeriFlow ZK-Ledger v3.0 adds a deterministic dual-engine **EU MiCA Article 36 / 38 / 54 Multi-Custodian Reserve Ring-Fencing Engine** (`MicaReserveEngine.cs` in `.NET 10` and `micaReserveEngine.ts` in TypeScript), paired with **React.lazy code-splitting** and **Strict OWASP Content-Security-Policy (CSP)** hardening.

### 2.1 Statutory EU MiCA Reserve Rules Enforced Deterministically
1. **Credit Institution Safeguarding Floor (MiCA Art. 54(1)(b) & Art. 58)**:
   - **Standard EMT**: `>= 30.00%` of total reserve assets must be safeguarded as cash deposits in segregated accounts at Tier-1 credit institutions.
   - **Significant EMT**: `>= 60.00%` of total reserve assets must be safeguarded in segregated accounts at Tier-1 credit institutions.
2. **Single-Bank Counterparty Concentration Hard Cap (MiCA Art. 36 / EBA Concentration RTS)**:
   - No single credit institution (`Tier1GsibBank`) may hold `> 25.00%` of total reserves (`balanceCents * 10_000 <= totalReserves * 2_500`), explicitly flagging SVB-style `48.00%` single-bank concentration breaches (`SINGLE_BANK_CONCENTRATION_CAP`).
3. **Sovereign T-Bill Weighted Average Maturity Ceiling (MiCA Art. 38 / EBA High-Liquidity RTS)**:
   - Sovereign T-Bill reserve baskets must maintain a Weighted Average Maturity (`WAM`) of **`<= 90.00` calendar days**, preventing long-duration interest-rate mark-to-market losses.
4. **Bankruptcy-Remote Ring-Fencing & 1:1 Merkle Backing (MiCA Art. 36(1)-(2))**:
   - Every custodian vault must hold statutory bankruptcy-remote segregation (`IsRingFenced == true`) and aggregate multi-custodian reserves must cover `>= 100.00%` of the committed SHA-256 Merkle Root liability sum.
5. **Herfindahl-Hirschman Index (`HHI`) Concentration Telemetry**:
   - Quantifies reserve dispersion across all 6 custodians (`sum(share_pct^2)` on a `0..10,000` scale), highlighting concentration surges from `1,806` (ring-fenced) to `2,952` (SVB 48% breach).

### 2.2 Deterministic Minimum-Turnover Auto-Rebalancer
The `ExecuteDeterministicAutoRebalance` algorithm converts any breached portfolio (e.g., SVB 48% concentration + 122.73d T-Bill WAM, or 24% under-banked drift) into a 100% MiCA-compliant ring-fenced allocation with **exact cent conservation (`Sum(DeltaCents) == 0`)**:
1. Rolls all `SovereignTBill` allocations with `MaturityDays > 90` into short-dated `28d` / `56d` sovereign T-Bills.
2. Trims any `Tier1GsibBank` exceeding `22.00%` (maintaining a 300 bps operational safety buffer below the 25% statutory cap) and redistributes across sibling G-SIB banks.
3. Lifts total credit institution deposits to `requiredBankFloor + 300 bps` by drawing proportionally from `OnChainCustodyVault` and `SovereignTBill` buffers while preserving `>= 5%` liquidity retention per non-bank vault.
4. Enforces `IsRingFenced = true` across all vaults and emits an auditable `RebalanceTransferAction[]` ledger bound to a bit-for-bit identical cross-engine SHA-256 `ReserveAttestationSha256`.

### 2.3 Cross-Runtime SHA-256 Parity & Entry Bundle Hardening
- **Zero-Float SHA-256 Preimage**:
  ```text
  MICA36|3.0.0|{custodianLei}|{emtTier}|{totalReservesCents}|{totalLiabilitiesCents}|{bankDepositBps}|{maxSingleBankBps}|{tBillWamBasisDays}|{isCompliant01}|{canonicalCustodians}
  ```
  Guarantees identical 64-character SHA-256 reserve attestations between `.NET 10` (`POST /api/v1/solvency/mica-reserve`) and the browser verifier.
- **Route/Module Code-Splitting (`React.lazy` + `Suspense`)**:
  - Tabs 02 (`WorkbenchR1csTab`), 03 (`WorkbenchDvpTab`), 04 (`WorkbenchEpochLcrTab`), 05 (`WorkbenchMicaTab`), and `MerkleVault3D` (Three.js WebGL) are dynamically split into on-demand chunks with Swiss architectural skeleton loaders, dramatically reducing initial entry JavaScript payload size.
- **Strict OWASP Content-Security-Policy (`index.html`)**:
  - Enforces `default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'` with zero `unsafe-eval`, zero inline scripts, and `strict-origin-when-cross-origin` referrer policy.

---

## 3. Consequences & Trade-offs

- **Positive**:
  - Bridges cryptographic Proof-of-Solvency with concrete EU statutory reserve governance (MiCA Art. 36/38/54/58) in one auditable dual-engine platform.
  - Sub-second first paint with minimal entry bundle while retaining instant tab interactivity and zero CSP violations.
- **Trade-offs**:
  - Live production deployment with real bank accounts would connect `CustodianReserveAllocation` feeds to SWIFT `camt.053` / ISO 20022 end-of-day custody statements and signed on-chain MPC reserve proofs.
