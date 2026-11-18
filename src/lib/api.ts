import { z } from 'zod';

import { supabase } from '@/lib/supabase';

/* ========================================================================== */
/* Error Handling                                                             */
/* ========================================================================== */

export type AppErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'VALIDATION'
  | 'SCHEMA_MISMATCH'
  | 'NETWORK'
  | 'STORAGE'
  | 'UNKNOWN';

export interface AppErrorOptions {
  code: AppErrorCode;
  message: string;
  status?: number;
  fieldErrors?: Record<string, string[]>;
  cause?: unknown;
  isRetryable?: boolean;
}

/**
 * Normalized, UI-safe application error.
 * Never embeds raw SQL, table names, or Postgres internals in `message`.
 */
export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly status?: number;
  readonly fieldErrors?: Record<string, string[]>;
  readonly cause?: unknown;
  readonly isRetryable: boolean;

  constructor(options: AppErrorOptions) {
    super(options.message);
    this.name = 'AppError';
    this.code = options.code;
    this.status = options.status;
    this.fieldErrors = options.fieldErrors;
    this.cause = options.cause;
    this.isRetryable = options.isRetryable ?? options.code === 'NETWORK';
  }
}

interface SupabaseErrorLike {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
  status?: number;
  statusCode?: string | number;
  name?: string;
}

function asSupabaseErrorLike(err: unknown): SupabaseErrorLike | null {
  if (err && typeof err === 'object') {
    return err as SupabaseErrorLike;
  }
  return null;
}

function isNetworkFailure(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const obj = asSupabaseErrorLike(err);
  // Errors with a real HTTP response status came back from the server, not a client transport drop.
  if (typeof obj?.status === 'number' && obj.status > 0) {
    return false;
  }
  const msg = (obj?.message ?? (typeof err === 'string' ? err : '')).toLowerCase();
  const name = (obj?.name ?? '').toLowerCase();
  return (
    name === 'aborterror' ||
    name === 'navigatorlockacquiretimeouterror' ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('fetch failed') ||
    msg.includes('timeout') ||
    msg.includes('navigator lock')
  );
}

/**
 * Maps Supabase / PostgREST / Postgres / network failures into a predictable
 * `AppError` with user-safe copy and retryability metadata.
 */
export function normalizeSupabaseError(err: unknown): AppError {
  if (err instanceof AppError) return err;

  if (isNetworkFailure(err)) {
    return new AppError({
      code: 'NETWORK',
      message: 'Connection issue. Check your internet connection and try again.',
      cause: err,
      isRetryable: true,
    });
  }

  const obj = asSupabaseErrorLike(err);
  const pgCode = obj?.code ?? '';
  const status =
    typeof obj?.status === 'number'
      ? obj.status
      : typeof obj?.statusCode === 'number'
        ? obj.statusCode
        : typeof obj?.statusCode === 'string' && /^\d+$/.test(obj.statusCode)
          ? Number.parseInt(obj.statusCode, 10)
          : undefined;
  const rawMsg = (obj?.message ?? '').toLowerCase();

  // RLS / Postgres insufficient privilege
  if (
    pgCode === '42501' ||
    status === 403 ||
    rawMsg.includes('row-level security') ||
    rawMsg.includes('permission denied')
  ) {
    return new AppError({
      code: 'FORBIDDEN',
      message: "You don't have permission to perform this action.",
      status: 403,
      cause: err,
      isRetryable: false,
    });
  }

  // Auth / expired session
  if (
    pgCode === 'PGRST301' ||
    pgCode === 'PGRST302' ||
    status === 401 ||
    rawMsg.includes('jwt expired') ||
    rawMsg.includes('invalid login credentials') ||
    rawMsg.includes('not authenticated') ||
    rawMsg.includes('session_not_found')
  ) {
    return new AppError({
      code: 'UNAUTHORIZED',
      message: 'Your session has expired or credentials are invalid. Please sign in again.',
      status: 401,
      cause: err,
      isRetryable: false,
    });
  }

  // Missing optional column / table / RPC (e.g. migration 0005 not yet pushed)
  if (
    pgCode === '42703' || // undefined_column
    pgCode === '42P01' || // undefined_table
    pgCode === '42883' || // undefined_function
    pgCode === 'PGRST202' || // function not found in schema cache
    pgCode === 'PGRST204' || // column not found in schema cache
    pgCode === 'PGRST205' || // table not found in schema cache
    rawMsg.includes('schema cache') ||
    rawMsg.includes('could not find the function') ||
    (rawMsg.includes('could not find the') && rawMsg.includes('column'))
  ) {
    return new AppError({
      code: 'SCHEMA_MISMATCH',
      message: 'This capability requires a database update that has not been applied yet.',
      status: status ?? 400,
      cause: err,
      isRetryable: false,
    });
  }

  // Unique constraint violation
  if (pgCode === '23505' || status === 409) {
    return new AppError({
      code: 'CONFLICT',
      message: 'A record with these details already exists.',
      status: 409,
      cause: err,
      isRetryable: false,
    });
  }

  // Foreign key violation
  if (pgCode === '23503') {
    return new AppError({
      code: 'VALIDATION',
      message: 'A linked record could not be found or is still referenced elsewhere.',
      status: 400,
      cause: err,
      isRetryable: false,
    });
  }

  // CHECK constraint / NOT NULL / invalid input syntax (e.g., bad UUID)
  if (pgCode === '23514' || pgCode === '23502' || pgCode === '22P02' || pgCode === '22003') {
    return new AppError({
      code: 'VALIDATION',
      message: 'One or more values are invalid. Please review the form and try again.',
      status: 400,
      cause: err,
      isRetryable: false,
    });
  }

  // PostgREST `.single()` 0 rows
  if (pgCode === 'PGRST116' || status === 404) {
    return new AppError({
      code: 'NOT_FOUND',
      message: 'The requested item could not be found.',
      status: 404,
      cause: err,
      isRetryable: false,
    });
  }

  // Transient server / rate-limit / timeout error
  if (status !== undefined && (status >= 500 || status === 408 || status === 429)) {
    return new AppError({
      code: 'UNKNOWN',
      message: 'The service is temporarily busy or unavailable. Please try again shortly.',
      status,
      cause: err,
      isRetryable: true,
    });
  }

  return new AppError({
    code: 'UNKNOWN',
    message: 'Something went wrong. Please try again.',
    status,
    cause: err,
    isRetryable: false,
  });
}

