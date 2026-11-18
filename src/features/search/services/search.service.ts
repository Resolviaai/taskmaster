import { NAV_GROUPS } from '@/components/layout/nav-config';
import { supabase } from '@/lib/supabase';

/* ========================================================================== */
/* Types                                                                      */
/* ========================================================================== */

export type SearchItemKind =
  | 'navigation'
  | 'task'
  | 'client'
  | 'project'
  | 'resource'
  | 'knowledge'
  | 'vault';

export interface CommandPaletteItem {
  id: string;
  kind: SearchItemKind;
  title: string;
  subtitle?: string;
  path: string;
  badgeLabel?: string;
  statusDomain?:
    | 'task'
    | 'client'
    | 'project'
    | 'resource_type'
    | 'knowledge_document'
    | 'vault_sensitivity';
  statusValue?: string;
}

export interface SearchSection {
  id: SearchItemKind;
  label: string;
  items: CommandPaletteItem[];
}

export interface VaultSearchMetadata {
  id: string;
  title: string;
  category: string | null;
  sensitivity: string;
}

export interface GlobalRemoteSearchResults {
  tasks: CommandPaletteItem[];
  clients: CommandPaletteItem[];
  projects: CommandPaletteItem[];
  resources: CommandPaletteItem[];
  knowledge: CommandPaletteItem[];
  vault: CommandPaletteItem[];
  failedSections?: string[];
  totalSections?: number;
}

/* ========================================================================== */
/* Strict Sanitization & Pure Grouping Helpers                                */
/* ========================================================================== */

/**
 * Escapes PostgREST `ilike` wildcards and strips filter-syntax characters so
 * user search input can never break `.or(...)` filters.
 */
