# 01 - Tổng Quan Dự Án / Project Overview

> **VeriFlow ZK-Ledger (v3.0.0)** — Hệ thống Chứng minh Khả năng Thanh toán Không Tiết lộ (SHA-256 Merkle Sum Tree), Chuỗi Liên tục Đa Kỳ (`#101..#112`), Công cụ Kiểm định Áp lực Thanh khoản BCBS 238 Basel III LCR, Tách biệt Dự trữ Đa Lưu ký EU MiCA Điều 36 và Thanh toán Nguyên tử ISO 20022 `pacs.008` DvP.

---

## 1. Bài Toán Thực Tế / Real-World Domain Problem

### Tiếng Việt
Trong hạ tầng lưu ký tài sản số cấp định chế và thanh toán bù trừ liên ngân hàng (institutional custody & wholesale clearing), bốn lỗ hổng mang tính cấu trúc thường xuyên dẫn tới khủng hoảng mất khả năng thanh toán và sụp đổ niềm tin thị trường:

1. **Mờ ám về Khả năng Thanh toán & Tấn công Số dư Âm (Solvency Opacity & Maxwell Exploit)**: Đơn vị lưu ký có thể công bố ví dự trữ on-chain nhưng che giấu một phần nghĩa vụ nợ hoặc chèn tài khoản ảo có số dư âm (**tấn công Maxwell / Buterin**) để kéo giảm tổng nghĩa vụ nợ trên sổ cái mà khách hàng không thể độc lập kiểm chứng.
2. **Xóa sửa Lịch sử Hồi tố (Retroactive History Erasure)**: Kiểm toán chụp ảnh tĩnh tại một thời điểm (point-in-time snapshot) không ngăn chặn được hành vi chỉnh sửa lùi nghĩa vụ nợ của các kỳ trước sau khi báo cáo đã phát hành.
3. **Rủi ro Tập trung Ngân hàng Đơn lẻ & Sốc Rút tiền Hàng loạt (Concentration & Bank-Run Shock)**: Sự sụp đổ kiểu Silicon Valley Bank (SVB) chứng minh ngay cả tổ chức có tỷ lệ dự trữ 100% vẫn mất khả năng chi trả nếu gửi quá 25% vào một ngân hàng đơn lẻ hoặc nắm giữ tín phiếu dài hạn (`WAM > 90` ngày) dưới cú sốc rút vốn `35%–60%`.
4. **Rủi ro Thanh toán Khác Thời điểm (Herstatt / Principal Risk)**: Khi giao nhận trái phiếu số hóa và thanh toán tiền mặt CBDC diễn ra rời rạc, một bên đối mặt rủi ro giao tài sản nhưng không nhận được tiền nếu thiếu cơ chế **Delivery-vs-Payment (DvP)** nguyên tử.

### English
Institutional digital custody and wholesale financial clearing suffer from four structural vulnerabilities that traditional static audits fail to address:

1. **Solvency Opacity & Negative-Balance Exploits**: Custodians can publish on-chain reserve balances while omitting liabilities or injecting phantom negative accounts (**Maxwell / Buterin attack**) to artificially understate total customer claims.
2. **Retroactive Epoch Manipulation**: Point-in-time solvency snapshots provide no tamper evidence across reporting intervals unless successive roots are cryptographically hash-chained.
3. **Counterparty Concentration & Liquidity Runs**: Even fully reserved issuers can fail during `35%–60%` redemption shocks if single-bank exposure breaches `25%` (SVB-style failure) or reserve weighted average maturity (`WAM`) exceeds `90` calendar days.
4. **Principal Settlement Risk (Herstatt Risk)**: Uncoupled transfer of tokenized sovereign securities and wholesale CBDC cash creates partial-settlement exposure unless governed by atomic **Model-1 DvP** execution with deterministic rollback.

---

## 2. Mục Tiêu Hệ Thống / System Goals

**VeriFlow ZK-Ledger v3.0.0** được kiến trúc như một **Institutional Cryptographic Audit & Clearing Desk** vận hành xác định trên hai runtime đồng bộ từng bit (**Bit-for-Bit Cross-Runtime Parity**):

