import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn(),
    storage: { from: vi.fn() },
  },
}));

import {
  createResourceCategorySchema,
  createResourceCollectionSchema,
  createResourceSchema,
  extractUrlHost,
  isSafeHttpUrl,
  updateResourceSchema,
} from '@/schemas/resources.schema';

const CAT_UUID = '676acfbf-0f5f-4319-98ea-b275038c5984';
const COL_UUID = '91a2c3d4-0f5f-4319-98ea-b275038c5984';

describe('URL XSS protocol validation (http/https only)', () => {
  it('accepts valid http:// and https:// URLs', () => {
    expect(isSafeHttpUrl('https://example.com/brief')).toBe(true);
    expect(isSafeHttpUrl('http://localhost:5173/docs')).toBe(true);
    expect(isSafeHttpUrl('  https://www.figma.com/file/abc?node=1  ')).toBe(true);
  });

  it('rejects javascript:, data:, vbscript:, file:, control-char smuggled, and malformed URLs', () => {
    const dangerousUrls = [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(document.cookie)',
      'java\tscript:alert(1)',
      'java\nscript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'file:///etc/passwd',
      '//evil.example.com/phish',
      'ftp://files.example.com/archive.zip',
      'not a url at all',
      '',
      '   ',
    ];

    for (const bad of dangerousUrls) {
      expect(isSafeHttpUrl(bad)).toBe(false);
    }
  });

  it('extracts clean display hosts and returns null for unsafe URLs', () => {
    expect(extractUrlHost('https://www.figma.com/file/123')).toBe('figma.com');
    expect(extractUrlHost('http://docs.supabase.com/guides')).toBe('docs.supabase.com');
    expect(extractUrlHost('javascript:alert(1)')).toBeNull();
    expect(extractUrlHost(null)).toBeNull();
  });
});

describe('Resources Zod schemas', () => {
  it('validates createResourceSchema with defaults and normalizes empty strings to null', () => {
    const parsed = createResourceSchema.parse({
      title: '  Q4 Editing Brief  ',
      url: 'https://example.com/brief',
      description: '   ',
      notes: '',
      category_ids: [CAT_UUID],
      collection_ids: [COL_UUID],
    });

    expect(parsed.title).toBe('Q4 Editing Brief');
    expect(parsed.url).toBe('https://example.com/brief');
    expect(parsed.resource_type).toBe('link');
    expect(parsed.is_favorite).toBe(false);
    expect(parsed.description).toBeNull();
    expect(parsed.notes).toBeNull();
    expect(parsed.category_ids).toEqual([CAT_UUID]);
    expect(parsed.collection_ids).toEqual([COL_UUID]);
  });

  it('allows URL-less notes/resources while rejecting XSS URLs', () => {
    const noteOnly = createResourceSchema.parse({
      title: 'Internal checklist note',
      url: '',
      resource_type: 'note',
      notes: 'Always export H.264 1080p',
    });
    expect(noteOnly.url).toBeNull();
    expect(noteOnly.resource_type).toBe('note');

    expect(
      createResourceSchema.safeParse({
        title: 'XSS attempt',
        url: 'javascript:alert(1)',
      }).success,
    ).toBe(false);

    expect(
      createResourceSchema.safeParse({
        title: 'Data URI attempt',
        url: 'data:text/html,<svg onload=alert(1)>',
      }).success,
    ).toBe(false);
  });

  it('rejects empty title, invalid resource_type, and empty update payloads', () => {
    expect(createResourceSchema.safeParse({ title: '  ' }).success).toBe(false);
    expect(
      createResourceSchema.safeParse({ title: 'Test', resource_type: 'invalid' }).success,
    ).toBe(false);
    expect(updateResourceSchema.safeParse({}).success).toBe(false);
    expect(updateResourceSchema.safeParse({ is_favorite: true }).success).toBe(true);
  });

  it('validates category and collection creation schemas', () => {
    expect(createResourceCategorySchema.parse({ name: '  Production  ' }).name).toBe('Production');
    expect(createResourceCategorySchema.safeParse({ name: '' }).success).toBe(false);

    const col = createResourceCollectionSchema.parse({
      name: '  Q4 Research  ',
      description: '  ',
    });
    expect(col.name).toBe('Q4 Research');
    expect(col.description).toBeNull();
    expect(createResourceCollectionSchema.safeParse({ name: '' }).success).toBe(false);
  });
});
