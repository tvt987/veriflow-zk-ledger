# 03 - Công Nghệ Bên Trong / Tech Stack & Architecture

> Phân tích kiến trúc hệ thống, phiên bản công nghệ thực tế, đồ họa WebGL2/Three.js, chiến lược chống giật lag 60 FPS trên cả GPU và SwiftShader, và các lớp phòng thủ bảo mật OWASP của **VeriFlow ZK-Ledger v3.0.0**.

---

## 1. Danh Mục Công Nghệ Thực Tế / Exact Tech Stack & Versions

### Frontend (`web/zk-solvency-desk/package.json`)
| Lớp Công Nghệ / Layer | Gói & Phiên Bản Thực Tế / Package & Version | Vai Trò Trong Hệ Thống |
| :--- | :--- | :--- |
| **UI Framework** | `react@^18.3.1`, `react-dom@^18.3.1` | Giao diện reactive, `React.lazy` + `Suspense`, `createPortal` cho Docs Reader |
| **3D WebGL Engine** | `three@^0.170.0`, `@types/three@^0.170.0` | Dựng hình WebGL2, 5 GLSL Shader tùy biến, PMREM IBL, `InstancedMesh`, Raycasting |
| **Ngôn Ngữ & Kiểu Tĩnh** | `typescript@^5.6.3` (`strict: true`, `noUnusedLocals`, `noUnusedParameters`) | An toàn kiểu nghiêm ngặt toàn bộ động cơ mật mã và đồ họa |
| **Build & Bundler** | `vite@^6.0.3`, `@vitejs/plugin-react@^4.3.4` | Tách chunk thông minh (`vendor-react`, `vendor-three`, `workbench-deep`), nạp `?raw` Markdown |
| **Kiểm Thử Đơn Vị** | `vitest@^2.1.8` (Node.js `22` trong CI) | Bộ kiểm thử đơn vị & đối chiếu vector chuẩn `.NET 10 === TypeScript` |

### Backend & Hạ Tầng (`services/zk-ledger-dotnet`, `openapi/`, `.github/workflows/`)
| Lớp Công Nghệ / Layer | Công Nghệ Thực Tế / Exact Stack | Vai Trò Trong Hệ Thống |
| :--- | :--- | :--- |
| **Backend Runtime** | `.NET 10` (`net10.0`, `Nullable=enable`, `TreatWarningsAsErrors=true`) | `ZkLedger.Core` (5 động cơ mật mã/tài chính thuần) + `ZkLedger.Api` (Minimal API 9 endpoint) |
| **Kiểm Thử Backend** | `xUnit` + `WebApplicationFactory` (`ZkLedger.Tests`) | 60 bài test đơn vị, tích hợp API và đối chiếu `tests/golden_vectors.json` |
| **Hợp Đồng API** | OpenAPI `3.1.0` (`openapi/openapi.yaml`, v3.0.0) | Đặc tả đầy đủ request/response schema cho toàn bộ dịch vụ |
| **Container & CI/CD** | `Dockerfile`, `docker-compose.yml`, GitHub Actions (`ci-and-deploy.yml`) | Build Release không cảnh báo, chạy xUnit + Vitest + Vite build, tự động triển khai GitHub Pages |

---

## 2. Kiến Trúc Mô-Đun & Tương Đương Hai Runtime / Modular Dual-Runtime Architecture

