import { describe, expect, it } from 'vitest';

import {
  createKnowledgeCategorySchema,
  createKnowledgeCommentSchema,
  createKnowledgeDocumentSchema,
  createKnowledgeTagSchema,
  updateKnowledgeDocumentSchema,
} from '@/schemas/knowledge.schema';
import {
  isSafeHttpUrl,
  parseInlineTokens,
  parseSafeMarkdown,
} from '../utils/safe-markdown';

const CAT_UUID = '11111111-1111-4111-8111-111111111111';
const TAG_A_UUID = '22222222-2222-4222-8222-222222222222';
const TAG_B_UUID = '33333333-3333-4333-8333-333333333333';

describe('knowledge schemas', () => {
  it('validates document creation with defaults, normalization, and deduplicated tags', () => {
    const parsed = createKnowledgeDocumentSchema.parse({
      title: '  Video QA Checklist  ',
      description: '   ',
      category_id: '',
      tag_ids: [TAG_A_UUID, TAG_B_UUID, TAG_A_UUID],
      content: '# QA\n\n- Check audio',
    });

    expect(parsed).toEqual({
      title: 'Video QA Checklist',
      description: null,
      content: '# QA\n\n- Check audio',
      category_id: null,
      status: 'draft',
      tag_ids: [TAG_A_UUID, TAG_B_UUID],
    });
  });

  it('rejects invalid statuses, blank titles, bad UUIDs, and empty taxonomy/comments', () => {
    expect(createKnowledgeDocumentSchema.safeParse({ title: '  ' }).success).toBe(false);
    expect(
      createKnowledgeDocumentSchema.safeParse({ title: 'SOP', status: 'deleted' }).success,
    ).toBe(false);
    expect(
      createKnowledgeDocumentSchema.safeParse({ title: 'SOP', category_id: 'bad' }).success,
    ).toBe(false);
    expect(
      updateKnowledgeDocumentSchema.parse({ category_id: CAT_UUID, status: 'published' }).status,
    ).toBe('published');

    expect(createKnowledgeCategorySchema.parse({ name: '  Production  ' }).name).toBe('Production');
    expect(createKnowledgeCategorySchema.safeParse({ name: '' }).success).toBe(false);

    expect(createKnowledgeTagSchema.parse({ name: '  checklist  ' }).name).toBe('checklist');
    expect(createKnowledgeTagSchema.safeParse({ name: '   ' }).success).toBe(false);

    expect(createKnowledgeCommentSchema.parse({ content: '  Looks good!  ' }).content).toBe(
      'Looks good!',
    );
    expect(createKnowledgeCommentSchema.safeParse({ content: '   ' }).success).toBe(false);
  });
});

describe('safe Markdown parser & XSS protection', () => {
  it('allows only http:// and https:// URLs and rejects javascript:/data:/vbscript:', () => {
    expect(isSafeHttpUrl('https://resolvia.in/sop')).toBe(true);
    expect(isSafeHttpUrl('http://example.com/guide')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('JAVASCRIPT:alert(document.cookie)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeHttpUrl('vbscript:msgbox(1)')).toBe(false);
    expect(isSafeHttpUrl('')).toBe(false);
  });

  it('downgrades unsafe Markdown links into plain text tokens while preserving safe links', () => {
    const tokens = parseInlineTokens(
      'Check [Safe](https://example.com/wiki/Video_(editing)) and [Evil](javascript:alert(1)) with **bold**, *italic*, and `code`.',
    );

    expect(tokens).toEqual([
      { type: 'text', value: 'Check ' },
      { type: 'link', label: 'Safe', href: 'https://example.com/wiki/Video_(editing)' },
      { type: 'text', value: ' and ' },
      { type: 'text', value: 'Evil' },
      { type: 'text', value: ' with ' },
      { type: 'bold', value: 'bold' },
      { type: 'text', value: ', ' },
      { type: 'italic', value: 'italic' },
      { type: 'text', value: ', and ' },
      { type: 'code', value: 'code' },
      { type: 'text', value: '.' },
    ]);
  });

  it('parses headings, lists, blockquotes, horizontal rules, code fences, and preserves raw HTML as escaped text', () => {
    const md = [
      '# Title',
      '## Section 1',
      '### Subsection',
      '',
      'Paragraph with <script>alert(1)</script> inline.',
      '',
      '- First item',
      '- Second **bold** item',
      '',
      '1. Step one',
      '2. Step two',
      '',
      '> Important founder callout',
      '',
      '---',
      '',
      '```bash',
      'ffmpeg -i raw.mp4 out.mp4',
      '```',
    ].join('\n');

    const blocks = parseSafeMarkdown(md);
    expect(blocks.map((b) => b.type)).toEqual([
      'heading',
      'heading',
      'heading',
      'paragraph',
      'ul',
      'ol',
      'blockquote',
      'hr',
      'code',
    ]);

    const paragraph = blocks[3];
    expect(paragraph?.type).toBe('paragraph');
    if (paragraph?.type === 'paragraph') {
      // Raw HTML tags stay plain text tokens — React escapes them automatically.
      expect(paragraph.tokens[0]).toEqual({
        type: 'text',
        value: 'Paragraph with <script>alert(1)</script> inline.',
      });
    }

    const codeBlock = blocks[8];
    expect(codeBlock).toEqual({
      type: 'code',
      language: 'bash',
      code: 'ffmpeg -i raw.mp4 out.mp4',
    });
  });
});
