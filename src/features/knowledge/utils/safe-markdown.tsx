import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Pure, XSS-safe Markdown parser & React renderer for Knowledge/SOP documents.
 *
 * SECURITY INVARIANT:
 * - ZERO `dangerouslySetInnerHTML`.
 * - Every block and inline token compiles strictly to React elements with text children.
 * - Links are validated against `http:` / `https:` ONLY — `javascript:`, `data:`,
 *   `vbscript:`, and malformed URLs render as harmless plain text.
 */

export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'code'; value: string }
  | { type: 'link'; label: string; href: string };

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; tokens: InlineToken[] }
  | { type: 'paragraph'; tokens: InlineToken[] }
  | { type: 'ul'; items: InlineToken[][] }
  | { type: 'ol'; items: InlineToken[][] }
  | { type: 'code'; language: string | null; code: string }
  | { type: 'blockquote'; tokens: InlineToken[] }
  | { type: 'hr' };

/** Returns true strictly for `http://` and `https://` URLs. */
export function isSafeHttpUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const INLINE_PATTERN =
  /(`[^`\n]+`)|(\[([^\]\n]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\))|(\*\*([^*\n]+)\*\*)|(\*([^*\n]+)\*)/g;

/** Parses inline Markdown (`code`, `[label](url)`, `**bold**`, `*italic*`) into safe tokens. */
export function parseInlineTokens(input: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let cursor = 0;

  INLINE_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null = INLINE_PATTERN.exec(input);

  while (match !== null) {
    if (match.index > cursor) {
      tokens.push({ type: 'text', value: input.slice(cursor, match.index) });
    }

    if (match[1]) {
      tokens.push({ type: 'code', value: match[1].slice(1, -1) });
    } else if (match[2] && match[3] !== undefined && match[4] !== undefined) {
      const label = match[3];
      const href = match[4];
      if (isSafeHttpUrl(href)) {
        tokens.push({ type: 'link', label, href });
      } else {
        // Unsafe protocol (e.g. javascript:) -> render label as harmless plain text.
        tokens.push({ type: 'text', value: label });
      }
    } else if (match[5] && match[6] !== undefined) {
      tokens.push({ type: 'bold', value: match[6] });
    } else if (match[7] && match[8] !== undefined) {
      tokens.push({ type: 'italic', value: match[8] });
    }

    cursor = match.index + match[0].length;
    match = INLINE_PATTERN.exec(input);
  }

  if (cursor < input.length) {
    tokens.push({ type: 'text', value: input.slice(cursor) });
  }

  return tokens;
}

/** Parses Markdown text into structured safe blocks. */
export function parseSafeMarkdown(source: string): MarkdownBlock[] {
  const normalized = source.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const blocks: MarkdownBlock[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    if (trimmed.length === 0) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim() || null;
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? '').trim().startsWith('```')) {
        codeLines.push(lines[i] ?? '');
        i += 1;
      }
      if (i < lines.length) i += 1; // skip closing ```
      blocks.push({ type: 'code', language, code: codeLines.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (headingMatch && headingMatch[1] && headingMatch[2]) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, tokens: parseInlineTokens(headingMatch[2].trim()) });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? '').trim().startsWith('>')) {
        quoteLines.push((lines[i] ?? '').trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', tokens: parseInlineTokens(quoteLines.join(' ')) });
      continue;
    }

    // Unordered list (- or *)
    if (/^[-*]\s+/.test(trimmed)) {
      const items: InlineToken[][] = [];
      while (i < lines.length && /^[-*]\s+/.test((lines[i] ?? '').trim())) {
        items.push(parseInlineTokens((lines[i] ?? '').trim().replace(/^[-*]\s+/, '')));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list (1. 2. ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: InlineToken[][] = [];
      while (i < lines.length && /^\d+\.\s+/.test((lines[i] ?? '').trim())) {
        items.push(parseInlineTokens((lines[i] ?? '').trim().replace(/^\d+\.\s+/, '')));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Paragraph (gather contiguous plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i] ?? '';
      const curTrim = cur.trim();
      if (
        curTrim.length === 0 ||
        curTrim.startsWith('```') ||
        curTrim.startsWith('>') ||
        /^(#{1,3})\s+/.test(curTrim) ||
        /^[-*]\s+/.test(curTrim) ||
        /^\d+\.\s+/.test(curTrim) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(curTrim)
      ) {
        break;
      }
      paraLines.push(curTrim);
      i += 1;
    }

    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', tokens: parseInlineTokens(paraLines.join(' ')) });
    }
  }

  return blocks;
}

function renderInline(tokens: readonly InlineToken[], keyPrefix: string): React.ReactNode {
  return tokens.map((token, idx) => {
    const key = `${keyPrefix}-${idx}`;
    switch (token.type) {
      case 'text':
        return <React.Fragment key={key}>{token.value}</React.Fragment>;
      case 'bold':
        return (
          <strong key={key} className="font-semibold text-foreground">
            {token.value}
          </strong>
        );
      case 'italic':
        return (
          <em key={key} className="italic">
            {token.value}
          </em>
        );
      case 'code':
        return (
          <code
            key={key}
            className="rounded-xs bg-secondary px-1.5 py-0.5 font-mono text-[12px] text-foreground"
          >
            {token.value}
          </code>
        );
      case 'link':
        return (
          <a
            key={key}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-green-700 underline underline-offset-2 hover:text-green-800 dark:text-green-300 dark:hover:text-green-200"
          >
            {token.label}
          </a>
        );
    }
  });
}

export interface SafeMarkdownProps {
  content: string | null | undefined;
  className?: string;
}

/** Renders Markdown content strictly as safe React elements (zero innerHTML). */
export function SafeMarkdown({ content, className }: SafeMarkdownProps) {
  const blocks = React.useMemo(() => parseSafeMarkdown(content ?? ''), [content]);

  if (blocks.length === 0) {
    return <p className="text-meta italic text-faint">No content written yet.</p>;
  }

  return (
    <div className={cn('space-y-3.5 text-body leading-relaxed text-foreground', className)}>
      {blocks.map((block, idx) => {
        const key = `md-${idx}`;
        switch (block.type) {
          case 'heading':
            if (block.level === 1) {
              return (
                <h1 key={key} className="pt-2 text-[20px] font-bold tracking-tight text-foreground">
                  {renderInline(block.tokens, key)}
                </h1>
              );
            }
            if (block.level === 2) {
              return (
                <h2 key={key} className="pt-2 text-[17px] font-bold text-foreground">
                  {renderInline(block.tokens, key)}
                </h2>
              );
            }
            return (
              <h3 key={key} className="pt-1 text-[15px] font-semibold text-foreground">
                {renderInline(block.tokens, key)}
              </h3>
            );

          case 'paragraph':
            return (
              <p key={key} className="max-w-[76ch] text-body leading-relaxed text-foreground">
                {renderInline(block.tokens, key)}
              </p>
            );

          case 'ul':
            return (
              <ul key={key} className="list-disc space-y-1.5 pl-5 text-body text-foreground">
                {block.items.map((itemTokens, itemIdx) => (
                  <li key={`${key}-li-${itemIdx}`} className="leading-relaxed">
                    {renderInline(itemTokens, `${key}-li-${itemIdx}`)}
                  </li>
                ))}
              </ul>
            );

          case 'ol':
            return (
              <ol key={key} className="list-decimal space-y-1.5 pl-5 text-body text-foreground">
                {block.items.map((itemTokens, itemIdx) => (
                  <li key={`${key}-li-${itemIdx}`} className="leading-relaxed">
                    {renderInline(itemTokens, `${key}-li-${itemIdx}`)}
                  </li>
                ))}
              </ol>
            );

          case 'code':
            return (
              <pre
                key={key}
                className="overflow-x-auto rounded-sm border border-border bg-secondary p-3.5 font-mono text-[12.5px] leading-relaxed text-foreground"
              >
                <code>{block.code}</code>
              </pre>
            );

          case 'blockquote':
            return (
              <blockquote
                key={key}
                className="border-l-2 border-green-500 pl-4 text-meta italic text-muted-foreground"
              >
                {renderInline(block.tokens, key)}
              </blockquote>
            );

          case 'hr':
            return <hr key={key} className="border-border" />;
        }
      })}
    </div>
  );
}
