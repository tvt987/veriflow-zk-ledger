export type Locale = "en" | "vi";

export interface Dictionary {
  brandEdition: string;
  brandSubtitle: string;
  auditEpoch: string;
  sovereignRoot: string;
  statusSolvent: string;
  statusBreachPrefix: string;
  kpiReservesLabel: string;
  kpiLiabilitiesLabel: string;
  kpiDepositorsMeta: (count: number, depth: number) => string;
  kpiCoverageLabel: string;
  kpiExcessBuffer: string;
  kpiComplexityLabel: string;
  kpiVerdictLabel: string;
  verdictVerified: string;
  verdictRejected: string;
  hopsUnit: string;
  tab01Title: string;
  tab02Title: string;
  tab03Title: string;
  tab04Title: string;
  tab05Title: string;
  loadingModule: string;
  loadingVault3d: string;
  // Tab 01 Merkle
  fraudTitle: string;
  fraudSubtitle: string;
  btnHonestLedger: string;
  btnNegBalance: string;
  btnHideLiability: string;
  btnTamperSibling: string;
  btnReserveDeficit: string;
  sliderReservesLabel: string;
  ratioSuffix: string;
  vaultKicker: string;
  vaultActivePath: string;
  vaultHint: string;
  vaultInspectPrefix: string;
  vaultBreachPrefix: string;
  vaultLegendBeam: string;
  vaultLegendCompromised: string;
  vaultLegendSiblings: (count: number) => string;
  vaultLegendOpaque: string;
  ledgerKickerPrefix: string;
  ledgerTitle: (count: number) => string;
  ledgerSelectTag: string;
  colLeaf: string;
  colDepositorId: string;
  colInstitution: string;
  colJur: string;
  colCommittedBalance: string;
  colLeafSha: string;
  verifierKicker: string;
  verifierTitle: (userId: string) => string;
  verifierOkTitle: string;
  verifierStep0Title: (leafIdx: number) => string;
  verifierRangeOk: string;
  verifierRangeBreach: string;
  verifierFinalTitle: string;
  // Tab 02 R1CS
  r1csKicker: string;
  r1csTitle: string;
  r1csScaleLabel: (count: string) => string;
  r1csHashLabel: string;
  r1csHashNote: string;
  r1csRangeLabel: string;
  r1csRangeNote: (bits: number, gates: number) => string;
  r1csInclusionGates: string;
  r1csInclusionMeta: string;
  r1csEpochGates: string;
  r1csEpochMeta: (users: string) => string;
  r1csWitnessSize: string;
  r1csWitnessMeta: string;
  r1csTreeDepth: string;
  r1csMatrixKicker: string;
  r1csMatrixTitle: string;
  r1csGateKicker: string;
  r1csGateTitle: string;
  // Tab 03 DvP
  dvpKicker: string;
  dvpTitle: string;
  dvpSecurityLabel: string;
  dvpQtyLabel: string;
  dvpFaultLabel: string;
  dvpBtnAtomic: string;
  dvpBtnCashFail: string;
  dvpBtnBondFail: string;
  dvpXmlKicker: string;
  dvpXmlTitle: string;
  dvpCopyXml: string;
  dvpCopiedXml: string;
  dvpCertKicker: string;
  dvpCertTitle: string;
  dvpExportCert: string;
  dvpExportedCert: string;
  // Tab 04 Epoch Chain & Basel III LCR
  epochKicker: string;
  epochTitle: string;
  epochShockLabel: (pct: number) => string;
  epochHaircutLabel: (pct: number) => string;
  epochTamperLabel: string;
  epochBtnHonestChain: string;
  epochBtnTamper104: string;
  epochBtnTamper106: string;
  epochBtnTamper110: string;
  epochExportJson: string;
  epochExportCsv: string;
  epochExportedTag: string;
  epochKpiContinuity: string;
  epochKpiLatestLcr: string;
  epochKpiEligibleHqla: string;
  epochKpiNetOutflows: string;
  epochChartKicker: string;
  epochChartTitle: string;
  epochHqlaKicker: string;
  epochHqlaTitle: string;
  epochLedgerKicker: string;
  epochLedgerTitle: string;
  epochInspectorKicker: string;
  epochInspectorTitle: (epNum: number) => string;
  // Tab 05 EU MiCA Art. 36 Multi-Custodian Ring-Fencing
  micaKicker: string;
  micaTitle: string;
  micaTierLabel: string;
  micaTierStandard: string;
  micaTierSignificant: string;
  micaScenarioLabel: string;
  micaBtnCompliant: string;
  micaBtnSvbBreach: string;
  micaBtnUnderBanked: string;
  micaBtnAutoRebalance: string;
  micaExportJson: string;
  micaExportCsv: string;
  micaExportedTag: string;
  micaKpiBankFloor: string;
  micaKpiMaxBank: string;
  micaKpiTBillWam: string;
  micaKpiHhi: string;
  micaChartKicker: string;
  micaChartTitle: string;
  micaChartCapLabel: string;
  micaRulesKicker: string;
  micaRulesTitle: string;
  micaVaultsKicker: string;
  micaVaultsTitle: string;
  micaRebalanceKicker: string;
  micaRebalanceTitle: string;
  // Charts & Footer
  chartLeftKicker: string;
  chartLeftTitle: string;
  chartCoverageSuffix: string;
  chartOnChainReserves: string;
  chartRootLiabilities: string;
  chartSolvencyRatio: string;
  chartMandateLabel: string;
  chartBufferPrefix: string;
  chartRightKicker: (users: string, hash: string) => string;
  chartRightTitle: string;
  chartDepthPrefix: string;
  footerLeft: string;
  footerRight: string;
}