/**
 * True when an error indicates an additive migration (e.g., 0005 columns or
 * RPCs) has not been applied to the connected Supabase database yet.
 */
export function isMissingSchemaError(err: unknown): boolean {
  return normalizeSupabaseError(err).code === 'SCHEMA_MISMATCH';
}

/* ========================================================================== */
/* Input Validation & Timestamps                                              */
/* ========================================================================== */

/**
 * Validates unknown input against a Zod schema, throwing a structured
 * `AppError('VALIDATION', ...)` with per-field messages on failure.
 */
export function validateInput<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (result.success) {
    return result.data;
  }

  const fieldErrors: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
    const existing = fieldErrors[key] ?? [];
    existing.push(issue.message);
    fieldErrors[key] = existing;
  }

  const firstMessage = result.error.issues[0]?.message ?? 'Invalid input.';
  throw new AppError({
    code: 'VALIDATION',
    message: firstMessage,
    status: 400,
    fieldErrors,
    cause: result.error,
    isRetryable: false,
  });
}

/**
 * Current UTC timestamp in ISO-8601 format for app-managed `updated_at`
 * columns (DB triggers are intentionally not attached — see AUDIT.md F6).
 */
export function nowIso(): string {
  return new Date().toISOString();
}

/* ========================================================================== */
/* Decimal-Safe String Money Arithmetic (BigInt Scaled Integer Math)          */
/* ========================================================================== */

const DECIMAL_PATTERN = /^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))$/;

interface ParsedDecimal {
  /** Signed integer representing `value * 10^(-scale)`. */
  value: bigint;
  scale: number;
}

function pow10(exp: number): bigint {
  return 10n ** BigInt(exp);
}

function parseDecimal(raw: string): ParsedDecimal {
  const normalized = raw.trim().replace(/\u2212/g, '-');
  const match = DECIMAL_PATTERN.exec(normalized);
  if (!match) {
    throw new AppError({
      code: 'VALIDATION',
      message: `Invalid decimal amount: "${raw}"`,
      status: 400,
    });
  }

  const sign = match[1] === '-' ? -1n : 1n;
  const intPart = match[2] ?? '0';
  const fracPart = match[3] ?? match[4] ?? '';
  const digits = `${intPart}${fracPart}`;
  const magnitude = BigInt(digits);
  const value = magnitude === 0n ? 0n : sign * magnitude;

  return { value, scale: fracPart.length };
}

