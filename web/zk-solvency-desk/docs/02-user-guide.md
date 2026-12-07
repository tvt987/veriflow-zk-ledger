# 02 - Hướng Dẫn Sử Dụng / User Guide

> Hướng dẫn từng bước tương tác với **VeriFlow ZK-Ledger v3.0.0** — từ thanh tiêu đề giám sát, sân khấu Hầm Lưu Ký Vàng Mật Mã Zurich 3D, thanh điều phối Living World 4 pha, bảng điều khiển mật mã bên phải, cho tới 5 module kiểm toán chuyên sâu phía dưới.

---

## 1. Thanh Tiêu Đề & Phím Tắt / Masthead & Global Controls

### Các điều khiển trên thanh Masthead
1. **Sovereign Root Telemetry Pill**: Hiển thị dạng rút gọn của Gốc Chủ Quyền SHA-256 hiện tại (mặc định `61e7c82b..12e923`). Giá trị cập nhật tức thì khi có giả mạo hoặc thay đổi sổ cái.
2. **Status Badge (`VERIFIED SOLVENT` / `BREACH`)**: Phản ánh trạng thái toán học của bằng chứng hiện hành (`VERIFIED_SOLVENT` màu ngọc lục bảo hoặc cảnh báo đỏ kèm mã lỗi cụ thể khi vi phạm).
3. **Nút Chuyển Ngôn Ngữ (`EN` / `VI`)**: Chuyển đổi ngay lập tức toàn bộ giao diện, nhãn 3D HUD, thanh điều phối Living World và báo cáo kiểm toán giữa Tiếng Anh và Tiếng Việt.
4. **Nút Đọc Tài Liệu (`DOCS & TECH` / `TÀI LIỆU`)**: Mở trình đọc 4 tài liệu kỹ thuật tích hợp ngay trên ứng dụng; khi mở, hệ thống tự động phát sự kiện `tvt:pause-bg-webgl` để đưa mức tiêu thụ GPU của WebGL nền về `0%`.
5. **Nút Phím Tắt Studio (`?`)**: Mở hộp thoại tra cứu nhanh toàn bộ phím tắt bàn phím.

### Bảng Phím Tắt / Keyboard Shortcuts

| Phím / Key | Chức Năng (Tiếng Việt) | Function (English) |
| :--- | :--- | :--- |
| `1` – `5` | Chuyển nhanh giữa 5 tab kiểm toán (`Merkle`, `R1CS`, `DvP`, `Epoch/LCR`, `MiCA`) | Switch between the 5 deep workbench tabs |
| `Space` | Tạm dừng hoặc tiếp tục vòng lặp diễn hoạt 3D | Pause / resume the 3D WebGL stage loop |
| `R` | Đặt lại góc camera về chế độ `SOLVENCY` và thu phóng `100%` | Reset camera preset to `SOLVENCY` and default orbit |
| `L` | Đổi nhanh ngôn ngữ giao diện `EN / VI` | Toggle `EN` / `VI` interface locale |
| `?` | Mở / đóng bảng tra cứu phím tắt | Open / close Studio keyboard shortcuts overlay |
| `Ctrl / Cmd / Alt + Wheel` | Thu phóng sân khấu 3D có kiểm soát (cuộn thường luôn cuộn trang mượt) | Modifier-only 3D zoom without hijacking page scroll |
| `Esc` | Đóng trình đọc Docs Reader hoặc bảng phím tắt | Close the active Docs Reader or shortcuts modal |

---

## 2. Điều Khiển Sân Khấu 3D / 3D Zurich Bullion Vault Stage Controls

Sân khấu 3D (`MerkleVault3D.tsx`) dựng hình Kim tự tháp tinh thể Merkle-Sum 5 tầng (16 bệ định chế bạch kim, 31 tinh thể ngọc lục bảo, vòng xuyến Groth16 `192 B`, cặp tia escrow DvP, cánh tay thấu kính quang học Groth16 kèm máy dập dấu Merkle quay và cặp 2 drone chứng minh tinh thể 4 vòng).