export const TRANSLATIONS: Record<Locale, Dictionary> = {
  en: {
    brandEdition: "ZURICH AUDIT DESK v3.0",
    brandSubtitle:
      "Zero-Knowledge Proof-of-Solvency (SHA-256 Merkle Sum), Epoch Chain, Basel III LCR, EU MiCA Art. 36 & ISO 20022 DvP",
    auditEpoch: "AUDIT EPOCH",
    sovereignRoot: "SOVEREIGN ROOT",
    statusSolvent: "SOLVENT // ZK PROOF VERIFIED",
    statusBreachPrefix: "BREACH //",
    kpiReservesLabel: "VERIFIED ON-CHAIN RESERVES",
    kpiLiabilitiesLabel: "MERKLE ROOT LIABILITIES",
    kpiDepositorsMeta: (count, depth) => `${count} depositors // depth ${depth}`,
    kpiCoverageLabel: "RESERVE COVERAGE RATIO",
    kpiExcessBuffer: "Excess buffer",
    kpiComplexityLabel: "PROOF COMPLEXITY",
    kpiVerdictLabel: "INVARIANT VERDICT",
    verdictVerified: "VERIFIED",
    verdictRejected: "REJECTED",
    hopsUnit: "HOPS",
    tab01Title: "01 // 3D MERKLE VAULT & SOLVENCY",
    tab02Title: "02 // R1CS & GROTH16 BENCH",
    tab03Title: "03 // ISO 20022 ATOMIC DVP",
    tab04Title: "04 // EPOCH CHAIN & BASEL LCR",
    tab05Title: "05 // EU MICA ART. 36 RING-FENCE",
    loadingModule: "HYDRATING CRYPTOGRAPHIC WORKBENCH CHUNK...",
    loadingVault3d: "INITIALIZING WEBGL 3D MERKLE SOLVENCY VAULT...",
    fraudTitle: "ADVERSARIAL FRAUD & SOLVENCY STRESS SIMULATOR",
    fraudSubtitle:
      "Test Maxwell / Buterin Proof-of-Solvency invariants against real cryptographic tampering",
    btnHonestLedger: "HONEST LEDGER",
    btnNegBalance: "INJECT NEGATIVE-BALANCE FRAUD",
    btnHideLiability: "HIDE $42M LIABILITY",
    btnTamperSibling: "TAMPER SIBLING HASH",
    btnReserveDeficit: "RESERVE DEFICIT (-$42M)",
    sliderReservesLabel: "VERIFIED ON-CHAIN CUSTODY RESERVES",
    ratioSuffix: "RATIO",
    vaultKicker: "SUBTERRANEAN ZURICH BULLION VAULT // 5-LEVEL MERKLE-SUM ZIGGURAT",
    vaultActivePath: "ACTIVE PATH",
    vaultHint:
      "CLICK ANY OF 16 3D PEDESTALS TO TRACE PROOF // DRAG ORBIT // CTRL+SCROLL OR +/- ZOOM",
    vaultInspectPrefix: "INSPECTING",
    vaultBreachPrefix: "ZK INVARIANT BROKEN //",
    vaultLegendBeam: "VERIFIED INCLUSION BEAM",
    vaultLegendCompromised: "COMPROMISED BRANCH",
    vaultLegendSiblings: (count) => `O(LOG N) PROOF SIBLINGS (${count})`,
    vaultLegendOpaque: "ZERO-KNOWLEDGE OPAQUE LEAVES",
    ledgerKickerPrefix: "INSTITUTIONAL LIABILITY LEAF REGISTER //",
    ledgerTitle: (count) => `Depositor Accounts (${count} Active Leaves)`,
    ledgerSelectTag: "SELECT ROW TO AUDIT PROOF",
    colLeaf: "LEAF",
    colDepositorId: "DEPOSITOR ID",
    colInstitution: "INSTITUTION",
    colJur: "JUR",
    colCommittedBalance: "COMMITTED BALANCE",
    colLeafSha: "LEAF SHA-256",
    verifierKicker: "CLIENT-SIDE SHA-256 VERIFIER // ZERO-KNOWLEDGE PRIVACY",
    verifierTitle: (userId) => `O(log N) Inclusion Proof Trace: ${userId}`,
    verifierOkTitle: "[OK] CRYPTOGRAPHIC SOLVENCY VERIFIED",
    verifierStep0Title: (leafIdx) => `STEP 0 // LEAF COMMITMENT (L0-${leafIdx})`,
    verifierRangeOk: "RANGE >= 0 OK",
    verifierRangeBreach: "NEGATIVE RANGE VIOLATION",
    verifierFinalTitle: "FINAL ASSERTION // SOVEREIGN ROOT & RESERVE INEQUALITY",
    r1csKicker: "ARITHMETIC CIRCUIT COMPILER // RANK-1 CONSTRAINT SYSTEM (A * B = C)",
    r1csTitle: "zk-SNARK Proof-of-Solvency Circuit Parameterizer",
    r1csScaleLabel: (count) => `DEPOSITOR SCALE (1K -> 10M ACCOUNTS): ${count}`,
    r1csHashLabel: "IN-CIRCUIT HASH GADGET",
    r1csHashNote:
      "Algebraic S-box hash cuts R1CS constraint overhead by 113x vs bitwise SHA-256.",
    r1csRangeLabel: "NON-NEGATIVITY RANGE PROOF BIT WIDTH",
    r1csRangeNote: (bits, gates) =>
      `Enforces 0 <= balance < 2^${bits} via ${gates} boolean + linear gates/leaf.`,
    r1csInclusionGates: "INCLUSION R1CS GATES",
    r1csInclusionMeta: "Per depositor O(log N) proof",
    r1csEpochGates: "FULL EPOCH R1CS GATES",
    r1csEpochMeta: (users) => `All ${users} leaves + merges`,
    r1csWitnessSize: "WITNESS VECTOR SIZE",
    r1csWitnessMeta: "32-byte BN254 scalar wires",
    r1csTreeDepth: "MERKLE TREE DEPTH",
    r1csMatrixKicker: "CRYPTOGRAPHIC BACKEND COMPARISON",
    r1csMatrixTitle: "Groth16 vs PLONK vs STARK Benchmark Matrix",
    r1csGateKicker: "WIRE ASSIGNMENT TRACE // A * B = C",
    r1csGateTitle: "R1CS Arithmetic Gate Inspector",
    dvpKicker: "PROGRAMMABLE CLEARING ENGINE // ISO 20022 PACS.008.001.10 (DVP MODEL 1)",
    dvpTitle: "Atomic Delivery-vs-Payment: Tokenized Sovereign Bond vs Wholesale CBDC",
    dvpSecurityLabel: "TOKENIZED SOVEREIGN SECURITY (ISIN)",
    dvpQtyLabel: "DELIVERY QUANTITY (PAR UNITS)",
    dvpFaultLabel: "ATOMICITY & PRINCIPAL-RISK FAULT SCENARIO",
    dvpBtnAtomic: "ATOMIC SWAP",
    dvpBtnCashFail: "CASH SHORTFALL",
    dvpBtnBondFail: "BOND SHORTFALL",
    dvpXmlKicker: "SWIFT / FINPLUS INTERBANK MESSAGE",
    dvpXmlTitle: "Canonical ISO 20022 pacs.008.001.10 XML",
    dvpCopyXml: "COPY XML",
    dvpCopiedXml: "COPIED XML",
    dvpCertKicker: "CRYPTOGRAPHIC AUDIT CERTIFICATE // SHA-256 SEAL",
    dvpCertTitle: "Signed Proof-of-Solvency JSON Attestation",
    dvpExportCert: "EXPORT SIGNED JSON CERTIFICATE",
    dvpExportedCert: "CERTIFICATE EXPORTED",
    epochKicker: "BCBS 238 LIQUIDITY STRESS & IMMUTABLE EPOCH HASH-CHAIN (#101..#112)",
    epochTitle: "Continuous Epoch Solvency Chain & Basel III Liquidity Coverage Ratio (LCR)",
    epochShockLabel: (pct) => `30-DAY BANK-RUN REDEMPTION SHOCK: ${pct}%`,
    epochHaircutLabel: (pct) => `SOVEREIGN MARKET HAIRCUT STRESS: +${pct}%`,
    epochTamperLabel: "RETROACTIVE LIABILITY ERASURE ATTACK (-$25M HISTORICAL TAMPER)",
    epochBtnHonestChain: "HONEST 12-EPOCH CHAIN",
    epochBtnTamper104: "ERASE EPOCH #104",
    epochBtnTamper106: "ERASE EPOCH #106",
    epochBtnTamper110: "ERASE EPOCH #110",
    epochExportJson: "EXPORT TRANSCRIPT JSON",
    epochExportCsv: "EXPORT TRANSCRIPT CSV",
    epochExportedTag: "TRANSCRIPT EXPORTED",
    epochKpiContinuity: "HASH-CHAIN CONTINUITY",
    epochKpiLatestLcr: "EPOCH #112 BASEL III LCR",
    epochKpiEligibleHqla: "ELIGIBLE STOCK OF HQLA",
    epochKpiNetOutflows: "30-DAY NET CASH OUTFLOWS",
    epochChartKicker: "12-EPOCH LONGITUDINAL TELEMETRY // EPOCH #101 -> #112",
    epochChartTitle: "Solvency Ratio vs Basel III LCR Under Bank-Run Shock",
    epochHqlaKicker: "BCBS 238 COLLATERAL COMPOSITION // HAIRCUT WATERFALL",
    epochHqlaTitle: "HQLA Tier Eligibility & Term-Encumbered Reserve Split",
    epochLedgerKicker: "PREVIOUS-ROOT HASH-CHAIN LEDGER // CLICK EPOCH TO INSPECT",
    epochLedgerTitle: "Epoch #101..#112 Cryptographic Continuity Register",
    epochInspectorKicker: "EPOCH CRYPTOGRAPHIC TRANSCRIPT INSPECTOR",
    epochInspectorTitle: (epNum) => `Epoch #${epNum} Previous-Root Pointer & LCR Proof`,
    micaKicker: "REGULATION (EU) 2023/1114 // MICA ART. 36, 38 & 54 EMT SAFEGUARDING",
    micaTitle: "EU MiCA Multi-Custodian Reserve Ring-Fencing & Concentration Risk Engine",
    micaTierLabel: "E-MONEY TOKEN (EMT) CLASSIFICATION",
    micaTierStandard: "STANDARD EMT (>= 30% BANKS)",
    micaTierSignificant: "SIGNIFICANT EMT (>= 60% BANKS)",
    micaScenarioLabel: "CONCENTRATION RISK & AUTOMATED REBALANCE CONTROLS",
    micaBtnCompliant: "COMPLIANT RING-FENCE",
    micaBtnSvbBreach: "SIMULATE SVB-STYLE SINGLE-BANK CONCENTRATION BREACH (48%)",
    micaBtnUnderBanked: "LOW BANK FLOOR (24%)",
    micaBtnAutoRebalance: "AUTO-REBALANCE TO MICA-COMPLIANT RING-FENCE",
    micaExportJson: "EXPORT MICA ATTESTATION JSON",
    micaExportCsv: "EXPORT SCHEDULE CSV",
    micaExportedTag: "EXPORTED",
    micaKpiBankFloor: "CREDIT INSTITUTION DEPOSITS",
    micaKpiMaxBank: "MAX SINGLE-BANK EXPOSURE",
    micaKpiTBillWam: "SOVEREIGN T-BILL WAM",
    micaKpiHhi: "CONCENTRATION INDEX (HHI)",
    micaChartKicker: "COUNTERPARTY CONCENTRATION TELEMETRY // 25% HARD CAP",
    micaChartTitle: "Multi-Custodian Reserve Allocation vs MiCA Thresholds",
    micaChartCapLabel: "25.0% SINGLE-BANK CAP",
    micaRulesKicker: "STATUTORY RULE ENGINE // 5 MANDATORY MICA CHECKS",
    micaRulesTitle: "EU MiCA Article 36 / 38 / 54 Compliance Scorecard",
    micaVaultsKicker: "SEGREGATED MULTI-CUSTODIAN RESERVE REGISTER",
    micaVaultsTitle: "Tier-1 G-SIB Banks, Sovereign T-Bills & On-Chain MPC Vaults",
    micaRebalanceKicker: "DETERMINISTIC REBALANCE EXECUTION TRAIL",
    micaRebalanceTitle: "Automated Ring-Fence Transfers & Duration Roll Log",
    chartLeftKicker: "ANALYTICAL TELEMETRY // CAPITAL ADEQUACY",
    chartLeftTitle: "Reserve Coverage Ratio & Solvency Mandate",
    chartCoverageSuffix: "COVERAGE",
    chartOnChainReserves: "ON-CHAIN RESERVES",
    chartRootLiabilities: "ROOT LIABILITIES",
    chartSolvencyRatio: "SOLVENCY RATIO",
    chartMandateLabel: "100.0% MANDATE",
    chartBufferPrefix: "BUFFER:",
    chartRightKicker: (users, hash) => `ZK CIRCUIT TELEMETRY // ${users} ACCOUNTS (${hash})`,
    chartRightTitle: "Proof Cost Comparison: Groth16 vs PLONK vs STARK",
    chartDepthPrefix: "DEPTH",
    footerLeft:
      "VERIFLOW ZK-LEDGER v3.0 // DETERMINISTIC .NET 10 + TYPESCRIPT SHA-256 MERKLE-SUM, BASEL III LCR & EU MICA TWIN",
    footerRight:
      "ARCHITECT: TRUONG VAN TINH (GITHUB.COM/TVT987/VERIFLOW-ZK-LEDGER) // STRICT OWASP CSP LIVE CLIENT VERIFIER",
  },
  vi: {
    brandEdition: "BÀN KIỂM TOÁN ZURICH v3.0",
    brandSubtitle:
      "Chứng minh Thanh toán ZK (Cây Tổng Merkle SHA-256), Chuỗi Kỳ, Basel III LCR, EU MiCA Điều 36 & DvP ISO 20022",
    auditEpoch: "KỲ KIỂM TOÁN",
    sovereignRoot: "GỐC CHỦ QUYỀN",
    statusSolvent: "ĐỦ THANH TOÁN // ĐÃ XÁC MINH ZK",
    statusBreachPrefix: "VI PHẠM //",
    kpiReservesLabel: "DỰ TRỮ ON-CHAIN ĐÃ XÁC MINH",
    kpiLiabilitiesLabel: "TỔNG NGHĨA VỤ GỐC MERKLE",
    kpiDepositorsMeta: (count, depth) => `${count} định chế // độ sâu ${depth}`,
    kpiCoverageLabel: "TỶ LỆ BAO PHỦ DỰ TRỮ",
    kpiExcessBuffer: "Đệm dự trữ",
    kpiComplexityLabel: "ĐỘ PHỨC TẠP CHỨNG MINH",
    kpiVerdictLabel: "KẾT LUẬN BẤT BIẾN",
    verdictVerified: "HỢP LỆ",
    verdictRejected: "BỊ TỪ CHỐI",
    hopsUnit: "BƯỚC",
    tab01Title: "01 // KHO MERKLE 3D & THANH TOÁN",
    tab02Title: "02 // MẠCH R1CS & GROTH16",
    tab03Title: "03 // DVP NGUYÊN TỬ ISO 20022",
    tab04Title: "04 // CHUỖI KỲ & BASEL III LCR",
    tab05Title: "05 // TÁCH BIỆT DỰ TRỮ EU MICA 36",
    loadingModule: "ĐANG NẠP PHÂN MẢNH BÀN KIỂM TOÁN MẬT MÃ...",
    loadingVault3d: "ĐANG KHỞI TẠO KHO MERKLE 3D WEBGL...",
    fraudTitle: "MÔ PHỎNG TẤN CÔNG GIAN LẬN & KIỂM TRA SỨC CHỊU ĐỰNG",
    fraudSubtitle:
      "Kiểm thử bất biến Maxwell / Buterin Proof-of-Solvency trước các hành vi giả mạo mật mã",
    btnHonestLedger: "SỔ CÁI TRUNG THỰC",
    btnNegBalance: "CHÈN SỐ DƯ ÂM (-$42M)",
    btnHideLiability: "ẨN $42M NGHĨA VỤ",
    btnTamperSibling: "SỬA BĂM NHÁNH KỀ",
    btnReserveDeficit: "THIẾU HỤT DỰ TRỮ (-$42M)",
    sliderReservesLabel: "DỰ TRỮ LƯU KÝ ON-CHAIN ĐÃ XÁC MINH",
    ratioSuffix: "TỶ LỆ",
    vaultKicker: "HẦM NGẦM VÀNG MẬT MÃ ZURICH // THÁP BẬC MERKLE-SUM 5 TẦNG",
    vaultActivePath: "ĐƯỜNG DẪN ĐANG XÁC MINH",
    vaultHint:
      "CHỌN 1 TRONG 16 BỆ 3D ĐỂ TRUY VẾT // KÉO XOAY // CTRL+CUỘN HOẶC +/- THU PHÓNG",
    vaultInspectPrefix: "ĐANG SOI",
    vaultBreachPrefix: "PHÁ VỠ BẤT BIẾN ZK //",
    vaultLegendBeam: "TIA XÁC MINH HỢP LỆ",
    vaultLegendCompromised: "NHÁNH BỊ XÂM PHẠM",
    vaultLegendSiblings: (count) => `NHÁNH KỀ O(LOG N) (${count})`,
    vaultLegendOpaque: "LÁ ẨN DANH ZERO-KNOWLEDGE",
    ledgerKickerPrefix: "SỔ ĐĂNG KÝ LÁ NGHĨA VỤ ĐỊNH CHẾ //",
    ledgerTitle: (count) => `Tài khoản Định chế (${count} Lá Hoạt Động)`,
    ledgerSelectTag: "CHỌN DÒNG ĐỂ KIỂM TOÁN",
    colLeaf: "LÁ",
    colDepositorId: "MÃ ĐỊNH CHẾ",
    colInstitution: "TỔ CHỨC LƯU KÝ",
    colJur: "KV",
    colCommittedBalance: "SỐ DƯ CAM KẾT",
    colLeafSha: "BĂM LÁ SHA-256",
    verifierKicker: "BỘ XÁC MINH SHA-256 PHÍA TRÌNH DUYỆT // BẢO MẬT ZERO-KNOWLEDGE",
    verifierTitle: (userId) => `Truy vết Chứng minh O(log N): ${userId}`,
    verifierOkTitle: "[OK] ĐÃ XÁC MINH KHẢ NĂNG THANH TOÁN BẰNG MẬT MÃ",
    verifierStep0Title: (leafIdx) => `BƯỚC 0 // CAM KẾT LÁ (L0-${leafIdx})`,
    verifierRangeOk: "MIỀN >= 0 HỢP LỆ",
    verifierRangeBreach: "VI PHẠM MIỀN SỐ DƯ ÂM",
    verifierFinalTitle: "KHẲNG ĐỊNH CUỐI // GỐC CHỦ QUYỀN & BẤT ĐẲNG THỨC DỰ TRỮ",
    r1csKicker: "TRÌNH BIÊN DỊCH MẠCH SỐ HỌC // HỆ RÀNG BUỘC R1CS (A * B = C)",
    r1csTitle: "Cấu hình Mạch zk-SNARK Chứng minh Khả năng Thanh toán",
    r1csScaleLabel: (count) => `QUY MÔ NGƯỜI GỬI TIỀN (1K -> 10M TÀI KHOẢN): ${count}`,
    r1csHashLabel: "HÀM BĂM TRONG MẠCH",
    r1csHashNote:
      "Hàm băm đại số S-box giảm 113 lần số cổng R1CS so với SHA-256 theo bit.",
    r1csRangeLabel: "ĐỘ RỘNG BIT CHỨNG MINH KHÔNG ÂM",
    r1csRangeNote: (bits, gates) =>
      `Ràng buộc 0 <= số dư < 2^${bits} bằng ${gates} cổng boolean + tuyến tính mỗi lá.`,
    r1csInclusionGates: "CỔNG R1CS MỖI CHỨNG MINH",
    r1csInclusionMeta: "Chứng minh O(log N) cho từng định chế",
    r1csEpochGates: "TỔNG CỔNG R1CS TOÀN KỲ",
    r1csEpochMeta: (users) => `Toàn bộ ${users} lá + nút gộp`,
    r1csWitnessSize: "KÍCH THƯỚC VECTOR NHÂN CHỨNG",
    r1csWitnessMeta: "Dây vô hướng BN254 32-byte",
    r1csTreeDepth: "ĐỘ SÂU CÂY MERKLE",
    r1csMatrixKicker: "SO SÁNH HỆ CHỨNG MINH MẬT MÃ",
    r1csMatrixTitle: "Ma trận Hiệu năng Groth16 vs PLONK vs STARK",
    r1csGateKicker: "TRUY VẾT GÁN DÂY // A * B = C",
    r1csGateTitle: "Trình Kiểm định Cổng Số học R1CS",
    dvpKicker: "ĐỘNG CƠ THANH TOÁN LẬP TRÌNH // ISO 20022 PACS.008.001.10 (DVP MÔ HÌNH 1)",
    dvpTitle: "Thanh toán DvP Nguyên tử: Trái phiếu Chính phủ Token hóa vs wCBDC",
    dvpSecurityLabel: "CHỨNG KHOÁN CHÍNH PHỦ TOKEN HÓA (ISIN)",
    dvpQtyLabel: "KHỐI LƯỢNG CHUYỂN GIAO (MỆNH GIÁ)",
    dvpFaultLabel: "KỊCH BẢN LỖI NGUYÊN TỬ & RỦI RO GỐC",
    dvpBtnAtomic: "HOÁN ĐỔI NGUYÊN TỬ",
    dvpBtnCashFail: "THIẾU TIỀN wCBDC",
    dvpBtnBondFail: "THIẾU TRÁI PHIẾU",
    dvpXmlKicker: "ĐIỆN LIÊN NGÂN HÀNG SWIFT / FINPLUS",
    dvpXmlTitle: "Chuẩn XML ISO 20022 pacs.008.001.10",
    dvpCopyXml: "SAO CHÉP XML",
    dvpCopiedXml: "ĐÃ SAO CHÉP XML",
    dvpCertKicker: "CHỨNG THƯ KIỂM TOÁN MẬT MÃ // NIÊM PHONG SHA-256",
    dvpCertTitle: "Bản Chứng thực Khả năng Thanh toán JSON Đã Ký",
    dvpExportCert: "XUẤT CHỨNG THƯ JSON ĐÃ KÝ",
    dvpExportedCert: "ĐÃ XUẤT CHỨNG THƯ",
    epochKicker: "KIỂM TRA THANH KHOẢN BCBS 238 & CHUỖI BĂM KỲ BẤT BIẾN (#101..#112)",
    epochTitle: "Chuỗi Kỳ Kiểm toán Liên tục & Tỷ lệ Bảo đảm Thanh khoản Basel III (LCR)",
    epochShockLabel: (pct) => `CÚ SỐC RÚT TIỀN HÀNG LOẠT 30 NGÀY: ${pct}%`,
    epochHaircutLabel: (pct) => `CẮT GIẢM GIÁ TRỊ TRÁI PHIẾU KHI BÁN THÁO: +${pct}%`,
    epochTamperLabel: "TẤN CÔNG XÓA HỒI TỐ NGHĨA VỤ (-$25M SỬA LỊCH SỬ)",
    epochBtnHonestChain: "CHUỖI 12 KỲ TRUNG THỰC",
    epochBtnTamper104: "XÓA LỊCH SỬ KỲ #104",
    epochBtnTamper106: "XÓA LỊCH SỬ KỲ #106",
    epochBtnTamper110: "XÓA LỊCH SỬ KỲ #110",
    epochExportJson: "XUẤT BIÊN BẢN JSON",
    epochExportCsv: "XUẤT BIÊN BẢN CSV",
    epochExportedTag: "ĐÃ XUẤT BIÊN BẢN",
    epochKpiContinuity: "TÍNH LIÊN TỤC CHUỖI BĂM",
    epochKpiLatestLcr: "BASEL III LCR KỲ #112",
    epochKpiEligibleHqla: "TÀI SẢN THANH KHOẢN CAO (HQLA)",
    epochKpiNetOutflows: "DÒNG TIỀN RA RÒNG 30 NGÀY",
    epochChartKicker: "CHUỖI THỜI GIAN 12 KỲ // KỲ #101 -> #112",
    epochChartTitle: "Tỷ lệ Thanh toán vs Basel III LCR Dưới Cú Sốc Rút Tiền",
    epochHqlaKicker: "CƠ CẤU TÀI SẢN BẢO ĐẢM BCBS 238 // TỶ LỆ CHIẾT KHẤU",
    epochHqlaTitle: "Phân tầng HQLA Đủ Điều kiện & Tài sản Khóa Kỳ hạn",
    epochLedgerKicker: "SỔ CÁI LIÊN KẾT BĂM GỐC TRƯỚC // CHỌN KỲ ĐỂ KIỂM ĐỊNH",
    epochLedgerTitle: "Sổ Đăng ký Tính Liên tục Mật mã Kỳ #101..#112",
    epochInspectorKicker: "BỘ KIỂM ĐỊNH BIÊN BẢN MẬT MÃ THEO KỲ",
    epochInspectorTitle: (epNum) => `Kỳ #${epNum}: Con trỏ Băm Gốc Trước & Chứng minh LCR`,
    micaKicker: "QUY ĐỊNH (EU) 2023/1114 // MICA ĐIỀU 36, 38 & 54 BẢO VỆ DỰ TRỮ EMT",
    micaTitle: "Kiểm định Tách biệt Dự trữ Đa Lưu ký EU MiCA & Rủi ro Tập trung Đối tác",
    micaTierLabel: "PHÂN HẠNG TOKEN TIỀN ĐIỆN TỬ (EMT)",
    micaTierStandard: "EMT TIÊU CHUẨN (>= 30% NGÂN HÀNG)",
    micaTierSignificant: "EMT TRỌNG YẾU (>= 60% NGÂN HÀNG)",
    micaScenarioLabel: "MÔ PHỎNG RỦI RO TẬP TRUNG & TÁI CÂN BẰNG TỰ ĐỘNG",
    micaBtnCompliant: "TÁCH BIỆT CHUẨN MICA",
    micaBtnSvbBreach: "MÔ PHỎNG VI PHẠM TẬP TRUNG ĐƠN NGÂN HÀNG KIỂU SVB (48%)",
    micaBtnUnderBanked: "THIẾU SÀN NGÂN HÀNG (24%)",
    micaBtnAutoRebalance: "TỰ ĐỘNG TÁI CÂN BẰNG VỀ CHUẨN MICA",
    micaExportJson: "XUẤT CHỨNG THƯ MICA JSON",
    micaExportCsv: "XUẤT LỊCH BIỂU CSV",
    micaExportedTag: "ĐÃ XUẤT",
    micaKpiBankFloor: "TIỀN GỬI TẠI TỔ CHỨC TÍN DỤNG",
    micaKpiMaxBank: "RỦI RO TẬP TRUNG 1 NGÂN HÀNG",
    micaKpiTBillWam: "KỲ HẠN BÌNH QUÂN TÍN PHIẾU",
    micaKpiHhi: "CHỈ SỐ TẬP TRUNG (HHI)",
    micaChartKicker: "ĐO LƯỜNG RỦI RO TẬP TRUNG ĐỐI TÁC // TRẦN CỨNG 25%",
    micaChartTitle: "Phân bổ Dự trữ Đa Lưu ký vs Ngưỡng Quy định MiCA",
    micaChartCapLabel: "TRẦN 25.0% MỖI NGÂN HÀNG",
    micaRulesKicker: "ĐỘNG CƠ LUẬT PHÁP LÝ // 5 TIÊU CHÍ BẮT BUỘC MICA",
    micaRulesTitle: "Bảng Điểm Tuân thủ EU MiCA Điều 36 / 38 / 54",
    micaVaultsKicker: "SỔ ĐĂNG KÝ DỰ TRỮ ĐA LƯU KÝ TÁCH BIỆT",
    micaVaultsTitle: "Ngân hàng G-SIB Hạng 1, Tín phiếu Kho bạc & Kho MPC On-Chain",
    micaRebalanceKicker: "NHẬT KÝ THỰC THI TÁI CÂN BẰNG TẤT ĐỊNH",
    micaRebalanceTitle: "Lệnh Điều chuyển Tách biệt & Đảo Kỳ hạn Tự động",
    chartLeftKicker: "ĐO LƯỜNG PHÂN TÍCH // AN TOÀN VỐN",
    chartLeftTitle: "Tỷ lệ Bao phủ Dự trữ & Ngưỡng Bắt buộc",
    chartCoverageSuffix: "BAO PHỦ",
    chartOnChainReserves: "DỰ TRỮ ON-CHAIN",
    chartRootLiabilities: "NGHĨA VỤ GỐC",
    chartSolvencyRatio: "TỶ LỆ THANH TOÁN",
    chartMandateLabel: "NGƯỠNG 100.0%",
    chartBufferPrefix: "ĐỆM:",
    chartRightKicker: (users, hash) => `ĐO LƯỜNG MẠCH ZK // ${users} TÀI KHOẢN (${hash})`,
    chartRightTitle: "So sánh Chi phí Chứng minh: Groth16 vs PLONK vs STARK",
    chartDepthPrefix: "ĐỘ SÂU",
    footerLeft:
      "VERIFLOW ZK-LEDGER v3.0 // BẢN SONG SINH SHA-256 .NET 10 + TYPESCRIPT MERKLE-SUM, BASEL III LCR & EU MICA",
    footerRight:
      "KIẾN TRÚC SƯ: TRƯƠNG VĂN TÌNH (GITHUB.COM/TVT987/VERIFLOW-ZK-LEDGER) // BỘ XÁC MINH TRỰC TIẾP CHUẨN OWASP CSP",
  },
};
