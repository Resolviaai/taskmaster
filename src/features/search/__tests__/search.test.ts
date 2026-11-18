import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn(),
  },
}));

import {
  buildGroupedSearchSections,
  filterNavigationCommands,
  runGlobalSearch,
  sanitizeSearchPattern,
  sanitizeVaultSearchRow,
  toVaultCommandItem,
} from '@/features/search/services/search.service';
import { supabase } from '@/lib/supabase';

describe('Global ⌘K Search security & grouping', () => {
  it('STRICTLY excludes vault_items.content from vault search results', () => {
    const rawVaultRow = {
      id: 'v-1',
      title: 'Company GST & PAN',
      category: 'Tax & Legal',
      sensitivity: 'restricted',
      content: 'TOP-SECRET-VALUE-MUST-NEVER-APPEAR',
    };

    const sanitized = sanitizeVaultSearchRow(rawVaultRow);
    expect(sanitized).toEqual({
      id: 'v-1',
      title: 'Company GST & PAN',
      category: 'Tax & Legal',
      sensitivity: 'restricted',
    });
    expect('content' in sanitized).toBe(false);

    const item = toVaultCommandItem(rawVaultRow);
    expect(item.title).toBe('Company GST & PAN');
    expect(item.subtitle).toContain('Tax & Legal');
    expect(JSON.stringify(item)).not.toContain('TOP-SECRET-VALUE-MUST-NEVER-APPEAR');
    expect(item.path).toBe('/vault');
  });

  it('escapes PostgREST ilike wildcards and filter syntax characters safely', () => {
    expect(sanitizeSearchPattern('  Block%Edge_1,(test)  ')).toBe('Block\\%Edge\\_1 test');
    expect(sanitizeSearchPattern('   ')).toBe('');
  });

  it('filters quick navigation commands across all modules + Settings', () => {
    const fin = filterNavigationCommands('finance');
    expect(fin.some((i) => i.path === '/finance')).toBe(true);

    const settings = filterNavigationCommands('settings');
    expect(settings.some((i) => i.path === '/settings')).toBe(true);

    const defaultNav = filterNavigationCommands('');
    expect(defaultNav.length).toBeGreaterThan(0);
  });

  it('groups navigation and remote results into non-empty ordered sections', () => {
    const sections = buildGroupedSearchSections(
      [{ id: 'nav-/clients', kind: 'navigation', title: 'Clients', path: '/clients' }],
      {
        tasks: [],
        clients: [
          {
            id: 'client-1',
            kind: 'client',
            title: 'BlockEdge',
            subtitle: 'Crypto',
            path: '/clients/1',
          },
        ],
        projects: [],
        resources: [],
        knowledge: [],
        vault: [
          toVaultCommandItem({
            id: 'v-1',
            title: 'Bank Routing',
            category: 'Banking',
            sensitivity: 'confidential',
          }),
        ],
      },
    );

    expect(sections.map((s) => s.id)).toEqual(['navigation', 'client', 'vault']);
    expect(sections[1]?.items[0]?.title).toBe('BlockEdge');
    expect(sections[2]?.label).toBe('Vault (Titles Only)');
  });

  it('tracks partial and total query failures in runGlobalSearch', async () => {
    const mockFrom = vi.mocked(supabase.from);
    mockFrom.mockImplementation(((table: string) => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        is: () => chain,
        ilike: () => chain,
        or: () => chain,
        limit: () => {
          if (table === 'tasks') {
            return Promise.resolve({
              data: [{ id: 't-1', title: 'Edit sample', status: 'todo', priority: 'high' }],
              error: null,
            });
          }
          if (table === 'clients') {
            return Promise.resolve({ data: null, error: { message: 'network timeout' } });
          }
          if (table === 'projects') {
            return Promise.reject(new Error('offline'));
          }
          return Promise.resolve({ data: [], error: null });
        },
      };
      return chain;
    }) as never);

    const res = await runGlobalSearch('org-1', 'sample');
    expect(res.tasks).toHaveLength(1);
    expect(res.failedSections).toEqual(['Clients', 'Projects']);
    expect(res.totalSections).toBe(6);
  });
});