### Bước 1: Thanh Điều Khiển Góc Nhìn & Ánh Sáng (Top-Right HUD)
- **Chỉ số Hiệu năng (`FPS · ms | GPU/SW`)**: Đo thời gian xử lý thực tế từng khung hình thông qua `ClientPerfTelemetryGuard` (bỏ qua 5 khung khởi động warmup đầu tiên).
- **Chuyển Ánh Sáng (`LIGHT MODE`)**: Chuyển mượt giữa không gian hầm ngầm **Obsidian Vault** (`ObsidianLabPMREM`) và phòng kiểm toán sáng **Swiss Daylight** (`ClinicalDaylightPMREM`). Toàn bộ UI và Docs Reader cũng đổi bảng màu đồng bộ.
- **4 Chế Độ Camera (Camera Presets)**:
  1. `SOLVENCY PYRAMID` (`SOLVENCY`): Toàn cảnh kim tự tháp 5 tầng, cánh tay quang học Groth16, cặp drone chứng minh, bàn Console và buồng Witness Capsule.
  2. `PROOF PATH` (`PROOF_PATH`): Khóa góc quay theo đường dẫn xác minh `O(log N)` 4 chặng từ lá định chế đang chọn lên Gốc Chủ Quyền.
  3. `DVP ESCROW` (`DVP_ESCROW`): Cận cảnh cặp tia quang học vàng kim ISO 20022 `pacs.008` nối giữa bên mua và bên bán.
  4. `R1CS CUTAWAY` (`CUTAWAY`): Kích hoạt mặt cắt GLSL (`SectionCutawayGLSL` + `MerkleCrystalZigguratGLSL`) cắt lớp không gian để quan sát lõi tinh thể và đường viền cắt phát sáng.

### Bước 2: Thao Tác Trực Tiếp Trên Sân Khấu 3D
- **Kéo Chuột (Pointer Drag Orbit)**: Xoay camera tự do theo phương ngang (`yaw`) và góc ngẩng (`pitch`).
- **Rê Chuột (Raycast Hover)**: Đưa trỏ chuột lên bất kỳ bệ bạch kim hay tinh thể lá nào trong 16 định chế (`L0-0..L0-15`) để xem thẻ đọc trực tiếp trên thanh HUD: mã định chế, tên tổ chức, số dư, mã băm rút gọn và vai trò (`ACTIVE PROOF LEAF`, `PROOF SIBLING`, `COMPROMISED LEAF`, hoặc `ZK OPAQUE LEAF`).
- **Nhấp Chuột (Raycast Pick)**: Nhấp trực tiếp vào một định chế để chuyển ngay sang nhánh chứng minh của định chế đó — 4 ống dẫn `O(log N)`, 3 cầu băm leo nhánh và cặp tia DvP cập nhật tức thì mà **không hề hủy hay dựng lại WebGL canvas**.
- **Cụm Nút Tiện Ích Góc Dưới Phải**:
  - Nút `-` / `+` và tỷ lệ `%`: Thu nhỏ / phóng to 3D từng bước chính xác.
  - Nút `PAUSE` / `PLAY`: Tạm dừng hoặc tiếp tục đồng hồ mô phỏng.
  - Nút `RESET`: Trả góc quay và mức thu phóng về trạng thái chuẩn.

---

## 3. Thanh Điều Phối Kiểm Toán Sống 4 Pha / Living World Activity Choreography

Thanh **ZK LIVING PROOF** ở đáy sân khấu 3D kết nối trực tiếp tới bộ điều phối `zkActivityDirector.ts` (mỗi pha kéo dài `6.5` giây, trọn vòng `26` giây):

