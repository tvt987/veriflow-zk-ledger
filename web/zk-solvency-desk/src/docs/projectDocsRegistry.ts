import overviewDoc from "../../docs/01-project-overview.md?raw";
import userGuideDoc from "../../docs/02-user-guide.md?raw";
import techArchDoc from "../../docs/03-tech-architecture.md?raw";
import engSkillsDoc from "../../docs/04-engineering-skills.md?raw";

export type ProjectDocId =
  | "project-overview"
  | "user-guide"
  | "tech-architecture"
  | "engineering-skills";

export interface ProjectDocEntry {
  readonly id: ProjectDocId;
  readonly code: "01" | "02" | "03" | "04";
  readonly fileName: string;
  readonly tabLabelVi: string;
  readonly tabLabelEn: string;
  readonly titleVi: string;
  readonly titleEn: string;
  readonly raw: string;
}

export const PROJECT_DOCS: readonly ProjectDocEntry[] = [
  {
    id: "project-overview",
    code: "01",
    fileName: "docs/01-project-overview.md",
    tabLabelVi: "01 Tổng Quan",
    tabLabelEn: "01 Overview",
    titleVi: "Tổng Quan Dự Án",
    titleEn: "Project Overview",
    raw: overviewDoc.replace(/^\uFEFF/, ""),
  },
  {
    id: "user-guide",
    code: "02",
    fileName: "docs/02-user-guide.md",
    tabLabelVi: "02 Hướng Dẫn",
    tabLabelEn: "02 User Guide",
    titleVi: "Hướng Dẫn Sử Dụng",
    titleEn: "User Guide",
    raw: userGuideDoc.replace(/^\uFEFF/, ""),
  },
  {
    id: "tech-architecture",
    code: "03",
    fileName: "docs/03-tech-architecture.md",
    tabLabelVi: "03 Công Nghệ",
    tabLabelEn: "03 Architecture",
    titleVi: "Công Nghệ Bên Trong",
    titleEn: "Tech Stack & Architecture",
    raw: techArchDoc.replace(/^\uFEFF/, ""),
  },
  {
    id: "engineering-skills",
    code: "04",
    fileName: "docs/04-engineering-skills.md",
    tabLabelVi: "04 Kỹ Năng",
    tabLabelEn: "04 Skills Matrix",
    titleVi: "Kỹ Năng Kỹ Thuật Đã Dùng",
    titleEn: "Engineering Skills Matrix",
    raw: engSkillsDoc.replace(/^\uFEFF/, ""),
  },
] as const;

export interface DocHeadingItem {
  readonly level: 1 | 2 | 3 | 4;
  readonly text: string;
  readonly slug: string;
}

export type InlineToken =
  | { readonly type: "text"; readonly value: string }
  | { readonly type: "code"; readonly value: string }
  | { readonly type: "strong"; readonly value: string }
  | { readonly type: "em"; readonly value: string }
  | { readonly type: "link"; readonly label: string; readonly href: string };

export type MarkdownBlock =
  | {
      readonly type: "heading";
      readonly level: 1 | 2 | 3 | 4;
      readonly text: string;
      readonly slug: string;
    }
  | { readonly type: "paragraph"; readonly text: string }
  | { readonly type: "blockquote"; readonly lines: readonly string[] }
  | { readonly type: "code"; readonly language: string; readonly content: string }
  | { readonly type: "hr" }
  | {
      readonly type: "list";
      readonly ordered: boolean;
      readonly items: readonly { readonly text: string; readonly indent: number }[];
    }
  | {
      readonly type: "table";
      readonly headers: readonly string[];
      readonly rows: readonly (readonly string[])[];
    };

export function slugifyHeading(text: string): string {
  const normalized = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "section";
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim();
  const inner = trimmed.replace(/^\|/, "").replace(/\|$/, "");
  return inner.split("|").map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

export function isSafeHref(rawHref: string): boolean {
  const href = rawHref.trim();
  if (href.startsWith("#")) return href.length > 1;
  try {
    const parsed = new URL(href);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function tokenizeInlineMarkdown(text: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const pattern =
    /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|(?<!\*)\*[^*\n]+\*(?!\*))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: "text", value: text.slice(lastIndex, match.index) });
    }
    const raw = match[0];
    if (raw.startsWith("`") && raw.endsWith("`")) {
      tokens.push({ type: "code", value: raw.slice(1, -1) });
    } else if (raw.startsWith("**") && raw.endsWith("**")) {
      tokens.push({ type: "strong", value: raw.slice(2, -2) });
    } else if (raw.startsWith("*") && raw.endsWith("*")) {
      tokens.push({ type: "em", value: raw.slice(1, -1) });
    } else if (raw.startsWith("[")) {
      const closeBracket = raw.indexOf("](");
      if (closeBracket > 0 && raw.endsWith(")")) {
        const label = raw.slice(1, closeBracket);
        const href = raw.slice(closeBracket + 2, -1).trim();
        if (isSafeHref(href)) {
          tokens.push({ type: "link", label, href });
        } else {
          tokens.push({ type: "code", value: label });
        }
      } else {
        tokens.push({ type: "text", value: raw });
      }
    } else {
      tokens.push({ type: "text", value: raw });
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push({ type: "text", value: text.slice(lastIndex) });
  }
  return tokens;
}

export function parseMarkdownBlocks(rawMarkdown: string): MarkdownBlock[] {
  const clean = rawMarkdown.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const lines = clean.split("\n");
  const blocks: MarkdownBlock[] = [];
  const slugCounter = new Map<string, number>();

  const nextSlug = (text: string): string => {
    const base = slugifyHeading(text);
    const count = slugCounter.get(base) ?? 0;
    slugCounter.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === "") {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const language = trimmed.slice(3).trim() || "text";
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: "code", language, content: codeLines.join("\n") });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // Heading (# .. ####)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      blocks.push({ type: "heading", level, text, slug: nextSlug(text) });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({ type: "blockquote", lines: quoteLines });
      continue;
    }

    // GFM Table
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1])
    ) {
      const headers = splitTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes("|")) break;
        rows.push(splitTableRow(rowLine));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: { text: string; indent: number }[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const m = /^(\s*)[-*]\s+(.+)$/.exec(lines[i]);
        if (m) {
          items.push({ indent: Math.min(2, Math.floor(m[1].length / 2)), text: m[2].trim() });
        }
        i += 1;
      }
      blocks.push({ type: "list", ordered: false, items });
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: { text: string; indent: number }[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const m = /^(\s*)\d+\.\s+(.+)$/.exec(lines[i]);
        if (m) {
          items.push({ indent: Math.min(2, Math.floor(m[1].length / 2)), text: m[2].trim() });
        }
        i += 1;
      }
      blocks.push({ type: "list", ordered: true, items });
      continue;
    }

    // Paragraph (join contiguous plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        curTrim === "" ||
        curTrim.startsWith("```") ||
        curTrim.startsWith(">") ||
        /^(#{1,4})\s+/.test(curTrim) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(curTrim) ||
        /^\s*[-*]\s+/.test(cur) ||
        /^\s*\d+\.\s+/.test(cur) ||
        (curTrim.includes("|") && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(curTrim);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: "paragraph", text: paraLines.join(" ") });
    } else {
      i += 1;
    }
  }

  return blocks;
}

export function extractDocHeadings(rawMarkdown: string): DocHeadingItem[] {
  const blocks = parseMarkdownBlocks(rawMarkdown);
  const headings: DocHeadingItem[] = [];
  for (const b of blocks) {
    if (b.type === "heading") {
      headings.push({ level: b.level, text: b.text, slug: b.slug });
    }
  }
  return headings;
}
