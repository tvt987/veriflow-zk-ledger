# VeriFlow ZK-Ledger (v2.0)

[![CI and GitHub Pages Deploy](https://github.com/tvt987/veriflow-zk-ledger/actions/workflows/ci-and-deploy.yml/badge.svg)](https://github.com/tvt987/veriflow-zk-ledger/actions/workflows/ci-and-deploy.yml)
[![Live Audit Desk](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0F4C3A?style=flat-square)](https://tvt987.github.io/veriflow-zk-ledger/)
[![.NET 10](https://img.shields.io/badge/.NET-10.0-141917?style=flat-square)](services/zk-ledger-dotnet/ZkLedger.sln)
[![React 18 + Three.js](https://img.shields.io/badge/Frontend-React%2018%20%2B%20Three.js-B45309?style=flat-square)](web/zk-solvency-desk)
[![OpenAPI 3.1](https://img.shields.io/badge/OpenAPI-3.1.0-0F4C3A?style=flat-square)](openapi/openapi.yaml)

**Zero-Knowledge Proof-of-Solvency (SHA-256 Merkle Sum Tree), Continuous Hash-Chained Multi-Epoch Continuity (`#101..#112`), BCBS 238 Basel III Liquidity Coverage Ratio (LCR) Bank-Run Stress Engine & Programmable ISO 20022 DvP Clearing.**

Live Interactive Workbench (Bilingual `EN / VI`): **[https://tvt987.github.io/veriflow-zk-ledger/](https://tvt987.github.io/veriflow-zk-ledger/)**

---

## Architecture Overview

VeriFlow ZK-Ledger v2.0 is a deterministic institutional monorepo pairing a compiled **.NET 10 Minimal API** (`services/zk-ledger-dotnet`) with a bit-for-bit identical **TypeScript FIPS 180-4 SHA-256 browser twin** (`web/zk-solvency-desk/src/engines`). Every Merkle-Sum proof, multi-epoch hash-chain link, Basel III LCR stress test, R1CS circuit metric, and ISO 20022 settlement XML runs live with zero server cold-start and cross-engine SHA-256 hash parity.

```text
veriflow-zk-ledger/
├── services/zk-ledger-dotnet/          # .NET 10 Clean Architecture solution (TreatWarningsAsErrors)
│   ├── ZkLedger.sln
│   ├── Dockerfile
│   ├── src/ZkLedger.Core/              # SHA-256 Merkle Sum Tree, Epoch Chain & Basel III LCR, R1CS, ISO 20022 DvP
│   ├── src/ZkLedger.Api/               # Minimal API (/health, /api/v1/solvency/*, /api/v1/r1cs/*, /api/v1/dvp/*)
│   └── tests/ZkLedger.Tests/           # 43 xUnit unit & WebApplicationFactory integration tests
├── web/zk-solvency-desk/               # Zurich Institutional Ivory Daylight React 18 + Three.js Desk (EN / VI)
│   └── src/
│       ├── engines/                    # Pure FIPS 180-4 SHA-256 + deterministic TS twin (36 Vitest tests)
│       ├── i18n/                       # Complete EN / VI institutional bilingual dictionary
│       └── components/                 # 3D Solvency Vault, SVG Telemetry, 4 Workbench Tabs
├── openapi/openapi.yaml                # OpenAPI 3.1.0 specification (v2.0.0)
├── docs/
│   ├── ADR-001-Merkle-Sum-Proof-Of-Solvency.md
│   └── ADR-002-Epoch-Hash-Chained-Solvency-And-Basel-LCR.md
└── docker-compose.yml
```

---

## Core Cryptographic & Financial Capabilities

### 1. SHA-256 Merkle Sum Tree (Maxwell / Buterin Proof-of-Solvency)
- **Salted Leaf Commitments**: `H("LEAF|" || salt || "|" || userId || "|" || balanceCents)` coupled with `sum = balanceCents >= 0`.
- **Internal Node Aggregation**: `H("NODE|" || left.hash || "|" || left.sum || "|" || right.hash || "|" || right.sum)` with `sum = left.sum + right.sum`.
- **O(log N) Independent Verification**: Any depositor verifies their exact balance is bound into the Sovereign Root Liability Sum (`61e7c82b...7612e923`) in `ceil(log2 N)` SHA-256 hops without viewing peer balances.
- **Adversarial Fraud Detection**: Explicitly detects and localizes `NEGATIVE_BALANCE_INJECTION`, `HIDDEN_LIABILITY_EXCLUSION`, `SIBLING_HASH_TAMPER`, and `INSOLVENT_RESERVE_DEFICIT`.

### 2. Interactive Three.js 3D Cryptographic Solvency Vault
- Morton Z-ordered 5-tier 3D Binary Pyramid (16 institutional leaf pillars -> internal sum octahedra -> Sovereign Root Cube with gyroscopic brass calibration rings).
- Interactive raycast picking on any 3D leaf traces its glowing emerald O(log N) verification beam and Sovereign Brass sibling markers directly to the Root across `PYRAMID`, `AUDIT PATH`, and `TOP` camera presets.
- Triggering fraud simulations flips the compromised branch to Fraud Crimson (`#BE123C`) with live `ZK INVARIANT BROKEN` telemetry.

### 3. Arithmetic R1CS Circuit Inspector & Groth16 / PLONK / STARK Benchmark
- Parameterize depositor scale (`1K` to `10M`), hash gadget (`Poseidon2` vs `SHA-256`), and non-negativity range bit-width (`32`, `64`, `128`).
- Inspect concrete `A * B = C` R1CS gate constraints, witness vector footprints, constant `192 B` Groth16 proofs, universal-SRS `768 B` PLONK proofs, and transparent post-quantum STARK benchmarks.

### 4. Atomic ISO 20022 `pacs.008` DvP Clearing & Signed Audit Attestation
- Model-1 gross simultaneous atomic settlement between Tokenized Sovereign Treasury Bonds (`CH0557778310`, `US912828YV68`, `DE0001102580`) and Wholesale CBDC.
- Enforces ISO 17442 LEI validation, cash/bond sufficiency preconditions, zero-partial-mutation atomic rollback on shortfall, and canonical **ISO 20022 `pacs.008.001.10`** XML output.
- 1-click export of a deterministic SHA-256 sealed **Proof-of-Solvency JSON Attestation Certificate**.

### 5. Continuous Epoch Solvency Chain (`#101..#112`) & Basel III LCR Stress Engine (New in v2.0)
- **Previous-Root Hash-Chained Continuity**: Links 12 consecutive monthly institutional audit epochs (`Epoch #101 .. #112`) back to Genesis Anchor `#100`, binding Epoch `#112` bit-for-bit to the live Sovereign Merkle Root.
- **Retroactive Liability Erasure Detection**: Injecting a historical `-$25M` erasure into any past epoch (e.g., `Epoch #106`) triggers `RETROACTIVE_MERKLE_TAMPER` and cascades `BROKEN_PREV_HASH_LINK` through `Epoch #112`.
- **BCBS 238 Basel III LCR Bank-Run Simulator**: Models `Level 1` (0% haircut), `Level 2A` (15%), `Level 2B` (50%), and `Non-HQLA Term-Locked` (100% LCR haircut) reserve buckets with statutory 40%/15% Level-2 caps and 75%-capped contractual inflows across `25%–60%` 30-day redemption shocks and `+0%–20%` sovereign bond fire-sale haircuts — exposing when a cryptographically **solvent** (`108.77%`) custodian becomes **Basel III LCR illiquid** (`< 100%`).
- **1-Click Auditor Verification Transcript Export**: Download complete 12-epoch SHA-256 sealed transcripts in **JSON** (`veriflow.epoch-solvency-lcr/v2.0`) or **RFC 4180 CSV**, with instant **Bilingual `EN / VI`** UI toggle.

---

## REST API Surface

Full specification: [openapi/openapi.yaml](openapi/openapi.yaml)

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Runtime liveness, v2.0 metadata & epoch identifier |
| `POST` | `/api/v1/solvency/build-tree` | Build deterministic SHA-256 Merkle Sum Tree snapshot |
| `POST` | `/api/v1/solvency/verify-inclusion` | Generate & verify O(log N) depositor inclusion + solvency |
| `POST` | `/api/v1/solvency/simulate-fraud` | Simulate negative-balance, omission, tamper, or reserve deficit attack |
| `POST` | `/api/v1/solvency/epoch-chain` | Verify 12-epoch hash-chained continuity & run Basel III LCR bank-run stress |
| `POST` | `/api/v1/r1cs/analyze` | Compute R1CS gate counts & Groth16 / PLONK / STARK benchmarks |
| `POST` | `/api/v1/solvency/attestation` | Emit SHA-256 sealed Proof-of-Solvency JSON certificate |
| `POST` | `/api/v1/dvp/settle` | Execute atomic Model-1 DvP swap & emit ISO 20022 `pacs.008` XML |

---

## Quickstart

### .NET 10 Backend & xUnit Suite (43 Tests)
```bash
cd services/zk-ledger-dotnet
dotnet test ZkLedger.sln -c Release
dotnet run --project src/ZkLedger.Api
```

### Frontend Workbench & Vitest Suite (36 Tests)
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

---

## Author

**Truong Van Tinh** — Principal Systems Architect & Full-Stack Distributed Systems Engineer  
GitHub: [github.com/tvt987](https://github.com/tvt987)