| Mục Tiêu / System Goal | Cơ Chế Thực Thi Trong Codebase / Concrete Implementation |
| :--- | :--- |
| **Chứng minh Khả năng Thanh toán Không Tiết lộ** | Cây tổng băm **SHA-256 Merkle Sum Tree** (`MerkleSumTreeEngine.cs` & `zkLedgerEngine.ts`) cho phép mỗi định chế kiểm chứng số dư trong `O(log N)` bước (`4 hops` cho 16 định chế) với 0 byte dữ liệu khách hàng khác bị rò rỉ. |
| **Đồng bộ Tuyệt đối `.NET 10` <-> `TypeScript`** | Bộ vector chuẩn `tests/golden_vectors.json` xác thực khớp từng hex SHA-256 FIPS 180-4 giữa backend `.NET 10` (`ZkLedger.Core`) và trình duyệt TypeScript (`src/engines/sha256.ts`). |
| **Kiểm định Chuẩn Basel III LCR & EU MiCA Art. 36** | Mô phỏng áp lực thanh khoản **BCBS 238 Basel III LCR** (HQLA Level 1 / 2A / 2B, trần 40%/15%), chuỗi liên tục 12 kỳ (`#101..#112`), và quy định **EU MiCA 2023/1114 Điều 36/38/54** kèm **Auto-Rebalance** bảo toàn chính xác từng cent. |
| **Thanh toán Nguyên tử ISO 20022 `pacs.008`** | Động cơ `Iso20022DvpEngine` & `executeAtomicDvP` thực thi hoán đổi đồng thời trái phiếu chính phủ (`CH0557778310`) và CBDC, tự động hoàn tác 100% khi thiếu tiền hoặc thiếu trái phiếu, xuất XML chuẩn `pacs.008.001.10`. |
| **Sân khấu 3D 60 FPS & Living World Choreography** | Hầm lưu ký vàng mật mã Zurich 3D (`MerkleVault3D.tsx`) với 5 GLSL shader, 0 `PointLight`, và hệ khí tài mật mã tự hành (`livingZkVaultMachinery.ts`) tái hiện trực quan 4 pha kiểm toán mật mã. |

---

## 3. Các Năng Lực Cốt Lõi / Flagship Capabilities

### 3.1 SHA-256 Merkle Sum Tree & Phòng Thí Nghiệm Tấn Công Gian Lận
- **Dữ liệu kho định chế mặc định (`EPOCH-2026-Q4-ZURICH-0419`, LEI `549300VERIFLOWZKCH09`)**:
  - **16 tài khoản định chế (`DEFAULT_ACCOUNTS`)**: Từ `ZUR-CUST-001` (*Helvetia Pension Fund*, `$48.50M`) và `ZUR-CUST-002` (*Swiss Re Treasury Pool*, `$62.25M`) tới `GVA-BIS-016` (*BIS Innovation Hub Vault*, `$5.40M`) phủ 13 khu vực pháp lý (`CH, SG, GB, DE, US, JP, LU, HK, NO, FR, AE, CA, AU`).
  - **Tổng nghĩa vụ cam kết (Committed Liabilities)**: `$482,500,000.00` (`48,250,000,000` cents).
  - **Dự trữ On-Chain (On-Chain Reserves)**: `$524,800,000.00` (`52,480,000,000` cents).
  - **Tỷ lệ bao phủ dự trữ (Reserve Ratio)**: `108.77%` (`+$42,300,000.00` đệm an toàn vượt chuẩn).
  - **Gốc Chủ Quyền (Sovereign Root Hash)**: `61e7c82b8a5bd5bd5bb3ba0831c16a4166c85dd7685eaafe9c04f27e7612e923`.
  - **Con dấu chứng thực (Attestation Seal SHA-256)**: `d92b6ec483a598a8cbc2f3b51ec7e91b3cb3e0aa541c69f5f308fa9c98d0d251`.
- **4 kịch bản giả lập tấn công (Adversarial Fraud Simulator)**:
  1. `NegativeBalanceInjection`: Bơm lá ma `PHANTOM-NEG-999` số dư `-$42,000,000.00` (tấn công Maxwell) — bị chặn ngay bởi bất biến phi âm (`NEGATIVE_BALANCE_VIOLATION`).
  2. `HiddenLiabilityExclusion`: Loại bỏ khoản nợ `$42M` khỏi cây tổng.
  3. `SiblingHashTamper`: Giả mạo hàm băm nút kề trên nhánh xác minh `O(log N)`.
  4. `ReserveDeficitFractional`: Giảm dự trữ xuống thấp hơn tổng nghĩa vụ (`INSOLVENT_RESERVE_DEFICIT`).

