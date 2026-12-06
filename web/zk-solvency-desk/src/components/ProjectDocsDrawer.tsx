import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Locale } from "../i18n/translations";
import type { VaultLightingMode } from "./zkStageMaterials";
import {
  MarkdownBlock,
  PROJECT_DOCS,
  extractDocHeadings,
  parseMarkdownBlocks,
  tokenizeInlineMarkdown,
} from "../docs/projectDocsRegistry";

export interface ProjectDocsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  locale: Locale;
  lightingMode: VaultLightingMode;
}

function renderNestedInlineCode(text: string, keyPrefix: string): React.ReactNode {
  if (!text.includes("`")) return text;
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code key={`${keyPrefix}-c-${idx}`} className="docs-inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
  });
}

function renderInlineNodes(text: string, keyPrefix: string): React.ReactNode {
  const tokens = tokenizeInlineMarkdown(text);
  return tokens.map((tok, idx) => {
    const k = `${keyPrefix}-${idx}`;
    switch (tok.type) {
      case "code":
        return (
          <code key={k} className="docs-inline-code">
            {tok.value}
          </code>
        );
      case "strong":
        return <strong key={k}>{renderNestedInlineCode(tok.value, k)}</strong>;
      case "em":
        return <em key={k}>{renderNestedInlineCode(tok.value, k)}</em>;
      case "link": {
        const isExternal = tok.href.startsWith("http://") || tok.href.startsWith("https://");
        return (
          <a
            key={k}
            href={tok.href}
            className="docs-link"
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noopener noreferrer" : undefined}
          >
            {tok.label}
          </a>
        );
      }
      default:
        return <React.Fragment key={k}>{tok.value}</React.Fragment>;
    }
  });
}