function rescale(parsed: ParsedDecimal, targetScale: number): bigint {
  if (targetScale === parsed.scale) return parsed.value;
  if (targetScale > parsed.scale) {
    return parsed.value * pow10(targetScale - parsed.scale);
  }
  const diff = parsed.scale - targetScale;
  const divisor = pow10(diff);
  const half = divisor / 2n;
  const negative = parsed.value < 0n;
  const absVal = negative ? -parsed.value : parsed.value;
  const rounded = (absVal + half) / divisor;
  if (rounded === 0n) return 0n;
  return negative ? -rounded : rounded;
}

function formatScaledBigInt(value: bigint, scale: number): string {
  if (scale < 0) {
    throw new AppError({
      code: 'VALIDATION',
      message: 'Decimal scale must be non-negative.',
      status: 400,
    });
  }
  const negative = value < 0n;
  const absVal = negative ? -value : value;
  const prefix = negative && absVal > 0n ? '-' : '';

  if (scale === 0) {
    return `${prefix}${absVal.toString()}`;
  }

  const raw = absVal.toString().padStart(scale + 1, '0');
  const splitIdx = raw.length - scale;
  const intPart = raw.slice(0, splitIdx);
  const fracPart = raw.slice(splitIdx);
  return `${prefix}${intPart}.${fracPart}`;
}

/**
 * Adds two PostgreSQL NUMERIC decimal strings using exact BigInt scaled
 * integer arithmetic (zero IEEE-754 floating-point drift).
 */
export function addDecimalStrings(a: string, b: string, scale?: number): string {
  const pa = parseDecimal(a);
  const pb = parseDecimal(b);
  const workScale = Math.max(pa.scale, pb.scale, scale ?? 2);
  const sum = rescale(pa, workScale) + rescale(pb, workScale);
  const outScale = scale ?? Math.max(2, pa.scale, pb.scale);
  const finalVal = rescale({ value: sum, scale: workScale }, outScale);
  return formatScaledBigInt(finalVal, outScale);
}

/**
 * Subtracts decimal string `b` from `a` using exact BigInt arithmetic.
 */
export function subDecimalStrings(a: string, b: string, scale?: number): string {
  const pa = parseDecimal(a);
  const pb = parseDecimal(b);
  const workScale = Math.max(pa.scale, pb.scale, scale ?? 2);
  const diff = rescale(pa, workScale) - rescale(pb, workScale);
  const outScale = scale ?? Math.max(2, pa.scale, pb.scale);
  const finalVal = rescale({ value: diff, scale: workScale }, outScale);
  return formatScaledBigInt(finalVal, outScale);
}

/**
 * Sums an array of decimal strings exactly using BigInt math.
 * Returns `'0.00'` (or scaled zero) for an empty array.
 */
export function sumDecimalStrings(values: readonly string[], scale = 2): string {
  if (values.length === 0) return formatScaledBigInt(0n, scale);
  const parsed = values.map(parseDecimal);
  const workScale = parsed.reduce((max, item) => Math.max(max, item.scale), scale);
  let total = 0n;
  for (const item of parsed) {
    total += rescale(item, workScale);
  }
  const finalVal = rescale({ value: total, scale: workScale }, scale);
  return formatScaledBigInt(finalVal, scale);
}

/**
 * Exact comparison between two decimal strings:
 * returns `-1` if `a < b`, `0` if `a === b`, `1` if `a > b`.
 */
export function compareDecimalStrings(a: string, b: string): -1 | 0 | 1 {
  const pa = parseDecimal(a);
  const pb = parseDecimal(b);
  const workScale = Math.max(pa.scale, pb.scale);
  const va = rescale(pa, workScale);
  const vb = rescale(pb, workScale);
  if (va < vb) return -1;
  if (va > vb) return 1;
  return 0;
}

/**
 * Computes `(part / whole) * 100` using BigInt scaled division with half-up
 * rounding. Returns `0` when `whole` is zero (safe for empty goals/budgets).
 */