### 3.2 Bộ Phân Tích Mạch Số Học R1CS & Benchmark Groth16 / PLONK / STARK
- Tham số hóa quy mô người gửi (`1K` đến `10M`), họ hàm băm (`Poseidon2` so với `SHA-256`) và độ rộng bit kiểm tra phi âm (`32`, `64`, `128` bit).
- Chứng minh lợi thế toán học của **Poseidon2** (`240` cổng R1CS/phép gộp) so với **SHA-256** (`27,280` cổng/phép gộp) — giảm **113.67x** chi phí mạch số học `A * B = C`.
- Đối chiếu kích thước bằng chứng và chi phí xác minh giữa **Groth16** (`192 B`), **PLONK** (`768 B`) và **STARK** (hậu lượng tử, không cần trusted setup).

### 3.3 Thanh Toán Nguyên Tử ISO 20022 `pacs.008` DvP
- Giao dịch chuẩn `DVP-CH-2026-009412`: `25,000` đơn vị trái phiếu `CH0557778310` (*Swiss Confederation 2.25% 2036 Sovereign Bond*) đơn giá `1,014.00 CHF` giữa bên mua `ZUR-CUST-001` (`HELVCHZZXXX`) và bên bán `ZUR-SNB-008` (`SDEXCHZZXXX`).
- Kiểm tra bất biến bảo toàn tổng tiền CBDC và tổng trái phiếu trước/sau khớp lệnh, xuất bản tin XML `pacs.008.001.10` hợp lệ.

### 3.4 Chuỗi Liên Tục 12 Kỳ (`#101..#112`) & Áp Lực Thanh Khoản Basel III LCR
- Liên kết hàm băm 12 kỳ kiểm toán hàng tháng (`EPOCH-101-2026-M01` đến `EPOCH-2026-Q4-ZURICH-0419` `#112`) về neo khởi thủy `GENESIS|VERIFLOW-ZK-LEDGER|549300VERIFLOWZKCH09|EPOCH-100`.
- Mô phỏng xóa hồi tố `-$25M` tại kỳ lịch sử tạo phản ứng dây chuyền `RETROACTIVE_MERKLE_TAMPER` -> `BROKEN_PREV_HASH_LINK`.
- Tính toán **BCBS 238 Basel III LCR** trên 4 nhóm tài sản (`Level 1`, `Level 2A`, `Level 2B`, `Non-HQLA Term`) với mức rút vốn `25%–60%`, chiết khấu thị trường `0%–20%`, xuất biên bản JSON/CSV có dấu SHA-256.

### 3.5 EU MiCA Điều 36 — Tách Biệt Dự Trữ Đa Lưu Ký & Chống Tập Trung
- Kiểm toán 6 đơn vị lưu ký: 3 ngân hàng G-SIB (`UBS-CH-01`, `DBK-DE-02`, `BNP-FR-03`), 2 rổ Tín phiếu Kho bạc (`SNB-TBILL-04`, `UST-TBILL-05`) và 1 kho MPC on-chain (`SDX-VAULT-06`).
- Kiểm tra đồng thời 5 luật Quy định (EU) 2023/1114: sàn ngân hàng `>= 30%` (Standard EMT) / `>= 60%` (Significant EMT), trần ngân hàng đơn lẻ `<= 25%`, chỉ số tập trung `HHI`, kỳ hạn bình quân `WAM <= 90` ngày và tách biệt phá sản 100%, kèm tái cân bằng tự động **Auto-Rebalance** bảo toàn từng cent về mục tiêu an toàn `22%` (`2,200 bps`).

### 3.6 Gói Bằng Chứng Tái Lập Xác Định `?replay=` (Wave 13 Codec)
- Mã hóa trạng thái phiên kiểm toán thành token URL Base64URL (`TVT-REPLAY-V1`), bảo vệ bằng dấu vân tay `SplitMix32 + FNV-1a` (`seed = 20261205`), chặn prototype pollution và xác thực SHA-256 WebCrypto theo thời gian hằng.

