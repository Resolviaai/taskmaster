import type { ClientSharedItemStatus } from '@/schemas/enums';

/**
 * Pure presentation and version utilities for Client Info-Sharing Tracker.
 */

/** Generates a 1–2 letter monogram for dark forest-green client tiles. */
export function getSharingClientMonogram(name?: string | null, companyName?: string | null): string {
  const source = (name?.trim() || companyName?.trim() || '').replace(/[^a-zA-Z0-9\s]/g, ' ').trim();
  if (!source) return '—';

  const words = source.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]![0] ?? ''}${words[words.length - 1]![0] ?? ''}`.toUpperCase();
  }

  const single = words[0]!;
  const camelSegments = single.match(/[A-Z][a-z0-9]*|[a-z0-9]+/g);
  if (camelSegments && camelSegments.length >= 2) {
    return `${camelSegments[0]![0] ?? ''}${camelSegments[1]![0] ?? ''}`.toUpperCase();
  }

  return single.slice(0, 2).toUpperCase();
}

/**
 * Suggests the next version label when logging a new share event:
 * - Empty / pending item with no version → `v1.0`
 * - Already shared/updated item with `v1.0` → `v1.1`
 * - Already shared/updated item with `v2` → `v3`
 * - Pending item with preset version `v1.0` → keeps `v1.0` (first delivery)
 */
export function suggestNextVersion(
  currentVersion: string | null | undefined,
  currentStatus: ClientSharedItemStatus,
): string {
  const trimmed = currentVersion?.trim();
  if (!trimmed) return 'v1.0';

  // For pending items, the preset version (e.g. v1.0) is usually the exact version being delivered
  if (currentStatus === 'pending') {
    return trimmed;
  }

  const semverLike = /^(v?)(\d+)\.(\d+)$/i.exec(trimmed);
  if (semverLike) {
    const prefix = semverLike[1] || 'v';
    const major = semverLike[2]!;
    const minor = Number.parseInt(semverLike[3]!, 10);
    return `${prefix}${major}.${minor + 1}`;
  }

  const singleInt = /^(v?)(\d+)$/i.exec(trimmed);
  if (singleInt) {
    const prefix = singleInt[1] || 'v';
    const major = Number.parseInt(singleInt[2]!, 10);
    return `${prefix}${major + 1}`;
  }

  return trimmed;
}

/** Canonical sort priority for shared items: pending deliveries always surface first. */
export const SHARED_ITEM_STATUS_ORDER: Record<ClientSharedItemStatus, number> = {
  pending: 0,
  shared: 1,
  updated: 2,
  withdrawn: 3,
};

export function sortSharedItems<
  T extends { status: string; created_at: string | null; latestSharedAt?: string | null },
>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    const rankA = SHARED_ITEM_STATUS_ORDER[a.status as ClientSharedItemStatus] ?? 99;
    const rankB = SHARED_ITEM_STATUS_ORDER[b.status as ClientSharedItemStatus] ?? 99;
    if (rankA !== rankB) return rankA - rankB;
    const timeA = a.latestSharedAt ?? a.created_at ?? '';
    const timeB = b.latestSharedAt ?? b.created_at ?? '';
    return timeB.localeCompare(timeA);
  });
}

/** Formats an ISO timestamp cleanly for share event timelines. */
export function formatShareTimestamp(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}