```text
veriflow-zk-ledger/
├── services/zk-ledger-dotnet/          # .NET 10 Clean Architecture (TreatWarningsAsErrors)
│   ├── src/ZkLedger.Core/
│   │   ├── Crypto/                     # MerkleSumTreeEngine, EpochSolvencyEngine,
│   │   │                               # MicaReserveEngine, R1csCircuitAnalyzer, Iso20022DvpEngine
│   │   ├── Data/                       # InstitutionalLedgerSeed (16 accounts, $524.80M reserves)
│   │   └── Models/                     # Strongly-typed immutable domain records
│   ├── src/ZkLedger.Api/Program.cs     # 9 Minimal API endpoints + JSON string enums + CORS
│   └── tests/ZkLedger.Tests/           # 60 xUnit & WebApplicationFactory tests
├── tests/golden_vectors.json           # Cross-language SHA-256 FIPS 180-4 parity contract
├── web/zk-solvency-desk/               # React 18 + Three.js 0.170 + TypeScript 5.6
│   ├── docs/                           # 4 standalone bilingual .md dossiers (mirrored at repo /docs)
│   └── src/
│       ├── engines/                    # sha256.ts, zkLedgerEngine.ts, epochSolvencyEngine.ts,
│       │                               # micaReserveEngine.ts, zkActivityDirector.ts
│       ├── graphics/                   # livingZkVaultMachinery.ts (Groth16 Optical Arm, Seal Press, Dual Drones, Capsule, Crown)
│       ├── components/                 # MerkleVault3D.tsx, zkStageShaders.ts, zkStageMaterials.ts,
│       │                               # zkStageGeometries.ts, WorkbenchDeepSuite.tsx, ProjectDocsDrawer.tsx
│       ├── docs/                       # markdown.d.ts, projectDocsRegistry.ts (pure MD parser)
│       └── utils/                      # clientPerfTelemetryGuard.ts, deterministicReplayCodec.ts, studioMotion.ts
└── openapi/openapi.yaml                # OpenAPI 3.1.0 specification
```

### Bề Mặt REST API (`.NET 10 Minimal API — Program.cs`)

| Method | Endpoint | Động Cơ Xử Lý | Chức Năng |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Runtime liveness | Trả metadata v3.0.0, `.NET 10`, epoch mặc định |
| `POST` | `/api/v1/solvency/build-tree` | `MerkleSumTreeEngine` | Dựng cây Merkle Sum Tree xác định và tỷ lệ dự trữ |
| `POST` | `/api/v1/solvency/verify-inclusion` | `MerkleSumTreeEngine` | Sinh & xác minh bằng chứng `O(log N)` + khả năng thanh toán |
| `POST` | `/api/v1/solvency/simulate-fraud` | `MerkleSumTreeEngine` | Mô phỏng tấn công Maxwell, ẩn nợ, giả mạo nút kề, thiếu dự trữ |
| `POST` | `/api/v1/solvency/attestation` | `MerkleSumTreeEngine` | Phát hành chứng thư Proof-of-Solvency ký SHA-256 |
| `POST` | `/api/v1/solvency/epoch-chain` | `EpochSolvencyEngine` | Xác minh chuỗi 12 kỳ `#101..#112` & stress test Basel III LCR |
| `POST` | `/api/v1/solvency/mica-reserve` | `MicaReserveEngine` | Kiểm toán EU MiCA Art. 36/38/54, giả lập SVB & Auto-Rebalance |
| `POST` | `/api/v1/r1cs/analyze` | `R1csCircuitAnalyzer` | Tính số cổng `A*B=C` (Poseidon2 vs SHA-256) & benchmark ZK |
| `POST` | `/api/v1/dvp/settle` | `Iso20022DvpEngine` | Khớp lệnh DvP Model-1 nguyên tử & sinh XML `pacs.008.001.10` |

### Chiến Lược Tách Chunk & Tải Trì Hoãn (`vite.config.ts` & `App.tsx`)
- `manualChunks` tách riêng `vendor-react` (`react`, `react-dom`, `scheduler`) và `vendor-three` (`three`).
- `MerkleVault3D` được tải bằng `React.lazy` + `Suspense` với khung skeleton chuẩn kiến trúc.
- `WorkbenchDeepSuite` (5 tab chuyên sâu dưới nếp gấp) được gói vào chunk riêng `assets/workbench-deep-[hash].js` và trì hoãn mount `260ms` để thời điểm `T=0` chỉ tải tối thiểu số lượng chunk JS.
- `ProjectDocsDrawer` (kèm 4 tệp `.md?raw`) được nạp bằng `React.lazy` theo yêu cầu (on-demand) — chỉ tải khi người dùng nhấp mở nút `Docs & Tech`.

---

## 3. Động Cơ Đồ Họa 3D, Vật Liệu PBR & Shader Tùy Biến / Rendering & Shader Pipeline

