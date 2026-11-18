import type { PostgrestError } from '@supabase/supabase-js';

import { formatInr } from '@/lib/format';

/**
 * Shared plumbing for the Clients (CRM) module (docs/design/pages/clients.md):
 * query keys (module prefix per src/lib/query-client.ts), error helpers,
 * list types and display-only formatters. Aggregation never happens in JS —
 * NUMERIC values arrive as strings and are only ever formatted here.
 */

/** DB `clients.status` CHECK values (plain text, no native enums). */
export type ClientStatus = 'prospect' | 'active' | 'paused' | 'completed' | 'lost';

export const CLIENT_STATUSES: readonly ClientStatus[] = [
  'prospect',
  'active',
  'paused',
  'completed',
  'lost',
];

export function isClientStatus(value: string): value is ClientStatus {
  return (CLIENT_STATUSES as readonly string[]).includes(value);
}

/** User-facing label per status. "Pipeline" reads DB status `prospect` (§9.1). */
export const CLIENT_STATUS_LABELS: Record<ClientStatus, string> = {
  prospect: 'Pipeline',
  active: 'Active',
  paused: 'Paused',
  completed: 'Completed',
  lost: 'Lost',
};

/** §8 list order: active → prospect → paused → completed → lost. */
const STATUS_RANK: Record<ClientStatus, number> = {
  active: 0,
  prospect: 1,
  paused: 2,
  completed: 3,
  lost: 4,
};

export function clientStatusRank(status: string): number {
  return isClientStatus(status) ? STATUS_RANK[status] : CLIENT_STATUSES.length;
}

/**
 * Query keys for every Clients query. Mutations invalidate the whole
 * `['clients']` prefix, and the dashboard prefix is invalidated alongside so
 * the Dashboard clients tile stays in sync.
 */
export const clientsKeys = {
  all: ['clients'] as const,
  list: (orgId: string) => ['clients', 'list', orgId] as const,
  detail: (orgId: string, clientId: string) => ['clients', 'detail', orgId, clientId] as const,
  contacts: (orgId: string, clientId: string) => ['clients', 'contacts', orgId, clientId] as const,
  notes: (orgId: string, clientId: string) => ['clients', 'notes', orgId, clientId] as const,
  projects: (orgId: string, clientId: string) => ['clients', 'projects', orgId, clientId] as const,
  invoices: (orgId: string, clientId: string) => ['clients', 'invoices', orgId, clientId] as const,
  moneySummary: (orgId: string, clientId: string) =>
    ['clients', 'money-summary', orgId, clientId] as const,
  allocations: (orgId: string, clientId: string, invoiceIds: string) =>
    ['clients', 'allocations', orgId, clientId, invoiceIds] as const,
  payments: (orgId: string, clientId: string, paymentIds: string) =>
    ['clients', 'payments', orgId, clientId, paymentIds] as const,
  sharingItems: (orgId: string, clientId: string) =>
    ['clients', 'sharing-items', orgId, clientId] as const,
  shareEvents: (orgId: string, clientId: string, itemIds: string) =>
    ['clients', 'share-events', orgId, clientId, itemIds] as const,
  shareRecipients: (orgId: string, clientId: string, eventIds: string) =>
    ['clients', 'share-recipients', orgId, clientId, eventIds] as const,
  statusHistory: (orgId: string, clientId: string) =>
    ['clients', 'status-history', orgId, clientId] as const,
  /** Profile display names for the given user ids (no postgrest embeds available). */
  profiles: (orgId: string, userIds: string) => ['clients', 'profiles', orgId, userIds] as const,
};

/** Logs the failure for diagnostics (message only, never row data). */
export function logClientsError(scope: string, cause: unknown): Error {
  const message = cause instanceof Error ? cause.message : String(cause);
  console.error(`[clients] ${scope} failed:`, message);
  return cause instanceof Error ? cause : new Error(message);
}

/**
 * User-facing copy for a failed section. Never raw driver text in the UI —
 * a short generic line; details stay in the console for debugging.
 */
export function clientsFailureCopy(scope: string): string {
  const labels: Record<string, string> = {
    'clients-list': 'Clients',
    'client-detail': 'Client details',
    'client-contacts': 'Contacts',
    'client-notes': 'Notes',
    'client-projects': 'Projects',
    'client-invoices': 'Invoices',
    'client-money-summary': 'Outstanding (invoiced)',
    'client-payments': 'Money received',
    'client-sharing': 'Sharing tracker',
    'client-history': 'Status history',
  };
  const label = labels[scope];
  return label ? `${label} couldn't be loaded.` : 'This section couldn’t be loaded.';
}

/** Exactly the columns the clients list query selects (keep in sync). */
export const CLIENT_LIST_COLUMNS =
  'id,organization_id,name,company_name,email,phone,status,created_at,updated_at';

export interface ClientListRow {
  id: string;
  organization_id: string;
  name: string;
  company_name: string | null;
  email: string | null;
  phone: string | null;
  status: string;
  created_at: string | null;
  updated_at: string | null;
}

/** Status-priority order, alphabetical within groups (spec §9.5). */
export function compareClients(a: ClientListRow, b: ClientListRow): number {
  const byStatus = clientStatusRank(a.status) - clientStatusRank(b.status);
  if (byStatus !== 0) return byStatus;
  return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
}

/** Trimmed empty string → null, for optional text columns on writes. */
export function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

/** Shared shape of the support-table write hooks (contacts, notes). */
export interface ClientItemWriteState {
  isPending: boolean;
  inlineError: string | null;
  dismissInlineError: () => void;
}

/**
 * Formats a NUMERIC string in the value's own currency — INR via formatInr,
 * every other currency rendered raw with its code (no conversion, no math).
 */
export function moneyAmount(amount: string, currency: string): string {
  const trimmed = amount.trim();
  const code = currency.trim().toUpperCase();
  return code === 'INR' ? formatInr(trimmed) : `${trimmed} ${code}`;
}

/** '13 Nov' for a date-only column value (payment_date, due_date), UTC-safe. */
export function formatDayLabel(dateKey: string): string {
  const instant = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(instant.getTime())) return dateKey;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  }).format(instant);
}

/** '17 Nov, 4:30 PM' in the org timezone for timestamptz values. */
export function formatTimestampLabel(iso: string | null, timeZone: string): string {
  if (!iso) return '—';
  const instant = new Date(iso);
  if (Number.isNaN(instant.getTime())) return iso;
  const date = new Intl.DateTimeFormat('en-IN', {
    timeZone,
    day: 'numeric',
    month: 'short',
  }).format(instant);
  const time = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(instant);
  return `${date}, ${time}`;
}