export function sanitizeSearchPattern(raw: string): string {
  return raw
    .trim()
    .replace(/[%_\\]/g, (ch) => `\\${ch}`)
    .replace(/[(),]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * STRICT VAULT SECURITY PROJECTION:
 * Projects ONLY `{ id, title, category, sensitivity }`, guaranteeing
 * `vault_items.content` can never be returned or displayed in search results.
 */
export function sanitizeVaultSearchRow(row: {
  id: string;
  title: string;
  category?: string | null;
  sensitivity?: string | null;
  [key: string]: unknown;
}): VaultSearchMetadata {
  return {
    id: row.id,
    title: row.title,
    category: row.category ?? null,
    sensitivity: row.sensitivity ?? 'normal',
  };
}

/** Maps a sanitized vault metadata row to a palette item (title & category only). */
export function toVaultCommandItem(row: {
  id: string;
  title: string;
  category?: string | null;
  sensitivity?: string | null;
  [key: string]: unknown;
}): CommandPaletteItem {
  const safe = sanitizeVaultSearchRow(row);
  return {
    id: `vault-${safe.id}`,
    kind: 'vault',
    title: safe.title,
    subtitle: safe.category
      ? `${safe.category} · Open Vault to reveal`
      : 'Vault title only · Open Vault to reveal',
    path: '/vault',
    statusDomain: 'vault_sensitivity',
    statusValue: safe.sensitivity,
  };
}

const ALL_NAVIGATION_COMMANDS: CommandPaletteItem[] = NAV_GROUPS.flatMap((group) =>
  group.items.map((item) => ({
    id: `nav-${item.path}`,
    kind: 'navigation' as const,
    title: item.label,
    subtitle: `${group.label} · ${item.path}`,
    path: item.path,
  })),
);

/** Filters all 18 modules + Settings by query (returns top modules when query is empty). */
export function filterNavigationCommands(query: string): CommandPaletteItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return ALL_NAVIGATION_COMMANDS.slice(0, 8);
  return ALL_NAVIGATION_COMMANDS.filter(
    (item) =>
      item.title.toLowerCase().includes(q) ||
      (item.subtitle?.toLowerCase().includes(q) ?? false) ||
      item.path.toLowerCase().includes(q),
  );
}

/** Groups navigation + remote module matches into ordered non-empty sections. */
export function buildGroupedSearchSections(
  navItems: readonly CommandPaletteItem[],
  remote: GlobalRemoteSearchResults | null | undefined,
): SearchSection[] {
  const candidates: SearchSection[] = [
    { id: 'navigation', label: 'Quick Navigation', items: [...navItems] },
    { id: 'task', label: 'Tasks', items: remote?.tasks ?? [] },
    { id: 'client', label: 'Clients', items: remote?.clients ?? [] },
    { id: 'project', label: 'Projects', items: remote?.projects ?? [] },
    { id: 'resource', label: 'Saved Resources', items: remote?.resources ?? [] },
    { id: 'knowledge', label: 'Knowledge & SOPs', items: remote?.knowledge ?? [] },
    { id: 'vault', label: 'Vault (Titles Only)', items: remote?.vault ?? [] },
  ];

  return candidates.filter((section) => section.items.length > 0);
}

/* ========================================================================== */
/* Cross-Module Read-Only Search Query (Org-Scoped, Bounded, Vault-Safe)      */
/* ========================================================================== */

const EMPTY_REMOTE_RESULTS: GlobalRemoteSearchResults = {
  tasks: [],
  clients: [],
  projects: [],
  resources: [],
  knowledge: [],
  vault: [],
  failedSections: [],
  totalSections: 6,
};

/**
 * Executes bounded, read-only, RLS-scoped cross-module search across:
 * Tasks, Clients, Projects, Resources, Knowledge SOPs, and Vault titles ONLY.
 *
 * SECURITY: `vault_items.content` is NEVER selected or searched.
 */
export async function runGlobalSearch(
  organizationId: string,
  rawQuery: string,
): Promise<GlobalRemoteSearchResults> {
  const cleaned = sanitizeSearchPattern(rawQuery);
  if (cleaned.length < 1) return EMPTY_REMOTE_RESULTS;

  const pattern = `%${cleaned}%`;

  const [tasksRes, clientsRes, projectsRes, resourcesRes, knowledgeRes, vaultRes] =
    await Promise.allSettled([
      supabase
        .from('tasks')
        .select('id, title, status, priority')
        .eq('organization_id', organizationId)
        .is('deleted_at', null)
        .ilike('title', pattern)
        .limit(5),
      supabase
        .from('clients')
        .select('id, name, company_name, status')
        .eq('organization_id', organizationId)
        .is('deleted_at', null)
        .or(`name.ilike.${pattern},company_name.ilike.${pattern}`)
        .limit(5),
      supabase
        .from('projects')
        .select('id, name, status')
        .eq('organization_id', organizationId)
        .ilike('name', pattern)
        .limit(5),
      supabase
        .from('resources')
        .select('id, title, resource_type, url')
        .eq('organization_id', organizationId)
        .is('archived_at', null)
        .or(`title.ilike.${pattern},url.ilike.${pattern}`)
        .limit(5),
      supabase
        .from('knowledge_documents')
        .select('id, title, status')
        .eq('organization_id', organizationId)
        .ilike('title', pattern)
        .limit(5),
      // STRICT SECURITY RULE: titles & categories ONLY — NEVER select `content`!
      supabase
        .from('vault_items')
        .select('id, title, category, sensitivity')
        .eq('organization_id', organizationId)
        .or(`title.ilike.${pattern},category.ilike.${pattern}`)
        .limit(5),
    ]);

  const failedSections: string[] = [];

  const tasksOk = tasksRes.status === 'fulfilled' && !tasksRes.value.error;
  if (!tasksOk) failedSections.push('Tasks');
  const tasks: CommandPaletteItem[] = tasksOk
    ? (tasksRes.value.data ?? []).map((row) => ({
        id: `task-${row.id}`,
        kind: 'task',
        title: row.title,
        subtitle: `Priority: ${row.priority}`,
        path: `/tasks?task=${row.id}`,
        statusDomain: 'task',
        statusValue: row.status,
      }))
    : [];

  const clientsOk = clientsRes.status === 'fulfilled' && !clientsRes.value.error;
  if (!clientsOk) failedSections.push('Clients');
  const clients: CommandPaletteItem[] = clientsOk
    ? (clientsRes.value.data ?? []).map((row) => ({
        id: `client-${row.id}`,
        kind: 'client',
        title: row.name,
        subtitle: row.company_name ?? 'Client CRM',
        path: `/clients/${row.id}`,
        statusDomain: 'client',
        statusValue: row.status,
      }))
    : [];

  const projectsOk = projectsRes.status === 'fulfilled' && !projectsRes.value.error;
  if (!projectsOk) failedSections.push('Projects');
  const projects: CommandPaletteItem[] = projectsOk
    ? (projectsRes.value.data ?? []).map((row) => ({
        id: `project-${row.id}`,
        kind: 'project',
        title: row.name,
        subtitle: 'Project',
        path: `/projects/${row.id}`,
        statusDomain: 'project',
        statusValue: row.status,
      }))
    : [];

  const resourcesOk = resourcesRes.status === 'fulfilled' && !resourcesRes.value.error;
  if (!resourcesOk) failedSections.push('Resources');
  const resources: CommandPaletteItem[] = resourcesOk
    ? (resourcesRes.value.data ?? []).map((row) => ({
        id: `resource-${row.id}`,
        kind: 'resource',
        title: row.title,
        subtitle: row.url ?? 'Saved resource',
        path: '/resources',
        statusDomain: 'resource_type',
        statusValue: row.resource_type,
      }))
    : [];

  const knowledgeOk = knowledgeRes.status === 'fulfilled' && !knowledgeRes.value.error;
  if (!knowledgeOk) failedSections.push('Knowledge');
  const knowledge: CommandPaletteItem[] = knowledgeOk
    ? (knowledgeRes.value.data ?? []).map((row) => ({
        id: `knowledge-${row.id}`,
        kind: 'knowledge',
        title: row.title,
        subtitle: 'Knowledge / SOP',
        path: `/knowledge/${row.id}`,
        statusDomain: 'knowledge_document',
        statusValue: row.status,
      }))
    : [];

  const vaultOk = vaultRes.status === 'fulfilled' && !vaultRes.value.error;
  if (!vaultOk) failedSections.push('Vault');
  const vault: CommandPaletteItem[] = vaultOk
    ? (vaultRes.value.data ?? []).map((row) => toVaultCommandItem(row))
    : [];

  return {
    tasks,
    clients,
    projects,
    resources,
    knowledge,
    vault,
    failedSections,
    totalSections: 6,
  };
}
