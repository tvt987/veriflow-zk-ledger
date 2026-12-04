# ADR-002: Continuous Hash-Chained Multi-Epoch Proof-of-Solvency & Basel III Liquidity Coverage Ratio (LCR)

- **Status**: Accepted
- **Date**: 2026-12-04
- **Author**: Truong Van Tinh (Principal Systems Architect)
- **Repository**: `veriflow-zk-ledger`
- **Supersedes / Extends**: [ADR-001: Merkle Sum Tree Proof-of-Solvency](ADR-001-Merkle-Sum-Proof-Of-Solvency.md)

---

## 1. Context & Architectural Gaps in Point-in-Time Solvency

While [ADR-001](ADR-001-Merkle-Sum-Proof-Of-Solvency.md) establishes cryptographic Proof-of-Solvency for a single audit epoch (`Assets >= MerkleRootLiabilitySum`), real-world institutional banking collapses (including FTX 2022 and Silicon Valley Bank 2023) expose two orthogonal failure modes that a single-snapshot Merkle Sum Tree cannot detect:

1. **Retroactive Liability Erasure & Historical Window-Dressing**:
   If each audit epoch's Merkle Root is published independently without cryptographic linkage to prior epochs, a compromised custodian or collusion with an auditor could retroactively revise historical audit transcripts (e.g., erasing `$25M` of liabilities from `Epoch #106`) to hide an earlier fractional-reserve drawdown or regulatory breach.
2. **Solvency vs. 30-Day Liquidity Mismatch (Solvent != Liquid)**:
   An institutional custodian can hold `108.77%` total reserves (`$524.80M` assets vs `$482.50M` liabilities) and pass cryptographic Proof-of-Solvency — yet suffer catastrophic failure during a 30-day wholesale bank run if a large fraction of custody reserves is held in **term-locked, illiquid, or duration-exposed instruments** that cannot satisfy immediate redemptions without fire-sale losses.

---

## 2. Architectural Decision

VeriFlow ZK-Ledger v2.0 introduces a deterministic dual-engine **Continuous Epoch Solvency & Basel III LCR Engine** implemented bit-for-bit identically in `.NET 10` (`EpochSolvencyEngine.cs`) and TypeScript (`epochSolvencyEngine.ts`):

### 2.1 Previous-Root Hash-Chained Multi-Epoch Continuity (`Epoch #101 .. #112`)
Every monthly institutional audit epoch `n in [101..112]` builds a complete 16-institution SHA-256 Merkle Sum Tree and commits an irreversible hash-chain digest linking back to an immutable Genesis Anchor (`Epoch #100`):

```text
genesisAnchorHash = SHA256("GENESIS|VERIFLOW-ZK-LEDGER|" || custodianLEI || "|EPOCH-100")

chainHash[n] = SHA256(
  "EPOCH|" || epochNumber || "|" || epochId || "|" || timestampUtc || "|" ||
  previousChainHash || "|" || merkleRootHash || "|" ||
  totalLiabilitiesCents || "|" || onChainReservesCents || "|" || totalEligibleHqlaCents
)
```

- **Epoch `#112` Live Binding**: Epoch `#112` lands identically on the live Sovereign Merkle Root (`61e7c82b8a5bd5bd5bb3ba0831c16a4166c85dd7685eaafe9c04f27e7612e923`), linking all 12 historical periods directly into the live 3D Solvency Vault.
- **Avalanche Retroactive Tamper Detection**: Attempting to shave liabilities from any historical epoch `#k` (e.g., `-$25M` at `Epoch #106`) alters `merkleRootHash[k]` and `recomputedChainHash[k]`, flagging `Epoch #k` with `RETROACTIVE_MERKLE_TAMPER` and immediately cascading `BROKEN_PREV_HASH_LINK` across every downstream epoch `#k+1 .. #112`.

### 2.2 Basel III Liquidity Coverage Ratio (BCBS 238) Stress Simulator
We apply the Basel Committee on Banking Supervision (BCBS 238) 30-day liquidity standard to every epoch's custody balance sheet:

$$\text{LCR} = \frac{\text{Stock of Eligible HQLA}}{\text{Total Net Cash Outflows over 30 Calendar Days}} \ge 100\%$$

#### Custody Reserve Liquidity Buckets & Statutory Haircuts
| Liquidity Tier | Reserve Allocation | Statutory Haircut | Market Stress Elasticity | Regulatory Eligibility |
| :--- | :---: | :---: | :--- | :--- |
| **Level 1 HQLA** | `28%` | `0%` | `0.25x` duration shock | Central Bank wCBDC & AAA Sovereign T-Bills |
| **Level 2A HQLA** | `16%` | `15%` | `1.00x` market haircut | AA Sovereign / Agency Covered Bonds |
| **Level 2B HQLA** | `8%` | `50%` | `1.00x` market haircut | IG Corporate & Tokenized Repo Notes |
| **Non-HQLA Term** | `48%` | `100%` | `0%` HQLA credit | 90-day Locked Repo / Sovereign Term Loans |

- **BCBS 238 Composition Caps**: Enforced via exact integer arithmetic in both engines:
  - `Level 2B <= 15%` of total HQLA (`L2B <= (15/85) * (L1 + L2A)`)
  - `Level 2A + Level 2B <= 40%` of total HQLA (`L2 <= (2/3) * L1`)
- **30-Day Bank-Run Net Cash Outflows (`25%` to `60%` Redemption Shock)**:
  - `Gross30dOutflows = floor(TotalLiabilities * RedemptionShockPercent / 100)`
  - `ContractualInflows = min(4% * TotalLiabilities, 75% * Gross30dOutflows)` (strictly enforcing the Basel III 75% inflow cap)
  - `Net30dOutflows = max(1, Gross30dOutflows - ContractualInflows)`
- **Diagnostic Verdicts**:
  - `LCR >= 115%` -> `LCR_COMPLIANT`
  - `100% <= LCR < 115%` -> `LCR_WATCH_BUFFER`
  - `LCR < 100%` -> `LCR_BREACH_ILLIQUID` (explicitly isolating the SVB-style `SOLVENT_BUT_LCR_ILLIQUID` regime at `55%–60%` redemptions while Solvency remains `108.77%`)

### 2.3 Exact Cross-Engine Integer Parity & Auditor Transcript Export
- All cent calculations use exact integer division (`checked(a * b / 10_000L)` in C# and `Math.trunc((a * b) / 10_000)` in TypeScript; max intermediate product `< 6e14 < 2^53 - 1`), guaranteeing zero floating-point drift.
- All SHA-256 chain hashes and the overall `TranscriptSealSha256` hash ONLY exact integer cent values and hex digests — never formatted floating-point strings — ensuring bit-for-bit identical 64-char digests between `.NET 10` (`POST /api/v1/solvency/epoch-chain`) and the browser verifier.
- Auditors can export the full 12-epoch verification transcript in **1-click JSON** (schema `veriflow.epoch-solvency-lcr/v2.0`) or **RFC 4180 CSV** for independent downstream verification.

---

## 3. Consequences & Trade-offs

- **Positive**:
  - Eliminates retroactive audit tampering via `O(E)` hash-chain verification anchored to Genesis `#100`.
  - Surfaces the critical distinction between cryptographic solvency (`Assets >= Liabilities`) and Basel III 30-day liquidity survival (`HQLA >= Net30dOutflows`) under bank-run contagion (`25%–60%`) and sovereign bond fire-sale haircuts (`0%–20%`).
  - Zero runtime dependencies added; clean `manualChunks` Vite splitting maintained.
- **Trade-offs**:
  - In live central-bank / custodian deployments, `chainHash[n]` should additionally be anchored on an append-only public consensus layer (e.g., Ethereum L1 calldata or BIS public transparency log) to prevent an adversary from rewriting the entire chain from Genesis `#100` simultaneously.
