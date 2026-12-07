# 04 - Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix

> Bản đồ năng lực **Solution Architect & Principal Full-Stack / Graphics / Security Engineer** được chứng minh trực tiếp qua mã nguồn thực tế trong dự án **VeriFlow ZK-Ledger v3.0.0** của **Trương Văn Tình (`tvt987`)**.

---

## 1. Ma Trận Năng Lực Tổng Thể / Executive Engineering Skills Matrix

| Nhóm Năng Lực / Domain | Cấp Độ / Level | Kỹ Năng Cốt Lõi / Concrete Skills Demonstrated | Bằng Chứng Thực Tế Trong Repo / Codebase Evidence |
| :--- | :--- | :--- | :--- |
| **Kiến Trúc Giải Pháp (Solution Architecture)** | Principal / Architect | Clean Architecture `.NET 10`, Dual-Runtime Deterministic Twin (`C# === TS`), Contract-First OpenAPI 3.1, ADR Governance | `ZkLedger.Core` / `ZkLedger.Api`, `tests/golden_vectors.json`, `openapi/openapi.yaml`, `docs/ADR-001..003` |
| **Mật Mã Ứng Dụng & Tài Chính (Applied Crypto & FinTech)** | Principal / Senior | FIPS 180-4 SHA-256, Merkle Sum Tree `O(log N)`, R1CS `A*B=C`, ISO 20022 `pacs.008`, BCBS 238 Basel III LCR, EU MiCA Art. 36 | `sha256.ts`, `zkLedgerEngine.ts`, `epochSolvencyEngine.ts`, `micaReserveEngine.ts`, `ZkLedger.Core/Crypto/*` |
| **Đồ Họa 3D, GLSL & Hoạt Hình (3D Graphics & Shaders)** | Senior / Master | 5 Custom GLSL Shaders, Procedural Polyhedra, Sobel Normal PBR Synthesis, PMREM IBL, Articulated Horological Rigging & FSM Choreography | `zkStageShaders.ts`, `zkStageGeometries.ts`, `zkStageMaterials.ts`, `livingZkVaultMachinery.ts`, `zkActivityDirector.ts` |
| **Kỹ Thuật Hiệu Năng Trình Duyệt (Web Performance)** | Principal / Senior | Zero `PointLight`, WebGL2 `fenceSync` Pacing, SwiftShader Degradation, `InstancedMesh` Batching, Zero-GC Loops, `React.lazy` Splitting | `MerkleVault3D.tsx`, `clientPerfTelemetryGuard.ts`, `vite.config.ts`, `tvt:pause-bg-webgl` |
| **Bảo Mật, Kiểm Thử & CI/CD (Security & Rigor)** | Principal / Senior | Strict OWASP CSP, Prototype-Pollution Defense, Constant-Time Verification, Zero-XSS JSX Parser, xUnit + Vitest + Playwright QA | `index.html`, `deterministicReplayCodec.ts`, `ProjectDocsDrawer.tsx`, `ci-and-deploy.yml`, `ZkLedger.Tests` |

---

## 2. Kiến Trúc Hệ Thống & Thiết Kế Phần Mềm / System & Solution Architecture

### 2.1 Kiến Trúc Sạch `.NET 10` & Thiết Kế Hợp Đồng API
- Tách biệt hoàn toàn miền nghiệp vụ thuần (`ZkLedger.Core`) khỏi lớp giao tiếp HTTP (`ZkLedger.Api/Program.cs`), tiêm 5 động cơ dưới dạng Singleton không trạng thái (`MerkleSumTreeEngine`, `EpochSolvencyEngine`, `MicaReserveEngine`, `R1csCircuitAnalyzer`, `Iso20022DvpEngine`).
- Bật nghiêm ngặt `<Nullable>enable</Nullable>` và `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>` trong `.NET 10` để mọi cảnh báo biên dịch đều bị chặn ở tầng CI.
- Ghi nhận rõ ràng bối cảnh, đánh đổi và quyết định kiến trúc qua 3 tài liệu ADR (`ADR-001`, `ADR-002`, `ADR-003`) và chuẩn hóa giao diện dịch vụ bằng **OpenAPI 3.1.0** (`openapi/openapi.yaml`).