| Pha / Phase | Nhãn Hiển Thị (EN / VI) | Diễn Hoạt 3D Trực Tiếp Trên Sân Khấu |
| :--- | :--- | :--- |
| **01** | `Witness Seal` / `Niêm Phong Chứng Cứ Mù` | Buồng `Witness Capsule` phóng 4 cầu chứng cứ mù theo quỹ đạo cong vào các lá Merkle; cặp 2 drone chứng minh tinh thể chiếu tia làm mù nhân chứng vào các lá Pedersen; cánh tay quang học Groth16 khóa nhánh đầu vào; màn hình Console hiển thị `PEDERSEN BLINDING ACTIVE`. |
| **02** | `SNARK Prove` / `Sinh Bằng Chứng SNARK` | Cánh tay thấu kính quang học Groth16 hội tụ tia ngọc lục bảo dọc nhánh `L0 -> Root`, 3 vòng đồng mã hóa quay đồng tâm xác minh ghép cặp; các tia SNARK vàng-lam cùng 8 xung bát diện leo dọc cây lên Gốc Chủ Quyền; cặp drone bay xoắn ốc; Console hiển thị `OPTICAL PAIRING LOCK: 192 B`. |
| **03** | `Tamper Trap` / `Bắt Gọn Giả Mạo Sổ Cái` | Lá giả mạo `L0-14` phát hào quang đỏ; cặp 2 drone chứng minh vào thế kẹp kích hoạt hồ quang đánh chặn đỏ thẫm (crimson tamper-interception arcs) đồng thời cánh tay quang học khóa laser lệch băm bắt gian lận dưới `2ms` (`TAMPER ARC INTERCEPT <2MS`). |
| **04** | `Solvency OK` / `Xác Minh Khả Năng Thanh Toán` | Máy dập dấu Merkle đồng-ngọc lục bảo trên cánh tay quang học đóng triện khóa Vương miện toán học 8 tháp tinh thể phía trên Gốc Chủ Quyền, cặp drone hộ tống hai bên và phát tia xác nhận tới Console và Witness Capsule (`MERKLE-SEAL PRESS LOCKED · 0 BYTES EXPOSED`). |

- **Ghim Pha Thủ Công**: Nhấn bất kỳ nút `01..04` để ghim pha muốn quan sát (`PINNED`) và tạm tắt chế độ tự động xoay vòng.
- **Tự Động Xoay Vòng (`AUTO CYCLE` / `TỰ ĐỘNG`)**: Nhấn lại nút để khôi phục chu trình 4 pha liên tục.
- **Tự Động Ghi Đè Khi Phát Hiện Gian Lận**: Bất cứ khi nào bạn bật một kịch bản tấn công trên bảng điều khiển, sân khấu sẽ tự động khóa sang pha `03 Tamper Trap` cho đến khi sổ cái trở về trạng thái trung thực (`Honest Ledger`).

---

## 4. Bảng Điều Khiển Mật Mã Bên Phải / Right-Hand Command Console

1. **4 Thẻ KPI Thời Gian Thực**: Theo dõi tức thời On-Chain Reserves (`$524.80M` · `108.77%`), Committed Liabilities (`$482.50M` · `16 leaves · 4 hops`), R1CS Circuit (`240g` Poseidon2 so với `27,280g` SHA-256) và Basel III LCR (`>= 100.0% OK` hoặc `< 100% BREACH`).
2. **Mô Phỏng Tấn Công Maxwell & Giả Mạo Sổ Cái**:
   - Nhấn `SIMULATOR: MAXWELL -$42M` để chèn lá số dư âm `PHANTOM-NEG-999` (`-$42M`), tự động đưa camera về góc `PROOF_PATH`, chuyển tinh thể và vòng Groth16 sang cảnh báo đỏ cùng biểu ngữ `BREACH`.
   - Thử `Hide Liability` (giấu nợ `$42M`) hoặc `Tamper Sibling` (giả mạo nút kề), sau đó nhấn `Honest Ledger` để khôi phục kho hợp lệ.
3. **Nút Chuyển Nhanh R1CS · ISO 20022 DvP · Basel LCR**:
   - Đổi `POSEIDON2 (240G)` <-> `SHA-256 (27,280G)` để thấy tần số xung cổng mạch trên vòng xuyến `Groth16ProofRingGLSL` đổi ngay trên 3D.
   - Đổi `PACS.008 SETTLE` <-> `DVP ROLLBACK` để đưa camera sang `DVP_ESCROW` và quan sát tia quang học chuyển giữa dòng vàng kim thanh toán nguyên tử và dòng đỏ hoàn tác.
   - Đổi `LCR 35% PASS` <-> `LCR 60% BREACH` để chuyển nhanh giữa trạng thái đạt chuẩn thanh khoản và vi phạm áp lực rút tiền 60% + chiết khấu 15%.
