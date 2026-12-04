# ADR-001: Zero-Knowledge Merkle Sum Tree Proof-of-Solvency & Atomic ISO 20022 DvP Clearing

- **Status**: Accepted
- **Date**: 2026-12-04
- **Author**: Truong Van Tinh (Principal Systems Architect)
- **Repository**: `veriflow-zk-ledger`

---

## 1. Context & Threat Model

Post-2022 institutional digital asset custody and wholesale CBDC settlement face two structural trust deficits:

1. **Opaque Liability Attestations (Proof-of-Reserves Without Proof-of-Liabilities)**:
   Publishing on-chain wallet balances alone proves only the asset side of the balance sheet. Without cryptographically binding every depositor's liability into a verifiable commitment, an insolvent custodian can conceal off-book client obligations or borrow flash liquidity for snapshot audits.
2. **Privacy Leakage vs. Negative-Balance Suppression (The Maxwell Attack)**:
   Publishing a plaintext depositor table violates institutional confidentiality (Swiss banking secrecy, GDPR, client trading desks). Conversely, a naive Gregory Maxwell Merkle Sum Tree without non-negativity range enforcement allows an adversarial custodian to insert a phantom leaf with balance `-42,000,000 USD` to artificially depress the Merkle Root Sum below depleted on-chain reserves.
3. **Principal / Herstatt Settlement Risk in Wholesale Markets**:
   Sequentially settling tokenized sovereign treasury bonds and wholesale central bank digital currency (wCBDC) across separate ledgers introduces settlement window exposure if either leg defaults mid-flight.

---

## 2. Architectural Decision

We implement a **deterministic dual-engine cryptographic architecture** pairing a compiled `.NET 10` Minimal API (`services/zk-ledger-dotnet`) with a bit-for-bit identical TypeScript browser verifier (`web/zk-solvency-desk/src/engines`), anchored on three verifiable invariants:

### 2.1 SHA-256 Merkle Sum Tree with Strict Non-Negativity Enforcement
- **Salted Leaf Commitment**:
  ```
  leafHash = SHA256("LEAF|" || accountSalt || "|" || userId || "|" || balanceCents)
  leafSum  = balanceCents, subject to range invariant 0 <= balanceCents < 2^64
  ```
  Salting each leaf prevents dictionary/preimage correlation attacks against institutional balances.
- **Internal Node Aggregation**:
  ```
  parentHash = SHA256("NODE|" || left.hash || "|" || left.sum || "|" || right.hash || "|" || right.sum)
  parentSum  = left.sum + right.sum
  ```
- **O(log N) Client-Side Inclusion & Solvency Verification**:
  Any depositor receives only their own leaf salt/balance plus `ceil(log2 N)` sibling `(hash, sum)` tuples. They independently recompute the Sovereign Root Hash and Root Sum without ever observing any other counterparty's balance, then verify:
  1. `computedRootHash == publishedRootHash`
  2. `computedRootSum == publishedRootSum`
  3. `balanceCents >= 0` AND `sibling.sum >= 0` at every hop (rejects negative-balance injection)
  4. `verifiedOnChainReservesCents >= computedRootSum` (proves 100%+ solvency coverage)

### 2.2 Arithmetic R1CS Circuit Analysis (`A * B = C`)
To eliminate the subtle sibling-sum leakage of raw Merkle Sum Trees at scale (`1K` to `10M` accounts), VeriFlow models full zk-SNARK Proof-of-Solvency circuits enforcing:
- `bitWidth` boolean decomposition gates per leaf (`b_i * (1 - b_i) = 0`) plus linear balance reconstruction (`sum(b_i * 2^i) = balance`), mathematically making negative balances unsatisfiable inside the circuit.
- Comparative trade-off analysis between **Poseidon2** (`240` R1CS gates/merge, ZK-native algebraic S-box) and **SHA-256** (`27,280` R1CS gates/merge, legacy/EVM-compatible) across **Groth16** (192-byte constant proof, ~218k EVM gas), **PLONK** (768-byte universal SRS proof), and **STARK** (transparent post-quantum FRI proofs).

### 2.3 Atomic Model-1 ISO 20022 `pacs.008` DvP Settlement
- Simultaneous gross Delivery-vs-Payment (BIS Model 1) validates ISO 17442 20-character LEIs, buyer wCBDC liquidity, and seller tokenized sovereign bond inventory prior to committing state mutations.
- Any shortfall triggers an atomic `REJECTED_ROLLED_BACK` outcome with zero partial mutations (`PreTradeTotalCash == PostTradeTotalCash` and `PreTradeTotalBonds == PostTradeTotalBonds`), while successful settlements emit canonical **ISO 20022 `pacs.008.001.10`** XML bound to a deterministic UETR and SHA-256 settlement commitment digest.

---

## 3. Dual-Engine Parity Strategy

Rather than mocking cryptographic calculations in the frontend, `web/zk-solvency-desk/src/engines/sha256.ts` implements pure synchronous FIPS 180-4 SHA-256 over UTF-8 byte arrays, matching `System.Security.Cryptography.SHA256.HashData` in `.NET 10`. Both engines share identical preimage delimiters, padding semantics, and institutional seed ledgers so static GitHub Pages deployments execute genuine client-side cryptographic verification with zero server cold-start latency.

---

## 4. Consequences & Trade-offs

- **Positive**:
  - Depositors verify solvency independently in the browser in `O(log N)` operations (`4` hops for 16 institutions; `24` hops for `10,000,000` retail accounts).
  - Negative-balance liability hiding, silent balance shaving, sibling hash tampering, and fractional-reserve deficits are deterministically caught and localized to the exact compromised branch.
  - Zero principal risk in bond-vs-CBDC clearing with standards-compliant ISO 20022 `pacs.008` messaging.
- **Trade-offs**:
  - In production deployments exceeding 1M accounts, full-epoch SNARK witness generation requires GPU multi-scalar multiplication (MSM) or recursive IVC (Nova/Halo2) with Poseidon2 hashing rather than in-circuit SHA-256.
  - Asset-side solvency relies on cryptographic proof of on-chain reserve ownership (signed wallet challenge or custodian MPC attestation) synchronized to the same ledger snapshot epoch.
