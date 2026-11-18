import * as React from 'react';
import { Link } from 'react-router-dom';

import { cn } from '@/lib/utils';

function isSafeLinkHref(rawHref: string): { kind: 'internal' | 'external'; href: string } | null {
  const trimmed = rawHref.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return { kind: 'internal', href: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return { kind: 'external', href: parsed.toString() };
    }
  } catch {
    return null;
  }
  return null;
}

const INLINE_TOKEN_RE =
  /(\*\*\[[^\]]+\]\([^)]+\)\*\*|\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|`[^`]+`)/g;

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(INLINE_TOKEN_RE);

  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (!part) return null;

    // Bold link: **[label](href)**
    const boldLinkMatch = /^\*\*\[([^\]]+)\]\(([^)]+)\)\*\*$/.exec(part);
    if (boldLinkMatch?.[1] && boldLinkMatch[2]) {
      const safe = isSafeLinkHref(boldLinkMatch[2]);
      if (safe?.kind === 'internal') {
        return (
          <Link
            key={key}
            to={safe.href}
            className="font-semibold text-green-700 underline decoration-green-500/50 underline-offset-2 hover:text-green-900 dark:text-green-300 dark:hover:text-green-200"
          >
            {boldLinkMatch[1]}
          </Link>
        );
      }
      if (safe?.kind === 'external') {
        return (
          <a
            key={key}
            href={safe.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-green-700 underline decoration-green-500/50 underline-offset-2 hover:text-green-900 dark:text-green-300 dark:hover:text-green-200"
          >
            {boldLinkMatch[1]}
          </a>
        );
      }
      return (
        <strong key={key} className="font-semibold text-foreground">
          {boldLinkMatch[1]}
        </strong>
      );
    }

    // Standard link: [label](href)
    const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (linkMatch?.[1] && linkMatch[2]) {
      const safe = isSafeLinkHref(linkMatch[2]);
      if (safe?.kind === 'internal') {
        return (
          <Link
            key={key}
            to={safe.href}
            className="font-medium text-green-700 underline decoration-green-500/50 underline-offset-2 hover:text-green-900 dark:text-green-300 dark:hover:text-green-200"
          >
            {linkMatch[1]}
          </Link>
        );
      }
      if (safe?.kind === 'external') {
        return (
          <a
            key={key}
            href={safe.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-green-700 underline decoration-green-500/50 underline-offset-2 hover:text-green-900 dark:text-green-300 dark:hover:text-green-200"
          >
            {linkMatch[1]}
          </a>
        );
      }
      return <React.Fragment key={key}>{linkMatch[1]}</React.Fragment>;
    }

    // Bold: **text**
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }

    // Inline code: `code`
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={key}
          className="rounded-xs bg-secondary px-1.5 py-0.5 font-mono text-[12px] text-foreground tabular-nums"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

export interface SafeMarkdownProps {
  content: string;
  className?: string;
}

/**
 * Pure React Markdown renderer with ZERO `dangerouslySetInnerHTML`.
 * Safely renders headings, bullet/numbered lists, fenced code blocks,
 * inline bold/code, and validated internal or http(s) links.
 */
export function SafeMarkdown({ content, className }: SafeMarkdownProps) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Code fence
    if (trimmed.startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? '').trim().startsWith('```')) {
        codeLines.push(lines[i] ?? '');
        i += 1;
      }
      i += 1; // skip closing fence
      blocks.push(
        <pre
          key={`code-${i}`}
          className="overflow-x-auto rounded-sm bg-secondary p-3 font-mono text-[12px] leading-relaxed text-foreground"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    // Headings
    const h3 = /^###\s+(.+)$/.exec(trimmed);
    if (h3?.[1]) {
      blocks.push(
        <h3 key={`h3-${i}`} className="pt-1 text-[15px] font-bold leading-snug text-foreground">
          {renderInline(h3[1], `h3-${i}`)}
        </h3>,
      );
      i += 1;
      continue;
    }

    const h2 = /^##\s+(.+)$/.exec(trimmed);
    if (h2?.[1]) {
      blocks.push(
        <h2 key={`h2-${i}`} className="pt-1 text-h2 text-foreground">
          {renderInline(h2[1], `h2-${i}`)}
        </h2>,
      );
      i += 1;
      continue;
    }

    const h1 = /^#\s+(.+)$/.exec(trimmed);
    if (h1?.[1]) {
      blocks.push(
        <h2 key={`h1-${i}`} className="pt-1 text-h2 text-foreground">
          {renderInline(h1[1], `h1-${i}`)}
        </h2>,
      );
      i += 1;
      continue;
    }

    // Bullet list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      const start = i;
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i] ?? '')) {
        items.push((lines[i] ?? '').replace(/^\s*[-*]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${start}`} className="list-disc space-y-1.5 pl-5 text-body text-foreground/90">
          {items.map((item, idx) => (
            <li key={`li-${start}-${idx}`} className="leading-relaxed">
              {renderInline(item, `li-${start}-${idx}`)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list (with optional indented bullet sublines)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: { main: string; notes: string[] }[] = [];
      const start = i;
      while (i < lines.length) {
        const cur = lines[i] ?? '';
        if (/^\d+\.\s+/.test(cur.trim())) {
          items.push({ main: cur.trim().replace(/^\d+\.\s+/, ''), notes: [] });
          i += 1;
        } else if (/^\s+[-*]\s+/.test(cur) && items.length > 0) {
          items[items.length - 1]!.notes.push(cur.replace(/^\s+[-*]\s+/, ''));
          i += 1;
        } else {
          break;
        }
      }
      blocks.push(
        <ol
          key={`ol-${start}`}
          className="list-decimal space-y-2 pl-5 text-body text-foreground/90"
        >
          {items.map((item, idx) => (
            <li key={`oli-${start}-${idx}`} className="leading-relaxed">
              <div>{renderInline(item.main, `oli-${start}-${idx}`)}</div>
              {item.notes.length > 0 ? (
                <div className="mt-0.5 space-y-0.5 text-meta text-muted-foreground">
                  {item.notes.map((note, nIdx) => (
                    <p key={`note-${start}-${idx}-${nIdx}`}>
                      {renderInline(note, `note-${start}-${idx}-${nIdx}`)}
                    </p>
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    // Plain paragraph
    const paraLines: string[] = [];
    const start = i;
    while (
      i < lines.length &&
      (lines[i] ?? '').trim() &&
      !(lines[i] ?? '').trim().startsWith('#') &&
      !(lines[i] ?? '').trim().startsWith('```') &&
      !/^\s*[-*]\s+/.test(lines[i] ?? '') &&
      !/^\d+\.\s+/.test((lines[i] ?? '').trim())
    ) {
      paraLines.push((lines[i] ?? '').trim());
      i += 1;
    }
    blocks.push(
      <p key={`p-${start}`} className="text-body leading-relaxed text-foreground/90">
        {renderInline(paraLines.join(' '), `p-${start}`)}
      </p>,
    );
  }

  return <div className={cn('space-y-2.5', className)}>{blocks}</div>;
}