export function percentOfDecimalStrings(part: string, whole: string, decimals = 0): number {
  const pp = parseDecimal(part);
  const pw = parseDecimal(whole);
  if (pw.value === 0n) return 0;

  const workScale = Math.max(pp.scale, pw.scale);
  const num = rescale(pp, workScale);
  const den = rescale(pw, workScale);

  const factor = 100n * pow10(decimals);
  const negative = (num < 0n) !== (den < 0n);
  const absNum = num < 0n ? -num : num;
  const absDen = den < 0n ? -den : den;

  const scaled = (absNum * factor + absDen / 2n) / absDen;
  const signed = negative && scaled > 0n ? -scaled : scaled;
  return Number(signed) / 10 ** decimals;
}

/** Returns the absolute value of a decimal string formatted to `scale` decimals. */
export function absDecimalString(value: string, scale?: number): string {
  const parsed = parseDecimal(value);
  const outScale = scale ?? Math.max(2, parsed.scale);
  const absVal = parsed.value < 0n ? -parsed.value : parsed.value;
  const finalVal = rescale({ value: absVal, scale: parsed.scale }, outScale);
  return formatScaledBigInt(finalVal, outScale);
}

export function isNegativeDecimalString(value: string): boolean {
  return parseDecimal(value).value < 0n;
}

export function isZeroDecimalString(value: string): boolean {
  return parseDecimal(value).value === 0n;
}

/** Normalizes any valid user-entered decimal string for PostgreSQL NUMERIC storage. */
export function formatDecimalForStorage(value: string, scale = 2): string {
  const parsed = parseDecimal(value);
  const finalVal = rescale(parsed, scale);
  return formatScaledBigInt(finalVal, scale);
}

/* ========================================================================== */
/* Centralized TanStack Query Key Factory (All 18 Modules + Search/Settings)  */
/* ========================================================================== */

export type QueryFilters = Record<string, unknown>;