4. **Bộ Chọn Bệ Định Chế (`L0-0` .. `L0-15`)**: Chọn nhanh 1 trong 16 tổ chức lưu ký và xem trực tiếp giá trị băm lá + mã `UETR` giao dịch DvP.
5. **Đóng Gói Tái Lập Xác Định (`SEAL ?REPLAY=`)**:
   - Nhấn `SEAL ?REPLAY=` để tạo token Base64URL kèm chữ ký SHA-256, gắn trực tiếp vào thanh địa chỉ `?replay=...` và sao chép liên kết vào bộ nhớ tạm.
   - Khi mở lại đường dẫn có `?replay=...`, ứng dụng tự động khôi phục đúng toàn bộ thông số và hiển thị `VERIFIED · SHA-256 OK` (hoặc `TAMPERED · REJECTED` nếu liên kết bị chỉnh sửa trái phép).

---

## 5. Năm Module Kiểm Toán Chuyên Sâu / 5 Deep Audit Workbench Tabs

Cuộn xuống phía dưới sân khấu 3D (hoặc dùng phím `1`–`5`) để thao tác chi tiết trên 5 phân hệ (`WorkbenchDeepSuite.tsx`):

1. **Tab 01 — Merkle-Sum Solvency & Fraud Lab (`SHA-256`)**: Điều chỉnh thanh trượt `On-Chain Reserves`, nhấp chọn từng tài khoản trong bảng 16 định chế, xem diễn giải từng bước băm lại từ `Level 0` đến `Level 4` và biểu đồ đối chiếu `ReserveProofChart`.
2. **Tab 02 — R1CS Circuit Inspector (`A * B = C`)**: Thay đổi số lượng người gửi (`1K` – `10M`), chọn hàm băm (`Poseidon2` / `SHA-256`) và độ rộng bit (`32 / 64 / 128`) để kiểm tra bảng benchmark `Groth16` / `PLONK` / `STARK` cùng các cổng ràng buộc mẫu.
3. **Tab 03 — Atomic ISO 20022 `pacs.008` DvP Clearing**: Chạy khớp lệnh nguyên tử hoặc giả lập `Cash Shortfall` / `Bond Shortfall`, kiểm chứng bất biến số dư trước-sau và xem/tải thông điệp XML `pacs.008.001.10`.
4. **Tab 04 — Continuous Epoch Chain (`#101..#112`) & Basel III LCR (`BCBS 238`)**: Chọn một kỳ lịch sử bất kỳ để thử xóa hồi tố `-$25M` và quan sát hiệu ứng dây chuyền `BROKEN_PREV_HASH_LINK`; kéo thanh trượt `Redemption Shock (25%–60%)` và `Market Haircut (0%–20%)`; tải biên bản kiểm toán JSON/CSV đã niêm phong SHA-256.
5. **Tab 05 — EU MiCA Điều 36 Multi-Custodian Ring-Fencing (`MICA-36`)**: Chọn phân hạng `Standard EMT (30%)` hoặc `Significant EMT (60%)`; chạy kịch bản `SVB Concentration Breach (48% + 122.73d WAM)` hay `Under-Banked Drift (24%)`; bấm **Auto-Rebalance** để hệ thống tự tính chuyển khoản bảo toàn từng cent về chuẩn MiCA và tải báo cáo JSON/CSV.

---

## 6. Khởi Chạy Môi Trường Cục Bộ / Local Quickstart

```bash
# 1. Frontend Workbench & Vitest Suite (Node.js 22)
cd web/zk-solvency-desk
npm ci
npm test
npm run dev

# 2. .NET 10 Minimal API & 60 xUnit Tests
cd services/zk-ledger-dotnet
dotnet test ZkLedger.sln -c Release
dotnet run --project src/ZkLedger.Api

# 3. Triển khai nhanh bằng Docker Compose
docker compose up --build
curl http://localhost:8080/health
```