---

## 4. Hệ Khí Tài Mật Mã 3D / Context-Authentic 3D Cryptographic Vault Machinery

Sân khấu 3D **Subterranean Zurich Cryptographic Bullion Vault** (`MerkleVault3D.tsx` + `livingZkVaultMachinery.ts` + `zkActivityDirector.ts`) đưa quy trình kiểm toán mật mã vào không gian 3D sống động với 5 cụm cơ khí mật mã tương tác:

1. **Articulated Groth16 Optical-Lens Verifier Arm & Rotating Brass/Emerald Merkle-Seal Press**: Cánh tay thấu kính quang học đồng-obsidian chuẩn cơ khí Thụy Sĩ đặt trên bục bát giác `(5.56, 0.2, -0.35)` với đối trọng cân bằng, khớp hồi chuyển lộ cơ và 3 vòng đồng-ngọc lục bảo quay đồng tâm hội tụ tia xác minh ngọc lục bảo dọc nhánh `L0 -> Root` và đóng triện xác thực thanh toán.
2. **Illuminated Groth16 / PLONK Proof Console**: Bàn kiểm định `(5.14, 0.2, 0.86)` tích hợp 4 màn hình `512x320` CanvasTexture chuyển trạng thái tức thì theo pha và vòng ghép cặp BN254 lơ lửng phía trên.
3. **Zero-Data-Leak Opaque Witness Capsule**: Buồng chứng cứ mù `(-2.3, 0.2, 4.98)` với hai vòng hồi chuyển đồng tâm phóng 4 quả cầu chứng cứ mù (Sealed Witness Orbs) theo đường parabol vào các lá Merkle (`L0-11`, `L0-14`, `L0-15`, `L0-13`).
4. **Dual Autonomous Witness-Proof Prover Drones & Tamper-Attempt Rejection Shield**: Cặp 2 drone chứng minh tinh thể ngọc lục bảo-vàng kim 4 vòng tự hành (`Prover Drone Alpha` & `Beta`) bay quỹ đạo quanh kim tự tháp, chiếu tia làm mù nhân chứng vào các lá Pedersen và kích hoạt cặp hồ quang đánh chặn đỏ thẫm (crimson tamper-interception arcs) kẹp gọn lá giả mạo trong `<2ms` ở pha `03 Tamper Trap`.
5. **Emerald Mathematical Solvency Crown**: Vương miện toán học ngọc lục bảo 8 tháp tinh thể trên đỉnh Gốc Chủ Quyền phát hai tia xác nhận kết nối tới Console và Witness Capsule khi chứng minh thanh toán đạt chuẩn (`0 DATA LEAKED`).

---

## 5. Giá Trị Kinh Doanh & Kỹ Thuật / Business & Engineering ROI

- **Kiểm chứng Không Cần Tin Cậy (Zero-Trust Auditability)**: Khách hàng định chế tự kiểm tra số dư cá nhân với độ phức tạp `O(log N)` ngay trên trình duyệt mà không phải đặt niềm tin mù quáng vào báo cáo tĩnh.
- **Tự động hóa Tuân thủ (Regulatory Automation)**: Chuẩn hóa quy trình kiểm định Basel III LCR và EU MiCA Điều 36 từ nhiều tuần tổng hợp thủ công xuống mức dưới 1 giây kèm xuất chứng từ JSON, CSV và XML ISO 20022 có niêm phong SHA-256.
- **Khả năng Tái lập Xác định (Deterministic Reproducibility)**: Tương đương từng bit giữa `.NET 10` và `TypeScript` kết hợp token `?replay=` cho phép kiểm toán viên độc lập tái hiện chính xác 100% bất kỳ kịch bản tấn công hay stress test nào.
- **Chi phí Hạ tầng 0đ cho Bản Trình diễn Tĩnh**: Trình diễn đầy đủ năng lực mật mã ngay trên GitHub Pages dưới chính sách Strict OWASP CSP, đồng thời sẵn sàng kết nối trực tiếp vào `.NET 10 Minimal API` và Docker Compose trong môi trường sản xuất.
