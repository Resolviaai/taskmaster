import type { BadgeProps } from '@/components/ui/badge';
import { Badge } from '@/components/ui/badge';
import type { ClientStatus } from '@/hooks/use-clients-shared';

/**
 * Status ↔ pill maps — DESIGN-SYSTEM.md §2.5, fed by one shared component so
 * badges never drift between pages. Clients, projects and share statuses
 * follow §2.5 exactly; invoice statuses have no §2.5 row, so they map by the
 * closest documented semantics (documented in the module report).
 */

export interface StatusBadgeStyle {
  variant: NonNullable<BadgeProps['variant']>;
  label: string;
}

export function capitalize(value: string): string {
  return value.length === 0 ? value : value[0]!.toUpperCase() + value.slice(1);
}

/** §2.5 — "Pipeline" reads DB status `prospect` (owner-confirmed). */
export const CLIENT_STATUS_BADGE: Record<ClientStatus, StatusBadgeStyle> = {
  active: { variant: 'success', label: 'Active' },
  prospect: { variant: 'warn', label: 'Pipeline' },
  paused: { variant: 'muted', label: 'Paused' },
  completed: { variant: 'completed', label: 'Completed' },
  lost: { variant: 'danger', label: 'Lost' },
};

/** Chip/filter labels (§2 hierarchy): All · Active · Pipeline · … */
export const CLIENT_STATUS_LABELS: Record<ClientStatus, string> = {
  prospect: 'Pipeline',
  active: 'Active',
  paused: 'Paused',
  completed: 'Completed',
  lost: 'Lost',
};

export function clientStatusBadge(status: string): StatusBadgeStyle {
  const known = CLIENT_STATUS_BADGE[status as ClientStatus];
  return known ?? { variant: 'muted', label: capitalize(status) };
}

/** §2.5 projects rows. */
export const PROJECT_STATUS_BADGE: Record<string, StatusBadgeStyle> = {
  planning: { variant: 'info', label: 'Planning' },
  active: { variant: 'success', label: 'Active' },
  on_hold: { variant: 'muted', label: 'On hold' },
  completed: { variant: 'completed', label: 'Completed' },
  cancelled: { variant: 'danger', label: 'Cancelled' },
};

export function projectStatusBadge(status: string): StatusBadgeStyle {
  return PROJECT_STATUS_BADGE[status] ?? { variant: 'muted', label: capitalize(status) };
}

/** §2.6 priority pills — same anatomy the Dashboard uses for tasks. */
export const PRIORITY_BADGE: Record<string, StatusBadgeStyle> = {
  low: { variant: 'completed', label: 'Low' },
  medium: { variant: 'warn', label: 'Medium' },
  high: { variant: 'danger', label: 'High' },
  urgent: { variant: 'solid', label: 'Urgent' },
};

export function priorityBadge(priority: string): StatusBadgeStyle {
  return PRIORITY_BADGE[priority] ?? { variant: 'muted', label: capitalize(priority) };
}

/**
 * Invoice statuses — no §2.5 mapping exists, so semantics carry over: paid is
 * the settled/completed tint, overdue the danger tint, partially_paid the
 * warning tint, sent the info tint, draft/cancelled neutral.
 */
export const INVOICE_STATUS_BADGE: Record<string, StatusBadgeStyle> = {
  draft: { variant: 'muted', label: 'Draft' },
  sent: { variant: 'info', label: 'Sent' },
  partially_paid: { variant: 'warn', label: 'Partially paid' },
  paid: { variant: 'completed', label: 'Paid' },
  overdue: { variant: 'danger', label: 'Overdue' },
  cancelled: { variant: 'muted', label: 'Cancelled' },
};

export function invoiceStatusBadge(status: string): StatusBadgeStyle {
  return INVOICE_STATUS_BADGE[status] ?? { variant: 'muted', label: capitalize(status) };
}

/** Share-item statuses (Info-Sharing tracker storage). */
export const SHARE_STATUS_BADGE: Record<string, StatusBadgeStyle> = {
  pending: { variant: 'warn', label: 'Pending' },
  shared: { variant: 'success', label: 'Shared' },
  updated: { variant: 'info', label: 'Updated' },
  withdrawn: { variant: 'muted', label: 'Withdrawn' },
};

export function shareStatusBadge(status: string): StatusBadgeStyle {
  return SHARE_STATUS_BADGE[status] ?? { variant: 'muted', label: capitalize(status) };
}

export function StatusPill({ style, className }: { style: StatusBadgeStyle; className?: string }) {
  return (
    <Badge variant={style.variant} className={className}>
      {style.label}
    </Badge>
  );
}