### 3.1 Năm Custom GLSL Shaders (`src/components/zkStageShaders.ts`)
1. **`MerkleCrystalZigguratGLSL`**: Khúc xạ Fresnel nội tại cho 31 tinh thể ngọc lục bảo, sóng xung băm leo từ đáy lên đỉnh, mã màu vai trò theo thuộc tính đỉnh `aCrystalRole` (xanh ngọc nhánh chính, hổ phách nút kề, đỏ giả mạo) và mặt phẳng cắt ngang `uCutPlaneZ` có viền sáng vàng kim.
2. **`Groth16ProofRingGLSL`**: Vòng xuyến kim loại phay xước biểu diễn bằng chứng Groth16 `192 B` với mật độ xung cổng mạch biến thiên động giữa `Poseidon2` (`24` xung/vòng) và `SHA-256` (`96` xung/vòng) hoặc nháy cảnh báo đỏ khi có gian lận.
3. **`VaultObsidianFloorGLSL`**: Sàn đá obsidian hầm ngầm (chuyển mượt sang đá granite Thụy Sĩ ở chế độ Daylight) với nhiễu bề mặt thủ tục, lưới khắc tinh tế, 3 vòng tròn bạch kim đồng tâm và đổ bóng tiếp xúc tâm.
4. **`SectionCutawayGLSL`**: Mặt cắt kiến trúc cho các vòm nén hầm phía sau, hỗ trợ mặt cắt ngang `uCutHeight`, họa tiết gạch chéo poche cho mặt cắt bên trong (`!gl_FrontFacing`) và viền sáng cạnh cắt.
5. **`DvpEscrowBeamGLSL`**: Cặp tia quang học hai chiều ISO 20022 `pacs.008` chạy ngược pha (`uDirectionSign = +1 / -1`), đổi sang xung đỏ phản hồi khi xảy ra rollback thiếu tiền hoặc thiếu trái phiếu.

### 3.2 Hình Học Thủ Tục, Gộp Draw Call & Thư Viện 20 Texture PBR
- **Gộp hình học tối đa (Draw-Call Batching)**:
  - Toàn bộ 31 tinh thể bát giác 48 mặt cắt phẳng (`createFacetedEmeraldCrystalGeometry`, `392` tam giác / `1,176` đỉnh mỗi tinh thể) được gộp vào **1 `BufferGeometry` duy nhất** (`zigguratMesh`) và cập nhật vị trí + thuộc tính `aCrystalRole` tại chỗ.
  - 16 bệ định chế bạch kim và 16 vòng cổ tiếp đất dùng `THREE.InstancedMesh` (16 instance / 1 draw call).
  - 30 liên kết cây nhị phân gộp thành **1 `THREE.LineSegments`** duy nhất; 6 tủ HSM phía sau gộp thành **1 `InstancedMesh`**.
- **20 Texture PBR & PMREM IBL (`zkStageMaterials.ts`)**:
  - `ZkStagePmremController` tiền nướng (pre-bake) 2 bản đồ môi trường `ObsidianLabPMREM` và `ClinicalDaylightPMREM` bằng `PMREMGenerator`.
  - 5 bộ vật liệu PBR thủ tục kích thước `256x256` với normal map tính bằng bộ lọc **Sobel** (`brushedPlatinum`, `gunmetalObsidian`, `sovereignGold`, `forgedCarbonHsm`, `ashlarStone`) kết hợp hàm `normalizeGeometryBoxUvs` triệt tiêu hoàn toàn hiện tượng kéo giãn UV.
- **Wave 21C Cryptographic Vault Machinery (`zkActivityDirector.ts` + `livingZkVaultMachinery.ts`)**:
  - `zkActivityDirector.ts` là máy trạng thái bất biến thuần túy (pure functional state machine), kẹp xung đột `dt <= 0.05s`, điều phối 4 pha (`witness_seal`, `snark_prove`, `tamper_trap`, `solvency_ok`).
  - `livingZkVaultMachinery.ts` cấp phát toàn bộ scratch `Vector3` và `Quaternion` **một lần duy nhất ngoài vòng lặp animation** (zero GC allocation per frame) điều khiển cánh tay quang học Groth16, 3 vòng dập dấu Merkle quay đồng tâm, cặp 2 drone tinh thể 4 vòng và 4 màn hình `512x320` CanvasTexture dựng sẵn.

---

## 4. Chiến Lược 60 FPS Trên GPU & Chống Giật Lag SwiftShader / Performance Engineering