### 2.2 Mô Hình Bản Sao Xác Định Đa Ngôn Ngữ (Cross-Runtime Deterministic Twin)
- Thiết kế thuật toán sử dụng hoàn toàn **số nguyên cent (`bigint/long/integer cents`)** và phép chia cắt nguyên `Math.trunc` khớp chính xác ngữ nghĩa số học nguyên trong C# `.NET 10`, triệt tiêu hoàn toàn sai số dấu phẩy động IEEE-754 trong tính toán tài chính.
- Bộ hợp đồng kiểm chứng `tests/golden_vectors.json` khóa chặt kết quả băm SHA-256 giữa `ZkLedger.Tests/GoldenVectorsParityTests.cs` (C#) và `src/engines/goldenVectorsParity.test.ts` (TypeScript) trên cùng bộ đầu vào: từ băm lá, nút trung gian, Gốc Chủ Quyền 16 định chế, cho tới kịch bản từ chối tấn công Maxwell `-$42M`.

---

## 3. Toán Học Mật Mã & Nghiệp Vụ Tài Chính Định Chế / Cryptography & Financial Engineering

### 3.1 Mật Mã Học & Hệ Chứng Minh Zero-Knowledge
- **Cài đặt thuần FIPS 180-4 SHA-256 (`src/engines/sha256.ts`)**: Thực thi đồng bộ ngay trên luồng chính trình duyệt không cần bất đồng bộ hay thư viện mã hóa ngoài.
- **Cây Tổng Băm Merkle (Maxwell / Buterin Proof-of-Solvency)**: Định nghĩa tiền ảnh tách miền (`LEAF|...` và `NODE|...`) chống tấn công second-preimage và hoán đổi lá-nút, kèm quy hoạch chiều cao cây nhị phân lũy thừa bậc 2 (`nextPowerOfTwo`) và kiểm chứng tính phi âm bắt buộc trên từng bước leo nhánh `O(log N)`.
- **Mô Hình Hóa Mạch R1CS (`A * B = C`)**: Phân rã số lượng cổng cho từng thành phần (range-check `bitWidth` bit + hàm băm `Poseidon2` `240` cổng so với `SHA-256` `27,280` cổng + cổng cộng tổng), ước lượng kích thước witness và lập ma trận đánh đổi giữa `Groth16` (`192 B`), `PLONK` (`768 B`) và `STARK`.

### 3.2 Quy Định Ngân Hàng & Thanh Toán Liên Ngân Hàng
- **ISO 20022 `pacs.008.001.10` Atomic DvP**: Mô phỏng khớp lệnh Model-1 đồng thời giữa CBDC và trái phiếu chính phủ có mã ISIN/BIC/LEI/UETR, đảm bảo tính nguyên tử *all-or-nothing* và kiểm tra bất biến bảo toàn tổng lượng tiền và trái phiếu.
- **BCBS 238 Basel III LCR & Chuỗi 12 Kỳ**: Xây dựng công thức HQLA theo bậc thanh khoản (`Level 1`, `Level 2A`, `Level 2B`, `Non-HQLA`) có áp trần pháp định 40%/15% và kiểm định tính liên tục chuỗi lịch sử chống sửa hồi tố.
- **EU MiCA Regulation (EU) 2023/1114 Điều 36/38/54**: Mô hình hóa rủi ro tập trung qua chỉ số **Herfindahl-Hirschman Index (`HHI`)**, kỳ hạn bình quân gia quyền (`WAM <= 90` ngày) và thuật toán **Auto-Rebalance** phân bổ lại dòng tiền giữa 6 tổ chức lưu ký đảm bảo bảo toàn chính xác từng cent.

---

## 4. Kỹ Thuật Đồ Họa 3D, Shader GLSL & Hoạt Hình / 3D Graphics & Real-Time Math

- **Lập Trình Shader GLSL Chuyên Sâu (`zkStageShaders.ts`)**: Viết trực tiếp 5 `ShaderMaterial` tùy biến dùng chiếu sáng Blinn-Phong + Fresnel, mặt cắt không gian `discard` kết hợp tô gạch poche cho mặt sau (`!gl_FrontFacing`), đồng thời tích hợp `#include <tonemapping_fragment>` và `#include <colorspace_fragment>` chuẩn Three.js ACESFilmic / sRGB.
- **Hình Học Thủ Tục & Xử Lý Pháp Tuyến (`zkStageGeometries.ts` & `zkStageMaterials.ts`)**:
  - Tự xây dựng đa diện ngọc lục bảo 8 cạnh 48 mặt cắt phẳng (`createFacetedEmeraldCrystalGeometry`) tính pháp tuyến mặt phẳng sắc nét không nội suy cầu.
  - Tổng hợp 5 bộ PBR `DataTexture` `256x256` hoàn toàn bằng toán học nhiễu tuần hoàn và đạo hàm **Sobel 3x3** sinh normal map, kết hợp chiếu hộp tọa độ thế giới `normalizeGeometryBoxUvs` và nướng môi trường `PMREMGenerator` không cần tải tệp `.hdr` hay ảnh ngoài.
- **Hệ Khí Tài Cơ Khí Mật Mã 3D & Điều Phối Hữu Hạn (`livingZkVaultMachinery.ts` + `zkActivityDirector.ts`)**:
  - Dựng khung phân cấp cơ khí khớp nối đa bậc cho Cánh tay thấu kính quang học Groth16 & Máy dập dấu Merkle quay đồng tâm (bệ quay azimuth, đối trọng đồng-obsidian, khớp hồi chuyển escapement lộ cơ, 3 vòng mã hóa quay ngược pha & thấu kính hội tụ tia ngọc lục bảo dọc nhánh `L0 -> Root`), kết hợp cặp 2 drone chứng minh tinh thể 4 vòng và lập bản đồ Morton Z-order cho 16 bệ lá Merkle (`(idx & 1) + (idx & 4)`).
  - Tách biệt 100% logic trạng thái (`zkActivityDirector.ts`, kiểm thử được bằng Vitest không cần WebGL) khỏi tầng dựng hình Three.js (`livingZkVaultMachinery.ts`).

---

## 5. Kỹ Thuật Hiệu Năng, Bảo Mật & Kỷ Luật Kiểm Thử / Performance, Security & QA Rigor

### 5.1 Tối Ưu Hóa Vòng Lặp Thời Gian Thực & Quản Lý Bộ Nhớ GPU
- **Tài Nguyên Sạch 100% (Deterministic GPU Disposal)**: Mọi `BufferGeometry`, `Material`, `DataTexture`, `CanvasTexture`, `WebGLRenderTarget`, `WebGLSync` và event listener đều được thu hồi tường minh trong hàm cleanup của `useEffect`, không rò rỉ VRAM khi mount/unmount.
- **Giảm Thiểu Draw Calls & Zero-Allocation Tick**: Gộp 31 tinh thể vào 1 buffer, dùng `InstancedMesh` cho bệ đỡ/vòng cổ/tủ HSM, và cấp phát toàn bộ biến tạm `Vector3`/`Quaternion`/`Color` bên ngoài vòng `requestAnimationFrame`.
- **Thiết Kế Ưu Tiên Khả Năng Tương Tác Mọi Phần Cứng**: Tự nhận diện GPU thực so với SwiftShader headless, điều tiết nhịp khung hình thông minh bằng `setTimeout` + `gl2.fenceSync`, đo lường hiệu năng thật qua `ClientPerfTelemetryGuard`, tự động đóng băng WebGL khi ẩn tab/cuộn qua/mở Docs Reader (`tvt:pause-bg-webgl`), và không bao giờ chặn cuộn trang bằng bánh xe chuột thông thường.

### 5.2 An Toàn Thông Tin, Kiểm Thử Tự Động & CI/CD
- **Phòng Thủ Chiều Sâu (Defense in Depth)**: Áp dụng Strict OWASP CSP (`script-src 'self'`, `object-src 'none'`), loại bỏ hoàn toàn `dangerouslySetInnerHTML`/`innerHTML`/`eval` kể cả trong trình đọc Markdown tự viết (`ProjectDocsDrawer.tsx`), và chống prototype pollution + timing attack trong `deterministicReplayCodec.ts`.
- **Bao Phủ Kiểm Thử Đa Tầng**:
  - **60 xUnit tests** (`.NET 10` Core + `WebApplicationFactory` API integration + Golden Vectors).
  - **70+ Vitest tests** (Merkle Sum Tree, Epoch Chain & Basel III LCR, EU MiCA Art. 36, Living World Activity Director, Studio Motion, Cross-Language Golden Vectors Parity, và Project Docs Dossier integrity).
  - **Playwright Automated Visual & Layout QA**: Kiểm chứng thực tế trên cả desktop `1440x900` và mobile `390x844` (`0` lỗi console/pageerror, `0px` tràn ngang, kiểm duyệt ảnh chụp trực quan bằng mắt).
- **Pipeline CI/CD Hai Luồng Song Song (`ci-and-deploy.yml`)**: Chỉ triển khai GitHub Pages khi đồng thời cả job `.NET 10 Build & xUnit Tests` và job `Vitest & Vite Production Build` đạt 100% xanh.
