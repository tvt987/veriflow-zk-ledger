# VeriFlow ZK-Ledger

[![CI and GitHub Pages Deploy](https://github.com/tvt987/veriflow-zk-ledger/actions/workflows/ci-and-deploy.yml/badge.svg)](https://github.com/tvt987/veriflow-zk-ledger/actions/workflows/ci-and-deploy.yml)
[![Live Audit Desk](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0F4C3A?style=flat-square)](https://tvt987.github.io/veriflow-zk-ledger/)
[![.NET 10](https://img.shields.io/badge/.NET-10.0-141917?style=flat-square)](services/zk-ledger-dotnet/ZkLedger.sln)
[![React 18 + Three.js](https://img.shields.io/badge/Frontend-React%2018%20%2B%20Three.js-B45309?style=flat-square)](web/zk-solvency-desk)
[![OpenAPI 3.1](https://img.shields.io/badge/OpenAPI-3.1.0-0F4C3A?style=flat-square)](openapi/openapi.yaml)

**Zero-Knowledge Proof-of-Solvency (SHA-256 Merkle Sum Tree) & Programmable ISO 20022 DvP Clearing Engine.**

Live Interactive Workbench: **[https://tvt987.github.io/veriflow-zk-ledger/](https://tvt987.github.io/veriflow-zk-ledger/)**

---

## Architecture Overview

VeriFlow ZK-Ledger is a production-grade monorepo pairing a compiled **.NET 10 Minimal API** (`services/zk-ledger-dotnet`) with an exact bit-for-bit **TypeScript FIPS 180-4 SHA-256 browser twin** (`web/zk-solvency-desk/src/engines`). Every cryptographic proof, fraud detection invariant, R1CS circuit metric, and ISO 20022 settlement XML runs live and deterministically with zero server cold-start.

```text
veriflow-zk-ledger/
├── services/zk-ledger-dotnet/          # .NET 10 Clean Architecture solution (TreatWarningsAsErrors)
│   ├── ZkLedger.sln
│   ├── Dockerfile
│   ├── src/ZkLedger.Core/              # SHA-256 Merkle Sum Tree, R1CS Analyzer, ISO 20022 DvP Engine
│   ├── src/ZkLedger.Api/               # Minimal API (/health, /api/v1/solvency/*, /api/v1/r1cs/*, /api/v1/dvp/*)
│   └── tests/ZkLedger.Tests/           # 27 xUnit unit & WebApplicationFactory integration tests
├── web/zk-solvency-desk/               # Zurich Institutional Ivory Daylight React 18 + Three.js Desk
│   └── src/
│       ├── engines/                    # Pure FIPS 180-4 SHA-256 + deterministic TS twin (22 Vitest tests)
│       └── components/                 # Three.js 3D Solvency Vault, SVG Reserve/R1CS Chart, 3 Workbench Tabs
├── openapi/openapi.yaml                # OpenAPI 3.1.0 specification
├── docs/ADR-001-Merkle-Sum-Proof-Of-Solvency.md
└── docker-compose.yml
```

---

## Core Cryptographic & Financial Capabilities

### 1. SHA-256 Merkle Sum Tree (Maxwell / Buterin Proof-of-Solvency)
- **Salted Leaf Commitments**: `H("LEAF|" || salt || "|" || userId || "|" || balanceCents)` coupled with `sum = balanceCents >= 0`.
- **Internal Node Aggregation**: `H("NODE|" || left.hash || "|" || left.sum || "|" || right.hash || "|" || right.sum)` with `sum = left.sum + right.sum`.
- **O(log N) Independent Verification**: Any depositor verifies their exact balance is bound into the Sovereign Root Liability Sum in `ceil(log2 N)` SHA-256 hops without viewing any peer account balance.
- **Adversarial Fraud Detection**: Explicitly detects and localizes:
  - `NEGATIVE_BALANCE_INJECTION` (Greg Maxwell attack inserting a phantom `-$42M` liability leaf)
  - `HIDDEN_LIABILITY_EXCLUSION` (custodian silently shaving `$42M` off a depositor's balance)
  - `SIBLING_HASH_TAMPER` (corrupted intermediate SHA-256 branch digest)
  - `INSOLVENT_RESERVE_DEFICIT` (`OnChainReserves < RootLiabilitySum`)

### 2. Interactive Three.js 3D Cryptographic Solvency Vault
- Morton Z-ordered 5-tier 3D Binary Pyramid (16 institutional leaf pillars -> internal sum octahedra -> Sovereign Root Cube with gyroscopic brass calibration rings).
- Interactive raycast picking on any 3D leaf traces its glowing emerald O(log N) verification beam and Sovereign Brass sibling markers directly to the Root.
- Triggering fraud simulations flips the compromised branch to Fraud Crimson (`#BE123C`) with live `ZK INVARIANT BROKEN` telemetry across `PYRAMID`, `AUDIT PATH`, and `TOP` camera modes.

### 3. Arithmetic R1CS Circuit Inspector & Groth16 / PLONK / STARK Benchmark
- Parameterize depositor scale (`1K` to `10M`), hash gadget (`Poseidon2` vs `SHA-256`), and non-negativity range bit-width (`32`, `64`, `128`).
- Inspect concrete `A * B = C` R1CS gate constraints, witness vector footprints, constant `192 B` Groth16 proofs, universal-SRS `768 B` PLONK proofs, and transparent post-quantum STARK benchmarks.

### 4. Atomic ISO 20022 `pacs.008` DvP Clearing & Signed Audit Attestation
- Model-1 gross simultaneous atomic settlement between Tokenized Sovereign Treasury Bonds (`CH0557778310`, `US912828YV68`, `DE0001102580`) and Wholesale CBDC.
- Enforces ISO 17442 LEI validation, cash/bond sufficiency preconditions, zero-partial-mutation atomic rollback on shortfall, and canonical **ISO 20022 `pacs.008.001.10`** XML output.
- 1-click export of a deterministic SHA-256 sealed **Proof-of-Solvency JSON Attestation Certificate**.

---

## REST API Surface

Full specification: [openapi/openapi.yaml](openapi/openapi.yaml)

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Runtime liveness & epoch metadata |
| `POST` | `/api/v1/solvency/build-tree` | Build deterministic SHA-256 Merkle Sum Tree snapshot |
| `POST` | `/api/v1/solvency/verify-inclusion` | Generate & verify O(log N) depositor inclusion + solvency |
| `POST` | `/api/v1/solvency/simulate-fraud` | Simulate negative-balance, omission, tamper, or reserve deficit attack |
| `POST` | `/api/v1/r1cs/analyze` | Compute R1CS gate counts & Groth16 / PLONK / STARK benchmarks |
| `POST` | `/api/v1/solvency/attestation` | Emit SHA-256 sealed Proof-of-Solvency JSON certificate |
| `POST` | `/api/v1/dvp/settle` | Execute atomic Model-1 DvP swap & emit ISO 20022 `pacs.008` XML |

---

## Quickstart

### .NET 10 Backend & xUnit Suite
```bash
cd services/zk-ledger-dotnet
dotnet test ZkLedger.sln -c Release
dotnet run --project src/ZkLedger.Api
```

### Frontend Workbench & Vitest Suite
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

## Author

**Truong Van Tinh** — Principal Systems Architect & Full-Stack Distributed Systems Engineer  
GitHub: [github.com/tvt987](https://github.com/tvt987)
