# VeriFlow ZK-Ledger (v3.0)

[![CI and GitHub Pages Deploy](https://github.com/tvt987/veriflow-zk-ledger/actions/workflows/ci-and-deploy.yml/badge.svg)](https://github.com/tvt987/veriflow-zk-ledger/actions/workflows/ci-and-deploy.yml)
[![Live Audit Desk](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0F4C3A?style=flat-square)](https://tvt987.github.io/veriflow-zk-ledger/)
[![.NET 10](https://img.shields.io/badge/.NET-10.0-141917?style=flat-square)](services/zk-ledger-dotnet/ZkLedger.sln)
[![React 18 + Three.js](https://img.shields.io/badge/Frontend-React%2018%20%2B%20Three.js-B45309?style=flat-square)](web/zk-solvency-desk)
[![OpenAPI 3.1](https://img.shields.io/badge/OpenAPI-3.1.0-0F4C3A?style=flat-square)](openapi/openapi.yaml)
[![OWASP Strict CSP](https://img.shields.io/badge/Security-Strict%20OWASP%20CSP-0F4C3A?style=flat-square)](web/zk-solvency-desk/index.html)

**Zero-Knowledge Proof-of-Solvency (SHA-256 Merkle Sum Tree), Continuous Hash-Chained Multi-Epoch Continuity (`#101..#112`), BCBS 238 Basel III LCR Bank-Run Stress Engine, EU MiCA Article 36 Multi-Custodian Reserve Ring-Fencing & Programmable ISO 20022 DvP Clearing.**

Live Interactive Workbench (Bilingual `EN / VI`): **[https://tvt987.github.io/veriflow-zk-ledger/](https://tvt987.github.io/veriflow-zk-ledger/)**

---

## Architecture Overview

VeriFlow ZK-Ledger v3.0 pairs a compiled **.NET 10 Minimal API** (`services/zk-ledger-dotnet`) with a bit-for-bit identical **TypeScript FIPS 180-4 SHA-256 browser twin** (`web/zk-solvency-desk/src/engines`). Every Merkle-Sum proof, multi-epoch hash chain, Basel III LCR stress test, EU MiCA Art. 36 reserve ring-fence check, R1CS circuit metric, and ISO 20022 settlement XML runs deterministically with cross-runtime SHA-256 hash parity, `React.lazy` route/module code-splitting (`59.57 kB` initial entry JS), and a **Strict OWASP Content-Security-Policy** (`zero unsafe-eval`, `zero inline scripts`).

```text
veriflow-zk-ledger/
├── services/zk-ledger-dotnet/          # .NET 10 Clean Architecture solution (TreatWarningsAsErrors)
│   ├── ZkLedger.sln
│   ├── Dockerfile
│   ├── src/ZkLedger.Core/              # Merkle Sum Tree, Epoch Chain & Basel III LCR, EU MiCA Art. 36, R1CS, ISO 20022 DvP
│   ├── src/ZkLedger.Api/               # Minimal API (/health, /api/v1/solvency/*, /api/v1/r1cs/*, /api/v1/dvp/*)
│   └── tests/ZkLedger.Tests/           # 60 xUnit unit & WebApplicationFactory integration tests
├── web/zk-solvency-desk/               # Zurich Institutional Ivory Daylight React 18 + Three.js Desk (EN / VI, Strict CSP)
│   └── src/
│       ├── engines/                    # Pure FIPS 180-4 SHA-256 + deterministic TS twins (50 Vitest tests)
│       ├── i18n/                       # Complete EN / VI institutional bilingual dictionary
│       └── components/                 # React.lazy 3D Solvency Vault, SVG Telemetry, 5 Workbench Tabs
├── openapi/openapi.yaml                # OpenAPI 3.1.0 specification (v3.0.0)
├── docs/
│   ├── ADR-001-Merkle-Sum-Proof-Of-Solvency.md
│   ├── ADR-002-Epoch-Hash-Chained-Solvency-And-Basel-LCR.md
│   └── ADR-003-MiCA-EMT-MultiCustodian-RingFencing.md
└── docker-compose.yml
```

---

## Core Cryptographic & Regulatory Capabilities

### 1. SHA-256 Merkle Sum Tree (Maxwell / Buterin Proof-of-Solvency)
- **Salted Leaf Commitments**: `H("LEAF|" || salt || "|" || userId || "|" || balanceCents)` coupled with `sum = balanceCents >= 0`.
- **Internal Node Aggregation**: `H("NODE|" || left.hash || "|" || left.sum || "|" || right.hash || "|" || right.sum)` with `sum = left.sum + right.sum`.
- **O(log N) Independent Verification**: Any depositor verifies their exact balance into the Sovereign Root (`61e7c82b...7612e923`) in `ceil(log2 N)` SHA-256 hops without viewing peer balances.
- **Adversarial Fraud Detection**: Localizes `NEGATIVE_BALANCE_INJECTION`, `HIDDEN_LIABILITY_EXCLUSION`, `SIBLING_HASH_TAMPER`, and `INSOLVENT_RESERVE_DEFICIT`.

### 2. Lazy-Loaded Three.js 3D Cryptographic Solvency Vault
- Morton Z-ordered 5-tier 3D Binary Pyramid (16 institutional leaf pillars -> internal sum octahedra -> Sovereign Root Cube with gyroscopic brass calibration rings).
- Dynamically loaded via `React.lazy` + `Suspense` with Swiss architectural skeleton loaders, interactive raycast picking, and `PYRAMID` / `AUDIT PATH` / `TOP` camera presets.

### 3. Arithmetic R1CS Circuit Inspector & Groth16 / PLONK / STARK Benchmark
- Parameterize depositor scale (`1K` to `10M`), hash gadget (`Poseidon2` vs `SHA-256`), and non-negativity range bit-width (`32`, `64`, `128`).
- Inspect concrete `A * B = C` R1CS gate constraints, witness vector footprints, constant `192 B` Groth16 proofs, `768 B` PLONK proofs, and transparent post-quantum STARK benchmarks.

### 4. Atomic ISO 20022 `pacs.008` DvP Clearing & Signed Audit Attestation
- Model-1 gross simultaneous atomic settlement between Tokenized Sovereign Treasury Bonds (`CH0557778310`, `US912828YV68`, `DE0001102580`) and Wholesale CBDC with zero-partial-mutation rollback and canonical **ISO 20022 `pacs.008.001.10`** XML output.

### 5. Continuous Epoch Solvency Chain (`#101..#112`) & Basel III LCR Stress Engine
- **Previous-Root Hash-Chained Continuity**: Links 12 consecutive monthly institutional audit epochs (`Epoch #101 .. #112`) back to Genesis Anchor `#100`, detecting retroactive `-$25M` historical liability erasure via cascading `BROKEN_PREV_HASH_LINK` avalanche.
- **BCBS 238 Basel III LCR Bank-Run Simulator**: Models `Level 1`, `Level 2A`, `Level 2B`, and `Non-HQLA Term-Locked` buckets with statutory 40%/15% Level-2 caps across `25%–60%` redemption shocks and `+0%–20%` market haircuts, plus 1-click JSON & CSV transcript export.

### 6. EU MiCA Article 36 Multi-Custodian Reserve Ring-Fencing & Concentration Risk (New in v3.0)
- Audits multi-custodian backing across Tier-1 G-SIB Banks (`UBS-CH-01`, `DBK-DE-02`, `BNP-FR-03`), Sovereign T-Bills (`SNB-TBILL-04`, `UST-TBILL-05`), and On-Chain MPC Vaults (`SDX-VAULT-06`) against Regulation (EU) 2023/1114:
  - **Credit Institution Safeguarding Floor**: `>= 30%` Standard EMT / `>= 60%` Significant EMT
  - **Single-Bank Counterparty Concentration Cap**: `<= 25%` per bank (anti-SVB cap) + Herfindahl-Hirschman Index (`HHI`)
  - **Sovereign T-Bill Duration Cap**: Weighted Average Maturity (`WAM`) `<= 90` calendar days
  - **Statutory Ring-Fencing & 1:1 Merkle Backing**: 100% bankruptcy-remote segregation
- **1-Click Stress & Auto-Rebalance**: Simulate an **SVB-Style 48% Single-Bank Concentration Breach (+ 122.73d WAM mismatch)** or **24% Under-Banked Drift**, then execute **Deterministic Penny-Conserving Auto-Rebalance** back to 100% MiCA compliance with bit-for-bit `.NET 10` / TypeScript SHA-256 reserve-attestation parity and JSON/CSV export.

---

## REST API Surface

Full specification: [openapi/openapi.yaml](openapi/openapi.yaml) (`v3.0.0`)

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Runtime liveness, v3.0 metadata & epoch identifier |
| `POST` | `/api/v1/solvency/build-tree` | Build deterministic SHA-256 Merkle Sum Tree snapshot |
| `POST` | `/api/v1/solvency/verify-inclusion` | Generate & verify O(log N) depositor inclusion + solvency |
| `POST` | `/api/v1/solvency/simulate-fraud` | Simulate negative-balance, omission, tamper, or reserve deficit attack |
| `POST` | `/api/v1/solvency/epoch-chain` | Verify 12-epoch hash-chained continuity & run Basel III LCR bank-run stress |
| `POST` | `/api/v1/solvency/mica-reserve` | Audit EU MiCA Art. 36/38/54 ring-fencing, simulate SVB breach & auto-rebalance |
| `POST` | `/api/v1/r1cs/analyze` | Compute R1CS gate counts & Groth16 / PLONK / STARK benchmarks |
| `POST` | `/api/v1/solvency/attestation` | Emit SHA-256 sealed Proof-of-Solvency JSON certificate |
| `POST` | `/api/v1/dvp/settle` | Execute atomic Model-1 DvP swap & emit ISO 20022 `pacs.008` XML |

---

## Quickstart

### .NET 10 Backend & xUnit Suite (60 Tests)
```bash
cd services/zk-ledger-dotnet
dotnet test ZkLedger.sln -c Release
dotnet run --project src/ZkLedger.Api
```

### Frontend Workbench & Vitest Suite (50 Tests)
```bash
cd web/zk-solvency-desk
npm ci
npm test
npm run dev
```

### Docker Compose
```bash
docker compose up --build
curl http://localhost:8080/health
```

---

## Architecture Decision Records

- [ADR-001: Zero-Knowledge Merkle Sum Tree Proof-of-Solvency & Atomic ISO 20022 DvP Clearing](docs/ADR-001-Merkle-Sum-Proof-Of-Solvency.md)
- [ADR-002: Continuous Hash-Chained Multi-Epoch Proof-of-Solvency & Basel III Liquidity Coverage Ratio (LCR)](docs/ADR-002-Epoch-Hash-Chained-Solvency-And-Basel-LCR.md)
- [ADR-003: EU MiCA Article 36 Multi-Custodian Reserve Ring-Fencing, Counterparty Concentration Caps & OWASP CSP Hardening](docs/ADR-003-MiCA-EMT-MultiCustodian-RingFencing.md)

---

## Author

**Truong Van Tinh** — Principal Systems Architect & Full-Stack Distributed Systems Engineer  
GitHub: [github.com/tvt987](https://github.com/tvt987)