export const queryKeys = {
  dashboard: {
    all: ['dashboard'] as const,
    summary: (orgId: string) => ['dashboard', 'summary', orgId] as const,
  },

  tasks: {
    all: ['tasks'] as const,
    list: (orgId: string, filters?: QueryFilters) =>
      ['tasks', 'list', orgId, filters ?? {}] as const,
    detail: (orgId: string, taskId: string) => ['tasks', 'detail', orgId, taskId] as const,
    assignees: (orgId: string, taskId?: string) =>
      ['tasks', 'assignees', orgId, taskId ?? 'all'] as const,
    checklists: (orgId: string, taskId: string) => ['tasks', 'checklists', orgId, taskId] as const,
    comments: (orgId: string, taskId: string) => ['tasks', 'comments', orgId, taskId] as const,
    dependencies: (orgId: string, taskId: string) =>
      ['tasks', 'dependencies', orgId, taskId] as const,
    activity: (orgId: string, taskId: string) => ['tasks', 'activity', orgId, taskId] as const,
    overrides: (orgId: string, taskId: string) => ['tasks', 'overrides', orgId, taskId] as const,
  },

  inbox: {
    all: ['inbox'] as const,
    list: (orgId: string, filters?: QueryFilters) =>
      ['inbox', 'list', orgId, filters ?? {}] as const,
    detail: (orgId: string, itemId: string) => ['inbox', 'detail', orgId, itemId] as const,
    conversions: (orgId: string, itemId: string) =>
      ['inbox', 'conversions', orgId, itemId] as const,
  },

  resources: {
    all: ['resources'] as const,
    list: (orgId: string, filters?: QueryFilters) =>
      ['resources', 'list', orgId, filters ?? {}] as const,
    detail: (orgId: string, resourceId: string) =>
      ['resources', 'detail', orgId, resourceId] as const,
    categories: (orgId: string) => ['resources', 'categories', orgId] as const,
    collections: (orgId: string) => ['resources', 'collections', orgId] as const,
  },

  voiceNotes: {
    all: ['voice-notes'] as const,
    list: (orgId: string, filters?: QueryFilters) =>
      ['voice-notes', 'list', orgId, filters ?? {}] as const,
    detail: (orgId: string, noteId: string) => ['voice-notes', 'detail', orgId, noteId] as const,
    listeners: (orgId: string, noteId: string) =>
      ['voice-notes', 'listeners', orgId, noteId] as const,
    signedUrl: (orgId: string, path: string) => ['voice-notes', 'signed-url', orgId, path] as const,
  },

  workflows: {
    all: ['workflows'] as const,
    templates: (orgId: string, filters?: QueryFilters) =>
      ['workflows', 'templates', orgId, filters ?? {}] as const,
    templateDetail: (orgId: string, templateId: string) =>
      ['workflows', 'template-detail', orgId, templateId] as const,
    runs: (orgId: string, filters?: QueryFilters) =>
      ['workflows', 'runs', orgId, filters ?? {}] as const,
    runDetail: (orgId: string, runId: string) => ['workflows', 'run-detail', orgId, runId] as const,
    runEvents: (orgId: string, runId: string) => ['workflows', 'run-events', orgId, runId] as const,
  },

  clients: {
    all: ['clients'] as const,
    list: (orgId: string, filters?: QueryFilters) =>
      ['clients', 'list', orgId, filters ?? {}] as const,
    detail: (orgId: string, clientId: string) => ['clients', 'detail', orgId, clientId] as const,
    contacts: (orgId: string, clientId: string) =>
      ['clients', 'contacts', orgId, clientId] as const,
    notes: (orgId: string, clientId: string) => ['clients', 'notes', orgId, clientId] as const,
    rates: (orgId: string, clientId: string) => ['clients', 'rates', orgId, clientId] as const,
    statusHistory: (orgId: string, clientId: string) =>
      ['clients', 'status-history', orgId, clientId] as const,
  },

  clientSharing: {
    all: ['client-sharing'] as const,
    items: (orgId: string, filters?: QueryFilters) =>
      ['client-sharing', 'items', orgId, filters ?? {}] as const,
    detail: (orgId: string, itemId: string) => ['client-sharing', 'detail', orgId, itemId] as const,
    events: (orgId: string, itemId: string) => ['client-sharing', 'events', orgId, itemId] as const,
  },

  projects: {
    all: ['projects'] as const,
    list: (orgId: string, filters?: QueryFilters) =>
      ['projects', 'list', orgId, filters ?? {}] as const,
    detail: (orgId: string, projectId: string) =>
      ['projects', 'detail', orgId, projectId] as const,
    milestones: (orgId: string, projectId: string) =>
      ['projects', 'milestones', orgId, projectId] as const,
    deliverables: (orgId: string, projectId: string) =>
      ['projects', 'deliverables', orgId, projectId] as const,
    updates: (orgId: string, projectId: string) =>
      ['projects', 'updates', orgId, projectId] as const,
    statusHistory: (orgId: string, projectId: string) =>
      ['projects', 'status-history', orgId, projectId] as const,
  },

  editors: {
    all: ['editors'] as const,
    list: (orgId: string, filters?: QueryFilters) =>
      ['editors', 'list', orgId, filters ?? {}] as const,
    detail: (orgId: string, editorId: string) => ['editors', 'detail', orgId, editorId] as const,
    payables: (orgId: string, filters?: QueryFilters) =>
      ['editors', 'payables', orgId, filters ?? {}] as const,
  },

  finance: {
    all: ['finance'] as const,
    monthOverview: (orgId: string, monthKey: string) =>
      ['finance', 'month-overview', orgId, monthKey] as const,
    accounts: (orgId: string) => ['finance', 'accounts', orgId] as const,
    categories: (orgId: string) => ['finance', 'categories', orgId] as const,
    payments: (orgId: string, filters?: QueryFilters) =>
      ['finance', 'payments', orgId, filters ?? {}] as const,
    invoices: (orgId: string, filters?: QueryFilters) =>
      ['finance', 'invoices', orgId, filters ?? {}] as const,
    invoiceDetail: (orgId: string, invoiceId: string) =>
      ['finance', 'invoice-detail', orgId, invoiceId] as const,
    expenses: (orgId: string, filters?: QueryFilters) =>
      ['finance', 'expenses', orgId, filters ?? {}] as const,
    founderTransactions: (orgId: string, filters?: QueryFilters) =>
      ['finance', 'founder-transactions', orgId, filters ?? {}] as const,
    journalEntries: (orgId: string, filters?: QueryFilters) =>
      ['finance', 'journal-entries', orgId, filters ?? {}] as const,
  },

  vault: {
    all: ['vault'] as const,
    list: (orgId: string, filters?: QueryFilters) =>
      ['vault', 'list', orgId, filters ?? {}] as const,
    detail: (orgId: string, itemId: string) => ['vault', 'detail', orgId, itemId] as const,
    versions: (orgId: string, itemId: string) => ['vault', 'versions', orgId, itemId] as const,
    accessLogs: (orgId: string, itemId: string) => ['vault', 'access-logs', orgId, itemId] as const,
  },

  moneyGoals: {
    all: ['money-goals'] as const,
    list: (orgId: string, filters?: QueryFilters) =>
      ['money-goals', 'list', orgId, filters ?? {}] as const,
    detail: (orgId: string, goalId: string) => ['money-goals', 'detail', orgId, goalId] as const,
    contributions: (orgId: string, goalId: string) =>
      ['money-goals', 'contributions', orgId, goalId] as const,
    milestones: (orgId: string, goalId: string) =>
      ['money-goals', 'milestones', orgId, goalId] as const,
  },

  team: {
    all: ['team'] as const,
    founders: (orgId: string) => ['team', 'founders', orgId] as const,
    teams: (orgId: string) => ['team', 'teams', orgId] as const,
  },

  notifications: {
    all: ['notifications'] as const,
    list: (orgId: string, userId: string, filters?: QueryFilters) =>
      ['notifications', 'list', orgId, userId, filters ?? {}] as const,
    unreadCount: (orgId: string, userId: string) =>
      ['notifications', 'unread-count', orgId, userId] as const,
    preferences: (orgId: string, userId: string) =>
      ['notifications', 'preferences', orgId, userId] as const,
  },

  knowledge: {
    all: ['knowledge'] as const,
    documents: (orgId: string, filters?: QueryFilters) =>
      ['knowledge', 'documents', orgId, filters ?? {}] as const,
    documentDetail: (orgId: string, docId: string) =>
      ['knowledge', 'document-detail', orgId, docId] as const,
    versions: (orgId: string, docId: string) => ['knowledge', 'versions', orgId, docId] as const,
    comments: (orgId: string, docId: string) => ['knowledge', 'comments', orgId, docId] as const,
    categories: (orgId: string) => ['knowledge', 'categories', orgId] as const,
    tags: (orgId: string) => ['knowledge', 'tags', orgId] as const,
  },

  aiAssistant: {
    all: ['ai-assistant'] as const,
    conversations: (orgId: string, userId: string) =>
      ['ai-assistant', 'conversations', orgId, userId] as const,
    messages: (orgId: string, conversationId: string) =>
      ['ai-assistant', 'messages', orgId, conversationId] as const,
    memory: (orgId: string) => ['ai-assistant', 'memory', orgId] as const,
  },

  availability: {
    all: ['availability'] as const,
    entries: (orgId: string, filters?: QueryFilters) =>
      ['availability', 'entries', orgId, filters ?? {}] as const,
  },

  settings: {
    all: ['settings'] as const,
    org: (orgId: string) => ['settings', 'org', orgId] as const,
    profile: (userId: string) => ['settings', 'profile', userId] as const,
  },

  search: {
    all: ['search'] as const,
    global: (orgId: string, query: string) => ['search', 'global', orgId, query] as const,
  },
} as const;