| Kỹ Thuật Tối Ưu / Engineering Strategy | Chi Tiết Triển Khai Thực Tế Trong Code |
| :--- | :--- |
| **0 `PointLight` (Zero PointLights)** | Toàn bộ sân khấu chỉ sử dụng 1 `HemisphereLight`, 1 `DirectionalLight` Key có bóng đổ và 1 `DirectionalLight` Rim kết hợp PMREM IBL — loại bỏ hoàn toàn chi phí đổ bóng lập phương tốn kém. |
| **Phân tầng Phần cứng Tự động (`detectVaultRenderTier`)** | Nhận diện GPU thực (`high-gpu`: `maxDpr=2.0`, `shadowMap=2048` PCFSoft, `minFrameIntervalMs=0`) so với trình dựng mềm (`balanced-swiftshader`: `maxDpr=1.0`, `shadowMap=512` PCF, `minFrameIntervalMs=130ms`). |
| **Nhịp Nhả CPU & Đồng Bộ `fenceSync`** | Trên SwiftShader, sau 6 khung khởi động đầu tiên, vòng lặp nhường CPU bằng `setTimeout(130ms)` trước khi gọi `requestAnimationFrame` và thăm dò không chặn `gl2.clientWaitSync(pendingFence, 0, 0)` để trình duyệt luôn phản hồi tức thì. |
| **Vô hiệu hóa Shadow Có Điều Kiện & `preserveDrawingBuffer: false`** | Chỉ đánh dấu `renderer.shadowMap.needsUpdate = true` khi trạng thái lighting/camera/breach/leaf thay đổi (`invalidateShadowsDirty`); tuyệt đối tắt `preserveDrawingBuffer`. |
| **Cảnh vệ Hiệu Năng (`ClientPerfTelemetryGuard`)** | Bỏ qua 5 khung warmup (`skipFirstN=5`), dùng vòng đệm `Float32Array(16)` không cấp phát bộ nhớ, xác thực bất biến Rule 14 (`fps <= min(60, ceil(1000 / ms))`). |
| **Ngắt WebGL 0% GPU Khi Không Cần Thiết** | Phối hợp `document.visibilitychange`, `IntersectionObserver` (ngưỡng `0.05`) và sự kiện tùy biến `tvt:pause-bg-webgl` (kích hoạt tự động khi mở Docs Reader) để dừng hoàn toàn vòng lặp vẽ. |
| **Bảo vệ Cuộn Trang & Không `backdrop-filter`** | Chỉ xử lý zoom 3D khi giữ `Ctrl / Meta / Alt` (`bareWheelPrevented = 0`), kiểm chứng tầm nhìn 5 tia `evaluateHeroFrustumLineOfSight`, và tuyệt đối không dùng `backdrop-filter` trong CSS. |

---

## 5. An Toàn Bảo Mật & Toàn Vẹn Dữ Liệu / Security Architecture (OWASP)

1. **Strict OWASP Content-Security-Policy (`web/zk-solvency-desk/index.html`)**:
   ```text
   default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline';
   font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self';
   worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self';
   ```
   Không `unsafe-eval`, không inline scripts, không nạp tài nguyên bên thứ ba ngoài nguồn `'self'`, kèm thẻ meta `referrer="strict-origin-when-cross-origin"`.
2. **Zero-XSS Pure React JSX Rendering**: Toàn bộ giao diện và trình đọc tài liệu `ProjectDocsDrawer.tsx` render 100% bằng cây phần tử React JSX thuần — **tuyệt đối không dùng `dangerouslySetInnerHTML`, `innerHTML` hay `eval`**; bộ phân tích liên kết Markdown chỉ chấp nhận giao thức `https://`, `http://` hoặc neo nội bộ `#`.
3. **Phòng Thủ Prototype Pollution & Xác Thực Thời Gian Hằng (`deterministicReplayCodec.ts`)**: Token `?replay=` chuẩn hóa số nguyên micro-precision, chặn cứng các khóa `__proto__`, `constructor`, `prototype`, giới hạn độ dài `<= 4096` ký tự và đối chiếu mã băm SHA-256 WebCrypto bằng `timingSafeHexEqual`.
