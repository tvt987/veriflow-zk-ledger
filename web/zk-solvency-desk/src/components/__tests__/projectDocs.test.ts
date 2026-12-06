import { describe, expect, it } from "vitest";
import {
  PROJECT_DOCS,
  extractDocHeadings,
  isSafeHref,
  parseMarkdownBlocks,
  slugifyHeading,
  tokenizeInlineMarkdown,
} from "../../docs/projectDocsRegistry";

const FORBIDDEN_EMOJI_OR_DINGBAT_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
const FORBIDDEN_HTML_INJECTION_RE =
  /<\s*(script|iframe|object|embed|style|svg)\b|\bon(?:error|load|click|mouseover)\s*=|javascript:/i;

describe("Wave 18 Project Documentation Dossier (veriflow-zk-ledger)", () => {
  it("loads all 4 standalone markdown docs non-empty with ordered codes and filenames", () => {
    expect(PROJECT_DOCS).toHaveLength(4);
    expect(PROJECT_DOCS.map((d) => d.code)).toEqual(["01", "02", "03", "04"]);
    expect(PROJECT_DOCS.map((d) => d.fileName)).toEqual([
      "docs/01-project-overview.md",
      "docs/02-user-guide.md",
      "docs/03-tech-architecture.md",
      "docs/04-engineering-skills.md",
    ]);

    for (const doc of PROJECT_DOCS) {
      expect(doc.raw.trim().length).toBeGreaterThan(3000);
      expect(doc.tabLabelVi.length).toBeGreaterThan(4);
      expect(doc.tabLabelEn.length).toBeGreaterThan(4);
      expect(doc.titleVi.length).toBeGreaterThan(4);
      expect(doc.titleEn.length).toBeGreaterThan(4);
    }
  });

  it("contains zero UI emojis, zero dingbats, and zero HTML injection patterns across all 4 docs and labels", () => {
    for (const doc of PROJECT_DOCS) {
      expect(FORBIDDEN_EMOJI_OR_DINGBAT_RE.test(doc.raw)).toBe(false);
      expect(FORBIDDEN_EMOJI_OR_DINGBAT_RE.test(doc.tabLabelVi)).toBe(false);
      expect(FORBIDDEN_EMOJI_OR_DINGBAT_RE.test(doc.tabLabelEn)).toBe(false);
      expect(FORBIDDEN_EMOJI_OR_DINGBAT_RE.test(doc.titleVi)).toBe(false);
      expect(FORBIDDEN_EMOJI_OR_DINGBAT_RE.test(doc.titleEn)).toBe(false);
      expect(FORBIDDEN_HTML_INJECTION_RE.test(doc.raw)).toBe(false);
    }
  });

  it("grounds every standalone document in factual veriflow-zk-ledger subsystems", () => {
    const [overview, guide, arch, skills] = PROJECT_DOCS;

    // 01 Overview
    expect(overview.raw).toContain("VeriFlow ZK-Ledger");
    expect(overview.raw).toContain("Merkle Sum Tree");
    expect(overview.raw).toContain("Poseidon2");
    expect(overview.raw).toContain("ISO 20022");
    expect(overview.raw).toContain("Basel III LCR");
    expect(overview.raw).toContain("MiCA");
    expect(overview.raw).toContain("Witness Capsule");

    // 02 User Guide
    expect(guide.raw).toContain("SOLVENCY");
    expect(guide.raw).toContain("PROOF_PATH");
    expect(guide.raw).toContain("DVP_ESCROW");
    expect(guide.raw).toContain("CUTAWAY");
    expect(guide.raw).toContain("Witness Seal");
    expect(guide.raw).toContain("SNARK Prove");
    expect(guide.raw).toContain("Tamper Trap");
    expect(guide.raw).toContain("Solvency OK");
    expect(guide.raw).toContain("?replay=");

    // 03 Tech Stack & Architecture
    expect(arch.raw).toContain("react@^18.3.1");
    expect(arch.raw).toContain("three@^0.170.0");
    expect(arch.raw).toContain(".NET 10");
    expect(arch.raw).toContain("PointLight");
    expect(arch.raw).toContain("SwiftShader");
    expect(arch.raw).toContain("OWASP");
    expect(arch.raw).toContain("tvt:pause-bg-webgl");
    expect(arch.raw).toContain("MerkleCrystalZigguratGLSL");

    // 04 Engineering Skills Matrix
    expect(skills.raw).toContain("Solution Architect");
    expect(skills.raw).toContain("FIPS 180-4 SHA-256");
    expect(skills.raw).toContain("golden_vectors.json");
    expect(skills.raw).toContain("InstancedMesh");
    expect(skills.raw).toContain("Playwright");
  });

  it("parses headings, tables, fenced code blocks, lists, and Quick Section Jump entries cleanly", () => {
    for (const doc of PROJECT_DOCS) {
      const blocks = parseMarkdownBlocks(doc.raw);
      const headings = extractDocHeadings(doc.raw);
      expect(blocks.length).toBeGreaterThan(10);
      expect(headings.filter((h) => h.level === 1)).toHaveLength(1);
      expect(headings.filter((h) => h.level === 2).length).toBeGreaterThanOrEqual(4);
      expect(blocks.some((b) => b.type === "table")).toBe(true);
    }

    // Verify code block parsing on Architecture & User Guide docs
    const guideBlocks = parseMarkdownBlocks(PROJECT_DOCS[1].raw);
    expect(guideBlocks.some((b) => b.type === "code" && b.language === "bash")).toBe(true);
  });

  it("sanitizes unsafe link protocols and handles inline formatting without raw HTML", () => {
    expect(isSafeHref("https://github.com/tvt987")).toBe(true);
    expect(isSafeHref("http://localhost:8080/health")).toBe(true);
    expect(isSafeHref("#section-1")).toBe(true);
    expect(isSafeHref("javascript:alert(1)")).toBe(false);
    expect(isSafeHref("data:text/html,<script>alert(1)</script>")).toBe(false);

    const tokens = tokenizeInlineMarkdown(
      "Use **Poseidon2** with `240g` and [safe](https://example.com) plus [bad](javascript:alert(1))"
    );
    expect(tokens.some((t) => t.type === "strong" && t.value === "Poseidon2")).toBe(true);
    expect(tokens.some((t) => t.type === "code" && t.value === "240g")).toBe(true);
    expect(tokens.some((t) => t.type === "link" && t.href === "https://example.com")).toBe(true);
    expect(tokens.some((t) => t.type === "link" && t.href.includes("javascript"))).toBe(false);
    expect(slugifyHeading("1. Tổng Quan Dự Án / Overview")).toBe("1-tong-quan-du-an-overview");
  });
});