/* ========================================================================== */
/* Storage Helpers (matching supabase/migrations/0003_storage_buckets.sql)    */
/* ========================================================================== */

export const STORAGE_BUCKETS = {
  'voice-notes': {
    maxBytes: 26_214_400, // 25 MB
    maxLabel: '25 MB',
    allowedMimes: [
      'audio/webm',
      'audio/ogg',
      'audio/mpeg',
      'audio/mp4',
      'audio/x-m4a',
      'audio/wav',
      'audio/aac',
    ] as readonly string[],
  },
  receipts: {
    maxBytes: 10_485_760, // 10 MB
    maxLabel: '10 MB',
    allowedMimes: [
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/heic',
      'image/heif',
      'application/pdf',
    ] as readonly string[],
  },
  attachments: {
    maxBytes: 52_428_800, // 50 MB
    maxLabel: '50 MB',
    allowedMimes: [
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/heic',
      'image/heif',
      'application/pdf',
      'text/plain',
      'text/csv',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/zip',
    ] as readonly string[],
  },
} as const;

export type StorageBucketId = keyof typeof STORAGE_BUCKETS;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Strips directory traversal, unsafe characters, and excessive length. */
export function sanitizeFileName(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? 'file';
  const cleaned = base
    .replace(/\.\.+/g, '.')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');

  if (!cleaned) return 'file';
  if (cleaned.length <= 120) return cleaned;

  const dotIdx = cleaned.lastIndexOf('.');
  if (dotIdx > 0 && cleaned.length - dotIdx <= 12) {
    const ext = cleaned.slice(dotIdx);
    return `${cleaned.slice(0, 120 - ext.length)}${ext}`;
  }
  return cleaned.slice(0, 120);
}