function renderMarkdownBlock(
  block: MarkdownBlock,
  docId: string,
  index: number
): React.ReactNode {
  const key = `${docId}-b-${index}`;
  switch (block.type) {
    case "heading": {
      const headingId = `docs-h-${docId}-${block.slug}`;
      if (block.level === 1) {
        return (
          <h1 key={key} id={headingId} className="docs-h1">
            {renderInlineNodes(block.text, key)}
          </h1>
        );
      }
      if (block.level === 2) {
        return (
          <h2 key={key} id={headingId} className="docs-h2">
            {renderInlineNodes(block.text, key)}
          </h2>
        );
      }
      if (block.level === 3) {
        return (
          <h3 key={key} id={headingId} className="docs-h3">
            {renderInlineNodes(block.text, key)}
          </h3>
        );
      }
      return (
        <h4 key={key} id={headingId} className="docs-h4">
          {renderInlineNodes(block.text, key)}
        </h4>
      );
    }
    case "paragraph":
      return (
        <p key={key} className="docs-p">
          {renderInlineNodes(block.text, key)}
        </p>
      );
    case "blockquote":
      return (
        <blockquote key={key} className="docs-quote">
          {block.lines.map((line, idx) => (
            <p key={`${key}-q-${idx}`} className="docs-quote-line">
              {renderInlineNodes(line, `${key}-q-${idx}`)}
            </p>
          ))}
        </blockquote>
      );
    case "code":
      return (
        <div key={key} className="docs-code-wrap">
          <div className="docs-code-head mono">{block.language.toUpperCase()}</div>
          <pre className="docs-code-block mono">
            <code>{block.content}</code>
          </pre>
        </div>
      );
    case "hr":
      return <hr key={key} className="docs-hr" />;
    case "list": {
      const ListTag = block.ordered ? "ol" : "ul";
      return (
        <ListTag key={key} className={`docs-list ${block.ordered ? "is-ordered" : "is-unordered"}`}>
          {block.items.map((item, idx) => (
            <li
              key={`${key}-li-${idx}`}
              className={`docs-list-item indent-${item.indent}`}
            >
              {renderInlineNodes(item.text, `${key}-li-${idx}`)}
            </li>
          ))}
        </ListTag>
      );
    }
    case "table":
      return (
        <div key={key} className="docs-table-wrap">
          <table className="docs-table">
            <thead>
              <tr>
                {block.headers.map((h, hIdx) => (
                  <th key={`${key}-th-${hIdx}`}>
                    {renderInlineNodes(h, `${key}-th-${hIdx}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rIdx) => (
                <tr key={`${key}-tr-${rIdx}`}>
                  {block.headers.map((_, cIdx) => (
                    <td key={`${key}-td-${rIdx}-${cIdx}`}>
                      {renderInlineNodes(row[cIdx] ?? "", `${key}-td-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export const ProjectDocsDrawer: React.FC<ProjectDocsDrawerProps> = ({
  isOpen,
  onClose,
  locale,
  lightingMode,
}) => {
  const [activeIdx, setActiveIdx] = useState<number>(0);
  const [copied, setCopied] = useState<boolean>(false);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const activeDoc = PROJECT_DOCS[activeIdx] ?? PROJECT_DOCS[0];

  const blocks = useMemo(() => parseMarkdownBlocks(activeDoc.raw), [activeDoc.raw]);
  const tocHeadings = useMemo(
    () => extractDocHeadings(activeDoc.raw).filter((h) => h.level === 2 || h.level === 3),
    [activeDoc.raw]
  );
  const lineCount = useMemo(() => activeDoc.raw.split("\n").length, [activeDoc.raw]);

  // Pause background 3D WebGL whenever Docs Reader is open (0% GPU while reading)
  useEffect(() => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(
      new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: isOpen } })
    );
    return () => {
      if (isOpen) {
        window.dispatchEvent(
          new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: false } })
        );
      }
    };
  }, [isOpen]);

  // Escape key close + body scroll lock while open
  useEffect(() => {
    if (!isOpen || typeof document === "undefined") return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [isOpen, onClose]);

  // Scroll reader pane back to top when switching documents
  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.scrollTop = 0;
    }
    setCopied(false);
  }, [activeIdx, isOpen]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyMarkdown = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(activeDoc.raw).catch(() => undefined);
    }
    setCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopied(false);
    }, 1800);
  };

  const handleJumpToSection = (slug: string) => {
    const targetId = `docs-h-${activeDoc.id}-${slug}`;
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  if (!isOpen || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      className="docs-portal-root"
      data-theme={lightingMode}
      role="presentation"
      onClick={onClose}
    >
      <div
        className="docs-drawer-shell"
        role="dialog"
        aria-modal="true"
        aria-label={
          locale === "vi"
            ? "Tài Liệu Kỹ Thuật VeriFlow ZK-Ledger"
            : "VeriFlow ZK-Ledger Engineering Dossier"
        }
        data-testid="project-docs-drawer"
        onClick={(ev) => ev.stopPropagation()}
      >
        {/* Top Dossier Header */}
        <header className="docs-drawer-header">
          <div className="docs-header-brand">
            <span className="docs-brand-badge mono" aria-hidden="true">
              ZK
            </span>
            <div className="docs-header-titles">
              <div className="docs-header-kicker mono">
                {locale === "vi"
                  ? "HỒ SƠ KỸ THUẬT WAVE 18 // 4 TÀI LIỆU ĐỘC LẬP"
                  : "WAVE 18 ENGINEERING DOSSIER // 4 STANDALONE DOCS"}
              </div>
              <div className="docs-header-main">
                VERIFLOW ZK-LEDGER ·{" "}
                <span>{locale === "vi" ? activeDoc.titleVi : activeDoc.titleEn}</span>
              </div>
            </div>
          </div>

          <div className="docs-header-actions">
            <span className="docs-file-pill mono">{activeDoc.fileName}</span>
            <button
              type="button"
              className={`docs-action-btn mono ${copied ? "is-copied" : ""}`}
              onClick={handleCopyMarkdown}
            >
              {copied
                ? locale === "vi"
                  ? "ĐÃ SAO CHÉP"
                  : "COPIED MD"
                : locale === "vi"
                ? "SAO CHÉP MD"
                : "COPY MARKDOWN"}
            </button>
            <button
              type="button"
              className="docs-close-btn mono"
              onClick={onClose}
              aria-label={locale === "vi" ? "Đóng tài liệu" : "Close documentation"}
            >
              ESC · {locale === "vi" ? "ĐÓNG" : "CLOSE"}
            </button>
          </div>
        </header>

        {/* 4 Clickable Document Tabs */}
        <nav
          className="docs-tab-bar"
          role="tablist"
          aria-label={locale === "vi" ? "Danh mục 4 tài liệu" : "Project Documentation Tabs"}
        >
          {PROJECT_DOCS.map((doc, idx) => {
            const isActive = idx === activeIdx;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`docs-tab-btn mono ${isActive ? "is-active" : ""}`}
                onClick={() => setActiveIdx(idx)}
                data-testid={`project-docs-tab-${idx}`}
              >
                <span className="docs-tab-code">{doc.code}</span>
                <span className="docs-tab-label">
                  {locale === "vi" ? doc.tabLabelVi.slice(3) : doc.tabLabelEn.slice(3)}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Body: Quick Section Jump Sidebar + Scrollable Markdown Reader */}
        <div className="docs-drawer-body">
          <aside
            className="docs-toc-rail"
            aria-label={locale === "vi" ? "Mục lục chuyển nhanh" : "Quick Section Jump"}
          >
            <div className="docs-toc-head mono">
              <span>{locale === "vi" ? "CHUYỂN NHANH MỤC" : "QUICK SECTION JUMP"}</span>
              <span className="docs-toc-count">{tocHeadings.length}</span>
            </div>
            <div className="docs-toc-list">
              {tocHeadings.map((h) => (
                <button
                  key={`${activeDoc.id}-${h.slug}`}
                  type="button"
                  className={`docs-toc-item level-${h.level}`}
                  onClick={() => handleJumpToSection(h.slug)}
                >
                  {h.text.replace(/`/g, "")}
                </button>
              ))}
            </div>
            <div className="docs-toc-meta mono">
              <div>FILE: {activeDoc.fileName}</div>
              <div>
                {lineCount} {locale === "vi" ? "dòng" : "lines"} · WebGL PAUSED (0% GPU)
              </div>
            </div>
          </aside>

          <article
            ref={contentRef}
            className="docs-reader-pane"
            aria-label={locale === "vi" ? activeDoc.titleVi : activeDoc.titleEn}
          >
            <div className="docs-reader-inner">
              {blocks.map((block, idx) => renderMarkdownBlock(block, activeDoc.id, idx))}
            </div>
          </article>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ProjectDocsDrawer;
