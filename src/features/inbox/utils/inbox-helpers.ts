import { safeTimeZone } from '@/hooks/use-dashboard-day';
import { isValidHttpUrl, type InboxFilterChip } from '@/schemas/inbox.schema';
import type {
  InboxConversionRow,
  InboxItemRow,
  InboxWorkspaceData,
} from '@/services/inbox.service';
import type { FounderMember } from '@/services/tasks.service';

export interface EnrichedInboxItem {
  item: InboxItemRow;
  assignedFounder: FounderMember | null;
  createdByFounder: FounderMember | null;
  conversions: InboxConversionRow[];
  hasSafeSourceUrl: boolean;
}

export function enrichInboxWorkspace(
  workspace: InboxWorkspaceData,
): EnrichedInboxItem[] {
  const founderById = new Map<string, FounderMember>();
  for (const founder of workspace.founders) {
    founderById.set(founder.userId, founder);
  }

  const conversionsByItem = new Map<string, InboxConversionRow[]>();
  for (const conv of workspace.conversions) {
    const list = conversionsByItem.get(conv.inbox_item_id) ?? [];
    list.push(conv);
    conversionsByItem.set(conv.inbox_item_id, list);
  }

  return workspace.items.map((item) => ({
    item,
    assignedFounder: item.assigned_to ? (founderById.get(item.assigned_to) ?? null) : null,
    createdByFounder: item.created_by ? (founderById.get(item.created_by) ?? null) : null,
    conversions: conversionsByItem.get(item.id) ?? [],
    hasSafeSourceUrl: Boolean(item.source_url && isValidHttpUrl(item.source_url)),
  }));
}

export function computeInboxChipCounts(
  items: readonly EnrichedInboxItem[],
): Record<InboxFilterChip, number> {
  const counts: Record<InboxFilterChip, number> = {
    unprocessed: 0,
    pending: 0,
    in_progress: 0,
    completed: 0,
    archived: 0,
    all: items.length,
  };

  for (const entry of items) {
    switch (entry.item.status) {
      case 'unprocessed':
        counts.unprocessed += 1;
        break;
      case 'pending':
        counts.pending += 1;
        break;
      case 'in_progress':
        counts.in_progress += 1;
        break;
      case 'completed':
        counts.completed += 1;
        break;
      case 'archived':
        counts.archived += 1;
        break;
    }
  }

  return counts;
}

export function filterInboxItems(
  items: readonly EnrichedInboxItem[],
  chip: InboxFilterChip,
  search: string,
): EnrichedInboxItem[] {
  const query = search.trim().toLowerCase();

  return items.filter((entry) => {
    if (chip !== 'all' && entry.item.status !== chip) {
      return false;
    }

    if (query.length > 0) {
      const haystack = [
        entry.item.title,
        entry.item.content ?? '',
        entry.item.sender ?? '',
        entry.item.source_type,
        entry.item.source_url ?? '',
        entry.assignedFounder?.fullName ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

export function formatInboxReceivedAt(
  iso: string | null | undefined,
  timeZone: string = 'Asia/Kolkata',
): string {
  if (!iso) return 'Just now';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'Just now';

  const diffMin = Math.round((Date.now() - ms) / 60_000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.round(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;

  return new Intl.DateTimeFormat('en-US', {
    timeZone: safeTimeZone(timeZone),
    month: 'short',
    day: 'numeric',
  }).format(new Date(ms));
}

export function buildTaskDescriptionFromInbox(item: InboxItemRow): string {
  const lines: string[] = [];
  if (item.content?.trim()) lines.push(item.content.trim());
  const meta: string[] = [];
  if (item.sender) meta.push(`Sender: ${item.sender}`);
  if (item.source_type) meta.push(`Source: ${item.source_type.replace(/_/g, ' ')}`);
  if (item.source_url && isValidHttpUrl(item.source_url)) meta.push(`Link: ${item.source_url}`);
  if (meta.length > 0) {
    lines.push(meta.join(' · '));
  }
  return lines.join('\n\n');
}