function sanitizeFolder(folder: string): string {
  const segments = folder
    .split(/[\\/]+/)
    .map((seg) => seg.replace(/[^a-zA-Z0-9_-]/g, '').trim())
    .filter((seg) => seg.length > 0 && seg !== '.' && seg !== '..');
  return segments.length > 0 ? segments.join('/') : 'general';
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Builds an RLS-compliant storage path matching `is_org_storage_object`:
 * `{organizationId}/{folder}/{uuid}-{sanitizedName}`.
 */
export function buildOrgStoragePath(
  organizationId: string,
  folder: string,
  fileName: string,
  uniqueId?: string,
): string {
  if (!UUID_REGEX.test(organizationId)) {
    throw new AppError({
      code: 'VALIDATION',
      message: 'A valid organization identifier is required for file storage.',
      status: 400,
    });
  }
  const safeFolder = sanitizeFolder(folder);
  const safeName = sanitizeFileName(fileName);
  const prefix = uniqueId ?? generateId();
  return `${organizationId}/${safeFolder}/${prefix}-${safeName}`;
}

export interface StorageFileLike {
  name: string;
  size: number;
  type: string;
}

/** Validates file size and MIME type against the bucket rules from 0003. */
export function validateStorageFile(bucket: StorageBucketId, file: StorageFileLike): void {
  const rules = STORAGE_BUCKETS[bucket];

  if (file.size <= 0) {
    throw new AppError({
      code: 'VALIDATION',
      message: 'The selected file is empty.',
      status: 400,
    });
  }

  if (file.size > rules.maxBytes) {
    throw new AppError({
      code: 'VALIDATION',
      message: `File is too large. Maximum allowed size for ${bucket} is ${rules.maxLabel}.`,
      status: 400,
    });
  }

  // Normalize codec suffixes like "audio/webm;codecs=opus" -> "audio/webm"
  const baseMime = file.type.split(';')[0]?.trim().toLowerCase() ?? '';
  if (!baseMime || !rules.allowedMimes.includes(baseMime)) {
    throw new AppError({
      code: 'VALIDATION',
      message: `Unsupported file type (${baseMime || 'unknown'}) for ${bucket}.`,
      status: 400,
    });
  }
}

export interface UploadOrgFileResult {
  path: string;
  bucket: StorageBucketId;
  fileName: string;
  fileSize: number;
  contentType: string;
}

/**
 * Validates and uploads a file to one of the three private org-scoped buckets.
 */
export async function uploadOrgFile(params: {
  bucket: StorageBucketId;
  organizationId: string;
  folder: string;
  file: File;
}): Promise<UploadOrgFileResult> {
  const { bucket, organizationId, folder, file } = params;
  validateStorageFile(bucket, file);

  const baseMime = file.type.split(';')[0]?.trim().toLowerCase() || 'application/octet-stream';
  const path = buildOrgStoragePath(organizationId, folder, file.name);

  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    contentType: baseMime,
    upsert: false,
  });

  if (error) {
    throw normalizeSupabaseError(error);
  }

  return {
    path,
    bucket,
    fileName: sanitizeFileName(file.name),
    fileSize: file.size,
    contentType: baseMime,
  };
}

/**
 * Creates a short-lived signed URL for a private org-scoped storage object.
 */
export async function createSignedFileUrl(
  bucket: StorageBucketId,
  path: string,
  expiresInSeconds = 3600,
): Promise<string> {
  const firstSegment = path.split('/')[0] ?? '';
  if (!UUID_REGEX.test(firstSegment)) {
    throw new AppError({
      code: 'VALIDATION',
      message: 'Invalid file storage path.',
      status: 400,
    });
  }

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw normalizeSupabaseError(error ?? new Error('Unable to sign file URL.'));
  }

  return data.signedUrl;
}

/** Deletes a private org-scoped storage object. */
export async function deleteOrgFile(bucket: StorageBucketId, path: string): Promise<void> {
  const firstSegment = path.split('/')[0] ?? '';
  if (!UUID_REGEX.test(firstSegment)) {
    throw new AppError({
      code: 'VALIDATION',
      message: 'Invalid file storage path.',
      status: 400,
    });
  }

  const { error } = await supabase.storage.from(bucket).remove([path]);
  if (error) {
    throw normalizeSupabaseError(error);
  }
}
