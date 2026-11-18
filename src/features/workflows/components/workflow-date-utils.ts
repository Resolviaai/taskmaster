import { orgDateKey } from '@/hooks/use-dashboard-day';

/** Formats a timestamp or date string cleanly in the org timezone. */
export function formatWorkflowDate(
  value: string | null | undefined,
  timeZone: string,
  todayKey?: string,
): string {
  if (!value) return 'No date';
  const dateOnly = value.length === 10 ? value : orgDateKey(timeZone, new Date(value));
  const parsed = Date.parse(`${dateOnly}T12:00:00Z`);
  if (!Number.isFinite(parsed)) return value;

  const currentYear = (todayKey ?? orgDateKey(timeZone)).slice(0, 4);
  const targetYear = dateOnly.slice(0, 4);

  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    ...(targetYear !== currentYear ? { year: 'numeric' } : {}),
  }).format(new Date(parsed));
}

/** Formats a `timestamptz` value in org timezone (e.g., `"Nov 18, 3:45 PM"`). */
export function formatWorkflowDateTime(
  value: string | null | undefined,
  timeZone: string,
): string {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;

  return new Intl.DateTimeFormat('en-IN', {
    timeZone,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(parsed);
}

/** Converts an ISO timestamptz to `YYYY-MM-DD` for `<input type="date">`. */
export function toDateInputValue(
  iso: string | null | undefined,
  timeZone: string,
): string {
  if (!iso) return '';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return orgDateKey(timeZone, parsed);
}

/** Converts a `YYYY-MM-DD` date input into a midday UTC ISO timestamptz (avoids date-line drift). */
export function dateInputToIso(dateValue: string): string | null {
  const trimmed = dateValue.trim();
  if (!trimmed) return null;
  const parsed = Date.parse(`${trimmed}T12:00:00.000Z`);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed).toISOString();
}

/** Returns true if a run task's timestamptz due_date is before the org's todayKey. */
export function isRunTaskOverdue(
  dueDateIso: string | null | undefined,
  status: string,
  timeZone: string,
  todayKey: string,
): boolean {
  if (!dueDateIso) return false;
  if (status === 'completed' || status === 'skipped') return false;
  const parsed = new Date(dueDateIso);
  if (Number.isNaN(parsed.getTime())) return false;
  const dateKey = orgDateKey(timeZone, parsed);
  return dateKey < todayKey;
}
